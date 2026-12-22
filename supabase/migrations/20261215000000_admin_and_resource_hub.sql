alter table public.profiles add column if not exists email text;

update public.profiles p
set email = u.email
from auth.users u
where p.user_id = u.id and p.email is null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, display_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = public
as $$
  select lower(coalesce(auth.jwt()->>'email', '')) =
    'rajkumar.prajapati00077@gmail.com';
$$;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null default 'Full Platform Access',
  status text not null default 'active',
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_status_check check (status in ('active', 'expired', 'cancelled'))
);

alter table public.subscriptions enable row level security;

create policy "subscriptions select own or admin"
on public.subscriptions for select
using (auth.uid() = user_id or public.is_admin());

create policy "subscriptions admin write"
on public.subscriptions for all
using (public.is_admin())
with check (public.is_admin());

create trigger subscriptions_touch_updated_at
before update on public.subscriptions
for each row execute function public.touch_updated_at();

create table if not exists public.resource_catalog (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  course text not null,
  level text not null,
  subject text not null,
  chapter text not null default '',
  resource_type text not null default 'PDF',
  access_tier text not null default 'free',
  file_path text,
  external_url text,
  source text not null default 'EduElite',
  is_published boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint resource_catalog_type_check check (resource_type in ('PDF', 'EBOOK', 'NOTES', 'PAPER')),
  constraint resource_catalog_access_check check (access_tier in ('free', 'pro'))
);

alter table public.resource_catalog enable row level security;

create policy "resource catalog public read"
on public.resource_catalog for select
using (is_published = true or public.is_admin());

create policy "resource catalog admin write"
on public.resource_catalog for all
using (public.is_admin())
with check (public.is_admin());

create trigger resource_catalog_touch_updated_at
before update on public.resource_catalog
for each row execute function public.touch_updated_at();

create index resource_catalog_filters_idx
on public.resource_catalog(course, level, subject, access_tier, is_published);

insert into storage.buckets (id, name, public)
values ('resource-files', 'resource-files', true)
on conflict (id) do nothing;

create policy "resource files public read"
on storage.objects for select
using (bucket_id = 'resource-files');

create policy "resource files admin upload"
on storage.objects for insert
with check (bucket_id = 'resource-files' and public.is_admin());

create policy "resource files admin update"
on storage.objects for update
using (bucket_id = 'resource-files' and public.is_admin())
with check (bucket_id = 'resource-files' and public.is_admin());

create policy "resource files admin delete"
on storage.objects for delete
using (bucket_id = 'resource-files' and public.is_admin());

create policy "profiles admin read"
on public.profiles for select
using (public.is_admin());

create policy "notes admin read"
on public.notes for select
using (public.is_admin());

create policy "copy checks admin read"
on public.copy_checks for select
using (public.is_admin());

create policy "conversations admin read"
on public.conversations for select
using (public.is_admin());

create policy "messages admin read"
on public.messages for select
using (public.is_admin());

create policy "study targets admin read"
on public.study_targets for select
using (public.is_admin());

create policy "daily goal admin read"
on public.daily_goal_log for select
using (public.is_admin());
