-- check_in's output column checked_in_at clashed with the tickets column of the same name.

-- Scan a ticket at the gate: accepted once, then "already used".
create or replace function check_in(p_actor uuid, p_code text)
returns table (result text, ticket_id uuid, event_title text, seat_code text, checked_in_at timestamptz)
language plpgsql as $$
#variable_conflict use_column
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
