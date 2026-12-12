-- Booking functions. Every change to seats goes through these, each in one transaction.
-- p_user is always the id from the server-verified session, never from the browser.

-- Frees holds whose time is up. Called before every read or write that depends on holds,
-- so correctness never waits for a scheduler.
create or replace function expire_holds(p_event uuid default null) returns int
language plpgsql as $$
declare n int;
begin
  with gone as (
    update seat_reservations set status = 'expired'
     where status = 'active' and expires_at < now()
       and (p_event is null or event_id = p_event)
    returning id)
  update event_seat_inventory i
     set status = 'available', hold_id = null, held_until = null
    from gone where i.hold_id = gone.id and i.status = 'held';
  get diagnostics n = row_count;
  return n;
end $$;

-- Server-side price for a set of seats: seats, convenience fees, GST on the fees, discount.
create or replace function price_quote(p_event uuid, p_seats int[], p_promo text default null)
returns table (seats_paise bigint, fees_paise bigint, tax_paise bigint, discount_paise bigint, promo_ok boolean)
language plpgsql stable as $$
declare
  s bigint; f bigint; t bigint; d bigint := 0; ok boolean := false;
  pr promotions;
begin
  select coalesce(sum(p.price_paise), 0), coalesce(sum(p.fee_paise), 0),
         coalesce(sum(round(p.fee_paise * p.gst_bp / 10000.0)), 0)::bigint
    into s, f, t
    from event_seat_inventory i
    join event_pricing p on p.event_id = i.event_id and p.price_category = i.price_category
   where i.event_id = p_event and i.seat_index = any (p_seats);

  if p_promo is not null then
    select * into pr from promotions
     where code = upper(p_promo) and is_active and now() between starts_at and ends_at;
    if found and s + f >= pr.min_order_paise then
      d := coalesce(pr.flat_off_paise, round((s + f) * pr.percent_off / 100.0)::bigint);
      if pr.max_off_paise is not null then d := least(d, pr.max_off_paise); end if;
      d := least(d, s + f);
      ok := true;
    end if;
  end if;
  return query select s, f, t, d, ok;
end $$;

-- Hold seats for 10 minutes: all of them or none.
create or replace function hold_seats(p_user uuid, p_event uuid, p_seats int[])
returns table (hold_id uuid, expires_at timestamptz)
language plpgsql as $$
declare
  v_hold  uuid;
  v_until timestamptz := now() + interval '10 minutes';
  v_max   int;
  v_n     int;
  v_seats int[];
