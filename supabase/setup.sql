-- ============================================================
-- VOLTEX-Q AI — إعداد جداول Supabase للمزامنة بين الأجهزة
-- نفّذ هذا الملف مرة واحدة في: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- 1) جدول العملاء (الحسابات والأرصدة)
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
create index if not exists voltex_users_email_idx on public.voltex_users (lower(email));

-- 2) جدول الإحالات
create table if not exists public.voltex_referrals (
    id text primary key,
    referrer_id text,
    referred_user_id text,
    capital numeric default 0,
    is_active boolean default false,
    payload jsonb,
    updated_at timestamptz default now()
);

-- 3) جدول دفعات الصفقات الآلية
create table if not exists public.voltex_trade_batches (
    batch_id text primary key,
    user_id text,
    date_key text,
    profit_amount numeric default 0,
    verification_hash text,
    payload jsonb
);

-- 4) جدول محادثات الدردشة
create table if not exists public.voltex_chats (
    user_id text primary key,
    payload jsonb,
    updated_at timestamptz default now()
);

-- 5) سجل عمليات الأدمن
create table if not exists public.voltex_admin_logs (
    id bigserial primary key,
    payload jsonb,
    created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- سياسات الوصول (RLS)
-- التطبيق يعمل من المتصفح مباشرة بدون خادم، لذا يحتاج مفتاح
-- anon إلى قراءة وكتابة هذه الجداول الخمسة فقط.
-- ------------------------------------------------------------
alter table public.voltex_users enable row level security;
alter table public.voltex_referrals enable row level security;
alter table public.voltex_trade_batches enable row level security;
alter table public.voltex_chats enable row level security;
alter table public.voltex_admin_logs enable row level security;

drop policy if exists voltex_users_all on public.voltex_users;
create policy voltex_users_all on public.voltex_users
    for all to anon, authenticated using (true) with check (true);

drop policy if exists voltex_referrals_all on public.voltex_referrals;
create policy voltex_referrals_all on public.voltex_referrals
    for all to anon, authenticated using (true) with check (true);

drop policy if exists voltex_trade_batches_all on public.voltex_trade_batches;
create policy voltex_trade_batches_all on public.voltex_trade_batches
    for all to anon, authenticated using (true) with check (true);

drop policy if exists voltex_chats_all on public.voltex_chats;
create policy voltex_chats_all on public.voltex_chats
    for all to anon, authenticated using (true) with check (true);

drop policy if exists voltex_admin_logs_all on public.voltex_admin_logs;
create policy voltex_admin_logs_all on public.voltex_admin_logs
    for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.voltex_users to anon, authenticated;
grant select, insert, update, delete on public.voltex_referrals to anon, authenticated;
grant select, insert, update, delete on public.voltex_trade_batches to anon, authenticated;
grant select, insert, update, delete on public.voltex_chats to anon, authenticated;
grant select, insert, update, delete on public.voltex_admin_logs to anon, authenticated;
grant usage, select on sequence public.voltex_admin_logs_id_seq to anon, authenticated;

-- ------------------------------------------------------------
-- التحديث اللحظي (اختياري): يجعل لوحة الأدمن تتحدّث فورًا عند
-- تسجيل عميل جديد من جهاز آخر. التطبيق يحدّث نفسه كل 15 ثانية حتى بدونه.
-- ------------------------------------------------------------
do $$
declare
    t text;
begin
    foreach t in array array['voltex_users', 'voltex_referrals', 'voltex_trade_batches', 'voltex_chats']
    loop
        if not exists (
            select 1 from pg_publication_tables
            where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
        ) then
            execute format('alter publication supabase_realtime add table public.%I', t);
        end if;
    end loop;
end $$;
