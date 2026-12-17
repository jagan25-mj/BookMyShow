-- Cinema screens move from the engine's generic templates to typical Indian halls (rows lettered
-- from the screen, cheapest rows in front, recliners at the back), built from layout text like a
-- theatre's own (engine_venue = 'custom'; see web/lib/halls/standard.ts).
--
-- Screens on the old templates are retired, not changed, because bookings point at their seats.
-- Their sample shows still to come that nobody has booked or is holding are removed, and every
-- city's shows are marked stale, so the next visit builds the new halls and schedules them again.
-- Screens at partner cinemas are left alone: their cinema draws its own halls.

with old as (
  select s.id from stadiums s join venues v on v.id = s.venue_id
   where s.sport = 'cinema' and s.engine_venue like 'hall-%' and s.retired_at is null
     and v.partner_organizer_id is null
)
update stadiums set retired_at = now() where id in (select id from old);

delete from events e
 using stadiums s
 where s.id = e.stadium_id and s.retired_at is not null and s.engine_venue like 'hall-%'
   and e.source = 'sample' and e.starts_at > now()
   and not exists (select 1 from bookings b where b.event_id = e.id)
   and not exists (select 1 from seat_reservations r where r.event_id = e.id);

delete from sync_state where key like 'shows:%';
