/* Carat 克拉岛 · 线上同步（与 Caratland 相同的做法）
   - 数据只有一份，在服务器（/api）上；每台设备只显示服务器的数据
   - 每个动作：本机先显示结果（不用等），同时交给服务器用同一套规则执行；服务器结果为准
   - 有人做了任何动作 → 实时通知所有人去拿最新数据
   publishable key 可以放在前端；secret key 绝不能放这里。 */
(function (G) {
  const URL_ = 'https://plkqudzorxqkoueiurix.supabase.co';
  const KEY = 'sb_publishable_M81kgc9rsP47K3RYwDWbhQ_i3HXkAR8';
  const SKEY = 'carat_v1_state';
  const off = G.CARAT_DEMO || /[?&](demo|local)=1/.test(location.search) || !G.supabase;
  const sb = off ? null : G.supabase.createClient(URL_, KEY, { auth: { persistSession: true, storageKey: 'carat_cloud_auth' } });
  const required = /^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !G.CARAT_DEMO && !/[?&](demo|local)=1/.test(location.search);
  const C = G.CaratStore;
  if (sb) { G.CARAT_NO_EXT = true; G.CARAT_MEM = true; } // 线上版：图片由服务器提供；每个分页各自一份数据，不互相覆盖
  const mail = u => String(u).trim().toLowerCase() + '@carat.app';
  const err = (code, msg) => { const e = new Error(msg || code); e.code = code === 'CLOUD' ? (msg || code) : code; e.cloud = true; return e; };
  const MAP = { 'Invalid login credentials': 'LOGIN_FAILED', 'User already registered': 'USERNAME_TAKEN' };
  const wrap = e => err(MAP[e.message] || 'CLOUD', e.message);
  const errText = e => (G.CaratI18n ? G.CaratI18n.errMsg(e) : e.message);
  function say(msg) {
    if (G.App && G.App.toast) return G.App.toast(msg, 'err');
    const root = document.getElementById('toast-root'); if (!root) return console.warn(msg);
    const t = document.createElement('div'); t.className = 'toast err'; t.textContent = msg; root.appendChild(t); setTimeout(() => t.remove(), 2600);
  }

  /* ---------- 服务器 ---------- */
  let meId = null, live = false; const skewS = []; let build = null, updShown = false;
  // 平台更新后：自动换成新版本（保留登录，不用重新登录）
  function updated() {
    if (updShown || !live) return; updShown = true;
    const L = (zh, en) => (G.CaratI18n ? G.CaratI18n.L(zh, en) : zh);
    showMaint(0); say(L('已更新到最新版本', 'Updated to the latest version'));
    setTimeout(() => location.reload(), 1200);
  }
  // 维修通知：画面最上方倒数，时间到显示「正在更新」
  let maintEl = null, maintTimer = 0, maintAt = 0;
  function showMaint(at) {
    at = +at || 0; if (at === maintAt) return; maintAt = at;
    clearInterval(maintTimer); if (!at) { if (maintEl) { maintEl.remove(); maintEl = null; } return; }
    const L = (zh, en) => (G.CaratI18n ? G.CaratI18n.L(zh, en) : zh);
    if (!maintEl) { maintEl = document.createElement('div'); maintEl.className = 'maint-bar'; document.body.appendChild(maintEl); }
    const tick = () => { const left = Math.max(0, Math.ceil((maintAt - (Date.now() + (skewS.length ? skewS[skewS.length >> 1] : 0))) / 1000));
      maintEl.innerHTML = left > 0 ? '🔧 <b>' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + '</b> ' + L('后系统更新', 'until update') : '🔧 ' + L('正在更新…', 'Updating…'); };
    tick(); maintTimer = setInterval(tick, 1000);
  }

  let lastTok = null;
  const within = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(err('CLOUD', msg)), ms))]); // 等太久就放弃（手机网络卡住 / 多个分页互相等登录锁）
  async function token() { let data; try { ({ data } = await within(sb.auth.getSession(), 8000, 'TOKEN_TIMEOUT')); } catch (e) { return lastTok; } lastTok = data && data.session ? data.session.access_token : null; return lastTok; }
  async function api(op, body, qs) {
    const tk = await token(); const h = { 'Content-Type': 'application/json' }; if (tk) h.Authorization = 'Bearer ' + tk;
    const t0 = Date.now();
    const r = await fetch('/api/index?op=' + op + (qs || ''), { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch (e) { throw err('CLOUD', '服务器没有回应（' + r.status + '）'); }
    if (j && 'm' in j) showMaint(j.m); // 维修通知
    if (j && j.b) { if (!build) build = j.b; else if (j.b !== build) updated(); } // 平台有新版本
    if (j && j.t) { const est = j.t - (t0 + Date.now()) / 2; skewS.push(est); if (skewS.length > 5) skewS.shift(); C.setClockSkew(skewS.slice().sort((a, b) => a - b)[skewS.length >> 1]); } // 跟服务器对时
    if (r.status >= 400 && !j.state) throw err(j.code === 'NO_DATABASE_URL' ? 'CLOUD' : (j.code || 'CLOUD'), j.code === 'NO_DATABASE_URL' ? '服务器还没设置 DATABASE_URL' : (j.message || j.code));
    return j;
  }
  /* ---------- 同步：确认过的数据（canon）+ 自己还没被确认的动作（pend） ----------
     服务器给每个动作一个编号（事件）。每台设备按编号顺序套用同样的事件 → 大家看到的一样。
     自己的动作先显示（不用等），服务器的事件回来后，以服务器为准。 */
  let canon = null; let cseq = 0; const pend = []; let cidN = 0; // canon：确认过的资料（内存里的对象，不再是文字）
  const copyOf = o => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
  const localPend = () => pend.some(p => !p.remote);
  function ownCopy() { if (C.S === canon) C.useState(copyOf(canon)); } // 自己要先改画面时：先复制一份，确认过的资料不动
  const newCid = () => 'c' + Date.now().toString(36) + (cidN++).toString(36) + Math.random().toString(36).slice(2, 5);
  function show() { // 显示的数据 = 确认过的 + 自己还没确认的动作
    if (canon == null) return;
    C.useState(localPend() ? copyOf(canon) : canon); // 没有待确认的动作（大部分时间）：直接用，不复制
    for (let i = 0; i < pend.length; i++) { const p = pend[i]; if (p.remote) continue; try { C.applyEvent(p.ev); } catch (e) { pend.splice(i--, 1); } }
    overlayPresence(C.S); C.replaceState(C.S); // 通知页面重画一次
  }
  function loadState(j) { if (!j || !j.state) return; canon = j.state; cseq = j.v; meId = j.me; show(); apAll(); }
  function applyEvents(evs, dg) {
    if (!evs.length && dg == null) return;
    C.useState(canon); let bad = false; const got = []; // 新事件直接加在确认过的资料上
    evs.forEach(e => { try { C.applyEvent(e); } catch (x) { bad = true; console.warn('[sync] replay', e.seq, x.code || x.message); } cseq = e.seq; if (e.cid) got.push(e.cid); if (e.cid) { const i = pend.findIndex(p => p.cid === e.cid); if (i >= 0) pend.splice(i, 1); } });
    if (bad || (dg != null && C.digest() !== dg)) { console.warn('[sync] 校对码不一致，重新同步'); return resync(); }
    show(); apDone(got);
  }
  let pulling = false, again = false, pullTm = 0;
  function pullSoon() { if (pullTm) return; pullTm = setTimeout(() => { pullTm = 0; pull(); }, 250); } // 多人同时操作时合并成一次
  async function pull() {
    if (!sb || !live || canon == null) return;
    if (pulling) { again = true; return; } pulling = true;
    try {
      for (let n = 0; n < 20; n++) {
        const j = await api('ev', null, '&since=' + cseq);
        if (j.reload) { await resync(); break; }
        applyEvents(j.evs || [], j.dg);
        if (!j.more) break;
      }
    } catch (e) { console.warn('[sync] pull', e.message); }
    finally { pulling = false; if (again) { again = false; pull(); } }
  }
  async function resync() { try { const j = await api('state', null, '&v=0'); loadState(j); } catch (e) { console.warn('[sync] resync', e.message); } }

  /* ---------- 所有动作：本机先显示，再交给服务器（按顺序） ---------- */
  const ACTS = ['workStart', 'workSubmit', 'workSettle', 'workSave', 'workResume', 'idleStart', 'idleStop', 'idleClaim', 'adminWorkCfg', 'adminSetNewUserRm', 'transferRm', 'dcBuy', 'dcTopup', 'adminDcGrant', 'adminDcStatus', 'adminDcMonthly', 'adminDcFree', 'adminXferRule', 'completeProfile', 'updateProfile', 'recharge', 'rechargePack', 'withdraw', 'sendGift', 'buyMall', 'equip', 'unequip', 'redeem', 'adminAdjust', 'settleGuild',
    'applyGuildCreate', 'applyGuildJoin', 'reviewGuildJoin', 'requestGuildExit', 'reviewGuildExit', 'setGuildRole', 'claimTask', 'toggleFollow', 'toggleBlock', 'togglePinUser',
    'sendDm', 'setConv', 'deleteConvs', 'postMoment', 'deleteMoment', 'reactMoment', 'commentMoment', 'report', 'roomStep', 'setFanMedalName', 'applyRoom', 'saveAdmin',
    'setAdminStatus', 'walletOp', 'takedownMoment', 'dismissReport', 'resolveReport', 'bankDeposit', 'bankWithdraw', 'bankFixedOpen', 'bankFixedEarly', 'bankVaultOpen', 'bankVaultRename', 'bankVaultClose', 'bankVaultIn', 'bankVaultOut', 'adminBankCfg', 'taskClaim', 'taskClaimAll', 'adminTaskSave', 'adminTaskStatus', 'guildTaskCreate', 'guildTaskEnd', 'hbSend', 'hbClaim', 'reviewRoomApp', 'createOfficialRoom', 'setRoomStatus', 'adminSetRoomAdmin', 'assignRoomToGuild',
    'dissolveGuild', 'updateGuildProfile', 'saveGift', 'setGiftListed', 'saveMallItem', 'setMallListed', 'setCodeActive', 'createCode', 'setUserStatus', 'resetUserPw',
    'deleteUserPw', 'reviewGuildApp', 'guildRemoveMember', 'privacyLog', 'openBox', 'yyjBuy', 'yyjUse', 'yyjSynth', 'digCarrot', 'openCarrotChest', 'buyGems',
    'joinTreasure', 'gameBagGive', 'adminGrantGift', 'buyDeco', 'adminGrantDeco', 'saveDecoItem', 'slotSpin', 'setGameOpen', 'saveTreasureItem', 'setSim', 'setGameConfig', 'setGameStatus', 'gameBagSend', 'logMomentView', 'logProfileVisit',
    'enterRoom', 'leaveRoom', 'updateRoomSettings', 'claimHostTask', 'setCollThresholds', 'roomEnterMsg', 'ackPopup', 'readNotifs', 'openDm', 'reverse', 'roomSend', 'roomSticker', 'seatAction', 'setRoomAdmin', 'clearHeart', 'processAutoExits'];
  const q = []; let sending = false;
  function enqueue(p) { q.push(p); if (!sending) next(); }
  async function next() {
    const p = q.shift(); if (!p) { sending = false; return; } sending = true;
    try {
      const j = await api('act', { fn: p.ev.fn, args: p.ev.args, t: p.ev.t, cid: p.cid });
      if (j.ok === false) { const e = Object.assign(new Error(j.code), { code: j.code, extra: j.extra }); drop(p); if (p.reject) p.reject(e); else say(errText(e)); }
      else { if (p.resolve) p.resolve(j.result); notifyOthers(); }
    } catch (e) { drop(p); if (p.reject) p.reject(e); else say(errText(e)); }
    pull(); next();
  }
  function drop(p) { const i = pend.indexOf(p); if (i >= 0) { pend.splice(i, 1); show(); } } // 服务器拒绝：拿掉、画面改回来
  const syncedNow = () => Date.now() + (skewS.length ? skewS.slice().sort((a, b) => a - b)[skewS.length >> 1] || 0 : 0);
  if (sb && C) {
    ACTS.forEach(fn => {
      const orig = C[fn]; if (typeof orig !== 'function') return;
      C[fn] = (...args) => {
        if (!live || canon == null) return orig(...args);
        const p = { cid: newCid(), ev: { fn, args: JSON.parse(JSON.stringify(args === undefined ? [] : args)), t: syncedNow(), seed: 1 + Math.floor(Math.random() * 2e9), me: meId } };
        p.ev.cid = p.cid;
        ownCopy(); let r; try { r = C.applyEvent(p.ev); } catch (e) { show(); throw e; } // 规则不通过：画面改回来、直接提示，不会送出
        pend.push(p); enqueue(p);
        return r;
      };
    });
    // 页面程序直接改资料（记录登入时间、本地整理等）：改在副本上，确认过的资料只由服务器事件改
    const otx = C.tx; C.tx = fn => { if (live && canon != null) ownCopy(); return otx(fn); };
    // 后台批量修改（adminTx 里是一段程序，不能直接送出）：比较前后差异，送出改动
    const atx = C.adminTx;
    C.adminTx = (actor, perm, fn) => {
      if (!live || canon == null) return atx(actor, perm, fn);
      ownCopy(); const before = copyOf(C.S);
      let r; try { r = atx(actor, perm, fn); } catch (e) { show(); throw e; }
      const after = C.S; const patch = { top: {}, users: {}, items: {} };
      Object.keys(after).forEach(k => { if (k === 'users' || k === 'meta' || k === 'processed' || k === 'audit') return; if (JSON.stringify(after[k]) === JSON.stringify(before[k])) return;
        const a = after[k], b = before[k];
        if (Array.isArray(a) && Array.isArray(b) && a.every(x => x && x.id)) { const bm = {}; b.forEach(x => { if (x && x.id) bm[x.id] = JSON.stringify(x); }); patch.items[k] = a.filter(x => bm[x.id] !== JSON.stringify(x)); }
        else patch.top[k] = a; });
      Object.keys(after.users).forEach(id => { if (JSON.stringify(after.users[id]) !== JSON.stringify((before.users || {})[id])) patch.users[id] = after.users[id]; });
      if (Object.keys(patch.top).length || Object.keys(patch.users).length || Object.keys(patch.items).length) {
        const p = { cid: newCid(), ev: { fn: 'adminPatch', args: [actor, perm, JSON.parse(JSON.stringify(patch))], t: syncedNow(), seed: 1, me: meId } }; p.ev.cid = p.cid; pend.push(p); enqueue(p);
      }
      return r;
    };
    const apr = C.addPwRequest;
    C.addPwRequest = (q0, note) => { if (!required) return apr(q0, note); fetch('/api/index?op=pwreq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: q0, note }) }).catch(() => {}); return true; };
  }

  // 随机结果（盲盒、抽奖、老虎机）：不在本机先开，直接用服务器开出的结果 → 自己和别人看到的一样
  // 服务器结果要等这一笔事件同步进本机资料后才交给画面（不然余额 / 道具数字会先跳回去再跳下来）
  const apWait = new Map(), apSeen = new Set(); function waitAp(cid, fn) { if (apSeen.delete(cid)) return fn(); const t = setTimeout(() => { if (apWait.delete(cid)) fn(); }, 6000); apWait.set(cid, () => { clearTimeout(t); fn(); }); }
  function apDone(cids) { cids.forEach(c => { const f = apWait.get(c); if (f) { apWait.delete(c); f(); } else { apSeen.add(c); if (apSeen.size > 200) apSeen.delete(apSeen.values().next().value); } }); }
  function apAll() { const fs = [...apWait.values()]; apWait.clear(); fs.forEach(f => f()); }
  function remote(fn, ...args) {
    if (!live || canon == null) { try { return Promise.resolve(C[fn](...args)); } catch (e) { return Promise.reject(e); } }
    return new Promise((resolve, reject) => { const p = { cid: newCid(), remote: true, ev: { fn, args: JSON.parse(JSON.stringify(args)), t: syncedNow(), me: meId } }; p.ev.cid = p.cid; p.resolve = r => { waitAp(p.cid, () => resolve(r)); pull(); }; p.reject = reject; enqueue(p); });
  }

  /* ---------- 童话奇遇记快速通道 ---------- */
  function dwwInfo() { return api('dww'); }
  let betBuf = [], betTm = 0;
  function dwwBet(ch, amt) { // 0.15 秒内的连点合并成一次送出
    return new Promise((resolve, reject) => { betBuf.push({ ch, amt, resolve, reject }); if (!betTm) betTm = setTimeout(flushBets, 150); });
  }
  async function flushBets() {
    betTm = 0; const buf = betBuf; betBuf = []; if (!buf.length) return;
    try { const j = await api('dwwbet', { bets: buf.map(b => [b.ch, b.amt]) }); if (j.ok === false) throw Object.assign(new Error(j.code), { code: j.code }); buf.forEach(b => b.resolve(j)); }
    catch (e) { buf.forEach(b => b.reject(e)); }
  }

  /* ---------- 账号 ---------- */
  async function connect() { // 登录后：从服务器拿数据，返回我在数据里的 id
    live = true; canon = null; cseq = 0; pend.length = 0; C.setDwwRemote(true); C.setLazy(true); // 游戏开奖结果只用服务器的
    try { const j = await within(api('state', null, '&v=0'), 40000, '读取资料超时，请再按一次登录'); loadState(j); startRealtime(); for (let i = 0; i < 3; i++) await api('ping').catch(() => {}); return j.me; }
    catch (e) { live = false; throw e; }
  }
  async function signIn(q0, pw) {
    let username = String(q0).trim();
    if (/^\d{5}$/.test(username)) { // 用 5 位数 ID 登录
      const r = await sb.from('profiles').select('username').eq('display_id', username).maybeSingle();
      if (r.data) username = r.data.username;
    }
    const r = await within(sb.auth.signInWithPassword({ email: mail(username), password: pw }), 20000, '登录超时，请检查网络后再按一次（分页开太多也可能卡住，可以关掉一些）');
    if (r.error) throw wrap(r.error);
    return connect();
  }
  async function signUp(username, pw, nickname) {
    const r = await sb.auth.signUp({ email: mail(username), password: pw, options: { data: { username, nickname } } });
    if (r.error) throw wrap(r.error);
    if (!r.data.session) throw err('CLOUD', 'Supabase 需要关闭 Confirm email');
    return connect();
  }
  async function changePassword(pw) { const r = await sb.auth.updateUser({ password: pw }); if (r.error) throw wrap(r.error); return true; }
  async function signOut() { live = false; canon = null; pend.length = 0; C.setDwwRemote(false); C.setLazy(false); stopRealtime(); if (sb) await sb.auth.signOut(); }

  /* ---------- 实时：有人动了数据 → 通知大家；在线名单 ---------- */
  let chan = null, pres = null, myCloud = null; let presMap = {};
  function notifyOthers() { if (chan) chan.send({ type: 'broadcast', event: 'v', payload: { v: cseq + 1 } }).catch(() => {}); }
  function overlayPresence(S) { // 在线名单叠加到数据上（不另外存一次）
    if (!myCloud || !S || !S.users) return false; let ch = false;
    Object.values(S.users).forEach(u => { if (!u.cloudId || u.id === meId) return; const on = Object.prototype.hasOwnProperty.call(presMap, u.cloudId); const r = on ? presMap[u.cloudId] || null : null; if (u.online !== on || (u.roomId || null) !== r) { u.online = on; u.roomId = r; ch = true; } });
    return ch;
  }
  let lastTracked;
  function trackRoom() { if (!pres || !meId || !C.S.users[meId]) return; const r = C.S.users[meId].roomId || null; if (r !== lastTracked) { lastTracked = r; pres.track({ r }); if (G.CaratHeartbeat) G.CaratHeartbeat(); } }
  async function startRealtime() {
    const { data } = await sb.auth.getSession(); const s = data && data.session; if (!s) return;
    myCloud = s.user.id;
    if (!chan) chan = sb.channel('carat-sync').on('broadcast', { event: 'v' }, m => { if (m.payload && m.payload.v > cseq) pullSoon(); }).subscribe();
    if (!pres) {
      pres = sb.channel('online', { config: { presence: { key: myCloud } } });
      pres.on('presence', { event: 'sync' }, () => {
        const st = pres.presenceState(); presMap = {};
        Object.keys(st).forEach(k => { const metas = st[k] || []; const m = metas[metas.length - 1] || {}; presMap[k] = m.r || null; });
        if (canon != null && overlayPresence(C.S)) C.replaceState(C.S);
      }).subscribe(status => { if (status === 'SUBSCRIBED') { lastTracked = undefined; trackRoom(); } });
    }
  }
  function stopRealtime() { if (chan) { sb.removeChannel(chan); chan = null; } if (pres) { sb.removeChannel(pres); pres = null; } myCloud = null; }
  if (sb && C) {
    C.subscribe(() => setTimeout(trackRoom, 50));
    G.addEventListener('hashchange', () => setTimeout(trackRoom, 200));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
    setInterval(pull, 10000); // 保底：每 10 秒对一次（只拿新事件，很小）
    setInterval(() => { if (live) api('ping').catch(() => {}); }, 30000); // 每 30 秒跟服务器对时
    // 心跳：每 20 秒告诉服务器「我还在线、在哪个房间」；超过 75 秒没心跳会被移出房间
    const hb = () => { if (!live || !meId || !C.S.users[meId]) return; api('hb', { room: C.S.users[meId].roomId || null }).catch(() => {}); };
    setInterval(hb, 20000); G.CaratHeartbeat = hb;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') hb(); });
    // 关掉网页：马上离开房间
    G.addEventListener('pagehide', () => { if (!live || !lastTok) return; try { fetch('/api/index?op=leave', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lastTok }, body: '{}' }); } catch (e) { /* ignore */ } });
  }

  /* ---------- 打开页面 ---------- */
  async function boot() {
    if (!sb || !C) return;
    const { data } = await sb.auth.getSession(); const s = data && data.session;
    let adm = null; try { adm = JSON.parse(sessionStorage.getItem('carat_admin_session') || 'null'); } catch (e) {}
    if (!s) { // 没有云端登录 → 本机旧登录一律退出
      if (G.App && G.App.me) G.App.logout();
      if (adm) { sessionStorage.removeItem('carat_admin_session'); location.reload(); }
      return;
    }
    let me;
    try { me = await connect(); } catch (e) { say(errText(e)); return; }
    // 重新打开网页：从首页开始；之前还挂在房间里就先离开
    const mu = C.S.users[me]; if (mu && mu.roomId && !/^#\/room\//.test(location.hash)) C.leaveRoom(me, mu.roomId);
    if (G.CaratHeartbeat) G.CaratHeartbeat();
    if (G.App && G.App.me && G.App.me !== me) G.App.logout();
    if (adm && adm.uid !== me) { sessionStorage.removeItem('carat_admin_session'); location.reload(); }
  }
  if (sb) setTimeout(boot, 50);

  const arch = (kind, before, game, uid) => api('arch', null, '&kind=' + kind + (before ? '&before=' + before : '') + (game ? '&game=' + game : '') + (uid ? '&uid=' + encodeURIComponent(uid) : ''));
  G.CaratCloud = { on: !off, required, arch, changePassword, signIn, signUp, signOut, pull, remote, dwwInfo, dwwBet, get live() { return live; }, get me() { return meId; } };
})(typeof window !== 'undefined' ? window : globalThis);
