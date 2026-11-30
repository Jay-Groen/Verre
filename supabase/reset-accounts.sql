-- Verre: eenmalige reset naar het nieuwe accountsysteem.
--
-- LET OP: dit verwijdert ALLE accounts, reizen en gedeelde reizen. Dit kan niet ongedaan worden gemaakt.
-- Alle reizen worden eerst apart gezet in de tabel trip_archive, zodat je ze daarna
-- (met supabase/restore-trip.sql) aan je nieuwe account kunt koppelen.
--
-- Volgorde:
--   1. Draai dit bestand (reset-accounts.sql).
--   2. Draai supabase/schema.sql.
--   3. Maak in Verre je nieuwe account aan.
--   4. Draai supabase/restore-trip.sql met je nieuwe e-mailadres.

-- 1) Alle reizen apart zetten (niet bereikbaar via de app of de API).
create table if not exists public.trip_archive (
  id uuid primary key,
  name text not null,
  data jsonb not null,
  updated_at timestamptz not null,
  archived_at timestamptz not null default now()
);
alter table public.trip_archive enable row level security; -- geen regels = niemand kan erbij via de API

insert into public.trip_archive (id, name, data, updated_at)
select id, name, data, updated_at from public.trips
on conflict (id) do update set name = excluded.name, data = excluded.data, updated_at = excluded.updated_at;

-- 2) Het oude delen-op-e-mailadres opruimen.
drop table if exists public.trip_members cascade;
drop function if exists public.my_email() cascade;
alter table public.trips drop column if exists owner_email;

-- 3) Bijlagen loskoppelen van de oude accounts, zodat het verwijderen niet vastloopt.
--    De bestanden zelf blijven staan en werken weer zodra de reis is teruggezet.
do $$
begin
  update storage.objects set owner = null where bucket_id = 'documents';
exception when others then null;
end $$;
do $$
begin
  update storage.objects set owner_id = null where bucket_id = 'documents';
exception when others then null;
end $$;

-- 4) Alle accounts verwijderen. Reizen gaan mee (ze staan veilig in trip_archive).
delete from auth.users;

-- Controle: hoeveel reizen staan er apart?
select name, updated_at from public.trip_archive order by updated_at desc;
