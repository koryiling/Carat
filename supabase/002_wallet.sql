-- =====================================================================
-- Carat 克拉岛 · 阶段 2：钱包上云（余额以服务器为准，所有加减都经服务器函数校验）
-- 用法：SQL Editor → New query → 贴上整份 → Run（可重复执行）
-- =====================================================================

-- 1) 经济参数（前端只读；与原型 store.js 的 config 保持一致）
create table if not exists public.app_config (key text primary key, value jsonb not null);
insert into public.app_config (key, value) values ('econ', '{
  "coinsPerRm": 300, "customRechargeMinCents": 100,
  "withdrawStep": 600, "withdrawCoinsPerRm": 600,
  "firstPacks": [
    {"id": "FP30",  "rmCents": 3000,  "coins": 9000,  "bonus": 500,  "cashbackCents": 300},
    {"id": "FP50",  "rmCents": 5000,  "coins": 15000, "bonus": 1000, "cashbackCents": 300},
    {"id": "FP100", "rmCents": 10000, "coins": 30000, "bonus": 2500, "cashbackCents": 300}
  ]
}'::jsonb) on conflict (key) do update set value = excluded.value;
alter table public.app_config enable row level security;
drop policy if exists "config: everyone can read" on public.app_config;
create policy "config: everyone can read" on public.app_config for select using (true);

-- 2) 首充档位使用记录（每档每人一次）、防重复请求记录
create table if not exists public.packs_used (
  user_id uuid not null references public.profiles(id) on delete cascade,
  pack_id text not null, created_at timestamptz not null default now(),
  primary key (user_id, pack_id)
);
create table if not exists public.wallet_reqs (
  user_id uuid not null, req_id text not null, result jsonb not null, created_at timestamptz not null default now(),
  primary key (user_id, req_id)
);
alter table public.packs_used  enable row level security;
alter table public.wallet_reqs enable row level security;
drop policy if exists "packs: owner can read" on public.packs_used;
create policy "packs: owner can read" on public.packs_used for select using (auth.uid() = user_id);

-- 3) 管理员判断（super 拥有全部权限；其他管理员看 perms）
create or replace function public.is_admin(perm text default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_accounts a where a.user_id = auth.uid() and a.status = 'active'
    and ('super' = any(a.roles) or (perm is not null and perm = any(a.perms))));
$$;
drop policy if exists "wallets: super can read" on public.wallets;
create policy "wallets: super can read" on public.wallets for select using (public.is_admin());
drop policy if exists "ledger: super can read" on public.ledger;
create policy "ledger: super can read" on public.ledger for select using (public.is_admin());

-- 4) 记账（内部函数，前端不能直接调用）
create or replace function public._post(p_user uuid, p_wallet text, p_amount bigint, p_cat text, p_meta jsonb, p_tx text) returns bigint
language plpgsql security definer set search_path = public as $$
declare cur bigint; nb bigint;
begin
  select case when p_wallet = 'rm' then rm_cents else coins end into cur from public.wallets where user_id = p_user for update;
  if cur is null then raise exception 'NO_USER'; end if;
  if cur + p_amount < 0 then raise exception '%', case when p_wallet = 'rm' then 'INSUFFICIENT_RM' else 'INSUFFICIENT_COINS' end; end if;
  nb := cur + p_amount;
  if p_wallet = 'rm' then update public.wallets set rm_cents = nb, updated_at = now() where user_id = p_user;
  else update public.wallets set coins = nb, updated_at = now() where user_id = p_user; end if;
  insert into public.ledger (user_id, wallet, amount, balance_after, category, meta, tx_id) values (p_user, p_wallet, p_amount, nb, p_cat, coalesce(p_meta, '{}'::jsonb), p_tx);
  return nb;
end $$;
revoke execute on function public._post(uuid, text, bigint, text, jsonb, text) from public, anon, authenticated;

-- 5) 玩家钱包操作：充值 / 首充 / 提现 / 消费（送礼、商城）
create or replace function public.wallet_op(p_op text, p_args jsonb, p_req text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); cfg jsonb; res jsonb; p jsonb; c jsonb;
  t text := 'TX' || replace(gen_random_uuid()::text, '-', '');
  v_rm bigint; v_coins bigint; amt bigint; total bigint := 0;
