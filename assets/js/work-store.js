/* 职业 06 · 克拉便利店 —— 照购物单拿货 → 每一件过扫描 → 装袋结账（核对在服务器） */
(function () {
  'use strict';
  const App = window.App, C = window.CaratStore; const D = 'assets/money/store/';
  const CATS = [['drink', '饮料', 'Drinks', 'fridge'], ['food', '食物', 'Food', 'sh_food'], ['bakery', '面包', 'Bakery', 'sh_bread'], ['snack', '零食', 'Snacks', 'sh_snack']];
  const PRICE = { water: 2.5, peach: 3.9, apple: 3.9, soda: 4.2, strawmilk: 4.5, noodle: 5.5, onigiri: 4.9, sandwich: 6.9, pudding: 3.5, bread: 3.2, donut: 3.8, cookie: 4.5, chips: 4.9, chocolate: 5.9, lollipop: 1.5, candy: 2.9 };
  let root, api, L, s;
  const cfg = () => C.workCfg().games.store; const order = () => api.order();
  const sku = k => C.STORE_SKUS.find(x => x[0] === k); const sname = k => { const r = sku(k); return r ? L(r[1], r[2]) : k; };
  const blank = () => ({ cat: 'drink', basket: [], scanned: [], bagged: false, seq: 0 });
  const cnt = list => { const c = {}; list.forEach(x => { c[x.sku] = (c[x.sku] || 0) + 1; }); return c; };
  const pic = k => `<img src="${D}${k}.webp" alt="" draggable="false">`;
  function task() { const o = order(), b = cnt(s.basket.concat(s.scanned)), sc = cnt(s.scanned);
    return `<div class="bt-clip"></div><h3>${L('购物单', 'Shopping list')} <span class="fm-no">#${App.esc(o.no)}</span></h3><img class="fm-tk-bun" src="${D}bun_basket.webp" alt="">
      <ul class="dv-stats fl-list">${Object.keys(o.items).map(k => `<li class="${sc[k] === o.items[k] ? 'ok' : ''}"><span>${pic(k)}${sname(k)}</span><b>${b[k] || 0} / ${o.items[k]}</b></li>`).join('')}</ul>
      <p class="bt-tip">${L('拿齐每一样，再把篮子里的每一件过扫描。多拿的放回去。', 'Pick every item, then scan each one. Put extras back.')}</p>`; }
  function shelf() { const on = cfg().skusOn || {}; const items = C.STORE_SKUS.filter(x => x[3] === s.cat && (!on[x[0]] || on[x[0]].on !== false));
    return `<div class="fl-tabs st-tabs">${CATS.map(c => `<button class="${s.cat === c[0] ? 'on' : ''}" data-cat="${c[0]}"><img src="${D}${c[3]}.webp" alt="">${L(c[1], c[2])}</button>`).join('')}</div>
      <div class="fl-items st-items">${items.map(x => `<button class="fl-item" data-take="${x[0]}">${pic(x[0])}<span>${L(x[1], x[2])}</span><em>RM${PRICE[x[0]].toFixed(2)}</em></button>`).join('')}</div>`; }
  const total = () => s.scanned.reduce((a, x) => a + PRICE[x.sku], 0);
  function counterHTML() { return `<div class="st-basket" id="stBasket"><img class="st-bk" src="${D}basket.webp" alt=""><div class="st-bitems">${s.basket.map(x => `<button class="st-it" data-scan="${x.inst}" title="${L('点一下扫描', 'Tap to scan')}">${pic(x.sku)}<i data-back="${x.inst}" title="${L('放回货架', 'Put back')}">↩</i></button>`).join('') || `<span class="st-none">${L('篮子是空的', 'Basket empty')}</span>`}</div></div>
      <div class="st-scanzone"><img class="st-scanner" src="${D}g_scan.webp" alt=""><span class="st-beam"></span></div>
      <div class="st-bagzone ${s.bagged ? 'bagged' : ''}"><img class="st-bag" src="${D}bag.webp" alt=""><div class="st-sitems">${s.scanned.map(x => `<span>${pic(x.sku)}</span>`).join('')}</div></div>`; }
  function receipt() { const c = cnt(s.scanned); return `<div class="st-rc"><b>${L('收银小票', 'Receipt')}</b>${Object.keys(c).map(k => `<div><span>${sname(k)} ×${c[k]}</span><span>${(PRICE[k] * c[k]).toFixed(2)}</span></div>`).join('') || `<div class="dim">${L('还没扫描', 'Nothing scanned')}</div>`}<div class="tot"><span>${L('合计', 'Total')}</span><span>RM${total().toFixed(2)}</span></div></div>`; }
  function render() { if (!root) return;
    root.innerHTML = `<div class="st">
      <aside class="bt-order st-order ${root._open ? '' : 'shut'}">${task()}<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button></aside>
      <section class="st-stage"><img class="st-bg" src="${D}bg.webp" alt=""><div class="wg-msg st-msg">${L('照购物单拿货，再一件件扫描', 'Pick from the list, then scan each item')}</div><div class="st-counter" id="stCounter">${counterHTML()}</div></section>
      <section class="st-side"><div id="stShelf">${shelf()}</div><div id="stRc">${receipt()}</div></section>
      <section class="fl-acts st-acts"><button class="btn ghost" data-st="unscan">↶ ${L('撤销上一笔扫描', 'Undo last scan')}</button><button class="btn go" data-st="bag" ${s.bagged ? 'disabled' : ''}>🛍 ${s.bagged ? L('已装袋', 'Bagged') : L('装袋', 'Bag')}</button><button class="btn go" data-st="done">${L('结账交付', 'Checkout')}</button></section>
      <button class="bt-fab ${root._open ? 'on' : ''}" data-fab aria-label="order"><svg viewBox="0 0 32 32"><rect x="6" y="5" width="20" height="24" rx="3" fill="#FFFCF0" stroke="#A98B48" stroke-width="1.8"/><rect x="11" y="2.5" width="10" height="5" rx="1.5" fill="#C9A95A"/><path d="M10 13h12M10 18h12M10 23h8" stroke="#8FAF6A" stroke-width="2" stroke-linecap="round"/></svg><span>${L('清单', 'List')}</span></button></div>`; }
  function refresh(part) { if (!root) return; if (!part || part === 'shelf') root.querySelector('#stShelf').innerHTML = shelf(); root.querySelector('#stCounter').innerHTML = counterHTML(); root.querySelector('#stRc').innerHTML = receipt();
    const t = root.querySelector('.st-order'), shut = t.classList.contains('shut'); t.innerHTML = task() + `<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button>`; t.classList.toggle('shut', shut);
    const b = root.querySelector('[data-st="bag"]'); b.disabled = s.bagged; b.innerHTML = '🛍 ' + (s.bagged ? L('已装袋', 'Bagged') : L('装袋', 'Bag')); }
  function fly(fromEl, toSel, k) { const to = root.querySelector(toSel); if (!fromEl || !to) return; const a = fromEl.getBoundingClientRect(), b = to.getBoundingClientRect(); const f = document.createElement('img'); f.src = D + k + '.webp'; f.className = 'st-fly';
    f.style.cssText = `left:${a.left + a.width / 2 - 20}px;top:${a.top + a.height / 2 - 20}px`; document.body.appendChild(f); requestAnimationFrame(() => { f.style.transform = `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.6)`; f.style.opacity = '.3'; }); setTimeout(() => f.remove(), 520); }
  function onClick(e) { const t = e.target;
    if (t.closest('[data-fold],[data-fab]')) { const o = root.querySelector('.st-order'); o.classList.toggle('shut'); root._open = !o.classList.contains('shut'); root.querySelector('[data-fab]').classList.toggle('on', root._open); return; }
    const c = t.closest('[data-cat]'); if (c) { s.cat = c.dataset.cat; return refresh('shelf'); }
    const bk = t.closest('[data-back]'); if (bk) { e.stopPropagation(); if (s.bagged) return api.say(L('已经装袋了', 'Already bagged')); s.basket = s.basket.filter(x => x.inst !== bk.dataset.back); api.say(L('放回货架了', 'Put back')); return refresh(); }
    const tk = t.closest('[data-take]'); if (tk) { if (s.bagged) return api.say(L('已经装袋了，要改先撤销扫描', 'Already bagged')); if (s.basket.length + s.scanned.length >= 30) return api.say(L('篮子满了', 'Basket full')); const k = tk.dataset.take; s.basket.push({ inst: 'i' + (++s.seq), sku: k }); fly(tk, '#stBasket', k); api.say(L(`拿了 ${sname(k)}`, `Took ${sname(k)}`)); return refresh('nos'); }
    const sc = t.closest('[data-scan]'); if (sc) { if (s.bagged) return; const it = s.basket.find(x => x.inst === sc.dataset.scan); if (!it || s.busy) return; s.busy = true; const z = root.querySelector('.st-scanzone'); z.classList.add('beep'); fly(sc, '.st-bagzone', it.sku);
      setTimeout(() => { s.busy = false; if (!root) return; s.basket = s.basket.filter(x => x !== it); s.scanned.push(it); api.say(L(`哔！${sname(it.sku)} RM${PRICE[it.sku].toFixed(2)}`, `Beep! ${sname(it.sku)}`)); refresh(); }, 300); return; }
    const a = t.closest('[data-st]'); if (!a) return; const k = a.dataset.st;
    if (k === 'unscan') { if (s.bagged) { s.bagged = false; api.say(L('从袋子拿出来了', 'Unbagged')); return refresh(); } const it = s.scanned.pop(); if (!it) return api.say(L('还没扫描', 'Nothing scanned')); s.basket.push(it); api.say(L(`撤销了 ${sname(it.sku)}`, `Voided ${sname(it.sku)}`)); return refresh(); }
    if (k === 'bag') { if (!s.scanned.length) return api.say(L('先扫描商品', 'Scan items first')); if (s.basket.length) return api.say(L(`篮子里还有 ${s.basket.length} 件没扫描（多拿的要放回）`, `${s.basket.length} item(s) still in the basket`)); s.bagged = true; api.say(L('装好袋了', 'Bagged')); return refresh(); }
    if (k === 'done') { if (!s.bagged) return api.say(L('先按「装袋」', 'Bag it first')); root.querySelector('.st-bagzone').classList.add('give'); setTimeout(() => api.submit({ scanned: s.scanned.map(x => ({ inst: x.inst, sku: x.sku })), bagged: true }), 600); } }
  App.workGames.store = {
    logo: D + 'bun_basket.webp',
    mount(el, a, snap) { root = el; api = a; L = a.L; root._open = window.innerWidth >= 1100; el.addEventListener('click', onClick); s = snap && snap.s ? snap.s : blank(); s.busy = false; api.onSnap(() => ({ s: JSON.parse(JSON.stringify(s)) })); render(); },
    next() { s = blank(); render(); }, unmount() { root = null; }
  };
  (App.workTutorials = App.workTutorials || {}).store = [[D + 'bun_basket.webp', '看购物单', 'Read the list', '购物单写着顾客要买的商品和数量。', 'The list shows items and amounts.'],
    [D + 'sh_snack.webp', '① 拿货', '1 · Pick items', '在右边（手机在下面）切换「饮料 / 食物 / 面包 / 零食」，点商品放进篮子。拿错了按商品上的 ↩ 放回。', 'Switch shelves and tap items into the basket; ↩ puts one back.'],
    [D + 'g_scan.webp', '② 一件件扫描', '2 · Scan each item', '点篮子里的商品，它会过扫描进到袋子那边。**每一件都要扫描**，扫错可以「撤销上一笔扫描」。', 'Tap each basket item to scan it. Undo the last scan if needed.'],
    [D + 'bag.webp', '③ 装袋结账', '3 · Bag & checkout', '篮子清空后按「装袋」，再按「结账交付」。数量要和购物单一模一样。', 'When the basket is empty, bag and check out. Counts must match exactly.']];
})();
