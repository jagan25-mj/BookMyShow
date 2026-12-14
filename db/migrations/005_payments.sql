-- Online payment (Razorpay). A payment is created for a hold before checkout opens, and the
-- booking is made only once the payment is verified. Both the browser's return and the
-- provider's webhook may report the same payment: finishing it is idempotent.

alter table payments alter column booking_id drop not null;
alter table payments add column if not exists hold_id    uuid references seat_reservations(id);
alter table payments add column if not exists user_id    uuid references profiles(user_id);
alter table payments add column if not exists promo_code text;
alter table payments add column if not exists updated_at timestamptz not null default now();
create index if not exists payments_booking_idx on payments (booking_id);
create index if not exists payments_hold_idx on payments (hold_id);

alter table refunds add column if not exists provider_refund_id text unique;
alter table refunds add column if not exists reason text;

-- Starts a payment for a hold: prices it, gives the buyer at least 15 minutes to pay, and
-- records the order. Returns the amount the provider order must be created for.
create or replace function start_payment(p_user uuid, p_hold uuid, p_promo text default null)
returns table (amount_paise bigint, promo_ok boolean, expires_at timestamptz)
language plpgsql as $$
declare r seat_reservations; q record; v_until timestamptz;
begin
  select * into r from seat_reservations where id = p_hold for update;
  if not found or r.user_id <> p_user then raise exception 'HOLD_NOT_FOUND'; end if;
  if r.status <> 'active' or r.expires_at < now() then raise exception 'HOLD_EXPIRED'; end if;
  if not exists (select 1 from events e where e.id = r.event_id and e.status in ('on_sale', 'sold_out') and e.starts_at > now()) then
    raise exception 'NOT_ON_SALE';
  end if;

  select * into q from price_quote(r.event_id, r.seat_indexes, p_promo);
  v_until := greatest(r.expires_at, now() + interval '15 minutes');
  update seat_reservations set expires_at = v_until where id = r.id;
  update event_seat_inventory set held_until = v_until where hold_id = r.id and status = 'held';

  return query select q.seats_paise + q.fees_paise + q.tax_paise - q.discount_paise, q.promo_ok, v_until;
end $$;

-- Turns a verified, captured payment into a booking. Safe to call more than once for the
-- same order: later calls return the booking the first one made.
create or replace function finish_payment(p_order text, p_payment text)
returns text
language plpgsql as $$
declare pay payments; v_ref text; b bookings;
begin
  select * into pay from payments where provider_order_id = p_order for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if pay.booking_id is not null then
    select ref into v_ref from bookings where id = pay.booking_id;
    return v_ref;
  end if;
  if pay.status in ('refunded', 'refund_pending') then raise exception 'PAYMENT_REFUNDED'; end if;

  v_ref := confirm_booking(pay.user_id, pay.hold_id, pay.promo_code);
  select * into b from bookings where ref = v_ref;
  if b.total_paise <> pay.amount_paise then raise exception 'AMOUNT_MISMATCH'; end if;

  update bookings set payment = 'paid' where id = b.id;
  update payments
     set booking_id = b.id, provider_payment_id = p_payment, status = 'captured',
         verified_at = now(), updated_at = now()
   where id = pay.id;
  return v_ref;
end $$;

-- Booking emails are sent once: the first sender claims the booking.
alter table bookings add column if not exists emailed_at timestamptz;
