-- =====================================================================
-- Carat 克拉岛 · 阶段 5：共享数据（公会、申请等）、房间资料、账号停用 实时同步
-- 用法：SQL Editor → New query → 贴上整份 → Run（可重复执行）
-- 前提：已执行 001–004
-- =====================================================================

-- 1) 通用共享数据（每条一行：coll = 类别，例如 guilds / guildApps）
create table if not exists public.docs (
  coll       text not null,
  id         text not null,
  data       jsonb not null,
  deleted    boolean not null default false,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (coll, id)
);
alter table public.docs enable row level security;
drop policy if exists "docs: signed-in read" on public.docs;
create policy "docs: signed-in read" on public.docs for select using (auth.uid() is not null);
drop policy if exists "docs: active insert" on public.docs;
create policy "docs: active insert" on public.docs for insert with check ((select status from public.profiles where id = auth.uid()) = 'active');
drop policy if exists "docs: active update" on public.docs;
create policy "docs: active update" on public.docs for update using ((select status from public.profiles where id = auth.uid()) = 'active');

-- 2) 房间资料：房主或 Admin 可修改（公告、名称、开关等）
drop policy if exists "rooms: admin update" on public.rooms;
drop policy if exists "rooms: owner or admin update" on public.rooms;
create policy "rooms: owner or admin update" on public.rooms for update using (auth.uid() = owner or public.is_admin('room.review') or public.is_admin('room.create') or public.is_admin('room.close'));
drop policy if exists "rooms: admin insert" on public.rooms;
drop policy if exists "rooms: owner or admin insert" on public.rooms;
create policy "rooms: owner or admin insert" on public.rooms for insert with check (auth.uid() = owner or public.is_admin('room.review') or public.is_admin('room.create'));

-- 3) Admin 停用 / 恢复账号
create or replace function public.admin_set_user_status(p_target uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('active', 'banned') then raise exception 'BAD_OP'; end if;
  if not public.is_admin(case when p_status = 'banned' then 'user.suspend' else 'user.restore' end) then raise exception 'NO_PERMISSION'; end if;
  if p_status = 'banned' and exists (select 1 from public.admin_accounts where user_id = p_target and 'super' = any(roles)) then raise exception 'NO_PERMISSION'; end if;
  update public.profiles set status = p_status where id = p_target;
end $$;
revoke execute on function public.admin_set_user_status(uuid, text) from public, anon;
grant execute on function public.admin_set_user_status(uuid, text) to authenticated;

-- 4) 实时推送
do $$ declare t text; begin
  foreach t in array array['docs', 'profiles'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
