-- =====================================================================
-- Carat 克拉岛 · 阶段 4：麦位 + 房间送礼 实时共享
-- 用法：SQL Editor → New query → 贴上整份 → Run（可重复执行）
-- 前提：已执行 001、002、003
-- =====================================================================

-- 1) 麦位（每个房间一行，seats 存 9 个麦位：{u: 用户uuid, locked, muted}）
create table if not exists public.room_state (
  room_id    text primary key references public.rooms(id) on delete cascade,
  seats      jsonb not null default '[]'::jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.room_state enable row level security;
drop policy if exists "room_state: signed-in read" on public.room_state;
create policy "room_state: signed-in read" on public.room_state for select using (auth.uid() is not null);
drop policy if exists "room_state: signed-in insert" on public.room_state;
create policy "room_state: signed-in insert" on public.room_state for insert with check (auth.uid() is not null);
drop policy if exists "room_state: signed-in update" on public.room_state;
create policy "room_state: signed-in update" on public.room_state for update using (auth.uid() is not null);

-- 2) 送礼事件（所有人看到动画、飘屏、心动值、魅力、财富）
--    付费礼物必须对应服务器上一笔真实的 gift_send 扣款，不能伪造
create table if not exists public.gift_events (
  id         bigserial primary key,
  room_id    text,
  from_user  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body       jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.gift_events enable row level security;
drop policy if exists "gift_events: signed-in read" on public.gift_events;
create policy "gift_events: signed-in read" on public.gift_events for select using (auth.uid() is not null);
drop policy if exists "gift_events: sender insert" on public.gift_events;
create policy "gift_events: sender insert" on public.gift_events for insert with check (
  auth.uid() = from_user and (
    coalesce(body ->> 'bag', 'false') = 'true'
    or exists (select 1 from public.ledger l where l.tx_id = body ->> 'tx' and l.user_id = auth.uid() and l.category = 'gift_send')
  ));

-- 3) 实时推送
do $$ declare t text; begin
  foreach t in array array['room_state', 'gift_events'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
