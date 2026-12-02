/* CARAT 五大游戏 · 玩家端（第一阶段框架）
 * 素材：assets/games/<游戏>/<id>.webp（缺失时显示带名称的占位，替换文件即可，无需改逻辑）
 * 钱包：测试币币（C.simBal），与真实币币分开；奖品礼物进入「游戏背包（测试）」 */
(function () {
  'use strict';
  const C = window.CaratStore, A = window.CaratArt, I = window.CaratI18n, App = window.App;
  const { esc, user, meU, num, rid, ava, L, T, icon, toast, modal, closeAll, guard, once, gift } = Object.assign({}, App);
  const S = () => C.S; const act = App.actions; const ui = App.ui;
  const GAMES = [['dww', '童话奇遇记', 'Fairy Tale Adventure', '#C79BE8'], ['yyj', '星月奇遇', 'Star & Moon Journey', '#7C8CF0'], ['carrot', '克兔挖萝卜', 'Carrot Adventure', '#7CC95B'], ['treasure', '夺宝乐园', 'Treasure Hunt', '#4FB8A8'], ['slot', '克拉欢乐机', 'Carat Fun', '#F2B24C']];
  const gname = k => { const g = GAMES.find(x => x[0] === k); return g ? L(g[1], g[2]) : k; };
  const ph = (src, label, color, cls = '') => `<span class="gph ${cls}" style="--c:${color || '#C9A24B'}"><b>${esc(label)}</b>${src ? `<img src="${src}" alt="" onerror="this.remove()">` : ''}</span>`;
  const GICON = { dww: ['assets/games/dww/fairy.webp', 'assets/games/dww/mermaid.webp'], yyj: ['assets/games/yyj/gifts/fusion/F06/subject.png', 'assets/games/yyj/gifts/fusion/F02/subject.png'], carrot: ['assets/games/carrot/characters/rabbit_happy.png', 'assets/games/carrot/props/icon_gold_carrot.png'], treasure: ['assets/games/treasure/ui/logo.png', 'assets/games/treasure/ui/gem.png'], slot: ['assets/stickers/cara_happy.png', 'assets/stickers/ketu_happy.webp'] };
  const gIcon = (k, cls = '') => { const g = GICON[k]; return g ? '<span class="gic gic-' + k + ' ' + cls + '"><img class="m" src="' + g[0] + '" alt="" loading="lazy"><img class="a" src="' + g[1] + '" alt="" loading="lazy" onerror="this.remove()"></span>' : ''; };
  const coin = v => `<span class="gcoin">${icon('diamond')}${num(v)}</span>`;
  const testTag = () => ''; // 玩家端不显示「测试」字样
  let timer = 0;

  /* ---------- 游戏大厅（房间内游戏入口，不离开房间） ---------- */
  act.openGames = () => {
    C.ensureGames();
    const a = C.adminAcct(App.me); const sup = !!(a && a.status === 'active'); const isOpen = k => C.gameLive(k); // 管理员看得到全部游戏（未开放的进入测试模式）
    const open = GAMES.filter(x => isOpen(x[0]) || sup);
    modal({ id: 'games', sheet: true, cls: 'wide', title: L('游戏', 'Games'), body: open.length ? `<div class="ghub">${open.map(([k, zh, en, c]) => `<button class="ghub-card" data-a="openGame" data-k="${k}" style="--c:${c}">${gIcon(k)}<b>${L(zh, en)}</b>${isOpen(k) ? '' : `<span class="gtest">${gStatusName(k)}</span>`}</button>`).join('')}</div>
      ` : `<div class="empty">${A.emblem(90, 'sleep')}<div>${L('游戏即将开放，敬请期待', 'Games are coming soon')}</div></div>` });
  };
  act.openGame = el => { const k = el.dataset.k; ui.game = { k, tab: k === 'yyj' ? 'star' : null, chip: null, sel: null, mats: {}, target: null, last: null }; closeAll();
    modal({ id: 'gameM', cls: 'game-modal g-' + k, title: '', body: '<div id="gameBody"></div>', onClose: () => { clearInterval(timer); ui.game = null; } });
    renderGame(); clearInterval(timer); if (k === 'dww' || k === 'carrot' || k === 'treasure' || k === 'yyj') timer = setInterval(tickGame, 500); };
  const gStatusName = () => L('未开放', 'Not open'); // 只有管理员看得到未开放的游戏
  const gLive = k => C.gameLive(k); const rawBal = k => gLive(k) ? ((user(App.me) || {}).coins || 0) : C.simBal(App.me); const gBal = k => Math.max(0, rawBal(k) - held('coins', rawBal(k)));
  // 按下去就先扣：hold 记录扣了多少和当时的真实值；真实值一改变（服务器结果同步回来）就不再额外扣，失败则还原
  function held(f, raw) { const h = ui.game && ui.game.hold; if (!h || !h[f]) return 0; if (Date.now() > h.until || h.base[f] !== raw) return 0; return h[f]; } // 开放用真币币，未开放（测试）用测试币币
  function head(k) { return `<div class="g-head">${ph('assets/games/' + k + '/logo.webp', gname(k), GAMES.find(x => x[0] === k)[3], 'logo sm')}<b class="grow">${gname(k)} ${gLive(k) ? '' : testTag()}</b><span class="g-bal">${icon('diamond')}<b>${num(gBal(k))}</b></span>
    <button class="icon-btn" data-a="gRules" title="${L('规则', 'Rules')}">${icon('info')}</button><button class="icon-btn" data-a="gRecords" title="${L('记录', 'Records')}">${icon('list')}</button><button class="icon-btn" data-a="closeModal">${icon('x')}</button></div>`; }
  function renderGame() { const b = document.getElementById('gameBody'); if (!b || !ui.game) return; const k = ui.game.k; b.innerHTML = k === 'dww' || k === 'carrot' || k === 'treasure' || k === 'yyj' ? VIEW[k]() : head(k) + `<div class="g-main">${VIEW[k]()}</div>`; }
  App.renderGame = renderGame;
  const run = fn => { const r = once(fn); if (r && !r.duplicate) renderGame(); return r; };
  const VIEW = {};

  /* ---------- 01 童话奇遇记 ---------- */
  let lastRound = null, lastPhase = null, lastKey = null;
  function tickGame() {
    if (!document.getElementById('gameBody') || !ui.game) return clearInterval(timer);
    const k = ui.game.k;
    if (k === 'yyj') { const v = yInvRaw(); const sig = (v.star || 0) + '|' + (v.moon || 0) + '|' + rawBal('yyj'); if (sig !== ui.game.yySig) { const first = ui.game.yySig == null; ui.game.yySig = sig; if (!first && !ui.game.busy) renderGame(); } return; } // 资料同步回来（星星 / 月亮 / 币币变了）就刷新画面
    if (k === 'treasure') { const G = C.ensureGames(); const sig = G.treasure.rounds.length + '|' + G.treasure.items.map(it => { const r = C.trRound(it, false); return r ? r.filled + ':' + trMine(r) : 0; }).join(',') + '|' + (G.treasure.gems[App.me] || 0); if (sig !== ui.game.trSig) { const first = ui.game.trSig == null; ui.game.trSig = sig; if (!first) renderGame(); } return; } // 别人投入 / 开奖：进度自动更新
    if (k === 'dww') {
      const rd = C.dwwRound(); const G = C.ensureGames(); const CL = window.CaratCloud; const live = !!(CL && CL.live);
      if (live) { // 线上：快速通道
        const fast = ui.game.dl; const needNow = !fast || fast.rd.no !== rd.no || fast.rd.phase !== rd.phase || (rd.phase === 'draw' && !fast.settled);
        dwwRefresh(needNow && Date.now() - dlAt > 600);
        dwwRefresh(false);
        const key = rd.no + rd.phase;
        if (key !== lastKey) { lastKey = key; lastRound = rd.no; lastPhase = rd.phase; ui.game.pend = {}; renderGame(); }
        else { const el = document.getElementById('dwwCd'); if (el) el.textContent = Math.max(0, Math.ceil(((rd.phase === 'bet' ? rd.betEndsAt : rd.phase === 'lock' ? rd.revealAt : rd.endsAt) - C.now()) / 1000)); }
        return;
      }
      const hasRes = !!G.dww.results[rd.no], hasBets = !!(G.dww.bets[rd.no] || []).length, settled = !!G.dww.settled[rd.no];
      if (CL && CL.live && rd.phase !== 'bet' && (!hasRes || (hasBets && !settled))) CL.pull(); // 结算中：把结果和大家的输赢先拿到手
      const podOn = false; const prevSet = !!G.dww.settled[rd.no - 1];
      const key = rd.no + rd.phase + hasRes + settled + podOn + prevSet;
      if (key !== lastKey) { const first = rd.no !== lastRound || rd.phase !== lastPhase; lastKey = key; lastRound = rd.no; lastPhase = rd.phase; if (first) C.tx(() => C.dwwSync()); renderGame(); }
      else { const el = document.getElementById('dwwCd'); if (el) el.textContent = Math.max(0, Math.ceil(((rd.phase === 'bet' ? rd.betEndsAt : rd.phase === 'lock' ? rd.revealAt : rd.endsAt) - C.now()) / 1000)); }
    }
    else { if (k === 'carrot') { const on = C.goldenState().on; if (ui.game.goldOn !== on) { ui.game.goldOn = on; return renderGame(); } } const el = document.querySelector('[data-cd]'); if (el) { const t = +el.dataset.cd; el.textContent = k === 'carrot' ? hms(t - C.now()) : fmtLeft(t - C.now()); } }
  }
  const fmtLeft = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return d ? `${d}${L('天', 'd')} ${h}${L('时', 'h')}` : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`; };
  const dwwImg = id => 'assets/games/dww/' + id + '.webp';
  VIEW.dww = () => { // 全屏贴合每台设备；选面额 → 点人物直接下注（点几次下几次）
    const G = C.ensureGames(), c = G.cfg.dww; const rd = C.dwwRound();
    const chip = c.chips.includes(ui.game.chip) ? ui.game.chip : c.chips[0];
    const fast = dwwFast(); const pend = ui.game.pend || {}; const pendSum = Object.values(pend).reduce((s, v) => s + v, 0);
    const mine = fast ? [] : (G.dww.bets[rd.no] || []).filter(b => b.uid === App.me); const myOn = id => fast ? ((fast.rd.no === rd.no ? fast.mine[id] || 0 : 0) + (pend[id] || 0)) : mine.filter(b => b.charId === id).reduce((s, b) => s + b.amount, 0);
    const res = rd.phase === 'draw' ? (fast ? (fast.rd.no === rd.no ? fast.res : null) : (G.dww.results[rd.no] || null)) : null; const win = id => !!(res && res.win.includes(id));
    const left = Math.max(0, Math.ceil(((rd.phase === 'bet' ? rd.betEndsAt : rd.phase === 'lock' ? rd.revealAt : rd.endsAt) - C.now()) / 1000));
    const sp = { forest: L('森林奇遇', 'Forest Wonder'), dream: L('梦幻奇遇', 'Dream Wonder'), all: L('童话盛典', 'Fairy Tale Gala') };
    const recent = fast ? fast.recent : Object.keys(G.dww.results).map(Number).filter(n => n < rd.no || (n === rd.no && rd.phase === 'draw')).sort((a, b) => b - a).slice(0, 10).map(n => G.dww.results[n]);
    const total = fast ? C.DWW_CHARS.reduce((s, ch) => s + myOn(ch.id), 0) : mine.reduce((s, b) => s + b.amount, 0);
    const card = ch => `<button class="dw-card s-${ch.series} ${win(ch.id) ? 'win' : ''}" data-a="dwwPick" data-id="${ch.id}" ${rd.phase !== 'bet' ? 'aria-disabled="true"' : ''}>
        <span class="dw-pic"><img src="${dwwImg(ch.id)}" alt="" draggable="false"></span><span class="dw-nm">${esc(T(ch.name))}</span><b class="dw-mx">${ch.mult}×</b>
        <span class="dw-amt ${myOn(ch.id) ? 'on' : ''}">${icon('diamond')}<i>${myOn(ch.id) ? num(myOn(ch.id)) : '-'}</i></span></button>`;
    // 结算画面：开奖开始约 3 秒后出现，延续到下一轮开头约 4 秒
    const podNo = rd.phase === 'draw' ? rd.no : null;
    const podStart = rd.revealAt; const podRes = podNo != null ? (fast ? (fast.rd.no === podNo ? fast.res : null) : G.dww.results[podNo]) : null;
    const podDelay = Math.max(0, podStart + 2000 - C.now()); const podStill = C.now() > podStart + 2700;
    const settled = podNo != null && (fast ? fast.rd.no === podNo && fast.settled : !!G.dww.settled[podNo]); const recs = settled && !fast ? G.records.filter(r => r.game === 'dww' && r.round === podNo) : [];
    const top = fast ? (settled ? fast.top : []) : recs.filter(r => r.reward > 0).sort((a, b) => b.reward - a.reward).slice(0, 3); const payout = fast ? (settled ? fast.payout : 0) : recs.reduce((s, r) => s + (r.reward || 0), 0);
    const myRec = fast ? (settled ? fast.myRec : null) : recs.find(r => r.uid === App.me); const showPod = podNo != null && podRes && (settled || (!fast && !(G.dww.bets[podNo] || []).length)) && ui.game.podClosed !== podNo;
    const slot = (r, n) => r ? `<div class="dp-slot r${n}"><span class="dp-rank">${n}</span>${ava(r.uid, n === 1 ? 54 : 44, { link: false, frame: false })}<b>${esc((user(r.uid) || {}).nickname || '')}</b><i>+${num(r.reward)}</i><span class="dp-base"></span></div>`
      : `<div class="dp-slot r${n} empty"><span class="dp-rank">${n}</span><span class="dp-none">?</span><b>${L('虚位以待', 'Open spot')}</b><i>&nbsp;</i><span class="dp-base"></span></div>`;
    const pod = showPod ? `<div class="dw-pod ${podStill ? 'still' : ''}" data-a="dwwPodClose" data-no="${podNo}" style="--dl:${podDelay}ms"><div class="dw-pod-card">
        <b class="dp-title">${L('第 ' + num(podNo) + ' 轮 · 开奖', 'Round ' + num(podNo) + ' result')}</b>
        <div class="dp-win">${podRes.type !== 'single' ? `<em>${sp[podRes.type]}</em>` : ''}${podRes.win.slice(0, 8).map(id => `<img src="${dwwImg(id)}" alt="">`).join('')}</div>
        <div class="dp-podium">${slot(top[1], 2)}${slot(top[0], 1)}${slot(top[2], 3)}</div>
        <div class="dp-sum"><span>${L('本轮总派奖', 'Total paid')}<b>${icon('diamond')}${num(payout)}</b></span><span>${L('我的收益', 'My result')}<b class="${myRec ? (myRec.reward - myRec.cost >= 0 ? 'up' : 'down') : ''}">${myRec ? (myRec.reward ? '+' + num(myRec.reward) : L('未中奖', 'No win')) : L('本轮未下注', 'No bet')}</b></span></div>
        <span class="tiny dp-tip">${L('点一下关闭', 'Tap to close')}</span></div></div>` : '';
    return `<div class="dw ${rd.phase}">${pod}
      <div class="dw-top"><button class="dw-ic" data-a="dwwBoard" title="${L('今日榜', 'Today')}">${icon('crown')}</button>
        <div class="dw-title"><b>${L('童话奇遇记', 'Fairy Tale Adventure')}</b><span>Fairy Tale Adventure</span></div>
        <div class="dw-tr"><button class="dw-ic" data-a="gRules" title="${L('规则', 'Rules')}">${icon('info')}</button><button class="dw-ic" data-a="closeModal">${icon('x')}</button></div></div>
      <div class="dw-stat"><span class="dw-bal">${icon('diamond')}<b>${num(fast ? Math.max(0, fast.avail - pendSum) : gBal('dww'))}</b>${gLive('dww') ? `<button data-a="dwwTopup" title="${L('充值', 'Top up')}">+</button>` : testTag()}</span>
        <div class="dw-cd ${rd.phase}"><b id="dwwCd">${left}</b><i>${rd.phase === 'bet' ? 'S' : rd.phase === 'lock' ? L('结算', 'LOCK') : L('开奖', 'DRAW')}</i></div>
        <span></span></div>
      <div class="dw-msg">${rd.phase === 'lock' ? `<b class="dw-lock">${L('停止下注 · 结算中…', 'Bets closed · settling…')}</b>` : rd.phase === 'draw' ? (res ? `<b class="dw-hit">${res.type !== 'single' ? sp[res.type] + '！' : esc(T(C.DWW_CHARS.find(x => x.id === res.win[0]).name))}</b>` : `<b>${L('开奖中…', 'Drawing…')}</b>`) : total ? `${L('本轮已下注', 'Bet this round')} <b>${num(total)}</b>` : L('选好面额，点人物就下注', 'Pick an amount, tap a character to bet')}</div>
      <div class="dw-grid">${C.DWW_CHARS.map(card).join('')}</div>
      <div class="dw-chips">${c.chips.map(v => `<button class="${chip === v ? 'on' : ''}" data-a="gChip" data-v="${v}">${icon('diamond')}${num(v)}</button>`).join('')}</div>
      <div class="dw-foot"><div class="dw-recent" data-a="dwwHist" role="button" title="${L('查看开奖记录', 'Draw history')}"><span>${L('最近', 'Recent')}</span>${recent.length ? recent.map(r => r.type === 'single' ? `<img src="${dwwImg(r.win[0])}" alt="">` : `<em class="k-${r.type}">${sp[r.type]}</em>`).join('') : `<i class="tiny muted">${L('还没有结果', 'No results yet')}</i>`}<b class="dw-more">${L('记录', 'History')} ›</b></div>
        <button class="dw-rec" data-a="gRecords">${icon('list')}${L('我的记录', 'My records')}</button></div>
    </div>`;
  };
  /* 开奖记录：最近 100 轮（每轮结果 + 每个人物出现次数） */
  act.dwwHist = () => { const G = C.S.games; const rd = C.dwwRound(); const c = G.cfg.dww; const sp = { forest: L('森林奇遇', 'Forest Wonder'), dream: L('梦幻奇遇', 'Dream Wonder'), all: L('童话盛典', 'Fairy Tale Gala') };
    const nos = Object.keys(G.dww.results || {}).map(Number).filter(n => n < rd.no || (n === rd.no && rd.phase === 'draw')).sort((a, b) => b - a).slice(0, 100);
    const cnt = {}; let spc = 0; nos.forEach(n => { const x = G.dww.results[n]; if (x.type === 'single') cnt[x.win[0]] = (cnt[x.win[0]] || 0) + 1; else spc++; });
    const ago = n => { const m = Math.round((rd.no - n) * (c.roundSec || 41) / 60); return m < 1 ? L('刚刚', 'just now') : m < 60 ? L(m + ' 分钟前', m + ' min ago') : L(Math.floor(m / 60) + ' 小时前', Math.floor(m / 60) + ' h ago'); };
    const chOf = id => C.DWW_CHARS.find(x => x.id === id);
    const stats = '<div class="dwh-stats">' + C.DWW_CHARS.map(ch => '<span><img src="' + dwwImg(ch.id) + '" alt=""><b>' + (cnt[ch.id] || 0) + '</b></span>').join('') + '<span class="sp"><em>★</em><b>' + spc + '</b></span></div>';
    const rows = nos.map(n => { const x = G.dww.results[n]; const res = x.type === 'single' ? '<img src="' + dwwImg(x.win[0]) + '" alt=""><b>' + esc(T(chOf(x.win[0]).name)) + '</b> <i>' + chOf(x.win[0]).mult + '×</i>' : '<em class="k-' + x.type + '">' + sp[x.type] + '</em> <span class="tiny">' + x.win.length + ' ' + L('个人物同时中奖', 'characters win') + '</span>';
      return '<div class="dwh-row"><span class="dwh-no">#' + n + '</span><span class="dwh-ago tiny muted">' + ago(n) + '</span><span class="dwh-res">' + res + '</span></div>'; }).join('');
    modal({ id: 'dwwHist', cls: 'wide', title: L('开奖记录 · 最近 100 轮', 'Draw history · last 100 rounds'), body: nos.length ? '<p class="tiny muted mb8">' + L('这 100 轮里每个人物开出的次数（★ = 特殊奇遇）', 'How often each character came up (★ = special)') + '</p>' + stats + '<div class="dwh-list">' + rows + '</div>' : '<div class="empty small muted">' + L('还没有开奖记录', 'No draws yet') + '</div>' }); };
  act.dwwPick = el => { // 点一次 = 用当前面额下注一次
    const c = C.gameCfg().dww; const chip = c.chips.includes(ui.game.chip) ? ui.game.chip : c.chips[0];
    const rd0 = C.dwwRound(); if (rd0.phase !== 'bet') return toast(rd0.phase === 'lock' ? L('结算中，请等下一轮', 'Settling — wait for next round') : L('开奖中，请等下一轮', 'Drawing — wait for next round'));
    if (rd0.betEndsAt - C.now() < 1000) return toast(L('即将开奖，请等下一轮', 'About to draw — wait for next round'));
    const CL = window.CaratCloud; const fast = dwwFast();
    if (CL && CL.live && fast) { // 快速通道：画面马上加上，服务器确认后以服务器为准
      const pend = ui.game.pend = ui.game.pend || {}; const ps = Object.values(pend).reduce((s, v) => s + v, 0);
      if (fast.avail - ps < chip) return toast(I.errMsg({ code: fast.live ? 'INSUFFICIENT_COINS' : 'SIM_INSUFFICIENT' }), 'err');
      const id = el.dataset.id; pend[id] = (pend[id] || 0) + chip; renderGame(); plus(id, chip);
      CL.dwwBet(id, chip).then(info => { pend[id] -= chip; if (info && info.rd) ui.game.dl = info; renderGame(); })
        .catch(e => { pend[id] -= chip; toast(I.errMsg(e), 'err'); renderGame(); });
      return;
    }
    if (CL && CL.live) { dwwRefresh(true); return toast(L('正在载入，请稍等一下再下注', 'Loading — try again in a moment')); }
    const r = guard(() => C.dwwBet(App.me, el.dataset.id, chip, rid())); if (r) renderGame(); // 不用防连点：点几次下几次
    if (r) plus(el.dataset.id, chip);
  };
  act.dwwPodClose = el => { ui.game.podClosed = +el.dataset.no; renderGame(); };
  function plus(id, chip) { const card = document.querySelector('.dw-card[data-id="' + id + '"]'); if (card) { const f = document.createElement('i'); f.className = 'dw-plus'; f.textContent = '+' + num(chip); card.appendChild(f); setTimeout(() => f.remove(), 700); } }
  // 线上：童话奇遇记的资料来自快速通道（很小），每 1.5 秒更新；阶段切换时马上更新
  function dwwFast() { const CL = window.CaratCloud; return CL && CL.live && ui.game && ui.game.dl ? ui.game.dl : null; }
  let dlBusy = false, dlAt = 0, dlKey = '';
  function dwwRefresh(force) {
    const CL = window.CaratCloud; if (!CL || !CL.live || !CL.dwwInfo || dlBusy || !ui.game || ui.game.k !== 'dww') return;
    if (!force && Date.now() - dlAt < 1500) return; dlBusy = true; dlAt = Date.now();
    CL.dwwInfo().then(info => { if (!ui.game || !info || !info.rd) return; const k = JSON.stringify(info, (kk, v) => kk === 't' ? undefined : v); ui.game.dl = info; if (k !== dlKey) { dlKey = k; renderGame(); } }).catch(() => {}).finally(() => { dlBusy = false; });
  }
  act.dwwTopup = () => { closeAll(); App.go('wallet'); };
  act.gChip = el => { ui.game.chip = +el.dataset.v; renderGame(); };
  act.dwwBet = el => { const c = C.gameCfg().dww; run(() => C.dwwBet(App.me, el.dataset.id, ui.game.chip || c.chips[0], rid())); };
  act.dwwBoard = () => { const b = C.dwwBoardDay(); modal({ id: 'gSub', title: L('今日排行榜 Top 20', 'Today Top 20'), body: `<div class="list">${b.map((r, i) => `<div class="li"><span class="rank-n">${i + 1}</span>${ava(r.uid, 32, { link: false })}<b class="grow small">${esc(user(r.uid).nickname)}</b>${coin(r.reward)}</div>`).join('') || `<div class="empty small muted">${L('今天还没有人上榜', 'No one yet today')}</div>`}</div><p class="tiny muted">${L('每日 00:00（马来西亚时间）重置，不发放排行奖励', 'Resets daily 00:00 MYT · no ranking rewards')}</p>` }); };

  /* ---------- 02 星月奇遇 ---------- */
  /* ===================== 星月奇遇 Star & Moon Adventure ===================== */
  const yImg = (id, cls) => { const g = gift(id); return g && g.art && g.art.startsWith('asset:') ? '<img class="' + (cls || 'yy-ic') + '" src="' + g.art.slice(6) + '" alt="" loading="lazy">' : A.giftArt(g ? g.art : '', 44); };
  const yInvRaw = () => (C.ensureGames().yyj.inv[App.me] || { star: 0, moon: 0 }); const yInv = () => { const v = yInvRaw(); return { star: Math.max(0, (v.star || 0) - held('star', v.star || 0)), moon: Math.max(0, (v.moon || 0) - held('moon', v.moon || 0)) }; };
  const gemsRaw = () => C.ensureGames().treasure.gems[App.me] || 0; const gemsNow = () => Math.max(0, gemsRaw() - held('gems', gemsRaw()));
  const yName = k => k === 'star' ? L('星星', 'Stars') : L('月亮', 'Moons');
  const yIcon = k => k === 'star' ? '⭐' : '🌙';
  const YBG = { star: YA2('star/S12'), moon: YA2('moon/M12'), fusion: YA2('fusion/F06') };
  function YA2(p) { return 'assets/games/yyj/gifts/' + p + '/background.webp'; }
  VIEW.yyj = () => {
    const G = C.ensureGames(), c = G.cfg.yyj; if (!['star', 'moon', 'fusion'].includes(ui.game.tab)) ui.game.tab = 'star'; const t = ui.game.tab;
    const head = '<div class="yy2-bg" style="background-image:url(\'' + YBG[t] + '\')"></div><div class="yy2-veil"></div>' +
      '<div class="yy2-top"><span class="yy2-coin">' + icon('diamond') + '<b>' + num(gBal('yyj')) + '</b>' + (gLive('yyj') ? '<button data-a="dwwTopup" title="' + L('充值', 'Top up') + '">+</button>' : testTag()) + '</span>' +
      '<div class="yy2-logo"><b>' + L('星月奇遇', 'Star & Moon') + '<i>☾</i></b><span>' + (I.lang === 'en' ? 'Adventure' : 'Star & Moon Adventure') + '</span></div>' +
      '<div class="yy2-tr"><button class="yy2-rb" data-a="gRules" title="' + L('规则', 'Rules') + '">?</button><button class="yy2-rb" data-a="closeModal">' + icon('x') + '</button></div></div>' +
      '<div class="yy2-tabs">' + [['star', '⭐', '星星奇遇', 'Star'], ['moon', '🌙', '月亮奇遇', 'Moon'], ['fusion', '💫', '星月合成', 'Fusion']].map(([k, e, zh, en]) => '<button class="' + (t === k ? 'on' : '') + '" data-a="yyTab" data-k="' + k + '"><i>' + e + '</i>' + L(zh, en) + '</button>').join('') + '</div>';
    const icons = '<div class="yy2-icons"><button data-a="yyLucky"><span>🎁</span>' + L('幸运记录', 'Lucky') + '</button><button data-a="yyBag"><span>🎒</span>' + L('我的背包', 'Backpack') + '</button><button data-a="yyRec" data-k="' + (t === 'fusion' ? 'fusion' : 'play') + '"><span>📋</span>' + L('我的记录', 'Records') + '</button></div>';
    return '<div class="yy yy2 t-' + t + '">' + head + (t === 'fusion' ? '<div class="yy2-fu">' + yFusion() + icons + '</div>' : yPlay(t, icons)) + '</div>';
  };
  function yPlay(t, icons) {
    const G = C.ensureGames(), c = G.cfg.yyj, inv = yInv(); const pool = t === 'star' ? c.starPool : c.moonPool; const tot = pool.reduce((a, p) => a + p[1], 0);
    const cnt = c.qtys.includes(ui.game.cnt) ? ui.game.cnt : c.qtys[0]; const price = t === 'star' ? c.starPrice : c.moonPrice; const big = pool.filter(([id]) => gift(id).price >= 5000).map(([id]) => id).reverse();
    return '<div class="yy2-main"><div class="yy2-left">' +
      '<div class="yy2-stage">' + big.map((id, i) => '<div class="yy2-hero h' + i + '">' + yImg(id, 'yy2-hero-img') + '<span>' + esc(T(gift(id).name)) + ' · ' + num(gift(id).price) + '</span></div>').join('') +
        '<span class="yy2-have">' + yIcon(t) + ' ' + L('我的' + (t === 'star' ? '星星' : '月亮'), 'My ' + yName(t)) + ' <b>' + num(inv[t]) + '</b></span></div>' +
      '<div class="yy2-ctrl"><div class="yy2-cnt-t">' + L('选择开启次数', 'How many') + '</div><div class="yy2-cnt">' + c.qtys.map(q => '<button class="' + (q === cnt ? 'on' : '') + '" data-a="yyCnt" data-n="' + q + '">' + L(q + ' 次', '×' + q) + '</button>').join('') + '</div>' +
        '<div class="yy2-acts"><button class="yy2-buy" data-a="yyBuyN"><b>' + L('购买' + (t === 'star' ? '星星' : '月亮'), 'Buy ' + yName(t)) + '</b><span>' + icon('diamond') + num(price) + L(' / 个 · 自选数量', ' each · any amount') + '</span></button>' +
        '<button class="yy2-go" data-a="yyUse" data-n="' + cnt + '"><b>' + L('开启奇遇', 'Start') + '</b><span>' + L('消耗 ', 'uses ') + yIcon(t) + '×' + cnt + '</span></button></div></div></div>' +
      '<div class="yy2-right"><div class="yy2-pool-t">' + L('奇遇礼物奖池（共 ' + pool.length + ' 款）', 'Prize pool (' + pool.length + ')') + '</div><div class="yy2-pool">' +
        pool.map(([id, w]) => '<div class="yy2-pc ' + (gift(id).price >= 5000 ? 'big' : '') + '" title="' + esc(T(gift(id).name)) + ' · ' + (w / tot * 100).toFixed(3) + '%">' + yImg(id, 'yy2-pc-img') + '<b>' + esc(T(gift(id).name)) + '</b><i>' + icon('diamond') + num(gift(id).price) + '</i></div>').join('') + '</div>' + icons + '</div></div>';
  }
  act.yyCnt = el => { ui.game.cnt = +el.dataset.n; renderGame(); };
  act.yyBag = () => App.openBackpack && App.openBackpack('all');
  act.yyBuyN = () => { if (ui.game.tab === 'fusion') return; ui.game.buyN = ui.game.cnt || 10; act.yyBuyOpen(); }; // 打开购买窗口，自选数量
  function yFusion() {
    const c = C.gameCfg().yyj.synth; const tg = ui.game.target; const mats = ui.game.mats || (ui.game.mats = {}); const list = C.yyjMaterials(App.me).sort((a, b) => b.price - a.price);
    const pr = tg ? C.yyjProb(tg, mats) : { value: 0, p: 0 }; const cnt = Object.values(mats).reduce((a, b) => a + b, 0);
    return '<div class="yy-fu"><div class="yy-fu-l"><div class="yy-sub">' + L('① 选择目标礼物', '① Choose a target') + '</div><div class="yy-targets">' + c.targets.map(id => '<button class="yy-tg ' + (tg === id ? 'on' : '') + '" data-a="yyTarget" data-id="' + id + '">' + yImg(id, 'yy-tg-img') + '<b>' + esc(T(gift(id).name)) + '</b><span>' + icon('diamond') + num(gift(id).price) + '</span></button>').join('') + '</div></div>' +
      '<div class="yy-fu-r"><div class="yy-sub">' + L('② 选择材料（星星 / 月亮奇遇及星月合成获得的礼物）', '② Materials (Star / Moon / Fusion prizes)') + '</div>' +
      (tg ? '<div class="yy-picked">' + Object.keys(mats).map(k => { const m = list.find(x => x.key === k); if (!m) return ''; return '<button class="yy-pk" data-a="yyPick" data-k="' + k + '">' + yImg(m.giftId) + '<i>×' + num(mats[k]) + '</i><b>' + esc(T(gift(m.giftId).name)) + '</b></button>'; }).join('') +
        '<button class="yy-pk add" data-a="yyPick" ' + (list.length ? '' : 'disabled') + '><em>＋</em><b>' + (list.length ? L('从背包选择', 'From backpack') : L('背包没有材料', 'No materials')) + '</b></button></div>' + (list.length ? '' : '<div class="tiny muted">' + L('先去星星 / 月亮奇遇获得礼物', 'Play Star / Moon first') + '</div>') : '<div class="empty small muted">' + L('先选择想要合成的目标礼物', 'Pick a target first') + '</div>') + '</div></div>' +
      '<div class="yy-bar"><span>' + L('已选', 'Selected') + ' <b>' + num(cnt) + '</b></span><span>' + L('材料总值', 'Materials') + ' <b>' + num(pr.value) + '</b></span><span>' + L('目标价值', 'Target') + ' <b>' + (tg ? num(gift(tg).price) : '—') + '</b></span><span>' + L('成功概率', 'Chance') + ' <b class="yy-p">' + (pr.p * 100).toFixed(2) + '%</b></span>' +
      '<button class="yy-fuse" data-a="yyFuse" ' + (tg && pr.value ? '' : 'disabled') + '>' + L('开始合成', 'Fuse') + '</button></div>';
  }
  act.yyTab = el => { ui.game.tab = el.dataset.k; renderGame(); }; // 切换页面：已选的目标与材料保留
  act.yyTarget = el => { ui.game.target = el.dataset.id; renderGame(); };
  act.yyMat = el => { const m = ui.game.mats || (ui.game.mats = {}); const mat = C.yyjMaterials(App.me).find(x => x.key === el.dataset.k); const v = Math.max(0, Math.min(mat ? mat.qty : 0, (m[el.dataset.k] || 0) + (+el.dataset.d))); if (v) m[el.dataset.k] = v; else delete m[el.dataset.k]; renderGame(); };
  // 从背包选材料：只列出可以拿来合成的礼物；点礼物 → 调数量 → 确定
  act.yyPick = el => { const tg = ui.game.target; if (!tg) return; const mats = ui.game.mats || (ui.game.mats = {}); const list = C.yyjMaterials(App.me).sort((a, b) => b.price - a.price); if (!list.length) return;
    let sel = el.dataset.k && list.find(x => x.key === el.dataset.k) ? el.dataset.k : (list.find(x => !mats[x.key]) || list[0]).key; let n = mats[sel] || 1;
    const src = m => (String(m.source).endsWith('yyj_star') ? '⭐' : String(m.source).endsWith('yyj_moon') ? '🌙' : '💫') + (String(m.source).startsWith('test_') ? L('测试', 'test') : '');
    const ov = modal({ id: 'yyPickM', cls: 'yy-modal yy-pickm', title: L('选择合成材料 & 数量', 'Choose materials'), body: '<div class="yy-pgrid">' + list.map(m => '<button class="yy-pg" data-k="' + m.key + '">' + yImg(m.giftId) + '<i>' + num(m.qty) + '</i><b>' + esc(T(gift(m.giftId).name)) + '</b><span>' + num(m.price) + ' ' + src(m) + '</span>' + (mats[m.key] ? '<u>' + L('已选', 'In') + ' ' + num(mats[m.key]) + '</u>' : '') + '</button>').join('') + '</div>',
      foot: '<div class="yy-pfoot"><span class="yy-pnow"></span><div class="yy-pqty"><button data-d="-1">−</button><input type="number" inputmode="numeric" min="0"><button data-d="1">＋</button><button class="all" data-d="max">' + L('全部', 'All') + '</button></div><button class="btn yy-pok">' + L('确定', 'OK') + '</button></div>' });
    const inp = ov.querySelector('.yy-pqty input'); const cur = () => list.find(x => x.key === sel);
    const draw = () => { const m = cur(); n = Math.max(0, Math.min(m.qty, n | 0)); inp.value = n; ov.querySelectorAll('.yy-pg').forEach(b => b.classList.toggle('on', b.dataset.k === sel));
      const t = Object.assign({}, mats); if (n) t[sel] = n; else delete t[sel]; const pr = C.yyjProb(tg, t); ov.querySelector('.yy-pnow').innerHTML = esc(T(gift(m.giftId).name)) + ' · ' + L('库存', 'Have') + ' ' + num(m.qty) + ' · ' + L('成功概率', 'Chance') + ' <b>' + (pr.p * 100).toFixed(2) + '%</b>'; };
    ov.querySelectorAll('.yy-pg').forEach(b => b.addEventListener('click', () => { sel = b.dataset.k; n = mats[sel] || 1; draw(); }));
    ov.querySelectorAll('.yy-pqty button').forEach(b => b.addEventListener('click', () => { n = b.dataset.d === 'max' ? cur().qty : n + (+b.dataset.d); draw(); }));
    inp.addEventListener('input', () => { n = +inp.value || 0; draw(); });
    ov.querySelector('.yy-pok').addEventListener('click', () => { draw(); if (n) mats[sel] = n; else delete mats[sel]; ov._close(); renderGame(); });
    draw(); };
  function showHeld() { const k = ui.game.k; const b = gBal(k); document.querySelectorAll('.g-bal b, .yy2-coin b, .ca-pill b').forEach(e => { e.textContent = num(b); }); if (k === 'yyj' || k === 'treasure') renderGame(); }
  // 购买道具
  act.yyBuyOpen = () => { const k = ui.game.tab; const c = C.gameCfg().yyj; const price = k === 'star' ? c.starPrice : c.moonPrice; const bal = gBal('yyj'); const maxN = Math.max(0, Math.min(9999, Math.floor(bal / price)));
    let n = Math.min(Math.max(1, ui.game.buyN || 10), Math.max(1, maxN)); const quick = [1, 10, 30, 50, 100];
    const ov = modal({ id: 'gSub', cls: 'yy-modal yy-buym', title: L('购买', 'Buy') + yName(k), body: '<p class="small center" style="margin-top:0">' + yIcon(k) + ' ' + L('1 个 = ', '1 = ') + num(price) + L(' 币币 · 永久保存，不会清零', ' coins · kept forever') + '</p>' +
      '<div class="yy-bq">' + quick.map(q => '<button data-q="' + q + '" ' + (q > maxN ? 'disabled' : '') + '>×' + q + '</button>').join('') + '<button data-q="' + maxN + '" class="max" ' + (maxN ? '' : 'disabled') + '>' + L('最多', 'Max') + '</button></div>' +
      '<div class="yy-pqty"><button data-d="-10">−10</button><button data-d="-1">−</button><input type="number" inputmode="numeric" min="1" max="9999"><button data-d="1">＋</button><button data-d="10">+10</button></div>' +
      '<div class="yy-btot"></div><p class="tiny muted center">' + L('币币余额 ', 'Balance ') + num(bal) + L('（最多可买 ', ' (up to ') + num(maxN) + L(' 个）', ')') + '</p>',
      foot: '<button class="btn block yy-pok" id="yyBuyGo">' + L('确认购买', 'Buy') + '</button>' });
    const inp = ov.querySelector('.yy-pqty input'), go = ov.querySelector('#yyBuyGo');
    const draw = () => { n = Math.max(0, Math.min(9999, n | 0)); if (document.activeElement !== inp) inp.value = n || ''; /* 打字时不改输入框，可以整个删掉再输入 */ const cost = n * price; const ok = n >= 1 && cost <= bal; ov.querySelector('.yy-btot').innerHTML = yIcon(k) + ' ×' + num(n) + ' = <b>' + icon('diamond') + num(cost) + '</b>' + (ok ? '' : ' <em>' + (n < 1 ? L('请输入数量', 'Enter an amount') : L('币币不够', 'Not enough coins')) + '</em>'); go.disabled = !ok; ov.querySelectorAll('.yy-bq button').forEach(b => b.classList.toggle('on', +b.dataset.q === n)); };
    ov.querySelectorAll('.yy-bq button').forEach(b => b.addEventListener('click', () => { n = +b.dataset.q; draw(); }));
    ov.querySelectorAll('.yy-pqty button').forEach(b => b.addEventListener('click', () => { n += +b.dataset.d; draw(); }));
    inp.addEventListener('input', () => { n = +String(inp.value).replace(/D/g, '') || 0; draw(); }); inp.addEventListener('blur', () => { if (!n) n = 1; draw(); }); draw();
    go.addEventListener('click', () => { if (ui.game.buying) return; draw(); if (n * price > bal) return; ui.game.buying = true; setTimeout(() => { if (ui.game) ui.game.buying = false; }, 800); ui.game.buyN = n; const r = once(() => C.yyjBuy(App.me, k, n, rid())); if (r && !r.duplicate) { ov._close(); toast(L('已购买 ', 'Bought ') + yIcon(k) + '×' + num(n), 'ok'); renderGame(); } }); };
  // 奇遇：结果以服务器为准；高价值礼物先播揭晓（可跳过，跳过不影响奖励）
  act.yyUse = el => { const k = ui.game.tab, n = +el.dataset.n; if (yInv()[k] < n) { toast(L(yName(k) + '不够，先购买', 'Not enough ' + yName(k) + ' — buy first'), 'err'); return act.yyBuyOpen(); }
    srv('yyjUse', [App.me, k, n, rid()], r => { renderGame(); yResult(r, k); }, { [k]: n }); };
  function yResult(r, k) { const ids = Object.keys(r.gifts || {}).sort((a, b) => gift(b).price - gift(a).price); const tot = ids.reduce((a, id) => a + gift(id).price * r.gifts[id], 0); const top = ids.find(id => gift(id).price >= 5000);
    const ov = modal({ id: 'yyRes', cls: 'yy-modal', title: (k === 'star' ? '⭐ ' : '🌙 ') + L('奇遇结果 ×', 'Results ×') + num(Object.values(r.gifts || {}).reduce((a, b) => a + b, 0)), body:
      (top ? '<div class="yy-reveal" id="yyRev"><div class="yy-rev-bg" style="background-image:url(\'' + ((gift(top).anim || {}).bg || '') + '\')"></div>' + yImg(top, 'yy-rev-img') + '<b>' + esc(T(gift(top).name)) + '</b><span>' + icon('diamond') + num(gift(top).price) + '</span><button class="btn sm ghost" id="yySkip">' + L('跳过', 'Skip') + '</button></div>' : '') +
      '<div class="yy-res">' + ids.map(id => '<div class="yy-ri ' + (gift(id).price >= 5000 ? 'big' : '') + '">' + yImg(id) + '<b>' + esc(T(gift(id).name)) + '</b><span>' + num(gift(id).price) + ' ×' + r.gifts[id] + '</span></div>').join('') + '</div><div class="yy-res-sum">' + L('本次获得礼物总价值', 'Total value') + ' <b>' + icon('diamond') + num(tot) + '</b></div><p class="tiny muted center">' + L('礼物已放入游戏背包，可以送给自己或其他人（对方获得 70% 币币 + 魅力）', 'Gifts are in your game backpack — send them to anyone (they get 70% coins + charm)') + '</p>',
      foot: '<button class="btn block" data-a="closeModal">' + L('好的', 'OK') + '</button>' });
    const rv = ov.querySelector('#yyRev'); if (rv) { const end = () => rv && rv.classList.add('done'); ov.querySelector('#yySkip').addEventListener('click', end); setTimeout(end, 2600); } }
  // 合成
  act.yyFuse = () => { const tg = ui.game.target; const mats = Object.assign({}, ui.game.mats); if (!tg || !Object.keys(mats).length) return;
    srv('yyjSynth', [App.me, tg, mats, rid()], r => { ui.game.mats = {}; renderGame(); const g = gift(tg);
      modal({ id: 'yyRes', cls: 'yy-modal', title: r.success ? L('💫 合成成功', '💫 Fusion success') : L('合成失败', 'Fusion failed'), body: r.success
        ? '<div class="yy-reveal ok"><div class="yy-rev-bg" style="background-image:url(\'' + ((g.anim || {}).bg || '') + '\')"></div>' + yImg(tg, 'yy-rev-img') + '<b>' + esc(T(g.name)) + '</b><span>' + icon('diamond') + num(g.price) + '</span></div><p class="small center">' + L('礼物已放入你的游戏背包', 'The gift is in your game backpack') + '</p>'
        : '<div class="yy-fail">💔</div><p class="small center">' + L('这次没有成功，材料已消耗。当次成功概率 ', 'Not this time — materials were used. Chance was ') + (r.prob * 100).toFixed(2) + '%</p>',
        foot: '<button class="btn block" data-a="closeModal">' + L('好的', 'OK') + '</button>' }); }); };
  // 记录：我的奇遇 / 我的合成 / 购买记录 / 全服幸运
  act.yyRec = el => yRec(el.dataset.k || 'play');
  act.yyLucky = () => yRec('lucky');
  function yRec(k) { const G = C.ensureGames(); const dt = t => new Date(t).toLocaleString(I.lang === 'en' ? 'en-GB' : 'zh-CN', { hour12: false });
    const mine = G.records.filter(r => r.uid === App.me && r.game === 'yyj').slice().reverse(); let html = '';
    if (k === 'play') html = mine.filter(r => r.kind === 'use').slice(0, 300).map(r => { const kk = Object.keys(r.used || {})[0]; const ids = Object.keys(r.gifts || {}); const tot = ids.reduce((a, id) => a + gift(id).price * r.gifts[id], 0);
      return '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + dt(r.at) + '</span><span class="rc-tag">' + yIcon(kk) + ' ×' + (r.used || {})[kk] + '</span></div><div class="rc-body rc-ics">' + ids.map(id => '<span class="rc-ci">' + yImg(id, 'rc-ic') + esc(T(gift(id).name)) + ' ' + num(gift(id).price) + '×' + r.gifts[id] + '</span>').join('') + '</div><div class="rc-foot"><span>' + L('总价值', 'Total') + ' ' + num(tot) + '</span></div></div>'; }).join('');
    if (k === 'fusion') html = mine.filter(r => r.kind === 'synth').slice(0, 300).map(r => '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + dt(r.at) + '</span><span class="rc-tag ' + (r.success ? 'gold' : '') + '">' + (r.success ? L('成功', 'Success') : L('失败', 'Failed')) + '</span></div><div class="rc-body"><span class="rc-ci">' + yImg(r.target, 'rc-ic') + esc(T(gift(r.target).name)) + ' ' + num(gift(r.target).price) + '</span></div><div class="rc-body rc-ics">' + Object.keys(r.used || {}).map(key => '<span class="rc-ci">' + yImg(key.split('|')[0], 'rc-ic') + '×' + r.used[key] + '</span>').join('') + '</div><div class="rc-foot"><span>' + L('材料总值', 'Materials') + ' ' + num(r.matValue) + '</span><span>' + L('成功概率', 'Chance') + ' ' + (r.prob * 100).toFixed(2) + '%</span></div></div>').join('');
    if (k === 'buy') html = mine.filter(r => r.kind === 'buy').slice(0, 300).map(r => { const kk = Object.keys(r.used || {})[0]; return '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + dt(r.at) + '</span><span class="rc-tag">' + L('购买', 'Buy') + ' ' + yIcon(kk) + '×' + r.used[kk] + '</span></div><div class="rc-foot"><span>' + L('消耗币币', 'Coins') + ' ' + num(r.cost) + '</span>' + (r.invAfter != null ? '<span>' + L('购买后余额', 'After') + ' ' + yIcon(kk) + num(r.invAfter) + '</span>' : '') + '</div></div>'; }).join('');
    if (k === 'lucky') html = (G.yyj.lucky || []).slice().reverse().slice(0, 200).map(x => '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + dt(x.at) + '</span><span class="rc-tag gold">' + ({ star: '⭐ ' + L('星星奇遇', 'Star'), moon: '🌙 ' + L('月亮奇遇', 'Moon'), fusion: '💫 ' + L('星月合成', 'Fusion') })[x.via] + '</span></div><div class="rc-body">' + ava(x.uid, 26, { link: false }) + '<b class="small">' + esc((user(x.uid) || {}).nickname || '') + '</b><span class="rc-ci">' + yImg(x.giftId, 'rc-ic') + esc(T(gift(x.giftId).name)) + '</span></div><div class="rc-foot"><span>' + L('价值', 'Value') + ' ' + num(x.value) + '</span></div></div>').join('');
    const tabs = [['play', '我的奇遇', 'My plays'], ['fusion', '我的合成', 'My fusions'], ['buy', '购买记录', 'Purchases'], ['lucky', '全服幸运', 'Lucky board']];
    const ov = modal({ id: 'gSub', cls: 'yy-modal', title: L('星月奇遇记录', 'Star & Moon records'), body: '<div class="seg mb8 yy-rtabs">' + tabs.map(([kk, zh, en]) => '<button class="' + (kk === k ? 'on' : '') + '" data-rk="' + kk + '">' + L(zh, en) + '</button>').join('') + '</div><div class="rc-list">' + (html || '<div class="empty small muted">' + L('暂无记录', 'No records yet') + '</div>') + '</div>' + (k !== 'lucky' && window.CaratCloud && window.CaratCloud.live ? '<div class="center mt8"><button class="chip" id="yyOlder">' + icon('clock') + ' ' + L('查看更早的记录', 'Older records') + ' ›</button></div>' : '') });
    ov.querySelectorAll('[data-rk]').forEach(b => b.addEventListener('click', () => yRec(b.dataset.rk)));
    const ob = ov.querySelector('#yyOlder'); if (ob) ob.addEventListener('click', () => App.olderGame && App.olderGame('yyj', L('星月奇遇 · 更早的账单', 'Star & Moon · older bills'))); }

  // 有随机结果的游戏：线上一律等服务器开出的结果再显示（画面和余额一定对得上）
  function srv(fn, args, onOk, cost) { cost = cost || ui.game.nextCost; ui.game.nextCost = null; const CL = window.CaratCloud; if (CL && CL.live) { if (ui.game.busy) return; ui.game.busy = true;
    if (cost) { const v = yInvRaw(); ui.game.hold = Object.assign({ base: { coins: rawBal(ui.game.k), star: v.star || 0, moon: v.moon || 0, gems: gemsRaw() }, until: Date.now() + 20000 }, cost); const g = ui.game; showHeld(); var drop = () => { if (g.hold && g.hold.base) { g.hold = null; if (ui.game === g) renderGame(); } }; }
    CL.remote(fn, ...args).then(r => { ui.game.busy = false; if (cost && ui.game) ui.game.hold = null; if (ui.game && r && !r.duplicate) onOk(r); }).catch(e => { if (ui.game) ui.game.busy = false; if (cost) drop(); toast(I.errMsg(e), 'err'); }); return; } const r = once(() => C[fn](...args)); if (r && !r.duplicate) onOk(r); }
  act.yyjSynth = () => srv('yyjSynth', [App.me, ui.game.target, ui.game.mats, rid()], r => { ui.game.last = r; ui.game.mats = {}; renderGame(); });

  /* ---------- 03 克兔挖萝卜 ---------- */
  /* ===================== 克兔挖萝卜（Carrot Adventure） ===================== */
  const CA = 'assets/games/carrot/';
  const CFILE = { c_normal: 'carrot_normal', c_jade: 'carrot_jade', c_emerald: 'carrot_emerald', c_sakura: 'carrot_sakura', c_star: 'carrot_star', c_amethyst: 'carrot_amethyst', c_gold: 'carrot_gold', c_diamond: 'carrot_diamond', c_rainbow: 'carrot_rainbow' };
  const carrotImg = id => CA + 'carrots/' + (CFILE[id] || 'carrot_normal') + '.png';
  const carrotIc = (id, cls) => `<img class="${cls || 'ca-ic'}" src="${carrotImg(id)}" alt="">`;
  const RARE = ['c_gold', 'c_diamond', 'c_rainbow'];
  const RABBIT = { idle: 'rabbit_idle', ready: 'rabbit_ready', dig: 'rabbit_dig', pull: 'rabbit_pull', happy: 'rabbit_happy', jump: 'rabbit_jump' };
  const hms = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  VIEW.carrot = () => {
    const G = C.ensureGames(), c = G.cfg.carrot; const h = C.harvestOf(App.me); const chests = G.carrot.chests[App.me] || 0; const gs = C.goldenState();
    const mode = ui.game.mode || (gs.on ? 'gold' : 'normal'); ui.game.mode = mode; const gold = mode === 'gold'; const canDig = !gold || gs.on;
    const st = ui.game.rabbit || 'idle'; const recent = G.records.filter(r => r.uid === App.me && r.game === 'carrot' && r.kind === 'dig').slice(-12).reverse();
    const recentIds = []; recent.forEach(r => Object.keys(r.gifts || {}).sort((a, b) => (c.rewards[b] || 0) - (c.rewards[a] || 0)).forEach(k => { if (recentIds.length < 9) recentIds.push(k); }));
    const pop = ui.game.pop;
    return `<div class="ca ${gold ? 'gold' : ''}">
      <div class="ca-top"><span></span><img class="ca-logo" src="${CA}logos/carrot_logo_cn.png" alt="${L('克兔挖萝卜', 'Carrot Adventure')}"><div class="ca-tr"><button class="ca-ic-btn" data-a="gRules" title="${L('规则', 'Rules')}">${icon('info')}</button><button class="ca-ic-btn" data-a="closeModal">${icon('x')}</button></div></div>
      ${I.lang === 'en' ? '<div class="ca-en">Carrot Adventure</div>' : ''}
      <div class="ca-stat"><span class="ca-pill">${icon('diamond')}<b>${num(gBal('carrot'))}</b>${gLive('carrot') ? '<button data-a="dwwTopup">+</button>' : testTag()}</span>
        <span class="ca-pill ca-cd">${icon('clock')}${gs.on ? L('黄金田剩余', 'Golden ends in') : L('黄金田倒计时', 'Golden in')} <b data-cd="${gs.on ? gs.endsAt : gs.nextAt}">${hms((gs.on ? gs.endsAt : gs.nextAt) - C.now())}</b></span></div>
      <div class="ca-modes"><button class="${!gold ? 'on' : ''}" data-a="caMode" data-m="normal"><img src="${CA}props/icon_carrot.png" alt="">${L('普通萝卜田', 'Carrot Field')}</button>
        <button class="g ${gold ? 'on' : ''}" data-a="caMode" data-m="gold"><img src="${CA}props/icon_gold_carrot.png" alt="">${L('黄金萝卜田', 'Golden Field')}${gs.on ? '<i class="ca-dot"></i>' : ''}</button></div>
      <div class="ca-scene ${gold ? 'gold' : ''}">
        <div class="ca-sky"></div><div class="ca-hills"></div><div class="ca-soil"></div>
        ${[[8, 72], [24, 80], [40, 74], [60, 82], [78, 76], [90, 84]].map(([x, y], i) => `<img class="ca-plant" style="left:${x}%;top:${y}%;--d:${i * .3}s" src="${CA}props/${gold ? 'icon_gold_carrot' : 'icon_carrot'}.png" alt="">`).join('')}
        <img class="ca-bf" src="${CA}props/deco_butterfly.png" alt=""><img class="ca-bf b2" src="${CA}props/deco_butterfly.png" alt="">
        <img class="ca-daisy" src="${CA}props/deco_daisy.png" alt=""><img class="ca-daisy d2" src="${CA}props/deco_daisy.png" alt=""><img class="ca-leaf" src="${CA}props/deco_leaf.png" alt="">
        <img class="ca-basket" src="${CA}props/basket.png" alt="">
        <img class="ca-rabbit ${st}" src="${CA}characters/${RABBIT[st] || RABBIT.idle}.png" alt="">
        ${st === 'dig' ? '<span class="ca-dirt"><i></i><i></i><i></i><i></i><i></i></span>' : ''}
        ${pop ? `<div class="ca-pop ${RARE.includes(pop.id) ? 'rare' : ''}">${carrotIc(pop.id, 'ca-pop-img')}<b>${esc(T(C.CARROTS.find(x => x.id === pop.id).name))}</b><span>+${num(pop.v)} ${L('币币', 'coins')}</span></div>` : ''}
        ${gold && !gs.on ? `<div class="ca-closed">${icon('clock')} ${L('黄金萝卜田每天 00:00 / 06:00 / 12:00 / 18:00 开放 10 分钟', 'Opens daily at 00:00, 06:00, 12:00, 18:00 for 10 min')}</div>` : ''}
      </div>
      <div class="ca-price">${icon('diamond')} ${L('每次挖掘', 'Per dig')} <b>${num(c.prices[1])}</b> ${L('币币', 'coins')}</div>
      <div class="ca-harvest"><img class="ca-hic" src="${CA}props/icon_carrot.png" alt=""><div class="grow"><b>${L('丰收值', 'Harvest')} ${Math.floor(h.pct)}%</b><div class="ca-bar"><i style="width:${Math.min(100, h.pct)}%"></i></div></div>
        <button class="ca-chest ${chests ? 'has' : ''}" data-a="crtChest" ${chests ? '' : 'disabled'} title="${L('克兔藏宝箱', 'Chest')}"><img src="${CA}props/${ui.game.chestOpen ? 'chest_open' : 'chest_closed'}.png" alt="">${chests ? `<em>×${chests}</em>` : ''}</button></div>
      <div class="ca-btns">${[1, 10, 100].map(n => `<button class="ca-dig" data-a="crtDig" data-n="${n}" ${canDig && !ui.game.busy ? '' : 'disabled'} style="background-image:url('${CA}buttons/${gold ? 'btn_gold' : 'btn_green'}.png')"><b>${L('挖 ' + n + ' 次', 'Dig ×' + n)}</b><span>${icon('diamond')}${num(c.prices[n])}</span></button>`).join('')}</div>
      <div class="ca-foot"><div class="ca-recent"><span>${L('最近挖掘结果', 'Recent')}</span>${recentIds.length ? recentIds.map(id => carrotIc(id)).join('') : `<i class="tiny muted">${L('还没有结果', 'No results yet')}</i>`}</div><button class="ca-rec" data-a="gRecords">${icon('list')}${L('我的记录', 'My records')}</button></div>
    </div>`;
  };
  act.caMode = el => { ui.game.mode = el.dataset.m; ui.game.pop = null; renderGame(); };
  // 挖掘：服务器决定结果 → 克兔动作 → 显示萝卜 / 批量结果
  act.crtDig = el => {
    if (ui.game.busy) return; const n = +el.dataset.n; const mode = ui.game.mode || 'normal';
    const c = C.gameCfg().carrot; if (gBal('carrot') < c.prices[n]) return toast(I.errMsg({ code: gLive('carrot') ? 'INSUFFICIENT_COINS' : 'SIM_INSUFFICIENT' }), 'err');
    ui.game.pop = null; ui.game.rabbit = 'ready'; renderGame(); const t0 = Date.now();
    setTimeout(() => { if (ui.game && ui.game.rabbit === 'ready') { ui.game.rabbit = 'dig'; renderGame(); } }, 300);
    ui.game.nextCost = { coins: c.prices[n] }; srv('digCarrot', [App.me, n, rid(), mode], r => {
      const wait = Math.max(0, 1100 - (Date.now() - t0));
      setTimeout(() => {
        if (!ui.game) return; ui.game.rabbit = 'pull'; renderGame();
        setTimeout(() => {
          if (!ui.game) return; const ids = Object.keys(r.gifts || {}); const best = ids.sort((a, b) => (C.gameCfg().carrot.rewards[b] || 0) - (C.gameCfg().carrot.rewards[a] || 0))[0];
          ui.game.rabbit = RARE.includes(best) ? 'jump' : 'happy';
          if (n === 1 && best) ui.game.pop = { id: best, v: r.reward }; renderGame();
          if (n > 1) carrotBatch(r, mode);
          if (r.chests) toast(L(`丰收值满了！获得 ${r.chests} 个克兔藏宝箱`, `Harvest full! +${r.chests} chest`), 'ok');
          setTimeout(() => { if (ui.game && ui.game.k === 'carrot' && !ui.game.busy) { ui.game.rabbit = 'idle'; ui.game.pop = null; renderGame(); } }, RARE.includes(best) ? 2600 : 1800);
        }, 450);
      }, wait);
    });
    setTimeout(() => { if (ui.game && !ui.game.busy && ui.game.rabbit === 'dig' && !ui.game.pop) { ui.game.rabbit = 'idle'; renderGame(); } }, 6000);
  };
  function carrotBatch(r, mode) { // 十次 / 一百次：合并显示
    const c = C.gameCfg().carrot; const ids = Object.keys(r.gifts || {}).sort((a, b) => (c.rewards[b] || 0) - (c.rewards[a] || 0)); const net = (r.reward || 0) - (r.cost || 0);
    modal({ id: 'caRes', cls: 'ca-res-modal', title: L(`挖了 ${r.n} 次`, `Dug ×${r.n}`) + (mode === 'gold' ? ' · ' + L('黄金萝卜田', 'Golden') : ''), body: `
      <div class="ca-res-list">${ids.map(id => `<div class="ca-res-row ${RARE.includes(id) ? 'rare' : ''}">${carrotIc(id, 'ca-res-ic')}<b class="grow">${esc(T(C.CARROTS.find(x => x.id === id).name))} × ${num(r.gifts[id])}</b><span>${icon('diamond')}${num(c.rewards[id] * r.gifts[id])}</span></div>`).join('')}</div>
      <div class="ca-res-sum"><span>${L('总消耗', 'Cost')}<b>${num(r.cost)}</b></span><span>${L('总奖励', 'Won')}<b>${num(r.reward)}</b></span><span>${L('净收益', 'Net')}<b class="${net >= 0 ? 'up' : 'down'}">${net >= 0 ? '+' : ''}${num(net)}</b></span></div>`,
      foot: `<button class="btn block" data-a="closeModal">${L('好的', 'OK')}</button>` });
  }
  // 宝箱：摇一摇 → 打开 → 币币
  // 开宝箱：选数量 → 服务器开 → 结果汇总
  App.chestPick = (after) => { const have = (C.ensureGames().carrot.chests || {})[App.me] || 0; if (!have) return toast(I.errMsg({ code: 'NO_CHEST' }), 'err');
    const opts = [1, 10, have].filter((v, i, a) => v <= have && a.indexOf(v) === i);
    const ov = modal({ id: 'chestM', cls: 'tr-modal', title: L('开启克兔藏宝箱', 'Open Ketu chests'), body: '<div class="center"><img src="' + CA + 'props/chest_closed.png" alt="" style="width:110px"><p class="small">' + L('你有 ', 'You have ') + '<b>' + num(have) + '</b>' + L(' 个藏宝箱', ' chests') + '</p></div><div class="chips" style="justify-content:center">' + opts.map(v => '<button class="chip" data-n="' + v + '">' + (v === have && v > 1 ? L('全部开启 ×' + v, 'Open all ×' + v) : L('开 ' + v + ' 个', 'Open ' + v)) + '</button>').join('') + '</div><div class="field mt12"><label>' + L('自定义数量', 'Custom amount') + '</label><input class="input" id="chN" inputmode="numeric" value="' + have + '"></div>', foot: '<button class="btn block" id="chGo">' + L('开启', 'Open') + '</button>' });
    const inp = ov.querySelector('#chN'); ov.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.n; go(); }));
    const go = () => { const v = inp.value.trim(); if (!/^[1-9]\d*$/.test(v) || +v > have) return toast(I.errMsg({ code: +v > have ? 'NO_CHEST' : 'BAD_QTY' }), 'err'); ov._close(); openChests(+v, after); };
    ov.querySelector('#chGo').addEventListener('click', go); };
  function openChests(n, after) { const CL = window.CaratCloud; if (ui.chestBusy) return; ui.chestBusy = true;
    const done = r => { ui.chestBusy = false; if (!r || r.duplicate) return; const by = r.chestBy || { [r.reward]: 1 };
      modal({ id: 'chestR', cls: 'tr-modal', title: L('🎁 开出 ' + (r.n || 1) + ' 个藏宝箱', '🎁 Opened ' + (r.n || 1) + ' chests'), body: '<div class="center"><img src="' + CA + 'props/chest_open.png" alt="" style="width:110px"></div><div class="ca-res-list">' + Object.keys(by).map(Number).sort((a, b) => b - a).map(v => '<div class="ca-res-row ' + (v >= 5000 ? 'rare' : '') + '"><span class="grow">' + icon('diamond') + num(v) + L(' 币币', ' coins') + '</span><b>×' + by[v] + '</b></div>').join('') + '</div><div class="ca-res-sum"><span>' + L('开启', 'Opened') + '<b>' + num(r.n || 1) + '</b></span><span>' + L('合计获得', 'Total') + '<b class="up">+' + num(r.reward) + '</b></span><span>' + L('余额', 'Balance') + '<b>' + num(r.after) + '</b></span></div>', foot: '<button class="btn block" data-a="closeModal">' + L('好的', 'OK') + '</button>' });
      after && after(r); };
    const fail2 = e => { ui.chestBusy = false; toast(I.errMsg(e), 'err'); };
    if (CL && CL.live) return CL.remote('openCarrotChest', App.me, rid(), n).then(done).catch(fail2);
    try { done(once(() => C.openCarrotChest(App.me, rid(), n))); } catch (e) { fail2(e); } }
  act.crtChest = () => { if (ui.game && ui.game.busy) return; App.chestPick(() => { if (ui.game) { ui.game.chestOpen = true; renderGame(); setTimeout(() => { if (ui.game) { ui.game.chestOpen = false; renderGame(); } }, 1800); } }); };
  act.crtChestOld = () => { if (ui.game.busy) return; srv('openCarrotChest', [App.me, rid()], r => { ui.game.chestOpen = true; renderGame(); const v = r.reward || 0;
    toast(L(`克兔藏宝箱：获得 ${num(v)} 币币`, `Chest: +${num(v)} coins`), 'ok'); setTimeout(() => { if (ui.game) { ui.game.chestOpen = false; renderGame(); } }, 1800); }); };

  /* ---------- 04 夺宝乐园 ---------- */
  /* ===================== 夺宝乐园（常驻 6 款，满额即开奖） ===================== */
  const TRA = 'assets/games/treasure/';
  const TR_THEME = ['pink', 'blue', 'green', 'sky', 'aurora', 'galaxy'];
  const trImg = (g, cls) => g.art && g.art.startsWith('asset:') ? '<img class="' + cls + '" src="' + g.art.slice(6) + '" alt="" loading="lazy">' : A.giftArt(g.art, 96);
  const trMine = (r, u) => r ? C.ensureGames().treasure.entries.filter(e => e.roundId === r.id && e.uid === (u || App.me)).reduce((a, e) => a + e.gems, 0) : 0;
  const trItems = () => C.ensureGames().treasure.items.filter(it => it.status === 'on');
  const gemIc = cls => '<img class="' + (cls || 'tr-gem-ic') + '" src="' + TRA + 'ui/gem.png" alt="">';
  VIEW.treasure = () => {
    const G = C.ensureGames(); const gems = gemsNow();
    return '<div class="tr2">' +
      '<div class="tr2-top"><button class="tr2-ic" data-a="trBoard" title="' + L('夺宝荣耀榜', 'Hall of Glory') + '">' + icon('crown') + '</button>' +
      '<img class="tr2-logo" src="' + TRA + 'ui/logo.png" alt="' + L('夺宝乐园', 'Carat Treasure') + '">' +
      '<div class="tr2-tr"><button class="tr2-ic" data-a="gRules" title="' + L('规则', 'Rules') + '">' + icon('info') + '</button><button class="tr2-ic" data-a="closeModal">' + icon('x') + '</button></div></div>' +
      (I.lang === 'en' ? '<div class="tr2-en">Carat Treasure</div>' : '') +
      '<div class="tr2-bar"><div class="tr2-bal">' + gemIc() + '<div><b>' + L('克拉宝石', 'Carat Gems') + ' ×' + num(gems) + '</b><span>' + L('100 币币 = 1 颗克拉宝石', '100 coins = 1 gem') + '</span></div></div>' +
      '<div class="tr2-acts"><button class="tr2-btn soft" data-a="trBuy">' + icon('plus') + ' ' + L('兑换宝石', 'Get gems') + '</button><button class="tr2-btn soft" data-a="trBoard">' + icon('crown') + ' ' + L('夺宝荣耀榜', 'Hall of Glory') + '</button></div></div>' +
      '<div class="tr2-grid">' + trItems().map((it, i) => { const g = gift(it.giftId); const r = C.trRound(it, false); const pct = r ? Math.floor(r.filled / r.need * 100) : 0; const mine = trMine(r);
        return '<div class="tr2-card t-' + TR_THEME[i % 6] + '"><div class="tr2-art">' + trImg(g, 'tr2-img') + '</div><div class="tr2-name">' + esc(T(g.name)) + '</div>' +
          '<div class="tr2-val">' + icon('diamond') + num(it.value) + '</div><div class="tr2-prog"><i style="width:' + pct + '%"></i></div><div class="tr2-stat"><b>' + pct + '%</b> · ' + L('我的投入', 'Mine') + ' ' + num(mine) + '</div>' +
          '<button class="tr2-join" data-a="trJoin" data-id="' + it.id + '">' + L('参与', 'Join') + '</button></div>'; }).join('') + '</div>' +
      '<div class="tr2-foot"><button class="tr2-btn" data-a="trRec" data-k="mine">' + icon('list') + ' ' + L('我的夺宝记录', 'My records') + '</button><button class="tr2-btn" data-a="trRec" data-k="all">' + icon('gift') + ' ' + L('全服开奖', 'All draws') + '</button><button class="tr2-btn" data-a="trRec" data-k="gems">' + gemIc('tr-gem-sm') + ' ' + L('兑换记录', 'Gem log') + '</button></div></div>';
  };
  // 兑换宝石：自定义数量，先显示需要多少币币
  act.trBuy = () => {
    const price = C.gameCfg().treasure.gemPrice; const bal = gBal('treasure');
    const ov = modal({ id: 'gSub', cls: 'tr-modal', title: L('兑换克拉宝石', 'Get Carat Gems'), body: '<div class="tr-buy-top">' + gemIc('tr-gem-lg') + '<div><b>' + L('100 币币 = 1 颗克拉宝石', '100 coins = 1 Carat Gem') + '</b><div class="tiny muted">' + L('只能用币币兑换；宝石不能换回币币、不能转让', 'Coins only; gems cannot be exchanged back or transferred') + '</div></div></div>' +
      '<div class="chips mt12">' + [10, 50, 100, 500, 1000].map(n => '<button class="chip" data-n="' + n + '">' + n + '</button>').join('') + '</div>' +
      '<div class="field mt12"><label>' + L('兑换数量（颗）', 'Gems') + '</label><input class="input" id="gemN" inputmode="numeric" value="10" maxlength="6"></div>' +
      '<div class="tr-sum" id="gemSum"></div>', foot: '<button class="btn block" id="gemGo">' + L('确认兑换', 'Exchange') + '</button>' });
    const inp = ov.querySelector('#gemN'); const sum = () => { const v = +inp.value || 0; const cost = v * price; ov.querySelector('#gemSum').innerHTML = '<span>' + L('需要', 'Cost') + ' <b>' + icon('diamond') + num(cost) + '</b> ' + L('币币', 'coins') + '</span><span>' + L('可获得', 'You get') + ' <b>' + num(v) + '</b> ' + L('颗', 'gems') + '</span><span class="' + (cost > bal ? 'amt-neg' : '') + '">' + L('币币余额', 'Balance') + ' ' + num(bal) + '</span>'; };
    ov.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.n; sum(); })); inp.addEventListener('input', sum); sum();
    ov.querySelector('#gemGo').addEventListener('click', () => { const v = inp.value.trim(); if (!/^[1-9]\d*$/.test(v)) return toast(I.errMsg({ code: 'BAD_QTY' }), 'err'); if (once(() => C.buyGems(App.me, +v, rid()))) { ov._close(); toast(L('已兑换 ' + v + ' 颗克拉宝石', 'Got ' + v + ' gems'), 'ok'); renderGame(); } });
  };
  // 参与：显示本轮所需、已投入、剩余、我的投入及真实中奖概率
  act.trJoin = el => {
    const G = C.ensureGames(); const it = G.treasure.items.find(x => x.id === el.dataset.id); const g = gift(it.giftId); const r = C.trRound(it, false);
    const need = r ? r.need : C.trNeed(it.value), filled = r ? r.filled : 0, left = need - filled, mine = trMine(r), have = gemsNow();
    const ov = modal({ id: 'gSub', cls: 'tr-modal', title: L('参与「' + T(g.name) + '」', 'Join "' + T(g.name) + '"'), body: '<div class="tr-join-top">' + trImg(g, 'tr-join-img') + '<div><b>' + esc(T(g.name)) + '</b><div class="tr2-val">' + icon('diamond') + num(it.value) + '</div><div class="tiny muted">' + L('第 ' + (r ? r.no : '—') + ' 轮', 'Round ' + (r ? r.no : '—')) + '</div></div></div>' +
      '<div class="tr-stats"><span>' + L('本轮所需', 'Round needs') + '<b>' + num(need) + '</b></span><span>' + L('已投入', 'Filled') + '<b>' + num(filled) + '</b></span><span>' + L('剩余', 'Left') + '<b>' + num(left) + '</b></span><span>' + L('我的投入', 'Mine') + '<b>' + num(mine) + '</b></span></div>' +
      '<div class="chips mt12">' + [1, 5, 10, 50, 100].map(n => '<button class="chip" data-n="' + n + '" ' + (n > left ? 'disabled' : '') + '>' + n + '</button>').join('') + '<button class="chip" data-n="' + left + '">' + L('剩余全部', 'All left') + '</button></div>' +
      '<div class="field mt12"><label>' + L('投入克拉宝石（你有 ', 'Gems to put in (you have ') + num(have) + L(' 颗）', ')') + '</label><input class="input" id="trN" inputmode="numeric" value="1" maxlength="6"></div><div class="tr-sum" id="trSum"></div>' +
      '<p class="tiny muted">' + L('每颗宝石的中奖机会相同；本轮投满即自动开奖，只有一名得主。中奖概率 = 你本轮的投入 ÷ 本轮所需总数。', 'Every gem has equal weight; the round draws automatically when full, one winner. Chance = your gems this round ÷ round total.') + '</p>',
      foot: '<button class="btn block" id="trGo">' + L('确认参与', 'Join') + '</button>' });
    const inp = ov.querySelector('#trN'); const sum = () => { const v = +inp.value || 0; const bad = v > left || v > have; ov.querySelector('#trSum').innerHTML = '<span>' + L('投入后你的中奖概率', 'Your chance after this') + ' <b>' + ((mine + Math.max(0, v)) / need * 100).toFixed(2) + '%</b></span>' + (v > left ? '<span class="amt-neg">' + L('超过本轮剩余 ' + left + ' 颗', 'Only ' + left + ' left') + '</span>' : v > have ? '<span class="amt-neg">' + L('克拉宝石不足', 'Not enough gems') + '</span>' : ''); ov.querySelector('#trGo').disabled = bad || v < 1; };
    ov.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.n; sum(); })); inp.addEventListener('input', sum); sum();
    ov.querySelector('#trGo').addEventListener('click', () => { const v = inp.value.trim(); if (!/^[1-9]\d*$/.test(v)) return toast(I.errMsg({ code: 'BAD_QTY' }), 'err'); ov.querySelector('#trGo').disabled = true; // 等服务器开奖的真实结果再提示（不用手机自己算的结果）
      ui.game.nextCost = { gems: +v }; srv('joinTreasure', [App.me, it.id, +v, rid()], res => { ov._close(); const test = !gLive('treasure');
        if (res.draw) { if (res.draw.winner === App.me) (test ? toast(L('测试模式中奖（游戏未开放）：测试模式不发礼物', 'Test-mode win (game closed): no prize in test mode'), 'ok') : modal({ id: 'gSub', cls: 'tr-modal', title: L('🎉 夺宝成功', '🎉 You won!'), body: '<div class="center">' + trImg(g, 'tr-join-img') + '<h3>' + esc(T(g.name)) + '</h3><p class="small">' + L('礼物已放入你的游戏背包，可以送给自己或其他人。', 'The gift is in your game backpack — send it to yourself or anyone.') + '</p></div>', foot: '<button class="btn block" data-a="openBackpack">' + L('去背包看看', 'Open backpack') + '</button>' })); else toast(L('本轮已开奖，得主是「' + user(res.draw.winner).nickname + '」，下一轮已开始', 'Round drawn — winner: ' + user(res.draw.winner).nickname), 'ok'); }
        else toast(L('已投入 ' + v + ' 颗', 'Put in ' + v), 'ok'); renderGame(); });
      setTimeout(() => { const b = ov.querySelector('#trGo'); if (b) b.disabled = false; }, 3000); });
  };
  // 荣耀榜：本 30 天，前 20 名；只显示礼物与数量（不公开总值、消费或盈亏）
  act.trBoard = () => { const b = C.trBoard(); const cy = C.trCycle(); const d = t => new Date(t).toLocaleDateString(I.lang === 'en' ? 'en-GB' : 'zh-CN');
    modal({ id: 'gSub', cls: 'tr-modal wide', title: L('夺宝荣耀榜', 'Hall of Glory'), body: '<p class="tiny muted" style="margin-top:0">' + L('本期', 'This cycle') + ' ' + d(cy.a) + ' – ' + d(cy.b - 1) + L(' · 每 30 天重新统计 · 纯荣誉展示', ' · resets every 30 days · honor only') + '</p><div class="tr-board">' +
      (b.map((r, i) => '<div class="tr-brow ' + (i < 3 ? 'top' + (i + 1) : '') + '"><span class="tr-rank">' + (i + 1) + '</span>' + ava(r.uid, 36, { link: false }) + '<b class="tr-bname">' + esc(user(r.uid).nickname) + '</b><span class="tr-bgifts">' + Object.keys(r.gifts).map(id => { const g = gift(id); return '<span class="tr-bg">' + trImg(g, 'tr-bg-img') + '<em>' + esc(T(g.name)) + '</em><i>' + num(g.price) + ' ×' + r.gifts[id] + '</i></span>'; }).join('') + '</span></div>').join('') || '<div class="empty small muted">' + L('本期还没有人夺宝成功', 'No winners this cycle yet') + '</div>') + '</div>' }); };
  // 记录：我的夺宝 / 全服开奖 / 宝石兑换（都保存在平台资料里，永久）
  act.trRec = el => { const G = C.ensureGames(); const k = el.dataset.k; const dt = t => new Date(t).toLocaleString(I.lang === 'en' ? 'en-GB' : 'zh-CN', { hour12: false }); let html = '';
    const itemOf = id => G.treasure.items.find(x => x.id === id); const roundOf = id => G.treasure.rounds.find(x => x.id === id);
    if (k === 'mine') { const by = {}; G.treasure.entries.filter(e => e.uid === App.me).forEach(e => { const o = by[e.roundId] = by[e.roundId] || { gems: 0, at: e.at, itemId: e.itemId }; o.gems += e.gems; o.at = Math.min(o.at, e.at); });
      html = Object.keys(by).map(id => Object.assign({ id }, by[id])).sort((a, b) => b.at - a.at).slice(0, 300).map(o => { const r = roundOf(o.id) || {}; const g = gift(itemOf(o.itemId).giftId); const st = r.status === 'drawn' ? (r.winner === App.me ? '<span class="rc-tag gold">' + L('中奖', 'Won') + '</span>' : '<span class="rc-tag">' + L('已开奖 · 未中奖', 'Drawn · not won') + '</span>') : r.status === 'refunded' ? '<span class="rc-tag">' + L('已退还宝石', 'Refunded') + '</span>' : '<span class="rc-tag">' + L('进行中', 'In progress') + '</span>';
        return '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + dt(o.at) + '</span>' + st + '</div><div class="rc-body"><span class="rc-ci">' + trImg(g, 'rc-ic') + esc(T(g.name)) + ' · ' + L('第 ' + (r.no || '—') + ' 轮', 'Round ' + (r.no || '—')) + '</span></div><div class="rc-foot"><span>' + L('投入', 'Gems') + ' ' + num(o.gems) + '</span>' + (r.winner === App.me ? '<span>' + L('获得', 'Won') + ' ' + esc(T(g.name)) + '</span>' : '') + '</div></div>'; }).join(''); }
    if (k === 'all') html = G.treasure.rounds.filter(r => r.status === 'drawn').slice(-200).reverse().map(r => { const it = itemOf(r.itemId); const g = gift(it.giftId);
      return '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + dt(r.drawnAt) + '</span>' + (r.lucky ? '<span class="rc-tag gold">🍀 ' + L('幸运夺宝', 'Lucky') + '</span>' : '') + '</div><div class="rc-body">' + ava(r.winner, 26, { link: false }) + '<b class="small">' + esc(user(r.winner).nickname) + '</b><span class="rc-ci">' + trImg(g, 'rc-ic') + esc(T(g.name)) + '</span></div><div class="rc-foot"><span>' + L('价值', 'Value') + ' ' + num(it.value) + '</span><span>' + L('得主投入', 'Winner gems') + ' ' + num(r.winnerGems) + '</span><span>' + L('第 ' + r.no + ' 轮', 'Round ' + r.no) + '</span></div></div>'; }).join('');
    if (k === 'gems') html = G.treasure.gemLog.filter(x => x.uid === App.me).slice(-300).reverse().map(x => '<div class="rc-item"><div class="rc-top"><span class="rc-dt">' + dt(x.at) + '</span><span class="rc-tag ' + (x.kind === 'refund' ? 'gold' : '') + '">' + (x.kind === 'refund' ? L('退还', 'Refund') : L('兑换', 'Exchange')) + '</span></div><div class="rc-foot"><span>' + L('获得宝石', 'Gems') + ' +' + num(x.n) + '</span>' + (x.cost ? '<span>' + L('消耗币币', 'Coins') + ' ' + num(x.cost) + '</span><span>' + L('兑换后币币', 'Coins after') + ' ' + num(x.after) + '</span>' : '') + (x.gemsAfter != null ? '<span>' + L('宝石余额', 'Gems after') + ' ' + num(x.gemsAfter) + '</span>' : '') + '</div></div>').join('');
    const T3 = { mine: L('我的夺宝记录', 'My records'), all: L('全服开奖记录', 'All draws'), gems: L('宝石兑换记录', 'Gem log') };
    modal({ id: 'gSub', cls: 'tr-modal', title: T3[k], body: '<div class="rc-list">' + (html || '<div class="empty small muted">' + L('暂无记录', 'No records yet') + '</div>') + '</div>' }); };

  /* ---------- 05 克拉欢乐机 ---------- */
  VIEW.slot = () => {
    const c = C.gameCfg().slot; const bet = ui.game.chip || c.bets[0]; const last = ui.game.last; const reels = last && last.game === 'slot' ? last.result.reels : ['cara', 'carao', 'ketu'];
    const sym = id => { const s = C.SLOT_SYMS.find(x => x.id === id); return ph(s.img, T(s.name), '#F6E2A6', 'reel'); };
    return `<div class="slot-machine ${ui.game.spinning ? 'spin' : ''}">${ph('assets/games/slot/frame.webp', '', '#F2B24C', 'bg')}<div class="slot-reels">${reels.map(id => `<div class="slot-reel">${sym(id)}</div>`).join('')}</div></div>
      <div class="g-chips">${c.bets.map(v => `<button class="chip ${bet === v ? 'on' : ''}" data-a="gChip" data-v="${v}">${num(v)}</button>`).join('')}</div>
      <button class="btn lg block" data-a="slotSpin" ${ui.game.spinning ? 'disabled' : ''}>${L('开始转动', 'Spin')}</button>
      ${last && last.game === 'slot' && !ui.game.spinning ? `<div class="g-res">${last.reward ? `${L('获得', 'Won')} ${coin(last.reward)}` : L('没有中奖', 'No win')} · ${L('盈亏', 'Net')} <b class="${last.reward - last.cost >= 0 ? 'amt-pos' : 'amt-neg'}">${last.reward - last.cost >= 0 ? '+' : ''}${num(last.reward - last.cost)}</b></div>` : ''}`;
  };
  act.slotSpin = () => { if (ui.game.spinning) return; const c = C.gameCfg().slot; ui.game.spinning = true; ui.game.last = null; renderGame(); const t0 = Date.now(); // 转轮先转，服务器的结果回来后停在那个结果
    ui.game.nextCost = { coins: ui.game.chip || c.bets[0] }; srv('slotSpin', [App.me, ui.game.chip || c.bets[0], rid()], r => { setTimeout(() => { if (!ui.game) return; ui.game.spinning = false; ui.game.last = r; renderGame(); }, Math.max(0, 1200 - (Date.now() - t0))); });
    setTimeout(() => { if (ui.game && ui.game.spinning && !ui.game.busy && !ui.game.last) { ui.game.spinning = false; renderGame(); } }, 5000); };

  /* ---------- 规则 / 记录 ---------- */
  const RULES = {
    dww: () => L('使用真实币币。全服同一回合：30 秒下注，5 秒结算（停止下注，大家同步结果），6 秒开奖揭晓，自动进入下一回合。开奖由服务器决定，任何人都无法预知。先选面额，再点人物就会下注，点几次下几次。开奖结果为 8 个人物之一；另有特殊结果：「森林奇遇」森林系列 4 位全中、「梦幻奇遇」梦幻系列 4 位全中、「童话盛典」8 位全中。奖励 = 下注 × 倍数（含本金）。单次奖励 ≥ 5,000 触发全服横幅。', 'Server-wide rounds: 30s betting, 5s settling, 6s reveal. One of 8 characters wins; special results may award several. Reward = bet × multiplier (includes stake). Rewards ≥ 5,000 trigger a server banner.'),
    yyj: () => { const c = C.gameCfg().yyj; const tb = (pool, k) => { const tot = pool.reduce((a, p) => a + p[1], 0); return '<div class="yy-rule-tbl">' + pool.map(([id, w]) => '<span>' + yImg(id, 'rc-ic') + '<b>' + esc(T(gift(id).name)) + '</b><i>' + num(gift(id).price) + '</i><em>' + (w / tot * 100).toFixed(3) + '%</em></span>').join('') + '</div>'; };
      return L('<b>星星 ' + num(c.starPrice) + ' / 月亮 ' + num(c.moonPrice) + ' 币币</b>，可买 1 / 10 / 30 个，购买与使用分开，道具永久保存、绑定账号，不能转让或换回币币。<br>· 每用 1 个星星或月亮，从对应奖池独立抽 1 次；奖池分开、不混抽。礼物放进游戏背包（来源会记录），可以送给自己或其他人（对方获得 70% 币币 + 魅力）。<br>· 单件 ≥ 5,000 的礼物触发全服横幅，多件分别公告。<br>· 星月合成：只能用星星 / 月亮奇遇获得的礼物做材料；成功率 = min(100%, ' + c.synth.k + ' × 材料总值 ÷ 目标价值)，显示的就是实际概率；成功或失败材料都会消耗，超过的不返还。<br>· 合成获得的礼物也可以再拿来当材料。<br>· 以下为实际执行的概率（星星回报率约 70%、月亮约 75%）。',
        '<b>Stars ' + num(c.starPrice) + ' / Moons ' + num(c.moonPrice) + ' coins</b>, buy 1 / 10 / 30; buying and using are separate; items are kept forever on your account and cannot be transferred or exchanged back.<br>· Each star or moon is one independent draw from its own pool (pools never mix). Gifts go to your game backpack with their source and can be sent to anyone (they get 70% coins + charm).<br>· Single gifts ≥ 5,000 trigger a server banner, one per gift.<br>· Fusion: only Star / Moon prizes can be materials; chance = min(100%, ' + c.synth.k + ' × materials ÷ target value) — the shown chance is the real one; materials are used either way, no change given.<br>· Fusion prizes can be used as materials again.<br>· The odds below are the real odds (Star ≈ 70%, Moon ≈ 75% return).') + '<h4 class="mt12 mb8">⭐ ' + L('星星奇遇奖池', 'Star pool') + '</h4>' + tb(c.starPool) + '<h4 class="mt12 mb8">🌙 ' + L('月亮奇遇奖池', 'Moon pool') + '</h4>' + tb(c.moonPool); },
    carrot: () => L('普通萝卜田全天开放；黄金萝卜田每天 00:00、06:00、12:00、18:00（马来西亚时间）各开放 10 分钟，全平台同步。每次挖掘 100 币币，可挖 1 / 10 / 100 次，没有折扣；每次必得一种萝卜的币币奖励，不保证回本。奖励直接进入币币钱包，不增加财富或魅力等级。挖掘会增加丰收值，满 100% 获得克兔藏宝箱（可在背包随时开启，奖励为币币）；每天 00:00 所有人的丰收值减少 10 个百分点，最低 0%。单次挖到 5,000 币币或以上的萝卜会发全平台通报。', 'Carrot Field is open all day; the Golden Field opens at 00:00, 06:00, 12:00 and 18:00 (MYT) for 10 minutes. 100 coins per dig (×1/×10/×100, no discount). Every dig pays a carrot reward in coins — no guaranteed profit. Harvest reaches 100% → a chest (open any time in your backpack). Harvest drops 10 points daily at 00:00. Single wins of 5,000+ are announced.'),
    treasure: () => {
      const tbl = '<div class="tr-rule-tbl">' + trItems().map(it => { const g = gift(it.giftId); return '<span>' + trImg(g, 'rc-ic') + '<b>' + esc(T(g.name)) + '</b><i>' + num(it.value) + L(' 币币', ' coins') + '</i><em>' + num(C.trNeed(it.value)) + L(' 颗/轮', ' gems/round') + '</em></span>'; }).join('') + '</div>';
      return tbl + L(`<b>全天 24 小时开放，6 款礼物永久常驻，没有倒计时。</b><br>· 100 币币 = 1 颗克拉宝石，只能用币币兑换；宝石不会清零，不能换回币币、不能转让。<br>· 每轮所需宝石 = 向上取整（礼物价值 × 105% ÷ 100），例：樱花幻境 5,200 → 55 颗。<br>· 每次最少投入 1 颗，不能超过本轮剩余数量；可以重复参与，也可以同时参与不同礼物。<br>· 本轮投满即自动开奖，只有一名得主。中奖概率 = 你本轮投入 ÷ 本轮所需总数，每颗宝石机会相同；系统不会指定得主或暗中调整概率。<br>· 未投满的进度永久保留，退出游戏、退出房间或重新登入都不影响。<br>· 礼物自动放入得主的游戏背包；开奖后自动开始下一轮。<br>· 得主投入 ≤ 本轮 5% 时显示为「幸运夺宝」公告（只是公告分类，不额外加奖）。中奖公告只在公屏「游戏」分类。<br>· 荣耀榜每 30 天重新统计，前 20 名，纯荣誉展示。`,
        `<b>Open 24/7. All 6 gifts are permanent — no countdowns.</b><br>· 100 coins = 1 Carat Gem (coins only). Gems never expire and cannot be exchanged back or transferred.<br>· Gems per round = ceil(gift value × 105% ÷ 100), e.g. 5,200 → 55.<br>· Put in at least 1 gem, never more than the round still needs. Join as often as you like, on any gifts.<br>· When a round is full it draws at once with one winner. Your chance = your gems ÷ round total; every gem counts the same. No manual picks or hidden adjustments.<br>· Unfinished progress is kept forever, even if you leave or log out.<br>· The gift goes to the winner's game backpack and the next round starts automatically.<br>· Winners with ≤ 5% of the round are announced as a lucky win (wording only). Announcements go to the Games tab of the public chat only.<br>· The Hall of Glory resets every 30 days (top 20, honor only).`);
    },
    slot: () => L('三格转轮，图案只有克拉、克拉男孩、克兔。三个相同拿回 1.5 倍（赚 50%），两个相同拿回下注金额，三个不同没有奖励。只有三个相同会在公屏「游戏」发送纯文字通报。', 'Three reels with Cara, Carao and Ketu only. Three of a kind ×5, two ×0.5, none ×0 (includes stake). Only three of a kind posts a plain text notice in the Games feed.')
  };
  // 萝卜图鉴：全部萝卜的图、名称、价值（读后台设定，改了这里自动跟着变）
  const carrotGuide = () => { const c = C.gameCfg().carrot; return `<h4 class="mt12 mb8">${L('萝卜图鉴', 'Carrot guide')}（${C.CARROTS.length} ${L('种', 'types')}）</h4><div class="ca-guide">${C.CARROTS.map(k => `<div class="ca-gi ${RARE.includes(k.id) ? 'rare' : ''}">${carrotIc(k.id, 'ca-gi-img')}<b>${esc(T(k.name))}</b><span>${icon('diamond')}${num(c.rewards[k.id] || 0)}</span></div>`).join('')}</div>`; };
  act.gRules = () => modal({ id: 'gSub', title: gname(ui.game.k) + ' · ' + L('玩法说明', 'Rules'), body: `${ui.game.k === 'carrot' ? carrotGuide() : ''}<p class="small" style="margin-top:${ui.game.k === 'carrot' ? '12px' : '0'}">${RULES[ui.game.k]()}</p>` });
  const olderBtn = () => window.CaratCloud && window.CaratCloud.live ? `<div class="center mt8"><button class="chip" data-a="gOlder">${icon('clock')} ${L('查看更早的记录', 'Older records')} ›</button></div>` : '';
  act.gOlder = () => App.olderGame && App.olderGame(ui.game.k === 'bag' ? 'yyj' : ui.game.k, gname(ui.game.k) + ' · ' + L('更早的记录', 'Older records'));
  act.gRecords = () => {
    if (ui.game.k === 'dww') return dwwMyRecords();
    const k = ui.game.k; const G = C.ensureGames(); const mine = G.records.filter(r => r.uid === App.me && (r.game === k || (k === 'yyj' && r.game === 'bag'))).slice(-200).reverse();
    const chN = id => { const c = C.DWW_CHARS.find(x => x.id === id); return c ? esc(T(c.name)) : id; };
    const sum = r => k === 'dww' ? (r.used || []).map(b => `${chN(b.charId)} ${num(b.amount)}`).join('、') + (r.result && r.result.win ? ` → ${r.result.win.map(chN).join('/')}` : '')
      : k === 'slot' ? r.result.reels.map(id => esc(T(C.SLOT_SYMS.find(x => x.id === id).name))).join(' · ')
      : k === 'carrot' ? (r.kind === 'chest' ? L('藏宝箱', 'Chest') : Object.keys(r.gifts).map(id => `${esc(T(C.CARROTS.find(x => x.id === id).name))}×${r.gifts[id]}`).join(' '))
      : k === 'treasure' ? `${esc(T(gift(G.treasure.items.find(x => x.id === r.itemId).giftId).name))} #${r.roundNo} · ${r.used.gems}${L('颗', ' gems')} · ${r.win ? L('中奖', 'Won') : L('未中奖', 'Lost')}`
      : r.kind === 'buy' ? L('购买', 'Buy') + ' ' + JSON.stringify(r.used).replace(/["{}]/g, '') : r.kind === 'synth' ? `${L('合成', 'Synth')} ${esc(T(gift(r.target).name))} ${(r.prob * 100).toFixed(1)}% · ${r.success ? L('成功', 'OK') : L('失败', 'Fail')}` : r.kind === 'send' ? L('赠送', 'Sent') : Object.keys(r.gifts || {}).map(id => `${esc(T(gift(id).name))}×${r.gifts[id]}`).join(' ');
    // 手机友好：每笔一张卡（时间 + 盈亏 / 内容（萝卜用图标）/ 消耗 · 获得）
    const body = r => k === 'carrot' && r.kind !== 'chest' ? `<span class="rc-tag ${r.golden ? 'gold' : ''}">${r.golden ? L('黄金田', 'Golden') : L('普通田', 'Normal')} · ${L('挖', 'Dig')} ×${num(r.n || 0)}</span><span class="rc-ics">${Object.keys(r.gifts || {}).sort((a, b) => C.CARROTS.findIndex(x => x.id === b) - C.CARROTS.findIndex(x => x.id === a)).map(id => `<span class="rc-ci">${carrotIc(id, 'rc-ic')}×${num(r.gifts[id])}</span>`).join('')}</span>`
      : k === 'carrot' ? `<span class="rc-ci"><img class="rc-ic" src="${CA}props/chest_open.png" alt="">${L('克兔藏宝箱', 'Chest')}</span>`
      : k === 'treasure' ? (() => { const it = G.treasure.items.find(x => x.id === r.itemId); const g = it && gift(it.giftId); return `<span class="rc-ci">${g ? A.giftArt(g.art, 30) : ''}${g ? esc(T(g.name)) : ''} · ${L('第', '#')}${r.roundNo}${L('轮', '')}</span><span class="rc-tag ${r.win ? 'gold' : ''}">${L('投入', 'Gems')} ${num(r.used.gems)} · ${r.win ? L('中奖', 'Won') : L('未中奖', 'Not won')}</span>`; })()
      : `<span class="small">${sum(r)}</span>`;
    const hasNet = k === 'dww' || k === 'carrot' || k === 'slot';
    const rows = mine.map(r => { const net = (r.reward || 0) - (r.cost || 0); return `<div class="rc-item"><div class="rc-top"><span class="rc-dt">${new Date(r.at).toLocaleString(I.lang === 'en' ? 'en-GB' : 'zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>${hasNet ? `<b class="rc-net ${net > 0 ? 'up' : net < 0 ? 'down' : ''}">${net > 0 ? '+' : ''}${num(net)}</b>` : ''}</div>
      <div class="rc-body">${body(r)}</div><div class="rc-foot"><span>${L('消耗', 'Cost')} ${r.cost ? num(r.cost) : '—'}</span><span>${L('获得', 'Won')} ${r.rewardType === 'gift' ? L('礼物 ', 'Gift ') + num(r.reward) : num(r.reward || 0)}</span></div></div>`; }).join('');
    const extra = k === 'dww' ? `<h4 class="mb8 mt12">${L('全服最近 100 轮', 'Last 100 rounds')}</h4><div class="dww-hist">${Array.from({ length: 100 }, (_, i) => C.dwwRound().no - 1 - i).filter(n => n >= 0 && G.dww.results[n]).map(n => { const rr = G.dww.results[n]; return `<span title="#${n}">${rr.win.length > 1 ? '★' : esc(T(C.DWW_CHARS.find(x => x.id === rr.win[0]).name)).slice(0, 2)}</span>`; }).join('')}</div>`
      : k === 'treasure' ? `<h4 class="mb8 mt12">${L('全服开奖记录', 'All draws')}</h4><div class="list">${G.treasure.rounds.filter(r => r.status === 'drawn').slice(-50).reverse().map(r => { const it = G.treasure.items.find(x => x.id === r.itemId); return `<div class="li">${ava(r.winner, 28, { link: false })}<b class="small">${esc(user(r.winner).nickname)}</b><span class="grow small">${esc(T(gift(it.giftId).name))} ${coin(it.value)}</span><span class="tiny muted">${new Date(r.drawnAt).toLocaleString(I.lang === 'en' ? 'en-GB' : 'zh-CN', { hour12: false })}</span></div>`; }).join('') || `<div class="small muted">—</div>`}</div>` : '';
    modal({ id: 'gSub', cls: 'wide', title: gname(k) + ' · ' + L('我的记录', 'My records'), body: `<div class="rc-list">${rows || `<div class="empty small muted">${L('暂无记录', 'No records yet')}</div>`}</div>${extra}${olderBtn()}` });
  };
  /* 童话奇遇记：我的记录（只看自己；日期时间；下注与开奖都用人物小图） */
  function dwwMyRecords() {
    const G = C.ensureGames(); const mine = G.records.filter(r => r.uid === App.me && r.game === 'dww').slice(-200).reverse();
    const img = id => `<img src="${dwwImg(id)}" alt="">`;
    const sp = { forest: L('森林奇遇', 'Forest'), dream: L('梦幻奇遇', 'Dream'), all: L('童话盛典', 'Gala') };
    const dt = t => { const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
    const row = r => {
      const by = {}; (r.used || []).forEach(b => { by[b.charId] = (by[b.charId] || 0) + b.amount; });
      const net = (r.reward || 0) - (r.cost || 0); const win = r.result && r.result.win ? r.result.win : [];
      return `<div class="mr-row">
        <div class="mr-top"><span class="mr-dt">${dt(r.at)}</span><span class="mr-no">${L('第 ' + num(r.round) + ' 轮', 'Round ' + num(r.round))}</span><b class="mr-net ${net > 0 ? 'up' : net < 0 ? 'down' : ''}">${net > 0 ? '+' : ''}${num(net)}</b></div>
        <div class="mr-mid"><span class="mr-lbl">${L('下注', 'Bet')}</span><div class="mr-bets">${Object.keys(by).map(id => `<span class="mr-b ${win.includes(id) ? 'hit' : ''}">${img(id)}<i>${num(by[id])}</i></span>`).join('')}</div></div>
        <div class="mr-mid"><span class="mr-lbl">${L('开奖', 'Result')}</span><div class="mr-res">${r.result && r.result.type !== 'single' ? `<em>${sp[r.result.type]}</em>` : ''}${win.slice(0, 8).map(img).join('')}</div>
          <span class="mr-sum">${L('投入', 'Bet')} ${num(r.cost || 0)} · ${L('获得', 'Won')} ${num(r.reward || 0)}</span></div>
      </div>`;
    };
    const tot = mine.reduce((s, r) => s + (r.reward || 0) - (r.cost || 0), 0);
    modal({ id: 'gSub', cls: 'dw-rec-modal', title: L('我的记录', 'My records'), body: (mine.length ? `<div class="mr-tot">${L('最近 ' + mine.length + ' 轮合计', 'Last ' + mine.length + ' rounds')} <b class="${tot >= 0 ? 'up' : 'down'}">${tot >= 0 ? '+' : ''}${num(tot)}</b></div><div class="mr-list">${mine.map(row).join('')}</div>` : `<div class="empty">${L('你还没有玩过，选好面额点人物就能下注', 'No records yet')}</div>`) + olderBtn() });
  }
  /* 游戏背包（测试）：在「礼物与背包」中显示 */
  App.gameBagView = () => {
    const ch = (C.ensureGames().carrot.chests || {})[App.me] || 0;
    const chestRow = ch ? `<h4 class="mt16 mb8">${L('可开启道具', 'Openable items')}</h4><div class="bag-list"><div class="bag-row"><img src="${CA}props/chest_closed.png" alt="" style="width:52px;height:52px;object-fit:contain"><div class="grow"><b>${L('克兔藏宝箱', 'Ketu Treasure Chest')}</b><div class="small muted">${L('数量', 'Qty')} ${num(ch)} · ${L('来自克兔挖萝卜丰收值', 'From Carrot Adventure harvest')}</div></div><div class="bag-acts"><button class="btn sm" data-a="bagChest">${ch > 1 ? L('开启（可全部）', 'Open (all)') : L('开启', 'Open')}</button></div></div></div>` : '';
    const b = (C.ensureGames().bag[App.me] || {}); const ks = Object.keys(b).filter(k => b[k] > 0); if (!ks.length) return chestRow;
    const SRC = { yyj_star: ['星星奇遇', 'Stars'], yyj_moon: ['月亮奇遇', 'Moons'], yyj_synth: ['星月合成', 'Fusion'], test_yyj_star: ['测试 · 星星', 'Test · Star'], test_yyj_moon: ['测试 · 月亮', 'Test · Moon'], test_yyj_synth: ['测试 · 合成', 'Test · Fusion'], treasure: ['夺宝乐园', 'Treasure'], gifted: ['他人赠送', 'Gifted'], self: ['自己赠送', 'Self'] };
    return chestRow + `<h4 class="mt16 mb8">${L('游戏奖品', 'Game prizes')} ${testTag()}</h4><div class="bag-list">${ks.map(k => { const [gid, src] = k.split('|'); const g = gift(gid); return `<div class="bag-row">${A.giftArt(g.art, 44)}<div class="grow"><b>${esc(T(g.name))}</b><div class="small muted">${L('数量', 'Qty')} ${b[k]} · ${icon('diamond')}${num(g.price)} · ${L(...(SRC[src] || [src, src]))}</div></div><div class="bag-acts">${String(src).startsWith('test_') ? `<span class="tag-sim">${L('测试，不能送', 'Test only')}</span>` : `<button class="btn sm ghost" data-a="gBagSend" data-k="${k}">${L('赠送', 'Send')}</button>`}</div></div>`; }).join('')}</div>`;
  };
  act.bagChest = () => App.chestPick(() => { const bb = document.getElementById('bagBody'); if (bb && App.bagView) bb.innerHTML = App.bagView(ui.bagTab || 'all'); else App.render(); });
  act.bagChestOld = () => { const CL = window.CaratCloud; if (ui.chestBusy) return; const done = r => { if (!r || r.duplicate) return; App.toast(L(`克兔藏宝箱：获得 ${num(r.reward || 0)} 币币`, `Chest: +${num(r.reward || 0)} coins`), 'ok'); const bb = document.getElementById('bagBody'); if (bb && App.bagView) bb.innerHTML = App.bagView(ui.bagTab || 'all'); else App.render(); };
    if (CL && CL.live) { ui.chestBusy = true; CL.remote('openCarrotChest', App.me, rid()).then(done).catch(e => App.toast(I.errMsg(e), 'err')).finally(() => { ui.chestBusy = false; }); return; } done(once(() => C.openCarrotChest(App.me, rid()))); };
  act.gBagSend = el => {
    const k = el.dataset.k; const pool = [App.me, ...new Set(S().follows.filter(f => f.from === App.me).map(f => f.to))].filter(x => user(x)); let to = null;
    const ov = modal({ id: 'gSub', title: L('赠送游戏奖品', 'Send game prize'), body: `<div class="chips">${pool.map(x => `<button class="to-chip" data-to="${x}">${ava(x, 24, { link: false, frame: false })}<span>${x === App.me ? L('自己', 'Me') : esc(user(x).nickname)}</span></button>`).join('')}</div><p class="tiny muted mt8">${L('与背包礼物相同：对方获得礼物价值 70% 的币币，并增加魅力', 'Same as backpack gifts: the receiver gets 70% of the value in coins and gains charm')}</p>`, foot: `<button class="btn block" id="gbGo">${L('赠送 1 个', 'Send 1')}</button>` });
    ov.querySelectorAll('[data-to]').forEach(b => b.addEventListener('click', () => { to = b.dataset.to; ov.querySelectorAll('[data-to]').forEach(x => x.classList.toggle('on', x === b)); }));
    ov.querySelector('#gbGo').addEventListener('click', () => { if (!to) return toast(I.errMsg({ code: 'NO_RECIPIENT' }), 'err'); if (once(() => C.gameBagSend(App.me, to, k, 1, rid()))) { ov._close(); toast(L('已送出', 'Sent'), 'ok'); App.render(); } });
  };
})();
