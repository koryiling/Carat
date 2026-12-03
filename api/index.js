/* Carat 克拉岛 · 服务器（Vercel Function）
   每个动作 = 一小笔「事件」（carat_events，按顺序编号）。服务器和每台设备都按同一顺序、同一时间、同一随机种子套用事件 → 大家看到的一模一样。
   carat_state 只是快照（每 300 个事件存一次），用来让新打开的设备 / 新的服务器实例快速起步。
   每个动作都在服务器上用同一套规则（assets/js/store.js）执行，执行者一律取自登录身份，不能冒充别人。
   需要 Vercel 环境变量：DATABASE_URL（Supabase Transaction pooler 连接字符串） */
const postgres = require('postgres');
const crypto = require('crypto'); const zlib = require('zlib');

const SUPA_URL = 'https://plkqudzorxqkoueiurix.supabase.co';
const SUPA_KEY = 'sb_publishable_M81kgc9rsP47K3RYwDWbhQ_i3HXkAR8';
const KEY = 'carat_v1_state';

/* ---------- 规则引擎：在服务器上跑 store.js，localStorage 换成内存 ---------- */
let cur = null;      // 当前状态 JSON 字符串
let curV = -1;       // 当前已套用到的事件编号（快照编号 + 之后的事件）
let snapV = -1;      // 最近一次快照的编号
globalThis.localStorage = {
  getItem: k => (k === KEY ? cur : null),
  setItem: (k, v) => { if (k === KEY) cur = String(v); },
  removeItem: k => { if (k === KEY) cur = null; }
};
require('../assets/js/store.js');
const C = globalThis.CaratStore; C.setLazy(true); // 每个动作不再整份转文字（资料再大也一样快）
let flushV = -1; // 文字版（cur）对应的事件编号：动作失败时回到这里再补事件
function flushNow() { C.flush(); flushV = curV; }

/* 每个动作中「执行者」是第几个参数（服务器会强制换成登录的人） */
const ACT = {
  completeProfile: 0, updateProfile: 0, recharge: 0, rechargePack: 0, withdraw: 0, sendGift: 0, buyMall: 0, equip: 0, unequip: 0,
  redeem: 0, adminAdjust: 0, settleGuild: 0, applyGuildCreate: 0, applyGuildJoin: 0, reviewGuildJoin: 0, requestGuildExit: 0,
  reviewGuildExit: 0, setGuildRole: 0, claimTask: 0, toggleFollow: 0, toggleBlock: 0, togglePinUser: 0, sendDm: 0, setConv: 0,
  deleteConvs: 0, postMoment: 0, deleteMoment: 0, reactMoment: 0, commentMoment: 0, report: 0, roomStep: 0, setFanMedalName: 0,
  applyRoom: 0, saveAdmin: 0, setAdminStatus: 0, walletOp: 0, takedownMoment: 0, dismissReport: 0, reviewRoomApp: 0,
  createOfficialRoom: 0, setRoomStatus: 0, resolveReport: 0, bankDeposit: 0, bankWithdraw: 0, bankFixedOpen: 0, bankFixedEarly: 0, bankVaultOpen: 0, bankVaultRename: 0, bankVaultClose: 0, bankVaultIn: 0, bankVaultOut: 0, adminBankCfg: 0, taskClaim: 0, taskClaimAll: 0, adminTaskSave: 0, adminTaskStatus: 0, guildTaskCreate: 0, guildTaskEnd: 0, hbSend: 0, hbClaim: 0, adminSetRoomAdmin: 0, assignRoomToGuild: 0, dissolveGuild: 0, updateGuildProfile: 0,
  saveGift: 0, setGiftListed: 0, saveMallItem: 0, setMallListed: 0, setCodeActive: 0, createCode: 0, setUserStatus: 0,
  resetUserPw: 0, deleteUserPw: 0, reviewGuildApp: 0, guildRemoveMember: 0, privacyLog: 0, openBox: 0, dwwBet: 0, yyjBuy: 0,
  workStart: 0, workSubmit: 0, workSettle: 0, workSave: 0, workResume: 0, idleStart: 0, idleStop: 0, idleClaim: 0, adminWorkCfg: 0,
  adminSetNewUserRm: 0, transferRm: 0, dcBuy: 0, dcTopup: 0, adminDcGrant: 0, adminDcStatus: 0, adminDcMonthly: 0, adminDcFree: 0, adminXferRule: 0,
  yyjUse: 0, yyjSynth: 0, gameBagGive: 0, adminGrantGift: 0, buyDeco: 0, adminGrantDeco: 0, saveDecoItem: 0, digCarrot: 0, openCarrotChest: 0, buyGems: 0, joinTreasure: 0, slotSpin: 0, setGameOpen: 0,
  saveTreasureItem: 0, setSim: 0, setGameConfig: 0, setGameStatus: 0, dwwBets: 0, updateRoomSettings: 0, claimHostTask: 0, setCollThresholds: 0, gameBagSend: 0, logMomentView: 0, logProfileVisit: 0, sweepExpired: 0,
  enterRoom: 0, leaveRoom: 0, roomEnterMsg: 0, ackPopup: 0, readNotifs: 0, openDm: 0, adminPatch: 0, reverse: 0,
  roomSend: 1, roomSticker: 1, seatAction: 1, setRoomAdmin: 1, clearHeart: 1,
  processAutoExits: -1, dwwSync: -1, trSweep: -1
};

const GAME_FNS = new Set(['dwwBet', 'dwwBets', 'dwwSync', 'yyjBuy', 'yyjUse', 'yyjSynth', 'digCarrot', 'openCarrotChest', 'buyGems', 'joinTreasure', 'slotSpin', 'trSweep', 'openBox', 'sendGift']);

