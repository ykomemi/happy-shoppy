-- Push notifications
-- Each phone that turns notifications on stores its push address here.
-- The app writes the reminders it wants (birthdays, holidays, note reminders)
-- into `reminders`; every 5 minutes pg_cron calls /api/push-tick on Vercel,
-- which claims the due ones through the functions below and sends them.
-- Nothing secret passes through the app or git: the shared secret and the
-- VAPID keys are created inside the database.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- ── phones ───────────────────────────────────────────────────────────────────
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh     text not null,
  auth       text not null,
  lang       text,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own subscriptions" on public.push_subscriptions;
create policy "own subscriptions" on public.push_subscriptions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── reminders the app schedules ──────────────────────────────────────────────
create table if not exists public.reminders (
  id         text primary key,            -- stable key from the app, e.g. bday:<item>:2027-03-14
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  kind       text not null,
  fire_at    timestamptz not null,
  title      text not null,
  body       text,
  url        text,
  sent_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reminders_due on public.reminders (fire_at) where sent_at is null;
alter table public.reminders enable row level security;
drop policy if exists "own reminders" on public.reminders;
create policy "own reminders" on public.reminders
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Note reminders on family notes
alter table public.items add column if not exists remind_at timestamptz;

-- ── server-only config (no policies: invisible to the app) ───────────────────
create table if not exists public.push_config (
  id            int primary key default 1 check (id = 1),
  secret        text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  vapid_public  text,
  vapid_private text
);
alter table public.push_config enable row level security;
insert into public.push_config (id) values (1) on conflict do nothing;

create or replace function public.push_check(p_secret text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or not exists (select 1 from push_config where secret = p_secret) then
    raise exception 'denied' using errcode = '42501';
  end if;
end $$;

-- The public key is public by design (the app needs it to subscribe)
create or replace function public.vapid_public_key() returns text
language sql security definer set search_path = public stable as $$
  select vapid_public from push_config where id = 1
$$;

create or replace function public.push_vapid(p_secret text) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform push_check(p_secret);
  return (select json_build_object('public', vapid_public, 'private', vapid_private) from push_config where id = 1);
end $$;

create or replace function public.push_store_vapid(p_secret text, p_public text, p_private text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform push_check(p_secret);
  update push_config set vapid_public = p_public, vapid_private = p_private where id = 1 and vapid_private is null;
end $$;

-- Claims due reminders (marks them sent) and returns one row per phone.
-- Reminders more than 12 hours late are dropped rather than sent.
create or replace function public.push_claim_due(p_secret text)
returns table (id text, title text, body text, url text, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform push_check(p_secret);
  update reminders r set sent_at = now()
   where r.sent_at is null and r.fire_at < now() - interval '12 hours';
  return query
    with due as (
      update reminders r set sent_at = now()
       where r.id in (select r2.id from reminders r2
                       where r2.sent_at is null and r2.fire_at <= now()
                       order by r2.fire_at limit 500
                       for update skip locked)
      returning r.id, r.user_id, r.title, r.body, r.url
    )
    select d.id, d.title, d.body, d.url, s.endpoint, s.p256dh, s.auth
      from due d join push_subscriptions s on s.user_id = d.user_id;
end $$;

create or replace function public.push_drop_subscriptions(p_secret text, p_endpoints text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform push_check(p_secret);
  delete from push_subscriptions where endpoint = any(p_endpoints);
end $$;

revoke all on function public.push_check(text) from public, anon, authenticated;
grant execute on function public.vapid_public_key() to anon, authenticated;
grant execute on function public.push_vapid(text), public.push_store_vapid(text, text, text),
  public.push_claim_due(text), public.push_drop_subscriptions(text, text[]) to anon, authenticated;

-- ── every 5 minutes ──────────────────────────────────────────────────────────
select cron.unschedule('listas-push-tick') where exists (select 1 from cron.job where jobname = 'listas-push-tick');
select cron.schedule('listas-push-tick', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://happy-shoppy.vercel.app/api/push-tick',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-push-secret', (select secret from public.push_config where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
$job$);
