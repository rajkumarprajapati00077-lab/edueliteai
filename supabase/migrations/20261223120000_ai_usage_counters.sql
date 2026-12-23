-- Fix 3 (23 Dec 2026): daily AI usage counters for the free-provider chain.
-- ai_usage: successful calls per provider per day (UTC), for quota watching.
-- ai_user_usage: successful calls per user/feature/day, for per-user caps
-- (tutor cap enforced in the chat edge function; copy-checker keeps its
-- existing 1-free-check rule). RLS on, no public policies: only the
-- service role (edge functions) can read/write via the RPCs below.

create table if not exists public.ai_usage (
  provider text not null,
  day date not null default current_date,
  count integer not null default 0,
  primary key (provider, day)
);

create table if not exists public.ai_user_usage (
  user_id uuid not null,
  feature text not null,
  day date not null default current_date,
  count integer not null default 0,
  primary key (user_id, feature, day)
);

alter table public.ai_usage enable row level security;
alter table public.ai_user_usage enable row level security;
-- Intentionally no policies: anon/authenticated get nothing; service role
-- bypasses RLS.

create or replace function public.increment_ai_usage(p_provider text)
returns integer
language sql
security definer
set search_path = public
as $$
  insert into public.ai_usage (provider, day, count)
  values (p_provider, current_date, 1)
  on conflict (provider, day)
  do update set count = public.ai_usage.count + 1
  returning count;
$$;

create or replace function public.increment_ai_user_usage(p_user uuid, p_feature text)
returns integer
language sql
security definer
set search_path = public
as $$
  insert into public.ai_user_usage (user_id, feature, day, count)
  values (p_user, p_feature, current_date, 1)
  on conflict (user_id, feature, day)
  do update set count = public.ai_user_usage.count + 1
  returning count;
$$;

revoke execute on function public.increment_ai_usage(text) from public, anon, authenticated;
revoke execute on function public.increment_ai_user_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.increment_ai_usage(text) to service_role;
grant execute on function public.increment_ai_user_usage(uuid, text) to service_role;
