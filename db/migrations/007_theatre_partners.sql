-- Theatre partners: a cinema that runs its own shows on Grandstand, with its own hall layouts.

-- The organizer that runs a cinema's shows. While it is set, Grandstand makes no sample shows
-- there, and only that organizer (or an admin) adds shows and draws the cinema's hall layouts.
alter table venues
  add column if not exists partner_organizer_id uuid references organizers(id) on delete set null;
create index if not exists venues_partner on venues (partner_organizer_id) where partner_organizer_id is not null;

-- A hall drawn by its cinema: the layout as typed (engine_venue = 'custom'; the 3D model is
-- built from it). A screen whose layout is redrawn is retired, not changed, because bookings
-- on it point at its seats: new shows go on the screen that replaces it.
alter table stadiums
  add column if not exists layout jsonb,
  add column if not exists retired_at timestamptz;
alter table stadiums drop constraint if exists stadiums_custom_has_layout;
alter table stadiums add constraint stadiums_custom_has_layout check (engine_venue <> 'custom' or layout is not null);
create index if not exists stadiums_venue_live on stadiums (venue_id) where retired_at is null;

-- Future shows on a screen that haven't sold or held a seat, which can be moved or replaced.
create or replace function untouched_future_shows(p_stadium uuid)
returns table (id uuid, source text)
language sql stable as $$
  select e.id, e.source from events e
   where e.stadium_id = p_stadium and e.starts_at > now()
     and not exists (select 1 from bookings b where b.event_id = e.id)
     and not exists (select 1 from seat_reservations r where r.event_id = e.id)
$$;
