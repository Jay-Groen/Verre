-- Verre: database-schema voor Supabase.
-- Plak dit in Supabase → SQL Editor → New query, en klik Run.
-- Je kunt het veilig opnieuw draaien: bestaande data blijft staan.

-- ============ Profielen (één per account) ============

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  username text not null unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  avatar_url text,
  bio text check (char_length(bio) <= 280),
  home_city text check (char_length(home_city) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_name_idx on public.profiles (lower(name));

-- Maakt automatisch een profiel aan bij een nieuw account, met de naam uit het registratieformulier.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  display_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1));
  base text := left(regexp_replace(lower(display_name), '[^a-z0-9]+', '', 'g'), 18);
  candidate text;
begin
  if char_length(base) < 3 then base := 'reiziger'; end if;
  loop
    candidate := base || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from profiles where username = candidate);
  end loop;
  insert into profiles (id, name, username) values (new.id, left(display_name, 60), candidate);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts die al bestonden vóór de profielen: alsnog een profiel geven.
insert into public.profiles (id, name, username)
select u.id,
       left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'name'), ''), split_part(u.email, '@', 1)), 60),
       'reiziger' || substr(replace(u.id::text, '-', ''), 1, 8)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;

-- Zoeken op een exact e-mailadres, zonder dat e-mailadressen zelf zichtbaar worden.
create or replace function public.find_profile_by_email(q text)
returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select p.* from profiles p join auth.users u on u.id = p.id
  where auth.uid() is not null and lower(u.email) = lower(trim(q))
$$;

-- Je eigen account verwijderen (reizen die je bezit gaan mee).
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = public as $$
  delete from auth.users where id = auth.uid()
$$;

-- ============ Reizen ============

create table if not exists public.trips (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.trips drop column if exists owner_email;
create index if not exists trips_owner_idx on public.trips (owner, updated_at desc);

-- ============ Delen: medereizigers per reis (op account) ============

-- De oude versie deelde op e-mailadres; die tabel ruimen we op als hij er nog staat.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'trip_members' and column_name = 'email'
  ) then
    drop table public.trip_members cascade;
  end if;
end $$;
drop function if exists public.my_email() cascade;

create table if not exists public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index if not exists trip_members_user_idx on public.trip_members (user_id);

-- Hulpfuncties. "security definer" voorkomt dat de regels van trips en trip_members elkaar eindeloos aanroepen.
create or replace function public.is_trip_owner(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from trips where id = tid and owner = auth.uid())
$$;

create or replace function public.is_trip_member(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from trip_members where trip_id = tid and user_id = auth.uid())
$$;

create or replace function public.can_access_trip(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_trip_owner(tid) or public.is_trip_member(tid)
$$;

create or replace function public.can_access_trip_path(folder text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.can_access_trip(folder::uuid)
    else false
  end
$$;

-- Een medereiziger mag de eigenaar niet veranderen.
create or replace function public.keep_trip_owner() returns trigger
language plpgsql as $$
begin
  new.owner := old.owner;
  return new;
end $$;
drop trigger if exists trips_keep_owner on public.trips;
create trigger trips_keep_owner before update on public.trips
  for each row execute function public.keep_trip_owner();

-- ============ Toegangsregels (RLS) ============

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

-- Profielen: iedereen met een account kan ze zien (voor zoeken); je past alleen je eigen profiel aan.
drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated using (true);
create policy "profiles_update" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "trips_select" on public.trips;
drop policy if exists "trips_insert" on public.trips;
drop policy if exists "trips_update" on public.trips;
drop policy if exists "trips_delete" on public.trips;
create policy "trips_select" on public.trips for select
  using (owner = auth.uid() or public.is_trip_member(id));
create policy "trips_insert" on public.trips for insert
  with check (owner = auth.uid());
create policy "trips_update" on public.trips for update
  using (owner = auth.uid() or public.is_trip_member(id))
  with check (owner = auth.uid() or public.is_trip_member(id));
create policy "trips_delete" on public.trips for delete
  using (owner = auth.uid());

-- Leden: iedereen in de reis ziet wie er meedoet; alleen de eigenaar voegt toe;
-- de eigenaar haalt iemand weg, of je verlaat zelf de reis.
drop policy if exists "members_select" on public.trip_members;
drop policy if exists "members_insert" on public.trip_members;
drop policy if exists "members_delete" on public.trip_members;
create policy "members_select" on public.trip_members for select
  using (public.can_access_trip(trip_id));
create policy "members_insert" on public.trip_members for insert
  with check (public.is_trip_owner(trip_id) and user_id <> auth.uid());
create policy "members_delete" on public.trip_members for delete
  using (public.is_trip_owner(trip_id) or user_id = auth.uid());

-- ============ Live bijwerken (Realtime) ============

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trips'
  ) then
    alter publication supabase_realtime add table public.trips;
  end if;
end $$;

-- ============ Bestanden ============

-- Tickets en bevestigingen: privé, per reis.
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 10485760)
on conflict (id) do nothing;

drop policy if exists "documents_select" on storage.objects;
drop policy if exists "documents_insert" on storage.objects;
drop policy if exists "documents_delete" on storage.objects;
create policy "documents_select" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.can_access_trip_path((storage.foldername(name))[1]));
create policy "documents_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.can_access_trip_path((storage.foldername(name))[1]));
create policy "documents_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.can_access_trip_path((storage.foldername(name))[1]));

-- Profielfoto's: openbaar te bekijken, je beheert alleen je eigen map (<account-id>/…).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "avatars_select" on storage.objects;
drop policy if exists "avatars_insert" on storage.objects;
drop policy if exists "avatars_update" on storage.objects;
drop policy if exists "avatars_delete" on storage.objects;
create policy "avatars_select" on storage.objects for select to authenticated
  using (bucket_id = 'avatars');
create policy "avatars_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars_update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