/* ---------- 数据库 ---------- */
let sql = null;
function db() {
  if (!process.env.DATABASE_URL) throw Object.assign(new Error('NO_DATABASE_URL'), { code: 'NO_DATABASE_URL' });
  if (!sql) sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10, ssl: 'require' });
  return sql;
}
let ready = null;
const WIPE_ID = 'wipe-2026-11-27-fresh-start'; let wiped = false;
function init() {
  if (!ready) { const r = ready = guard((async () => {
    await db()`create table if not exists carat_state (id int primary key, version bigint not null, data text not null, updated_at timestamptz not null default now())`;
    await db()`create table if not exists carat_meta (key text primary key, at timestamptz not null default now())`;
    await db()`create table if not exists carat_img (id text primary key, mime text not null, data bytea not null, created_at timestamptz not null default now())`;
    await db()`create table if not exists carat_seen (uid text primary key, room text, at timestamptz not null default now())`; // 每个人最后一次在线（心跳）
    // 童话奇遇记下注表：每一注一行（不碰整份数据，多人同时下注不用排队）
    await db()`create table if not exists dww_bets (id bigserial primary key, round bigint not null, uid text not null, char text not null, amount integer not null, test boolean not null default false, at timestamptz not null default now())`;
    await db()`create index if not exists dww_bets_round on dww_bets (round, uid)`;
    await db()`create table if not exists carat_events (seq bigserial primary key, ev text not null, at timestamptz not null default now())`;
    // 行级安全：只在还没开的表上开（ALTER TABLE 会锁整张表，每次冷启动都跑会把所有请求卡住）；最多等 2 秒，拿不到锁就下次再说
    const noRls = await db()`select relname from pg_class where relname in ('carat_state', 'carat_meta', 'carat_img', 'carat_seen', 'dww_bets', 'carat_events', 'carat_archive') and relkind = 'r' and not relrowsecurity`;
    for (const { relname } of noRls) { try { await db().begin(async t => { await t`set local lock_timeout = '2s'`; await t.unsafe('alter table ' + relname + ' enable row level security'); }); } catch (e) { console.error('rls', relname, e.message); } }
    await db()`create table if not exists carat_archive (id text primary key, uid text not null, kind text not null, at bigint not null, data text not null)`; // 搬出去的旧游戏账单 / 游戏记录
    await db()`create index if not exists carat_archive_uid on carat_archive (uid, kind, at desc)`;
    const [cnt] = await db()`select count(*)::int as n from carat_events`; // 第一次：事件编号接着快照的版本号
    if (!cnt.n) { const [st] = await db()`select version from carat_state where id = 1`; if (st) await db()`select setval(pg_get_serial_sequence('carat_events', 'seq'), ${Math.max(1, +st.version)})`; }
    // 一次性全部清空（2026-11-27 应要求：删除所有账号与记录，重新开始）。只执行一次，执行过就记在 carat_meta
    // 童话奇遇记开奖密钥：只存在数据库，网页看不到，所以没人能预知结果
    let [sec] = await db()`select key from carat_meta where key like 'secret:%' order by at, key limit 1`;
    if (!sec) { await db()`insert into carat_meta (key) values (${'secret:' + crypto.randomBytes(32).toString('hex')}) on conflict do nothing`; [sec] = await db()`select key from carat_meta where key like 'secret:%' order by at, key limit 1`; }
    const secret = sec.key.slice(7);
    C.setDwwDraw(no => { const h = crypto.createHmac('sha256', secret).update('dww:' + no).digest(); let i = 0; return () => h.readUInt32BE((i++ % 8) * 4) / 4294967296; });
    const [done] = await db()`select key from carat_meta where key = ${WIPE_ID}`;
    if (!done) {
      await db().begin(async t => {
        await t`delete from carat_state`;
        await t`delete from carat_events`;
        await t`delete from auth.users`; // 资料、钱包、账单、房间等旧表都随账号一起删除（on delete cascade）
        await t`insert into carat_meta (key) values (${WIPE_ID})`;
      });
      cur = null; curV = -1; wiped = true;
    }
  })()); r.catch(() => { if (ready === r) ready = null; }); }
  return ready;
}

/* 同一个服务器实例内排队执行；不同实例之间靠数据库行锁 */
let chain = Promise.resolve();
// 看门狗：数据库卡住超过 9 秒就断开重连，不让一个卡住的请求把整台服务器永远堵死
function resetDb() { const old = sql; sql = null; ready = null; curV = -1; cur = null; if (old) old.end({ timeout: 0 }).catch(() => {}); }
function guard(p, ms = 25000) { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => { resetDb(); rej(Object.assign(new Error('DB_TIMEOUT'), { code: 'DB_TIMEOUT' })); }, ms); })]).finally(() => clearTimeout(t)); }
function queue(fn) { const run = () => guard(Promise.resolve().then(fn)); const p = chain.then(run, run); chain = p.catch(() => {}); return p; }

