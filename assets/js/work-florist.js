/* 职业 05 · 四季花坊 —— 选花材 → 修剪每一枝 → 摆位置 → 包装纸 / 丝带 / 贺卡 → 包装交付（核对在服务器） */
(function () {
  'use strict';
  const App = window.App, C = window.CaratStore; const D = 'assets/money/florist/';
  const PAPER_COL = { pink: ['#F9C9D4', '#F3A9BB'], cream: ['#FBF1DE', '#EBD9B8'], matcha: ['#D6E7BE', '#B5CF94'], gingham: ['#FAD3DC', '#F4B4C3'], floral: ['#FBE0E4', '#F1BFC8'] };
  const TIE = { x: 50, y: 74 };
  /* 包装纸（矢量）：每种纸有自己的花纹；后层是展开的扇形，前层是包住花茎的锥形，有褶皱和明暗 */
  const PAPER = { pink: { base: '#F7C6D2', edge: '#E79AAE', pat: 'sheen' }, cream: { base: '#FBF0DC', edge: '#DCC39A', pat: 'sheen' }, matcha: { base: '#D3E6BA', edge: '#9DBE78', pat: 'sheen' },
    gingham: { base: '#FCE6EC', edge: '#E8A3B6', pat: 'gingham', c: '#F09DB4' }, floral: { base: '#F9D7DF', edge: '#E7A0B3', pat: 'floral', c: '#FFFFFF' } };
  function paperDefs(k, id) { const p = PAPER[k]; let pat = '';
    if (p.pat === 'gingham') pat = `<pattern id="${id}p" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${p.base}"/><rect width="3.5" height="7" fill="${p.c}" opacity=".45"/><rect width="7" height="3.5" fill="${p.c}" opacity=".45"/></pattern>`;
    else if (p.pat === 'floral') pat = `<pattern id="${id}p" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${p.base}"/><g fill="${p.c}" opacity=".95"><circle cx="3" cy="3" r="1.3"/><circle cx="5" cy="3" r="1.3"/><circle cx="4" cy="1.6" r="1.3"/><circle cx="4" cy="4.4" r="1.3"/><circle cx="9" cy="9" r="1.1"/><circle cx="10.6" cy="9" r="1.1"/><circle cx="9.8" cy="7.8" r="1.1"/><circle cx="9.8" cy="10.2" r="1.1"/></g><circle cx="4" cy="3" r=".8" fill="#F6C94E"/><circle cx="9.8" cy="9" r=".7" fill="#F6C94E"/></pattern>`;
    else pat = `<pattern id="${id}p" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="10" height="10" fill="${p.base}"/><rect width="3" height="10" fill="#fff" opacity=".18"/></pattern>`;
    return `<defs>${pat}<linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#5a2a1a" stop-opacity=".16"/></linearGradient><linearGradient id="${id}v" y1="0" y2="1" x1="0" x2="0"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#5a2a1a" stop-opacity=".2"/></linearGradient></defs>`; }
  function paperBack(k, w) { const p = PAPER[k]; const id = 'pb' + k; const t = w ? 4 : 0;
    const d = `M50 82 L${10 + t} ${34 + t} Q${14 + t} ${22 + t} ${23 + t} ${26 + t} Q${28 + t} ${12 + t} 38 ${18 + t} Q50 ${5 + t} 62 ${18 + t} Q${72 - t} ${12 + t} ${77 - t} ${26 + t} Q${86 - t} ${22 + t} ${90 - t} ${34 + t} Z`;
    return `<svg class="fl-paper-back" viewBox="0 0 100 100" preserveAspectRatio="none">${paperDefs(k, id)}<path d="${d}" fill="url(#${id}p)" stroke="${p.edge}" stroke-width=".6" vector-effect="non-scaling-stroke"/><path d="${d}" fill="url(#${id}v)"/>
      <path d="M50 82 L30 22 M50 82 L50 10 M50 82 L70 22" stroke="${p.edge}" stroke-opacity=".45" stroke-width=".5" fill="none" vector-effect="non-scaling-stroke"/></svg>`; }
  function paperFront(k, w) { const p = PAPER[k]; const id = 'pf' + k; const t = w ? 3 : 0;
    const left = `M${16 + t} ${52 + t} Q${30 + t} ${62} 52 ${57 + t / 2} L56 97 Q49 99.5 43 97 Z`, right = `M${84 - t} ${50 + t} Q${70 - t} ${60} 48 ${58 + t / 2} L43 97 Q50 99 57 97 Z`;
    return `<svg class="fl-paper-front" viewBox="0 0 100 100" preserveAspectRatio="none">${paperDefs(k, id)}
      <path d="${right}" fill="url(#${id}p)" stroke="${p.edge}" stroke-width=".6" vector-effect="non-scaling-stroke"/><path d="${right}" fill="url(#${id}s)" opacity=".9"/>
      <path d="${left}" fill="url(#${id}p)" stroke="${p.edge}" stroke-width=".7" vector-effect="non-scaling-stroke"/><path d="${left}" fill="url(#${id}s)"/>
      <path d="M${24 + t} ${57 + t} Q38 74 47 95 M${36 + t} ${60} Q44 78 50 96" stroke="#fff" stroke-opacity=".55" stroke-width=".7" fill="none" vector-effect="non-scaling-stroke"/>
      <path d="M${16 + t} ${52 + t} Q${30 + t} 62 52 ${57 + t / 2}" stroke="#fff" stroke-opacity=".8" stroke-width="1.2" fill="none" vector-effect="non-scaling-stroke"/></svg>`; }
  let root, api, L, s, drag = null;
  const cfg = () => C.workCfg().games.florist; const order = () => api.order();
  const nm = (list, k) => { const r = list.find(x => x[0] === k); return r ? L(r[1], r[2]) : k; };
  const fname = k => nm(C.FLW_FLOWERS, k);
  const on = (list, map) => list.filter(x => !map || !map[x[0]] || map[x[0]].on !== false);
  const blank = () => ({ tab: 'flower', stems: [], sel: null, paper: null, ribbon: null, card: null, wrapped: false, seq: 0 });
  const cap = (el, id) => { try { el.setPointerCapture(id); } catch (e) { /* 忽略 */ } };
  /* 新花自动排成扇形：越多越往外 */
  function spot(i) { const ring = i < 1 ? 0 : i < 7 ? 1 : 2; const k = ring === 0 ? 0 : ring === 1 ? i - 1 : i - 7; const n = ring === 1 ? 6 : 10; const a = -Math.PI / 2 + (k / Math.max(1, n - 1) - 0.5) * (ring === 1 ? 1.9 : 2.4);
    const rad = ring * 15; return { x: Math.round(50 + Math.cos(a) * rad * 1.25), y: Math.round(34 + Math.sin(a) * rad + ring * 6) }; }
  const count = () => { const c = {}; s.stems.forEach(x => { c[x.f] = (c[x.f] || 0) + 1; }); return c; };
  /* ---------- 花束 ---------- */
  function stemSVG() { return `<svg class="fl-stems" viewBox="0 0 100 100" preserveAspectRatio="none">${s.stems.slice().sort((a, b) => a.z - b.z).map(x => { const ex = TIE.x + (x.x - TIE.x) * -0.08, ey = x.trim ? TIE.y + 14 : TIE.y + 26;
    return `<path d="M${x.x} ${x.y + 6} Q${(x.x + TIE.x) / 2} ${(x.y + TIE.y) / 2 + 4} ${TIE.x} ${TIE.y} L${ex} ${ey}" stroke="${x.f === 'lavender' || x.f === 'eucalyptus' ? '#6E9A55' : '#5E8F45'}" stroke-width="1.1" fill="none" vector-effect="non-scaling-stroke" class="${x.trim ? '' : 'long'}"/>${x.trim ? `<circle cx="${ex}" cy="${ey}" r=".9" fill="#9DBF7A"/>` : ''}`; }).join('')}</svg>`; }
  function bouquetHTML() { const o = order(); const pc = s.paper && PAPER_COL[s.paper];
    return `${s.paper ? paperBack(s.paper, s.wrapped) : ''}${stemSVG()}
      ${s.stems.map(x => `<span class="fl-head ${s.sel === x.id ? 'sel' : ''} ${x.trim ? 'trim' : 'raw'}" data-st="${x.id}" style="left:${x.x}%;top:${x.y}%;z-index:${10 + x.z};--r:${(x.x - 50) * 0.7}deg"><img src="${D}${x.f}.webp" alt="" draggable="false">${x.trim ? '' : `<i class="fl-cut" title="${L('还没修剪', 'Not trimmed')}">✂</i>`}</span>`).join('')}
      ${pc ? paperFront(s.paper, s.wrapped) : ''}
      ${s.ribbon ? `<img class="fl-ribbon" src="${D}r_${s.ribbon}.webp" alt="">` : ''}${s.card ? `<img class="fl-card" src="${D}c_${s.card}.webp" alt="">` : ''}
      ${!s.stems.length ? `<span class="fl-empty">${L('从' + App.sideZh() + '选花材放进来', 'Pick flowers ' + App.sideEn() + ' to start')}</span>` : ''}`; }
  function selBar() { const x = s.stems.find(t => t.id === s.sel); if (!x || s.wrapped) return '';
    return `<div class="fl-selbar"><b>${fname(x.f)}</b>${x.trim ? `<span class="ok">✓ ${L('已修剪', 'Trimmed')}</span>` : `<button class="btn sm" data-fl="trim">✂ ${L('修剪花茎', 'Trim')}</button>`}<button class="btn sm ghost" data-fl="front">${L('放前面', 'To front')}</button><button class="btn sm ghost" data-fl="del">${L('拿掉', 'Remove')}</button></div>`; }
  /* ---------- 订单 ---------- */
  function task() { const o = order(), c = count(); const th = C.FLW_THEMES.find(t => t[0] === o.theme);
    const row = (ok, a, b) => `<li class="${ok ? 'ok' : ''}"><span>${a}</span><b>${b}</b></li>`;
    return `<div class="bt-clip"></div><h3>${L('花束订单', 'Bouquet order')} <span class="fm-no">#${App.esc(o.no)}</span></h3><img class="fm-tk-bun" src="${D}bun2.webp" alt="">
      <div class="fl-theme">「${th ? L(th[1], th[2]) : ''}」</div>
      <ul class="dv-stats fl-list">${Object.keys(o.items).map(k => row(c[k] === o.items[k], `<img src="${D}${k}.webp" alt="">${fname(k)}`, `${c[k] || 0} / ${o.items[k]}`)).join('')}
        ${row(s.paper === o.paper, L('包装纸', 'Paper'), nm(C.FLW_PAPERS, o.paper))}${o.ribbon ? row(s.ribbon === o.ribbon, L('丝带', 'Ribbon'), nm(C.FLW_RIBBONS, o.ribbon)) : ''}${o.card ? row(s.card === o.card, L('贺卡', 'Card'), nm(C.FLW_CARDS, o.card)) : ''}</ul>
      <p class="bt-tip">${L('每一枝都要修剪（点花 → ✂）。', 'Trim every stem (tap a flower → ✂).')}${o.ribbon ? '' : L('这单不用丝带。', ' No ribbon needed.')}</p>`; }
  function shelf() { const g = cfg(); const tabs = [['flower', L('花材', 'Flowers')], ['paper', L('包装纸', 'Paper')], ['ribbon', L('丝带', 'Ribbon')], ['card', L('贺卡', 'Card')]];
    let items = '';
    if (s.tab === 'flower') items = on(C.FLW_FLOWERS, g.flowersOn).map(f => `<button class="fl-item" data-add="${f[0]}"><img src="${D}${f[0]}.webp" alt=""><span>${L(f[1], f[2])}</span>${count()[f[0]] ? `<i>${count()[f[0]]}</i>` : ''}</button>`).join('');
    if (s.tab === 'paper') items = on(C.FLW_PAPERS, g.papersOn).map(p => `<button class="fl-item ${s.paper === p[0] ? 'on' : ''}" data-paper="${p[0]}"><img src="${D}p_${p[0]}.webp" alt=""><span>${L(p[1], p[2])}</span></button>`).join('');
    if (s.tab === 'ribbon') items = on(C.FLW_RIBBONS, g.ribbonsOn).map(p => `<button class="fl-item ${s.ribbon === p[0] ? 'on' : ''}" data-ribbon="${p[0]}"><img src="${D}r_${p[0]}.webp" alt=""><span>${L(p[1], p[2])}</span></button>`).join('') + `<button class="fl-item none ${s.ribbon ? '' : 'on'}" data-ribbon=""><span>${L('不用丝带', 'None')}</span></button>`;
    if (s.tab === 'card') items = on(C.FLW_CARDS, g.cardsOn).map(p => `<button class="fl-item ${s.card === p[0] ? 'on' : ''}" data-card="${p[0]}"><img src="${D}c_${p[0]}.webp" alt=""><span>${L(p[1], p[2])}</span></button>`).join('') + `<button class="fl-item none ${s.card ? '' : 'on'}" data-card=""><span>${L('不用贺卡', 'None')}</span></button>`;
    return `<div class="fl-tabs">${tabs.map(t => `<button class="${s.tab === t[0] ? 'on' : ''}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div><div class="fl-items">${items}</div>`; }
  function render() { if (!root) return;
    root.innerHTML = `<div class="fl">
      <aside class="bt-order fl-order ${root._open ? '' : 'shut'}">${task()}<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button></aside>
      <section class="fl-stage"><img class="fl-bg" src="${D}bg.webp" alt=""><img class="fl-girl" src="${D}girl.webp" alt=""><div class="wg-msg fl-msg">${L('选花材、修剪、摆好，再包装', 'Pick, trim, arrange, wrap')}</div>
        <div class="fl-bq ${s.wrapped ? 'done' : ''}" id="flBq">${bouquetHTML()}</div><div id="flSel">${selBar()}</div></section>
      <section class="fl-side" id="flShelf">${shelf()}</section>
      <section class="fl-acts"><button class="btn ghost" data-fl="undo">↶ ${L('撤销', 'Undo')}</button><button class="btn ghost" data-fl="clear">${L('清空', 'Clear')}</button><button class="btn go" data-fl="wrap" ${s.wrapped ? 'disabled' : ''}>🎀 ${s.wrapped ? L('已包装', 'Wrapped') : L('包装花束', 'Wrap')}</button><button class="btn go" data-fl="done">${L('交给顾客', 'Hand over')}</button></section>
      <button class="bt-fab ${root._open ? 'on' : ''}" data-fab aria-label="order"><svg viewBox="0 0 32 32"><rect x="6" y="5" width="20" height="24" rx="3" fill="#FFFCF0" stroke="#A98B48" stroke-width="1.8"/><rect x="11" y="2.5" width="10" height="5" rx="1.5" fill="#C9A95A"/><path d="M10 13h12M10 18h12M10 23h8" stroke="#8FAF6A" stroke-width="2" stroke-linecap="round"/></svg><span>${L('订单', 'Order')}</span></button></div>`;
    bindBq(); }
  function refresh() { root.querySelector('#flBq').innerHTML = bouquetHTML(); root.querySelector('#flBq').classList.toggle('done', s.wrapped); root.querySelector('#flSel').innerHTML = selBar(); root.querySelector('#flShelf').innerHTML = shelf();
    const t = root.querySelector('.fl-order'), shut = t.classList.contains('shut'); t.innerHTML = task() + `<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button>`; t.classList.toggle('shut', shut);
    const w = root.querySelector('[data-fl="wrap"]'); w.disabled = s.wrapped; w.innerHTML = '🎀 ' + (s.wrapped ? L('已包装', 'Wrapped') : L('包装花束', 'Wrap')); }
  /* ---------- 拖动花朵 ---------- */
  function bindBq() { const bq = root.querySelector('#flBq');
    bq.addEventListener('pointerdown', e => { const h = e.target.closest('[data-st]'); if (!h || s.wrapped) return; e.preventDefault(); const r = bq.getBoundingClientRect(); const x = s.stems.find(t => t.id === h.dataset.st); drag = { x, r, sx: e.clientX, sy: e.clientY, ox: x.x, oy: x.y, moved: false, el: h }; cap(bq, e.pointerId); });
    bq.addEventListener('pointermove', e => { if (!drag) return; const dx = (e.clientX - drag.sx) / drag.r.width * 100, dy = (e.clientY - drag.sy) / drag.r.height * 100; if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true; if (!drag.moved) return;
      drag.x.x = Math.max(12, Math.min(88, Math.round(drag.ox + dx))); drag.x.y = Math.max(6, Math.min(62, Math.round(drag.oy + dy))); drag.el.style.left = drag.x.x + '%'; drag.el.style.top = drag.x.y + '%'; drag.el.style.setProperty('--r', ((drag.x.x - 50) * 0.7) + 'deg'); const sv = bq.querySelector('.fl-stems'); if (sv) sv.outerHTML = stemSVG(); });
    const up = () => { if (!drag) return; const d = drag; drag = null; s.sel = d.x.id; if (!d.moved) { refresh(); return; } refresh(); };
    bq.addEventListener('pointerup', up); bq.addEventListener('pointercancel', up); }
  /* ---------- 操作 ---------- */
  function add(f) { if (s.wrapped) return api.say(L('已经包装了，要改先拿掉包装（撤销）', 'Already wrapped — undo first')); if (s.stems.length >= 20) return api.say(L('花束放不下了', 'The bouquet is full'));
    const p = spot(s.stems.length); const x = { id: 'f' + (++s.seq), f, trim: false, x: p.x, y: p.y, r: 0, z: s.seq }; s.stems.push(x); s.sel = x.id; s.last = ['add', x.id]; api.say(L(`加了一枝${fname(f)}，记得修剪`, `Added ${fname(f)} — remember to trim`)); refresh(); }
  function trim(id) { const x = s.stems.find(t => t.id === id); if (!x || x.trim) return; const h = root.querySelector(`[data-st="${id}"]`); if (h) h.classList.add('cutting'); setTimeout(() => { x.trim = true; s.last = ['trim', id]; api.say(L('修剪好了 ✂', 'Trimmed ✂')); refresh(); }, 380); }
  function act(a) { const x = s.stems.find(t => t.id === s.sel);
    if (a === 'trim' && x) return trim(x.id);
    if (a === 'front' && x) { x.z = ++s.seq; return refresh(); }
    if (a === 'del' && x) { s.stems = s.stems.filter(t => t !== x); s.sel = null; return refresh(); }
    if (a === 'undo') { if (s.wrapped) { s.wrapped = false; api.say(L('拆开包装了', 'Unwrapped')); return refresh(); } const l = s.last; s.last = null; if (!l) return api.say(L('没有可以撤销的', 'Nothing to undo'));
      if (l[0] === 'add') s.stems = s.stems.filter(t => t.id !== l[1]); if (l[0] === 'trim') { const t = s.stems.find(q => q.id === l[1]); if (t) t.trim = false; } if (l[0] === 'paper') s.paper = l[1]; if (l[0] === 'ribbon') s.ribbon = l[1]; if (l[0] === 'card') s.card = l[1]; return refresh(); }
    if (a === 'clear') { if (!s.stems.length && !s.paper) return; if (!root._clr) { root._clr = 1; setTimeout(() => { if (root) root._clr = 0; }, 2500); return api.say(L('再按一次「清空」确认', 'Tap Clear again to confirm')); } root._clr = 0; Object.assign(s, blank(), { tab: s.tab, seq: s.seq }); return refresh(); }
    if (a === 'wrap') { if (!s.stems.length) return api.say(L('先放花材', 'Add flowers first')); if (!s.paper) { s.tab = 'paper'; refresh(); return api.say(L('先选包装纸', 'Choose a paper first')); } const raw = s.stems.filter(t => !t.trim).length; if (raw) return api.say(L(`还有 ${raw} 枝没修剪`, `${raw} stem(s) not trimmed`));
      s.wrapped = true; s.sel = null; api.say(L('包好了！', 'Wrapped!')); return refresh(); }
    if (a === 'done') { if (!s.wrapped) return api.say(L('先按「包装花束」', 'Wrap it first'));
      root.querySelector('#flBq').classList.add('give'); setTimeout(() => api.submit({ stems: s.stems.map(t => ({ f: t.f, trim: t.trim, x: t.x, y: t.y, r: Math.round((t.x - 50) * 0.7), z: t.z })), paper: s.paper, ribbon: s.ribbon, card: s.card, wrapped: true }), 700); } }
  function onClick(e) { const t = e.target;
    if (t.closest('[data-fold],[data-fab]')) { const o = root.querySelector('.fl-order'); o.classList.toggle('shut'); root._open = !o.classList.contains('shut'); root.querySelector('[data-fab]').classList.toggle('on', root._open); return; }
    const b = t.closest('[data-tab],[data-add],[data-paper],[data-ribbon],[data-card],[data-fl]'); if (!b) return; const d = b.dataset;
    if (d.tab) { s.tab = d.tab; return refresh(); } if (d.add) return add(d.add); if (d.fl) return act(d.fl);
    for (const k of ['paper', 'ribbon', 'card']) if (k in d) { if (s.wrapped && k === 'paper') return api.say(L('已经包装了，先撤销再换纸', 'Undo the wrap to change paper')); s.last = [k, s[k]]; s[k] = d[k] || null; api.say(d[k] ? L('换上了', 'Done') : L('不用了', 'Removed')); return refresh(); } }
  App.workGames.florist = {
    logo: D + 'bun2.webp',
    mount(el, a, snap) { root = el; api = a; L = a.L; root._open = window.innerWidth >= 1100; el.addEventListener('click', onClick); s = snap && snap.s ? snap.s : blank(); api.onSnap(() => ({ s: JSON.parse(JSON.stringify(s)) })); render(); },
    next() { s = blank(); render(); }, unmount() { root = null; drag = null; }
  };
  (App.workTutorials = App.workTutorials || {}).florist = [[D + 'bun2.webp', '看订单', 'Read the order', '订单写着主题、每种花要几枝、包装纸，有时还有丝带和贺卡。', 'The order lists flowers, counts, paper, and sometimes ribbon and card.'],
    [D + 'rose_pink.webp', '① 选花材', '1 · Pick flowers', '在「花材」点一下就放一枝进花束。种类和枝数要刚好。', 'Tap a flower to add one stem. Match kinds and counts exactly.'],
    [D + 'tulip.webp', '② 修剪每一枝', '2 · Trim every stem', '点花束里的花，再按「✂ 修剪花茎」。有 ✂ 标记的就是还没修剪的。**每一枝都要修剪**。', 'Tap a flower, then ✂ Trim. Every stem must be trimmed.'],
    [D + 'hydrangea.webp', '③ 摆位置', '3 · Arrange', '按住花朵拖动，可以换位置；「放前面」调整前后。摆法不影响工资，好看就好。', 'Drag flowers around; layout does not affect pay.'],
    [D + 'p_pink.webp', '④ 包装纸、丝带、贺卡', '4 · Paper, ribbon, card', '在分页里选订单写的包装纸；订单有写才需要丝带和贺卡。', 'Choose the paper; ribbon and card only if the order asks.'],
    [D + 'r_pink.webp', '⑤ 包装、交付', '5 · Wrap & hand over', '按「包装花束」，再按「交给顾客」。包装后想改可以按「撤销」拆开。', 'Wrap, then hand over. Undo unwraps.']];
})();
