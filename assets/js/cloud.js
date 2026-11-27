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
  let ver = 0, meId = null, live = false; const skewS = []; let build = null, updShown = false;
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
      maintEl.innerHTML = left > 0 ? '🔧 ' + L('系统将于 ', 'Maintenance in ') + '<b>' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + '</b>' + L(' 后更新，请先完成手上的下注或送礼', ' — please finish your bets and gifts') : '🔧 ' + L('正在更新，请稍候…完成后会自动换成新版本', 'Updating… the page will refresh automatically'); };
    tick(); maintTimer = setInterval(tick, 1000);
  }

  let lastTok = null;
  async function token() { const { data } = await sb.auth.getSession(); lastTok = data && data.session ? data.session.access_token : null; return lastTok; }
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
  // 用服务器的数据整份替换本机（在线状态叠加上去）
  function apply(j) {
    if (!j || !j.state) return;
    if (j.v < ver) return; ver = j.v; meId = j.me;
    overlayPresence(j.state);
    try { C.replaceState(j.state); } catch (e) { console.warn('[cloud] apply', e); } // 只写一次、通知页面重新渲染
  }
  let pulling = null;
  let pullTm = 0;
  function pullSoon() { if (pullTm) return; pullTm = setTimeout(() => { pullTm = 0; pull(); }, 500); } // 多人同时操作时合并成一次
  function pull() {
    if (!sb || !live) return Promise.resolve();
    if (pending) { again = true; return Promise.resolve(); }
    if (!pulling) pulling = api('state', null, '&v=' + ver).then(j => { if (!j.same && !pending) apply(j); }).catch(e => console.warn('[cloud] pull', e.message)).finally(() => { pulling = null; });
    return pulling;
  }

  /* ---------- 所有动作：本机先跑，再交给服务器 ---------- */
  const ACTS = ['completeProfile', 'updateProfile', 'recharge', 'rechargePack', 'withdraw', 'sendGift', 'buyMall', 'equip', 'unequip', 'redeem', 'adminAdjust', 'settleGuild',
    'applyGuildCreate', 'applyGuildJoin', 'reviewGuildJoin', 'requestGuildExit', 'reviewGuildExit', 'setGuildRole', 'claimTask', 'toggleFollow', 'toggleBlock', 'togglePinUser',
    'sendDm', 'setConv', 'deleteConvs', 'postMoment', 'deleteMoment', 'reactMoment', 'commentMoment', 'report', 'roomStep', 'setFanMedalName', 'applyRoom', 'saveAdmin',
    'setAdminStatus', 'walletOp', 'takedownMoment', 'dismissReport', 'reviewRoomApp', 'createOfficialRoom', 'setRoomStatus', 'adminSetRoomAdmin', 'assignRoomToGuild',
    'dissolveGuild', 'updateGuildProfile', 'saveGift', 'setGiftListed', 'saveMallItem', 'setMallListed', 'setCodeActive', 'createCode', 'setUserStatus', 'resetUserPw',
    'deleteUserPw', 'reviewGuildApp', 'guildRemoveMember', 'privacyLog', 'openBox', 'dwwBet', 'yyjBuy', 'yyjUse', 'yyjSynth', 'digCarrot', 'openCarrotChest', 'buyGems',
    'joinTreasure', 'slotSpin', 'setGameOpen', 'saveTreasureItem', 'setSim', 'setGameConfig', 'setGameStatus', 'gameBagSend', 'logMomentView', 'logProfileVisit',
    'enterRoom', 'leaveRoom', 'roomEnterMsg', 'ackPopup', 'readNotifs', 'openDm', 'reverse', 'roomSend', 'roomSticker', 'seatAction', 'setRoomAdmin', 'clearHeart',
    'processAutoExits', 'dwwSync', 'trSweep'];
  const q = []; let pending = 0; let again = false;
  function enqueue(job) {
    // 童话奇遇记：还没送出的下注合并成一笔（快速连点也只送一次，赶得上下注时间）
    if (job.fn === 'dwwBet') {
      const bet = [job.args[1], job.args[2]]; const last = q.length > 1 ? q[q.length - 1] : null;
      if (last && last.fn === 'dwwBets' && !last.resolve) { last.args[1].push(bet); return; }
      job = { fn: 'dwwBets', args: [job.args[0], [bet], 'qb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)], t: job.t };
    }
    q.push(job); pending++; if (q.length === 1) next();
  }
  function next() {
    const job = q[0]; if (!job) return;
    const { resolve, reject } = job; delete job.resolve; delete job.reject;
    api('act', job).then(j => {
      if (j.ok === false && j.code) { if (reject) reject(Object.assign(new Error(j.code), { code: j.code, extra: j.extra })); else say(errText({ code: j.code, extra: j.extra })); }
      else if (resolve) resolve(j.result);
      job.res = j;
    }).catch(e => { if (reject) reject(e); else say(errText(e)); job.res = null; }).finally(() => {
      q.shift(); pending--;
      if (!q.length) { // 所有动作都送出后，用服务器的最终结果
        if (job.res && job.res.state) apply(job.res); else pull();
        notifyOthers();
        if (again) { again = false; pull(); }
      }
      next();
    });
  }
  if (sb && C) {
    ACTS.forEach(fn => {
      const orig = C[fn]; if (typeof orig !== 'function') return;
      C[fn] = (...args) => {
        if (!live) return orig(...args);
        const t = Date.now() + (skewS.length ? skewS[skewS.length >> 1] || 0 : 0);
        const r = C.withTime(t, () => orig(...args)); // 出错会直接提示，不会送服务器
        enqueue({ fn, args: JSON.parse(JSON.stringify(args === undefined ? [] : args)), t });
        return r;
      };
    });
    // 后台批量修改（adminTx 里是一段程序，不能直接送出）：比较前后差异，送出改动
    const atx = C.adminTx;
    C.adminTx = (actor, perm, fn) => {
      if (!live) return atx(actor, perm, fn);
      const before = JSON.parse(C.rawState() || '{}');
      const r = atx(actor, perm, fn);
      const after = C.S; const patch = { top: {}, users: {} };
      patch.items = {};
      Object.keys(after).forEach(k => { if (k === 'users' || k === 'meta' || k === 'processed' || k === 'audit') return; if (JSON.stringify(after[k]) === JSON.stringify(before[k])) return;
        const a = after[k], b = before[k];
        if (Array.isArray(a) && Array.isArray(b) && a.every(x => x && x.id)) { const bm = {}; b.forEach(x => { if (x && x.id) bm[x.id] = JSON.stringify(x); }); patch.items[k] = a.filter(x => bm[x.id] !== JSON.stringify(x)); } // 只送改动的那几项
        else patch.top[k] = a; });
      Object.keys(after.users).forEach(id => { if (JSON.stringify(after.users[id]) !== JSON.stringify((before.users || {})[id])) patch.users[id] = after.users[id]; });
      if (Object.keys(patch.top).length || Object.keys(patch.users).length || Object.keys(patch.items).length) enqueue({ fn: 'adminPatch', args: [actor, perm, JSON.parse(JSON.stringify(patch))], t: Date.now() });
      return r;
    };
    const apr = C.addPwRequest;
    C.addPwRequest = (q0, note) => { if (!required) return apr(q0, note); fetch('/api/index?op=pwreq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: q0, note }) }).catch(() => {}); return true; };
  }

  // 随机结果（盲盒、抽奖）：不在本机先开，直接用服务器开出的结果 → 自己和别人看到的一样
  function remote(fn, ...args) {
    if (!live) { try { return Promise.resolve(C[fn](...args)); } catch (e) { return Promise.reject(e); } }
    return new Promise((resolve, reject) => enqueue({ fn, args: JSON.parse(JSON.stringify(args)), t: Date.now(), resolve, reject }));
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
    live = true; ver = 0; C.setDwwRemote(true); // 游戏开奖结果只用服务器的
    try { const j = await api('state', null, '&v=0'); apply(j); startRealtime(); for (let i = 0; i < 3; i++) await api('ping').catch(() => {}); return j.me; }
    catch (e) { live = false; throw e; }
  }
  async function signIn(q0, pw) {
    let username = String(q0).trim();
    if (/^\d{5}$/.test(username)) { // 用 5 位数 ID 登录
      const r = await sb.from('profiles').select('username').eq('display_id', username).maybeSingle();
      if (r.data) username = r.data.username;
    }
    const r = await sb.auth.signInWithPassword({ email: mail(username), password: pw });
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
  async function signOut() { live = false; C.setDwwRemote(false); stopRealtime(); if (sb) await sb.auth.signOut(); }

  /* ---------- 实时：有人动了数据 → 通知大家；在线名单 ---------- */
  let chan = null, pres = null, myCloud = null; let presMap = {};
  function notifyOthers() { if (chan) chan.send({ type: 'broadcast', event: 'v', payload: { v: ver } }).catch(() => {}); }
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
    if (!chan) chan = sb.channel('carat-sync').on('broadcast', { event: 'v' }, m => { if (m.payload && m.payload.v > ver) pullSoon(); }).subscribe();
    if (!pres) {
      pres = sb.channel('online', { config: { presence: { key: myCloud } } });
      pres.on('presence', { event: 'sync' }, () => {
        const st = pres.presenceState(); presMap = {};
        Object.keys(st).forEach(k => { const metas = st[k] || []; const m = metas[metas.length - 1] || {}; presMap[k] = m.r || null; });
        if (overlayPresence(C.S)) C.replaceState(C.S);
      }).subscribe(status => { if (status === 'SUBSCRIBED') { lastTracked = undefined; trackRoom(); } });
    }
  }
  function stopRealtime() { if (chan) { sb.removeChannel(chan); chan = null; } if (pres) { sb.removeChannel(pres); pres = null; } myCloud = null; }
  if (sb && C) {
    C.subscribe(() => setTimeout(trackRoom, 50));
    G.addEventListener('hashchange', () => setTimeout(trackRoom, 200));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
    setInterval(pull, 15000); // 保底：每 15 秒对一次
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

  G.CaratCloud = { on: !off, required, changePassword, signIn, signUp, signOut, pull, remote, dwwInfo, dwwBet, get live() { return live; }, get me() { return meId; } };
})(typeof window !== 'undefined' ? window : globalThis);
