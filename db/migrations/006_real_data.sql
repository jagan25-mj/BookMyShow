-- Real places and live data: cities with coordinates, real cinemas (OpenStreetMap) and stadiums
-- (published capacities), films from TMDB, fixtures from TheSportsDB, and sample showtimes.

alter table cities
  add column if not exists lat double precision,
  add column if not exists lon double precision,
  add column if not exists radius_km int not null default 15;

alter table venues
  add column if not exists kind text not null default 'stadium' check (kind in ('cinema', 'stadium')),
  add column if not exists lat double precision,
  add column if not exists lon double precision,
  add column if not exists external_id text unique,       -- 'osm:node/123', 'catalog:eden-gardens'
  add column if not exists brand text,
  add column if not exists capacity int,                  -- published capacity, when known
  add column if not exists screens int,                   -- cinemas: number of screens
  add column if not exists screens_known boolean not null default false,
  add column if not exists source text not null default 'grandstand' check (source in ('grandstand', 'osm', 'catalog')),
  add column if not exists source_url text,
  add column if not exists updated_at timestamptz not null default now();
create index if not exists venues_kind_city on venues (kind, city_slug);

-- The made-up venues the first seed created (Harbourline Arena, Grandstand Cinemas...). Their
-- events stay bookable by link and in people's bookings, but listings show real places only.
alter table venues add column if not exists is_demo boolean not null default false;
update venues set is_demo = true where source = 'grandstand' and external_id is null;

-- A seat map's real size, and what its layout is based on.
alter table stadiums
  add column if not exists capacity_published int,
  add column if not exists layout_note text;

alter table movies
  add column if not exists tmdb_id int unique,
  add column if not exists poster_url text,
  add column if not exists backdrop_url text,
  add column if not exists popularity real,
  add column if not exists original_language text,
  add column if not exists source text not null default 'grandstand' check (source in ('grandstand', 'tmdb', 'wikipedia'));
alter table movies alter column runtime_min drop not null;  -- not yet known for some new releases

alter table events
  add column if not exists source text not null default 'organizer' check (source in ('organizer', 'sample', 'fixture')),
  add column if not exists external_id text unique,         -- 'tsdb:2611176', 'show:<venue>:<screen>:<date>:<slot>'
  add column if not exists competition text,
  add column if not exists home_team text,
  add column if not exists away_team text;

-- When each external source was last read, and what happened.
create table if not exists sync_state (
  key        text primary key,          -- 'movies', 'fixtures', 'cinemas:guntur', 'shows:guntur'
  synced_at  timestamptz not null,
  ok         boolean not null default true,
  note       text
);

-- Seat inventory is created when a show or match is first opened, not when it is scheduled:
-- most sample shows are never opened, and a real stadium has up to 132,000 seats.
create or replace function ensure_event_inventory(p_event uuid) returns int
language plpgsql as $$
begin
  if exists (select 1 from event_seat_inventory where event_id = p_event) then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('inventory:' || p_event::text));
  if exists (select 1 from event_seat_inventory where event_id = p_event) then return 0; end if;
  return open_event_inventory(p_event);
end $$;

-- Seats still free for an event (optionally in one price category), counting an event whose
-- inventory isn't created yet as wholly free.
create or replace function event_free_seats(p_event uuid, p_category text default null) returns int
language sql stable as $$
  select case
    when exists (select 1 from event_seat_inventory where event_id = p_event) then
      (select count(*)::int from event_seat_inventory i
        where i.event_id = p_event and i.status = 'available'
          and (p_category is null or i.price_category = p_category))
    else
      (select coalesce(sum(sec.seat_count), 0)::int from events e
         join stadium_sections sec on sec.stadium_id = e.stadium_id
        where e.id = p_event and (p_category is null or sec.price_category = p_category))
  end
$$;

-- Price categories an event actually has seats in, with seats left in each.
create or replace function event_categories_free(p_event uuid)
returns table (price_category text, free int)
language sql stable as $$
  select p.price_category, event_free_seats(p_event, p.price_category)
    from event_pricing p
   where p.event_id = p_event
     and exists (select 1 from events e join stadium_sections sec on sec.stadium_id = e.stadium_id
                  where e.id = p_event and sec.price_category = p.price_category)
$$;

-- Sample shows that have passed and sold nothing are removed with their seats and prices.
create or replace function prune_past_sample_shows() returns int
language plpgsql as $$
declare n int;
begin
  with gone as (
    select e.id from events e
     where e.source = 'sample' and e.starts_at < now() - interval '6 hours'
       and not exists (select 1 from bookings b where b.event_id = e.id)
       and not exists (select 1 from seat_reservations r where r.event_id = e.id)
     limit 2000)
  delete from events e using gone where e.id = gone.id;
  get diagnostics n = row_count;
  return n;
end $$;
