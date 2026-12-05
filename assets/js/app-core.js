/* CARAT 用户端核心：路由、外壳、工具、登录、首页、房间、礼物、游戏 */
(function () {
  'use strict';
  const C = window.CaratStore, A = window.CaratArt, I = window.CaratI18n;
  const L = I.L, T = I.T;
  const S = () => C.S;
  const App = window.App = { ui: { homeCat: 'all', chatTab: 'msg', friendTab: 'following', feedFilter: 'all', walletTab: 'coin', ledgerCat: 'all', mallCat: 'frame', guildTab: 'members', fanTab: 'mine', sel: new Set() }, pages: {}, actions: {}, me: null };
  const ui = App.ui, act = App.actions;

  /* ---------- helpers ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const user = id => S().users[id];
  const meU = () => S().users[App.me];
  const rm = c => 'RM' + (c / 100).toFixed(2);
  const num = n => Number(n || 0).toLocaleString('en-US');
  const rid = () => 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function ago(ts) {
    const d = C.now() - ts, m = 60000;
    if (d < m) return L('刚刚', 'just now');
    if (d < 60 * m) return L(Math.floor(d / m) + ' 分钟前', Math.floor(d / m) + 'm ago');
    if (d < 24 * 60 * m) return L(Math.floor(d / 3600000) + ' 小时前', Math.floor(d / 3600000) + 'h ago');
    if (d < 48 * 60 * m) return L('昨天', 'yesterday');
    const dt = new Date(ts); return `${dt.getMonth() + 1}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  const fullTime = ts => { const d = new Date(ts); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  function dur(ms) {
    if (ms === Infinity) return L('永久', 'Permanent');
    const d = Math.floor(ms / C.DAY), h = Math.floor((ms % C.DAY) / 3600000), mi = Math.floor((ms % 3600000) / 60000);
    return d ? L(`${d}天${h}小时`, `${d}d ${h}h`) : L(`${h}小时${mi}分`, `${h}h ${mi}m`);
  }
  const isOnline = id => { const u = user(id); if (!u) return false; if (id === App.me) return true; return u.online && !(u.invisible && C.vipLevel(id)); };
  function ava(id, size = 40, o = {}) {
    const u = user(id); if (!u) return '';
    const eq = o.frame === false ? {} : C.equippedOf(id);
    const inner = u.avatarImg ? `<img src="${u.avatarImg}" alt="">` : A.avatar(u.avatarSeed, size);
    const hf = o.frame !== false && size >= 28 && hostLv(id) >= 1; // 主播 Lv.1：初声花环头像框
    const df = eq.frame && eq.frame.deco && eq.frame.art ? eq.frame.art.main : null; // 装饰商城头像框（中央透明，按原比例围在头像外）
    return `<span class="ava-wrap ${hf ? 'has-hf' : ''} ${df ? 'has-df' : ''}" ${o.link === false ? '' : `data-a="profile" data-id="${id}"`} style="width:${size}px;height:${size}px"><span class="ava${o.blur ? ' blur' : ''}" style="${df ? avaInRing(df, size) : `width:${size}px;height:${size}px`}">${inner}</span>${hf && !df ? '<img class="host-frame" src="assets/host/item1.webp" alt="">' : ''}${df ? `<img class="deco-frame" src="${df}" alt=""${frameStyle(df)}>` : eq.frame ? `<i class="frame" style="--fc:${eq.frame.color}"></i>` : ''}${o.dot && isOnline(id) ? '<i class="online-dot"></i>' : ''}${size >= 40 && pendantOf(id) ? `<img class="pendant" src="${pendantOf(id)}" alt="" title="${L('小兔赖着你', 'Bunny Cuddle')}">` : ''}</span>`;
  }
  // ===== 装饰商城：聊天气泡 / 聊天尾灯 =====
  const DECO_AR = { emerald_blossom: [1.189, 6.53], sakura_story: [1.247, 7.138], celestial_dream: [1.151, 7.05], crystal_frost: [1.165, 7.47], creamy_teddy: [1.163, 6.709], bunny_wish: [1.207, 6.451], ocean_dream: [1.151, 7.277], rose_promise: [1.078, 7.53], butterfly_waltz: [1.178, 6.951], angel_heart: [1.149, 7.662] };
  const DECO_DARK = { celestial_dream: true }; // 深色气泡用浅色字
  function decoBubble(uid, inner, text, cls) { const it = C.equippedOf(uid).bubble; if (!it || !it.deco) return null; return bubbleFor(it, inner, text, cls); }
  App.decoBubbleOf = (it, text) => bubbleFor(it, esc(text), text, 'rm-bubble');
  function bubbleFor(it, inner, text, cls) { const ar = DECO_AR[it.theme] || [1.2, 7]; const ink = DECO_DARK[it.theme] ? ' dbub-dark' : '';
    const t = String(text || ''); const len = [...t].reduce((a, ch) => a + (/[\u0000-\u00ff]/.test(ch) ? 0.55 : 1), 0);
    const base = 'assets/decorations/chat-bubbles/chat_bubble_' + it.theme;
    if (len <= 7 && !/\n/.test(t) && !/rm-quote/.test(inner)) { const w = Math.round(Math.min(168, Math.max(84, 30 + len * 19))); // 扣掉两边装饰（约 32%）后，整句一定放得下 // 短消息：短版，宽高比例永远跟原图一样（不变形）
      return `<div class="${cls} dbub dbub-s${ink}" style="background-image:url('${base}_short.png');--ar:${ar[0]};width:${w}px">${inner}</div>`; }
    if (false) return `<div class="${cls} dbub dbub-l${ink}" style="background-image:url('${base}_mid.png');--car:${(ar[1] * 0.3).toFixed(3)}"><i class="dbl dbl-l" style="background-image:url('${base}_capL.png')"></i><i class="dbl dbl-r" style="background-image:url('${base}_capR.png')"></i><span class="dbt">${inner}</span></div>`; // 一行的长消息：长版三段式（两端装饰与中间等高，不变形）
    return `<div class="${cls} dbub dbub-m${ink}" style="border-image-source:url('${base}_short.png')"><span class="dbt">${inner}</span></div>`; } // 多行：短版做九宫格（四角装饰按原比例，只有边线与底色延伸）
  App.decoBubble = decoBubble;
  // 每个头像框中间圆洞的位置与大小都不同（量图得到：圆心 cx/cy、半径 r 以图宽为单位、图高/图宽 ar）→ 各自对准头像；头像比圆洞大 6%，边缘藏在框下
  const FRAME_FIT = {"angel_heart":[0.4832,0.5274,0.308,1.0602],"bunny_wish":[0.5781,0.4668,0.2892,1.0378],"butterfly_waltz":[0.463,0.4304,0.3061,1.06],"celestial_dream":[0.5138,0.4861,0.2652,0.9804],"creamy_teddy":[0.4479,0.4605,0.3193,1.0103],"crystal_frost":[0.4784,0.4972,0.3142,1.0201],"emerald_blossom":[0.5879,0.4634,0.3099,1.0962],"ocean_dream":[0.4684,0.4085,0.2532,0.9739],"rose_promise":[0.5177,0.4501,0.3347,1.1073],"sakura_story":[0.5292,0.4993,0.3018,0.9283]};
  const FR_W = 1.36; // 框的宽度 = 头像位置的 136%（跟以前一样，不会压到旁边的字）
  const fitOf = src => FRAME_FIT[(String(src).match(/avatar_frame_([a-z_]+)[.]png/) || [])[1]];
  function frameStyle(src) { const f = fitOf(src); return f ? ` style="height:auto"` : ''; } // 保持原图比例，置中
  function avaInRing(src, S) { const f = fitOf(src); if (!f) return `width:${S}px;height:${S}px`; // 头像缩到框的内圈大小（大 6% 让边缘藏在框下），圆心对准内圈圆心
    const W = FR_W * S, H = W * f[3]; const x = S / 2 - W / 2 + f[0] * W, y = S / 2 - H / 2 + f[1] * H; const d = Math.min(S, 2 * f[2] * W * 1.06);
    return `position:absolute;width:${d.toFixed(1)}px;height:${d.toFixed(1)}px;left:${(x - d / 2).toFixed(1)}px;top:${(y - d / 2).toFixed(1)}px`; }
  function decoTail(uid) { const it = C.equippedOf(uid).chattail; return it && it.deco && it.art ? `<img class="deco-tail t-${it.theme}" src="${it.art.main}" alt="" loading="lazy">` : ''; }
  App.decoTail = decoTail;
  App.nameCard = (uid, nc) => { const u = user(uid); const on = isOnline(uid); const sx = u.gender === 'female' ? '♀' : u.gender === 'male' ? '♂' : '';
    return `<div class="ncard t-${nc.theme}" style="background-image:url('${nc.art.main}')"><div class="nc-ava">${ava(uid, 64, { link: false })}<i class="nc-dot ${on ? 'on' : ''}"></i></div>
      <div class="nc-f nc-name"><b>${esc(u.nickname)}</b>${sx ? `<i class="nc-sx ${u.gender}">${sx}</i>` : ''}</div><div class="nc-f nc-id">ID ${esc(u.displayId || '')}</div><div class="nc-f nc-lv">${lvPill(uid)}${vipPill(uid)}${App.hostBadge ? App.hostBadge(uid) : ''}</div>
      <div class="nc-f nc-sig">${esc(u.signature || L('这个人很神秘，还没有签名', 'No signature yet'))}</div></div>`; };
  function pendantOf(id) { const p = (S().pendants || {})[id]; return p && p.until > C.now() ? p.img : null; }
  App.pendantOf = pendantOf;
  const lvPill = id => { const u = user(id); return u ? A.wealthPill(C.levelOf(u.giftSpent).level) : ""; };
  const vipPill = id => { const v = C.vipLevel(id); return v ? `<span class="vip">♛ VIP${v}</span>` : ''; };
  const gMark = id => { const g = user(id).gender; return g ? `<span class="gender ${g}">${g === 'F' ? '♀' : '♂'}</span>` : ''; };
  const pend = () => ''; // 玩家端不展示「待确认」等开发标记（实现状态见开发报告）
  const sim = () => '';
  const icon = A.icon;
  const gift = id => S().gifts.find(g => g.id === id);
  const roomOf = id => S().rooms.find(r => r.id === id);
  /* 主播等级（只有公会成员）与收藏等级：徽章与奖励 */
  const hostLv = id => (C.hostLevel ? C.hostLevel(id) : 0);
  const hostBadge = id => { const lv = hostLv(id); return lv ? `<span class="host-pill" title="${L('主播等级', 'Host level')}"><img src="assets/host/lv${lv}.webp" alt="">Lv.${lv}</span>` : ''; };
  const collBadge = (id, click) => { if (!C.collLevel) return ''; const c = C.collLevel(id); return c.level ? `<span class="coll-pill" ${click === false ? '' : `data-a="collDetail" data-id="${id}"`} title="${L('收藏等级', 'Collection level')}"><img src="assets/collection/shoucang${c.level}.png" alt="">Lv.${c.level}</span>` : ''; };
  Object.assign(App, { hostLv, hostBadge, collBadge });
  const back = (title, right = '') => `<header class="page-h"><button class="icon-btn" data-a="back">${icon('back')}</button><h2>${title}</h2><div class="row">${right}</div></header>`;
  Object.assign(App, { esc, user, meU, rm, num, rid, ago, fullTime, dur, ava, lvPill, vipPill, gMark, pend, sim, isOnline, back, gift, roomOf, L, T, icon });

  /* ---------- toast / modal ---------- */
  function toast(msg, kind = '') { const root0 = document.getElementById('toast-root'); if (root0 && [...root0.children].some(x => x.textContent === String(msg))) return; const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; document.getElementById('toast-root').appendChild(t); setTimeout(() => t.remove(), 2400); }
  function modal({ title = '', body = '', foot = '', cls = '', sheet = false, closable = true, id = '', onClose }) {
    const root = document.getElementById('modal-root');
    if (id) { const old = document.getElementById(id); if (old) old.remove(); }
    const ov = document.createElement('div'); ov.className = 'overlay' + (sheet ? ' sheet' : ''); if (id) ov.id = id;
    ov.innerHTML = `<div class="modal ${cls}" role="dialog">${title || closable ? `<div class="modal-h"><h3>${title}</h3>${closable ? `<button class="icon-btn" data-a="closeModal" aria-label="close">${icon('x')}</button>` : ''}</div>` : ''}<div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
    ov._close = () => { ov.remove(); onClose && onClose(); };
    if (!closable) ov.dataset.sticky = '1';
    if (closable) ov.addEventListener('mousedown', e => { if (e.target === ov) ov._close(); });
    root.appendChild(ov); return ov;
  }
  const closeAll = () => [...document.getElementById('modal-root').children].forEach(o => { if (o.dataset.sticky) return; o._close ? o._close() : o.remove(); });
  function confirmBox(msg, { danger = false, ok = L('确定', 'OK'), title = L('请确认', 'Please confirm') } = {}) {
    return new Promise(res => {
      const ov = modal({ title, body: `<p style="margin:0 0 4px">${msg}</p>`, foot: `<button class="btn ghost" data-r="0">${L('取消', 'Cancel')}</button><button class="btn ${danger ? 'danger' : ''}" data-r="1">${ok}</button>`, onClose: () => res(false) });
      ov.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => { const v = b.dataset.r === '1'; ov.remove(); res(v); }));
    });
  }
  function guard(fn) { try { const r = fn(); return r === undefined ? true : r; } catch (e) { console.warn(e); toast(I.errMsg(e), 'err'); return false; } }
  let busyUntil = 0;
  function once(fn) { if (Date.now() < busyUntil) return false; busyUntil = Date.now() + 500; return guard(fn); } // 防重复提交
  Object.assign(App, { toast, modal, closeAll, confirmBox, guard, once });
  act.closeModal = el => { const o = el.closest('.overlay'); o && o._close(); };
  act.back = () => { if (history.length > 1) history.back(); else go('home'); };
  act.go = el => { if (el.dataset.to === 'admin') { location.href = 'admin.html'; return; } go(el.dataset.to); };
  act.profile = el => { closeAll(); go('user/' + el.dataset.id); };
  act.lang = () => { I.setLang(I.lang === 'zh' ? 'en' : 'zh'); render(); toast(L('已切换为中文', 'Switched to English')); };

  /* ---------- session ---------- */
  const SK = 'carat_session';
  function getSession() { try { return JSON.parse(localStorage.getItem(SK) || sessionStorage.getItem(SK) || 'null'); } catch (e) { return null; } }
  function setSession(uidv, remember) { const s = JSON.stringify({ uid: uidv, remember, at: Date.now() }); (remember ? localStorage : sessionStorage).setItem(SK, s); }
  function clearSession() { localStorage.removeItem(SK); sessionStorage.removeItem(SK); }
  App.logout = () => { const u = meU(); if (u) C.tx(() => { S().users[App.me].online = false; }); App.me = null; clearSession(); window.CaratCloud && window.CaratCloud.signOut(); closeAll(); location.hash = ''; renderAuth('login'); };

  /* ---------- routing ---------- */
  function parse() { const h = location.hash.replace(/^#\/?/, '') || 'home'; const [name, ...rest] = h.split('/'); return { name, arg: decodeURIComponent(rest.join('/')) }; }
  function go(path) { if (location.hash === '#/' + path) render(true); else location.hash = '#/' + path; }
  App.go = go; App.parse = parse;

  const TABS = [['home', 'home', '首页', 'Home'], ['chat', 'chat', '聊天与好友', 'Chats'], ['feed', 'feed', '动态', 'Moments'], ['me', 'me', '我', 'Me']];
  // 金钱诱惑：后台开放后所有人可见；未开放时只有 Super Admin 看得到（测试）
  const tabsNow = () => (App.me && C.workOpenFor && C.workOpenFor(App.me)) ? [TABS[0], TABS[1], TABS[2], ['money', 'money', '金钱诱惑', 'Money'], TABS[3]] : TABS;
  const MONEY_IC = '<svg class="ic money-ic" viewBox="0 0 32 32" aria-hidden="true"><path d="M10.5 9.5C9 4.5 10 1.6 11.9 1.9c1.9.3 2.3 3.7 1.6 7.6M21.5 9.5c1.5-5 .5-7.9-1.4-7.6-1.9.3-2.3 3.7-1.6 7.6" fill="#FFF8EC" stroke="currentColor" stroke-width="1.4"/><circle cx="16" cy="18.5" r="11" fill="#F6D77E" stroke="currentColor" stroke-width="1.6"/><circle cx="16" cy="18.5" r="8" fill="none" stroke="#C99A35" stroke-width="1.2" opacity=".8"/><path d="M11.6 17.2l2.1-2.6h4.6l2.1 2.6L16 23.6z" fill="#8FD0A8" stroke="#3E7A52" stroke-width="1.1" stroke-linejoin="round"/><path d="M11.6 17.2h8.8M13.7 14.6l1 2.6 1.3 6.4 1.3-6.4 1-2.6" fill="none" stroke="#E9F7EE" stroke-width=".8"/></svg>';
  const navIc = ic => ic === 'money' ? MONEY_IC : icon(ic);
  function unreadNotifs() { return (S().notifications[App.me] || []).filter(n => !n.read).length; }
  function unreadChats() {
    return S().dms.filter(d => d.users.includes(App.me)).reduce((s, d) => { const m = C.convMeta(App.me, d.id); return s + d.msgs.filter(x => x.from !== App.me && x.at > Math.max(m.readAt, m.deletedBefore)).length; }, 0);
  }
  function shell(page, r) {
    const tab = page.tab || r.name; const u = meU(); const inRoom = r.name === 'room';
    const badge = t => { const n = t === 'chat' ? unreadChats() : t === 'feed' ? unreadNotifs() : 0; return n ? `<i class="dot">${n > 99 ? '99+' : n}</i>` : ''; };
    const nav = tabsNow().map(([k, ic, zh, en]) => `<a href="#/${k}" class="nav-i ${tab === k ? 'on' : ''}"><span class="nav-ic">${navIc(ic)}${badge(k)}</span><span>${L(zh, en)}</span></a>`).join('');
    const ME_SEC = ['host', 'me', 'wallet', 'gifts', 'guild', 'tasks', 'visitors', 'settings', 'mall', 'vip', 'badges', 'fanmedals', 'roommedals', 'edit', 'features'];
    const inMe = ME_SEC.includes(r.name); const g = C.guildOf(App.me); const nUnread = unreadNotifs();
    const sub = [['me', 'me', '我的主页', 'My profile'], ['wallet', 'wallet', '钱包', 'Wallet'], ['gifts', 'gift', '礼物展馆', 'Gift hall'], ['guild', 'shield', '我的公会', 'My guild'], ...(g ? [['tasks', 'task', '任务中心', 'Tasks']] : []), ['visitors', 'eye', '我的访客', 'Visitors'], ['mall', 'shop', '商城', 'Mall'], ['vip', 'crown', 'VIP 特权', 'VIP'], ['badges', 'badge', '成就勋章', 'Badges'], ['settings', 'settings', '设置', 'Settings']];
    const topbar = `<header class="topbar"><a href="#/home" class="tb-logo">${A.logoDiamond(40)}<div><b>Carat</b><span>${L('克 拉 岛', 'C A R A T')}</span></div></a>
        <nav class="tb-nav">${tabsNow().map(([k, ic, zh, en]) => `<a href="#/${k}" class="tb-i ${tab === k ? 'on' : ''}">${navIc(ic)}<span>${L(zh, en)}</span>${badge(k)}</a>`).join('')}</nav>
        <div class="tb-search">${icon('search')}<input id="tbQ" placeholder="${L('搜索房间名 / 房间 ID', 'Search rooms / ID')}" data-enter="tbSearch"></div>
        <div class="tb-icons"><button class="icon-btn" data-a="go" data-to="notices" title="${L('通知', 'Notices')}">${icon('bell')}${nUnread ? `<i class="dot">${nUnread}</i>` : ''}</button>
          <div class="lang-seg"><button class="${I.lang === 'zh' ? 'on' : ''}" data-a="setLang" data-l="zh">中</button><button class="${I.lang === 'en' ? 'on' : ''}" data-a="setLang" data-l="en">EN</button></div></div></header>`;
    const subnav = `<aside class="subnav">${sub.map(([k, ic, zh, en]) => `<a href="#/${k}" class="sn-i ${r.name === k ? 'on' : ''}">${icon(ic)}<span>${L(zh, en)}</span></a>`).join('')}<div class="sn-art">${A.giftArt('ring', 70)}</div></aside>`;
    return `<div class="shell ${inRoom ? 'in-room' : ''} ${inMe ? 'sec-me' : ''} page-${r.name}">
      ${topbar}
      <aside class="side">
        <div class="side-logo">${A.logoDiamond(30)}<b>Carat</b><span>${L('克拉岛', 'Carat Isle')}</span></div>
        <nav class="side-nav">${nav}</nav>
        <div class="side-wallet" data-a="go" data-to="wallet">
          <div class="row between"><span class="small muted">${L('克拉金', 'Carat Gold')}</span><b class="num">${rm(u.rmCents)}</b></div>
          <div class="row between"><span class="small muted">${L('币币', 'Coins')}</span><b class="num">${num(u.coins)}</b></div>
        </div>
        <div class="side-me" data-a="go" data-to="me">${ava(App.me, 34, { link: false })}<div class="grow"><div class="b ellipsis">${esc(u.nickname)}</div><div class="tiny muted">ID ${u.displayId}</div></div></div>
        <button class="side-lang" data-a="lang">${icon('globe')}<span>${I.lang === 'zh' ? 'English' : '中文'}</span></button>
      </aside>
      <main class="main" id="main">${page.render(r.arg)}</main>
      ${inRoom ? '' : `<aside class="rpanel">${rightPanel(r)}</aside>`}
      <nav class="tabbar">${nav}</nav>
    </div>`;
  }
  function rightPanel(r) {
    const u = meU(); const g = C.guildOf(App.me);
    const friends = S().follows.filter(f => f.from === App.me && C.isFriend(App.me, f.to)).map(f => f.to);
    const onl = friends.filter(isOnline);
    const notifs = (S().notifications[App.me] || []).slice(0, 4);
    return `<div class="rp-card wallet-mini">
        <div class="row between"><b>${L('我的钱包', 'My Wallet')}</b><a href="#/wallet" class="small">${L('详情', 'Details')} ›</a></div>
        <div class="wm-row gold"><span>${A.icon('wallet')} ${L('克拉金', 'Carat Gold')}</span><b class="num">${rm(u.rmCents)}</b></div>
        <div class="wm-row green"><span>${A.icon('diamond')} ${L('币币', 'Coins')}</span><b class="num">${num(u.coins)}</b></div>
        <div class="row mt8"><button class="btn sm grow" data-a="openRecharge">${L('充值', 'Top up')}</button><button class="btn sm ghost grow" data-a="openWithdraw">${L('提现', 'Withdraw')}</button></div>
        <button class="rd-banner" data-a="openRedeem"><span class="rd-ic">${A.icon('ticket')}</span><span class="grow"><b>${L('兑换码', 'Redeem code')}</b><i>${L('有兑换码？点这里领取奖励', 'Have a code? Tap to claim rewards')}</i></span><span class="rd-go">${L('去兑换', 'Redeem')} ›</span></button>
      </div>
      <div class="rp-card"><div class="row between mb8"><b>${L('在线好友', 'Friends Online')}</b><span class="small muted">${onl.length}/${friends.length}</span></div>
        ${onl.length ? onl.slice(0, 6).map(fid => { const f = user(fid); const room = f.roomId && roomOf(f.roomId); const hideRoom = f.invisible && C.vipLevel(fid) && S().config.vipHideRoom; return `<div class="rp-friend">${ava(fid, 36, { dot: true })}<div class="grow"><div class="b ellipsis">${esc(f.nickname)}</div><div class="tiny muted ellipsis">${room && !hideRoom ? L('在 ', 'In ') + esc(T(room.name)) : L('在线', 'Online')}</div></div>${room && !hideRoom ? `<button class="btn xs soft" data-a="enterRoom" data-id="${room.id}">${L('进入', 'Join')}</button>` : `<button class="btn xs ghost" data-a="openDm" data-id="${fid}">${L('聊天', 'Chat')}</button>`}</div>`; }).join('') : `<div class="small muted">${L('暂时没有在线好友', 'No friends online')}</div>`}
      </div>
      <div class="rp-card"><div class="row between mb8"><b>${L('最新通知', 'Latest Notices')}</b><a href="#/notices" class="small">${L('全部', 'All')} ›</a></div>${notifs.length ? notifs.map(n => `<div class="rp-notif ${n.read ? '' : 'unread'}">${notifText(n)}<div class="tiny muted">${ago(n.at)}</div></div>`).join('') : `<div class="small muted">${L('暂无通知', 'No notices')}</div>`}</div>
      <div class="rp-foot tiny muted">Carat 克拉岛</div>`;
  }
  const roleName = r => ({ leader: L('会长', 'Leader'), vice: L('副会长', 'Vice'), admin: L('管理员', 'Admin'), member: L('成员', 'Member') })[r] || '';
  App.roleName = roleName;
  function notifText(n) {
    const f = n.from ? `<b>${esc(user(n.from) ? user(n.from).nickname : '')}</b>` : '';
    switch (n.type) {
      case 'mention': return L(`${f} 在动态中 @了你`, `${f} mentioned you in a moment`);
      case 'pinnedPost': return L(`置顶好友 ${f} 发布了新动态`, `Pinned friend ${f} posted a new moment`);
      case 'takedown': return `<span style="color:var(--red)">${L('你的动态因违规已被下架', 'Your moment was taken down for violating rules')}</span>${n.reason ? '：' + esc(n.reason) : ''}`;
      case 'comment': return L(`${f} 评论了你的动态`, `${f} commented on your moment`);
      case 'follow': return L(`${f} 关注了你`, `${f} followed you`);
      default: return esc(T(n.text));
    }
  }
  App.notifText = notifText;

  /* ---------- render ---------- */
  let raf = 0;
  /* 打字时不要重画页面（别人一有动作就会更新，会打断中文输入法、清掉正在打的字）：等打完 / 离开输入框再更新 */
  let composing = false, heldRender = false;
  const typing = () => { if (App.picking) return true; const ae = document.activeElement; if (!ae || !document.getElementById('app').contains(ae)) { composing = false; return false; } const isField = ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT'; if (!isField) composing = false; if (composing) return true; const t = (ae.type || '').toLowerCase(); const field = ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'button', 'submit', 'range'].includes(t)); return field && !!ae.closest('[data-hold], .page.form, .edit-page') || (field && parse().name === 'edit'); };
  document.addEventListener('compositionstart', () => { composing = true; }, true);
  document.addEventListener('compositionend', () => { composing = false; if (heldRender) { heldRender = false; schedule(); } }, true);
  document.addEventListener('focusout', () => { composing = false; setTimeout(() => { if (heldRender && !typing()) { heldRender = false; schedule(); } }, 0); }, true); // 离开输入框一定解除（安卓输入法有时不会结束输入状态）
  // 2026-12-05 玩家反映「动态有时候按不到」：按下去还没放开时刚好有同步重画 → 按钮被换掉、点击失效。按住时先不重画，放开后再画（最多等 3 秒）
  let pressAt = 0; const pressing = () => pressAt && Date.now() - pressAt < 3000;
  document.addEventListener('pointerdown', () => { pressAt = Date.now(); }, true);
  const release = () => { if (!pressAt) return; pressAt = 0; setTimeout(() => { if (heldRender && !typing()) { heldRender = false; schedule(); } }, 60); };
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, release, true));
  function schedule() { if (raf) return; const wait = typeof animBusy !== 'undefined' && animBusy ? 400 : 16; raf = setTimeout(() => { raf = 0; if (!App.me) return; if (typing() || pressing()) { heldRender = true; if (pressing()) setTimeout(() => { if (heldRender && !pressing() && !typing()) { heldRender = false; schedule(); } }, 3100); return; } render(); }, wait); }
  App.schedule = schedule;
  function render(routeChanged) {
    const root = document.getElementById('app');
    if (!App.me) return;
    const u = meU(); if (!u || u.status === 'banned') { App.logout(); return; }
    C.sweepExpired(App.me);
    const r = parse(); const page = App.pages[r.name] || App.pages.home;
    document.body.classList.toggle('in-room', r.name === 'room'); // 手机：房间铺满一屏
    // preserve inputs / scroll
    const keep = {}; root.querySelectorAll('#main input[id], #main textarea[id]').forEach(el => { if (el.type !== 'file' && el.type !== 'checkbox') keep[el.id] = el.value; });
    const ae = document.activeElement; const focusId = ae && ae.id && root.contains(ae) ? ae.id : null;
    let sel = null; try { sel = focusId && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null; } catch (e) { /* ignore */ }
    const scrolls = {}; root.querySelectorAll('[data-scroll]').forEach(el => { scrolls[el.dataset.scroll] = { top: el.scrollTop, atBottom: el.scrollHeight - el.scrollTop - el.clientHeight < 40 }; });
    const html = shell(page, r); let keptEl = null;
    // 正在打字的输入框（例如厅里聊天）保留原来那一个，只换掉其他部分：不然手机键盘会一直关了又开、画面一直闪
    if (!routeChanged && focusId && ae.isConnected && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) { try { const tpl = document.createElement('div'); tpl.innerHTML = html; const nk = tpl.querySelector('#' + CSS.escape(focusId)); if (nk && nk.tagName === ae.tagName && keepPatch(root, tpl, ae, nk)) keptEl = ae; } catch (e) { keptEl = null; } }
    if (!keptEl) root.innerHTML = html;
    if (!routeChanged) { Object.keys(keep).forEach(k => { const el = document.getElementById(k); if (el && el !== keptEl && !el.dataset.nokeep) el.value = keep[k]; }); }
    if (focusId && !routeChanged && !keptEl) { const el = document.getElementById(focusId); if (el) { el.focus(); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* ignore */ } } }
    root.querySelectorAll('[data-scroll]').forEach(el => { const s = scrolls[el.dataset.scroll]; const stick = el.dataset.stick === 'bottom'; if (stick && (!s || s.atBottom || routeChanged)) el.scrollTop = el.scrollHeight; else if (s && !routeChanged) el.scrollTop = s.top; });
    if (routeChanged) window.scrollTo(0, 0);
    page.after && page.after(r.arg, routeChanged);
    fxChecks();
    document.title = (page.title ? page.title() + ' · ' : '') + 'Carat 克拉岛';
  }
  App.render = render;
  // 沿着「根 → 输入框」这一条路径更新：路径上的元素留着（只同步属性），旁边的全部换成新的；输入框本身完全不动
  function keepPatch(oldP, newP, K, NK) {
    let oc = K; while (oc && oc.parentNode !== oldP) oc = oc.parentNode; let nc = NK; while (nc && nc.parentNode !== newP) nc = nc.parentNode;
    if (!oc || !nc || (oc === K) !== (nc === NK) || oc.tagName !== nc.tagName) return false;
    Array.from(oldP.childNodes).forEach(n => { if (n !== oc) oldP.removeChild(n); });
    const kids = Array.from(newP.childNodes), i = kids.indexOf(nc); kids.slice(0, i).forEach(n => oldP.insertBefore(n, oc)); kids.slice(i + 1).forEach(n => oldP.appendChild(n));
    if (oc === K) return true;
    Array.from(oc.attributes).forEach(a => { if (!nc.hasAttribute(a.name)) oc.removeAttribute(a.name); }); Array.from(nc.attributes).forEach(a => { if (oc.getAttribute(a.name) !== a.value) oc.setAttribute(a.name, a.value); });
    return keepPatch(oc, nc, K, NK);
  }
  // 别人的特效 / 飘屏 / 管理员通知：一收到新数据就检查，不等页面重画（打字时也看得到）
  let fxTm = 0; function fxChecks() { try { checkBroadcast(); checkRemoteGifts(); checkAdminNotif(); } catch (e) { console.warn(e); } }
  C.subscribe(() => { if (fxTm || !App.me) return; fxTm = setTimeout(() => { fxTm = 0; fxChecks(); }, 60); });

  /* ---------- auth screens ---------- */
  function splash(then) {
    document.getElementById('app').innerHTML = `<div class="splash"><div class="splash-in">${A.emblem(150)}<h1>Carat</h1><p class="splash-zh">${L('克拉岛', 'Carat Isle')}</p><p class="splash-sub">${L('遇见更好的你 ♡', 'Meet a better you ♡')}</p><div class="splash-dots"><i></i><i></i><i></i></div></div></div>`;
    setTimeout(then, 1500);
  }
  function renderAuth(mode = 'login', notice = '') {
    const cfg = S().config;
    const demo = [['aina', 'Aina · 房主/会长/VIP', 'Aina · owner/leader/VIP'], ['kyo', 'Kyo · 副会长', 'Kyo · vice leader'], ['han', 'Han · 无公会', 'Han · no guild'], ['test', '新岛民 · 首次登录', 'Newbie · first login']];
    document.getElementById('app').innerHTML = `<div class="auth">
      <div class="auth-art"><div class="auth-art-in">${A.emblem(190)}<h1>Carat</h1><p>${L('克拉岛 · 遇见更好的你 ♡', 'Carat Isle · Meet a better you ♡')}</p><div class="auth-feats"><span>${L('文字语音厅', 'Text party rooms')}</span><span>${L('礼物与勋章', 'Gifts & medals')}</span><span>${L('公会与好友', 'Guilds & friends')}</span></div></div></div>
      <div class="auth-panel"><div class="auth-card">
        <div class="row between"><div class="row">${A.logoDiamond(26)}<b class="auth-brand">Carat</b></div><button class="chip" data-a="authLang">${icon('globe')} ${I.lang === 'zh' ? 'EN' : '中文'}</button></div>
        ${notice ? `<div class="notice-bar mt12">${icon('info')}<span>${notice}</span></div>` : ''}
        ${mode === 'login' ? `
        <h2>${L('欢迎回到克拉岛', 'Welcome back')}</h2>
        <div class="field"><label>${L('用户名 / ID', 'Username / ID')}</label><input class="input" id="lg_user" autocomplete="username" placeholder="${L('输入用户名或数字 ID', 'Username or numeric ID')}"></div>
        <div class="field"><label>${L('密码', 'Password')}</label><input class="input" id="lg_pw" type="password" autocomplete="current-password" placeholder="••••••" data-enter="doLogin"></div>
        <div class="row between mb12"><label class="check"><input type="checkbox" id="lg_rem" checked> ${L('记住我', 'Remember me')}</label><button class="small b" style="color:var(--forest)" data-a="forgotPw">${L('忘记密码？', 'Forgot password?')}</button></div>
        <button class="btn forest lg block" data-a="doLogin">${L('登录', 'Log in')}</button>
        ${cfg.registrationOpen ? `<button class="btn ghost block mt12" data-a="authMode" data-m="register">${L('注册新账号', 'Create account')}</button>` : ''}
        ${!(window.CaratCloud && window.CaratCloud.on) && demo.some(d => C.findUser(d[0])) ? `<div class="demo-box"><div class="tiny muted mb8">${L('演示账号（密码均为 123456）', 'Demo accounts (password 123456)')} ${sim()}</div><div class="row wrap">${demo.map(([u, zh, en]) => `<button class="chip" data-a="fillDemo" data-u="${u}">${L(zh, en)}</button>`).join('')}</div>
        <div class="tiny muted mt8">${L(`连续 ${cfg.reloginDays} 天未登录需重新登录。未勾选「记住我」时关闭浏览器即退出。`, `Re-login required after ${cfg.reloginDays} days of inactivity. Without "Remember me", closing the browser logs you out.`)}</div></div>` : ''}`
        : `
        <h2>${L('注册新账号', 'Create account')} ${pend('开放注册待确认', 'Open sign-up pending')}</h2>
        <div class="field"><label>${L('用户名', 'Username')}</label><input class="input" id="rg_user" placeholder="${L('3–20 位字母/数字/下划线', '3–20 letters/digits/_')}"></div>
        <div class="field"><label>${L('昵称', 'Nickname')}</label><input class="input" id="rg_nick" placeholder="${L('在小岛上的名字', 'Your island name')}"></div>
        <div class="field"><label>${L('密码', 'Password')}</label><input class="input" id="rg_pw" type="password" placeholder="${L('至少 6 位', 'At least 6 chars')}"></div>
        <div class="field"><label>${L('确认密码', 'Confirm password')}</label><input class="input" id="rg_pw2" type="password" data-enter="doRegister"></div>
        <div class="notice-bar sim mb12">${icon('info')}<span>${L(`新用户获得 RM${(S().config.newUserRmCents / 100).toFixed(2)} 克拉金`, `New users get RM${(S().config.newUserRmCents / 100).toFixed(2)} Carat Gold (internal virtual RM) and 0 coins. No third-party login.`)}</span></div>
        <button class="btn forest lg block" data-a="doRegister">${L('注册并登录', 'Sign up')}</button>
        <button class="btn ghost block mt12" data-a="authMode" data-m="login">${L('已有账号，去登录', 'I have an account')}</button>`}
      </div></div></div>`;
  }
  App.renderAuth = renderAuth;
  act.authLang = () => { I.setLang(I.lang === 'zh' ? 'en' : 'zh'); renderAuth(document.getElementById('rg_user') ? 'register' : 'login'); };
  act.authMode = el => renderAuth(el.dataset.m);
  act.fillDemo = el => { document.getElementById('lg_user').value = el.dataset.u; document.getElementById('lg_pw').value = '123456'; };
  act.doLogin = () => {
    const q = document.getElementById('lg_user').value, pw = document.getElementById('lg_pw').value, rem = document.getElementById('lg_rem').checked;
    const done = id => { setSession(id, rem); App.me = id; afterLogin(); };
    const CL = window.CaratCloud;
    if ((!CL || !CL.on) && CL && CL.required) return toast(L('连接服务器失败，请刷新页面再试', 'Cannot reach the server. Refresh and try again'), 'err');
    if (!CL || !CL.on) return guard(() => done(C.login(q, pw)));
    const btn = document.querySelector('[data-a="doLogin"]'); if (btn) { if (btn.disabled) return; btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 65000); } // 保险：最久 65 秒一定恢复可以按
    CL.signIn(q, pw).then(id => done(id))
      .catch(e => toast(I.errMsg(e), 'err'))
      .finally(() => { if (btn) btn.disabled = false; });
  };
  act.doRegister = () => {
    const v = k => document.getElementById(k).value;
    if (v('rg_pw') !== v('rg_pw2')) return toast(L('两次密码不一致', 'Passwords do not match'), 'err');
    const un = v('rg_user').trim(), pw = v('rg_pw'), nick = v('rg_nick').trim() || un;
    const rm = 'RM' + (C.S.config.newUserRmCents / 100);
    const done = id => { setSession(id, true); App.me = id; toast(L('注册成功，已发放 ' + rm + ' 克拉金', 'Welcome! ' + rm + ' Carat Gold credited'), 'ok'); afterLogin(); };
    const CL = window.CaratCloud;
    if ((!CL || !CL.on) && CL && CL.required) return toast(L('连接服务器失败，请刷新页面再试', 'Cannot reach the server. Refresh and try again'), 'err');
    if (!CL || !CL.on) return guard(() => done(C.register({ username: un, password: pw, nickname: nick })));
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(un)) return toast(I.errMsg({ code: 'BAD_USERNAME' }), 'err');
    if (pw.length < 6) return toast(I.errMsg({ code: 'BAD_PASSWORD' }), 'err');
    const btn = document.querySelector('[data-a="doRegister"]'); if (btn) btn.disabled = true;
    CL.signUp(un, pw, nick).then(id => done(id))
      .catch(e => toast(I.errMsg(e), 'err')).finally(() => { if (btn) btn.disabled = false; });
  };
  act.forgotPw = () => {
    const ov = modal({ title: L('忘记密码', 'Forgot password'), body: `<p class="small muted" style="margin-top:0">${L('克拉岛为私人圈子，密码由平台 Admin 人工处理：提交后 Admin 会为你重设默认密码，请通过圈内渠道获取。', 'Passwords are handled manually by the platform Admin. After you submit, Admin will reset a default password and share it with you privately.')}</p><div class="field"><label>${L('用户名 / ID', 'Username / ID')}</label><input class="input" id="fp_user"></div><div class="field"><label>${L('备注（可选）', 'Note (optional)')}</label><input class="input" id="fp_note"></div>`, foot: `<button class="btn" data-a="submitForgot">${L('提交给 Admin', 'Send to Admin')}</button>` });
    ov.querySelector('#fp_user').value = (document.getElementById('lg_user') || {}).value || '';
  };
  act.submitForgot = el => {
    const q = document.getElementById('fp_user').value.trim(); if (!q) return toast(L('请输入用户名或 ID', 'Enter username or ID'), 'err');
    guard(() => C.addPwRequest(q, document.getElementById('fp_note').value));
    act.closeModal(el); toast(L('已提交，请等待平台 Admin 处理', 'Submitted. Admin will handle it'), 'ok');
  };

  // 线上版：每次打开网页都从首页开始（不直接回到之前的房间）
  if (window.CaratCloud && window.CaratCloud.on && /^#\/room\//.test(location.hash)) location.hash = '#/home';
  function afterLogin() {
    const u = meU();
    C.tx(() => { const x = S().users[App.me]; x.lastLoginAt = C.now(); x.online = true; });
    if (!location.hash || location.hash === '#/' || location.hash === '#') location.hash = '#/home';
    render(true);
    if (!u.profileDone) firstProfile();
    showPopups();
  }
  function firstProfile() {
    const mo = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${L(i + 1 + ' 月', ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i])}</option>`).join('');
    const da = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    modal({ id: 'firstProfile', closable: false, title: L('完善资料', 'Complete your profile'), body: `<div class="center mb12">${A.emblem(90)}</div><p class="small muted center" style="margin-top:0">${L('首次登录请填写性别与生日（月/日）。生日提交后不可自行修改，且不显示年份。', 'Please set gender and birthday (month/day). Birthday cannot be changed afterwards; year is never shown.')}</p>
      <div class="field"><label>${L('性别 Gender', 'Gender')}</label><div class="seg" id="fp_g"><button data-g="F" class="on" data-a="pickG">♀ ${L('女', 'Female')}</button><button data-g="M" data-a="pickG">♂ ${L('男', 'Male')}</button></div></div>
      <div class="field"><label>${L('生日（月 / 日）', 'Birthday (month / day)')}</label><div class="row"><select class="select" id="fp_m">${mo}</select><select class="select" id="fp_d">${da}</select></div></div>`,
      foot: `<button class="btn forest block" data-a="saveFirst">${L('确认提交（生日不可修改）', 'Confirm (birthday locked)')}</button>` });
  }
  act.pickG = el => { el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); };
  act.saveFirst = async () => {
    const g = document.querySelector('#fp_g .on').dataset.g, m = document.getElementById('fp_m').value, d = document.getElementById('fp_d').value;
    if (!(await confirmBox(L(`生日 ${m} 月 ${d} 日，提交后不可修改，确定吗？`, `Birthday ${m}/${d} cannot be changed later. Continue?`)))) return;
    if (guard(() => C.completeProfile(App.me, { gender: g, m, d }))) { document.getElementById('firstProfile').remove(); toast(L('资料已保存，欢迎来到克拉岛！', 'Saved. Welcome to Carat Isle!'), 'ok'); }
  };
  function showPopups() {
    const list = S().popups[App.me] || []; if (!list.length) return;
    const p = list[0];
    modal({ id: 'popupN', closable: false, title: L('平台通知', 'Platform notice'), body: `<div class="center mb12">${A.emblem(80, 'sleep')}</div><p>${esc(T(p.text))}</p>${p.reason ? `<div class="notice-bar">${L('原因：', 'Reason: ')}${esc(p.reason)}</div>` : ''}<p class="tiny muted">${fullTime(p.at)}</p>`, foot: `<button class="btn" data-a="ackPopup">${L('我知道了', 'Got it')}</button>` });
  }
  act.ackPopup = () => { C.ackPopup(App.me); document.getElementById('popupN').remove(); showPopups(); };

  /* ---------- boot ---------- */
  function boot() {
    C.load(); C.processAutoExits();
    C.subscribe(schedule);
    window.addEventListener('storage', e => { if (e.key === 'carat_v1_state') { C.load(); if (App.me) { schedule(); showPopupsIfNew(); } } });
    window.addEventListener('hashchange', () => { if (App.me) { closeAll(); render(true); } });
    bindEvents();
    splash(() => {
      const s = getSession(); const u = s && S().users[s.uid];
      if (u && u.status !== 'banned' && u.pw) {
        const idle = C.now() - (u.lastLoginAt || 0);
        if (idle > S().config.reloginDays * C.DAY) { clearSession(); return renderAuth('login', L(`你已连续 ${Math.floor(idle / C.DAY)} 天未登录，请重新登录。`, `You've been away ${Math.floor(idle / C.DAY)} days. Please log in again.`)); }
        App.me = u.id; afterLogin();
      } else renderAuth('login');
    });
    setInterval(() => { if (App.me) { C.tx(() => { const u = S().users[App.me]; if (u) u.lastLoginAt = C.now(); }); } }, 60000);
    setInterval(botTick, 6500);
  }
  let lastPopupCount = 0;
  function showPopupsIfNew() { const n = (S().popups[App.me] || []).length; if (n && n !== lastPopupCount && !document.getElementById('popupN')) showPopups(); lastPopupCount = n; }

  function bindEvents() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-a]'); if (!el) return;
      const fn = act[el.dataset.a]; if (!fn) return;
      e.preventDefault(); e.stopPropagation(); fn(el, e);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && e.target.dataset && e.target.dataset.enter) { e.preventDefault(); const fn = act[e.target.dataset.enter]; fn && fn(e.target, e); }
      if (e.key === 'Escape') { const o = [...document.getElementById('modal-root').children].pop(); if (o && o.querySelector('[data-a=closeModal]')) o._close(); }
    });
    document.addEventListener('input', e => { const n = e.target.dataset && e.target.dataset.input; if (n && act[n]) act[n](e.target, e); });
    document.addEventListener('change', e => { if (e.target.type === 'file') return; const n = e.target.dataset && e.target.dataset.change; if (n && act[n]) act[n](e.target, e); });
    // 选文件：直接绑在当时那个按钮上（多人在线时页面会被刷新，旧按钮被换掉也收得到），选文件期间暂停刷新页面
    document.addEventListener('click', e => {
      const el = e.target && e.target.closest ? e.target.closest('input[type=file][data-change]') : null; if (!el || el._bound) return;
      el._bound = true; App.picking = true; const done = () => { App.picking = false; if (heldRender) { heldRender = false; schedule(); } };
      el.addEventListener('change', ev => { const n = el.dataset.change; done(); if (n && act[n]) act[n](el, ev); }, { once: true });
      const back = () => setTimeout(() => { if (!el.files || !el.files.length) { el._bound = false; done(); } }, 1500); window.addEventListener('focus', back, { once: true });
    }, true);
    App.bindSwipe && App.bindSwipe();
  }

  /* =====================================================================
   * 首页 HOME — 仅房间卡片（封面、厅名、人数）+ 申请开房
   * ===================================================================== */
  const CATS = [['all', '全部', 'All'], ['hot', '热门', 'Hot'], ['rec', '推荐', 'Picks'], ['fun', '娱乐', 'Fun'], ['friends', '交友', 'Social']];
  const TAGN = { chat: ['聊天', 'Chat'], friends: ['交友', 'Social'], music: ['音乐', 'Music'], karaoke: ['K歌', 'Karaoke'], game: ['游戏', 'Games'], fun: ['互动', 'Fun'], study: ['自习', 'Study'] };
  App.pages.home = {
    title: () => L('首页', 'Home'),
    render() {
      const u = meU(); const q = (ui.homeQ || '').trim().toLowerCase();
      let rooms = S().rooms.filter(r => r.status === 'open');
      if (ui.homeCat === 'guild') rooms = rooms.filter(r => r.guildId); else if (ui.homeCat === 'hot') rooms = rooms.slice().sort((a, b) => b.hot - a.hot); else if (ui.homeCat !== 'all') rooms = rooms.filter(r => r.cat === ui.homeCat || (ui.homeCat === 'friends' && r.tags.includes('friends')));
      if (q) rooms = rooms.filter(r => T(r.name).toLowerCase().includes(q) || r.displayId.includes(q) || r.name.zh.toLowerCase().includes(q));
      const packsLeft = S().config.firstPacks.filter(p => !u.packsUsed.includes(p.id)).length;
      return `<div class="page home">
        <header class="top-h"><div class="row brand">${A.logoDiamond(28)}<b>Carat</b></div><div class="search-box">${icon('search')}<input id="homeQ" placeholder="${L('搜索房间名 / 房间 ID', 'Search rooms / ID')}" data-input="homeSearch" value="${esc(ui.homeQ || '')}"></div><div class="lang-seg only-m"><button class="${I.lang === 'zh' ? 'on' : ''}" data-a="setLang" data-l="zh">中</button><button class="${I.lang === 'en' ? 'on' : ''}" data-a="setLang" data-l="en">EN</button></div></header>
        ${packsLeft ? `<div class="banner" data-a="go" data-to="wallet"><div><h3>${L('新用户福利', 'Newcomer Perks')}</h3><p>${L(`首充配套 ${packsLeft} 档可用 · 额外返 RM3 + 礼物`, `${packsLeft} first top-up packs · +RM3 back + gift`)}</p><span class="btn sm peach">${L('去看看', 'View')} ›</span></div><div class="banner-art">${A.giftArt('wand', 92)}</div></div>` : ''}
        <div class="lobby-rk">${[['wealth', 'crown', '财富榜', 'Wealth'], ['charm', 'heart', '魅力榜', 'Charm'], ['room', 'home', '厅榜', 'Rooms']].map(([k, ic, zh, en]) => `<button class="lr-${k}" data-a="lobbyRanks" data-k="${k}">${icon(ic)}<b>${L(zh, en)}</b></button>`).join('')}</div>
        <button class="rd-banner rd-mobile" data-a="openRedeem"><span class="rd-ic">${A.icon('ticket')}</span><span class="grow"><b>${L('兑换码', 'Redeem code')}</b><i>${L('有兑换码？点这里领取奖励', 'Have a code? Tap to claim')}</i></span><span class="rd-go">${L('去兑换', 'Redeem')} ›</span></button>
        <div class="row between home-bar"><span class="online-n"><i></i>${L(`在线 ${num(Object.values(S().users).filter(x => x.online && x.status === 'active').length)} 人`, `${num(Object.values(S().users).filter(x => x.online && x.status === 'active').length)} online`)}</span><div class="chips">${CATS.map(([k, zh, en]) => `<button class="chip ${ui.homeCat === k ? 'on' : ''}" data-a="homeCat" data-k="${k}">${L(zh, en)}</button>`).join('')}</div><button class="btn sm soft apply-room" data-a="applyRoom">${icon('plus')} ${L('申请开房', 'Request room')}</button></div>
        <div class="room-grid">${rooms.map(roomCard).join('') || `<div class="empty">${A.emblem(90, 'sleep')}<div>${q ? L('没有找到房间', 'No rooms found') : L('还没有房间', 'No rooms yet')}</div>${q ? '' : `<button class="btn sm mt12" data-a="applyRoom">${icon('plus')} ${L('申请开房', 'Request a room')}</button>`}</div>`}</div>
      </div>`;
    }
  };
  function roomCard(r) {
    const n = r.seats.filter(s => s.uid).length; const g = r.guildId && S().guilds.find(x => x.id === r.guildId);
    return `<article class="room-card ${r.pwHash ? 'locked' : ''}" data-a="enterRoom" data-id="${r.id}">${r.pwHash ? `<span class="rc-lock">${icon('lock')}</span>` : ''}
      <div class="rc-cover">${(r.coverImg ? `<img class="room-cover-img" src="${esc(r.coverImg)}" alt="">` : A.cover(r.cover))}<span class="rc-live"><i></i>${L('文字厅', 'Text')}</span></div>
      <div class="rc-body"><h4 class="ellipsis">${esc(T(r.name))}</h4>
        <div class="row wrap rc-tags">${r.tags.slice(0, 2).map(t => `<span class="tag">${L(...(TAGN[t] || [t, t]))}</span>`).join('')}${g ? `<span class="tag peach">${esc(I.lang === 'en' ? g.nameEn : g.name)}</span>` : ''}</div>
        <div class="row between rc-foot"><div class="ava-stack">${r.seats.filter(s => s.uid).slice(0, 4).map(s => ava(s.uid, 22, { link: false, frame: false })).join('')}<span class="tiny muted">${n}/9 ${L('麦', 'seats')}</span></div><span class="hot">${icon('sparkle')} ${num(r.hot)}</span></div>
      </div></article>`;
  }
  act.homeCat = el => { ui.homeCat = el.dataset.k; render(); };
  act.homeSearch = el => { ui.homeQ = el.value; render(); };
  act.tbSearch = el => { ui.homeQ = el.value; ui.homeCat = 'all'; go('home'); };
  act.applyRoom = () => {
    const g = C.guildOf(App.me);
    modal({ title: L('申请开设独立房间', 'Request a room'), sheet: true, body: `<p class="small muted" style="margin-top:0">${L('房间由平台 Admin 审核创建。公会可拥有多个房间，独立用户也可拥有房间。', 'Rooms are created by platform Admin after review. Guilds may own multiple rooms; individuals can own rooms too.')}</p>
      <div class="field"><label>${L('厅名', 'Room name')}</label><input class="input" id="ra_name" maxlength="20"></div>
      <div class="field"><label>${L('申请说明', 'Reason')}</label><textarea class="textarea" id="ra_reason" maxlength="200"></textarea></div>
      ${g ? `<div class="notice-bar sim">${L(C.canManageGuild(C.guildRole(App.me)) ? `将以公会「${g.name}」名义申请` : '你不是公会管理，将作为个人房间申请', C.canManageGuild(C.guildRole(App.me)) ? `Applying on behalf of guild "${g.nameEn}"` : 'Applying as a personal room')}</div>` : ''}`,
      foot: `<button class="btn" data-a="submitRoomApp">${L('提交申请', 'Submit')}</button>` });
  };
  act.submitRoomApp = el => { if (guard(() => C.applyRoom(App.me, document.getElementById('ra_name').value, document.getElementById('ra_reason').value))) { act.closeModal(el); toast(L('已提交，等待 Admin 审核', 'Submitted for Admin review'), 'ok'); } };

  /* =====================================================================
   * 房间 ROOM — 9 麦位 + 文字公屏（无真实语音）
   * ===================================================================== */
  const recentTalk = {};
  ui.unlocked = ui.unlocked || {};
  const canEnter = r => { if (!r || !r.pwHash || ui.unlocked[r.id]) return true; if (C.roomRole(r, App.me) !== 'member') return true; const a = C.adminAcct(App.me); return !!(a && a.status === 'active'); };
  function askRoomPw(r, then) {
    const ov = modal({ id: 'rmPw', title: L('🔒 这个房间需要密码', '🔒 This room needs a password'), body: `<div class="field"><input class="input" id="rmPwIn" type="password" inputmode="numeric" maxlength="8" placeholder="${L('输入房间密码', 'Room password')}" autocomplete="off"></div>`,
      foot: `<button class="btn block" id="rmPwGo">${L('进入房间', 'Enter')}</button>` });
    const go2 = () => { const v = ov.querySelector('#rmPwIn').value; if (!C.checkRoomPw(r.id, v)) return toast(L('密码不对', 'Wrong password'), 'err'); ui.unlocked[r.id] = true; ov._close(); then(); };
    ov.querySelector('#rmPwGo').addEventListener('click', go2); ov.querySelector('#rmPwIn').addEventListener('keydown', e => { if (e.key === 'Enter') go2(); }); setTimeout(() => ov.querySelector('#rmPwIn').focus(), 50);
  }
  act.enterRoom = el => { const r = roomOf(el.dataset.id); closeAll(); if (!canEnter(r)) return askRoomPw(r, () => go('room/' + r.id)); go('room/' + el.dataset.id); };
  App.pages.room = {
    tab: 'home', title: () => L('房间', 'Room'),
    render(id) {
      const r = roomOf(id); if (!r) return `<div class="page">${back(L('房间不存在', 'Not found'))}</div>`; if (App.hbAfterRoomRender) setTimeout(() => App.hbAfterRoomRender(id), 0);
      if (!canEnter(r)) { setTimeout(() => { if (!document.getElementById('rmPw')) askRoomPw(r, () => App.render(true)); }, 0); return `<div class="page">${back(L('房间', 'Room'))}<div class="empty">${icon('lock')}<div>${L('这个房间需要密码', 'This room needs a password')}</div><button class="btn mt12" data-a="roomPwRetry" data-id="${r.id}">${L('输入密码', 'Enter password')}</button></div></div>`; }
      const role = C.roomRole(r, App.me); const mySeat = r.seats.findIndex(s => s.uid === App.me);
      const allMsgs = (S().roomMsgs[r.id] || []).slice(-150); const tab = ui.rmTab || 'room';
      const msgs = tab === 'gift' ? allMsgs.filter(m => m.kind === 'gift') : tab === 'room' ? allMsgs.filter(m => m.kind !== 'gift') : [];
      const extra = tab === 'game' ? gameFeed() : tab === 'square' ? squareFeed() : '';
      const atMsg = allMsgs.slice().reverse().find(m => (m.mentions || []).includes(App.me) && m.at > ((ui.atSeen || {})[r.id] || 0));
      const g = r.guildId && S().guilds.find(x => x.id === r.guildId);
      return `<div class="room-page">
        <div class="room-deco"><i class="lf l1"></i><i class="lf l2"></i><i class="lf l3"></i><i class="sp s1">✦</i><i class="sp s2">✧</i><i class="sp s3">✦</i></div>
        <header class="room-top"><button class="icon-btn light" data-a="back">${icon('back')}</button>
          <div class="room-id"><span class="room-thumb">${(r.coverImg ? `<img class="room-cover-img" src="${esc(r.coverImg)}" alt="">` : A.cover(r.cover))}</span><div class="grow"><b class="ellipsis">${esc(T(r.name))}</b><span>ID: ${r.displayId}${g ? ' · ' + esc(I.lang === 'en' ? g.nameEn : g.name) : ''}</span></div></div>
          ${roomGiftBar(r)}
          <span class="room-online">${Math.max(1, Object.values(S().users).filter(x => x.online && x.roomId === r.id).length)} ${L('在线', 'online')}</span>
          ${App.hbRoomBadge ? App.hbRoomBadge(r) : ""}<button class="icon-btn light" data-a="roomMore" data-id="${r.id}">${icon('more')}</button></header>
        <div class="room-body">
          <section class="room-stage">
            <div class="room-notice">${icon('bell')} ${esc(T(r.notice))}</div>
            <div class="seats">${r.seats.map((s, i) => seatHtml(r, s, i)).join('')}</div>
            <div class="stage-tools">
              ${mySeat >= 0 ? `<button class="btn sm ghost" data-a="leaveSeat" data-i="${mySeat}">${icon('micOff')} ${L('下麦', 'Leave seat')}</button>` : `<button class="btn sm" data-a="takeAnySeat">${icon('mic')} ${L('上麦', 'Take a seat')}</button>`}
              ${role !== 'member' ? `<button class="btn sm soft" data-a="roomManage" data-id="${r.id}">${icon('shield')} ${L('房间管理', 'Manage')}</button>` : ''}
              <button class="btn sm soft" data-a="openGames">${icon('game')} ${L('游戏', 'Games')}</button>${App.hbToolBtn ? App.hbToolBtn(false) : ""}
              <span class="tag-sim">◎ ${L('仅文字互动，无真实语音', 'Text only — no real voice')}</span>
            </div>
          </section>
          <section class="room-chat">
            <div class="rm-tabs">${[['square', '广场', 'Square'], ['room', '房间', 'Room'], ['gift', '礼物', 'Gifts'], ['game', '游戏', 'Games']].map(([k, zh, en]) => `<button class="${tab === k ? 'on' : ''}" data-a="rmTab" data-k="${k}">${L(zh, en)}</button>`).join('')}</div>
            <div class="room-msgs" id="roomMsgs" data-scroll="room-${r.id}" data-stick="bottom">
              ${tab === 'room' ? `<div class="rmsg sys">${L('欢迎来到', 'Welcome to')} ${esc(T(r.name))}${L('，请文明发言 ♡', '. Be kind ♡')}</div>` : ''}
              ${msgs.map(msgHtml).join('')}${extra}${!msgs.length && !extra && tab !== 'room' ? `<div class="rmsg sys">${L('暂无消息', 'Nothing yet')}</div>` : ''}
            </div>
            ${atMsg ? `<button class="at-remind" data-a="jumpAt" data-id="${atMsg.id}">${icon('at')} ${L('您被艾特', 'You were mentioned')}</button>` : ''}
            ${ui.reply && ui.reply.rid === r.id ? `<div class="reply-bar"><span class="ellipsis">${L('回复', 'Reply to')} <b>${esc(user(ui.reply.uid).nickname)}</b>：${esc(ui.reply.text)}</span><button class="icon-btn" data-a="cancelReply">${icon('x')}</button></div>` : ''}
            <div class="room-input">
              <button class="icon-btn light" data-a="roomEmoji" title="emoji">${icon('smile')}</button>
              <input id="roomText" maxlength="200" placeholder="${L('说点什么…', 'Say something…')}" data-enter="roomSend" autocomplete="off">
              <button class="icon-btn light" data-a="roomSend">${icon('send')}</button>
              <button class="icon-btn light only-m" data-a="openGames">${icon('game')}</button>
              ${App.hbToolBtn ? App.hbToolBtn(true) : ""}<button class="gift-btn" data-a="openGift" data-to="">${A.giftArt('heart', 30)}</button>
            </div>
          </section>
        </div>
        <div id="fx-layer" class="fx-layer"></div>
      </div>`;
    },
    after(id, changed) {
      const r = roomOf(id); if (!r) return;
      if (changed) {
        C.enterRoom(App.me, id);
        const eq = C.equippedOf(App.me);
        if (eq.vehicle || eq.entrance) setTimeout(() => entryFx(eq), 200);
        if (ui.lastRoom !== id) { ui.lastRoom = id; C.roomEnterMsg(App.me, id, eq.vehicle ? eq.vehicle.id : null, eq.entrance ? eq.entrance.id : null); }
      }
    }
  };
  /* 房间顶栏：最新送礼 + 送礼记录（最近 100 条）+ 榜单 */
  function giftLine(e, withTime) {
    const m = e.meta; const from = user(e.userId), to = user(m.to); const g = gift(m.giftId); const pz = m.prize && gift(m.prize);
    if (!from || !to || !g) return '';
    const val = pz ? pz.price : m.value;
    return `<span class="gl-who"><b>${esc(from.nickname)}</b> ${L('送给', 'to')} <b>${m.self ? L('自己', 'self') : esc(to.nickname)}</b></span><span class="gl-gift">${A.giftArt(g.art, 22)}${esc(T(g.name))}${pz ? `<i>${L('开出', '→')}</i>${A.giftArt(pz.art, 22)}${esc(T(pz.name))}` : ''}<em>×${m.qty}</em></span><span class="gl-val">${icon('diamond')}${num(val)}</span>${withTime ? `<span class="gl-time">${ago(e.at)}</span>` : ''}`;
  }
  function roomGiftBar(r) {
    const last = C.roomGiftLog(r.id, 1)[0];
    return `<div class="room-gifts"><button class="rg-ticker" data-a="giftLog" data-id="${r.id}" title="${L('送礼记录', 'Gift log')}">${icon('gift')}<span class="rg-line">${last ? giftLine(last) : L('还没有人送礼，来做第一个吧', 'No gifts yet — be the first')}</span></button>
      <button class="rg-btn" data-a="giftLog" data-id="${r.id}">${icon('list')}<span>${L('送礼记录', 'Gift log')}</span></button><button class="rg-btn gold" data-a="ranks" data-id="${r.id}">${icon('rank')}<span>${L('榜单', 'Ranks')}</span></button></div>`;
  }
  act.giftLog = el => {
    const r = roomOf(el.dataset.id); const log = C.roomGiftLog(r.id, 100); const total = log.reduce((a, e) => a - e.amount, 0);
    modal({ id: 'giftLog', cls: 'wide', title: L(`送礼记录 · ${T(r.name)}`, `Gift log · ${T(r.name)}`), body: `<div class="gl-sum"><span>${L('最近', 'Last')} <b>${log.length}</b> ${L('条', 'gifts')}</span><span>${L('合计', 'Total')} <b>${icon('diamond')}${num(total)}</b></span><span class="tiny muted">${L('仅显示最近 100 条', 'Showing latest 100')}</span></div>
      <div class="gl-list">${log.map(e => `<div class="gl-row">${ava(e.userId, 34)}<div class="grow">${giftLine(e, true)}</div></div>`).join('') || `<div class="empty small">${L('还没有送礼记录', 'No gifts yet')}</div>`}</div>` });
  };
  const PERIODS = [['hour', '小时榜', 'This hour'], ['lasthour', '上小时榜', 'Last hour'], ['week', '周榜', 'This week'], ['month', '月榜', 'This month']];
  act.ranks = el => { ui.rk = Object.assign({ kind: 'wealth', period: 'hour' }, ui.rk || {}, { rid: el.dataset.id, scope: 'room', lobby: false }); if (ui.rk.kind === 'room') ui.rk.kind = 'wealth'; modal({ id: 'ranks', cls: 'wide rank-modal', title: '', body: '<div id="rkBody"></div>' }); renderRanks(); };
  act.lobbyRanks = el => { ui.rk = Object.assign({ period: 'week' }, { kind: (el && el.dataset.k) || 'wealth', rid: null, scope: 'all', lobby: true }); modal({ id: 'ranks', cls: 'wide rank-modal', title: '', body: '<div id="rkBody"></div>' }); renderRanks(); };
  function renderRanks() {
    const b = document.getElementById('rkBody'); if (!b) return; const k = ui.rk; const room = roomOf(k.rid);
    const kinds = k.lobby ? [['wealth', '财富榜', 'Wealth'], ['charm', '魅力榜', 'Charm'], ['room', '厅榜', 'Rooms']] : [['wealth', '财富榜', 'Wealth'], ['charm', '魅力榜', 'Charm']];
    if (k.kind === 'room') { // 厅榜：房间按收到的礼物总价值（厅魅力）排名
      const list = C.roomRankings(k.period).slice(0, 30);
      b.innerHTML = `<div class="rk-head"><div class="rk-kind">${kinds.map(([v, zh, en]) => `<button class="${k.kind === v ? 'on' : ''}" data-a="rkSet" data-f="kind" data-v="${v}">${L(zh, en)}</button>`).join('')}</div></div>
        <div class="rk-periods">${PERIODS.map(([v, zh, en]) => `<button class="${k.period === v ? 'on' : ''}" data-a="rkSet" data-f="period" data-v="${v}">${L(zh, en)}</button>`).join('')}</div>
        <div class="rk-sub tiny">${L('全站房间 · 按房间收到的礼物总价值（厅魅力）', 'All rooms · by value of gifts received in the room')}</div>
        <div class="rk-list">${list.length ? list.map((x, i) => { const r = roomOf(x.rid); return `<div class="rk-row" data-a="enterRoom" data-id="${x.rid}"><span class="rk-n ${i < 3 ? 'top' : ''}">${i + 1}</span><span class="rk-room">${(r.coverImg ? `<img class="room-cover-img" src="${esc(r.coverImg)}" alt="">` : A.cover(r.cover))}</span><div class="grow"><b>${esc(T(r.name))}</b><div class="tiny muted">ID ${r.displayId} · ${esc((user(r.owner) || {}).nickname || '')}</div></div><span class="rk-v">${icon('heart')}${num(x.value)}</span></div>`; }).join('') : `<div class="empty small">${L('这段时间还没有房间上榜', 'No rooms ranked yet')}</div>`}</div>`;
      return;
    }
    const list = C.rankings(k.kind, k.period, k.scope === 'room' ? k.rid : null);
    const mine = list.findIndex(x => x.uid === App.me); const top = list.slice(0, 3); const rest = list.slice(3, 20);
    const unit = k.kind === 'wealth' ? L('财富值', 'wealth') : L('魅力值', 'charm');
    const pod = (x, n) => x ? `<div class="pod p${n}" data-a="profile" data-id="${x.uid}"><div class="pod-ava">${n === 1 ? `<span class="pod-crown">${icon('crown')}</span>` : ''}${ava(x.uid, n === 1 ? 84 : 66, { link: false })}<i class="pod-n">${n}</i></div><b class="ellipsis">${esc(user(x.uid).nickname)}</b><div class="pod-tags">${k.kind === 'charm' ? A.charmPill(C.charmOf(C.charmValue(x.uid)).level) : lvPill(x.uid)}${vipPill(x.uid)}</div><span class="pod-v">${num(x.value)}</span></div>` : `<div class="pod p${n} empty-pod"><div class="pod-ava"><span class="pod-empty">${n}</span></div><b>${L('虚位以待', 'Open')}</b></div>`;
    b.innerHTML = `<div class="rk-head"><div class="rk-kind">${kinds.map(([v, zh, en]) => `<button class="${k.kind === v ? 'on' : ''}" data-a="rkSet" data-f="kind" data-v="${v}">${L(zh, en)}</button>`).join('')}</div>
        </div>
      <div class="rk-periods">${PERIODS.map(([v, zh, en]) => `<button class="${k.period === v ? 'on' : ''}" data-a="rkSet" data-f="period" data-v="${v}">${L(zh, en)}</button>`).join('')}</div>
      <div class="rk-sub tiny">${k.scope === 'room' ? esc(T(room.name)) : L('全站', 'All rooms')} · ${k.kind === 'wealth' ? L('按实际送出币币统计', 'by coins spent on gifts') : L('按收到礼物价值统计', 'by value of gifts received')}</div>
      <div class="podium">${pod(top[1], 2)}${pod(top[0], 1)}${pod(top[2], 3)}</div>
      <div class="rk-list">${rest.map((x, i) => `<div class="rk-row" data-a="profile" data-id="${x.uid}"><span class="rk-n">${i + 4}</span>${ava(x.uid, 40, { link: false })}<div class="grow"><b>${esc(user(x.uid).nickname)}</b><div class="row">${k.kind === 'charm' ? A.charmPill(C.charmOf(C.charmValue(x.uid)).level) : lvPill(x.uid)}${vipPill(x.uid)}</div></div><span class="rk-v">${num(x.value)}</span></div>`).join('') || (list.length <= 3 ? `<div class="small muted center" style="padding:14px">${list.length ? '' : L('这个时段还没有上榜的人，送份礼物就能上榜', 'Nobody yet — send a gift to get on the board')}</div>` : '')}</div>
      <div class="rk-me">${ava(App.me, 38, { link: false })}<div class="grow"><b>${esc(meU().nickname)}</b><div class="tiny muted">${mine < 0 ? L('暂未上榜', 'Not ranked yet') : mine === 0 ? L('当前第一名', 'You are #1') : L(`距上一名还差 ${num(list[mine - 1].value - list[mine].value + 1)}`, `${num(list[mine - 1].value - list[mine].value + 1)} to move up`)}</div></div><span class="rk-n me">${mine < 0 ? '—' : mine + 1}</span><span class="rk-v">${mine < 0 ? 0 : num(list[mine].value)} <i>${unit}</i></span></div>`;
  }
  act.rkSet = el => { ui.rk[el.dataset.f] = el.dataset.v; renderRanks(); };

  function seatHtml(r, s, i) {
    const u = s.uid && user(s.uid); const talking = s.uid && recentTalk[s.uid] && Date.now() - recentTalk[s.uid] < 3500;
    const eq = u ? C.equippedOf(s.uid) : {};
    return `<button class="seat ${i === 0 ? 'host' : ''} ${talking ? 'talking' : ''}" data-a="seat" data-i="${i}" data-r="${r.id}">
      <div class="seat-ring">${u ? ava(s.uid, i === 0 ? 62 : 54, { link: false }) : `<span class="seat-empty">${icon(s.locked ? 'lock' : 'mic')}</span>`}${s.muted && u ? `<i class="seat-mute">${icon('micOff')}</i>` : ''}${u && App.koiBadge ? App.koiBadge(s.uid, 'seat') : ''}</div>
      ${i === 0 ? `<span class="seat-role">${L('主持', 'Host')}</span>` : u && r.admins.includes(s.uid) ? `<span class="seat-role adm">${L('房管', 'Mod')}</span>` : ''}
      <div class="seat-name ellipsis">${u ? esc(u.nickname) : (i + 1) + L(' 号麦', '')}</div>
      ${u ? `<div class="seat-lv"><span class="heart-pill" title="${L('心动值（本小时）', 'Heartbeat (this hour)')}">${icon('heart')}${num(C.heartOf(r.id, s.uid))}</span>${eq.voiceprint ? `<i class="vprint" style="--vc:${eq.voiceprint.color}"><b></b><b></b><b></b><b></b></i>` : ''}</div>` : `<div class="seat-lv"><span class="tiny" style="opacity:.6">${s.locked ? L('已锁', 'Locked') : L('空麦', 'Empty')}</span></div>`}
    </button>`;
  }
  function msgHtml(m) {
    if (m.kind === "hb") return App.hbMsg ? App.hbMsg(m) : ""; // 红包消息
    if (m.kind === "koi") return App.koiMsg ? App.koiMsg(m) : ""; // 锦鲤中奖
    if (m.kind === 'sys') return `<div class="rmsg sys">${esc(T(m.text))}</div>`;
    if (m.kind === 'step') { const a = user(m.uid), h = user(m.host); return a && h ? `<div class="rmsg sys step">${L(`${esc(a.nickname)} 踩着 ${esc(h.nickname)} 的脚印进入了房间。`, `${esc(a.nickname)} followed ${esc(h.nickname)}'s footsteps into the room.`)}</div>` : ''; }
    const u = user(m.uid); if (!u) return '';
    if (m.kind === 'enter') {
      const v = m.vehicle && S().mall.find(x => x.id === m.vehicle);
      return `<div class="rmsg enter">${lvPill(m.uid)} <b data-a="profile" data-id="${m.uid}">${esc(u.nickname)}</b> ${v ? L(`驾驶「${T(v.name)}」`, `riding "${T(v.name)}"`) + ' ' : ''}${L('进入了房间', 'joined the room')}</div>`;
    }
    if (m.kind === 'gift') {
      const g = gift(m.giftId); const to = user(m.to);
      return `<div class="rmsg gift">${ava(m.uid, 22, { link: false, frame: false })}<b data-a="profile" data-id="${m.uid}">${esc(u.nickname)}</b><span>${L('送给', 'sent')}</span><b data-a="profile" data-id="${m.to}">${esc(to ? to.nickname : '')}</b>${m.box ? `<span class="g-ic">${A.giftArt(gift(m.box).art, 22)}</span><span>${esc(T(gift(m.box).name))}</span><span>${L('开出', 'opened')}</span>` : ''}<span class="g-ic">${A.giftArt(g.art, 26)}</span><span>${esc(T(g.name))}</span><b class="x">×${m.qty}</b><span class="g-val">${icon('diamond')}${num(g.price * m.qty)}</span></div>`;
    }
    if (m.kind === 'sticker') { const st = C.STICKERS.find(x => x.id === m.sticker); return st ? `<div class="rmsg"><div class="rm-meta">${lvPill(m.uid)}${vipPill(m.uid)}<b data-a="profile" data-id="${m.uid}">${esc(u.nickname)}</b></div><img class="stk-msg" src="${st.src}" alt="${esc(T(st.name))}" title="${esc(T(st.name))}"></div>` : ''; }
    const eq = C.equippedOf(m.uid);
    const tail = eq.taillight && !eq.taillight.deco ? `<i class="taillight" style="color:${eq.taillight.color}">${eq.taillight.id === 'tl_heart' ? '♥' : '★'}</i>` : '';
    const at = (m.mentions || []).includes(App.me); const q = m.replyTo ? `<div class="rm-quote">${esc((user(m.replyTo.uid) || {}).nickname || '')}：${esc(m.replyTo.text)}</div>` : '';
    const hl = hostLv(m.uid);
    return `<div class="rmsg ${at ? 'at-me' : ''}" id="rm-${m.id}"><div class="rm-meta">${lvPill(m.uid)}${vipPill(m.uid)}${hostBadge(m.uid)}<b data-a="profile" data-id="${m.uid}">${esc(u.nickname)}</b>${App.koiBadge ? App.koiBadge(m.uid, 'chat') : ''}${App.dcBadge ? App.dcBadge(m.uid) : ''}${decoTail(m.uid) || ((hl >= 3 ? '<img class="host-tail" src="assets/host/item3.webp" alt="">' : '') + tail)}</div>${(() => { const db = decoBubble(m.uid, q + esc(m.text), m.text, 'rm-bubble'); return db ? db.replace('<div class="rm-bubble', '<div data-a="replyMsg" data-id="' + m.id + '" class="rm-bubble') : `<div class="rm-bubble ${hl >= 2 ? 'host-bubble' : ''}" data-a="replyMsg" data-id="${m.id}" ${eq.bubble && !eq.bubble.deco ? `style="background:${eq.bubble.color};color:var(--ink)"` : ''}>${q}${esc(m.text)}</div>`; })()}</div>`;
  }
  act.shareRoom = () => { const url = location.href; (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast(L('房间链接已复制', 'Room link copied'), 'ok')).catch(() => toast(url)); };
  act.roomSend = () => {
    const el = document.getElementById('roomText'); const r = parse().arg; const t = el.value; const rp = ui.reply && ui.reply.rid === r ? ui.reply.id : null;
    if (guard(() => C.roomSend(r, App.me, t, rp))) { el.value = ''; ui.reply = null; ui.rmTab = 'room'; recentTalk[App.me] = Date.now(); el.focus(); }
  };
  act.rmTab = el => { ui.rmTab = el.dataset.k; render(); };
  act.replyMsg = el => { const r = parse().arg; const m = (S().roomMsgs[r] || []).find(x => x.id === el.dataset.id); if (!m || m.uid === App.me) return; ui.reply = { rid: r, id: m.id, uid: m.uid, text: String(m.text || '').slice(0, 40) }; render(); const i = document.getElementById('roomText'); i && i.focus(); };
  act.cancelReply = () => { ui.reply = null; render(); };
  act.jumpAt = el => { const r = parse().arg; ui.atSeen = ui.atSeen || {}; ui.atSeen[r] = C.now(); ui.rmTab = 'room'; render(); setTimeout(() => { const m = document.getElementById('rm-' + el.dataset.id); if (m) { m.scrollIntoView({ block: 'center', behavior: 'smooth' }); m.classList.add('flash'); setTimeout(() => m.classList.remove('flash'), 1800); } }, 30); };
  act.clearHeart = async el => { const r = parse().arg; const all = !el.dataset.id; if (all && !(await confirmBox(L('清空本房间所有麦位的心动值？', 'Clear heartbeat for all seats?'), { ok: L('清空', 'Clear') }))) return; if (guard(() => C.clearHeart(r, App.me, el.dataset.id || null))) { toast(L('已清除', 'Cleared'), 'ok'); if (document.getElementById('rmM')) act.roomManage({ dataset: { id: r } }); else closeAll(); } };
  /* 公屏「游戏」：夺宝等游戏通报（全服同步需后端） */
  function gameFeed() { const n = ((S().games || {}).notices || []).slice(-60); return n.map(x => `<div class="rmsg game ${x.style || ''}">${esc(typeof x.text === 'string' ? x.text : T(x.text))}</div>`).join(''); }
  /* 公屏「广场」：全服通报记录 */
  function squareFeed() {
    return (S().broadcasts || []).filter(b => (b.scope || 'global') === 'global').slice(-40).map(b => {
      const fu = user(b.from); if (!fu) return '';
      if (b.kind === 'hb') return App.hbSquare ? App.hbSquare(b) : ''; // 红包卡片
      if (b.kind === 'game') return `<div class="rmsg square">${icon('sparkle')} <b>${esc(fu.nickname)}</b>${App.koiBadge ? App.koiBadge(b.from, 'chat') : ''} ${L('在游戏中获得', 'won')} 「${esc(T(b.label))}」 <span class="g-val">${icon('diamond')}${num(b.total)}</span></div>`;
      const g = gift(b.giftId); const tos = b.tos || [b.to]; return g ? `<div class="rmsg square">${icon('sparkle')} <b>${esc(fu.nickname)}</b>${App.koiBadge ? App.koiBadge(b.from, 'chat') : ''} ${L('送给', 'sent')} ${tos.length > 1 ? L(`${tos.length} 人`, `${tos.length} people`) : `<b>${esc((user(tos[0]) || {}).nickname || '')}</b>`} 「${esc(T(g.name))}」${b.qty > 1 ? ' ×' + b.qty : ''}${b.total ? ` <span class="g-val">${icon('diamond')}${num(b.total)}</span>` : ''}</div>` : '';
    }).join('');
  }
  App.stickerPanel = (target) => {
    const em = ['💎', '✨', '♡', '🌿', '🎧', '⭐', '🥰', '😂', '👏', '🎉', '🍀', '🌸', '🍰', '☕', '🎵', '🙌'];
    const tab = ui.stkTab || 'ketu';
    const grid = tab !== 'emoji' ? `<div class="stk-grid">${C.STICKERS.filter(s => s.set === tab).map(s => `<button class="stk-cell" data-a="sendSticker" data-id="${s.id}" data-target="${target}" title="${esc(T(s.name))}"><img src="${s.src}" alt="${esc(T(s.name))}" loading="lazy"><span>${esc(T(s.name))}</span></button>`).join('')}</div>`
      : `<div class="emoji-grid">${em.map(e => `<button data-a="pickEmoji" data-e="${e}" data-target="${target}">${e}</button>`).join('')}</div>`;
    return `<div class="seg mb12">${[['ketu', '克兔', 'Ketu'], ['cara', '克拉', 'Cara'], ['carao', '克拉男孩', 'Carao']].map(([k, zh, en]) => `<button class="${tab === k ? 'on' : ''}" data-a="stkTab" data-k="${k}" data-target="${target}">${L(zh, en)}</button>`).join('')}<button class="${tab === 'emoji' ? 'on' : ''}" data-a="stkTab" data-k="emoji" data-target="${target}">Emoji</button></div>${grid}`;
  };
  act.roomEmoji = () => { modal({ id: 'emoji', sheet: true, cls: 'wide', title: L('表情', 'Stickers'), body: '<div id="stkBody">' + App.stickerPanel('room') + '</div>' }); };
  act.stkTab = el => { ui.stkTab = el.dataset.k; const b = document.getElementById('stkBody'); if (b) b.innerHTML = App.stickerPanel(el.dataset.target); };
  act.sendSticker = el => {
    const id = el.dataset.id; const r = parse();
    if (el.dataset.target === 'room') { if (once(() => C.roomSticker(r.arg, App.me, id))) { recentTalk[App.me] = Date.now(); closeAll(); } }
    else { const d = S().dms.find(x => x.id === r.arg); if (!d) return; const peer = d.users.find(x => x !== App.me) || App.me; if (once(() => C.sendDm(App.me, peer, '', id))) { closeAll(); App.dmAutoReply && App.dmAutoReply(d.id, peer); } }
  };
  act.pickEmoji = el => { const i = document.getElementById(el.dataset.target === 'dm' ? 'dmText' : 'roomText'); if (i) { i.value += el.dataset.e; } act.closeModal(el); i && i.focus(); };
  act.takeAnySeat = () => {
    const r = roomOf(parse().arg); const role = C.roomRole(r, App.me);
    const idx = r.seats.findIndex((s, i) => !s.uid && !s.locked && (i > 0 || role === 'owner'));
    if (idx < 0) return toast(L('麦位已满', 'All seats are taken'), 'err');
    guard(() => C.seatAction(r.id, App.me, idx, 'take'));
  };
  act.leaveSeat = el => guard(() => C.seatAction(parse().arg, App.me, +el.dataset.i, 'leave'));
  act.seat = el => {
    const r = roomOf(el.dataset.r); const i = +el.dataset.i; const s = r.seats[i]; const role = C.roomRole(r, App.me); const mgr = role !== 'member';
    if (!s.uid) {
      const btns = [];
      if (!s.locked && (i > 0 || role === 'owner')) btns.push(`<button class="btn block" data-a="seatDo" data-i="${i}" data-op="take">${icon('mic')} ${L('上麦', 'Take seat')}</button>`);
      if (mgr) { btns.push(`<button class="btn soft block" data-a="inviteSeat" data-i="${i}">${icon('user_plus')} ${L('邀请上麦', 'Invite to seat')}</button>`); if (i > 0) btns.push(`<button class="btn ghost block" data-a="seatDo" data-i="${i}" data-op="lock">${icon('lock')} ${s.locked ? L('解锁麦位', 'Unlock') : L('锁定麦位', 'Lock seat')}</button>`); }
      if (!btns.length) return toast(L('该麦位已锁定', 'Seat locked'));
      return modal({ id: 'seatM', sheet: true, title: L(`${i + 1} 号麦`, `Seat ${i + 1}`), body: `<div class="col">${btns.join('')}</div>` });
    }
    const u = user(s.uid); const isMe = s.uid === App.me; const isAdm = r.admins.includes(s.uid);
    const nc = C.equippedOf(s.uid).namecard; // 装饰商城个人名片：美工底图 + 程序显示的真实资料（不用图上的示范文字）
    modal({ id: 'seatM', sheet: true, title: '', body: `${nc && nc.deco ? App.nameCard(s.uid, nc) : `<div class="mini-card">${ava(s.uid, 72)}<div><div class="row"><b style="font-size:17px">${esc(u.nickname)}</b>${gMark(s.uid)}</div><div class="row mt8">${lvPill(s.uid)}${vipPill(s.uid)}<span class="tiny muted">ID ${u.displayId}</span></div><div class="small muted mt8">${esc(u.signature)}</div></div></div>`}${App.koiPlate ? `<div class="koi-pwrap">${App.koiPlate(s.uid)}</div>` : ''}
      <div class="action-grid">
        <button data-a="profile" data-id="${s.uid}">${icon('me')}<span>${L('主页', 'Profile')}</span></button>
        ${isMe ? '' : `<button data-a="openGift" data-to="${s.uid}">${icon('gift')}<span>${L('送礼', 'Gift')}</span></button><button data-a="atUser" data-id="${s.uid}">${icon('at')}<span>@TA</span></button>`}
        ${isMe ? `<button data-a="seatDo" data-i="${i}" data-op="leave">${icon('micOff')}<span>${L('下麦', 'Leave')}</span></button>` : ''}
        ${mgr && !isMe && s.uid !== r.owner && !(role === 'admin' && isAdm) ? `<button data-a="seatDo" data-i="${i}" data-op="kick">${icon('logout')}<span>${L('抱下麦', 'Remove')}</span></button><button data-a="seatDo" data-i="${i}" data-op="mute">${icon(s.muted ? 'mic' : 'micOff')}<span>${s.muted ? L('解除闭麦', 'Unmute') : L('闭麦', 'Mute')}</span></button>` : ''}
        ${mgr ? `<button data-a="clearHeart" data-id="${s.uid}">${icon('refresh')}<span>${L('清除心动值', 'Clear heartbeat')}</span></button><button data-a="clearHeart" data-id="">${icon('refresh')}<span>${L('清空全部心动值', 'Clear all')}</span></button>` : ''}
        ${role === 'owner' && !isMe ? `<button data-a="toggleRoomAdmin" data-id="${s.uid}">${icon('shield')}<span>${isAdm ? L('取消房管', 'Remove mod') : L('设为房管', 'Make mod')}</span></button>` : ''}
      </div>` });
  };
  act.seatDo = el => { const r = parse().arg; if (guard(() => C.seatAction(r, App.me, +el.dataset.i, el.dataset.op))) act.closeModal(el); };
  act.atUser = el => { closeAll(); const i = document.getElementById('roomText'); if (i) { i.value = '@' + user(el.dataset.id).nickname + ' ' + i.value; i.focus(); } };
  act.toggleRoomAdmin = el => { const r = roomOf(parse().arg); const on = !r.admins.includes(el.dataset.id); if (guard(() => C.setRoomAdmin(r.id, App.me, el.dataset.id, on))) { closeAll(); toast(on ? L('已设为房间管理员', 'Now a room mod') : L('已取消房间管理员', 'Mod removed'), 'ok'); } };
  function audience(r) {
    const set = new Set(); r.seats.forEach(s => s.uid && set.add(s.uid));
    Object.values(S().users).forEach(u => { if (u.roomId === r.id) set.add(u.id); });
    S().follows.filter(f => f.from === App.me).forEach(f => set.add(f.to));
    (S().roomMsgs[r.id] || []).forEach(m => m.uid && set.add(m.uid));
    return [...set].filter(x => user(x));
  }
  act.inviteSeat = el => {
    const r = roomOf(parse().arg); const i = +el.dataset.i; const seated = new Set(r.seats.map(s => s.uid));
    const list = audience(r).filter(x => !seated.has(x));
    modal({ id: 'seatM', sheet: true, title: L(`邀请上 ${i + 1} 号麦`, `Invite to seat ${i + 1}`), body: `<div class="list">${list.map(x => `<div class="li">${ava(x, 36, { link: false })}<div class="grow"><b>${esc(user(x).nickname)}</b> ${lvPill(x)}</div><button class="btn xs" data-a="doInvite" data-i="${i}" data-id="${x}">${L('邀请', 'Invite')}</button></div>`).join('') || `<div class="empty">${L('暂无可邀请用户', 'Nobody to invite')}</div>`}</div><p class="tiny muted">${L('原型中邀请即直接上麦；正式版可改为对方确认。', 'In the prototype, invites seat the user directly; production may require acceptance.')} ${pend()}</p>` });
  };
  act.doInvite = el => { if (guard(() => C.seatAction(parse().arg, App.me, +el.dataset.i, 'invite', el.dataset.id))) { closeAll(); toast(L('已邀请上麦', 'Invited'), 'ok'); } };
  act.roomManage = el => {
    const r = roomOf(el.dataset.id); const role = C.roomRole(r, App.me);
    const cands = audience(r).filter(x => x !== r.owner && !r.admins.includes(x));
    modal({ id: 'rmM', title: L('房间管理', 'Room management'), cls: 'wide', body: `
      <button class="btn block mb12" data-a="roomSettings" data-id="${r.id}">${icon('settings')} ${L('房间设定（名称 / 公告 / 密码 / 背景）', 'Room settings')}</button>
      <div class="kv mb12"><dt>${L('房主', 'Owner')}</dt><dd>${esc(user(r.owner).nickname)}</dd><dt>${L('我的身份', 'My role')}</dt><dd>${role === 'owner' ? L('房主', 'Owner') : L('房间管理员', 'Room mod')}</dd></div>
      <div class="row between mb8"><h4 style="margin:0">${icon('heart')} ${L('心动值', 'Heartbeat')} <span class="tiny muted">${L('每小时自动清零', 'Resets hourly')}</span></h4><button class="btn sm" data-a="clearHeart" data-id="">${L('清空全部', 'Clear all')}</button></div>
      <div class="list mb12">${r.seats.map((s, i) => s.uid ? `<div class="li"><span class="tiny muted" style="width:38px">${i + 1}${L('号麦', '')}</span>${ava(s.uid, 30, { link: false })}<b class="grow small">${esc(user(s.uid).nickname)}</b><span class="heart-pill dark">${icon('heart')}${num(C.heartOf(r.id, s.uid))}</span><button class="btn xs ghost" data-a="clearHeart" data-id="${s.uid}">${L('清除', 'Clear')}</button></div>` : '').join('') || `<div class="small muted">${L('麦上暂无用户', 'No one on seats')}</div>`}</div>
      <h4 class="mb8">${L('房间管理员', 'Room mods')}</h4>
      <div class="list">${r.admins.map(x => `<div class="li">${ava(x, 34)}<b class="grow">${esc(user(x).nickname)}</b>${role === 'owner' ? `<button class="btn xs ghost" data-a="rmAdmin" data-id="${x}" data-on="0">${L('移除', 'Remove')}</button>` : ''}</div>`).join('') || `<div class="small muted">${L('暂无', 'None')}</div>`}</div>
      ${role === 'owner' ? `<h4 class="mb8 mt16">${L('添加管理员', 'Add a mod')}</h4><div class="list">${cands.slice(0, 8).map(x => `<div class="li">${ava(x, 34)}<b class="grow">${esc(user(x).nickname)}</b><button class="btn xs" data-a="rmAdmin" data-id="${x}" data-on="1">${L('设为房管', 'Make mod')}</button></div>`).join('')}</div>` : `<p class="small muted">${L('只有房主可以任免房间管理员。', 'Only the owner can appoint mods.')}</p>`}
      <p class="tiny muted mt12">${L('房主与房管可以：邀请上麦、抱下麦、锁麦、闭麦。房间创建由平台 Admin 审核。', 'Owner & mods can invite, remove, lock and mute seats. Rooms are created by Admin.')}</p>` });
  };
  act.roomPwRetry = el => { const r = roomOf(el.dataset.id); askRoomPw(r, () => App.render(true)); };
  act.roomSettings = el => {
    const r = roomOf(el.dataset.id); const role = C.roomRole(r, App.me); const owner = role === 'owner' || C.isSuper(App.me); closeAll();
    const ov = modal({ id: 'rmSet', title: L('房间设定', 'Room settings'), body: `
      ${owner ? `<div class="field"><label>${L('房间名称', 'Room name')}</label><input class="input" id="rsName" maxlength="20" value="${esc(T(r.name))}"></div>` : ''}
      <div class="field"><label>${L('房间公告', 'Notice')}</label><textarea class="input" id="rsNotice" rows="3" maxlength="120">${esc(T(r.notice))}</textarea></div>
      ${owner ? `<div class="field"><label>${L('房间密码', 'Room password')} <span class="tiny muted">${r.pwHash ? L('（目前有密码）', '(currently set)') : L('（目前没有）', '(none)')}</span></label>
        <input class="input" id="rsPw" type="password" inputmode="numeric" maxlength="8" placeholder="${L('4–8 位数字；留空 = 不改', '4–8 digits; empty = unchanged')}" autocomplete="new-password">
        ${r.pwHash ? `<label class="check mt8"><input type="checkbox" id="rsPwOff"> ${L('取消密码（所有人都能进）', 'Remove password')}</label>` : ''}</div>
      <div class="field"><label>${L('房间封面（头像）', 'Room cover')}</label><div class="row wrap"><span class="rs-cover">${r.coverImg ? `<img class="room-cover-img" src="${esc(r.coverImg)}" alt="">` : A.cover(r.cover)}</span><label class="btn sm soft">${icon('camera')} ${L('更换封面', 'Change')}<input type="file" accept="image/*" hidden id="rsCover"></label>${r.coverImg ? `<button class="btn sm ghost" id="rsCoverOff">${L('改回默认', 'Reset')}</button>` : ''}<span class="tiny muted" id="rsCoverTip"></span></div></div>
      ` : ''}`,
      foot: `<button class="btn block" id="rsSave">${L('保存', 'Save')}</button>` });
    let cover; const ctip = ov.querySelector('#rsCoverTip'); const cf = ov.querySelector('#rsCover');
    if (cf) cf.addEventListener('change', async () => { const file = cf.files[0]; if (!file) return; try { cover = await App.compress(file, 400); if (ctip) ctip.textContent = L('已选好，按保存', 'Selected — tap Save'); const pv = ov.querySelector('.rs-cover'); if (pv) pv.innerHTML = '<img class="room-cover-img" src="' + cover + '" alt="">'; } catch (e) { toast(L('这张图片无法读取', 'Cannot read this image'), 'err'); } });
    const coff = ov.querySelector('#rsCoverOff'); if (coff) coff.addEventListener('click', () => { cover = null; if (ctip) ctip.textContent = L('将改回默认封面，按保存', 'Will reset — tap Save'); });
    ov.querySelector('#rsSave').addEventListener('click', () => {
      const patch = { notice: ov.querySelector('#rsNotice').value };
      if (owner) { patch.name = ov.querySelector('#rsName').value; const pw = ov.querySelector('#rsPw').value.trim(); const pwOff = ov.querySelector('#rsPwOff'); if (pwOff && pwOff.checked) patch.password = ''; else if (pw) patch.password = pw; if (cover !== undefined) patch.coverImg = cover; }
      if (guard(() => C.updateRoomSettings(App.me, r.id, patch))) { if (patch.password) ui.unlocked[r.id] = true; ov._close(); toast(L('房间设定已保存', 'Room settings saved'), 'ok'); }
    });
  };
  act.rmAdmin = el => { const r = parse().arg; if (guard(() => C.setRoomAdmin(r, App.me, el.dataset.id, el.dataset.on === '1'))) { act.roomManage({ dataset: { id: r } }); } };
  act.roomMore = el => {
    const r = roomOf(el.dataset.id);
    modal({ id: 'rmMore', sheet: true, title: esc(T(r.name)), body: `<div class="kv"><dt>${L('房间 ID', 'Room ID')}</dt><dd>${r.displayId}</dd><dt>${L('房主', 'Owner')}</dt><dd>${esc(user(r.owner).nickname)}</dd><dt>${L('公告', 'Notice')}</dt><dd>${esc(T(r.notice))}</dd></div>
      <div class="col mt16"><button class="btn soft block" data-a="shareRoom">${icon('share')} ${L('分享房间', 'Share room')}</button>${C.roomRole(r, App.me) !== 'member' || C.isSuper(App.me) ? `<button class="btn block" data-a="roomSettings" data-id="${r.id}">${icon('settings')} ${L('房间设定', 'Room settings')}</button>` : ''}<button class="btn soft block" data-a="fxToggle">${icon('sparkle')} ${fxOn() ? L('关闭礼物特效', 'Turn off gift effects') : L('开启礼物特效', 'Turn on gift effects')}</button><button class="btn soft block" data-a="myRoomMedal" data-id="${r.id}">${icon('medal')} ${L('我的房间勋章', 'My room medal')}</button><button class="btn ghost block" data-a="reportThing" data-type="room" data-id="${r.id}">${icon('flag')} ${L('举报房间', 'Report room')}</button><button class="btn ghost block" data-a="leaveRoom">${icon('logout')} ${L('退出房间', 'Leave room')}</button></div>` });
  };
  act.myRoomMedal = () => { closeAll(); go('roommedals'); };
  act.leaveRoom = () => { const r = roomOf(parse().arg); C.leaveRoom(App.me, r.id); ui.lastRoom = null; closeAll(); go('home'); };

  function entryFx(eq) { if (!fxOn()) return;
    const fx = document.getElementById('fx-layer'); if (!fx) return;
    const it = eq.vehicle || eq.entrance; const u = meU();
    fx.insertAdjacentHTML('beforeend', `<div class="entry-fx" style="--ec:${it.color}">${eq.vehicle ? A.giftArt(eq.vehicle.id === 'car_star' ? 'car' : 'car', 46) : '✦'}<span><b>${esc(u.nickname)}</b> ${eq.vehicle ? L('驾驶 ' + T(eq.vehicle.name) + ' 驾到', 'arrives in ' + T(eq.vehicle.name)) : L('闪亮登场', 'has arrived')}</span>${eq.entrance ? '<i class="petals">✿ ❀ ✿</i>' : ''}</div>`);
    setTimeout(() => { const e = fx.querySelector('.entry-fx'); e && e.remove(); }, 3600);
  }
  /* ---------- 礼物动画：队列依次播放、不循环、结束自动移除、不阻挡操作 ---------- */
  const animQ = []; let animBusy = false;
  const soundOn = () => { try { return localStorage.getItem('carat_gift_sound') !== 'off'; } catch (e) { return true; } };
  function playSound(g) { if (!g.sound || !soundOn()) return; Promise.resolve(window.ImgStore ? window.ImgStore.resolve(g.sound) : g.sound).then(src => { if (!src) return; const a = new Audio(src); a.volume = .8; return a.play(); }).catch(() => {}); }
  /* 管理员对我做的操作（充值、扣除等）：马上弹出提示，详细内容在「聊天 → 系统通知」 */
  let lastAdminN;
  function checkAdminNotif() {
    const list = (S().notifications || {})[App.me] || []; const top = list.find(n => n.admin); if (!top) { lastAdminN = lastAdminN || 'none'; return; }
    if (lastAdminN === undefined) { lastAdminN = top.id; return; } if (top.id === lastAdminN) return;
    const fresh = []; for (const n of list) { if (n.id === lastAdminN) break; if (n.admin && !n.read) fresh.push(n); } lastAdminN = top.id;
    fresh.slice(0, 3).reverse().forEach(n => toast(T(n.text), 'ok'));
  }
  /* 线上：别人在我所在的房间送了有特效的礼物 → 我这边也播放（自己送的已经在本机播过） */
  const seenGift = {};
  function markSeen(rid) { const msgs = (S().roomMsgs || {})[rid] || []; if (msgs.length) seenGift[rid] = msgs[msgs.length - 1].id; } // 自己送的不再重播
  function checkRemoteGifts() {
    const r = parse(); if (r.name !== 'room') return; const rid = r.arg; const msgs = (S().roomMsgs || {})[rid] || [];
    const last = msgs.length ? msgs[msgs.length - 1].id : null;
    if (!(rid in seenGift)) { seenGift[rid] = last; return; }
    if (seenGift[rid] === last) return;
    const i = msgs.findIndex(m => m.id === seenGift[rid]); const fresh = msgs.slice(i + 1); seenGift[rid] = last;
    const done = new Set(); const boxes = {}; const groups = {};
    fresh.forEach(m => { // 盲盒：同一次送出的奖品合在一起，播放开盒动画
      if (m.kind !== 'gift' || !m.box || m.uid === App.me || C.now() - m.at > 30000) return;
      const k = m.uid + '|' + m.box + '|' + Math.floor(m.at / 3000); const b = boxes[k] = boxes[k] || [];
      for (let n = 0; n < Math.min(m.qty || 1, 50); n++) b.push({ to: m.to, prize: m.giftId });
    });
    Object.keys(boxes).forEach(k => boxFx(boxes[k], user(k.split('|')[0])));
    fresh.forEach(m => {
      if (m.kind !== 'gift' || m.box || m.uid === App.me || C.now() - m.at > 30000) return;
      const g = gift(m.giftId); if (!g || !(g.price >= (S().config.animMinPrice || 5200))) return; // 规则（2026-11-28）：≥ 5,200 的礼物一律有特效
      const k = m.uid + '|' + m.giftId + '|' + Math.floor(m.at / 3000); const grp = groups[k] = groups[k] || { g, from: m.uid, tos: [], n: 0, qty: m.qty }; grp.tos.push(m.to); grp.n += m.qty || 1;
    });
    Object.values(groups).forEach(x => { const fu = user(x.from); const tu = x.tos.length > 1 ? L(x.tos.length + ' 人', x.tos.length + ' people') : ((user(x.tos[0]) || {}).nickname || ''); for (let i = 0; i < Math.min(5, x.n); i++) enqueueAnim(x.g, `${esc(fu ? fu.nickname : '')} → ${esc(tu)} ×${x.qty}`); }); // 送几个播几次，一次最多 5 次
  }
  App.remoteGift = list => list.forEach(x => { // 其他人送的礼物：在同一个房间才播放动画
    const here = parse().name === 'room' ? parse().arg : null; if (!x.anim || !x.roomId || x.roomId !== here) return;
    const g = gift(x.giftId); if (!g) return; const fu = user(x.from); const who = x.tos.length > 1 ? L(x.tos.length + ' 人', x.tos.length + ' people') : (user(x.tos[0]) || {}).nickname || '';
    enqueueAnim(g, `${esc(fu ? fu.nickname : '')} → ${esc(who)} ×${x.qty}`);
  });
  /* 特效开关：每个人在自己的设备上决定；播放中可按 × 立刻关闭 */
  const fxOn = () => { try { return localStorage.getItem('carat_fx') !== 'off'; } catch (e) { return true; } };
  App.fxOn = fxOn;
  act.fxToggle = () => { const on = !fxOn(); try { localStorage.setItem('carat_fx', on ? 'on' : 'off'); } catch (e) { /* ignore */ } if (!on) act.fxClose(); closeAll(); toast(on ? L('已开启礼物特效', 'Gift effects on') : L('已关闭礼物特效，可随时再打开', 'Gift effects off — turn back on any time'), 'ok'); render(); };
  act.fxClose = () => { animQ.length = 0; const l = document.getElementById('fx-global'); if (l) [...l.children].forEach(c => { if (!c.classList.contains('fx-x')) c.remove(); }); };
  // 狂刷时不卡：最多排 6 个，超过的只累计「连击」数字，不再一个个排队播放
  let combo = 0, comboEl = null;
  function showCombo() { if (!combo) return; const l = fxLayer(); if (!comboEl || !comboEl.isConnected) { comboEl = document.createElement('div'); comboEl.className = 'fx-combo'; l.appendChild(comboEl); } comboEl.innerHTML = L('连击', 'Combo') + ' <b>×' + combo + '</b>'; comboEl.classList.remove('pop'); void comboEl.offsetWidth; comboEl.classList.add('pop'); }
  function enqueueAnim(g, info) { if (!fxOn()) return; if (animQ.length >= 6) { combo++; showCombo(); return; } animQ.push({ g, info }); if (!animBusy) nextAnim(); }
  function nextAnim() {
    const it = animQ.shift(); if (!it) { animBusy = false; combo = 0; if (comboEl) { comboEl.remove(); comboEl = null; } return; } animBusy = true;
    const g = it.g; const scn = (window.CaratAnims || {})[g.id]; const isStatic = g.anim ? (g.anim.kind === 'static' && !g.anim.src) : !(scn && scn.layers); // 没有正式动画也没有场景脚本：静态礼物图 + 光效（≥ 5,200 一律要有特效）
    const dur = ((g.anim && g.anim.dur) || (isStatic ? 4 : 3)) * 1000; const layer = fxLayer();
    if (isStatic) {
      const src = g.art && g.art.startsWith('asset:') ? g.art.slice(6) : g.art && g.art.startsWith('img:') ? g.art.slice(4) : null;
      const el = document.createElement('div'); el.className = 'ganim full gstatic'; const an = g.anim || {}; const bgSrc = an.bg || src; const blur = !an.bg || an.blurBg; el.innerHTML = (bgSrc ? '<div class="gst-bg' + (blur ? ' blur' : '') + '"><img src="' + bgSrc + '" alt=""></div><div class="gst-shade"></div>' : '') + '<div class="gst-rays"></div><div class="gst-glow"></div><div class="gst-spark"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="gst-art">' + (src ? '<img src="' + src + '" alt="">' : A.giftArt(g.art, 220)) + '</div><div class="gst-cap"><b>' + esc(T(g.name)) + '</b><span>' + (it.info || '') + '</span></div>';
      layer.appendChild(el); playSound(g); setTimeout(() => { el.classList.add('out'); }, dur - 500); setTimeout(() => { el.remove(); nextAnim(); }, dur + 60); return;
    }
    if (g.anim && g.anim.src) { // 正式动画资源（视频 / 动图）优先
      const el = document.createElement('div'); el.className = 'ganim full'; const vid = /^data:video|\.(webm|mp4)$|[?&]m=video/i.test(g.anim.src) || /^video/.test(g.anim.type || '');
      el.innerHTML = `<div class="ga-media">${vid ? `<video src="${g.anim.src}" autoplay muted playsinline></video>` : `<img src="${g.anim.src}" alt="">`}</div>`; layer.appendChild(el); playSound(g);
      setTimeout(() => { el.remove(); nextAnim(); }, dur + 60); return;
    }
    const sc = (window.CaratAnims || {})[g.id];
    const h = sc && sc.layers && window.CaratGiftScene ? window.CaratGiftScene.compose(layer, g, it.info, sc, esc(T(g.name))) : window.CaratGiftFx.play(layer, g, it.info, { title: esc(T(g.name)) }); playSound(g);
    setTimeout(() => { h.stop(); nextAnim(); }, dur + 80);
  }
  App.enqueueAnim = enqueueAnim;

  /* ---------- 礼物面板 ---------- */
  const GCATS = [['hot', '热门', 'Hot'], ['box', '盲盒', 'Blind box'], ['cheer', '应援', 'Cheer'], ['effect', '特效', 'Effects'], ['luxury', '豪华', 'Luxury'], ['bag', '背包', 'Backpack']];
  const QTYS = [1, 5, 10, 66, 99, 520];
  const sendable = g => !g.retired && g.listed !== false && !g.boxOnly && !g.packOnly;
  const giftsOf = cat => S().gifts.filter(g => sendable(g) && (cat === 'box' ? g.box : !g.box && g.cat === cat)).sort((a, b) => (a.sort || 999) - (b.sort || 999) || a.price - b.price);
  act.openGift = el => {
    const route = parse(); const r = route.name === 'room' ? roomOf(route.arg) : null;
    const to = el.dataset.to; const first = giftsOf('hot')[0];
    ui.gift = { rid: r ? r.id : null, tos: to ? [to] : [], extra: to || null, cat: 'hot', giftId: first ? first.id : null, qty: 1, qtyIn: '' };
    closeAll(); modal({ id: 'giftSheet', sheet: true, cls: 'wide gift-modal', title: L('送礼物', 'Send a gift'), body: '<div id="giftBody"></div>' });
    renderGift();
  };
  function giftTargets() {
    const G0 = ui.gift; const r = G0.rid && roomOf(G0.rid);
    const seat = r ? [...new Set(r.seats.map(s => s.uid).filter(Boolean))] : []; // 全麦：当前麦位上的所有人（含自己）
    const list = [App.me, ...seat.filter(x => x !== App.me)]; if (G0.extra && !list.includes(G0.extra)) list.push(G0.extra);
    return { list, seat };
  }
  function qtyValid(G0) { return G0.qtyIn === '' ? G0.qty : (/^[1-9]\d{0,3}$/.test(G0.qtyIn) ? +G0.qtyIn : null); }
  // 送礼面板重画时：保留分类那排 / 礼物格子 / 面板本身的滑动位置（不会跳回第一页）；选中的分类自动滑到看得见的地方
  function renderGift() {
    const box = document.getElementById('giftBody'); if (!box) return; const SEL = '.chips, .gift-grid';
    const keep = [...box.querySelectorAll(SEL)].map(el => [el.scrollLeft, el.scrollTop]); const bt = box.scrollTop; const mb = box.closest('.modal-b'); const mt = mb ? mb.scrollTop : 0; const prevCat = box.dataset.cat;
    renderGift0();
    box.querySelectorAll(SEL).forEach((el, i) => { if (keep[i]) { el.scrollLeft = keep[i][0]; el.scrollTop = prevCat === ui.gift.cat || !el.classList.contains('gift-grid') ? keep[i][1] : 0; } }); box.scrollTop = bt; if (mb) mb.scrollTop = mt; box.dataset.cat = ui.gift.cat;
    const on = box.querySelector('[data-a="giftCat"].on'); if (on && on.parentElement) { const p = on.parentElement; const l = on.offsetLeft, r = l + on.offsetWidth; if (l < p.scrollLeft || r > p.scrollLeft + p.clientWidth) p.scrollLeft = Math.max(0, l - 12); }
  }
  function renderGift0() {
    const box = document.getElementById('giftBody'); if (!box) return; const G0 = ui.gift; const u = meU();
    const { list, seat } = giftTargets(); const bag = bagAll();
    const gifts = G0.cat === 'bag' ? S().gifts.filter(g => bag[g.id] > 0) : giftsOf(G0.cat);
    const g = gift(G0.giftId); const n = G0.tos.length; const q = qtyValid(G0);
    const isBag = G0.cat === 'bag'; const bagBox = isBag && g && g.box;
    const total = g && q ? g.price * q * n : 0;
    const shortCoins = !isBag && total > u.coins; const shortBag = isBag && g && q && (bag[g.id] || 0) < q * n;
    const allSeat = seat.length && seat.every(x => G0.tos.includes(x));
    const dis = !n || !g || !q || shortBag || bagBox;
    box.innerHTML = `
      <div class="gift-to"><span class="small muted">${L('送给', 'To')}<br><b class="gift-n">${n ? L(`已选 ${n} 人`, `${n} selected`) : L('请选择', 'Choose')}</b></span><div class="chips">
        ${seat.length ? `<button class="to-chip all ${allSeat ? 'on' : ''}" data-a="giftAll">${icon('users')}<span>${L('全麦', 'All seats')}</span></button>` : ''}
        ${list.map(x => `<button class="to-chip ${G0.tos.includes(x) ? 'on' : ''}" data-a="giftTo" data-id="${x}">${G0.tos.includes(x) ? `<i class="tick">${icon('check')}</i>` : ''}${ava(x, 26, { link: false, frame: false })}<span>${x === App.me ? L('自己', 'Me') : esc(user(x).nickname)}</span></button>`).join('')}</div></div>
      <div class="row between mt8"><div class="chips">${GCATS.map(([k, zh, en]) => `<button class="chip ${G0.cat === k ? 'on' : ''}" data-a="giftCat" data-k="${k}">${L(zh, en)}</button>`).join('')}</div><button class="icon-btn snd ${soundOn() ? '' : 'off'}" data-a="giftSound" title="${L('礼物音效', 'Gift sound')}">${icon(soundOn() ? 'mic' : 'micOff')}</button></div>
      <div class="gift-grid">${gifts.map(x => `<button class="gift-cell ${G0.giftId === x.id ? 'on' : ''} ${x.box ? 'is-box' : ''}" data-a="giftPick" data-id="${x.id}">${x.box ? `<i class="box-tag">${L('盲盒', 'Box')}</i>` : x.anim ? `<i class="fx-tag">${L('动效', 'FX')}</i>` : ''}${A.giftArt(x.art, 46)}<span class="gn">${esc(T(x.name))}</span><span class="gp">${isBag ? '×' + bag[x.id] : icon('diamond') + num(x.price)}</span></button>`).join('') || `<div class="empty small muted">${isBag ? L('背包空空的', 'Backpack is empty') : L('暂无礼物', 'No gifts')}</div>`}</div>
      <div class="gift-qty"><div class="chips">${QTYS.map(x => `<button class="chip ${G0.qtyIn === '' && G0.qty === x ? 'on' : ''}" data-a="giftQ" data-q="${x}">${x}</button>`).join('')}</div><input class="input sm ${G0.qtyIn !== '' && !q ? 'bad' : ''}" id="giftQtyIn" inputmode="numeric" placeholder="${L('自定义数量', 'Custom')}" value="${esc(G0.qtyIn)}" data-input="giftQtyIn" maxlength="4"></div>
      <div class="gift-foot">
        <div class="gf-bal">${icon('diamond')}<b class="num">${num(u.coins)}</b><button class="chip gold" data-a="openRecharge">＋ ${L('充值', 'Top up')}</button></div>
        <div class="gf-total">${isBag ? (g ? L(`背包剩余 ${num(bag[g.id] || 0)}`, `${num(bag[g.id] || 0)} left`) : '') : `${L('合计', 'Total')} <b class="num">${num(total)}</b>`}${g && g.box && !isBag ? ` <button class="odds-link" data-a="boxOdds" data-id="${g.id}">${L('概率', 'Odds')}</button>` : ''}</div>
        ${bagBox ? `<button class="btn" data-a="openBag">${L('去背包开启', 'Open in backpack')}</button>` : shortCoins ? `<button class="btn gold" data-a="openRecharge">${L('余额不足，去充值', 'Top up')}</button>` : `<button class="btn" data-a="sendGift" ${dis ? 'disabled' : ''}>${icon('send')} ${L('赠送', 'Send')}</button>`}
      </div>`;
  }
  App.renderGift = renderGift;
  act.giftTo = el => { const id = el.dataset.id; const l = ui.gift.tos; const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id); renderGift(); };
  act.giftAll = () => { const { seat } = giftTargets(); const G0 = ui.gift; const all = seat.every(x => G0.tos.includes(x)); G0.tos = all ? G0.tos.filter(x => !seat.includes(x)) : [...new Set([...G0.tos, ...seat])]; renderGift(); };
  act.giftCat = el => { const G0 = ui.gift; G0.cat = el.dataset.k; const bag = bagAll(); const f = G0.cat === 'bag' ? S().gifts.find(g => bag[g.id] > 0) : giftsOf(G0.cat)[0]; G0.giftId = f ? f.id : null; renderGift(); };
  act.giftPick = el => { ui.gift.giftId = el.dataset.id; renderGift(); };
  act.giftQ = el => { ui.gift.qty = +el.dataset.q; ui.gift.qtyIn = ''; renderGift(); };
  act.giftQtyIn = el => { ui.gift.qtyIn = el.value.trim(); renderGift(); const i = document.getElementById('giftQtyIn'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
  act.giftSound = () => { try { localStorage.setItem('carat_gift_sound', soundOn() ? 'off' : 'on'); } catch (e) { /* ignore */ } renderGift(); };
  function bagAll() { const o = Object.assign({}, S().backpack[App.me] || {}); const gb = (C.ensureGames().bag || {})[App.me] || {}; Object.keys(gb).forEach(k => { const id = k.split('|')[0]; if (gb[k] > 0 && !String(k.split('|')[1] || '').startsWith('test_')) o[id] = (o[id] || 0) + gb[k]; }); return o; } // 背包 = 首充 / 盲盒 + 游戏奖品
  act.sendGift = () => {
    const G0 = ui.gift; const g = gift(G0.giftId); const n = G0.tos.length; const q = qtyValid(G0);
    if (!q) return toast(I.errMsg({ code: 'BAD_QTY' }), 'err');
    if (G0.cat === 'bag' && g.gameOnly) { // 游戏奖品（夺宝 / 星月…）：与背包礼物相同
      const ok = once(() => C.gameBagGive(App.me, G0.tos.slice(), g.id, q, G0.rid, rid())); if (!ok || ok.duplicate) return;
      const who = n === 1 ? (G0.tos[0] === App.me ? L('自己', 'yourself') : user(G0.tos[0]).nickname) : L(`${n} 人`, `${n} people`);
      toast(L(`已送给${who} ${T(g.name)} ×${q}`, `Sent ${T(g.name)} ×${q} to ${who}`), 'ok');
      if (ok.anim && G0.rid) { for (let i = 0; i < Math.min(5, q * n); i++) enqueueAnim(g, `${esc(meU().nickname)} → ${esc(who)} ×${q}`); } else playSound(g);
      if (!(bagAll()[g.id] > 0)) ui.gift.giftId = null; setTimeout(renderGift, 30); return;
    }
    const CL = window.CaratCloud;
    if (g.box && CL && CL.live) { // 盲盒：以服务器开出的奖品为准（同房间所有人看到同一个结果）
      if (ui.giftBusy) return; ui.giftBusy = true;
      CL.remote('sendGift', App.me, G0.tos.slice(), G0.giftId, q, G0.rid, rid(), G0.cat === 'bag')
        .then(r => { if (r && r.draws && r.draws.length) { markSeen(G0.rid); closeAll(); boxFx(r.draws); } })
        .catch(e => toast(I.errMsg(e), 'err')).finally(() => { ui.giftBusy = false; });
      return;
    }
    const ok = once(() => C.sendGift(App.me, G0.tos.slice(), G0.giftId, q, G0.rid, rid(), G0.cat === 'bag'));
    if (ok && ok.draws && ok.draws.length) { closeAll(); boxFx(ok.draws); return; }
    if (ok) {
      const who = n === 1 ? (G0.tos[0] === App.me ? L('自己', 'yourself') : user(G0.tos[0]).nickname) : L(`${n} 人`, `${n} people`);
      toast(L(`已送给${who} ${T(g.name)} ×${q}`, `Sent ${T(g.name)} ×${q} to ${who}`), 'ok');
      if (ok.anim && G0.rid) { for (let i = 0; i < Math.min(5, q * n); i++) enqueueAnim(g, `${esc(meU().nickname)} → ${esc(who)} ×${q}`); } else playSound(g); // 送几个播几次，一次最多 5 次
      if (G0.cat === 'bag' && !(bagAll()[G0.giftId] > 0)) ui.gift.giftId = null; setTimeout(renderGift, 30);
    }
  };
  act.openBag = () => { closeAll(); App.openBackpack && App.openBackpack('box'); };

  /* ---------- 小游戏（可玩演示，经济规则待确认） ---------- */
  act.openGames = () => {
    modal({ id: 'games', sheet: true, cls: 'wide', title: L('小游戏', 'Mini games'), body: `
      <div class="game-list">
        <button class="game-card" data-a="gameDraw">${A.emblem(64)}<div class="grow"><b>${L('你画我猜', 'Draw & Guess')}</b><div class="small muted">${L('画一画，猜一猜', 'Draw it, guess it')}</div></div><span class="play">${icon('next')}</span></button>
        <button class="game-card" data-a="gamePuzzle"><span class="gc-ic">${icon('puzzle')}</span><div class="grow"><b>${L('克拉拼图', 'Carat Puzzle')}</b><div class="small muted">${L('滑动拼出小岛风景', 'Slide to rebuild the island')}</div></div><span class="play">${icon('next')}</span></button>
        <div class="game-card off"><span class="gc-ic">${icon('info')}</span><div class="grow"><b>${L('答题挑战 / 幸运转盘', 'Quiz / Lucky wheel')}</b><div class="small muted">${L('敬请期待', 'Coming soon')}</div></div>${pend()}</div>
      </div>` });
  };
  const WORDS = [['钻石', 'diamond'], ['爱心', 'heart'], ['星星', 'star'], ['耳机', 'headphones'], ['蛋糕', 'cake'], ['小岛', 'island'], ['咖啡', 'coffee'], ['城堡', 'castle']];
  act.gameDraw = () => {
    const w = WORDS[Math.floor(Math.random() * WORDS.length)]; ui.draw = { word: w, t: 60, guessed: false };
    modal({ id: 'games', cls: 'wide', title: L('你画我猜', 'Draw & Guess') + ' ' + sim('模拟玩家', 'Bot players'), body: `<div class="row between mb8"><div>${L('你的题目：', 'Your word: ')}<b class="draw-word">${L(w[0], w[1])}</b></div><div class="row"><span class="tag" id="drawT">60s</span><button class="btn xs ghost" data-a="drawClear">${L('清空', 'Clear')}</button></div></div>
      <canvas id="drawC" class="draw-canvas" width="560" height="320"></canvas>
      <div class="row mt8 wrap">${['#496E50', '#E07A86', '#E2B53E', '#6FA3C1', '#9C7BC9'].map((c, i) => `<button class="swatch ${i ? '' : 'on'}" style="background:${c}" data-a="drawColor" data-c="${c}"></button>`).join('')}</div>
      <div class="guess-log" id="guessLog"><div class="tiny muted">${L('房间里的小伙伴正在猜…', 'Room friends are guessing…')}</div></div>` , onClose: () => clearInterval(ui.drawTimer) });
    const cv = document.getElementById('drawC'); const ctx = cv.getContext('2d'); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = '#496E50'; ui.drawCtx = ctx;
    let down = false; const pos = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height]; };
    cv.addEventListener('pointerdown', e => { down = true; ui.drawn = (ui.drawn || 0) + 1; ctx.beginPath(); ctx.moveTo(...pos(e)); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!down) return; ctx.lineTo(...pos(e)); ctx.stroke(); });
    cv.addEventListener('pointerup', () => { down = false; });
    const r = roomOf(parse().arg); const bots = r ? r.seats.map(s => s.uid).filter(x => x && x !== App.me) : [];
    const wrong = ['是月亮吗？', '像一朵花', 'Is it a cat?', '是房子！', '好可爱的…云？', '帽子？'];
    clearInterval(ui.drawTimer); ui.drawn = 0;
    ui.drawTimer = setInterval(() => {
      const d = ui.draw; if (!document.getElementById('drawC')) return clearInterval(ui.drawTimer);
      d.t--; const te = document.getElementById('drawT'); if (te) te.textContent = d.t + 's';
      const log = document.getElementById('guessLog');
      if (d.t % 6 === 0 && bots.length && !d.guessed && log) {
        const b = bots[Math.floor(Math.random() * bots.length)]; const right = ui.drawn > 3 && d.t < 48 && Math.random() < .5;
        log.insertAdjacentHTML('beforeend', `<div class="small"><b>${esc(user(b).nickname)}</b>：${right ? `<span style="color:var(--matcha);font-weight:800">${L(d.word[0], d.word[1])} ✔</span>` : esc(wrong[Math.floor(Math.random() * wrong.length)])}</div>`);
        log.scrollTop = log.scrollHeight;
        if (right) { d.guessed = true; log.insertAdjacentHTML('beforeend', `<div class="notice-bar sim mt8">${L(`${user(b).nickname} 猜中了！`, `${user(b).nickname} got it!`)}</div>`); clearInterval(ui.drawTimer); }
      }
      if (d.t <= 0) { clearInterval(ui.drawTimer); log && log.insertAdjacentHTML('beforeend', `<div class="notice-bar mt8">${L('时间到！答案是 ', 'Time up! The word was ')}<b>${L(d.word[0], d.word[1])}</b></div>`); }
    }, 1000);
  };
  act.drawClear = () => { const c = document.getElementById('drawC'); ui.drawCtx.clearRect(0, 0, c.width, c.height); };
  act.drawColor = el => { ui.drawCtx.strokeStyle = el.dataset.c; el.parentNode.querySelectorAll('.swatch').forEach(s => s.classList.toggle('on', s === el)); };
  act.gamePuzzle = () => {
    let tiles = [1, 2, 3, 4, 5, 6, 7, 8, 0];
    for (let k = 0; k < 120; k++) { const z = tiles.indexOf(0); const nb = [z - 3, z + 3, z % 3 ? z - 1 : -1, z % 3 < 2 ? z + 1 : -1].filter(x => x >= 0 && x < 9); const p = nb[Math.floor(Math.random() * nb.length)]; [tiles[z], tiles[p]] = [tiles[p], tiles[z]]; }
    ui.puz = { tiles, moves: 0, start: Date.now(), done: false, img: 'url("data:image/svg+xml;utf8,' + encodeURIComponent(A.cover(Math.floor(Math.random() * 6)).replace('width="100%" height="100%"', 'width="300" height="300"').replace('viewBox="0 0 160 100"', 'viewBox="20 0 100 100"')) + '")' };
    modal({ id: 'games', title: L('克拉拼图', 'Carat Puzzle') + ' ' + pend('奖励待确认', 'Rewards pending'), body: '<div id="puzBox"></div>' });
    renderPuzzle();
  };
  function renderPuzzle() {
    const p = ui.puz; const box = document.getElementById('puzBox'); if (!box) return;
    box.innerHTML = `<div class="row between mb8"><span class="small">${L('步数', 'Moves')} <b>${p.moves}</b></span><button class="btn xs ghost" data-a="gamePuzzle">${icon('refresh')} ${L('重开', 'Restart')}</button></div>
      <div class="puzzle">${p.tiles.map((t, i) => t ? `<button class="tile" data-a="puzMove" data-i="${i}" style="background-image:${p.img};background-position:${((t - 1) % 3) * 50}% ${Math.floor((t - 1) / 3) * 50}%"><i>${t}</i></button>` : `<span class="tile hole"></span>`).join('')}</div>
      ${p.done ? `<div class="notice-bar sim mt12">${L(`完成！${p.moves} 步，用时 ${Math.round((p.doneAt - p.start) / 1000)} 秒`, `Solved in ${p.moves} moves, ${Math.round((p.doneAt - p.start) / 1000)}s`)}</div>` : `<p class="tiny muted mt8">${L('点击空格旁的方块移动，按 1–8 顺序还原图片。', 'Tap tiles next to the gap; restore order 1–8.')}</p>`}`;
  }
  act.puzMove = el => {
    const p = ui.puz; if (p.done) return; const i = +el.dataset.i; const z = p.tiles.indexOf(0);
    const adj = (Math.abs(i - z) === 3) || (Math.abs(i - z) === 1 && Math.floor(i / 3) === Math.floor(z / 3));
    if (!adj) return; [p.tiles[i], p.tiles[z]] = [p.tiles[z], p.tiles[i]]; p.moves++;
    if (p.tiles.join() === '1,2,3,4,5,6,7,8,0') { p.done = true; p.doneAt = Date.now(); const r = parse(); if (r.name === 'room') C.tx(() => S().roomMsgs[r.arg].push({ id: C.uid('RM'), kind: 'sys', text: { zh: `${meU().nickname} 完成了克拉拼图（${p.moves} 步）`, en: `${meU().nickname} solved the puzzle (${p.moves} moves)` }, at: C.now() })); }
    renderPuzzle();
  };

  /* ---------- 模拟房间在线消息 ---------- */
  const BOT_LINES = ['今天也来打卡啦 ✨', '这首歌好好听 🎵', 'Hello everyone~', '有人一起玩拼图吗？', '晚上好呀 🌙', '主持人辛苦啦 ♡', '刚下班，来听听大家聊天', '💎💎💎', 'So cozy here 🌿', '一起冲榜！', '新来的朋友欢迎～', '哈哈哈笑死我了'];
  function botTick() {
    if (!App.me || document.hidden || S().meta.clean) return; const r = parse(); if (r.name !== 'room') return; // 正式（干净）模式没有机器人发言
    const room = roomOf(r.arg); if (!room) return;
    const bots = room.seats.map(s => s.uid).filter(x => x && x !== App.me); if (!bots.length) return;
    const b = bots[Math.floor(Math.random() * bots.length)];
    recentTalk[b] = Date.now();
    const useStk = Math.random() < .25; const stk = C.STICKERS[Math.floor(Math.random() * C.STICKERS.length)];
    C.tx(() => { const msgs = S().roomMsgs[room.id]; msgs.push(useStk ? { id: C.uid('RM'), uid: b, kind: 'sticker', sticker: stk.id, text: '', at: C.now(), bot: true } : { id: C.uid('RM'), uid: b, text: BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)], at: C.now(), kind: 'text', bot: true }); if (msgs.length > 300) msgs.splice(0, msgs.length - 300); });
  }

  /* =====================================================================
   * 盲盒「甜趣日常」：开盒动画 + 礼物特效（素材 assets/gifts/sweet/）
   * ===================================================================== */
  const SW = 'assets/gifts/sweet/';
  function fxLayer() { let l = document.getElementById('fx-global'); if (!l) { l = document.createElement('div'); l.id = 'fx-global'; document.body.appendChild(l); } if (!l.querySelector('.fx-x')) { const x = document.createElement('div'); x.className = 'fx-x'; x.innerHTML = `<button data-a="fxClose" aria-label="close">${icon('x')}</button><button class="fx-off" data-a="fxToggle">${L('关闭特效', 'Turn off effects')}</button>`; l.appendChild(x); } return l; }
  // 礼物图：img: / asset: 前缀是图片路径；其他是内置图标
  const artImg = (a, cls) => { a = a || ''; const src = a.startsWith('img:') ? a.slice(4) : a.startsWith('asset:') ? a.slice(6) : null; return src ? `<img class="${cls}" src="${src}" alt="">` : `<span class="${cls} bo-svg">${A.giftArt(a, 160)}</span>`; };
  function boxFx(draws, sender) {
    if (!fxOn()) { const top = draws.map(d => gift(d.prize)).sort((a, b) => b.price - a.price)[0]; if (top) toast((sender ? sender.nickname + ' ' : '') + L('开出 ', 'opened ') + T(top.name), 'ok'); return; }
    const layer = fxLayer(); const box = gift('g_box_sweet');
    const prizes = draws.map(d => ({ to: d.to, g: gift(d.prize) }));
    const best = prizes.slice().sort((a, b) => b.g.price - a.g.price)[0];
    const who = id => (id === App.me ? L('自己', 'yourself') : user(id).nickname);
    const el = document.createElement('div'); el.className = 'box-open';
    el.innerHTML = `<div class="bo-stage"><img class="bo-glow" src="${SW}fx_ring.png" alt="">${artImg(box.art, 'bo-box')}<img class="bo-spark" src="${SW}fx_sparkle.png" alt=""></div><div class="bo-tip">${L('正在开盒…', 'Opening…')}</div>`;
    layer.appendChild(el);
    setTimeout(() => {
      const agg = {}; prizes.forEach(p => { agg[p.g.id] = (agg[p.g.id] || 0) + 1; });
      el.classList.add('revealed');
      el.innerHTML = `<div class="bo-reveal"><img class="bo-burst" src="${SW}fx_confetti.png" alt="">${artImg(best.g.art, 'bo-prize')}
        <b class="bo-name">${esc(T(best.g.name))}</b><span class="bo-val">${icon('diamond')} ${num(best.g.price)}</span>
        <div class="bo-to">${sender ? esc(sender.nickname) + ' ' : ''}${L('送给 ', 'To ')}${esc(who(best.to))}${prizes.length > 1 ? L(` 等 ${prizes.length} 份`, ` + ${prizes.length - 1} more`) : ''}</div>
        ${prizes.length > 1 ? `<div class="bo-list">${Object.keys(agg).map(k => `<span>${A.giftArt(gift(k).art, 30)}×${agg[k]}</span>`).join('')}</div>` : ''}
        ${best.g.fx === 'pendant' ? `<div class="bo-note">${L(`小兔会趴在 ${who(best.to)} 的头像上 60 秒`, `The bunny sits on ${who(best.to)}'s avatar for 60s`)}</div>` : ''}</div>`;
      setTimeout(() => {
        prizes.filter(p => p.g.fx === 'coins').slice(0, 1).forEach(() => coinRain());
        prizes.filter(p => p.g.fx === 'hearts').slice(0, 1).forEach(() => heartRise());
        const ft = prizes.find(p => p.g.fx === 'fairytale'); if (ft) fairytale(ft.to);
      }, 500);
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, best.g.fx === 'fairytale' ? 1600 : 3000);
    }, 1300);
  }
  function coinRain() { if (!fxOn()) return;
    const l = fxLayer(); const w = document.createElement('div'); w.className = 'fx-rain';
    w.innerHTML = Array.from({ length: 30 }, () => `<img src="${SW}fx_coins.png" alt="" style="left:${Math.random() * 96}%;width:${34 + Math.random() * 30}px;animation-delay:${Math.random() * 1.2}s;animation-duration:${1.6 + Math.random()}s">`).join('');
    l.appendChild(w); setTimeout(() => w.remove(), 3800);
  }
  function heartRise() { if (!fxOn()) return;
    const l = fxLayer(); const w = document.createElement('div'); w.className = 'fx-rise';
    w.innerHTML = Array.from({ length: 24 }, () => `<img src="${SW}fx_heart.png" alt="" style="left:${4 + Math.random() * 92}%;width:${26 + Math.random() * 38}px;animation-delay:${Math.random() * 1.4}s;animation-duration:${2.2 + Math.random() * 1.2}s">`).join('');
    l.appendChild(w); setTimeout(() => w.remove(), 4800);
  }
  /* 1314「甜蜜童话」：8 秒全屏（分镜：光环星光 → 云朵升起 → 马车轮廓发光 → 马车登场 → 爱心花瓣 → 彩虹满屏） */
  function fairytale(toId) { if (!fxOn()) return;
    const l = fxLayer(); const el = document.createElement('div'); el.className = 'fx-ft';
    const to = toId === App.me ? L('自己', 'themself') : user(toId).nickname;
    el.innerHTML = `<div class="ft-bg"></div>
      <img class="ft-ring" src="${SW}fx_ring.png" alt=""><div class="ft-sparks">${Array.from({ length: 10 }, (_, i) => `<img src="${SW}fx_sparkle.png" alt="" style="left:${8 + i * 9}%;top:${15 + (i * 37) % 60}%;animation-delay:${(i % 5) * .25}s">`).join('')}</div>
      <img class="ft-cloud l" src="${SW}fx_cloud.png" alt=""><img class="ft-cloud r" src="${SW}fx_cloud.png" alt=""><img class="ft-cloud b" src="${SW}fx_cloud.png" alt="">
      <img class="ft-rainbow" src="${SW}fx_rainbow.png" alt="">
      <img class="ft-outline" src="${SW}p1314_carriage.png" alt=""><img class="ft-carriage" src="${SW}p1314_carriage.png" alt="">
      <div class="ft-hearts">${Array.from({ length: 16 }, () => `<img src="${SW}fx_heart.png" alt="" style="left:${Math.random() * 94}%;width:${24 + Math.random() * 34}px;animation-delay:${3.6 + Math.random() * 2.6}s">`).join('')}</div>
      <div class="ft-petals">${Array.from({ length: 14 }, () => `<img src="${SW}fx_petals.png" alt="" style="left:${Math.random() * 94}%;width:${40 + Math.random() * 40}px;animation-delay:${3.8 + Math.random() * 2.4}s">`).join('')}</div>
      <img class="ft-confetti l" src="${SW}fx_confetti.png" alt=""><img class="ft-confetti r" src="${SW}fx_confetti.png" alt="">
      <div class="ft-caption"><b>${esc(meU().nickname)}</b> ${L('送给', 'sent')} <b>${esc(to)}</b> · ${L('甜蜜童话', 'Sweet Fairytale')} <span>${icon('diamond')} 1,314</span></div>`;
    l.appendChild(el); setTimeout(() => el.remove(), 8000);
  }
  /* 飘屏：甜蜜童话全站广播（所有页面、所有标签页可见） */
  /* 飘屏：全服飘屏所有页面可见；房间飘屏只在该房间显示；依次展示，不显示队列编号 */
  const bcQ = []; let bcBusy = false;
  function checkBroadcast() {
    const list = S().broadcasts || []; const last = list[list.length - 1];
    if (!last) { ui.lastBc = ui.lastBc || 'none'; return; }
    if (ui.lastBc === undefined) { ui.lastBc = last.id; return; }
    if (last.id === ui.lastBc) return;
    const i = list.findIndex(x => x.id === ui.lastBc); const fresh = list.slice(i + 1); ui.lastBc = last.id;
    const here = App.parse().name === 'room' ? App.parse().arg : null;
    fresh.forEach(b => { if (C.now() - b.at > 20000) return; const scope = b.scope || (b.roomId ? 'room' : 'global'); if (scope === 'global' || (scope === 'room' && b.roomId === here)) bcQ.push(b); });
    if (!bcBusy) nextBc();
  }
  const inGameNow = () => document.body.classList.contains('wg-open') || !!document.getElementById('gameM'); // 正在玩游戏：飘屏走最上面一条、不能点，不挡游戏
  function nextBc() {
    const b0 = bcQ.shift(); if (!b0) { bcBusy = false; return; } bcBusy = true;
    if (b0.kind === 'hb') { const el = App.hbBanner ? App.hbBanner(b0, inGameNow(), () => {}) : null; if (!el) return nextBc(); fxLayer().appendChild(el); setTimeout(() => { el.remove(); nextBc(); }, App.hbBannerDur(b0) || 3000); return; } // 红包飘屏（已结束的跳过）
    if (b0.kind === 'game') { const fu = user(b0.from); const GN = { dww: ['童话奇遇记', 'Fairy Tale Adventure'], yyj: ['星月奇遇', 'Star & Moon Journey'], carrot: ['克兔挖萝卜', 'Carrot Adventure'] }[b0.game] || ['游戏', 'Game'];
      const el = document.createElement('div'); el.className = 'bc-banner global game' + (b0.lucky ? ' lucky' : '') + (inGameNow() ? ' in-game' : ''); el.innerHTML = b0.lucky ? `<span class="bc-txt"><i class="bc-lk">✦</i>${L('欧气爆棚！', 'So lucky! ')}<b class="bc-nm">${esc(fu ? fu.nickname : '')}</b> ${L('以仅 ', 'fused with only ')}<b class="bc-p">${(b0.prob * 100).toFixed(b0.prob < 0.01 ? 2 : 1)}%</b>${L(' 的成功率合成了', ' chance:')} 「${esc(T(b0.label))}」 <span class="bc-v">${icon('diamond')}${num(b0.total)}</span></span>` : `<span class="bc-txt">🎉 <b class="bc-nm">${esc(fu ? fu.nickname : '')}</b> ${L('在', 'won')}${L(GN[0], '')} ${L('获得', '')} 「${esc(T(b0.label))}」 <span class="bc-v">${icon('diamond')}${num(b0.total)}</span>${L('', ' in ' + GN[1])}</span>`;
      fxLayer().appendChild(el); setTimeout(() => { el.remove(); nextBc(); }, 8000); return; }
    const g = gift(b0.giftId); const room = b0.roomId && roomOf(b0.roomId); const tos = b0.tos || [b0.to];
    const to = tos.length > 1 ? L(`${tos.length} 人`, `${tos.length} people`) : `<b class="bc-nm">${esc(user(tos[0]).nickname)}</b>`;
    const el = document.createElement('div'); el.className = 'bc-banner ' + (b0.scope === 'room' ? 'room' : 'global') + (inGameNow() ? ' in-game' : '');
    el.innerHTML = `${A.giftArt(g.art, 40)}<span class="bc-txt"><b class="bc-nm">${esc(user(b0.from).nickname)}</b> ${L('送给', 'sent')} ${to} <span class="bc-g">${esc(T(g.name))}${b0.qty > 1 ? ' ×' + num(b0.qty) : ''}</span>${b0.total ? ` <span class="bc-v">${icon('diamond')}${num(b0.total)}</span>` : ''}${room && b0.scope !== 'room' ? `<span class="bc-room"> · ${esc(T(room.name))}</span>` : ''}</span>${room && b0.scope !== 'room' && App.parse().arg !== room.id ? `<button data-a="enterRoom" data-id="${room.id}">${L('去围观', 'Watch')} ›</button>` : ''}`;
    fxLayer().appendChild(el);
    setTimeout(() => { el.remove(); nextBc(); }, 8000);
  }
  App.checkBroadcast = checkBroadcast;
  act.boxOdds = el => {
    const g = gift(el.dataset.id); const prizes = S().config.blindBoxes[g.box].prizes; const sum = prizes.reduce((s, p) => s + p[1], 0);
    const ev = prizes.reduce((s, [id, w]) => s + gift(id).price * w / sum, 0);
    modal({ id: 'odds', cls: 'wide', title: L(`「${T(g.name)}」概率公示`, `"${T(g.name)}" odds`), body: `<div class="odds-head">${A.giftArt(g.art, 64)}<div><b>${esc(T(g.name))}</b><div class="small muted">${L('每盒', 'Per box')} ${icon('diamond')} ${num(g.price)} · ${L('随机开出 1 个小兔礼物', 'opens 1 random bunny gift')}</div></div></div>
      <div class="tbl-wrap mt12"><table class="tbl"><thead><tr><th>${L('礼物', 'Gift')}</th><th>${L('价值', 'Value')}</th><th>${L('特效', 'Effect')}</th><th style="text-align:right">${L('中奖概率', 'Chance')}</th></tr></thead><tbody>${prizes.map(([id, w]) => { const p = gift(id); return `<tr><td><div class="row">${A.giftArt(p.art, 36)}<b>${esc(T(p.name))}</b></div></td><td class="num">${num(p.price)}</td><td class="small">${({ pendant: L('头像挂件 60 秒', 'Avatar pendant 60s'), coins: L('金币掉落', 'Coin rain'), hearts: L('爱心升空', 'Rising hearts'), fairytale: L('8 秒全屏特效 + 飘屏', '8s full-screen + broadcast') })[p.fx] || L('无', '—')}</td><td class="num" style="text-align:right">${(w / sum * 100).toFixed(0)}%</td></tr>`; }).join('')}<tr><td colspan="3"><b>${L('合计', 'Total')}</b></td><td class="num" style="text-align:right"><b>100%</b></td></tr></tbody></table></div>
     ` });
  };

  document.addEventListener('DOMContentLoaded', boot);
})();
