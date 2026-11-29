/* 职业 04 · 星星快递站 —— 传送带 → 扫描 → 分拣（地区 / 易碎 / 加急 / 大型）→ 装车交付（核对在服务器） */
(function () {
  'use strict';
  const App = window.App, C = window.CaratStore; const D = 'assets/money/delivery/';
  const IMG = { small: 'box_s', medium: 'box_m', large: 'box_l', bag: 'bag', long: 'crate', fragile: 'fragile', urgent: 'box_star', oversize: 'box_l' };
  const REG_COL = { star: '#F2C14E', moon: '#8E9BE0', peach: '#F29BB0', jade: '#5DAA6F' };
  const SPECIAL = { fragile: ['fragile', 'bin_p', '易碎品专区', 'Fragile zone'], urgent: ['urgent', 'bin_y', '加急件专区', 'Urgent zone'], oversize: ['large', 'bin_b', '大型包裹区', 'Large parcel zone'] };
  let root, api, L, s, tm = 0, last = 0;
  const cfg = () => C.workCfg().games.delivery; const rname = k => { const r = C.DLV_REGIONS.find(x => x[0] === k); return r ? L(r[1], r[2]) : k; }; const tname = k => { const t = C.DLV_TYPES.find(x => x[0] === k); return t ? L(t[1], t[2]) : k; };
  const order = () => api.order();
  const blank = () => ({ queue: order().parcels.map(p => p.id), belt: [], pending: [], sel: null, info: {}, bins: {}, spawnIn: 0.6, loaded: false, truck: 0 });
  const parcel = id => order().parcels.find(p => p.id === id);
  const sortedCount = () => Object.keys(s.bins).length;
  function req(p) { return p.type === 'fragile' ? L('先包气泡膜，再放进易碎品专区', 'Wrap in bubble film, then the fragile zone') : p.type === 'urgent' ? L('优先处理，放进加急件专区', 'Priority — urgent zone') : p.type === 'oversize' ? L('太大了，放进大型包裹区', 'Too big — large parcel zone') : L('放进对应地区的分拣箱', 'Into its region bin'); }
  /* ---------- 传送带 ---------- */
  function step(dt) { const c = cfg(); let dirty = false;
    s.belt.forEach(b => { if (b.id === s.sel) return; b.x += dt / c.beltSec; if (b.x >= 1) { b.x = 1; if (s.pending.length < c.pendingCap) { s.pending.push(b.id); b.gone = true; dirty = true; } } });
    s.belt = s.belt.filter(b => !b.gone);
    if (s.queue.length && s.pending.length < c.pendingCap) { s.spawnIn -= dt; if (s.spawnIn <= 0 && !s.belt.some(b => b.x < 0.12)) { s.belt.push({ id: s.queue.shift(), x: 0 }); s.spawnIn = c.spawnSec; dirty = true; } }
    if (dirty) renderBelt(); else moveBelt(); }
  function loop() { clearInterval(tm); last = performance.now(); tm = setInterval(() => { const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now; if (!root || api.paused()) return; step(dt); }, 100); }
  /* ---------- 画面 ---------- */
  const pImg = (p, cls) => `<span class="dv-p ${cls || ''} t-${p.type}" data-pid="${p.id}"><img src="${D}${IMG[p.type]}.webp" alt="">${p.type === 'fragile' ? `<i class="dv-lbl fr">⚠ ${L('易碎', 'Fragile')}</i>` : p.type === 'urgent' ? `<i class="dv-lbl ur">⚡ ${L('加急', 'Urgent')}</i>` : p.type === 'oversize' ? `<i class="dv-lbl ov">⇔ ${L('超大', 'XL')}</i>` : ''}${s.info[p.id] && s.info[p.id].scanned ? `<i class="dv-reg" style="--c:${REG_COL[p.region]}">${rname(p.region)}</i>` : '<i class="dv-code">▮▯▮▮▯▮</i>'}${s.info[p.id] && s.info[p.id].prot ? '<i class="dv-prot"></i>' : ''}</span>`;
  function beltHTML() { return s.belt.map(b => `<span class="dv-slot ${b.id === s.sel ? 'sel' : ''}" style="left:${16 + b.x * 60}%" data-pick="${b.id}">${pImg(parcel(b.id))}</span>`).join(''); }
  function renderBelt() { const z = root && root.querySelector('#dvBelt'); if (!z) return; z.innerHTML = beltHTML(); const pd = root.querySelector('#dvPend'); if (pd) pd.innerHTML = s.pending.map(id => `<span class="dv-pend" data-pick="${id}">${pImg(parcel(id))}</span>`).join('') + (s.pending.length >= cfg().pendingCap ? `<i class="dv-full">${L('待处理区满了，传送带暂停', 'Holding area full — belt paused')}</i>` : ''); renderTask(); }
  function moveBelt() { s.belt.forEach(b => { const el = root.querySelector(`[data-pick="${b.id}"].dv-slot`); if (el) el.style.left = (16 + b.x * 60) + '%'; }); }
  function task() { const o = order(); const n = o.parcels.length; let ok = 0, bad = 0; o.parcels.forEach(p => { const bn = s.bins[p.id]; if (!bn) return; const good = p.type === 'fragile' ? bn.bin === 'fragile' && s.info[p.id].prot && bn.region === p.region : p.type === 'urgent' ? bn.bin === 'urgent' && bn.region === p.region : p.type === 'oversize' ? bn.bin === 'large' && bn.region === p.region : bn.bin === p.region; good ? ok++ : bad++; });
    const sp = o.parcels.filter(p => ['fragile', 'urgent', 'oversize'].includes(p.type));
    return `<div class="bt-clip"></div><h3>${L('快递任务', 'Delivery job')} <span class="fm-no">#${App.esc(o.no)}</span></h3><img class="fm-tk-bun" src="${D}bun_scan.webp" alt="">
      <ul class="dv-stats"><li><span>${L('本批包裹', 'Parcels')}</span><b>${n}</b></li><li><span>${L('已处理', 'Sorted')}</span><b>${sortedCount()}</b></li>${api.d === 0 ? `<li class="ok"><span>${L('分对', 'Correct')}</span><b>${ok}</b></li><li class="bad"><span>${L('分错', 'Wrong')}</span><b>${bad}</b></li>` : ''}</ul>
      <div class="dv-regs">${o.regions.map(r => `<span style="--c:${REG_COL[r]}">${rname(r)}</span>`).join('')}</div>
      ${sp.length ? `<p class="bt-tip"><b>${L('特殊包裹', 'Special parcels')}：</b>${sp.map(p => `${p.id} ${tname(p.type)}`).join('、')}<br>${L('专区里也要选对目的地区。', 'Choose the region inside special zones too.')}</p>` : `<p class="bt-tip">${L('点包裹 → 扫描 → 点地区分拣箱。全部分完后装车。', 'Tap a parcel → scan → tap its bin. Then load the truck.')}</p>`}`; }
  function renderTask() { const t = root.querySelector('.dv-order'); if (!t) return; const shut = t.classList.contains('shut'); t.innerHTML = task() + `<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button>`; t.classList.toggle('shut', shut); }
  function selHTML() { if (!s.sel) return `<div class="dv-hint">${L('点传送带或待处理区的包裹开始处理', 'Tap a parcel on the belt or in the holding area')}</div>`; const p = parcel(s.sel), inf = s.info[p.id] || {};
    if (!inf.scanned) return `<div class="dv-scanbox"><div class="dv-onpad">${pImg(p, 'big')}<span class="dv-beam"></span></div><button class="btn dv-go" data-dv="scan"><img src="${D}scanner.webp" alt=""> ${L('扫描条码', 'Scan barcode')}</button></div>`;
    return `<div class="dv-scanbox done"><div class="dv-onpad">${pImg(p, 'big')}</div><div class="dv-info"><b>#${p.id} · ${tname(p.type)}</b><span>${L('收件地区', 'Region')}：<i style="--c:${REG_COL[p.region]}">${rname(p.region)}</i></span><span class="dv-req">${req(p)}</span>
      ${p.type === 'fragile' ? (inf.prot ? `<span class="dv-ok">✓ ${L('已包气泡膜', 'Wrapped')}</span>` : `<button class="btn sm" data-dv="wrap"><img src="${D}bubble.webp" alt=""> ${L('包气泡膜', 'Bubble wrap')}</button>`) : ''}</div></div>`; }
  function binsHTML() { const o = order(); const inBin = k => Object.keys(s.bins).filter(id => s.bins[id].bin === k);
    const bin = (k, img, title, col, extra) => `<button class="dv-bin" data-bin="${k}" style="--c:${col || '#7FB069'}"><img src="${D}${img}.webp" alt=""><b>${title}</b><span class="dv-in">${inBin(k).map(id => `<i data-take="${id}" title="${L('取回', 'Take back')}"><img src="${D}${IMG[parcel(id).type]}.webp" alt=""></i>`).join('')}</span>${extra || ''}</button>`;
    return `<h4>${L('分拣区', 'Sorting')}</h4><div class="dv-bins">${o.regions.map(r => bin(r, 'bin_g', rname(r), REG_COL[r])).join('')}${Object.keys(SPECIAL).filter(t => (cfg().typesOn[t] || {}).on !== false).map(t => { const sp = SPECIAL[t]; return bin(sp[0], sp[1], L(sp[2], sp[3]), '#C9A44A'); }).join('')}</div>
      <p class="bt-how">${L('点已分拣的小包裹可以取回重新分拣', 'Tap a parcel in a bin to take it back')}</p>`; }
  function render() { if (!root) return;
    root.innerHTML = `<div class="dv">
      <aside class="bt-order dv-order ${root._open ? '' : 'shut'}">${task()}<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button></aside>
      <section class="dv-stage"><img class="dv-bg" src="${D}bg.webp" alt=""><img class="dv-truck ${s.truck ? 'go' : ''}" src="${D}truck.webp" alt=""><div class="dv-belt" id="dvBelt">${beltHTML()}</div>
        <img class="dv-scanner" src="${D}scanner.webp" alt=""><div class="dv-pendzone"><b>${L('待处理区', 'Holding')}</b><div id="dvPend"></div></div><img class="dv-girl" src="${D}girl.webp" alt=""><img class="dv-bun" src="${D}bun_box.webp" alt="">
        <div class="wg-msg dv-msg">${L('包裹来了！点它扫描', 'Parcels incoming — tap to scan')}</div></section>
      <section class="dv-side"><div class="dv-sel" id="dvSel">${selHTML()}</div><div id="dvSide">${binsHTML()}</div></section>
      <section class="dv-load"><div class="dv-loadinfo">${L('已分拣', 'Sorted')} <b>${sortedCount()} / ${order().parcels.length}</b></div><button class="btn go dv-loadbtn" data-dv="load" ${s.loaded ? 'disabled' : ''}><img src="${D}truck.webp" alt=""> ${s.loaded ? L('已装车', 'Loaded') : L('整箱装车并发车', 'Load & dispatch')}</button></section>
      <button class="bt-fab ${root._open ? 'on' : ''}" data-fab aria-label="order"><svg viewBox="0 0 32 32"><rect x="6" y="5" width="20" height="24" rx="3" fill="#FFFCF0" stroke="#A98B48" stroke-width="1.8"/><rect x="11" y="2.5" width="10" height="5" rx="1.5" fill="#C9A95A"/><path d="M10 13h12M10 18h12M10 23h8" stroke="#8FAF6A" stroke-width="2" stroke-linecap="round"/></svg><span>${L('任务', 'Job')}</span></button></div>`;
    renderBelt(); }
  function refreshSel() { root.querySelector('#dvSel').innerHTML = selHTML(); }
  function refreshSide() { root.querySelector('#dvSide').innerHTML = binsHTML(); root.querySelector('.dv-loadinfo').innerHTML = `${L('已分拣', 'Sorted')} <b>${sortedCount()} / ${order().parcels.length}</b>`; renderTask(); }
  function fold() { const t = root.querySelector('.dv-order'); t.classList.toggle('shut'); root._open = !t.classList.contains('shut'); const fb = root.querySelector('[data-fab]'); if (fb) fb.classList.toggle('on', root._open); }
  /* ---------- 操作 ---------- */
  function pick(id) { if (s.sel && s.sel !== id) { /* 换一件：原来那件放回原位 */ } s.sel = id; renderBelt(); refreshSel(); }
  function scan() { const p = parcel(s.sel); if (!p) return; const box = root.querySelector('.dv-scanbox'); box.classList.add('scanning'); api.say(L('扫描中…', 'Scanning…')); setTimeout(() => { s.info[p.id] = Object.assign({}, s.info[p.id], { scanned: true }); refreshSel(); renderBelt(); api.say(L(`#${p.id} → ${rname(p.region)} · ${tname(p.type)}`, `#${p.id} → ${rname(p.region)} · ${tname(p.type)}`)); }, 650); }
  function drop(bin, region) { const p = parcel(s.sel); if (!p) return api.say(L('先点一件包裹', 'Pick a parcel first')); const inf = s.info[p.id] || {}; if (!inf.scanned) return api.say(L('还没扫描，不能分拣', 'Scan it first'));
    const special = ['fragile', 'urgent', 'large'].includes(bin); if (special && !region) return chooseRegion(bin);
    s.bins[p.id] = { bin, region: special ? region : bin }; s.belt = s.belt.filter(b => b.id !== p.id); s.pending = s.pending.filter(x => x !== p.id); s.sel = null;
    api.say(L(`已放进「${special ? ({ fragile: '易碎品专区', urgent: '加急件专区', large: '大型包裹区' })[bin] + ' · ' + rname(region) : rname(bin)}」`, 'Sorted')); renderBelt(); refreshSel(); refreshSide();
    const el = root.querySelector(`[data-bin="${bin}"]`); if (el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
  function chooseRegion(bin) { const o = order(); const z = root.querySelector('#dvSel'); z.insertAdjacentHTML('beforeend', `<div class="dv-regpick"><b>${L('专区里要放哪个地区？', 'Which region?')}</b>${o.regions.map(r => `<button data-rp="${r}" data-rb="${bin}" style="--c:${REG_COL[r]}">${rname(r)}</button>`).join('')}</div>`); }
  function take(id) { delete s.bins[id]; s.pending.push(id); s.sel = id; api.say(L('取回来了，重新分拣吧', 'Taken back — sort again')); renderBelt(); refreshSel(); refreshSide(); }
  function load() { const n = order().parcels.length; if (sortedCount() < n) return api.say(L(`还有 ${n - sortedCount()} 件没分拣`, `${n - sortedCount()} parcel(s) left`)); if (s.loaded) return;
    s.loaded = true; s.truck = 1; root.querySelector('.dv-truck').classList.add('go'); root.querySelectorAll('.dv-bin').forEach(b => b.classList.add('ship')); api.say(L('装车完成，快递出发！', 'Loaded — off it goes!'));
    setTimeout(() => api.submit({ sort: Object.fromEntries(Object.keys(s.bins).map(id => [id, { scanned: !!(s.info[id] || {}).scanned, bin: s.bins[id].bin, region: s.bins[id].region, prot: !!(s.info[id] || {}).prot }])), loaded: true }), 1300); }
  function onClick(e) { const t = e.target;
    if (t.closest('[data-fold],[data-fab]')) return fold();
    const tk = t.closest('[data-take]'); if (tk) { e.stopPropagation(); return take(tk.dataset.take); }
    const rp = t.closest('[data-rp]'); if (rp) return drop(rp.dataset.rb, rp.dataset.rp);
    const pk = t.closest('[data-pick]'); if (pk) return pick(pk.dataset.pick);
    const dv = t.closest('[data-dv]'); if (dv) { const a = dv.dataset.dv; if (a === 'scan') return scan(); if (a === 'wrap') { s.info[s.sel] = Object.assign({}, s.info[s.sel], { prot: true }); api.say(L('包好气泡膜了', 'Wrapped')); return refreshSel(); } if (a === 'load') return load(); }
    const bn = t.closest('[data-bin]'); if (bn) return drop(bn.dataset.bin); }
  App.workGames.delivery = {
    logo: D + 'bun_scan.webp',
    mount(el, a, snap) { root = el; api = a; L = a.L; root._open = window.innerWidth >= 1100; el.addEventListener('click', onClick); s = snap && snap.s ? snap.s : blank(); api.onSnap(() => ({ s: JSON.parse(JSON.stringify(s)) })); render(); loop(); },
    next() { s = blank(); render(); }, unmount() { clearInterval(tm); root = null; }
  };
  (App.workTutorials = App.workTutorials || {}).delivery = [[D + 'bun_scan.webp', '看任务', 'Read the job', '左边（手机在右上角「任务」）是这一批包裹的数量、要送的地区和特殊包裹。', 'The job lists parcels, regions and special parcels.'],
    [D + 'belt.webp', '① 点包裹', '1 · Pick a parcel', '包裹会沿着传送带移动，点一下就会停住，拿到扫描台。走到尽头的包裹会进「待处理区」，不会不见。', 'Tap a parcel to stop it; parcels at the end wait in the holding area.'],
    [D + 'scanner.webp', '② 扫描条码', '2 · Scan', '按「扫描条码」，就会看到收件地区和类型。没扫描不能分拣。', 'Scan to see region and type.'],
    [D + 'bin_g.webp', '③ 分拣', '3 · Sort', '点同地区颜色的分拣箱。分错了可以点箱子里的小包裹取回来。', 'Tap the matching region bin; tap a parcel in a bin to take it back.'],
    [D + 'bin_p.webp', '④ 特殊包裹', '4 · Special', '**易碎**先按「包气泡膜」再放易碎品专区；**加急**放加急件专区；**超大**放大型包裹区。放专区时还要选它的地区。', 'Fragile: wrap first. Urgent / oversize go to their zones — pick the region too.'],
    [D + 'truck.webp', '⑤ 装车发车', '5 · Load & dispatch', '全部分完后按「整箱装车并发车」，系统核对整批包裹。', 'When all are sorted, load & dispatch.']];
})();
