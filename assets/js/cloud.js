/* Carat 克拉岛 · 云端账号（Supabase）阶段 1：登录 / 注册 / 个人资料
   publishable key 可以放在前端；secret key 绝不能放这里。 */
(function (G) {
  const URL_ = 'https://plkqudzorxqkoueiurix.supabase.co';
  const KEY = 'sb_publishable_M81kgc9rsP47K3RYwDWbhQ_i3HXkAR8';
  const off = G.CARAT_DEMO || /[?&](demo|local)=1/.test(location.search) || !G.supabase;
  const sb = off ? null : G.supabase.createClient(URL_, KEY, { auth: { persistSession: true, storageKey: 'carat_cloud_auth' } });
  const mail = u => String(u).trim().toLowerCase() + '@carat.app';
  const err = (code, msg) => { const e = new Error(msg || code); e.code = code === 'CLOUD' ? (msg || code) : code; e.cloud = true; return e; };
  const MAP = { 'Invalid login credentials': 'LOGIN_FAILED', 'User already registered': 'USERNAME_TAKEN' };
  const wrap = e => err(MAP[e.message] || 'CLOUD', e.message);

  async function loadMe(id) {
    const [p, a] = await Promise.all([
      sb.from('profiles').select('*').eq('id', id).single(),
      sb.from('admin_accounts').select('*').eq('user_id', id).maybeSingle()
    ]);
    if (p.error) throw wrap(p.error);
    const [w, k] = await Promise.all([
      sb.from('wallets').select('rm_cents,coins').eq('user_id', id).maybeSingle(),
      sb.from('packs_used').select('pack_id').eq('user_id', id)
    ]);
    if (w.data) p.data._wallet = w.data;
    if (k.data) p.data._packs = k.data.map(x => x.pack_id);
    return { profile: p.data, admin: a.data || null };
  }
  async function signIn(q, pw) {
    let username = String(q).trim();
    if (/^\d{5}$/.test(username)) { // 用 5 位数 ID 登录
      const r = await sb.from('profiles').select('username').eq('display_id', username).maybeSingle();
      if (r.data) username = r.data.username;
    }
    const r = await sb.auth.signInWithPassword({ email: mail(username), password: pw });
    if (r.error) throw wrap(r.error);
    sb.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', r.data.user.id).then(() => {});
    return loadMe(r.data.user.id);
  }
  async function signUp(username, pw, nickname) {
    const r = await sb.auth.signUp({ email: mail(username), password: pw, options: { data: { username, nickname } } });
    if (r.error) throw wrap(r.error);
    if (!r.data.session) throw err('CLOUD', 'Supabase 需要关闭 Confirm email');
    return loadMe(r.data.user.id);
  }
  async function signOut() { if (sb) await sb.auth.signOut(); }
  // 本地资料改动 → 同步到云端（失败不影响本地）
  const FIELDS = { nickname: 'nickname', signature: 'signature', region: 'region' };
  async function pushProfile(cloudId, patch) {
    if (!sb || !cloudId) return;
    const row = {};
    Object.keys(patch).forEach(k => { if (FIELDS[k]) row[FIELDS[k]] = patch[k]; });
    if (patch.gender) { row.gender = patch.gender; row.birthday = patch.birthday; row.profile_done = true; }
    if (!Object.keys(row).length) return;
    const r = await sb.from('profiles').update(row).eq('id', cloudId);
    if (r.error) console.warn('[cloud] profile sync failed', r.error.message);
  }
  /* ---------- 阶段 2：钱包（余额以云端为准） ---------- */
  const C = G.CaratStore;
  const cid = id => { const u = C && C.S.users[id]; return u && u.cloudId; };
  const localOf = cloudId => C && Object.values(C.S.users).find(u => u.cloudId === cloudId);
  function say(msg) {
    if (G.App && G.App.toast) return G.App.toast(msg, 'err');
    const root = document.getElementById('toast-root'); if (!root) return console.warn(msg);
    const t = document.createElement('div'); t.className = 'toast err'; t.textContent = msg; root.appendChild(t); setTimeout(() => t.remove(), 2600);
  }
  const errText = e => (G.CaratI18n ? G.CaratI18n.errMsg(e) : e.message);
  async function syncWallet(localId) {
    const c = cid(localId); if (!sb || !c) return;
    const [w, k] = await Promise.all([sb.from('wallets').select('rm_cents,coins').eq('user_id', c).maybeSingle(), sb.from('packs_used').select('pack_id').eq('user_id', c)]);
    if (w.data) C.setCloudWallet(localId, w.data, k.data ? k.data.map(x => x.pack_id) : null);
  }
  // 本地先完成（动画、榜单等照常），同时把同一笔交给服务器；服务器结果覆盖本地余额，被拒则回到服务器余额
  function send(localId, call) {
    return call.then(r => { if (r.error) throw wrap(r.error); if (r.data) C.setCloudWallet(localId, r.data); return r.data; })
      .catch(e => { say(errText(e)); syncWallet(localId); return null; });
  }
  const op = (localId, name, args, req) => send(localId, sb.rpc('wallet_op', { p_op: name, p_args: args, p_req: req ? cid(localId) + ':' + req : null }));
  function coinDelta(fn) { // 记下这次本地操作写入的账单，算出扣了多少、谁收了多少
    const n = C.S.ledger.length; const r = fn(); return { r, es: C.S.ledger.slice(n) };
  }
  if (sb && C) {
    const up = C.updateProfile, cp = C.completeProfile;
    C.updateProfile = (id, patch) => { const r = up(id, patch); pushProfile(cid(id), patch); return r; };
    C.completeProfile = (id, v) => { const r = cp(id, v); const u = C.S.users[id]; pushProfile(cid(id), { gender: u.gender, birthday: u.birthday }); return r; };

    const rc = C.recharge, rp = C.rechargePack, wd = C.withdraw, bm = C.buyMall, sg = C.sendGift, wo = C.walletOp;
    C.recharge = (id, rmCents, x, req) => { const r = rc(id, rmCents, x, req); if (cid(id)) op(id, 'recharge', { rm_cents: rmCents }, req); return r; };
    C.rechargePack = (id, packId, req) => { const r = rp(id, packId, req); if (cid(id)) op(id, 'pack', { pack_id: packId }, req); return r; };
    C.withdraw = (id, coins, req) => { const r = wd(id, coins, req); if (cid(id)) op(id, 'withdraw', { coins }, req); return r; };
    C.buyMall = (id, itemId, dur, req) => {
      const { r, es } = coinDelta(() => bm(id, itemId, dur, req));
      const spent = es.filter(e => e.userId === id && e.cat === 'mall').reduce((a, e) => a - e.amount, 0);
      if (cid(id) && spent > 0) op(id, 'spend', { coins: spent, cat: 'mall', meta: { itemId, dur } }, req);
      return r;
    };
    C.sendGift = (fromId, tos, giftId, qty, roomId, req, bag) => {
      const from = C.S.users[fromId]; const sp0 = from ? from.giftSpent || 0 : 0; const bc0 = (C.S.broadcasts || []).length;
      const { r, es } = coinDelta(() => sg(fromId, tos, giftId, qty, roomId, req, bag));
      if (!cid(fromId) || !r || r === true) return r;
      const spent = es.filter(e => e.userId === fromId && e.cat === 'gift_send').reduce((a, e) => a - e.amount, 0);
      const recv = es.filter(e => e.cat === 'gift_recv' && cid(e.userId)).map(e => ({ to: cid(e.userId), coins: e.amount, value: e.meta.value || 0, giftId: e.meta.giftId, qty: e.meta.qty }));
      const lid = r.txId; C.tx(() => C.markGiftSeen(lid));
      const body = { lid, giftId, qty, tos: [...new Set(tos)].map(cid).filter(Boolean), heart: r.value, spent: (from.giftSpent || 0) - sp0, recv,
        bcs: (C.S.broadcasts || []).slice(bc0).filter(b => b.scope).map(b => ({ scope: b.scope, total: b.total, giftId: b.giftId })), anim: !!r.anim, bag: !!bag };
      const post = tx => sb.from('gift_events').insert({ room_id: roomId || null, from_user: cid(fromId), body: Object.assign(body, { tx }) }).then(log);
      if (spent > 0) {
        const m = {}; recv.forEach(x => { m[x.to] = (m[x.to] || 0) + x.coins; });
        op(fromId, 'spend', { coins: spent, cat: 'gift_send', meta: { giftId, qty }, credits: Object.keys(m).map(to => ({ to, coins: m[to] })) }, req)
          .then(d => { if (d && d.tx) post(d.tx); });
      } else if (bag) post(null);
      return r;
    };
    C.walletOp = (actor, userId, wallet, o, amount, note, req) => {
      const r = wo(actor, userId, wallet, o, amount, note, req);
      const t = cid(userId);
      if (t && cid(actor)) send(userId, sb.rpc('admin_wallet_op', { p_target: t, p_wallet: wallet, p_op: o, p_amount: amount, p_note: note || '', p_req: req ? 'A:' + req : null }));
      return r;
    };
  }
  /* ---------- 阶段 3：开厅申请 / 房间 / 房间聊天 ---------- */
  const log = r => { if (r && r.error) { console.warn('[cloud]', r.error.message); say(errText(wrap(r.error))); } return r; };
  async function pushRoom(roomId) {
    const r = C.S.rooms.find(x => x.id === roomId); if (!r || !cid(r.owner)) return;
    const data = { name: r.name, displayId: r.displayId, tags: r.tags, cover: r.cover, cat: r.cat, notice: r.notice, official: !!r.official };
    log(await sb.from('rooms').upsert({ id: r.id, owner: cid(r.owner), data }));
  }
  if (sb && C) {
    const ar = C.applyRoom, rv = C.reviewRoomApp, co = C.createOfficialRoom, rs = C.roomSend;
    C.applyRoom = (userId, name, reason) => {
      const r = ar(userId, name, reason);
      if (cid(userId)) sb.from('room_apps').insert({ user_id: cid(userId), name: String(name).trim(), reason: reason || '' }).select().single()
        .then(x => { log(x); if (x.data) C.mirrorRoomApps([x.data]); });
      return r;
    };
    C.reviewRoomApp = (actor, appId, approve, reason) => {
      const r = rv(actor, appId, approve, reason);
      const a = C.S.roomApps.find(x => x.id === appId);
      if (a && a.cloudId) (async () => {
        if (approve && a.roomId) await pushRoom(a.roomId);
        log(await sb.from('room_apps').update({ status: approve ? 'approved' : 'rejected', reject_reason: approve ? '' : String(reason || '').trim(), room_id: a.roomId || null, reviewed_by: cid(actor) }).eq('id', a.cloudId));
      })();
      return r;
    };
    if (co) C.createOfficialRoom = (actor, name, ownerUid) => { const id = co(actor, name, ownerUid); pushRoom(id); return id; };
    C.roomSend = (rid, userId, text, replyId) => {
      const r = rs(rid, userId, text, replyId);
      const msgs = C.S.roomMsgs[rid] || []; const m = msgs[msgs.length - 1];
      if (cid(userId) && m && m.uid === userId) {
        const body = { text: m.text, lid: m.id }; if (m.replyTo) body.replyTo = m.replyTo;
        sb.from('room_msgs').insert({ room_id: rid, user_id: cid(userId), body }).select('id').single().then(x => { if (x.error) return log(x); C.tx(() => { m.cloudId = x.data.id; }); });
      }
      return r;
    };
  }
  // 拉取云端：用户、余额（Admin）、房间、开厅申请、最近聊天
  async function pullAll() {
    if (!sb || !C) return;
    const [p, w, rm, ap, ms] = await Promise.all([
      sb.from('profiles').select('*'), sb.from('wallets').select('user_id,rm_cents,coins'),
      sb.from('rooms').select('*').eq('status', 'open'), sb.from('room_apps').select('*').order('created_at'),
      sb.from('room_msgs').select('*').order('id', { ascending: false }).limit(300)
    ]);
    const [st, ge] = await Promise.all([
      sb.from('room_state').select('*'),
      sb.from('gift_events').select('*').gt('id', C.S.meta.giftCursor || 0).order('id').limit(2000)
    ]);
    if (p.data) {
      const wm = {}; (w.data || []).forEach(x => { wm[x.user_id] = x; });
      p.data.forEach(x => { if (wm[x.id]) x._wallet = wm[x.id]; });
      C.mirrorCloudUsers(p.data);
    }
    if (rm.data) C.mirrorRooms(rm.data);
    if (ap.data) C.mirrorRoomApps(ap.data);
    if (ms.data) C.ingestRoomMsgs(ms.data.reverse());
    if (st.data) st.data.forEach(x => { lastSeats[x.room_id] = JSON.stringify(x.seats); C.applySeats(x.room_id, x.seats); });
    if (rm.data) rm.data.forEach(x => cloudRooms.add(x.id));
    if (ge.data && ge.data.length) C.ingestGifts(ge.data);
    pulled = true;
  }
  /* ---------- 阶段 4：麦位与在线状态 ---------- */
  const lastSeats = {}; const cloudRooms = new Set(); let pulled = false; let pres = null; let myCloud = null; let presAt = 0; let lastRoomTracked;
  const seatJson = r => JSON.stringify(r.seats.map(x => ({ u: x.uid ? cid(x.uid) || null : null, locked: !!x.locked, muted: !!x.muted })));
  let seatTm = 0;
  function watchLocal() { // 本机改了麦位 → 推送；本人换房间 → 更新在线状态
    if (seatTm) return; seatTm = setTimeout(() => { seatTm = 0;
      if (!sb || !pulled || !myCloud) return;
      C.S.rooms.forEach(r => { if (!cloudRooms.has(r.id)) return; const j = seatJson(r); if (lastSeats[r.id] === j) return; lastSeats[r.id] = j;
        sb.from('room_state').upsert({ room_id: r.id, seats: JSON.parse(j), updated_by: myCloud, updated_at: new Date().toISOString() }).then(log); });
      const me = localOf(myCloud); const room = me ? me.roomId || null : null;
      if (pres && room !== lastRoomTracked) { lastRoomTracked = room; pres.track({ r: room }); }
    }, 120);
  }
  function startPresence(cloudId) {
    myCloud = cloudId; if (pres) return;
    pres = sb.channel('online', { config: { presence: { key: cloudId } } });
    pres.on('presence', { event: 'sync' }, () => {
      const st = pres.presenceState(); const map = {};
      Object.keys(st).forEach(k => { const metas = st[k] || []; const m = metas[metas.length - 1] || {}; map[k] = m.r || null; });
      const me = localOf(cloudId); C.setPresence(map, me && me.id);
      if (!presAt) presAt = Date.now();
      if (Date.now() - presAt > 15000) C.tx(() => { // 已离线的人自动下麦（房主 1 号麦保留）
        C.S.rooms.forEach(r => { if (!cloudRooms.has(r.id)) return; r.seats.forEach((x, i) => { if (i === 0 || !x.uid) return; const c = cid(x.uid); if (c && !(c in map)) x.uid = null; }); });
      });
    }).subscribe(status => { if (status === 'SUBSCRIBED') { const me = localOf(cloudId); lastRoomTracked = me ? me.roomId || null : null; pres.track({ r: lastRoomTracked }); } });
  }
  if (sb && C) { C.subscribe(watchLocal); G.addEventListener('hashchange', () => setTimeout(watchLocal, 200)); }
  // 打开页面时：已登录 → 同步，并订阅实时变化
  let chan = null;
  async function boot() {
    if (!sb || !C) return;
    const { data } = await sb.auth.getSession(); const s = data && data.session; if (!s) return;
    await pullAll(); startPresence(s.user.id);
    const u = localOf(s.user.id); if (u) syncWallet(u.id);
    // 之前只存在本机、还没送到云端的开厅申请 → 补送
    if (u) C.S.roomApps.filter(x => x.uid === u.id && x.status === 'pending' && !x.cloudId).forEach(x => {
      sb.from('room_apps').insert({ user_id: s.user.id, name: x.name, reason: x.reason || '' }).select().single().then(r => { if (r.data) C.mirrorRoomApps([r.data]); });
    });
    if (chan) return;
    chan = sb.channel('carat-' + s.user.id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'wallets', filter: 'user_id=eq.' + s.user.id }, ev => { const v = localOf(s.user.id); if (v && ev.new) C.setCloudWallet(v.id, ev.new); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_msgs' }, ev => { if (!localOf(ev.new.user_id)) pullAll(); else C.ingestRoomMsgs([ev.new]); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_apps' }, ev => { if (ev.new && ev.new.id) { if (!localOf(ev.new.user_id)) pullAll(); else C.mirrorRoomApps([ev.new]); } })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rooms' }, () => pullAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_state' }, ev => { const x = ev.new; if (!x || !x.room_id) return; if ((x.seats || []).some(y => y && y.u && !localOf(y.u))) return pullAll(); lastSeats[x.room_id] = JSON.stringify(x.seats); C.applySeats(x.room_id, x.seats); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gift_events' }, ev => {
        if (!localOf(ev.new.from_user)) return pullAll();
        const out = C.ingestGifts([ev.new]); if (out && out.length && G.App && G.App.remoteGift) G.App.remoteGift(out);
      })
      .subscribe();
  }
  if (sb) {
    sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_IN') setTimeout(boot, 300); if (ev === 'SIGNED_OUT') { if (chan) { sb.removeChannel(chan); chan = null; } if (pres) { sb.removeChannel(pres); pres = null; } myCloud = null; } });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') boot(); });
    setTimeout(boot, 500);
  }
  G.CaratCloud = { on: !off, signIn, signUp, signOut, pushProfile, loadMe, syncWallet, pullAll };
})(typeof window !== 'undefined' ? window : globalThis);
