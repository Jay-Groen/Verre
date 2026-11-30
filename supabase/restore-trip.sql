-- Verre: een apart gezette reis koppelen aan je nieuwe account.
-- Draai dit nadat je in Verre je nieuwe account hebt aangemaakt.
--
-- Vervang hieronder JOUW@EMAIL door het e-mailadres van je nieuwe account.
-- De reis houdt hetzelfde ID, dus bijlagen (tickets, PDF's) werken gewoon weer.

insert into public.trips (id, owner, name, data, updated_at)
select a.id, u.id, a.name, a.data, now()
from public.trip_archive a
join auth.users u on lower(u.email) = lower('JOUW@EMAIL')
where a.name ilike '%japan 2027%'
on conflict (id) do nothing;

-- Controle: deze reizen staan nu in je account.
select t.name, t.updated_at
from public.trips t join auth.users u on u.id = t.owner
where lower(u.email) = lower('JOUW@EMAIL');

-- Alles goed? Dan kun je het archief opruimen met:
--   drop table public.trip_archive;
