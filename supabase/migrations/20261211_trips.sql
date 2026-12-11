-- Travel: one list per trip. A trip has a destination (with coordinates for the weather), dates and
-- an optional description; travel items point at their trip. Only adds: existing travel items keep
-- trip_id null and show up as an untitled trip until it gets a destination.

create table if not exists public.trips (
  id           uuid primary key default gen_random_uuid(),
  family_id    text not null references public.families (id) on delete cascade,
  destination  text not null default '' check (char_length(destination) <= 120),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  lat          double precision check (lat is null or lat between -90 and 90),
  lon          double precision check (lon is null or lon between -180 and 180),
  start_date   date,
  end_date     date check (end_date is null or start_date is null or end_date >= start_date),
  note         text check (note is null or char_length(note) <= 500),
  created_by   text,
  created_at   timestamptz not null default now()
);
create index if not exists trips_family_idx on public.trips (family_id, start_date);
alter table public.trips enable row level security;

drop policy if exists "family trips" on public.trips;
create policy "family trips" on public.trips for all to authenticated
  using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

-- a travel item belongs to a trip; deleting the trip deletes its items
alter table public.items add column if not exists trip_id uuid references public.trips (id) on delete cascade;
create index if not exists items_trip_idx on public.items (trip_id) where trip_id is not null;

-- an item can only point at a trip of its own family
create or replace function public.items_trip_same_family() returns trigger language plpgsql set search_path = public as $$
begin
  if new.trip_id is not null and not exists (select 1 from public.trips t where t.id = new.trip_id and t.family_id = new.family_id) then
    raise exception 'trip belongs to another family';
  end if;
  return new;
end $$;
drop trigger if exists items_trip_same_family on public.items;
create trigger items_trip_same_family before insert or update of trip_id, family_id on public.items
  for each row execute function public.items_trip_same_family();

-- live updates when someone adds or edits a trip
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'trips') then
    alter publication supabase_realtime add table public.trips;
  end if;
end $$;
