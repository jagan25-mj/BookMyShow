-- Grandstand ticketing schema (Neon Postgres 18).
-- The browser never talks to the database: the Next.js server does, after checking the
-- Neon Auth session, and passes the signed-in user's id into these functions. So access
-- control lives in the server code and in the functions' own checks, not in RLS
-- (Neon Realtime does not support RLS on tables it reads).

create type app_role       as enum ('customer', 'organizer', 'admin');
create type event_status   as enum ('draft', 'on_sale', 'sold_out', 'cancelled', 'completed');
create type seat_status    as enum ('available', 'held', 'booked', 'blocked');
create type hold_status    as enum ('active', 'converted', 'released', 'expired');
create type booking_status as enum ('confirmed', 'cancelled');
create type payment_state  as enum ('not_required', 'pending', 'paid', 'refunded');

-- People ---------------------------------------------------------------------------------

create table profiles (
  user_id     uuid primary key,                -- neon_auth."user".id
  email       text not null,
  full_name   text,
  phone       text check (phone is null or phone ~ '^\+?[0-9]{8,15}$'),
  city_slug   text,
  role        app_role not null default 'customer',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table organizers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  contact_email text not null,
  created_at  timestamptz not null default now()
);

create table organizer_members (
  organizer_id uuid not null references organizers(id) on delete cascade,
  user_id      uuid not null references profiles(user_id) on delete cascade,
  primary key (organizer_id, user_id)
);
create index on organizer_members (user_id);

-- Places and seating ---------------------------------------------------------------------

create table cities (
  slug        text primary key,
  name        text not null,
  state       text,
  is_popular  boolean not null default false
);

create table venues (
  id          uuid primary key default gen_random_uuid(),
  city_slug   text not null references cities(slug),
  name        text not null,
  slug        text not null unique,
  address     text,
  created_at  timestamptz not null default now()
);
create index on venues (city_slug);

-- A seating layout. `engine_venue` names the 3D model the web app loads
-- (public/stadiums/<engine_venue>.json, generated from src/config).
create table stadiums (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references venues(id) on delete cascade,
  name          text not null,
  sport         text not null check (sport in ('football', 'cricket', 'basketball', 'f1')),
  engine_venue  text not null,
  seat_count    int  not null default 0,
  is_approximate boolean not null default true,
  created_at    timestamptz not null default now()
);

create table stadium_sections (
  stadium_id      uuid not null references stadiums(id) on delete cascade,
  section_index   int  not null,                 -- index in the engine's sections[]
  code            text not null,                 -- "105"
  name            text not null,                 -- "Lower tier · Sideline South"
  tier            smallint not null,
  price_category  text not null,                 -- default category, 'A'..'D'
  seat_count      int  not null check (seat_count >= 0),
  first_seat      int  not null,                 -- global seat_index of the section's first seat
  primary key (stadium_id, section_index),
  unique (stadium_id, code)
);

create table stadium_seats (
  stadium_id     uuid not null references stadiums(id) on delete cascade,
  seat_index     int  not null,                  -- global index: sections, then rows, then seats, in engine order
  section_index  int  not null,
  row_index      smallint not null,
  seat_in_row    smallint not null,
  row_label      text not null,
  seat_number    smallint not null,
  seat_code      text not null,                  -- engine id, e.g. "S-105-R11-N06"
  primary key (stadium_id, seat_index),
  foreign key (stadium_id, section_index) references stadium_sections(stadium_id, section_index)
);

-- Events and pricing ---------------------------------------------------------------------

create table event_categories (
  slug   text primary key,                       -- cricket, football, basketball, motorsport, concerts
  name   text not null,
  sort   int not null default 0
);

