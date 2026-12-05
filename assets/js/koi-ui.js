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
  App.koiBadge = (uid, cls) => { const it = titleOf(uid); return it ? `<img class="koi-bd t-${it.theme} ${cls || ''}" src="${it.art.badge}" alt="${esc(T(it.name))}" title="${esc(T(it.name))}" loading="lazy">` : ''; };
  // 房间公屏：中奖通知
  App.koiMsg = m => { const it = S().mall.find(x => x.id === m.title); if (!it) return ''; return `<div class="rmsg sys koi-msg t-${it.theme}"><img src="${it.art.badge}" alt="">${L(`恭喜「${nick(m.uid)}」成为${esc(it.name.zh)}，获得${Number(m.amt || 0).toLocaleString('en-US')}币币锦鲤大奖！`, `Congrats ${nick(m.uid)} — the ${esc(it.name.en)}! Won ${Number(m.amt || 0).toLocaleString('en-US')} coins.`)}</div>`; };

  /* ---------- 中奖特效：排队依序播放，不重叠；图层点击穿透，不抢焦点、不改版面 ---------- */
  const DUR = { lucky: 3000, chosen: 5000 }; const q = []; let playing = false;
  const seen = (() => { try { return new Set(JSON.parse(sessionStorage.getItem('koiSeen') || '[]')); } catch (e) { return new Set(); } })();
  const markSeen = id => { seen.add(id); try { sessionStorage.setItem('koiSeen', JSON.stringify([...seen].slice(-100))); } catch (e) { /* ignore */ } };
  function scan(rid0) { const now = C.now(); (S().roomMsgs[rid0] || []).forEach(m => { if (m.kind !== 'koi' || seen.has(m.id) || m.uid !== App.me) return; // 2026-12-05：特效只给锦鲤本人看，避免别人误会是自己 markSeen(m.id); if (now - m.at < 20000) q.push(m); }); pump(rid0); }
  function pump(rid0) { if (playing || !q.length) return; const m = q.shift(); const inRoom = () => { const pr = App.parse ? App.parse() : null; return !pr || (pr.name === 'room' && pr.arg === rid0); };
    if (!inRoom()) { q.length = 0; return; } playing = true; let done = false; const fin = () => { if (done) return; done = true; playing = false; setTimeout(() => pump(rid0), 250); };
    try { play(m, fin); } catch (e) { fin(); } setTimeout(fin, 7000); }
  function play(m, fin) { const it = S().mall.find(x => x.id === m.title); if (!it) return fin(); const th = it.theme; const d = DUR[th];
    const el = document.createElement('div'); el.className = `koi-fx t-${th}`; el.setAttribute('aria-hidden', 'true'); el.style.setProperty('--d', d + 'ms');
    const amt = Number(m.amt || 0).toLocaleString('en-US');
    const msg = L(`恭喜「<b>${nick(m.uid)}</b>」成为${esc(it.name.zh)}<br>获得 <em>${amt}</em> 币币锦鲤大奖！`, `Congrats <b>${nick(m.uid)}</b> — the ${esc(it.name.en)}!<br>Won <em>${amt}</em> coins`);
    const petals = Array.from({ length: 10 }, (_, i) => `<img class="kf-petal" src="${K}l_petal${1 + (i % 2)}.webp" style="--a:${i * 36}deg;--r:${120 + (i % 3) * 40}px;--dl:${(i % 4) * 60}ms" alt="">`).join('');
    const dots = Array.from({ length: 14 }, (_, i) => `<i class="kf-dot" style="--a:${i * 26}deg;--r:${110 + (i % 4) * 35}px;--dl:${(i % 5) * 50}ms"></i>`).join('');
    el.innerHTML = `<div class="kf-bg"></div><div class="kf-stage">` + (th === 'lucky'
      ? `<img class="kf-ell" src="${K}l_ell.webp" alt=""><img class="kf-ring" src="${K}l_ring.webp" alt=""><img class="kf-splash" src="${K}l_splash.webp" alt="">
         <img class="kf-koi" src="${K}l_koi.webp" alt=""><img class="kf-lotus a" src="${K}l_lotus.webp" alt=""><img class="kf-lotus b" src="${K}l_lotus.webp" alt="">${petals}
         <img class="kf-star a" src="${K}l_star.webp" alt=""><img class="kf-star b" src="${K}l_star.webp" alt="">`
      : `<img class="kf-ring" src="${K}c_ring.webp" alt=""><img class="kf-cloud a" src="${K}c_cloud.webp" alt=""><img class="kf-cloud b" src="${K}c_cloud.webp" alt=""><img class="kf-swirl" src="${K}c_swirl.webp" alt="">
         <img class="kf-orb" src="${K}c_orb.webp" alt=""><img class="kf-crown" src="${K}c_crown.webp" alt=""><img class="kf-gem" src="${K}c_gem.webp" alt="">${dots}
         <img class="kf-star a" src="${K}c_star.webp" alt=""><img class="kf-star b" src="${K}c_star.webp" alt="">`) +
      `<div class="kf-plate">${plateOf(it)}</div><div class="kf-txt">${msg}</div></div>`;
    document.body.appendChild(el); setTimeout(() => { el.remove(); fin(); }, d + 120); }
  App.koiPlay = (m) => { q.push(m); pump(m.roomId || (App.parse && App.parse().arg)); }; // 测试 / 预览用
  // 房间画面更新时检查新的中奖消息（只播自己所在房间的）
  const prev = App.hbAfterRoomRender; App.hbAfterRoomRender = rid0 => { if (prev) prev(rid0); try { scan(rid0); } catch (e) { /* 动画失败不影响 */ } };
})();
