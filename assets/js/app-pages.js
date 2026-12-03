/* CARAT 用户端页面：聊天与好友、动态、我、他人主页、钱包、商城、VIP、访客、公会、任务、勋章、设置、功能清单 */
(function () {
  'use strict';
  const C = window.CaratStore, A = window.CaratArt, I = window.CaratI18n, App = window.App;
  const { esc, user, meU, rm, num, rid, ago, fullTime, dur, ava, lvPill, vipPill, gMark, pend, sim, isOnline, back, gift, roomOf, L, T, icon, toast, modal, closeAll, confirmBox, guard, once, go } = Object.assign({}, App, { go: App.go });
  const S = () => C.S; const ui = App.ui, act = App.actions;
  const P = App.pages;
  const gname = g => (I.lang === 'en' ? g.nameEn || g.name : g.name);

  /* =====================================================================
   * 聊天与好友
   * ===================================================================== */
  function convList(archived) {
    const me = App.me;
    return S().dms.filter(d => d.users.includes(me)).map(d => {
      const m = C.convMeta(me, d.id); const msgs = d.msgs.filter(x => x.at > m.deletedBefore);
      const peer = d.users.find(x => x !== me) || me;
      return { d, m, msgs, peer, last: msgs[msgs.length - 1], unread: msgs.filter(x => x.from !== me && x.at > m.readAt).length };
    }).filter(c => c.msgs.length && !!c.m.archived === !!archived).sort((a, b) => (b.m.pinned - a.m.pinned) || (b.last.at - a.last.at));
  }
  P.chat = {
    tab: 'chat', title: () => L('聊天与好友', 'Chats & Friends'),
    render(arg) {
      const conv = arg ? convView(arg) : '';
      return `<div class="page chat-layout ${arg ? 'has-conv' : ''}">
        <section class="chat-list-pane">
          <header class="top-h"><h2 class="page-title">${L('聊天', 'Chats')}</h2><div class="seg"><button class="${ui.chatTab === 'msg' ? 'on' : ''}" data-a="chatTab" data-k="msg">${L('消息', 'Messages')}</button><button class="${ui.chatTab === 'friends' ? 'on' : ''}" data-a="chatTab" data-k="friends">${L('好友', 'Friends')}</button></div></header>
          ${ui.chatTab === 'msg' ? msgPane() : friendsPane()}
        </section>
        <section class="chat-conv-pane">${conv || `<div class="empty conv-empty">${A.emblem(120)}<div>${L('选择一个聊天开始吧', 'Pick a chat to start')}</div></div>`}</section>
      </div>`;
    },
    after(arg) {
      if (!arg && ui.chatTab === 'msg' && !ui.chatQ && !ui.batch && window.innerWidth >= 768) { const first = convList(ui.showArchived)[0]; if (first) { location.replace('#/chat/' + first.d.id); return; } }
      if (arg && arg !== 'sys') { const d = S().dms.find(x => x.id === arg); if (d) { const m = C.convMeta(App.me, d.id); if (d.msgs.some(x => x.from !== App.me && x.at > m.readAt)) C.setConv(App.me, [d.id], { readAt: C.now() }); } }
      if (arg === 'sys') { const n = (S().notifications[App.me] || []).filter(x => (x.type === 'system' || x.type === 'takedown') && !x.read); if (n.length) C.readNotifs(App.me, 'sys'); }
    }
  };
  function msgPane() {
    const q = (ui.chatQ || '').trim();
    const sysN = (S().notifications[App.me] || []).filter(n => n.type === 'system' || n.type === 'takedown');
    const interN = (S().notifications[App.me] || []).filter(n => !['system', 'takedown'].includes(n.type));
    const list = convList(ui.showArchived); const archivedN = convList(true).length;
    let results = '';
    if (q) {
      const hits = [];
      S().dms.filter(d => d.users.includes(App.me)).forEach(d => { const m = C.convMeta(App.me, d.id); d.msgs.forEach(x => { if (x.at > m.deletedBefore && (x.text || '').toLowerCase().includes(q.toLowerCase())) hits.push({ d, x }); }); });
      const hl = t => esc(t).replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), s => `<mark>${s}</mark>`);
      results = `<div class="search-res"><div class="tiny muted mb8">${L(`找到 ${hits.length} 条相关消息`, `${hits.length} matching messages`)}</div>${hits.slice(-50).reverse().map(({ d, x }) => { const peer = d.users.find(y => y !== App.me); return `<div class="conv-row" data-a="openConv" data-id="${d.id}">${ava(peer, 40, { link: false })}<div class="grow"><div class="row between"><b>${esc(user(peer).nickname)}</b><span class="tiny muted">${ago(x.at)}</span></div><div class="small ellipsis">${x.from === App.me ? L('我：', 'Me: ') : ''}${hl(x.text)}</div></div></div>`; }).join('')}</div>`;
    }
    const row = c => {
      const u = user(c.peer); const open = ui.swOpen === c.d.id; const checked = ui.sel.has(c.d.id);
      return `<div class="swipe-row ${open ? 'open' : ''}" data-cid="${c.d.id}">
        <div class="swipe-actions"><button class="sa pin" data-a="convPin" data-id="${c.d.id}">${icon('pin')}<span>${c.m.pinned ? L('取消置顶', 'Unpin') : L('置顶', 'Pin')}</span></button><button class="sa arc" data-a="convArchive" data-id="${c.d.id}">${icon('archive')}<span>${c.m.archived ? L('取消归档', 'Unarchive') : L('归档', 'Archive')}</span></button><button class="sa del" data-a="convDelete" data-id="${c.d.id}">${icon('trash')}<span>${L('删除', 'Delete')}</span></button></div>
        <div class="swipe-content conv-row ${c.m.pinned ? 'pinned' : ''} ${App.parse().arg === c.d.id ? 'active' : ''}" data-a="${ui.batch ? 'convSel' : 'openConv'}" data-id="${c.d.id}">
          ${ui.batch ? `<span class="cbox ${checked ? 'on' : ''}">${checked ? icon('check') : ''}</span>` : ''}
          ${ava(c.peer, 46, { link: !ui.batch, dot: true })}
          <div class="grow"><div class="row between"><div class="row"><b class="ellipsis">${esc(u.nickname)}</b>${gMark(c.peer)}${c.m.pinned ? `<span class="pin-ic">${icon('pin')}</span>` : ''}</div><span class="tiny muted">${ago(c.last.at)}</span></div>
            <div class="row between"><span class="small muted ellipsis">${c.last.from === App.me ? L('我：', 'Me: ') : ''}${c.last.sticker ? L('[表情] ', '[Sticker] ') + esc(T((C.STICKERS.find(s => s.id === c.last.sticker) || { name: '' }).name)) : esc(c.last.text)}</span>${c.unread ? `<i class="badge-n">${c.unread}</i>` : ''}</div></div>
          ${ui.batch ? '' : `<div class="hover-actions"><button class="icon-btn" title="${L('置顶', 'Pin')}" data-a="convPin" data-id="${c.d.id}">${icon('pin')}</button><button class="icon-btn" title="${L('归档', 'Archive')}" data-a="convArchive" data-id="${c.d.id}">${icon('archive')}</button><button class="icon-btn" title="${L('删除', 'Delete')}" data-a="convDelete" data-id="${c.d.id}">${icon('trash')}</button></div>`}
        </div></div>`;
    };
    return `<div class="search-box mt8">${icon('search')}<input id="chatQ" placeholder="${L('搜索聊天记录关键词', 'Search message history')}" data-input="chatSearch" value="${esc(ui.chatQ || '')}">${q ? `<button class="icon-btn" data-a="chatSearchClear">${icon('x')}</button>` : ''}</div>
      ${q ? results : `
      <div class="row between conv-tools"><div class="row"><button class="chip ${ui.showArchived ? '' : 'on'}" data-a="showArch" data-v="0">${L('全部', 'All')}</button><button class="chip ${ui.showArchived ? 'on' : ''}" data-a="showArch" data-v="1">${icon('archive')} ${L('已归档', 'Archived')} ${archivedN}</button></div>
        <button class="btn xs ${ui.batch ? '' : 'ghost'}" data-a="batchToggle">${ui.batch ? L('完成', 'Done') : L('批量管理', 'Select')}</button></div>
      ${ui.showArchived ? '' : `<div class="conv-row special" data-a="openConv" data-id="sys"><span class="sp-ic green">${icon('bell')}</span><div class="grow"><div class="row between"><b>${L('系统通知', 'System')}</b><span class="tiny muted">${sysN[0] ? ago(sysN[0].at) : ''}</span></div><div class="small muted ellipsis">${sysN[0] ? App.notifText(sysN[0]) : L('暂无', 'None')}</div></div>${sysN.filter(n => !n.read).length ? `<i class="badge-n">${sysN.filter(n => !n.read).length}</i>` : ''}</div>
      <div class="conv-row special" data-a="go" data-to="notices"><span class="sp-ic peach">${icon('heart')}</span><div class="grow"><div class="row between"><b>${L('互动消息', 'Interactions')}</b><span class="tiny muted">${interN[0] ? ago(interN[0].at) : ''}</span></div><div class="small muted ellipsis">${interN[0] ? App.notifText(interN[0]) : L('暂无', 'None')}</div></div>${interN.filter(n => !n.read).length ? `<i class="badge-n">${interN.filter(n => !n.read).length}</i>` : ''}</div>`}
      <div class="conv-list">${list.map(row).join('') || `<div class="empty small">${ui.showArchived ? L('没有归档的聊天', 'No archived chats') : L('还没有聊天，去好友列表打个招呼吧', 'No chats yet — say hi from Friends')}</div>`}</div>
      ${ui.batch ? `<div class="batch-bar"><button class="btn sm ghost" data-a="batchAll">${L('全选', 'All')}</button><span class="small grow">${L(`已选 ${ui.sel.size}`, `${ui.sel.size} selected`)}</span><button class="btn sm soft" data-a="batchArchive">${icon('archive')} ${ui.showArchived ? L('取消归档', 'Unarchive') : L('归档', 'Archive')}</button><button class="btn sm danger" data-a="batchDelete">${icon('trash')} ${L('删除', 'Delete')}</button></div>` : ''}`}`;
  }
  act.chatTab = el => { ui.chatTab = el.dataset.k; App.render(); };
  act.chatSearch = el => { ui.chatQ = el.value; App.render(); };
  act.chatSearchClear = () => { ui.chatQ = ''; App.render(); };
  act.showArch = el => { ui.showArchived = el.dataset.v === '1'; ui.sel.clear(); App.render(); };
  act.openConv = el => { ui.swOpen = null; go('chat/' + el.dataset.id); };
  act.convPin = el => { const m = C.convMeta(App.me, el.dataset.id); ui.swOpen = null; C.setConv(App.me, [el.dataset.id], { pinned: !m.pinned }); toast(!m.pinned ? L('已置顶', 'Pinned') : L('已取消置顶', 'Unpinned')); };
  act.convArchive = el => { const m = C.convMeta(App.me, el.dataset.id); ui.swOpen = null; C.setConv(App.me, [el.dataset.id], { archived: !m.archived, pinned: false }); toast(!m.archived ? L('已归档', 'Archived') : L('已移出归档', 'Unarchived')); };
  act.convDelete = async el => { ui.swOpen = null; if (await confirmBox(L('删除后该聊天记录将无法恢复，确定删除吗？', 'Deleted chats cannot be recovered. Delete?'), { danger: true, ok: L('删除', 'Delete') })) { C.deleteConvs(App.me, [el.dataset.id]); if (App.parse().arg === el.dataset.id) go('chat'); toast(L('已删除', 'Deleted')); } };
  act.batchToggle = () => { ui.batch = !ui.batch; ui.sel.clear(); App.render(); };
  act.convSel = el => { const id = el.dataset.id; ui.sel.has(id) ? ui.sel.delete(id) : ui.sel.add(id); App.render(); };
  act.batchAll = () => { const l = convList(ui.showArchived); if (ui.sel.size === l.length) ui.sel.clear(); else l.forEach(c => ui.sel.add(c.d.id)); App.render(); };
  act.batchArchive = () => { if (!ui.sel.size) return; C.setConv(App.me, [...ui.sel], { archived: !ui.showArchived, pinned: false }); ui.sel.clear(); ui.batch = false; toast(L('已处理', 'Done'), 'ok'); };
  act.batchDelete = async () => { if (!ui.sel.size) return toast(L('请先选择聊天', 'Select chats first')); if (await confirmBox(L(`将删除 ${ui.sel.size} 个聊天，删除后不可恢复。`, `Delete ${ui.sel.size} chats? This cannot be undone.`), { danger: true, ok: L('删除', 'Delete') })) { C.deleteConvs(App.me, [...ui.sel]); ui.sel.clear(); ui.batch = false; toast(L('已删除', 'Deleted')); } };

  function convView(cid) {
    if (cid === 'sys') {
      const list = (S().notifications[App.me] || []).filter(n => n.type === 'system' || n.type === 'takedown');
      return `<div class="conv"><header class="conv-h"><button class="icon-btn" data-a="goChat">${icon('back')}</button><span class="sp-ic green">${icon('bell')}</span><b class="grow">${L('系统通知', 'System notices')}</b></header>
        <div class="conv-msgs">${list.map(n => `<div class="sys-card"><div class="tiny muted">${fullTime(n.at)}</div><div>${App.notifText(n)}</div></div>`).join('') || `<div class="empty">${L('暂无系统通知', 'No system notices')}</div>`}</div></div>`;
    }
    const d = S().dms.find(x => x.id === cid); if (!d) return '';
    const peer = d.users.find(x => x !== App.me) || App.me; const u = user(peer); const m = C.convMeta(App.me, d.id);
    const msgs = d.msgs.filter(x => x.at > m.deletedBefore); const blocked = (S().blacklist[App.me] || []).includes(peer);
    return `<div class="conv"><header class="conv-h"><button class="icon-btn" data-a="goChat">${icon('back')}</button>${ava(peer, 38, { dot: true })}<div class="grow"><b>${esc(u.nickname)}</b> ${App.dcBadge ? App.dcBadge(peer) : ''} ${gMark(peer)}<div class="tiny ${isOnline(peer) ? 'on-txt' : 'muted'}">${isOnline(peer) ? 'Online' : 'Offline'}</div></div><button class="icon-btn" data-a="profile" data-id="${peer}">${icon('more')}</button></header>
      <div class="conv-msgs" id="convMsgs" data-scroll="conv-${d.id}" data-stick="bottom">${msgs.map((x, i) => { const mine = x.from === App.me; const showT = i === 0 || x.at - msgs[i - 1].at > 600000; return `${showT ? `<div class="conv-time">${fullTime(x.at)}</div>` : ''}<div class="bub-row ${mine ? 'mine' : ''}">${mine ? '' : ava(x.from, 32)}${x.sticker ? `<div class="bub stk"><img class="stk-msg" src="${(C.STICKERS.find(s => s.id === x.sticker) || {}).src}" alt=""></div>` : (App.decoBubble && App.decoBubble(x.from, esc(x.text), x.text, 'bub')) || `<div class="bub">${esc(x.text)}${x.auto ? ` <span class="tag-sim">◎ ${L('模拟回复', 'Auto')}</span>` : ''}</div>`}${mine ? ava(x.from, 32) : ''}</div>`; }).join('')}</div>
      ${blocked ? `<div class="conv-blocked">${L('你已将对方加入黑名单', 'You blocked this user')} <button class="btn xs ghost" data-a="toggleBlock" data-id="${peer}">${L('移出黑名单', 'Unblock')}</button></div>` : `<div class="conv-input"><button class="icon-btn" data-a="dmEmoji" title="${L('表情', 'Stickers')}">${icon('smile')}</button><input id="dmText" maxlength="500" placeholder="${L('发消息…', 'Message…')}" data-enter="sendDm" autocomplete="off"><button class="btn sm" data-a="sendDm" data-id="${peer}">${icon('send')}</button></div>`}</div>`;
  }
  act.goChat = () => go('chat');
  const REPLIES = ['好呀～', '哈哈哈', '收到！', '等我一下 ✨', 'OK!', '晚点房间见 ♡', '真的吗？', '👍'];
  act.sendDm = el => {
    const input = document.getElementById('dmText'); const d = S().dms.find(x => x.id === App.parse().arg); const peer = d.users.find(x => x !== App.me) || App.me;
    if (guard(() => C.sendDm(App.me, peer, input.value))) {
      input.value = '';
      if (peer !== App.me && Math.random() < .7) setTimeout(() => { guard(() => C.tx(() => { const dd = S().dms.find(x => x.id === d.id); if (!(S().blacklist[peer] || []).includes(App.me)) dd.msgs.push({ id: C.uid('M'), from: peer, text: REPLIES[Math.floor(Math.random() * REPLIES.length)], at: C.now(), auto: true }); })); }, 1600);
    }
  };
  act.dmEmoji = () => { modal({ id: 'emoji', sheet: true, cls: 'wide', title: L('表情', 'Stickers'), body: '<div id="stkBody">' + App.stickerPanel('dm') + '</div>' }); };
  App.dmAutoReply = (cid, peer) => { if (peer === App.me || S().meta.clean || Math.random() > .7) return; setTimeout(() => { guard(() => C.tx(() => { const dd = S().dms.find(x => x.id === cid); if ((S().blacklist[peer] || []).includes(App.me)) return; const st = C.STICKERS[Math.floor(Math.random() * C.STICKERS.length)]; dd.msgs.push(Math.random() < .5 ? { id: C.uid('M'), from: peer, text: '', sticker: st.id, at: C.now(), auto: true } : { id: C.uid('M'), from: peer, text: REPLIES[Math.floor(Math.random() * REPLIES.length)], at: C.now(), auto: true }); })); }, 1600); };
  act.openDm = el => { const peer = el.dataset.id; let cid; guard(() => { cid = C.openDm(App.me, peer); }); closeAll(); ui.chatTab = 'msg'; go('chat/' + cid); };

  function friendsPane() {
    const me = App.me; const t = ui.friendTab;
    let ids = [];
    if (t === 'following') ids = S().follows.filter(f => f.from === me).map(f => f.to);
    else if (t === 'followers') ids = S().follows.filter(f => f.to === me).map(f => f.from);
    else ids = S().blacklist[me] || [];
    const friends = S().follows.filter(f => f.from === me && C.isFriend(me, f.to)).length;
    const q = (ui.findQ || '').trim().toLowerCase();
    const found = q ? Object.values(S().users).filter(u => u.id !== me && (u.nickname.toLowerCase().includes(q) || u.displayId.includes(q) || u.username.includes(q))).slice(0, 8) : [];
    return `<div class="search-box mt8">${icon('user_plus')}<input id="findQ" placeholder="${L('搜索昵称 / ID 添加好友', 'Find people by name / ID')}" data-input="findUser" value="${esc(ui.findQ || '')}"></div>
      ${q ? `<div class="list mt8">${found.map(u => personRow(u.id, 'search')).join('') || `<div class="small muted">${L('没有找到用户', 'No users found')}</div>`}</div>` : ''}
      <div class="friend-tabs mt12">
        <button class="${t === 'following' ? 'on' : ''}" data-a="friendTab" data-k="following"><b>${S().follows.filter(f => f.from === me).length}</b>Following</button>
        <button class="${t === 'followers' ? 'on' : ''}" data-a="friendTab" data-k="followers"><b>${S().follows.filter(f => f.to === me).length}</b>Followers</button>
        <button class="${t === 'blacklist' ? 'on' : ''}" data-a="friendTab" data-k="blacklist"><b>${(S().blacklist[me] || []).length}</b>Blacklist</button>
      </div>
      <div class="tiny muted mt8">${L(`互相关注即为好友 · 你共有 ${friends} 位好友（仅自己可见）`, `Mutual follows are friends · ${friends} friends (only you can see)`)}</div>
      <div class="list mt8">${ids.map(x => personRow(x, t)).join('') || `<div class="empty small">${L('列表为空', 'Empty')}</div>`}</div>`;
  }
  function personRow(x, t) {
    const u = user(x); const me = App.me; const fr = C.isFriend(me, x); const fo = C.isFollowing(me, x);
    let btn;
    if (t === 'blacklist') btn = `<button class="btn xs ghost" data-a="toggleBlock" data-id="${x}">${L('移出黑名单', 'Unblock')}</button>`;
    else if (fr) btn = `<button class="btn xs soft" data-a="toggleFollow" data-id="${x}">${L('互相关注', 'Friends')}</button>`;
    else if (fo) btn = `<button class="btn xs soft" data-a="toggleFollow" data-id="${x}">${L('已关注', 'Following')}</button>`;
    else btn = `<button class="btn xs" data-a="toggleFollow" data-id="${x}">${t === 'followers' ? L('回关', 'Follow back') : L('关注', 'Follow')}</button>`;
    return `<div class="li person">${ava(x, 44, { dot: true })}<div class="grow" data-a="profile" data-id="${x}"><div class="row"><b>${esc(u.nickname)}</b>${gMark(x)}${lvPill(x)}${vipPill(x)}</div><div class="tiny muted ellipsis">${esc(u.signature || '')}</div></div>${btn}</div>`;
  }
  act.friendTab = el => { ui.friendTab = el.dataset.k; App.render(); };
  act.findUser = el => { ui.findQ = el.value; App.render(); };
  act.toggleFollow = async el => {
    const x = el.dataset.id; if (C.isFollowing(App.me, x) && !(await confirmBox(L('确定取消关注吗？', 'Unfollow?')))) return;
    guard(() => { const on = C.toggleFollow(App.me, x); toast(on ? (C.isFriend(App.me, x) ? L('已互相关注，成为好友 ♡', 'You are now friends ♡') : L('已关注', 'Followed')) : L('已取消关注', 'Unfollowed')); });
  };
  act.toggleBlock = async el => {
    const x = el.dataset.id; const on = !(S().blacklist[App.me] || []).includes(x);
    if (on && !(await confirmBox(L('拉黑后将互相取消关注，对方无法给你发消息或送礼。', 'Blocking removes follows both ways; they cannot message or gift you.'), { danger: true, ok: L('拉黑', 'Block') }))) return;
    guard(() => { C.toggleBlock(App.me, x); toast(on ? L('已加入黑名单', 'Blocked') : L('已移出黑名单', 'Unblocked')); closeAll(); });
  };

  /* =====================================================================
   * 动态 MOMENTS
   * ===================================================================== */
  P.feed = {
    tab: 'feed', title: () => L('动态', 'Moments'),
    render() {
      const me = App.me; const f = ui.feedFilter; const blk = S().blacklist[me] || [];
      let list = S().moments.filter(m => m.status !== 'deleted' && (m.status === 'ok' || m.author === me) && !blk.includes(m.author));
      if (f === 'friends') list = list.filter(m => m.author === me || C.isFriend(me, m.author));
      if (f === 'pinned') list = list.filter(m => (S().pinnedUsers[me] || []).includes(m.author));
      const unread = (S().notifications[me] || []).filter(n => !n.read).length;
      return `<div class="page feed">
        <header class="top-h"><h2 class="page-title">${L('动态', 'Moments')}</h2><div class="row"><button class="icon-btn" data-a="go" data-to="notices" title="${L('通知', 'Notices')}">${icon('bell')}${unread ? `<i class="dot">${unread}</i>` : ''}</button><button class="icon-btn add" data-a="compose">${icon('plus')}</button></div></header>
        <div class="seg feed-seg">${[['all', '全部', 'All'], ['friends', '好友', 'Friends'], ['pinned', '置顶', 'Pinned']].map(([k, zh, en]) => `<button class="${f === k ? 'on' : ''}" data-a="feedF" data-k="${k}">${L(zh, en)}</button>`).join('')}</div>
        ${f === 'pinned' ? `<p class="tiny muted">${L('「置顶」显示你置顶用户的动态，在对方主页可设置置顶；置顶用户发布新动态时会通知你。', '"Pinned" shows posts from users you pinned (set on their profile); you get notified when they post.')}</p>` : ''}
        <div class="moments">${list.map(momentCard).join('') || `<div class="empty">${A.emblem(100, 'sleep')}<div>${L('这里还没有动态', 'Nothing here yet')}</div></div>`}</div>
        
      </div>`;
    },
    after() { document.querySelectorAll('.moment[data-mid]').forEach(el => C.logMomentView(App.me, el.dataset.mid)); }
  };
  function richText(t, mentions) {
    let h = esc(t); (mentions || []).forEach(id => { const u = user(id); if (u) h = h.split('@' + esc(u.nickname)).join(`<a class="mention" data-a="profile" data-id="${id}">@${esc(u.nickname)}</a>`); }); return h;
  }
  function mediaHtml(media) {
    if (!media || !media.length) return '';
    const items = media.map((md, i) => {
      if (md.type === 'video') return `<div class="md video"><video src="${md.src}" controls playsinline preload="metadata"></video>${md.ephemeral ? `<span class="tag-sim md-tag">${L('仅本次会话', 'Session only')}</span>` : ''}</div>`;
      if (md.type === 'img') return `<div class="md" data-a="viewImg" data-src="${i}"><img src="${md.src}" alt=""></div>`;
      return `<div class="md">${A.photo(md.art)}</div>`;
    });
    return `<div class="media-grid n${Math.min(media.length, 4)}">${items.join('')}</div>`;
  }
  function momentCard(m) {
    const u = user(m.author); const me = App.me; const mine = m.author === me;
    if (m.status === 'removed') return `<article class="moment removed card"><div class="row">${ava(m.author, 40)}<div class="grow"><b>${esc(u.nickname)}</b><div class="tiny muted">${ago(m.createdAt)}</div></div><span class="tag red">${L('已下架', 'Taken down')}</span></div><p class="small muted">${L('该动态因违规已被平台下架，仅你可见此提示。', 'This moment was removed by the platform. Only you can see this notice.')}</p></article>`;
    return `<article class="moment card" data-mid="${m.id}">
      <div class="row">${ava(m.author, 42, { dot: true })}<div class="grow"><div class="row"><b data-a="profile" data-id="${m.author}">${esc(u.nickname)}</b>${gMark(m.author)}${lvPill(m.author)}</div><div class="tiny muted">${ago(m.createdAt)}</div></div><button class="icon-btn" data-a="momentMore" data-id="${m.id}">${icon('more')}</button></div>
      ${m.text ? `<p class="m-text">${richText(m.text, m.mentions)}</p>` : ''}
      ${mediaHtml(m.media)}
      <div class="m-actions">
        <button class="${m.likes.includes(me) ? 'on like' : ''}" data-a="react" data-k="likes" data-id="${m.id}">${icon('heart')}<span>${m.likes.length || 'Like'}</span></button>
        <button class="${m.bads.includes(me) ? 'on bad' : ''}" data-a="react" data-k="bads" data-id="${m.id}">${icon('bad')}<span>${m.bads.length || 'Bad'}</span></button>
        <button data-a="momentDetail" data-id="${m.id}">${icon('comment')}<span>${m.comments.length || L('评论', 'Comment')}</span></button>
        ${mine ? '' : `<button data-a="reportThing" data-type="moment" data-id="${m.id}">${icon('flag')}<span>${L('举报', 'Report')}</span></button>`}
      </div>
      ${m.comments.length ? `<div class="m-comments" data-a="momentDetail" data-id="${m.id}">${m.comments.slice(-2).map(c => `<div class="small"><b>${esc(user(c.uid).nickname)}</b>：${esc(c.text)}</div>`).join('')}${m.comments.length > 2 ? `<div class="tiny muted">${L(`查看全部 ${m.comments.length} 条评论`, `View all ${m.comments.length} comments`)}</div>` : ''}</div>` : ''}
    </article>`;
  }
  act.feedF = el => { ui.feedFilter = el.dataset.k; App.render(); };
  act.react = el => guard(() => C.reactMoment(App.me, el.dataset.id, el.dataset.k));
  act.momentMore = el => {
    const m = S().moments.find(x => x.id === el.dataset.id); const mine = m.author === App.me; const pinned = (S().pinnedUsers[App.me] || []).includes(m.author);
    modal({ sheet: true, title: '', body: `<div class="col">${mine ? `<button class="btn danger block" data-a="delMoment" data-id="${m.id}">${icon('trash')} ${L('删除动态', 'Delete')}</button>` : `<button class="btn soft block" data-a="pinUser" data-id="${m.author}">${icon('pin')} ${pinned ? L('取消置顶 TA 的动态', 'Unpin this user') : L('置顶 TA 的动态', 'Pin this user')}</button><button class="btn ghost block" data-a="reportThing" data-type="moment" data-id="${m.id}">${icon('flag')} ${L('举报', 'Report')}</button>`}<button class="btn ghost block" data-a="closeModal">${L('取消', 'Cancel')}</button></div>` });
  };
  act.delMoment = async el => { closeAll(); if (await confirmBox(L('删除后无法恢复，确定删除这条动态吗？', 'Delete this moment permanently?'), { danger: true, ok: L('删除', 'Delete') })) { guard(() => C.deleteMoment(App.me, el.dataset.id)); toast(L('已删除', 'Deleted')); } };
  act.pinUser = el => { guard(() => { const on = C.togglePinUser(App.me, el.dataset.id); toast(on ? L('已置顶，TA 发布新动态时会通知你', 'Pinned — you will be notified of new posts') : L('已取消置顶', 'Unpinned')); }); closeAll(); };
  act.momentDetail = el => {
    const m = S().moments.find(x => x.id === el.dataset.id); ui.detailId = m.id;
    modal({ id: 'mDetail', cls: 'wide', title: L('动态详情', 'Moment'), body: `<div id="mDetailBody"></div>` });
    renderDetail();
  };
  function renderDetail() {
    const b = document.getElementById('mDetailBody'); if (!b) return; const m = S().moments.find(x => x.id === ui.detailId);
    b.innerHTML = `${momentCard(m).replace('class="moment card"', 'class="moment flat"')}<h4 class="mt12 mb8">${L('评论', 'Comments')} (${m.comments.length})</h4><div class="list">${m.comments.map(c => `<div class="li">${ava(c.uid, 32)}<div class="grow"><div class="row"><b class="small">${esc(user(c.uid).nickname)}</b><span class="tiny muted">${ago(c.at)}</span></div><div class="small">${esc(c.text)}</div></div></div>`).join('') || `<div class="small muted">${L('还没有评论', 'No comments yet')}</div>`}</div>
      <div class="conv-input mt12"><input id="cmText" placeholder="${L('写评论…', 'Write a comment…')}" data-enter="sendComment" maxlength="200"><button class="btn sm" data-a="sendComment">${icon('send')}</button></div>`;
  }
  act.sendComment = () => { const i = document.getElementById('cmText'); if (guard(() => C.commentMoment(App.me, ui.detailId, i.value))) { renderDetail(); const n = document.getElementById('cmText'); n && n.focus(); } };
  act.reportThing = el => {
    closeAll();
    const reasons = [['spam', '广告 / 垃圾信息', 'Spam'], ['abuse', '辱骂 / 骚扰', 'Abuse'], ['adult', '色情低俗', 'Adult content'], ['fake', '冒充他人', 'Impersonation'], ['other', '其他', 'Other']];
    modal({ title: L('举报', 'Report'), body: `<div class="field"><label>${L('原因', 'Reason')}</label><select class="select" id="rp_r">${reasons.map(([k, zh, en]) => `<option value="${k}">${L(zh, en)}</option>`).join('')}</select></div><div class="field"><label>${L('补充说明', 'Details')}</label><textarea class="textarea" id="rp_n" maxlength="300"></textarea></div><p class="tiny muted">${L('平台 Admin 核实后可下架内容，并通知违规用户。', 'Admin verifies reports, may take content down and notify the user.')}</p>`, foot: `<button class="btn" data-a="submitReport" data-type="${el.dataset.type}" data-id="${el.dataset.id}">${L('提交举报', 'Submit')}</button>` });
  };
  act.submitReport = el => { if (guard(() => C.report(App.me, el.dataset.type, el.dataset.id, document.getElementById('rp_r').value, document.getElementById('rp_n').value))) { act.closeModal(el); toast(L('举报已提交，感谢你守护克拉岛', 'Report submitted. Thank you!'), 'ok'); } };

  /* 发布动态：照片（多张）或 ≤30 秒视频，@用户 */
  act.compose = () => {
    ui.draft = { media: [], mentions: [] };
    const friends = S().follows.filter(f => f.from === App.me).map(f => f.to);
    modal({ id: 'compose', cls: 'wide', title: L('发布动态', 'New moment'), body: `
      <textarea class="textarea" id="cp_text" maxlength="500" placeholder="${L('分享此刻的心情…', 'Share the moment…')}"></textarea>
      <div id="cp_media" class="cp-media"></div>
      <div class="row wrap mt8"><label class="btn sm soft">${icon('image')} ${L('照片', 'Photos')}<input type="file" accept="image/*" multiple hidden data-change="pickPhotos"></label><label class="btn sm soft">${icon('video')} ${L('视频 ≤30 秒', 'Video ≤30s')}<input type="file" accept="video/*" hidden data-change="pickVideo"></label></div>
      <div class="field mt12"><label>@ ${L('提醒谁看（对方会收到通知）', 'Mention (they get notified)')}</label><div class="row wrap" id="cp_at"></div><button class="btn sm soft mt8" data-a="atPicker">${icon('at')} ${L('选择好友', 'Choose friends')}</button></div>`,
      foot: `<button class="btn" data-a="publish">${L('发布', 'Post')}</button>` });
  };
  function drawAt() { const b = document.getElementById('cp_at'); if (!b) return; const l = ui.draft.mentions; b.innerHTML = l.map(x => `<span class="to-chip on">${ava(x, 22, { link: false, frame: false })}<span>${esc(user(x).nickname)}</span><button class="x" data-a="rmAt" data-id="${x}">${icon('x')}</button></span>`).join(''); }
  act.rmAt = el => { ui.draft.mentions = ui.draft.mentions.filter(x => x !== el.dataset.id); drawAt(); };
  act.atPicker = () => {
    const pool = [...new Set([...S().follows.filter(f => f.from === App.me).map(f => f.to), ...S().follows.filter(f => f.to === App.me).map(f => f.from)])].filter(x => user(x) && !(S().blacklist[App.me] || []).includes(x));
    const sel = new Set(ui.draft.mentions); let q = '';
    const ov = modal({ id: 'atPick', title: L('@好友', '@ Friends'), body: `<input class="input mb8" id="atQ" placeholder="${L('搜索昵称或 ID', 'Search nickname or ID')}"><div class="list at-list" id="atList"></div>`, foot: `<button class="btn block" id="atOk">${L('确定', 'Done')}</button>` });
    const draw = () => { const k = q.trim().toLowerCase(); ov.querySelector('#atList').innerHTML = pool.filter(x => !k || user(x).nickname.toLowerCase().includes(k) || user(x).displayId.includes(k)).map(x => `<label class="li at-row"><input type="checkbox" data-id="${x}" ${sel.has(x) ? 'checked' : ''}>${ava(x, 32, { link: false })}<b class="grow small">${esc(user(x).nickname)}</b>${C.isFriend(App.me, x) ? `<span class="tag">${L('好友', 'Friend')}</span>` : ''}</label>`).join('') || `<div class="empty small muted">${L('没有找到', 'No match')}</div>`; };
    draw();
    ov.querySelector('#atQ').addEventListener('input', e => { q = e.target.value; draw(); });
    ov.addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.id; if (!id) return; if (e.target.checked) sel.add(id); else sel.delete(id); });
    ov.querySelector('#atOk').addEventListener('click', () => { ui.draft.mentions = [...sel]; ov._close(); drawAt(); });
  };
  act.toggleAt = el => { const id = el.dataset.id; const l = ui.draft.mentions; const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id); el.classList.toggle('on', i < 0); };
  function drawMedia() { const b = document.getElementById('cp_media'); if (!b) return; b.innerHTML = ui.draft.media.map((m, i) => `<div class="cp-item">${m.type === 'video' ? `<video src="${m.src}" muted></video><span class="tag">${m.secs}s</span>` : `<img src="${m.src}">`}<button data-a="rmMedia" data-i="${i}">${icon('x')}</button></div>`).join(''); }
  act.rmMedia = el => { ui.draft.media.splice(+el.dataset.i, 1); drawMedia(); };
  function compress(file, max = 900) {
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .8)); }; img.onerror = rej; img.src = fr.result; }; fr.onerror = rej; fr.readAsDataURL(file); });
  }
  App.compress = compress;
  act.pickPhotos = async el => {
    if (ui.draft.media.some(m => m.type === 'video')) { toast(L('照片和视频不能同时发布', 'Photos and video cannot be mixed'), 'err'); el.value = ''; return; }
    const files = [...el.files].slice(0, 9 - ui.draft.media.length);
    for (const f of files) { try { ui.draft.media.push({ type: 'img', src: await compress(f) }); } catch (e) { toast(L('图片读取失败', 'Failed to read image'), 'err'); } }
    el.value = ''; drawMedia();
  };
  act.pickVideo = el => {
    const f = el.files[0]; el.value = ''; if (!f) return;
    if (ui.draft.media.length) return toast(L('视频需单独发布', 'Post a video on its own'), 'err');
    const url = URL.createObjectURL(f); const v = document.createElement('video'); v.preload = 'metadata';
    v.onloadedmetadata = () => {
      if (v.duration > 30.5) { URL.revokeObjectURL(url); return toast(I.errMsg({ code: 'VIDEO_TOO_LONG' }), 'err'); }
      const secs = Math.round(v.duration);
      if (f.size <= 2.5 * 1024 * 1024) { const fr = new FileReader(); fr.onload = () => { ui.draft.media = [{ type: 'video', src: fr.result, secs }]; drawMedia(); }; fr.readAsDataURL(f); }
      else { ui.draft.media = [{ type: 'video', src: url, secs, ephemeral: true }]; drawMedia(); toast(L('视频较大，只能在这次打开时播放', 'Large video: playable this session only in prototype'), ''); }
    };
    v.onerror = () => toast(L('无法读取视频', 'Cannot read video'), 'err'); v.src = url;
  };
  act.publish = el => {
    let text = document.getElementById('cp_text').value; const d = ui.draft;
    d.mentions.forEach(id => { const n = '@' + user(id).nickname; if (!text.includes(n)) text += ' ' + n; });
    if (guard(() => C.postMoment(App.me, text, d.media, d.mentions))) { act.closeModal(el); ui.feedFilter = 'all'; toast(L('发布成功', 'Posted'), 'ok'); go('feed'); }
  };

  /* 通知 */
  P.notices = {
    tab: 'feed', title: () => L('通知', 'Notices'),
    render() {
      const all = S().notifications[App.me] || []; const f = ui.noticeF || 'all';
      const map = { mention: ['mention'], pinned: ['pinnedPost'], takedown: ['takedown'], other: ['comment', 'follow', 'system'] };
      const list = f === 'all' ? all : all.filter(n => map[f].includes(n.type));
      return `<div class="page">${back(L('通知', 'Notices'), `<button class="btn xs ghost" data-a="readAll">${L('全部已读', 'Mark all read')}</button>`)}
        <div class="chips mb12">${[['all', '全部', 'All'], ['mention', '@我', '@Me'], ['pinned', '置顶动态', 'Pinned posts'], ['takedown', '下架通知', 'Takedowns'], ['other', '其他', 'Other']].map(([k, zh, en]) => `<button class="chip ${f === k ? 'on' : ''}" data-a="noticeF" data-k="${k}">${L(zh, en)}</button>`).join('')}</div>
        <div class="list card">${list.map(n => `<div class="li notice ${n.read ? '' : 'unread'}" ${n.momentId ? `data-a="openMoment" data-id="${n.momentId}" data-nid="${n.id}"` : `data-a="readNotice" data-id="${n.id}"`}>${n.from ? ava(n.from, 38, { link: false }) : `<span class="sp-ic green">${icon(n.type === 'takedown' ? 'flag' : 'bell')}</span>`}<div class="grow"><div class="small">${App.notifText(n)}</div><div class="tiny muted">${ago(n.at)}</div></div>${n.read ? '' : '<i class="udot"></i>'}${!n.momentId && noticeLink(n) ? '<span class="nt-go">›</span>' : ''}</div>`).join('') || `<div class="empty">${L('暂无通知', 'No notices')}</div>`}</div></div>`;
    }
  };
  act.noticeF = el => { ui.noticeF = el.dataset.k; App.render(); };
  act.readAll = () => C.readNotifs(App.me, 'all');
  /* 通知点进去：有相关页面就跳过去（同时标为已读）；没有的就只标为已读 */
  function noticeLink(n) { const zh = (n.text && n.text.zh) || ''; const S0 = S();
    if (n.type === 'follow' && n.from) return 'user/' + n.from;
    if (n.kind === 'xfer') return 'xferlog';
    if (n.kind === 'dc') return /资格/.test(zh) ? 'dc' : 'wallet';
    if (n.kind === 'work') return 'money';
    if (/充值|币币|新用户福利|克拉金/.test(zh) && !/举报/.test(zh)) return 'wallet';
    if (/主播/.test(zh)) return 'host';
    if (/公会/.test(zh)) return 'guild';
    const rm = (S0.rooms || []).find(x => x.status === 'open' && x.name && x.name.zh && zh.includes('「' + x.name.zh + '」')); if (rm && /房间|开厅/.test(zh) && !/关闭/.test(zh)) return 'room/' + rm.id;
    return null; }
  act.readNotice = el => { const n = (S().notifications[App.me] || []).find(x => x.id === el.dataset.id); if (!n) return; if (!n.read) C.readNotifs(App.me, n.id); const to = noticeLink(n); if (to) App.go(to); }; // 点一条：已读 + 有相关页面就过去
  act.openMoment = el => { C.readNotifs(App.me, el.dataset.id); const m = S().moments.find(x => x.id === el.dataset.id); if (!m || m.status === 'deleted') return toast(L('动态已删除', 'Moment deleted')); act.momentDetail(el); };
  act.viewImg = el => { const img = el.querySelector('img'); if (img) modal({ cls: 'xwide', body: `<img src="${img.src}" style="width:100%;border-radius:16px">` }); };

  /* =====================================================================
   * 我 ME
   * ===================================================================== */
  const bday = u => u.birthday ? L(`${u.birthday.m}月${u.birthday.d}日`, `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][u.birthday.m - 1]} ${u.birthday.d}`) : '—';
  /* ---------- 个人主页组件（按三端设计图） ---------- */
  function framedAva(id, size) {
    const u = user(id); const hf = App.hostLv(id) >= 1;
    return `<span class="fava ${hf ? 'has-hf' : ''}" style="--fs:${size}px"><span class="fava-in">${u.avatarImg ? `<img src="${u.avatarImg}" alt="">` : A.avatar(u.avatarSeed, size)}</span>${hf ? '<img class="host-frame" src="assets/host/item1.webp" alt="">' : A.avatarFrame()}</span>`;
  }
  const bannerOf = (id, variant) => { const u = user(id); return u.bgImg ? `<img src="${u.bgImg}" alt="">` : `<img src="assets/images/profile-cover.png" alt="" class="cover-img ${variant}">`; };
  const titleBadge = id => { const own = S().userBadges[id] || []; const b = own.length ? S().badges.find(x => x.id === own[own.length - 1].id) : null; return b ? `<span class="title-chip">${icon('diamond')}${esc(T(b.name))}</span>` : ''; };
  const joinDate = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function statsRow(id) {
    const friends = S().follows.filter(f => f.from === id && C.isFriend(id, f.to)).length;
    const following = S().follows.filter(f => f.from === id).length, fans = S().follows.filter(f => f.to === id).length;
    return `<div class="stats3"><div data-a="meStat" data-k="following"><b>${friends}</b><span>${L('好友', 'Friends')}</span></div><div data-a="meStat" data-k="following"><b>${following}</b><span>${L('关注', 'Following')}</span></div><div data-a="meStat" data-k="followers"><b>${fans}</b><span>${L('粉丝', 'Fans')}</span></div><em title="${L('好友数与粉丝数仅自己可见', 'Only visible to you')}">${icon('eye')}${L('仅自己可见', 'Only you')}</em></div>`;
  }
  function walletLux() {
    const u = meU();
    return `<section class="lux-wallet"><div class="lw-h">${icon('diamond')} <span class="grow">${L('我的钱包', 'My wallet')}</span><a href="#/wallet" class="lw-more">${L('明细', 'Details')} ›</a></div>
      <div class="lw-rows"><div class="lw-row" data-a="go" data-to="wallet"><span class="gem">${A.giftArt('ring', 34)}</span><div class="grow"><span>${L('克拉金', 'Carat Gold')}</span><b class="num">${rm(u.rmCents)}</b></div><button class="lw-plus" data-a="go" data-to="wallet">${icon('plus')}</button></div>
      <div class="lw-row" data-a="go" data-to="wallet"><span class="gem">${A.giftArt('wand', 34)}</span><div class="grow"><span>${L('币币', 'Coins')}</span><b class="num">${num(u.coins)}</b></div><button class="lw-plus" data-a="openRecharge">${icon('plus')}</button></div></div>
      <div class="lw-btns"><button class="btn gold" data-a="openRecharge">${L('充值', 'Top up')}</button><button class="btn" data-a="openWithdraw">${L('提现', 'Withdraw')}</button></div></section>`;
  }
  function levelCard(wide) {
    const u = meU(); const lv = C.levelOf(u.giftSpent); const pct = lv.next == null ? 100 : Math.floor((u.giftSpent - lv.cur) / (lv.next - lv.cur) * 100);
    const tier = C.WEALTH_TIERS[lv.tier];
    const need = lv.max ? L('已满级', 'Max level') : L(`距离 Lv.${lv.level + 1} 还需 ${num(lv.need)} 币币`, `${num(lv.need)} coins to Lv.${lv.level + 1}`);
    const big = lv.level ? A.wealthBadge(lv.level, wide ? 58 : 64, { cls: 'big' }) : `<span class="wbadge none">${A.logoDiamond(34)}<b>Lv.0</b></span>`;
    return `<section class="${wide ? 'lvbar' : 'lux-card lv-lux'} wl-card" data-a="lvInfo">${big}<div class="grow"><div class="wl-h"><b>${L('财富等级', 'Wealth level')}</b><span class="tiny muted">${L(tier[1], tier[2])}</span></div><div class="progress"><i style="width:${pct}%"></i></div><div class="wl-sub"><span>${L('累计', 'Total')} <b class="num">${num(u.giftSpent)}</b></span><span>${need}</span></div></div></section>`;
  }
  /* 魅力等级：累计收到礼物原价（不计自己送给自己） */
  function charmCard(wide) {
    const c = C.charmOf(C.charmValue(App.me)); const tier = C.CHARM_TIERS[c.tier]; const pct = c.next == null ? 100 : Math.floor((c.value - c.cur) / (c.next - c.cur) * 100);
    const need = c.max ? L('已满级', 'Max level') : L(`距离 Lv.${c.level + 1} 还需 ${num(c.need)} 魅力值`, `${num(c.need)} charm to Lv.${c.level + 1}`);
    const big = c.level ? A.charmBadge(c.level, wide ? 58 : 64, { cls: 'big' }) : `<span class="wbadge none cbadge"><span class="cm-ic">${icon('heart')}</span><b>Lv.0</b></span>`;
    return `<section class="${wide ? 'lvbar cm-tab' : 'lux-card lv-lux'} wl-card cm-card" data-a="charmInfo">${big}<div class="grow"><div class="wl-h"><b>${L('魅力等级', 'Charm level')}</b><span class="tiny muted">${L(tier[1], tier[2])}</span></div><div class="progress cm-prog"><i style="width:${pct}%"></i></div><div class="wl-sub"><span>${L('魅力值', 'Charm')} <b class="num">${num(c.value)}</b></span><span>${need}</span></div></div></section>`;
  }
  act.charmInfo = () => { const c = C.charmOf(C.charmValue(App.me));
    modal({ title: L('魅力等级', 'Charm level'), body: `<div class="wl-tiers">${[1, 21, 41, 61, 81].map((n, i) => `<div class="wl-tier ${c.tier === i + 1 ? 'on' : ''}">${A.charmBadge(n + 19, 46, { svgOnly: true })}<b>Lv.${n}–${n + 19}</b><span class="tiny">${L(C.CHARM_TIERS[i + 1][1], C.CHARM_TIERS[i + 1][2])}</span></div>`).join('')}</div>
      <p class="small">${L('按累计收到的礼物原价计算，永久累计、不会掉级。自己送给自己的礼物不计入。', 'Based on the full value of gifts you receive. Permanent; never drops. Gifts to yourself do not count.')}</p>
      <div class="tbl-wrap"><table class="tbl wl-tbl"><thead><tr><th>${L('等级', 'Level')}</th><th>${L('累计魅力值', 'Total charm')}</th></tr></thead><tbody>${[1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(n => `<tr class="${c.level >= n ? 'done' : ''}"><td>Lv.${n}</td><td class="num">${num(C.CHARM_TABLE[n])}</td></tr>`).join('')}</tbody></table></div>` }); };
  function photoCard(id, self, max = 4) {
    const ph = user(id).photos || []; const shown = ph.slice(0, max); const extra = ph.length - shown.length;
    return `<section class="lux-card"><div class="lux-h"><span class="lh-ic">${icon('image')}</span><b>${L('照片墙', 'Photo wall')} <small>(${ph.length})</small></b>${self ? '' : `<span class="more">${L('查看全部', 'View all')} ›</span>`}</div>
      <div class="pw-row">${shown.map((p, i) => `<div class="pw-item">${p.src ? `<img src="${p.src}">` : A.photo(p.art)}${self ? `<button class="pw-del" data-a="rmPhoto" data-i="${i}">${icon('x')}</button>` : ''}${!self && extra > 0 && i === shown.length - 1 ? `<span class="pw-more">+${extra}</span>` : ''}</div>`).join('')}
        ${self ? `<label class="pw-add">${icon('plus')}<span>${L('上传', 'Upload')}</span><input type="file" accept="image/*" multiple hidden data-change="addPhotos"></label>` : ''}${!ph.length && !self ? `<div class="small muted">${L('TA 还没有上传照片', 'No photos yet')}</div>` : ''}</div></section>`;
  }
  const giftMeta = (k, f) => `<span class="gh-meta"><span>${icon('diamond')}${num(gift(k).price)}</span>${f ? `<span>${new Date(f.at).toLocaleDateString(I.lang === 'en' ? 'en-GB' : 'zh-CN')}</span><span>${esc((user(f.from) || {}).nickname || '')}</span>` : ''}</span>`;
  function hallItems(id) {
    const agg = {}, first = {}; S().ledger.filter(e => e.userId === id && e.cat === 'gift_recv').forEach(e => { const k = e.meta.giftId; agg[k] = (agg[k] || 0) + e.meta.qty; if (!first[k] || e.at < first[k].at) first[k] = { at: e.at, from: e.meta.from }; });
    const ks = Object.keys(agg).filter(k => gift(k)).sort((a, b) => gift(b).price - gift(a).price);
    return { ks, agg, first, total: ks.reduce((s, k) => s + agg[k], 0) };
  }
  function giftHall(id, self, title) {
    const { ks, agg, first, total } = hallItems(id); const hid = 'gh_' + id;
    return `<section class="lux-card"><div class="lux-h"><span class="lh-ic gold">${icon('crown')}</span><b>${title || L('礼物展馆', 'Gift hall')}</b><a href="#/gifts" class="more" ${self ? '' : 'data-a="pvTab" data-k="hall"'}>${L(`共 ${total} 件`, `${total} gifts`)} ›</a></div>
      <div class="gift-hall"><button class="gh-arr l" data-a="ghScroll" data-id="${hid}" data-d="-1">${icon('back')}</button><div class="gh-row" id="${hid}">${ks.map(k => `<div class="gh-item">${A.giftDome(gift(k).art, 88)}<span class="gh-name">${esc(T(gift(k).name))} ×${agg[k]}</span>${giftMeta(k, first[k])}</div>`).join('') || `<div class="gh-empty grow">${L('展馆还空着，收到的礼物会在这里展出 ✨', 'Received gifts will be displayed here ✨')}</div>`}</div><button class="gh-arr r" data-a="ghScroll" data-id="${hid}" data-d="1">${icon('next')}</button></div>
      <div class="gh-dots"><i class="on"></i><i></i><i></i></div></section>`;
  }
  function noticeCard() {
    const ns = (S().notifications[App.me] || []).slice(0, 3);
    return `<section class="lux-card"><div class="lux-h"><span class="lh-ic">${icon('bell')}</span><b>${L('最新通知', 'Latest notices')}</b><a href="#/notices" class="more">${L('全部', 'All')} ›</a></div>
      ${ns.map(n => `<div class="n-mini" data-a="go" data-to="notices"><span class="n-ic">${icon(n.type === 'system' ? 'gift' : n.type === 'takedown' ? 'flag' : n.type === 'mention' ? 'at' : 'bell')}</span><div class="grow"><div class="small b">${App.notifText(n)}</div><div class="tiny muted">${ago(n.at)}</div></div></div>`).join('') || `<div class="small muted">${L('暂无通知', 'No notices')}</div>`}</section>`;
  }
  function badgeCard() {
    const own = S().userBadges[App.me] || [];
    return `<section class="lux-card" data-a="go" data-to="badges" style="cursor:pointer"><div class="lux-h"><span class="lh-ic">${icon('badge')}</span><b>${L('成就勋章', 'Achievements')}</b><span class="more">›</span></div>
      <div class="badge-row">${own.slice(-5).map(o => { const b = S().badges.find(x => x.id === o.id); return b ? `<span title="${esc(T(b.name))}">${A.badgeArt(b.icon, '#C9A24B', 50)}</span>` : ''; }).join('') || `<span class="small muted">${L('还没有勋章', 'No badges yet')}</span>`}</div></section>`;
  }
  const mTop = () => { const n = (S().notifications[App.me] || []).filter(x => !x.read).length; return `<header class="m-top"><div class="brand">${A.logoDiamond(28)}<div><b>Carat</b><span>${L('克拉岛', 'ISLE')}</span></div></div><button class="icon-btn" data-a="go" data-to="notices">${icon('bell')}${n ? `<i class="dot">${n}</i>` : ''}</button><div class="lang-seg"><button class="${I.lang === 'zh' ? 'on' : ''}" data-a="setLang" data-l="zh">中</button><button class="${I.lang === 'en' ? 'on' : ''}" data-a="setLang" data-l="en">EN</button></div><button class="icon-btn" data-a="go" data-to="settings">${icon('settings')}</button></header>`; };
  App.mTop = mTop;

  /* 他人视角的个人资料（他人主页 & 「我」页右侧预览共用） */
  function profileView(id, o = {}) {
    const u = user(id); const self = id === App.me; const online = isOnline(id); const tab = ui.pvTab || 'info';
    const room = online && u.roomId && roomOf(u.roomId); const hideRoom = u.invisible && C.vipLevel(id) && S().config.vipHideRoom;
    const fr = C.isFriend(App.me, id), fo = C.isFollowing(App.me, id); const blocked = (S().blacklist[App.me] || []).includes(id);
    const actions = self ? `<div class="pv-actions"><span class="tiny muted">${icon('eye')} ${L('这是其他人看到的你', 'This is how others see you')}</span></div>`
      : blocked ? `<div class="pv-actions"><button class="btn ghost" data-a="toggleBlock" data-id="${id}">${L('移出黑名单', 'Unblock')}</button></div>`
      : `<div class="pv-actions"><button class="btn ${fr || fo ? 'ghost' : ''}" data-a="toggleFollow" data-id="${id}">${fr ? icon('users') + ' ' + L('已是好友', 'Friends') : fo ? L('已关注', 'Following') : icon('plus') + ' ' + L('添加好友', 'Add friend')}</button><button class="btn ghost" data-a="openDm" data-id="${id}">${icon('chat')} ${L('私聊', 'Chat')}</button><button class="btn ghost" data-a="openGift" data-to="${id}">${icon('gift')} ${L('送礼', 'Gift')}</button></div>`;
    const info = `<section class="pv-info"><div class="lux-h"><span class="lh-ic">${icon('me')}</span><b>${L('基本信息', 'Basic info')}</b></div>
      <dl><dt>${icon('me')}${L('昵称', 'Nickname')}</dt><dd>${esc(u.nickname)}</dd><dt>${icon('heart')}${L('性别', 'Gender')}</dt><dd>${u.gender === 'F' ? `<span class="gender F">${L('女', 'Female')}</span>` : u.gender === 'M' ? `<span class="gender M">${L('男', 'Male')}</span>` : '—'}</dd><dt>${icon('calendar')}${L('生日', 'Birthday')}</dt><dd>${bday(u)}</dd><dt>${icon('globe')}${L('地区', 'Region')}</dt><dd>${esc(u.region || '—')}</dd><dt>${icon('edit')}${L('个性签名', 'Signature')}</dt><dd>${esc(u.signature || '—')}</dd></dl></section>`;
    let body = '';
    if (tab === 'info') body = info + photoCard(id, false, 4) + giftHall(id, false);
    else if (tab === 'moments') { const ms = S().moments.filter(m => m.author === id && m.status === 'ok').slice(0, 6); body = `<section class="lux-card">${ms.map(m => `<div class="mini-moment" data-a="momentDetail" data-id="${m.id}">${m.media[0] ? `<span class="mm-thumb">${m.media[0].type === 'art' ? A.photo(m.media[0].art) : m.media[0].type === 'img' ? `<img src="${m.media[0].src}">` : icon('video')}</span>` : ''}<span class="small grow ellipsis">${esc(m.text)}</span><span class="tiny muted">${ago(m.createdAt)}</span></div>`).join('') || `<div class="small muted">${L('暂无动态', 'No moments')}</div>`}</section>`; }
    else body = giftHall(id, false);
    return `<div class="pv ${o.preview ? 'preview' : ''}">
      <header class="pv-bar">${o.preview ? `<span></span>` : `<button class="icon-btn" data-a="back">${icon('back')}</button>`}<b>${o.preview ? L('个人主页 · 他人视角', 'Profile · as others see it') : L('个人资料', 'Profile')}</b>${self ? '<span></span>' : `<button class="icon-btn" data-a="userMore" data-id="${id}">${icon('more')}</button>`}</header>
      <div class="pv-banner">${bannerOf(id, 'sunset')}</div>
      <div class="pv-head">${framedAva(id, o.preview ? 104 : 120)}<div class="pv-id"><h2>${esc(u.nickname)} ${App.dcBadge ? App.dcBadge(id) : ''} ${u.gender ? `<span class="gender ${u.gender}">${u.gender === 'F' ? '♀' : '♂'}</span>` : ''}</h2>
        <div class="hero-meta">ID: ${u.displayId} ${lvPill(id)}${A.charmPill(C.charmOf(C.charmValue(id)).level)}${vipPill(id)}${App.hostBadge(id)}${App.collBadge(id)}${titleBadge(id)}</div>
        ${App.koiPlate && App.koiPlate(id) ? `<div class="koi-pwrap">${App.koiPlate(id)}</div>` : ''}
        <div class="hero-meta"><span class="${online ? 'on-dot' : 'off-dot'}">● ${online ? L('在线', 'Online') : L('离线', 'Offline')}</span>${u.region ? `<span>· ${esc(u.region)}</span>` : ''}</div>
        <div class="hero-sign">${esc(u.signature || '')}</div></div></div>
      ${room && !hideRoom && !self ? `<div class="hero-room" data-a="stepRoom" data-id="${room.id}" data-host="${id}"><span class="room-thumb">${A.cover(room.cover)}</span><div class="grow"><div class="tiny muted">${L('TA 正在房间', 'Currently in room')}</div><b>${esc(T(room.name))}</b></div><span class="btn xs">${L('进入', 'Join')}</span></div>` : ''}
      ${actions}
      <div class="pv-tabs">${[['info', '资料', 'Info'], ['moments', '动态', 'Moments'], ['hall', '礼物展馆', 'Gift hall']].map(([k, zh, en]) => `<button class="${tab === k ? 'on' : ''}" data-a="pvTab" data-k="${k}">${L(zh, en)}</button>`).join('')}</div>
      ${App.hostLv(id) >= 4 ? hostCard(id) : ''}
      <div class="pv-body">${body}</div>
      ${App.hostLv(id) >= 5 ? `<div class="host-float" aria-hidden="true"><video src="assets/host/lv5_float.mp4" autoplay muted loop playsinline></video></div>` : ''}
      ${self ? '' : `<div class="pv-actionbar">${blocked ? '' : `<button class="btn ghost" data-a="toggleFollow" data-id="${id}">${fr ? L('已是好友', 'Friends') : fo ? L('已关注', 'Following') : '＋ ' + L('加为好友', 'Add friend')}</button><button class="btn" data-a="openDm" data-id="${id}">${icon('chat')} ${L('发起聊天', 'Chat')}</button>`}</div>`}
    </div>`;
  }

  P.me = {
    tab: 'me', title: () => L('我', 'Me'),
    render() {
      const u = meU(); const g = C.guildOf(App.me); const online = isOnline(App.me);
      const quick = [['shop', 'mall', '装饰商城', 'Decor Shop', ''], ['crown', 'vip', 'VIP 特权', 'VIP', ''], ['eye', 'visitors', '访客', 'Visitors', ''], ['shield', 'guild', '我的公会', 'My guild', ''], g ? ['task', 'host', '任务中心', 'Tasks', ''] : ['badge', 'badges', '成就勋章', 'Badges', ''], ['medal', 'fanmedals', '粉丝勋章', 'Fan medals', 'q-hide-m']];
      const more = [['shop', 'myDeco', '我的装饰', 'My decorations'], ['medal', 'fanmedals', '粉丝勋章', 'Fan medals', 'mg-only-m'], ...(g ? [['badge', 'badges', '成就勋章', 'Badges']] : []), ['room', 'roommedals', '房间勋章', 'Room medals'], ['gift', 'gifts', '礼物与背包', 'Gifts & backpack'], ['settings', 'settings', '设置', 'Settings']];
      const dcv = C.dcView && C.dcView(App.me); if (dcv && dcv.status !== 'revoked') more.unshift(['diamond', 'dc', 'DC 代充中心', 'DC Center']);
      more.splice(more.length - 1, 0, ['swap', 'xfer', '克拉金转账', 'Transfer']);
      const adm = C.adminAcct(App.me); if (adm && adm.status === 'active') more.unshift(['shield', 'admin', '管理后台', 'Admin console']); // 仅管理员可见
      return `<div class="page me2">
        <div class="me2-main">
          <section class="hero2">
            <div class="hero2-banner">${bannerOf(App.me, 'night')}<div class="hero2-tools"><button class="cover-btn" data-a="previewSelf">${icon('eye')} ${L('他人视角', 'View as others')}</button><label class="cover-btn">${icon('camera')} ${L('更换封面', 'Change cover')}<input type="file" accept="image/*" hidden data-change="setBg"></label></div></div>
            ${mTop()}
            <div class="hero2-body">
              <div class="hero2-ava" data-a="go" data-to="edit">${framedAva(App.me, 150)}<span class="on-pill ${online ? '' : 'off'}">● ${online ? L('在线', 'Online') : L('隐身', 'Invisible')}</span></div>
              <div class="hero2-info"><h2>${esc(u.nickname)} ${App.dcBadge ? App.dcBadge(App.me) : ''} <span class="heart">♡</span><button class="icon-btn sm-ic" data-a="go" data-to="edit">${icon('edit')}</button></h2>
                <div class="hero-meta"><span class="copy" data-a="copyId" data-v="${u.displayId}">ID: ${u.displayId} ${icon('log')}</span>${gMark(App.me)}${lvPill(App.me)}${A.charmPill(C.charmOf(C.charmValue(App.me)).level)}${vipPill(App.me)}${App.hostBadge(App.me)}${App.collBadge(App.me)}${titleBadge(App.me)}</div>
                <div class="hero-meta">${icon('globe')}<span>${esc(u.region || '—')}</span><span class="sep">·</span><span class="meta-ic">${icon('calendar')}${bday(u)}</span><span class="sep">·</span><span>${L('加入时间：', 'Joined: ')}${joinDate(u.createdAt)}</span></div>
                ${App.koiPlate && App.koiPlate(App.me) ? `<div class="koi-pwrap">${App.koiPlate(App.me)}</div>` : ''}<div class="hero-sign" data-a="go" data-to="edit">${esc(u.signature || L('写一句签名吧', 'Add a signature'))}</div></div>
            </div>
            <div class="hero2-stats">${statsRow(App.me)}</div>
            <div class="hero2-wallet">${walletLux()}</div>
          </section>
          ${levelCard(true)}${charmCard(true)}
          <button class="rd-banner" data-a="openRedeem"><span class="rd-ic">${icon('ticket')}</span><span class="grow"><b>${L('兑换码', 'Redeem code')}</b><i>${L('有兑换码？点这里领取奖励', 'Have a code? Tap to claim rewards')}</i></span><span class="rd-go">${L('去兑换', 'Redeem')} ›</span></button>
          <nav class="quick6">${quick.map(([ic, to, zh, en, cls]) => `<button class="q6 ${cls}" data-a="go" data-to="${to}"><span class="q6-ic">${icon(ic)}</span><span>${L(zh, en)}</span></button>`).join('')}</nav>
          <div class="me2-grid">
            <div class="g-photo">${photoCard(App.me, true, 4)}</div>
            <div class="g-level"><div class="wl-narrow">${levelCard(false)}</div>${charmCard(false)}</div>
            <div class="g-hall">${giftHall(App.me, true, L('收到的礼物展馆', 'Gifts received'))}</div>
            <div class="g-notice">${noticeCard()}${badgeCard()}</div>
          </div>
          <section class="lux-card more-list"><div class="lux-h"><span class="lh-ic">${icon('grid')}</span><b>${L('更多功能', 'More')}</b></div><div class="more-grid">${more.map(([ic, to, zh, en, cls]) => `<div class="mg-i ${cls || ''}" data-a="${to === 'myDeco' ? 'myDeco' : 'go'}" data-to="${to}"><span class="e-ic">${icon(ic)}</span><span class="small b grow">${L(zh, en)}</span>${icon('next')}</div>`).join('')}</div>
            ${g ? '' : `<p class="tiny muted" style="margin:8px 0 0">${L('「任务中心」仅公会成员可见，加入公会后出现。', '"Tasks" appear after you join a guild.')}</p>`}</section>
        </div>
      </div>`;
    }
  };
  act.pvTab = el => { ui.pvTab = el.dataset.k; const pm = document.getElementById('pvModal'); if (pm) { pm.querySelector('.modal-b').innerHTML = profileView(App.me, { preview: true }); return; } App.render(); };
  act.previewSelf = () => { ui.pvTab = 'info'; modal({ id: 'pvModal', cls: 'wide pv-modal', title: L('他人看到的你', 'How others see you'), body: profileView(App.me, { preview: true }) }); };
  act.ghScroll = el => { const r = document.getElementById(el.dataset.id); if (r) r.scrollBy({ left: +el.dataset.d * r.clientWidth * .8, behavior: 'smooth' }); };
  act.stepRoom = el => { guard(() => C.roomStep(App.me, el.dataset.host, el.dataset.id)); closeAll(); go('room/' + el.dataset.id); };
  act.copyId = el => { const v = el.dataset.v; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast(L('ID 已复制', 'ID copied'), 'ok')).catch(() => toast('ID ' + v)); };
  act.lvInfo = () => { const u = meU(); const lv = C.levelOf(u.giftSpent);
    modal({ title: L('财富等级', 'Wealth level'), body: `<div class="wl-tiers">${[1, 21, 41, 61, 81].map((n, i) => `<div class="wl-tier ${lv.tier === i + 1 ? 'on' : ''}">${A.wealthBadge(n + 19, 46, { svgOnly: true })}<b>Lv.${n}–${n + 19}</b><span class="tiny">${L(C.WEALTH_TIERS[i + 1][1], C.WEALTH_TIERS[i + 1][2])}</span></div>`).join('')}</div>
      <p class="small">${L('累计送出礼物的有效消费自动升级，永久累计，不会掉级。', 'Levels rise automatically with total gift spending. Progress is permanent and never drops.')}</p>
      <div class="tbl-wrap"><table class="tbl wl-tbl"><thead><tr><th>${L('等级', 'Level')}</th><th>${L('累计消费（币币）', 'Total spent (coins)')}</th></tr></thead><tbody>${[1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map(n => `<tr class="${lv.level >= n ? 'done' : ''}"><td>Lv.${n}</td><td class="num">${num(C.WEALTH_TABLE[n])}</td></tr>`).join('')}</tbody></table></div>` }); };
  act.meStat = el => { ui.chatTab = 'friends'; ui.friendTab = el.dataset.k; go('chat'); };
  act.addPhotos = async el => {
    const files = [...el.files].slice(0, 9); const add = [];
    for (const f of files) { try { add.push({ src: await compress(f, 700) }); } catch (e) { /* skip */ } }
    el.value = ''; if (!add.length) return toast(L('图片无法读取，请换一张', 'Cannot read these images'), 'err'); saveImg({ photos: [...(meU().photos || []), ...add].slice(0, 12) }, L('照片已上传', 'Photos added'));
  };
  act.rmPhoto = async el => { if (await confirmBox(L('删除这张照片？', 'Remove this photo?'), { danger: true })) { const ph = (meU().photos || []).slice(); ph.splice(+el.dataset.i, 1); guard(() => C.updateProfile(App.me, { photos: ph })); } };

  P.edit = {
    tab: 'me', title: () => L('编辑资料', 'Edit profile'),
    render() {
      const u = meU();
      return `<div class="page narrow">${back(L('编辑资料', 'Edit profile'))}
        <div class="card"><div class="row mb12">${ava(App.me, 72, { link: false })}<div class="col"><label class="btn sm soft">${icon('camera')} ${L('更换头像', 'Change avatar')}<input type="file" accept="image/*" hidden data-change="setAvatar"></label>${u.avatarImg ? `<button class="btn xs ghost" data-a="clearAvatar">${L('恢复默认形象', 'Use default avatar')}</button>` : ''}</div></div>
          <div class="field"><label>${L('个人背景', 'Background')}</label><div class="row"><label class="btn sm soft">${icon('image')} ${L('上传背景', 'Upload')}<input type="file" accept="image/*" hidden data-change="setBg"></label>${u.bgImg ? `<button class="btn xs ghost" data-a="clearBg">${L('移除', 'Remove')}</button>` : ''}</div></div>
          <div class="field"><label>${L('昵称', 'Nickname')}</label><input class="input" id="ed_nick" maxlength="16" value="${esc(u.nickname)}"></div>
          <div class="field"><label>${L('地区', 'Region')}</label><input class="input" id="ed_region" maxlength="30" value="${esc(u.region)}"></div>
          <div class="field"><label>${L('个性签名', 'Signature')}</label><textarea class="textarea" id="ed_sign" maxlength="60">${esc(u.signature)}</textarea></div>
          <div class="field"><label>${L('性别', 'Gender')} ${icon('lock')}</label><input class="input" disabled value="${u.gender === 'F' ? L('女 ♀', 'Female ♀') : u.gender === 'M' ? L('男 ♂', 'Male ♂') : '—'}"></div>
          <div class="field"><label>${L('生日（月/日，不可修改，不显示年份）', 'Birthday (month/day, locked, no year)')} ${icon('lock')}</label><input class="input" disabled value="${bday(u)}"></div>
          <button class="btn block" data-a="saveProfile">${L('保存', 'Save')}</button></div></div>`;
    }
  };
  act.saveProfile = () => { if (guard(() => C.updateProfile(App.me, { nickname: document.getElementById('ed_nick').value.trim(), region: document.getElementById('ed_region').value.trim(), signature: document.getElementById('ed_sign').value.trim() }))) { toast(L('已保存', 'Saved'), 'ok'); go('me'); } };
  // 图片类资料：上传到服务器，成功 / 失败都有提示
  function saveImg(patch, okMsg) {
    const CL = window.CaratCloud;
    if (!(CL && CL.live)) { if (guard(() => C.updateProfile(App.me, patch))) toast(okMsg, 'ok'); return; }
    toast(L('上传中…', 'Uploading…'));
    CL.remote('updateProfile', App.me, patch).then(() => { toast(okMsg, 'ok'); }).catch(e => toast(L('上传失败：', 'Upload failed: ') + I.errMsg(e), 'err'));
  }
  act.setAvatar = async el => { const f = el.files[0]; el.value = ''; if (!f) return; let src; try { src = await compress(f, 300); } catch (e) { return toast(L('这张图片无法读取，请换一张', 'Cannot read this image'), 'err'); } saveImg({ avatarImg: src }, L('头像已更新', 'Avatar updated')); };
  act.clearAvatar = () => guard(() => C.updateProfile(App.me, { avatarImg: null }));
  act.setBg = async el => { const f = el.files[0]; el.value = ''; if (!f) return; let src; try { src = await compress(f, 1000); } catch (e) { return toast(L('这张图片无法读取，请换一张', 'Cannot read this image'), 'err'); } saveImg({ bgImg: src }, L('背景已更新', 'Background updated')); };
  act.clearBg = () => guard(() => C.updateProfile(App.me, { bgImg: null }));

  /* 他人主页 */
  P.user = {
    tab: 'me', title: () => L('个人资料', 'Profile'),
    render(id) {
      const u = user(id); if (!u) return `<div class="page">${back(L('用户不存在', 'User not found'))}</div>`;
      if (id === App.me) return P.me.render();
      return `<div class="page user-page">${profileView(id)}<p class="tiny muted center">${L('余额、账单、好友数与粉丝数不对外公开。', 'Balances, bills, friend and fan counts are private.')}</p></div>`;
    },
    after(id, changed) { if (changed) ui.pvTab = ui.pvTab || 'info'; if (changed && id !== App.me && user(id)) C.logProfileVisit(App.me, id); }
  };
  function cabinet(id) {
    const { ks, agg, first } = hallItems(id);
    return ks.length ? `<div class="cabinet2">${ks.map(k => `<div class="cab2">${A.giftArt(gift(k).art, 56)}<div class="grow"><b class="small">${esc(T(gift(k).name))}</b> <span class="tiny">×${num(agg[k])}</span><div class="tiny muted">${icon('diamond')}${num(gift(k).price)}</div><div class="tiny muted">${L('首次', 'First')} ${new Date(first[k].at).toLocaleDateString(I.lang === 'en' ? 'en-GB' : 'zh-CN')} · ${esc((user(first[k].from) || {}).nickname || '')}</div></div></div>`).join('')}</div>` : `<div class="small muted mt8">${L('展示柜还空着', 'Cabinet is empty')}</div>`;
  }
  act.userMore = el => {
    const id = el.dataset.id; const pinned = (S().pinnedUsers[App.me] || []).includes(id); const blocked = (S().blacklist[App.me] || []).includes(id);
    modal({ sheet: true, title: '', body: `<div class="col"><button class="btn soft block" data-a="pinUser" data-id="${id}">${icon('pin')} ${pinned ? L('取消置顶动态', 'Unpin posts') : L('置顶 TA 的动态', 'Pin posts')}</button><button class="btn ghost block" data-a="toggleBlock" data-id="${id}">${icon('x')} ${blocked ? L('移出黑名单', 'Unblock') : L('加入黑名单', 'Block')}</button><button class="btn ghost block" data-a="reportThing" data-type="user" data-id="${id}">${icon('flag')} ${L('举报用户', 'Report user')}</button></div>` });
  };

  /* =====================================================================
   * 钱包（双钱包，最高优先级）
   * ===================================================================== */
  const CATS = { all: ['全部', 'All'], deco: ['装饰商城消费', 'Decoration Purchase'], recharge: ['充值', 'Top-up'], gift_recv: ['收礼', 'Gifts received'], gift_send: ['送礼', 'Gifts sent'], withdraw: ['提现', 'Withdraw'], cashback: ['返现', 'Cashback'], redeem: ['兑换码', 'Redeem'], reward: ['奖励', 'Rewards'], mall: ['商城', 'Mall'], game: ['游戏', 'Games'], admin_adjust: ['Admin 调整', 'Admin adj.'], reversal: ['冲正', 'Reversal'], init: ['新人福利', 'Welcome'], xfer_in: ['转入', 'Transfer in'], xfer_out: ['转出', 'Transfer out'], dc_topup: ['DC 代充', 'DC top-up'], dc_reward: ['代充奖励', 'DC reward'], dc_buy: ['购买代充额度', 'DC quota'], dc_refund: ['额度退款', 'Quota refund'] };
  App.CATS = CATS;
  P.wallet = {
    tab: 'me', title: () => L('钱包', 'Wallet'),
    render() {
      const u = meU(); const w = ui.walletTab; const cat = ui.ledgerCat;
      const mine = S().ledger.filter(e => e.userId === App.me && e.wallet === w);
      const inCat = e => cat === 'game' ? (e.cat === 'game_bet' || e.cat === 'game_reward') : e.cat === cat; // 游戏 = 下注 + 奖励
      const list = (cat === 'all' ? mine : mine.filter(inCat)).slice().reverse();
      const sum = list.reduce((s, e) => s + e.amount, 0);
      const giftVal = list.filter(e => e.cat === 'gift_recv' || e.cat === 'gift_send').reduce((s, e) => s + (e.meta.value || 0), 0);
      const fmt = a => (w === 'rm' ? (a >= 0 ? '+' : '−') + rm(Math.abs(a)) : (a >= 0 ? '+' : '−') + num(Math.abs(a)));
      const catsHere = Object.keys(CATS).filter(k => k === 'all' || (k === 'game' ? mine.some(e => e.cat === 'game_bet' || e.cat === 'game_reward') : mine.some(e => e.cat === k)) || ['recharge', 'gift_recv', 'gift_send', 'withdraw'].includes(k));
      const packs = S().config.firstPacks;
      return `<div class="page wallet-page">${back(L('我的钱包', 'My wallet'))}
        ${App.walletCards ? App.walletCards() : ''}
        <div class="rate-row tiny muted">${L(`汇率：充值 RM1 = ${S().config.coinsPerRm} 币币 · 提现 ${S().config.withdrawCoinsPerRm} 币币 = RM1`, `Rates: top-up RM1 = ${S().config.coinsPerRm} coins · withdraw ${S().config.withdrawCoinsPerRm} coins = RM1`)}</div>
        <section class="card"><div class="row between mb8"><b>${L('首充福利', 'First top-up packs')}</b><span class="tiny muted">${L('每档各限 1 次', 'Each pack once')}</span></div>
          <div class="pack-grid">${packs.map(p => packCard(p, u)).join('')}</div>
</section>
        <section class="card w-bill"><div class="row between mb8"><div class="seg"><button class="${w === 'coin' ? 'on' : ''}" data-a="walletTab" data-k="coin">${L('币币账单', 'Coin bill')}</button><button class="${w === 'rm' ? 'on' : ''}" data-a="walletTab" data-k="rm">${L('克拉金账单', 'RM bill')}</button></div></div>
          <div class="chips mb12">${catsHere.map(k => `<button class="chip ${cat === k ? 'on' : ''}" data-a="ledgerCat" data-k="${k}">${L(...CATS[k])}</button>`).join('')}</div>
          <div class="ledger-sum"><div><span class="tiny muted">${L('合计', 'Total')} · ${L(...CATS[cat])}</span><b class="${sum >= 0 ? 'amt-pos' : 'amt-neg'}">${fmt(sum)}</b></div><div><span class="tiny muted">${L('笔数', 'Count')}</span><b>${list.length}</b></div>${giftVal ? `<div><span class="tiny muted">${L('礼物原价合计', 'Gift face value')}</span><b>${num(giftVal)}</b></div>` : ''}</div>
          <div class="ledger">${list.slice(0, 200).map(e => ledgerRow(e, w)).join('') || `<div class="empty small">${L('暂无记录', 'No records')}</div>`}</div>
          ${w === 'coin' && (cat === 'all' || cat === 'game') && window.CaratCloud && window.CaratCloud.live ? `<button class="chip mt8" data-a="olderGame">${icon('clock')} ${L('查看更早的游戏账单', 'Older game bills')} ›</button>` : ''}</section>
      </div>`;
    }
  };
  // 3 天前的游戏账单已搬出平台资料（省流量、手机更顺），按需向服务器拿
  App.olderGame = async (game, title) => {
    const CL = window.CaratCloud; if (!CL || !CL.live) return; let all = [], next = null, more = false;
    const ov = modal({ id: 'olderG', cls: 'wide', title: title || L('更早的游戏账单', 'Older game bills'), body: `<div id="ogBody" class="ledger"><div class="empty small">${L('载入中…', 'Loading…')}</div></div><div class="center mt8"><button class="btn sm ghost" id="ogMore" hidden>${L('再看更早', 'Load more')}</button></div>` });
    const load = async () => { try { const r = await CL.arch('ledger', next, game); all = all.concat(r.list); next = r.next; more = r.more;
      const b = ov.querySelector('#ogBody'); if (b) b.innerHTML = all.map(e => ledgerRow(e, 'coin')).join('') || `<div class="empty small">${L('没有更早的记录', 'No older records')}</div>`;
      const m = ov.querySelector('#ogMore'); if (m) m.hidden = !more; } catch (e) { toast(I.errMsg(e), 'err'); } };
    ov.querySelector('#ogMore').addEventListener('click', load); load();
  };
  act.olderGame = () => App.olderGame();
  function ledgerRow(e, w) {
    const m = e.meta || {}; let title = L(...(CATS[e.cat] || [e.cat, e.cat])); let sub = '';
    if (e.cat === 'gift_send') { sub = L(`送给 ${user(m.to).nickname} · ${T(gift(m.giftId).name)} ×${m.qty}`, `To ${user(m.to).nickname} · ${T(gift(m.giftId).name)} ×${m.qty}`); }
    if (e.cat === 'gift_recv') { sub = L(`来自 ${user(m.from).nickname} · ${T(gift(m.giftId).name)} ×${m.qty} · 原价 ${num(m.value)} / 实际入账 ${num(e.amount)}`, `From ${user(m.from).nickname} · ${T(gift(m.giftId).name)} ×${m.qty} · face ${num(m.value)} / credited ${num(e.amount)}`); }
    if (e.cat === 'recharge') sub = m.pack ? L('首充配套 ' + m.pack, 'Pack ' + m.pack) : w === 'rm' ? L(`兑换 ${num(m.coins)} 币币`, `For ${num(m.coins)} coins`) : L(`消耗 ${rm(m.rmCents)}`, `From ${rm(m.rmCents)}`);
    if (e.cat === 'withdraw') sub = w === 'rm' ? L(`来自 ${num(m.coins)} 币币`, `From ${num(m.coins)} coins`) : L(`到账 ${rm(m.rmCents)}`, `Credited ${rm(m.rmCents)}`);
    if (e.cat === 'reward') sub = m.kind === 'pack_bonus' ? L('首充额外赠币（不计充值流水）', 'Pack bonus (not counted as top-up)') : m.kind === 'task' ? L('公会任务奖励', 'Guild task reward') : L('公会奖励', 'Guild reward');
    if (e.cat === 'cashback') sub = L('首充返现', 'First top-up cashback');
    if (e.cat === 'redeem') sub = L('兑换码 ', 'Code ') + m.code;
    if (e.cat === 'mall') { const it = S().mall.find(x => x.id === m.itemId); sub = (it ? T(it.name) : m.itemId) + ' · ' + ({ d7: L('7天', '7d'), d30: L('30天', '30d'), perm: L('永久', 'Perm') })[m.dur]; }
    if (e.cat === 'admin_adjust') sub = L('原因：', 'Reason: ') + m.reason;
    if (e.cat === 'deco') sub = (m.name ? T(m.name) : m.itemId) + ' · ' + ({ d7: L('7 天', '7 days'), d30: L('30 天', '30 days'), perm: L('永久', 'Permanent') }[m.dur] || m.dur);
    if (e.cat === 'reversal') sub = L('冲正 ', 'Reversal of ') + m.reversalOf + ' · ' + m.reason;
    if (e.cat === 'init') sub = L('新用户赠送', 'New user bonus');
    if (e.cat === 'xfer_in' || e.cat === 'xfer_out') { const o = user(e.cat === 'xfer_in' ? m.from : m.to); sub = (e.cat === 'xfer_in' ? L('来自 ', 'From ') : L('转给 ', 'To ')) + o.nickname + ' · UID ' + o.displayId + (m.note ? ' · ' + m.note : '') + ' · ' + (m.no || ''); }
    if (e.cat === 'dc_topup') sub = L('DC ', 'DC ') + user(m.dc).nickname + ' · ' + (m.no || '');
    if (e.cat === 'dc_reward') sub = L('为 ', 'Top-up for ') + user(m.target).nickname + L(' 代充 ', ' · ') + num(m.coins) + ' · 10%';
    if (e.cat === 'dc_buy') sub = L('获得代充额度 ', 'Quota ') + num(m.quota) + ' · RM1 = ' + m.rate;
    if (e.cat === 'dc_refund') sub = L('DC 资格撤销：剩余自费额度按原汇率退回', 'DC revoked: remaining paid quota refunded');
    if (e.cat === 'game_bet' || e.cat === 'game_reward') {
      const GN = { dww: ['童话奇遇记', 'Fairy Tale Adventure'], yyj: ['星月奇遇', 'Star & Moon'], carrot: ['克兔挖萝卜', 'Carrot Dig'], treasure: ['夺宝乐园', 'Treasure'], slot: ['克拉欢乐机', 'Carat Slot'] }[m.game] || ['游戏', 'Game'];
      title = e.cat === 'game_bet' ? L('游戏下注', 'Game bet') : L('游戏中奖', 'Game win');
      const ch = m.charId && C.DWW_CHARS.find(x => x.id === m.charId); const many = m.bets ? Object.keys(m.bets).map(id => { const c = C.DWW_CHARS.find(x => x.id === id); return (c ? T(c.name) : id) + ' ' + num(m.bets[id]); }).join('、') : '';
      sub = L(GN[0], GN[1]) + (m.round != null ? L(` · 第 ${num(m.round)} 轮`, ` · Round ${num(m.round)}`) : '') + (ch ? ' · ' + T(ch.name) : '') + (many ? ' · ' + many : '') + (m.kind ? ' · ' + ({ star: L('星星', 'Stars'), moon: L('月亮', 'Moons'), chest: L('藏宝箱', 'Chest') }[m.kind] || m.kind) : '') + (m.n ? ' ×' + num(m.n) : '');
    }
    const a = e.amount; const amt = w === 'rm' ? (a >= 0 ? '+' : '−') + rm(Math.abs(a)) : (a >= 0 ? '+' : '−') + num(Math.abs(a));
    return `<div class="lrow"><span class="l-ic c-${e.cat}">${icon({ game_bet: 'diamond', game_reward: 'crown', recharge: 'plus', gift_recv: 'gift', gift_send: 'gift', withdraw: 'swap', cashback: 'refresh', redeem: 'ticket', reward: 'star', mall: 'shop', admin_adjust: 'shield', reversal: 'refresh', init: 'sparkle', xfer_in: 'swap', xfer_out: 'swap', dc_topup: 'plus', dc_reward: 'star', dc_buy: 'shop', dc_refund: 'refresh' }[e.cat] || 'coin')}</span><div class="grow"><div class="row between"><b>${title}</b><b class="${a >= 0 ? 'amt-pos' : 'amt-neg'} num">${amt}</b></div><div class="tiny muted ellipsis">${esc(sub)}</div><div class="tiny muted">${fullTime(e.at)} · ${L('余额', 'Bal.')} ${w === 'rm' ? rm(e.balanceAfter) : num(e.balanceAfter)} · <span class="mono">${e.txId}</span></div></div></div>`;
  }
  function packCard(p, u) {
    const used = u.packsUsed.includes(p.id); const g = gift(p.giftId); const got = p.coins + p.bonus;
    return `<div class="pack ${used ? 'used' : ''}"><div class="row between"><span class="pack-series">${L('克拉初遇', 'Carat First Meet')}</span><span class="tag ${used ? 'gray' : 'peach'}">${used ? L('已领取', 'Claimed') : L('限 1 次', 'Once')}</span></div>
      <div class="pack-rm">${rm(p.rmCents)}</div>
      <div class="pack-coins"><b class="num">${num(got)}</b> ${L('币币', 'coins')}<span class="tiny muted">${num(p.coins)} + ${num(p.bonus)}</span></div>
      <div class="pack-gift">${A.giftArt(g.art, 54)}<div><b class="small">${esc(T(g.name))}</b><div class="tiny muted">${icon('diamond')}${num(g.price)} · ${L('入背包', 'to backpack')}</div></div></div>
      <div class="pack-total tiny">${L('总福利价值', 'Total value')} <b>${num(got + g.price)}</b>${p.cashbackCents ? ` · ${L('另返', 'plus')} ${rm(p.cashbackCents)}` : ''}</div>
      <button class="btn sm ${used ? 'ghost' : 'peach'} block" data-a="buyPack" data-id="${p.id}" ${used ? 'disabled' : ''}>${used ? L('已领取', 'Claimed') : L('立即充值', 'Top up')}</button></div>`;
  }
  act.walletTab = el => { ui.walletTab = el.dataset.k; ui.ledgerCat = 'all'; App.render(); };
  act.ledgerCat = el => { ui.ledgerCat = el.dataset.k; App.render(); };
  act.buyPack = async el => {
    const p = S().config.firstPacks.find(x => x.id === el.dataset.id); const req = rid();
    if (!(await confirmBox(L(`支付 ${rm(p.rmCents)} 克拉金，获得 ${num(p.coins + p.bonus)} 币币与「${T(gift(p.giftId).name)}」。`, `Pay ${rm(p.rmCents)} Carat Gold for ${num(p.coins + p.bonus)} coins and "${T(gift(p.giftId).name)}".`), { ok: L('确认充值', 'Confirm') }))) return;
    if (guard(() => C.rechargePack(App.me, p.id, req))) { closeAll(); toast(L(`充值成功，「${T(gift(p.giftId).name)}」已放入背包`, `Done — "${T(gift(p.giftId).name)}" is in your backpack`), 'ok'); }
  };
  act.openRecharge = () => {
    ui.rcAmt = 3000; ui.rcReq = rid();
    modal({ id: 'rc', sheet: true, cls: 'wide', title: L('充值 CZ', 'Top up'), body: '<div id="rcBody"></div>' }); renderRecharge();
  };
  function renderRecharge() {
    const b = document.getElementById('rcBody'); if (!b) return; const u = meU(); const c = S().config;
    const left = c.firstPacks.filter(p => !u.packsUsed.includes(p.id));
    const coins = Math.floor(ui.rcAmt * c.coinsPerRm / 100);
    b.innerHTML = `<div class="row between small mb8"><span>${L('克拉金余额', 'Carat Gold')}: <b>${rm(u.rmCents)}</b></span><span>${L('币币', 'Coins')}: <b>${num(u.coins)}</b></span></div>
      ${left.length ? `<div class="mb12"><div class="small b mb8">${L('首充福利', 'First top-up')}</div><div class="pack-grid">${c.firstPacks.map(p => packCard(p, u)).join('')}</div></div>` : ''}
      <div class="small b mb8">${L('普通充值（不限次数）', 'Regular top-up (unlimited)')}</div>
      <div class="amt-grid">${[1000, 2000, 3000, 5000, 10000, 20000].map(a => `<button class="amt ${ui.rcAmt === a ? 'on' : ''}" data-a="rcPick" data-v="${a}"><b>${rm(a)}</b><span>${num(a * c.coinsPerRm / 100)} ${L('币币', 'coins')}</span></button>`).join('')}</div>
      <div class="field mt12"><label>${L('自定义金额（RM，可含两位小数）', 'Custom amount (RM, up to 2 decimals)')}</label><input class="input" id="rcCustom" inputmode="decimal" placeholder="e.g. 12.50" data-input="rcCustom" data-nokeep="1"></div>
      <div class="rc-sum"><span>${L('支付', 'Pay')} <b>${rm(ui.rcAmt)}</b> ${L('克拉金', 'Carat Gold')}</span><span>→</span><span>${L('获得', 'Get')} <b>${num(coins)}</b> ${L('币币', 'coins')}</span></div>
      ${S().activities.some(a => a.kind === 'rechargeEvent' && a.active) ? `<div class="notice-bar mt8">${L('充值活动进行中', 'Top-up event live')} ${pend()}</div>` : ''}
      <button class="btn forest lg block mt12" data-a="doRecharge" ${ui.rcAmt > u.rmCents || ui.rcAmt < c.customRechargeMinCents ? 'disabled' : ''}>${ui.rcAmt > u.rmCents ? L('克拉金余额不足', 'Not enough Carat Gold') : L('确认充值', 'Confirm top-up')}</button>`;
  }
  act.rcPick = el => { ui.rcAmt = +el.dataset.v; ui.rcReq = rid(); renderRecharge(); };
  act.rcCustom = el => { const v = el.value.trim(); if (!/^\d+(\.\d{0,2})?$/.test(v)) return; ui.rcAmt = Math.round(parseFloat(v) * 100); ui.rcReq = rid(); const val = el.value; renderRecharge(); const n = document.getElementById('rcCustom'); n.value = val; n.focus(); };
  act.doRecharge = () => { if (once(() => C.recharge(App.me, ui.rcAmt, null, ui.rcReq))) { toast(L(`充值成功 +${num(ui.rcAmt * S().config.coinsPerRm / 100)} 币币`, `Topped up +${num(ui.rcAmt * S().config.coinsPerRm / 100)} coins`), 'ok'); ui.rcReq = rid(); renderRecharge(); } };
  act.openWithdraw = () => {
    ui.wdReq = rid(); const u = meU(); const c = S().config; const max = Math.floor(u.coins / c.withdrawStep) * c.withdrawStep;
    modal({ id: 'wd', sheet: true, title: L('提现 TX（币币 → 克拉金）', 'Withdraw (coins → Carat Gold)'), body: `<div class="row between small mb8"><span>${L('可用币币', 'Available')}: <b>${num(u.coins)}</b></span><span>${L('克拉金', 'Carat Gold')}: <b>${rm(u.rmCents)}</b></span></div>
      <div class="field"><label>${L(`提现数量（${c.withdrawStep} 的整数倍）`, `Coins (multiple of ${c.withdrawStep})`)}</label><input class="input" id="wdAmt" inputmode="numeric" value="${Math.min(500, max) || ''}" data-input="wdCalc"></div>
      <div class="row wrap mb12">${[1, 2, 10].map(k => k * c.withdrawStep).map(v => `<button class="chip" data-a="wdSet" data-v="${v}">${num(v)}</button>`).join('')}<button class="chip" data-a="wdSet" data-v="${max}">${L('全部', 'Max')} ${num(max)}</button></div>
      <div class="rc-sum" id="wdSum"></div>
      <p class="tiny muted">${L(`提现：${c.withdrawCoinsPerRm} 币币 = RM1，到账克拉金。`, `${c.withdrawCoinsPerRm} coins = RM1 into Carat Gold (virtual). No real cash.`)} ${pend('舍入规则待确认', 'Rounding pending')}</p>`,
      foot: `<button class="btn forest block" data-a="doWithdraw">${L('确认提现', 'Confirm')}</button>` });
    act.wdCalc();
  };
  act.wdSet = el => { document.getElementById('wdAmt').value = el.dataset.v; act.wdCalc(); };
  act.wdCalc = () => { const v = parseInt(document.getElementById('wdAmt').value, 10) || 0; const c = S().config; const ok = v > 0 && v % c.withdrawStep === 0; document.getElementById('wdSum').innerHTML = `<span>${num(v)} ${L('币币', 'coins')}</span><span>→</span><span><b>${ok ? rm(v * 100 / c.withdrawCoinsPerRm) : '—'}</b></span>`; ui.wdReq = rid(); };
  act.doWithdraw = el => { const v = parseInt(document.getElementById('wdAmt').value, 10); if (once(() => C.withdraw(App.me, v, ui.wdReq))) { act.closeModal(el); toast(L(`提现成功 +${rm(v * 100 / S().config.withdrawCoinsPerRm)}`, `Withdrawn +${rm(v * 100 / S().config.withdrawCoinsPerRm)}`), 'ok'); } };
  act.openRedeem = () => { ui.rdReq = rid(); modal({ title: L('兑换码', 'Redeem code'), body: `<div class="field"><label>${L('输入兑换码', 'Enter code')}</label><input class="input" id="rdCode" placeholder="CARAT2026" style="text-transform:uppercase" data-enter="doRedeem"></div><p class="tiny muted">${L('每个账号每个码限领一次；领取人数有上限；可能有有效期或专属对象。', 'One claim per account per code; limited claims; may expire or be exclusive.')}</p><p class="tiny muted">${L('演示码：CARAT2026（520 币币）· HELLO17（仅限 2 人）', 'Demo codes: CARAT2026 (520) · HELLO17 (2 people only)')}</p>`, foot: `<button class="btn" data-a="doRedeem">${L('领取', 'Redeem')}</button>` }); };
  const rwText = r => { const list = (r && r.rewards) || []; if (!list.length) return r && r.coins ? '+' + num(r.coins) + ' ' + L('币币', 'coins') : ''; return list.map(x => x.type === 'coin' ? '+' + num(x.amount) + ' ' + L('币币', 'coins') : x.type === 'rm' ? '+' + rm(x.amount) + ' ' + L('克拉金', 'Carat Gold') : x.type === 'gift' ? (gift(x.itemId) ? T(gift(x.itemId).name) : L('礼物', 'Gift')) + ' ×' + (x.amount || 1) : x.type === 'badge' ? L('徽章', 'Badge') : L('奖励', 'Reward')).join('、'); };
  act.doRedeem = el => {
    const c = (document.getElementById('rdCode').value || '').trim(); if (!c) return toast(L('请输入兑换码', 'Enter a code'), 'err');
    const CL = window.CaratCloud; const req = ui.rdReq + c.toUpperCase();
    if (CL && CL.live) { if (el) el.disabled = true; CL.remote('redeem', App.me, c, req).then(r => { closeAll(); App.modal({ title: L('🎉 兑换成功', '🎉 Redeemed'), body: `<p class="center" style="font-size:16px;font-weight:800">${esc(rwText(r))}</p>`, foot: `<button class="btn block" data-a="closeModal">${L('好的', 'OK')}</button>` }); }).catch(e => { if (el) el.disabled = false; toast(I.errMsg(e), 'err'); }); return; }
    let r; if (once(() => { r = C.redeem(App.me, c, req); })) { closeAll(); toast(L('领取成功 ', 'Redeemed ') + rwText(r), 'ok'); }
  };

  /* 礼物展示柜 & 收礼历史 */
  P.gifts = {
    tab: 'me', title: () => L('礼物', 'Gifts'),
    render() {
      const t = ui.giftTab || 'cab';
      const hist = S().ledger.filter(e => e.userId === App.me && e.cat === 'gift_recv').slice().reverse();
      const bag = S().backpack[App.me] || {};
      return `<div class="page">${back(L('礼物与背包', 'Gifts & backpack'))}
        <div class="seg mb12"><button class="${t === 'cab' ? 'on' : ''}" data-a="giftTab" data-k="cab">${L('礼物展示柜', 'Cabinet')}</button><button class="${t === 'hist' ? 'on' : ''}" data-a="giftTab" data-k="hist">${L('收礼历史', 'History')}</button><button class="${t === 'bag' ? 'on' : ''}" data-a="giftTab" data-k="bag">${L('背包', 'Backpack')}</button></div>
        ${t === 'cab' ? `<div class="card">${cabinet(App.me)}</div>` : ''}
        ${t === 'hist' ? `<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('送礼者', 'From')}</th><th>${L('礼物', 'Gift')}</th><th>${L('原价', 'Value')}</th><th>${L('实际入账', 'Credited')}</th><th>${L('时间', 'Time')}</th></tr></thead><tbody>${hist.map(e => `<tr><td><div class="row">${ava(e.meta.from, 26)}${esc(user(e.meta.from).nickname)}</div></td><td>${esc(T(gift(e.meta.giftId).name))} ×${e.meta.qty}</td><td class="num">${num(e.meta.value)}</td><td class="num amt-pos">+${num(e.amount)}</td><td class="tiny">${fullTime(e.at)}</td></tr>`).join('') || `<tr><td colspan="5" class="center muted">${L('暂无', 'None')}</td></tr>`}</tbody></table></div></div>` : ''}
        ${t === 'bag' ? `<div class="card" id="bagBody">${bagView(ui.bagTab || 'all')}</div>` : ''}
      </div>`;
    }
  };
  act.giftTab = el => { ui.giftTab = el.dataset.k; App.render(); };

  /* =====================================================================
   * 礼物背包：查看 / 直接开启礼盒与盲盒（无需进房间）/ 赠送 / 开启记录
   * ===================================================================== */
  const BAG_TABS = [['all', '全部', 'All'], ['box', '礼盒 / 盲盒', 'Boxes'], ['gift', '礼物', 'Gifts']];
  function bagItems(tab) {
    const bag = S().backpack[App.me] || {};
    return Object.keys(bag).filter(k => bag[k] > 0 && gift(k)).map(k => ({ g: gift(k), n: bag[k] }))
      .filter(x => tab === 'all' || (tab === 'box' ? x.g.box : !x.g.box)).sort((a, b) => (b.g.box ? 1 : 0) - (a.g.box ? 1 : 0) || b.g.price - a.g.price);
  }
  function bagView(tab) {
    const items = bagItems(tab); const max = S().config.boxOpenMax || 99;
    return `<div class="seg mb12 bag-tabs">${BAG_TABS.map(([k, zh, en]) => `<button class="${tab === k ? 'on' : ''}" data-a="bagTab" data-k="${k}">${L(zh, en)}</button>`).join('')}</div>
      <div class="bag-list">${items.map(({ g, n }) => `<div class="bag-row">${A.giftArt(g.art, 52)}<div class="grow"><b>${esc(T(g.name))}</b><div class="small muted">${L('数量', 'Qty')} ${num(n)} · ${icon('diamond')}${num(g.price)}</div></div>
        ${g.box ? `<div class="bag-acts"><button class="btn sm ghost" data-a="bagOpen" data-id="${g.id}" data-n="1">${L('开启1个', 'Open 1')}</button>${n > 1 ? `<button class="btn sm" data-a="bagOpenN" data-id="${g.id}">${L('批量开启', 'Open many')}</button>` : ''}</div>`
          : `<div class="bag-acts"><button class="btn sm" data-a="bagSend" data-id="${g.id}">${L('赠送', 'Send')}</button></div>`}</div>`).join('') || `<div class="empty small muted">${L('这里还没有物品', 'Nothing here yet')}</div>`}</div>
      ${App.gameBagView ? App.gameBagView() : ''}
      <div class="row end mt12"><button class="chip" data-a="bagLog">${icon('gift')} ${L('开启记录', 'Open history')} ›</button></div>`;
  }
  App.bagView = bagView;
  App.openBackpack = (tab = 'all') => { ui.bagTab = tab; modal({ id: 'bag', sheet: true, cls: 'bag-modal', title: L('背包', 'Backpack'), body: `<div id="bagBody">${bagView(tab)}</div>` }); };
  const refreshBag = () => { const b = document.getElementById('bagBody'); if (b) b.innerHTML = bagView(ui.bagTab || 'all'); else App.render(); };
  act.openBackpack = el => App.openBackpack(el && el.dataset.k || 'all');
  act.bagTab = el => { ui.bagTab = el.dataset.k; refreshBag(); };
  function showOpenResult(rec) {
    const by = {}; rec.prizes.forEach(p => { by[p] = (by[p] || 0) + 1; });
    const list = Object.keys(by).map(id => ({ g: gift(id), n: by[id] })).sort((a, b) => b.g.price - a.g.price);
    modal({ id: 'bagRes', cls: 'open-res', title: L(`开启 ${rec.count} 个`, `Opened ${rec.count}`), body: `<div class="or-grid">${list.map(({ g, n }, i) => `<div class="or-item" style="--d:${i * 90}ms">${A.giftArt(g.art, 64)}<b>${esc(T(g.name))}</b><span class="tiny">×${n} · ${icon('diamond')}${num(g.price)}</span></div>`).join('')}</div><p class="small muted center">${L('奖品已放入背包', 'Prizes added to your backpack')}</p>`, foot: `<button class="btn block" data-a="closeModal">${L('好的', 'OK')}</button>` });
  }
  function doOpen(id, n) {
    const CL = window.CaratCloud;
    if (CL && CL.live) { if (ui.boxBusy) return; ui.boxBusy = true; CL.remote('openBox', App.me, id, n, rid()).then(rec => { if (rec && !rec.duplicate) { refreshBag(); showOpenResult(rec); } }).catch(e => App.toast(I.errMsg(e), 'err')).finally(() => { ui.boxBusy = false; }); return; }
    const rec = once(() => C.openBox(App.me, id, n, rid())); if (!rec || rec.duplicate) return;
    refreshBag(); showOpenResult(rec);
  }
  act.bagOpen = el => doOpen(el.dataset.id, 1);
  act.bagOpenN = async el => {
    const g = gift(el.dataset.id); const have = (S().backpack[App.me] || {})[g.id] || 0; const max = Math.min(have, S().config.boxOpenMax || 99);
    const ov = modal({ id: 'bagN', title: L(`批量开启「${T(g.name)}」`, `Open "${T(g.name)}"`), body: `<div class="chips">${[5, 10, max].filter((x, i, a) => x <= max && a.indexOf(x) === i).map(x => `<button class="chip" data-v="${x}">${x === max ? L(`全部 ${x}`, `All ${x}`) : x}</button>`).join('')}</div><div class="field mt12"><label>${L('自定义数量', 'Custom amount')}（1–${max}）</label><input class="input" id="bagNIn" inputmode="numeric" maxlength="4"></div>`, foot: `<button class="btn block" id="bagNGo">${L('开启', 'Open')}</button>` });
    ov.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { ov.querySelector('#bagNIn').value = b.dataset.v; }));
    ov.querySelector('#bagNGo').addEventListener('click', () => { const v = ov.querySelector('#bagNIn').value.trim(); if (!/^[1-9]\d*$/.test(v) || +v > max) return toast(I.errMsg({ code: 'BAD_QTY' }), 'err'); ov._close(); doOpen(g.id, +v); });
  };
  act.bagLog = () => {
    const recs = (S().boxOpens || []).filter(r => r.userId === App.me).slice(0, 100);
    modal({ id: 'bagLog', title: L('开启记录', 'Open history'), body: `<div class="list">${recs.map(r => { const by = {}; r.prizes.forEach(p => { by[p] = (by[p] || 0) + 1; }); return `<div class="li"><span>${A.giftArt(gift(r.boxId).art, 34)}</span><div class="grow"><b class="small">${esc(T(gift(r.boxId).name))} ×${r.count}</b><div class="tiny muted">${Object.keys(by).map(id => esc(T(gift(id).name)) + ' ×' + by[id]).join('、')}</div></div><span class="tiny muted">${fullTime(r.at)}</span></div>`; }).join('') || `<div class="empty small muted">${L('暂无记录', 'No records yet')}</div>`}</div>` });
  };
  /* 背包赠送：不扣钱包币币，只扣背包库存 */
  act.bagSend = el => {
    const route = App.parse(); const r = route.name === 'room' ? roomOf(route.arg) : null;
    if (r) { closeAll(); ui.gift = { rid: r.id, tos: [], extra: null, cat: 'bag', giftId: el.dataset.id, qty: 1, qtyIn: '' }; modal({ id: 'giftSheet', sheet: true, cls: 'wide gift-modal', title: L('送礼物', 'Send a gift'), body: '<div id="giftBody"></div>' }); App.renderGift(); return; }
    const g = gift(el.dataset.id); const st = { to: null, q: '', qty: '1' };
    const people = () => { const fl = S().follows.filter(f => f.from === App.me).map(f => f.to); const dm = S().dms.filter(d => d.users.includes(App.me)).map(d => d.users.find(x => x !== App.me)); return [...new Set([...fl, ...dm])].filter(x => x && user(x)); };
    const ov = modal({ id: 'bagSend', title: L(`赠送「${T(g.name)}」`, `Send "${T(g.name)}"`), body: '<div id="bsBody"></div>', foot: `<button class="btn block" id="bsGo">${icon('send')} ${L('赠送', 'Send')}</button>` });
    const draw = () => {
      const q = st.q.trim().toLowerCase(); const base = q ? Object.values(S().users).filter(u => u.id !== App.me && (u.displayId.includes(q) || u.nickname.toLowerCase().includes(q) || u.username.toLowerCase() === q)).map(u => u.id).slice(0, 12) : people();
      ov.querySelector('#bsBody').innerHTML = `<input class="input mb8" id="bsQ" placeholder="${L('搜索昵称或 ID', 'Search nickname or ID')}" value="${esc(st.q)}"><div class="chips bs-people">${[App.me, ...base.filter(x => x !== App.me)].map(x => `<button class="to-chip ${st.to === x ? 'on' : ''}" data-to="${x}">${ava(x, 26, { link: false, frame: false })}<span>${x === App.me ? L('自己', 'Me') : esc(user(x).nickname)}</span></button>`).join('')}</div>
        <div class="field mt12"><label>${L('数量', 'Qty')}（${L('剩余', 'have')} ${num((S().backpack[App.me] || {})[g.id] || 0)}）</label><input class="input" id="bsN" inputmode="numeric" value="${esc(st.qty)}" maxlength="4"></div>`;
    };
    draw();
    ov.addEventListener('input', e => { if (e.target.id === 'bsQ') { st.q = e.target.value; clearTimeout(ov._t); ov._t = setTimeout(() => { draw(); const i = ov.querySelector('#bsQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 200); } if (e.target.id === 'bsN') st.qty = e.target.value.trim(); });
    ov.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) { st.to = b.dataset.to; draw(); } });
    ov.querySelector('#bsGo').addEventListener('click', () => {
      if (!st.to) return toast(I.errMsg({ code: 'NO_RECIPIENT' }), 'err'); if (!/^[1-9]\d{0,3}$/.test(st.qty)) return toast(I.errMsg({ code: 'BAD_QTY' }), 'err');
      const ok = once(() => C.sendGift(App.me, [st.to], g.id, +st.qty, null, rid(), true));
      if (ok && !ok.duplicate) { ov._close(); refreshBag(); toast(L('已送出', 'Sent'), 'ok'); }
    });
  };

  /* =====================================================================
   * 商城
   * ===================================================================== */
  const MCATS = [['voiceprint', '声纹', 'Voiceprint'], ['frame', '头像框', 'Frame'], ['vehicle', '座驾', 'Vehicle'], ['entrance', '进场', 'Entrance'], ['bubble', '气泡', 'Bubble'], ['taillight', '尾灯', 'Taillight'], ['card', '资料卡', 'Profile card']];
  App.MCATS = MCATS;
  function itemPreview(it, size = 64) {
    switch (it.cat) {
      case 'frame': return `<span class="ava-wrap" style="width:${size}px;height:${size}px"><span class="ava" style="width:${size}px;height:${size}px">${A.avatar(App.me ? meU().avatarSeed : 1, size)}</span><i class="frame" style="--fc:${it.color}"></i></span>`;
      case 'vehicle': return A.giftArt('car', size);
      case 'voiceprint': return `<span class="vp-prev" style="--vc:${it.color}">${Array.from({ length: 9 }, (_, i) => `<b style="height:${[30, 60, 90, 50, 100, 70, 40, 80, 35][i]}%"></b>`).join('')}</span>`;
      case 'entrance': return `<span class="en-prev" style="--ec:${it.color}">✦ ${L('闪亮登场', 'Arrives!')} ✦</span>`;
      case 'bubble': return `<span class="bb-prev" style="background:${it.color}">${L('你好呀～', 'Hello~')}</span>`;
      case 'taillight': return `<span class="tl-prev"><b>Aina</b><i style="color:${it.color}">${it.id === 'tl_heart' ? '♥' : '★'}</i></span>`;
      case 'card': return `<span class="cd-prev" style="background:linear-gradient(160deg, ${it.color}, #fff)"><i></i><b></b><b class="s"></b></span>`;
    }
    return '';
  }
  App.itemPreview = itemPreview;
  /* ===================== 装饰商城（头像框 / 聊天气泡 / 聊天尾灯 / 个人名片） ===================== */
  const DCATS = [['frame', '头像框', 'Avatar Frame'], ['bubble', '聊天气泡', 'Chat Bubble'], ['chattail', '聊天尾灯', 'Chat Tail'], ['namecard', '个人名片', 'Profile Card']];
  const DSRC = { mall: ['普通商城购买', 'Shop purchase'], vip: ['VIP 专属', 'VIP perk'], host: ['主播等级专属', 'Host level perk'], rank: ['排行榜奖励', 'Ranking reward'], event: ['活动奖励', 'Event reward'], admin: ['Admin 发放', 'Admin grant'], redeem: ['兑换码领取', 'Redeem code'], koi: ['红包锦鲤', 'Red packet koi'] };
  const DMCATS = DCATS.concat([['title', '称号', 'Titles']]); // 我的装饰多一个「称号」（只能靠活动获得，商城不卖）
  const DUR3 = [['d7', '7 天', '7 days'], ['d30', '30 天', '30 days'], ['perm', '永久', 'Permanent']];
  const fmtLeftD = ms => { if (ms === Infinity) return L('永久', 'Permanent'); const d = Math.floor(ms / C.DAY), h = Math.floor(ms % C.DAY / 3600000); return d ? L(d + ' 天 ' + h + ' 小时', d + 'd ' + h + 'h') : L(h + ' 小时 ' + Math.floor(ms % 3600000 / 60000) + ' 分', h + 'h ' + Math.floor(ms % 3600000 / 60000) + 'm'); };
  const myDeco = id => (S().inventory[App.me] || []).find(i => i.itemId === id && i.source === 'mall');
  // 真实预览：用自己的头像 / 昵称 / 资料
  function decoPreview(it, big) { const me = meU(); const n = esc(me.nickname);
    if (it.cat === 'frame') return '<div class="dp dp-frame"><span class="ava-wrap has-df" style="width:' + (big ? 96 : 58) + 'px;height:' + (big ? 96 : 58) + 'px"><span class="ava" style="width:100%;height:100%">' + (me.avatarImg ? '<img src="' + me.avatarImg + '" alt="">' : A.avatar(me.avatarSeed, big ? 96 : 58)) + '</span><img class="deco-frame" src="' + it.art.main + '" alt=""></span></div>';
    if (it.cat === 'bubble') return big ? '<div class="dp dp-bubble"><div class="dp-say"><b>' + n + '</b>' + (App.decoBubbleOf ? App.decoBubbleOf(it, L('你好～', 'Hi~')) : '') + '</div><div class="dp-say"><b>' + n + '</b>' + (App.decoBubbleOf ? App.decoBubbleOf(it, L('今晚一起来玩游戏吧！', 'Play with us tonight!')) : '') + '</div><div class="dp-say"><b>' + n + '</b>' + (App.decoBubbleOf ? App.decoBubbleOf(it, L('这是一段比较长的消息，气泡会跟着文字长度自动调整，装饰不会变形。', 'A longer message: the bubble grows with the text and the decorations never stretch.')) : '') + '</div></div>' : '<img class="dp-img" src="' + it.art.preview + '" alt="" loading="lazy">';
    if (it.cat === 'chattail') return '<div class="dp dp-tail"><span class="dp-name">' + n + '</span><img class="deco-tail" src="' + it.art.main + '" alt=""></div>' + (big ? '<div class="dp-tail-note tiny muted">' + L('显示在公屏昵称后面', 'Shown after your name in room chat') + '</div>' : '');
    return big && App.nameCard ? App.nameCard(App.me, it) : '<img class="dp-img" src="' + it.art.preview + '" alt="" loading="lazy">'; }
  P.mall = {
    tab: 'me', title: () => L('装饰商城', 'Decoration Shop'),
    render() {
      const u = meU(); if (ui.mallMine) return mallMine();
      if (!DCATS.some(c => c[0] === ui.mallCat)) ui.mallCat = 'frame';
      const items = S().mall.filter(m => m.deco && m.listed && m.cat === ui.mallCat).sort((a, b) => (a.sort || 0) - (b.sort || 0));
      return '<div class="page dshop">' + back(L('装饰商城', 'Decoration Shop'), '<span class="ds-coin">' + icon('diamond') + '<b>' + num(u.coins) + '</b></span>') +
        '<div class="ds-bar"><button class="btn sm soft" data-a="mallMine">' + icon('me') + ' ' + L('我的装饰', 'My decorations') + '</button><button class="btn sm ghost" data-a="decoOrders">' + icon('list') + ' ' + L('购买记录', 'Purchases') + '</button></div>' +
        '<div class="ds-body"><div class="ds-tabs">' + DCATS.map(([k, zh, en]) => '<button class="' + (ui.mallCat === k ? 'on' : '') + '" data-a="mallCat" data-k="' + k + '">' + L(zh, en) + '<i>' + S().mall.filter(m => m.deco && m.listed && m.cat === k).length + '</i></button>').join('') + '</div>' +
        '<div class="ds-grid">' + items.map(it => { const own = myDeco(it.id); const exp = own && C.isExpired(own); const min = Math.min(...Object.values(it.prices));
          const st = own ? (own.perm ? '<span class="ds-own perm">' + L('永久拥有', 'Owned forever') + '</span>' : exp ? '<span class="ds-own exp">' + L('已过期', 'Expired') + '</span>' : '<span class="ds-own">' + L('已拥有 · 剩 ', 'Owned · ') + fmtLeftD(C.remainingOf(own)) + '</span>') : '';
          return '<div class="ds-card"><button class="ds-prev" data-a="decoOpen" data-id="' + it.id + '">' + decoPreview(it, false) + '</button><b class="ds-name">' + esc(T(it.name)) + '</b><span class="ds-price">' + icon('diamond') + num(min) + L(' 币币起', '+') + '</span>' + st +
            '<div class="ds-acts"><button class="btn xs ghost" data-a="decoOpen" data-id="' + it.id + '">' + L('预览', 'Preview') + '</button>' + (own && own.perm ? '<button class="btn xs" disabled>' + L('已永久', 'Owned') + '</button>' : '<button class="btn xs" data-a="decoOpen" data-id="' + it.id + '">' + (own && !exp ? L('续费', 'Renew') : L('购买', 'Buy')) + '</button>') + '</div></div>'; }).join('') + '</div></div></div>';
    }
  };
  // 商品详情 / 购买窗口（期限单选、显示最终扣除）
  act.decoOpen = el => { const it = S().mall.find(m => m.id === el.dataset.id); if (!it) return; const own = myDeco(it.id); ui.dbuy = { id: it.id, dur: own && !C.isExpired(own) ? 'd30' : 'd7', req: rid(), busy: false };
    modal({ id: 'dbuy', cls: 'ds-modal', title: esc(T(it.name)) + ' · ' + L(...(DCATS.find(c => c[0] === it.cat) || ['', '', '']).slice(1)), body: '<div id="dbuyBody"></div>' }); renderDBuy(); };
  function renderDBuy() { const b = document.getElementById('dbuyBody'); if (!b || !ui.dbuy) return; const it = S().mall.find(m => m.id === ui.dbuy.id); const u = meU(); const own = myDeco(it.id); const exp = own && C.isExpired(own);
    const price = it.prices[ui.dbuy.dur]; const short = u.coins < price; const permOwned = own && own.perm;
    const newExp = ui.dbuy.dur === 'perm' ? L('永久', 'Permanent') : new Date(Math.max(own && !exp && own.expiresAt ? own.expiresAt : 0, C.now()) + (ui.dbuy.dur === 'd7' ? 7 : 30) * C.DAY).toLocaleString();
    b.innerHTML = '<div class="ds-big">' + decoPreview(it, true) + '</div><p class="small muted center">' + esc(T(it.desc || { zh: '', en: '' })) + '</p>' +
      (own ? '<div class="ds-ownbar">' + (permOwned ? L('你已永久拥有这款装饰', 'You own this permanently') : exp ? L('你的这款装饰已过期', 'Yours has expired') : L('你已拥有，剩余 ', 'You own it — ') + fmtLeftD(C.remainingOf(own)) + L('（到期：' + new Date(own.expiresAt).toLocaleString() + '）', ' (until ' + new Date(own.expiresAt).toLocaleString() + ')')) + '</div>' : '') +
      (permOwned ? '' : '<div class="ds-durs">' + DUR3.map(([k, zh, en]) => '<label class="ds-dur ' + (ui.dbuy.dur === k ? 'on' : '') + '"><input type="radio" name="ddur" value="' + k + '" ' + (ui.dbuy.dur === k ? 'checked' : '') + '><b>' + L(zh, en) + '</b><span>' + icon('diamond') + num(it.prices[k]) + '</span></label>').join('') + '</div>' +
        '<div class="ds-sum"><span>' + L('币币余额', 'Balance') + ' <b>' + num(u.coins) + '</b></span><span>' + L('本次扣除', 'You pay') + ' <b class="amt-neg">' + num(price) + '</b></span><span>' + L('购买后到期', 'New expiry') + ' <b>' + newExp + '</b></span></div>' +
        (short ? '<p class="ds-short">' + L('余额不足：需要 ' + num(price) + ' 币币，现有 ' + num(u.coins) + ' 币币', 'Not enough coins: need ' + num(price) + ', you have ' + num(u.coins)) + '</p>' : '') +
        '<button class="btn block mt8" id="dbuyGo" ' + (short ? 'disabled' : '') + '>' + L('确认购买（扣 ' + num(price) + ' 币币）', 'Buy for ' + num(price) + ' coins') + '</button>');
    b.querySelectorAll('input[name=ddur]').forEach(r => r.addEventListener('change', () => { ui.dbuy.dur = r.value; ui.dbuy.req = rid(); renderDBuy(); }));
    const go = b.querySelector('#dbuyGo'); if (go) go.addEventListener('click', () => { if (ui.dbuy.busy) return; ui.dbuy.busy = true; go.disabled = true; // 防连点
      const r = guard(() => C.buyDeco(App.me, it.id, ui.dbuy.dur, ui.dbuy.req)); ui.dbuy.busy = false; if (!r) { renderDBuy(); return; } if (r.duplicate) return;
      const iid = r.instId; closeAll(); App.render();
      modal({ id: 'dok', cls: 'ds-modal', title: L('购买成功', 'Purchased'), body: '<div class="ds-big">' + decoPreview(it, false) + '</div><p class="center small">' + esc(T(it.name)) + ' · ' + (r.perm ? L('永久', 'Permanent') : L('到期：', 'Until ') + new Date(r.expiresAt).toLocaleString()) + '</p><p class="tiny muted center">' + L('已放入「我的装饰」，不会自动替换你正在佩戴的装饰。', 'Added to My decorations — your current one stays on until you switch.') + '</p>',
        foot: '<div class="row" style="gap:8px"><button class="btn ghost grow" data-a="closeModal">' + L('稍后佩戴', 'Later') + '</button><button class="btn grow" data-a="decoWearNow" data-id="' + iid + '">' + L('立即佩戴', 'Wear now') + '</button></div>' }); }); }
  act.decoWearNow = el => { if (guard(() => C.equip(App.me, el.dataset.id))) { closeAll(); toast(L('已佩戴', 'Now wearing'), 'ok'); App.render(); } };
  // 我的装饰
  function mallMine() { if (!DMCATS.some(c => c[0] === ui.decoMineCat)) ui.decoMineCat = 'frame'; const k = ui.decoMineCat;
    const inv = (S().inventory[App.me] || []).map(i => ({ i, it: S().mall.find(m => m.id === i.itemId) })).filter(x => x.it && (x.it.cat === k || (k === 'chattail' && x.it.cat === 'taillight')));
    const live = inv.filter(x => !C.isExpired(x.i)).sort((a, b) => (b.i.equipped - a.i.equipped) || ((a.i.perm ? 0 : 1) - (b.i.perm ? 0 : 1))); const past = inv.filter(x => C.isExpired(x.i));
    const row = ({ i, it }) => { const exp = C.isExpired(i); const src = DSRC[i.source] || [i.source ? i.source : '商城（旧）', i.source || 'Shop (old)'];
      return '<div class="dm-row ' + (exp ? 'exp' : '') + ' ' + (i.equipped ? 'on' : '') + '"><div class="dm-img ' + (it.cat === 'title' ? 'dm-title' : '') + '">' + (it.cat === 'title' && App.koiPlateItem ? App.koiPlateItem(it) : it.art ? '<img src="' + (it.art.preview || it.art.main) + '" alt="">' : '<i class="sw" style="background:' + (it.color || '#ddd') + '"></i>') + '</div><div class="dm-t"><b>' + esc(T(it.name)) + '</b>' + (i.equipped ? '<span class="tag green">' + L('佩戴中', 'Wearing') + '</span>' : '') + (i.perm ? '<span class="tag gold">' + L('永久', 'Permanent') + '</span>' : '') + (exp ? '<span class="tag gray">' + L('已过期', 'Expired') + '</span>' : '') +
        '<div class="tiny muted">' + L('来源：', 'Source: ') + L(src[0], src[1]) + ' · ' + L('获得：', 'Got: ') + new Date(i.acquiredAt || 0).toLocaleDateString() + '</div><div class="tiny">' + (i.perm ? L('永久拥有', 'Owned forever') : exp ? L('已于 ', 'Expired ') + (i.expiresAt ? new Date(i.expiresAt).toLocaleString() : '') + L(' 到期', '') : L('剩余 ', 'Left ') + '<b>' + fmtLeftD(C.remainingOf(i)) + '</b>' + (i.expiresAt ? L(' · 到期 ', ' · until ') + new Date(i.expiresAt).toLocaleString() : L(' · 佩戴时计时（旧规则）', ' · counts while worn (old rule)'))) + '</div></div>' +
        '<div class="dm-act">' + (exp ? '' : i.equipped ? '<button class="btn xs ghost" data-a="unequip" data-id="' + i.instId + '">' + L('卸下', 'Take off') + '</button>' : '<button class="btn xs" data-a="equip" data-id="' + i.instId + '">' + L('佩戴', 'Wear') + '</button>') + '</div></div>'; };
    return '<div class="page dshop">' + back(L('我的装饰', 'My decorations'), '<button class="btn sm soft" data-a="mallMine">' + icon('shop') + ' ' + L('装饰商城', 'Shop') + '</button>') +
      '<div class="ds-tabs row-tabs">' + DMCATS.map(([kk, zh, en]) => '<button class="' + (k === kk ? 'on' : '') + '" data-a="decoMineCat" data-k="' + kk + '">' + L(zh, en) + '</button>').join('') + '</div>' +
      '<div class="dm-list">' + (live.map(row).join('') || '<div class="empty small muted">' + (k === 'title' ? L('还没有称号。在 66 / 666 红包成为锦鲤就能获得「幸运锦鲤」/「天选锦鲤」。', 'No titles yet. Become the koi of a 66 / 666 red packet to earn Lucky Koi / Chosen Koi.') : L('这个分类还没有装饰，去商城看看吧', 'Nothing here yet — visit the shop')) + '</div>') + '</div>' + (k === 'title' ? '<p class="tiny muted mt8">' + L('幸运锦鲤：66 红包锦鲤，每次 +72 小时；天选锦鲤：666 红包锦鲤，每次 +168 小时。重复中奖在剩余时间上累加，两款各自计算；同一时间只能佩戴一个，到期自动卸下。', 'Lucky Koi: 66 packet koi, +72h each time. Chosen Koi: 666 packet koi, +168h each time. Wins stack on the time left; one title worn at a time; it comes off when it expires.') + '</p>' : '') +
      (past.length ? '<h4 class="mt16 mb8">' + L('已过期（历史）', 'Expired (history)') + '</h4><div class="dm-list">' + past.map(row).join('') + '</div>' : '') +
      '<p class="tiny muted mt8">' + L('每个分类同时只能佩戴一款；换装会自动卸下原来的（不会删除）。有效期从获得时开始连续计算，卸下不会暂停；到期自动卸下、恢复默认。装饰不能当礼物赠送或交易。', 'One per category; switching takes the old one off (not deleted). Time counts continuously from purchase — taking it off does not pause it. Expired items come off automatically. Decorations cannot be gifted or traded.') + '</p></div>'; }
  act.decoMineCat = el => { ui.decoMineCat = el.dataset.k; App.render(); };
  act.myDeco = () => { ui.mallMine = true; go('mall'); };
  // 购买记录
  act.decoOrders = () => { const list = (S().decoOrders || []).filter(o => o.uid === App.me).slice().reverse(); const fx = v => v === 'perm' ? L('永久', 'Perm') : v ? new Date(v).toLocaleString() : '—';
    modal({ id: 'gSub', cls: 'ds-modal', title: L('购买记录', 'Purchase history'), body: '<div class="rc-list">' + (list.map(o => '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + new Date(o.at).toLocaleString() + '</span><span class="rc-tag ' + (o.status === 'grant' ? 'gold' : '') + '">' + (o.status === 'grant' ? L('Admin 发放', 'Admin grant') : L('购买', 'Purchase')) + '</span></div><div class="rc-body"><b class="small">' + esc(T(o.name)) + '</b><span class="rc-tag">' + ({ d7: L('7 天', '7d'), d30: L('30 天', '30d'), perm: L('永久', 'Perm') }[o.dur] || o.dur) + '</span></div><div class="rc-foot"><span>' + L('支付', 'Paid') + ' ' + num(o.paid) + '</span>' + (o.before != null ? '<span>' + L('余额 ', 'Balance ') + num(o.before) + ' → ' + num(o.after) + '</span>' : '') + '<span>' + L('到期 ', 'Expiry ') + fx(o.expBefore) + ' → ' + fx(o.expAfter) + '</span></div></div>').join('') || '<div class="empty small muted">' + L('还没有购买记录', 'No purchases yet') + '</div>') + '</div>' }); };
  act.mallCat = el => { ui.mallCat = el.dataset.k; App.render(); };
  act.mallMine = () => { ui.mallMine = !ui.mallMine; App.render(); };
  act.equip = el => { if (guard(() => C.equip(App.me, el.dataset.id))) { toast(L('已佩戴', 'Now wearing'), 'ok'); App.render(); } };
  act.unequip = el => { if (guard(() => C.unequip(App.me, el.dataset.id))) { toast(L('已卸下', 'Taken off')); App.render(); } };
  act.buyItem = el => {
    const it = S().mall.find(m => m.id === el.dataset.id); ui.buy = { id: it.id, dur: Object.keys(it.prices)[0], req: rid() };
    modal({ id: 'buy', sheet: true, title: esc(T(it.name)), body: '<div id="buyBody"></div>' }); renderBuy();
  };
  function renderBuy() {
    const b = document.getElementById('buyBody'); if (!b) return; const it = S().mall.find(m => m.id === ui.buy.id); const u = meU(); const price = it.prices[ui.buy.dur];
    const owned = (S().inventory[App.me] || []).find(i => i.itemId === it.id && !C.isExpired(i));
    b.innerHTML = `<div class="center mb12 mi-prev lg">${itemPreview(it, 90)}</div>
      <div class="dur-grid">${Object.entries(it.prices).map(([d, p]) => `<button class="amt ${ui.buy.dur === d ? 'on' : ''}" data-a="buyDur" data-k="${d}"><b>${({ d7: L('7 天', '7 days'), d30: L('30 天', '30 days'), perm: L('永久', 'Permanent') })[d]}</b><span>${icon('diamond')} ${num(p)}</span></button>`).join('')}</div>
      ${owned ? `<div class="notice-bar mt12">${L('你已拥有此商品，再次购买将累积时长。', 'You own this; buying again stacks the duration.')} ${pend()}</div>` : ''}
      <div class="row between mt12 small"><span>${L('余额', 'Balance')} ${num(u.coins)}</span><span>${L('支付', 'Pay')} <b>${num(price)}</b> ${L('币币', 'coins')}</span></div>
      <div class="row mt12"><button class="btn ghost grow" disabled>${icon('gift')} ${L('赠送他人', 'Gift to friend')}</button><button class="btn grow" data-a="doBuy" ${price > u.coins ? 'disabled' : ''}>${price > u.coins ? L('币币不足', 'Not enough') : L('购买', 'Buy')}</button></div>`;
  }
  act.buyDur = el => { ui.buy.dur = el.dataset.k; ui.buy.req = rid(); renderBuy(); };
  act.doBuy = el => { if (once(() => C.buyMall(App.me, ui.buy.id, ui.buy.dur, ui.buy.req))) { act.closeModal(el); toast(L('购买成功！可在「我的」中装备', 'Purchased! Equip it in "Mine"'), 'ok'); } };

  /* =====================================================================
   * VIP / 访客
   * ===================================================================== */
  P.vip = {
    tab: 'me', title: () => 'VIP',
    render() {
      const v = C.vipLevel(App.me); const sp = C.vipSpend(App.me); const c = S().config.vip; const next = c.tiers.find(t => t.threshold > sp); const u = meU();
      return `<div class="page vip-page">${back(L('VIP 会员', 'VIP'))}
        <section class="vip-hero"><div class="crown">${icon('crown')}</div><h2>${v ? 'VIP ' + v : L('尚未成为 VIP', 'Not VIP yet')}</h2><p>${L(`近 ${c.periodDays} 天充值 ${num(sp)} 币币`, `Topped up in last ${c.periodDays} days: ${num(sp)} coins`)}</p>
          ${next ? `<div class="progress light"><i style="width:${Math.min(100, Math.round(sp / next.threshold * 100))}%"></i></div><p class="small">${L(`距 VIP${next.lv} 还需 ${num(next.threshold - sp)} 币币`, `${num(next.threshold - sp)} coins to VIP${next.lv}`)}</p>` : `<p class="small">${L('已达到最高等级', 'Top tier reached')}</p>`}
          <p class="tiny">${L('只计算自己充值的币币（收礼得到的币币、赠币不算），近 30 天达到门槛自动升级。', 'Only coins you top up yourself count (gift earnings and bonuses do not). Upgrades automatically within the last 30 days.')}</p></section>
        
        <div class="vip-tiers">${c.tiers.map(t => `<div class="vt ${v >= t.lv ? 'on' : ''}"><div class="vt-crown">${icon('crown')}</div><b>VIP ${t.lv}</b><span class="tiny">${num(t.threshold)} ${L('币币 / 周期', 'coins / period')}</span></div>`).join('')}</div>
        <section class="card mt12"><b>${L('VIP 特权', 'Privileges')}</b><div class="perks">
          ${[['eyeOff', '隐身', 'Invisible mode', true], ['eye', '完整访客记录', 'Full visitor log', true], ['badge', '专属身份标识', 'Exclusive tag', false], ['me', '尊贵头像框', 'Premium frame', false], ['sparkle', '专属进场特效', 'Entrance effect', false], ['chat', '聊天气泡皮肤', 'Chat bubble skin', false]].map(([ic, zh, en, ok]) => `<div class="perk">${icon(ic)}<span class="grow">${L(zh, en)}</span>${ok ? `<span class="tag">${icon('check')} ${L('已确认', 'Confirmed')}</span>` : pend()}</div>`).join('')}
        </div></section>
        <section class="card mt12"><div class="row between"><div><b>${L('隐身模式', 'Invisible mode')}</b><div class="tiny muted">${L('开启后他人看到你为 Offline。', 'Others will see you as Offline.')} ${L('是否同时隐藏所在房间 / 不留访客记录：', 'Also hide room / visitor trace:')} ${pend()}</div></div><label class="switch"><input type="checkbox" ${u.invisible ? 'checked' : ''} ${v ? '' : 'disabled'} data-change="toggleInvisible"><span></span></label></div>${v ? '' : `<div class="tiny muted mt8">${L('VIP 专属', 'VIP only')}</div>`}</section>
      </div>`;
    }
  };
  act.toggleInvisible = el => { if (!guard(() => C.updateProfile(App.me, { invisible: el.checked }))) el.checked = false; else toast(el.checked ? L('已开启隐身', 'Invisible on') : L('已关闭隐身', 'Invisible off')); };
  P.visitors = {
    tab: 'me', title: () => L('访客', 'Visitors'),
    render() {
      const v = C.vipLevel(App.me); const all = S().profileVisits.filter(x => x.host === App.me).sort((a, b) => b.at - a.at);
      const by = {}; all.forEach(x => { (by[x.visitor] = by[x.visitor] || []).push(x); });
      const latest = all[0];
      return `<div class="page narrow">${back(L('主页访客', 'Profile visitors'))}
        <div class="card center"><div class="tiny muted">${L('累计访问次数', 'Total visits')}</div><div class="big-num">${all.length}</div><div class="tiny muted">${L(`${Object.keys(by).length} 位访客`, `${Object.keys(by).length} visitors`)}</div></div>
        ${v ? `<div class="list card mt12">${Object.entries(by).map(([id, l]) => `<div class="li">${ava(id, 42)}<div class="grow"><div class="row"><b>${esc(user(id).nickname)}</b>${gMark(id)}${lvPill(id)}</div><div class="tiny muted">${L('最近', 'Last')} ${ago(l[0].at)}</div></div><span class="tag">${L(`${l.length} 次`, `${l.length}×`)}</span></div>`).join('') || `<div class="empty">${L('还没有访客', 'No visitors')}</div>`}</div><p class="tiny muted center">${L('VIP 可查看完整访客记录', 'VIP: full visitor log')}</p>`
        : `<div class="card mt12">${latest ? `<div class="row"><span class="blur-box">${ava(latest.visitor, 48, { link: false, blur: true })}</span><div class="grow"><b class="blur" style="display:inline-block">${esc(user(latest.visitor).nickname)}</b><div class="tiny muted">${L('最新访客', 'Latest visitor')} · ${ago(latest.at)}</div></div><span class="tag">${L(`共 ${all.length} 次访问`, `${all.length} visits`)}</span></div>` : `<div class="small muted">${L('还没有访客', 'No visitors')}</div>`}
          <div class="notice-bar mt12">${icon('lock')}<span>${L('普通用户仅可查看最新一条模糊访客。成为 VIP（按送礼门槛自动升级）后可查看完整记录。', 'Regular users only see the latest blurred visitor. Reach VIP (by gifting threshold) to see the full log.')}</span></div><button class="btn soft block mt12" data-a="go" data-to="vip">${L('了解 VIP', 'About VIP')}</button></div>`}
        <p class="tiny muted center mt12 lock-note">${icon('lock')} ${L('主页访客与动态浏览权限严格分离：动态浏览者身份任何用户都无法查看。', 'Profile visitors and moment views are separate: nobody can see moment viewers.')}</p></div>`;
    }
  };

  /* =====================================================================
   * 公会
   * ===================================================================== */
  P.guild = {
    tab: 'me', title: () => L('我的公会', 'My guild'),
    render() {
      const g = C.guildOf(App.me);
      return g ? guildHome(g) : guildNone();
    }
  };
  function guildNone() {
    const myApps = S().guildJoinApps.filter(a => a.uid === App.me && a.status === 'pending');
    const myCreate = S().guildApps.find(a => a.uid === App.me && a.status === 'pending');
    return `<div class="page">${back(L('公会', 'Guilds'))}
      <div class="card center"><div class="center">${A.emblem(100)}</div><h3>${L('你还没有加入公会', 'You are not in a guild')}</h3><p class="small muted">${L('每人只能加入一个公会。加入需公会审核；创建需平台 Admin 审核。', 'One guild per person. Joining needs guild approval; creating needs Admin approval.')}</p>
        ${myCreate ? `<span class="tag gold">${L('创建申请审核中：', 'Creation pending: ')}${esc(myCreate.name)}</span>` : `<button class="btn" data-a="applyGuildCreate">${icon('plus')} ${L('申请创建公会', 'Apply to create')}</button>`}</div>
      <h3 class="mt16">${L('公会列表', 'Guilds')}</h3>
      <div class="list">${S().guilds.filter(g => g.status === 'active').map(g => { const ap = myApps.find(a => a.guildId === g.id); return `<div class="li card"><span class="g-emblem">${icon('shield')}</span><div class="grow"><b>${esc(gname(g))}</b><div class="tiny muted">ID ${g.displayId} · ${L('成员', 'Members')} ${g.members.length}/100 · ${L('会长', 'Leader')} ${esc(user(g.leader).nickname)}</div></div>${ap ? `<span class="tag gold">${L('审核中', 'Pending')}</span>` : `<button class="btn xs" data-a="applyJoin" data-id="${g.id}">${L('申请加入', 'Apply')}</button>`}</div>`; }).join('')}</div></div>`;
  }
  act.applyGuildCreate = () => modal({ title: L('申请创建公会', 'Create a guild'), body: `<div class="field"><label>${L('公会名称', 'Guild name')}</label><input class="input" id="gc_name" maxlength="16"></div><div class="field"><label>${L('申请说明', 'Reason')}</label><textarea class="textarea" id="gc_reason"></textarea></div><p class="tiny muted">${L('提交后由平台 Admin 审核。', 'Admin will review your request.')}</p>`, foot: `<button class="btn" data-a="doGuildCreate">${L('提交', 'Submit')}</button>` });
  act.doGuildCreate = el => { if (guard(() => C.applyGuildCreate(App.me, document.getElementById('gc_name').value, document.getElementById('gc_reason').value))) { act.closeModal(el); toast(L('已提交 Admin 审核', 'Sent for Admin review'), 'ok'); } };
  act.applyJoin = el => modal({ title: L('申请加入公会', 'Apply to join'), body: `<div class="field"><label>${L('留言', 'Message')}</label><input class="input" id="gj_note" maxlength="60"></div>`, foot: `<button class="btn" data-a="doApplyJoin" data-id="${el.dataset.id}">${L('提交', 'Submit')}</button>` });
  act.doApplyJoin = el => { if (guard(() => C.applyGuildJoin(App.me, el.dataset.id, document.getElementById('gj_note').value))) { act.closeModal(el); toast(L('已提交，等待公会审核', 'Sent for guild review'), 'ok'); } };

  function guildHome(g) {
    const role = C.guildRole(App.me); const mgr = C.canManageGuild(role); const leader = role === 'leader';
    const pidx = C.periodIndex(C.now()); const t = ui.guildTab;
    const flow = C.guildFlow(g.id, pidx); const myFlow = (flow.members.find(m => m.uid === App.me) || {}).flow || 0;
    const tabs = [['members', '成员', 'Members'], ['rooms', '房间', 'Rooms'], ...(mgr ? [['apps', '申请', 'Requests']] : []), ['flow', '流水', 'Flow'], ['rank', '排行', 'Ranking'], ['rewards', '奖励', 'Rewards']];
    const joinN = S().guildJoinApps.filter(a => a.guildId === g.id && a.status === 'pending').length + S().guildExits.filter(x => x.guildId === g.id && x.status === 'pending').length;
    let body = '';
    if (t === 'members') body = `<div class="list">${g.members.slice().sort((a, b) => ['leader', 'vice', 'admin', 'member'].indexOf(a.role) - ['leader', 'vice', 'admin', 'member'].indexOf(b.role)).map(m => `<div class="li">${ava(m.uid, 40, { dot: true })}<div class="grow"><div class="row"><b>${esc(user(m.uid).nickname)}</b>${lvPill(m.uid)}</div><div class="tiny muted">${App.roleName(m.role)}${mgr ? ' · ' + L('本期流水 ', 'Flow ') + num((flow.members.find(x => x.uid === m.uid) || {}).flow || 0) : ''}</div></div>${leader && m.role !== 'leader' ? `<select class="select sm" style="width:auto" data-change="setGRole" data-id="${m.uid}">${['vice', 'admin', 'member'].map(r => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${App.roleName(r)}</option>`).join('')}</select>` : `<span class="tag ${m.role === 'leader' ? 'gold' : ''}">${App.roleName(m.role)}</span>`}</div>`).join('')}</div>
      ${leader ? '' : `<button class="btn ghost block mt12" data-a="guildExit">${icon('logout')} ${L('申请退出公会', 'Request to leave')}</button>`}`;
    if (t === 'rooms') { const rooms = S().rooms.filter(r => r.guildId === g.id); body = `<div class="room-grid">${rooms.map(r => `<article class="room-card" data-a="enterRoom" data-id="${r.id}"><div class="rc-cover">${(r.coverImg ? `<img class="room-cover-img" src="${esc(r.coverImg)}" alt="">` : A.cover(r.cover))}</div><div class="rc-body"><h4>${esc(T(r.name))}</h4><div class="tiny muted">${L('房主', 'Owner')} ${esc(user(r.owner).nickname)}</div></div></article>`).join('')}</div>${mgr ? `<button class="btn soft block mt12" data-a="applyRoom">${icon('plus')} ${L('为公会申请新房间', 'Request a guild room')}</button>` : ''}`; }
    if (t === 'apps') {
      const joins = S().guildJoinApps.filter(a => a.guildId === g.id && a.status === 'pending'); const exits = S().guildExits.filter(x => x.guildId === g.id && x.status === 'pending');
      body = `<h4 class="mb8">${L('加入申请', 'Join requests')}</h4><div class="list">${joins.map(a => `<div class="li">${ava(a.uid, 38)}<div class="grow"><b>${esc(user(a.uid).nickname)}</b><div class="tiny muted">${esc(a.note)} · ${ago(a.at)}</div></div><button class="btn xs" data-a="gJoin" data-id="${a.id}" data-ok="1">${L('通过', 'Approve')}</button><button class="btn xs ghost" data-a="gJoin" data-id="${a.id}" data-ok="0">${L('拒绝', 'Reject')}</button></div>`).join('') || `<div class="small muted">${L('暂无', 'None')}</div>`}</div>
        <h4 class="mb8 mt16">${L('退出申请', 'Exit requests')} ${pend('3 天后自动批准待确认', 'Auto-approve after 3d pending')}</h4><div class="list">${exits.map(x => `<div class="li">${ava(x.uid, 38)}<div class="grow"><b>${esc(user(x.uid).nickname)}</b><div class="tiny muted">${esc(x.reason)} · ${ago(x.at)}${x.autoAt ? ' · ' + L('自动批准于 ', 'Auto-approve ') + fullTime(x.autoAt) : ''}</div></div>${leader ? `<button class="btn xs" data-a="gExit" data-id="${x.id}" data-k="approve">${L('立即批准', 'Approve now')}</button>${x.deferred ? '' : `<button class="btn xs ghost" data-a="gExit" data-id="${x.id}" data-k="defer">${L('暂缓 3 天', 'Defer 3d')}</button>`}` : `<span class="tiny muted">${L('仅会长处理', 'Leader only')}</span>`}</div>`).join('') || `<div class="small muted">${L('暂无', 'None')}</div>`}</div>`;
    }
    if (t === 'flow') {
      const hist = [0, 1, 2, 3].map(k => ({ idx: pidx - k, ...C.guildFlow(g.id, pidx - k) }));
      body = `<div class="stat-row"><div class="stat"><span>${L('本期公会总流水', 'Guild flow this period')}</span><b>${num(flow.total)}</b></div><div class="stat"><span>${L('我的本期流水', 'My flow')}</span><b>${num(myFlow)}</b></div></div>
        <p class="tiny muted">${L(`流水口径：成员收礼原价（${S().config.guild.periodDays} 天一周期）`, `Basis: face value of gifts received by members (${S().config.guild.periodDays}-day periods)`)} ${pend()}</p>
        ${mgr ? `<h4 class="mb8">${L('成员流水', 'Member flow')}</h4><div class="list">${flow.members.map((m, i) => `<div class="li"><span class="rank-n">${i + 1}</span>${ava(m.uid, 32)}<b class="grow">${esc(user(m.uid).nickname)}</b><b class="num">${num(m.flow)}</b></div>`).join('')}</div>` : `<div class="notice-bar sim">${L('成员仅可查看公会总流水与自己的流水。', 'Members can only see guild total and their own flow.')}</div>`}
        <h4 class="mb8 mt16">${L('历史周期', 'History')}</h4><div class="list">${hist.map(h => `<div class="li"><span class="grow small">${fullTime(C.periodRange(h.idx)[0]).slice(0, 10)} ~ ${fullTime(C.periodRange(h.idx)[1] - 1).slice(0, 10)}${h.idx === pidx ? ` <span class="tag">${L('本期', 'Current')}</span>` : ''}</span><b class="num">${num(h.total)}</b></div>`).join('')}</div>`;
    }
    if (t === 'rank') {
      const rk = C.guildRanking(pidx); const nt = C.nextTier(flow.total);
      body = `<div class="list">${rk.map((x, i) => `<div class="li ${x.g.id === g.id ? 'me-row' : ''}"><span class="rank-n r${i + 1}">${i + 1}</span><span class="g-emblem sm">${icon('shield')}</span><b class="grow">${esc(gname(x.g))}</b><b class="num">${num(x.total)}</b></div>`).join('')}</div>
        <div class="card flat mt12">${nt ? L(`距下一奖励档（${num(nt.flow)}）还差 <b>${num(nt.flow - flow.total)}</b>`, `<b>${num(nt.flow - flow.total)}</b> to next tier (${num(nt.flow)})`) : L('已达到最高奖励档', 'Top tier reached')}</div>`;
    }
    if (t === 'rewards') {
      const pv = C.guildRewardPreview(g.id, pidx); const paid = S().guildRewards.filter(r => r.gid === g.id);
      body = `
        <h4 class="mb8">${L('奖励档位', 'Reward tiers')}</h4><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('公会流水 ≥', 'Flow ≥')}</th><th>${L('会长奖励', 'Leader')}</th><th>${L('成员业绩奖励', 'Member')}</th></tr></thead><tbody>${S().config.guild.rewardTiers.map(t2 => `<tr ${pv.tier === t2 ? 'style="background:var(--mint)"' : ''}><td class="num">${num(t2.flow)}</td><td>${t2.leaderPct}% ${L('公会流水', 'of guild flow')}</td><td>${t2.memberPct}% ${L('个人流水', 'of own flow')}</td></tr>`).join('')}</tbody></table></div>
        <div class="stat-row mt12"><div class="stat"><span>${L('本期预估奖励', 'Est. this period')}</span><b>${num(pv.total)}</b></div><div class="stat"><span>${L('我的预估', 'Mine')}</span><b>${num(pv.items.filter(i => i.uid === App.me).reduce((s, i) => s + i.coins, 0))}</b></div></div>
        <h4 class="mb8 mt16">${L('已发奖励', 'Paid rewards')}</h4><div class="list">${paid.map(p => `<div class="li"><span class="grow small">${L('周期', 'Period')} #${p.period} · ${fullTime(p.at)}</span><b class="num amt-pos">${num(p.total)}</b></div>`).join('') || `<div class="small muted">${L('暂无，奖励由 Admin 结算发放', 'None yet — Admin settles rewards')}</div>`}</div>`;
    }
    return `<div class="page guild-page">${back(L('我的公会', 'My guild'))}
      <section class="guild-hero"><span class="g-emblem lg">${icon('shield')}</span><div class="grow"><h2>${esc(gname(g))} ♡</h2><div class="small">ID: ${g.displayId} · ${L('成员', 'Members')} ${g.members.length}/100</div><div class="row wrap mt8"><span class="tag gold">${App.roleName(role)}</span><span class="tag">${L('本期流水', 'Flow')} ${num(flow.total)}</span></div></div></section>
      <div class="card flat small notice-line">${icon('bell')} ${esc(T(g.notice))}</div>
      <div class="chips mt12 mb12">${tabs.map(([k, zh, en]) => `<button class="chip ${t === k ? 'on' : ''}" data-a="guildTab" data-k="${k}">${L(zh, en)}${k === 'apps' && joinN ? ` <i class="badge-n">${joinN}</i>` : ''}</button>`).join('')}<button class="chip" data-a="go" data-to="tasks">${icon('task')} ${L('公会任务', 'Guild tasks')}</button></div>
      <div class="card">${body}</div></div>`;
  }
  act.guildTab = el => { ui.guildTab = el.dataset.k; App.render(); };
  act.setGRole = el => { const g = C.guildOf(App.me); if (guard(() => C.setGuildRole(App.me, g.id, el.dataset.id, el.value))) toast(L('已更新角色', 'Role updated'), 'ok'); };
  act.gJoin = el => { if (guard(() => C.reviewGuildJoin(App.me, el.dataset.id, el.dataset.ok === '1'))) toast(el.dataset.ok === '1' ? L('已通过', 'Approved') : L('已拒绝', 'Rejected'), 'ok'); };
  act.gExit = el => { if (guard(() => C.reviewGuildExit(App.me, el.dataset.id, el.dataset.k))) toast(el.dataset.k === 'approve' ? L('已批准退出', 'Exit approved') : L('已暂缓 3 天，届时自动批准', 'Deferred 3 days; auto-approves then'), 'ok'); };
  act.guildExit = () => modal({ title: L('申请退出公会', 'Request to leave'), body: `<div class="field"><label>${L('原因', 'Reason')}</label><textarea class="textarea" id="gx_r"></textarea></div><p class="tiny muted">${L('会长可立即批准或暂缓 3 天；暂缓后到期自动批准。', 'The leader may approve now or defer 3 days; deferred requests auto-approve.')} ${pend()}</p>`, foot: `<button class="btn danger" data-a="doGuildExit">${L('提交', 'Submit')}</button>` });
  act.doGuildExit = el => { if (guard(() => C.requestGuildExit(App.me, document.getElementById('gx_r').value))) { act.closeModal(el); toast(L('已提交，等待会长处理', 'Sent to leader'), 'ok'); } };

  /* ===================== 主播任务中心 ===================== */
  function hostCard(id) { const u = user(id); return `<div class="host-card"><img class="hc-bg" src="assets/host/item4.webp" alt=""><span class="hc-ava">${u.avatarImg ? `<img src="${u.avatarImg}" alt="">` : A.avatar(u.avatarSeed, 80)}</span><div class="hc-info"><b>${esc(u.nickname)}</b><span>${App.hostBadge(id)}</span><i>ID ${u.displayId}</i></div></div>`; }
  const HOST_REWARDS = [[1, 'item1', '初声花环 · 头像框', 'Debut Wreath · Avatar frame'], [2, 'item2', '星语轻声 · 聊天气泡', 'Starry Whisper · Chat bubble'], [3, 'item3', '星月流光 · 尾灯', 'Starlight Trail · Taillight'], [4, 'item4', '璀璨舞台 · 个人名片', 'Dazzling Stage · Name card'], [5, 'item5', '万千星光 · 个人主页飘屏', 'Myriad Stars · Profile effect']];
  P.host = {
    tab: 'me', title: () => L('任务中心', 'Tasks'),
    render() {
      const head = `<header class="page-h"><button class="icon-btn" data-a="back">${icon('back')}</button><h2>${L('任务中心', 'Task center')}</h2><button class="icon-btn" data-a="hostHelp">${icon('info')}</button></header>`;
      if (!C.guildOf(App.me)) return `<div class="page narrow">${head}<div class="empty">${A.emblem(100, 'sleep')}<div>${L('加入公会后才能成为主播、做主播任务', 'Join a guild to become a host')}</div><button class="btn mt12" data-a="go" data-to="guild">${L('去公会', 'Guilds')}</button></div></div>`;
      const u = meU(); const lv = C.hostLevelOf(u.hostExp); const t = ui.hostTab || 'today';
      const pct = lv.next ? Math.min(100, Math.round((lv.exp - lv.cur) / (lv.next - lv.cur) * 100)) : 100;
      const ICON = { seat: 'mic', heart: 'heart', dm: 'chat', msg: 'smile', moment: 'image', gift: 'sparkle' };
      let body = '';
      if (t === 'today') { const builtin = `<div class="ht-list">${C.hostProgress(App.me).map(p => `<div class="ht-row"><span class="ht-ic">${icon(ICON[p.id] || 'star')}</span><div class="grow"><b>${L(p.id === 'seat' ? `排挡时长：${p.cur}/${p.need} 分钟` : p.id === 'heart' ? `累计获得 ${num(p.cur)}/${num(p.need)} 心动` : p.id === 'dm' ? `与 ${p.cur}/${p.need} 位用户发送私信` : p.id === 'msg' ? `在公聊广场发送 ${p.cur}/${p.need} 条消息` : p.id === 'moment' ? `发布 ${p.cur}/${p.need} 条有效动态（图片 + 15 字以上）` : `点亮 ${p.cur}/${p.need} 个礼物新图标`, p.zh)}</b><span class="tiny">${L('经验值', 'EXP')} <em>+${p.exp}</em></span></div>${p.claimed ? `<span class="ht-btn done">${L('已领取', 'Claimed')}</span>` : p.done ? `<button class="ht-btn go" data-a="hostClaim" data-id="${p.id}">${L('领取', 'Claim')}</button>` : `<span class="ht-btn">${L('未完成', 'Not done')}</span>`}</div>`).join('')}</div><p class="tiny muted center mt12">${L('每天 00:00（马来西亚时间）重置', 'Resets daily at 00:00 (MYT)')}</p>`; body = App.taskTodayHTML ? App.taskTodayHTML(builtin.replace(/<p class="tiny muted center mt12">[^<]*<\/p>$/, '')) : builtin; }
      else if (t === 'reward') body = `<div class="hr-list">${HOST_REWARDS.map(([n, img, zh, en]) => `<div class="hr-row ${lv.level >= n ? 'on' : ''}"><img class="hr-badge" src="assets/host/lv${n}.webp" alt=""><div class="grow"><b>Lv.${n} · ${L(zh, en)}</b><span class="tiny">${L('累计经验', 'Total EXP')} ${num(C.HOST_EXP[n])}</span></div><img class="hr-item" src="assets/host/${img}.webp" alt=""><span class="hr-st">${lv.level >= n ? L('已解锁', 'Unlocked') : L('未解锁', 'Locked')}</span></div>`).join('')}</div>`;
      else body = `<div class="rk-list">${C.hostRank().map((x, i) => `<div class="rk-row" data-a="profile" data-id="${x.uid}"><span class="rk-n ${i < 3 ? 'top' : ''}">${i + 1}</span>${ava(x.uid, 40, { link: false })}<div class="grow"><b>${esc(user(x.uid).nickname)}</b><div class="row">${App.hostBadge(x.uid)}</div></div><span class="rk-v">${num(x.exp)}</span></div>`).join('') || `<div class="empty small">${L('还没有主播', 'No hosts yet')}</div>`}</div>`;
      return `<div class="page narrow host-page">${head}
        <section class="hp-card"><span class="hp-mascot">${A.mascot ? A.mascot(64) : ""}</span>${ava(App.me, 96, { link: false })}<div class="hp-lv"><span>Lv.${lv.level}</span><span>${lv.next ? 'Lv.' + (lv.level + 1) : L('最高等级', 'Max')}</span></div>
          <div class="hp-bar"><i style="width:${pct}%"></i></div>
          <p class="hp-txt">${lv.next ? L(`${num(lv.exp)}/${num(lv.next)}（还需 ${num(lv.next - lv.exp)} 经验值升级至 Lv.${lv.level + 1}）`, `${num(lv.exp)}/${num(lv.next)} (${num(lv.next - lv.exp)} EXP to Lv.${lv.level + 1})`) : L(`${num(lv.exp)} · 已达到最高等级`, `${num(lv.exp)} · Max level`)}</p></section>
        <nav class="hp-tabs">${[['today', '今日任务', 'Today'], ['reward', '奖励', 'Rewards'], ['rank', '主播榜', 'Hosts']].map(([k, zh, en]) => `<button class="${t === k ? 'on' : ''}" data-a="hostTab" data-k="${k}">${L(zh, en)}</button>`).join('')}</nav>
        ${body}</div>`;
    }
  };
  act.hostTab = el => { ui.hostTab = el.dataset.k; App.render(); };
  act.hostClaim = el => { const r = guard(() => C.claimHostTask(App.me, el.dataset.id)); if (r) toast(L(`已领取 +${r.exp} 经验值`, `+${r.exp} EXP`), 'ok'); };
  act.hostHelp = () => modal({ title: L('主播任务说明', 'About host tasks'), body: `<p class="small" style="margin-top:0">${L('加入公会后成为主播。每天完成任务领取经验值，累计经验提升主播等级，解锁专属奖励：Lv.1 头像框、Lv.2 聊天气泡、Lv.3 尾灯、Lv.4 个人名片、Lv.5 个人主页飘屏。任务每天 00:00（马来西亚时间）重置。', 'Guild members are hosts. Finish daily tasks for EXP to level up and unlock rewards.')}</p><div class="list">${C.HOST_EXP.slice(1).map((e, i) => `<div class="li"><img src="assets/host/lv${i + 1}.webp" alt="" style="width:34px;height:34px;object-fit:contain"><b class="grow">Lv.${i + 1}</b><span class="small">${num(e)} ${L('经验', 'EXP')}</span></div>`).join('')}</div>` });

  /* ===================== 收藏等级详情 ===================== */
  act.collDetail = el => {
    const id = el.dataset.id || App.me; const c = C.collLevel(id); const u = user(id); const t = (C.S.config.collection || {}).thresholds || [20, 40, 80, 160, 320];
    const pct = c.next ? Math.min(100, Math.round((c.count - c.prev) / (c.next - c.prev) * 100)) : 100;
    modal({ id: 'collM', cls: 'coll-modal', title: L('收藏等级', 'Collection level'), body: `
      <div class="cl-hero">${c.level ? `<img src="assets/collection/shoucang${c.level}.png" alt="">` : `<span class="cl-none">${icon('gift')}</span>`}
        <b>${c.level ? 'Lv.' + c.level + ' ' + L(...c.name) : L('尚未解锁', 'Not unlocked')}</b><span class="tiny muted">${esc(u.nickname)}</span></div>
      <div class="cl-stat"><span>${L('已收藏', 'Collected')}<b>${num(c.count)}</b>${L('种礼物', ' gifts')}</span>${c.next ? `<span>${L('下一等级', 'Next')}<b>Lv.${c.level + 1}</b>${L(...C.COLL_NAMES[c.level + 1])}</span><span>${L('还需', 'Need')}<b>${num(c.need)}</b>${L('种礼物', ' gifts')}</span>` : `<span class="cl-max">${L('已达到最高收藏等级（新礼物仍会继续记录）', 'Max level reached — new gifts are still recorded')}</span>`}</div>
      <div class="cl-bar"><i style="width:${pct}%"></i></div>
      <div class="cl-levels">${[1, 2, 3, 4, 5].map(n => `<div class="cl-lv ${c.level >= n ? 'on' : ''}"><img src="assets/collection/shoucang${n}.png" alt=""><b>Lv.${n}</b><span>${L(...C.COLL_NAMES[n])}</span><i>${num(t[n - 1])} ${L('种', 'gifts')}</i></div>`).join('')}</div>
      <p class="tiny muted center">${L('收藏等级按收集过的不同礼物种类计算（同一种礼物只算一次），与消费金额无关。', 'Counts distinct gift types collected — not spending.')}</p>` });
  };
  P.tasks = {
    tab: 'me', title: () => L('公会任务', 'Guild tasks'),
    render() {
      if (!C.guildOf(App.me)) return `<div class="page">${back(L('任务中心', 'Tasks'))}<div class="empty">${A.emblem(100, 'sleep')}<div>${L('任务中心仅公会成员可见', 'Tasks are for guild members only')}</div><button class="btn" data-a="go" data-to="guild">${L('去加入公会', 'Join a guild')}</button></div></div>`;
      const key = String(C.periodIndex(C.now()));
      return `<div class="page narrow">${back(L('任务中心', 'Tasks'))}
        
        <div class="list">${S().guildTasks.map(t => { const p = C.weekTaskProgress(App.me, t); const done = p >= t.target; const claimed = S().taskClaims.some(c => c.uid === App.me && c.taskId === t.id && c.key === (t.type === 'level' ? 'once' : key));
          return `<div class="li card task"><span class="e-ic">${icon(t.type === 'level' ? 'star' : t.type === 'roomMsgs' ? 'chat' : 'gift')}</span><div class="grow"><b class="small">${esc(T(t.name))}</b><div class="progress mt8"><i style="width:${Math.min(100, p / t.target * 100)}%"></i></div><div class="tiny muted mt8">${num(Math.min(p, t.target))} / ${num(t.target)} · ${L('奖励', 'Reward')} ${icon('diamond')}${num(t.reward)} · ${t.type === 'level' ? L('一次性', 'One-time') : L('每周期', 'Per period')}</div></div>${claimed ? `<span class="tag gray">${L('已领取', 'Claimed')}</span>` : `<button class="btn xs" data-a="claimTask" data-id="${t.id}" ${done ? '' : 'disabled'}>${done ? L('领取', 'Claim') : L('未完成', 'In progress')}</button>`}</div>`; }).join('')}</div></div>`;
    }
  };
  act.claimTask = el => { if (once(() => C.claimTask(App.me, el.dataset.id, rid()))) toast(L('奖励已发放', 'Reward credited'), 'ok'); };

  /* 徽章 / 粉丝勋章 / 房间勋章 */
  P.badges = {
    tab: 'me', title: () => L('我的徽章', 'Badges'),
    render() {
      const own = S().userBadges[App.me] || [];
      return `<div class="page">${back(L('我的徽章', 'My badges'))}<div class="badge-grid">${S().badges.map(b => { const o = own.find(x => x.id === b.id); return `<div class="badge-item ${o ? '' : 'locked'}">${A.badgeArt(b.icon, o ? '#C9A24B' : '#B9B4A6')}<b class="small">${esc(T(b.name))}</b><span class="tiny muted">${o ? fullTime(o.at).slice(0, 10) : L('未获得', 'Locked')}</span></div>`; }).join('')}</div><p class="tiny muted center mt12">${L('徽章获取与升级规则待定', 'Badge rules pending')} ${pend()}</p></div>`;
    }
  };
  const fmLevel = exp => { const c = S().config.fanMedal; return Math.min(c.maxLevel, Math.floor(exp / c.expPerLevel) + 1); };
  const fmName = idol => { const u = user(idol); return u.fanMedalName || (u.nickname.slice(0, 3) + L('团', ' fam')); };
  P.fanmedals = {
    tab: 'me', title: () => L('粉丝勋章', 'Fan medals'),
    render() {
      const t = ui.fanTab; const c = S().config.fanMedal; const inGuild = !!C.guildOf(App.me);
      const list = S().fanMedals.filter(f => t === 'mine' ? f.holder === App.me : f.idol === App.me).sort((a, b) => b.exp - a.exp);
      return `<div class="page narrow">${back(L('粉丝勋章', 'Fan medals'))}
        <div class="seg mb12"><button class="${t === 'mine' ? 'on' : ''}" data-a="fanTab" data-k="mine">${L('我拥有的', 'I hold')}</button><button class="${t === 'fans' ? 'on' : ''}" data-a="fanTab" data-k="fans">${L('拥有我的', 'My fans')}</button></div>
        ${t === 'fans' ? `<div class="card mb12"><div class="row between"><div><b>${L('我的粉丝勋章名称', 'My fan medal name')}</b><div class="tiny muted">${inGuild ? L('公会成员可自定义名称', 'Guild members can customise') : L('仅加入公会者可自定义', 'Only guild members can customise')}</div></div><span class="fm-pill">${esc(fmName(App.me))}<i>1</i></span></div>${inGuild ? `<div class="row mt8"><input class="input sm" id="fmName" maxlength="6" placeholder="${L('最多 6 个字', 'Max 6 chars')}"><button class="btn sm" data-a="saveFmName">${L('保存', 'Save')}</button></div>` : ''}</div>` : ''}
        <div class="list card">${list.map(f => { const other = t === 'mine' ? f.idol : f.holder; const lv = fmLevel(f.exp); return `<div class="li">${ava(other, 40)}<div class="grow"><b>${esc(user(other).nickname)}</b><div class="progress mt8"><i style="width:${lv >= c.maxLevel ? 100 : (f.exp % c.expPerLevel) / c.expPerLevel * 100}%"></i></div><div class="tiny muted">${L('亲密度', 'Affinity')} ${num(f.exp)} · ${lv >= c.maxLevel ? L('满级', 'Max') : L(`距下一级 ${num(c.expPerLevel - f.exp % c.expPerLevel)}`, `${num(c.expPerLevel - f.exp % c.expPerLevel)} to next`)}</div></div><span class="fm-pill">${esc(fmName(f.idol))}<i>${lv}</i></span></div>`; }).join('') || `<div class="empty small">${L('送礼给对方即可获得 TA 的粉丝勋章', 'Send gifts to earn their fan medal')}</div>`}</div>
        </div>`;
    }
  };
  act.fanTab = el => { ui.fanTab = el.dataset.k; App.render(); };
  act.saveFmName = () => { const v = document.getElementById('fmName').value.trim(); if (!v) return; if (!C.guildOf(App.me)) return toast(I.errMsg({ code: 'GUILD_ONLY' }), 'err'); if (guard(() => C.setFanMedalName(App.me, v))) toast(L('已保存', 'Saved'), 'ok'); };
  P.roommedals = {
    tab: 'me', title: () => L('房间勋章', 'Room medals'),
    render() {
      const l = S().roomMedals.filter(r => r.uid === App.me);
      return `<div class="page narrow">${back(L('房间勋章', 'Room medals'))}<div class="list card">${l.map(r => { const room = roomOf(r.roomId); const lv = fmLevel(r.exp); return `<div class="li"><span class="room-thumb">${A.cover(room.cover)}</span><div class="grow"><b>${esc(T(room.name))}</b><div class="tiny muted">${L('贡献', 'Contribution')} ${num(r.exp)}</div></div><span class="rm-medal">${icon('room')} ${esc(T(room.name)).slice(0, 8)} <i>${lv}</i></span></div>`; }).join('') || `<div class="empty small">${L('在房间内送礼即可获得房间勋章', 'Send gifts in a room to earn its medal')}</div>`}</div><p class="tiny muted center mt12">${L('房间勋章显示厅名。获取与升级规则待定。', 'Room medals show the room name. Rules pending.')} ${pend()}</p></div>`;
    }
  };

  /* 设置 */
  P.settings = {
    tab: 'me', title: () => L('设置', 'Settings'),
    render() {
      const u = meU(); const v = C.vipLevel(App.me);
      return `<div class="page narrow">${back(L('设置', 'Settings'))}
        <div class="list card">
          <div class="li"><span class="e-ic">${icon('globe')}</span><b class="grow">${L('语言 Language', 'Language 语言')}</b><div class="seg"><button class="${I.lang === 'zh' ? 'on' : ''}" data-a="setLang" data-l="zh">中文</button><button class="${I.lang === 'en' ? 'on' : ''}" data-a="setLang" data-l="en">English</button></div></div>
          <div class="li"><span class="e-ic">${icon('eyeOff')}</span><div class="grow"><b>${L('隐身（VIP）', 'Invisible (VIP)')}</b><div class="tiny muted">${v ? L('开启后显示为 Offline', 'Show as Offline') : L('VIP 专属', 'VIP only')}</div></div><label class="switch"><input type="checkbox" ${u.invisible ? 'checked' : ''} ${v ? '' : 'disabled'} data-change="toggleInvisible"><span></span></label></div>
          <div class="li" data-a="go" data-to="edit"><span class="e-ic">${icon('edit')}</span><b class="grow">${L('编辑资料', 'Edit profile')}</b>${icon('next')}</div>
          <div class="li" data-a="fxToggle"><span class="e-ic">${icon('sparkle')}</span><div class="grow"><b>${L('礼物特效', 'Gift effects')}</b><div class="tiny muted">${L('关闭后不播放礼物动画和开盒特效（只影响自己的设备）', 'Hide gift animations and box effects on this device')}</div></div><span class="tag ${App.fxOn() ? 'green' : ''}">${App.fxOn() ? L('开', 'On') : L('关', 'Off')}</span></div>
          <div class="li"><span class="e-ic">${icon('key')}</span><div class="grow"><b>${L('密码', 'Password')}</b><div class="tiny muted">${L('忘记密码请联系平台 Admin 重设默认密码', 'Contact Admin to reset a forgotten password')}</div></div></div>
        </div>
        ${window.CaratCloud && window.CaratCloud.on ? `<button class="btn ghost block mt16" data-a="changePw">${icon('shield')} ${L('修改密码', 'Change password')}</button>` : ''}
        <button class="btn ghost block mt16" data-a="logout">${icon('logout')} ${L('退出登录', 'Log out')}</button>
        <p class="tiny muted center mt12">Carat 克拉岛</p></div>`;
    }
  };
  act.setLang = el => { I.setLang(el.dataset.l); App.render(); };
  act.changePw = () => {
    App.modal({ id: 'cpw', title: L('修改密码', 'Change password'), body: `<div class="field"><label>${L('新密码（至少 6 位）', 'New password (min 6)')}</label><input class="input" id="cpw1" type="password" autocomplete="new-password"></div><div class="field"><label>${L('再输入一次', 'Repeat')}</label><input class="input" id="cpw2" type="password" autocomplete="new-password"></div>`,
      foot: `<button class="btn forest block" data-a="saveCpw">${L('保存', 'Save')}</button>` });
  };
  act.saveCpw = el => {
    const a = document.getElementById('cpw1').value, b = document.getElementById('cpw2').value;
    if (a.length < 6) return App.toast(L('密码至少 6 位', 'At least 6 characters'), 'err');
    if (a !== b) return App.toast(L('两次密码不一致', 'Passwords do not match'), 'err');
    el.disabled = true;
    window.CaratCloud.changePassword(a).then(() => { C.tx(() => { C.S.users[App.me].pw = C.hashPw(a); }); document.getElementById('cpw').remove(); App.toast(L('密码已修改，下次用新密码登录', 'Password changed'), 'ok'); })
      .catch(e => { el.disabled = false; App.toast(L('修改失败：', 'Failed: ') + e.message, 'err'); });
  };
  act.logout = async () => { if (await confirmBox(L('确定退出登录？', 'Log out?'))) App.logout(); };
  act.sim10 = async () => { if (!(await confirmBox(L('将把你的最后活跃时间设为 11 天前并退出。重新打开时需要登录。', 'Sets your last activity to 11 days ago and logs out.')))) return; C.tx(() => { S().users[App.me].lastLoginAt = C.now() - 11 * C.DAY; }); App.me = null; location.reload(); };
  act.resetDemo = async () => { if (await confirmBox(L('重置后所有本机演示数据将恢复初始状态，确定吗？', 'Reset all local demo data?'), { danger: true, ok: L('重置', 'Reset') })) { C.reset(); localStorage.removeItem('carat_session'); sessionStorage.removeItem('carat_session'); location.hash = ''; location.reload(); } };

  /* 功能清单 */
  P.features = {
    tab: 'me', title: () => L('功能清单', 'Checklist'),
    render() { let dev = false; try { dev = localStorage.getItem('carat_dev') === '1'; } catch (e) { /* ignore */ } return dev ? `<div class="page">${back(L('功能清单', 'Feature checklist'))}${App.featureList()}</div>` : `<div class="page">${back('')}<div class="empty">—</div></div>`; } // 开发清单不对玩家展示（本机 carat_dev=1 才可见）
  };

  /* 移动端右滑操作 */
  App.bindSwipe = () => {
    let sw = null, suppress = false;
    document.addEventListener('pointerdown', e => { const c = e.target.closest('.swipe-content'); if (!c || e.pointerType === 'mouse' || ui.batch) return; sw = { c, x: e.clientX, y: e.clientY, dx: 0, moved: false, open: c.parentNode.classList.contains('open') }; });
    document.addEventListener('pointermove', e => { if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; if (!sw.moved && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) > 8) sw.moved = true; if (sw.moved) { const t = Math.max(0, Math.min(200, (sw.open ? 186 : 0) + dx)); sw.c.style.transform = `translateX(${t}px)`; sw.c.style.transition = 'none'; sw.dx = dx; } });
    const end = () => { if (!sw) return; const { c, moved, dx, open } = sw; sw = null; c.style.transform = ''; c.style.transition = ''; if (!moved) return; suppress = true; setTimeout(() => { suppress = false; }, 80); const willOpen = open ? dx > -60 : dx > 60; document.querySelectorAll('.swipe-row.open').forEach(r => r.classList.remove('open')); ui.swOpen = willOpen ? c.parentNode.dataset.cid : null; if (willOpen) c.parentNode.classList.add('open'); };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    document.addEventListener('click', e => { if (suppress) { e.stopPropagation(); e.preventDefault(); } }, true);
  };
})();
