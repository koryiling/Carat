-- =====================================================================
-- Carat 克拉岛 · 阶段 3：开厅申请 / 房间 / 房间聊天 上云（所有设备共享 + 实时）
-- 用法：SQL Editor → New query → 贴上整份 → Run（可重复执行）
-- =====================================================================

-- 1) 开厅申请：本人提交；本人和有审核权限的 Admin 可看；只有 Admin 能审核
create table if not exists public.room_apps (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 30),
  reason        text not null default '' check (char_length(reason) <= 200),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text not null default '',
  room_id       text,
  reviewed_by   uuid,
  created_at    timestamptz not null default now()
);
alter table public.room_apps enable row level security;
drop policy if exists "room_apps: owner insert" on public.room_apps;
create policy "room_apps: owner insert" on public.room_apps for insert with check (auth.uid() = user_id and status = 'pending');
drop policy if exists "room_apps: owner or admin read" on public.room_apps;
create policy "room_apps: owner or admin read" on public.room_apps for select using (auth.uid() = user_id or public.is_admin('room.review'));
drop policy if exists "room_apps: admin review" on public.room_apps;
create policy "room_apps: admin review" on public.room_apps for update using (public.is_admin('room.review'));

-- 2) 房间：所有人可看；只有 Admin 能建立 / 修改
create table if not exists public.rooms (
  id         text primary key,
  owner      uuid not null references public.profiles(id) on delete cascade,
  data       jsonb not null,
  status     text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
alter table public.rooms enable row level security;
drop policy if exists "rooms: everyone can read" on public.rooms;
create policy "rooms: everyone can read" on public.rooms for select using (true);
drop policy if exists "rooms: admin insert" on public.rooms;
create policy "rooms: admin insert" on public.rooms for insert with check (public.is_admin('room.review') or public.is_admin('room.create'));
drop policy if exists "rooms: admin update" on public.rooms;
create policy "rooms: admin update" on public.rooms for update using (public.is_admin('room.review') or public.is_admin('room.create') or public.is_admin('room.close'));

-- 3) 房间聊天：登录用户可看；只能以自己的身份发言
create table if not exists public.room_msgs (
  id         bigserial primary key,
  room_id    text not null references public.rooms(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body       jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists room_msgs_room_idx on public.room_msgs (room_id, id desc);
alter table public.room_msgs enable row level security;
drop policy if exists "room_msgs: signed-in read" on public.room_msgs;
create policy "room_msgs: signed-in read" on public.room_msgs for select using (auth.uid() is not null);
drop policy if exists "room_msgs: self insert" on public.room_msgs;
create policy "room_msgs: self insert" on public.room_msgs for insert with check (
  auth.uid() = user_id and char_length(coalesce(body ->> 'text', '')) between 1 and 200
  and (select status from public.profiles where id = auth.uid()) = 'active');

-- 4) 实时推送
do $$ declare t text; begin
  foreach t in array array['room_apps', 'rooms', 'room_msgs'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
