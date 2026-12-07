-- AI usage limits
-- Voice and photo reading now goes through /api/ai on the server, which
-- holds the OpenAI key. Each person may make up to 60 requests an hour and
-- 300 a day; the server asks this function before every request.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  hour    timestamptz not null,
  count   int not null default 0,
  primary key (user_id, hour)
);
alter table public.ai_usage enable row level security;   -- no policies: only the function below touches it

create or replace function public.ai_take_quota() returns json
language plpgsql security definer set search_path = public as $$
declare h timestamptz := date_trunc('hour', now()); used_hour int; used_day int;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select coalesce(sum(count), 0) into used_day from ai_usage where user_id = auth.uid() and hour > now() - interval '24 hours';
  select coalesce(count, 0) into used_hour from ai_usage where user_id = auth.uid() and hour = h;
  used_hour := coalesce(used_hour, 0);
  if used_hour >= 60 or used_day >= 300 then
    return json_build_object('ok', false, 'hour', used_hour, 'day', used_day);
  end if;
  insert into ai_usage (user_id, hour, count) values (auth.uid(), h, 1)
  on conflict (user_id, hour) do update set count = ai_usage.count + 1;
  delete from ai_usage where hour < now() - interval '3 days';
  return json_build_object('ok', true, 'hour', used_hour + 1, 'day', used_day + 1);
end $$;

revoke all on function public.ai_take_quota() from public, anon;
grant execute on function public.ai_take_quota() to authenticated;
