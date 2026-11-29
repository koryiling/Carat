/* 职业 01 · 克兔奶茶屋 —— 实际可玩的制作台（订单 / 核对 / 工资都在服务器） */
(function () {
  'use strict';
  const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (x) { /* 模拟或特殊浏览器：不锁定也能用 */ } };
  const App = window.App, C = window.CaratStore; const B = 'assets/money/boba/';
  const N = C.BOBA_N; const SUGAR_LV = ['', '三分糖', '五分糖', '七分糖'], SUGAR_LV_EN = ['', '30%', '50%', '70%'];
  const TEA_C = ['#A9602A', '#8FA03C', '#D59A43', '#6E3F22'], MILK_C = ['#FFF3DC', '#F2DDB4', '#F7BDC6', '#93604A'], TOP_C = ['#4B2A1A', '#F2EBDA', '#F5C64E', '#8C3230'];
  const STEPS = [['cup', '选杯', 'Cup'], ['tea', '加茶', 'Tea'], ['milk', '加奶', 'Milk'], ['sugar', '加糖', 'Syrup'], ['ice', '加冰', 'Ice'], ['top', '加配料', 'Toppings'], ['shake', '摇匀', 'Shake'], ['seal', '封杯', 'Seal'], ['straw', '插吸管', 'Straw']];
  let root, api, c, hold = 0, shakeT = 0, panel = 'tea', L;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const blank = () => ({ cap: 0, tea: [0, 0, 0, 0], milk: [0, 0, 0, 0], sugar: [0, 0, 0], top: [0, 0, 0, 0], ice: 0, shake: 0, mixed: false, sealed: false, straw: false });
  function drinkName(o) { return L(N.tea[o.tea] + N.top[o.top] + '奶茶', N.teaEn[o.tea] + ' ' + N.topEn[o.top] + ' milk tea'); }
  function stepDone(k) { return { cup: !!c.cap, tea: sum(c.tea) > 0, milk: sum(c.milk) > 0, sugar: sum(c.sugar) > 0, ice: c.ice > 0, top: sum(c.top) > 0, shake: c.mixed, seal: c.sealed, straw: c.straw }[k]; }
  function nextStep() { const o = api.order(); const need = { cup: true, tea: true, milk: true, sugar: true, ice: o.ice > 0, top: true, shake: true, seal: true, straw: true }; const s = STEPS.find(([k]) => need[k] && !stepDone(k)); return s ? s[0] : null; }

  function ticket() { const o = api.order(); const d = api.d; const hint = d === 0;
    const row = (img, t, ok) => `<li class="${ok ? 'ok' : ''}"><img src="${img}" alt=""><span>${t}</span>${ok ? '<i>✓</i>' : ''}</li>`;
    return `<div class="bt-clip"></div><h3>${L('顾客订单', 'Order')}</h3><div class="bt-cust"><img src="${B}customer.webp" alt=""><span class="bt-heart">♥</span></div><b class="bt-name">${App.esc(drinkName(o))}</b>
      <ul class="bt-list">${row(B + 'cup0.webp', (o.cap === 700 ? L('大杯', 'Large') : L('中杯', 'Medium')) + ` (${o.cap}ml)`, c.cap === o.cap)}
        ${row(B + 'tea' + o.tea + '.webp', L(N.tea[o.tea], N.teaEn[o.tea]) + ` ${o.tv}ml`, hint && c.tea[o.tea] === o.tv && sum(c.tea) === o.tv)}
        ${row(B + 'milk' + o.milk + '.webp', L(N.milk[o.milk], N.milkEn[o.milk]) + ` ${o.mv}ml`, hint && c.milk[o.milk] === o.mv && sum(c.milk) === o.mv)}
        ${row(B + 'sugar' + o.sugar + '.webp', L(N.sugar[o.sugar], N.sugarEn[o.sugar]) + ` ×${o.s}（${L(SUGAR_LV[o.s], SUGAR_LV_EN[o.s])}）`, hint && c.sugar[o.sugar] === o.s && sum(c.sugar) === o.s)}
        ${row(B + 'ice.webp', o.ice ? L(`冰块 ${o.ice} 份`, `Ice ×${o.ice}`) : L('去冰', 'No ice'), hint && c.ice === o.ice)}
        ${row(B + 'top' + o.top + '.webp', L(N.top[o.top], N.topEn[o.top]) + ` ×${o.q}`, hint && c.top[o.top] === o.q && sum(c.top) === o.q)}</ul>
      <p class="bt-tip">${d === 0 ? L('简单：做对的项目会打勾。', 'Easy: correct items get a tick.') : d === 1 ? L('普通：没有提示，自己核对小票。', 'Normal: no hints.') : L('困难：时间更紧，配方更多变化。', 'Hard: less time, trickier recipes.')}</p>`; }

  function cupSVG() {
    if (!c.cap) return `<div class="bt-empty">${L('先选一个杯子', 'Pick a cup first')}</div>`;
    const t = sum(c.tea), m = sum(c.milk), H = 214, top = 40, bot = 262; const lvl = Math.min(1, (t + m) / c.cap); const h = lvl * H, y = bot - h;
    const ti = c.tea.findIndex(v => v > 0), mi = c.milk.findIndex(v => v > 0); const tc = TEA_C[ti] || '#C08A44', mc = MILK_C[mi] || '#FFF1D6';
    const mixC = c.mixed ? (mi >= 0 ? (mi === 3 ? '#9B6A4E' : mi === 2 ? '#E9B4A6' : '#D9AE7A') : tc) : null;
    const milkH = m ? h * m / Math.max(1, t + m) : 0; const tp = c.top.findIndex(v => v > 0); let beads = '', ice = '';
    for (let i = 0; i < sum(c.top) * 8 && i < 72; i++) { const x = 58 + (i * 37 % 104), yy = bot - 8 - Math.floor(i / 9) * 11; const col = TOP_C[tp] || TOP_C[0];
      beads += tp === 1 ? `<rect x="${x - 6}" y="${yy - 5}" width="12" height="10" rx="3" fill="${col}" opacity=".85" stroke="#fff8" stroke-width="1"/>` : tp === 2 ? `<path d="M${x - 7} ${yy + 5} l4 -11 h7 l3 11z" fill="${col}" stroke="#E0A83A" stroke-width="1"/>` : `<circle cx="${x}" cy="${yy}" r="${tp === 3 ? 5 : 6.5}" fill="${col}"/><circle cx="${x - 2}" cy="${yy - 2.5}" r="1.8" fill="#fff" opacity=".55"/>`; }
    for (let i = 0; i < c.ice * 3; i++) { const x = 52 + (i * 41 % 112), yy = Math.max(top + 14, y + 4 + (i % 3) * 14); ice += `<g transform="rotate(${(i * 23) % 40 - 20} ${x + 10} ${yy + 9})"><rect x="${x}" y="${yy}" width="21" height="19" rx="5" fill="url(#bIce)" stroke="#fff" stroke-width="1.4" opacity=".92"/><path d="M${x + 4} ${yy + 4}h7" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"/></g>`; }
    const marks = [100, 200, 300, 400, 500, 600, 700].filter(v => v <= c.cap).map(v => { const yy = bot - v / c.cap * H; return `<path d="M164 ${yy}h11" stroke="#fff" stroke-width="1.5"/><text x="178" y="${yy + 3.5}" font-size="9" fill="#6B5A3C">${v}</text>`; }).join('');
    return `<svg class="bt-cup ${c.mixed ? 'mixed' : ''}" viewBox="0 0 220 300"><defs><clipPath id="bClip"><path d="M26 34 L47 258 Q110 282 173 258 L194 34Z"/></clipPath>
      <linearGradient id="bGlass" x1="0" x2="1"><stop stop-color="#fff" stop-opacity=".6"/><stop offset=".18" stop-color="#fff" stop-opacity=".06"/><stop offset=".78" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>
      <linearGradient id="bLiq" x1="0" x2="1"><stop stop-color="${mixC || tc}" stop-opacity=".95"/><stop offset=".5" stop-color="${mixC || tc}"/><stop offset="1" stop-color="${mixC || tc}" stop-opacity=".88"/></linearGradient>
      <linearGradient id="bIce" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FFFFFF" stop-opacity=".95"/><stop offset=".6" stop-color="#DDF3FF" stop-opacity=".55"/><stop offset="1" stop-color="#B9E3F7" stop-opacity=".7"/></linearGradient></defs>
      <ellipse cx="110" cy="270" rx="70" ry="9" fill="#5A4426" opacity=".22"/>
      ${c.straw ? '<g class="bt-straw-in"><path d="M150 0 L126 236" stroke="#5E8B42" stroke-width="12" stroke-linecap="round"/><path d="M147 2 L123 232" stroke="#B9DA97" stroke-width="3.5" stroke-linecap="round"/></g>' : ''}
      <path d="M26 34 L47 258 Q110 282 173 258 L194 34Z" fill="#ffffff" fill-opacity=".14" stroke="#FFFDF4" stroke-width="3.5"/>
      <g clip-path="url(#bClip)"><rect class="bt-liq" x="10" y="${y}" width="200" height="${h + 30}" fill="url(#bLiq)"/>${!c.mixed && milkH ? `<rect x="10" y="${y}" width="200" height="${milkH}" fill="${mc}" opacity=".92"/><path d="M10 ${y + milkH} q25 7 50 0 t50 0 t50 0 t50 0 v14 h-200z" fill="${mc}" opacity=".45"/>` : ''}
        ${h ? `<ellipse cx="110" cy="${y}" rx="90" ry="7" fill="${c.mixed ? '#F0D2A8' : m ? mc : tc}" opacity=".95"/>` : ''}${beads}${ice}<rect x="10" y="20" width="200" height="270" fill="url(#bGlass)"/></g>
      <path d="M36 52 L54 244" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/><path d="M186 52 L170 244" stroke="#fff" stroke-width="2" opacity=".45"/>${marks}
      <ellipse cx="110" cy="34" rx="84" ry="13" fill="${c.sealed ? '#CFE2B4' : '#ffffff'}" fill-opacity="${c.sealed ? .95 : .2}" stroke="#FFFDF4" stroke-width="3.5"/>${c.sealed ? '<ellipse cx="110" cy="34" rx="60" ry="8" fill="none" stroke="#9DB879" stroke-dasharray="3 4"/><text x="110" y="38" text-anchor="middle" font-size="9" fill="#5B7A43" font-weight="700">CARAT · BOBA</text>' : ''}
      <text x="110" y="292" text-anchor="middle" font-size="11" fill="#5B5236" font-weight="700">${t + m} / ${c.cap} ml${c.ice ? ' · ' + L('冰', 'ice') + ' ' + c.ice : ''}</text></svg>`; }

  function shelf() { const o = api.order(); const hint = api.d === 0 ? nextStep() : null; const tabs = [['tea', '茶底', 'Tea'], ['milk', '奶类', 'Milk'], ['sugar', '糖浆', 'Syrup'], ['top', '配料', 'Toppings'], ['ice', '冰块', 'Ice']];
    const item = (k, i, label) => `<button class="bt-item ${hint === k ? 'hint' : ''}" data-k="${k}" data-i="${i}"><img src="${B}${k === 'ice' ? 'ice' : k + i}.webp" alt=""><span>${label}</span></button>`;
    const list = { tea: N.tea.map((n, i) => item('tea', i, L(n, N.teaEn[i]))), milk: N.milk.map((n, i) => item('milk', i, L(n, N.milkEn[i]))), sugar: N.sugar.map((n, i) => item('sugar', i, L(n, N.sugarEn[i]))), top: N.top.map((n, i) => item('top', i, L(n, N.topEn[i]))), ice: [item('ice', 0, L('加一份冰', 'Add ice'))] }[panel];
    return `<div class="bt-tabs">${tabs.map(([k, z, e]) => `<button class="${panel === k ? 'on' : ''} ${hint === k ? 'hint' : ''}" data-panel="${k}">${L(z, e)}</button>`).join('')}</div><div class="bt-shelf">${list.join('')}</div>
      <p class="bt-how">${panel === 'tea' || panel === 'milk' ? L('按住倒入，松手停止（每 0.18 秒 25ml）', 'Hold to pour, release to stop') : L('点一下加一份', 'Tap to add one')}</p>`; }

  function render() { if (!root) return; const o = api.order();
    root.innerHTML = `<div class="bt">
      <aside class="bt-order ${root._open ? '' : 'shut'}">${ticket()}<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button></aside>
      <section class="bt-stage"><div class="bt-wall"></div><div class="bt-shopname"><img src="${B}logo.webp" alt=""></div>
        <div class="bt-machines"><button class="bt-sealer ${c.sealed ? 'used' : ''}" data-act="seal"><img src="${B}seal.webp" alt=""><span>${L('封杯', 'Seal')}</span></button><button class="bt-strawbox ${c.straw ? 'used' : ''}" data-act="straw"><img src="${B}straw.webp" alt=""><span>${L('吸管', 'Straw')}</span></button></div>
        <div class="bt-cupzone" id="btZone"><div class="bt-stream" id="btStream"></div><div class="bt-cupwrap" id="btCup">${cupSVG()}</div><div class="bt-drop" id="btDrop"></div></div>
        <div class="bt-counter"></div>
        <div class="bt-cups"><button data-cap="500"><img src="${B}cup0.webp" alt=""><span>500ml</span></button><button data-cap="700"><img src="${B}cup0.webp" alt="" class="big"><span>700ml</span></button></div>
        <div class="bt-tools"><button class="bt-shake" id="btShake" ${c.cap && !c.sealed ? '' : 'disabled'}><img src="${B}shake.webp" alt=""><span>${L('按住摇杯', 'Hold to shake')}</span><i style="width:${Math.min(100, c.shake)}%"></i></button><button class="bt-redo" data-act="redo">${L('重新制作', 'Remake')}</button><button class="bt-done" data-act="deliver">✓ ${L('交给顾客', 'Serve')}</button></div>
        <div class="wg-msg">${L('照小票制作，做好就交给顾客', 'Follow the ticket, then serve')}</div></section>
      <section class="bt-ing">${shelf()}</section>
      <button class="bt-fab ${root._open ? 'on' : ''}" data-fab aria-label="order"><svg viewBox="0 0 32 32"><rect x="6" y="5" width="20" height="24" rx="3" fill="#FFFCF0" stroke="#A98B48" stroke-width="1.8"/><rect x="11" y="2.5" width="10" height="5" rx="1.5" fill="#C9A95A"/><path d="M10 13h12M10 18h12M10 23h8" stroke="#8FAF6A" stroke-width="2" stroke-linecap="round"/></svg><span>${L('订单', 'Order')}</span></button><nav class="bt-steps">${STEPS.map(([k, z, e]) => `<span class="${stepDone(k) ? 'done' : ''} ${api.d === 0 && nextStep() === k ? 'now' : ''}"><img src="${B}${{ cup: 'cup0', tea: 'tea0', milk: 'milk0', sugar: 'sugar0', ice: 'ice', top: 'top0', shake: 'shake', seal: 'seal', straw: 'straw' }[k]}.webp" alt=""><b>${L(z, e)}</b></span>`).join('')}</nav></div>`;
    bind(); }
  function redrawCup() { const el = root.querySelector('#btCup'); if (el) el.innerHTML = cupSVG(); const t = root.querySelector('.bt-order'); if (t) { const shut = t.classList.contains('shut'); t.innerHTML = ticket() + `<button class="bt-fold" data-fold>${L('收起', 'Hide')} ✕</button>`; t.classList.toggle('shut', shut); }
    root.querySelectorAll('.bt-steps span').forEach((s, i) => { s.classList.toggle('done', stepDone(STEPS[i][0])); s.classList.toggle('now', api.d === 0 && nextStep() === STEPS[i][0]); });
    const sb = root.querySelector('#btShake'); if (sb) { sb.disabled = !(c.cap && !c.sealed); sb.querySelector('i').style.width = Math.min(100, c.shake) + '%'; } }
  const fold = () => { const t = root.querySelector('.bt-order'); t.classList.toggle('shut'); root._open = !t.classList.contains('shut'); const fb = root.querySelector('[data-fab]'); if (fb) fb.classList.toggle('on', root._open); };
  function add(k, i) {
    if (!c.cap) return api.say(L('请先选杯子', 'Pick a cup first')); if (c.sealed) return api.say(L('已经封杯，不能再加了；可以按「重新制作」', 'Already sealed — remake to change'));
    if (k === 'tea' || k === 'milk') { if (sum(c.tea) + sum(c.milk) + 25 > c.cap) { api.say(L('杯子满了！', 'The cup is full!')); return false; } c[k][i] += 25; }
    else if (k === 'ice') { if (c.ice >= 6) return api.say(L('冰块太多了', 'Too much ice')); c.ice++; dropFx('ice'); }
    else { c[k][i]++; if (k === 'top') dropFx('top', i); if (k === 'sugar') dropFx('sugar', i); }
    c.mixed = false; c.shake = 0; redrawCup(); api.say(`${L('茶', 'Tea')} ${sum(c.tea)}ml · ${L('奶', 'Milk')} ${sum(c.milk)}ml · ${L('糖浆', 'Syrup')} ${sum(c.sugar)} · ${L('冰', 'Ice')} ${c.ice} · ${L('配料', 'Toppings')} ${sum(c.top)}`); return true; }
  function dropFx(k, i) { const z = root.querySelector('#btDrop'); if (!z) return; const d = document.createElement('span'); d.className = 'bt-fall ' + k; if (k === 'top') d.style.setProperty('--c', TOP_C[i]); if (k === 'sugar') d.style.setProperty('--c', ['#7A3E12', '#E9B23E', '#E5527A'][i]); z.appendChild(d); setTimeout(() => d.remove(), 700); }
  function pour(k, i, on) { const z = root.querySelector('#btZone'), st = root.querySelector('#btStream'); clearInterval(hold);
    if (!on) { z && z.classList.remove('pouring'); return; } if (add(k, i) === false || !c.cap || c.sealed) return; st.style.background = `linear-gradient(90deg, ${k === 'tea' ? TEA_C[i] + ',' + TEA_C[i] + 'cc' : MILK_C[i] + ',' + '#fff'})`; z.classList.add('pouring');
    hold = setInterval(() => { if (add(k, i) === false) { clearInterval(hold); z.classList.remove('pouring'); } }, 180); }
  function bind() {
    root.querySelectorAll('[data-panel]').forEach(b => b.onclick = () => { panel = b.dataset.panel; const ing = root.querySelector('.bt-ing'); ing.innerHTML = shelf(); bindShelf(); });
    root.querySelectorAll('[data-cap]').forEach(b => b.onclick = () => { const keep = c; c = blank(); c.cap = +b.dataset.cap; redrawCup(); api.say(L(`已选 ${c.cap}ml 杯`, `${c.cap}ml cup`)); void keep; });
    root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => ({ seal, straw, redo, deliver })[b.dataset.act]());

    const sh = root.querySelector('#btShake'); let t0 = 0, iv = 0;
    const stopShake = () => { if (!t0) return; t0 = 0; clearInterval(iv); root.querySelector('#btZone').classList.remove('shaking'); if (c.shake >= 100) { c.mixed = true; redrawCup(); api.say(L('摇匀完成！可以封杯了', 'Mixed! Now seal it')); } else api.say(L('再摇一会儿', 'Keep shaking')); };
    sh.onpointerdown = e => { if (!c.cap || c.sealed) return; if (!(sum(c.tea) + sum(c.milk))) return api.say(L('杯子是空的', 'The cup is empty')); cap(sh, e); t0 = Date.now(); root.querySelector('#btZone').classList.add('shaking');
      clearInterval(iv); iv = setInterval(() => { c.shake = Math.min(100, c.shake + 50 / 9); sh.querySelector('i').style.width = c.shake + '%'; }, 50); };
    sh.onpointerup = sh.onpointercancel = stopShake;
    // 也可以直接左右拖动杯子摇匀
    const cup = root.querySelector('#btCup'); let dx = null;
    cup.onpointerdown = e => { if (!c.cap || c.sealed || !(sum(c.tea) + sum(c.milk))) return; cap(cup, e); dx = e.clientX; };
    cup.onpointermove = e => { if (dx == null) return; const d = Math.abs(e.clientX - dx); if (d > 4) { c.shake = Math.min(100, c.shake + d / 6); dx = e.clientX; cup.style.transform = `rotate(${Math.max(-10, Math.min(10, (e.clientX % 20) - 10))}deg)`; sh.querySelector('i').style.width = c.shake + '%'; } };
    cup.onpointerup = cup.onpointercancel = () => { if (dx == null) return; dx = null; cup.style.transform = ''; if (c.shake >= 100 && !c.mixed) { c.mixed = true; redrawCup(); api.say(L('摇匀完成！可以封杯了', 'Mixed! Now seal it')); } };
    bindShelf(); }
  function bindShelf() { root.querySelectorAll('.bt-item').forEach(b => { const k = b.dataset.k, i = +b.dataset.i;
    if (k === 'tea' || k === 'milk') { b.onpointerdown = e => { e.preventDefault(); cap(b, e); b.classList.add('pressing'); pour(k, i, true); }; b.onpointerup = b.onpointercancel = () => { b.classList.remove('pressing'); pour(k, i, false); }; b.onclick = null; }
    else b.onclick = () => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); add(k, i); }; });
    root.querySelectorAll('[data-panel]').forEach(b => b.onclick = () => { panel = b.dataset.panel; root.querySelector('.bt-ing').innerHTML = shelf(); bindShelf(); }); }
  function seal() { if (!c.cap) return api.say(L('请先选杯子', 'Pick a cup first')); if (!c.mixed) return api.say(L('请先摇匀奶茶', 'Shake it first')); if (c.sealed) return;
    const z = root.querySelector('#btZone'); z.classList.add('sealing'); api.say(L('封杯中…', 'Sealing…')); setTimeout(() => { z.classList.remove('sealing'); c.sealed = true; redrawCup(); api.say(L('封杯完成，插上吸管吧', 'Sealed — add a straw')); }, 900); }
  function straw() { if (!c.sealed) return api.say(L('请先封杯', 'Seal it first')); c.straw = true; redrawCup(); api.say(L('奶茶完成，可以交给顾客！', 'Done — serve it!')); }
  function redo() { const cap = c.cap; c = blank(); c.cap = cap; redrawCup(); api.say(L('重新制作（计时不会重置）', 'Remaking (timer keeps running)')); }
  function deliver() { if (!c.cap) return api.say(L('还没开始做', 'Nothing made yet')); const miss = [!c.mixed && L('摇匀', 'shake'), !c.sealed && L('封杯', 'seal'), !c.straw && L('插吸管', 'straw')].filter(Boolean); if (miss.length && !c.warned) { c.warned = true; return api.say(L('还没：' + miss.join('、') + '！这样交出去没有工资。再按一次「交给顾客」仍然交付', 'Missing: ' + miss.join(', ') + '! Tap Serve again to send anyway')); } const b = JSON.parse(JSON.stringify(c)); delete b.shake; delete b.warned; api.submit(b); }
  App.workGames.boba = {
    logo: B + 'logo.webp',
    mount(el, a, snap) { root = el; el.addEventListener('click', e => { if (e.target.closest('[data-fold],[data-fab]')) fold(); }); root._open = window.innerWidth >= 1100; api = a; L = a.L; c = snap && snap.c ? snap.c : blank(); panel = 'tea'; api.onSnap(() => ({ c })); render(); },
    next() { c = blank(); render(); },
    unmount() { clearInterval(hold); root = null; }
  };
})();
