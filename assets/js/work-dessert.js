/* 职业 02 · 奶油甜品屋 —— 奶油蛋糕全流程（称量 → 搅拌 → 烘焙 → 抹奶油 → 自由裱花 → 水果 → 包装 → 交付） */
(function () {
  'use strict';
  const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (x) { /* 模拟或特殊浏览器：不锁定也能用 */ } };
  const App = window.App; const D = 'assets/money/dessert/', CUT = D + 'cut/';
  const ING = [['flour', '面粉', 'Flour', 25, 'g'], ['sugar', '砂糖', 'Sugar', 10, 'g'], ['butter', '黄油', 'Butter', 10, 'g'], ['egg', '鸡蛋', 'Egg', 1, ''], ['milk', '牛奶', 'Milk', 25, 'ml']];
  const FRUIT = [['strawberry', '草莓', 'Strawberry', 'berryS'], ['blueberry', '蓝莓', 'Blueberry', 'berryB'], ['raspberry', '覆盆子', 'Raspberry', 'berryR']];
  const STEPS = [['weigh', '称量食材', 'Weigh'], ['mix', '搅拌面糊', 'Mix'], ['bake', '烘焙蛋糕', 'Bake'], ['cream', '涂抹奶油', 'Frost'], ['pipe', '自由裱花', 'Pipe'], ['fruit', '水果装饰', 'Fruit'], ['pack', '包装交付', 'Pack']];
  const IMG = {}; [['sponge', 'sponge.webp'], ['creamCake', 'creamCake.webp'], ['rosette', 'rosette.svg'], ['berryS', 'fruit_strawberry.svg'], ['berryB', 'fruit_blueberry.svg'], ['berryR', 'fruit_raspberry.svg']].forEach(([k, f]) => { const i = new Image(); i.src = D + f; IMG[k] = i; });
  let root, api, L, s, cv, ctx, mask, mctx, raf = 0, bakeTm = 0, mixAng = 0;
  const blank = () => ({ step: 0, a: { flour: 0, sugar: 0, butter: 0, egg: 0, milk: 0 }, mix: 0, temp: 170, secs: 5, baked: false, baking: false, coat: 0, strokes: [], fruits: [], fruitSel: null, packed: false, creamPts: [] });
  const order = () => api.order();
  const fruitName = k => { const f = FRUIT.find(x => x[0] === k); return f ? L(f[1], f[2]) : k; };
  // 蛋糕坐标：画布 500×340；顶面椭圆 (250,118) rx 205 ry 64；侧面到 y≈292
  const CW = 500, CH = 340, TOPC = [250, 118, 205, 64];
  const inTop = (x, y) => ((x - 250) / 212) ** 2 + ((y - 112) / 58) ** 2 <= 1;
  const inCake = (x, y) => inTop(x, y) || (x > 45 && x < 455 && y > 118 && y < 292);
  function pipeLen() { return Math.round(s.strokes.reduce((a, st) => a + st.reduce((b, p, i) => i ? b + Math.hypot(p[0] - st[i - 1][0], p[1] - st[i - 1][1]) : 0, 0), 0)); }
  function fruitCount() { const o = {}; s.fruits.forEach(f => { o[f.k] = (o[f.k] || 0) + 1; }); return o; }

  function ticket() { const o = order(); const hint = api.d === 0; const fc = fruitCount();
    const li = (img, t, ok) => `<li class="${ok ? 'ok' : ''}"><img src="${img}" alt=""><span>${t}</span>${ok && hint ? '<i>✓</i>' : ''}</li>`;
    return `<div class="bt-clip"></div><h3>${L('顾客订单', 'Order')}</h3><div class="dt-ref"><img src="${CUT}cake.webp" alt=""></div><b class="bt-name">${fruitName(o.f)}${L('奶油蛋糕', ' cream cake')}</b>
      <ul class="bt-list">${ING.map(([k, z, e, , u]) => li(CUT + k + '.webp', `${L(z, e)} ${o[k]}${u}`, s.a[k] === o[k])).join('')}
        ${li(CUT + 'oven.webp', `${o.temp}°C · ${o.secs}${L('秒', 's')}`, s.baked && s.temp === o.temp && s.secs === o.secs)}
        ${li(D + 'rosette.svg', L(`裱花 ≥ ${o.pipe}`, `Piping ≥ ${o.pipe}`), pipeLen() >= o.pipe)}
        ${li(D + 'fruit_' + o.f + '.svg', `${fruitName(o.f)} ×${o.fruit}`, (fc[o.f] || 0) === o.fruit && Object.keys(fc).length === 1)}</ul>
      <p class="bt-tip">${L('奶油需要盖满蛋糕（90% 以上）；裱花长度按你实际挤的轨迹计算，位置自由发挥。', 'Frost at least 90%; piping counts the length you actually pipe — place it anywhere.')}</p>`; }

  function render() { if (!root) return; cancelAnimationFrame(raf); clearInterval(bakeTm); const st = STEPS[s.step][0];
    root.innerHTML = `<div class="dt">
      <aside class="bt-order dt-order ${root._open ? '' : 'shut'}">${ticket()}<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button></aside>
      <section class="dt-stage st-${st}"><div class="dt-wall"><span class="dt-window"><i></i></span><span class="dt-shelf"><img src="${CUT}sugar.webp" alt=""><img src="${CUT}milk.webp" alt=""><img src="${CUT}flour.webp" alt=""></span><span class="dt-lamp"></span></div>
        <div class="dt-top"><b>${s.step + 1} · ${L(STEPS[s.step][1], STEPS[s.step][2])}</b><span class="wg-msg">${stepTip(st)}</span></div>
        <div class="dt-work" id="dtWork">${work(st)}</div><div class="dt-counter"></div>
        <div class="dt-acts">${acts(st)}</div></section>
      <section class="bt-ing dt-ing">${tray(st)}</section>
      <button class="bt-fab ${root._open ? 'on' : ''}" data-fab aria-label="order"><svg viewBox="0 0 32 32"><rect x="6" y="5" width="20" height="24" rx="3" fill="#FFFCF0" stroke="#A98B48" stroke-width="1.8"/><rect x="11" y="2.5" width="10" height="5" rx="1.5" fill="#C9A95A"/><path d="M10 13h12M10 18h12M10 23h8" stroke="#8FAF6A" stroke-width="2" stroke-linecap="round"/></svg><span>${L('订单', 'Order')}</span></button><nav class="bt-steps">${STEPS.map(([k, z, e], i) => `<span class="${i < s.step ? 'done' : ''} ${i === s.step ? 'now' : ''}"><b>${i + 1}</b><b>${L(z, e)}</b></span>`).join('')}</nav></div>`;
    bind(st); }
  function stepTip(st) { return { weigh: L('点食材加入搅拌碗，照订单称量', 'Tap ingredients to weigh them into the bowl'), mix: L('直接点击或在碗里滑动搅拌', 'Tap or swipe inside the bowl'), bake: L('调好温度和时间，启动烤箱', 'Set temperature and time, then start'), cream: L('按住蛋糕左右滑动，转盘转动、奶油一圈圈抹上去', 'Hold and swipe left/right — the turntable spins and the cream goes on'), pipe: L('按住拖动，挤出连续的奶油花纹', 'Press and drag to pipe cream'), fruit: L('选水果，点蛋糕摆上去', 'Pick a fruit, tap the cake'), pack: L('把蛋糕装进礼盒，交给顾客', 'Box the cake and serve') }[st]; }
  function work(st) {
    if (st === 'weigh') { const tot = s.a.flour + s.a.sugar + s.a.butter + s.a.milk; return `<div class="dt-weigh"><div class="dt-scale"><img src="${CUT}scale.webp" alt=""><span class="dt-lcd">${tot}<small>g</small></span></div><div class="dt-bowl sm"><img src="${CUT}bowl.webp" alt=""><canvas id="dtBatter" width="300" height="200"></canvas></div><div class="dt-fly" id="dtFly"></div></div>
      <div class="dt-amts">${ING.map(([k, z, e, , u]) => `<span>${L(z, e)} <b>${s.a[k]}${u}</b></span>`).join('')}</div>`; }
    if (st === 'mix') return `<div class="dt-bowl big" id="dtMix"><img src="${CUT}bowl.webp" alt=""><canvas id="dtBatter" width="300" height="200"></canvas></div><div class="dt-bar"><i style="width:${s.mix}%"></i><span>${Math.floor(s.mix)}%</span></div>`;
    if (st === 'bake') return `<div class="dt-oven ${s.baking ? 'on' : ''} ${s.baked ? 'done' : ''}"><img src="${CUT}oven.webp" alt=""><span class="dt-ovenwin"><img src="${D}sponge.webp" alt="" class="dt-insponge"></span><span class="dt-steam"><i></i><i></i><i></i></span><span class="dt-cd" id="dtCd">${s.baked ? L('完成', 'Done') : s.baking ? '' : ''}</span></div>
      <div class="dt-knobs"><label>${L('温度', 'Temp')} <input type="range" min="150" max="190" step="10" value="${s.temp}" id="dtTemp" ${s.baking || s.baked ? 'disabled' : ''}><b>${s.temp}°C</b></label><label>${L('时间', 'Time')} <input type="range" min="3" max="12" value="${s.secs}" id="dtSecs" ${s.baking || s.baked ? 'disabled' : ''}><b>${s.secs}${L('秒', 's')}</b></label></div>`;
    if (st === 'pack') return `<div class="dt-pack ${s.packed ? 'in' : ''}"><img class="dt-boxback" src="${CUT}box.webp" alt=""><img class="dt-packcake" id="dtPackCake" alt=""><img class="dt-boxfront" src="${CUT}box.webp" alt=""></div>`;
    return `<div class="dt-turn"><img class="dt-stand" src="${CUT}stand.webp" alt=""><canvas id="dtCake" width="${CW}" height="${CH}"></canvas>${st === 'cream' ? `<img class="dt-spat" src="${CUT}spatula.webp" alt="">` : st === 'pipe' ? `<img class="dt-pipebag" src="${CUT}pipe.webp" alt="">` : ''}</div>${st === 'cream' ? `<div class="dt-bar"><i style="width:${s.coat}%"></i><span>${Math.floor(s.coat)}%</span></div>` : st === 'pipe' ? `<div class="dt-bar"><i style="width:${Math.min(100, pipeLen() / order().pipe * 100)}%"></i><span>${pipeLen()} / ${order().pipe}</span></div>` : `<div class="dt-amts">${FRUIT.map(([k, z, e]) => `<span>${L(z, e)} <b>${fruitCount()[k] || 0}</b></span>`).join('')}</div>`}`;
  }
  function acts(st) { const b = (id, t, cls = '') => `<button class="btn sm ${cls}" data-dt="${id}">${t}</button>`;
    return { weigh: b('clear', L('清空重来', 'Reset')) + b('next', L('开始搅拌', 'Mix'), 'go'), mix: b('next', L('放入烤箱', 'To the oven'), 'go'), bake: b('bake', L('启动烤箱', 'Start oven'), s.baking || s.baked ? 'off' : '') + b('next', L('取出蛋糕', 'Take out'), 'go'),
      cream: b('next', L('下一步：裱花', 'Next: piping'), 'go'), pipe: b('undo', L('撤销上一笔', 'Undo')) + b('clearp', L('清除裱花', 'Clear')) + b('next', L('下一步：水果', 'Next: fruit'), 'go'), fruit: b('undof', L('撤销水果', 'Undo')) + b('next', L('下一步：包装', 'Next: box'), 'go'),
      pack: b('pack', s.packed ? L('已装盒', 'Boxed') : L('装进礼盒', 'Put in box'), s.packed ? 'off' : '') + b('deliver', '✓ ' + L('交给顾客', 'Serve'), 'go') }[st]; }
  function tray(st) {
    if (st === 'weigh') return `<h4>${L('食材', 'Ingredients')}</h4><div class="bt-shelf dt-shelf5">${ING.map(([k, z, e, n, u]) => `<button class="bt-item" data-ing="${k}"><img src="${CUT}${k}.webp" alt=""><span>${L(z, e)} +${n}${u}</span></button>`).join('')}</div>`;
    if (st === 'fruit') return `<h4>${L('新鲜水果', 'Fresh fruit')}</h4><div class="bt-shelf dt-shelf3">${FRUIT.map(([k, z, e]) => `<button class="bt-item ${s.fruitSel === k ? 'sel' : ''}" data-fruit="${k}"><img src="${CUT}${k}.webp" alt=""><span>${L(z, e)}</span></button>`).join('')}</div>`;
    return `<h4>${L('当前步骤', 'This step')}</h4><p class="dt-hint">${stepTip(st)}</p><img class="dt-traypic" src="${CUT}${{ mix: 'bowl', bake: 'oven', cream: 'cake', pipe: 'pipe', pack: 'box' }[st]}.webp" alt="">`; }

  /* ---------- 画面：碗里的面糊 ---------- */
  function drawBatter() { const c = root && root.querySelector('#dtBatter'); if (!c) return; const g = c.getContext('2d'); g.clearRect(0, 0, 300, 200);
    const amt = s.a.flour + s.a.sugar + s.a.butter + s.a.milk + s.a.egg * 50; if (!amt) return; const r = Math.min(1, amt / 320); const cx = 150, cy = 92, rx = 112 * (0.55 + 0.45 * r), ry = 30 * (0.55 + 0.45 * r);
    const m = s.mix / 100; const col = `rgb(${Math.round(244 - 10 * m)},${Math.round(226 + 6 * m)},${Math.round(176 + 20 * m)})`;
    g.save(); g.beginPath(); g.ellipse(cx, cy + 6, rx, ry, 0, 0, Math.PI * 2); g.clip(); const gr = g.createRadialGradient(cx - 30, cy - 6, 6, cx, cy, rx); gr.addColorStop(0, '#FFF8E4'); gr.addColorStop(1, col); g.fillStyle = gr; g.fillRect(0, 0, 300, 200);
    if (m < 1) { // 还没拌匀：看得到面粉团和蛋黄
      for (let i = 0; i < 14 * (1 - m); i++) { const a = i * 2.4 + mixAng * .3, d = (i % 5) / 5 * rx * .8; g.fillStyle = i % 3 ? 'rgba(255,255,248,.9)' : 'rgba(250,190,60,.8)'; g.beginPath(); g.ellipse(cx + Math.cos(a) * d, cy + 6 + Math.sin(a) * d * ry / rx, 9 - (i % 3) * 2, 5, 0, 0, Math.PI * 2); g.fill(); } }
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); for (let t = 0; t < 5.5; t += .1) { const rr = (t / 5.5) * rx * .85; const x = cx + Math.cos(t * 2 + mixAng + k * 2.1) * rr, y = cy + 6 + Math.sin(t * 2 + mixAng + k * 2.1) * rr * ry / rx; t ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    g.restore(); }
  /* ---------- 画面：转盘上的蛋糕（底 = 蛋糕胚；奶油用遮罩一笔一笔显露；裱花与水果画在上面） ---------- */
  function initCake() { cv = root.querySelector('#dtCake'); if (!cv) return; ctx = cv.getContext('2d'); drawCake(); }
  function coverage() { return s.coat; }
  // 奶油：转盘抹奶油 —— 按抹的角度一圈圈覆盖（柔和边缘），不是一块块冒出来
  function creamMask(pct, spin) { const m = document.createElement('canvas'); m.width = CW; m.height = CH; const g = m.getContext('2d'); if (pct <= 0) return m;
    g.filter = 'blur(10px)'; g.fillStyle = '#000'; g.beginPath(); const a0 = -Math.PI / 2 + (spin || 0), a1 = a0 + Math.PI * 2 * Math.min(1, pct / 100); g.moveTo(250, 190); g.arc(250, 190, 330, a0, a1); g.closePath(); g.fill(); if (pct >= 100) g.fillRect(0, 0, CW, CH); return m; }
  // 裱花：手指轨迹先平滑，再画成一条连续、有立体感和花嘴纹路的奶油
  function smooth(st) { if (st.length < 3) return st; const out = [st[0]]; for (let i = 1; i < st.length - 1; i++) out.push([(st[i - 1][0] + st[i][0] * 2 + st[i + 1][0]) / 4, (st[i - 1][1] + st[i][1] * 2 + st[i + 1][1]) / 4]); out.push(st[st.length - 1]); return out; }
  function rope(g, st) { const p = smooth(smooth(st)); if (p.length < 2) return; const path = (dx, dy) => { g.beginPath(); g.moveTo(p[0][0] + dx, p[0][1] + dy); for (let i = 1; i < p.length - 1; i++) { const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2; g.quadraticCurveTo(p[i][0] + dx, p[i][1] + dy, mx + dx, my + dy); } g.lineTo(p[p.length - 1][0] + dx, p[p.length - 1][1] + dy); };
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    path(0, 5); g.strokeStyle = 'rgba(120,80,40,.22)'; g.lineWidth = 22; g.stroke();
    path(0, 0); g.strokeStyle = '#EEDCC6'; g.lineWidth = 20; g.stroke();
    path(-1, -1.5); g.strokeStyle = '#FFF9F0'; g.lineWidth = 15; g.stroke();
    path(-2, -4); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 5; g.stroke();
    // 星形花嘴的斜纹：沿着路径每 7px 画一道
    g.strokeStyle = 'rgba(205,170,135,.55)'; g.lineWidth = 1.6; let acc = 0;
    for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], len = Math.hypot(dx, dy); if (!len) continue; const nx = -dy / len, ny = dx / len; for (let t = 7 - acc; t < len; t += 7) { const x = p[i - 1][0] + dx * t / len, y = p[i - 1][1] + dy * t / len; g.beginPath(); g.moveTo(x + nx * 8 - dx / len * 3, y + ny * 8 - dy / len * 3); g.quadraticCurveTo(x, y, x - nx * 8 + dx / len * 3, y - ny * 8 + dy / len * 3); g.stroke(); } acc = (acc + len) % 7; }
    g.restore(); }
  // 光滑奶油层（顶面 + 侧面，有圆柱光影与抹刀痕；不带任何奶油花 —— 裱花全部由玩家挤）
  const TOPY = 112, BOTY = 268, RX = 212, RYT = 58, RYB = 40;
  function frosting(g) { g.save();
    const side = g.createLinearGradient(250 - RX, 0, 250 + RX, 0); side.addColorStop(0, '#E9D5BE'); side.addColorStop(.28, '#FFF8EE'); side.addColorStop(.55, '#FFFDF8'); side.addColorStop(1, '#E2CBB1');
    g.beginPath(); g.moveTo(250 - RX, TOPY); g.lineTo(250 - RX, BOTY); g.ellipse(250, BOTY, RX, RYB, 0, Math.PI, 0, true); g.lineTo(250 + RX, TOPY); g.ellipse(250, TOPY, RX, RYT, 0, 0, Math.PI, false); g.closePath(); g.fillStyle = side; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); g.ellipse(250, BOTY, RX - 2, RYB - 2, 0, .15, Math.PI - .15); g.stroke();
    const top = g.createRadialGradient(215, TOPY - 18, 10, 250, TOPY, RX); top.addColorStop(0, '#FFFFFF'); top.addColorStop(.7, '#FFF8EF'); top.addColorStop(1, '#F0E1CE');
    g.beginPath(); g.ellipse(250, TOPY, RX, RYT, 0, 0, Math.PI * 2); g.fillStyle = top; g.fill(); g.strokeStyle = 'rgba(214,190,160,.6)'; g.lineWidth = 1.5; g.stroke();
    g.strokeStyle = 'rgba(225,205,180,.45)'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(250, TOPY + 2, RX * (.35 + k * .15), RYT * (.35 + k * .15), 0, .4 + k * .5, 2.2 + k * .5); g.stroke(); }
    g.strokeStyle = 'rgba(220,198,170,.35)'; for (let k = 0; k < 9; k++) { const x = 250 - RX + 30 + k * 46; g.beginPath(); g.moveTo(x, TOPY + RYT * .9 + 6); g.quadraticCurveTo(x + 6, (TOPY + BOTY) / 2 + 30, x - 2, BOTY + 20); g.stroke(); }
    g.restore(); }
  // 蛋糕胚（金黄海绵蛋糕，同一个几何形状，跟奶油层完全贴合）
  function sponge(g) { g.save();
    const side = g.createLinearGradient(250 - RX, 0, 250 + RX, 0); side.addColorStop(0, '#C98A45'); side.addColorStop(.3, '#F2CB84'); side.addColorStop(.55, '#F7D896'); side.addColorStop(1, '#C27F3C');
    g.beginPath(); g.moveTo(250 - RX, TOPY); g.lineTo(250 - RX, BOTY); g.ellipse(250, BOTY, RX, RYB, 0, Math.PI, 0, true); g.lineTo(250 + RX, TOPY); g.ellipse(250, TOPY, RX, RYT, 0, 0, Math.PI, false); g.closePath(); g.fillStyle = side; g.fill();
    g.strokeStyle = 'rgba(150,90,30,.35)'; g.lineWidth = 6; g.beginPath(); g.ellipse(250, BOTY, RX - 3, RYB - 3, 0, .1, Math.PI - .1); g.stroke();
    const top = g.createRadialGradient(230, TOPY - 10, 10, 250, TOPY, RX); top.addColorStop(0, '#F9DDA0'); top.addColorStop(.8, '#EDBD6E'); top.addColorStop(1, '#D59A4E');
    g.beginPath(); g.ellipse(250, TOPY, RX, RYT, 0, 0, Math.PI * 2); g.fillStyle = top; g.fill();
    g.fillStyle = 'rgba(170,110,45,.28)'; for (let i = 0; i < 260; i++) { const a = (i * 137.5) % 360 * Math.PI / 180, r = Math.sqrt((i * 7919 % 1000) / 1000); g.beginPath(); g.ellipse(250 + Math.cos(a) * r * RX * .95, TOPY + Math.sin(a) * r * RYT * .95, 1.6, 1, 0, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 220; i++) { const x = 250 - RX + 6 + (i * 53 % (RX * 2 - 12)), y = TOPY + RYT * .6 + ((i * 97) % (BOTY - TOPY - 10)); g.beginPath(); g.arc(x, y, 1.3, 0, Math.PI * 2); g.fill(); }
    g.restore(); }
  function cakeLayer(g) { // 画出目前的蛋糕（包装时也用同一个画法 → 盒子里是你自己做的蛋糕）
    const sp = IMG.sponge, cr = IMG.creamCake; g.clearRect(0, 0, CW, CH); g.save(); g.fillStyle = 'rgba(70,45,20,.22)'; g.beginPath(); g.ellipse(250, 300, 215, 26, 0, 0, Math.PI * 2); g.fill(); g.restore();
    void sp; sponge(g);
    if (s.step >= 3 && s.coat > 0) { void cr; const t = document.createElement('canvas'); t.width = CW; t.height = CH; const tg = t.getContext('2d'); frosting(tg); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(creamMask(s.coat, s.spin), 0, 0); g.drawImage(t, 0, 0); }
    s.strokes.forEach(st => rope(g, st));
    s.fruits.slice().sort((a, b) => a.y - b.y).forEach(f => { const im = IMG[FRUIT.find(x => x[0] === f.k)[3]]; if (!im.complete) return; const sz = f.k === 'blueberry' ? 40 : f.k === 'raspberry' ? 50 : 66; g.save(); g.fillStyle = 'rgba(80,40,30,.18)'; g.beginPath(); g.ellipse(f.x + 3, f.y + sz * .3, sz * .38, sz * .12, 0, 0, Math.PI * 2); g.fill(); g.restore(); g.drawImage(im, f.x - sz / 2, f.y - sz * .62, sz, sz * im.height / im.width); }); }
  function drawCake() { if (ctx) cakeLayer(ctx); }
  const pos = (e, el) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * CW, (e.clientY - r.top) / r.height * CH]; };
  function bind(st) {
    
    root.querySelectorAll('[data-dt]').forEach(b => b.onclick = () => ({ next, clear, bake, undo, clearp, undof, pack, deliver })[b.dataset.dt]());
    root.querySelectorAll('[data-ing]').forEach(b => b.onclick = () => { const k = b.dataset.ing; const it = ING.find(x => x[0] === k); s.a[k] += it[3]; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); fly(b); render(); api.say(`${L(it[1], it[2])} ${s.a[k]}${it[4]}`); });
    root.querySelectorAll('[data-fruit]').forEach(b => b.onclick = () => { s.fruitSel = b.dataset.fruit; root.querySelectorAll('[data-fruit]').forEach(x => x.classList.toggle('sel', x === b)); api.say(L('点蛋糕表面摆上', 'Tap the cake to place') + ' ' + fruitName(s.fruitSel)); });
    if (st === 'weigh' || st === 'mix') { drawBatter(); }
    if (st === 'mix') { const el = root.querySelector('#dtMix'); let last = 0, lp = null;
      const stir = (e, force) => { const now = performance.now(); if (!force && now - last < 40) return; last = now; const p = [e.clientX, e.clientY]; const d = lp ? Math.hypot(p[0] - lp[0], p[1] - lp[1]) : 0; lp = p; s.mix = Math.min(100, s.mix + (force ? 4 : Math.min(3, d / 12))); mixAng += 0.35; drawBatter();
        const bar = root.querySelector('.dt-bar'); bar.querySelector('i').style.width = s.mix + '%'; bar.querySelector('span').textContent = Math.floor(s.mix) + '%'; el.classList.add('stir'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('stir'), 180); if (s.mix >= 100) api.say(L('面糊搅拌好了！', 'Batter is smooth!')); };
      el.onpointerdown = e => { cap(el, e); lp = null; stir(e, true); }; el.onpointermove = e => { if (e.buttons) stir(e); }; }
    if (st === 'bake') { const t = root.querySelector('#dtTemp'), c = root.querySelector('#dtSecs'); if (t) t.oninput = () => { s.temp = +t.value; t.nextElementSibling.textContent = s.temp + '°C'; }; if (c) c.oninput = () => { s.secs = +c.value; c.nextElementSibling.textContent = s.secs + L('秒', 's'); }; if (s.baking) bake(true); }
    if (st === 'cream' || st === 'pipe' || st === 'fruit') { initCake(); const el = cv; let cur = null, lastX = null;
      const bag = (x, y, on) => { const b = root.querySelector('.dt-pipebag'); if (!b) return; b.classList.toggle('on', on !== false); b.style.left = (x / CW * 100) + '%'; b.style.top = (y / CH * 100) + '%'; };
      const spat = (x, y) => { const sp = root.querySelector('.dt-spat'); if (!sp) return; sp.classList.add('on'); sp.style.left = (x / CW * 100) + '%'; sp.style.top = (Math.min(y, 150) / CH * 100) + '%'; };
      el.onpointerdown = e => { cap(el, e); const [x, y] = pos(e, el); if (!inCake(x, y)) return;
        if (st === 'cream') { lastX = e.clientX; spat(x, y); } else if (st === 'pipe') { if (!inTop(x, y) && y > 200) return; cur = [[Math.round(x), Math.round(y)]]; s.strokes.push(cur); bag(x, y); drawCake(); }
        else { if (!s.fruitSel) return api.say(L('先在' + App.sideZh() + '选一种水果', 'Pick a fruit first')); if (!inTop(x, y)) return api.say(L('水果要放在蛋糕顶面', 'Place fruit on top of the cake')); s.fruits.push({ k: s.fruitSel, x: Math.round(x), y: Math.round(y) }); drawCake(); render(); } };
      el.onpointermove = e => { if (!e.buttons) return; const [x, y] = pos(e, el); if (st === 'cream') { if (lastX == null) return; const dx = e.clientX - lastX; lastX = e.clientX; if (!dx) return; s.coat = Math.min(100, s.coat + Math.abs(dx) / (cv.getBoundingClientRect().width / 500) / 14); s.spin = (s.spin || 0) + dx / 300; spat(x, y); drawCake(); upd(); } else if (st === 'pipe' && cur) { if (!inCake(x, y)) return; const l = cur[cur.length - 1]; if (Math.hypot(x - l[0], y - l[1]) < 5) return; cur.push([Math.round(x), Math.round(y)]); bag(x, y); drawCake(); upd(); } };
      el.onpointerup = el.onpointercancel = () => { if (cur && cur.length < 2) s.strokes.pop(); cur = null; lastX = null; const sp = root.querySelector('.dt-spat'); if (sp) sp.classList.remove('on'); const pb = root.querySelector('.dt-pipebag'); if (pb) pb.classList.remove('on'); drawCake(); upd(); };
      // 图片载入完再画一次
      Object.values(IMG).forEach(im => { if (!im.complete) im.addEventListener('load', drawCake, { once: true }); }); }
    if (st === 'pack') { const pc = root.querySelector('#dtPackCake'); const t = document.createElement('canvas'); t.width = CW; t.height = CH; cakeLayer(t.getContext('2d')); pc.src = t.toDataURL('image/png'); }
  }
  function fold() { const t = root.querySelector('.dt-order'); t.classList.toggle('shut'); root._open = !t.classList.contains('shut'); const fb = root.querySelector('[data-fab]'); if (fb) fb.classList.toggle('on', root._open); }
  function upd() { const st = STEPS[s.step][0]; const bar = root.querySelector('.dt-bar'); if (!bar) return;
    if (st === 'cream') { s.coat = Math.min(100, coverage()); bar.querySelector('i').style.width = s.coat + '%'; bar.querySelector('span').textContent = Math.floor(s.coat) + '%'; }
    if (st === 'pipe') { const n = pipeLen(); bar.querySelector('i').style.width = Math.min(100, n / order().pipe * 100) + '%'; bar.querySelector('span').textContent = n + ' / ' + order().pipe; }
    const t = root.querySelector('.dt-order'); if (t) { const shut = t.classList.contains('shut'); t.innerHTML = ticket() + `<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button>`; t.classList.toggle('shut', shut); } }
  function fly(b) { const z = root.querySelector('#dtFly'); if (!z) return; const r = b.getBoundingClientRect(), zr = z.getBoundingClientRect(); const i = document.createElement('img'); i.src = b.querySelector('img').src; i.className = 'dt-flyimg'; i.style.left = (r.left - zr.left + r.width / 2 - 20) + 'px'; i.style.top = (r.top - zr.top) + 'px'; z.appendChild(i); requestAnimationFrame(() => { i.style.left = '55%'; i.style.top = '40%'; i.style.opacity = '0'; i.style.transform = 'scale(.4)'; }); setTimeout(() => i.remove(), 650); }
  function next() { const st = STEPS[s.step][0]; const o = order();
    if (st === 'weigh' && !Object.values(s.a).some(Boolean)) return api.say(L('碗里还没有食材', 'The bowl is empty'));
    if (st === 'mix' && s.mix < 100) return api.say(L('还没拌匀，继续搅拌', 'Keep mixing'));
    if (st === 'bake' && !s.baked) return api.say(s.baking ? L('还在烤，请等一下', 'Still baking') : L('请先启动烤箱', 'Start the oven first'));
    if (st === 'cream' && s.coat < 60) return api.say(L('奶油还没抹好', 'Frost the cake first'));
    void o; s.step = Math.min(STEPS.length - 1, s.step + 1); if (STEPS[s.step][0] === 'fruit' && !s.fruitSel) s.fruitSel = null; render(); }
  function clear() { Object.keys(s.a).forEach(k => { s.a[k] = 0; }); render(); }
  function bake(resume) { if (s.baked || (s.baking && !resume)) return; s.baking = true; if (!resume) s.bakeLeft = s.secs; const oven = root.querySelector('.dt-oven'); oven.classList.add('on'); const cd = root.querySelector('#dtCd'); const t = root.querySelector('#dtTemp'), c = root.querySelector('#dtSecs'); if (t) t.disabled = true; if (c) c.disabled = true;
    const tickB = () => { if (!root || !root.querySelector('#dtCd')) return clearInterval(bakeTm); root.querySelector('#dtCd').textContent = s.bakeLeft + L(' 秒', 's'); const sp = root.querySelector('.dt-insponge'); if (sp) sp.style.opacity = String(Math.min(1, 1 - s.bakeLeft / s.secs)); };
    tickB(); api.say(L('烤箱启动！', 'Oven on!')); clearInterval(bakeTm); bakeTm = setInterval(() => { s.bakeLeft--; tickB(); if (s.bakeLeft <= 0) { clearInterval(bakeTm); s.baking = false; s.baked = true; api.say(L('烘焙完成，可以取出蛋糕了', 'Baked! Take it out')); render(); } }, 1000); void cd; }
  function undo() { s.strokes.pop(); drawCake(); upd(); } function clearp() { s.strokes = []; drawCake(); upd(); } function undof() { s.fruits.pop(); drawCake(); render(); }
  function pack() { if (s.packed) return; s.packed = true; root.querySelector('.dt-pack').classList.add('in'); api.say(L('装好了，交给顾客吧！', 'Boxed — serve it!')); setTimeout(render, 900); }
  function deliver() { if (!s.packed) return api.say(L('请先装进礼盒', 'Box it first')); const fr = fruitCount(); api.submit({ a: Object.assign({}, s.a), mix: Math.floor(s.mix), temp: s.temp, secs: s.secs, baked: s.baked, coat: Math.floor(s.coat), pipe: pipeLen(), fruits: fr, packed: s.packed }); }
  App.workGames.dessert = {
    logo: D + 'logo2.webp',
    mount(el, a, snap) { root = el; el.addEventListener('click', e => { if (e.target.closest('[data-fold],[data-fab]')) fold(); }); root._open = window.innerWidth >= 1100; api = a; L = a.L; s = snap && snap.s ? snap.s : blank(); if (s.baking) { s.baking = false; } api.onSnap(() => ({ s: Object.assign({}, s, { baking: false }) })); render(); },
    next() { s = blank(); render(); },
    unmount() { cancelAnimationFrame(raf); clearInterval(bakeTm); root = null; }
  };
})();
