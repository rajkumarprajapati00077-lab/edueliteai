alter table public.profiles
  add column if not exists account_status text not null default 'active';

alter table public.profiles
  drop constraint if exists profiles_account_status_check;

alter table public.profiles
  add constraint profiles_account_status_check
  check (account_status in ('active', 'suspended', 'disabled'));

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  price_paise integer not null check (price_paise >= 0),
  currency text not null default 'INR',
  duration_days integer,
  description text not null default '',
  benefits jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscription_plans enable row level security;

create policy "subscription plans public read"
on public.subscription_plans for select
using (is_active = true or public.is_admin());

create policy "subscription plans admin write"
on public.subscription_plans for all
using (public.is_admin())
with check (public.is_admin());

create trigger subscription_plans_touch_updated_at
before update on public.subscription_plans
for each row execute function public.touch_updated_at();

insert into public.subscription_plans (name, slug, price_paise, duration_days, description, benefits, sort_order)
values
  ('Full Platform Access', 'full-platform', 9900, null, 'One-time access to the complete EduElite platform.', '["Complete Notes Hub","Pro study tools","Full platform access"]'::jsonb, 1),
  ('Monthly Pro', 'monthly-pro', 4900, 30, 'A focused month of Pro study tools.', '["Pro study tools","Monthly access","Priority features"]'::jsonb, 2),
  ('One Attempt', 'one-attempt', 24900, 365, 'Focused support for one exam attempt.', '["Copy-checking access","Attempt-focused tools","Detailed study support"]'::jsonb, 3)
on conflict (slug) do update set
  name = excluded.name,
  price_paise = excluded.price_paise,
  duration_days = excluded.duration_days,
  description = excluded.description,
  benefits = excluded.benefits,
  sort_order = excluded.sort_order;

alter table public.subscriptions
  add column if not exists plan_id uuid references public.subscription_plans(id);

delete from public.subscriptions duplicate
using (
  select
    id,
    row_number() over (
      partition by user_id
      order by
        case when status = 'active' then 0 else 1 end,
        created_at desc,
        id desc
    ) as duplicate_rank
  from public.subscriptions
) ranked
where duplicate.id = ranked.id
  and ranked.duplicate_rank > 1;

create unique index if not exists subscriptions_user_id_unique
on public.subscriptions(user_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.subscription_plans(id),
  provider text not null default 'razorpay',
  provider_order_id text,
  provider_payment_id text,
  provider_signature text,
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null default 'INR',
  status text not null default 'pending',
  payment_method text,
  utr text,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_status_check
    check (status in ('pending', 'processing', 'paid', 'failed', 'refunded', 'cancelled', 'manual_review'))
);

create unique index if not exists payments_provider_order_id_unique
on public.payments(provider_order_id)
where provider_order_id is not null;

create unique index if not exists payments_provider_payment_id_unique
on public.payments(provider_payment_id)
where provider_payment_id is not null;

alter table public.payments enable row level security;

create policy "payments select own or admin"
on public.payments for select
using (auth.uid() = user_id or public.is_admin());

create policy "payments admin write"
on public.payments for all
using (public.is_admin())
with check (public.is_admin());

create trigger payments_touch_updated_at
before update on public.payments
for each row execute function public.touch_updated_at();

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id),
  target_user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_logs enable row level security;

create policy "audit logs admin read"
on public.audit_logs for select
using (public.is_admin());

create policy "audit logs admin insert"
on public.audit_logs for insert
with check (public.is_admin());

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

create policy "app settings admin read"
on public.app_settings for select
using (public.is_admin());

create policy "app settings admin write"
on public.app_settings for all
using (public.is_admin())
with check (public.is_admin());

create trigger app_settings_touch_updated_at
before update on public.app_settings
for each row execute function public.touch_updated_at();

insert into public.app_settings (key, value)
values
  ('payment', '{"provider":"razorpay","fampay_upi":"9509565784@fam","manual_review":true}'::jsonb),
  ('platform', '{"maintenance":false,"support_email":"axoflyr@proton.me"}'::jsonb)
on conflict (key) do nothing;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'subscriptions'
  ) then
    execute 'alter publication supabase_realtime add table public.subscriptions';
  end if;
end $$;