async function loadSnapshot() {
  let [r] = await db()`select version, data from carat_state where id = 1`;
  if (!r) { cur = null; C.reset(); await db()`insert into carat_state (id, version, data) values (1, 0, ${cur}) on conflict (id) do nothing`; [r] = await db()`select version, data from carat_state where id = 1`; }
  cur = r.data; curV = +r.version; snapV = curV; C.load(); flushV = curV; lastDbCheck = 0; // 重新载入后马上对一次数据库
  if (await externState()) await db()`update carat_state set data = ${cur}, updated_at = now() where id = 1 and version = ${curV}`; // 旧快照里的媒体搬出去后马上存回
}
const SNAP_EVERY = 50; // 每 50 个事件存一次快照（冷启动最多只需补 50 个）
const ARCH_MS = 3 * 3600000; // 超过 3 小时的游戏账单 / 游戏记录搬出去（2026-11-29 用户要求能省就省；更早的按「更早记录」从封存读）
async function compactState() {
  const S = C.S, G = S.games, cut = Date.now() - ARCH_MS; const rows = [];
  const isGame = e => (e.cat === 'game_bet' || e.cat === 'game_reward' || e.cat === 'work') && e.at < cut;
  for (const e of S.ledger) { if (isGame(e)) { rows.push({ id: 'L' + e.id, uid: e.userId, kind: 'ledger', at: Math.floor(+e.at || 0), data: JSON.stringify(e) }); if (rows.length >= 5000) break; } }
  const nL = rows.length;
  if (S.tasks2) { const cutC = Date.now() - 10 * 86400000; const daily = new Set((S.tasks2.defs || []).filter(d => d.cat === 'daily' || d.cat === 'weekly').map(d => d.id)); for (const e of S.tasks2.log || []) { if (e.at < cut) { rows.push({ id: 'T' + e.id, uid: e.uid || '', kind: 'task', at: Math.floor(+e.at || 0), data: JSON.stringify(e) }); if (rows.length >= 9000) break; } } for (const c of S.tasks2.claims || []) { if (c.at < cutC && daily.has(c.taskId)) { rows.push({ id: 'TC' + c.id, uid: c.uid, kind: 'taskclaim', at: Math.floor(+c.at || 0), data: JSON.stringify(c) }); if (rows.length >= 9000) break; } } }
  if (S.hb) for (const p of S.hb.packets || []) { if (p.settledAt && p.settledAt < cut) { const who = new Set([p.from, ...p.claims.map(c => c.uid)]); who.forEach(u => rows.push({ id: 'H' + p.id + '_' + u, uid: u, kind: 'hb', at: Math.floor(p.createdAt), data: JSON.stringify(p) })); if (rows.length >= 9000) break; } } // 红包：每个相关的人各存一份（我发出的 / 我收到的）
  if (S.bank) for (const e of S.bank.log || []) { if (e.at < cut) { rows.push({ id: 'B' + e.id, uid: e.uid, kind: 'bank', at: Math.floor(+e.at || 0), data: JSON.stringify(e) }); if (rows.length >= 9000) break; } }
  for (const r of S.workRecs || []) { if (r.at < cut) { rows.push({ id: 'W' + r.id, uid: r.uid, kind: 'work', at: Math.floor(+r.at || 0), data: JSON.stringify(r) }); if (rows.length >= 9000) break; } }
  if (G && G.records) for (const r of G.records) { if (r.at < cut) { rows.push({ id: 'R' + r.id, uid: r.uid, kind: 'grec', at: Math.floor(+r.at || 0), data: JSON.stringify(r) }); if (rows.length >= 8000) break; } }
  C.prune(); // 顺便清理：防重复请求记录、过长的房间消息、旧通知（跟网页本来的清理规则一样）
  if (!rows.length) return 0;
  for (let i = 0; i < rows.length; i += 1000) await db()`insert into carat_archive ${db()(rows.slice(i, i + 1000))} on conflict (id) do nothing`; // 先存好，再从资料里拿掉
  const gone = new Set(rows.map(r => r.id));
  S.ledger = S.ledger.filter(e => !gone.has('L' + e.id)); if (S.bank) S.bank.log = S.bank.log.filter(e => !gone.has('B' + e.id)); if (S.hb) S.hb.packets = S.hb.packets.filter(p => !gone.has('H' + p.id + '_' + p.from)); if (S.tasks2) { S.tasks2.log = S.tasks2.log.filter(e => !gone.has('T' + e.id)); S.tasks2.claims = S.tasks2.claims.filter(c => !gone.has('TC' + c.id)); } if (G && G.records) G.records = G.records.filter(r => !gone.has('R' + r.id)); if (S.workRecs) S.workRecs = S.workRecs.filter(r => !gone.has('W' + r.id));
  C.setStateQuiet(S); console.log('[archive] moved', nL, 'ledger +', rows.length - nL, 'records, state bytes', cur.length);
  return rows.length;
}
// 夺宝对账（一次性）：中奖次数 −（背包剩余 + 已送出）> 0 → 补发；全部参与者都是管理员的轮次 = 测试，不补
let trChecked = false;
async function reconcileTreasure() {
  const G = C.S.games; if (trChecked || !G || !G.treasure || G.trComp2) return; trChecked = true; // 第 2 次对账（2026-11-28）：跟荣耀榜一致 —— 所有已开奖轮次都算（含管理员自己玩的）
  const isAdm = id => (C.S.adminAccts || []).some(a => a.uid === id); const wins = {};
  G.treasure.rounds.filter(r => r.status === 'drawn' && r.winner).forEach(r => {
    const it = G.treasure.items.find(i => i.id === r.itemId); if (!it) return; const k = r.winner + '|' + it.giftId; wins[k] = (wins[k] || 0) + 1; });
  if (!Object.keys(wins).length) { trChecked = false; return; } // 还没有中奖轮次：下次再对
  const sent = {}; const addSent = rec => { if (rec && rec.game === 'bag' && rec.kind === 'send') Object.keys(rec.gifts || {}).forEach(gid => { const k = rec.uid + '|' + gid; sent[k] = (sent[k] || 0) + (rec.gifts[gid] || 0); }); };
  (G.records || []).forEach(addSent);
  const arch = await db()`select data from carat_archive where kind = 'grec' and data like '%"game":"bag"%'`; arch.forEach(r => { try { addSent(JSON.parse(r.data)); } catch (e) { /* 跳过 */ } });
  const list = []; Object.keys(wins).forEach(k => { const [uid, gid] = k.split('|'); const held = C.gameBagCount(uid, gid); const miss = wins[k] - held - (sent[k] || 0); if (miss > 0) list.push({ uid, giftId: gid, n: miss }); });
  console.log('[treasure] reconcile', JSON.stringify(list)); return commit('trCompensate', [list, 'trComp2'], Date.now());
}
// 2026-11-28 指示：yueyue 赢过的所有夺宝礼物，背包里都要有（中奖次数 − 背包剩余 = 补发数量；之前送出去的也补回）—— 只做一次
let yueChecked = false, yueMatch = null, yueNext = 0;
async function reconcileYue() {
  const G = C.S.games; if (yueChecked || !G || !G.treasure || G.trCompYue) return; yueChecked = true;
  const yk = v => String(v || '').toLowerCase().split(' ').join(''); const isYue = v => /^(yueyue|yeuyue)/.test(yk(v));
  const cands = Object.values(C.S.users).filter(u => yk(u.username) !== 'adminyue' && (isYue(u.username) || isYue(u.nickname))); yueMatch = cands.length;
  if (cands.length !== 1) { if (Date.now() > yueNext) { console.warn('[yueyue] match count', cands.length); yueNext = Date.now() + 600000; } setTimeout(() => { yueChecked = false; }, 600000); return; } // 找不到：10 分钟后再试（不要每个请求都跑） const uid = cands[0].id; const wins = {};
  G.treasure.rounds.filter(r => r.status === 'drawn' && r.winner === uid).forEach(r => { const it = G.treasure.items.find(i => i.id === r.itemId); if (it) wins[it.giftId] = (wins[it.giftId] || 0) + 1; });
  if (!Object.keys(wins).length) { yueChecked = false; return; }
  const list = Object.keys(wins).map(gid => ({ uid, giftId: gid, n: wins[gid] - C.gameBagCount(uid, gid) })).filter(x => x.n > 0);
  console.log('[yueyue] wins', JSON.stringify(wins), 'grant', JSON.stringify(list)); return commit('trCompensate', [list, 'trCompYue'], Date.now());
}
async function saveSnap(runner) { flushNow(); try { await compactState(); } catch (e) { console.error('[archive] skipped', e.code || '', e.message); } /* 封存失败不能连累玩家的动作 */ await externState(); const v = curV, data = cur; await runner`update carat_state set version = ${v}, data = ${data}, updated_at = now() where id = 1 and version < ${v}`; snapV = v; }
// 最近事件留在内存（省 Supabase 流量）：同一笔事件只从数据库读一次；玩家拉新事件、动作失败后补事件都先从这里拿
const EVC_MAX = 3000; const evCache = new Map(); let evMin = Infinity;
function cacheEv(seq, ev) { seq = +seq; if (evCache.has(seq)) return; evCache.set(seq, ev); if (seq < evMin) evMin = seq; if (evCache.size > EVC_MAX) { const ks = [...evCache.keys()].sort((a, b) => a - b); for (let i = 0; i < ks.length - EVC_MAX; i++) evCache.delete(ks[i]); evMin = ks[ks.length - EVC_MAX]; } }
function cachedRange(since, to, limit) { if (since + 1 < evMin) return null; const out = []; for (let s = since + 1; s <= to && out.length < limit; s++) { const ev = evCache.get(s); if (ev === undefined) return null; out.push({ seq: s, ev }); } return out; }
async function catchUpCache() { // 内存里有的先套用（不碰数据库）
  for (;;) { const ev = evCache.get(curV + 1); if (ev === undefined || curV < 0) return; try { C.applyEvent(JSON.parse(ev)); } catch (e) { console.warn('[replay]', curV + 1, e.code || e.message); } curV++; }
}
let lastDbCheck = 0;
async function catchUp(runner) { // 套用快照之后的新事件
  await catchUpCache(); lastDbCheck = Date.now();
  for (;;) {
    const rows = await runner`select seq, ev from carat_events where seq > ${curV} order by seq limit 1000`;
    for (let i = 0; i < rows.length; i++) { const row = rows[i]; cacheEv(row.seq, row.ev); try { C.applyEvent(JSON.parse(row.ev)); } catch (e) { console.warn('[replay]', row.seq, e.code || e.message); } curV = +row.seq;
      if (i % 10 === 9) await new Promise(r => setImmediate(r)); // 让出时间：看门狗和别的请求能跑
      if (curV - snapV >= SNAP_EVERY) await saveSnap(runner); } // 边补边存：就算这次被中断，下次也从这里接着补
    if (rows.length < 1000) return;
  }
}
function restore() { lastDbCheck = 0; if (flushV < 0 || !cur) { curV = -1; return; } C.load(); curV = flushV; } // 回到上次 flush 的版本（之后的事件会由 catchUp 补上）
async function readState() {
  return queue(async () => { await init(); try { if (curV < 0 || !cur) await loadSnapshot(); await catchUpCache(); if (Date.now() - lastDbCheck > 15000) await catchUp(db()); } catch (e) { curV = -1; throw e; } return null; }); // 只有这台服务器在写：平常从内存补，最多 15 秒对一次数据库（写入时在锁里一定会对）
}
// 执行一个动作：锁住 → 补上别人的新事件 → 用服务器时间 / 随机种子执行 → 只记一小笔事件
async function commit(fn, args, t, extra) {
  return queue(async () => {
    await init(); if (curV < 0 || !cur) await loadSnapshot();
    try {
      return await db().begin(async tx => {
        await tx`set local statement_timeout = '20s'`; await tx`set local lock_timeout = '6s'`;
        await tx`select pg_advisory_xact_lock(4242)`;
        await catchUp(tx);
        const ev = Object.assign({ fn, args: args || [], t: t || Date.now(), seed: crypto.randomInt(1, 2147483646) }, extra || {});
        const before = C.mutCount(); let result;
        try { result = C.applyEvent(ev); } catch (e) { restore(); throw e; } // 规则不通过：内存可能改了一半 → 回到上次的文字版，下次补事件
        if (C.mutCount() === before) return { result, seq: curV };
        const stored = Object.assign({}, ev); if (fn === 'resetUserPw') { stored.args = stored.args.slice(); stored.args[2] = '******'; } // 密码不进事件
        const evStr = JSON.stringify(stored); const [row] = await tx`insert into carat_events (ev) values (${evStr}) returning seq`;
        curV = +row.seq; cacheEv(curV, evStr);
        if (curV - snapV >= SNAP_EVERY) await saveSnap(tx); // 定期快照
        return { result, seq: curV };
      });
    } catch (e) { if (!(e instanceof C.BizError)) { curV = -1; cur = null; } throw e; } // 不是规则错误：下次重新载入，避免内存与数据库不一致
  });
}

