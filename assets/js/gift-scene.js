/* CARAT 礼物特效 · 全屏场景编排（v3）
 * 主角：三位官方吉祥物（克兔 / 克拉男孩 Carao / 克拉 Cara），素材来自角色设定图（assets/characters/）
 * 场景与道具：免费商用 Lottie 动画（assets/gifts/lottie/，来源见 assets/gifts/lottie/SOURCES.md）+ 分镜素材 + Canvas 粒子
 * layer：{ src | lottie, x, y（屏幕百分比，中心点）, w（相对单位：1 = min(1vw, 1.6vh)）, t:[开始, 结束], in, out, mv:[dx, dy] vw/vh, walk, float, flip, z, o, loop }
 *   in: up / down / left / right / pop / fade / grow；out: fade（默认）/ keep / pop */
(function () {
  'use strict';
  function lottieLayer(el, L) {
    if (!window.lottie) return null;
    return window.lottie.loadAnimation({ container: el, renderer: 'svg', loop: L.loop !== false, autoplay: false, path: L.lottie + '/anim.json', assetsPath: L.lottie + '/images/', rendererSettings: { preserveAspectRatio: 'xMidYMid meet' } });
  }
  function compose(layer, g, info, S, title) {
    const durS = (g.anim && g.anim.dur) || 3, dur = durS * 1000, P = window.CaratGiftFx._p;
    const root = document.createElement('div'); root.className = 'gs3'; root.style.setProperty('--tint', S.tint || '#FF9EC3'); root.style.background = S.bg || 'radial-gradient(ellipse at 50% 38%, #FFE6EF, #E9C6E8 55%, #B7A1DA)';
    root.innerHTML = `<div class="gx-rays"></div><canvas class="gx-cv"></canvas><div class="gx-cap"><b>${title}</b>${info ? `<span>${info}</span>` : ''}</div>`;
    layer.appendChild(root);
    root.animate([{ opacity: 0 }, { opacity: 1, offset: Math.min(.06, .35 / durS) }, { opacity: 1, offset: 1 - Math.min(.06, .45 / durS) }, { opacity: 0 }], { duration: dur, fill: 'both' });
    const anims = [], timers = [];
    (S.layers || []).forEach(L => {
      const el = document.createElement('div'); el.className = 'gs3-l' + (L.cls ? ' ' + L.cls : '');
      el.style.cssText = `left:${L.x}%;top:${L.y}%;width:calc(${L.w} * var(--u));z-index:${L.z || 2};${L.o != null ? 'opacity:' + L.o : ''}`;
      const inner = document.createElement('div'); inner.className = 'gs3-in'; if (L.flip) inner.style.transform = 'scaleX(-1)'; el.appendChild(inner);
      if (L.lottie) { inner.style.aspectRatio = L.ar || '1'; const a = lottieLayer(inner, L); if (a) { anims.push(a); timers.push(setTimeout(() => a.play(), L.t[0] * 1000)); } }
      else if (L.html) inner.innerHTML = L.html;
      else inner.innerHTML = `<img src="${L.src}" alt="" draggable="false">`;
      root.appendChild(el);
      if (L.cover) { // 全屏背景：铺满并缓慢推镜
        el.className += ' gs3-cover'; el.style.cssText = `z-index:${L.z || 0}`;
        el.animate([{ opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'scale(1.06)', offset: Math.min(.2, .8 / durS) }, { opacity: 1, offset: 1 - Math.min(.08, .45 / durS) }, { opacity: 0, transform: 'scale(1)' }], { duration: dur, fill: 'both', easing: 'ease-out' });
        return;
      }
      const a0 = L.t[0], len = Math.max(.1, L.t[1] - a0); const keep = L.out === 'keep' || L.t[1] >= durS - .01;
      const IN = { up: [0, 35, 1], down: [0, -35, 1], left: [-60, 0, 1], right: [60, 0, 1], pop: [0, 0, .2], fade: [0, 0, .97], grow: [0, 6, .3] }[L.in || 'fade'];
      const mv = L.mv || [0, 0]; const fi = Math.min(.45, (L.fi || .7) / len), fo = keep ? 0 : Math.min(.4, .5 / len);
      const T = (dx, dy, s) => `translate(-50%,-50%) translate(${dx}vw,${dy}vh) scale(${s})`;
      el.animate([{ opacity: 0, transform: T(IN[0], IN[1], IN[2]), transformOrigin: L.in === 'grow' ? '50% 100%' : '50% 50%' },
        { opacity: L.o != null ? L.o : 1, transform: T(mv[0] * fi, mv[1] * fi, L.in === 'pop' ? 1.08 : 1), offset: fi },
        { opacity: L.o != null ? L.o : 1, transform: T(mv[0] * (1 - fo), mv[1] * (1 - fo), 1), offset: 1 - fo },
        { opacity: keep ? (L.o != null ? L.o : 1) : 0, transform: T(mv[0], mv[1], L.out === 'pop' ? 1.25 : 1) }], { delay: a0 * 1000, duration: len * 1000, fill: 'both', easing: L.ease || 'cubic-bezier(.25,.8,.3,1)' });
      if (L.walk) inner.animate([{ translate: '0 0', rotate: '-3deg' }, { translate: '0 -5%', rotate: '0deg', offset: .5 }, { translate: '0 0', rotate: '3deg' }], { duration: 520, iterations: Math.ceil((L.walk === true ? len : L.walk) * 1000 / 520), direction: 'alternate', delay: a0 * 1000, easing: 'ease-in-out' });
      if (L.float) inner.animate([{ translate: '0 0' }, { translate: '0 -3%' }], { duration: 1500, iterations: Math.ceil(len * 1000 / 1500) + 1, direction: 'alternate', delay: a0 * 1000, easing: 'ease-in-out' });
      if (L.zoom) inner.animate([{ scale: String(L.zoom[0]) }, { scale: String(L.zoom[1]) }], { delay: L.zoom[2] * 1000, duration: (L.zoom[3] - L.zoom[2]) * 1000, fill: 'both', easing: 'ease-in-out' });
      if (L.pulse) inner.animate([{ scale: '1' }, { scale: '1.06' }], { duration: 700, iterations: Math.ceil(len * 1000 / 700) + 1, direction: 'alternate', delay: a0 * 1000, easing: 'ease-in-out' });
    });
    // 粒子
    const cv = root.querySelector('.gx-cv'), x = cv.getContext('2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = layer.clientWidth || innerWidth, H = layer.clientHeight || innerHeight; cv.width = W * dpr; cv.height = H * dpr; x.scale(dpr, dpr);
    const ps = [], acc = {}; let t = 0, last = performance.now(), done = false; const emit = (S.fx || []).concat([{ type: 'sparkle', t: [0, durS], rate: 5 }, { type: 'bokeh', t: [0, durS], rate: 1.4, pal: 'pink' }]);
    const tick = () => {
      if (done) return; const now = performance.now(); const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
      emit.forEach((e, i) => {
        if (t < e.t[0] || t > e.t[1]) return;
        if (e.type === 'firework') { acc[i] = (acc[i] || 0) + dt * (e.rate || 1); while (acc[i] >= 1) { acc[i]--; ps.push(P.firework(W, H, e)); } return; }
        if (e.type === 'heartburst') { if (!acc[i]) { acc[i] = 1; for (let k = 0; k < (e.n || 26); k++) ps.push(P.spawn('heart', W, H, { burst: 1, x: e.x || .5, y: e.y || .45, ang: k / (e.n || 26) * P.TAU, sp: P.rnd(240, 460), pal: e.pal })); } return; }
        acc[i] = (acc[i] || 0) + dt * (e.rate || 5); while (acc[i] >= 1) { acc[i]--; if (ps.length < 420) ps.push(P.spawn(e.type, W, H, e)); }
      });
      P.step(ps, dt, H); x.clearRect(0, 0, W, H); ps.forEach(p => { if (p.type !== 'rocket') P.draw(x, p); else { x.save(); x.globalCompositeOperation = 'lighter'; x.strokeStyle = 'rgba(255,230,170,.8)'; x.lineWidth = 2 * p.s; x.beginPath(); p.trail.forEach((q, k) => k ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); x.restore(); } });
      if (t < durS) setTimeout(tick, 16);
    };
    tick();
    return { root, stop: () => { done = true; timers.forEach(clearTimeout); anims.forEach(a => a.destroy()); root.remove(); } };
  }
  window.CaratGiftScene = { compose };
})();
