/* 职业 03 · 克拉欢乐农场 —— 翻土 → 播种 → 浇水 → 成长（施肥 / 除虫 / 除草 / 天气）→ 收割 → 分类打包 → 交付
   订单、核对、工资都在服务器；这里只负责农场模拟与画面。暂停（离开视窗 / 保存）时作物不会长。 */
(function () {
  'use strict';
  const App = window.App, C = window.CaratStore, ART = () => window.CaratFarmArt; const F = 'assets/money/farm/';
  const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (x) { /* 模拟或特殊浏览器 */ } };
  const CROPS = () => C.FARM_CROPS.filter(([k]) => { const g = cfg().crops[k]; return g && g.on !== false; });
  const cfg = () => C.workCfg().games.farm; const cname = k => { const c = C.FARM_CROPS.find(x => x[0] === k); return c ? L(c[1], c[2]) : k; };
  const TOOLS = [['hoe', 'trowel', '翻土 / 除草', 'Till / weed'], ['seed', 's_carrot', '种子', 'Seeds'], ['water', 'can', '浇水', 'Water'], ['fert', 'fert', '施肥', 'Fertilise'], ['spray', 'spray', '除虫', 'Bug spray'], ['hand', 'hand', '收割', 'Harvest']];
  const WEATHER = { sun: ['晴天', 'Sunny'], cloud: ['阴天', 'Cloudy'], rain: ['雨天', 'Rainy'] };
  let root, api, L, s, tm = 0, lastT = 0;
  const blankPlot = () => ({ st: 'wild', crop: null, prog: 0, water: false, fert: false, bug: false, weed: false });
  const blank = () => ({ plots: Array.from({ length: cfg().plots || 9 }, blankPlot), tool: 'hoe', seed: CROPS()[0][0], basket: {}, box: {}, boxed: false, weather: 'sun', wLeft: (cfg().weather || {}).everySec || 30 });
  const stageOf = p => p.st !== 'grow' ? null : p.prog < .18 ? 0 : p.prog < .38 ? 1 : p.prog < .62 ? 2 : p.prog < 1 ? 3 : 4;
  const sumObj = o => Object.values(o).reduce((a, b) => a + b, 0);

  /* ---------- 模拟：每 0.25 秒 ---------- */
  function step(dt) { const c = cfg(), df = c.diff[api.d]; let dirty = false;
    s.wLeft -= dt; if (s.wLeft <= 0) { const w = c.weather; const r = Math.random(); const nw = r < w.sun ? 'sun' : r < w.sun + w.cloud ? 'cloud' : 'rain'; if (nw !== s.weather) { s.weather = nw; api.say(L({ sun: '天晴了，阳光暖暖的', cloud: '变阴天了，作物长得慢一点', rain: '下雨了！种下的田自动浇水' }[nw], { sun: 'Sunny again', cloud: 'Cloudy — slower growth', rain: 'Rain! Seeded plots are watered' }[nw])); renderSky(); } s.wLeft = w.everySec; }
    s.plots.forEach((p, i) => { if (p.st !== 'grow') return;
      if (s.weather === 'rain' && !p.water) { p.water = true; dirty = true; }
      if (!p.water || p.prog >= 1) return;
      if (!p.bug && !p.weed) { if (df.pest && Math.random() < df.pest * dt && p.prog > .2) { p.bug = true; dirty = true; api.say(L('有小虫！用喷雾或直接点小虫', 'Bugs! Spray or tap them')); } else if (df.weed && Math.random() < df.weed * dt && p.prog > .1) { p.weed = true; dirty = true; } }
      if (p.bug) return; // 虫害期间暂停成长
      const grow = (c.crops[p.crop] || { grow: 10 }).grow; let rate = dt / grow; if (s.weather === 'cloud') rate *= 1 - (c.weather.cloudSlow || 0); if (p.weed) rate *= 0.5;
      const before = stageOf(p); p.prog = Math.min(1, p.prog + rate); if (stageOf(p) !== before) { dirty = true; if (p.prog >= 1) pop(i, 'ripe'); } else updBar(i); });
    if (dirty) renderPlots(); }
  function loop() { clearInterval(tm); lastT = performance.now(); tm = setInterval(() => { const now = performance.now(), dt = Math.min(1, (now - lastT) / 1000); lastT = now; if (!root || api.paused()) return; step(dt); }, 250); }

  /* ---------- 画面 ---------- */
  function ticket() { const o = api.order(); const box = s.box;
    return `<div class="bt-clip"></div><h3>${L('农场订单', 'Farm order')} <span class="fm-no">#${App.esc(o.no || '')}</span></h3><img class="fm-tk-bun" src="${F}bunny.webp" alt="">
      <ul class="fm-need">${Object.keys(o.items).map(k => { const have = box[k] || 0, need = o.items[k]; return `<li class="${have === need ? 'ok' : have > need ? 'over' : ''}"><span class="fm-pi">${ART().PRODUCE[k]}</span><b>${cname(k)}</b><span>${have} / ${need}</span>${have === need ? '<i>✓</i>' : ''}</li>`; }).join('')}</ul>
      <p class="bt-tip">${L('流程：翻土 → 播种 → 浇水 → 等成熟 → 收割 → 放进包装箱 → 封箱 → 交付。', 'Till → sow → water → grow → harvest → pack → seal → deliver.')}${api.d === 0 ? L(' 简单模式没有虫害。', ' Easy mode has no bugs.') : ''}</p>`; }
  function plotHTML(p, i) { const A = ART(); const stg = stageOf(p); const ripe = p.st === 'grow' && p.prog >= 1;
    const soil = p.st === 'wild' || p.st === 'used' ? A.SOIL.wild : p.water ? A.SOIL.wet : A.SOIL.tilled;
    const plant = p.st !== 'grow' ? '' : ripe ? `<img class="fm-ripe" src="${F}m_${p.crop}.webp" alt="">` : `<span class="fm-plant st${stg}">${A.stageSVG(p.crop, stg)}</span>`;
    return `<div class="fm-plot ${ripe ? 'ripe' : ''} ${p.st}" data-plot="${i}"><span class="fm-soil">${soil}</span>${p.st === 'used' ? '<span class="fm-stub"></span>' : ''}${plant}
      ${p.weed ? `<span class="fm-weed" data-weed="${i}">${A.WEED}</span>` : ''}${p.bug ? `<span class="fm-bug" data-bug="${i}">${A.BUG}</span><span class="fm-bug b2" data-bug="${i}">${A.BUG}</span>` : ''}
      ${p.st === 'grow' && !ripe ? `<span class="fm-ring ${p.water ? '' : 'dry'}"><i style="width:${Math.round(p.prog * 100)}%"></i></span>${p.water ? '' : `<span class="fm-tag">${L('要浇水', 'Water me')}</span>`}${p.fert ? '<span class="fm-fert">✦</span>' : ''}` : ''}
      ${ripe ? `<span class="fm-tag go">${L('可收割', 'Ready')}</span>` : ''}${p.st === 'wild' ? `<span class="fm-tag soft">${L('翻土', 'Till')}</span>` : p.st === 'tilled' ? `<span class="fm-tag soft">${L('播种', 'Sow')}</span>` : p.st === 'used' ? `<span class="fm-tag soft">${L('再翻土', 'Till again')}</span>` : ''}</div>`; }
  function renderPlots() { const g = root && root.querySelector('#fmGrid'); if (!g) return; g.innerHTML = s.plots.map(plotHTML).join(''); }
  function updBar(i) { const el = root && root.querySelector(`[data-plot="${i}"] .fm-ring i`); if (el) el.style.width = Math.round(s.plots[i].prog * 100) + '%'; }
  function renderSky() { const st = root && root.querySelector('.fm-stage'); if (!st) return; st.dataset.weather = s.weather; const w = root.querySelector('.fm-wx'); if (w) w.innerHTML = wxIcon() + `<b>${L(...WEATHER[s.weather])}</b>`; }
  function wxIcon() { return { sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#F7C548"/><g stroke="#F2A93B" stroke-width="2" stroke-linecap="round"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></g></svg>', cloud: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z" fill="#C9D3DA" stroke="#8A98A3"/></svg>', rain: '<svg viewBox="0 0 24 24"><path d="M7 14h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 14z" fill="#AFC0CC" stroke="#7D8F9C"/><g stroke="#5FA0D8" stroke-width="2" stroke-linecap="round"><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/></g></svg>' }[s.weather]; }
  function toolsHTML() { return `<div class="fm-tools">${TOOLS.map(([k, img, z, e]) => `<button class="fm-tool ${s.tool === k ? 'on' : ''}" data-tool="${k}"><img src="${F}${k === 'seed' ? 's_' + s.seed : img}.webp" alt=""><span>${L(z, e)}</span></button>`).join('')}</div>
      ${s.tool === 'seed' ? `<div class="fm-seeds">${CROPS().map(([k]) => `<button class="${s.seed === k ? 'on' : ''}" data-seed="${k}"><img src="${F}s_${k}.webp" alt=""><span>${cname(k)}</span><i>${cfg().crops[k].grow}${L('秒', 's')}</i></button>`).join('')}</div>` : ''}
      <p class="fm-how">${{ hoe: L('点或滑过土地翻土；也可以拔掉杂草', 'Tap/swipe soil to till; also pulls weeds'), seed: L('选种子，点已翻土的田播种', 'Pick seeds, tap tilled soil'), water: L('点或滑过种好的田浇水', 'Tap/swipe seeded plots to water'), fert: L(`每株最多施肥一次，剩余成长时间缩短 ${Math.round(cfg().fert * 100)}%`, `Once per plant: ${Math.round(cfg().fert * 100)}% faster`), spray: L('点有小虫的田除虫（也可以直接点小虫）', 'Tap plots with bugs'), hand: L('点成熟的作物收割；点未成熟的可以拔掉（会确认）', 'Tap ripe crops to harvest') }[s.tool]}</p>`; }
  function binHTML() { const ks = Object.keys(s.basket).filter(k => s.basket[k] > 0); const bx = Object.keys(s.box).filter(k => s.box[k] > 0);
    return `<div class="fm-basket"><b>${L('收获篮', 'Basket')}</b><div class="fm-items">${ks.length ? ks.map(k => `<button class="fm-item" data-pack="${k}" title="${L('放进包装箱', 'Pack')}"><span class="fm-pi">${ART().PRODUCE[k]}</span><i>×${s.basket[k]}</i></button>`).join('') : `<span class="tiny muted">${L('还没有收获', 'Nothing yet')}</span>`}</div><span class="tiny muted">${L('点农产品放进包装箱', 'Tap produce to pack it')}</span></div>
      <div class="fm-crate ${s.boxed ? 'sealed' : ''}" id="fmCrate"><div class="fm-crate-in">${bx.length ? bx.map(k => Array.from({ length: Math.min(12, s.box[k]) }, () => `<span class="fm-pi" data-unpack="${k}">${ART().PRODUCE[k]}</span>`).join('')).join('') : `<span class="tiny muted">${L('包装箱是空的', 'Empty crate')}</span>`}</div><div class="fm-crate-front"></div><div class="fm-lid"></div></div>
      <div class="fm-binacts"><button class="btn sm ghost" data-fa="clear">${L('清空包装', 'Empty crate')}</button><button class="btn sm" data-fa="seal">${s.boxed ? L('已封箱', 'Sealed') : L('封箱', 'Seal')}</button><button class="btn sm go" data-fa="deliver">✓ ${L('完成订单', 'Deliver')}</button></div>`; }
  function render() { if (!root) return; const lv = api.level();
    root.innerHTML = `<div class="fm">
      <aside class="bt-order fm-order ${root._open ? '' : 'shut'}">${ticket()}<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button></aside>
      <section class="fm-stage" data-weather="${s.weather}"><div class="fm-sky"><span class="fm-sun"></span><span class="fm-cloud c1"></span><span class="fm-cloud c2"></span></div><div class="fm-hills"></div>
        <img class="fm-barn" src="${F}barn.webp" alt=""><img class="fm-mill" src="${F}windmill.webp" alt=""><div class="fm-fence"></div><img class="fm-signp" src="${F}sign.webp" alt="">
        <div class="fm-top"><span class="fm-wx">${wxIcon()}<b>${L(...WEATHER[s.weather])}</b></span><span class="fm-lv">Lv.${lv.lv} · ${Math.floor(lv.exp)} EXP</span></div>
        <div class="fm-field"><div class="fm-grid" id="fmGrid">${s.plots.map(plotHTML).join('')}</div></div>
        <img class="fm-bun" src="${F}bunny.webp" alt=""><div class="fm-rain"></div><div class="fm-fx" id="fmFx"></div><div class="wg-msg fm-msg">${L('先用小铲子翻土', 'Start by tilling the soil')}</div></section>
      <section class="fm-side">${toolsHTML()}</section>
      <section class="fm-bin">${binHTML()}</section>
      <button class="bt-fab ${root._open ? 'on' : ''}" data-fab aria-label="order"><svg viewBox="0 0 32 32"><rect x="6" y="5" width="20" height="24" rx="3" fill="#FFFCF0" stroke="#A98B48" stroke-width="1.8"/><rect x="11" y="2.5" width="10" height="5" rx="1.5" fill="#C9A95A"/><path d="M10 13h12M10 18h12M10 23h8" stroke="#8FAF6A" stroke-width="2" stroke-linecap="round"/></svg><span>${L('订单', 'Order')}</span></button></div>`;
    bind(); }
  function rerender(part) { if (part === 'side') { root.querySelector('.fm-side').innerHTML = toolsHTML(); bindSide(); } if (part === 'bin') { root.querySelector('.fm-bin').innerHTML = binHTML(); const t = root.querySelector('.fm-order'); const shut = t.classList.contains('shut'); t.innerHTML = ticket() + `<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button>`; t.classList.toggle('shut', shut); bindBin(); } }
  function fold() { const t = root.querySelector('.fm-order'); t.classList.toggle('shut'); root._open = !t.classList.contains('shut'); const fb = root.querySelector('[data-fab]'); if (fb) fb.classList.toggle('on', root._open); }

  /* ---------- 小动画 ---------- */
  function fx(i, kind) { const z = root.querySelector('#fmFx'), cell = root.querySelector(`[data-plot="${i}"]`); if (!z || !cell) return; const zr = z.getBoundingClientRect(), r = cell.getBoundingClientRect(); const cx = r.left - zr.left + r.width / 2, cy = r.top - zr.top + r.height * .45;
    const n = { till: 8, seed: 4, water: 10, fert: 9, bug: 6, weed: 6, harvest: 7 }[kind] || 6; for (let k = 0; k < n; k++) { const d = document.createElement('i'); d.className = 'fm-p ' + kind; d.style.left = cx + 'px'; d.style.top = cy + 'px'; d.style.setProperty('--dx', ((Math.random() - .5) * r.width * .9) + 'px'); d.style.setProperty('--dy', (kind === 'water' || kind === 'seed' ? r.height * .35 : -(20 + Math.random() * r.height * .5)) + 'px'); d.style.animationDelay = (k * 25) + 'ms'; z.appendChild(d); setTimeout(() => d.remove(), 900); }
    if (kind === 'water') { const can = document.createElement('img'); can.src = F + 'can.webp'; can.className = 'fm-canfx'; can.style.left = (cx + r.width * .1) + 'px'; can.style.top = (cy - r.height * .7) + 'px'; z.appendChild(can); setTimeout(() => can.remove(), 800); }
    if (kind === 'harvest') { const b = root.querySelector('.fm-basket'); const br = b.getBoundingClientRect(); const f = document.createElement('span'); f.className = 'fm-fly fm-pi'; f.innerHTML = ART().PRODUCE[s.plots[i].crop || 'carrot']; f.style.left = cx + 'px'; f.style.top = cy + 'px'; z.appendChild(f); requestAnimationFrame(() => { f.style.transform = `translate(${br.left - zr.left + 40 - cx}px, ${br.top - zr.top + 20 - cy}px) scale(.5)`; f.style.opacity = '.2'; }); setTimeout(() => f.remove(), 750); } }
  function pop(i, k) { const c = root && root.querySelector(`[data-plot="${i}"]`); if (c) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } void k; }

  /* ---------- 操作 ---------- */
  function act(i, how) { const p = s.plots[i]; if (!p) return; const t = s.tool;
    if (p.bug && (t === 'spray' || how === 'bug')) { p.bug = false; fx(i, 'bug'); api.say(L('小虫清除了，继续成长', 'Bugs gone — growing again')); return renderPlots(); }
    if (p.weed && (t === 'hoe' || how === 'weed' || t === 'hand')) { p.weed = false; fx(i, 'weed'); api.say(L('杂草拔掉了', 'Weeds pulled')); return renderPlots(); }
    if (t === 'hoe') { if (p.st === 'wild' || p.st === 'used') { Object.assign(p, blankPlot(), { st: 'tilled' }); fx(i, 'till'); renderPlots(); } else if (how !== 'drag') api.say(p.st === 'tilled' ? L('已经翻好土了，可以播种', 'Already tilled — sow seeds') : L('这块田已经种了作物', 'Already planted')); return; }
    if (t === 'seed') { if (p.st !== 'tilled') { if (how !== 'drag') api.say(p.st === 'grow' ? L('这块田已经种了', 'Already planted') : L('要先翻土才能播种', 'Till first')); return; } Object.assign(p, { st: 'grow', crop: s.seed, prog: 0, water: s.weather === 'rain', fert: false }); fx(i, 'seed'); api.say(L(`种下了${cname(s.seed)}，记得浇水`, `${cname(s.seed)} sown — water it`)); return renderPlots(); }
    if (t === 'water') { if (p.st !== 'grow') { if (how !== 'drag') api.say(L('先播种再浇水', 'Sow first')); return; } if (p.water) { if (how !== 'drag') api.say(L('已经浇过水了，等它长大', 'Already watered')); return; } p.water = true; fx(i, 'water'); return renderPlots(); }
    if (t === 'fert') { if (p.st !== 'grow' || p.prog >= 1) return how !== 'drag' && api.say(L('只能给成长中的作物施肥', 'Only growing crops')); if (p.fert) return how !== 'drag' && api.say(L('这株已经施过肥了（每株一次）', 'Already fertilised (once per plant)')); p.fert = true; p.prog = p.prog + (1 - p.prog) * cfg().fert; fx(i, 'fert'); return renderPlots(); }
    if (t === 'spray') { if (how !== 'drag') api.say(L('这块田没有小虫', 'No bugs here')); return; }
    if (t === 'hand') { if (p.st !== 'grow') return; if (p.prog >= 1) { const y = (cfg().crops[p.crop] || { yield: 1 }).yield || 1; fx(i, 'harvest'); s.basket[p.crop] = (s.basket[p.crop] || 0) + y; api.say(L(`收获 ${cname(p.crop)} ×${y}`, `Harvested ${cname(p.crop)} ×${y}`)); Object.assign(p, blankPlot(), { st: 'used' }); renderPlots(); rerender('bin'); return; }
      if (how === 'drag') return; if (confirm(L(`${cname(p.crop)}还没成熟，确定要拔掉吗？（不会扣任何东西）`, `${cname(p.crop)} isn't ripe. Remove it? (no cost)`))) { Object.assign(p, blankPlot(), { st: 'tilled' }); renderPlots(); } } }
  function bind() {
    root.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { s.tool = b.dataset.tool; rerender('side'); bindSide(); });
    bindSide(); bindBin();
    const g = root.querySelector('#fmGrid'); let down = false, last = -1;
    const at = e => { const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null; const bug = el.closest('[data-bug]'), weed = el.closest('[data-weed]'), pl = el.closest('[data-plot]'); return pl ? { i: +pl.dataset.plot, how: bug ? 'bug' : weed ? 'weed' : null } : null; };
    g.onpointerdown = e => { cap(g, e); down = true; const h = at(e); if (h) { last = h.i; act(h.i, h.how); } };
    g.onpointermove = e => { if (!down || !e.buttons) return; const h = at(e); if (h && h.i !== last) { last = h.i; act(h.i, 'drag'); } };
    g.onpointerup = g.onpointercancel = () => { down = false; last = -1; }; }
  function bindSide() { root.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { s.tool = b.dataset.tool; rerender('side'); bindSide(); }); root.querySelectorAll('[data-seed]').forEach(b => b.onclick = () => { s.seed = b.dataset.seed; rerender('side'); bindSide(); }); }
  function bindBin() {
    root.querySelectorAll('[data-pack]').forEach(b => b.onclick = () => { const k = b.dataset.pack; if (!(s.basket[k] > 0)) return; if (s.boxed) return api.say(L('已经封箱了；要改先清空包装', 'Sealed — empty it to change')); s.basket[k]--; s.box[k] = (s.box[k] || 0) + 1; rerender('bin'); bindBin(); });
    root.querySelectorAll('[data-unpack]').forEach(b => b.onclick = () => { const k = b.dataset.unpack; if (s.boxed || !(s.box[k] > 0)) return; s.box[k]--; s.basket[k] = (s.basket[k] || 0) + 1; rerender('bin'); bindBin(); });
    root.querySelectorAll('[data-fa]').forEach(b => b.onclick = () => ({ clear: () => { Object.keys(s.box).forEach(k => { s.basket[k] = (s.basket[k] || 0) + s.box[k]; }); s.box = {}; s.boxed = false; rerender('bin'); bindBin(); },
      seal: () => { if (s.boxed) return; if (!sumObj(s.box)) return api.say(L('包装箱是空的', 'The crate is empty')); s.boxed = true; root.querySelector('#fmCrate').classList.add('sealing'); api.say(L('封箱完成，可以交付了', 'Sealed — deliver it')); setTimeout(() => { rerender('bin'); bindBin(); }, 700); },
      deliver: () => { if (!s.boxed) return api.say(L('请先封箱', 'Seal the crate first')); const packed = Object.assign({}, s.box); api.submit({ packed, boxed: true }); } })[b.dataset.fa]()); }
  App.workGames.farm = {
    logo: F + 'sign.webp',
    mount(el, a, snap) { root = el; api = a; L = a.L; root._open = window.innerWidth >= 1100; el.addEventListener('click', e => { if (e.target.closest('[data-fold],[data-fab]')) fold(); });
      s = snap && snap.s ? snap.s : blank(); api.onSnap(() => ({ s: JSON.parse(JSON.stringify(s)) })); render(); loop(); },
    next() { s.box = {}; s.boxed = false; render(); }, // 换下一张订单：农田与收获篮保留，包装箱清空
    unmount() { clearInterval(tm); root = null; }
  };
})();