/* ---------- 图片：从共享数据里搬出去，单独存放，按需下载 ---------- */
const IMG_RE = /^(img:)?data:((?:image|video|audio)\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/; // 图片 / 影片 / 音效都搬出去
async function externArgs(v, keepBig) {
  if (typeof v === 'string') { if (v.length < 200) return v; const m = v.match(IMG_RE); if (!m) return v;
    const buf = Buffer.from(m[3], 'base64'); if (buf.length > 4 * 1024 * 1024) return keepBig ? v : '';
    const id = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 24);
    await db()`insert into carat_img (id, mime, data) values (${id}, ${m[2]}, ${buf}) on conflict (id) do nothing`;
    return (m[1] || '') + '/api/index?op=img&id=' + id + (/^image/.test(m[2]) ? '' : '&m=' + m[2].split('/')[0]); }
  if (Array.isArray(v)) { const o = []; for (const x of v) o.push(await externArgs(x, keepBig)); return o; }
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = await externArgs(v[k], keepBig); return o; }
  return v;
}
// 平台资料里旧的内嵌媒体（动态影片、后台上传的动画 / 音效）：原地换成链接 → 资料变小，每个动作就快
async function externState() {
  let n = 0;
  const walk = async o => { for (const k of Object.keys(o)) { const v = o[k];
    if (typeof v === 'string') { if (v.length > 1000 && IMG_RE.test(v)) { const nv = await externArgs(v, true); if (nv !== v) { o[k] = nv; n++; } } }
    else if (v && typeof v === 'object') await walk(v); } };
  await walk(C.S); if (n) { C.setStateQuiet(C.S); console.log('[extern] moved', n, 'media out, state bytes', cur.length); }
  return n;
}

