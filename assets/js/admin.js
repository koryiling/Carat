/* CARAT 克拉岛 Admin 后台
 * 管理员 = 普通用户账号 + 管理员角色 / 权限（S.adminAccts）。
 * ⚠ 原型：权限在本机数据层（store.js）逐次校验，并在界面隐藏无权限的 Tab / 按钮；这不是服务器安全。
 *   正式后端必须对每次请求独立验证权限与管理范围。 */
(function () {
  'use strict';
  const C = window.CaratStore, A = window.CaratArt, I = window.CaratI18n;
  const L = I.L, T = I.T, icon = A.icon;
  const S = () => C.S;
  const ui = { mod: 'dash', sub: {}, page: {}, q: {}, code: null, chat: {}, logQ: {} };
  let me = null; // 当前管理员的用户 ID
  const act = {};

  /* ---------- helpers ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const user = id => S().users[id];
  const uname = id => (user(id) ? user(id).nickname : (id === 'system' ? L('系统', 'System') : id));
  const rm = c => 'RM' + (c / 100).toFixed(2);
  const num = n => Number(n || 0).toLocaleString('en-US');
  const rid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ft = ts => { if (!ts) return '—'; const d = new Date(ts); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const ava = (id, s = 30) => { const u = user(id); if (!u) return ''; return `<span class="ava" style="width:${s}px;height:${s}px">${u.avatarImg ? `<img src="${u.avatarImg}">` : A.avatar(u.avatarSeed, s)}</span>`; };
  const pend = (zh = '待确认', en = 'Pending') => `<span class="tag-pending">⚠ ${L(zh, en)}</span>`;
  const sim = () => ''; // 不显示「本地模拟」等开发标记
  const status = s => { const m = { pending: ['gold', '待审核', 'Pending'], approved: ['', '已通过', 'Approved'], rejected: ['red', '已拒绝', 'Rejected'], resolved: ['', '已处理', 'Resolved'], dismissed: ['gray', '已驳回', 'Dismissed'], active: ['', '正常', 'Active'], banned: ['red', '已停用', 'Suspended'], suspended: ['red', '已暂停', 'Suspended'], open: ['', '开放', 'Open'], closed: ['gray', '已关闭', 'Closed'], auto_approved: ['blue', '自动批准', 'Auto-approved'], void: ['gray', '作废', 'Void'], dissolved: ['gray', '已解散', 'Dissolved'], disabled: ['gray', '已停用', 'Disabled'], expired: ['gray', '已过期', 'Expired'], full: ['gold', '已领完', 'Fully claimed'] }[s] || ['gray', s, s]; return `<span class="tag ${m[0]}">${L(m[1], m[2])}</span>`; };
  function toast(msg, k = '') { const t = document.createElement('div'); t.className = 'toast ' + k; t.textContent = msg; document.getElementById('toast-root').appendChild(t); setTimeout(() => t.remove(), 2600); }
  function modal({ title, body, foot = '', cls = '', onClose }) {
    const ov = document.createElement('div'); ov.className = 'overlay';
    ov.innerHTML = `<div class="modal ${cls}"><div class="modal-h"><h3>${title}</h3><button class="icon-btn" data-x="1">${icon('x')}</button></div><div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
    ov._close = () => { ov.remove(); onClose && onClose(); };
    ov.addEventListener('mousedown', e => { if (e.target === ov) ov._close(); });
    ov.querySelector('[data-x]').addEventListener('click', () => ov._close());
    document.getElementById('modal-root').appendChild(ov); return ov;
  }
  /* 确认框：note = 'none' | 'optional' | 'required'（只有规范要求的操作才必填原因） */
  function confirmBox(title, desc, { note = 'none', danger = false, ok = L('确认', 'Confirm'), extra = '' } = {}) {
    return new Promise(res => {
      const noteField = note === 'none' ? '' : `<div class="field"><label>${note === 'required' ? L('原因（必填，将写入日志并通知对方）', 'Reason (required; logged and sent to the user)') : L('备注（选填）', 'Note (optional)')}</label><textarea class="textarea" id="ask_r" rows="2"></textarea></div>`;
      const ov = modal({ title, body: `<div style="margin-top:0">${desc}</div>${extra}${noteField}<div class="tiny muted">${L('操作者', 'Operator')}: <b>${esc(uname(me))}</b> · ${ft(C.now())}</div>`, foot: `<button class="btn ghost" data-r="0">${L('取消', 'Cancel')}</button><button class="btn ${danger ? 'danger' : ''}" data-r="1">${ok}</button>`, onClose: () => res(null) });
      ov.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.r === '0') { ov._close(); return; }
        const r = ov.querySelector('#ask_r') ? ov.querySelector('#ask_r').value.trim() : '';
        if (note === 'required' && !r) { toast(L('请填写原因', 'Reason is required'), 'err'); return; }
        const vals = {}; ov.querySelectorAll('[data-v]').forEach(i => { vals[i.dataset.v] = i.type === 'checkbox' ? i.checked : i.value; });
        ov.remove(); res({ note: r, vals });
      }));
      setTimeout(() => { const f = ov.querySelector('input,textarea'); f && f.focus(); }, 50);
    });
  }
  function guard(fn) { try { const r = fn(); return r === undefined ? true : r; } catch (e) { console.warn(e); toast(I.errMsg(e), 'err'); return false; } }
  const bizErr = code => new C.BizError(code);

  /* ---------- permissions ---------- */
  const can = p => !!me && C.hasPerm(me, p);
  const any = (...ps) => ps.some(can);
  const sup = () => !!me && C.isSuper(me);
  const acct = () => C.adminAcct(me);
  const roleName = r => { const x = C.ROLES.find(y => y[0] === r); return x ? L(x[1], x[2]) : r; };
  const permName = p => { for (const g of C.PERM_GROUPS) { const x = g[3].find(y => y[0] === p); if (x) return L(x[1], x[2]); } const s = C.SUPER_ONLY_META[p]; return s ? L(s[0], s[1]) : p; };
  function myGuild() { const a = acct(); if (!a || !a.roles.includes('guild_leader') || !a.scope) return null; const g = S().guilds.find(x => x.id === a.scope.guildId); return g && g.status === 'active' && g.leader === me ? g : null; }
  const WALLET_PERMS = ['wallet.view', 'wallet.recharge', 'wallet.coin.add', 'wallet.coin.deduct', 'wallet.rm.add', 'wallet.rm.deduct'];
  const MODS = [
    ['dash', 'chart', '数据总览', 'Dashboard', () => true],
    ['users', 'users', '用户管理', 'Users', () => any('user.view', 'user.suspend', 'user.restore', 'user.pwreset', ...WALLET_PERMS)],
    ['content', 'flag', '内容审核', 'Moderation', () => any('report.view', 'report.handle', 'moment.takedown')],
    ['rooms', 'room', '房间管理', 'Rooms', () => any('room.review', 'room.create', 'room.close', 'room.admins')],
    ['guilds', 'shield', '公会管理', 'Guilds', () => sup() || !!myGuild()],
    ['finance', 'wallet', '交易与财务', 'Finance', () => any('finance.tx', 'finance.recharge', 'finance.stats')],
    ['xferdc', 'swap', '转账与 DC', 'Transfers & DC', () => sup()],
    ['money', 'coin', '金钱诱惑', 'Money Temptation', () => sup()],
    ['bank', 'wallet', '克拉银行', 'Carat Bank', () => sup()],
    ['otasks', 'star', '任务中心', 'Task center', () => sup()],
    ['shop', 'gift', '礼物与商城', 'Gifts & Mall', () => any('gift.view', 'gift.add', 'gift.edit', 'gift.list', 'shop.manage')],
    ['events', 'ticket', '活动与兑换码', 'Events & Codes', () => any('code.create', 'code.manage', 'code.disable', 'reward.log')],
    ['config', 'crown', '经济与规则', 'Economy & rules', () => can('econ.rules')],
    ['privacy', 'eye', '隐私日志', 'Privacy logs', () => can('privacy.view')],
    ['admins', 'key', '管理员与权限', 'Admins & Permissions', () => can('admin.manage')],
    ['games', 'game', '游戏管理', 'Games', () => sup()],
    ['logs', 'settings', '系统与日志', 'System & logs', () => true]
  ];
  const canMod = k => { const m = MODS.find(x => x[0] === k); return !!(m && me && m[4]()); };

  /* ---------- table & pagination ---------- */
  function table(key, cols, rows, size = 10) {
    const pages = Math.max(1, Math.ceil(rows.length / size)); const p = Math.min(ui.page[key] || 1, pages);
    const slice = rows.slice((p - 1) * size, p * size);
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${slice.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}"><div class="empty">${A.mascot(70, 'sleep')}<div>${L('暂无数据', 'No data')}</div></div></td></tr>`}</tbody></table></div>
      <div class="pager"><span class="tiny muted">${L(`共 ${rows.length} 条`, `${rows.length} rows`)}</span><div class="row"><button class="btn xs ghost" data-a="pg" data-k="${key}" data-p="${p - 1}" ${p <= 1 ? 'disabled' : ''}>‹</button><span class="small">${p} / ${pages}</span><button class="btn xs ghost" data-a="pg" data-k="${key}" data-p="${p + 1}" ${p >= pages ? 'disabled' : ''}>›</button></div></div>`;
  }
  act.pg = el => { ui.page[el.dataset.k] = +el.dataset.p; render(); };
  /* list: [key, zh, en, badge?, visible?] */
  const tabs = (mod, list) => { list = list.filter(x => x[4] !== false); const cur = sub(mod, list); return `<div class="seg mb12 a-tabs">${list.map(([k, zh, en, n]) => `<button class="${cur === k ? 'on' : ''}" data-a="sub" data-m="${mod}" data-k="${k}">${L(zh, en)}${n ? ` <i class="badge-n">${n}</i>` : ''}</button>`).join('')}</div>`; };
  const sub = (mod, list) => { list = list.filter(x => x[4] !== false); const c = ui.sub[mod]; return list.some(x => x[0] === c) ? c : (list[0] || [''])[0]; };
  act.sub = el => { ui.sub[el.dataset.m] = el.dataset.k; if (el.dataset.m === 'privacy' && el.dataset.k !== 'chat') plog(el.dataset.k, 'all'); render(); };
  const userCell = id => user(id) ? `<button class="u-cell" data-a="userDrawer" data-id="${id}">${ava(id, 28)}<span><b>${esc(uname(id))}</b><i>ID ${user(id).displayId}</i></span></button>` : `<span class="mono">${esc(id || '—')}</span>`;
  const plainUser = id => user(id) ? `<span class="u-cell">${ava(id, 28)}<span><b>${esc(uname(id))}</b><i>ID ${user(id).displayId}</i></span></span>` : `<span class="mono">${esc(id || '—')}</span>`;
  const findUsers = q => { q = String(q || '').trim().toLowerCase(); if (!q) return []; return Object.values(S().users).filter(u => u.username.toLowerCase().includes(q) || u.nickname.toLowerCase().includes(q) || u.displayId.includes(q) || u.id.toLowerCase() === q); };

  /* ---------- auth ---------- */
  const AK = 'carat_admin_session';
  function loginView(msg = '') {
    document.getElementById('admin').innerHTML = `<div class="a-login"><div class="a-login-card"><div class="row between"><div class="row">${A.logoDiamond(30)}<b class="a-brand">Carat</b><span class="tag">${L('管理后台', 'Admin')}</span></div><button class="chip" data-a="lang">${icon('globe')} ${I.lang === 'zh' ? 'EN' : '中文'}</button></div>
      <div class="center mt16">${A.mascot(110)}</div><h2 class="center">${L('管理员登录', 'Admin sign-in')}</h2><p class="center small muted">${L('使用你自己的账号登录（用户名或用户 ID）。每位管理员独立账号，不共用 Super Admin 账号。', 'Sign in with your own account (username or user ID). Every admin has their own account; the Super Admin account is never shared.')}</p>
      ${msg ? `<div class="notice-bar mb12">${msg}</div>` : ''}
      <div class="field"><label>${L('用户名 / 用户 ID', 'Username / user ID')}</label><input class="input" id="al_u" autocomplete="username"></div>
      <div class="field"><label>${L('密码', 'Password')}</label><input class="input" id="al_p" type="password" data-enter="login" autocomplete="current-password"></div>
      <button class="btn forest lg block" data-a="login">${L('登录后台', 'Sign in')}</button>
      </div></div>`;
  }
  act.login = () => {
    const u = document.getElementById('al_u').value.trim(), p = document.getElementById('al_p').value;
    const CL = window.CaratCloud;
    const enter = id => { me = id; sessionStorage.setItem(AK, JSON.stringify({ uid: id, at: Date.now() })); ui.mod = 'dash'; ui.sub = {}; location.hash = ''; render(); };
    if (CL && CL.on) {
      CL.signIn(u, p).then(id => { const a = C.adminAcct(id); if (!a) return toast(I.errMsg({ code: 'NOT_ADMIN' }), 'err'); if (a.status !== 'active') return toast(I.errMsg({ code: 'ADMIN_SUSPENDED' }), 'err'); enter(id); })
        .catch(e => toast(I.errMsg(e), 'err'));
      return;
    }
    const id = guard(() => C.adminLogin(u, p)); if (!id) return;
    me = id; sessionStorage.setItem(AK, JSON.stringify({ uid: id, at: Date.now() }));
    ui.mod = 'dash'; ui.sub = {}; location.hash = ''; render();
  };
  act.logout = () => { sessionStorage.removeItem(AK); me = null; loginView(); };
  act.lang = () => { I.setLang(I.lang === 'zh' ? 'en' : 'zh'); me ? render() : loginView(); };
  /* 每次渲染重新验证：暂停 / 撤销立即失效 */
  function sessionOk() { const a = C.adminAcct(me); const u = user(me); return !!(a && a.status === 'active' && u && u.status !== 'banned'); }

  /* ---------- shell ---------- */
  function counts() {
    const s = S(); const g = myGuild();
    return { content: can('report.view') ? s.reports.filter(r => r.status === 'pending').length : 0, rooms: can('room.review') ? s.roomApps.filter(r => r.status === 'pending').length : 0,
      guilds: (sup() ? s.guildApps.filter(r => r.status === 'pending').length : 0) + (g ? s.guildJoinApps.filter(a => a.guildId === g.id && a.status === 'pending').length + s.guildExits.filter(x => x.guildId === g.id && x.status === 'pending').length : 0),
      users: can('user.pwreset') ? s.pwRequests.filter(r => r.status === 'pending').length : 0 };
  }
  const INNER_SCROLL = '#a-main .gr-grid, #a-main .tbl-wrap, #a-main .a-scroll, #a-main textarea, #a-main .filters, #a-main .tabs';
  // 正在操作输入框 / 日期时间 / 下拉选单时，先不自动重画（不然日期选择器会被关掉、打的字会跳）；离开后再补画
  let pendingRender = false;
  const busyUI = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('#a-main') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(a.type)); };
  document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && me && !busyUI()) { pendingRender = false; render(); } }, 400));
  let lastHtml = '';
  function render() {
    if (!me) { lastHtml = ''; return loginView(); }
    if (!sessionOk()) { me = null; sessionStorage.removeItem(AK); return loginView(L('你的管理员权限已被暂停或撤销，已自动退出。普通玩家账号不受影响。', 'Your admin access was suspended or revoked; you have been signed out. Your player account is unaffected.')); }
    if (!canMod(ui.mod)) ui.mod = 'dash';
    const cnt = counts(); const m = MODS.find(x => x[0] === ui.mod); const a = acct();
    const keep = {}; document.querySelectorAll('#a-main input[id], #a-main textarea[id], #a-main select[id]').forEach(el => { if (el.type !== 'checkbox' && el.type !== 'file') keep[el.id] = el.value; });
    const ae = document.activeElement && document.activeElement.id;
    const sy = window.scrollY;
    const inner = [...document.querySelectorAll(INNER_SCROLL)].map(el => [el.scrollTop, el.scrollLeft]); // 内部可滑动区域的位置（重画后恢复，不会弹回去）
    const off = S().meta.timeOffset;
    const html = `<div class="a-shell ${ui.side ? 'side-open' : ''}">
      <aside class="a-side"><div class="a-logo">${A.logoDiamond(30)}<div><b>Carat</b><span>${L('管理后台', 'Admin Console')}</span></div></div>
        <nav>${MODS.filter(x => x[4]()).map(([k, ic, zh, en]) => `<button class="a-nav ${ui.mod === k ? 'on' : ''}" data-a="mod" data-k="${k}">${icon(ic)}<span>${k === 'logs' && !sup() ? L('我的操作记录', 'My activity') : L(zh, en)}</span>${cnt[k] ? `<i class="badge-n">${cnt[k]}</i>` : ''}</button>`).join('')}</nav>
        <div class="a-side-art">${A.mascot(84)}<div class="tiny">${L('一起守护克拉岛 ♡', 'Guarding the isle ♡')}</div></div></aside>
      <div class="a-body">
        <header class="a-top"><button class="icon-btn a-menu" data-a="toggleSide">${icon('menu')}</button>
          ${canMod('users') ? `<div class="a-search">${icon('search')}<input id="a_gq" placeholder="${L('搜索用户名 / 昵称 / ID', 'Search username / nickname / ID')}" data-enter="gsearch"></div>` : '<div class="grow"></div>'}
          ${off ? `<span class="tag gold" title="${L('模拟时间', 'Simulated time')}">${icon('clock')} +${Math.round(off / C.DAY)}${L('天', 'd')}</span>` : ''}
          <button class="chip" data-a="lang">${icon('globe')} ${I.lang === 'zh' ? 'EN' : '中文'}</button>
          <a class="chip a-userapp" href="index.html" target="_blank">${icon('home')} <span>${L('用户端', 'User app')}</span></a>
          <div class="a-me">${ava(me, 30)}<div><b class="small">${esc(uname(me))}</b><div class="tiny muted">${a.roles.map(roleName).join(' · ')}</div></div><button class="icon-btn" data-a="logout" title="logout">${icon('logout')}</button></div></header>
        <div class="crumb">${L('管理后台', 'Admin')} <span>›</span> <b>${L(m[2], m[3])}</b></div>
        <main class="a-main" id="a-main">${VIEWS[ui.mod]()}</main>
      </div></div><div id="drawer-root"></div>`;
    if (html === lastHtml && document.querySelector('#admin .a-shell')) { if (ui.drawer && canMod('users')) openDrawer(ui.drawer, true); return; } // 内容没变就不重画（手机上不会一直闪）
    lastHtml = html; document.getElementById('admin').innerHTML = html;
    Object.keys(keep).forEach(k => { const el = document.getElementById(k); if (el) el.value = keep[k]; });
    if (ae) { const el = document.getElementById(ae); if (el) { el.focus(); if (el.setSelectionRange && /^(text|search|)$/.test(el.type || '')) try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* ignore */ } } }
    window.scrollTo(0, sy);
    document.querySelectorAll(INNER_SCROLL).forEach((el, i) => { if (inner[i]) { el.scrollTop = inner[i][0]; el.scrollLeft = inner[i][1]; } });
    if (ui.drawer && canMod('users')) openDrawer(ui.drawer, true);
  }
  function go(k) { if (!canMod(k)) { toast(L('没有权限访问该模块', 'No permission for this module'), 'err'); k = 'dash'; } ui.mod = k; ui.drawer = null; if (k === 'privacy') plog(sub('privacy', [['views'], ['visits'], ['chat']]) === 'chat' ? 'chat_open' : sub('privacy', [['views'], ['visits'], ['chat']]), 'all'); if (location.hash.replace('#', '') !== k) history.replaceState(null, '', '#' + k); }
  act.mod = el => { go(el.dataset.k); ui.side = false; const sh = document.querySelector('.a-shell'); sh && sh.classList.remove('side-open'); render(); window.scrollTo(0, 0); };
  act.toggleSide = () => { ui.side = !ui.side; const sh = document.querySelector('.a-shell'); if (sh) sh.classList.toggle('side-open', ui.side); lastHtml = ''; };
  act.gsearch = el => { ui.q.users = el.value; go('users'); ui.sub.users = 'list'; ui.page.users = 1; render(); };

  /* =====================================================================
   * 用户详情抽屉：钱包操作（代充 / 增加 / 扣除，独立权限）与账号操作
   * ===================================================================== */
  const CATS = { recharge: ['充值', 'Top-up'], gift_recv: ['收礼', 'Gift recv'], gift_send: ['送礼', 'Gift sent'], withdraw: ['提现', 'Withdraw'], cashback: ['返现', 'Cashback'], redeem: ['兑换码', 'Redeem'], reward: ['奖励', 'Reward'], mall: ['商城', 'Mall'], game: ['游戏', 'Game'], admin_adjust: ['Admin 调整（旧）', 'Admin adj. (legacy)'], admin_deduct: ['后台扣除', 'Admin deduct'], reversal: ['冲正', 'Reversal'], init: ['新人福利', 'Welcome'], gift_commission: ['平台 30%', 'Platform 30%'], reward_out: ['奖励支出', 'Reward out'], backpack_gift_subsidy: ['背包礼物补贴', 'Backpack subsidy'], box_platform: ['盲盒平台差额', 'Box platform diff'] };
  const catName = (c, meta) => (c === 'recharge' && meta && meta.manual ? L('后台发放（计入充值）', 'Admin grant (counts as top-up)') : L(...(CATS[c] || [c, c])));
  const OPN = { recharge: ['代充', 'Agent top-up'], add: ['增加', 'Add'], deduct: ['扣除', 'Deduct'] };
  const walletBtns = id => [['coin', 'recharge', 'wallet.recharge', '代充币币', 'Agent top-up'], ['coin', 'add', 'wallet.coin.add', '增加币币', 'Add coins'], ['coin', 'deduct', 'wallet.coin.deduct', '扣除币币', 'Deduct coins'], ['rm', 'add', 'wallet.rm.add', '增加克拉金', 'Add Carat Gold'], ['rm', 'deduct', 'wallet.rm.deduct', '扣除克拉金', 'Deduct Carat Gold']]
    .filter(x => can(x[2])).map(([w, op, , zh, en]) => `<button class="btn sm ${op === 'deduct' ? 'ghost' : 'soft'}" data-a="wop" data-id="${id}" data-w="${w}" data-op="${op}">${op === 'deduct' ? '−' : '+'} ${L(zh, en)}</button>`).join('');
  function openDrawer(id, keep) {
    ui.drawer = id; const u = user(id); if (!u) return;
    const g = C.guildOf(id); const lv = C.levelOf(u.giftSpent); const adm = C.adminAcct(id);
    const led = can('finance.tx') ? S().ledger.filter(e => e.userId === id).slice().reverse() : [];
    const ops = S().walletOps.filter(o => o.userId === id && (sup() || can('finance.tx') || o.admin === me));
    const root = document.getElementById('drawer-root');
    root.innerHTML = `<div class="drawer-ov" data-a="closeDrawer"></div><aside class="drawer"><div class="row between"><h3>${L('用户详情', 'User detail')}</h3><button class="icon-btn" data-a="closeDrawer">${icon('x')}</button></div>
      <div class="row mt12">${ava(id, 56)}<div class="grow"><b style="font-size:17px">${esc(u.nickname)}</b> ${status(u.status)} ${adm ? `<span class="tag gold">${L('管理员', 'Admin')}</span>` : ''}<div class="tiny muted">@${esc(u.username)} · ID ${u.displayId}</div></div></div>
      ${can('user.view') ? `<dl class="kv mt12"><dt>${L('性别 / 生日', 'Gender / Birthday')}</dt><dd>${u.gender || '—'} · ${u.birthday ? u.birthday.m + '-' + u.birthday.d : '—'}</dd><dt>${L('地区', 'Region')}</dt><dd>${esc(u.region || '—')}</dd>
        <dt>${L('等级 / VIP', 'Level / VIP')}</dt><dd>Lv.${lv.level} · VIP${C.vipLevel(id)}${u.vipOverride != null ? ' (' + L('手动', 'manual') + ')' : ''}</dd><dt>${L('公会', 'Guild')}</dt><dd>${g ? esc(g.name) + ' · ' + C.guildRole(id) : '—'}</dd>
        <dt>${L('注册 / 最近登录', 'Joined / Last login')}</dt><dd>${ft(u.createdAt)} / ${ft(u.lastLoginAt)}</dd><dt>${L('密码', 'Password')}</dt><dd>${u.pw ? L('已设置（哈希）', 'Set (hashed)') : `<span style="color:var(--red)">${L('已删除 · 无法登录', 'Deleted · login blocked')}</span>`}</dd></dl>` : ''}
      ${(() => { const cl = C.collLevel(u.id); const hl = C.guildOf(u.id) ? C.hostLevelOf(u.hostExp) : null; return `<div class="d-levels"><span class="coll-pill">${cl.level ? `<img src="assets/collection/shoucang${cl.level}.png" alt="">` : ''}${L('收藏', 'Collection')} Lv.${cl.level} · ${num(cl.count)} ${L('种', 'types')}</span>${hl ? `<span class="host-pill">${hl.level ? `<img src="assets/host/lv${hl.level}.webp" alt="">` : ''}${L('主播', 'Host')} Lv.${hl.level} · ${num(hl.exp)} ${L('经验', 'EXP')}</span>` : ''}<button class="btn xs ghost" data-a="collRecords" data-id="${u.id}">${L('收藏记录', 'Collection log')}</button></div>`; })()}
      ${can('wallet.view') ? `<div class="d-wallet"><div><span class="tiny">${L('克拉金', 'Carat Gold')}</span><b>${rm(u.rmCents)}</b></div><div><span class="tiny">${L('币币', 'Coins')}</span><b>${num(u.coins)}</b></div><div><span class="tiny">${L('送礼累计', 'Gifted')}</span><b>${num(u.giftSpent)}</b></div></div>` : ''}
      ${walletBtns(id) ? `<h4 class="mt16 mb8">${L('钱包操作', 'Wallet operations')}</h4><div class="d-actions">${walletBtns(id)}</div><p class="tiny muted">${L('增加 / 代充计入正式充值流水；扣除不可扣成负数。每次操作自动记录管理员、时间、金额及前后余额。', 'Adds / top-ups count as official top-ups; deductions cannot go negative. Every operation logs admin, time, amount and balances.')}</p>` : ''}
      <div class="d-actions">
        ${u.status !== 'banned' && can('user.suspend') ? `<button class="btn sm danger" data-a="uBan" data-id="${id}" data-s="banned">${L('停用账号', 'Suspend')}</button>` : ''}
        ${u.status === 'banned' && can('user.restore') ? `<button class="btn sm" data-a="uBan" data-id="${id}" data-s="active">${L('恢复账号', 'Restore')}</button>` : ''}
        ${can('user.pwreset') ? `<button class="btn sm soft" data-a="uResetPw" data-id="${id}">${icon('key')} ${L('重设默认密码', 'Reset to default')}</button>${adm ? '' : `<button class="btn sm ghost" data-a="uDelPw" data-id="${id}">Delete Password</button>`}` : ''}
        ${sup() ? `<button class="btn sm ghost" data-a="uVip" data-id="${id}">${icon('crown')} VIP ${pend()}</button>` : ''}
      </div>
      ${ops.length ? `<h4 class="mt16 mb8">${L('钱包操作记录', 'Wallet operation log')} (${ops.length})</h4><div class="d-ledger">${ops.slice(0, 40).map(o => `<div class="d-l"><span class="tag ${o.wallet === 'rm' ? 'gold' : ''}">${o.wallet === 'rm' ? 'RM' : L('币', 'C')}</span><span class="grow small">${L(...OPN[o.op])} · ${esc(uname(o.admin))}<i class="tiny muted"> · ${ft(o.at)}</i><i class="tiny muted"> · ${fmtW(o.wallet, o.before)} → ${fmtW(o.wallet, o.after)}</i></span><b class="${o.op === 'deduct' ? 'amt-neg' : 'amt-pos'} num">${o.op === 'deduct' ? '−' : '+'}${fmtW(o.wallet, o.amount)}</b></div>`).join('')}</div>` : ''}
      ${led.length ? `<h4 class="mt16 mb8">${L('交易记录', 'Transactions')} (${led.length})</h4><div class="d-ledger">${led.slice(0, 60).map(e => `<div class="d-l"><span class="tag ${e.wallet === 'rm' ? 'gold' : ''}">${e.wallet === 'rm' ? 'RM' : L('币', 'C')}</span><span class="grow small">${catName(e.cat, e.meta)}<i class="tiny muted"> · ${ft(e.at)}</i></span><b class="${e.amount >= 0 ? 'amt-pos' : 'amt-neg'} num">${e.amount >= 0 ? '+' : ''}${fmtW(e.wallet, e.amount)}</b></div>`).join('')}</div>` : ''}
    </aside>`;
    if (!keep) root.querySelector('.drawer').classList.add('in'); else root.querySelector('.drawer').classList.add('in', 'no-anim');
  }
  const fmtW = (w, v) => w === 'rm' ? rm(v) : num(v);
  act.collRecords = el => { const u = user(el.dataset.id); const list = Object.entries(u.coll || {}).sort((a, b) => b[1] - a[1]);
    modal({ title: esc(u.nickname) + ' · ' + L('收藏记录', 'Collection log'), cls: 'wide', body: `<p class="small muted" style="margin-top:0">${L('共', 'Total')} ${num(list.length)} ${L('种礼物（每种只记第一次）。删除商城礼物不会删除这里的记录。', 'gift types (first time only). Deleting a gift never removes these records.')}</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('礼物', 'Gift')}</th><th>ID</th><th>${L('第一次收藏', 'First collected')}</th></tr></thead><tbody>${list.map(([gid, at]) => { const g = S().gifts.find(x => x.id === gid); return `<tr><td>${g ? esc(T(g.name)) : L('（已删除的礼物）', '(deleted gift)')}</td><td class="tiny">${esc(gid)}</td><td class="tiny">${new Date(at).toLocaleString()}</td></tr>`; }).join('') || `<tr><td colspan="3" class="muted">${L('暂无', 'None')}</td></tr>`}</tbody></table></div>` }); };
  act.userDrawer = el => { if (!canMod('users')) return; openDrawer(el.dataset.id); };
  act.closeDrawer = () => { ui.drawer = null; const r = document.getElementById('drawer-root'); if (r) r.innerHTML = ''; };
  act.wop = async el => {
    const u = user(el.dataset.id); const w = el.dataset.w, op = el.dataset.op; const isRm = w === 'rm';
    const title = { recharge: L('代充币币', 'Agent top-up (coins)'), add: isRm ? L('增加克拉金', 'Add Carat Gold') : L('增加币币', 'Add coins'), deduct: isRm ? L('扣除克拉金', 'Deduct Carat Gold') : L('扣除币币', 'Deduct coins') }[op];
    const bal = can('wallet.view') ? `<div class="small mb8">${L('当前余额', 'Current balance')}: <b>${isRm ? rm(u.rmCents) : num(u.coins)}</b></div>` : '';
    const r = await confirmBox(title, `<div class="row mb8">${ava(u.id, 36)}<div><b>${esc(u.nickname)}</b><div class="tiny muted">ID ${u.displayId}</div></div></div>${bal}`, { note: 'optional', danger: op === 'deduct', ok: title,
      extra: `<div class="field"><label>${isRm ? L('金额（RM，如 5.00）', 'Amount (RM, e.g. 5.00)') : L('数量（正整数币币）', 'Amount (positive integer coins)')}</label><input class="input" data-v="amt" inputmode="decimal" placeholder="${isRm ? '5.00' : '1000'}"></div>${op !== 'deduct' ? `<p class="tiny muted">${L('将计入正式充值流水（等级、VIP、首充等按现有规则计算）。', 'Counts in the official top-up flow (levels, VIP etc. follow existing rules).')}</p>` : ''}` });
    if (!r) return;
    const raw = String(r.vals.amt || '').trim(); const v = isRm ? Math.round(parseFloat(raw) * 100) : (/^\d+$/.test(raw) ? parseInt(raw, 10) : NaN);
    if (!(v > 0) || (isRm && !/^\d+(\.\d{1,2})?$/.test(raw))) return toast(I.errMsg({ code: 'NOT_INTEGER' }), 'err');
    const res = guard(() => C.walletOp(me, u.id, w, op, v, r.note, rid()));
    if (res) toast(L(`已完成：${fmtW(w, res.before)} → ${fmtW(w, res.after)}`, `Done: ${fmtW(w, res.before)} → ${fmtW(w, res.after)}`), 'ok');
  };
  act.uBan = async el => {
    const u = user(el.dataset.id); const ban = el.dataset.s === 'banned';
    const r = await confirmBox(ban ? L('停用账号', 'Suspend account') : L('恢复账号', 'Restore account'), L(`对用户「${esc(u.nickname)}」执行此操作。`, `Apply to "${esc(u.nickname)}".`), { danger: ban, note: 'optional' }); if (!r) return;
    if (guard(() => C.setUserStatus(me, u.id, ban ? 'banned' : 'active', r.note))) toast(L('已更新', 'Updated'), 'ok');
  };
  act.uResetPw = async el => {
    const u = user(el.dataset.id);
    const r = await confirmBox(L('重设默认密码', 'Reset to default password'), L(`将「${esc(u.nickname)}」的密码重设为默认密码，请通过私下渠道告知用户。`, `Reset "${esc(u.nickname)}" to a default password and share it privately.`), { extra: `<div class="field"><label>${L('默认密码（至少 6 位）', 'Default password (min 6)')}</label><input class="input" data-v="pw" value="carat123"></div>` }); if (!r) return;
    if (guard(() => C.resetUserPw(me, u.id, r.vals.pw))) toast(L('已重设默认密码', 'Password reset'), 'ok');
  };
  act.uDelPw = async el => {
    const u = user(el.dataset.id);
    const r = await confirmBox('Delete Password', L('删除后该账号将无法登录，直到重设密码。系统不允许无密码登录。', 'The account cannot sign in until a password is reset. Passwordless login is never allowed.') + ' ' + pend('具体语义待确认', 'Exact meaning pending'), { danger: true, ok: L('删除密码', 'Delete password') }); if (!r) return;
    if (guard(() => C.deleteUserPw(me, u.id))) toast(L('密码已删除', 'Password deleted'), 'ok');
  };
  act.uVip = async el => {
    const u = user(el.dataset.id);
    const r = await confirmBox(L('手动设定 VIP', 'Override VIP'), L('VIP 1–5 规则本轮未确认；此处仅保留原有的手动覆盖功能。', 'VIP 1–5 rules are not confirmed this round; only the existing manual override is kept.') + ' ' + pend(), { note: 'optional', extra: `<div class="field"><label>VIP</label><select class="select" data-v="v"><option value="">${L('自动计算', 'Automatic')}</option><option>0</option><option>1</option><option>2</option><option>3</option></select></div>` }); if (!r) return;
    if (guard(() => C.adminTx(me, 'super', s => { const before = s.users[u.id].vipOverride; s.users[u.id].vipOverride = r.vals.v === '' ? null : +r.vals.v; C.alog(me, 'users', 'vip_override', u.id, 'ok', { before: { vip: before }, after: { vip: s.users[u.id].vipOverride }, note: r.note }); }))) toast(L('已更新', 'Updated'), 'ok');
  };

  /* =====================================================================
   * VIEWS
   * ===================================================================== */
  const VIEWS = {};

  VIEWS.dash = () => {
    const s = S(); const users = Object.values(s.users); const now = C.now(); const day0 = new Date(now); day0.setHours(0, 0, 0, 0); const cnt = counts(); const a = acct();
    const today = s.ledger.filter(e => e.at >= day0.getTime() && e.userId !== 'PLATFORM');
    const tiles = [];
    if (can('user.view')) tiles.push(['users', L('总用户数', 'Users'), num(users.length), `+${users.filter(u => u.createdAt >= day0.getTime()).length} ${L('今日', 'today')}`], ['me', L('在线用户', 'Online'), num(users.filter(u => u.online && u.status === 'active').length), L('Online 状态', 'Online flag')]);
    if (canMod('rooms')) tiles.push(['room', L('开放房间', 'Open rooms'), num(s.rooms.filter(r => r.status === 'open').length), can('room.review') ? `${cnt.rooms} ${L('待审', 'pending')}` : '']);
    if (cnt.content + cnt.rooms + cnt.guilds + cnt.users) tiles.push(['flag', L('待处理事项', 'Pending items'), num(cnt.content + cnt.rooms + cnt.guilds + cnt.users), '']);
    if (can('finance.stats')) tiles.push(['wallet', L('今日充值（克拉金）', 'Top-up today (RM)'), rm(-today.filter(e => e.cat === 'recharge' && e.wallet === 'rm').reduce((x, e) => x + e.amount, 0)), L('含后台发放另计', 'admin grants separate')], ['diamond', L('平台礼物收入 30%', 'Platform 30% income'), num(s.platform.giftIncome), L('币币', 'coins')]);
    const mine = s.walletOps.filter(o => o.admin === me);
    if (WALLET_PERMS.slice(1).some(can)) tiles.push(['swap', L('我的钱包操作', 'My wallet ops'), num(mine.length), L(`今日 ${mine.filter(o => o.at >= day0.getTime()).length} 次`, `${mine.filter(o => o.at >= day0.getTime()).length} today`)]);
    const g = myGuild(); if (g) tiles.push(['shield', L('我的公会', 'My guild'), esc(g.name), `${g.members.length} ${L('成员', 'members')}`]);
    const todo = [[cnt.content, 'content', '条举报待处理', 'reports pending'], [cnt.rooms, 'rooms', '个开厅申请', 'room requests'], [cnt.guilds, 'guilds', '个公会事项', 'guild items'], [cnt.users, 'users', '个忘记密码请求', 'password requests']].filter(x => canMod(x[1]) && (x[0] || sup()));
    const quick = [['ticket', 'events', '兑换码', 'Codes'], ['users', 'users', '查找用户 / 代充', 'Find user / top-up'], ['room', 'rooms', '房间管理', 'Rooms'], ['flag', 'content', '内容审核', 'Moderation'], ['gift', 'shop', '礼物与商城', 'Gifts & mall'], ['key', 'admins', '管理员与权限', 'Admins'], ['eye', 'privacy', '隐私日志', 'Privacy logs']].filter(q => canMod(q[1]));
    const perms = a.roles.includes('super') ? `<span class="tag gold">${L('全部权限（含 Super Admin 专属）', 'All permissions (incl. Super Admin only)')}</span>` : a.perms.map(p => `<span class="tag gray">${permName(p)}</span>`).join(' ') || `<span class="tiny muted">${L('暂无权限', 'No permissions')}</span>`;
    return `<div class="a-hero"><div><h1>${L('欢迎回来，', 'Welcome back, ')}${esc(uname(me))}！</h1><p>${a.roles.map(r => `<span class="tag">${roleName(r)}</span>`).join(' ')} ${sim('本地真实统计', 'Live local data')}</p></div>${A.mascot(120)}</div>
      ${tiles.length ? `<div class="tiles">${tiles.map(([ic, k, v, s2]) => `<div class="tile-s"><div class="row"><span class="t-ic">${icon(ic)}</span><span class="small muted">${k}</span></div><b class="num">${v}</b><span class="tiny muted">${s2}</span></div>`).join('')}</div>` : ''}
      <div class="a-grid2 mt16">
        <section class="card"><b>${L('快捷入口', 'Shortcuts')}</b><div class="quick">${quick.map(([ic, k, zh, en]) => `<button class="q-btn" data-a="mod" data-k="${k}">${icon(ic)}<span>${L(zh, en)}</span></button>`).join('') || `<p class="small muted">${L('暂无可用模块', 'No modules available')}</p>`}</div></section>
        <section class="card"><b>${L('待办', 'To-do')}</b><div class="list mt8">${todo.map(([n, k, zh, en]) => `<div class="li" data-a="mod" data-k="${k}" style="cursor:pointer"><span class="badge-n" style="background:${n ? 'var(--red)' : 'var(--pista)'}">${n}</span><span class="grow small">${L(zh, en)}</span>${icon('next')}</div>`).join('') || `<p class="small muted">${L('暂无待办', 'Nothing pending')}</p>`}</div></section>
      </div>
      <section class="card mt16"><b>${L('我的权限', 'My permissions')}</b><div class="row wrap mt8" style="gap:6px">${perms}</div>${a.scope && (a.scope.guildId || (a.scope.roomIds || []).length) ? `<p class="small mt8">${L('管理范围', 'Scope')}: ${a.scope.guildId ? L('公会 ', 'Guild ') + esc((S().guilds.find(x => x.id === a.scope.guildId) || {}).name || '') : ''} ${(a.scope.roomIds || []).map(r => esc(T((S().rooms.find(x => x.id === r) || { name: { zh: r, en: r } }).name))).join('、')}</p>` : ''}</section>`;
  };

  VIEWS.users = () => {
    const s = S();
    const list = [['list', '用户列表', 'Users'], ['pw', '忘记密码请求', 'Password requests', s.pwRequests.filter(p => p.status === 'pending').length, can('user.pwreset')], ['wops', sup() || can('finance.tx') ? '钱包操作记录' : '我的钱包操作', sup() || can('finance.tx') ? 'Wallet op log' : 'My wallet ops', 0, WALLET_PERMS.slice(1).some(can) || can('finance.tx')]];
    const t = sub('users', list); const head = tabs('users', list);
    if (t === 'pw') return head + table('pw', [[L('用户', 'User'), r => { const u = C.findUser(r.username); return u ? userCell(u.id) : esc(r.username) + ` <span class="tag red">${L('不存在', 'Unknown')}</span>`; }], [L('备注', 'Note'), r => esc(r.note)], [L('时间', 'Time'), r => ft(r.at)], [L('状态', 'Status'), r => status(r.status)], [L('操作', 'Action'), r => r.status === 'pending' && C.findUser(r.username) ? `<button class="btn xs" data-a="uResetPw" data-id="${C.findUser(r.username).id}">${L('重设默认密码', 'Reset')}</button>` : '']], s.pwRequests.slice().reverse());
    if (t === 'wops') return head + wopsTable(s.walletOps.filter(o => sup() || can('finance.tx') || o.admin === me));
    const q = (ui.q.users || '').toLowerCase(); const st = ui.q.ustatus || '';
    const rows = Object.values(s.users).filter(u => (!q || u.username.toLowerCase().includes(q) || u.nickname.toLowerCase().includes(q) || u.displayId.includes(q)) && (!st || u.status === st || (st === 'guild' && u.guildId) || (st === 'vip' && C.vipLevel(u.id)) || (st === 'admin' && C.adminAcct(u.id))));
    rows.sort((a, b) => b.createdAt - a.createdAt);
    const wv = can('wallet.view');
    return head + `<div class="filters"><div class="a-search sm">${icon('search')}<input id="uq" placeholder="${L('用户名 / 昵称 / ID', 'Name / ID')}" value="${esc(ui.q.users || '')}" data-input="uq"></div><select class="select sm" id="ust" data-change="ust"><option value="">${L('全部状态', 'All')}</option>${[['active', '正常', 'Active'], ['banned', '已停用', 'Suspended'], ['guild', '公会成员', 'In guild'], ['vip', 'VIP', 'VIP'], ['admin', '管理员', 'Admins']].map(([k, zh, en]) => `<option value="${k}" ${st === k ? 'selected' : ''}>${L(zh, en)}</option>`).join('')}</select></div>`
      + table('users', [[L('用户', 'User'), u => userCell(u.id)], [L('等级', 'Level'), u => `Lv.${C.levelOf(u.giftSpent).level}${C.vipLevel(u.id) ? ` <span class="vip">VIP${C.vipLevel(u.id)}</span>` : ''}`], ...(wv ? [[L('克拉金', 'RM'), u => `<span class="num">${rm(u.rmCents)}</span>`], [L('币币', 'Coins'), u => `<span class="num">${num(u.coins)}</span>`]] : []), [L('公会', 'Guild'), u => { const g = C.guildOf(u.id); return g ? esc(g.name) : '—'; }], [L('状态', 'Status'), u => status(u.status) + (C.adminAcct(u.id) ? ` <span class="tag gold">${L('管理员', 'Admin')}</span>` : '')], [L('注册时间', 'Joined'), u => `<span class="tiny">${ft(u.createdAt)}</span>`], ['', u => `<button class="btn xs soft" data-a="userDrawer" data-id="${u.id}">${WALLET_PERMS.slice(1).some(can) ? L('详情 / 钱包', 'Detail / wallet') : L('详情', 'Detail')}</button>`]], rows);
  };
  act.uq = el => { ui.q.users = el.value; ui.page.users = 1; render(); };
  act.ust = el => { ui.q.ustatus = el.value; ui.page.users = 1; render(); };
  const wopsTable = rows => table('wops', [[L('时间', 'Time'), o => `<span class="tiny">${ft(o.at)}</span>`], [L('管理员', 'Admin'), o => plainUser(o.admin)], [L('对象', 'Target'), o => userCell(o.userId)], [L('钱包', 'Wallet'), o => o.wallet === 'rm' ? `<span class="tag gold">${L('克拉金', 'RM')}</span>` : `<span class="tag">${L('币币', 'Coins')}</span>`], [L('操作', 'Type'), o => L(...OPN[o.op])], [L('金额', 'Amount'), o => `<b class="num ${o.op === 'deduct' ? 'amt-neg' : 'amt-pos'}">${o.op === 'deduct' ? '−' : '+'}${fmtW(o.wallet, o.amount)}</b>`], [L('操作前', 'Before'), o => `<span class="num tiny">${fmtW(o.wallet, o.before)}</span>`], [L('操作后', 'After'), o => `<span class="num tiny">${fmtW(o.wallet, o.after)}</span>`], [L('备注', 'Note'), o => `<span class="small">${esc(o.note)}</span>`]], rows, 12);

  /* ---------- 02 内容审核：下架 / 驳回无需原因；可主动下架；记录完整 ---------- */
  const RS = () => ({ spam: L('广告/垃圾', 'Spam'), abuse: L('辱骂骚扰', 'Abuse'), adult: L('色情低俗', 'Adult'), fake: L('冒充', 'Impersonation'), other: L('其他', 'Other') });
  const momentLine = (m, n = 40) => m ? `<div class="small">${esc(uname(m.author))}：${esc((m.text || '').slice(0, n))}${m.media && m.media.length ? ` <span class="tiny muted">+${m.media.length} ${L('媒体', 'media')}</span>` : ''}</div>` : '—';
  const mStatus = m => m.status === 'ok' ? status('active') : m.status === 'removed' ? `<span class="tag red">${L('已下架', 'Removed')}</span>` : `<span class="tag gray">${L('作者已删除', 'Deleted by author')}</span>`;
  VIEWS.content = () => {
    const s = S();
    const list = [['reports', '举报', 'Reports', s.reports.filter(r => r.status === 'pending').length, can('report.view')], ['moments', '动态列表', 'Moments', 0, can('moment.takedown') || can('report.view')], ['records', '处理记录', 'Records', 0, can('report.view') || can('moment.takedown')]];
    const t = sub('content', list); const head = tabs('content', list);
    const target = r => { if (r.type === 'moment') { const m = s.moments.find(x => x.id === r.targetId); return m ? `<span class="tag gray">${L('动态', 'Moment')}</span> ${momentLine(m)} ${m.status !== 'ok' ? mStatus(m) : ''}` : '—'; } if (r.type === 'user') return `<span class="tag gray">${L('用户', 'User')}</span> ` + userCell(r.targetId); if (r.type === 'room') { const rm2 = s.rooms.find(x => x.id === r.targetId); return `<span class="tag gray">${L('房间', 'Room')}</span> ` + esc(rm2 ? T(rm2.name) : r.targetId); } return esc(r.targetId); };
    if (t === 'moments') {
      const q = (ui.q.mq || '').toLowerCase();
      const rows = s.moments.filter(m => !q || (m.text || '').toLowerCase().includes(q) || uname(m.author).toLowerCase().includes(q));
      return head + `<div class="filters"><div class="a-search sm">${icon('search')}<input id="mq" placeholder="${L('搜索内容 / 作者', 'Search text / author')}" value="${esc(ui.q.mq || '')}" data-input="mq"></div><span class="tiny muted">${L('可在无人举报时主动下架违规内容；作者会自动收到通知。', 'You may take down violating content without a report; the author is notified automatically.')}</span></div>`
        + table('moments', [[L('作者', 'Author'), m => userCell(m.author)], [L('内容', 'Content'), m => `<div class="small">${esc((m.text || '').slice(0, 70))}</div><div class="tiny muted">${m.media.length} ${L('个媒体', 'media')} · 👍${m.likes.length} 💬${m.comments.length} · ${L('举报', 'reports')} ${s.reports.filter(r => r.targetId === m.id).length}</div>`], [L('状态', 'Status'), mStatus], [L('时间', 'Time'), m => `<span class="tiny">${ft(m.createdAt)}</span>`], ['', m => m.status === 'ok' && can('moment.takedown') ? `<button class="btn xs danger" data-a="takedown" data-mid="${m.id}">${L('下架', 'Take down')}</button>` : '']], rows);
    }
    if (t === 'records') {
      return head + `<h4 class="mb8">${L('举报记录', 'Report records')}</h4>` + table('rrec', [[L('举报', 'Report'), r => `<b class="small">${RS()[r.reason] || esc(r.reason)}</b><div class="tiny muted">${esc(r.note || '')} · ${L('举报人', 'by')} ${esc(uname(r.reporter))}</div>`], [L('内容', 'Content'), target], [L('状态', 'Status'), r => status(r.status)], [L('处理人', 'Handler'), r => r.handledBy ? esc(uname(r.handledBy)) : '—'], [L('处理时间', 'Handled'), r => `<span class="tiny">${ft(r.handledAt)}</span>`], [L('结果', 'Result'), r => r.result === 'takedown' ? `<span class="tag red">${L('已下架', 'Removed')}</span>` : r.result === 'dismissed' ? `<span class="tag gray">${L('已驳回', 'Dismissed')}</span>` : r.status === 'pending' ? '—' : esc(r.result || r.status)]], s.reports.slice().reverse(), 8)
        + `<h4 class="mb8 mt16">${L('审核操作记录（含主动下架）', 'Moderation actions (incl. proactive)')}</h4>` + table('mlog', [[L('时间', 'Time'), x => `<span class="tiny">${ft(x.at)}</span>`], [L('操作', 'Action'), x => x.action === 'takedown' ? `<span class="tag red">${L('下架', 'Takedown')}</span>${x.proactive ? ` <span class="tag">${L('主动', 'Proactive')}</span>` : ''}` : `<span class="tag gray">${L('驳回举报', 'Dismiss')}</span>`], [L('内容', 'Content'), x => x.content != null ? `<span class="small">${esc(uname(x.author))}：${esc(x.content.slice(0, 50))}</span>` : `<span class="mono tiny">${esc(x.reportId)}</span>`], [L('处理人', 'Handler'), x => esc(uname(x.admin))], [L('备注', 'Note'), x => `<span class="small">${esc(x.note)}</span>`]], s.modLogs, 8);
    }
    return head + `<div class="notice-bar sim mb12">${icon('info')}<span>${L('核实后下架：内容对他人隐藏，作者自动收到通知与登录弹窗。下架与驳回无需填写原因（备注选填）。', 'After verifying, takedown hides the content and the author is notified automatically. No reason is required (note optional).')}</span></div>`
      + table('reports', [[L('对象', 'Target'), target], [L('原因', 'Reason'), r => `<b class="small">${RS()[r.reason] || esc(r.reason)}</b><div class="tiny muted">${esc(r.note)}</div>`], [L('举报人', 'Reporter'), r => userCell(r.reporter)], [L('时间', 'Time'), r => `<span class="tiny">${ft(r.at)}</span>`], [L('状态', 'Status'), r => r.status === 'pending' ? `<span class="tag gold">${L('待处理', 'To handle')}</span>` : status(r.status)], [L('操作', 'Action'), r => r.status !== 'pending' ? `<span class="tiny muted">${esc(uname(r.handledBy || ''))}</span>` : can('report.handle') || can('moment.takedown') ? `<div class="row">${r.type === 'moment' && can('moment.takedown') && (s.moments.find(m => m.id === r.targetId) || {}).status === 'ok' ? `<button class="btn xs danger" data-a="takedown" data-mid="${r.targetId}">${L('核实并下架', 'Verify & remove')}</button>` : ''}${r.type === 'user' && canMod('users') ? `<button class="btn xs ghost" data-a="userDrawer" data-id="${r.targetId}">${L('查看用户', 'Open user')}</button>` : ''}${r.type === 'room' && (s.rooms.find(x => x.id === r.targetId) || {}).status === 'open' && canCloseRoom(s.rooms.find(x => x.id === r.targetId)) ? `<button class="btn xs danger" data-a="roomClose" data-id="${r.targetId}">${L('关闭房间', 'Close room')}</button>` : ''}${can('report.handle') ? `<button class="btn xs soft" data-a="repResolve" data-id="${r.id}">${L('标记已处理', 'Mark handled')}</button><button class="btn xs ghost" data-a="dismiss" data-id="${r.id}">${L('驳回', 'Dismiss')}</button>` : ''}</div>` : '']], s.reports.slice().reverse());
  };
  act.repResolve = async el => { const r = await confirmBox(L('标记已处理', 'Mark handled'), L('例如已警告、已私下处理。举报人会收到「举报已处理」通知。', 'e.g. warned or handled privately. The reporter is notified.'), { note: 'optional', ok: L('确定', 'Confirm') }); if (!r) return; if (guard(() => C.resolveReport(me, el.dataset.id, r.note))) toast(L('已处理，已通知举报人', 'Handled; reporter notified'), 'ok'); };
  act.mq = el => { ui.q.mq = el.value; ui.page.moments = 1; render(); };
  act.takedown = async el => {
    const m = S().moments.find(x => x.id === el.dataset.mid); if (!m) return;
    const r = await confirmBox(L('下架动态', 'Take down moment'), L(`作者：${esc(uname(m.author))}<br>内容：「${esc((m.text || '').slice(0, 80))}」<br>下架后作者将自动收到通知与登录弹窗。`, `Author: ${esc(uname(m.author))}<br>"${esc((m.text || '').slice(0, 80))}"<br>The author is notified automatically.`), { danger: true, note: 'optional', ok: L('下架并通知', 'Remove & notify') }); if (!r) return;
    if (guard(() => C.takedownMoment(me, m.id, r.note))) toast(L('已下架并通知作者', 'Removed; author notified'), 'ok');
  };
  act.dismiss = async el => { const r = await confirmBox(L('驳回举报', 'Dismiss report'), L('该举报将标记为不成立。', 'Mark this report as unfounded.'), { note: 'optional' }); if (!r) return; if (guard(() => C.dismissReport(me, el.dataset.id, r.note))) toast(L('已驳回', 'Dismissed'), 'ok'); };

  /* ---------- 03 房间管理 ---------- */
  const gActive = gid => { const g = gid && S().guilds.find(x => x.id === gid); return g && g.status === 'active' ? g : null; };
  VIEWS.rooms = () => {
    const s = S();
    const list = [['apps', '开厅申请', 'Requests', s.roomApps.filter(r => r.status === 'pending').length, can('room.review')], ['list', '房间列表', 'Rooms']];
    const t = sub('rooms', list); const head = tabs('rooms', list);
    if (t === 'apps') return head + `<p class="small muted mb8">${L('通过无需原因；拒绝须填写原因，原因会随通知发送给申请人。', 'Approving needs no reason; rejecting requires one, which is sent to the applicant.')}</p>` + table('rapps', [[L('申请人', 'Applicant'), r => userCell(r.uid)], [L('厅名', 'Name'), r => `<b>${esc(r.name)}</b>`], [L('说明', 'Reason'), r => `<span class="small">${esc(r.reason)}</span>`], [L('归属', 'Owner type'), r => r.guildId ? `<span class="tag peach">${L('公会', 'Guild')} ${esc((s.guilds.find(g => g.id === r.guildId) || {}).name || '')}</span>` : `<span class="tag">${L('个人', 'Personal')}</span>`], [L('时间', 'Time'), r => `<span class="tiny">${ft(r.at)}</span>`], [L('状态', 'Status'), r => status(r.status) + (r.rejectReason ? `<div class="tiny muted">${esc(r.rejectReason)}</div>` : '')], ['', r => r.status === 'pending' ? `<div class="row"><button class="btn xs" data-a="roomApp" data-id="${r.id}" data-ok="1">${L('通过并创建', 'Approve')}</button><button class="btn xs ghost" data-a="roomApp" data-id="${r.id}" data-ok="0">${L('拒绝', 'Reject')}</button></div>` : '']], s.roomApps.slice().reverse());
    const broad = any('room.close', 'room.create', 'room.review') || sup();
    const rows = s.rooms.filter(r => broad || C.canAdminRoom(me, r));
    return head + `<div class="row wrap mb12">${can('room.create') ? `<button class="btn sm" data-a="newRoom">${icon('plus')} ${L('直接开设房间', 'Open a room')}</button>` : ''}<span class="tiny muted">${L('公会旗下房间由公会自行管理，Super Admin 只读，不能绕过公会。', 'Guild rooms are managed by their guild; Super Admin is read-only and cannot bypass the guild.')}</span></div>`
      + table('rooms', [[L('房间', 'Room'), r => `<div class="row"><span class="r-thumb">${(r.coverImg ? `<img class="room-cover-img" src="${esc(r.coverImg)}" alt="">` : A.cover(r.cover))}</span><div><b>${esc(T(r.name))}</b><div class="tiny muted">ID ${r.displayId}${r.official ? ' · ' + L('官方', 'Official') : ''}</div></div></div>`], [L('房主', 'Owner'), r => userCell(r.owner)], [L('房间管理员', 'Mods'), r => r.admins.map(a => esc(uname(a))).join('、') || '—'], [L('公会', 'Guild'), r => gActive(r.guildId) ? `<span class="tag peach">${esc(gActive(r.guildId).name)}</span>` : L('独立', 'Independent')], [L('状态', 'Status'), r => status(r.status) + (r.closeReason ? `<div class="tiny muted">${esc(r.closeReason)}</div>` : '')], ['', r => roomActions(r)]], rows);
  };
  function canCloseRoom(r) { if (!r) return false; const g = gActive(r.guildId); return can('room.close') || !!(g && g.leader === me && can('guild.rooms')); }
  function roomActions(r) {
    const g = gActive(r.guildId); const b = [];
    if (g && canCloseRoom(r)) { if (r.status === 'open') b.push(`<button class="btn xs ghost" data-a="roomClose" data-id="${r.id}">${L('关闭', 'Close')}</button>`); else if (can('room.create') || g.leader === me) b.push(`<button class="btn xs ghost" data-a="roomOpen" data-id="${r.id}">${L('重新开放', 'Reopen')}</button>`); }
    if (C.canAdminRoom(me, r)) b.push(`<button class="btn xs soft" data-a="roomMods" data-id="${r.id}">${L('房管', 'Mods')}</button>`);
    if (!g) {
      if (r.status === 'open' && can('room.close')) b.push(`<button class="btn xs ghost" data-a="roomClose" data-id="${r.id}">${L('关闭', 'Close')}</button>`);
      if (r.status !== 'open' && can('room.create')) b.push(`<button class="btn xs ghost" data-a="roomOpen" data-id="${r.id}">${L('重新开放', 'Reopen')}</button>`);
      if (can('room.create')) b.push(`<button class="btn xs ghost" data-a="roomEdit" data-id="${r.id}">${L('编辑', 'Edit')}</button>`);
      if (can('guild.assignRoom') && S().guilds.some(x => x.status === 'active')) b.push(`<button class="btn xs ghost" data-a="assignRoom" data-id="${r.id}">${L('分配给公会', 'Assign to guild')}</button>`);
    } else if (!C.canAdminRoom(me, r) && !canCloseRoom(r)) b.push(`<span class="tag gray">${L('公会自管 · 只读', 'Guild-managed · read-only')}</span>`);
    return `<div class="row wrap">${b.join('')}</div>`;
  }
  act.roomApp = async el => {
    const a = S().roomApps.find(x => x.id === el.dataset.id); const ok = el.dataset.ok === '1';
    const r = await confirmBox(ok ? L('通过并创建房间', 'Approve & create room') : L('拒绝申请', 'Reject request'), L(`申请人：${esc(uname(a.uid))} · 厅名：${esc(a.name)}`, `Applicant: ${esc(uname(a.uid))} · ${esc(a.name)}`), { danger: !ok, note: ok ? 'none' : 'required' }); if (!r) return;
    if (guard(() => C.reviewRoomApp(me, a.id, ok, r.note))) toast(ok ? L('已通过，房间已创建', 'Approved; room created') : L('已拒绝并通知申请人', 'Rejected; applicant notified'), 'ok');
  };
  act.roomClose = async el => { const rm2 = S().rooms.find(x => x.id === el.dataset.id); const r = await confirmBox(L('关闭房间', 'Close room'), esc(T(rm2.name)) + `<p class="small muted">${L('关闭原因将随通知发送给房主。', 'The reason is sent to the room owner.')}</p>`, { danger: true, note: 'required', ok: L('关闭', 'Close') }); if (!r) return; if (guard(() => C.setRoomStatus(me, rm2.id, false, r.note))) toast(L('房间已关闭，已通知房主', 'Room closed; owner notified'), 'ok'); };
  act.roomOpen = async el => { const rm2 = S().rooms.find(x => x.id === el.dataset.id); const r = await confirmBox(L('重新开放房间', 'Reopen room'), esc(T(rm2.name))); if (!r) return; if (guard(() => C.setRoomStatus(me, rm2.id, true, ''))) toast(L('已开放', 'Reopened'), 'ok'); };
  act.newRoom = async () => {
    const r = await confirmBox(L('直接开设房间', 'Open a room'), L('由平台直接开设（官方房间，不属于任何公会）。', 'Opened directly by the platform (official, not in a guild).'), { extra: `<div class="field"><label>${L('厅名', 'Room name')}</label><input class="input" data-v="name" maxlength="20"></div><div class="field"><label>${L('房主（用户名或用户 ID）', 'Owner (username or user ID)')}</label><input class="input" data-v="owner"></div>`, ok: L('开设', 'Open') }); if (!r) return;
    const u = C.findUser((r.vals.owner || '').trim()); if (!u) return toast(I.errMsg({ code: 'NOT_FOUND' }), 'err');
    if (guard(() => C.createOfficialRoom(me, r.vals.name, u.id))) toast(L('房间已开设', 'Room opened'), 'ok');
  };
  act.roomEdit = el => {
    const r = S().rooms.find(x => x.id === el.dataset.id);
    const ov = modal({ title: L('编辑房间', 'Edit room'), body: `<div class="field"><label>${L('厅名（中文）', 'Name (zh)')}</label><input class="input" id="re_zh" value="${esc(r.name.zh)}"></div><div class="field"><label>${L('厅名（English）', 'Name (en)')}</label><input class="input" id="re_en" value="${esc(r.name.en)}"></div><div class="field"><label>${L('公告（中文）', 'Notice (zh)')}</label><input class="input" id="re_nz" value="${esc(r.notice.zh)}"></div><div class="field"><label>${L('公告（English）', 'Notice (en)')}</label><input class="input" id="re_ne" value="${esc(r.notice.en)}"></div>`, foot: `<button class="btn" id="re_save">${L('保存', 'Save')}</button>` });
    ov.querySelector('#re_save').addEventListener('click', () => {
      const g = k => ov.querySelector(k).value.trim(); if (!g('#re_zh')) return toast(I.errMsg({ code: 'EMPTY' }), 'err');
      if (guard(() => C.adminTx(me, 'room.create', s => { const x = s.rooms.find(y => y.id === r.id); if (gActive(x.guildId)) throw bizErr('GUILD_ROOM'); const before = { name: x.name, notice: x.notice }; x.name = { zh: g('#re_zh'), en: g('#re_en') || g('#re_zh') }; x.notice = { zh: g('#re_nz'), en: g('#re_ne') || g('#re_nz') }; C.alog(me, 'rooms', 'edit_room', x.id, 'ok', { before, after: { name: x.name, notice: x.notice } }); }))) { ov._close(); toast(L('已保存', 'Saved'), 'ok'); }
    });
  };
  act.roomMods = el => {
    const draw = ov => { const r = S().rooms.find(x => x.id === el.dataset.id); ov.querySelector('.modal-b').innerHTML = `<p class="small muted">${esc(T(r.name))} · ${L('房主', 'Owner')} ${esc(uname(r.owner))}</p><div class="list">${r.admins.map(a => `<div class="li">${plainUser(a)}<span class="grow"></span><button class="btn xs ghost" data-rm="${a}">${L('撤销', 'Revoke')}</button></div>`).join('') || `<div class="small muted">${L('暂无房间管理员', 'No mods yet')}</div>`}</div><div class="row mt12"><input class="input grow" id="rm_add" placeholder="${L('用户名或用户 ID', 'Username or user ID')}"><button class="btn sm" data-add="1">${L('任命', 'Appoint')}</button></div>`; };
    const ov = modal({ title: L('任免房间管理员', 'Room mods'), body: '' }); draw(ov);
    ov.addEventListener('click', e => {
      const b = e.target.closest('[data-rm],[data-add]'); if (!b) return;
      if (b.dataset.rm) { if (guard(() => C.adminSetRoomAdmin(me, el.dataset.id, b.dataset.rm, false))) draw(ov); return; }
      const u = C.findUser(ov.querySelector('#rm_add').value.trim()); if (!u) return toast(I.errMsg({ code: 'NOT_FOUND' }), 'err');
      if (guard(() => C.adminSetRoomAdmin(me, el.dataset.id, u.id, true))) draw(ov);
    });
  };
  act.assignRoom = async el => {
    const rm2 = S().rooms.find(x => x.id === el.dataset.id); const gs = S().guilds.filter(g => g.status === 'active');
    const r = await confirmBox(L('分配房间给公会', 'Assign room to guild'), esc(T(rm2.name)) + `<p class="small muted">${L('分配后该房间由公会自行管理；原房间管理员与管理范围会被清除。', 'After assignment the guild manages the room; existing mods and scopes are cleared.')}</p>`, { extra: `<div class="field"><label>${L('公会', 'Guild')}</label><select class="select" data-v="g">${gs.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></div>`, ok: L('分配', 'Assign') }); if (!r) return;
    if (guard(() => C.assignRoomToGuild(me, rm2.id, r.vals.g))) toast(L('已分配', 'Assigned'), 'ok');
  };

  /* ---------- 04 公会管理：Super Admin 只读 + 分配房间 + 解散；会长管理所属公会 ---------- */
  const GR = () => ({ leader: L('会长', 'Leader'), vice: L('副会长', 'Vice'), admin: L('管理员', 'Admin'), member: L('成员', 'Member') });
  VIEWS.guilds = () => {
    const s = S(); const pidx = C.periodIndex(C.now()); const mg = myGuild();
    const list = [['mine', '我的公会', 'My guild', mg ? s.guildJoinApps.filter(a => a.guildId === mg.id && a.status === 'pending').length + s.guildExits.filter(x => x.guildId === mg.id && x.status === 'pending').length : 0, !!mg], ['list', '公会列表', 'Guilds', 0, sup()], ['apps', '创建审核', 'Creation', s.guildApps.filter(a => a.status === 'pending').length, sup()], ['joins', '加入 / 退出记录', 'Join / exit records', 0, sup()], ['flow', '流水与奖励记录', 'Flow & rewards', 0, sup()]];
    const t = sub('guilds', list); const head = tabs('guilds', list);
    const ro = `<div class="notice-bar sim mb12">${icon('eye')}<span>${L('Super Admin 对公会为只读：不能修改公会资料、增删成员、管理公会房间或房管、干预运营与奖励发放。', 'Super Admin is read-only for guilds: no editing guild data, members, guild rooms or mods, operations or rewards.')}</span></div>`;
    if (t === 'mine') return head + myGuildView(mg);
    if (t === 'apps') return head + `<p class="small muted mb8">${L('通过无需原因；拒绝须填写原因并通知申请人。', 'Approving needs no reason; rejecting requires one and notifies the applicant.')}</p>` + table('gapps', [[L('申请人', 'Applicant'), a => userCell(a.uid)], [L('公会名', 'Name'), a => `<b>${esc(a.name)}</b>`], [L('说明', 'Reason'), a => esc(a.reason)], [L('时间', 'Time'), a => ft(a.at)], [L('状态', 'Status'), a => status(a.status) + (a.rejectReason ? `<div class="tiny muted">${esc(a.rejectReason)}</div>` : '')], ['', a => a.status === 'pending' ? `<div class="row"><button class="btn xs" data-a="guildApp" data-id="${a.id}" data-ok="1">${L('通过', 'Approve')}</button><button class="btn xs ghost" data-a="guildApp" data-id="${a.id}" data-ok="0">${L('拒绝', 'Reject')}</button></div>` : '']], s.guildApps.slice().reverse());
    const gname = id => esc((s.guilds.find(g => g.id === id) || {}).name || id);
    if (t === 'joins') return head + ro + `<h4 class="mb8">${L('加入记录', 'Join records')}</h4>` + table('gj', [[L('用户', 'User'), a => userCell(a.uid)], [L('公会', 'Guild'), a => gname(a.guildId)], [L('留言', 'Note'), a => esc(a.note)], [L('时间', 'Time'), a => `<span class="tiny">${ft(a.at)}</span>`], [L('状态', 'Status'), a => status(a.status)], [L('处理人', 'By'), a => a.reviewer ? esc(uname(a.reviewer)) : '—']], s.guildJoinApps.slice().reverse(), 8)
      + `<h4 class="mb8 mt16">${L('退出记录', 'Exit records')}</h4>` + table('gx', [[L('用户', 'User'), x => userCell(x.uid)], [L('公会', 'Guild'), x => gname(x.guildId)], [L('原因', 'Reason'), x => esc(x.reason)], [L('时间', 'Time'), x => `<span class="tiny">${ft(x.at)}</span>`], [L('自动批准', 'Auto at'), x => x.autoAt ? `<span class="tiny">${ft(x.autoAt)}</span>` : '—'], [L('状态', 'Status'), x => status(x.status)]], s.guildExits.slice().reverse(), 8);
    if (t === 'flow') {
      const sel = ui.q.period != null ? +ui.q.period : pidx;
      return head + ro + `<div class="filters"><label class="small">${L('周期', 'Period')}</label><select class="select sm" id="gperiod" data-change="gperiod">${[0, 1, 2, 3].map(k => `<option value="${pidx - k}" ${sel === pidx - k ? 'selected' : ''}>#${pidx - k} · ${ft(C.periodRange(pidx - k)[0]).slice(0, 10)}${k === 0 ? ' (' + L('本期', 'current') + ')' : ''}</option>`).join('')}</select></div>`
        + table('gflow', [[L('排名', 'Rank'), x => `<b>${x.rank}</b>`], [L('公会', 'Guild'), x => `<b>${esc(x.g.name)}</b>`], [L('公会流水', 'Flow'), x => num(x.total)], [L('档位', 'Tier'), x => { const tt = C.tierFor(x.total); return tt ? `≥${num(tt.flow)} · ${tt.leaderPct}% / ${tt.memberPct}% ${pend()}` : `<span class="tiny muted">${L('未达标', 'None')}</span>`; }], [L('结算记录', 'Settlement'), x => { const done = s.guildRewards.find(r => r.gid === x.g.id && r.period === sel); return done ? `<span class="tag">${L('已结算', 'Settled')} ${num(done.total)}</span>` : `<span class="tiny muted">${L('未结算', 'Not settled')}</span>`; }]], C.guildRanking(sel).map((x, i) => ({ ...x, rank: i + 1 })))
        + `<h4 class="mb8 mt16">${L('奖励与结算记录', 'Reward & settlement records')}</h4>` + table('grw', [[L('公会', 'Guild'), r => gname(r.gid)], [L('周期', 'Period'), r => '#' + r.period], [L('合计', 'Total'), r => num(r.total)], [L('明细', 'Items'), r => `<span class="tiny">${r.items.map(i => esc(uname(i.uid)) + ' ' + num(i.coins)).join('、')}</span>`], [L('时间', 'Time'), r => `<span class="tiny">${ft(r.at)}</span>`]], s.guildRewards.slice().reverse(), 8)
        + `<p class="tiny muted">${L('奖励发放与财务结算本轮为待开放功能（不由 Super Admin 干预）。', 'Reward distribution and settlement are not open this round (Super Admin does not intervene).')} ${pend()}</p>`;
    }
    return head + ro + table('guilds', [[L('公会', 'Guild'), g => `<div class="row"><span class="g-em">${icon('shield')}</span><div><b>${esc(g.name)}</b><div class="tiny muted">ID ${g.displayId}</div></div></div>`], [L('会长', 'Leader'), g => userCell(g.leader)], [L('成员', 'Members'), g => g.members.length], [L('房间', 'Rooms'), g => s.rooms.filter(r => r.guildId === g.id).length], [L('本期流水', 'Flow'), g => num(C.guildFlow(g.id, pidx).total)], [L('状态', 'Status'), g => status(g.status) + (g.dissolveReason ? `<div class="tiny muted">${esc(g.dissolveReason)}</div>` : '')], ['', g => `<div class="row wrap"><button class="btn xs soft" data-a="guildView" data-id="${g.id}">${L('查看', 'View')}</button>${g.status === 'active' && can('guild.dissolve') ? `<button class="btn xs danger" data-a="dissolve" data-id="${g.id}">${L('解散', 'Dissolve')}</button>` : ''}</div>`]], s.guilds);
  };
  act.gperiod = el => { ui.q.period = el.value; render(); };
  act.guildApp = async el => {
    const a = S().guildApps.find(x => x.id === el.dataset.id); const ok = el.dataset.ok === '1';
    const r = await confirmBox(ok ? L('通过公会创建', 'Approve guild') : L('拒绝公会创建', 'Reject guild'), esc(uname(a.uid)) + ' · ' + esc(a.name), { danger: !ok, note: ok ? 'none' : 'required' }); if (!r) return;
    if (guard(() => C.reviewGuildApp(me, a.id, ok, r.note))) toast(L('已处理', 'Done'), 'ok');
  };
  act.guildView = el => {
    const s = S(); const g = s.guilds.find(x => x.id === el.dataset.id); const pidx = C.periodIndex(C.now()); const f = C.guildFlow(g.id, pidx);
    modal({ title: esc(g.name) + ' · ' + L('只读', 'Read-only'), cls: 'wide', body: `<dl class="kv"><dt>ID</dt><dd>${g.displayId}</dd><dt>${L('会长', 'Leader')}</dt><dd>${esc(uname(g.leader))}</dd><dt>${L('公告', 'Notice')}</dt><dd>${esc(T(g.notice))}</dd><dt>${L('成立', 'Founded')}</dt><dd>${ft(g.createdAt)}</dd><dt>${L('状态', 'Status')}</dt><dd>${status(g.status)}</dd><dt>${L('本期流水', 'Flow')}</dt><dd>${num(f.total)}</dd></dl>
      <h4 class="mt12 mb8">${L('成员', 'Members')} (${g.members.length})</h4><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('成员', 'Member')}</th><th>${L('角色', 'Role')}</th><th>${L('本期流水', 'Flow')}</th><th>${L('加入时间', 'Joined')}</th></tr></thead><tbody>${g.members.map(m => `<tr><td>${plainUser(m.uid)}</td><td>${GR()[m.role]}</td><td>${num((f.members.find(x => x.uid === m.uid) || {}).flow)}</td><td class="tiny">${ft(m.joinedAt)}</td></tr>`).join('')}</tbody></table></div>
      <h4 class="mt12 mb8">${L('旗下房间', 'Rooms')}</h4><div class="list">${s.rooms.filter(r => r.guildId === g.id).map(r => `<div class="li small"><b class="grow">${esc(T(r.name))}</b><span>${L('房管', 'Mods')}: ${r.admins.map(a => esc(uname(a))).join('、') || '—'}</span> ${status(r.status)}</div>`).join('') || `<div class="small muted">—</div>`}</div>` });
  };
  act.dissolve = async el => {
    const g = S().guilds.find(x => x.id === el.dataset.id);
    const r = await confirmBox(L('解散公会', 'Dissolve guild'), L(`公会「${esc(g.name)}」（${g.members.length} 名成员）。`, `Guild "${esc(g.name)}" (${g.members.length} members).`) + `<p class="small muted">${L('解散后成员、房间、流水与奖励记录全部保留，不会永久删除；资产、成员与房间的后续处理规则待确认。所有成员会收到通知。', 'Members, rooms, flow and reward records are kept, nothing is permanently deleted; handling of assets, members and rooms is pending. All members are notified.')} ${pend()}</p>`, { danger: true, note: 'required', ok: L('解散', 'Dissolve') }); if (!r) return;
    if (guard(() => C.dissolveGuild(me, g.id, r.note))) toast(L('公会已解散（记录已保留）', 'Guild dissolved (records kept)'), 'ok');
  };
  function myGuildView(g) {
    if (!g) return '';
    const s = S(); const pidx = C.periodIndex(C.now()); const f = C.guildFlow(g.id, pidx);
    const joins = s.guildJoinApps.filter(a => a.guildId === g.id); const exits = s.guildExits.filter(x => x.guildId === g.id);
    return `<div class="notice-bar mb12">${icon('shield')}<span>${L('你只能管理所属公会。', 'You can only manage your own guild.')} <b>${esc(g.name)}</b> · ID ${g.displayId}</span></div>
      <div class="a-grid2"><section class="card"><b>${L('公会公告', 'Guild notice')}</b><div class="row mt8"><input class="input grow" id="mg_notice" value="${esc(T(g.notice))}" maxlength="80"><button class="btn sm" data-a="mgNotice" data-id="${g.id}">${L('保存', 'Save')}</button></div></section>
      <section class="card"><b>${L('本期流水', 'Current flow')}</b> ${can('guild.flow') ? `<div class="big-time">${num(f.total)}</div>` : `<p class="small muted">${L('无权限', 'No permission')}</p>`}</section></div>
      <h4 class="mt16 mb8">${L('成员', 'Members')} (${g.members.length})</h4>` + table('mgm', [[L('成员', 'Member'), m => userCell(m.uid)], [L('角色', 'Role'), m => m.role === 'leader' ? GR().leader : `<select class="select sm" data-change="mgRole" data-g="${g.id}" data-u="${m.uid}">${['vice', 'admin', 'member'].map(r => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${GR()[r]}</option>`).join('')}</select>`], [L('本期流水', 'Flow'), m => can('guild.flow') ? num((f.members.find(x => x.uid === m.uid) || {}).flow) : '—'], [L('加入时间', 'Joined'), m => `<span class="tiny">${ft(m.joinedAt)}</span>`], ['', m => m.role !== 'leader' && can('guild.members') ? `<button class="btn xs ghost" data-a="mgKick" data-g="${g.id}" data-u="${m.uid}">${L('移出', 'Remove')}</button>` : '']], g.members, 8)
      + `<h4 class="mt16 mb8">${L('加入申请', 'Join requests')}</h4>` + table('mgj', [[L('用户', 'User'), a => userCell(a.uid)], [L('留言', 'Note'), a => esc(a.note)], [L('时间', 'Time'), a => `<span class="tiny">${ft(a.at)}</span>`], [L('状态', 'Status'), a => status(a.status)], ['', a => a.status === 'pending' ? `<button class="btn xs" data-a="mgJoin" data-id="${a.id}" data-ok="1">${L('通过', 'Approve')}</button> <button class="btn xs ghost" data-a="mgJoin" data-id="${a.id}" data-ok="0">${L('拒绝', 'Reject')}</button>` : '']], joins.slice().reverse(), 6)
      + `<h4 class="mt16 mb8">${L('退出申请', 'Exit requests')} ${pend('暂缓 3 天后自动批准', '3-day auto-approve')}</h4>` + table('mgx', [[L('用户', 'User'), x => userCell(x.uid)], [L('原因', 'Reason'), x => esc(x.reason)], [L('自动批准', 'Auto at'), x => x.autoAt ? `<span class="tiny">${ft(x.autoAt)}</span>` : '—'], [L('状态', 'Status'), x => status(x.status)], ['', x => x.status === 'pending' ? `<button class="btn xs" data-a="mgExit" data-id="${x.id}" data-k="approve">${L('批准', 'Approve')}</button>${x.autoAt ? '' : ` <button class="btn xs ghost" data-a="mgExit" data-id="${x.id}" data-k="defer">${L('暂缓', 'Defer')}</button>`}` : '']], exits.slice().reverse(), 6)
      + `<h4 class="mt16 mb8">${L('旗下房间', 'Guild rooms')}</h4>` + table('mgr', [[L('房间', 'Room'), r => `<b>${esc(T(r.name))}</b>`], [L('房间管理员', 'Mods'), r => r.admins.map(a => esc(uname(a))).join('、') || '—'], [L('状态', 'Status'), r => status(r.status)], ['', r => C.canAdminRoom(me, r) ? `<button class="btn xs soft" data-a="roomMods" data-id="${r.id}">${L('任免房管', 'Mods')}</button>` : '']], s.rooms.filter(r => r.guildId === g.id), 6);
  }
  act.mgNotice = el => { if (guard(() => C.updateGuildProfile(me, el.dataset.id, { notice: document.getElementById('mg_notice').value }))) toast(L('已保存', 'Saved'), 'ok'); };
  act.mgRole = el => { if (guard(() => C.setGuildRole(me, el.dataset.g, el.dataset.u, el.value))) { C.tx(() => C.alog(me, 'guilds', 'set_role', el.dataset.u, 'ok', { guild: el.dataset.g, role: el.value })); toast(L('已更新', 'Updated'), 'ok'); } else render(); };
  act.mgKick = async el => { const r = await confirmBox(L('移出成员', 'Remove member'), esc(uname(el.dataset.u)), { danger: true }); if (!r) return; if (guard(() => C.guildRemoveMember(me, el.dataset.g, el.dataset.u))) toast(L('已移出', 'Removed'), 'ok'); };
  act.mgJoin = el => { if (guard(() => C.reviewGuildJoin(me, el.dataset.id, el.dataset.ok === '1'))) { C.tx(() => C.alog(me, 'guilds', el.dataset.ok === '1' ? 'approve_join' : 'reject_join', el.dataset.id, 'ok')); toast(L('已处理', 'Done'), 'ok'); } };
  act.mgExit = el => { if (guard(() => C.reviewGuildExit(me, el.dataset.id, el.dataset.k))) { C.tx(() => C.alog(me, 'guilds', el.dataset.k + '_exit', el.dataset.id, 'ok')); toast(L('已处理', 'Done'), 'ok'); } };

  /* ---------- 财务 ---------- */
  VIEWS.finance = () => {
    const s = S();
    const list = [['overview', '财务总览', 'Overview', 0, can('finance.stats')], ['recharge', '充值记录', 'Top-up records', 0, can('finance.recharge')], ['ledger', '永久账单', 'Ledger', 0, can('finance.tx')], ['wops', '后台钱包操作', 'Admin wallet ops', 0, can('finance.tx')], ['anomaly', '异常交易', 'Anomalies', C.anomalies().length, can('finance.tx')]];
    const t = sub('finance', list); const head = tabs('finance', list);
    if (t === 'overview') {
      const rcRm = -C.sumCat('recharge', 'rm'), wdRm = C.sumCat('withdraw', 'rm'), giftSend = -C.sumCat('gift_send'), giftRecv = C.sumCat('gift_recv');
      const users = Object.values(s.users); const manual = s.walletOps.filter(o => o.op !== 'deduct');
      const tiles = [[L('用户克拉金总额', 'Total user RM'), rm(users.reduce((a, u) => a + u.rmCents, 0))], [L('用户币币总额', 'Total user coins'), num(users.reduce((a, u) => a + u.coins, 0))], [L('累计充值（克拉金）', 'Total top-up (RM)'), rm(rcRm)], [L('后台发放币币（计入充值）', 'Admin-granted coins'), num(manual.filter(o => o.wallet === 'coin').reduce((a, o) => a + o.amount, 0))], [L('后台发放克拉金（计入充值）', 'Admin-granted RM'), rm(manual.filter(o => o.wallet === 'rm').reduce((a, o) => a + o.amount, 0))], [L('累计提现到账', 'Total withdrawn (RM)'), rm(wdRm)], [L('送礼原价合计', 'Gift face value'), num(giftSend)], [L('收礼方入账', 'Recipients'), num(giftRecv)], [L('平台收入 30%', 'Platform 30%'), num(s.platform.giftIncome)], [L('兑换码发放', 'Codes issued'), num(C.sumCat('redeem'))]];
      return head + `<div class="notice-bar sim mb12">${icon('info')}<span>${L('克拉金为内部虚拟 RM，无真实付款与现金提现。账单只追加，纠错使用冲正。', 'Virtual RM only; append-only ledger with reversals.')}</span></div><div class="tiles">${tiles.map(([k, v]) => `<div class="tile-s"><span class="small muted">${k}</span><b class="num">${v}</b></div>`).join('')}</div>`;
    }
    if (t === 'wops') return head + wopsTable(s.walletOps);
    const q = ui.q.led || {}; let rows = s.ledger.slice().reverse();
    if (t === 'anomaly') rows = C.anomalies().slice().reverse();
    if (t === 'recharge') rows = rows.filter(e => e.cat === 'recharge');
    if (q.cat && t !== 'recharge') rows = rows.filter(e => e.cat === q.cat); if (q.wallet) rows = rows.filter(e => e.wallet === q.wallet);
    if (q.user) { const u = C.findUser(q.user) || Object.values(s.users).find(x => x.nickname === q.user); rows = rows.filter(e => u ? e.userId === u.id : e.txId.includes(q.user)); }
    const reversed = new Set(s.ledger.filter(e => e.meta && e.meta.reversalOf).map(e => e.meta.reversalOf));
    return head + `<div class="filters"><div class="a-search sm">${icon('search')}<input id="lq" placeholder="${L('用户名 / ID / 交易号', 'User / ID / TX')}" value="${esc(q.user || '')}" data-enter="ledQ"></div>${t !== 'recharge' ? `<select class="select sm" id="lcat" data-change="ledCat"><option value="">${L('全部类别', 'All categories')}</option>${Object.keys(CATS).map(k => `<option value="${k}" ${q.cat === k ? 'selected' : ''}>${L(...CATS[k])}</option>`).join('')}</select>` : ''}<select class="select sm" id="lw" data-change="ledW"><option value="">${L('双钱包', 'Both wallets')}</option><option value="rm" ${q.wallet === 'rm' ? 'selected' : ''}>${L('克拉金', 'RM')}</option><option value="coin" ${q.wallet === 'coin' ? 'selected' : ''}>${L('币币', 'Coins')}</option></select>${can('finance.tx') ? `<button class="btn sm ghost" data-a="ledCsv">${icon('download')} CSV</button>` : ''}</div>`
      + table('ledger' + t, [[L('交易号', 'TX'), e => `<span class="mono">${e.txId}</span>`], [L('用户', 'User'), e => e.userId === 'PLATFORM' ? `<span class="tag gold">${L('平台', 'Platform')}</span>` : userCell(e.userId)], [L('钱包', 'Wallet'), e => e.wallet === 'rm' ? `<span class="tag gold">RM</span>` : `<span class="tag">${L('币币', 'Coins')}</span>`], [L('类别', 'Category'), e => catName(e.cat, e.meta) + (e.meta.admin ? `<div class="tiny muted">${L('操作人', 'by')} ${esc(uname(e.meta.admin))}</div>` : '') + (e.meta.value ? `<div class="tiny muted">${L('原价', 'Face')} ${num(e.meta.value)}</div>` : '')], [L('金额', 'Amount'), e => `<b class="num ${e.amount >= 0 ? 'amt-pos' : 'amt-neg'}">${e.amount >= 0 ? '+' : ''}${fmtW(e.wallet, e.amount)}</b>`], [L('余额', 'Balance'), e => `<span class="num tiny">${fmtW(e.wallet, e.balanceAfter)}</span>`], [L('时间', 'Time'), e => `<span class="tiny">${ft(e.at)}</span>`], ['', e => !sup() || e.cat === 'reversal' || e.cat === 'init' || e.userId === 'PLATFORM' ? '' : reversed.has(e.txId) ? `<span class="tag gray">${L('已冲正', 'Reversed')}</span>` : `<button class="btn xs ghost" data-a="reverse" data-tx="${e.txId}">${L('冲正', 'Reverse')}</button>`]], rows, 12);
  };
  act.ledQ = el => { ui.q.led = { ...(ui.q.led || {}), user: el.value.trim() }; ui.page = {}; render(); };
  act.ledCat = el => { ui.q.led = { ...(ui.q.led || {}), cat: el.value }; ui.page = {}; render(); };
  act.ledW = el => { ui.q.led = { ...(ui.q.led || {}), wallet: el.value }; ui.page = {}; render(); };
  act.ledCsv = () => {
    if (!can('finance.tx')) return;
    const rows = [['entry_id', 'tx_id', 'user', 'wallet', 'category', 'amount', 'balance_after', 'time']].concat(S().ledger.map(e => [e.id, e.txId, e.userId, e.wallet, e.cat, e.amount, e.balanceAfter, new Date(e.at).toISOString()]));
    const blob = new Blob(['﻿' + rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'carat-ledger.csv'; a.click();
    C.tx(() => C.alog(me, 'finance', 'export_ledger', 'ledger', 'ok'));
  };
  act.reverse = async el => {
    const tx = el.dataset.tx; const es = S().ledger.filter(e => e.txId === tx);
    const r = await confirmBox(L('冲正交易', 'Reverse transaction'), `<span class="mono">${tx}</span><div class="list mt8">${es.map(e => `<div class="li small"><span class="grow">${e.userId === 'PLATFORM' ? L('平台', 'Platform') : esc(uname(e.userId))} · ${catName(e.cat, e.meta)}</span><b>${e.amount >= 0 ? '+' : ''}${fmtW(e.wallet, e.amount)}</b></div>`).join('')}</div><p class="small">${L('将追加等额反向分录，原记录保留。', 'Appends opposite entries; originals stay.')}</p>`, { danger: true, note: 'required', ok: L('冲正', 'Reverse') }); if (!r) return;
    if (guard(() => C.adminTx(me, 'super', () => true)) && guard(() => C.reverse(me, tx, r.note, 'rv_' + tx))) toast(L('已冲正', 'Reversed'), 'ok');
  };

  /* ---------- 05 礼物与商城 ---------- */
  const GC = () => ({ hot: L('热门', 'Hot'), cheer: L('应援', 'Cheer'), effect: L('特效', 'Effects'), luxury: L('豪华', 'Luxury') });
  const MC = () => ({ voiceprint: L('声纹', 'Voiceprint'), frame: L('头像框', 'Frame'), vehicle: L('座驾', 'Vehicle'), entrance: L('进场特效', 'Entrance'), bubble: L('聊天气泡框', 'Bubble'), taillight: L('尾灯', 'Taillight'), card: L('资料卡', 'Card') });
  const LIMITS = { image: 400 * 1024, fx: 1536 * 1024, sound: 600 * 1024 };
  function readFile(input, kind) {
    return new Promise((res, rej) => {
      const f = input.files && input.files[0]; if (!f) return res(null);
      const ok = { image: /^image\/(png|jpeg|webp|gif|svg\+xml)$/, fx: /^(image\/(png|gif|webp|apng)|video\/(webm|mp4))$/, sound: /^audio\/(mpeg|mp3|ogg|wav|x-wav|mp4|aac|x-m4a)$/ }[kind];
      if (!ok.test(f.type)) return rej(bizErr('BAD_FILE'));
      if (f.size > LIMITS[kind]) return rej(bizErr('FILE_TOO_BIG'));
      const r = new FileReader(); r.onload = () => res({ src: r.result, type: f.type, name: f.name, size: f.size }); r.onerror = () => rej(bizErr('BAD_FILE')); r.readAsDataURL(f);
    });
  }
  const bcText = b => !b || b.mode === 'none' ? L('不飘屏', 'No broadcast') : b.mode === 'all' ? L('每次都飘屏', 'Always') : L(`单次 ≥ ${num(b.min)} 币币`, `Per send ≥ ${num(b.min)} coins`);
  const giftThumb = g => A.giftArt(g.art, 40);
  VIEWS.shop = () => {
    const s = S(); const retired = s.gifts.filter(g => g.retired).length + s.mall.filter(m => m.retired).length;
    const list = [['gifts', '礼物', 'Gifts', 0, any('gift.view', 'gift.add', 'gift.edit', 'gift.list')], ['mall', '装饰商城', 'Decoration shop', 0, can('shop.manage')], ['decogrant', '装饰发放 / 查询', 'Grant / lookup', 0, can('shop.manage')], ['retired', '已清理（保留历史）', 'Retired (history kept)', 0, true], ['grant', '礼物补发', 'Grant gifts', 0, can('wallet.coin.add')]];
    const t = sub('shop', list); const head = tabs('shop', list);
    if (t === 'grant') { const q = ui.grant = ui.grant || { gift: null, find: '', uid: null, qty: 1, mode: 'bag', gq: '' };
      const pool = s.gifts.filter(g => !g.retired || g.gameOnly).filter(g => !q.gq || T(g.name).toLowerCase().includes(q.gq.toLowerCase()) || g.id.includes(q.gq));
      const hits = q.find ? findUsers(q.find).slice(0, 6) : []; const sel = q.uid && user(q.uid); const g = q.gift && s.gifts.find(x => x.id === q.gift);
      return head + `<div class="card"><h3 style="margin-top:0">${L('礼物补发', 'Grant gifts')}</h3><p class="tiny muted">${L('放进背包：礼物进对方背包（游戏奖品进游戏背包），对方自己决定什么时候送。直接送：当作平台送给对方，对方马上获得礼物价值 70% 的币币并增加魅力。每次操作都会通知对方并记录。', 'Into backpack: the gift goes to their backpack (game prizes to the game backpack) to send later. Send directly: treated as a gift from the platform — they get 70% of the value in coins and gain charm. Every grant notifies the user and is logged.')}</p>
        <div class="field"><label>1. ${L('选择用户（输入 ID / 用户名 / 昵称）', 'User (ID / username / nickname)')}</label><input class="input" id="grFind" value="${esc(q.find)}" data-input="grFind" placeholder="${L('例：10086 或 yueyue', 'e.g. 10086 or yueyue')}">
          <div class="chips mt8">${hits.map(u => `<button class="to-chip ${q.uid === u.id ? 'on' : ''}" data-a="grUser" data-id="${u.id}">${ava(u.id, 24)}<span>${esc(u.nickname)} · ID ${esc(u.displayId || u.id)}</span></button>`).join('') || (q.find ? `<span class="tiny muted">${L('找不到这个用户', 'No match')}</span>` : '')}</div>
          ${sel ? `<div class="notice-bar mt8">${L('已选', 'Selected')}：<b>${esc(sel.nickname)}</b>（ID ${esc(sel.displayId || sel.id)} · @${esc(sel.username)}）</div>` : ''}</div>
        <div class="field"><label>2. ${L('选择礼物', 'Gift')}</label><input class="input sm" id="grGq" value="${esc(q.gq)}" data-input="grGq" placeholder="${L('搜索礼物名称', 'Search gifts')}">
          <div class="gr-grid mt8">${pool.map(x => `<button class="gr-cell ${q.gift === x.id ? 'on' : ''}" data-a="grGift" data-id="${x.id}">${A.giftArt(x.art, 44)}<b>${esc(T(x.name))}</b><span>${num(x.price)}${x.gameOnly ? ' · ' + L('游戏', 'Game') : x.box ? ' · ' + L('盲盒', 'Box') : ''}</span></button>`).join('')}</div></div>
        <div class="gr-form"><div class="field"><label>3. ${L('数量', 'Qty')}</label><input class="input sm" id="grQty" inputmode="numeric" value="${q.qty}"></div>
          <div class="field"><label>4. ${L('方式', 'Mode')}</label><div class="seg"><button class="${q.mode === 'bag' ? 'on' : ''}" data-a="grMode" data-k="bag">${L('放进背包', 'Into backpack')}</button><button class="${q.mode === 'send' ? 'on' : ''}" data-a="grMode" data-k="send">${L('直接送', 'Send directly')}</button></div></div>
          <div class="field gr-note"><label>${L('备注（选填，对方看得到）', 'Note (optional, user sees it)')}</label><input class="input" id="grNote" maxlength="60"></div></div>
        ${g ? `<p class="small">${L('预览', 'Preview')}：${esc(T(g.name))} × <b id="grPrevQ">${q.qty}</b>${q.mode === 'send' ? L('，对方获得约 ', ' — they get about ') + num(Math.floor(g.price * (+q.qty || 0) * S().config.giftReceiverPct / 100)) + L(' 币币 + 魅力', ' coins + charm') : L('，放进对方背包', ' — into their backpack')}</p>` : ''}
        <button class="btn" data-a="grGo" ${sel && g ? '' : 'disabled'}>${L('确认补发', 'Grant')}</button></div>
        <h4 class="mt16 mb8">${L('补发记录', 'Grant log')}</h4>` + table('grlog', [[L('时间', 'Time'), x => `<span class="tiny">${ft(x.at)}</span>`], [L('管理员', 'Admin'), x => esc(uname(x.admin))], [L('用户', 'User'), x => plainUser(x.userId)], [L('礼物', 'Gift'), x => { const gg = s.gifts.find(y => y.id === x.giftId); return gg ? `<div class="row">${A.giftArt(gg.art, 28)}<span class="small">${esc(T(gg.name))} ×${x.qty}</span></div>` : x.giftId; }], [L('方式', 'Mode'), x => x.mode === 'send' ? L('直接送', 'Direct') + ' · ' + num(x.recv) : L('放进背包', 'Backpack')], [L('备注', 'Note'), x => `<span class="small">${esc(x.note)}</span>`]], s.giftGrants || [], 10); }
    const note = `<div class="notice-bar sim mb12">${icon('info')}<span>${L(`本轮已清理所有直送礼物、测试礼物、占位礼物及商城商品（共 ${retired} 项，仅停用，历史账单与送礼记录保留）。盲盒「甜趣日常」及其 8 款奖品保持不变、不可在此修改。素材由你后续提供后在此新增。`, `All direct, test and placeholder gifts and mall items were retired this round (${retired} items; deactivated only, history kept). The "Sweet Days" blind box and its 8 prizes are unchanged and locked here. Add new assets here once supplied.`)}</span></div>`;
    if (t === 'retired') return head + note + table('ret', [[L('素材', 'Art'), x => x.price != null ? giftThumb(x) : `<span class="sw" style="background:${x.color}"></span>`], [L('名称', 'Name'), x => `<b>${esc(x.name.zh)}</b><div class="tiny muted">${esc(x.name.en)}</div>`], [L('类型', 'Type'), x => x.price != null ? L('礼物', 'Gift') : MC()[x.cat]], [L('状态', 'Status'), () => `<span class="tag gray">${L('已清理', 'Retired')}</span>`]], [...s.gifts.filter(g => g.retired), ...s.mall.filter(m => m.retired)], 12);
    if (t === 'mall') { const q = ui.dq = ui.dq || { cat: '', kw: '' }; const DC = { frame: L('头像框', 'Frame'), bubble: L('聊天气泡', 'Bubble'), chattail: L('聊天尾灯', 'Chat tail'), namecard: L('个人名片', 'Card') };
      const orders = s.decoOrders || []; const paid = orders.filter(o => o.status === 'ok'); const sold = id => paid.filter(o => o.itemId === id).length; const rev = id => paid.filter(o => o.itemId === id).reduce((a, o) => a + o.paid, 0);
      const rows = s.mall.filter(m => m.deco && (!q.cat || m.cat === q.cat) && (!q.kw || (m.name.zh + m.name.en + m.id).toLowerCase().includes(q.kw.toLowerCase()))).sort((a, b) => (a.sort || 0) - (b.sort || 0));
      const tiles = [[L('装饰商品', 'Items'), num(s.mall.filter(m => m.deco).length) + ' / ' + L('上架 ', 'listed ') + num(s.mall.filter(m => m.deco && m.listed).length)], [L('购买次数', 'Purchases'), num(paid.length)], [L('商城消费总额（币币）', 'Total spent (coins)'), num(paid.reduce((a, o) => a + o.paid, 0))], [L('Admin 发放次数', 'Admin grants'), num(orders.filter(o => o.status === 'grant').length)]];
      return head + '<div class="notice-bar mb12">' + icon('info') + '<span>' + L('普通装饰商城只卖四类共 32 款：头像框、聊天气泡、聊天尾灯、个人名片。改价只影响之后的购买，历史订单保留当时价格；下架后已拥有的玩家在有效期内照常使用。VIP / 主播 / 排行榜装饰不在这里管理。', 'The shop sells 32 items in four categories. Price changes only affect new purchases; past orders keep their price. Unlisting never removes what players already own. VIP / host / ranking decorations are managed elsewhere.') + '</span></div>'
        + '<div class="tiles">' + tiles.map(([k, v]) => '<div class="tile-s"><div class="row"><span class="small muted">' + k + '</span></div><b class="num">' + v + '</b></div>').join('') + '</div>'
        + '<div class="filters mt12"><select class="select sm" id="dqCat" data-change="dqCat"><option value="">' + L('全部分类', 'All') + '</option>' + Object.keys(DC).map(k => '<option value="' + k + '" ' + (q.cat === k ? 'selected' : '') + '>' + DC[k] + '</option>').join('') + '</select><input class="input sm" id="dqKw" placeholder="' + L('搜索名称 / ID', 'Search name / ID') + '" value="' + esc(q.kw) + '" data-input="dqKw"></div>'
        + table('deco', [[L('素材', 'Art'), m => '<img src="' + (m.art.preview || m.art.main) + '" alt="" style="width:56px;height:44px;object-fit:contain">'], [L('名称', 'Name'), m => '<b>' + esc(m.name.zh) + '</b><div class="tiny muted">' + esc(m.name.en) + ' · ' + m.id + '</div>'], [L('分类', 'Category'), m => DC[m.cat]], [L('7 天', '7d'), m => num(m.prices.d7)], [L('30 天', '30d'), m => num(m.prices.d30)], [L('永久', 'Perm'), m => num(m.prices.perm)], [L('排序', 'Sort'), m => num(m.sort || 0)], [L('已售', 'Sold'), m => num(sold(m.id))], [L('收入', 'Revenue'), m => num(rev(m.id))], [L('上架', 'Listed'), m => '<label class="switch"><input type="checkbox" ' + (m.listed ? 'checked' : '') + ' data-change="decoListed" data-id="' + m.id + '"><span></span></label>'], ['', m => '<button class="btn xs soft" data-a="decoEdit" data-id="' + m.id + '">' + L('编辑', 'Edit') + '</button>']], rows, 12)
        + '<h4 class="mt16 mb8">' + L('购买 / 发放记录', 'Orders & grants') + '</h4>' + table('dorders', [[L('时间', 'Time'), o => '<span class="tiny">' + ft(o.at) + '</span>'], [L('玩家', 'Player'), o => plainUser(o.uid)], [L('商品（当时名称）', 'Item (name then)'), o => esc(T(o.name))], [L('期限', 'Term'), o => ({ d7: '7d', d30: '30d', perm: L('永久', 'Perm') })[o.dur] || o.dur], [L('支付', 'Paid'), o => num(o.paid)], [L('余额', 'Balance'), o => o.before != null ? num(o.before) + ' → ' + num(o.after) : '—'], [L('到期', 'Expiry'), o => '<span class="tiny">' + (o.expBefore === 'perm' ? L('永久', 'Perm') : o.expBefore ? ft(o.expBefore) : '—') + ' → ' + (o.expAfter === 'perm' ? L('永久', 'Perm') : ft(o.expAfter)) + '</span>'], [L('状态', 'Status'), o => o.status === 'grant' ? '<span class="tag gold">' + L('发放', 'Grant') + '</span>' : '<span class="tag green">' + L('成功', 'OK') + '</span>']], orders.slice().reverse(), 10);
    }
    if (t === 'decogrant') { const g = ui.dg = ui.dg || { find: '', uid: null, item: '', days: '7', perm: false }; const hits = g.find ? findUsers(g.find).slice(0, 6) : []; const sel = g.uid && user(g.uid);
      const inv = sel ? (s.inventory[g.uid] || []).map(i => ({ i, it: s.mall.find(m => m.id === i.itemId) })).filter(x => x.it) : [];
      return head + '<div class="card"><h3 style="margin-top:0">' + L('发放装饰 / 查询玩家装饰', 'Grant / look up decorations') + '</h3>'
        + '<div class="field"><label>' + L('玩家（UID / 用户名 / 昵称）', 'Player (UID / username / nickname)') + '</label><input class="input" id="dgFind" value="' + esc(g.find) + '" data-input="dgFind"><div class="chips mt8">' + hits.map(u => '<button class="to-chip ' + (g.uid === u.id ? 'on' : '') + '" data-a="dgUser" data-id="' + u.id + '">' + ava(u.id, 24) + '<span>' + esc(u.nickname) + ' · ID ' + esc(u.displayId || u.id) + '</span></button>').join('') + '</div></div>'
        + (sel ? '<div class="field"><label>' + L('装饰', 'Decoration') + '</label><select class="select" id="dgItem">' + s.mall.filter(m => m.deco).map(m => '<option value="' + m.id + '" ' + (g.item === m.id ? 'selected' : '') + '>' + esc(m.name.zh) + ' · ' + ({ frame: '头像框', bubble: '聊天气泡', chattail: '聊天尾灯', namecard: '个人名片' })[m.cat] + '</option>').join('') + '</select></div>'
          + '<div class="gr-form"><div class="field"><label>' + L('有效天数', 'Days') + '</label><input class="input sm" id="dgDays" inputmode="numeric" value="' + esc(g.days) + '"></div><div class="field"><label class="check"><input type="checkbox" id="dgPerm" ' + (g.perm ? 'checked' : '') + '> ' + L('永久有效', 'Permanent') + '</label></div><div class="field"><label>' + L('备注（玩家看得到）', 'Note (player sees it)') + '</label><input class="input" id="dgNote" maxlength="60"></div></div>'
          + '<button class="btn" data-a="dgGo">' + L('确认发放（不扣币币、不计 VIP）', 'Grant (free, not VIP spend)') + '</button>'
          + '<h4 class="mt16 mb8">' + esc(sel.nickname) + L(' 的装饰', "'s decorations") + '</h4>' + table('dginv', [[L('装饰', 'Item'), x => esc(T(x.it.name))], [L('分类', 'Cat'), x => x.it.cat], [L('来源', 'Source'), x => x.i.source || '—'], [L('佩戴', 'Worn'), x => x.i.equipped ? '✓' : ''], [L('到期', 'Expiry'), x => x.i.perm ? L('永久', 'Perm') : x.i.expiresAt ? ft(x.i.expiresAt) : L('旧规则（佩戴计时）', 'old rule')], [L('状态', 'Status'), x => C.isExpired(x.i) ? '<span class="tag gray">' + L('已过期', 'Expired') + '</span>' : '<span class="tag green">' + L('有效', 'Active') + '</span>']], inv, 10) : '<p class="small muted">' + L('先找到玩家', 'Find a player first') + '</p>') + '</div>';
    }
    const rows = s.gifts.filter(g => !g.retired);
    return head + note + (can('gift.add') ? `<button class="btn sm mb12" data-a="editGift" data-id="">${icon('plus')} ${L('新增礼物', 'Add gift')}</button>` : '') + table('gifts', [[L('素材', 'Art'), giftThumb], [L('名称', 'Name'), g => `<b>${esc(g.name.zh)}</b><div class="tiny muted">${esc(g.name.en)}</div>`], [L('分类', 'Category'), g => g.box ? `<span class="tag gold">${L('盲盒', 'Blind box')}</span>` : g.boxOnly ? `<span class="tag">${L('盲盒奖品', 'Box prize')}</span>` : GC()[g.cat] || esc(g.cat)], [L('价格 / 价值', 'Price / value'), g => num(g.price)], [L('特效 / 音效', 'FX / sound'), g => `${g.fx ? `<span class="tag">FX</span>` : ''} ${g.sound ? `<span class="tag">♪</span>` : ''}` || '—'], [L('飘屏', 'Broadcast'), g => g.box || g.boxOnly ? `<span class="tiny muted">${L('按盲盒规则', 'Box rules')}</span>` : `<span class="tiny">${bcText(g.broadcast)}</span>`], [L('上架', 'Listed'), g => g.box || g.boxOnly ? `<span class="tag gray">🔒 ${L('本轮锁定', 'Locked')}</span>` : can('gift.list') ? `<label class="switch"><input type="checkbox" ${g.listed ? 'checked' : ''} data-change="giftListed" data-id="${g.id}"><span></span></label>` : (g.listed ? L('已上架', 'Listed') : L('未上架', 'Unlisted'))], ['', g => !g.box && !g.boxOnly && can('gift.edit') ? `<button class="btn xs soft" data-a="editGift" data-id="${g.id}">${L('编辑', 'Edit')}</button>` : '']], rows, 12);
  };
  act.giftListed = el => { if (!guard(() => C.setGiftListed(me, el.dataset.id, el.checked))) el.checked = !el.checked; else toast(el.checked ? L('已上架', 'Listed') : L('已下架', 'Unlisted'), 'ok'); };
  act.dqCat = el => { ui.dq.cat = el.value; render(); };
  act.dqKw = el => { ui.dq.kw = el.value; const p = el.selectionStart; render(); const n = document.getElementById('dqKw'); if (n) { n.focus(); n.setSelectionRange(p, p); } };
  act.decoListed = el => { if (!guard(() => C.saveDecoItem(me, el.dataset.id, { listed: el.checked }))) el.checked = !el.checked; else toast(el.checked ? L('已上架', 'Listed') : L('已下架（已拥有的照常使用）', 'Unlisted (owners keep it)'), 'ok'); };
  act.decoEdit = el => { const m = S().mall.find(x => x.id === el.dataset.id); let img = null;
    const ov = modal({ title: L('编辑装饰', 'Edit decoration') + ' · ' + esc(m.name.zh), cls: 'wide', body: '<div class="a-form2"><div class="field"><label>中文名称</label><input class="input" id="de_zh" value="' + esc(m.name.zh) + '"></div><div class="field"><label>English name</label><input class="input" id="de_en" value="' + esc(m.name.en) + '"></div>'
      + '<div class="field"><label>中文描述</label><input class="input" id="de_dz" value="' + esc(m.desc.zh) + '"></div><div class="field"><label>English description</label><input class="input" id="de_de" value="' + esc(m.desc.en) + '"></div>'
      + '<div class="field"><label>' + L('7 天价格', '7-day price') + '</label><input class="input" id="de_7" inputmode="numeric" value="' + m.prices.d7 + '"></div><div class="field"><label>' + L('30 天价格', '30-day price') + '</label><input class="input" id="de_30" inputmode="numeric" value="' + m.prices.d30 + '"></div><div class="field"><label>' + L('永久价格', 'Permanent price') + '</label><input class="input" id="de_p" inputmode="numeric" value="' + m.prices.perm + '"></div>'
      + '<div class="field"><label>' + L('排序', 'Sort') + '</label><input class="input" id="de_s" inputmode="numeric" value="' + (m.sort || 0) + '"></div><div class="field"><label>' + L('替换素材（图片）', 'Replace art (image)') + '</label><input type="file" class="input" id="de_img" accept="image/png,image/webp"></div></div><p class="tiny muted">' + L('改价只影响之后的购买；历史订单保留当时的价格。', 'Price changes only affect new purchases.') + '</p>', foot: '<button class="btn" id="de_go">' + L('保存', 'Save') + '</button>' });
    ov.querySelector('#de_img').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { img = r.result; }; r.readAsDataURL(f); });
    ov.querySelector('#de_go').addEventListener('click', () => { const v = k => ov.querySelector(k).value.trim(); const art = img ? (m.cat === 'bubble' ? { short: img, preview: img } : { main: img, preview: img }) : null;
      if (guard(() => C.saveDecoItem(me, m.id, { zh: v('#de_zh'), en: v('#de_en'), descZh: v('#de_dz'), descEn: v('#de_de'), prices: { d7: v('#de_7'), d30: v('#de_30'), perm: v('#de_p') }, sort: v('#de_s'), art }))) { ov._close(); toast(L('已保存', 'Saved'), 'ok'); } }); };
  act.dgFind = el => { ui.dg.find = el.value; ui.dg.uid = null; const p = el.selectionStart; render(); const n = document.getElementById('dgFind'); if (n) { n.focus(); n.setSelectionRange(p, p); } };
  act.dgUser = el => { ui.dg.uid = el.dataset.id; render(); };
  act.dgGo = async () => { const g = ui.dg; const item = (document.getElementById('dgItem') || {}).value; const perm = (document.getElementById('dgPerm') || {}).checked; const days = ((document.getElementById('dgDays') || {}).value || '').trim(); const note = ((document.getElementById('dgNote') || {}).value || '').trim();
    if (!perm && !/^[1-9]\d*$/.test(days)) return toast(I.errMsg({ code: 'BAD_DURATION' }), 'err'); g.item = item; g.days = days; g.perm = perm; const it = S().mall.find(m => m.id === item);
    if (!(await confirmBox(L('发放「' + it.name.zh + '」' + (perm ? '（永久）' : '（' + days + ' 天）') + '给 ' + user(g.uid).nickname + '？', 'Grant "' + it.name.en + '" to ' + user(g.uid).nickname + '?')))) return;
    if (guard(() => C.adminGrantDeco(me, g.uid, item, perm ? null : +days, note, rid()))) { toast(L('已发放', 'Granted'), 'ok'); render(); } };
  act.mallListed = el => { if (!guard(() => C.setMallListed(me, el.dataset.id, el.checked))) el.checked = !el.checked; else toast(el.checked ? L('已上架', 'Listed') : L('已下架', 'Unlisted'), 'ok'); };
  act.editGift = el => {
    const g = S().gifts.find(x => x.id === el.dataset.id) || null; const b = (g && g.broadcast) || { mode: 'none', min: 0 };
    let img = null, fx, sound; // undefined = 不修改；null = 移除
    const up = (id, kind, label, cur, accept, perm) => can(perm) ? `<div class="field"><label>${label} <span class="tiny muted">≤ ${Math.round(LIMITS[kind] / 1024)}KB</span></label><input type="file" id="${id}" accept="${accept}" class="input">${cur ? `<div class="tiny muted mt4">${L('已有文件', 'Current file')} ✓ <button type="button" class="btn xs ghost" data-clear="${kind}">${L('移除', 'Remove')}</button></div>` : ''}</div>` : `<div class="field"><label>${label}</label><div class="tiny muted">${L('无上传权限', 'No upload permission')}</div></div>`;
    const ov = modal({ title: g ? L('编辑礼物', 'Edit gift') : L('新增礼物', 'Add gift'), cls: 'wide', body: `<div class="a-form2"><div class="field"><label>${L('名称（中文）', 'Name (zh)')}</label><input class="input" id="eg_zh" value="${esc(g ? g.name.zh : '')}" maxlength="16"></div><div class="field"><label>Name (EN)</label><input class="input" id="eg_en" value="${esc(g ? g.name.en : '')}" maxlength="24"></div><div class="field"><label>${L('价格（正整数币币）', 'Price (coins)')}</label><input class="input" id="eg_p" value="${g ? g.price : ''}" inputmode="numeric"></div><div class="field"><label>${L('分类', 'Category')}</label><select class="select" id="eg_c">${Object.entries(GC()).map(([k, v]) => `<option value="${k}" ${g && g.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
      <div class="row mb8"><span class="small muted">${L('预览', 'Preview')}</span><span id="eg_prev">${g ? giftThumb(g) : '—'}</span></div>
      ${up('eg_img', 'image', L('静态图片（必填，PNG/JPG/WebP/GIF/SVG）', 'Static image (required)'), g && String(g.art).startsWith('img:'), 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml', 'upload.image').replace(/<button[^>]*data-clear="image"[^>]*>.*?<\/button>/, '')}
      ${up('eg_fx', 'fx', L('动态特效（选填，GIF/APNG/WebP/WebM/MP4）', 'Animated effect (optional)'), g && g.fx, 'image/gif,image/png,image/webp,video/webm,video/mp4', 'upload.fx')}
      ${up('eg_snd', 'sound', L('音效（选填，MP3/OGG/WAV/M4A）', 'Sound (optional)'), g && g.sound, 'audio/*', 'upload.sound')}
      <div class="a-form2"><div class="field"><label>${L('飘屏条件', 'Broadcast condition')}</label><select class="select" id="eg_bm"><option value="none" ${b.mode === 'none' ? 'selected' : ''}>${L('不飘屏', 'None')}</option><option value="all" ${b.mode === 'all' ? 'selected' : ''}>${L('每次赠送都飘屏', 'Every send')}</option><option value="min" ${b.mode === 'min' ? 'selected' : ''}>${L('单次赠送价值 ≥ X 币币', 'Per-send value ≥ X coins')}</option></select></div><div class="field"><label>X（${L('币币', 'coins')}）</label><input class="input" id="eg_bx" value="${b.min || ''}" inputmode="numeric"></div></div>
      <p class="tiny muted">${L('新礼物保存后默认「未上架」，确认无误后再上架。', 'New gifts start unlisted; list them when ready.')}</p>`, foot: `<button class="btn" id="eg_s">${L('保存', 'Save')}</button>` });
    const pick = (id, kind, set) => { const i = ov.querySelector('#' + id); i && i.addEventListener('change', () => readFile(i, kind).then(v => { set(v); if (kind === 'image' && v) ov.querySelector('#eg_prev').innerHTML = `<img src="${v.src}" style="width:48px;height:48px;object-fit:contain">`; }).catch(e => { i.value = ''; toast(I.errMsg(e), 'err'); })); };
    pick('eg_img', 'image', v => { img = v; }); pick('eg_fx', 'fx', v => { fx = v ? { src: v.src, type: v.type } : undefined; }); pick('eg_snd', 'sound', v => { sound = v ? v.src : undefined; });
    ov.querySelectorAll('[data-clear]').forEach(x => x.addEventListener('click', () => { if (x.dataset.clear === 'fx') fx = null; else sound = null; x.parentNode.textContent = L('保存后移除', 'Removed on save'); }));
    ov.querySelector('#eg_s').addEventListener('click', () => {
      const v = k => ov.querySelector(k).value.trim(); const bm = v('#eg_bm');
      if (bm === 'min' && !(parseInt(v('#eg_bx'), 10) > 0)) return toast(I.errMsg({ code: 'NOT_INTEGER' }), 'err');
      const data = { id: g ? g.id : undefined, zh: v('#eg_zh'), en: v('#eg_en'), price: /^\d+$/.test(v('#eg_p')) ? +v('#eg_p') : NaN, cat: v('#eg_c'), broadcast: { mode: bm, min: bm === 'min' ? parseInt(v('#eg_bx'), 10) : 0 } };
      if (img) data.art = 'img:' + img.src; if (fx !== undefined) data.fx = fx; if (sound !== undefined) data.sound = sound;
      if (guard(() => C.saveGift(me, data))) { ov._close(); toast(g ? L('已保存', 'Saved') : L('已新增（未上架）', 'Added (unlisted)'), 'ok'); }
    });
  };
  act.editMall = el => {
    const m = S().mall.find(x => x.id === el.dataset.id) || null; let img = null;
    const ov = modal({ title: m ? L('编辑商品', 'Edit item') : L('新增商品', 'Add item'), cls: 'wide', body: `<div class="a-form2"><div class="field"><label>${L('名称（中文）', 'Name (zh)')}</label><input class="input" id="em_zh" value="${esc(m ? m.name.zh : '')}"></div><div class="field"><label>Name (EN)</label><input class="input" id="em_en" value="${esc(m ? m.name.en : '')}"></div><div class="field"><label>${L('分类', 'Category')}</label><select class="select" id="em_cat">${Object.entries(MC()).map(([k, v]) => `<option value="${k}" ${m && m.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div class="field"><label>${L('主色', 'Colour')}</label><input class="input" id="em_c" type="color" value="${m ? m.color : '#C9A24B'}"></div><div class="field"><label>${L('7 天价格', '7-day price')}</label><input class="input" id="em_d7" value="${m && m.prices.d7 || ''}" placeholder="${L('留空 = 不售', 'blank = n/a')}"></div><div class="field"><label>${L('30 天价格', '30-day price')}</label><input class="input" id="em_d30" value="${m && m.prices.d30 || ''}"></div><div class="field"><label>${L('永久价格', 'Permanent price')}</label><input class="input" id="em_perm" value="${m && m.prices.perm || ''}"></div></div>
      ${can('upload.image') ? `<div class="field"><label>${L('商品图片', 'Item image')} ${m ? '' : L('（必填）', '(required)')} <span class="tiny muted">≤ 400KB</span></label><input type="file" class="input" id="em_img" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"></div>` : `<p class="tiny muted">${L('无图片上传权限', 'No image upload permission')}</p>`}
      <label class="check"><input type="checkbox" id="em_l" ${m && m.listed ? 'checked' : ''}> ${L('上架', 'Listed')}</label>`, foot: `<button class="btn" id="em_s">${L('保存', 'Save')}</button>` });
    const fi = ov.querySelector('#em_img'); fi && fi.addEventListener('change', () => readFile(fi, 'image').then(v => { img = v; }).catch(e => { fi.value = ''; toast(I.errMsg(e), 'err'); }));
    ov.querySelector('#em_s').addEventListener('click', () => {
      const v = k => ov.querySelector(k).value.trim(); const prices = {}; ['d7', 'd30', 'perm'].forEach(d => { if (v('#em_' + d)) prices[d] = /^\d+$/.test(v('#em_' + d)) ? +v('#em_' + d) : NaN; });
      const data = { id: m ? m.id : undefined, zh: v('#em_zh'), en: v('#em_en'), cat: v('#em_cat'), color: v('#em_c'), prices, listed: ov.querySelector('#em_l').checked }; if (img) data.img = img.src;
      if (guard(() => C.saveMallItem(me, data))) { ov._close(); toast(L('已保存', 'Saved'), 'ok'); }
    });
  };

  /* ---------- 06 活动与兑换码：多奖励组合 ---------- */
  const RT = () => C.REWARD_TYPES;
  const rtName = t => { const x = RT().find(y => y[0] === t); return x ? L(x[1], x[2]) : t; };
  function itemOptions(type) {
    const s = S();
    if (type === 'gift') return s.gifts.filter(g => !g.box && !g.boxOnly && !g.retired).map(g => [g.id, T(g.name) + ' · ' + num(g.price)]);
    if (type === 'box') return s.gifts.filter(g => g.box && !g.retired).map(g => [g.id, T(g.name) + ' · ' + num(g.price)]);
    if (['frame', 'vehicle', 'bubble'].includes(type)) return s.mall.filter(m => m.cat === type && !m.retired).map(m => [m.id, T(m.name)]);
    if (type === 'badge') return s.badges.map(b => [b.id, T(b.name)]);
    return null;
  }
  const itemName = rw => { const o = itemOptions(rw.type); const f = o && o.find(x => x[0] === rw.itemId); if (f) return f[1].split(' · ')[0]; const g = S().gifts.find(x => x.id === rw.itemId) || S().mall.find(x => x.id === rw.itemId) || S().badges.find(x => x.id === rw.itemId); return g ? T(g.name) : (rw.itemId || ''); };
  function rwLabel(rw) {
    if (rw.type === 'coin') return `${num(rw.amount)} ${L('币币', 'coins')}`;
    if (rw.type === 'rm') return `${rm(rw.amount)} ${L('克拉金', 'Carat Gold')}`;
    if (rw.type === 'gift' || rw.type === 'box') return `${rtName(rw.type)}「${esc(itemName(rw))}」×${num(rw.amount)}`;
    if (['frame', 'vehicle', 'bubble'].includes(rw.type)) return `${rtName(rw.type)}「${esc(itemName(rw))}」${+rw.days ? rw.days + L(' 天', ' days') : L('永久', 'permanent')}`;
    if (rw.type === 'badge') return `${L('徽章', 'Badge')}「${esc(itemName(rw))}」`;
    return rtName(rw.type);
  }
  const rwDest = t => ({ coin: L('→ 币币钱包', '→ coin wallet'), rm: L('→ 克拉金钱包', '→ RM wallet'), gift: L('→ 背包（不计收礼流水）', '→ backpack (not gift income)'), box: L('→ 背包', '→ backpack'), frame: L('→ 我的装扮', '→ assets'), vehicle: L('→ 我的装扮', '→ assets'), bubble: L('→ 我的装扮', '→ assets'), badge: L('→ 徽章', '→ badges') })[t] || '';
  const codeState = c => !c.active ? 'disabled' : c.expiresAt && C.now() > c.expiresAt ? 'expired' : c.claims.length >= c.maxClaims ? 'full' : 'active';
  const blankCode = () => ({ code: '', rewards: [{ type: 'coin', itemId: '', amount: 100, days: 0, q: '' }], max: 10, days: 7, exclusive: '', reason: '' });
  VIEWS.events = () => {
    const s = S();
    const list = [['codes', '兑换码', 'Redeem codes'], ['new', '创建兑换码', 'Create code', 0, can('code.create')], ['acts', '活动', 'Activities', 0, sup()]];
    const t = sub('events', list); const head = tabs('events', list);
    if (t === 'new') return head + codeBuilder();
    if (t === 'acts') return head + table('acts', [[L('活动', 'Activity'), a => `<b>${esc(T(a.title))}</b><div class="tiny muted">${esc(T(a.desc))}</div>`], [L('类型', 'Type'), a => a.kind === 'firstPack' ? L('首充配套', 'First packs') : L('充值活动', 'Top-up event') + ' ' + pend()], [L('启用', 'Active'), a => can('econ.rules') ? `<label class="switch"><input type="checkbox" ${a.active ? 'checked' : ''} data-change="toggleAct" data-id="${a.id}"><span></span></label>` : (a.active ? L('启用', 'On') : L('停用', 'Off'))]], s.activities)
      + `<div class="card mt12"><b>${L('首充配套（已确认规则）', 'First packs (confirmed)')}</b><div class="tbl-wrap mt8"><table class="tbl"><thead><tr><th>ID</th><th>${L('金额', 'Price')}</th><th>${L('币币', 'Coins')}</th><th>${L('赠币', 'Bonus')}</th><th>${L('返现', 'Cashback')}</th><th>${L('礼物', 'Gift')}</th><th>${L('已购人数', 'Buyers')}</th></tr></thead><tbody>${s.config.firstPacks.map(p => { const g = s.gifts.find(x => x.id === p.giftId); return `<tr><td>${p.id}</td><td>${rm(p.rmCents)}</td><td>${num(p.coins)}</td><td>${num(p.bonus)}</td><td>${rm(p.cashbackCents)}</td><td>${g ? esc(T(g.name)) : '—'} ${g && g.retired ? `<span class="tag gray">${L('礼物已清理', 'Gift retired')}</span>` : ''} ${pend()}</td><td>${Object.values(s.users).filter(u => u.packsUsed.includes(p.id)).length}</td></tr>`; }).join('')}</tbody></table></div></div>`;
    return head + table('codes', [[L('兑换码', 'Code'), c => `<b class="mono" style="font-size:13px">${esc(c.code)}</b>${c.reason ? `<div class="tiny muted">${esc(c.reason)}</div>` : ''}`], [L('奖励', 'Rewards'), c => `<div class="small">${C.normRewards(c).map(rwLabel).join('<br>')}</div>`], [L('进度', 'Progress'), c => `${c.claims.length}/${c.maxClaims}<div class="progress" style="width:80px"><i style="width:${Math.min(100, c.claims.length / c.maxClaims * 100)}%"></i></div>`], [L('范围', 'Scope'), c => c.exclusive.length ? L(`指定 ${c.exclusive.length} 人`, `${c.exclusive.length} users`) : L('全平台', 'Everyone')], [L('有效期', 'Valid until'), c => c.expiresAt ? `<span class="tiny">${ft(c.expiresAt)}</span>` : L('永久', 'Permanent')], [L('状态', 'Status'), c => status(codeState(c))], ['', c => `<div class="row wrap"><button class="btn xs soft" data-a="codeView" data-id="${esc(c.code)}">${L('详情', 'Detail')}</button>${c.active && can('code.disable') ? `<button class="btn xs ghost" data-a="codeActive" data-id="${esc(c.code)}" data-on="0">${L('提前停用', 'Disable')}</button>` : ''}${!c.active && can('code.manage') ? `<button class="btn xs ghost" data-a="codeActive" data-id="${esc(c.code)}" data-on="1">${L('重新启用', 'Enable')}</button>` : ''}${can('code.create') ? `<button class="btn xs ghost" data-a="codeCopy" data-id="${esc(c.code)}">${L('复制配置', 'Copy')}</button>` : ''}</div>`]], s.redeemCodes.slice().reverse());
  };
  function codeBuilder() {
    const c = ui.code = ui.code || blankCode();
    const row = (rw, i) => { const opts = itemOptions(rw.type); const q = (rw.q || '').toLowerCase(); const fo = opts ? opts.filter(o => !q || o[1].toLowerCase().includes(q) || o[0] === rw.itemId) : null;
      return `<div class="rw-row"><select class="select sm" id="rwt_${i}" data-change="rwType" data-i="${i}">${RT().map(([k, zh, en, ok]) => `<option value="${k}" ${rw.type === k ? 'selected' : ''} ${ok ? '' : 'disabled'}>${L(zh, en)}${ok ? '' : L('（未开放）', ' (not open)')}</option>`).join('')}</select>
        ${opts ? `<div class="rw-item"><input class="input sm" id="rwq_${i}" placeholder="${L('搜索物品', 'Search item')}" value="${esc(rw.q || '')}" data-input="rwQ" data-i="${i}"><select class="select sm" id="rwi_${i}" data-change="rwItem" data-i="${i}"><option value="">${fo.length ? L('请选择', 'Select…') : L('暂无可选物品', 'No items available')}</option>${fo.map(o => `<option value="${o[0]}" ${rw.itemId === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>` : '<div class="rw-item"></div>'}
        ${['coin', 'rm', 'gift', 'box'].includes(rw.type) ? `<label class="rw-n"><span class="tiny muted">${rw.type === 'rm' ? 'RM' : L('数量', 'Qty')}</span><input class="input sm" id="rwa_${i}" value="${rw.type === 'rm' ? (rw.amount / 100).toFixed(2) : rw.amount}" data-input="rwAmt" data-i="${i}" inputmode="decimal"></label>` : ''}
        ${['frame', 'vehicle', 'bubble'].includes(rw.type) ? `<label class="rw-n"><span class="tiny muted">${L('天数（0=永久）', 'Days (0=perm)')}</span><input class="input sm" id="rwd_${i}" value="${rw.days}" data-input="rwDays" data-i="${i}" inputmode="numeric"></label>` : ''}
        <span class="tiny muted rw-dest">${rwDest(rw.type)}</span><button class="icon-btn" data-a="rwDel" data-i="${i}" title="${L('删除', 'Delete')}">${icon('x')}</button></div>`; };
    return `<section class="card"><div class="a-form2"><div class="field"><label>${L('兑换码（留空自动生成）', 'Code (blank = auto)')}</label><input class="input" id="cb_code" value="${esc(c.code)}" style="text-transform:uppercase" data-input="cbF" data-f="code" maxlength="24"></div>
      <div class="field"><label>${L('领取上限（人）', 'Claim limit (users)')}</label><input class="input" id="cb_max" value="${c.max}" data-input="cbF" data-f="max" inputmode="numeric"></div>
      <div class="field"><label>${L('有效期（天，0 = 永久）', 'Validity (days, 0 = permanent)')}</label><input class="input" id="cb_days" value="${c.days}" data-input="cbF" data-f="days" inputmode="numeric"></div>
      <div class="field"><label>${L('原因（选填）', 'Reason (optional)')}</label><input class="input" id="cb_reason" value="${esc(c.reason)}" data-input="cbF" data-f="reason"></div></div>
      <div class="field"><label>${L('指定用户（选填，用户名或 ID，逗号分隔；留空 = 全平台）', 'Specific users (optional; username/ID, comma; blank = everyone)')}</label><input class="input" id="cb_ex" value="${esc(c.exclusive)}" data-input="cbF" data-f="exclusive"></div>
      <h4 class="mb8">${L('奖励组合', 'Rewards')}</h4><div class="rw-list">${c.rewards.map(row).join('')}</div>
      <div class="row mt8"><select class="select sm" id="cb_addt">${RT().map(([k, zh, en, ok]) => `<option value="${k}" ${ok ? '' : 'disabled'}>${L(zh, en)}${ok ? '' : L('（未开放）', ' (not open)')}</option>`).join('')}</select><button class="btn sm soft" data-a="rwAdd">＋ ${L('添加奖励', 'Add reward')}</button></div>
      <div id="cb_prev" class="mt16">${codePreview()}</div>
      <div class="row end mt16"><button class="btn ghost" data-a="cbReset">${L('清空', 'Reset')}</button><button class="btn" data-a="cbCreate">${L('创建兑换码', 'Create code')}</button></div>
      <p class="tiny muted">${L('每个账号每个兑换码限领一次。领取时全部奖励校验通过才一次性发放，不会部分到账、重复领取或超量领取。VIP 与房间背景奖励模块未完成，暂不可选。', 'One claim per account per code. All rewards are validated and granted together — no partial, duplicate or over-limit claims. VIP and room-background rewards are not finished and cannot be selected.')}</p></section>`;
  }
  const exIds = () => (ui.code.exclusive || '').split(/[,，\s]+/).filter(Boolean).map(x => C.findUser(x));
  function codePreview() {
    const c = ui.code; const max = /^\d+$/.test(String(c.max)) ? +c.max : 0; const ex = exIds(); const bad = ex.filter(x => !x).length;
    const bud = C.codeBudget(c.rewards, max);
    const budLines = Object.keys(bud).map(k => { const [type, itemId] = k.split(':'); const rw = { type, itemId, amount: bud[k], days: 0 }; const v = bud[k]; return type === 'coin' ? `${num(v)} ${L('币币', 'coins')}` : type === 'rm' ? `${rm(v)} ${L('克拉金', 'Carat Gold')}` : `${rtName(type)}「${esc(itemName(rw))}」×${num(v)}`; });
    return `<div class="a-grid2"><div class="card-2 pad"><b class="small">${L('奖励预览（每人）', 'Reward preview (per user)')}</b><div class="small mt8">${c.rewards.map(r => (r.type !== 'coin' && r.type !== 'rm' && r.type !== 'badge' || r.type === 'badge') && itemOptions(r.type) && !r.itemId ? `<span style="color:var(--red)">${rtName(r.type)} · ${L('未选择物品', 'no item selected')}</span>` : rwLabel(r) + ` <span class="tiny muted">${rwDest(r.type)}</span>`).join('<br>') || '—'}</div></div>
      <div class="card-2 pad"><b class="small">${L('预算预览（奖励 × 领取上限 ', 'Budget preview (reward × limit ')}${num(max)}）</b><div class="small mt8">${budLines.join('<br>') || '—'}</div><div class="tiny muted mt8">${ex.length ? L(`指定用户 ${ex.length - bad} 人`, `${ex.length - bad} specific users`) + (bad ? ` · <span style="color:var(--red)">${L(`${bad} 个未找到`, `${bad} not found`)}</span>` : '') : L('全平台可领', 'Open to everyone')} · ${+c.days ? L(`${c.days} 天后过期`, `expires in ${c.days} days`) : L('永久有效', 'never expires')}</div></div></div>`;
  }
  const refreshPrev = () => { const el = document.getElementById('cb_prev'); if (el) el.innerHTML = codePreview(); };
  act.cbF = el => { ui.code[el.dataset.f] = el.value; refreshPrev(); };
  act.rwType = el => { const rw = ui.code.rewards[+el.dataset.i]; rw.type = el.value; rw.itemId = ''; rw.q = ''; rw.amount = el.value === 'rm' ? 100 : el.value === 'coin' ? 100 : 1; rw.days = 0; render(); };
  act.rwItem = el => { ui.code.rewards[+el.dataset.i].itemId = el.value; refreshPrev(); };
  act.rwQ = el => { ui.code.rewards[+el.dataset.i].q = el.value; render(); };
  act.rwAmt = el => { const rw = ui.code.rewards[+el.dataset.i]; const v = el.value.trim(); rw.amount = rw.type === 'rm' ? (/^\d+(\.\d{1,2})?$/.test(v) ? Math.round(parseFloat(v) * 100) : NaN) : (/^\d+$/.test(v) ? +v : NaN); refreshPrev(); };
  act.rwDays = el => { const v = el.value.trim(); ui.code.rewards[+el.dataset.i].days = /^\d+$/.test(v) ? +v : NaN; refreshPrev(); };
  act.rwDel = el => { ui.code.rewards.splice(+el.dataset.i, 1); render(); };
  act.rwAdd = () => { const t = document.getElementById('cb_addt').value; ui.code.rewards.push({ type: t, itemId: '', amount: t === 'coin' || t === 'rm' ? 100 : 1, days: 0, q: '' }); render(); };
  act.cbReset = () => { ui.code = blankCode(); render(); };
  act.cbCreate = () => {
    const c = ui.code; const ex = exIds(); if (ex.some(x => !x)) return toast(L('有指定用户未找到', 'Some specific users were not found'), 'err');
    const code = guard(() => C.createCode(me, { code: c.code.trim() || undefined, rewards: c.rewards.map(r => ({ type: r.type, itemId: r.itemId || null, amount: r.type === 'badge' || ['frame', 'vehicle', 'bubble'].includes(r.type) ? 1 : r.amount, days: r.days })), maxClaims: /^\d+$/.test(String(c.max)) ? +c.max : NaN, days: /^\d+$/.test(String(c.days)) ? +c.days : NaN, exclusive: ex.map(u => u.id), reason: c.reason }));
    if (code) { ui.code = null; ui.sub.events = 'codes'; toast(L('已创建 ', 'Created ') + code, 'ok'); render(); }
  };
  act.codeCopy = el => { const c = S().redeemCodes.find(x => x.code === el.dataset.id); ui.code = { code: '', rewards: C.normRewards(c).map(r => ({ type: r.type, itemId: r.itemId || '', amount: r.amount, days: r.days || 0, q: '' })), max: c.maxClaims, days: c.expiresAt ? Math.max(1, Math.round((c.expiresAt - c.createdAt) / C.DAY)) : 0, exclusive: c.exclusive.map(id => user(id) ? user(id).username : id).join(','), reason: c.reason || '' }; ui.sub.events = 'new'; render(); toast(L('已复制配置，请设置新兑换码', 'Configuration copied; set a new code'), 'ok'); };
  act.codeActive = async el => { const on = el.dataset.on === '1'; const r = await confirmBox(on ? L('重新启用兑换码', 'Enable code') : L('提前停用兑换码', 'Disable code early'), `<b class="mono">${esc(el.dataset.id)}</b>`, { danger: !on }); if (!r) return; if (guard(() => C.setCodeActive(me, el.dataset.id, on))) toast(L('已更新', 'Updated'), 'ok'); };
  act.codeView = el => {
    const c = S().redeemCodes.find(x => x.code === el.dataset.id); const rw = C.normRewards(c); const bud = C.codeBudget(rw, c.maxClaims);
    modal({ title: L('兑换码详情 · ', 'Code · ') + esc(c.code), cls: 'wide', body: `<dl class="kv"><dt>${L('状态', 'Status')}</dt><dd>${status(codeState(c))}</dd><dt>${L('进度', 'Progress')}</dt><dd>${c.claims.length}/${c.maxClaims}</dd><dt>${L('有效期', 'Valid until')}</dt><dd>${c.expiresAt ? ft(c.expiresAt) : L('永久', 'Permanent')}</dd><dt>${L('范围', 'Scope')}</dt><dd>${c.exclusive.length ? c.exclusive.map(id => esc(uname(id))).join('、') : L('全平台', 'Everyone')}</dd><dt>${L('创建', 'Created')}</dt><dd>${esc(uname(c.createdBy))} · ${ft(c.createdAt)}</dd><dt>${L('原因', 'Reason')}</dt><dd>${esc(c.reason || '—')}</dd></dl>
      <h4 class="mt12 mb8">${L('奖励（每人）', 'Rewards (per user)')}</h4><div class="small">${rw.map(r => rwLabel(r) + ` <span class="tiny muted">${rwDest(r.type)}</span>`).join('<br>')}</div>
      <h4 class="mt12 mb8">${L('预算（× 上限）', 'Budget (× limit)')}</h4><div class="small">${Object.keys(bud).map(k => { const [type, itemId] = k.split(':'); return type === 'coin' ? `${num(bud[k])} ${L('币币', 'coins')}` : type === 'rm' ? rm(bud[k]) : `${rtName(type)}「${esc(itemName({ type, itemId }))}」×${num(bud[k])}`; }).join('<br>')}</div>
      <h4 class="mt12 mb8">${L('领取名单', 'Claims')} (${c.claims.length})</h4><div class="list">${c.claims.slice().reverse().map(x => `<div class="li">${plainUser(x.userId)}<span class="grow small">${(x.rewards || rw).map(rwLabel).join('、')}</span><span class="tiny">${ft(x.at)}</span></div>`).join('') || `<div class="empty small">${L('暂无领取', 'No claims')}</div>`}</div>` });
  };
  act.toggleAct = el => { if (!guard(() => C.adminTx(me, 'econ.rules', s => { const a = s.activities.find(x => x.id === el.dataset.id); a.active = el.checked; C.alog(me, 'events', 'toggle_activity', a.id, 'ok', { after: { active: a.active } }); }))) el.checked = !el.checked; };

  /* ---------- 经济与规则（Super Admin） ---------- */
  VIEWS.config = () => {
    const c = S().config; const f = (id, label, val) => `<div class="field"><label>${label} ${pend()}</label><input class="input sm" id="${id}" value="${esc(val)}"></div>`;
    const sw = (id, label, val) => `<div class="li"><span class="grow small">${label} ${pend()}</span><label class="switch"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}><span></span></label></div>`;
    return `<div class="notice-bar mb12">${icon('info')}<span>${L('仅 Super Admin。已确认的规则（汇率、提现汇率、70/30 分成、首充）只读展示；标为「待确认」的为可配置示例，保存后写入操作日志。', 'Super Admin only. Confirmed rules (rates, 70/30 split, first packs) are read-only; items marked Pending are configurable samples and saving is logged.')}</span></div>
      <div class="a-grid2">
        <section class="card"><h3>${L('钱包与交易', 'Wallet & transactions')}</h3><dl class="kv"><dt>${L('充值汇率', 'Top-up rate')}</dt><dd>RM1 = ${c.coinsPerRm} ${L('币币', 'coins')} <span class="tag">${L('已确认', 'Confirmed')}</span></dd><dt>${L('内部提现汇率', 'Withdraw rate')}</dt><dd>${c.withdrawCoinsPerRm} ${L('币币', 'coins')} = RM1 <span class="tag">${L('已确认', 'Confirmed')}</span></dd><dt>${L('礼物分成', 'Gift split')}</dt><dd>${c.giftReceiverPct}% / ${c.giftPlatformPct}% <span class="tag">${L('已确认', 'Confirmed')}</span></dd><dt>${L('新用户', 'New user')}</dt><dd>${rm(c.newUserRmCents)} / ${c.newUserCoins}${sup() ? ` <span class="row" style="gap:6px;display:inline-flex;margin-left:8px"><input class="input sm" id="nu_rm" inputmode="decimal" style="width:110px" placeholder="RM" value="${(c.newUserRmCents / 100).toFixed(2)}"><button class="btn xs" data-a="nuRmSave">${L('修改初始克拉金', 'Set starting RM')}</button></span>` : ''}</dd></dl>
          ${f('cf_wstep', L('提现步长（币币）', 'Withdraw step'), c.withdrawStep)}${f('cf_minrc', L('自定义充值最低（分）', 'Min custom top-up (cents)'), c.customRechargeMinCents)}${f('cf_budget', L('奖励预算 = 平台 30% 收入 × %', 'Reward budget % of platform income'), c.rewardBudgetPct)}
          <div class="list">${sw('cf_reg', L('开放自助注册', 'Open self sign-up'), c.registrationOpen)}</div></section>
        <section class="card"><h3>${L('收藏等级门槛', 'Collection level thresholds')}</h3><p class="tiny muted">${L('Lv.1–Lv.5 需要收藏的不同礼物种类数（由小到大）。修改不会清除任何用户的收藏记录。', 'Distinct gift types for Lv.1–5. Changing this never clears anyone’s records.')}</p>
          <div class="row wrap">${((c.collection || {}).thresholds || [20, 40, 80, 160, 320]).map((v, i) => `<label class="small">Lv.${i + 1} <input class="input sm" style="width:80px" id="cf_cl${i}" type="number" min="1" value="${v}"></label>`).join('')}</div>
          <button class="btn sm mt8" data-a="saveCollTh">${L('保存收藏门槛', 'Save thresholds')}</button></section>
        <section class="card"><h3>${L('等级与 VIP', 'Level & VIP')}</h3>${f('cf_lb', L('等级曲线 base（累计 = base × n^exp）', 'Level base'), c.level.base)}${f('cf_le', 'exp', c.level.exp)}
          ${f('cf_vp', L('VIP 周期（天）', 'VIP period (days)'), c.vip.periodDays)}${f('cf_vt', L('VIP1/2/3 门槛（逗号分隔）', 'VIP1/2/3 thresholds'), c.vip.tiers.map(t => t.threshold).join(','))}
          <div class="list">${sw('cf_vhr', L('隐身同时隐藏所在房间', 'Invisible also hides room'), c.vipHideRoom)}${sw('cf_vhv', L('隐身访问不留访客记录', 'Invisible leaves no visit'), c.vipHideVisit)}</div></section>
        <section class="card"><h3>${L('公会', 'Guild')}</h3>${f('cf_gd', L('退出暂缓天数', 'Exit defer days'), c.guild.exitDeferDays)}${f('cf_gp', L('结算周期（天）', 'Period (days)'), c.guild.periodDays)}${f('cf_gt', L('奖励档位：流水:会长%:成员%（分号分隔）', 'Tiers flow:leader%:member% (;)'), c.guild.rewardTiers.map(t => `${t.flow}:${t.leaderPct}:${t.memberPct}`).join(';'))}
          <div class="field"><label>${L('流水口径', 'Flow basis')} ${pend()}</label><select class="select sm" id="cf_gb"><option value="received" ${c.guild.flowBasis === 'received' ? 'selected' : ''}>${L('成员收礼原价', 'Gifts received (face)')}</option><option value="sent" ${c.guild.flowBasis === 'sent' ? 'selected' : ''}>${L('成员送礼原价', 'Gifts sent (face)')}</option></select></div>
          <div class="list">${sw('cf_gauto', L('暂缓到期自动批准退出', 'Auto-approve after deferral'), c.guild.exitAutoApprove)}</div></section>
        <section class="card"><h3>${L('商城 · 勋章 · 任务', 'Mall · medals · tasks')}</h3>
          <div class="field"><label>${L('重复购买', 'Repeat purchase')} ${pend()}</label><select class="select sm" id="cf_mr"><option value="stack" ${c.mallRepeat === 'stack' ? 'selected' : ''}>${L('累积时长', 'Stack duration')}</option><option value="separate" ${c.mallRepeat === 'separate' ? 'selected' : ''}>${L('独立一件', 'Separate item')}</option></select></div>
          ${f('cf_fm', L('粉丝勋章每级经验', 'Fan medal exp / level'), c.fanMedal.expPerLevel)}
          <h4 class="mb8">${L('公会任务奖励（币币）', 'Guild task rewards')} ${pend()}</h4>${S().guildTasks.map(t => `<div class="row mb8"><span class="grow small">${esc(T(t.name))}</span><input class="input sm" style="width:90px" id="tk_${t.id}" value="${t.reward}"></div>`).join('')}
          <p class="tiny muted">${L('盲盒概率、礼物价格、VIP 1–5、排行榜奖励等本轮不处理，此处不提供修改。', 'Blind-box odds, gift prices, VIP 1–5 and ranking rewards are out of scope this round and not editable here.')}</p></section>
      </div><div class="row end mt16"><button class="btn" data-a="saveConfig">${L('保存配置', 'Save configuration')}</button></div>`;
  };
  act.saveCollTh = () => { const t = [0, 1, 2, 3, 4].map(i => +document.getElementById('cf_cl' + i).value); if (guard(() => C.setCollThresholds(me, t))) toast(L('收藏门槛已保存', 'Saved'), 'ok'); };
  act.saveConfig = async () => {
    const v = id => document.getElementById(id).value.trim(), ck = id => document.getElementById(id).checked, n = id => Number(v(id));
    const tiers = v('cf_vt').split(',').map(Number); const gt = v('cf_gt').split(';').map(x => x.split(':').map(Number));
    if ([n('cf_wstep'), n('cf_minrc'), n('cf_lb'), n('cf_vp'), n('cf_gd'), n('cf_gp'), n('cf_fm')].some(x => !(x > 0) || !Number.isInteger(x)) || tiers.length !== 3 || tiers.some(x => !(x > 0)) || gt.some(t => t.length !== 3 || t.some(x => !(x >= 0)))) return toast(L('请检查数值格式（正整数）', 'Check number formats'), 'err');
    if (n('cf_wstep') % S().config.withdrawCoinsPerRm) return toast(I.errMsg({ code: 'WITHDRAW_STEP' }), 'err');
    const r = await confirmBox(L('保存规则配置', 'Save configuration'), L('配置将立即生效于用户端。', 'Changes take effect immediately.'), { note: 'optional' }); if (!r) return;
    if (guard(() => C.adminTx(me, 'econ.rules', s => { const c = s.config; const before = C.clone(c); c.withdrawStep = n('cf_wstep'); c.customRechargeMinCents = n('cf_minrc'); c.rewardBudgetPct = Math.min(100, n('cf_budget')); c.registrationOpen = ck('cf_reg');
      c.level.base = n('cf_lb'); c.level.exp = n('cf_le') || 2; c.vip.periodDays = n('cf_vp'); c.vip.tiers = tiers.map((t, i) => ({ lv: i + 1, threshold: t })); c.vipHideRoom = ck('cf_vhr'); c.vipHideVisit = ck('cf_vhv');
      c.guild.exitDeferDays = n('cf_gd'); c.guild.periodDays = n('cf_gp'); c.guild.rewardTiers = gt.map(([flow, leaderPct, memberPct]) => ({ flow, leaderPct, memberPct })).sort((a, b) => a.flow - b.flow); c.guild.flowBasis = v('cf_gb'); c.guild.exitAutoApprove = ck('cf_gauto');
      c.mallRepeat = v('cf_mr'); c.fanMedal.expPerLevel = n('cf_fm');
      s.guildTasks.forEach(t => { const x = parseInt(v('tk_' + t.id), 10); if (x > 0) t.reward = x; });
      C.alog(me, 'config', 'save_config', 'config', 'ok', { note: r.note, before: { withdrawStep: before.withdrawStep, vip: before.vip.tiers.map(t => t.threshold) }, after: { withdrawStep: c.withdrawStep, vip: c.vip.tiers.map(t => t.threshold) } }); }))) toast(L('配置已保存', 'Configuration saved'), 'ok');
  };

  /* ---------- 07 隐私日志（仅 Super Admin、只读、自动审计、无原因弹窗） ---------- */
  function plog(cat, target) { if (me && C.isSuper(me)) guard(() => C.privacyLog(me, cat, target)); }
  const PRIV = [['views', '动态浏览记录', 'Moment views'], ['visits', '主页访问记录', 'Profile visits'], ['chat', '聊天记录审查', 'Chat audit']];
  VIEWS.privacy = () => {
    const s = S(); const t = sub('privacy', PRIV);
    const head = `<div class="notice-bar mb12">${icon('eye')}<span>${L('仅 Super Admin 可见，不可通过自定义权限分配。只读：不能编辑、不能冒充用户。每次查询自动记录（管理员、时间、查询对象、类别）。玩家删除的记录对 Super Admin 仍可见。保存期限待确认。', 'Super Admin only; cannot be granted via custom permissions. Read-only: no editing, no impersonation. Every query is logged (admin, time, target, category). Records deleted by players remain visible to Super Admin. Retention period pending.')} ${pend('保存期限', 'Retention')}</span></div>` + tabs('privacy', PRIV);
    const pq = (ui.q.pq || '').trim(); const pu = pq ? findUsers(pq).map(u => u.id) : null;
    const filt = `<div class="filters"><div class="a-search sm">${icon('search')}<input id="pq" placeholder="${L('按用户筛选：昵称 / 用户名 / ID（回车）', 'Filter by user: nickname / username / ID (Enter)')}" value="${esc(ui.q.pq || '')}" data-enter="pq"></div>${pq ? `<button class="btn xs ghost" data-a="pqClear">${L('清除', 'Clear')}</button>` : ''}</div>`;
    if (t === 'views') { const rows = s.momentViews.filter(v => { const m = s.moments.find(x => x.id === v.momentId); return !pu || pu.includes(v.viewer) || (m && pu.includes(m.author)); }).slice().reverse();
      return head + filt + table('mviews', [[L('浏览者', 'Viewer'), v => plainUser(v.viewer)], [L('作者', 'Author'), v => { const m = s.moments.find(x => x.id === v.momentId); return m ? plainUser(m.author) : '—'; }], [L('动态', 'Moment'), v => { const m = s.moments.find(x => x.id === v.momentId); return m ? `<span class="small">${esc((m.text || '').slice(0, 40))}</span> ${m.status !== 'ok' ? mStatus(m) : ''}` : esc(v.momentId); }], [L('时间', 'Time'), v => `<span class="tiny">${ft(v.at)}</span>`]], rows, 12); }
    if (t === 'visits') { const rows = s.profileVisits.filter(v => !pu || pu.includes(v.visitor) || pu.includes(v.host)).slice().reverse();
      return head + filt + table('visits', [[L('访客', 'Visitor'), v => plainUser(v.visitor)], [L('被访问者', 'Visited user'), v => plainUser(v.host)], [L('时间', 'Time'), v => `<span class="tiny">${ft(v.at)}</span>`]], rows, 12); }
    return head + chatAudit();
  };
  act.pq = el => { ui.q.pq = el.value; const t = sub('privacy', PRIV); const us = findUsers(el.value); plog(t, us.length === 1 ? us[0].id : 'search:' + el.value.trim()); ui.page = {}; render(); };
  act.pqClear = () => { ui.q.pq = ''; render(); };
  const delBefore = (uid2, cid) => ((S().convMeta[uid2] || {})[cid] || {}).deletedBefore || 0;
  function chatAudit() {
    const s = S(); const c = ui.chat;
    const step1 = `<div class="card mb12"><b class="small">① ${L('搜索用户（昵称 / 用户名 / ID）', 'Find user (nickname / username / ID)')}</b><div class="row mt8"><input class="input grow" id="ca_q" value="${esc(c.q || '')}" data-enter="caFind" placeholder="${L('输入后回车', 'Type and press Enter')}"><button class="btn sm" data-a="caFind">${L('搜索', 'Search')}</button></div>
      ${c.results ? `<div class="list mt8">${c.results.map(id => `<div class="li ${c.uid === id ? 'on' : ''}" data-a="caUser" data-id="${id}" style="cursor:pointer">${plainUser(id)}<span class="grow"></span><span class="tiny muted">${s.dms.filter(d => d.users.includes(id)).length} ${L('个会话', 'chats')}</span></div>`).join('') || `<div class="small muted">${L('未找到用户', 'No users found')}</div>`}</div>` : ''}</div>`;
    if (!c.uid || !user(c.uid)) return `` + step1;
    const convs = s.dms.filter(d => d.users.includes(c.uid)).map(d => ({ d, peer: d.users.find(x => x !== c.uid) || c.uid, last: d.msgs.length ? d.msgs[d.msgs.length - 1].at : 0 })).sort((a, b) => b.last - a.last);
    const step2 = `<div class="card mb12"><b class="small">② ${esc(uname(c.uid))} ${L('的聊天列表', '— chat list')}</b><div class="list mt8">${convs.map(({ d, peer, last }) => { const del = delBefore(c.uid, d.id) > 0, pdel = delBefore(peer, d.id) > 0; return `<div class="li ${c.cid === d.id ? 'on' : ''}" data-a="caConv" data-id="${d.id}" style="cursor:pointer">${plainUser(peer)}<span class="grow tiny muted">${d.msgs.length} ${L('条', 'msgs')} · ${ft(last)}</span>${del ? `<span class="tag gray">${L('该玩家已删除', 'Deleted by this user')}</span>` : ''}${pdel ? `<span class="tag gray">${L('对方已删除', 'Deleted by peer')}</span>` : ''}</div>`; }).join('') || `<div class="small muted">${L('暂无聊天', 'No chats')}</div>`}</div></div>`;
    const d = c.cid && s.dms.find(x => x.id === c.cid && x.users.includes(c.uid));
    if (!d) return step1 + step2;
    const peer = d.users.find(x => x !== c.uid) || c.uid; const kw = (c.kw || '').toLowerCase();
    const from = c.from ? new Date(c.from + 'T00:00:00').getTime() : 0, to = c.to ? new Date(c.to + 'T23:59:59').getTime() : Infinity;
    const msgs = d.msgs.filter(m => m.at >= from && m.at <= to && (!kw || (m.text || '').toLowerCase().includes(kw) || (m.sticker && T((C.STICKERS.find(x => x.id === m.sticker) || { name: { zh: '', en: '' } }).name).toLowerCase().includes(kw))));
    const dA = delBefore(c.uid, d.id), dB = delBefore(peer, d.id);
    const step3 = `<div class="card"><div class="row between wrap"><b class="small">③ ${esc(uname(c.uid))} ⇄ ${esc(uname(peer))}</b><span class="tiny muted">${L(`共 ${d.msgs.length} 条，显示 ${msgs.length} 条`, `${d.msgs.length} total, ${msgs.length} shown`)}</span></div>
      <div class="filters mt8"><div class="a-search sm">${icon('search')}<input id="ca_kw" value="${esc(c.kw || '')}" placeholder="${L('关键词', 'Keyword')}"></div><input type="date" class="input sm" id="ca_from" value="${esc(c.from || '')}"><span class="tiny">—</span><input type="date" class="input sm" id="ca_to" value="${esc(c.to || '')}"><button class="btn sm soft" data-a="caFilter">${L('筛选', 'Filter')}</button>${c.kw || c.from || c.to ? `<button class="btn xs ghost" data-a="caClear">${L('清除', 'Clear')}</button>` : ''}</div>
      <div class="ca-log">${msgs.map(m => { const mine = m.from === c.uid; const st = m.sticker && C.STICKERS.find(x => x.id === m.sticker); const hidden = (m.at <= dA ? [uname(c.uid)] : []).concat(m.at <= dB ? [uname(peer)] : []);
        return `<div class="ca-msg ${mine ? 'me' : ''}"><div class="ca-meta">${esc(uname(m.from))} · ${ft(m.at)}${hidden.length ? ` · <span class="tag gray">${L('已被删除：', 'Deleted by: ')}${hidden.map(esc).join('、')}</span>` : ''}</div><div class="ca-bub">${st ? `<img src="${st.src}" alt="" class="ca-stk"><span class="tiny muted">[${L('表情', 'Sticker')} ${esc(T(st.name))}]</span>` : ''}${m.img ? `<img src="${m.img}" class="ca-img">` : ''}${m.text ? esc(m.text) : ''}</div></div>`; }).join('') || `<div class="empty small">${L('没有符合条件的消息', 'No matching messages')}</div>`}</div>
      <p class="tiny muted mt8">${L('只读查看，无法编辑、删除或以该用户身份发送消息。', 'Read-only: cannot edit, delete or send as this user.')}</p></div>`;
    return step1 + step2 + step3;
  }
  act.caFind = () => { const q = document.getElementById('ca_q').value.trim(); ui.chat = { q, results: findUsers(q).slice(0, 30).map(u => u.id) }; plog('chat_search', 'search:' + q); render(); };
  act.caUser = el => { ui.chat = { ...ui.chat, uid: el.dataset.id, cid: null, kw: '', from: '', to: '' }; plog('chat_list', el.dataset.id); render(); };
  act.caConv = el => { ui.chat = { ...ui.chat, cid: el.dataset.id, kw: '', from: '', to: '' }; const d = S().dms.find(x => x.id === el.dataset.id); plog('chat_messages', d ? d.users.join('|') : el.dataset.id); render(); };
  act.caFilter = () => { ui.chat = { ...ui.chat, kw: document.getElementById('ca_kw').value.trim(), from: document.getElementById('ca_from').value, to: document.getElementById('ca_to').value }; const d = S().dms.find(x => x.id === ui.chat.cid); plog('chat_filter', (d ? d.users.join('|') : '') + (ui.chat.kw ? ' kw:' + ui.chat.kw : '') + (ui.chat.from || ui.chat.to ? ` ${ui.chat.from}~${ui.chat.to}` : '')); render(); };
  act.caClear = () => { ui.chat = { ...ui.chat, kw: '', from: '', to: '' }; render(); };

  /* ---------- 08 管理员与权限 ---------- */
  VIEWS.admins = () => {
    const s = S(); const q = (ui.q.aq || '').toLowerCase(); const rf = ui.q.arole || '';
    const rows = s.adminAccts.filter(a => { const u = user(a.uid); return u && (!q || u.nickname.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || u.displayId.includes(q)) && (!rf || a.roles.includes(rf)); });
    return `<div class="notice-bar sim mb12">${icon('info')}<span>${L('每位管理员使用自己的账号，不共用 Super Admin 账号。角色只是权限模板，可再勾选调整。无权限的 Tab 与按钮不显示，数据层也逐次校验。暂停或撤销后立即失效，不影响其普通玩家账号。', 'Every admin uses their own account; the Super Admin account is never shared. Roles are templates; permissions can be adjusted. Tabs and buttons without permission are hidden and the data layer checks each call. Suspend/revoke take effect immediately and do not affect the player account.')}</span></div>
      <div class="filters"><div class="a-search sm">${icon('search')}<input id="aq" placeholder="${L('昵称 / 用户名 / ID', 'Nickname / username / ID')}" value="${esc(ui.q.aq || '')}" data-input="aq"></div><select class="select sm" id="arole" data-change="arole"><option value="">${L('全部角色', 'All roles')}</option>${C.ROLES.map(r => `<option value="${r[0]}" ${rf === r[0] ? 'selected' : ''}>${L(r[1], r[2])}</option>`).join('')}</select><button class="btn sm" data-a="adminEdit" data-id="">${icon('plus')} ${L('新增管理员', 'Add admin')}</button></div>`
      + table('admins', [[L('管理员', 'Admin'), a => plainUser(a.uid)], [L('角色', 'Roles'), a => a.roles.map(r => `<span class="tag ${r === 'super' ? 'gold' : ''}">${roleName(r)}</span>`).join(' ')], [L('权限', 'Permissions'), a => a.roles.includes('super') ? `<span class="tiny">${L('全部', 'All')}</span>` : `<span class="tiny">${a.perms.length} ${L('项', 'perms')}</span>`], [L('管理范围', 'Scope'), a => `<span class="tiny">${a.scope && a.scope.guildId ? L('公会 ', 'Guild ') + esc((s.guilds.find(g => g.id === a.scope.guildId) || {}).name || '') : ''}${a.scope && (a.scope.roomIds || []).length ? ' ' + L('房间 ', 'Rooms ') + a.scope.roomIds.length : ''}</span>` || '—'], [L('状态', 'Status'), a => status(a.status)], [L('添加', 'Added'), a => `<span class="tiny">${esc(uname(a.addedBy))} · ${ft(a.at)}</span>`], ['', a => `<div class="row wrap"><button class="btn xs soft" data-a="adminEdit" data-id="${a.uid}">${L('权限', 'Permissions')}</button>${a.uid !== me ? (a.status === 'active' ? `<button class="btn xs ghost" data-a="adminStatus" data-id="${a.uid}" data-s="suspended">${L('暂停', 'Suspend')}</button>` : `<button class="btn xs ghost" data-a="adminStatus" data-id="${a.uid}" data-s="active">${L('恢复', 'Restore')}</button>`) + `<button class="btn xs danger" data-a="adminStatus" data-id="${a.uid}" data-s="revoked">${L('撤销', 'Revoke')}</button>` : ''}<button class="btn xs ghost" data-a="adminLogs" data-id="${a.uid}">${L('日志', 'Logs')}</button></div>`]], rows);
  };
  act.aq = el => { ui.q.aq = el.value; render(); };
  act.arole = el => { ui.q.arole = el.value; render(); };
  act.adminLogs = el => { ui.logQ = { admin: el.dataset.id }; ui.sub.logs = 'audit'; go('logs'); render(); };
  act.adminStatus = async el => {
    const s2 = el.dataset.s; const t = { suspended: L('暂停管理员', 'Suspend admin'), active: L('恢复管理员', 'Restore admin'), revoked: L('撤销管理员身份', 'Revoke admin') }[s2];
    const r = await confirmBox(t, plainUser(el.dataset.id) + `<p class="small muted">${s2 === 'revoked' ? L('撤销后移除全部后台角色与权限，立即生效；其普通玩家账号不受影响。', 'Removes all admin roles and permissions immediately; the player account is unaffected.') : s2 === 'suspended' ? L('暂停后其后台权限立即失效。', 'Admin access stops immediately.') : ''}</p>`, { danger: s2 !== 'active' }); if (!r) return;
    if (guard(() => C.setAdminStatus(me, el.dataset.id, s2))) toast(L('已更新', 'Updated'), 'ok');
  };
  act.adminEdit = el => {
    const s = S(); const ex = el.dataset.id ? C.adminAcct(el.dataset.id) : null;
    const st = { uid: ex ? ex.uid : '', roles: ex ? ex.roles.slice() : [], perms: ex ? ex.perms.slice() : [], rooms: ex && ex.scope ? (ex.scope.roomIds || []).slice() : [], q: '' };
    const ov = modal({ title: ex ? L('调整管理员权限', 'Edit admin permissions') : L('新增管理员（从现有用户中选择）', 'Add admin (from existing users)'), cls: 'wide adm-modal', body: '', foot: `<button class="btn ghost" data-r="0">${L('取消', 'Cancel')}</button><button class="btn" data-r="1">${L('保存', 'Save')}</button>` });
    const freeRooms = () => s.rooms.filter(r => !gActive(r.guildId));
    const draw = () => {
      const isS = st.roles.includes('super'); const res = !ex && st.q ? findUsers(st.q).filter(u => !C.adminAcct(u.id)).slice(0, 8) : [];
      const leadG = st.uid && s.guilds.find(g => g.leader === st.uid && g.status === 'active');
      ov.querySelector('.modal-b').innerHTML = `${ex ? `<div class="mb12">${plainUser(ex.uid)}</div>` : `<div class="field"><label>${L('选择用户', 'Choose user')}</label><input class="input" id="ae_q" value="${esc(st.q)}" placeholder="${L('昵称 / 用户名 / ID', 'Nickname / username / ID')}">${st.uid ? `<div class="mt8">${plainUser(st.uid)}</div>` : ''}<div class="list mt8">${res.map(u => `<div class="li" data-pick="${u.id}" style="cursor:pointer">${plainUser(u.id)}</div>`).join('')}</div></div>`}
        <h4 class="mb8">${L('角色（可多选，作为权限模板）', 'Roles (multi-select; templates)')}</h4><div class="perm-grid">${C.ROLES.map(r => `<label class="check"><input type="checkbox" data-role="${r[0]}" ${st.roles.includes(r[0]) ? 'checked' : ''}> ${L(r[1], r[2])}</label>`).join('')}</div>
        ${st.roles.includes('guild_leader') ? `<p class="small ${leadG ? '' : 'err-t'}">${leadG ? L(`公会长范围：仅限其所属公会「${esc(leadG.name)}」（自动）`, `Guild scope: own guild "${esc(leadG.name)}" (automatic)`) : L('该用户不是任何公会的会长，不能设为公会长。', 'This user does not lead any guild.')}</p>` : ''}
        ${st.roles.includes('room_admin') ? `<h4 class="mb8 mt12">${L('授权房间（仅非公会房间；公会房间由会长管理）', 'Authorised rooms (non-guild only)')}</h4><div class="perm-grid">${freeRooms().map(r => `<label class="check"><input type="checkbox" data-room="${r.id}" ${st.rooms.includes(r.id) ? 'checked' : ''}> ${esc(T(r.name))}</label>`).join('')}</div>` : ''}
        ${isS ? `<p class="small mt12">${L('Super Admin 拥有全部权限（含专属权限）。', 'Super Admin has every permission, incl. exclusive ones.')}</p>` : `<h4 class="mb8 mt12">${L('权限（勾选调整）', 'Permissions (adjust)')}</h4>${C.PERM_GROUPS.map(([k, zh, en, ps]) => `<div class="perm-g"><b class="small">${L(zh, en)}</b><div class="perm-grid">${ps.map(p => p[3] === 'pending' ? `<label class="check dis"><input type="checkbox" disabled> ${L(p[1], p[2])} <span class="tag gray">${L('未开放', 'Not open')}</span></label>` : `<label class="check"><input type="checkbox" data-perm="${p[0]}" ${st.perms.includes(p[0]) ? 'checked' : ''}> ${L(p[1], p[2])}</label>`).join('')}</div></div>`).join('')}
          <div class="perm-g"><b class="small">🔒 ${L('Super Admin 专属（不可分配）', 'Super Admin only (not assignable)')}</b><div class="perm-grid">${C.SUPER_ONLY.map(p => `<label class="check dis"><input type="checkbox" disabled> ${permName(p)}</label>`).join('')}</div></div>`}`;
    };
    draw();
    ov.addEventListener('input', e => { if (e.target.id === 'ae_q') { st.q = e.target.value; clearTimeout(ov._t); ov._t = setTimeout(() => { draw(); const i = ov.querySelector('#ae_q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 200); } });
    ov.addEventListener('click', e => { const p = e.target.closest('[data-pick]'); if (p) { st.uid = p.dataset.pick; st.q = ''; draw(); } });
    ov.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.role) { st.roles = st.roles.filter(r => r !== t.dataset.role); if (t.checked) st.roles.push(t.dataset.role); const keepCustom = st.perms.filter(p => !C.permsFromRoles(C.ROLES.map(r => r[0])).includes(p)); st.perms = [...new Set([...C.permsFromRoles(st.roles), ...keepCustom])].filter(p => !C.PENDING_PERMS.includes(p) || true); draw(); }
      else if (t.dataset.perm) { st.perms = st.perms.filter(p => p !== t.dataset.perm); if (t.checked) st.perms.push(t.dataset.perm); }
      else if (t.dataset.room) { st.rooms = st.rooms.filter(r => r !== t.dataset.room); if (t.checked) st.rooms.push(t.dataset.room); }
    });
    ov.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.r === '0') return ov._close();
      if (!st.uid) return toast(L('请选择用户', 'Choose a user'), 'err');
      if (guard(() => C.saveAdmin(me, st.uid, st.roles, st.roles.includes('super') ? [] : st.perms, { roomIds: st.rooms }))) { ov._close(); toast(L('已保存，立即生效', 'Saved; effective immediately'), 'ok'); }
    }));
  };

  /* ---------- 游戏管理（Super Admin）：开放 / 暂停、配置（版本日志）、夺宝礼物、记录查询、测试 ---------- */
  const GNAMES = { dww: ['童话奇遇记', 'Fairy Tale Adventure'], yyj: ['星月奇遇', 'Star & Moon Journey'], carrot: ['克兔挖萝卜', 'Carrot Adventure'], treasure: ['夺宝乐园', 'Treasure Hunt'], slot: ['克拉欢乐机', 'Carat Fun'] };

  /* ---------- 转账与 DC（只有 Super Admin） ---------- */
  const RMs = c => 'RM' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const byUid = q => { q = String(q || '').trim(); if (!q) return null; return Object.values(S().users).find(u => u.displayId === q || u.username === q.toLowerCase()) || null; };
  const who = id => { const u = user(id); return u ? `<span class="row" style="gap:6px">${ava(id, 26)}<span><b>${esc(u.nickname)}</b><br><span class="tiny muted">UID ${esc(u.displayId)}</span></span></span>` : esc(id || '—'); };
  const ymd = t => { const d = new Date(t); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  VIEWS.xferdc = () => {
    const list = [['xfers', '转账记录', 'Transfers'], ['rules', '转账限制', 'Transfer limits'], ['dcs', 'DC 管理', 'DC list'], ['dcrecs', 'DC 记录', 'DC records']];
    const t = sub('xferdc', list); const head = tabs('xferdc', list);
    const note = `<div class="notice-bar sim mb12">${icon('info')}<span>${L('转账记录不能修改或删除，也没有强制撤销。所有操作都会记录操作管理员、时间、对象与前后数据。', 'Transfers cannot be edited, deleted or force-reversed. Every admin action is logged with before/after data.')}</span></div>`;
    if (t === 'xfers') {
      const q = ui.q.xf = ui.q.xf || {}; const outs = S().ledger.filter(e => e.cat === 'xfer_out');
      const ins = {}; S().ledger.forEach(e => { if (e.cat === 'xfer_in' && e.meta) ins[e.meta.no] = e; });
      const U = byUid(q.user), F = byUid(q.from), To = byUid(q.to); const min = q.min ? Math.round(+q.min * 100) : 0, max = q.max ? Math.round(+q.max * 100) : 0;
      const rows = outs.filter(e => { const m = e.meta || {}; const amt = -e.amount;
        if (q.user && !(U && (e.userId === U.id || m.to === U.id))) return false; if (q.from && !(F && e.userId === F.id)) return false; if (q.to && !(To && m.to === To.id)) return false;
        if (q.no && !String(m.no || '').includes(q.no.trim().toUpperCase())) return false; if (q.d1 && ymd(e.at) < q.d1) return false; if (q.d2 && ymd(e.at) > q.d2) return false;
        if (min && amt < min) return false; if (max && amt > max) return false; return true; }).slice().reverse();
      const total = rows.reduce((a, e) => a - e.amount, 0);
      return head + note + `<div class="card mb12"><div class="xf-filter">
        <input class="input sm" id="xf_user" placeholder="${L('任一方 UID', 'Either UID')}" value="${esc(q.user || '')}"><input class="input sm" id="xf_from" placeholder="${L('转出方 UID', 'From UID')}" value="${esc(q.from || '')}"><input class="input sm" id="xf_to" placeholder="${L('转入方 UID', 'To UID')}" value="${esc(q.to || '')}"><input class="input sm" id="xf_no" placeholder="${L('交易编号', 'Tx no.')}" value="${esc(q.no || '')}">
        <input class="input sm" type="date" id="xf_d1" value="${esc(q.d1 || '')}"><input class="input sm" type="date" id="xf_d2" value="${esc(q.d2 || '')}"><input class="input sm" id="xf_min" inputmode="decimal" placeholder="${L('最低 RM', 'Min RM')}" value="${esc(q.min || '')}"><input class="input sm" id="xf_max" inputmode="decimal" placeholder="${L('最高 RM', 'Max RM')}" value="${esc(q.max || '')}">
        <button class="btn sm" data-a="xfFilter">${icon('search')} ${L('筛选', 'Filter')}</button><button class="btn sm ghost" data-a="xfClear">${L('清除', 'Clear')}</button></div>
        <div class="tiny muted mt8">${L('共', 'Total')} ${num(rows.length)} ${L('笔 · 金额', 'transfers · amount')} <b>${RMs(total)}</b></div></div>` +
        table('xfers', [[L('编号 / 时间', 'No. / time'), e => `<span class="mono small">${esc(e.meta.no)}</span><br><span class="tiny muted">${ft(e.at)}</span>`], [L('转出方', 'From'), e => who(e.userId)], [L('转入方', 'To'), e => who(e.meta.to)], [L('金额', 'Amount'), e => `<b>${RMs(-e.amount)}</b>`],
          [L('转出方 前 → 后', 'From before → after'), e => `<span class="tiny">${RMs(e.balanceAfter - e.amount)} → ${RMs(e.balanceAfter)}</span>`], [L('转入方 前 → 后', 'To before → after'), e => { const i = ins[e.meta.no]; return i ? `<span class="tiny">${RMs(i.balanceAfter - i.amount)} → ${RMs(i.balanceAfter)}</span>` : '—'; }],
          [L('备注', 'Note'), e => esc(e.meta.note || '—')], [L('状态', 'Status'), () => `<span class="tag">${L('成功', 'Done')}</span>`]], rows, 20);
    }
    if (t === 'rules') {
      const q = ui.q.xr = ui.q.xr || {}; const U = q.uid ? user(q.uid) : null; const r = (U && (S().xferRules || {})[U.id]) || {};
      const listed = Object.keys(S().xferRules || {}).map(id => ({ id, r: S().xferRules[id] }));
      return head + note + `<div class="card mb12"><div class="row" style="gap:8px;flex-wrap:wrap"><input class="input sm" id="xr_q" placeholder="${L('玩家 UID / 用户名', 'Player UID / username')}" value="${esc(q.q || '')}" style="max-width:240px"><button class="btn sm" data-a="xrFind">${icon('search')} ${L('查找', 'Find')}</button></div>
        ${U ? `<div class="mt12">${who(U.id)}</div><div class="xf-form mt12">
          <label>${L('单笔上限 (RM，0 = 不限)', 'Per transfer max (RM, 0 = none)')}<input class="input sm" id="xr_per" inputmode="decimal" value="${r.maxPer ? (r.maxPer / 100).toFixed(2) : ''}"></label>
          <label>${L('每日金额上限 (RM)', 'Daily amount max (RM)')}<input class="input sm" id="xr_day" inputmode="decimal" value="${r.maxDay ? (r.maxDay / 100).toFixed(2) : ''}"></label>
          <label>${L('每日次数上限', 'Daily count max')}<input class="input sm" id="xr_cnt" inputmode="numeric" value="${r.maxCount || ''}"></label>
          <label class="row" style="gap:6px"><input type="checkbox" id="xr_out" ${r.noOut ? 'checked' : ''}> ${L('禁止转出', 'Block outgoing')}</label><label class="row" style="gap:6px"><input type="checkbox" id="xr_in" ${r.noIn ? 'checked' : ''}> ${L('禁止收款', 'Block incoming')}</label>
          <div class="row" style="gap:8px"><button class="btn sm" data-a="xrSave">${L('保存限制', 'Save limits')}</button><button class="btn sm ghost" data-a="xrReset">${L('恢复转账权限（全部关闭）', 'Restore (clear all)')}</button></div></div>` : q.q ? `<div class="empty small mt8">${L('找不到这个玩家', 'Player not found')}</div>` : `<p class="tiny muted mt8">${L('默认所有玩家都没有限制。', 'By default nobody has limits.')}</p>`}</div>` +
        table('xrules', [[L('玩家', 'Player'), x => who(x.id)], [L('单笔上限', 'Per'), x => x.r.maxPer ? RMs(x.r.maxPer) : '—'], [L('每日金额', 'Daily'), x => x.r.maxDay ? RMs(x.r.maxDay) : '—'], [L('每日次数', 'Count'), x => x.r.maxCount || '—'], [L('转出', 'Out'), x => x.r.noOut ? `<span class="tag red">${L('禁止', 'Blocked')}</span>` : '✓'], [L('收款', 'In'), x => x.r.noIn ? `<span class="tag red">${L('禁止', 'Blocked')}</span>` : '✓'], ['', x => `<button class="btn xs ghost" data-a="xrPick" data-id="${x.id}">${L('编辑', 'Edit')}</button>`]], listed, 20);
    }
    if (t === 'dcs') {
      const q = ui.q.dcq = ui.q.dcq || {}; const all = Object.values(S().dc || {}).filter(d => S().users[d.uid]);
      const rows = all.filter(d => (!q.st || d.status === q.st) && (!q.kw || [user(d.uid).nickname, user(d.uid).displayId].join(' ').toLowerCase().includes(q.kw.toLowerCase()))).sort((a, b) => b.since - a.since);
      const recs = S().dcRecs || []; const mon = C.mytMonth(Date.now());
      const stTag = s => ({ active: `<span class="tag">${L('在职', 'Active')}</span>`, paused: `<span class="tag gold">${L('暂停', 'Paused')}</span>`, revoked: `<span class="tag gray">${L('已撤销', 'Revoked')}</span>` }[s]);
      return head + note + `<div class="card mb12"><b>${L('授予 DC 资格', 'Grant DC')}</b><div class="xf-filter mt8"><input class="input sm" id="dg_q" placeholder="${L('玩家 UID / 用户名', 'Player UID / username')}"><input class="input sm" id="dg_free" inputmode="numeric" placeholder="${L('本月首次免费额度（默认 1,000,000）', 'First free quota (default 1,000,000)')}"><button class="btn sm" data-a="dgGrant">${L('授予', 'Grant')}</button></div><p class="tiny muted">${L('DC 只由 Super Admin 手动授予；不设申请、不自动审批。', 'DCs are granted manually by Super Admin only.')}</p></div>
        <div class="row mb8" style="gap:8px;flex-wrap:wrap"><input class="input sm" id="dq_kw" placeholder="${L('搜索昵称 / UID', 'Search')}" value="${esc(q.kw || '')}" style="max-width:220px"><select class="input sm" id="dq_st" style="max-width:150px"><option value="">${L('全部状态', 'All')}</option>${['active', 'paused', 'revoked'].map(s => `<option value="${s}" ${q.st === s ? 'selected' : ''}>${{ active: L('在职', 'Active'), paused: L('暂停', 'Paused'), revoked: L('已撤销', 'Revoked') }[s]}</option>`).join('')}</select><button class="btn sm" data-a="dqFilter2">${L('筛选', 'Filter')}</button></div>` +
        table('dcs', [[L('DC', 'DC'), d => who(d.uid)], [L('状态', 'Status'), d => stTag(d.status)], [L('免费额度（剩余 / 本月）', 'Free (left / month)'), d => { const v = C.dcView(d.uid); return v && d.status !== 'revoked' ? `${num(v.free)} / ${num(v.base)}` : '—'; }], [L('自费额度', 'Paid'), d => num((d.batches || []).reduce((a, b) => a + b.left, 0))],
          [L('本月代充', 'This month'), d => num(recs.filter(r => r.kind === 'topup' && r.dc === d.uid && C.mytMonth(r.at) === mon).reduce((a, r) => a + r.coins, 0))], [L('本月奖励', 'Reward'), d => num(recs.filter(r => r.kind === 'topup' && r.dc === d.uid && C.mytMonth(r.at) === mon).reduce((a, r) => a + r.reward, 0))],
          [L('每月发放', 'Monthly'), d => d.status === 'revoked' ? '—' : `<button class="btn xs ${d.grantOn === false ? '' : 'ghost'}" data-a="dgMonthly" data-id="${d.uid}" data-on="${d.grantOn === false ? 1 : 0}">${d.grantOn === false ? L('恢复发放', 'Resume') : L('暂停发放', 'Pause grant')}</button>`],
          [L('操作', 'Actions'), d => d.status === 'revoked' ? `<button class="btn xs" data-a="dgRegrant" data-id="${d.uid}">${L('重新授予', 'Re-grant')}</button>` : `<div class="row" style="gap:4px;flex-wrap:wrap"><button class="btn xs ghost" data-a="dgFree" data-id="${d.uid}">${L('设置本月免费额度', 'Set free')}</button>${d.status === 'active' ? `<button class="btn xs ghost" data-a="dgSt" data-id="${d.uid}" data-to="paused">${L('暂停', 'Pause')}</button>` : `<button class="btn xs" data-a="dgSt" data-id="${d.uid}" data-to="active">${L('恢复', 'Resume')}</button>`}<button class="btn xs danger" data-a="dgSt" data-id="${d.uid}" data-to="revoked">${L('撤销', 'Revoke')}</button><button class="btn xs ghost" data-a="dgRecs" data-id="${d.uid}">${L('记录', 'Records')}</button></div>`]], rows, 20);
    }
    // DC 记录
    const q = ui.q.dr = ui.q.dr || { kind: 'topup' }; const D = byUid(q.dc);
    const kinds = [['topup', '代充', 'Top-ups'], ['buy', '额度购买', 'Purchases'], ['reward', '奖励', 'Rewards'], ['status', '资格变更', 'Status'], ['refund', '撤销退款', 'Refunds'], ['grant', '免费额度发放', 'Free grants']];
    const rows = (S().dcRecs || []).filter(r => (q.kind === 'reward' ? r.kind === 'topup' && r.reward > 0 : r.kind === q.kind || (q.kind === 'status' && (r.kind === 'monthly' || r.kind === 'setfree'))) && (!q.dc || (D && (r.dc === D.id || r.target === D.id))) && (!q.d1 || ymd(r.at) >= q.d1) && (!q.d2 || ymd(r.at) <= q.d2)).slice().reverse();
    const cols = {
      topup: [[L('编号 / 时间', 'No. / time'), r => `<span class="mono small">${esc(r.no)}</span><br><span class="tiny muted">${ft(r.at)}</span>`], ['DC', r => who(r.dc)], [L('收币玩家', 'Player'), r => who(r.target)], [L('币币', 'Coins'), r => `<b>${num(r.coins)}</b>`], [L('参考 RM', 'Ref RM'), r => RMs(r.refCents || 0)], [L('免费 / 自费', 'Free / paid'), r => num(r.useFree) + ' / ' + num(r.usePaid)], [L('奖励', 'Reward'), r => '+' + num(r.reward)]],
      buy: [[L('编号 / 时间', 'No. / time'), r => `<span class="mono small">${esc(r.no)}</span><br><span class="tiny muted">${ft(r.at)}</span>`], ['DC', r => who(r.dc)], [L('克拉金', 'RM'), r => RMs(r.cents)], [L('汇率', 'Rate'), r => 'RM1 = ' + num(r.rate)], [L('获得额度', 'Quota'), r => '+' + num(r.quota)], [L('自费额度 前 → 后', 'Before → after'), r => num(r.before) + ' → ' + num(r.after)]],
      reward: [[L('时间', 'Time'), r => ft(r.at)], ['DC', r => who(r.dc)], [L('对应代充', 'Top-up'), r => `<span class="mono small">${esc(r.no)}</span>`], [L('代充币币', 'Coins'), r => num(r.coins)], [L('奖励', 'Reward'), r => '<b>+' + num(r.reward) + '</b>']],
      status: [[L('时间', 'Time'), r => ft(r.at)], ['DC', r => who(r.dc)], [L('变更', 'Change'), r => r.kind === 'monthly' ? (r.on ? L('恢复每月发放', 'Monthly grant on') : L('暂停每月发放', 'Monthly grant off')) : r.kind === 'setfree' ? L('本月免费额度 ', 'Free quota ') + num(r.before) + ' → ' + num(r.after) : `${esc(r.from)} → ${esc(r.to)}${r.firstFree != null ? ' · ' + L('首次免费额度 ', 'first free ') + num(r.firstFree) : ''}`], [L('管理员', 'Admin'), r => esc(uname(r.admin))], [L('原因', 'Reason'), r => esc(r.reason || '—')]],
      refund: [[L('时间', 'Time'), r => ft(r.at)], ['DC', r => who(r.dc)], [L('收回免费额度', 'Free removed'), r => num(r.freeTaken || 0)], [L('退回克拉金', 'Refunded'), r => '<b>' + RMs(r.cents) + '</b>'], [L('明细（批次 · 剩余 · 汇率 · 退款）', 'Batches'), r => (r.parts || []).map(p => `<span class="tiny">${esc(p.id)} · ${num(p.left)} · RM1=${p.rate} · ${RMs(p.cents)}</span>`).join('<br>') || '—'], [L('管理员', 'Admin'), r => esc(uname(r.admin))]],
      grant: [[L('时间', 'Time'), r => ft(r.at)], ['DC', r => who(r.dc)], [L('月份', 'Month'), r => esc(r.month)], [L('额度', 'Quota'), r => num(r.quota)], [L('来源', 'Source'), r => r.admin ? L('管理员首次设置', 'Admin (first)') : L('每月自动', 'Monthly auto')]]
    }[q.kind];
    return head + note + `<div class="card mb12"><div class="seg mb8">${kinds.map(([k, z, e]) => `<button class="${q.kind === k ? 'on' : ''}" data-a="drKind" data-k="${k}">${L(z, e)}</button>`).join('')}</div>
      <div class="xf-filter"><input class="input sm" id="dr_dc" placeholder="${L('DC / 玩家 UID', 'DC / player UID')}" value="${esc(q.dc || '')}"><input class="input sm" type="date" id="dr_d1" value="${esc(q.d1 || '')}"><input class="input sm" type="date" id="dr_d2" value="${esc(q.d2 || '')}"><button class="btn sm" data-a="drFilter">${L('筛选', 'Filter')}</button></div>
      <p class="tiny muted">${L('免费额度的「每月自动」发放记录，会在 DC 当月第一次代充时补记（额度本身每月 1 日 00:00 马来西亚时间就生效）。', 'Monthly grants are recorded at the DC’s first top-up of the month (the quota itself is effective from the 1st, 00:00 MYT).')}</p></div>` + table('dcrecs', cols, rows, 20);
  };
  const v_ = id => (document.getElementById(id) || {}).value || '';
  act.xfFilter = () => { ui.q.xf = { user: v_('xf_user'), from: v_('xf_from'), to: v_('xf_to'), no: v_('xf_no'), d1: v_('xf_d1'), d2: v_('xf_d2'), min: v_('xf_min'), max: v_('xf_max') }; ui.page.xfers = 1; render(); };
  act.xfClear = () => { ui.q.xf = {}; render(); };
  act.xrFind = () => { const q = v_('xr_q'); const u = byUid(q); ui.q.xr = { q, uid: u ? u.id : null }; render(); };
  act.xrPick = el => { const u = user(el.dataset.id); ui.q.xr = { q: u.displayId, uid: u.id }; render(); };
  const cents = v => { v = String(v || '').trim(); if (!v) return 0; const n = Math.round(+v * 100); return Number.isFinite(n) && n >= 0 ? n : NaN; };
  act.xrSave = () => { const id = ui.q.xr.uid; const r = { maxPer: cents(v_('xr_per')), maxDay: cents(v_('xr_day')), maxCount: +v_('xr_cnt') || 0, noOut: document.getElementById('xr_out').checked, noIn: document.getElementById('xr_in').checked };
    if ([r.maxPer, r.maxDay].some(Number.isNaN)) return toast(I.errMsg({ code: 'BAD_AMOUNT' }), 'err'); if (guard(() => C.adminXferRule(me, id, r, rid()))) { toast(L('已保存', 'Saved'), 'ok'); render(); } };
  act.xrReset = () => { const id = ui.q.xr.uid; if (guard(() => C.adminXferRule(me, id, {}, rid()))) { toast(L('已恢复转账权限', 'Restored'), 'ok'); render(); } };
  act.dqFilter2 = () => { ui.q.dcq = { kw: v_('dq_kw'), st: v_('dq_st') }; ui.page.dcs = 1; render(); };
  act.dgGrant = () => { const u = byUid(v_('dg_q')); if (!u) return toast(L('找不到这个玩家', 'Player not found'), 'err'); const f = v_('dg_free').replace(/,/g, '');
    if (!confirm(L(`确定授予「${u.nickname}」(UID ${u.displayId}) DC 资格？`, `Grant DC to ${u.nickname} (UID ${u.displayId})?`))) return;
    if (guard(() => C.adminDcGrant(me, u.id, f === '' ? null : +f, rid()))) { toast(L('已授予 DC', 'DC granted'), 'ok'); render(); } };
  act.dgRegrant = el => { const u = user(el.dataset.id); const f = prompt(L('本月首次免费额度（留空 = 1,000,000）', 'First free quota (blank = 1,000,000)'), ''); if (f === null) return; if (guard(() => C.adminDcGrant(me, u.id, f.trim() === '' ? null : +f.replace(/,/g, ''), rid()))) { toast(L('已授予 DC', 'DC granted'), 'ok'); render(); } };
  act.dgSt = el => { const to = el.dataset.to; const u = user(el.dataset.id); const v = C.dcView(u.id);
    const msg = to === 'revoked' ? L(`撤销「${u.nickname}」的 DC 资格？\n· 收回剩余免费额度 ${num(v.free)}\n· 剩余自费额度 ${num(v.paid)} 按原购买汇率退回克拉金\n· 已完成的代充记录保留，已得奖励不追回`, `Revoke DC for ${u.nickname}? Free quota is removed and remaining paid quota (${num(v.paid)}) is refunded at its purchase rate.`) : to === 'paused' ? L(`暂停「${u.nickname}」的 DC 资格？暂停期间不能代充。`, `Pause ${u.nickname}? They cannot top up while paused.`) : L(`恢复「${u.nickname}」的 DC 资格？`, `Resume ${u.nickname}?`);
    if (!confirm(msg)) return; const reason = to === 'active' ? '' : (prompt(L('原因（选填）', 'Reason (optional)'), '') || '');
    if (guard(() => C.adminDcStatus(me, u.id, to, reason, rid()))) { toast(L('已更新', 'Updated'), 'ok'); render(); } };
  act.dgMonthly = el => { if (guard(() => C.adminDcMonthly(me, el.dataset.id, el.dataset.on === '1', rid()))) { toast(L('已更新', 'Updated'), 'ok'); render(); } };
  act.dgFree = el => { const v = C.dcView(el.dataset.id); const f = prompt(L(`设置本月剩余免费额度（目前 ${num(v.free)}）`, `Set this month's free quota (now ${num(v.free)})`), String(v.free)); if (f === null) return;
    if (guard(() => C.adminDcFree(me, el.dataset.id, +f.replace(/,/g, ''), rid()))) { toast(L('已更新', 'Updated'), 'ok'); render(); } };
  act.dgRecs = el => { ui.q.dr = { kind: 'topup', dc: user(el.dataset.id).displayId }; ui.sub.xferdc = 'dcrecs'; render(); };
  act.drKind = el => { ui.q.dr = Object.assign({}, ui.q.dr, { kind: el.dataset.k }); ui.page.dcrecs = 1; render(); };
  act.drFilter = () => { ui.q.dr = Object.assign({}, ui.q.dr, { dc: v_('dr_dc'), d1: v_('dr_d1'), d2: v_('dr_d2') }); ui.page.dcrecs = 1; render(); };

  act.nuRmSave = () => { const v = String((document.getElementById('nu_rm') || {}).value || '').trim(); if (!/^d+(.d{1,2})?$/.test(v)) return toast(I.errMsg({ code: 'BAD_AMOUNT' }), 'err'); const c = Math.round(+v * 100);
    if (!confirm(L(`新用户初始克拉金改为 RM${(c / 100).toFixed(2)}？只影响之后注册的新用户。`, `Set starting Carat Gold to RM${(c / 100).toFixed(2)}? Only affects new sign-ups.`))) return;
    if (guard(() => C.adminSetNewUserRm(me, c, rid()))) { toast(L('已修改', 'Updated'), 'ok'); render(); } };

  /* ---------- 金钱诱惑 · 工作系统（只有 Super Admin） ---------- */
  /* 克拉银行：总览 / 经济监控 / 设定 / 结息记录 / 交易记录 / 设定变更（只有 Super Admin；没有没收、扣利息、删流水的权限） */
  /* 任务中心：官方任务（建立 / 编辑 / 上下架）、公会任务总览、领取与发放记录 */
  VIEWS.otasks = () => {
    const list = [['list', '官方任务', 'Official tasks'], ['guild', '公会任务', 'Guild tasks'], ['log', '领取 / 发放 / 退款记录', 'Claims & refunds']];
    const t = sub('otasks', list); const head = tabs('otasks', list); const T2 = S().tasks2 || { defs: [], claims: [], log: [] };
    const catN = k => { const c = C.TASK_CATS.find(x => x[0] === k); return c ? L(c[1], c[2]) : k; }; const mN = k => { const m = C.TASK_METRICS.find(x => x[0] === k); return m ? L(m[1], m[2]) : k; };
    const rwN = rw => { const n = C.TASK_REWARDS.find(x => x[0] === rw.type); const it = rw.itemId ? ((S().gifts.find(g => g.id === rw.itemId) || S().mall.find(m => m.id === rw.itemId) || {}).name) : null; return (n ? L(n[1], n[2]) : rw.type) + (it ? ' · ' + esc(T(it)) : '') + ' ×' + num(rw.amount) + (rw.type === 'deco' ? ' · ' + (rw.days ? rw.days + L(' 天', 'd') : L('永久', 'perm.')) : ''); };
    const audN = a => !a || a.type === 'all' ? L('全部公会成员', 'All guild members') : a.type === 'guilds' ? L('指定公会 ', 'Guilds ') + (a.ids || []).length : a.type === 'uids' ? L('指定用户 ', 'Users ') + (a.ids || []).length : a.type === 'hostLv' ? L('主播 Lv.', 'Host Lv.') + a.min + '+' : 'VIP ' + a.min + '+';
    const st = d => d.status === 'active' ? `<span class="tag">${L('进行中', 'Active')}</span>` : d.status === 'off' ? `<span class="tag gray">${L('已下架', 'Off')}</span>` : `<span class="tag gray">${L('已结束', 'Ended')}</span>`;
    const note = `<div class="notice-bar sim mb12">${icon('info')}<span>${L('任务中心只开放给已加入公会的用户。进度用真实系统数据；完成没领的会在重置 / 结束前自动发放；主播积分遵守每日上限（不改原本升级门槛）。所有领取、自动发放、退款永久记录。', 'Guild members only. Progress uses real data; unclaimed rewards are auto-paid before reset/end; host points respect the daily cap. All claims and refunds are logged.')}</span></div>`;
    if (t === 'list') { const rows = T2.defs.filter(d => d.scope === 'official').slice().reverse();
      return head + note + `<div class="row mb12"><button class="btn sm" data-a="otEdit">${icon('plus')} ${L('新增官方任务', 'New task')}</button></div>` + table('otl', [[L('任务', 'Task'), d => `<b class="small">${esc(d.name.zh)}</b><div class="tiny muted">${catN(d.cat)} · ${mN(d.metric)} ≥ ${num(d.target)}</div>`], [L('开放对象', 'Audience'), d => `<span class="small">${audN(d.aud)}</span>`], [L('奖励', 'Rewards'), d => `<span class="tiny">${d.rewards.map(rwN).join('<br>')}</span>`], [L('名额', 'Slots'), d => d.slots ? num(d.slots) : L('不限', 'Unlimited')],
        [L('时间', 'Time'), d => `<span class="tiny">${d.start ? ft(d.start) : '—'}<br>${d.end ? ft(d.end) : L('长期', 'Ongoing')}</span>`], [L('已发放', 'Paid'), d => num(T2.claims.filter(c => c.taskId === d.id).length)], [L('状态', 'Status'), st],
        ['', d => `<div class="row wrap"><button class="btn xs ghost" data-a="otEdit" data-id="${d.id}">${L('编辑', 'Edit')}</button>${d.status === 'active' ? `<button class="btn xs ghost" data-a="otStatus" data-id="${d.id}" data-v="off">${L('下架', 'Disable')}</button>` : `<button class="btn xs ghost" data-a="otStatus" data-id="${d.id}" data-v="active">${L('上架', 'Enable')}</button>`}</div>`]], rows, 15); }
    if (t === 'guild') { const rows = T2.defs.filter(d => d.scope === 'guild').slice().reverse(); const fmt = x => x ? [x.rm ? 'RM' + (x.rm / 100).toFixed(2) : '', x.coin ? num(x.coin) + L(' 币币', ' coins') : '', ...Object.keys(x.gifts || {}).filter(k => x.gifts[k]).map(k => esc(T((S().gifts.find(g => g.id === k) || {}).name || k)) + ' ×' + x.gifts[k])].filter(Boolean).join(' · ') || '—' : '—';
      return head + note + table('otg', [[L('公会', 'Guild'), d => esc((S().guilds.find(g => g.id === d.guildId) || {}).name || d.guildId)], [L('任务', 'Task'), d => `<b class="small">${esc(d.name.zh)}</b><div class="tiny muted">${mN(d.metric)} ≥ ${num(d.target)}</div>`], [L('会长', 'Leader'), d => userCell(d.createdBy)], [L('预算', 'Budget'), d => `<span class="tiny">${fmt(d.budget && d.budget.total)}</span>`], [L('剩余 / 退回', 'Left / refunded'), d => `<span class="tiny">${fmt(d.budget && d.budget.left)}${d.budget && d.budget.refunded ? '<br>' + L('已退回 ', 'Refunded ') + fmt(d.budget.refunded) : ''}</span>`], [L('时间', 'Time'), d => `<span class="tiny">${ft(d.start)}<br>${ft(d.end)}</span>`], [L('状态', 'Status'), st]], rows, 15); }
    const rows = (T2.log || []).slice().reverse(); const ty = { claim: L('领取', 'Claim'), auto: L('自动发放', 'Auto-paid'), refund: L('退回预算', 'Refund'), create: L('建立', 'Created'), edit: L('编辑', 'Edited'), status: L('上下架', 'Status') };
    return head + table('otlog', [[L('时间', 'Time'), x => `<span class="tiny">${ft(x.at)}</span>`], [L('类型', 'Type'), x => esc(ty[x.type] || x.type)], [L('任务', 'Task'), x => esc(((T2.defs.find(d => d.id === x.task) || {}).name || {}).zh || x.task)], [L('用户', 'User'), x => x.uid ? userCell(x.uid) : '—'], [L('内容', 'Detail'), x => `<span class="tiny">${x.rewards ? x.rewards.map(rwN).join(' · ') : x.refund ? 'RM' + ((x.refund.rm || 0) / 100).toFixed(2) + ' · ' + num(x.refund.coin || 0) + L(' 币币', ' coins') : x.status || ''}</span>`]], rows, 20)
      + `<p class="tiny muted mt8">${L('只显示最近 3 小时；更早的记录已封存在数据库（永久保存）。', 'Last 3 hours shown; older records are archived permanently.')}</p>`;
  };
  act.otStatus = el => { if (guard(() => C.adminTaskStatus(me, el.dataset.id, el.dataset.v, 'ots' + Date.now()))) toast(L('已更新', 'Updated'), 'ok'); };
  act.otEdit = el => { const T2 = S().tasks2 || { defs: [] }; const d = el.dataset.id ? T2.defs.find(x => x.id === el.dataset.id) : null; const v = d || { name: { zh: '', en: '' }, cat: 'daily', metric: 'seat', target: 60, count: 'period', slots: 0, aud: { type: 'all', ids: [], min: 0 }, rewards: [{ type: 'coin', amount: 100 }] };
    const dl = ms => ms ? new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    const opt = (list, cur) => list.map(x => `<option value="${x[0]}" ${x[0] === cur ? 'selected' : ''}>${L(x[1], x[2])}</option>`).join('');
    const items = type => type === 'gift' ? S().gifts.filter(g => !g.box && !g.boxOnly) : type === 'box' ? S().gifts.filter(g => g.box) : type === 'deco' ? S().mall.filter(m => m.deco || ['frame', 'bubble', 'vehicle'].includes(m.cat)) : [];
    const rwRow = (rw, i) => `<div class="row gap8 mb8 ot-rw" data-i="${i}"><select class="input ot-rt">${opt(C.TASK_REWARDS, rw.type)}</select><select class="input ot-ri" ${['gift', 'box', 'deco'].includes(rw.type) ? '' : 'hidden'}>${items(rw.type).map(x => `<option value="${x.id}" ${x.id === rw.itemId ? 'selected' : ''}>${esc(T(x.name))}</option>`).join('')}</select><input class="input ot-ra" type="number" min="1" value="${rw.type === 'rm' ? rw.amount / 100 : rw.amount}" placeholder="${L('数量（克拉金填 RM）', 'Amount (RM for Carat Gold)')}"><input class="input ot-rd" type="number" min="0" value="${rw.days || 0}" title="${L('装扮天数，0 = 永久', 'Days, 0 = permanent')}" ${rw.type === 'deco' ? '' : 'hidden'} style="max-width:90px"><button class="btn xs ghost ot-del" type="button">✕</button></div>`;
    const ov = modal({ id: 'otM', cls: 'wide', title: d ? L('编辑官方任务', 'Edit task') : L('新增官方任务', 'New task'), body: `<div class="grid2">
      <div class="field"><label>${L('名称（中文）', 'Name (ZH)')}</label><input class="input" id="ot_zh" value="${esc(v.name.zh)}"></div><div class="field"><label>${L('名称（英文）', 'Name (EN)')}</label><input class="input" id="ot_en" value="${esc(v.name.en || '')}"></div>
      <div class="field"><label>${L('任务类型', 'Type')}</label><select class="input" id="ot_cat">${opt(C.TASK_CATS.filter(c => c[0] !== 'guild'), v.cat)}</select></div><div class="field"><label>${L('完成条件', 'Goal')}</label><div class="row gap8"><select class="input" id="ot_m">${opt(C.TASK_METRICS, v.metric)}</select><input class="input" id="ot_t" type="number" min="1" value="${v.target}" style="max-width:120px"></div></div>
      <div class="field"><label>${L('统计方式', 'Counting')}</label><select class="input" id="ot_c">${opt([['period', '周期累计', 'Per period'], ['since', '发布后累计', 'Since publishing'], ['range', '指定时间累计', 'Within dates']], v.count)}</select></div><div class="field"><label>${L('名额（0 = 不限）', 'Slots (0 = unlimited)')}</label><input class="input" id="ot_s" type="number" min="0" value="${v.slots}"></div>
      <div class="field"><label>${L('开始时间（限时 / 指定时间必填）', 'Start (limited / dates)')}</label><input class="input" id="ot_a" type="datetime-local" value="${dl(v.start)}"></div><div class="field"><label>${L('结束时间', 'End')}</label><input class="input" id="ot_b" type="datetime-local" value="${dl(v.end)}"></div>
      <div class="field"><label>${L('开放对象', 'Audience')}</label><select class="input" id="ot_au">${opt([['all', '全部公会成员', 'All guild members'], ['guilds', '指定公会', 'Guilds'], ['uids', '指定用户 UID', 'User IDs'], ['hostLv', '主播等级 ≥', 'Host level ≥'], ['vip', 'VIP 等级 ≥', 'VIP ≥']], v.aud.type)}</select></div>
      <div class="field"><label>${L('公会 ID / 用户 UID（逗号分隔）或最低等级', 'Guild IDs / user IDs (comma) or min level')}</label><input class="input" id="ot_ids" value="${esc((v.aud.ids || []).join(',') || (v.aud.min || ''))}"></div></div>
      <h4 class="mt8">${L('奖励（可以组合多种）', 'Rewards (combine freely)')}</h4><div id="ot_rws">${v.rewards.map(rwRow).join('')}</div><button class="btn xs ghost" id="ot_add" type="button">＋ ${L('加一种奖励', 'Add reward')}</button>
      <p class="tiny muted mt8">${L('克拉金填 RM（例如 5 = RM5.00）；主播积分会遵守每日上限；装扮天数填 0 = 永久。', 'Carat Gold in RM; host points obey the daily cap; deco days 0 = permanent.')}</p>`, foot: `<button class="btn block" id="ot_go">${L('保存', 'Save')}</button>` });
    const box = ov.querySelector('#ot_rws'); const bind = () => box.querySelectorAll('.ot-rw').forEach(rw => { rw.querySelector('.ot-del').onclick = () => rw.remove(); rw.querySelector('.ot-rt').onchange = e => { const tp = e.target.value; const tmp = document.createElement('div'); tmp.innerHTML = rwRow({ type: tp, amount: 1 }, 0); rw.replaceWith(tmp.firstElementChild); bind(); }; }); bind();
    ov.querySelector('#ot_add').onclick = () => { box.insertAdjacentHTML('beforeend', rwRow({ type: 'coin', amount: 100 }, box.children.length)); bind(); };
    ov.querySelector('#ot_go').onclick = () => { const g = id => ov.querySelector('#' + id).value; const au = g('ot_au'); const idsRaw = g('ot_ids').trim(); const tm = x => x ? new Date(x).getTime() : null;
      const rewards = [...box.querySelectorAll('.ot-rw')].map(rw => { const tp = rw.querySelector('.ot-rt').value; const a = parseFloat(rw.querySelector('.ot-ra').value); return { type: tp, itemId: ['gift', 'box', 'deco'].includes(tp) ? rw.querySelector('.ot-ri').value : null, amount: tp === 'rm' ? Math.round(a * 100) : Math.round(a), days: tp === 'deco' ? Math.round(+rw.querySelector('.ot-rd').value || 0) : null }; });
      const spec = { id: d ? d.id : undefined, name: { zh: g('ot_zh'), en: g('ot_en') }, cat: g('ot_cat'), metric: g('ot_m'), target: +g('ot_t'), count: g('ot_c'), slots: +g('ot_s'), start: tm(g('ot_a')), end: tm(g('ot_b')), rewards,
        aud: { type: au, ids: ['guilds', 'uids'].includes(au) ? idsRaw.split(/[,，\s]+/).filter(Boolean) : [], min: ['hostLv', 'vip'].includes(au) ? +idsRaw || 0 : 0 } };
      if (!confirm(L('确认保存这个官方任务？', 'Save this task?'))) return; if (guard(() => C.adminTaskSave(me, spec, 'otsv' + Date.now()))) { ov._close(); toast(L('已保存', 'Saved'), 'ok'); } }; };
  VIEWS.bank = () => {
    const list = [['over', '总览与经济监控', 'Overview'], ['cfg', '利率与设定', 'Rates & settings'], ['runs', '结息记录', 'Settlements'], ['tx', '交易记录', 'Transactions'], ['log', '设定变更记录', 'Change log']];
    const t = sub('bank', list); const head = tabs('bank', list); const st = C.bankAdminStats(); const c = (S().bank || {}).cfg || { demandMicro: 2000, fixedMicro: { 7: 3000, 15: 4000, 30: 5000, 90: 6000 }, minDeposit: 1000, maxDeposit: 0, on: true, basis: 'min' };
    const RMs = x => 'RM' + ((x || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); const pc = m => (m / 10000).toFixed(2) + '%';
    const note = `<div class="notice-bar sim mb12">${icon('info')}<span>${L('银行利息是新增的虚拟克拉金来源，由服务器每天马来西亚时间 00:00 结算；这里只看统计与改设定，不能没收存款、扣利息或删流水。玩家互相看不到别人的银行余额。', 'Bank interest is new virtual RM, settled by the server daily at 00:00 MYT. Stats and settings only: no confiscation, no interest removal, no record deletion.')}</span></div>`;
    if (t === 'over') { const work = (() => { const W = S().work || {}; const today = C.mytYmd(Date.now()); const days = n => Array.from({ length: n }, (_, i) => { const d = new Date(Date.now() - (i + 1) * 86400000); return C.mytYmd(d.getTime()); }); const sum = ds => Object.keys(W).reduce((a, u) => a + ds.reduce((b, d) => b + (((W[u].stats || {}).day || {})[d] || 0), 0), 0); return { d1: sum(days(1)), d7: sum(days(7)), d30: sum(days(30)) }; })();
      const tot = st.split.demand + st.split.fixed + st.split.vault || 1; const lab = [L('RM0', 'RM0'), '≤RM100', '≤RM1k', '≤RM10k', '≤RM100k', '>RM100k'];
      const tile = (k, v, s2) => `<div class="tile-s"><span class="small muted">${k}</span><b class="num">${v}</b>${s2 ? `<span class="tiny muted">${s2}</span>` : ''}</div>`;
      return head + note + `<div class="tiles">${tile(L('全平台银行总资产', 'Total in bank'), RMs(st.total))}${tile(L('活期总额', 'Demand'), RMs(st.demand))}${tile(L('定期总额', 'Fixed'), RMs(st.fixed), L('有效定期 ', 'active ') + st.fixedN)}${tile(L('小金库总额', 'Vaults'), RMs(st.vault))}${tile(L('银行用户', 'Bank users'), num(st.users))}${tile(L('昨日发放利息', 'Interest yesterday'), RMs(st.interestToday))}${tile(L('累计发放利息', 'Interest all-time'), RMs(st.interestAll))}${tile(L('最近结算日', 'Last settled'), esc(st.lastDay || '—'))}</div>
        <section class="card mt12"><h3>${L('经济监控', 'Economy watch')}</h3><table class="tbl"><thead><tr><th></th><th>${L('银行利息新增', 'Bank interest')}</th><th>${L('工作工资新增', 'Work wages')}</th><th>${L('利息 / 工资', 'Interest / wages')}</th></tr></thead><tbody>
          ${[[L('昨日', '1 day'), st.interestToday, work.d1], [L('近 7 天', '7 days'), st.week, work.d7], [L('近 30 天', '30 days'), st.month, work.d30]].map(([k, a, b]) => `<tr><td>${k}</td><td>${RMs(a)}</td><td>${RMs(b)}</td><td>${b ? Math.round(a / b * 100) + '%' : '—'}</td></tr>`).join('')}</tbody></table>
          <div class="row wrap mt8 small">${L('利息占比：', 'Interest split: ')}${L('活期', 'Demand')} ${Math.round(st.split.demand / tot * 100)}% · ${L('定期', 'Fixed')} ${Math.round(st.split.fixed / tot * 100)}% · ${L('小金库', 'Vaults')} ${Math.round(st.split.vault / tot * 100)}%</div>
          <h4 class="mt12">${L('玩家存款分布（人数）', 'Deposit distribution (players)')}</h4><div class="row wrap">${st.dist.map((n, i) => `<span class="tag">${lab[i]}：${n}</span>`).join(' ')}</div></section>`; }
    if (t === 'cfg') return head + note + `<section class="card"><div class="row between"><div><b>${L('银行功能', 'Bank')}</b><div class="tiny muted">${L('关闭后玩家不能存取，已有余额和利息照旧保留。', 'When off, players cannot transact; balances are kept.')}</div></div><button class="btn ${c.on ? 'danger' : ''}" data-a="bkAdmOn" data-v="${c.on ? 0 : 1}">${c.on ? L('关闭银行', 'Close bank') : L('开启银行', 'Open bank')}</button></div></section>
      <section class="card mt12"><h3>${L('利率（每日）与存款限制', 'Daily rates & limits')}</h3><div class="grid2">
        <div class="field"><label>${L('活期每日利率 %（小金库自动跟随）', 'Demand daily % (vaults follow)')}</label><input class="input" id="bk_dm" value="${c.demandMicro / 10000}"></div>
        ${[7, 15, 30, 90].map(tm => `<div class="field"><label>${L(tm + ' 天定期每日利率 %', tm + '-day fixed daily %')}</label><input class="input" id="bk_f${tm}" value="${c.fixedMicro[tm] / 10000}"></div>`).join('')}
        <div class="field"><label>${L('最低单笔存款 RM', 'Minimum deposit RM')}</label><input class="input" id="bk_min" value="${c.minDeposit / 100}"></div><div class="field"><label>${L('最高单笔存款 RM（0 = 不限）', 'Max deposit RM (0 = none)')}</label><input class="input" id="bk_max" value="${c.maxDeposit / 100}"></div>
        <div class="field"><label>${L('计息余额（待确认）', 'Interest base (to confirm)')}</label><select class="input" id="bk_basis"><option value="min" ${c.basis === 'min' ? 'selected' : ''}>${L('当天最低余额（当天存入当天计息，取出会降低）', 'Lowest balance of the day')}</option><option value="close" ${c.basis === 'close' ? 'selected' : ''}>${L('结算当下余额', 'Balance at settlement')}</option></select></div></div>
        <p class="tiny muted">${L('修改后从下一次 00:00 结算开始生效；已经存在的定期继续用开户时的利率。', 'Takes effect from the next 00:00 settlement; existing fixed deposits keep their rate.')}</p><button class="btn" data-a="bkAdmSave">${L('保存设定', 'Save')}</button></section>`;
    if (t === 'runs') return head + note + table('bkruns', [[L('结算日', 'Day'), x => esc(x.day)], [L('执行时间', 'Run at'), x => `<span class="tiny">${ft(x.at)}</span>`], [L('获利人数', 'Users'), x => num(x.users)], [L('账户数', 'Accounts'), x => num(x.accts)], [L('发放利息', 'Interest'), x => RMs(x.interest)], [L('结果', 'Result'), x => x.ok ? `<span class="tag">${L('成功', 'OK')}</span>` : `<span class="tag red">${L('失败', 'Failed')}</span>`]], st.runs, 20)
      + `<p class="tiny muted mt8">${L('结算由服务器在每天第一个请求时自动补做，同一天只会做一次；失败会自动重试，不会重复发放。', 'Settlement runs automatically on the first request of the day, once per day; failures retry without double payment.')}</p>`;
    if (t === 'tx') { const q = (ui.q.bktx || '').trim().toLowerCase(); const rows = ((S().bank || {}).log || []).filter(e => !q || e.uid.toLowerCase() === q || (uname(e.uid) || '').toLowerCase().includes(q)).slice().reverse();
      return head + note + `<div class="filters"><div class="a-search sm">${icon('search')}<input id="bktxq" placeholder="${L('用户 ID / 昵称', 'User ID / name')}" value="${esc(ui.q.bktx || '')}" data-input="bktxq"></div><span class="tiny muted">${L('只显示最近 3 小时内的交易；更早的已封存在数据库（永久保存）。', 'Shows the last 3 hours; older records are archived permanently.')}</span></div>`
        + table('bktx', [[L('时间', 'Time'), e => `<span class="tiny">${ft(e.at)}</span>`], [L('用户', 'User'), e => userCell(e.uid)], [L('类型', 'Type'), e => esc(e.type)], [L('账户', 'Account'), e => esc(e.kind + (e.name ? ' · ' + e.name : ''))], [L('金额', 'Amount'), e => RMs(e.amt)], [L('前 → 后', 'Before → after'), e => e.before != null ? RMs(e.before) + ' → ' + RMs(e.after) : '—'], [L('编号', 'ID'), e => `<span class="mono tiny">${esc(e.id)}</span>`]], rows, 20); }
    return head + table('bkcfg', [[L('时间', 'Time'), x => `<span class="tiny">${ft(x.at)}</span>`], [L('管理员', 'Admin'), x => esc(uname(x.admin))], [L('修改前', 'Before'), x => `<span class="tiny mono">${esc(JSON.stringify(x.before))}</span>`], [L('修改后', 'After'), x => `<span class="tiny mono">${esc(JSON.stringify(x.after))}</span>`]], st.cfgLog, 10);
  };
  act.bktxq = el => { ui.q.bktx = el.value; render(); };
  act.bkAdmOn = el => { const on = el.dataset.v === '1'; if (!confirm(on ? L('确定开启克拉银行？', 'Open the bank?') : L('确定关闭克拉银行？玩家将不能存取（余额保留）。', 'Close the bank? Players cannot transact (balances kept).'))) return; if (guard(() => C.adminBankCfg(me, { on }, 'bko' + Date.now()))) toast(L('已更新', 'Updated'), 'ok'); };
  act.bkAdmSave = () => { const v = id => document.getElementById(id).value; const pm = x => Math.round(parseFloat(x) * 10000); const p = { demandMicro: pm(v('bk_dm')), fixedMicro: {}, minDeposit: Math.round(parseFloat(v('bk_min')) * 100), maxDeposit: Math.round(parseFloat(v('bk_max')) * 100), basis: v('bk_basis') }; [7, 15, 30, 90].forEach(t => { p.fixedMicro[t] = pm(v('bk_f' + t)); });
    if ([p.demandMicro, p.minDeposit, p.maxDeposit, ...Object.values(p.fixedMicro)].some(x => !Number.isFinite(x) || x < 0)) return toast(L('请输入有效数字', 'Enter valid numbers'), 'err');
    if (!confirm(L(`确认修改？活期 ${p.demandMicro / 10000}%／定期 ${[7, 15, 30, 90].map(t => p.fixedMicro[t] / 10000 + '%').join(' / ')}（每日）。从下一次 00:00 结算生效，已存在的定期不受影响。`, 'Confirm? Takes effect from the next 00:00 settlement; existing fixed deposits are unaffected.'))) return;
    if (guard(() => C.adminBankCfg(me, p, 'bks' + Date.now()))) toast(L('银行设定已保存', 'Saved'), 'ok'); };
  VIEWS.money = () => {
    const list = [['switch', '开关与职业', 'Switch & jobs'], ['econ', '经济配置', 'Economy'], ['stats', '收入统计', 'Earnings'], ['recs', '工资发放记录', 'Pay records'], ['player', '玩家查询', 'Player'], ['flags', '异常记录', 'Anomalies'], ['log', '配置变更记录', 'Change log']];
    const t = sub('money', list); const head = tabs('money', list); const c = C.workCfg(); const RMs = x => 'RM' + ((x || 0) / 100).toFixed(2);
    const jn = k => { const j = C.WORK_JOBS.find(x => x[0] === k); return j ? L(j[1], j[2]) : k; };
    const note = `<div class="notice-bar sim mb12">${icon('info')}<span>${L('工资一律克拉金，由服务器计算与发放；不会扣玩家钱包。所有配置修改都会记录管理员、时间与修改前后数据。', 'Wages are Carat Gold, computed and paid by the server; nothing is ever deducted. Every change is logged with before/after.')}</span></div>`;
    if (t === 'switch') return head + note + `<div class="card mb12"><div class="row between"><div><b>${L('金钱诱惑总开关', 'Money Temptation')}</b><div class="tiny muted">${L('关闭时只有 Super Admin 看得到（测试）；打开后所有玩家的底部导航都会出现「金钱诱惑」。', 'Closed: only Super Admins see it. Open: everyone gets the tab.')}</div></div>
        <button class="btn ${c.open ? 'danger' : ''}" data-a="wkOpen" data-v="${c.open ? 0 : 1}">${c.open ? L('关闭（隐藏）', 'Close') : L('正式开放', 'Open to all')}</button></div><div class="mt8"><span class="tag ${c.open ? '' : 'gold'}">${c.open ? L('已开放', 'Open') : L('未开放 · 测试中', 'Closed · testing')}</span></div></div>` +
      table('wkjobs', [[L('职业', 'Job'), j => esc(jn(j[0]))], [L('亲自工作', 'Hands-on'), j => c.jobs[j[0]].play ? L('有小游戏', 'Playable') : L('未开发', 'Not built')], [L('状态', 'Status'), j => c.jobs[j[0]].enabled ? `<span class="tag">${L('启用', 'On')}</span>` : `<span class="tag gray">${L('停用', 'Off')}</span>`], ['', j => `<button class="btn xs ghost" data-a="wkJob" data-k="${j[0]}" data-v="${c.jobs[j[0]].enabled ? 0 : 1}">${c.jobs[j[0]].enabled ? L('停用', 'Disable') : L('启用', 'Enable')}</button>`]], C.WORK_JOBS, 10);
    if (t === 'econ') { const ed = { expTable: c.expTable, tiers: c.tiers, rewards: c.rewards, expIdleHour: c.expIdleHour, expOrder: c.expOrder, idle: c.idle, games: { boba: { diff: c.games.boba.diff, minSec: c.games.boba.minSec }, dessert: { diff: c.games.dessert.diff, minSec: c.games.dessert.minSec }, farm: c.games.farm ? { diff: c.games.farm.diff, minSec: c.games.farm.minSec, fert: c.games.farm.fert, plots: c.games.farm.plots, crops: c.games.farm.crops, weather: c.games.farm.weather } : undefined }, graceSec: c.graceSec };
      return head + note + `<div class="card"><p class="small" style="margin-top:0">${L('金额单位一律是「仙」（100 = RM1）。expTable = 各等级所需累计经验；tiers = [起始等级, 中文称谓, 英文称谓, 工资倍率]；rewards = {等级: 奖励仙}；idle.hourCents = 挂机基础时薪；idle.dailyCapCents = 每日挂机工资上限；games.*.diff = 简单/普通/困难的订单数 n、每单秒数 sec、每单基础工资 base、连续 3 单奖励 streak、整轮满分奖励 perfect；minSec = 每单最短合理秒数（太快不给工资并留记录）。农场另有：diff.kinds / total = 每单作物种类与总数范围，pest / weed = 成长中每秒出现虫害 / 杂草的概率；crops.*.grow = 成长秒数、yield = 每块田产量、on = 是否启用；fert = 施肥缩短剩余成长时间的比例；weather = 晴 / 阴 / 雨的概率、阴天减速 cloudSlow、每几秒换一次天气 everySec；plots = 农田数量。效率奖励尚未确认，暂不发放。', 'Amounts are in sen (100 = RM1). Efficiency bonus is reserved and not paid.')}</p>
        <textarea class="textarea mono" id="wkCfg" rows="22" style="font-size:12px">${esc(JSON.stringify(ed, null, 2))}</textarea><div class="row mt8" style="gap:8px"><button class="btn" data-a="wkCfgSave">${L('保存配置', 'Save')}</button><span class="tiny muted">${L('保存前会检查格式与数值范围。', 'Validated before saving.')}</span></div></div>`; }
    const recs = (S().workRecs || []).slice().reverse();
    if (t === 'stats') { const by = {}; S().ledger.filter(e => e.cat === 'work' || e.cat === 'work_reward').forEach(e => { const k = (e.meta || {}).job || '?'; const o = by[k] = by[k] || { play: 0, idle: 0, reward: 0 }; if (e.cat === 'work_reward') o.reward += e.amount; else if ((e.meta || {}).mode === 'idle') o.idle += e.amount; else o.play += e.amount; });
      const rows = C.WORK_JOBS.map(([k]) => Object.assign({ k }, by[k] || { play: 0, idle: 0, reward: 0 })); const tot = rows.reduce((a, r) => a + r.play + r.idle + r.reward, 0);
      return head + note + `<div class="tiles"><div class="tile-s"><span class="small muted">${L('目前资料中的工作发放总额', 'Paid (in live data)')}</span><b class="num">${RMs(tot)}</b></div><div class="tile-s"><span class="small muted">${L('参与玩家', 'Players')}</span><b class="num">${num(Object.keys(S().work || {}).length)}</b></div></div><p class="tiny muted">${L('超过 3 小时的工作账单会搬到封存，这里只统计目前资料中的部分。', 'Bills older than 3h are archived; this counts live data only.')}</p>` +
        table('wkstats', [[L('职业', 'Job'), r => esc(jn(r.k))], [L('亲自工作', 'Hands-on'), r => RMs(r.play)], [L('挂机', 'Idle'), r => RMs(r.idle)], [L('升级奖励', 'Level rewards'), r => RMs(r.reward)], [L('合计', 'Total'), r => '<b>' + RMs(r.play + r.idle + r.reward) + '</b>']], rows, 10); }
    if (t === 'recs' || t === 'player') { const q = ui.q.wk = ui.q.wk || {}; const P = q.uid ? Object.values(S().users).find(u => u.displayId === q.uid || u.username === String(q.uid).toLowerCase()) : null;
      const rows = recs.filter(r => (!q.job || r.job === q.job) && (!q.mode || r.mode === q.mode) && (!P || r.uid === P.id));
      const filt = `<div class="card mb12"><div class="xf-filter"><input class="input sm" id="wk_uid" placeholder="${L('玩家 UID / 用户名', 'Player UID')}" value="${esc(q.uid || '')}"><select class="input sm" id="wk_job"><option value="">${L('全部职业', 'All jobs')}</option>${C.WORK_JOBS.map(([k]) => `<option value="${k}" ${q.job === k ? 'selected' : ''}>${esc(jn(k))}</option>`).join('')}</select><select class="input sm" id="wk_mode"><option value="">${L('全部方式', 'All')}</option><option value="play" ${q.mode === 'play' ? 'selected' : ''}>${L('亲自工作', 'Hands-on')}</option><option value="idle" ${q.mode === 'idle' ? 'selected' : ''}>${L('挂机', 'Idle')}</option></select><button class="btn sm" data-a="wkFilter">${L('查询', 'Search')}</button></div></div>`;
      const lv = t === 'player' && P ? `<div class="card mb12"><b>${esc(P.nickname)} · UID ${esc(P.displayId)}</b><div class="g-cards mt8">${C.WORK_JOBS.map(([k]) => { const i = C.jobInfo(P.id, k); return `<div class="tile-s"><span class="small muted">${esc(jn(k))}</span><b>Lv.${i.lv} · ${Math.floor(i.exp)} EXP</b><span class="tiny muted">×${i.mult} · ${L('累计', 'total')} ${RMs(((S().work || {})[P.id] || { stats: { job: {} } }).stats.job[k])}</span></div>`; }).join('')}</div></div>` : t === 'player' ? `<p class="tiny muted">${L('输入玩家 UID 查看八个职业的等级与工作记录。', 'Enter a UID to see levels and records.')}</p>` : '';
      return head + note + filt + lv + table('wkrecs', [[L('编号 / 时间', 'No. / time'), r => `<span class="mono small">${esc(r.id)}</span><br><span class="tiny muted">${ft(r.at)}</span>`], [L('玩家', 'Player'), r => esc(uname(r.uid))], [L('职业 / 方式', 'Job / mode'), r => esc(jn(r.job)) + '<br><span class="tiny muted">' + (r.mode === 'play' ? L('亲自', 'Hands-on') + ' · ' + [L('简单', 'Easy'), L('普通', 'Normal'), L('困难', 'Hard')][r.d] : L('挂机 ', 'Idle ') + r.h + 'h') + '</span>'],
        [L('时长', 'Duration'), r => Math.round((r.end - r.start) / 60000) + L(' 分', 'm')], [L('订单 对/错', 'Orders'), r => r.mode === 'play' ? `${r.correct} / ${r.wrong}` : '—'], [L('基础 + 表现', 'Base + bonus'), r => r.mode === 'play' ? RMs(r.baseCents) + ' + ' + RMs(r.bonusCents + r.perfectCents) : RMs(r.rateCents) + '/h'], [L('倍率', 'Mult'), r => '×' + r.mult], [L('工资', 'Pay'), r => '<b>' + RMs(r.cents) + '</b>'], [L('经验', 'EXP'), r => '+' + r.exp], [L('状态', 'Status'), r => `<span class="tag">${L('已发放', 'Paid')}</span>${r.early ? ' <span class="tag gray">' + L('提前', 'early') + '</span>' : ''}`]], rows, 20); }
    if (t === 'flags') return head + note + `<p class="tiny muted">${L('「太快」= 交付的时间短于该职业的最短合理秒数，这一单不给工资；不会扣钱，也不会自动处罚。', '"Too fast" orders earn nothing; no penalties are applied.')}</p>` + table('wkflags', [[L('时间', 'Time'), f => ft(f.at)], [L('玩家', 'Player'), f => esc(uname(f.uid))], [L('职业', 'Job'), f => esc(jn(f.job))], [L('类型', 'Kind'), f => f.kind === 'too_fast' ? L('交付太快', 'Too fast') : esc(f.kind)], [L('用时', 'Seconds'), f => f.sec + 's']], (S().workFlags || []).slice().reverse(), 20);
    return head + note + table('wklog', [[L('时间', 'Time'), x => ft(x.at)], [L('管理员', 'Admin'), x => esc(uname(x.admin))], [L('修改内容', 'Changes'), x => { const diff = []; const walk = (a, b, p) => { if (JSON.stringify(a) === JSON.stringify(b)) return; if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) { Object.keys(Object.assign({}, a, b)).forEach(k => walk(a[k], b[k], p ? p + '.' + k : k)); return; } diff.push(`<div class="tiny"><b>${esc(p)}</b>: ${esc(JSON.stringify(a))} → ${esc(JSON.stringify(b))}</div>`); }; walk(x.before, x.after, ''); return diff.slice(0, 12).join('') || '—'; }]], S().workCfgLog || [], 15);
  };
  act.wkOpen = el => { const on = el.dataset.v === '1'; if (!confirm(on ? L('确定正式开放金钱诱惑？所有玩家都会看到。', 'Open Money Temptation to everyone?') : L('关闭后玩家会看不到金钱诱惑（进行中的挂机保留）。确定？', 'Close it? Players will no longer see it.'))) return; if (guard(() => C.adminWorkCfg(me, { open: on }, rid()))) { toast(L('已更新', 'Updated'), 'ok'); render(); } };
  act.wkJob = el => { if (guard(() => C.adminWorkCfg(me, { jobs: { [el.dataset.k]: { enabled: el.dataset.v === '1' } } }, rid()))) { toast(L('已更新', 'Updated'), 'ok'); render(); } };
  act.wkCfgSave = () => { let p; try { p = JSON.parse(document.getElementById('wkCfg').value); } catch (e) { return toast(L('JSON 格式错误', 'Invalid JSON'), 'err'); } if (!confirm(L('保存新的工作经济配置？', 'Save the new work economy settings?'))) return; if (guard(() => C.adminWorkCfg(me, p, rid()))) { toast(L('已保存', 'Saved'), 'ok'); render(); } };
  act.wkFilter = () => { ui.q.wk = { uid: (document.getElementById('wk_uid') || {}).value || '', job: (document.getElementById('wk_job') || {}).value || '', mode: (document.getElementById('wk_mode') || {}).value || '' }; ui.page.wkrecs = 1; render(); };

  VIEWS.games = () => {
    const G = C.ensureGames();
    const list = [['ov', '总览', 'Overview'], ['cfg', '配置', 'Config'], ['tr', '夺宝礼物', 'Treasure items'], ['yyj', '星月奇遇', 'Star & Moon'], ['rec', '记录查询', 'Records'], ['test', '测试', 'Testing']];
    const t = sub('games', list); const head = `<div class="notice-bar sim mb12">${icon('info')}<span>${L('开放 = 所有玩家可以玩，使用真实币币，奖励与飘屏正常（可设定开放时间，不填 = 马上）。未开放 = 只有管理员看得到，用测试币币测试，不发礼物、不飘屏、不影响真实钱包；状态可选 测试 / Bug / 维修。后台不提供指定中奖、修改开奖结果或针对个人调整概率的功能。', 'Open = everyone plays with real coins, prizes and banners on (optional start time; empty = now). Closed = admins only, test coins, no prizes or banners; status Testing / Bug / Maintenance. Admins cannot rig results or per-user odds.')}</span></div>` + tabs('games', list);
    if (t === 'cfg') { const k = ui.q.gcfg || 'dww';
      return head + `<div class="filters"><select class="select sm" id="gcfgSel" data-change="gcfgSel">${Object.keys(GNAMES).map(x => `<option value="${x}" ${x === k ? 'selected' : ''}>${L(...GNAMES[x])}</option>`).join('')}</select><span class="tiny muted">${L('配置版本', 'Config version')} v${G.cfg.ver}</span></div>
        <textarea class="textarea mono" id="gcfgTxt" rows="18" style="font-size:12px">${esc(JSON.stringify(G.cfg[k], null, 2))}</textarea><div class="row mt8"><input class="input sm grow" id="gcfgNote" placeholder="${L('修改说明（选填）', 'Note (optional)')}"><button class="btn sm" data-a="gcfgSave" data-k="${k}">${L('保存配置', 'Save')}</button></div>
        <h4 class="mt16 mb8">${L('配置修改日志', 'Config log')}</h4>` + table('gcfglog', [[L('时间', 'Time'), x => `<span class="tiny">${ft(x.at)}</span>`], [L('管理员', 'Admin'), x => esc(uname(x.admin))], [L('游戏', 'Game'), x => L(...(GNAMES[x.game] || [x.game, x.game]))], [L('版本', 'Ver'), x => 'v' + x.ver], [L('说明', 'Note'), x => `<span class="small">${esc(x.note)}</span>`]], G.cfgLog, 8); }
    if (t === 'yyj') { const c = G.cfg.yyj, Y = G.yyj || {}; const recs = G.records.filter(r => r.game === 'yyj'); const sum = (a, f) => a.reduce((x, r) => x + (f(r) || 0), 0);
      const buys = recs.filter(r => r.kind === 'buy'), uses = recs.filter(r => r.kind === 'use'), syn = recs.filter(r => r.kind === 'synth');
      const gv = id => { const g = S().gifts.find(x => x.id === id); return g ? g.price : 0; };
      const prizeVal = sum(uses, r => Object.keys(r.gifts || {}).reduce((a, id) => a + gv(id) * r.gifts[id], 0));
      const tiles = [[L('售出星星', 'Stars sold'), num(sum(buys, r => (r.used || {}).star))], [L('售出月亮', 'Moons sold'), num(sum(buys, r => (r.used || {}).moon))], [L('购买消耗币币', 'Coins spent'), num(sum(buys, r => r.cost))], [L('奇遇次数', 'Plays'), num(sum(uses, r => Object.values(r.used || {})[0]))], [L('奇遇发出礼物总值', 'Prize value'), num(prizeVal)], [L('合成次数 / 成功', 'Fusions / success'), num(syn.length) + ' / ' + num(syn.filter(r => r.success).length)], [L('全服累计 ⭐ / 🌙', 'Server total ⭐ / 🌙'), num((Y.progress || {}).star || 0) + ' / ' + num((Y.progress || {}).moon || 0)], [L('幸运记录（≥5,000）', 'Lucky (≥5,000)'), num((Y.lucky || []).length)]];
      const poolTbl = (key, pool) => { const tot = pool.reduce((a, p) => a + p[1], 0); const ev = pool.reduce((a, [id, w]) => a + gv(id) * w, 0) / tot; const price = key === 'star' ? c.starPrice : c.moonPrice;
        return '<h4 class="mt16 mb8">' + (key === 'star' ? '⭐ ' + L('星星奇遇奖池', 'Star pool') : '🌙 ' + L('月亮奇遇奖池', 'Moon pool')) + ' <span class="tiny muted">' + L('单价 ', 'Price ') + num(price) + L(' · 回报率 ', ' · RTP ') + (ev / price * 100).toFixed(2) + '%</span></h4>' + table('yp' + key, [[L('礼物', 'Gift'), p => { const g = S().gifts.find(x => x.id === p[0]); return '<div class="row">' + A.giftArt(g.art, 32) + '<b class="small">' + esc(T(g.name)) + '</b></div>'; }], ['ID', p => '<span class="tiny">' + p[0] + '</span>'], [L('价值', 'Value'), p => num(gv(p[0]))], [L('权重', 'Weight'), p => num(p[1])], [L('实际概率', 'Real odds'), p => (p[1] / tot * 100).toFixed(3) + '%']], pool, 12); };
      return head + '<div class="notice-bar sim mb12">' + icon('info') + '<span>' + L('正式参数（2026-11-28 确认）：奖池回报率星星约 70%、月亮约 75%（11-28 由 52% / 50% 调高）；合成 k = 5200/6200；合成礼物可以再当材料；全服累计不设奖池（照 caratland，只保留计数）。修改价格 / 权重 / 合成系数请到「配置」分页选择星月奇遇（JSON），保存后版本会更新、写入日志。后台不能指定中奖者或修改个人概率。', 'Confirmed parameters (2026-11-28): Star ≈ 52% / Moon ≈ 50% return; fusion k = 5200/6200; fusion prizes may be reused; no server jackpot (as caratland, counter only). Edit prices / weights / fusion k in the Config tab (Star & Moon JSON); saves bump the version and are logged. Admins cannot pick winners or change individual odds.') + '</span></div>'
        + '<div class="tiles">' + tiles.map(([k, v]) => '<div class="tile-s"><div class="row"><span class="small muted">' + k + '</span></div><b class="num">' + v + '</b></div>').join('') + '</div>'
        + poolTbl('star', c.starPool) + poolTbl('moon', c.moonPool)
        + '<h4 class="mt16 mb8">💫 ' + L('星月合成', 'Fusion') + ' <span class="tiny muted">' + L('成功率 = min(100%, k × 材料总值 ÷ 目标价值)，k = ', 'chance = min(100%, k × materials ÷ target), k = ') + c.synth.k + '</span></h4>' + table('yfu', [[L('礼物', 'Gift'), id => { const g = S().gifts.find(x => x.id === id); return '<div class="row">' + A.giftArt(g.art, 32) + '<b class="small">' + esc(T(g.name)) + '</b></div>'; }], [L('价值', 'Value'), id => num(gv(id))], [L('100% 需要材料', 'Materials for 100%'), id => num(Math.ceil(gv(id) / c.synth.k))], [L('成功 / 尝试', 'Success / tries'), id => num(syn.filter(r => r.target === id && r.success).length) + ' / ' + num(syn.filter(r => r.target === id).length)]], c.synth.targets, 6)
        + '<h4 class="mt16 mb8">' + L('全服累计（只计数，不设奖池）', 'Server total (counter only, no jackpot)') + '</h4><p class="small">' + ['star', 'moon'].map(k => { const j = (c.jackpotPools || {})[k] || {}; return (k === 'star' ? '⭐ ' : '🌙 ') + L('累计 ', 'total ') + num((Y.progress || {})[k] || 0) + ' · ' + (j.enabled ? L('已开启', 'on') : L('未开启', 'off')) + ' · ' + L('门槛 ', 'threshold ') + (j.threshold || '—') + ' · ' + L('剩余 ', 'left ') + (j.count || 0); }).join('<br>') + '</p>'
        + '<h4 class="mt16 mb8">' + L('道具购买记录', 'Purchases') + '</h4>' + table('ybuy', [[L('时间', 'Time'), r => '<span class="tiny">' + ft(r.at) + '</span>'], [L('玩家', 'Player'), r => plainUser(r.uid)], [L('道具', 'Item'), r => { const k = Object.keys(r.used || {})[0]; return (k === 'star' ? '⭐' : '🌙') + ' ×' + r.used[k]; }], [L('消耗币币', 'Coins'), r => num(r.cost)], [L('购买后余额', 'After'), r => r.invAfter != null ? num(r.invAfter) : '—'], [L('测试', 'Test'), r => r.test ? '✓' : '']], buys.slice().reverse(), 10)
        + '<h4 class="mt16 mb8">' + L('奇遇记录（礼物发放）', 'Plays (prizes issued)') + '</h4>' + table('yuse', [[L('时间', 'Time'), r => '<span class="tiny">' + ft(r.at) + '</span>'], [L('玩家', 'Player'), r => plainUser(r.uid)], [L('道具', 'Item'), r => { const k = Object.keys(r.used || {})[0]; return (k === 'star' ? '⭐' : '🌙') + ' ×' + r.used[k]; }], [L('获得礼物', 'Gifts'), r => Object.keys(r.gifts || {}).map(id => { const g = S().gifts.find(x => x.id === id); return (g ? esc(T(g.name)) : id) + '×' + r.gifts[id]; }).join('、')], [L('总价值', 'Value'), r => num(r.reward)], [L('测试', 'Test'), r => r.test ? '✓' : '']], uses.slice().reverse(), 10)
        + '<h4 class="mt16 mb8">' + L('合成记录', 'Fusions') + '</h4>' + table('ysyn', [[L('时间', 'Time'), r => '<span class="tiny">' + ft(r.at) + '</span>'], [L('玩家', 'Player'), r => plainUser(r.uid)], [L('目标', 'Target'), r => { const g = S().gifts.find(x => x.id === r.target); return g ? esc(T(g.name)) : r.target; }], [L('材料总值', 'Materials'), r => num(r.matValue)], [L('成功概率', 'Chance'), r => (r.prob * 100).toFixed(2) + '%'], [L('结果', 'Result'), r => r.success ? '<span class="tag green">' + L('成功', 'Success') + '</span>' : '<span class="tag gray">' + L('失败', 'Failed') + '</span>']], syn.slice().reverse(), 10)
        + '<p class="tiny muted mt8">' + L('超过 12 小时的记录已搬到存档（永久保存，玩家可在游戏里查看更早的记录）。', 'Records older than 12 hours are archived (kept forever; players can load older records in the game).') + '</p>'; }
    if (t === 'tr') { const TR = G.treasure; const itemOf = id => TR.items.find(i => i.id === id); const gname = it => { const g = S().gifts.find(x => x.id === it.giftId); return g ? esc(T(g.name)) : it.giftId; };
      const openR = it => TR.rounds.find(r => r.itemId === it.id && r.status === 'open'); const ppl = r => r ? new Set(TR.entries.filter(e => e.roundId === r.id).map(e => e.uid)).size : 0;
      const bought = TR.gemLog.filter(x => x.kind !== 'refund'), refunded = TR.gemLog.filter(x => x.kind === 'refund'); const drawn = TR.rounds.filter(r => r.status === 'drawn');
      const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0); const inHand = sum(Object.values(TR.gems), v => v);
      const eco = [[L('兑换宝石总数', 'Gems bought'), num(sum(bought, x => x.n))], [L('兑换消耗币币', 'Coins spent on gems'), num(sum(bought, x => x.cost))], [L('已投入宝石', 'Gems put in'), num(sum(TR.entries, e => e.gems))], [L('玩家手上宝石', 'Gems held'), num(inHand)], [L('已退还宝石', 'Gems refunded'), num(sum(refunded, x => x.n))], [L('已开奖轮次', 'Rounds drawn'), num(drawn.length)], [L('已发出礼物总值', 'Prize value paid'), num(sum(drawn, r => (itemOf(r.itemId) || {}).value))], [L('幸运夺宝次数', 'Lucky wins'), num(drawn.filter(r => r.lucky).length)]];
      const cy = C.trCycle(); const board = C.trBoard();
      return head + '<div class="tiles">' + eco.map(([k, v]) => '<div class="tile-s"><div class="row"><span class="small muted">' + k + '</span></div><b class="num">' + v + '</b></div>').join('') + '</div>'
      + '<button class="btn sm mb12 mt12" data-a="trEdit" data-id="">' + icon('plus') + ' ' + L('新增夺宝礼物', 'Add item') + '</button>' + table('tritems', [[L('礼物', 'Gift'), it => { const g = S().gifts.find(x => x.id === it.giftId); return '<div class="row">' + A.giftArt(g.art, 34) + '<b class="small">' + esc(T(g.name)) + '</b></div>'; }], [L('价值', 'Value'), it => num(it.value)], [L('每轮所需', 'Gems / round'), it => num(C.trNeed(it.value)) + ' ' + L('颗', 'gems')], [L('当前进度', 'Progress'), it => { const r = openR(it); return r ? '#' + r.no + ' · ' + r.filled + '/' + r.need + ' (' + Math.floor(r.filled / r.need * 100) + '%)' : '—'; }], [L('当前参与人数', 'Players now'), it => num(ppl(openR(it)))], [L('状态', 'Status'), it => status(it.status === 'on' ? 'active' : 'disabled')], [L('已开奖', 'Drawn'), it => num(TR.rounds.filter(r => r.itemId === it.id && r.status === 'drawn').length)], ['', it => '<button class="btn xs soft" data-a="trEdit" data-id="' + it.id + '">' + L('编辑', 'Edit') + '</button>']], TR.items, 12)
      + '<h4 class="mt16 mb8">' + L('开奖 / 发奖记录', 'Draws & prizes') + '</h4>' + table('trrounds', [[L('礼物', 'Gift'), r => gname(itemOf(r.itemId)) + ' #' + r.no], [L('状态', 'Status'), r => ({ open: L('进行中', 'Open'), drawn: L('已开奖', 'Drawn'), refunded: L('已退还', 'Refunded'), expired: L('已到期（旧）', 'Expired (old)') })[r.status] || r.status], [L('进度', 'Progress'), r => r.filled + '/' + r.need], [L('参与人数', 'Players'), r => num(ppl(r))], [L('得主', 'Winner'), r => r.winner ? plainUser(r.winner) : '—'], [L('得主投入', 'Winner gems'), r => r.winnerGems ? r.winnerGems + ' (' + (r.share * 100).toFixed(1) + '%)' + (r.lucky ? ' 🍀' : '') : '—'], [L('礼物发放', 'Prize'), r => r.status === 'drawn' ? L('已入游戏背包', 'In game backpack') : '—'], [L('时间', 'Time'), r => '<span class="tiny">' + ft(r.drawnAt || r.refundedAt || r.endedAt || r.openedAt) + '</span>']], TR.rounds.slice().reverse(), 10)
      + '<h4 class="mt16 mb8">' + L('参与记录', 'Entries') + '</h4>' + table('trentries', [[L('时间', 'Time'), e => '<span class="tiny">' + ft(e.at) + '</span>'], [L('玩家', 'Player'), e => plainUser(e.uid)], [L('礼物', 'Gift'), e => gname(itemOf(e.itemId)) + ' #' + ((TR.rounds.find(r => r.id === e.roundId) || {}).no || '—')], [L('投入宝石', 'Gems'), e => num(e.gems)]], TR.entries.slice().reverse(), 10)
      + '<h4 class="mt16 mb8">' + L('宝石兑换 / 退还记录', 'Gem exchanges & refunds') + '</h4>' + table('trgems', [[L('时间', 'Time'), x => '<span class="tiny">' + ft(x.at) + '</span>'], [L('玩家', 'Player'), x => plainUser(x.uid)], [L('类型', 'Type'), x => x.kind === 'refund' ? L('退还', 'Refund') : L('兑换', 'Exchange')], [L('宝石', 'Gems'), x => '+' + num(x.n)], [L('消耗币币', 'Coins'), x => x.cost ? num(x.cost) : '—'], [L('兑换后币币', 'Coins after'), x => x.after != null ? num(x.after) : '—']], TR.gemLog.slice().reverse(), 10)
      + '<h4 class="mt16 mb8">' + L('荣耀榜统计（本期）', 'Hall of Glory (this cycle)') + ' <span class="tiny muted">' + new Date(cy.a).toLocaleDateString() + ' – ' + new Date(cy.b - 1).toLocaleDateString() + L(' · 玩家端不显示总值', ' · totals hidden from players') + '</span></h4>' + table('trboard', [[L('排名', 'Rank'), (r, i) => '#' + (board.indexOf(r) + 1)], [L('玩家', 'Player'), r => plainUser(r.uid)], [L('获得礼物', 'Gifts'), r => Object.keys(r.gifts).map(id => { const g = S().gifts.find(x => x.id === id); return (g ? esc(T(g.name)) : id) + ' ×' + r.gifts[id]; }).join('、')], [L('礼物总值', 'Total value'), r => num(r.sum)]], board, 20); }
    if (t === 'rec') { const q = ui.q.grec || {}; let rows = G.records.slice().reverse();
      if (q.user) { const us = Object.values(S().users).filter(u => u.id === q.user || u.username === q.user || u.nickname.includes(q.user) || u.displayId === q.user).map(u => u.id); rows = rows.filter(r => us.includes(r.uid)); }
      if (q.game) rows = rows.filter(r => r.game === q.game); if (q.id) rows = rows.filter(r => r.id === q.id || String(r.round) === q.id); if (q.from) rows = rows.filter(r => r.at >= new Date(q.from + 'T00:00:00+08:00').getTime()); if (q.to) rows = rows.filter(r => r.at <= new Date(q.to + 'T23:59:59+08:00').getTime());
      return head + `<div class="filters"><input class="input sm" id="grU" placeholder="${L('UID / 用户名 / 昵称', 'UID / user / nickname')}" value="${esc(q.user || '')}"><select class="select sm" id="grG"><option value="">${L('全部游戏', 'All games')}</option>${Object.keys(GNAMES).map(x => `<option value="${x}" ${q.game === x ? 'selected' : ''}>${L(...GNAMES[x])}</option>`).join('')}</select><input class="input sm" id="grI" placeholder="${L('记录 ID / 回合', 'Record ID / round')}" value="${esc(q.id || '')}"><input class="input sm" type="date" id="grF" value="${esc(q.from || '')}"><input class="input sm" type="date" id="grT" value="${esc(q.to || '')}"><button class="btn sm" data-a="grQ">${L('查询', 'Search')}</button></div>`
        + table('grec', [[L('时间', 'Time'), r => `<span class="tiny">${ft(r.at)}</span>`], [L('用户', 'User'), r => plainUser(r.uid)], [L('游戏', 'Game'), r => L(...(GNAMES[r.game] || [r.game, r.game]))], [L('记录 / 回合', 'ID / round'), r => `<span class="mono tiny">${r.id}${r.round != null ? ' · ' + r.round : ''}</span>`], [L('消耗', 'Cost'), r => num(r.cost || 0)], [L('奖励', 'Reward'), r => `${r.rewardType === 'gift' ? L('礼物 ', 'Gift ') : ''}${num(r.reward || 0)}`], [L('结算', 'Status'), r => r.status], [L('前 → 后', 'Before → after'), r => r.before != null ? `<span class="tiny">${num(r.before)} → ${num(r.after)}</span>` : '—']], rows, 15); }
    if (t === 'test') { const sim = ui.q.gsim;
      return head + `<section class="card"><h3>${L('概率模拟（不写入任何数据）', 'Odds simulation (no data written)')}</h3><div class="filters"><select class="select sm" id="gsG">${['dww', 'carrot', 'slot', 'yyj'].map(x => `<option value="${x}">${L(...GNAMES[x])}</option>`).join('')}</select><select class="select sm" id="gsN"><option>10000</option><option>100000</option></select><button class="btn sm" data-a="gSim">${L('运行', 'Run')}</button></div>
        ${sim ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('结果', 'Result')}</th><th>${L('次数', 'Count')}</th><th>${L('实测比例', 'Observed')}</th><th>${L('配置比例', 'Configured')}</th></tr></thead><tbody>${Object.keys(sim.out).sort((a, b) => sim.out[b] - sim.out[a]).map(k => `<tr><td>${esc(k)}</td><td class="num">${num(sim.out[k])}</td><td class="num">${(sim.out[k] / sim.n * 100).toFixed(3)}%</td><td class="num">${sim.exp[k] != null ? (sim.exp[k] * 100).toFixed(3) + '%' : '—'}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>
        <section class="card mt12"><h3>${L('一致性检查', 'Consistency check')}</h3><button class="btn sm" data-a="gAudit">${L('检查重复结算 / 测试余额与流水', 'Check duplicates / balances vs ledger')}</button>${ui.q.gaudit ? `<div class="mt8 small">${ui.q.gaudit.length ? ui.q.gaudit.map(esc).join('<br>') : '✔ ' + L('未发现问题', 'No issues found')}</div>` : ''}</section>
        <section class="card mt12"><h3>${L('测试币币', 'Test coins')}</h3><div class="filters"><input class="input sm" id="gsU" placeholder="${L('用户名 / ID', 'Username / ID')}"><input class="input sm" id="gsA" placeholder="1000000" inputmode="numeric"><button class="btn sm" data-a="gSetSim">${L('设置余额', 'Set balance')}</button></div><p class="tiny muted">${L('测试数据与正式用户钱包分开。', 'Test data is separate from real wallets.')}</p></section>`; }
    const players = k => new Set(G.records.filter(r => r.game === k).map(r => r.uid)).size;
    // 每款游戏一张卡片（手机也看得清楚）：状态、开放开关 + 开放时间、参与人数、记录数、当前情况
    return head + '<div class="g-cards">' + Object.keys(GNAMES).map(k => { const c = G.cfg[k]; const at = c.openAt ? new Date(c.openAt - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
      const now = C.gameLive(k) ? '<span class="tag green">' + L('正式运营 · 真实币币', 'Live · real coins') + '</span>' : c.open && c.openAt ? '<span class="tag gold">' + L('定时开放', 'Scheduled') + ' ' + new Date(c.openAt).toLocaleString() + '</span>' : '<span class="tag gold">' + L('仅管理员测试', 'Admins testing') + '</span>';
      return '<div class="g-card"><div class="g-card-h"><b>' + L(...GNAMES[k]) + '</b>' + now + '</div>' +
        '<div class="g-card-row"><label class="small muted">' + L('状态', 'Status') + '</label><select class="select sm" id="gst_' + k + '" data-change="gStatus" data-k="' + k + '">' + [['test', '测试', 'Testing'], ['bug', 'Bug', 'Bug'], ['maint', '维修', 'Maintenance']].map(([v, zh, en]) => '<option value="' + v + '" ' + ((c.status || 'test') === v ? 'selected' : '') + '>' + L(zh, en) + '</option>').join('') + '</select></div>' +
        '<div class="g-card-row"><label class="small muted">' + L('开放', 'Open') + '</label><label class="switch"><input type="checkbox" ' + (c.open ? 'checked' : '') + ' data-change="gOpen" data-k="' + k + '"><span></span></label></div>' +
        '<div class="g-card-row"><label class="small muted">' + L('开放时间', 'Open at') + '</label><input class="input sm" type="datetime-local" id="gat_' + k + '" value="' + (ui.q['gat_' + k] != null ? ui.q['gat_' + k] : at) + '" data-change="gOpenAt" data-k="' + k + '"></div>' +
        '<p class="tiny muted" style="margin:2px 0 6px">' + L('开放时间不填 = 打开开关马上开放；先选时间再打开开关 = 定时开放。', 'Leave empty to open now; pick a time first to schedule.') + '</p>' +
        '<div class="g-card-stats"><span>' + L('参与人数', 'Players') + ' <b>' + num(players(k)) + '</b></span><span>' + L('记录数', 'Records') + ' <b>' + num(G.records.filter(r => r.game === k).length) + '</b></span></div></div>'; }).join('') + '</div>';
  };
  act.gcfgSel = el => { ui.q.gcfg = el.value; render(); };
  act.gcfgSave = el => { let obj; try { obj = JSON.parse(document.getElementById('gcfgTxt').value); } catch (e) { return toast(L('JSON 格式错误', 'Invalid JSON'), 'err'); } if (guard(() => C.setGameConfig(me, el.dataset.k, obj, document.getElementById('gcfgNote').value))) toast(L('已保存，版本已更新', 'Saved; version bumped'), 'ok'); };
  const openAtOf = k => { const i = document.querySelector('[data-change="gOpenAt"][data-k="' + k + '"]'); return i && i.value ? new Date(i.value).getTime() : null; };
  act.gOpen = el => { const at = el.checked ? openAtOf(el.dataset.k) : null; if (!guard(() => C.setGameOpen(me, el.dataset.k, el.checked, at))) el.checked = !el.checked; else { delete ui.q['gat_' + el.dataset.k]; toast(el.checked ? (at && at > Date.now() ? L('已设定定时开放', 'Scheduled') : L('已开放', 'Opened')) : L('已关闭', 'Closed'), 'ok'); } };
  act.gOpenAt = el => { const k = el.dataset.k; ui.q['gat_' + k] = el.value; const c = C.gameCfg()[k]; if (!c.open) return toast(L('已记下开放时间，打开右边的开关就会生效', 'Time saved — switch it on to apply'), 'ok'); guard(() => C.setGameOpen(me, k, true, el.value ? new Date(el.value).getTime() : null)); };
  act.gStatus = el => { if (guard(() => C.setGameStatus(me, el.dataset.k, el.value))) toast(L('状态已更新', 'Status updated'), 'ok'); };
  act.grQ = () => { const v = id => document.getElementById(id).value.trim(); ui.q.grec = { user: v('grU'), game: v('grG'), id: v('grI'), from: v('grF'), to: v('grT') }; ui.page.grec = 1; render(); };
  act.gSim = () => { const g = document.getElementById('gsG').value, n = +document.getElementById('gsN').value; const out = C.simulateGame(g, n); const c = C.gameCfg()[g]; const exp = {};
    const norm = w => { const s = Object.values(w).reduce((a, b) => a + b, 0); Object.keys(w).forEach(k => { exp[k] = w[k] / s; }); };
    if (g === 'dww') { const sp = c.special; const rest = 1 - sp.all - sp.forest - sp.dream; const s = Object.values(c.weights).reduce((a, b) => a + b, 0); Object.keys(c.weights).forEach(k => { exp[k] = c.weights[k] / s * rest; }); exp['★all'] = sp.all; exp['★forest'] = sp.forest; exp['★dream'] = sp.dream; }
    else if (g === 'carrot') norm(c.weights); else if (g === 'yyj') { const w = {}; c.starPool.forEach(([k, v]) => { w[k] = v; }); norm(w); }
    else { const s = Object.values(c.weights).reduce((a, b) => a + b, 0); const p = Object.values(c.weights).map(x => x / s); const three = p.reduce((a, x) => a + x * x * x, 0); const none = 6 * p[0] * p[1] * p[2]; exp.three = three; exp.none = none; exp.two = 1 - three - none; }
    ui.q.gsim = { out, n, exp }; render(); };
  act.gAudit = () => { ui.q.gaudit = C.gameAudit(); render(); };
  act.gSetSim = () => { const u = C.findUser(document.getElementById('gsU').value.trim()); const a = document.getElementById('gsA').value.trim(); if (!u || !/^\d+$/.test(a)) return toast(I.errMsg({ code: 'NOT_FOUND' }), 'err'); if (guard(() => C.setSim(me, u.id, +a))) toast(L('已设置', 'Set'), 'ok'); };
  // 礼物补发
  act.grFind = el => { ui.grant.find = el.value; ui.grant.uid = null; const pos = el.selectionStart; render(); const n = document.getElementById('grFind'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  act.grGq = el => { ui.grant.gq = el.value; const pos = el.selectionStart; render(); const n = document.getElementById('grGq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  act.grUser = el => { ui.grant.uid = el.dataset.id; render(); };
  act.grGift = el => { ui.grant.qty = +((document.getElementById('grQty') || {}).value || ui.grant.qty) || 1; ui.grant.gift = el.dataset.id; render(); };
  act.grMode = el => { ui.grant.qty = +((document.getElementById('grQty') || {}).value || ui.grant.qty) || 1; ui.grant.mode = el.dataset.k; render(); };
  act.grGo = async () => { const q = ui.grant; const qty = (document.getElementById('grQty') || {}).value; const note = ((document.getElementById('grNote') || {}).value || '').trim();
    if (!/^[1-9]\d*$/.test(String(qty || '').trim())) return toast(I.errMsg({ code: 'BAD_QTY' }), 'err'); const g = S().gifts.find(x => x.id === q.gift); const u = user(q.uid);
    if (!(await confirmBox(L(`确定${q.mode === 'send' ? '直接送' : '放进背包'}：「${T(g.name)}」×${qty} 给 ${u.nickname}？`, `${q.mode === 'send' ? 'Send' : 'Put into backpack'} "${T(g.name)}" ×${qty} for ${u.nickname}?`)))) return;
    if (guard(() => C.adminGrantGift(me, q.uid, q.gift, +qty, q.mode, note, rid()))) { toast(L('已补发', 'Granted'), 'ok'); q.qty = 1; render(); } };
  act.trEdit = el => {
    const G = C.ensureGames(); const it = el.dataset.id && G.treasure.items.find(x => x.id === el.dataset.id); const g = it && S().gifts.find(x => x.id === it.giftId);
    const dt = t => { const d = new Date(t + 8 * 3600000); return d.toISOString().slice(0, 16); }; let img = null;
    const ov = modal({ title: it ? L('编辑夺宝礼物', 'Edit item') : L('新增夺宝礼物', 'Add item'), cls: 'wide', body: `<div class="a-form2"><div class="field"><label>${L('名称（中文）', 'Name (zh)')}</label><input class="input" id="te_zh" value="${esc(g ? g.name.zh : '')}"></div><div class="field"><label>Name (EN)</label><input class="input" id="te_en" value="${esc(g ? g.name.en : '')}"></div><div class="field"><label>${L('价值（币币）', 'Value (coins)')}</label><input class="input" id="te_v" value="${it ? it.value : ''}" inputmode="numeric"></div><div class="field"><label>${L('每轮所需宝石（自动）', 'Gems per round (auto)')}</label><input class="input" id="te_th" disabled value="${it ? C.trNeed(it.value) : ''}"></div><p class="tiny muted" style="grid-column:1/-1">${L('常驻礼物，没有上下架时间。修改价值只影响之后的新一轮；进行中的一轮所需数量与中奖权重不变。后台不能指定得主。下架时，进行中的一轮会把宝石退还给参与者。', 'Permanent — no start/end time. Changing the value only affects future rounds; the round in progress keeps its total and weights. Admins cannot pick winners. Taking an item off refunds the gems of its open round.')}</p><div class="field"><label>${L('状态', 'Status')}</label><select class="select" id="te_st"><option value="on" ${!it || it.status === 'on' ? 'selected' : ''}>${L('上架', 'On')}</option><option value="off" ${it && it.status === 'off' ? 'selected' : ''}>${L('下架', 'Off')}</option></select></div><div class="field"><label>${L('礼物图片', 'Image')}</label><input type="file" class="input" id="te_img" accept="image/png,image/webp,image/jpeg"></div></div>`, foot: `<button class="btn" id="te_go">${L('保存', 'Save')}</button>` });
    ov.querySelector('#te_v').addEventListener('input', e => { const v = parseInt(e.target.value, 10); ov.querySelector('#te_th').value = v > 0 ? C.trNeed(v) : ''; });
    ov.querySelector('#te_img').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { img = r.result; }; r.readAsDataURL(f); });
    ov.querySelector('#te_go').addEventListener('click', () => { const v = k => ov.querySelector(k).value.trim(); const ts = s => new Date(s + ':00+08:00').getTime();
      if (guard(() => C.saveTreasureItem(me, { id: it && it.id, zh: v('#te_zh'), en: v('#te_en'), value: parseInt(v('#te_v'), 10), status: v('#te_st'), img }))) { ov._close(); toast(L('已保存', 'Saved'), 'ok'); } });
  };

  /* ---------- 系统与日志 ---------- */
  const MODN = { games: ['游戏', 'Games'], auth: ['登录', 'Sign-in'], users: ['用户', 'Users'], wallet: ['钱包', 'Wallet'], content: ['内容', 'Content'], rooms: ['房间', 'Rooms'], guilds: ['公会', 'Guilds'], shop: ['礼物商城', 'Shop'], events: ['兑换码', 'Codes'], config: ['规则', 'Rules'], privacy: ['隐私', 'Privacy'], admins: ['管理员', 'Admins'], finance: ['财务', 'Finance'], system: ['系统', 'System'] };
  const short = v => v == null ? '' : typeof v === 'object' ? esc(JSON.stringify(v).slice(0, 80)) : esc(v);
  VIEWS.logs = () => {
    const s = S(); const all = sup();
    const list = [['audit', all ? '操作日志' : '我的操作记录', all ? 'Audit log' : 'My activity'], ['system', '系统工具', 'System tools', 0, all]];
    const t = sub('logs', list); const head = tabs('logs', list);
    if (t === 'system') { const off = s.meta.timeOffset;
      return head + `<div class="a-grid2"><section class="card"><h3>${L('模拟时间推进', 'Time travel')} ${sim('演示工具', 'Demo tool')}</h3><p class="small muted">${L('用于测试：10 天未登录需重新登录、商城到期、公会退出暂缓、VIP 周期、兑换码过期。', 'Test re-login, mall expiry, exit deferral, VIP periods and code expiry.')}</p><div class="big-time">${ft(C.now())}</div><div class="tiny muted mb12">${L('偏移', 'Offset')}: ${(off / C.DAY).toFixed(1)} ${L('天', 'days')}</div><div class="row wrap">${[1, 3, 7, 11].map(d => `<button class="btn sm soft" data-a="tt" data-d="${d}">+${d} ${L('天', 'd')}</button>`).join('')}<button class="btn sm ghost" data-a="tt" data-d="0">${L('恢复真实时间', 'Reset')}</button></div></section>
        <section class="card"><h3>${L('演示数据', 'Demo data')}</h3><p class="small muted">${L('重置将清空本机所有用户端与后台数据并恢复初始演示状态（Super Admin：adminyue）。', 'Reset wipes local data and restores the demo (Super Admin: adminyue).')}</p><button class="btn danger sm" data-a="resetAll">${icon('refresh')} ${L('重置演示数据', 'Reset demo data')}</button>
          ${(s.legacyAdmins || []).length ? `<h4 class="mt16 mb8">${L('已停用的旧共用后台账号', 'Retired shared admin logins')}</h4><div class="list">${s.legacyAdmins.map(a => `<div class="li small"><b class="grow">${esc(a.username)}</b><span class="tag gray">${L('已停用', 'Disabled')}</span></div>`).join('')}</div>` : ''}</section></div>
        `; }
    const lq = ui.logQ || {}; const admins = [...new Set(s.audit.map(a => a.admin))];
    let rows = s.audit.filter(a => all ? true : a.admin === me);
    if (all && lq.admin) rows = rows.filter(a => a.admin === lq.admin); if (lq.module) rows = rows.filter(a => (a.module || '') === lq.module);
    return head + `<div class="filters">${all ? `<select class="select sm" id="lg_a" data-change="lgA"><option value="">${L('全部管理员', 'All admins')}</option>${admins.map(a => `<option value="${esc(a)}" ${lq.admin === a ? 'selected' : ''}>${esc(uname(a))}</option>`).join('')}</select>` : ''}<select class="select sm" id="lg_m" data-change="lgM"><option value="">${L('全部模块', 'All modules')}</option>${Object.keys(MODN).map(k => `<option value="${k}" ${lq.module === k ? 'selected' : ''}>${L(...MODN[k])}</option>`).join('')}</select></div>`
      + table('audit', [[L('时间', 'Time'), a => `<span class="tiny">${ft(a.at)}</span>`], [L('管理员', 'Admin'), a => `<b class="small">${esc(uname(a.admin))}</b>`], [L('模块', 'Module'), a => a.module ? L(...(MODN[a.module] || [a.module, a.module])) : `<span class="tiny muted">${L('旧记录', 'legacy')}</span>`], [L('操作', 'Action'), a => `<span class="tag gray">${esc(a.action)}</span>`], [L('对象', 'Target'), a => user(a.target) ? plainUser(a.target) : `<span class="mono tiny">${esc(a.target)}</span>`], [L('结果', 'Result'), a => a.result ? `<span class="tag">${esc(a.result)}</span>` : '—'], [L('金额', 'Amount'), a => a.amount != null ? `<b class="num">${fmtW(a.wallet, a.amount)}</b>` : ''], [L('操作前 → 后', 'Before → after'), a => a.before != null || a.after != null ? `<span class="tiny">${a.wallet ? fmtW(a.wallet, a.before) + ' → ' + fmtW(a.wallet, a.after) : short(a.before) + ' → ' + short(a.after)}</span>` : ''], [L('备注', 'Note'), a => `<span class="tiny">${esc(a.reason || a.note || '')}${a.category ? esc(a.category) : ''}</span>`]], rows, 15);
  };
  act.lgA = el => { ui.logQ = { ...ui.logQ, admin: el.value }; ui.page.audit = 1; render(); };
  act.lgM = el => { ui.logQ = { ...ui.logQ, module: el.value }; ui.page.audit = 1; render(); };
  act.tt = async el => { const d = +el.dataset.d; const r = await confirmBox(L('模拟时间推进', 'Time travel'), d ? L(`将平台时间推进 ${d} 天。`, `Advance platform time by ${d} days.`) : L('恢复真实时间。', 'Reset to real time.')); if (!r) return; if (guard(() => C.adminTx(me, 'super', s => { s.meta.timeOffset = d ? s.meta.timeOffset + d * C.DAY : 0; C.alog(me, 'system', 'time_travel', 'clock', 'ok', { after: { days: d } }); }))) { C.processAutoExits(); toast(L('时间已调整', 'Time adjusted'), 'ok'); } };
  act.resetAll = async () => { const r = await confirmBox(L('重置演示数据', 'Reset demo data'), L('此操作不可撤销。', 'This cannot be undone.'), { danger: true, ok: L('重置', 'Reset') }); if (!r || !sup()) return; C.reset(); sessionStorage.removeItem(AK); localStorage.removeItem('carat_session'); location.hash = ''; location.reload(); };

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    C.load(); C.processAutoExits();
    let tm = 0; C.subscribe(() => { if (tm) return; tm = setTimeout(() => { tm = 0; if (!me) return; if (busyUI()) { pendingRender = true; return; } render(); }, 16); }); // 自动重画：正在输入时延后
    window.addEventListener('storage', e => { if (e.key === 'carat_v1_state') { C.load(); if (me) render(); } });
    document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el) return; const fn = act[el.dataset.a]; if (!fn) return; e.preventDefault(); fn(el, e); });
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter && act[e.target.dataset.enter]) { e.preventDefault(); act[e.target.dataset.enter](e.target); } if (e.key === 'Escape') { const o = [...document.getElementById('modal-root').children].pop(); if (o) o._close(); else act.closeDrawer(); } });
    const tmrs = new Map(); // 每个输入框独立防抖，快速切换输入框时不会丢失前一个框的内容
    document.addEventListener('input', e => { const n = e.target.dataset && e.target.dataset.input; if (n && act[n] && !e.target.closest('.overlay')) { const t = e.target; const key = t.id || n; clearTimeout(tmrs.get(key)); tmrs.set(key, setTimeout(() => { tmrs.delete(key); act[n](t); }, n.startsWith('rw') || n === 'cbF' ? 120 : 250)); } });
    document.addEventListener('change', e => { const n = e.target.dataset && e.target.dataset.change; if (n && act[n] && !e.target.closest('.overlay')) act[n](e.target, e); });
    window.addEventListener('hashchange', () => { if (!me) return; const h = location.hash.replace('#', ''); if (h && h !== ui.mod && MODS.some(m => m[0] === h)) { go(h); render(); } });
    try { const s = JSON.parse(sessionStorage.getItem(AK) || 'null'); if (s && s.uid && Date.now() - s.at < 8 * 3600000) me = s.uid; } catch (e) { /* ignore */ }
    const h = location.hash.replace('#', ''); if (me && h && MODS.some(m => m[0] === h)) { if (sessionOk()) go(h); }
    render();
  });
})();
