-- Ideas list: stage (idea / doing; done uses items.done) and family votes.

alter table public.items add column if not exists stage text check (stage is null or stage in ('idea', 'doing'));

alter table public.items   drop constraint if exists items_list_type_check;
alter table public.items   add  constraint items_list_type_check
  check (list_type in ('shopping', 'travel', 'notes', 'expenses', 'birthdays', 'holidays', 'ideas'));
alter table public.history drop constraint if exists history_list_type_check;
alter table public.history add  constraint history_list_type_check
  check (list_type in ('shopping', 'travel', 'notes', 'expenses', 'birthdays', 'holidays', 'ideas'));

-- One 👍 per person per idea; only family members see or vote on their family's ideas
create table if not exists public.idea_votes (
  item_id    uuid not null references public.items (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, user_id)
);
alter table public.idea_votes enable row level security;

drop policy if exists "family sees votes" on public.idea_votes;
create policy "family sees votes" on public.idea_votes for select to authenticated
  using (exists (select 1 from public.items i where i.id = item_id and i.family_id = public.my_family_id()));

drop policy if exists "vote in your family" on public.idea_votes;
create policy "vote in your family" on public.idea_votes for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.items i where i.id = item_id and i.family_id = public.my_family_id() and i.list_type = 'ideas'));

drop policy if exists "take back your vote" on public.idea_votes;
create policy "take back your vote" on public.idea_votes for delete to authenticated
  using (user_id = auth.uid());

-- live updates when someone votes
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'idea_votes') then
    alter publication supabase_realtime add table public.idea_votes;
  end if;
end $$;