/* ---------- 登录身份（Supabase Auth） ---------- */
const tokCache = new Map();
async function whoAmI(req) {
  const h = req.headers.authorization || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) return null;
  const c = tokCache.get(tok); if (c && c.exp > Date.now()) return c;
  const r = await fetch(SUPA_URL + '/auth/v1/user', { headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + tok } });
  if (!r.ok) return null;
  const user = await r.json();
  let profile = null;
  try { const p = await fetch(SUPA_URL + '/rest/v1/profiles?select=*&id=eq.' + user.id, { headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + tok } }); if (p.ok) profile = (await p.json())[0] || null; } catch (e) { /* 没有资料表也可以 */ }
  const v = { user, profile, exp: Date.now() + 5 * 60000 };
  if (tokCache.size > 500) tokCache.clear();
  tokCache.set(tok, v); return v;
}
function localIdOf(cloudId) { const u = Object.values(C.S.users).find(x => x.cloudId === cloudId); return u ? u.id : null; }
async function ensureUser(who) {
  await readState();
  let id = localIdOf(who.user.id);
  if (id) return id;
  const meta = who.user.user_metadata || {}; const p = who.profile || {};
  const username = p.username || meta.username || String(who.user.email || '').split('@')[0];
  const r = await commit('upsertCloudUser', [{ id: who.user.id, username, nickname: p.nickname || meta.nickname || username, display_id: p.display_id, signature: p.signature, region: p.region, gender: p.gender, birthday: p.birthday, profile_done: p.profile_done, status: 'active' }, null, null], Date.now());
  return localIdOf(who.user.id) || r.result;
}

/* ---------- 发给每个人的数据：去掉密码、别人的私聊和隐私记录 ---------- */
let viewCache = { v: -1, parsed: null, out: new Map() };
const gzCache = { v: -1, m: new Map() }; // 压缩好的整份资料（资料没变就重复用）
function viewFor(me) {
  if (viewCache.v !== curV) { flushNow(); viewCache = { v: curV, parsed: JSON.parse(cur), out: new Map() }; }
  if (viewCache.out.has(me)) return viewCache.out.get(me);
  const S = viewCache.parsed; const u = S.users[me];
  const admin = (S.adminAccts || []).some(a => a.uid === me && a.status === 'active');
  const o = Object.assign({}, S);
  o.users = {}; Object.keys(S.users).forEach(k => { const x = Object.assign({}, S.users[k]); x.pw = x.pw ? 'set' : null; o.users[k] = x; });
  o.processed = {};
  if (!admin) {
    o.dms = (S.dms || []).filter(d => d.users.includes(me));
    const since = Date.now() - 35 * 86400000; // 排行榜最多看一个月：别人的送礼记录只给最近 35 天
    o.ledger = (S.ledger || []).filter(e => e.userId === me || ((e.cat === 'gift_recv' || e.cat === 'gift_send') && e.at >= since));
    o.dcRecs = (S.dcRecs || []).filter(r => r.dc === me || r.target === me); // DC 记录：只看自己的
    o.workRecs = (S.workRecs || []).filter(r => r.uid === me); o.workFlags = []; o.workCfgLog = []; // 工作记录：只看自己的
    if (S.tasks2) { const T2 = S.tasks2; const gid = (C.guildOf(me) || {}).id || null;
      o.tasks2 = { cfg: T2.cfg, lastDay: T2.lastDay, hostExpDay: { [me]: (T2.hostExpDay || {})[me] || {} }, stats: { [me]: (T2.stats || {})[me] || {} }, claims: (T2.claims || []).filter(c => c.uid === me), log: [], defs: (T2.defs || []).filter(d => d.scope === 'official' || d.guildId === gid).map(d => { const cnt = {}; (T2.claims || []).forEach(c => { if (c.taskId === d.id) cnt[c.key] = (cnt[c.key] || 0) + 1; }); return Object.assign({}, d, { _taken: cnt }); }) }; } // 任务：只给自己的统计 / 领取；名额数先算好
    if (S.bank) o.bank = { cfg: S.bank.cfg, lastDay: S.bank.lastDay, accts: S.bank.accts[me] ? { [me]: S.bank.accts[me] } : {}, log: (S.bank.log || []).filter(e => e.uid === me), runs: [], cfgLog: [], totals: { interest: 0, byDay: {}, demand: 0, fixed: 0, vault: 0 } }; // 银行：只看自己的
    o.koiLog = (S.koiLog || []).filter(e => e.uid === me); // 锦鲤称号记录：只看自己的
    o.xferRules = S.xferRules && S.xferRules[me] ? { [me]: S.xferRules[me] } : {}; // 转账限制：只看自己的
    if (S.games) { const recent = Date.now() - 2 * 86400000; o.games = Object.assign({}, S.games, { records: (S.games.records || []).filter(r => r.uid === me || r.at >= recent).slice(-3000), simLog: [] }); }
    o.notifications = { [me]: (S.notifications || {})[me] || [] };
    o.popups = { [me]: (S.popups || {})[me] || [] };
    o.convMeta = { [me]: (S.convMeta || {})[me] || {} };
    ['audit', 'walletOps', 'pwRequests', 'modLogs', 'privacyLogs', 'momentViews', 'profileVisits', 'reports'].forEach(k => { if (Array.isArray(S[k])) o[k] = []; });
  }
  if (!viewCache.charm) { const ct = {}; (S.ledger || []).forEach(e => { if (e.cat === 'gift_recv') ct[e.userId] = (ct[e.userId] || 0) + ((e.meta && e.meta.value) || 0); }); viewCache.charm = ct; }
  o.charmTotals = viewCache.charm; // 魅力值：服务器先算好（不用把所有人的收礼记录传过去）
  const json = JSON.stringify(o); viewCache.out.set(me, json); return json;
}

/* ---------- 改云端账号密码（后台重设密码） ---------- */
async function setCloudPassword(cloudId, pw) {
  await db()`update auth.users set encrypted_password = extensions.crypt(${pw}, extensions.gen_salt('bf')), updated_at = now() where id = ${cloudId}`;
}

