/* 克拉金转账 + DC 代充中心（玩家端）—— 2026-11-29
   交易一律等服务器确认后才显示成功（服务器检查身份、权限、余额、黑名单、额度）；同一次提交用同一个请求编号，网络重试不会重复扣。 */
(function () {
  'use strict';
  const C = window.CaratStore, A = window.CaratArt, I = window.CaratI18n, App = window.App;
  const { esc, user, meU, num, rid, fullTime, ava, back, L, icon, toast, modal, closeAll, go } = Object.assign({}, App, { go: App.go });
  const S = () => C.S; const ui = App.ui, act = App.actions, P = App.pages;
  const RM = c => 'RM' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sRM = c => (c < 0 ? '−' : '+') + RM(c);
  const toCents = v => { v = String(v || '').trim().replace(/,/g, ''); if (!/^\d+(\.\d{1,2})?$/.test(v)) return null; const [a, b = ''] = v.split('.'); return +a * 100 + +(b + '00').slice(0, 2); };
  const dateStr = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const KETU = 'assets/stickers/ketu_happy.webp', GEM = 'assets/games/treasure/ui/gem.png';

  // 服务器确认的交易（线上）；本机测试版直接执行
  function srv(fn, args) { const CL = window.CaratCloud; if (CL && CL.live) return CL.remote(fn, ...args); try { return Promise.resolve(C[fn](...args)); } catch (e) { return Promise.reject(e); } }

  /* ---------- DC 认证标识（克兔认证：翡翠水晶 + 奶油兔耳 + 香槟金边 + DC） ---------- */
  const DC_SVG = '<svg viewBox="0 0 44 40" aria-hidden="true"><path d="M13 13 C10 4 12 0 15 1 C18 2 18 8 17 13Z" fill="#FFF8EC" stroke="#D9B66A" stroke-width="1.4"/><path d="M31 13 C34 4 32 0 29 1 C26 2 26 8 27 13Z" fill="#FFF8EC" stroke="#D9B66A" stroke-width="1.4"/><path d="M14.5 10 C13.6 6 14.4 3.4 15.4 3.6" stroke="#F6C9CF" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M29.5 10 C30.4 6 29.6 3.4 28.6 3.6" stroke="#F6C9CF" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M8 18 L13 11.5 H31 L36 18 L22 38Z" fill="#7DBE95" stroke="#D9B66A" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 18 H36 M13 11.5 L17 18 L22 38 L27 18 L31 11.5 M17 18 L22 11.5 L27 18" stroke="#E9F6EC" stroke-width="1" fill="none" opacity=".85"/><rect x="11" y="16.5" width="22" height="10.5" rx="5.25" fill="#FFFDF5" stroke="#D9B66A" stroke-width="1"/><text x="22" y="24.6" text-anchor="middle" font-size="8.4" font-weight="900" fill="#3E6B4E" font-family="Arial,sans-serif">DC</text></svg>';
  App.dcBadge = (id, big) => C.dcActive && C.dcActive(id) ? `<span class="dc-badge ${big ? 'big' : ''}" data-a="dcBadgeInfo" title="${L('官方认证 DC', 'Official DC')}">${DC_SVG}</span>` : '';
  act.dcBadgeInfo = () => modal({ id: 'dcInfo', cls: 'dc-modal', title: L('官方认证 DC', 'Official DC'), body: `<div class="dc-info"><span class="dc-badge xl">${DC_SVG}</span><p>${L('DC 是克拉岛官方授权的代充身份，可以使用代充额度为玩家发放币币。', 'A DC is an officially authorised top-up agent who can issue coins to players using their top-up quota.')}</p><p class="tiny muted">${L('认证只代表该玩家拥有平台代充权限，不代表平台为私人交易提供担保。所有交易仅限平台内虚拟资产，请勿进行真实付款或平台外现金交易。', 'The badge only means this player has top-up permission. The platform does not guarantee private deals. Only in-app virtual assets — never pay real money or trade cash outside the app.')}</p></div>`, foot: `<button class="btn block" data-a="closeModal">${L('知道了', 'Got it')}</button>` });

  /* ---------- 规则说明（第一次使用转账 / DC 时显示） ---------- */
  const RULES = () => [
    L('克拉金及币币属于平台虚拟资产，不具有真实现金价值。', 'Carat Gold and coins are in-app virtual assets with no real cash value.'),
    L('不支持真实现金提现及真实货币交易。', 'No real cash withdrawals or real-money trading.'),
    L('请仔细确认收款对象（UID）及交易金额。', 'Check the receiver (UID) and amount carefully.'),
    L('转账成功后不可自行撤销。', 'Transfers cannot be undone once successful.'),
    L('DC 资格不代表平台对私人交易提供担保。', 'DC status is not a platform guarantee for private deals.'),
    L('平台不提供私人交易资金托管及自动赔偿。', 'No escrow or automatic compensation for private deals.'),
    L('玩家之间的私人交易纠纷原则上由双方自行处理。', 'Disputes between players are handled by the players themselves.'),
    L('平台仍会处理自身系统错误及账户安全问题。', 'The platform still handles its own system errors and account security.'),
    L('涉及欺诈或违规交易，Super Admin 可以暂停相关功能或撤销 DC 资格。', 'Fraud or rule-breaking may lead to suspended features or DC revocation.'),
    L('请勿进行真实付款、借贷或平台外现金交易（平台有未成年玩家）。', 'Never pay real money, lend, or trade cash outside the app (minors use this app).')];
  function rulesOnce(key, then) {
    let seen = false; try { seen = localStorage.getItem('carat_rules_' + key + '_' + App.me) === '1'; } catch (e) { /* 读不到就每次显示 */ }
    if (seen) return then();
    const ov = modal({ id: 'xRules', cls: 'dc-modal', title: L('交易须知', 'Before you trade'), body: `<ol class="x-rules">${RULES().map(r => `<li>${r}</li>`).join('')}</ol>`, foot: `<button class="btn block" id="xRulesOk">${L('我已了解', 'I understand')}</button>` });
    ov.querySelector('#xRulesOk').addEventListener('click', () => { try { localStorage.setItem('carat_rules_' + key + '_' + App.me, '1'); } catch (e) { /* 忽略 */ } ov._close(); then(); });
  }
  act.showTradeRules = () => modal({ id: 'xRules', cls: 'dc-modal', title: L('交易须知', 'Trading rules'), body: `<ol class="x-rules">${RULES().map(r => `<li>${r}</li>`).join('')}</ol>`, foot: `<button class="btn block" data-a="closeModal">${L('知道了', 'Got it')}</button>` });

  /* ---------- 钱包首页（两个钱包分开：克拉金 = 香槟金、币币 = 翡翠绿） ---------- */
  App.walletCards = () => { const u = meU(); const dc = C.dcView && C.dcView(App.me);
    return `<section class="w2">
      <div class="w2-card gold"><img class="w2-deco" src="${KETU}" alt=""><div class="w2-top"><span class="w2-ic">${icon('wallet')}</span><span>${L('克拉金钱包', 'Carat Gold')}</span><span class="w2-unit">RM</span></div>
        <b class="w2-bal num">${RM(u.rmCents)}</b>
        <div class="w2-acts"><button data-a="go" data-to="xfer"><span>${icon('swap')}</span>${L('转账', 'Transfer')}</button><button data-a="go" data-to="xferlog"><span>${icon('log')}</span>${L('转账记录', 'Transfers')}</button><button data-a="openRecharge"><span>${icon('plus')}</span>${L('充值', 'Top up')}</button><button data-a="walletBill" data-k="rm"><span>${icon('task')}</span>${L('账单记录', 'Bills')}</button></div></div>
      <div class="w2-card jade"><img class="w2-deco" src="${GEM}" alt=""><div class="w2-top"><span class="w2-ic">${icon('diamond')}</span><span>${L('币币钱包', 'Coins')}</span><span class="w2-unit">Carat</span></div>
        <b class="w2-bal num">${num(u.coins)}</b>
        <div class="w2-acts"><button data-a="openRecharge"><span>${icon('plus')}</span>${L('充值', 'Top up')}</button><button data-a="openWithdraw"><span>${icon('swap')}</span>${L('内部提现', 'Withdraw')}</button><button data-a="walletBill" data-k="coin"><span>${icon('task')}</span>${L('账单记录', 'Bills')}</button><button data-a="openRedeem"><span>${icon('ticket')}</span>${L('兑换码', 'Code')}</button></div></div>
      ${dc && dc.status !== 'revoked' ? `<button class="w2-dc" data-a="go" data-to="dc">${App.dcBadge(App.me) || `<span class="dc-badge">${DC_SVG}</span>`}<span class="grow"><b>${L('DC 代充中心', 'DC Center')}</b><i>${L('代充额度不是个人余额，不能消费', 'Quota is not spendable balance')}</i></span>›</button>` : ''}
    </section>`; };
  act.walletBill = el => { ui.walletTab = el.dataset.k; ui.ledgerCat = 'all'; const s = document.querySelector('.w-bill'); if (s) { App.render(); setTimeout(() => { const b = document.querySelector('.w-bill'); b && b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); } };

  /* ---------- 转账 ---------- */
  function friends() { const me = App.me; return S().follows.filter(f => f.from === me && C.isFriend(me, f.to)).map(f => f.to).filter((v, i, a) => a.indexOf(v) === i && S().users[v]); }
  const blocked = id => (S().blacklist[App.me] || []).includes(id) || (S().blacklist[id] || []).includes(App.me);
  function whoCard(id, extra) { const u = user(id); return `<div class="x-who">${ava(id, 46)}<div class="grow"><b>${esc(u.nickname)} ${App.dcBadge(id)}</b><span class="tiny muted">UID: ${esc(u.displayId)}</span></div>${extra || ''}</div>`; }
  P.xfer = {
    tab: 'me', title: () => L('克拉金转账', 'Transfer'),
    render() {
      const x = ui.xfer = ui.xfer || { mode: 'friend', to: null, req: rid() }; const u = meU(); const fr = friends();
      const to = x.to && S().users[x.to] ? x.to : null;
      return `<div class="page xfer-page">${back(L('克拉金转账', 'Transfer Carat Gold'), `<button class="icon-btn" data-a="go" data-to="xferlog" title="${L('转账记录', 'Records')}">${icon('log')}</button>`)}
        <div class="x-grid">
          <section class="x-bal"><img src="${KETU}" alt=""><div><span>${L('可用克拉金', 'Available')}</span><b class="num">${RM(u.rmCents)}</b><i>${L('手续费 RM0 · 立即到账 · 不可撤销', 'Fee RM0 · instant · irreversible')}</i></div></section>
          <section class="x-card">
            <div class="x-h">① ${L('选择收款人', 'Choose receiver')}</div>
            ${to ? whoCard(to, `<button class="btn xs ghost" data-a="xferClear">${L('更换', 'Change')}</button>`) : `
              <div class="seg x-seg"><button class="${x.mode === 'friend' ? 'on' : ''}" data-a="xferMode" data-k="friend">${L('好友', 'Friends')}</button><button class="${x.mode === 'uid' ? 'on' : ''}" data-a="xferMode" data-k="uid">${L('UID 搜索', 'Search UID')}</button></div>
              ${x.mode === 'uid' ? `<div class="x-search"><input class="input" id="xUid" inputmode="numeric" placeholder="${L('输入对方的 UID（准确）', 'Exact UID')}" value="${esc(x.q || '')}" data-enter="xferFind"><button class="btn" data-a="xferFind">${L('搜索', 'Search')}</button></div>${x.found === false ? `<div class="empty small">${L('找不到这个 UID', 'No player with this UID')}</div>` : x.found ? `<div class="x-list">${pickRow(x.found)}</div>` : ''}`
              : `<div class="x-list">${fr.length ? fr.map(pickRow).join('') : `<div class="empty small">${L('还没有好友（互相关注就是好友）。也可以用 UID 搜索。', 'No friends yet (mutual follows). You can also search by UID.')}</div>`}</div>`}`}
          </section>
          <section class="x-card">
            <div class="x-h">② ${L('转账金额', 'Amount')}</div>
            <label class="x-amt"><span>RM</span><input id="xAmt" inputmode="decimal" placeholder="0.00" value="${esc(x.amt || '')}" data-input="xferAmt"></label>
            <div class="chips">${[1000, 5000, 10000, 50000].map(c => `<button class="chip" data-a="xferQuick" data-v="${c}">${RM(c)}</button>`).join('')}<button class="chip" data-a="xferQuick" data-v="${u.rmCents}">${L('全部', 'All')}</button></div>
            <div class="x-h mt12">③ ${L('备注（选填）', 'Note (optional)')}</div>
            <input class="input" id="xNote" maxlength="30" placeholder="${L('最多 30 个字', 'Max 30 characters')}" value="${esc(x.note || '')}" data-input="xferNote">
            <div class="x-sum" id="xSum">${sumLine()}</div>
            <button class="btn lg block mt12 x-go" data-a="xferGo">${L('确认转账', 'Transfer')}</button>
            <p class="tiny muted center mt8">${L('克拉金是平台虚拟资产，不能真实提现。', 'Carat Gold is a virtual in-app asset.')} <a data-a="showTradeRules">${L('交易须知', 'Rules')}</a></p>
          </section>
        </div></div>`;
    },
    after(arg, changed) { if (changed) rulesOnce('xfer', () => {}); }
  };
  function pickRow(id) { const u = user(id); const bl = blocked(id); return `<button class="x-pick" data-a="xferPick" data-id="${id}" ${bl ? 'disabled' : ''}>${ava(id, 40)}<span class="grow"><b>${esc(u.nickname)} ${App.dcBadge(id)}</b><i>UID: ${esc(u.displayId)}${bl ? ' · ' + L('黑名单，不能转账', 'blocked') : ''}</i></span>${icon('next')}</button>`; }
  function sumLine() { const x = ui.xfer || {}; const c = toCents(x.amt); const bal = meU().rmCents;
    if (c == null) return `<span class="muted">${L('手续费 RM0.00', 'Fee RM0.00')}</span>`;
    return `<span>${L('手续费', 'Fee')} <b>RM0.00</b></span><span>${L('转账后余额', 'Balance after')} <b class="${c > bal ? 'amt-neg' : ''}">${c > bal ? L('余额不足', 'Not enough') : RM(bal - c)}</b></span>`; }
  act.xferMode = el => { ui.xfer.mode = el.dataset.k; App.render(); };
  act.xferPick = el => { ui.xfer.to = el.dataset.id; ui.xfer.found = null; App.render(); };
  act.xferClear = () => { ui.xfer.to = null; App.render(); };
  act.xferFind = () => { const v = (document.getElementById('xUid') || {}).value || ''; ui.xfer.q = v.trim(); const u = Object.values(S().users).find(x => x.displayId === ui.xfer.q && x.status !== 'deleted');
    ui.xfer.found = u && u.id !== App.me ? u.id : false; if (u && u.id === App.me) toast(I.errMsg({ code: 'XFER_SELF' }), 'err'); App.render(); };
  act.xferAmt = el => { ui.xfer.amt = el.value; const s = document.getElementById('xSum'); if (s) s.innerHTML = sumLine(); };
  act.xferNote = el => { ui.xfer.note = el.value; };
  act.xferQuick = el => { ui.xfer.amt = (+el.dataset.v / 100).toFixed(2); App.render(); };
  act.xferGo = () => { const x = ui.xfer; if (!x || !x.to) return toast(L('请先选择收款人', 'Choose a receiver first'), 'err');
    x.amt = (document.getElementById('xAmt') || {}).value || x.amt; x.note = (document.getElementById('xNote') || {}).value || '';
    const c = toCents(x.amt); if (c == null || c < 1) return toast(I.errMsg({ code: 'XFER_MIN' }), 'err'); if (c > meU().rmCents) return toast(I.errMsg({ code: 'INSUFFICIENT_RM' }), 'err');
    if (blocked(x.to)) return toast(I.errMsg({ code: 'XFER_BLOCKED' }), 'err');
    const note = x.note.trim(); if ([...note].length > 30) return toast(I.errMsg({ code: 'NOTE_TOO_LONG' }), 'err');
    const ov = modal({ id: 'xConfirm', cls: 'dc-modal', title: L('确认转账', 'Confirm transfer'), body: `${whoCard(x.to)}
      <div class="x-rows"><div><span>${L('转账金额', 'Amount')}</span><b class="x-big">${RM(c)}</b></div><div><span>${L('手续费', 'Fee')}</span><b>RM0.00</b></div><div><span>${L('转账后你的余额', 'Your balance after')}</span><b>${RM(meU().rmCents - c)}</b></div>${note ? `<div><span>${L('备注', 'Note')}</span><b>${esc(note)}</b></div>` : ''}</div>
      <div class="x-warn">${icon('info')} ${L('转账成功后立即到账，不可撤销。请确认对方 UID 正确。', 'Transfers arrive instantly and cannot be undone. Check the UID.')}</div>`,
      foot: `<div class="row gap8"><button class="btn ghost grow" data-a="closeModal">${L('取消', 'Cancel')}</button><button class="btn grow" id="xOk">${L('确认转账', 'Transfer')}</button></div>` });
    const okB = ov.querySelector('#xOk'); okB.addEventListener('click', () => { if (okB.disabled) return; okB.disabled = true; okB.textContent = L('处理中…', 'Processing…');
      srv('transferRm', [App.me, x.to, c, note, x.req]).then(r => { ov._close(); const to = x.to; ui.xfer = { mode: x.mode, to: null, req: rid() }; App.render(); xferDone(r, to, c, note); })
        .catch(e => { okB.disabled = false; okB.textContent = L('确认转账', 'Transfer'); toast(I.errMsg(e), 'err'); }); }); };
  function xferDone(r, to, c, note) {
    const ov = modal({ id: 'xDone', cls: 'dc-modal x-done', body: `<div class="x-ok"><div class="x-ok-ic"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27 L23 34 L38 18"/></svg></div><h3>${L('转账成功', 'Transfer sent')}</h3><b class="x-big">${RM(c)}</b></div>
      ${whoCard(to)}<div class="x-rows"><div><span>${L('交易编号', 'Transaction no.')}</span><b class="mono copy" data-a="copyId" data-v="${esc(r.no || '')}">${esc(r.no || '—')} ${icon('log')}</b></div><div><span>${L('交易时间', 'Time')}</span><b>${fullTime(r.at || Date.now())}</b></div>${note ? `<div><span>${L('备注', 'Note')}</span><b>${esc(note)}</b></div>` : ''}</div>`,
      foot: `<div class="row gap8"><button class="btn ghost grow" id="xDet">${L('查看交易详情', 'Details')}</button><button class="btn grow" data-a="closeModal">${L('完成', 'Done')}</button></div>` });
    ov.querySelector('#xDet').addEventListener('click', () => { ov._close(); const e = S().ledger.find(x => x.userId === App.me && x.cat === 'xfer_out' && x.meta && x.meta.no === r.no); if (e) xferDetail(e); else go('xferlog'); });
  }

  /* ---------- 转账记录（永久保存，只能看自己的） ---------- */
  function myXfers() { return S().ledger.filter(e => e.userId === App.me && (e.cat === 'xfer_in' || e.cat === 'xfer_out')).slice().reverse(); }
  P.xferlog = {
    tab: 'me', title: () => L('转账记录', 'Transfer records'),
    render() {
      const f = ui.xlog = ui.xlog || { dir: 'all', from: '', to: '', month: dateStr(Date.now()).slice(0, 7) };
      const all = myXfers(); const inMonth = all.filter(e => dateStr(e.at).slice(0, 7) === f.month);
      const mIn = inMonth.filter(e => e.amount > 0).reduce((a, e) => a + e.amount, 0), mOut = inMonth.filter(e => e.amount < 0).reduce((a, e) => a - e.amount, 0);
      const list = all.filter(e => (f.dir === 'all' || (f.dir === 'in' ? e.amount > 0 : e.amount < 0)) && (!f.from || dateStr(e.at) >= f.from) && (!f.to || dateStr(e.at) <= f.to));
      return `<div class="page xlog-page">${back(L('克拉金转账记录', 'Transfer records'), `<button class="btn sm" data-a="go" data-to="xfer">${icon('swap')} ${L('转账', 'Transfer')}</button>`)}
        <section class="x-month"><label>${L('月份', 'Month')} <input type="month" class="input sm" value="${f.month}" data-change="xlogMonth"></label><div><span>${L('本月转入', 'In')}</span><b class="amt-pos">${sRM(mIn)}</b></div><div><span>${L('本月转出', 'Out')}</span><b class="amt-neg">${sRM(-mOut)}</b></div><div><span>${L('笔数', 'Count')}</span><b>${inMonth.length}</b></div></section>
        <section class="x-filter"><div class="seg">${[['all', '全部', 'All'], ['in', '转入', 'In'], ['out', '转出', 'Out']].map(([k, z, e]) => `<button class="${f.dir === k ? 'on' : ''}" data-a="xlogDir" data-k="${k}">${L(z, e)}</button>`).join('')}</div>
          <label>${L('从', 'From')} <input type="date" class="input sm" value="${f.from}" data-change="xlogFrom"></label><label>${L('到', 'To')} <input type="date" class="input sm" value="${f.to}" data-change="xlogTo"></label>${f.from || f.to ? `<button class="chip" data-a="xlogClear">${L('清除日期', 'Clear')}</button>` : ''}</section>
        <section class="x-table"><div class="x-tr x-th"><span>${L('对方', 'Counterparty')}</span><span>${L('金额', 'Amount')}</span><span>${L('备注', 'Note')}</span><span>${L('交易前 → 后', 'Before → after')}</span><span>${L('时间 / 编号', 'Time / No.')}</span></div>
          ${list.map(xRow).join('') || `<div class="empty small">${L('暂无转账记录', 'No transfers yet')}</div>`}</section>
        <p class="tiny muted center">${L('所有转账记录永久保存，不能删除；备注提交后不能修改。', 'Records are permanent; notes cannot be edited.')}</p></div>`;
    }
  };
  function xRow(e) { const m = e.meta || {}; const other = e.amount > 0 ? m.from : m.to; const ou = user(other); const before = e.balanceAfter - e.amount;
    return `<button class="x-tr" data-a="xlogOpen" data-id="${e.id}"><span class="x-who2">${ava(other, 34)}<span><b>${esc(ou.nickname)} ${App.dcBadge(other)}</b><i>${e.amount > 0 ? L('转入 · 来自', 'In · from') : L('转出 · 给', 'Out · to')} UID ${esc(ou.displayId)}</i></span></span>
      <span class="num ${e.amount > 0 ? 'amt-pos' : 'amt-neg'} x-amt2">${sRM(e.amount)}</span><span class="x-note">${esc(m.note || '—')}</span><span class="tiny">${RM(before)} → ${RM(e.balanceAfter)}</span><span class="tiny muted">${fullTime(e.at)}<br><span class="mono">${esc(m.no || '')}</span> · ${L('成功', 'Done')}</span></button>`; }
  function xferDetail(e) { const m = e.meta || {}; const other = e.amount > 0 ? m.from : m.to;
    modal({ id: 'xDet', cls: 'dc-modal', title: L('交易详情', 'Transaction'), body: `${whoCard(other)}<div class="x-rows">
      <div><span>${L('方向', 'Direction')}</span><b>${e.amount > 0 ? L('转入', 'Incoming') : L('转出', 'Outgoing')}</b></div><div><span>${L('金额', 'Amount')}</span><b class="${e.amount > 0 ? 'amt-pos' : 'amt-neg'}">${sRM(e.amount)}</b></div>
      <div><span>${L('交易编号', 'No.')}</span><b class="mono copy" data-a="copyId" data-v="${esc(m.no || '')}">${esc(m.no || '')} ${icon('log')}</b></div><div><span>${L('时间', 'Time')}</span><b>${fullTime(e.at)}</b></div><div><span>${L('状态', 'Status')}</span><b class="amt-pos">${L('成功', 'Successful')}</b></div>
      <div><span>${L('备注', 'Note')}</span><b>${esc(m.note || '—')}</b></div><div><span>${L('交易前余额', 'Balance before')}</span><b>${RM(e.balanceAfter - e.amount)}</b></div><div><span>${L('交易后余额', 'Balance after')}</span><b>${RM(e.balanceAfter)}</b></div></div>`,
      foot: `<button class="btn block" data-a="closeModal">${L('好的', 'OK')}</button>` }); }
  act.xlogOpen = el => { const e = S().ledger.find(x => x.id === el.dataset.id); if (e) xferDetail(e); };
  act.xlogDir = el => { ui.xlog.dir = el.dataset.k; App.render(); };
  act.xlogFrom = el => { ui.xlog.from = el.value; App.render(); };
  act.xlogTo = el => { ui.xlog.to = el.value; App.render(); };
  act.xlogMonth = el => { ui.xlog.month = el.value || dateStr(Date.now()).slice(0, 7); App.render(); };
  act.xlogClear = () => { ui.xlog.from = ''; ui.xlog.to = ''; App.render(); };

  /* ---------- DC 代充中心 ---------- */
  const myRecs = kind => (S().dcRecs || []).filter(r => r.dc === App.me && r.kind === kind);
  function dcStats() { const now = Date.now(), tp = myRecs('topup'); const day = C.mytYmd(now), mon = C.mytMonth(now); const wk = now - 7 * 86400000;
    const sum = (a, f) => a.reduce((x, r) => x + (f(r) || 0), 0);
    return { today: sum(tp.filter(r => C.mytYmd(r.at) === day), r => r.coins), week: sum(tp.filter(r => r.at >= wk), r => r.coins), month: sum(tp.filter(r => C.mytMonth(r.at) === mon), r => r.coins), total: sum(tp, r => r.coins), reward: sum(tp, r => r.reward), count: tp.length }; }
  P.dc = {
    tab: 'me', title: () => L('DC 代充中心', 'DC Center'),
    render() {
      const v = C.dcView(App.me); if (!v || v.status === 'revoked') return `<div class="page">${back(L('DC 代充中心', 'DC Center'))}<div class="empty">${L('只有官方授权的 DC 可以使用代充中心。', 'Only official DCs can use the DC Center.')}</div></div>`;
      const st = dcStats(); const usedPct = v.base ? Math.min(100, Math.round((v.base - v.free) / v.base * 100)) : 0; const u = meU();
      const nd = new Date(v.nextGrant); const next = L(`${nd.getMonth() + 1} 月 1 日 00:00 刷新`, `Refreshes ${nd.getDate()}/${nd.getMonth() + 1} 00:00`);
      return `<div class="page dc-page">${back(L('DC 专属中心', 'DC Center'), `<button class="icon-btn" data-a="dcRules" title="${L('规则', 'Rules')}">?</button>`)}
        ${v.status === 'paused' ? `<div class="dc-paused">${icon('info')} ${L('你的 DC 资格已被暂停，暂时不能代充。如有疑问请联系官方。', 'Your DC status is paused — top-ups are disabled.')}</div>` : ''}
        <div class="dc-grid">
          <section class="dc-me">${ava(App.me, 64)}<div class="grow"><b>${esc(u.nickname)}</b><span class="dc-tag">${App.dcBadge(App.me) || `<span class="dc-badge">${DC_SVG}</span>`} ${L('官方认证代充', 'Official DC')}</span><i>UID: ${esc(u.displayId)}</i></div><span class="dc-ok ${v.status}">${v.status === 'active' ? '✓ ' + L('资格有效', 'Active') : L('已暂停', 'Paused')}</span></section>
          <section class="dc-quota"><span class="dc-q-t">${L('当前可用代充总额度', 'Available quota')}</span><b class="dc-q-n num">${num(v.total)} <small>${L('币币', 'coins')}</small></b>
            <div class="dc-q-split"><div>${icon('gift')}<span>${L('剩余免费额度', 'Free left')}</span><b class="num">${num(v.free)}</b></div><div>${icon('coin')}<span>${L('剩余自费额度', 'Paid left')}</span><b class="num">${num(v.paid)}</b></div></div></section>
          <section class="dc-month"><div class="row between"><b>${icon('gift')} ${L('本月免费额度', 'Free quota this month')}</b><span class="tiny">${v.grantOn ? next : L('每月发放已暂停', 'Monthly grant paused')}</span></div>
            <div class="row between tiny"><span><b class="num">${num(v.free)}</b> / ${num(v.base)}</span><span>${L('已使用', 'Used')} ${usedPct}%</span></div><div class="dc-bar"><i style="width:${usedPct}%"></i></div></section>
          <section class="dc-stats">${[[L('今日代充', 'Today'), st.today], [L('本周代充', '7 days'), st.week], [L('本月代充', 'This month'), st.month], [L('累计代充', 'All time'), st.total], [L('累计奖励', 'Rewards'), st.reward]].map(([t, n]) => `<div><span>${t}</span><b class="num">${num(n)}</b></div>`).join('')}<p class="tiny muted">${L('以上为币币数量；如显示 RM 仅为汇率换算参考，不代表平台核实的实际收款。', 'Shown in coins; any RM figure is only a rate reference, not verified income.')}</p></section>
          <section class="dc-acts"><button class="dc-big" data-a="go" data-to="dctop" ${v.status === 'active' ? '' : 'disabled'}><span>${icon('coin')}</span><b>${L('为玩家代充', 'Top up a player')}</b><i>${L('输入 UID 与币币数量', 'Enter UID and amount')}</i></button>
            <button class="dc-big gold" data-a="dcBuyOpen" ${v.status === 'active' ? '' : 'disabled'}><span>${icon('shop')}</span><b>${L('购买自费额度', 'Buy quota')}</b><i>RM1 = ${C.DC_BUY_RATE} ${L('额度', 'quota')}</i></button></section>
          <section class="dc-links">${[['topup', 'task', '代充记录', 'Top-up records'], ['reward', 'gift', '10% 奖励记录', '10% rewards'], ['buy', 'shop', '额度购买记录', 'Quota purchases'], ['rules', 'shield', 'DC 规则说明', 'DC rules']].map(([k, ic, z, e]) => `<button data-a="${k === 'rules' ? 'dcRules' : 'dcLog'}" data-k="${k}">${icon(ic)}<span>${L(z, e)}</span>${icon('next')}</button>`).join('')}</section>
        </div></div>`;
    },
    after(arg, changed) { if (changed) rulesOnce('dc', () => {}); }
  };
  act.dcRules = () => modal({ id: 'dcR', cls: 'dc-modal', title: L('DC 规则说明', 'DC rules'), body: `<ol class="x-rules">
    <li>${L(`代充汇率统一为 RM1 = ${C.DC_RATE} 币币，DC 不能自行修改。`, `Top-up rate is fixed at RM1 = ${C.DC_RATE} coins.`)}</li>
    <li>${L('流程：玩家私聊你 → 双方确认数量 → 玩家用「克拉金转账」转给你 → 你自己在钱包转账记录确认收到 → 在这里为玩家代充。', 'Flow: player messages you → agree amount → player transfers Carat Gold to you → you confirm in your wallet transfer records → top up here.')}</li>
    <li>${L('系统不会自动核对转账，也不会从玩家或你的克拉金再扣一次。请一定先确认收到款项。', 'Transfers are not matched automatically — confirm payment yourself first.')}</li>
    <li>${L('每月 1 日 00:00（马来西亚时间）自动获得 1,000,000 免费额度；上月没用完的作废，不累积。', 'Every 1st at 00:00 (MYT) you get 1,000,000 free quota; unused free quota expires.')}</li>
    <li>${L(`免费额度不够时，可以用自己的克拉金买自费额度：RM1 = ${C.DC_BUY_RATE} 额度，永久有效。`, `Buy paid quota with Carat Gold: RM1 = ${C.DC_BUY_RATE}, never expires.`)}</li>
    <li>${L('每次代充先扣免费额度，不够再扣自费额度。', 'Free quota is used first, then paid quota.')}</li>
    <li>${L('玩家拿到完整币币；你另外获得 10% 奖励（平台发放，进入你的币币钱包）。', 'The player gets the full coins; you get a 10% reward from the platform.')}</li>
    <li>${L('代充额度不是个人余额：不能消费、送礼、兑换、玩游戏或转给别人。', 'Quota is not balance: it cannot be spent, gifted, exchanged, played or transferred.')}</li>
    <li>${L('不能给自己的账户代充。', 'You cannot top up your own account.')}</li>
    <li>${L('资格被撤销时：免费额度收回，剩余自费额度按原购买汇率退回克拉金，已得奖励不追回。', 'If revoked: free quota is removed, remaining paid quota is refunded at its purchase rate, rewards are kept.')}</li></ol>${''}<button class="chip mt8" data-a="showTradeRules">${L('交易须知', 'Trading rules')} ›</button>`, foot: `<button class="btn block" data-a="closeModal">${L('知道了', 'Got it')}</button>` });

  // 购买自费额度
  act.dcBuyOpen = () => { const req = rid(); const u = meU();
    const ov = modal({ id: 'dcBuy', cls: 'dc-modal', title: L('购买自费额度', 'Buy paid quota'), body: `<p class="small muted" style="margin-top:0">${L(`用你的克拉金购买：RM1 = ${C.DC_BUY_RATE} 代充额度，永久有效。`, `Pay with Carat Gold: RM1 = ${C.DC_BUY_RATE} quota, never expires.`)}</p>
      <label class="x-amt"><span>RM</span><input id="dbAmt" inputmode="decimal" placeholder="0.00"></label><div class="chips">${[10000, 50000, 100000].map(c => `<button class="chip" data-v="${c}">${RM(c)}</button>`).join('')}</div>
      <div class="x-rows" id="dbSum"></div>`, foot: `<button class="btn block" id="dbGo" disabled>${L('确认购买', 'Buy')}</button>` });
    const inp = ov.querySelector('#dbAmt'), go_ = ov.querySelector('#dbGo');
    const draw = () => { const c = toCents(inp.value); const v = C.dcView(App.me); const ok = c != null && c >= 1 && c <= u.rmCents; go_.disabled = !ok;
      ov.querySelector('#dbSum').innerHTML = c == null ? '' : `<div><span>${L('获得额度', 'Quota')}</span><b class="num">${num(c * C.DC_BUY_RATE / 100)}</b></div><div><span>${L('购买后自费额度', 'Paid quota after')}</span><b class="num">${num(v.paid + c * C.DC_BUY_RATE / 100)}</b></div><div><span>${L('扣除克拉金', 'Carat Gold')}</span><b class="${c > u.rmCents ? 'amt-neg' : ''}">${RM(c)}${c > u.rmCents ? ' · ' + L('余额不足', 'not enough') : ''}</b></div>`; };
    inp.addEventListener('input', draw); ov.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { inp.value = (+b.dataset.v / 100).toFixed(2); draw(); }));
    go_.addEventListener('click', () => { const c = toCents(inp.value); if (c == null) return; go_.disabled = true; go_.textContent = L('处理中…', 'Processing…');
      srv('dcBuy', [App.me, c, req]).then(r => { ov._close(); toast(L('购买成功，自费额度 +', 'Bought quota +') + num(r.quota), 'ok'); App.render(); }).catch(e => { go_.disabled = false; go_.textContent = L('确认购买', 'Buy'); toast(I.errMsg(e), 'err'); }); }); };

  // 执行代充
  P.dctop = {
    tab: 'me', title: () => L('为玩家代充', 'Top up a player'),
    render() {
      const v = C.dcView(App.me); if (!v || v.status !== 'active') return `<div class="page">${back(L('为玩家代充', 'Top up'))}<div class="empty">${L('你的 DC 资格目前不能代充。', 'Your DC status cannot top up right now.')}</div></div>`;
      const t = ui.dct = ui.dct || { q: '', to: null, coins: '', rm: '', req: rid() };
      return `<div class="page dct-page">${back(L('为玩家代充', 'Top up a player'))}
        <div class="x-grid">
          <section class="x-card"><div class="x-h">① ${L('目标玩家 UID', 'Player UID')}</div>
            ${t.to ? whoCard(t.to, `<button class="btn xs ghost" data-a="dctClear">${L('更换', 'Change')}</button>`) : `<div class="x-search"><input class="input" id="dctUid" inputmode="numeric" placeholder="${L('输入玩家 UID', 'Player UID')}" value="${esc(t.q)}" data-enter="dctFind"><button class="btn" data-a="dctFind">${L('搜索', 'Search')}</button></div>${t.miss ? `<div class="empty small">${L('找不到这个 UID', 'No player with this UID')}</div>` : ''}`}
          </section>
          <section class="x-card"><div class="x-h">② ${L('代充数量（两个框会自动换算）', 'Amount (linked)')}</div>
            <div class="dct-two"><label class="x-amt"><span>RM</span><input id="dctRm" inputmode="decimal" placeholder="0.00" value="${esc(t.rm)}" data-input="dctRm"></label><span class="dct-eq">=</span><label class="x-amt jade"><span>${icon('diamond')}</span><input id="dctCoins" inputmode="numeric" placeholder="0" value="${esc(t.coins)}" data-input="dctCoins"></label></div>
            <p class="tiny muted">${L(`汇率 RM1 = ${C.DC_RATE} 币币。RM 只是换算参考，不代表系统已收到款项。`, `RM1 = ${C.DC_RATE} coins. RM is only a reference, not a payment record.`)}</p>
            <div class="x-rows" id="dctSum">${dctSum()}</div>
            <button class="btn lg block mt12" data-a="dctGo">${L('确认代充', 'Top up')}</button></section>
        </div></div>`;
    }
  };
  function dctCalc() { const t = ui.dct || {}; const n = +String(t.coins || '').replace(/,/g, ''); const v = C.dcView(App.me) || { free: 0, paid: 0, total: 0 };
    if (!Number.isInteger(n) || n < 1) return null; const useFree = Math.min(v.free, n), usePaid = n - useFree; return { n, useFree, usePaid, reward: Math.floor(n * C.DC_REWARD_PCT / 100), left: v.total - n, low: n > v.total }; }
  function dctSum() { const k = dctCalc(); if (!k) return `<div><span>${L('可用额度', 'Quota')}</span><b class="num">${num((C.dcView(App.me) || {}).total || 0)}</b></div>`;
    return `<div><span>${L('玩家获得', 'Player receives')}</span><b class="num">${num(k.n)} ${L('币币', 'coins')}</b></div><div><span>${L('本次使用免费额度', 'Free quota used')}</span><b class="num">${num(k.useFree)}</b></div><div><span>${L('本次使用自费额度', 'Paid quota used')}</span><b class="num">${num(k.usePaid)}</b></div><div><span>${L('预计 10% 奖励', '10% reward')}</span><b class="num amt-pos">+${num(k.reward)}</b></div><div><span>${L('代充后剩余总额度', 'Quota after')}</span><b class="num ${k.low ? 'amt-neg' : ''}">${k.low ? L('额度不足', 'Not enough quota') : num(k.left)}</b></div>`; }
  act.dctFind = () => { const t = ui.dct; t.q = ((document.getElementById('dctUid') || {}).value || '').trim(); const u = Object.values(S().users).find(x => x.displayId === t.q);
    if (u && u.id === App.me) { toast(I.errMsg({ code: 'DC_SELF' }), 'err'); t.miss = false; return App.render(); } t.to = u ? u.id : null; t.miss = !u; App.render(); };
  act.dctClear = () => { ui.dct.to = null; App.render(); };
  act.dctRm = el => { const t = ui.dct; t.rm = el.value; const c = toCents(el.value); t.coins = c == null ? '' : String(Math.floor(c * C.DC_RATE / 100)); const ci = document.getElementById('dctCoins'); if (ci) ci.value = t.coins; const s = document.getElementById('dctSum'); if (s) s.innerHTML = dctSum(); };
  act.dctCoins = el => { const t = ui.dct; t.coins = el.value.replace(/[^\d]/g, ''); const n = +t.coins; t.rm = t.coins ? (Math.round(n * 100 / C.DC_RATE) / 100).toFixed(2) : ''; const ri = document.getElementById('dctRm'); if (ri) ri.value = t.rm; const s = document.getElementById('dctSum'); if (s) s.innerHTML = dctSum(); };
  act.dctGo = () => { const t = ui.dct; if (!t.to) return toast(L('请先搜索目标玩家', 'Find the player first'), 'err'); const k = dctCalc(); if (!k) return toast(I.errMsg({ code: 'BAD_AMOUNT' }), 'err'); if (k.low) return toast(I.errMsg({ code: 'DC_QUOTA_LOW' }), 'err');
    const ref = toCents(t.rm);
    const ov = modal({ id: 'dctOk', cls: 'dc-modal', title: L('确认代充', 'Confirm top-up'), body: `${whoCard(t.to)}<div class="x-rows"><div><span>${L('实际发放币币', 'Coins issued')}</span><b class="x-big num">${num(k.n)}</b></div><div><span>${L('扣除额度', 'Quota used')}</span><b class="num">${num(k.n)}（${L('免费', 'free')} ${num(k.useFree)} + ${L('自费', 'paid')} ${num(k.usePaid)}）</b></div><div><span>${L('你获得的奖励', 'Your reward')}</span><b class="num amt-pos">+${num(k.reward)} ${L('币币', 'coins')}</b></div><div><span>${L('代充后剩余额度', 'Quota after')}</span><b class="num">${num(k.left)}</b></div></div>
      <div class="x-warn">${icon('info')} ${L('请确认你已经在钱包「转账记录」里收到对方的克拉金。代充完成后不能撤销。', 'Make sure you have received the Carat Gold in your transfer records. Top-ups cannot be undone.')}</div>`,
      foot: `<div class="row gap8"><button class="btn ghost grow" data-a="closeModal">${L('取消', 'Cancel')}</button><button class="btn grow" id="dctYes">${L('确认代充', 'Top up')}</button></div>` });
    const yes = ov.querySelector('#dctYes'); yes.addEventListener('click', () => { if (yes.disabled) return; yes.disabled = true; yes.textContent = L('处理中…', 'Processing…');
      srv('dcTopup', [App.me, t.to, k.n, ref, t.req]).then(r => { ov._close(); const nm = user(t.to).nickname; ui.dct = { q: '', to: null, coins: '', rm: '', req: rid() }; App.render();
        modal({ id: 'dctDone', cls: 'dc-modal x-done', body: `<div class="x-ok"><div class="x-ok-ic"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27 L23 34 L38 18"/></svg></div><h3>${L('代充成功', 'Top-up done')}</h3><b class="x-big num">${num(r.coins)} ${L('币币', 'coins')}</b></div><div class="x-rows"><div><span>${L('收币玩家', 'Player')}</span><b>${esc(nm)}</b></div><div><span>${L('代充编号', 'No.')}</span><b class="mono copy" data-a="copyId" data-v="${esc(r.no)}">${esc(r.no)} ${icon('log')}</b></div><div><span>${L('你获得奖励', 'Your reward')}</span><b class="amt-pos">+${num(r.reward)}</b></div><div><span>${L('剩余总额度', 'Quota left')}</span><b class="num">${num(r.left)}</b></div></div>`, foot: `<button class="btn block" data-a="closeModal">${L('完成', 'Done')}</button>` }); })
        .catch(e => { yes.disabled = false; yes.textContent = L('确认代充', 'Top up'); toast(I.errMsg(e), 'err'); }); }); };

  // DC 记录：代充 / 奖励 / 额度购买（永久保存，可按日期筛选）
  act.dcLog = el => { ui.dcl = { k: el.dataset.k, from: '', to: '' }; go('dclog'); };
  P.dclog = {
    tab: 'me', title: () => L('DC 记录', 'DC records'),
    render() {
      const f = ui.dcl = ui.dcl || { k: 'topup', from: '', to: '' }; const ok = r => (!f.from || dateStr(r.at) >= f.from) && (!f.to || dateStr(r.at) <= f.to);
      const rows = (f.k === 'buy' ? myRecs('buy') : myRecs('topup').filter(r => f.k !== 'reward' || r.reward > 0)).filter(ok).slice().reverse();
      const body = rows.map(r => f.k === 'buy'
        ? `<div class="dl-row"><div class="row between"><b>${L('购买额度', 'Quota purchase')} <span class="num amt-pos">+${num(r.quota)}</span></b><span class="tiny muted">${fullTime(r.at)}</span></div><div class="tiny">${L('使用克拉金', 'Paid')} ${RM(r.cents)} · ${L('汇率', 'Rate')} RM1 = ${num(r.rate)} · ${L('自费额度', 'Paid quota')} ${num(r.before)} → ${num(r.after)}</div><div class="tiny muted mono">${esc(r.no)}</div></div>`
        : f.k === 'reward'
          ? `<div class="dl-row"><div class="row between"><b>${L('代充奖励', 'Top-up reward')} <span class="num amt-pos">+${num(r.reward)}</span></b><span class="tiny muted">${fullTime(r.at)}</span></div><div class="tiny">${L('来源：为', 'From top-up for')} ${esc(user(r.target).nickname)} ${L('代充', '')} ${num(r.coins)} ${L('币币（10%）', 'coins (10%)')}</div><div class="tiny muted mono">${esc(r.no)}</div></div>`
          : `<div class="dl-row"><div class="row between"><span class="x-who2">${ava(r.target, 32)}<span><b>${esc(user(r.target).nickname)}</b><i>UID ${esc(user(r.target).displayId)}</i></span></span><b class="num amt-pos">${num(r.coins)}</b></div><div class="tiny">${L('参考', 'Ref.')} ${RM(r.refCents || 0)} · ${L('免费', 'Free')} ${num(r.useFree)} · ${L('自费', 'Paid')} ${num(r.usePaid)} · ${L('奖励', 'Reward')} +${num(r.reward)} · ${L('成功', 'Done')}</div><div class="tiny muted"><span class="mono copy" data-a="copyId" data-v="${esc(r.no)}">${esc(r.no)}</span> · ${fullTime(r.at)}</div></div>`).join('');
      return `<div class="page dcl-page">${back(L('DC 记录', 'DC records'))}
        <div class="seg mb8">${[['topup', '代充记录', 'Top-ups'], ['reward', '奖励记录', 'Rewards'], ['buy', '额度购买', 'Purchases']].map(([k, z, e]) => `<button class="${f.k === k ? 'on' : ''}" data-a="dclTab" data-k="${k}">${L(z, e)}</button>`).join('')}</div>
        <section class="x-filter"><label>${L('从', 'From')} <input type="date" class="input sm" value="${f.from}" data-change="dclFrom"></label><label>${L('到', 'To')} <input type="date" class="input sm" value="${f.to}" data-change="dclTo"></label></section>
        <section class="dl-list">${body || `<div class="empty small">${L('暂无记录', 'No records')}</div>`}</section></div>`;
    }
  };
  act.dclTab = el => { ui.dcl.k = el.dataset.k; App.render(); };
  act.dclFrom = el => { ui.dcl.from = el.value; App.render(); };
  act.dclTo = el => { ui.dcl.to = el.value; App.render(); };
})();
