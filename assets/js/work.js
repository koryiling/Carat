/* 金钱诱惑 · 工作大厅 / 工作记录 / 亲自工作的共用框架（2026-11-29）
   工资、经验、订单、核对都在服务器（store.js 规则 + api）；这里只负责画面与操作。各职业小游戏在 work-boba.js / work-dessert.js。 */
(function () {
  'use strict';
  const C = window.CaratStore, I = window.CaratI18n, App = window.App;
  const { esc, meU, num, rid, fullTime, back, L, icon, toast, modal, go } = Object.assign({}, App, { go: App.go });
  const S = () => C.S; const ui = App.ui, act = App.actions, P = App.pages;
  const RM = c => 'RM' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const HUB = 'assets/money/hub/', JOB_IMG = k => HUB + 'job' + C.WORK_JOBS.findIndex(j => j[0] === k) + '.webp';
  const jobName = k => { const j = C.WORK_JOBS.find(x => x[0] === k); return j ? L(j[1], j[2]) : k; };
  const DIFF = () => [L('简单', 'Easy'), L('普通', 'Normal'), L('困难', 'Hard')];
  const fmtDur = ms => { const m = Math.round(ms / 60000); return m >= 60 ? L(`${Math.floor(m / 60)} 小时 ${m % 60} 分`, `${Math.floor(m / 60)}h ${m % 60}m`) : L(`${m} 分钟`, `${m} min`); };
  function srv(fn, args) { const CL = window.CaratCloud; if (CL && CL.live) return CL.remote(fn, ...args); try { return Promise.resolve(C[fn](...args)); } catch (e) { return Promise.reject(e); } }
  App.workGames = App.workGames || {};
  const todayIncome = () => { const st = (C.workView(App.me).stats || { day: {} }); return st.day[C.mytYmd(Date.now())] || 0; };

  /* ---------- 大厅 ---------- */
  P.money = {
    tab: 'money', title: () => L('金钱诱惑', 'Money Temptation'),
    render() {
      if (!C.workOpenFor(App.me)) return `<div class="page">${back(L('金钱诱惑', 'Money Temptation'))}<div class="empty">${L('金钱诱惑即将开放，敬请期待', 'Coming soon')}</div></div>`;
      const v = C.workView(App.me); const t = ui.moneyTab || 'work'; const u = meU(); hubTutOnce(); const cap = v.cap;
      const capPct = Math.min(100, Math.round((cap.used + cap.pending) / Math.max(1, cap.cap) * 100));
      return `<div class="page mt-page">
        <section class="mt-hero"><div class="mt-hero-l"><span class="mt-kicker">CARAT ISLAND · ${L('克拉岛', 'Carat Island')}</span><h1>${L('金钱诱惑', 'Money Temptation')}</h1><p>${L('慢慢赚钱，好好存钱，把心愿一点点实现。', 'Earn slowly, save well, make wishes come true.')}</p>
          ${v.open && !v.cfg.open ? `<span class="mt-test">${L('未开放 · 仅 Super Admin 测试中', 'Closed · Super Admin test')}</span>` : ''}</div>
          <div class="mt-hero-stats"><div class="mt-stat gold"><span>${L('克拉金 · 虚拟余额', 'Carat Gold')}</span><b>${RM(u.rmCents)}</b></div><div class="mt-stat"><span>${L('今日工作收入', "Today's earnings")}</span><b>${RM(todayIncome())}</b></div>
            <div class="mt-stat"><span>${L('今日挂机工资', 'Idle pay today')}</span><b>${RM(cap.used + cap.pending)} <small>/ ${RM(cap.cap)}</small></b><i class="mt-bar"><em style="width:${capPct}%"></em></i></div></div>
          <img class="mt-hero-bun" src="assets/stickers/ketu_happy.webp" alt=""><span class="mt-coin c1"></span><span class="mt-coin c2"></span><span class="mt-coin c3"></span></section>
        <div class="mt-tabs"><button class="${t === 'work' ? 'on' : ''}" data-a="mtTab" data-k="work">${icon('task')} ${L('工作大厅', 'Work Hall')}</button><button class="${t === 'bank' ? 'on' : ''}" data-a="mtTab" data-k="bank">${icon('wallet')} ${L('克拉银行', 'Carat Bank')}</button><span class="grow"></span><button class="mt-rec mt-help" data-a="workHelp" title="${L('玩法说明', 'How it works')}">?<span> ${L('玩法', 'How it works')}</span></button>${t === 'work' ? `<button class="mt-rec" data-a="go" data-to="workrec">${icon('log')} ${L('工作记录', 'Work records')} ›</button>` : ''}</div>
        ${t === 'bank' ? (App.bankHome ? App.bankHome() : bankSoon()) : workHall(v)}
      </div>`;
    }
  };
  function hubTutOnce() { if (tutSeen('hub') || hubTutOnce.t) return; hubTutOnce.t = setTimeout(() => { hubTutOnce.t = 0; if (!tutSeen('hub') && App.parse && App.parse().name === 'money' && !document.querySelector('.overlay')) showTut('hub'); }, 400); }
  function bankSoon() { return `<section class="mt-bank"><img src="assets/stickers/ketu_happy.webp" alt=""><h2>${L('克拉银行', 'Carat Bank')}</h2><p>${L('活期存款、定期存款与我的小金库即将开放。', 'Savings, fixed deposits and piggy banks are coming soon.')}</p><span class="mt-test">${L('敬请期待', 'Coming soon')}</span></section>`; }
  function workHall(v) {
    const idle = v.idle; const run = idle.filter(x => !x.done).length; const done = idle.filter(x => x.done);
    return `<section class="mt-idle"><div class="mt-sec-h"><b>${L('挂机工作', 'Idle work')}</b><span class="tiny">${L('最多同时', 'Up to')} ${v.cfg.idle.slots} ${L('个', '')} · ${run} / ${v.cfg.idle.slots}</span><span class="grow"></span>${done.length > 1 ? `<button class="btn sm" data-a="idleClaimAll">${L('一键领取全部', 'Claim all')}</button>` : ''}</div>
        ${idle.length ? `<div class="mt-idle-list">${idle.map(idleCard).join('')}</div>` : `<p class="tiny muted">${L('暂时没有挂机职业，选择喜欢的职业开始工作吧。', 'No idle work yet — pick a job below.')}</p>`}
        <p class="tiny muted">${L(`挂机按实际时间计算；八个职业共用每日 ${RM(v.cap.cap)} 挂机工资上限（今日剩余 ${RM(v.cap.left)}）；达到上限仍然获得经验。`, `Paid by actual time; all jobs share a daily idle cap of ${RM(v.cap.cap)} (left today ${RM(v.cap.left)}); EXP continues after the cap.`)}</p></section>
      <section class="mt-jobs">${v.jobs.map(jobCard).join('')}</section>`;
  }
  function jobCard(j) {
    const pct = j.max ? 100 : Math.min(100, Math.round((j.exp - j.cur) / Math.max(1, j.next - j.cur) * 100)); const run = C.idleView(App.me).find(x => x.job === j.k && !x.done);
    return `<article class="mt-job ${j.enabled ? '' : 'off'}"><div class="mt-art"><img src="${JOB_IMG(j.k)}" alt="" loading="lazy"><span class="mt-no">${String(C.WORK_JOBS.findIndex(x => x[0] === j.k) + 1).padStart(2, '0')}</span>${run ? `<span class="mt-busy">${L('挂机中', 'Idling')}</span>` : ''}${j.hidden ? `<span class="mt-busy hid">${L('玩家未开放', 'Hidden from players')}</span>` : ''}${j.sess ? `<span class="mt-busy save">${L('有保存进度', 'Saved')}</span>` : ''}</div>
      <div class="mt-job-b"><h3>${esc(L(j.zh, j.en))}</h3><div class="mt-lv" data-a="workLevels" data-k="${j.k}" title="${L('等级说明', 'Levels')}"><span class="mt-lvp">Lv.${j.lv}</span><span>${L(j.tier.zh, j.tier.en)}</span><span class="grow"></span><b>×${j.mult.toFixed(1)}</b><i class="mt-lvq">?</i></div>
        <i class="mt-bar"><em style="width:${pct}%"></em></i><div class="tiny muted">${j.max ? L('已满级', 'Max level') : `${num(Math.floor(j.exp))} / ${num(j.next)} EXP`} · ${L('挂机', 'Idle')} ${RM(j.idleHourCents)}/${L('小时', 'h')}</div>
        <div class="mt-acts"><button class="btn sm mt-play" data-a="workPlay" data-k="${j.k}" ${j.play && j.enabled ? '' : 'disabled'}>${j.play ? L('亲自工作', 'Work') : L('即将开放', 'Soon')}</button><button class="btn sm ghost" data-a="idleOpen" data-k="${j.k}" ${j.enabled && !run ? '' : 'disabled'}>${run ? L('挂机中', 'Idling') : L('挂机', 'Idle')}</button></div></div></article>`;
  }
  function idleCard(it) {
    const j = C.jobInfo(App.me, it.job); const total = Math.min(it.end, it.stopAt || it.end) - it.start; const pct = Math.min(100, Math.round(it.worked / Math.max(1, total) * 100));
    return `<div class="mt-ic ${it.done ? 'done' : ''}"><div class="mt-ic-art"><img src="${JOB_IMG(it.job)}" alt=""><span class="mt-spark s1"></span><span class="mt-spark s2"></span>${it.done ? '' : '<span class="mt-work-coin"></span>'}</div>
      <div class="mt-ic-b"><div class="row between"><b>${esc(jobName(it.job))}</b><span class="tag ${it.done ? 'gold' : ''}">${it.done ? (it.stopAt ? L('已提前结束', 'Stopped') : L('已完成', 'Done')) : L('工作中', 'Working')}</span></div>
        <div class="tiny muted">${fullTime(it.start)} → ${fullTime(Math.min(it.end, it.stopAt || it.end))} · Lv.${j.lv} ×${it.mult.toFixed(1)}</div>
        <i class="mt-bar"><em style="width:${pct}%"></em></i>
        <div class="mt-ic-num"><span>${L('已工作', 'Worked')} <b>${fmtDur(it.worked)}</b></span>${it.done ? '' : `<span>${L('剩余', 'Left')} <b>${fmtDur(it.left)}</b></span>`}<span>${L('累计工资', 'Earned')} <b>${RM(it.estCents)}</b></span><span>${L('预计经验', 'EXP')} <b>${it.estExp}</b></span></div>
        <div class="mt-acts">${it.done ? `<button class="btn sm" data-a="idleClaim" data-id="${it.id}">${L('领取工资', 'Claim')}</button>` : `<button class="btn sm ghost" data-a="idleStop" data-id="${it.id}">${L('提前结束', 'Stop early')}</button>`}</div></div></div>`;
  }
  act.mtTab = el => { ui.moneyTab = el.dataset.k; App.render(); };
  act.idleOpen = el => { const k = el.dataset.k; const v = C.workView(App.me); const j = v.jobs.find(x => x.k === k); let h = v.cfg.idle.hours[0]; const req = rid();
    const ov = modal({ id: 'idleM', cls: 'mt-modal', title: jobName(k) + ' · ' + L('挂机', 'Idle work'), body: `<div class="mt-im-art"><img src="${JOB_IMG(k)}" alt=""></div>
      <div class="seg mt-hours">${v.cfg.idle.hours.map(x => `<button data-h="${x}" class="${x === h ? 'on' : ''}">${x} ${L('小时', 'h')}</button>`).join('')}</div>
      <div class="x-rows" id="imSum"></div><p class="tiny muted">${L('可以离线；时间结束自动停止，不会自动开始下一轮；可以随时提前结束（按实际时间计算，不扣任何费用）。', 'Works offline; stops automatically; you can stop early (paid for actual time, no fees).')}</p>`,
      foot: `<button class="btn block" id="imGo">${L('开始挂机', 'Start')}</button>` });
    const draw = () => { ov.querySelector('#imSum').innerHTML = `<div><span>${L('每小时工资', 'Per hour')}</span><b>${RM(j.idleHourCents)}（Lv.${j.lv} ×${j.mult.toFixed(1)}）</b></div><div><span>${L('预计工资', 'Estimated pay')}</span><b>${RM(j.idleHourCents * h)}</b></div><div><span>${L('预计经验', 'EXP')}</span><b>${v.cfg.expIdleHour * h}</b></div><div><span>${L('今日剩余挂机额度', 'Idle cap left today')}</span><b>${RM(v.cap.left)}</b></div>`;
      ov.querySelectorAll('[data-h]').forEach(b => b.classList.toggle('on', +b.dataset.h === h)); };
    ov.querySelectorAll('[data-h]').forEach(b => b.addEventListener('click', () => { h = +b.dataset.h; draw(); })); draw();
    const go_ = ov.querySelector('#imGo'); go_.addEventListener('click', () => { go_.disabled = true; srv('idleStart', [App.me, k, h, req]).then(() => { ov._close(); toast(L('已开始挂机', 'Idle work started'), 'ok'); App.render(); }).catch(e => { go_.disabled = false; toast(I.errMsg(e), 'err'); }); }); };
  act.idleStop = el => { if (!confirm(L('提前结束挂机？按实际工作时间计算工资和经验。', 'Stop now? You are paid for the time worked.'))) return; srv('idleStop', [App.me, el.dataset.id, rid()]).then(() => App.render()).catch(e => toast(I.errMsg(e), 'err')); };
  const claimed = r => { toast(L('已领取 ', 'Claimed ') + RM(r.cents) + ' · +' + r.exp + ' EXP' + (r.items.some(x => x.capped) ? L('（今日挂机上限已满，部分时间只得经验）', ' (daily cap reached — EXP only for part)') : ''), 'ok'); App.render(); };
  act.idleClaim = el => { el.disabled = true; srv('idleClaim', [App.me, el.dataset.id, rid()]).then(claimed).catch(e => { el.disabled = false; toast(I.errMsg(e), 'err'); }); };
  act.idleClaimAll = el => { el.disabled = true; srv('idleClaim', [App.me, 'all', rid()]).then(claimed).catch(e => { el.disabled = false; toast(I.errMsg(e), 'err'); }); };
  // 挂机进行中：每 30 秒刷新一次数字（不重画就看不到时间在走）
  setInterval(() => { if (App.parse && App.parse().name === 'money' && !document.querySelector('.overlay') && C.workOpenFor && App.me && C.idleView(App.me).some(x => !x.done)) App.render(); }, 30000);


  /* ---------- 新手教学（每个职业第一次打开时显示；游戏中按「?」可以再看，看的时候计时暂停） ---------- */
  const TB = 'assets/money/boba/', TD = 'assets/money/dessert/', TF = 'assets/money/farm/';
  const TUT = {
    boba: [[TB + 'customer.webp', '看订单', 'Read the order', '左边（手机在右上角「订单」）是顾客要的奶茶：杯型、茶、奶、糖浆、冰块、配料。', 'The ticket lists cup, tea, milk, syrup, ice and toppings.'],
      [TB + 'cup0.webp', '① 选杯子', '1 · Pick a cup', '点 500ml 或 700ml 的空杯。', 'Tap the 500ml or 700ml cup.'],
      [TB + 'tea0.webp', '② 加茶、③ 加奶', '2–3 · Tea & milk', '在「茶底」「奶类」里**按住**茶桶或奶壶倒入，松手停止，杯子上看得到 ml 数。要倒到订单写的量。', 'Hold the dispenser to pour; release to stop. Match the ml on the ticket.'],
      [TB + 'sugar0.webp', '④ 糖浆、⑤ 冰块、⑥ 配料', '4–6 · Syrup, ice, toppings', '点一下加一份，照订单的份数。', 'Tap once per portion.'],
      [TB + 'shake.webp', '⑦ 摇匀（一定要做）', '7 · Shake (required)', '**按住「按住摇杯」**直到进度条满，或直接左右拖动杯子。没摇匀不能封杯。', 'Hold "Shake" until the bar is full, or drag the cup left and right.'],
      [TB + 'seal.webp', '⑧ 封杯、⑨ 插吸管（一定要做）', '8–9 · Seal & straw (required)', '点「封杯」机器压膜，再点「吸管」插上。', 'Tap the sealer, then the straw.'],
      [TB + 'logo.webp', '⑩ 交给顾客', '10 · Serve', '全部做完按「交给顾客」。少了摇匀 / 封杯 / 吸管，这单就没有工资。做错不会扣钱，材料免费。', 'Missing shake/seal/straw = no pay. Mistakes never cost money.']],
    dessert: [[TD + 'cut/cake.webp', '看订单', 'Read the order', '订单写着食材用量、烤箱温度和时间、裱花长度、水果种类和数量。', 'The ticket lists amounts, oven settings, piping and fruit.'],
      [TD + 'cut/scale.webp', '① 称量食材', '1 · Weigh', '点右边（手机在下面）的食材加进碗里，照订单的克数 / 个数。', 'Tap ingredients to add the exact amounts.'],
      [TD + 'cut/bowl.webp', '② 搅拌', '2 · Mix', '直接点碗或在碗里画圈滑动，到 100%。', 'Tap or swirl inside the bowl to 100%.'],
      [TD + 'cut/oven.webp', '③ 烘焙', '3 · Bake', '把温度和时间调成订单写的，按「启动烤箱」，等倒数结束再取出。', 'Set temperature and time, start, wait, take out.'],
      [TD + 'cut/spatula.webp', '④ 抹奶油', '4 · Frost', '按住蛋糕左右滑，转盘转动，奶油一圈圈抹满（90% 以上）。', 'Swipe left/right to spin and frost (90%+).'],
      [TD + 'cut/pipe.webp', '⑤ 裱花 ⑥ 水果', '5–6 · Pipe & fruit', '按住拖动挤奶油花纹，长度要够；再选水果点在蛋糕上，种类和数量照订单。', 'Drag to pipe enough cream; place the right fruit.'],
      [TD + 'cut/box.webp', '⑦ 装盒交付', '7 · Box & serve', '按「装进礼盒」再「交给顾客」。', 'Box it, then serve.']],
    farm: [[TF + 'bunny.webp', '看订单', 'Read the order', '订单写着要哪些农作物、各几份。', 'The order lists crops and amounts.'],
      [TF + 'trowel.webp', '① 翻土', '1 · Till', '选小铲子，点或滑过草地翻土（也用来拔杂草）。', 'Use the trowel on grass plots (also pulls weeds).'],
      [TF + 's_carrot.webp', '② 播种', '2 · Sow', '选种子袋，再选作物，点翻好的土。', 'Pick seeds, tap tilled soil.'],
      [TF + 'can.webp', '③ 浇水', '3 · Water', '选浇水壶点作物，浇了才会长（下雨会自动浇）。', 'Water to start growing (rain waters too).'],
      [TF + 'fert.webp', '④ 照顾作物', '4 · Care', '可以施肥（每株一次，长得更快）；有小虫用喷雾，有杂草用铲子。', 'Fertilise once; spray bugs; pull weeds.'],
      [TF + 'hand.webp', '⑤ 收割', '5 · Harvest', '成熟会发光，用手点它收进收获篮。', 'Tap glowing ripe crops with the hand.'],
      [TF + 'crate.webp', '⑥ 打包交付', '6 · Pack & deliver', '点收获篮里的农产品放进箱子，数量要刚好，按「封箱」再按「完成订单」。', 'Pack exact amounts, seal, deliver.']]
  };
  App.workTutorials = TUT; // 其他职业（快递 / 花坊 / 便利店）在各自档案里加
  const TH = 'assets/money/hub/', KT = 'assets/stickers/ketu_happy.webp';
  /* 金钱诱惑大厅的玩法说明（第一次进来自动显示；大厅右上「玩法」可以再看） */
  const HUB_TUT = [[KT, '欢迎来到金钱诱惑', 'Welcome to Money Temptation', '在克拉岛打工赚**克拉金**。每个职业都有自己的小游戏，做得越好赚得越多。做错**不会扣钱**，材料全部免费。', 'Work jobs on Carat Island to earn Carat Gold. Mistakes never cost money.'],
    [TH + 'job0.webp', '① 选职业、选难度', '1 · Pick a job and difficulty', '在「工作大厅」点职业的「亲自工作」，再选简单 / 普通 / 困难。越难订单越多、时间越紧，但每单工资越高。', 'Tap "Work" on a job and choose Easy / Normal / Hard. Harder pays more per order.'],
    [TH + 'job1.webp', '② 照订单做、在时间内交付', '2 · Follow the order in time', '每单都有倒数时间。订单在左边，手机在右上角的订单小图标，按一下打开、再按收起。交付后系统核对，**全部符合**才算对。', 'Each order has a timer. The order is on the left (phone: the icon at top right). Everything must match.'],
    [TH + 'job2.webp', '③ 工资怎么算', '3 · How pay works', '做对一单拿基本工资；**连续做对 3 单**有连击奖励；整轮全对还有满分奖励。中途可以「提前结算」，但没有满分奖励。工资在结算时一次发放。', 'Each correct order pays; 3 in a row gives a streak bonus; a perfect round adds a bonus. Settling early skips the perfect bonus.'],
    [TH + 'job3.webp', '④ 中途离开会保存', '4 · Progress is saved', '游戏中离开或关掉页面，进度会保存，下次可以继续或结算。游戏里按「?」可以随时再看该职业的教学，看的时候计时暂停。', 'Leaving saves your round. Tap "?" in a game to see its tutorial again; the timer pauses.'],
    [TH + 'job4.webp', '⑤ 挂机工作', '5 · Idle work', '不想玩也可以「挂机」，按实际时间计算工资，时间到了回来领取。所有职业共用**每日挂机工资上限**，达到上限后仍然有经验。', 'Idle work pays by real time; claim when done. All jobs share a daily idle cap; EXP continues after it.'],
    [TH + 'job5.webp', '⑥ 等级与记录', '6 · Levels & records', '**做对订单**和**挂机**都会得到经验（做错、超时没有）。升级的好处：①**工资倍数**变高，亲自工作和挂机都多赚（最高 ×2.0）；②到达 Lv.5 / 10 / 15 / 20 有**升级奖励**克拉金。点职业卡上的等级就能看完整说明。每一笔收入都在「工作记录」查得到。', 'Correct orders and idle work give EXP. Levels raise your pay multiplier for play and idle (up to ×2.0) and pay level rewards at Lv.5/10/15/20. Tap a job card level for details.']];
  const genericTut = k => [[TH + 'job' + Math.max(0, C.WORK_JOBS.findIndex(x => x[0] === k)) + '.webp', '看订单', 'Read the order', '订单写着这一单要做什么、要多少。手机上在右上角的订单小图标。', 'The order says what to make. On phones, tap the order icon at top right.'],
    [KT, '照订单完成', 'Follow it', '照着订单一步步做，做完按交付。全部符合才算对，做错不会扣钱。', 'Follow each step and hand it over. Mistakes never cost money.'],
    [TH + 'job2.webp', '在时间内交付', 'Beat the timer', '上方有倒数时间，按「?」可以再看教学，看的时候计时暂停。', 'Watch the timer; "?" reopens this tutorial and pauses it.']];
  const tutSteps = k => k === 'hub' ? HUB_TUT : (App.workTutorials || {})[k] || genericTut(k);
  const tutSeen = k => { try { return localStorage.getItem('carat_tut_' + k + '_' + App.me) === '1'; } catch (e) { return false; } };
  function showTut(k, then) { if (document.getElementById('wTut')) return; const steps = tutSteps(k); let i = 0;
    const ov = modal({ id: 'wTut', cls: 'mt-modal mt-tut', title: (k === 'hub' ? L('金钱诱惑', 'Money Temptation') + ' · ' + L('玩法说明', 'How it works') : jobName(k) + ' · ' + L('新手教学', 'How to play')), body: '<div id="tutBody"></div>', foot: '<div class="row gap8" style="width:100%"><button class="btn ghost grow" id="tutPrev">' + L('上一步', 'Back') + '</button><button class="btn grow" id="tutNext"></button></div>', onClose: () => { try { localStorage.setItem('carat_tut_' + k + '_' + App.me, '1'); } catch (e) { /* 忽略 */ } if (G) G.paused = false; then && then(); then = null; } });
    const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const draw = () => { const st = steps[i]; ov.querySelector('#tutBody').innerHTML = `<div class="tut-pic"><img src="${st[0]}" alt=""></div><h3>${L(st[1], st[2])}</h3><p>${md(L(st[3], st[4]))}</p><div class="tut-dots">${steps.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>`;
      ov.querySelector('#tutPrev').disabled = i === 0; ov.querySelector('#tutNext').textContent = i === steps.length - 1 ? (k === 'hub' ? L('知道了', 'Got it') : L('开始工作', "Let's go")) : L('下一步', 'Next'); };
    ov.querySelector('#tutPrev').addEventListener('click', () => { if (i > 0) { i--; draw(); } });
    ov.querySelector('#tutNext').addEventListener('click', () => { if (i < steps.length - 1) { i++; draw(); } else ov._close(); });
    draw(); }
  App.sideZh = () => window.innerWidth < 1100 ? '下面' : '右边'; App.sideEn = () => window.innerWidth < 1100 ? 'below' : 'on the right'; // 材料区：电脑在右边，平板 / 手机在下面
  App.showWorkTutorial = showTut; act.workHelp = () => showTut('hub');
  /* 等级说明：经验怎么来、升级有什么好处（数值读后台设置） */
  act.workLevels = el => { const c = C.workCfg(); const k = el && el.dataset && el.dataset.k; const j = k ? C.workView(App.me).jobs.find(x => x.k === k) : null; const t = c.expTable, T = c.tiers;
    const diffs = DIFF(); const rw = c.rewards || {}; const hour = c.idle.hourCents;
    const tierRows = T.map((x, i) => { const to = i < T.length - 1 ? T[i + 1][0] - 1 : t.length; const on = j && j.lv >= x[0] && j.lv <= to;
      return `<tr class="${on ? 'on' : ''}"><td>Lv.${x[0]}${to > x[0] ? '–' + to : ''}</td><td>${L(x[1], x[2])}</td><td><b>×${Number(x[3]).toFixed(1)}</b></td><td>${RM(Math.round(hour * x[3]))}</td></tr>`; }).join('');
    const rwRows = Object.keys(rw).map(Number).sort((a, b) => a - b).filter(lv => rw[lv] > 0).map(lv => `<tr class="${j && j.lv >= lv ? 'got' : ''}"><td>Lv.${lv}</td><td><b>${RM(rw[lv])}</b></td><td>${j ? (j.lv >= lv ? L('已领取', 'Claimed') : L('未达到', 'Not yet')) : ''}</td></tr>`).join('');
    const expRows = t.map((e, i) => `<span class="${j && j.lv === i + 1 ? 'on' : ''}"><b>Lv.${i + 1}</b>${num(e)}</span>`).join('');
    modal({ id: 'wLv', cls: 'mt-modal mt-lvm', title: (j ? esc(L(j.zh, j.en)) + ' · ' : '') + L('等级与经验', 'Levels & EXP'), body: `
      ${j ? `<div class="lvm-now"><span class="mt-lvp">Lv.${j.lv}</span><b>${L(j.tier.zh, j.tier.en)} ×${j.mult.toFixed(1)}</b><span class="grow"></span><span class="tiny">${j.max ? L('已满级', 'Max level') : num(Math.floor(j.exp)) + ' / ' + num(j.next) + ' EXP'}</span></div>` : ''}
      <h4>${L('怎么得到经验', 'How to earn EXP')}</h4>
      <ul class="lvm-list"><li>${L('亲自工作：每做对一单', 'Play: each correct order')} ${c.expOrder.map((x, i) => `${diffs[i]} <b>+${x}</b>`).join(' · ')}${L('（做错、超时没有经验）', ' (wrong / timeout: none)')}</li>
        <li>${L('挂机工作：每小时', 'Idle: per hour')} <b>+${c.expIdleHour}</b>${L('，达到每日挂机工资上限后仍然有经验', '; still earned after the daily idle cap')}</li><li>${L('每个职业的等级分开计算。', 'Each job levels up separately.')}</li></ul>
      <h4>${L('升级的好处 ①：工资倍数', 'Perk 1 · Pay multiplier')}</h4><p class="tiny muted">${L('倍数会乘上亲自工作的整轮工资（基本 + 连击 + 满分），也会提高挂机时薪。', 'Multiplies your whole round pay (base + streak + perfect) and your idle hourly pay.')}</p>
      <table class="lvm-t"><tr><th>${L('等级', 'Level')}</th><th>${L('称号', 'Title')}</th><th>${L('工资倍数', 'Pay ×')}</th><th>${L('挂机时薪', 'Idle / h')}</th></tr>${tierRows}</table>
      ${rwRows ? `<h4>${L('升级的好处 ②：升级奖励', 'Perk 2 · Level rewards')}</h4><p class="tiny muted">${L('到达这些等级时自动发放克拉金，每个职业每个等级只发一次。', 'Paid automatically once per job when you reach these levels.')}</p><table class="lvm-t"><tr><th>${L('等级', 'Level')}</th><th>${L('奖励', 'Reward')}</th><th></th></tr>${rwRows}</table>` : ''}
      <h4>${L('升级需要的累计经验', 'Total EXP per level')}</h4><div class="lvm-exp">${expRows}</div>` }); };
  /* ---------- 亲自工作：选难度 / 继续保存的进度 ---------- */
  act.workPlay = el => { const k = el.dataset.k; if (!tutSeen(k)) return showTut(k, () => act.workPlay({ dataset: { k } })); const v = C.workView(App.me); const j = v.jobs.find(x => x.k === k); const g = v.cfg.games[k];
    if (j.sess) { const ov = modal({ id: 'wpM', cls: 'mt-modal', title: jobName(k), body: `<p>${L('你有一轮保存的工作进度：', 'You have a saved round:')} ${DIFF()[j.sess.d]} · ${L('已完成', 'done')} ${j.sess.results.length} / ${j.sess.n}</p>`, foot: `<div class="row gap8"><button class="btn ghost grow" id="wpSettle">${L('提前结算', 'Settle now')}</button><button class="btn grow" id="wpGo">${L('继续工作', 'Continue')}</button></div>` });
      ov.querySelector('#wpGo').addEventListener('click', () => { ov._close(); resumeGame(k, j.sess.id); });
      ov.querySelector('#wpSettle').addEventListener('click', () => { ov._close(); settle(k, j.sess.id); }); return; }
    const ov = modal({ id: 'wpM', cls: 'mt-modal', title: jobName(k) + ' · ' + L('亲自工作', 'Work'), body: `<div class="mt-im-art"><img src="${JOB_IMG(k)}" alt=""></div><div class="mt-diffs">${g.diff.map((df, i) => `<button data-d="${i}"><b>${DIFF()[i]}</b><span>${df.n} ${L('单', 'orders')} · ${df.sec}${L('秒/单', 's each')}</span><span>${RM(Math.round(df.base * j.mult))}/${L('单', 'order')} · ${L('满分', 'perfect')} +${RM(Math.round(df.perfect * j.mult))}</span></button>`).join('')}</div><p class="tiny muted">${L('工作完全免费，材料不收钱；做错没有工资，但不会扣任何钱。', 'Free to play — wrong orders earn nothing but never cost anything.')}</p>` });
    ov.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => { b.disabled = true; srv('workStart', [App.me, k, +b.dataset.d, rid()]).then(r => { ov._close(); openGame(k, r.sess, r.order, +b.dataset.d, r.sec, r.sec, null); }).catch(e => { b.disabled = false; toast(I.errMsg(e), 'err'); }); })); };
  function resumeGame(k, sid) { srv('workResume', [App.me, k, sid, rid()]).then(r => { const s = C.workView(App.me).jobs.find(x => x.k === k).sess; openGame(k, sid, r.order, s ? s.d : 0, r.sec, Math.round(r.left), r.snap); }).catch(e => toast(I.errMsg(e), 'err')); }

  /* ---------- 游戏框架：全屏工作台 ---------- */
  let G = null; // 当前这一轮
  function openGame(k, sid, order, d, sec, left, snap) {
    const mod = App.workGames[k]; if (!mod) return toast(L('这个职业的小游戏还没开放', 'Not available yet'), 'err');
    closeGame(true); const el = document.createElement('div'); el.className = 'wg-root wg-' + k; document.body.appendChild(el); document.body.classList.add('wg-open');
    G = { k, sid, d, sec, left, order, el, mod, busy: false, base: 0, bonus: 0, exp: 0, done: 0, correct: 0, streak: 0, tm: 0 };
    const s = C.workView(App.me).jobs.find(x => x.k === k).sess; if (s) { G.done = s.results.length; G.correct = s.results.filter(Boolean).length; G.base = s.base; G.bonus = s.bonus; G.exp = s.exp; G.streak = s.streak; G.n = s.n; }
    G.n = G.n || C.workCfg().games[k].diff[d].n; G.mult = C.jobInfo(App.me, k).mult;
    el.innerHTML = `<header class="wg-top"><button class="wg-x" data-wg="exit" title="${L('离开', 'Leave')}">✕</button><img class="wg-logo" src="${mod.logo || ''}" alt=""><div class="wg-stat"><span>${L('本轮工资', 'Pay')}</span><b id="wgPay"></b></div><div class="wg-stat"><span>${L('订单', 'Order')}</span><b id="wgCnt"></b></div><div class="wg-stat t"><span>${L('剩余时间', 'Time')}</span><b id="wgTime"></b></div><button class="wg-x wg-help" data-wg="help" title="${L('新手教学', 'How to play')}">?</button><span class="wg-diff">${DIFF()[d]} · Lv.${C.jobInfo(App.me, k).lv} ×${G.mult.toFixed(1)}</span></header><div class="wg-body" id="wgBody"></div>`;
    el.querySelector('[data-wg="exit"]').addEventListener('click', exitAsk); el.querySelector('[data-wg="help"]').addEventListener('click', () => { if (G) G.paused = true; showTut(k); });
    G.api = { order: () => G.order, d, submit, say: msg => { const m = el.querySelector('.wg-msg'); if (m) { m.textContent = msg; m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); } }, snap: () => G.snapFn ? G.snapFn() : null, onSnap: f => { G.snapFn = f; }, paused: () => !G || !!G.paused || G.busy, level: () => C.jobInfo(App.me, k), L, esc };
    mod.mount(el.querySelector('#wgBody'), G.api, snap); hud(); tick();
  }
  function hud() { if (!G) return; const e = G.el; e.querySelector('#wgPay').textContent = RM(Math.round((G.base + G.bonus) * G.mult)); e.querySelector('#wgCnt').textContent = Math.min(G.done + 1, G.n) + ' / ' + G.n; const t = e.querySelector('#wgTime'); t.textContent = Math.max(0, Math.ceil(G.left)) + 's'; t.parentNode.classList.toggle('low', G.left <= 10); }
  function tick() { clearInterval(G.tm); G.tm = setInterval(() => { if (!G || G.busy || G.paused) return; G.left -= 1; hud(); if (G.left <= 0) submit('timeout'); }, 1000); }
  function submit(build) { if (!G || G.busy) return; G.busy = true; const g = G;
    srv('workSubmit', [App.me, g.k, g.sid, build, rid()]).then(r => { if (G !== g) return; g.busy = false; g.done = r.idx; g.base = r.base; g.bonus = r.bonus; g.exp = r.exp; g.streak = r.streak; if (r.correct) g.correct++;
      flash(r.correct ? L('✓ 顾客很满意！', '✓ Perfect!') + (r.streak && r.streak % 3 === 0 ? L(' 连续 3 单奖励！', ' 3-streak bonus!') : '') : r.timeout ? L('超时了，这单没有工资', 'Time up — no pay for this one') : r.fast ? L('这一单太快了，系统没有计算', 'Too fast — not counted') : L(`订单不符（${r.score}/${r.of}），这单没有工资`, `Not matching (${r.score}/${r.of}) — no pay`), r.correct);
      if (r.done) return setTimeout(() => settle(g.k, g.sid), 900);
      g.order = r.order; g.left = g.sec; g.mod.next(r.order); hud(); })
      .catch(e => { if (G === g) g.busy = false; toast(I.errMsg(e), 'err'); }); }
  function flash(t, ok) { if (!G) return; const f = document.createElement('div'); f.className = 'wg-flash ' + (ok ? 'ok' : 'bad'); f.textContent = t; G.el.appendChild(f); setTimeout(() => f.remove(), 1800); }
  function exitAsk() { if (!G) return; G.paused = true; const g = G;
    const ov = modal({ id: 'wgExit', cls: 'mt-modal', title: L('要离开工作台吗？', 'Leave the workbench?'), body: `<p class="small">${L(`已完成 ${g.done} / ${g.n} 单，正确 ${g.correct} 单。`, `${g.done} / ${g.n} done, ${g.correct} correct.`)}</p><ul class="tiny muted"><li>${L('提前结算：按已正确的订单发工资和经验（不含满分奖励）。', 'Settle now: paid for correct orders (no perfect bonus).')}</li><li>${L('保存进度并退出：暂停计时，下次从这里继续；不发工资。', 'Save & exit: timer pauses; continue later; no pay yet.')}</li></ul>`,
      foot: `<div class="mt-exit"><button class="btn" id="geGo">${L('继续工作', 'Keep working')}</button><button class="btn ghost" id="geSettle">${L('提前结算', 'Settle now')}</button><button class="btn ghost" id="geSave">${L('保存进度并退出', 'Save & exit')}</button></div>`, onClose: () => { if (G === g) g.paused = false; } });
    ov.querySelector('#geGo').addEventListener('click', () => ov._close());
    ov.querySelector('#geSettle').addEventListener('click', () => { ov._close(); settle(g.k, g.sid); });
    ov.querySelector('#geSave').addEventListener('click', () => { const snap = g.api.snap(); srv('workSave', [App.me, g.k, g.sid, snap, rid()]).then(() => { ov._close(); closeGame(); toast(L('进度已保存，下次可以继续', 'Saved — continue any time'), 'ok'); App.render(); }).catch(e => toast(I.errMsg(e), 'err')); }); }
  function closeGame(silent) { if (!G) return; clearInterval(G.tm); try { G.mod.unmount && G.mod.unmount(); } catch (e) { /* 忽略 */ } G.el.remove(); document.body.classList.remove('wg-open'); G = null; }
  function settle(k, sid) { srv('workSettle', [App.me, k, sid, rid()]).then(r => { closeGame(); App.render();
      modal({ id: 'wgRes', cls: 'mt-modal', title: L('本轮工作结算', 'Round summary'), body: `<div class="x-ok"><div class="x-ok-ic"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27 L23 34 L38 18"/></svg></div><b class="x-big">${RM(r.cents)}</b><div class="tiny muted">${L('已存入克拉金钱包', 'Added to your Carat Gold')}</div></div>
        <div class="x-rows"><div><span>${L('完成 / 正确 / 错误', 'Done / correct / wrong')}</span><b>${r.done} / ${r.correct} / ${r.done - r.correct}</b></div><div><span>${L('基础工资', 'Base pay')}</span><b>${RM(r.base)}</b></div><div><span>${L('连续正确奖励', 'Streak bonus')}</span><b>${RM(r.bonus)}</b></div><div><span>${L('整轮满分奖励', 'Perfect bonus')}</span><b>${RM(r.perfect)}</b></div><div><span>${L('职业等级倍率', 'Level multiplier')}</span><b>×${r.mult.toFixed(1)}</b></div><div><span>${L('最终工资', 'Final pay')}</span><b class="amt-pos">${RM(r.cents)}</b></div><div><span>${L('获得经验', 'EXP')}</span><b>+${r.exp}</b></div><div><span>${L('职业等级', 'Level')}</span><b>Lv.${r.lv}${r.lvUp ? ' ⬆' : ''}${r.rewardCents ? ' · ' + L('升级奖励 ', 'reward ') + RM(r.rewardCents) : ''}</b></div></div>`,
        foot: `<button class="btn block" data-a="closeModal">${L('好的', 'OK')}</button>` }); }).catch(e => toast(I.errMsg(e), 'err')); }
  window.addEventListener('hashchange', () => { if (G) { const g = G; const snap = g.api.snap(); srv('workSave', [App.me, g.k, g.sid, snap, rid()]).catch(() => {}); closeGame(); } }); // 切换页面：自动保存进度

  /* ---------- 工作记录 ---------- */
  P.workrec = {
    tab: 'money', title: () => L('工作记录', 'Work records'),
    render() {
      const f = ui.wrec = ui.wrec || { job: '', mode: '', from: '', to: '' }; const v = C.workView(App.me); const st = v.stats || { total: 0, job: {}, day: {} };
      const now = Date.now(), day = C.mytYmd(now), mon = C.mytMonth(now); const sumDays = pred => Object.keys(st.day).filter(pred).reduce((a, k) => a + st.day[k], 0);
      const week = sumDays(k => Date.parse(k + 'T00:00:00+08:00') > now - 7 * 86400000), month = sumDays(k => k.slice(0, 7) === mon);
      const recs = (S().workRecs || []).filter(r => r.uid === App.me && (!f.job || r.job === f.job) && (!f.mode || r.mode === f.mode) && (!f.from || C.mytYmd(r.at) >= f.from) && (!f.to || C.mytYmd(r.at) <= f.to)).slice().reverse();
      return `<div class="page wr-page">${back(L('工作记录', 'Work records'))}
        <section class="wr-stats">${[[L('今日', 'Today'), st.day[day] || 0], [L('本周', '7 days'), week], [L('本月', 'Month'), month], [L('累计', 'All time'), st.total]].map(([t, c]) => `<div><span>${t}</span><b>${RM(c)}</b></div>`).join('')}
          <div class="wr-cap"><span>${L('今日挂机工资', 'Idle pay today')} ${RM(v.cap.used + v.cap.pending)} / ${RM(v.cap.cap)}</span><i class="mt-bar"><em style="width:${Math.min(100, Math.round((v.cap.used + v.cap.pending) / Math.max(1, v.cap.cap) * 100))}%"></em></i></div></section>
        <section class="wr-jobs">${C.WORK_JOBS.map(([k]) => `<div><img src="${JOB_IMG(k)}" alt=""><span>${esc(jobName(k))}</span><b>${RM(st.job[k] || 0)}</b></div>`).join('')}</section>
        <section class="x-filter"><select class="input sm" data-change="wrJob"><option value="">${L('全部职业', 'All jobs')}</option>${C.WORK_JOBS.map(([k]) => `<option value="${k}" ${f.job === k ? 'selected' : ''}>${esc(jobName(k))}</option>`).join('')}</select>
          <select class="input sm" data-change="wrMode"><option value="">${L('全部方式', 'All modes')}</option><option value="play" ${f.mode === 'play' ? 'selected' : ''}>${L('亲自工作', 'Hands-on')}</option><option value="idle" ${f.mode === 'idle' ? 'selected' : ''}>${L('挂机', 'Idle')}</option></select>
          <label>${L('从', 'From')} <input type="date" class="input sm" value="${f.from}" data-change="wrFrom"></label><label>${L('到', 'To')} <input type="date" class="input sm" value="${f.to}" data-change="wrTo"></label></section>
        <section class="dl-list">${recs.map(wrRow).join('') || `<div class="empty small">${L('暂无工作记录', 'No work yet')}</div>`}</section>
        ${window.CaratCloud && window.CaratCloud.live ? `<button class="chip mt8" data-a="wrOlder">${icon('clock')} ${L('查看更早的记录', 'Older records')} ›</button>` : ''}</div>`;
    }
  };
  function wrRow(r) { const play = r.mode === 'play';
    return `<div class="dl-row wr-row"><div class="row between"><span class="row" style="gap:8px"><img class="wr-ic" src="${JOB_IMG(r.job)}" alt=""><b>${esc(jobName(r.job))}</b><span class="tag">${play ? L('亲自工作', 'Hands-on') + ' · ' + DIFF()[r.d] : L('挂机', 'Idle') + ' ' + r.h + L('小时', 'h')}</span></span><b class="amt-pos">+${RM(r.cents)}</b></div>
      <div class="tiny">${fullTime(r.start)} → ${fullTime(r.end)} · ${fmtDur(r.end - r.start)}${play ? ` · ${L('订单', 'orders')} ${r.orders}（${L('对', 'ok')} ${r.correct} / ${L('错', 'wrong')} ${r.wrong}）${r.early ? ' · ' + L('提前结算', 'settled early') : ''}` : (r.early ? ' · ' + L('提前结束', 'stopped early') : '')}</div>
      <div class="tiny">${play ? `${L('基础', 'Base')} ${RM(r.baseCents)} + ${L('表现', 'bonus')} ${RM(r.bonusCents + r.perfectCents)}` : `${RM(r.rateCents)}/${L('小时', 'h')}`} · ×${(+r.mult).toFixed(1)} · +${r.exp} EXP${r.rewardCents ? ' · ' + L('升级奖励 ', 'level reward ') + RM(r.rewardCents) : ''} · ${L('已领取', 'Paid')} ${fullTime(r.paidAt)}</div>
      <div class="tiny muted mono">${esc(r.id)}</div></div>`; }
  act.wrJob = el => { ui.wrec.job = el.value; App.render(); }; act.wrMode = el => { ui.wrec.mode = el.value; App.render(); };
  act.wrFrom = el => { ui.wrec.from = el.value; App.render(); }; act.wrTo = el => { ui.wrec.to = el.value; App.render(); };
  act.wrOlder = async () => { const CL = window.CaratCloud; if (!CL || !CL.live) return; let all = [], next = null;
    const ov = modal({ id: 'wrOld', cls: 'wide', title: L('更早的工作记录', 'Older work records'), body: `<div id="woBody" class="dl-list"><div class="empty small">${L('载入中…', 'Loading…')}</div></div><div class="center mt8"><button class="btn sm ghost" id="woMore" hidden>${L('再看更早', 'Load more')}</button></div>` });
    const load = async () => { try { const r = await CL.arch('work', next); all = all.concat(r.list); next = r.next; ov.querySelector('#woBody').innerHTML = all.map(wrRow).join('') || `<div class="empty small">${L('没有更早的记录', 'No older records')}</div>`; ov.querySelector('#woMore').hidden = !r.more; } catch (e) { toast(I.errMsg(e), 'err'); } };
    ov.querySelector('#woMore').addEventListener('click', load); load(); };
})();