/* ---------- 游戏：开奖与派奖（有人来拿数据时顺便处理，和 Caratland 一样） ---------- */
let lastStraggler = 0;
async function tickGames() {
  if (C.hbDue && C.hbDue()) await commit('hbSettle', [], Date.now()).catch(e => console.warn('[hb settle]', e.message)); // 红包：到期退款 / 锦鲤二次抽奖
  if (C.tasksDue && C.tasksDue()) await commit('tasksSettle', [], Date.now()).catch(e => console.warn('[tasks settle]', e.message)); // 任务中心：周期结束自动发放、限时 / 公会任务结束退预算
  if (C.bankDue && C.bankDue()) await commit('bankSettle', [], Date.now()).catch(e => console.warn('[bank settle]', e.message)); // 克拉银行：每天第一个请求补结算（离线 / 重启都不会漏，一天只结一次）
  const G = C.S && C.S.games; if (!G || !G.cfg || !G.cfg.dww || !G.dww) return;
  const rd = C.dwwRound(); const now = Date.now();
  // 旧方式留下的注（升级前）照旧结算
  const rounds = [];
  if (rd.phase !== 'bet' && now > rd.betEndsAt + 500 && !G.dww.settled[rd.no]) rounds.push(rd.no); // 本轮停止下注 0.5 秒后结算
  if (now - lastStraggler > 30000) { lastStraggler = now; // 补结算：之前没结算到的轮次
    const rr = await db()`select distinct round from dww_bets where round < ${rd.no} and round > ${rd.no - 200}`;
    rr.map(r => +r.round).filter(n => !G.dww.settled[n]).forEach(n => rounds.push(n));
    if (Math.random() < 0.1) await db()`delete from dww_bets where round < ${rd.no - 500}`; }
  for (const no of [...new Set(rounds)].sort((a, b) => a - b)) {
    const rows = await db()`select uid, char, amount, test from dww_bets where round = ${no} order by id`;
    if (C.S.games.dww.settled[no]) continue;
    await commit('dwwSettleRound', [no, rows.map(r => ({ uid: r.uid, char: r.char, amount: +r.amount, test: r.test })), C.dwwPeek(no)], Date.now()); // 开奖结果放进事件，大家套用同一个结果
  }
}

/* ---------- 下线自动离开房间：超过 75 秒没有心跳 → 下麦、离开房间（像一般语音房平台） ---------- */
let lastSweep = 0;
async function sweepOffline() {
  if (Date.now() - lastSweep < 15000) return; lastSweep = Date.now();
  const rows = await db()`select uid from carat_seen where at < now() - interval '75 seconds'`; if (!rows.length) return;
  const stale = new Set(rows.map(r => r.uid));
  const busy = Object.values(C.S.users).filter(u => stale.has(u.id) && (u.roomId || C.S.rooms.some(r => r.seats.some(s => s.uid === u.id))));
  if (!busy.length) return;
  for (const u of busy) { const rids = new Set([u.roomId, ...C.S.rooms.filter(r => r.seats.some(x => x.uid === u.id)).map(r => r.id)].filter(Boolean)); for (const rid of rids) await commit('leaveRoom', [u.id, rid], Date.now()); }
}

/* ---------- 童话奇遇记画面资料：倒数、我押了多少、余额、开奖、前三名 ---------- */
async function dwwInfo(me, rd) {
  const G = C.S.games; const live = C.gameLive('dww'); const test = !live;
  const mineRows = await db()`select char, sum(amount)::bigint as s from dww_bets where round = ${rd.no} and uid = ${me} and test = ${test} group by char`;
  const mine = {}; let pend = 0; mineRows.forEach(r => { mine[r.char] = +r.s; pend += +r.s; });
  const settled = !!G.dww.settled[rd.no]; const res = rd.phase !== 'bet' && settled ? G.dww.results[rd.no] || null : null;
  const recs = settled ? G.records.filter(r => r.game === 'dww' && r.round === rd.no && !!r.test === test) : [];
  const recent = Object.keys(G.dww.results).map(Number).filter(n => n < rd.no || (n === rd.no && res)).sort((x, y) => y - x).slice(0, 10).map(n => G.dww.results[n]);
  const myRec = recs.find(r => r.uid === me) || null;
  return { ok: true, t: Date.now(), m: maintAt(), b: BUILD, rd: { no: rd.no, startAt: rd.startAt, betEndsAt: rd.betEndsAt, revealAt: rd.revealAt, endsAt: rd.endsAt, phase: rd.phase },
    live, mine: settled ? {} : mine, avail: (test ? C.simBal(me) : C.S.users[me].coins) - (settled ? 0 : pend), settled, res, recent,
    top: recs.filter(r => r.reward > 0).sort((x, y) => y.reward - x.reward).slice(0, 3).map(r => ({ uid: r.uid, reward: r.reward })),
    payout: recs.reduce((x, r) => x + (r.reward || 0), 0), myRec: myRec ? { cost: myRec.cost, reward: myRec.reward, used: myRec.used } : null };
}

