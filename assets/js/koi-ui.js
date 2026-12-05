/* 锦鲤称号：完整称号牌（主页 / 资料弹窗）、精简徽章（麦位 / 公屏 / 公聊广场）、中奖特效（只在红包所在房间播）（2026-12-03）
   称号与奖金都在服务器发（store.js koiGrant），这里只负责显示；动画失败不影响结果。 */
(function () {
  'use strict';
  const C = window.CaratStore, App = window.App; const { esc, L, T } = App; const ui = App.ui; const S = () => C.S; const K = 'assets/hb/koi/';
  const TH = { tt_lucky: 'lucky', tt_chosen: 'chosen' };
  const nick = id => esc(((S().users[id]) || {}).nickname || '');
  const titleOf = uid => (C.koiTitleOf ? C.koiTitleOf(uid) : null);
  // 完整称号牌：中文用原图；英文用抹掉文字的底板 + 程序文字（切换语言时称号牌也跟着换）
  function plateOf(it, cls) { if (!it) return ''; const th = it.theme || TH[it.id]; const en = window.CaratI18n && window.CaratI18n.lang === 'en';
    return `<span class="koi-plate t-${th} ${en ? 'en' : ''} ${cls || ''}" title="${esc(T(it.name))}"><img src="${en ? it.art.en : it.art.main}" alt="${esc(T(it.name))}">${en ? `<b>${esc(it.name.en)}</b>` : ''}</span>`; }
  App.koiPlateItem = plateOf;
  App.koiPlate = (uid, cls) => plateOf(titleOf(uid), cls);
  // 精简徽章：小图，不挤昵称 / 等级 / VIP
  App.koiBadge = (uid, cls) => { const it = titleOf(uid); if (!it) return ''; const nm = esc(T(it.name)); // 2026-12-05：聊天 / 广场改成文字胶囊（小图看不出是什么称号）；麦位还是小图标
    return cls === 'seat' ? `<img class="koi-bd t-${it.theme} seat" src="${it.art.badge}" alt="${nm}" title="${nm}" loading="lazy">` : `<span class="koi-tag t-${it.theme}" title="${nm}"><img src="${it.art.badge}" alt="" loading="lazy">${nm}</span>`; };
  // 房间公屏：中奖通知
  App.koiMsg = m => { const it = S().mall.find(x => x.id === m.title); if (!it) return ''; return `<div class="rmsg sys koi-msg t-${it.theme}"><img src="${it.art.badge}" alt="">${L(`恭喜「${nick(m.uid)}」成为${esc(it.name.zh)}，获得${Number(m.amt || 0).toLocaleString('en-US')}币币锦鲤大奖！`, `Congrats ${nick(m.uid)} — the ${esc(it.name.en)}! Won ${Number(m.amt || 0).toLocaleString('en-US')} coins.`)}</div>`; };

  /* ---------- 中奖特效：排队依序播放，不重叠；图层点击穿透，不抢焦点、不改版面 ---------- */
  const DUR = { lucky: 3000, chosen: 5000 }; const q = []; let playing = false;
  const seen = (() => { try { return new Set(JSON.parse(sessionStorage.getItem('koiSeen') || '[]')); } catch (e) { return new Set(); } })();
  const markSeen = id => { seen.add(id); try { sessionStorage.setItem('koiSeen', JSON.stringify([...seen].slice(-100))); } catch (e) { /* ignore */ } };
  function scan(rid0) { const now = C.now(); (S().roomMsgs[rid0] || []).forEach(m => { if (m.kind !== 'koi' || seen.has(m.id) || seen.has('hb:' + m.hb) || m.uid !== App.me) return; /* 2026-12-05：特效只给锦鲤本人看，避免别人误会是自己 */ markSeen(m.id); if (now - m.at < 20000) q.push(m); }); pump(rid0); }
  function pump(rid0) { if (playing || !q.length) return; const m = q.shift(); const inRoom = () => { const pr = App.parse ? App.parse() : null; return !pr || (pr.name === 'room' && pr.arg === rid0); };
    if (!inRoom()) { [m].concat(q).forEach(x => { if (x._cb) try { x._cb(); } catch (e) { /* ignore */ } }); q.length = 0; return; } playing = true; let done = false; const fin = () => { if (done) return; done = true; playing = false; if (m._cb) try { m._cb(); } catch (e) { /* ignore */ } setTimeout(() => pump(rid0), 250); };
    try { play(m, fin); } catch (e) { fin(); } setTimeout(fin, 7000); }
  function play(m, fin) { const it = S().mall.find(x => x.id === m.title); if (!it) return fin(); const th = it.theme; const d = DUR[th];
    const el = document.createElement('div'); el.className = `koi-fx t-${th}`; el.setAttribute('aria-hidden', 'true'); el.style.setProperty('--d', d + 'ms');
    const amt = Number(m.amt || 0).toLocaleString('en-US');
    const msg = L(`恭喜「<b>${nick(m.uid)}</b>」成为${esc(it.name.zh)}<br>获得 <em>${amt}</em> 币币锦鲤大奖！`, `Congrats <b>${nick(m.uid)}</b> — the ${esc(it.name.en)}!<br>Won <em>${amt}</em> coins`);
    // v2（2026-12-05 重新设计）：光芒 + 光晕 + 冲击光环 + 主角 + 称号牌（扫光）+ 星光爆开 + 花瓣 / 金币飘落 + 昵称金额
    const R = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(''); const ns = th === 'lucky' ? 14 : 20;
    const sp = R(ns, i => `<i class="kf-sp" style="--a:${Math.round(i * (360 / ns) + (i % 3) * 7)}deg;--r:${110 + (i % 4) * 34}px;--s:${12 + (i % 3) * 7}px;--dl:${(i % 5) * 40}ms"></i>`);
    const fall = R(th === 'lucky' ? 16 : 22, i => { const st = `--x:${(i * 37 + 11) % 100}%;--dl:${(i * 97) % 900}ms;--sw:${(i % 2 ? 1 : -1) * (20 + (i % 5) * 12)}px;--rot:${(i % 2 ? 1 : -1) * (200 + (i % 4) * 80)}deg;--s:${th === 'lucky' ? 18 + (i % 3) * 6 : 12 + (i % 3) * 5}px`;
      return th === 'lucky' ? `<img class="kf-fall" src="${K}l_petal${1 + (i % 2)}.webp" style="${st}" alt="">` : `<i class="kf-fall coin" style="${st}"></i>`; });
    const en = window.CaratI18n && window.CaratI18n.lang === 'en';
    el.innerHTML = `<div class="kf-bg"></div><div class="kf-stage"><div class="kf-rays"></div><div class="kf-halo"></div><i class="kf-wave"></i><i class="kf-wave b"></i>` +
      (th === 'lucky' ? `<img class="kf-hero" src="${K}l_koi.webp" alt="">` : '') + fall +
      `<div class="kf-plate" style="--pm:url(${en ? it.art.en : it.art.main})">${plateOf(it)}</div>${sp}<div class="kf-txt">${msg}</div></div>`;
    document.body.appendChild(el); setTimeout(() => { el.remove(); fin(); }, d + 120); }
  // 拆红包抢到锦鲤：马上播（只有自己看到），播完回调显示金额；之后房间消息到了也不会重播
  App.koiPlayNow = (m, cb) => { markSeen('hb:' + m.hb); q.unshift(Object.assign({ id: 'KL' + Date.now(), at: C.now(), _cb: cb }, m)); const pr = App.parse ? App.parse() : null; pump(pr && pr.arg); };
  App.koiPlay = (m) => { q.push(m); pump(m.roomId || (App.parse && App.parse().arg)); }; // 测试 / 预览用
  // 房间画面更新时检查新的中奖消息（只播自己所在房间的）
  const prev = App.hbAfterRoomRender; App.hbAfterRoomRender = rid0 => { if (prev) prev(rid0); try { scan(rid0); } catch (e) { /* 动画失败不影响 */ } };
})();
