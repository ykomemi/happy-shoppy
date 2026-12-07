-- Real families
-- Until now every signed-in user could read and change every family row.
-- From here, family data is visible only to that family's members, people
-- join with an invite code, and each person belongs to one family.

-- ── tables ───────────────────────────────────────────────────────────────────
alter table public.families add column if not exists name text;
alter table public.families add column if not exists created_by uuid references auth.users on delete set null;

create table if not exists public.family_members (
  family_id    text not null references public.families (id) on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  display_name text,
  joined_at    timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id)                                   -- one family per person (for now)
);

create table if not exists public.family_invites (
  code       text primary key,
  family_id  text not null references public.families (id) on delete cascade,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

-- ── helper: the caller's family (security definer avoids policy recursion) ──
create or replace function public.my_family_id() returns text
language sql security definer set search_path = public stable as $$
  select family_id from family_members where user_id = auth.uid()
$$;

-- ── row level security ───────────────────────────────────────────────────────
alter table public.families       enable row level security;
alter table public.items          enable row level security;
alter table public.history        enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invites enable row level security;   -- no policies: RPC only

drop policy if exists "Allow all for authenticated users" on public.families;
drop policy if exists "Allow all for authenticated users" on public.items;
drop policy if exists "Allow all for authenticated users" on public.history;

drop policy if exists "family members read their family" on public.families;
create policy "family members read their family" on public.families
  for select to authenticated using (id = public.my_family_id());

drop policy if exists "family members" on public.items;
create policy "family members" on public.items
  for all to authenticated using (family_id = public.my_family_id()) with check (family_id = public.my_family_id());

drop policy if exists "family members" on public.history;
create policy "family members" on public.history
  for all to authenticated using (family_id = public.my_family_id()) with check (family_id = public.my_family_id());

drop policy if exists "see your family" on public.family_members;
create policy "see your family" on public.family_members
  for select to authenticated using (family_id = public.my_family_id());

-- ── actions (all checks happen here) ─────────────────────────────────────────
create or replace function public.my_family() returns json
language sql security definer set search_path = public stable as $$
  select json_build_object('id', f.id, 'name', f.name, 'role', m.role)
    from family_members m join families f on f.id = m.family_id
   where m.user_id = auth.uid()
$$;

create or replace function public._member_name(p_user uuid) returns text
language sql security definer set search_path = public, auth stable as $$
  select coalesce(nullif(raw_user_meta_data->>'full_name', ''), nullif(raw_user_meta_data->>'name', ''), split_part(email, '@', 1))
    from auth.users where id = p_user
$$;

create or replace function public.create_family(p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare fid text; nm text := nullif(trim(p_name), '');
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if exists (select 1 from family_members where user_id = auth.uid()) then
    raise exception 'already_in_family' using errcode = 'P0001';
  end if;
  if nm is null or length(nm) > 60 then raise exception 'bad_name' using errcode = 'P0001'; end if;
  fid := 'fam_' || encode(extensions.gen_random_bytes(9), 'hex');
  insert into families (id, name, created_by) values (fid, nm, auth.uid());
  insert into family_members (family_id, user_id, role, display_name) values (fid, auth.uid(), 'owner', _member_name(auth.uid()));
  return json_build_object('id', fid, 'name', nm, 'role', 'owner');
end $$;

create or replace function public.rename_family(p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare nm text := nullif(trim(p_name), '');
begin
  if nm is null or length(nm) > 60 then raise exception 'bad_name' using errcode = 'P0001'; end if;
  update families set name = nm
   where id = (select family_id from family_members where user_id = auth.uid() and role = 'owner');
  if not found then raise exception 'not_owner' using errcode = '42501'; end if;
end $$;

-- 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L)
create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = public as $$
declare fid text := my_family_id(); c text; alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea; i int;
begin
  if fid is null then raise exception 'no_family' using errcode = '42501'; end if;
  loop
    b := extensions.gen_random_bytes(8); c := '';
    for i in 0..7 loop c := c || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1); end loop;
    exit when not exists (select 1 from family_invites where code = c);
  end loop;
  delete from family_invites where expires_at < now();
  insert into family_invites (code, family_id, created_by) values (c, fid, auth.uid());
  return c;
end $$;

-- What someone opening an invite link may see: the family's name and size
create or replace function public.invite_info(p_code text) returns json
language sql security definer set search_path = public stable as $$
  select json_build_object('family', f.name, 'members', (select count(*) from family_members m where m.family_id = f.id),
                           'mine', f.id = my_family_id())
    from family_invites i join families f on f.id = i.family_id
   where i.code = upper(trim(p_code)) and i.expires_at > now()
$$;

create or replace function public.leave_family() returns void
language plpgsql security definer set search_path = public as $$
declare fid text := my_family_id(); was_owner boolean;
begin
  if fid is null then return; end if;
  select role = 'owner' into was_owner from family_members where user_id = auth.uid();
  delete from family_members where user_id = auth.uid();
  if not exists (select 1 from family_members where family_id = fid) then
    -- last one out: the family's lists go with it
    delete from items where family_id = fid;
    delete from history where family_id = fid;
    delete from families where id = fid;
  elsif was_owner then
    update family_members set role = 'owner'
     where user_id = (select user_id from family_members where family_id = fid order by joined_at limit 1);
  end if;
end $$;

create or replace function public.join_family(p_code text, p_leave_current boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare inv family_invites; f families;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select * into inv from family_invites where code = upper(trim(p_code)) and expires_at > now();
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if inv.family_id = my_family_id() then
    select * into f from families where id = inv.family_id;
    return json_build_object('id', f.id, 'name', f.name, 'role', (select role from family_members where user_id = auth.uid()));
  end if;
  if my_family_id() is not null then
    if not p_leave_current then raise exception 'already_in_family' using errcode = 'P0001'; end if;
    perform leave_family();
  end if;
  insert into family_members (family_id, user_id, role, display_name) values (inv.family_id, auth.uid(), 'member', _member_name(auth.uid()));
  select * into f from families where id = inv.family_id;
  return json_build_object('id', f.id, 'name', f.name, 'role', 'member');
end $$;

create or replace function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare fid text := my_family_id();
begin
  if p_user = auth.uid() then raise exception 'use_leave' using errcode = 'P0001'; end if;
  if not exists (select 1 from family_members where user_id = auth.uid() and family_id = fid and role = 'owner') then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  delete from family_members where family_id = fid and user_id = p_user;
end $$;

revoke all on function public.my_family_id(), public.my_family(), public._member_name(uuid), public.create_family(text),
  public.rename_family(text), public.create_invite(), public.invite_info(text), public.leave_family(),
  public.join_family(text, boolean), public.remove_member(uuid) from public, anon;
revoke all on function public._member_name(uuid) from authenticated;
grant execute on function public.my_family_id(), public.my_family(), public.create_family(text), public.rename_family(text),
  public.create_invite(), public.invite_info(text), public.leave_family(), public.join_family(text, boolean),
  public.remove_member(uuid) to authenticated;

-- ── your existing family ─────────────────────────────────────────────────────
-- The existing family keeps its lists. Its accounts become members; the
-- first account created is the owner.
insert into public.families (id) values ('family_komemi') on conflict do nothing;
update public.families set name = coalesce(name, 'Familia Komemi'),
  created_by = coalesce(created_by, (select id from auth.users order by created_at limit 1))
 where id = 'family_komemi';
insert into public.family_members (family_id, user_id, role, display_name)
select 'family_komemi', u.id,
       case when row_number() over (order by u.created_at) = 1 then 'owner' else 'member' end,
       public._member_name(u.id)
  from auth.users u
on conflict do nothing;