/* ---------- 请求处理 ---------- */
function send(res, code, obj, raw) { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(raw != null ? raw : JSON.stringify(obj)); }
let MAINT = { at: 0 }; try { MAINT = require('../maint.json'); } catch (e) { /* 没有维修 */ }
const maintAt = () => (MAINT.at && MAINT.at > Date.now() - 10 * 60000 ? MAINT.at : 0); // 维修时间（过了 10 分钟自动失效）
const BUILD = String(process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || 'dev').slice(0, 12); // 每次部署不同：网页发现变了就要求重新登录
const stateResp = (me, extra) => `{"v":${curV},"m":${maintAt()},"b":"${BUILD}","t":${Date.now()},"me":${JSON.stringify(me)}${extra ? ',' + extra : ''},"state":${viewFor(me)}}`;

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x'); const op = url.searchParams.get('op') || '';
  try {
    if (op === 'img') {
      const id = String(url.searchParams.get('id') || '').replace(/[^a-f0-9]/g, '').slice(0, 40);
      await init(); const [r] = id ? await db()`select mime, data from carat_img where id = ${id}` : [];
      if (!r) { res.statusCode = 404; return res.end(''); }
      res.statusCode = 200; res.setHeader('Content-Type', r.mime); res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); res.setHeader('CDN-Cache-Control', 'public, s-maxage=31536000, immutable'); res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=31536000, immutable');
      const buf = Buffer.from(r.data); res.setHeader('Accept-Ranges', 'bytes');
      const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); // 影片分段读取（iPhone 播放需要）
      if (rg && (rg[1] || rg[2])) { let a = rg[1] ? +rg[1] : buf.length - +rg[2], b = rg[1] && rg[2] ? +rg[2] : buf.length - 1; a = Math.max(0, a); b = Math.min(buf.length - 1, b);
        if (a > b) { res.statusCode = 416; res.setHeader('Content-Range', 'bytes */' + buf.length); return res.end(); }
        res.statusCode = 206; res.setHeader('Content-Range', 'bytes ' + a + '-' + b + '/' + buf.length); return res.end(buf.subarray(a, b + 1)); }
      return res.end(buf);
    }
    if (op === 'keepalive') { // 每天由 Vercel Cron 调用：查一次数据库 + 调一次 Supabase API，避免免费项目因闲置被暂停
      await init(); const [r] = await db()`select version, now() as at from carat_state where id = 1`;
      let api = 0; try { api = (await fetch(SUPA_URL + '/auth/v1/health', { headers: { apikey: SUPA_KEY } })).status; } catch (e) { /* 记录在结果里 */ }
      console.log('[keepalive]', r && r.at, 'api', api);
      return send(res, 200, { ok: true, v: r ? +r.version : null, api });
    }
    if (op === 'ping' && url.searchParams.get('diag') === '1') { // 只回报各部分的大小与笔数（不含内容），用来找出资料变大的原因
      await readState(); const S = C.S, out = {}; const sz = v => JSON.stringify(v === undefined ? null : v).length;
      for (const k of Object.keys(S)) out[k] = [sz(S[k]), Array.isArray(S[k]) ? S[k].length : (S[k] && typeof S[k] === 'object' ? Object.keys(S[k]).length : 0)];
      const g = {}; if (S.games) for (const k of Object.keys(S.games)) g[k] = [sz(S.games[k]), Array.isArray(S.games[k]) ? S.games[k].length : (S.games[k] && typeof S.games[k] === 'object' ? Object.keys(S.games[k]).length : 0)];
      const cats = {}; (S.ledger || []).forEach(e => { cats[e.cat] = (cats[e.cat] || 0) + 1; });
      const rm = {}; Object.keys(S.roomMsgs || {}).forEach(k => { rm[k] = S.roomMsgs[k].length; });
      const tr = S.games && S.games.treasure; const trInfo = tr ? { drawn: tr.rounds.filter(r => r.status === 'drawn').length, compDone: !!S.games.trComp2, yueDone: !!S.games.trCompYue, yueMatch, comp: (tr.comp || []).map(x => ({ giftId: x.giftId, n: x.n })) } : null;
      return send(res, 200, { ok: true, top: out, games: g, ledgerCats: cats, roomMsgs: rm, treasure: trInfo });
    }
    if (op === 'ping') { await readState(); return send(res, 200, { ok: true, m: maintAt(), b: BUILD, t: Date.now(), v: curV, users: Object.keys(C.S.users).length, bytes: cur ? cur.length : 0, wipedNow: wiped }); }
    if (op === 'pwreq' && req.method === 'POST') { // 忘记密码：不需要登录
      const b = req.body || {}; await commit('addPwRequest', [String(b.username || '').slice(0, 30), String(b.note || '').slice(0, 200)], Date.now());
      return send(res, 200, { ok: true });
    }
    const who = await whoAmI(req);
    if (!who) return send(res, 401, { ok: false, code: 'NOT_LOGGED_IN' });
    const me = await ensureUser(who);
    if (C.S.users[me].status === 'banned') return send(res, 403, { ok: false, code: 'BANNED' });

    if (op === 'hb') { // 心跳：我还在线（在哪个房间）
      const room = String((req.body && req.body.room) || url.searchParams.get('room') || '').slice(0, 40) || null;
      await db()`insert into carat_seen (uid, room, at) values (${me}, ${room}, now()) on conflict (uid) do update set room = excluded.room, at = now()`;
      return send(res, 200, { ok: true, m: maintAt(), b: BUILD, t: Date.now() });
    }
    if (op === 'leave' && req.method === 'POST') { // 关掉网页：马上离开房间
      await db()`update carat_seen set at = now() - interval '1 hour' where uid = ${me}`;
      await readState(); const u = C.S.users[me]; if (u) { const rids = new Set([u.roomId, ...C.S.rooms.filter(r => r.seats.some(x => x.uid === me)).map(r => r.id)].filter(Boolean)); for (const rid of rids) await commit('leaveRoom', [me, rid], Date.now()); }
      return send(res, 200, { ok: true });
    }
    if (op === 'arch') { // 更早的游戏账单 / 游戏记录（已搬出平台资料）
      const kind = ['grec', 'work', 'bank', 'hb'].includes(url.searchParams.get('kind')) ? url.searchParams.get('kind') : 'ledger'; const before = +url.searchParams.get('before') || Date.now() + 1;
      let who = me; const q = String(url.searchParams.get('uid') || ''); if (q && q !== me) { await readState(); const am = C.adminAcct(me); if (!(am && am.status === 'active')) return send(res, 403, { ok: false, code: 'NO_PERMISSION' }); who = q; }
      const game = String(url.searchParams.get('game') || '').replace(/[^a-z]/g, '');
      const rows = await db()`select data from carat_archive where uid = ${who} and kind = ${kind} and at < ${before} order by at desc limit 100`;
      let list = rows.map(r => JSON.parse(r.data)); if (game) list = list.filter(x => (kind === 'ledger' ? (x.meta || {}).game : x.game) === game);
      return send(res, 200, { ok: true, list, more: rows.length === 100, next: rows.length ? JSON.parse(rows[rows.length - 1].data).at : null });
    }
    if (op === 'dwwbet' && req.method === 'POST') { // 下注：只在下注表加一行
      await readState(); const G = C.S.games; const c = G.cfg.dww; const a = C.adminAcct(me);
      const live = C.gameLive('dww'); const test = !live; if (test && !(a && a.status === 'active')) return send(res, 409, { ok: false, code: 'GAME_CLOSED' });
      const rd = C.dwwRound(); if (rd.phase !== 'bet' || rd.betEndsAt - Date.now() < 300) return send(res, 409, { ok: false, code: 'DWW_CLOSED' });
      const list = (Array.isArray(req.body && req.body.bets) ? req.body.bets : []).slice(0, 200).map(([ch, amt]) => [String(ch), +amt]);
      if (!list.length || list.some(([ch, amt]) => !C.DWW_CHARS.some(x => x.id === ch) || !c.chips.includes(amt))) return send(res, 400, { ok: false, code: 'BAD_QTY' });
      const total = list.reduce((x, b) => x + b[1], 0);
      const [p] = await db()`select coalesce(sum(amount), 0)::bigint as s from dww_bets where round = ${rd.no} and uid = ${me} and test = ${test}`;
      const avail = (test ? C.simBal(me) : C.S.users[me].coins) - +p.s;
      if (total > avail) return send(res, 409, { ok: false, code: test ? 'SIM_INSUFFICIENT' : 'INSUFFICIENT_COINS', avail });
      await db()`insert into dww_bets ${db()(list.map(([ch, amt]) => ({ round: rd.no, uid: me, char: ch, amount: amt, test })))}`;
      return send(res, 200, await dwwInfo(me, rd));
    }
    if (op === 'dww') { // 童话奇遇记画面需要的资料（很小）
      await readState(); await tickGames().catch(e => console.warn('[dww tick]', e.message));
      return send(res, 200, await dwwInfo(me, C.dwwRound()));
    }
    if (op === 'ev') { // 拿新事件（很小）；太久没同步就请网页重新载入快照
      await readState();
      const since = +url.searchParams.get('since') || 0; if (since > curV) return send(res, 200, { reload: true, seq: curV, b: BUILD, t: Date.now(), m: maintAt() });
      const rows = cachedRange(since, curV, 500) || await db()`select seq, ev from carat_events where seq > ${since} and seq <= ${curV} order by seq limit 500`; // 先从内存给
      if (rows.length && +rows[0].seq !== since + 1) return send(res, 200, { reload: true, seq: curV, b: BUILD, t: Date.now(), m: maintAt() });
      const am = C.adminAcct(me); const isAdm = !!(am && am.status === 'active'); // 管理员（隐私审查）看得到内容
      const evs = rows.map(r => { const e = JSON.parse(r.ev); e.seq = +r.seq; if (e.fn === 'sendDm' && e.args && e.args[0] !== me && e.args[1] !== me && !isAdm) { e.args = e.args.slice(); e.args[2] = ''; e.args[3] = null; } return e; });
      const last = rows.length ? +rows[rows.length - 1].seq : since;
      return send(res, 200, { ok: true, evs, seq: last, more: last < curV, dg: last === curV ? C.digest() : null, b: BUILD, t: Date.now(), m: maintAt() });
    }
    if (op === 'state') {
      await readState(); await reconcileTreasure().catch(e => { trChecked = false; console.warn('[treasure reconcile]', e.message); }); await reconcileYue().catch(e => { yueChecked = false; console.warn('[yueyue]', e.message); }); await tickGames(); await sweepOffline().catch(e => console.warn('[sweep]', e.message));
      const v = +url.searchParams.get('v');
      if (v === curV) return send(res, 200, { v: curV, m: maintAt(), b: BUILD, t: Date.now(), same: true, me });
      const body = stateResp(me);
      if (/gzip/.test(req.headers['accept-encoding'] || '') && body.length > 50000) { // 整份资料压缩后再送（Vercel 每次回应上限 4.5 MB；压缩后约十分之一，也省流量）
        const ck = curV + '|' + me; if (gzCache.v !== curV) { gzCache.v = curV; gzCache.m.clear(); } let gz = gzCache.m.get(ck); if (!gz) { gz = zlib.gzipSync(body, { level: 6 }); gzCache.m.set(ck, gz); } res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding'); res.setHeader('Cache-Control', 'no-store'); return res.end(gz);
      }
      return send(res, 200, null, body);
    }
    if (op === 'act' && req.method === 'POST') {
      const b = req.body || {}; const fn = String(b.fn || ''); const args = Array.isArray(b.args) ? b.args.slice() : [];
      if (!(fn in ACT) || typeof C[fn] !== 'function') return send(res, 400, { ok: false, code: 'BAD_OP' });
      const idx = ACT[fn]; if (idx >= 0) args[idx] = me; // 执行者 = 登录的人
      // 游戏一律用服务器时间（防止改本机时钟在开奖后下注）；其他动作允许少许误差，好让双方生成相同的 id
      let t = +b.t || Date.now(); if (GAME_FNS.has(fn) || Math.abs(t - Date.now()) > 10000) t = Date.now();
      // 主播任务：服务器先检查任务真的完成了，再记一笔「发放经验」（别的设备照着发，不用再算一次）
      if (fn === 'claimHostTask') { await readState(); try { const p = C.hostProgress(me).find(x => x.id === args[1]); if (!C.guildOf(me)) throw new C.BizError('NOT_HOST'); if (!p) throw new C.BizError('NOT_FOUND'); if (p.claimed) throw new C.BizError('ALREADY_CLAIMED'); if (!p.done) throw new C.BizError('TASK_NOT_DONE'); } catch (e) { if (e instanceof C.BizError) return send(res, 200, { ok: false, code: e.code, seq: curV, b: BUILD, t: Date.now() }); throw e; } }
      const pw = fn === 'resetUserPw' ? String(args[2] || '') : null;
      const cleanArgs = await externArgs(args); // 图片先存好，事件里只放链接
      let out, err = null;
      try { out = await commit(fn === 'claimHostTask' ? 'hostGrant' : fn, cleanArgs, t, { me, cid: String(b.cid || '').slice(0, 40) || undefined }); } // 顺便检查到期道具（me）
      catch (e) { if (e instanceof C.BizError) err = { code: e.code, extra: e.extra }; else throw e; }
      if (!err && pw) { const tu = C.S.users[args[1]]; if (tu && tu.cloudId) await setCloudPassword(tu.cloudId, pw); }
      tickGames().catch(() => {});
      return send(res, 200, err ? { ok: false, code: err.code, extra: err.extra === undefined ? null : err.extra, seq: curV, b: BUILD, t: Date.now() } : { ok: true, result: out.result === undefined ? null : out.result, seq: out.seq, b: BUILD, t: Date.now() });
    }
    return send(res, 404, { ok: false, code: 'NOT_FOUND' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { ok: false, code: e.code || 'SERVER_ERROR', message: String(e.message || e).slice(0, 200) });
  }
};
