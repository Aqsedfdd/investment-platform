-- VOLTEX-Q AI — central storage schema (Supabase / Postgres)
-- Run this whole file once in the Supabase SQL editor of your project.

create table if not exists public.voltex_users (
  id text primary key,
  email text not null,
  name text,
  password text,
  capital numeric default 0,
  shares numeric default 0,
  profit numeric default 0,
  total_deposits numeric default 0,
  total_withdrawals numeric default 0,
  referred_by text,
  promo_claimed boolean default false,
  payload jsonb,
  updated_at timestamptz default now()
);

create table if not exists public.voltex_referrals (
  id text primary key,
  referrer_id text,
  referred_user_id text,
  capital numeric default 0,
  is_active boolean default false,
  payload jsonb,
  updated_at timestamptz default now()
);

create table if not exists public.voltex_trade_batches (
  batch_id text primary key,
  user_id text,
  date_key text,
  profit_amount numeric default 0,
  verification_hash text,
  payload jsonb,
  created_at timestamptz default now()
);

create table if not exists public.voltex_chats (
  user_id text primary key,
  payload jsonb,
  updated_at timestamptz default now()
);

create table if not exists public.voltex_admin_logs (
  id bigserial primary key,
  payload jsonb,
  created_at timestamptz default now()
);

-- The web app runs fully in the browser and talks to Postgres with the public
-- (anon) key, so these tables must be readable and writable for the anon role.
alter table public.voltex_users enable row level security;
alter table public.voltex_referrals enable row level security;
alter table public.voltex_trade_batches enable row level security;
alter table public.voltex_chats enable row level security;
alter table public.voltex_admin_logs enable row level security;

drop policy if exists voltex_users_anon_all on public.voltex_users;
create policy voltex_users_anon_all on public.voltex_users
  for all to anon using (true) with check (true);

drop policy if exists voltex_referrals_anon_all on public.voltex_referrals;
create policy voltex_referrals_anon_all on public.voltex_referrals
  for all to anon using (true) with check (true);

drop policy if exists voltex_trade_batches_anon_all on public.voltex_trade_batches;
create policy voltex_trade_batches_anon_all on public.voltex_trade_batches
  for all to anon using (true) with check (true);

drop policy if exists voltex_chats_anon_all on public.voltex_chats;
create policy voltex_chats_anon_all on public.voltex_chats
  for all to anon using (true) with check (true);

drop policy if exists voltex_admin_logs_anon_all on public.voltex_admin_logs;
create policy voltex_admin_logs_anon_all on public.voltex_admin_logs
  for all to anon using (true) with check (true);

-- Live updates for the admin panel.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'voltex_users'
  ) then
    alter publication supabase_realtime add table public.voltex_users;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'voltex_referrals'
  ) then
    alter publication supabase_realtime add table public.voltex_referrals;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'voltex_chats'
  ) then
    alter publication supabase_realtime add table public.voltex_chats;
  end if;
end $$;
