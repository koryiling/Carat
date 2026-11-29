/* 职业 07 · 心意打包屋 —— 选盒 → 铺填充物 → 拿商品、自由摆放（碰撞 / 边界）→ 易碎保护 → 赠品贺卡 → 封箱 → 包装纸丝带 → 贴标签 → 交付（核对在服务器） */
(function () {
  'use strict';
  const App = window.App, C = window.CaratStore; const D = 'assets/money/packing/';
  const COL = { cream: ['#FBF3E2', '#E9D6B0', '#F6E7C8'], matcha: ['#DDEBC6', '#AFCB8A', '#C9DEAA'], sakura: ['#FBDDE4', '#EFAFBF', '#F7C9D4'], gold: ['#F6E7BF', '#D7B56A', '#ECD59A'] };
  const BOX_IMG = { cream: 'box_cream', matcha: 'box_matcha', sakura: 'box_sakura', gold: 'box_cream' };
  const FILL_IMG = { natural: 'sh_natural', pink: 'sh_pink', lavender: 'sh_lav', matcha: 'sh_matcha', tissue: 'ti_pink' };
  const GIFT_IMG = { keychain: 'it_keychain', sticker: 'stickers', tag: 'tag_bunny' };
  const CARD_IMG = { bday: 'c_bday', happy: 'c_happy', thanks: 'env_cream', always: 'c_always', special: 'c_special' };
  const BOW_IMG = { green: 'bow_green', pink: 'bow_pink', cream: 'bow_pink', gold: 'bow_gold', lavender: 'bow_lav' };
  const RIB_COL = { green: '#8DB25E', pink: '#F2A7B8', cream: '#F1E4C8', gold: '#E1C26A', lavender: '#B9A3E0' };
  const LABEL_IMG = { ship: 'lb_ship', fragile: 'lb_fragile', water: 'lb_water', up: 'lb_up', order: 'lb_order' };
  const CATS = [['all', '全部', 'All'], ['plush', '玩偶', 'Plush'], ['cup', '杯具', 'Cups'], ['sweet', '甜品', 'Sweets'], ['deco', '饰品', 'Decor'], ['other', '其他', 'Other']];
  const CAT_OF = { bunny: 'plush', bear: 'plush', pillow: 'plush', blanket: 'plush', mug: 'cup', choco: 'sweet', candy: 'sweet', perfume: 'deco', globe: 'deco', keychain: 'deco', frame: 'deco', notebook: 'other' };
  const SVGU = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
  const PAPER_BG = {
    matcha: 'repeating-linear-gradient(0deg, rgba(126,166,82,.38) 0 9px, transparent 9px 18px), repeating-linear-gradient(90deg, rgba(126,166,82,.38) 0 9px, transparent 9px 18px), #F1F7E6',
    sakura: 'repeating-linear-gradient(0deg, rgba(236,140,165,.36) 0 9px, transparent 9px 18px), repeating-linear-gradient(90deg, rgba(236,140,165,.36) 0 9px, transparent 9px 18px), #FDF1F4',
    heart: `${SVGU('<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34"><path d="M17 26 C6 18 7 10 12 10 C15 10 16 12 17 14 C18 12 19 10 22 10 C27 10 28 18 17 26Z" fill="#F2A7B8"/></svg>')} 0 0/34px 34px, #FBF3E4`,
    floral: `${SVGU('<svg xmlns="http://www.w3.org/2000/svg" width="38" height="38"><g transform="translate(19 19)" fill="#fff">' + [0, 72, 144, 216, 288].map(a => `<ellipse rx="3.4" ry="6" transform="rotate(${a}) translate(0 -6)"/>`).join('') + '<circle r="3" fill="#F6C94E"/></g></svg>')} 0 0/38px 38px, #F6CCD6`,
    star: `${SVGU('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><path d="M18 8l2.9 6 6.6.9-4.8 4.6 1.2 6.5L18 23l-5.9 3 1.2-6.5-4.8-4.6 6.6-.9z" fill="#E1B94F"/></svg>')} 0 0/36px 36px, #FBF1DA`
  };
  let root, api, L, s, drag = null, k = 2;
  const g = () => C.workCfg().games.packing; const order = () => api.order(); const esc = s2 => App.esc(s2);
  const nm = (list, id) => { const r = list.find(x => x[0] === id); return r ? L(r[1], r[2]) : id; };
  const itemName = id => nm(C.PACK_ITEMS, id); const giftName = id => nm(C.PACK_GIFTS, id);
  const cap = (el, id) => { try { el.setPointerCapture(id); } catch (e) { /* 忽略 */ } };
  const blank = () => ({ step: 'box', cat: 'all', box: null, filler: null, items: [], sel: null, card: null, closed: false, sealed: false, paper: null, wrapped: false, ribbon: null, labels: [], seq: 0, hist: [] });
  const isFragile = id => !!(g().items[id] || {}).fragile;
  /* ---------- 步骤 ---------- */
  function steps() { const o = order(); const st = [['box', '选包装盒', 'Box'], ['fill', '保护材料', 'Filler'], ['items', '商品摆放', 'Items']];
    if (o.gift || o.card || api.d) st.push(['gift', '赠品贺卡', 'Gift & card']); st.push(['seal', '封箱', 'Seal']); if (o.paper || o.ribbon) st.push(['wrap', '包装丝带', 'Wrap']); if ((o.labels || []).length) st.push(['label', '快递标签', 'Labels']); return st; }
  /* ---------- 几何（跟服务器同一套） ---------- */
  const FP = it => { let w, h; if (it.gift) { const gz = C.PACK_GIFTS.find(x => x[0] === it.id); w = gz[3]; h = gz[4]; } else { w = g().items[it.id].w; h = g().items[it.id].h; } if ((it.r / 90) % 2) [w, h] = [h, w]; return { x: it.x, y: it.y, w, h }; };
  const ov = (a, b) => Math.max(0, Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)) * Math.max(0, Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2));
  const BX = () => s.box ? g().boxes[s.box.size] : null;
  function badSet() { const B = BX(); const bad = new Set(); if (!B) return bad; const R = s.items.map(FP);
    R.forEach((r, i) => { if (r.x - r.w / 2 < -0.5 || r.x + r.w / 2 > B.w + 0.5 || r.y - r.h / 2 < -0.5 || r.y + r.h / 2 > B.h + 0.5) bad.add(s.items[i].inst); });
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) if (ov(R[i], R[j]) > C.OVERLAP_MAX * Math.min(R[i].w * R[i].h, R[j].w * R[j].h)) { bad.add(s.items[i].inst); bad.add(s.items[j].inst); } return bad; }
  function freeSpot(it) { const B = BX(); for (const r of [0, 90]) { it.r = r; const f = FP(it); for (let y = f.h / 2; y <= B.h - f.h / 2 + 0.01; y += 4) for (let x = f.w / 2; x <= B.w - f.w / 2 + 0.01; x += 4) { it.x = x; it.y = y; const a = FP(it); if (s.items.every(o => o === it || ov(a, FP(o)) <= C.OVERLAP_MAX * Math.min(a.w * a.h, FP(o).w * FP(o).h))) return true; } } it.r = 0; it.x = B.w / 2; it.y = B.h / 2; return false; }
  function clampIt(it) { const B = BX(), f = FP(it); it.x = Math.max(f.w / 2, Math.min(B.w - f.w / 2, it.x)); it.y = Math.max(f.h / 2, Math.min(B.h - f.h / 2, it.y)); }
  const push = () => { s.hist.push(JSON.stringify({ box: s.box, filler: s.filler, items: s.items, card: s.card, closed: s.closed, sealed: s.sealed, paper: s.paper, wrapped: s.wrapped, ribbon: s.ribbon, labels: s.labels })); if (s.hist.length > 30) s.hist.shift(); };
  /* ---------- 订单夹板 ---------- */
  function task() { const o = order(); const cnt = {}; s.items.filter(x => !x.gift).forEach(x => { cnt[x.id] = (cnt[x.id] || 0) + 1; }); const th = C.PACK_THEMES.find(t => t[0] === o.theme);
    const row = (ok, pic, a, b) => `<li class="${ok ? 'ok' : ''}"><span>${pic ? `<img src="${D}${pic}.webp" alt="">` : ''}${a}</span><b>${b}</b></li>`; const frag = Object.keys(o.items).some(isFragile);
    return `<div class="bt-clip"></div><h3>${L('订单', 'Order')} <span class="fm-no">#${esc(o.no)}</span></h3><div class="fl-theme">「${th ? L(th[1], th[2]) : ''}」</div>
      <ul class="dv-stats fl-list">${Object.keys(o.items).map(id => row(cnt[id] === o.items[id], 'it_' + id, itemName(id) + (isFragile(id) ? ` <i class="pk-frag">${L('易碎', 'Fragile')}</i>` : ''), `${cnt[id] || 0} / ${o.items[id]}`)).join('')}</ul>
      <div class="pk-req"><b>${L('包装要求', 'Packing')}</b><ul class="dv-stats fl-list">
        ${row(s.box && (!o.size || s.box.size === o.size) && s.box.color === o.color, BOX_IMG[o.color], L('包装盒', 'Box'), (o.size ? nm(C.PACK_BOX, o.size) + ' · ' : L('装得下就可以 · ', 'Any size that fits · ')) + nm(C.PACK_COLORS, o.color))}
        ${o.filler ? row(s.filler === o.filler, FILL_IMG[o.filler], L('填充物', 'Filler'), nm(C.PACK_FILLERS, o.filler)) : ''}
        ${frag ? row(s.items.filter(x => !x.gift && isFragile(x.id)).every(x => x.prot), 'bubble', L('易碎商品', 'Fragile items'), L('每件都要保护', 'Protect each')) : ''}
        ${o.gift ? row(s.items.some(x => x.gift && x.id === o.gift), GIFT_IMG[o.gift], L('赠品', 'Gift'), giftName(o.gift)) : ''}${o.card ? row(s.card === o.card, CARD_IMG[o.card], L('贺卡', 'Card'), nm(C.PACK_CARDS, o.card)) : ''}
        ${o.paper ? row(s.wrapped && s.paper === o.paper, null, L('包装纸', 'Paper'), nm(C.PACK_PAPERS, o.paper)) : ''}${o.ribbon ? row(s.ribbon === o.ribbon, BOW_IMG[o.ribbon], L('丝带', 'Ribbon'), nm(C.PACK_RIBBONS, o.ribbon)) : ''}
        ${(o.labels || []).map(l => row(s.labels.includes(l), LABEL_IMG[l], L('标签', 'Label'), nm(C.PACK_LABELS, l))).join('')}</ul></div>`; }
  /* ---------- 盒子（分层：后壁 → 底部填充 → 贺卡 → 商品 → 保护 → 前壁 → 盒盖） ---------- */
  function boxDims() { const B = BX() || g().boxes.m; return { W: B.w * k, F: B.h * k, back: Math.round(B.h * k * 0.42), front: Math.round(B.h * k * 0.3) }; }
  function itemHTML(it, bad) { const f = FP(it); const img = it.gift ? GIFT_IMG[it.id] : 'it_' + it.id; const w0 = (it.gift ? C.PACK_GIFTS.find(x => x[0] === it.id)[3] : g().items[it.id].w), h0 = (it.gift ? C.PACK_GIFTS.find(x => x[0] === it.id)[4] : g().items[it.id].h);
    const wrong = api.d === 0 && !it.gift && !order().items[it.id];
    return `<span class="pk-it ${s.sel === it.inst ? 'sel' : ''} ${bad.has(it.inst) ? 'bad' : ''} ${wrong ? 'wrong' : ''}" data-inst="${it.inst}" style="left:${it.x * k}px;top:${it.y * k}px;width:${w0 * k}px;height:${h0 * k}px;transform:translate(-50%,-50%) rotate(${it.r}deg);z-index:${10 + Math.round(it.y)}">
      <i class="pk-fp" style="width:${w0 * k}px;height:${h0 * k}px"></i><img src="${D}${img}.webp" alt="" draggable="false">${it.prot ? `<i class="pk-prot ${it.prot}" style="--m:url(${D}${img}.webp)"></i>` : ''}${!it.gift && isFragile(it.id) && !it.prot ? '<i class="pk-fbad">!</i>' : ''}</span>`; }
  function openBox() { const d = boxDims(), c = COL[s.box.color], bad = badSet();
    return `<div class="pk-box ${s.closing ? 'closing' : ''}" style="width:${d.W}px;--c1:${c[0]};--c2:${c[1]};--c3:${c[2]}">
      <div class="pk-back" style="height:${d.back}px">${s.card ? `<img class="pk-card" src="${D}${CARD_IMG[s.card]}.webp" alt="">` : ''}</div>
      <div class="pk-floor" id="pkFloor" style="height:${d.F}px">${s.filler ? `<i class="pk-fill f-${s.filler}" style="background-image:url(${D}${FILL_IMG[s.filler]}.webp)"></i>` : ''}${s.items.map(it => itemHTML(it, bad)).join('')}</div>
      <div class="pk-front" style="height:${d.front}px"><img src="${D}it_bunny.webp" alt=""></div>
      <i class="pk-flap l"></i><i class="pk-flap r"></i><i class="pk-shadow"></i></div>`; }
  function closedBox() { const d = boxDims(), c = COL[s.box.color]; const pap = s.wrapped && s.paper ? PAPER_BG[s.paper] : null;
    return `<div class="pk-closed ${s.wrapped ? 'wrapped' : ''}" style="width:${d.W}px;--c1:${c[0]};--c2:${c[1]};--c3:${c[2]}">
      <div class="pk-top" style="height:${Math.round(d.F * 0.5)}px;${pap ? `background:${pap}` : ''}">${s.sealed && !s.wrapped ? '<i class="pk-tape"></i>' : ''}${s.ribbon && s.wrapped ? `<i class="pk-rib v" style="--r:${RIB_COL[s.ribbon]}"></i><i class="pk-rib h" style="--r:${RIB_COL[s.ribbon]}"></i>` : ''}</div>
      <div class="pk-face" style="height:${Math.round(d.back + d.front * 1.6)}px;${pap ? `background:${pap}` : ''}">${s.ribbon && s.wrapped ? `<i class="pk-rib v" style="--r:${RIB_COL[s.ribbon]}"></i>` : ''}${!s.wrapped ? `<img class="pk-badge" src="${D}it_bunny.webp" alt="">` : ''}
        <div class="pk-labels">${s.labels.map(l => `<span class="pk-lb l-${l}" data-unlabel="${l}"><img src="${D}${LABEL_IMG[l]}.webp" alt="">${l === 'order' ? `<b>#${esc(order().no)}</b>` : ''}</span>`).join('')}</div></div>
      ${s.ribbon && s.wrapped ? `<img class="pk-bow r-${s.ribbon}" src="${D}${BOW_IMG[s.ribbon]}.webp" alt="">` : ''}${!s.sealed ? `<div class="pk-tapebar" id="pkTape"><img src="${D}bun_tape.webp" alt=""><span>${L('按住胶带往右拖，封箱', 'Drag the tape to seal')}</span><i class="pk-tapefill"></i></div>` : ''}<i class="pk-shadow"></i></div>`; }
  function boxHTML() { if (!s.box) return `<div class="pk-empty"><img src="${D}box_cream.webp" alt=""><span>${L('先在' + App.sideZh() + '选一个包装盒', 'Choose a box ' + App.sideEn())}</span></div>`; return s.closed ? closedBox() : openBox(); }
  /* ---------- 右边：按阶段换的材料架 ---------- */
  function shelf() { const o = order(), st = s.step; const card = (attr, img, name, on, extra) => `<button class="fl-item pk-pick ${on ? 'on' : ''}" ${attr}>${img ? `<img src="${D}${img}.webp" alt="" class="${extra || ''}">` : ''}<span>${name}</span></button>`;
    if (st === 'box') return `<h4>${L('包装盒', 'Box')}</h4><div class="pk-sizes">${C.PACK_BOX.map(b => `<button class="${s.box && s.box.size === b[0] ? 'on' : ''}" data-size="${b[0]}"><i style="width:${18 + C.PACK_BOX.indexOf(b) * 9}px;height:${14 + C.PACK_BOX.indexOf(b) * 6}px"></i>${L(b[1], b[2])}</button>`).join('')}</div>
      <div class="fl-items pk-colors">${C.PACK_COLORS.map(c => card(`data-color="${c[0]}"`, BOX_IMG[c[0]], L(c[1], c[2]), s.box && s.box.color === c[0], 'c-' + c[0])).join('')}</div><p class="bt-how">${L('换盒子时，已经放好的商品会保留。', 'Changing the box keeps your items.')}</p>`;
    if (st === 'fill') return `<h4>${L('填充物', 'Filler')}</h4><div class="fl-items">${C.PACK_FILLERS.map(f => card(`data-fill="${f[0]}"`, FILL_IMG[f[0]], L(f[1], f[2]), s.filler === f[0])).join('')}</div>
      <h4>${L('易碎保护', 'Fragile protection')}</h4><div class="fl-items">${C.PACK_PROT.map(p => card(`data-prot="${p[0]}"`, p[0], L(p[1], p[2]), false)).join('')}</div><p class="bt-how">${L('先点盒里的易碎商品，再点气泡膜或蜂窝纸。', 'Tap a fragile item in the box, then a wrap.')}</p>`;
    if (st === 'items') { const on = C.PACK_ITEMS.filter(x => g().items[x[0]].on !== false && (s.cat === 'all' || CAT_OF[x[0]] === s.cat)); const cnt = {}; s.items.filter(x => !x.gift).forEach(x => { cnt[x.id] = (cnt[x.id] || 0) + 1; });
      return `<div class="fl-tabs pk-cats">${CATS.map(c => `<button class="${s.cat === c[0] ? 'on' : ''}" data-cat="${c[0]}">${L(c[1], c[2])}</button>`).join('')}</div><div class="fl-items pk-goods">${on.map(x => `<button class="fl-item pk-pick" data-take="${x[0]}"><img src="${D}it_${x[0]}.webp" alt=""><span>${L(x[1], x[2])}</span>${cnt[x[0]] ? `<i>${cnt[x[0]]}</i>` : ''}${g().items[x[0]].fragile ? `<em class="pk-fr">${L('易碎', 'Fragile')}</em>` : ''}</button>`).join('')}</div>
        <h4>${L('易碎保护', 'Fragile protection')}</h4><div class="fl-items">${C.PACK_PROT.map(p => card(`data-prot="${p[0]}"`, p[0], L(p[1], p[2]), false)).join('')}</div>`; }
    if (st === 'gift') return `<h4>${L('赠品', 'Gift')}</h4><div class="fl-items">${C.PACK_GIFTS.map(x => card(`data-gift="${x[0]}"`, GIFT_IMG[x[0]], L(x[1], x[2]), s.items.some(t => t.gift && t.id === x[0]))).join('')}</div>
      <h4>${L('贺卡', 'Card')}</h4><div class="fl-items">${C.PACK_CARDS.map(x => card(`data-card="${x[0]}"`, CARD_IMG[x[0]], L(x[1], x[2]), s.card === x[0])).join('')}${card('data-card=""', null, L('不放贺卡', 'No card'), !s.card)}</div>`;
    if (st === 'seal') return `<h4>${L('封箱', 'Seal')}</h4><div class="pk-sealbox"><img src="${D}girl_tape.webp" alt=""><p>${s.sealed ? L('已经封好了。要检查里面可以重新打开。', 'Sealed. You can reopen to check.') : s.closed ? L('按住胶带往右拖过盒盖，或按「贴胶带」。', 'Drag the tape across, or tap Tape.') : L('先合上盒盖。', 'Close the lid first.')}</p>
      ${!s.closed ? `<button class="btn go" data-pk="close">${L('合上盒盖', 'Close lid')}</button>` : !s.sealed ? `<button class="btn go" data-pk="tape">${L('贴胶带', 'Tape')}</button>` : ''}${s.closed ? `<button class="btn ghost" data-pk="reopen">${L('重新打开检查', 'Reopen')}</button>` : ''}</div>`;
    if (st === 'wrap') return `<h4>${L('包装纸', 'Paper')}</h4><div class="fl-items pk-papers">${C.PACK_PAPERS.map(x => `<button class="fl-item pk-pick ${s.paper === x[0] ? 'on' : ''}" data-paper="${x[0]}"><i class="pk-sw" style="background:${PAPER_BG[x[0]]}"></i><span>${L(x[1], x[2])}</span></button>`).join('')}</div>
      ${s.paper && !s.wrapped ? `<button class="btn go pk-wrapbtn" data-pk="wrap">${L('包起来', 'Wrap it')}</button>` : ''}<h4>${L('丝带', 'Ribbon')}</h4><div class="fl-items">${C.PACK_RIBBONS.map(x => card(`data-ribbon="${x[0]}"`, BOW_IMG[x[0]], L(x[1], x[2]), s.ribbon === x[0], 'r-' + x[0])).join('')}</div>`;
    if (st === 'label') return `<h4>${L('快递标签', 'Labels')}</h4><div class="fl-items">${C.PACK_LABELS.map(x => card(`data-label="${x[0]}"`, LABEL_IMG[x[0]], L(x[1], x[2]), s.labels.includes(x[0]))).join('')}</div><p class="bt-how">${L('再点一次可以撕掉。只贴订单要求的标签。', 'Tap again to peel off. Only the labels the order asks for.')}</p>`;
    return ''; }
  function stepBar() { const st = steps(); const i = st.findIndex(x => x[0] === s.step);
    return `<div class="pk-steps">${st.map((x, j) => `<button class="${x[0] === s.step ? 'on' : ''} ${j < i ? 'done' : ''}" data-step="${x[0]}"><i>${j + 1}</i>${L(x[1], x[2])}</button>`).join('')}</div>
      <div class="pk-acts"><button class="btn ghost" data-pk="undo">↶ ${L('撤销', 'Undo')}</button><button class="btn ghost" data-pk="clear">${L('清空', 'Clear')}</button><button class="btn ghost" data-pk="prev" ${i <= 0 ? 'disabled' : ''}>‹ ${L('上一步', 'Back')}</button>${i < st.length - 1 ? `<button class="btn" data-pk="next">${L('下一步', 'Next')} ›</button>` : ''}<button class="btn go" data-pk="done">🎁 ${L('完成订单', 'Deliver')}</button></div>`; }
  function selBar() { const it = s.items.find(x => x.inst === s.sel); if (!it || s.closed) return '';
    return `<div class="fl-selbar pk-selbar"><b>${it.gift ? giftName(it.id) : itemName(it.id)}</b><button class="btn sm" data-pk="rot">⟳ ${L('旋转', 'Rotate')}</button>${!it.gift && isFragile(it.id) ? (it.prot ? `<span class="ok">✓ ${nm(C.PACK_PROT, it.prot)}</span>` : `<button class="btn sm" data-prot="bubble">${L('气泡膜', 'Bubble')}</button><button class="btn sm" data-prot="honey">${L('蜂窝纸', 'Honeycomb')}</button>`) : ''}<button class="btn sm ghost" data-pk="out">${L('取出', 'Take out')}</button></div>`; }
  function render() { if (!root) return;
    root.innerHTML = `<div class="pk">
      <aside class="bt-order pk-order ${root._open ? '' : 'shut'}">${task()}<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button></aside>
      <section class="pk-stage" id="pkStage"><img class="pk-bg" src="${D}bg.webp" alt=""><img class="pk-girl" src="${D}${s.sealed ? 'girl_bow' : s.closed ? 'girl_tape' : s.items.length ? 'girl_gift' : 'girl_clip'}.webp" alt=""><img class="pk-bun" src="${D}${s.closed ? 'bun_tape' : 'bun_hi'}.webp" alt="">
        <div class="wg-msg pk-msg">${L('照订单选盒子、放商品，再封箱包装', 'Box, items, seal and wrap as ordered')}</div><div class="pk-bench" id="pkBench">${boxHTML()}</div><div id="pkSel">${selBar()}</div></section>
      <section class="pk-side" id="pkShelf">${shelf()}</section><section class="pk-bar" id="pkBar">${stepBar()}</section>
      <button class="bt-fab ${root._open ? 'on' : ''}" data-fab aria-label="order"><svg viewBox="0 0 32 32"><rect x="6" y="5" width="20" height="24" rx="3" fill="#FFFCF0" stroke="#A98B48" stroke-width="1.8"/><rect x="11" y="2.5" width="10" height="5" rx="1.5" fill="#C9A95A"/><path d="M10 13h12M10 18h12M10 23h8" stroke="#8FAF6A" stroke-width="2" stroke-linecap="round"/></svg><span>${L('订单', 'Order')}</span></button></div>`;
    measure(); refreshBox(); }
  function measure() { const st = root.querySelector('#pkStage'); if (!st) return; const L0 = g().boxes.l; const narrow = st.clientWidth < 600; k = Math.max(1, Math.min(st.clientWidth * (narrow ? 0.94 : 0.62) / L0.w, st.clientHeight * (narrow ? 0.84 : 0.8) / (L0.h * 1.42))); }
  function refreshBox() { const b = root.querySelector('#pkBench'); if (!b) return; b.innerHTML = boxHTML(); root.querySelector('#pkSel').innerHTML = selBar(); bindTape(); }
  function refresh() { if (!root) return; refreshBox(); root.querySelector('#pkShelf').innerHTML = shelf(); root.querySelector('#pkBar').innerHTML = stepBar();
    const t = root.querySelector('.pk-order'), shut = t.classList.contains('shut'); t.innerHTML = task() + `<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button>`; t.classList.toggle('shut', shut);
    const gi = root.querySelector('.pk-girl'); if (gi) gi.src = D + (s.sealed ? 'girl_bow' : s.closed ? 'girl_tape' : s.items.length ? 'girl_gift' : 'girl_clip') + '.webp'; }
  /* ---------- 拖动摆放 ---------- */
  function onDown(e) { const el = e.target.closest('.pk-it'); if (!el || s.closed) return; e.preventDefault(); const it = s.items.find(x => x.inst === el.dataset.inst); if (!it) return;
    drag = { it, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y, moved: false, el }; cap(root.querySelector('#pkBench'), e.pointerId); if (s.sel !== it.inst) { s.sel = it.inst; root.querySelectorAll('.pk-it.sel').forEach(x => x.classList.remove('sel')); el.classList.add('sel'); root.querySelector('#pkSel').innerHTML = selBar(); } }
  function onMove(e) { if (drag) { const dx = (e.clientX - drag.sx) / k, dy = (e.clientY - drag.sy) / k; if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 2) return; if (!drag.moved) { push(); drag.moved = true; }
      drag.it.x = drag.ox + dx; drag.it.y = drag.oy + dy; clampIt(drag.it); drag.el.style.left = drag.it.x * k + 'px'; drag.el.style.top = drag.it.y * k + 'px'; drag.el.style.zIndex = 10 + Math.round(drag.it.y);
      const bad = badSet(); root.querySelectorAll('.pk-it').forEach(x => x.classList.toggle('bad', bad.has(x.dataset.inst))); return; }
    if (tape) { const r = tape.el.getBoundingClientRect(); tape.p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); tape.el.querySelector('.pk-tapefill').style.width = tape.p * 100 + '%'; } }
  function onUp() { if (drag) { const d = drag; drag = null; if (d.moved) { const bad = badSet(); if (bad.has(d.it.inst)) api.say(L('这里放不下（太挤或超出盒子）', 'Does not fit here')); refresh(); } }
    if (tape) { const t = tape; tape = null; if (t.p > 0.7) doSeal(); else t.el.querySelector('.pk-tapefill').style.width = '0'; } }
  let tape = null; function bindTape() { const t = root && root.querySelector('#pkTape'); if (!t) return; t.addEventListener('pointerdown', e => { e.preventDefault(); tape = { el: t, p: 0 }; cap(t, e.pointerId); }); t.addEventListener('pointermove', onMove); t.addEventListener('pointerup', onUp); t.addEventListener('pointercancel', onUp); }
  /* ---------- 操作 ---------- */
  function take(id, gift) { if (!s.box) { s.step = 'box'; refresh(); return api.say(L('先选包装盒', 'Choose a box first')); } if (s.closed) return api.say(L('盒子已经合上了，先重新打开', 'Reopen the box first')); if (s.items.length >= 16) return api.say(L('盒子里太多东西了', 'Too many items'));
    push(); const it = { inst: 'k' + (++s.seq), id, x: 0, y: 0, r: 0, prot: null, gift: !!gift }; const ok = freeSpot(it); s.items.push(it); s.sel = it.inst;
    api.say(ok ? L(`放进了${gift ? giftName(id) : itemName(id)}，可以拖动调整`, 'Added — drag to adjust') : L('盒子放不下了，换大一点的盒子或挪一挪', 'No room — move things or pick a bigger box')); refresh();
    const el = root.querySelector(`[data-inst="${it.inst}"]`); if (el) el.classList.add('drop'); }
  function doSeal() { if (s.sealed) return; push(); s.sealed = true; api.say(L('封好箱了！', 'Sealed!')); refresh(); }
  function act(a) { const it = s.items.find(x => x.inst === s.sel); const st = steps(); const i = st.findIndex(x => x[0] === s.step);
    if (a === 'next' && i < st.length - 1) { s.step = st[i + 1][0]; s.sel = null; return refresh(); } if (a === 'prev' && i > 0) { s.step = st[i - 1][0]; s.sel = null; return refresh(); }
    if (a === 'rot' && it) { push(); it.r = (it.r + 90) % 360; clampIt(it); if (badSet().has(it.inst)) api.say(L('转了之后放不下，挪一挪', 'Does not fit — move it')); return refresh(); }
    if (a === 'out' && it) { push(); s.items = s.items.filter(x => x !== it); s.sel = null; api.say(L('取出来放回去了', 'Taken out')); return refresh(); }
    if (a === 'undo') { const h = s.hist.pop(); if (!h) return api.say(L('没有可以撤销的', 'Nothing to undo')); Object.assign(s, JSON.parse(h)); s.sel = null; return refresh(); }
    if (a === 'clear') { if (!root._clr) { root._clr = 1; setTimeout(() => { if (root) root._clr = 0; }, 2500); return api.say(L('再按一次「清空」确认（会清空整个盒子）', 'Tap Clear again to confirm')); } root._clr = 0; push(); Object.assign(s, { filler: null, items: [], card: null, closed: false, sealed: false, wrapped: false, paper: null, ribbon: null, labels: [], sel: null }); return refresh(); }
    if (a === 'close') { if (!s.box) return api.say(L('还没有盒子', 'No box yet')); push(); s.closing = true; refreshBox(); setTimeout(() => { if (!root) return; s.closing = false; s.closed = true; s.sel = null; api.say(L('盒盖合上了，贴胶带封箱', 'Lid closed — tape it')); refresh(); }, 450); return; }
    if (a === 'tape') return doSeal();
    if (a === 'reopen') { push(); s.closed = false; s.sealed = false; s.wrapped = false; api.say(L('重新打开了，里面的东西都还在', 'Reopened — everything is still inside')); return refresh(); }
    if (a === 'wrap') { if (!s.sealed) { s.step = 'seal'; refresh(); return api.say(L('先封箱再包装', 'Seal before wrapping')); } push(); s.wrapped = true; api.say(L('包装纸包好了', 'Wrapped')); refresh(); const c = root.querySelector('.pk-closed'); if (c) c.classList.add('wrapping'); return; }
    if (a === 'done') { const o = order(); if (!s.box) return api.say(L('还没有盒子', 'No box yet')); if (!s.sealed) return api.say(L('还没封箱', 'Not sealed yet')); if (o.paper && !s.wrapped) return api.say(L('订单要包装纸，还没包', 'The order needs wrapping paper'));
      const b = root.querySelector('.pk-closed'); if (b) b.classList.add('give'); api.say(L('交付！', 'Delivered!'));
      setTimeout(() => api.submit({ box: s.box, filler: s.filler, items: s.items.map(x => ({ inst: x.inst, id: x.id, x: Math.round(x.x * 10) / 10, y: Math.round(x.y * 10) / 10, r: x.r, prot: x.prot, gift: x.gift, z: Math.round(x.y) })), card: s.card, sealed: s.sealed, paper: s.paper, ribbon: s.ribbon, labels: s.labels.slice(), wrapped: s.wrapped }), 700); } }
  function onClick(e) { const t = e.target; if (drag) return;
    if (t.closest('[data-fold],[data-fab]')) { const o = root.querySelector('.pk-order'); o.classList.toggle('shut'); root._open = !o.classList.contains('shut'); root.querySelector('[data-fab]').classList.toggle('on', root._open); return; }
    const b = t.closest('[data-step],[data-size],[data-color],[data-fill],[data-prot],[data-cat],[data-take],[data-gift],[data-card],[data-paper],[data-ribbon],[data-label],[data-unlabel],[data-pk]'); if (!b) { if (t.closest('#pkFloor') && !t.closest('.pk-it') && s.sel) { s.sel = null; refreshBox(); } return; } const d = b.dataset;
    if (d.step) { s.step = d.step; s.sel = null; return refresh(); } if (d.pk) return act(d.pk); if (d.cat) { s.cat = d.cat; return refresh(); }
    if (d.size || d.color) { if (s.closed) return api.say(L('先重新打开盒子才能换', 'Reopen to change the box')); push(); const nb = Object.assign({ size: 'm', color: 'cream' }, s.box || {}, d.size ? { size: d.size } : {}, d.color ? { color: d.color } : {}); s.box = nb; s.items.forEach(clampIt); api.say(L(`${nm(C.PACK_BOX, nb.size)} · ${nm(C.PACK_COLORS, nb.color)}`, `${nm(C.PACK_BOX, nb.size)} · ${nm(C.PACK_COLORS, nb.color)}`)); return refresh(); }
    if ('fill' in d) { if (!s.box) return api.say(L('先选包装盒', 'Choose a box first')); if (s.closed) return; push(); s.filler = d.fill; api.say(L('铺好填充物了', 'Filler added')); refresh(); const f = root.querySelector('.pk-fill'); if (f) f.classList.add('pour'); return; }
    if (d.prot) { const it = s.items.find(x => x.inst === s.sel); if (!it) return api.say(L('先点盒子里要保护的商品', 'Tap an item in the box first')); if (s.closed) return; push(); it.prot = d.prot; api.say(L(`${it.gift ? giftName(it.id) : itemName(it.id)} 包好了`, 'Protected')); return refresh(); }
    if (d.take) return take(d.take); if (d.gift) { const has = s.items.find(x => x.gift && x.id === d.gift); if (has) { push(); s.items = s.items.filter(x => x !== has); return refresh(); } return take(d.gift, true); }
    if ('card' in d) { if (s.closed) return api.say(L('先重新打开盒子', 'Reopen first')); push(); s.card = d.card || null; api.say(s.card ? L('贺卡放进盒子了', 'Card added') : L('拿出贺卡了', 'Card removed')); return refresh(); }
    if (d.paper) { if (s.wrapped) return api.say(L('已经包好了，要换先撤销', 'Already wrapped — undo to change')); push(); s.paper = d.paper; api.say(L('选好包装纸了，按「包起来」', 'Now tap Wrap it')); return refresh(); }
    if (d.ribbon) { if (!s.wrapped) return api.say(L('先包好包装纸再系丝带', 'Wrap first, then the ribbon')); push(); s.ribbon = d.ribbon; api.say(L('蝴蝶结系好了', 'Bow tied')); return refresh(); }
    if (d.label || d.unlabel) { const l = d.label || d.unlabel; if (!s.sealed) return api.say(L('封箱后才能贴标签', 'Seal first')); push(); s.labels = s.labels.includes(l) ? s.labels.filter(x => x !== l) : s.labels.concat(l); return refresh(); } }
  let ro = null;
  App.workGames.packing = {
    logo: D + 'bun_box.webp',
    mount(el, a, snap) { root = el; api = a; L = a.L; root._open = window.innerWidth >= 1100; el.addEventListener('click', onClick); s = snap && snap.s ? snap.s : blank(); s.closing = false; s.hist = s.hist || [];
      api.onSnap(() => ({ s: JSON.parse(JSON.stringify(Object.assign({}, s, { hist: [] }))) })); render();
      const bench = () => root && root.querySelector('#pkBench'); el.addEventListener('pointerdown', e => { if (bench() && bench().contains(e.target)) onDown(e); }); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp);
      ro = () => { if (!root) return; const k0 = k; measure(); if (Math.abs(k - k0) > 0.01) refreshBox(); }; window.addEventListener('resize', ro); },
    next() { s = blank(); render(); }, unmount() { window.removeEventListener('resize', ro); root = null; drag = null; tape = null; }
  };
  (App.workTutorials = App.workTutorials || {}).packing = [[D + 'girl_clip.webp', '看订单', 'Read the order', '订单夹板写着商品和数量，还有包装盒、填充物、赠品、贺卡、包装纸、丝带和标签的要求。手机在右上角「订单」。', 'The clipboard lists items and every packing requirement.'],
    [D + 'box_matcha.webp', '① 选包装盒', '1 · Pick a box', '选订单写的尺寸和颜色。盒子有真实空间，太小会放不下；换盒子时已经放好的商品会保留。', 'Pick the size and colour. Changing boxes keeps your items.'],
    [D + 'sh_natural.webp', '② 铺保护材料', '2 · Filler', '选订单写的填充物铺在盒底。', 'Lay the filler the order asks for.'],
    [D + 'it_bunny.webp', '③ 拿商品、自由摆放', '3 · Items & placement', '点货架上的商品放进盒子，**按住拖动**调整位置，按「旋转」转方向。红色代表太挤或超出盒子，要挪开。拿错了按「取出」。', 'Tap to add, drag to arrange, Rotate to turn. Red means overlap or outside the box.'],
    [D + 'bubble.webp', '④ 易碎要保护', '4 · Protect fragile items', '有「!」的是易碎商品：点它，再按「气泡膜」或「蜂窝纸」。', 'Tap a fragile item (!) and wrap it in bubble or honeycomb.'],
    [D + 'c_bday.webp', '⑤ 赠品和贺卡', '5 · Gift & card', '订单有写才需要。赠品也要摆进盒子里。', 'Only if the order asks; gifts go in the box too.'],
    [D + 'bun_tape.webp', '⑥ 封箱', '6 · Seal', '按「合上盒盖」，再把胶带往右拖过盒盖（或按「贴胶带」）。封箱后还可以重新打开检查。', 'Close the lid, then drag the tape across. You can reopen to check.'],
    [D + 'bow_pink.webp', '⑦ 包装、丝带、标签', '7 · Wrap, ribbon, labels', '选包装纸按「包起来」，再选丝带；最后贴订单要求的标签。全部好了按「完成订单」。', 'Wrap, tie the ribbon, stick the labels, then Deliver.']];
})();
