-- Copy Checker queue (23 Dec 2026, raj: "request jyada aa jaye to queue me
-- add kar dena"). Sequential processing protects the dedicated Gemini
-- copy-check key's rate limits; quality over speed.
-- Uploaded files live in the private storage bucket below (service-role
-- only, no public policies); this table holds status/position/result.
-- Frontend never touches this table directly: the copy-checker edge
-- function (service role) enqueues, processes and reports status.

create table if not exists public.copy_check_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  paper text not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'done', 'failed')),
  storage_path text,
  result text,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists copy_check_queue_status_created_idx
  on public.copy_check_queue (status, created_at);
create index if not exists copy_check_queue_user_idx
  on public.copy_check_queue (user_id, status);

alter table public.copy_check_queue enable row level security;
-- No public policies on purpose: service-role access only.

insert into storage.buckets (id, name, public)
values ('copy-check-queue', 'copy-check-queue', false)
on conflict (id) do nothing;
-- No storage policies: private bucket, service-role access only.

-- Claim the oldest pending job, but only when nothing else is processing
-- (strictly sequential). p_job: claim only that job, and only if it is the
-- oldest pending one (inline fast path must not jump the queue).
-- Stale 'processing' rows (worker killed by wall-clock limit) are recycled
-- to pending up to 3 attempts, then failed honestly.
create or replace function public.claim_copy_check_job(p_job uuid default null)
returns setof public.copy_check_queue
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.copy_check_queue
     set status = 'pending', started_at = null, attempts = attempts + 1
   where status = 'processing'
     and started_at < now() - interval '8 minutes'
     and attempts < 3;
  update public.copy_check_queue
     set status = 'failed', finished_at = now(),
         error = 'Checking me bahut time lag gaya. Dobara try karo. (Checking timed out — please try again.)'
   where status = 'processing'
     and started_at < now() - interval '8 minutes';

  if exists (select 1 from public.copy_check_queue where status = 'processing') then
    return;
  end if;

  return query
  update public.copy_check_queue q
     set status = 'processing', started_at = now()
   where q.id = (
     select id from public.copy_check_queue
      where status = 'pending'
        and (p_job is null or id = p_job)
        and created_at = (select min(created_at) from public.copy_check_queue where status = 'pending')
      order by created_at
      limit 1
      for update skip locked
   )
  returning q.*;
end;
$$;

revoke all on function public.claim_copy_check_job(uuid) from public, anon, authenticated;
grant execute on function public.claim_copy_check_job(uuid) to service_role;
