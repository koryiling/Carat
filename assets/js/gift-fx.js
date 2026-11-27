/* CARAT 礼物特效引擎 v2（全屏电影感）
 * 构成：主视觉模糊背景 + 旋转光束 + 金边主视觉卡片（按分镜秒数推拉镜头）+ 角色跳出 + Canvas 实时粒子（发光叠加）
 * 粒子由程序实时绘制（花瓣 / 爱心 / 星光 / 气泡 / 雪花 / 五角星 / 彩纸 / 烟花 / 钻石雨 / 枫叶 / 光斑 / 孔明灯），不受素材分辨率限制。
 * 正式动画（Lottie / 视频）提供后填入礼物 anim.src 即优先播放。 */
(function () {
  'use strict';
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[(Math.random() * a.length) | 0];
  const PAL = {
    pink: ['#FFB7CE', '#FF8FB1', '#FFD6E2', '#F7A8C4'], gold: ['#FFE6A3', '#FFD36B', '#FFF4CF', '#F4C25B'], violet: ['#D8B8FF', '#B48CFF', '#F0E4FF', '#8F6CF2'],
    sky: ['#BFE6FF', '#8FD0FF', '#E8F7FF', '#9CC7FF'], green: ['#C8F2A6', '#9EDB76', '#E8FFD6', '#7CC95B'], warm: ['#FFB36B', '#FF8A4C', '#FFD08A', '#E86A3A'],
    rainbow: ['#FF9EC3', '#FFD36B', '#9EF0C8', '#9CC7FF', '#C9A2FF'], white: ['#FFFFFF', '#F4F8FF', '#E6F0FF']
  };
  /* ---------- 粒子 ---------- */
  function spawn(type, W, H, o) {
    const c = pick(PAL[o.pal || ({ petal: 'pink', heart: 'pink', sparkle: 'gold', bubble: 'sky', snow: 'white', star: 'gold', confetti: 'rainbow', diamond: 'white', leaf: 'warm', bokeh: 'gold', lantern: 'warm' })[type] || 'gold']);
    const s = Math.min(W, H) / 900; const p = { type, c, life: 0, rot: rnd(0, TAU), vr: rnd(-2, 2), a: 1 };
    switch (type) {
      case 'petal': case 'leaf': Object.assign(p, { x: rnd(-.05, 1.05) * W, y: -30, vx: rnd(-30, 30) * s, vy: rnd(70, 150) * s, size: rnd(9, 18) * s * (type === 'leaf' ? 1.3 : 1), ttl: rnd(5, 8), sway: rnd(1, 3), ph: rnd(0, TAU) }); break;
      case 'snow': Object.assign(p, { x: rnd(0, 1) * W, y: -20, vx: rnd(-15, 15) * s, vy: rnd(40, 110) * s, size: rnd(2, 6) * s, ttl: rnd(6, 10), sway: rnd(.5, 1.5), ph: rnd(0, TAU) }); break;
      case 'confetti': Object.assign(p, { x: rnd(.1, .9) * W, y: -20, vx: rnd(-60, 60) * s, vy: rnd(120, 260) * s, size: rnd(6, 11) * s, ttl: rnd(3, 5), flip: rnd(4, 9) }); break;
      case 'diamond': Object.assign(p, { x: rnd(.05, .95) * W, y: -30, vx: rnd(-20, 20) * s, vy: rnd(160, 320) * s, size: rnd(10, 22) * s, ttl: rnd(3, 5) }); break;
      case 'bubble': case 'lantern': Object.assign(p, { x: rnd(.05, .95) * W, y: H + 30, vx: rnd(-12, 12) * s, vy: -rnd(50, 120) * s, size: (type === 'lantern' ? rnd(12, 22) : rnd(8, 26)) * s, ttl: rnd(6, 10), sway: rnd(.6, 1.6), ph: rnd(0, TAU) }); break;
      case 'heart': Object.assign(p, o.burst ? { x: o.x * W, y: o.y * H, vx: Math.cos(o.ang) * o.sp * s, vy: Math.sin(o.ang) * o.sp * s, g: 60 * s, size: rnd(10, 20) * s, ttl: rnd(1.4, 2.4) } : { x: rnd(.1, .9) * W, y: H + 20, vx: rnd(-20, 20) * s, vy: -rnd(70, 140) * s, size: rnd(10, 22) * s, ttl: rnd(4, 7), sway: 1, ph: rnd(0, TAU) }); break;
      case 'bokeh': Object.assign(p, { x: rnd(0, 1) * W, y: rnd(0, 1) * H, vx: rnd(-8, 8) * s, vy: rnd(-8, 8) * s, size: rnd(30, 90) * s, ttl: rnd(4, 7) }); break;
      case 'star': Object.assign(p, { x: rnd(.05, .95) * W, y: rnd(.05, .9) * H, vx: rnd(-10, 10) * s, vy: rnd(-14, 4) * s, size: rnd(6, 14) * s, ttl: rnd(2, 4) }); break;
      default: Object.assign(p, { type: 'sparkle', x: o.x != null ? o.x * W + rnd(-.2, .2) * W : rnd(.05, .95) * W, y: o.y != null ? o.y * H + rnd(-.2, .2) * H : rnd(.05, .95) * H, vx: 0, vy: rnd(-12, 0) * s, size: rnd(6, 16) * s, ttl: rnd(.8, 1.8) });
    }
    return p;
  }
  function firework(W, H, o) {
    const s = Math.min(W, H) / 900; const pal = PAL[o.pal || pick(['gold', 'pink', 'violet', 'sky', 'rainbow'])];
    return { type: 'rocket', x: rnd(.15, .85) * W, y: H + 10, vy: -rnd(700, 950) * s, ty: rnd(.12, .42) * H, pal, s, life: 0, ttl: 3, trail: [] };
  }
  function star5(x, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); }
  function heartPath(x, r) { x.beginPath(); x.moveTo(0, r * .35); x.bezierCurveTo(-r * 1.1, -r * .35, -r * .55, -r * 1.05, 0, -r * .45); x.bezierCurveTo(r * .55, -r * 1.05, r * 1.1, -r * .35, 0, r * .35); x.closePath(); }
  function draw(x, p) {
    const fade = Math.min(1, p.life / .25, (p.ttl - p.life) / .5); if (fade <= 0) return; x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.globalAlpha = fade * p.a;
    const r = p.size;
    switch (p.type) {
      case 'petal': { const g = x.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, p.c); x.fillStyle = g; x.scale(1, .55 + .45 * Math.sin(p.life * 4 + p.ph)); x.beginPath(); x.ellipse(0, 0, r, r * .62, 0, 0, TAU); x.fill(); break; }
      case 'leaf': { x.fillStyle = p.c; x.scale(1, .6 + .4 * Math.sin(p.life * 3 + p.ph)); star5(x, r); x.fill(); break; }
      case 'snow': { x.globalCompositeOperation = 'lighter'; const g = x.createRadialGradient(0, 0, 0, 0, 0, r * 2); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r * 2, 0, TAU); x.fill(); break; }
      case 'confetti': { x.fillStyle = p.c; x.scale(1, Math.cos(p.life * p.flip)); x.fillRect(-r / 2, -r / 4, r, r / 2); break; }
      case 'bubble': { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = Math.max(1, r * .08); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); const g = x.createRadialGradient(-r * .35, -r * .35, 0, 0, 0, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(190,230,255,.12)'); g.addColorStop(1, 'rgba(255,200,230,.25)'); x.fillStyle = g; x.fill(); break; }
      case 'lantern': { x.rotate(-p.rot); x.globalCompositeOperation = 'lighter'; const g = x.createRadialGradient(0, 0, 0, 0, 0, r * 3); g.addColorStop(0, 'rgba(255,200,110,.7)'); g.addColorStop(1, 'rgba(255,140,60,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r * 3, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#FFC46B'; x.beginPath(); x.roundRect ? x.roundRect(-r * .55, -r * .8, r * 1.1, r * 1.6, r * .3) : x.rect(-r * .55, -r * .8, r * 1.1, r * 1.6); x.fill(); break; }
      case 'heart': { const g = x.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#FFE0EA'); g.addColorStop(1, p.c); x.fillStyle = g; x.rotate(-p.rot * .9); heartPath(x, r); x.fill(); x.globalCompositeOperation = 'lighter'; x.globalAlpha *= .35; x.shadowColor = p.c; x.shadowBlur = r; x.fill(); break; }
      case 'bokeh': { x.globalCompositeOperation = 'lighter'; const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, p.c + '55'); g.addColorStop(1, p.c + '00'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); break; }
      case 'star': { x.globalCompositeOperation = 'lighter'; x.shadowColor = p.c; x.shadowBlur = r * 1.6; x.fillStyle = p.c; star5(x, r); x.fill(); break; }
      case 'diamond': { x.rotate(-p.rot); const g = x.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#FFFFFF'); g.addColorStop(.5, '#D9E8FF'); g.addColorStop(1, '#B9A8FF'); x.fillStyle = g; x.beginPath(); x.moveTo(-r, -r * .3); x.lineTo(-r * .5, -r * .8); x.lineTo(r * .5, -r * .8); x.lineTo(r, -r * .3); x.lineTo(0, r); x.closePath(); x.fill(); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1; x.stroke(); x.globalCompositeOperation = 'lighter'; x.globalAlpha *= .5 + .5 * Math.sin(p.life * 12); x.fillStyle = '#fff'; star5(x, r * .5); x.fill(); break; }
      case 'spark': { x.globalCompositeOperation = 'lighter'; x.fillStyle = p.c; x.shadowColor = p.c; x.shadowBlur = r * 3; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); break; }
      default: { x.globalCompositeOperation = 'lighter'; const k = .5 + .5 * Math.sin(p.life * 9); x.scale(.6 + k * .6, .6 + k * .6); x.fillStyle = p.c; x.shadowColor = p.c; x.shadowBlur = r * 1.5; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * .18 : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); x.fill(); }
    }
    x.restore();
  }
  function step(ps, dt, H) {
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.life += dt;
      if (p.type === 'rocket') {
        p.y += p.vy * dt; p.trail.push([p.x, p.y]); if (p.trail.length > 10) p.trail.shift();
        if (p.y <= p.ty) { const n = 70; for (let k = 0; k < n; k++) { const ang = k / n * TAU, sp = rnd(160, 360) * p.s; ps.push({ type: 'spark', x: p.x, y: p.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 120 * p.s, drag: .985, c: pick(p.pal), size: rnd(1.6, 3.2) * p.s * 1.4, life: 0, ttl: rnd(1.2, 2), rot: 0, a: 1 }); } ps.splice(i, 1); }
        continue;
      }
      if (p.sway) p.x += Math.sin(p.life * p.sway + p.ph) * 0.6;
      if (p.g) p.vy += p.g * dt; if (p.drag) { p.vx *= p.drag; p.vy *= p.drag; }
      p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; p.rot += (p.vr || 0) * dt;
      if (p.life >= p.ttl || p.y > H + 80 || p.y < -120) ps.splice(i, 1);
    }
  }
  /* ---------- 播放 ---------- */
  function play(layer, g, info, opts) {
    const S = (window.CaratAnims || {})[g.id] || {}; const durS = (g.anim && g.anim.dur) || 3, dur = durS * 1000;
    const base = 'assets/gifts/anim/a' + g.id.slice(3) + '/'; const cardImg = base + (S.card || 'scene') + '.webp';
    const root = document.createElement('div'); root.className = 'gx ' + (S.dark ? 'dark' : 'light'); root.style.setProperty('--tint', S.tint || '#F6C66B');
    root.innerHTML = `<div class="gx-bg" style="background-image:url('${cardImg}')"></div><div class="gx-veil"></div><div class="gx-rays"></div><canvas class="gx-cv"></canvas>
      <div class="gx-stage"><div class="gx-card ${S.cut ? 'cut' : ''}"><div class="gx-frame"><img class="gx-img" src="${cardImg}" alt=""><i class="gx-shine"></i></div></div></div>
      <div class="gx-cap"><b>${opts.title}</b>${info ? `<span>${info}</span>` : ''}</div>`;
    layer.appendChild(root);
    const card = root.querySelector('.gx-card'), img = root.querySelector('.gx-img'), stage = root.querySelector('.gx-stage');
    // 卡片入场 / 退场
    card.animate([{ opacity: 0, transform: 'perspective(900px) rotateX(22deg) scale(.55)' }, { opacity: 1, transform: 'perspective(900px) rotateX(0) scale(1.03)', offset: Math.min(.12, .7 / durS) }, { opacity: 1, transform: 'perspective(900px) rotateX(0) scale(1)', offset: Math.min(.18, 1 / durS) }, { opacity: 1, transform: 'scale(1)', offset: 1 - Math.min(.08, .45 / durS) }, { opacity: 0, transform: 'scale(1.06)' }], { duration: dur, fill: 'both', easing: 'ease-out' });
    root.animate([{ opacity: 0 }, { opacity: 1, offset: Math.min(.06, .3 / durS) }, { opacity: 1, offset: 1 - Math.min(.06, .35 / durS) }, { opacity: 0 }], { duration: dur, fill: 'both' });
    // 镜头：focus [[t, x%, y%, zoom]]
    const F = S.focus || [[0, 50, 50, 1.08], [durS, 50, 50, 1.0]];
    img.animate(F.map(f => ({ offset: Math.min(1, f[0] / durS), transform: `scale(${f[3]})`, transformOrigin: `${f[1]}% ${f[2]}%` })), { duration: dur, fill: 'both', easing: 'ease-in-out' });
    // 角色 / 道具跳出卡片
    (S.pops || []).forEach(o => {
      const el = document.createElement('img'); el.className = 'gx-pop' + (S.dark && /^(heart|ring|rings|circle|magic|meteor|trail|halo|aurora)$/.test(o.img) ? ' glow' : ''); el.src = base + o.img + '.webp'; el.style.cssText = `left:${o.x}%;top:${o.y}%;width:${o.w}%;z-index:${o.z || 3}`; stage.appendChild(el);
      const a = o.t[0] * 1000, len = (o.t[1] - o.t[0]) * 1000, keep = o.t[1] >= durS - .01; const from = { l: 'translate(-90%,-50%) scale(.4)', r: 'translate(-10%,-50%) scale(.4)', u: 'translate(-50%,10%) scale(.4)', d: 'translate(-50%,-110%) scale(.4)' }[o.from || 'u'];
      el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.12)', offset: Math.min(.3, 500 / len) }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: Math.min(.45, 800 / len) }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: keep ? 1 : Math.max(.5, 1 - 400 / len) }, { opacity: keep ? 1 : 0, transform: 'translate(-50%,-50%) scale(1)' }], { delay: a, duration: len, fill: 'both', easing: 'cubic-bezier(.2,1.4,.4,1)' });
      if (o.float) el.animate([{ marginTop: '0px' }, { marginTop: '-12px' }], { duration: 1400, iterations: Math.ceil(len / 1400), direction: 'alternate', easing: 'ease-in-out', delay: a });
    });
    // 粒子
    const cv = root.querySelector('.gx-cv'), x = cv.getContext('2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = layer.clientWidth || innerWidth, H = layer.clientHeight || innerHeight; cv.width = W * dpr; cv.height = H * dpr; x.scale(dpr, dpr);
    const ps = [], acc = {}; let t = 0, last = performance.now(), done = false;
    const emit = (S.fx || []).concat([{ type: 'sparkle', t: [0, durS], rate: 6 }, { type: 'bokeh', t: [0, durS], rate: 1.2 }]);
    const tick = () => {
      if (done) return; const now = performance.now(); const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
      emit.forEach((e, i) => {
        if (t < e.t[0] || t > e.t[1]) return;
        if (e.type === 'firework') { acc[i] = (acc[i] || 0) + dt * (e.rate || 1); while (acc[i] >= 1) { acc[i]--; ps.push(firework(W, H, e)); } return; }
        if (e.type === 'heartburst') { if (!acc[i]) { acc[i] = 1; for (let k = 0; k < (e.n || 26); k++) ps.push(spawn('heart', W, H, { burst: 1, x: e.x || .5, y: e.y || .45, ang: k / (e.n || 26) * TAU, sp: rnd(220, 420), pal: e.pal })); } return; }
        acc[i] = (acc[i] || 0) + dt * (e.rate || 5); while (acc[i] >= 1) { acc[i]--; if (ps.length < 420) ps.push(spawn(e.type, W, H, e)); }
      });
      step(ps, dt, H); x.clearRect(0, 0, W, H);
      ps.forEach(p => { if (p.type === 'rocket') { x.save(); x.globalCompositeOperation = 'lighter'; x.strokeStyle = 'rgba(255,230,170,.8)'; x.lineWidth = 2 * p.s; x.beginPath(); p.trail.forEach((q, k) => k ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); x.restore(); } else draw(x, p); });
      if (t < durS) setTimeout(tick, 16); // setTimeout：后台 / 无头环境同样推进
    };
    tick();
    return { root, stop: () => { done = true; root.remove(); } };
  }
  window.CaratGiftFx = { play, _p: { spawn, step, draw, firework, rnd, TAU } };
})();