create table events (
  id             uuid primary key default gen_random_uuid(),
  organizer_id   uuid not null references organizers(id),
  category_slug  text not null references event_categories(slug),
  stadium_id     uuid not null references stadiums(id),
  title          text not null check (char_length(title) between 2 and 160),
  slug           text not null unique check (slug ~ '^[a-z0-9-]{2,120}$'),
  tagline        text,
  description    text,
  starts_at      timestamptz not null,
  duration_min   int not null default 180 check (duration_min > 0),
  language       text,
  age_limit      smallint,
  status         event_status not null default 'draft',
  is_featured    boolean not null default false,
  max_per_order  smallint not null default 10 check (max_per_order between 1 and 20),
  hero_hue       smallint not null default 210,  -- art direction for generated cover art
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on events (status, starts_at);
create index on events (category_slug, starts_at);
create index on events (stadium_id);

create table event_pricing (
  event_id        uuid not null references events(id) on delete cascade,
  price_category  text not null,
  label           text not null,                 -- "VIP", "Premium", ...
  price_paise     bigint not null check (price_paise >= 0),
  fee_paise       bigint not null default 0 check (fee_paise >= 0),  -- convenience fee per ticket
  gst_bp          int not null default 1800 check (gst_bp between 0 and 2800), -- GST on the fee
  primary key (event_id, price_category)
);

-- Inventory, holds and bookings ----------------------------------------------------------

-- One row per seat per event: a seat's availability belongs to the event, never the stadium.
create table event_seat_inventory (
  event_id        uuid not null references events(id) on delete cascade,
  seat_index      int  not null,
  section_index   int  not null,
  price_category  text not null,
  status          seat_status not null default 'available',
  hold_id         uuid,
  held_until      timestamptz,
  booking_id      uuid,
  primary key (event_id, seat_index),
  foreign key (event_id, price_category) references event_pricing(event_id, price_category),
  check ((status = 'held') = (hold_id is not null and held_until is not null)),
  check ((status = 'booked') = (booking_id is not null))
);
create index on event_seat_inventory (event_id, section_index, status);
create index on event_seat_inventory (held_until) where status = 'held';

create table seat_reservations (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events(id) on delete cascade,
  user_id     uuid not null references profiles(user_id) on delete cascade,
  seat_indexes int[] not null check (cardinality(seat_indexes) between 1 and 20),
  status      hold_status not null default 'active',
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create unique index one_active_hold on seat_reservations (user_id, event_id) where status = 'active';
create index on seat_reservations (expires_at) where status = 'active';
alter table event_seat_inventory add foreign key (hold_id) references seat_reservations(id) on delete set null;

create table promotions (
  code            text primary key check (code ~ '^[A-Z0-9]{4,20}$'),
  title           text not null,
  percent_off     smallint check (percent_off between 1 and 100),
  flat_off_paise  bigint check (flat_off_paise > 0),
  max_off_paise   bigint,
  min_order_paise bigint not null default 0,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  is_active       boolean not null default true,
  check (ends_at > starts_at),
  check ((percent_off is null) <> (flat_off_paise is null))
);

create table bookings (
  id              uuid primary key default gen_random_uuid(),
  ref             text not null unique,
  user_id         uuid not null references profiles(user_id),
  event_id        uuid not null references events(id),
  hold_id         uuid references seat_reservations(id),
  promo_code      text references promotions(code),
  status          booking_status not null default 'confirmed',
  payment         payment_state not null default 'not_required',
  seats_paise     bigint not null check (seats_paise >= 0),
  fees_paise      bigint not null check (fees_paise >= 0),
  tax_paise       bigint not null check (tax_paise >= 0),
  discount_paise  bigint not null default 0 check (discount_paise >= 0),
  total_paise     bigint generated always as (seats_paise + fees_paise + tax_paise - discount_paise) stored,
  created_at      timestamptz not null default now(),
  cancelled_at    timestamptz,
  check (discount_paise <= seats_paise + fees_paise)
);
create index on bookings (user_id, created_at desc);
create index on bookings (event_id, status);
alter table event_seat_inventory add foreign key (booking_id) references bookings(id);

create table booking_seats (
  booking_id      uuid not null references bookings(id) on delete cascade,
  event_id        uuid not null,
  seat_index      int  not null,
  price_category  text not null,
  price_paise     bigint not null,
  fee_paise       bigint not null,
  primary key (booking_id, seat_index),
  foreign key (event_id, seat_index) references event_seat_inventory(event_id, seat_index)
);

-- Kept for when online payment is added; nothing writes to them yet.
create table payments (
  id                  uuid primary key default gen_random_uuid(),
  booking_id          uuid not null references bookings(id),
  provider            text not null default 'razorpay',
  provider_order_id   text unique,
  provider_payment_id text unique,
  amount_paise        bigint not null check (amount_paise > 0),
  status              text not null,
  verified_at         timestamptz,
  created_at          timestamptz not null default now()
);
create table refunds (
  id            uuid primary key default gen_random_uuid(),
  payment_id    uuid not null references payments(id),
  amount_paise  bigint not null check (amount_paise > 0),
  status        text not null,
  created_at    timestamptz not null default now()
);

create table tickets (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique default replace(gen_random_uuid()::text, '-', ''),  -- 128-bit, goes in the QR
  booking_id     uuid not null references bookings(id) on delete cascade,
  event_id       uuid not null references events(id),
  seat_index     int not null,
  status         text not null default 'valid' check (status in ('valid', 'void')),
  checked_in_at  timestamptz,
  checked_in_by  uuid references profiles(user_id),
  created_at     timestamptz not null default now()
);
create unique index one_valid_ticket_per_seat on tickets (event_id, seat_index) where status = 'valid';
create index on tickets (booking_id);

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(user_id) on delete cascade,
  title       text not null,
  body        text not null,
  link        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);

create table audit_log (
  id         bigserial primary key,
  actor_id   uuid,
  action     text not null,
  entity     text not null,
  entity_id  text not null,
  detail     jsonb,
  created_at timestamptz not null default now()
);