begin
  if me is null then raise exception 'NOT_LOGGED_IN'; end if;
  if (select status from public.profiles where id = me) = 'banned' then raise exception 'BANNED'; end if;
  if p_req is not null then
    select result into res from public.wallet_reqs where user_id = me and req_id = p_req;
    if found then return res; end if;
  end if;
  select value into cfg from public.app_config where key = 'econ';

  if p_op = 'recharge' then
    v_rm := (p_args ->> 'rm_cents')::bigint;
    if v_rm is null or v_rm < (cfg ->> 'customRechargeMinCents')::bigint then raise exception 'MIN_RECHARGE'; end if;
    if (v_rm * (cfg ->> 'coinsPerRm')::bigint) % 100 <> 0 then raise exception 'NOT_INTEGER'; end if;
    v_coins := v_rm * (cfg ->> 'coinsPerRm')::bigint / 100;
    perform public._post(me, 'rm', -v_rm, 'recharge', jsonb_build_object('coins', v_coins), t);
    perform public._post(me, 'coin', v_coins, 'recharge', jsonb_build_object('rmCents', v_rm), t);

  elsif p_op = 'pack' then
    select x into p from jsonb_array_elements(cfg -> 'firstPacks') x where x ->> 'id' = p_args ->> 'pack_id';
    if p is null then raise exception 'NO_PACK'; end if;
    if exists (select 1 from public.packs_used where user_id = me and pack_id = p ->> 'id') then raise exception 'PACK_USED'; end if;
    insert into public.packs_used (user_id, pack_id) values (me, p ->> 'id');
    perform public._post(me, 'rm', -(p ->> 'rmCents')::bigint, 'recharge', jsonb_build_object('pack', p ->> 'id'), t);
    perform public._post(me, 'coin', (p ->> 'coins')::bigint, 'recharge', jsonb_build_object('pack', p ->> 'id'), t);
    perform public._post(me, 'coin', (p ->> 'bonus')::bigint, 'reward', jsonb_build_object('pack', p ->> 'id', 'kind', 'pack_bonus'), t);
    perform public._post(me, 'rm', (p ->> 'cashbackCents')::bigint, 'cashback', jsonb_build_object('pack', p ->> 'id'), t);

  elsif p_op = 'withdraw' then
    v_coins := (p_args ->> 'coins')::bigint;
    if v_coins is null or v_coins <= 0 or v_coins % (cfg ->> 'withdrawStep')::bigint <> 0 then raise exception 'WITHDRAW_STEP'; end if;
    v_rm := v_coins * 100 / (cfg ->> 'withdrawCoinsPerRm')::bigint;
    perform public._post(me, 'coin', -v_coins, 'withdraw', jsonb_build_object('rmCents', v_rm), t);
    perform public._post(me, 'rm', v_rm, 'withdraw', jsonb_build_object('coins', v_coins), t);

  elsif p_op = 'spend' then
    -- 消费：先扣自己的币币；收礼方入账总额不能超过扣掉的金额（不会凭空多出币币）
    amt := (p_args ->> 'coins')::bigint;
    if amt is null or amt <= 0 then raise exception 'NOT_INTEGER'; end if;
    if coalesce(p_args ->> 'cat', '') not in ('gift_send', 'mall') then raise exception 'BAD_OP'; end if;
    perform public._post(me, 'coin', -amt, p_args ->> 'cat', coalesce(p_args -> 'meta', '{}'::jsonb), t);
    for c in select x from jsonb_array_elements(coalesce(p_args -> 'credits', '[]'::jsonb)) x loop
      v_coins := (c ->> 'coins')::bigint;
      if v_coins is null or v_coins < 0 then raise exception 'BAD_CREDIT'; end if;
      total := total + v_coins;
      if total > amt then raise exception 'BAD_CREDIT'; end if;
      if v_coins > 0 then perform public._post((c ->> 'to')::uuid, 'coin', v_coins, 'gift_recv', jsonb_build_object('from', me), t); end if;
    end loop;

  else raise exception 'BAD_OP'; end if;

  select jsonb_build_object('tx', t, 'rm_cents', rm_cents, 'coins', coins) into res from public.wallets where user_id = me;
  if p_req is not null then insert into public.wallet_reqs (user_id, req_id, result) values (me, p_req, res); end if;
  return res;
end $$;
revoke execute on function public.wallet_op(text, jsonb, text) from public, anon;
grant execute on function public.wallet_op(text, jsonb, text) to authenticated;

-- 6) 管理员钱包操作：代充 / 增加 / 扣除（按权限）
create or replace function public.admin_wallet_op(p_target uuid, p_wallet text, p_op text, p_amount bigint, p_note text, p_req text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); res jsonb; perm text;
  t text := 'AW' || replace(gen_random_uuid()::text, '-', '');
begin
  perm := case
    when p_op = 'recharge' and p_wallet = 'coin' then 'wallet.recharge'
    when p_op = 'add'    then case when p_wallet = 'coin' then 'wallet.coin.add' else 'wallet.rm.add' end
    when p_op = 'deduct' then case when p_wallet = 'coin' then 'wallet.coin.deduct' else 'wallet.rm.deduct' end
  end;
  if perm is null then raise exception 'BAD_OP'; end if;
  if not public.is_admin(perm) then raise exception 'NO_PERMISSION'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'NOT_INTEGER'; end if;
  if p_req is not null then
    select result into res from public.wallet_reqs where user_id = me and req_id = p_req;
    if found then return res; end if;
  end if;
  if p_op = 'deduct' then
    perform public._post(p_target, p_wallet, -p_amount, 'admin_deduct', jsonb_build_object('admin', me, 'note', coalesce(p_note, '')), t);
  else
    perform public._post(p_target, p_wallet, p_amount, 'recharge', jsonb_build_object('admin', me, 'manual', true, 'op', p_op, 'note', coalesce(p_note, '')), t);
  end if;
  select jsonb_build_object('tx', t, 'rm_cents', rm_cents, 'coins', coins) into res from public.wallets where user_id = p_target;
  if p_req is not null then insert into public.wallet_reqs (user_id, req_id, result) values (me, p_req, res); end if;
  return res;
end $$;
revoke execute on function public.admin_wallet_op(uuid, text, text, bigint, text, text) from public, anon;
grant execute on function public.admin_wallet_op(uuid, text, text, bigint, text, text) to authenticated;

-- 7) 余额实时推送（Admin 在电脑加币，手机立刻看到）
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wallets') then
    alter publication supabase_realtime add table public.wallets;
  end if;
end $$;
