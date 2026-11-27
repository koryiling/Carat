-- =====================================================================
-- Carat 克拉岛 · 阶段 1：账号与资料
-- 用法：Supabase 左侧 SQL Editor → New query → 贴上整份 → Run（可重复执行）
-- 登录方式：用户名 + 密码（内部以 用户名@carat.app 作为 Supabase 邮箱，玩家看不到）
-- =====================================================================

-- 1) 用户资料（公开资料：所有人可看；本人只能改允许修改的字段）
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text not null unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  display_id    text not null unique check (display_id ~ '^[0-9]{5}$'),
  nickname      text not null check (char_length(nickname) between 1 and 20),
  avatar_url    text,
  signature     text not null default '' check (char_length(signature) <= 60),
  gender        text check (gender in ('M', 'F')),
  birthday      jsonb,
  region        text not null default '',
  profile_done  boolean not null default false,
  status        text not null default 'active' check (status in ('active', 'banned')),
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

-- 2) 钱包（克拉金以「分」存储；不允许负数；只有服务器函数能改）
create table if not exists public.wallets (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  rm_cents   bigint not null default 0 check (rm_cents >= 0),
  coins      bigint not null default 0 check (coins >= 0),
  updated_at timestamptz not null default now()
);

-- 3) 永久账单（只追加，不修改、不删除）
create table if not exists public.ledger (
  id            bigserial primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  wallet        text not null check (wallet in ('rm', 'coin')),
  amount        bigint not null,
  balance_after bigint not null,
  category      text not null,
  meta          jsonb not null default '{}'::jsonb,
  tx_id         text,
  created_at    timestamptz not null default now()
);
create index if not exists ledger_user_idx on public.ledger (user_id, created_at desc);

-- 4) 管理员（角色 / 权限 / 管理范围）
create table if not exists public.admin_accounts (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  roles      text[] not null,
  perms      text[] not null default '{}',
  scope      jsonb not null default '{}'::jsonb,
  status     text not null default 'active' check (status in ('active', 'suspended')),
  added_by   uuid,
  created_at timestamptz not null default now()
);

-- 5) 随机 5 位数用户 ID（不重复，避开 11111、12345 这类易记号）
create or replace function public.gen_display_id() returns text
language plpgsql as $$
declare n text;
begin
  loop
    n := (10000 + floor(random() * 90000))::int::text;
    exit when not exists (select 1 from public.profiles where display_id = n)
      and n !~ '^(\d)\1{3}' and n !~ '(\d)\1{3}$'
      and position(n in '0123456789') = 0 and position(n in '9876543210') = 0;
  end loop;
  return n;
end $$;

-- 6) 注册时自动建立资料、钱包、新人福利（RM500 克拉金 / 0 币币）
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uname text := coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1));
  nick  text := coalesce(nullif(new.raw_user_meta_data ->> 'nickname', ''), uname);
begin
  insert into public.profiles (id, username, display_id, nickname) values (new.id, uname, public.gen_display_id(), left(nick, 20));
  insert into public.wallets (user_id, rm_cents, coins) values (new.id, 50000, 0);
  insert into public.ledger (user_id, wallet, amount, balance_after, category, meta) values (new.id, 'rm', 50000, 50000, 'init', '{"note":"new_user_bonus"}');
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- 7) 安全规则（RLS）
alter table public.profiles       enable row level security;
alter table public.wallets        enable row level security;
alter table public.ledger         enable row level security;
alter table public.admin_accounts enable row level security;

drop policy if exists "profiles: everyone can read" on public.profiles;
create policy "profiles: everyone can read" on public.profiles for select using (true);
drop policy if exists "profiles: owner can update" on public.profiles;
create policy "profiles: owner can update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
-- 只允许本人修改这些字段（用户名、ID、状态不能自己改）
revoke update on public.profiles from anon, authenticated;
grant update (nickname, avatar_url, signature, gender, birthday, region, profile_done, last_login_at) on public.profiles to authenticated;

drop policy if exists "wallets: owner can read" on public.wallets;
create policy "wallets: owner can read" on public.wallets for select using (auth.uid() = user_id);
drop policy if exists "ledger: owner can read" on public.ledger;
create policy "ledger: owner can read" on public.ledger for select using (auth.uid() = user_id);
drop policy if exists "admins: self can read" on public.admin_accounts;
create policy "admins: self can read" on public.admin_accounts for select using (auth.uid() = user_id);
-- 钱包、账单、管理员表：前端一律不能直接写入（之后由服务器函数处理扣款 / 发放 / 任命）

-- =====================================================================
-- 8) 建立管理员（先在网页上用 adminyue 注册一次，再执行下面这一句）
-- insert into public.admin_accounts (user_id, roles) select id, array['super'] from public.profiles where username = 'adminyue' on conflict (user_id) do update set roles = excluded.roles, status = 'active';
-- =====================================================================