begin
  if p_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select array_agg(distinct x order by x) into v_seats from unnest(p_seats) x;

  select e.max_per_order into v_max from events e
   where e.id = p_event and e.status = 'on_sale' and e.starts_at > now();
  if not found then raise exception 'NOT_ON_SALE'; end if;
  if coalesce(cardinality(v_seats), 0) not between 1 and v_max then raise exception 'BAD_SEAT_COUNT'; end if;

  if (select count(*) from seat_reservations r
       where r.user_id = p_user and r.created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'RATE_LIMITED';
  end if;

  perform expire_holds(p_event);

  -- Give back this user's previous hold for the event.
  update event_seat_inventory i set status = 'available', hold_id = null, held_until = null
    from seat_reservations r
   where r.user_id = p_user and r.event_id = p_event and r.status = 'active'
     and i.hold_id = r.id and i.status = 'held';
  update seat_reservations r set status = 'released'
   where r.user_id = p_user and r.event_id = p_event and r.status = 'active';

  insert into seat_reservations (event_id, user_id, seat_indexes, expires_at)
  values (p_event, p_user, v_seats, v_until) returning id into v_hold;

  -- Lock the rows in a fixed order (no deadlocks between overlapping holds), then take
  -- only the free ones. A rival that got there first leaves its rows 'held', so they are
  -- skipped and the count comes up short.
  perform 1 from event_seat_inventory i
   where i.event_id = p_event and i.seat_index = any (v_seats)
   order by i.seat_index for update;

  update event_seat_inventory i
     set status = 'held', hold_id = v_hold, held_until = v_until
   where i.event_id = p_event and i.seat_index = any (v_seats) and i.status = 'available';
  get diagnostics v_n = row_count;

  if v_n <> cardinality(v_seats) then
    raise exception 'SEAT_UNAVAILABLE';   -- rolls back the whole call
  end if;

  return query select v_hold, v_until;
end $$;

create or replace function release_hold(p_user uuid, p_hold uuid) returns boolean
language plpgsql as $$
begin
  update event_seat_inventory i set status = 'available', hold_id = null, held_until = null
   where i.hold_id = p_hold and i.status = 'held'
     and exists (select 1 from seat_reservations r where r.id = p_hold and r.user_id = p_user and r.status = 'active');
  update seat_reservations set status = 'released'
   where id = p_hold and user_id = p_user and status = 'active';
  return found;
end $$;

-- Turn a live hold into a confirmed booking with tickets. Online payment is not enabled
-- yet, so the booking is recorded with payment = 'not_required'; when a payment provider is
-- added, this becomes the step that runs only after the server has verified the payment.
create or replace function confirm_booking(p_user uuid, p_hold uuid, p_promo text default null)
returns text
language plpgsql as $$
declare
  r       seat_reservations;
  q       record;
  v_ref   text;
  v_id    uuid;
  v_n     int;
begin
  select * into r from seat_reservations where id = p_hold for update;
  if not found or r.user_id <> p_user then raise exception 'HOLD_NOT_FOUND'; end if;
  if r.status <> 'active' or r.expires_at < now() then raise exception 'HOLD_EXPIRED'; end if;

  select * into q from price_quote(r.event_id, r.seat_indexes, p_promo);
  v_ref := 'GS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into bookings (ref, user_id, event_id, hold_id, promo_code, seats_paise, fees_paise, tax_paise, discount_paise)
  values (v_ref, p_user, r.event_id, r.id, case when q.promo_ok then upper(p_promo) end,
          q.seats_paise, q.fees_paise, q.tax_paise, q.discount_paise)
  returning id into v_id;

  update event_seat_inventory i
     set status = 'booked', booking_id = v_id, hold_id = null, held_until = null
   where i.event_id = r.event_id and i.hold_id = r.id and i.status = 'held';
  get diagnostics v_n = row_count;
  if v_n <> cardinality(r.seat_indexes) then raise exception 'SEAT_CONFLICT'; end if;

  insert into booking_seats (booking_id, event_id, seat_index, price_category, price_paise, fee_paise)
  select v_id, i.event_id, i.seat_index, i.price_category, p.price_paise, p.fee_paise
    from event_seat_inventory i
    join event_pricing p on p.event_id = i.event_id and p.price_category = i.price_category
   where i.event_id = r.event_id and i.seat_index = any (r.seat_indexes);

  insert into tickets (booking_id, event_id, seat_index)
  select v_id, r.event_id, unnest(r.seat_indexes);

  update seat_reservations set status = 'converted' where id = r.id;

  insert into notifications (user_id, title, body, link)
  select p_user, 'Booking confirmed',
         format('%s ticket(s) for %s. Booking %s.', v_n, e.title, v_ref), '/bookings/' || v_ref
    from events e where e.id = r.event_id;

  if (select count(*) from event_seat_inventory where event_id = r.event_id and status = 'available') = 0 then
    update events set status = 'sold_out' where id = r.event_id and status = 'on_sale';
  end if;
  return v_ref;
end $$;

-- Cancel a booking: seats go back on sale (if the event hasn't started), tickets are void.
create or replace function cancel_booking(p_actor uuid, p_ref text, p_as_admin boolean default false)
returns boolean
language plpgsql as $$
declare b bookings; ev events;
begin
  select * into b from bookings where ref = p_ref for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if not p_as_admin and b.user_id <> p_actor then raise exception 'BOOKING_NOT_FOUND'; end if;
  if b.status = 'cancelled' then return false; end if;
  select * into ev from events where id = b.event_id;
  if not p_as_admin and ev.starts_at < now() + interval '24 hours' then raise exception 'TOO_LATE_TO_CANCEL'; end if;

  update bookings set status = 'cancelled', cancelled_at = now() where id = b.id;
  update tickets set status = 'void' where booking_id = b.id;
  update event_seat_inventory set status = 'available', booking_id = null
   where event_id = b.event_id and booking_id = b.id;
  update events set status = 'on_sale' where id = b.event_id and status = 'sold_out' and starts_at > now();
  insert into notifications (user_id, title, body, link)
  values (b.user_id, 'Booking cancelled', format('Booking %s was cancelled.', b.ref), '/bookings/' || b.ref);
  insert into audit_log (actor_id, action, entity, entity_id)
  values (p_actor, case when p_as_admin then 'admin_cancel' else 'cancel' end, 'booking', b.ref);
  return true;
end $$;

-- Create an event's seat inventory from its stadium, using each section's default category.
create or replace function open_event_inventory(p_event uuid) returns int
language plpgsql as $$
declare n int;
begin
  insert into event_seat_inventory (event_id, seat_index, section_index, price_category)
  select e.id, s.seat_index, s.section_index, sec.price_category
    from events e
    join stadium_seats s on s.stadium_id = e.stadium_id
    join stadium_sections sec on sec.stadium_id = s.stadium_id and sec.section_index = s.section_index
   where e.id = p_event
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Scan a ticket at the gate: accepted once, then "already used".
create or replace function check_in(p_actor uuid, p_code text)
returns table (result text, ticket_id uuid, event_title text, seat_code text, checked_in_at timestamptz)
language plpgsql as $$
declare t tickets; e events; sc text;
begin
  select * into t from tickets where code = p_code;
  if not found then return query select 'not_found', null::uuid, null::text, null::text, null::timestamptz; return; end if;
  select * into e from events where id = t.event_id;
  select s.seat_code into sc from stadium_seats s where s.stadium_id = e.stadium_id and s.seat_index = t.seat_index;
  if t.status = 'void' then return query select 'void', t.id, e.title, sc, t.checked_in_at; return; end if;

  update tickets set checked_in_at = now(), checked_in_by = p_actor
   where id = t.id and checked_in_at is null
  returning * into t;
  if not found then
    select * into t from tickets where code = p_code;
    return query select 'already_used', t.id, e.title, sc, t.checked_in_at; return;
  end if;
  return query select 'ok', t.id, e.title, sc, t.checked_in_at;
end $$;
