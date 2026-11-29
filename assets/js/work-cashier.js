/* 职业 08 · 克拉收银台 —— 快速扫描 → 核对金额 → 顾客付款（付款不足要请顾客补）→ 自己算找零、选纸币硬币 → 确认 → 打印小票（核对在服务器，金额全部整数 sen） */
(function () {
  'use strict';
  const App = window.App, C = window.CaratStore; const D = 'assets/money/cashier/', S6 = 'assets/money/store/';
  const IMG = k => k === 'bento' ? D + 'bento.webp' : S6 + k + '.webp';
  const NOTE = { 10000: ['#C7B4EC', '#8E73C9'], 5000: ['#A8DCD2', '#4FA596'], 2000: ['#F6D88A', '#D29B2A'], 1000: ['#F6B3B9', '#D45D6B'], 500: ['#BFE0A2', '#6FA34A'], 100: ['#B9D3F4', '#5B8CD0'] };
  const RM = sen => 'RM' + (sen / 100).toFixed(2); const isCoin = d => d < 100;
  const dName = d => isCoin(d) ? d + ' sen' : 'RM' + d / 100;
  function noteSVG(d) { const c = NOTE[d]; const n = d / 100; return `<svg viewBox="0 0 120 62" class="csh-note"><rect x="1" y="1" width="118" height="60" rx="7" fill="${c[0]}" stroke="${c[1]}" stroke-width="2"/><rect x="6" y="6" width="108" height="50" rx="5" fill="none" stroke="#fff" stroke-opacity=".7" stroke-dasharray="3 2"/>
    <g transform="translate(30 33)">${[0, 72, 144, 216, 288].map(a => `<ellipse rx="6" ry="11" transform="rotate(${a}) translate(0 -9)" fill="#fff" fill-opacity=".75"/>`).join('')}<circle r="5" fill="${c[1]}"/></g>
    <text x="112" y="34" text-anchor="end" font-family="system-ui,Arial" font-weight="900" font-size="${n >= 100 ? 22 : 26}" fill="${c[1]}">${n}</text><text x="112" y="51" text-anchor="end" font-family="system-ui,Arial" font-weight="800" font-size="8" fill="${c[1]}" fill-opacity=".85">CARAT PLAY · RM</text>
    <text x="10" y="15" font-family="system-ui,Arial" font-weight="800" font-size="7" fill="${c[1]}" fill-opacity=".8">克拉岛模拟币</text></svg>`; }
  function coinSVG(d) { const gold = d === 20; const a = gold ? ['#FBE7A6', '#D9A93A', '#B8862A'] : ['#F2F2EE', '#C9CBC6', '#9C9F98'];
    return `<svg viewBox="0 0 60 60" class="csh-coin"><defs><radialGradient id="cg${d}" cx="35%" cy="30%"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${a[0]}"/><stop offset="1" stop-color="${a[1]}"/></radialGradient></defs><circle cx="30" cy="30" r="28" fill="url(#cg${d})" stroke="${a[2]}" stroke-width="2"/><circle cx="30" cy="30" r="22" fill="none" stroke="${a[2]}" stroke-opacity=".5" stroke-dasharray="2 2"/>
      <text x="30" y="33" text-anchor="middle" font-family="system-ui,Arial" font-weight="900" font-size="18" fill="${a[2]}">${d}</text><text x="30" y="45" text-anchor="middle" font-family="system-ui,Arial" font-weight="800" font-size="8" fill="${a[2]}">sen</text></svg>`; }
  const money = d => isCoin(d) ? coinSVG(d) : noteSVG(d);
  let root, api, L, s;
  const order = () => api.order(); const g = () => C.workCfg().games.cashier; const esc = x => App.esc(x);
  const sname = k => { const r = C.CASH_SKUS.find(x => x[0] === k); return r ? L(r[1], r[2]) : k; };
  const insts = () => { const o = order(), out = []; o.items.forEach((x, i) => { for (let j = 0; j < x.q; j++) out.push({ inst: 'c' + i + '_' + j, sku: x.sku, price: x.price }); }); return out; };
  const blank = () => ({ phase: 'scan', scanned: [], short: false, change: [], hint: false, wrong: 0, paidShown: false, done: false });
  const changeSum = () => s.change.reduce((a, b) => a + b, 0);
  const paidNow = () => { const o = order(); return s.short ? o.paid2 : o.paid; };
  const hintLv = () => (g().diff[api.d] || {}).hint || 0; // 2 = 显示算式 + 可看答案；1 = 可看答案；0 = 没有提示
  /* ---------- 画面 ---------- */
  function screenHTML() { const o = order(); const sc = new Set(s.scanned); const lines = o.items.map((x, i) => { const n = Array.from({ length: x.q }, (_, j) => 'c' + i + '_' + j).filter(id => sc.has(id)).length; return n ? `<div><img src="${IMG(x.sku)}" alt=""><span>${sname(x.sku)}</span><em>×${n}</em><b>${RM(x.price * n)}</b></div>` : ''; }).join('');
    const all = s.scanned.length === insts().length; const sub = insts().filter(x => sc.has(x.inst)).reduce((a, x) => a + x.price, 0);
    return `<div class="csh-scr"><div class="csh-scr-h">${L('购物清单', 'Bill')}</div><div class="csh-lines">${lines || `<p>${L('等待扫描…', 'Waiting for scan…')}</p>`}</div>
      <div class="csh-tot">${all ? `<div><span>${L('原价', 'Subtotal')}</span><b>${RM(o.sub)}</b></div>${o.disc ? `<div class="disc"><span>${L('折扣', 'Discount')}${o.discInfo && o.discInfo.pct ? ` ${o.discInfo.pct}%` : ''}</span><b>-${RM(o.disc)}</b></div>` : ''}${o.adj ? `<div class="adj"><span>${L('现金舍入', 'Rounding')}</span><b>${o.adj > 0 ? '+' : '-'}${RM(Math.abs(o.adj))}</b></div>` : ''}<div class="due"><span>${L('应付金额', 'Total due')}</span><b>${RM(o.due)}</b></div>` : `<div class="due"><span>${L('小计', 'Running')}</span><b>${RM(sub)}</b></div>`}</div></div>`; }
  function counterHTML() { const sc = new Set(s.scanned); const left = insts().filter(x => !sc.has(x.inst));
    if (s.phase === 'scan') return `<div class="csh-mat">${left.map(x => `<button class="csh-item" data-scan="${x.inst}"><img src="${IMG(x.sku)}" alt="" draggable="false"></button>`).join('') || `<span class="csh-matnote">${L('全部扫描好了', 'All scanned')}</span>`}</div>`;
    const o = order(); return `<div class="csh-mat pay">${o.pay.map((d, i) => `<span class="csh-paid" style="--i:${i}">${money(d)}</span>`).join('')}${s.short ? o.topup.map((d, i) => `<span class="csh-paid top" style="--i:${o.pay.length + i}">${money(d)}</span>`).join('') : ''}</div>`; }
  function sideHTML() { const o = order(); const pay = s.phase !== 'scan'; const lv = hintLv();
    return `<div class="csh-sum"><div class="csh-sum-h"><img src="${D}i_list.webp" alt="">${L('收款结算', 'Checkout')}</div>
      <div class="csh-row"><span>${L('应付金额', 'Total due')}</span><b>${pay ? RM(o.due) : '—'}</b></div>
      <div class="csh-row paid"><span>${L('顾客付款', 'Customer paid')}</span><b>${pay ? RM(paidNow()) : '—'}</b></div>
      ${pay ? `<div class="csh-row due2"><span>${L('应找金额', 'Change to give')}</span><b>${RM(paidNow() - o.due)}</b></div>` : ''}
      ${pay ? (() => { const left = paidNow() - o.due - changeSum(); return `<div class="csh-left ${left === 0 ? 'ok' : left < 0 ? 'over' : ''}">${left === 0 ? L('金额刚好 ✓', 'Exact ✓') : left > 0 ? L('还差 ', 'Still need ') + RM(left) : L('多给了 ', 'Too much by ') + RM(-left)}</div>`; })() : ''}
      <div class="csh-row pick"><span>${L('已选找零', 'Your change')}</span><b>${RM(changeSum())}</b></div>
      ${pay ? `<button class="btn go csh-confirm" data-ca="confirm">✓ ${s.change.length ? L('确认找零', 'Confirm change') : L('无需找零，确认', 'No change — confirm')}</button><button class="btn ghost csh-short" data-ca="short" ${s.short ? 'disabled' : ''}>${L('付款不足', 'Not enough')}</button>` : `<button class="btn go csh-confirm" data-ca="check" ${s.scanned.length === insts().length ? '' : 'disabled'}>${L('核对金额，收款', 'Check total & take payment')}</button><button class="btn ghost csh-short" data-ca="unscan" ${s.scanned.length ? '' : 'disabled'}>↶ ${L('撤销上一次扫描', 'Undo last scan')}</button>`}
      ${s.wrong ? `<p class="csh-wrong">${L('找零不对过', 'Wrong attempts')} ×${s.wrong}${L('（这单没有连击奖励）', ' (no streak bonus)')}</p>` : ''}</div>`; }
  function drawerHTML() { const pay = s.phase !== 'scan'; const cnt = {}; s.change.forEach(d => { cnt[d] = (cnt[d] || 0) + 1; }); const lv = hintLv();
    return `<div class="csh-drawer ${pay ? 'open' : ''}"><div class="csh-dh"><b>${L('收银抽屉', 'Cash drawer')}</b><span>${pay ? L('点面额拿钱找给顾客', 'Tap to take change') : L('扫描完、收款后才会打开', 'Opens after payment')}</span></div>
      <div class="csh-money"><div class="csh-notes">${C.CASH_DENOMS.filter(d => !isCoin(d)).map(d => `<button class="csh-d" data-d="${d}" ${pay ? '' : 'disabled'} aria-label="${dName(d)}">${money(d)}</button>`).join('')}</div>
        <div class="csh-coins">${C.CASH_DENOMS.filter(isCoin).map(d => `<button class="csh-d coin" data-d="${d}" ${pay ? '' : 'disabled'} aria-label="${dName(d)}">${money(d)}</button>`).join('')}</div></div>
      <div class="csh-tray"><div class="csh-picked">${Object.keys(cnt).map(Number).sort((a, b) => b - a).map(d => `<button class="csh-pk ${isCoin(d) ? 'coin' : ''}" data-rm="${d}" title="${L('拿回一张', 'Remove one')}">${money(d)}<i>×${cnt[d]}</i></button>`).join('') || `<span class="csh-none">${L('还没有选找零', 'No change selected')}</span>`}</div>
        <div class="csh-ctl"><button class="btn ghost sm" data-ca="undo" ${s.change.length ? '' : 'disabled'}>↶ ${L('撤销', 'Undo')}</button><button class="btn ghost sm" data-ca="reset" ${s.change.length ? '' : 'disabled'}><img src="${D}i_no.webp" alt=""> ${L('重置', 'Reset')}</button></div></div></div>`; }
  function render() { if (!root) return; const o = order();
    root.innerHTML = `<div class="csh">
      <section class="csh-stage" id="caStage"><img class="csh-bg" src="${D}bg.webp" alt=""><img class="csh-girl" src="${D}girl.webp" alt=""><img class="csh-cust c${o.cust}" id="caCust" src="${D}cu${s.done ? 3 : o.cust}.webp" alt=""><img class="csh-basket" src="${D}basket.webp" alt="">
        <div class="csh-mon"><img src="${D}monitor.webp" alt=""><div id="caScr">${screenHTML()}</div></div><img class="csh-scanner" src="${D}scanner.webp" alt=""><span class="csh-beam"></span><img class="csh-bun" src="${D}bun_scan.webp" alt="">
        <div class="csh-printer"><img src="${D}printer.webp" alt=""><div class="csh-receipt ${s.done ? 'out' : ''}" id="caRc">${s.done ? receiptHTML() : ''}</div></div><img class="csh-bag" src="${D}bag.webp" alt="">
        <div class="csh-counter" id="caCounter">${counterHTML()}</div><div class="wg-msg csh-msg">${L('点商品过扫描器', 'Tap items through the scanner')}</div><span class="csh-tag">${L(...typeName(o.type))}</span></section>
      <section class="csh-side" id="caSide">${sideHTML()}</section><section class="csh-bar" id="caBar">${drawerHTML()}</section></div>`; }
  function typeName(t) { const r = C.CASH_TYPES.find(x => x[0] === t) || ['', '', '']; return [r[1], r[2]]; }
  function receiptHTML() { const o = order(); return `<b>CARAT ${L('收银小票', 'RECEIPT')}</b><small>#${esc(o.no)}</small>${o.items.map(x => `<div><span>${sname(x.sku)} ×${x.q}</span><span>${(x.price * x.q / 100).toFixed(2)}</span></div>`).join('')}
    <div class="ln"><span>${L('原价', 'Subtotal')}</span><span>${(o.sub / 100).toFixed(2)}</span></div>${o.disc ? `<div><span>${L('折扣', 'Discount')}</span><span>-${(o.disc / 100).toFixed(2)}</span></div>` : ''}${o.adj ? `<div><span>${L('舍入', 'Rounding')}</span><span>${(o.adj / 100).toFixed(2)}</span></div>` : ''}
    <div class="ln"><span>${L('应付', 'Total')}</span><span>${(o.due / 100).toFixed(2)}</span></div><div><span>${L('付款', 'Paid')}</span><span>${(paidNow() / 100).toFixed(2)}</span></div><div><span>${L('找零', 'Change')}</span><span>${((paidNow() - o.due) / 100).toFixed(2)}</span></div><small>${L('游戏小票 · 不是正式账单', 'Game receipt only')}</small>`; }
  function refresh() { if (!root) return; root.querySelector('#caScr').innerHTML = screenHTML(); root.querySelector('#caCounter').innerHTML = counterHTML(); root.querySelector('#caSide').innerHTML = sideHTML(); root.querySelector('#caBar').innerHTML = drawerHTML(); }
  function fly(fromEl, toSel, html, cls) { const to = root.querySelector(toSel); if (!fromEl || !to) return; const a = fromEl.getBoundingClientRect(), b = to.getBoundingClientRect(); const f = document.createElement('div'); f.className = 'csh-fly ' + (cls || ''); f.innerHTML = html;
    f.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`; document.body.appendChild(f); requestAnimationFrame(() => { f.style.transform = `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.55)`; f.style.opacity = '.2'; }); setTimeout(() => f.remove(), 480); }
  /* ---------- 操作 ---------- */
  function scan(id) { if (s.scanned.includes(id) || s.busy) return; const el = root.querySelector(`[data-scan="${id}"]`); s.busy = true; const st = root.querySelector('#caStage'); st.classList.remove('beep'); void st.offsetWidth; st.classList.add('beep');
    const x = insts().find(q => q.inst === id); fly(el, '.csh-bag', `<img src="${IMG(x.sku)}" alt="">`); setTimeout(() => { s.busy = false; if (!root) return; s.scanned.push(id); api.say(L(`哔！${sname(x.sku)} ${RM(x.price)}`, `Beep! ${sname(x.sku)} ${RM(x.price)}`)); refresh(); }, 260); }
  function takePay() { if (s.scanned.length !== insts().length) return api.say(L('还有商品没扫描', 'Scan every item first')); s.phase = 'pay'; s.change = []; api.say(L('顾客付款了，照「应找金额」拿零钱', 'Customer paid — count out the change shown')); refresh(); }
  function confirm() { const o = order(); const change = {}; s.change.forEach(d => { change[d] = (change[d] || 0) + 1; });
    const build = { scanned: s.scanned.slice(), change, short: s.short, hint: s.hint, wrong: s.wrong };
    if (o.type === 'short' && !s.short) { s.wrong++; api.say(L('顾客付的钱不够！先按「付款不足」请顾客补款', 'Not enough paid — tap "Not enough" first')); return bad(); }
    if (!C.checkBuild('cashier', o, build).ok) { s.wrong++; api.say(L('找零金额不正确，再核对一下', 'Change amount is not right — check again')); return bad(); }
    s.done = true; s.busy = true; const cu = root.querySelector('#caCust'); cu.src = D + 'cu3.webp'; root.querySelector('#caRc').innerHTML = receiptHTML(); root.querySelector('#caRc').classList.add('out'); root.querySelector('#caBar .csh-picked').classList.add('give'); root.querySelector('.csh-bun').classList.add('yay');
    api.say(L('找零正确！小票打印中…', 'Correct! Printing receipt…')); setTimeout(() => { s.busy = false; api.submit(build); }, 1300); }
  function bad() { refresh(); const sd = root.querySelector('.csh-sum'); sd.classList.remove('shake'); void sd.offsetWidth; sd.classList.add('shake'); const cu = root.querySelector('#caCust'); cu.src = D + 'cu2.webp'; setTimeout(() => { if (root && !s.done) cu.src = D + 'cu' + order().cust + '.webp'; }, 1200); }
  function onClick(e) { if (!root || s.done) return; const t = e.target;
    const sc = t.closest('[data-scan]'); if (sc) return scan(sc.dataset.scan);
    const dd = t.closest('[data-d]'); if (dd && !dd.disabled) { const d = +dd.dataset.d; if (s.change.length >= 60) return; s.change.push(d); fly(dd, '.csh-picked', money(d), isCoin(d) ? 'coin' : ''); return refresh(); }
    const rm = t.closest('[data-rm]'); if (rm) { const d = +rm.dataset.rm; const i = s.change.lastIndexOf(d); if (i >= 0) s.change.splice(i, 1); return refresh(); }
    const a = t.closest('[data-ca]'); if (!a || a.disabled) return; const k = a.dataset.ca;
    if (k === 'check') return takePay(); if (k === 'confirm') return confirm();
    if (k === 'undo') { s.change.pop(); return refresh(); } if (k === 'reset') { s.change = []; return refresh(); }
    if (k === 'hint') { s.hint = true; api.say(L('提示：应付金额和顾客付款相减就是找零', 'Hint: paid minus total due')); return refresh(); }
    if (k === 'short') { const o = order(); if (o.type !== 'short') { s.wrong++; api.say(L('顾客付的钱已经够了喔', 'The customer paid enough')); return bad(); }
      s.short = true; api.say(L('请顾客补款…', 'Asking the customer to top up…')); refresh(); const st = root.querySelector('#caStage'); st.classList.add('topup'); setTimeout(() => { if (root) st.classList.remove('topup'); }, 900); }
    if (k === 'unscan') { s.scanned.pop(); return refresh(); } }
  App.workGames.cashier = {
    logo: D + 'bun_scan.webp',
    mount(el, a, snap) { root = el; api = a; L = a.L; el.addEventListener('click', onClick); s = snap && snap.s ? snap.s : blank(); s.busy = false; if (s.done) { s.done = false; } api.onSnap(() => ({ s: JSON.parse(JSON.stringify(s)) })); render(); },
    next() { s = blank(); render(); }, unmount() { root = null; }
  };
  (App.workTutorials = App.workTutorials || {}).cashier = [[D + 'cu0.webp', '顾客来结账', 'A customer arrives', '商品会摆在收银台上。上方是剩余时间，每位顾客都要在时间内完成。', 'Items appear on the counter. Finish each customer in time.'],
    [D + 'scanner.webp', '① 快速扫描', '1 · Scan', '点每一件商品过扫描器，收银机屏幕会更新金额。每件只能扫描一次。', 'Tap each item through the scanner. Each item once only.'],
    [D + 'monitor.webp', '② 核对金额、收款', '2 · Check & take payment', '全部扫描后按「核对金额，收款」。屏幕会显示原价、折扣、**现金舍入**（马来西亚 5 sen 规则）和应付金额，顾客把钱放在台上。', 'Then check the total (with discount and 5-sen rounding) and take the payment.'],
    [D + 'drawer.webp', '③ 凑出找零', '3 · Count out the change', '结算区会显示**应找金额**。从下面的抽屉点纸币和硬币凑出这个金额，下面会提示还差多少；任何组合都可以。点已选的钱可以拿回，或按撤销 / 重置。', 'The panel shows the change to give. Tap notes and coins to make that amount; any combination works.'],
    [D + 'cu2.webp', '④ 特殊顾客', '4 · Special customers', '刚好付款就不用找零，直接确认。**付的钱不够**要按「付款不足」，顾客会补款后再找零。', 'Exact payment: confirm with no change. Underpaid: tap "Not enough" first.'],
    [D + 'printer.webp', '⑤ 确认、打印小票', '5 · Confirm & print', '按「确认找零」。找错不会扣钱，可以改到对，但这一单没有连击奖励，也拿不到满分奖励。', 'Confirm. A wrong answer can be fixed, but loses the streak and perfect bonus.']];
})();
