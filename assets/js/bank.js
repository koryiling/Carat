/* 金钱诱惑 · 克拉银行（2026-12-02）：首页 / 活期 / 定期 / 小金库 / 银行流水
   余额、利息、到期都在服务器（store.js 银行规则 + api 每天结算）；这里只负责画面与操作。金额全部整数 sen。 */
(function () {
  'use strict';
  const C = window.CaratStore, App = window.App;
  const { esc, back, L, toast, modal, go } = Object.assign({}, App, { go: App.go });
  const ui = App.ui, act = App.actions, P = App.pages; const D = 'assets/money/bank/';
  const RM = c => 'RM' + ((c || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = micro => (micro / 10000).toFixed(micro % 1000 ? 2 : 1) + '%';
  const dt = t => t ? new Date(t).toLocaleString(window.CaratI18n && window.CaratI18n.lang === 'en' ? 'en-GB' : 'zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }) : '—';
  const dOnly = t => t ? new Date(t).toLocaleDateString('zh-CN', { timeZone: 'Asia/Kuala_Lumpur' }) : '—';
  function srv(fn, args) { const CL = window.CaratCloud; if (CL && CL.live) return CL.remote(fn, ...args); try { return Promise.resolve(C[fn](...args)); } catch (e) { return Promise.reject(e); } }
  const rid = () => 'bk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const err = e => toast(window.CaratI18n ? window.CaratI18n.errMsg(e) : (e.code || e.message), 'err');
  const view = () => { const CL = window.CaratCloud; if (!(CL && CL.live) && C.bankDue && C.bankDue()) { try { C.bankSettle(); } catch (e) { /* 示范模式补结算 */ } } return C.bankView(App.me); };
  const parseAmt = v => { v = String(v || '').replace(/[^0-9.]/g, ''); if (!v) return 0; if (!/^\d+(\.\d{0,2})?$/.test(v)) return NaN; return Math.round(parseFloat(v) * 100); };
  const T = (zh, en) => L(zh, en);
  function coinFly(toEl) { const el = document.createElement('img'); el.src = D + 'coins2.webp'; el.className = 'bk-fly'; document.body.appendChild(el); const r = toEl ? toEl.getBoundingClientRect() : { left: innerWidth / 2, top: 80, width: 0, height: 0 };
    requestAnimationFrame(() => { el.style.transform = `translate(${r.left + r.width / 2 - innerWidth / 2}px, ${r.top + r.height / 2 - innerHeight / 2}px) scale(.4)`; el.style.opacity = '0'; }); setTimeout(() => el.remove(), 800); }
  const head = (title, sub) => `<header class="bk-head"><button class="bk-ic" data-a="back" aria-label="back">‹</button><div class="bk-title"><img src="${D}banner_green.webp" alt=""><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="bk-ic" data-a="bankRules" aria-label="rules">?</button></header>`;
  const closed = () => `<div class="page bk-page">${head(T('克拉银行', 'Carat Bank'), 'Carat Bank')}<div class="empty">${T('克拉银行暂时关闭中', 'Carat Bank is closed for now')}</div></div>`;
  /* ---------- 首页 ---------- */
  function homeHTML(inline) { const v = view(); if (!v.on) return closed();
    const tile = (to, img, name, en, line1, line2) => `<button class="bk-tile" data-a="go" data-to="bank/${to}"><img src="${D}${img}.webp" alt=""><b>${T(name, en)}</b><span>${line1}</span>${line2 ? `<small>${line2}</small>` : ''}<i>›</i></button>`;
    return `${inline ? '' : '<div class="page bk-page">' + head(T('克拉银行', 'Carat Bank'), 'Carat Bank')}
      <section class="bk-hall"><img class="bk-bg" src="${D}bg.webp" alt=""><img class="bk-counter" src="${D}counter.webp" alt=""><img class="bk-bun" src="${D}bun_wave.webp" alt=""><img class="bk-bag" src="${D}bag.webp" alt=""><img class="bk-coins" src="${D}coins.webp" alt="">
        <div class="bk-total"><span>${T('银行总资产', 'Total in bank')}</span><b id="bkTotal">${RM(v.total)}</b></div></section>
      <section class="bk-sum"><div><img src="${D}bag.webp" alt=""><span>${T('钱包可用克拉金', 'Wallet (RM)')}</span><b>${RM(v.wallet)}</b></div><div><img src="${D}coins2.webp" alt=""><span>${T('累计获得利息', 'Interest earned')}</span><b>${RM(v.interest)}</b></div><div><img src="${D}calendar.webp" alt=""><span>${T('预计每日利息', 'Est. daily interest')}</span><b>+${RM(v.estDaily)}</b></div></section>
      <section class="bk-tiles">${tile('demand', 'bank_in', '活期存款', 'Demand Deposit', RM(v.demand.bal), T('每日利率 ', 'Daily ') + pct(v.cfg.demandMicro))}
        ${tile('fixed', 'hourglass', '定期存款', 'Fixed Deposit', RM(v.fixedTotal), T(`持有 ${v.fixed.length} 笔`, `${v.fixed.length} held`) + (v.nextFixed ? ' · ' + T('最近到期 ', 'next ') + dOnly(v.nextFixed) : ''))}
        ${tile('vault', 'chest', '小金库', 'Savings Vault', RM(v.vaultTotal), T(`${v.vaults.length} / 5 个`, `${v.vaults.length} / 5`))}
        ${tile('log', 'scroll', '银行流水', 'Bank Transactions', T('查看全部记录', 'All records'), '')}</section>
      <p class="bk-note"><img src="${D}hourglass.webp" alt="">${T('每日马来西亚时间 00:00 自动结算利息。', 'Interest is settled daily at 00:00 Malaysia time.')}</p>${inline ? '' : '</div>'}`; }
  App.bankHome = () => homeHTML(true);
  /* ---------- 活期 ---------- */
  function demandHTML(v) { const st = ui.bkDem = ui.bkDem || { mode: 'in', amt: '' }; const isIn = st.mode === 'in';
    const demandInt = v.log.filter(e => e.type === 'interest' && e.kind === 'demand').reduce((a, e) => a + e.amt, 0);
    return `<div class="bk-split"><aside class="bk-side"><img class="bk-char" src="${D}bun_coin.webp" alt=""></aside><section class="bk-card">
      <div class="bk-rows"><div><span>${T('钱包可用克拉金', 'Wallet')}</span><b>${RM(v.wallet)}</b></div><div class="hi"><span>${T('活期存款余额', 'Demand balance')}</span><b id="bkBal">${RM(v.demand.bal)}</b></div>
        <div><span>${T('每日利率', 'Daily rate')}</span><b>${pct(v.cfg.demandMicro)}</b></div><div><span>${T('累计活期利息', 'Demand interest')}</span><b>${RM(demandInt)}</b></div><div><span>${T('预计每日利息', 'Est. daily')}</span><b>+${RM(Math.floor(v.demand.bal * v.cfg.demandMicro / 1e6))}</b></div></div>
      <div class="bk-seg"><button class="${isIn ? 'on' : ''}" data-a="bkMode" data-k="in">↓ ${T('存入', 'Deposit')}</button><button class="${!isIn ? 'on' : ''}" data-a="bkMode" data-k="out">↑ ${T('取出', 'Withdraw')}</button></div>
      ${amtBox('bkAmt', st.amt, isIn ? T('存入金额（克拉金 RM）', 'Deposit amount (RM)') : T('取出金额（克拉金 RM）', 'Withdraw amount (RM)'), [1000, 5000, 10000, 50000])}
      <div class="bk-acts"><button class="btn ghost" data-a="bkAll">${isIn ? T('全部存入', 'Deposit all') : T('全部取出', 'Withdraw all')}</button><button class="btn go" data-a="bkGoDem">${isIn ? T('确认存入', 'Confirm deposit') : T('确认取出', 'Confirm withdraw')}</button></div>
      <p class="tiny muted">${T(`最低单笔存入 ${RM(v.cfg.minDeposit)}，取出不限最低金额，不收手续费。当天存入的钱隔天开始计息。`, `Minimum deposit ${RM(v.cfg.minDeposit)}; no fees. New deposits start earning the next day.`)}</p></section></div>`; }
  const amtBox = (id, val, label, quick) => `<label class="bk-lab">${label}</label><div class="bk-amt"><span>RM</span><input id="${id}" inputmode="decimal" placeholder="0.00" value="${esc(val || '')}" data-input="bkAmtIn" data-k="${id}"><i>✎</i></div>
    <div class="bk-quick">${quick.map(q => `<button data-a="bkQuick" data-k="${id}" data-v="${q}">+${q / 100}</button>`).join('')}</div>`;
  act.bkAmtIn = el => { if (el.dataset.k === 'bkAmt') (ui.bkDem = ui.bkDem || {}).amt = el.value; else if (el.dataset.k === 'bkFxAmt') (ui.bkFx = ui.bkFx || {}).amt = el.value; };
  act.bkQuick = el => { const i = document.getElementById(el.dataset.k); if (!i) return; const cur = parseAmt(i.value) || 0; i.value = ((cur + +el.dataset.v) / 100).toFixed(2); act.bkAmtIn(i); };
  act.bkMode = el => { ui.bkDem = { mode: el.dataset.k, amt: '' }; App.render(); };
  async function doDem(amt) { const isIn = (ui.bkDem || {}).mode !== 'out'; try { await srv(isIn ? 'bankDeposit' : 'bankWithdraw', [App.me, amt, rid()]); ui.bkDem.amt = ''; toast(isIn ? T(`已存入 ${RM(amt)}`, `Deposited ${RM(amt)}`) : T(`已取出 ${RM(amt)} 到钱包`, `Withdrew ${RM(amt)}`), 'ok'); App.render(); coinFly(document.getElementById(isIn ? 'bkBal' : 'bkTotal')); } catch (e) { err(e); } }
  act.bkGoDem = async el => { if (el.disabled) return; const amt = parseAmt((document.getElementById('bkAmt') || {}).value); if (!amt || isNaN(amt)) return toast(T('请输入有效金额（最多两位小数）', 'Enter a valid amount (2 decimals max)'), 'err'); el.disabled = true; await doDem(amt); el.disabled = false; };
  act.bkAll = () => { const v = view(); const isIn = (ui.bkDem || {}).mode !== 'out'; const amt = isIn ? v.wallet : v.demand.bal; if (!amt) return toast(isIn ? T('钱包没有克拉金', 'Wallet is empty') : T('活期没有余额', 'Nothing to withdraw'), 'err');
    const ov = modal({ id: 'bkAllM', cls: 'bk-modal', title: isIn ? T('全部存入', 'Deposit all') : T('全部取出', 'Withdraw all'), body: `<p class="bk-big">${RM(amt)}</p><p class="small muted">${isIn ? T('钱包里的克拉金全部存入活期。', 'Move your whole wallet into the demand account.') : T('活期余额全部取回钱包。', 'Move the whole demand balance to your wallet.')}</p>`, foot: `<button class="btn go block" id="bkAllGo">${T('确认', 'Confirm')}</button>` });
    ov.querySelector('#bkAllGo').addEventListener('click', async e => { e.target.disabled = true; ov._close(); await doDem(amt); }); };
  /* ---------- 定期 ---------- */
  function fixedHTML(v) { const st = ui.bkFx = ui.bkFx || { term: 7, amt: '' }; const held = t => v.fixed.find(f => f.term === t); const cur = held(st.term);
    const terms = C.BANK_TERMS.map(t => `<button class="bk-term ${st.term === t ? 'on' : ''} ${held(t) ? 'held' : ''}" data-a="bkTerm" data-k="${t}"><b>${T(t + ' 天', t + ' days')}</b><span>${T('每日 ', 'Daily ')}${pct(v.cfg.fixedMicro[t])}</span>${held(t) ? `<em>${T('持有中', 'Held')}</em>` : ''}</button>`).join('');
    const now = Date.now();
    const card = f => { const endAt = ymdStart(f.endDay), total = f.term; const done = f.days.length; const left = Math.max(0, endAt - now); return `<div class="bk-fx"><div class="bk-fx-h"><img src="${D}hourglass.webp" alt=""><b>${T(f.term + ' 天定期', f.term + '-day fixed')}</b><span class="tag">${T('每日 ', 'Daily ')}${pct(f.micro)}</span></div>
      <div class="bk-rows two"><div><span>${T('原始本金', 'Principal')}</span><b>${RM(f.principal)}</b></div><div class="hi"><span>${T('当前余额', 'Balance')}</span><b>${RM(f.bal)}</b></div><div><span>${T('已获得利息', 'Interest')}</span><b>+${RM(f.int)}</b></div><div><span>${T('存入日期', 'Opened')}</span><b>${dOnly(f.openAt)}</b></div><div><span>${T('到期日期', 'Matures')}</span><b>${dt(endAt)}</b></div><div><span>${T('剩余时间', 'Time left')}</span><b>${left ? T(Math.ceil(left / 86400000) + ' 天', Math.ceil(left / 86400000) + ' d') : T('今天到期', 'Today')}</b></div></div>
      <div class="bk-prog"><i style="width:${Math.min(100, Math.round(done / total * 100))}%"></i><span>${T(`已计息 ${done} / ${total} 天`, `${done} / ${total} days`)}</span></div>
      <button class="btn ghost block" data-a="bkEarly" data-id="${f.id}">${T('提前取出', 'Early withdrawal')}</button></div>`; };
    return `<div class="bk-split"><aside class="bk-side"><img class="bk-char" src="${D}bun_clip.webp" alt=""></aside><section class="bk-card">
      <div class="bk-rows"><div><span>${T('钱包可用克拉金', 'Wallet')}</span><b>${RM(v.wallet)}</b></div><div class="hi"><span>${T('定期总额', 'Fixed total')}</span><b>${RM(v.fixedTotal)}</b></div><div><span>${T('持有笔数', 'Held')}</span><b>${v.fixed.length} / 4</b></div></div>
      <div class="bk-terms">${terms}</div>
      ${cur ? card(cur) : `${amtBox('bkFxAmt', st.amt, T(`存入金额（${st.term} 天，每日 ${pct(v.cfg.fixedMicro[st.term])}）`, `Amount (${st.term} days, ${pct(v.cfg.fixedMicro[st.term])}/day)`), [10000, 50000, 100000, 500000])}
        <button class="btn go block" data-a="bkFxGo">${T('确认存入', 'Confirm')}</button>`}
      <p class="tiny muted">${T('每种期限限一笔、最多 4 笔。利率是「每日利率」。存入当天就开始计息（当天算第 1 天，每天马来西亚时间 00:00 结算），整整 N 天后自动转入活期，不自动续存。不能追加本金；可以整笔提前取出（按活期利率重算）。', 'One per term, up to 4. Rates are per day. Interest starts on the deposit day (day 1, settled at 00:00 Malaysia time); after N days it moves to demand automatically. No top-ups; early withdrawal is recalculated at the demand rate.')}</p></section></div>`; }
  const ymdStart = ymd => { const [y, m, d] = ymd.split('-').map(Number); return Date.UTC(y, m - 1, d) - 8 * 3600000; };
  act.bkTerm = el => { ui.bkFx = { term: +el.dataset.k, amt: '' }; App.render(); };
  act.bkFxGo = () => { const v = view(); const st = ui.bkFx; const amt = parseAmt((document.getElementById('bkFxAmt') || {}).value); if (!amt || isNaN(amt)) return toast(T('请输入有效金额（最多两位小数）', 'Enter a valid amount'), 'err');
    const micro = v.cfg.fixedMicro[st.term]; let bal = amt, frac = 0; for (let i = 0; i < st.term; i++) { const t = bal * micro + frac; bal += Math.floor(t / 1e6); frac = t % 1e6; }
    const today = C.mytYmd(Date.now()); const [y, m, d] = today.split('-').map(Number); const endAt = Date.UTC(y, m - 1, d + st.term + 1) - 8 * 3600000;
    const ov = modal({ id: 'bkFxM', cls: 'bk-modal', title: T(`确认 ${st.term} 天定期存款`, `Confirm ${st.term}-day fixed deposit`), body: `<div class="bk-rows"><div><span>${T('存款本金', 'Principal')}</span><b>${RM(amt)}</b></div><div><span>${T('每日利率', 'Daily rate')}</span><b>${pct(micro)}</b></div><div><span>${T('存款期限', 'Term')}</span><b>${T(st.term + ' 天', st.term + ' days')}</b></div>
      <div><span>${T('存入时间', 'Opened')}</span><b>${dt(Date.now())}</b></div><div><span>${T('预计到期', 'Matures')}</span><b>${dt(endAt)}</b></div><div><span>${T('预计总利息', 'Est. interest')}</span><b>+${RM(bal - amt)}</b></div><div class="hi"><span>${T('预计到期金额', 'Est. at maturity')}</span><b>${RM(bal)}</b></div></div>
      <p class="tiny muted">${T('提前取出：整笔取出，已计息的天数改按活期利率重算，不收手续费。到期自动转入活期。', 'Early withdrawal: whole amount, recalculated at the demand rate, no fee. At maturity it moves to demand.')}</p>`, foot: `<button class="btn go block" id="bkFxOk">${T('确认存入', 'Confirm')}</button>` });
    ov.querySelector('#bkFxOk').addEventListener('click', async e => { e.target.disabled = true; try { await srv('bankFixedOpen', [App.me, st.term, amt, rid()]); ov._close(); ui.bkFx.amt = ''; toast(T('定期存款已建立', 'Fixed deposit opened'), 'ok'); App.render(); coinFly(); } catch (x) { e.target.disabled = false; err(x); } }); };
  act.bkEarly = el => { const v = view(); const f = v.fixed.find(x => x.id === el.dataset.id); if (!f) return; const q = C.fixedEarlyQuote(f, v.cfg.demandMicro);
    const ov = modal({ id: 'bkEaM', cls: 'bk-modal', title: T('提前取出', 'Early withdrawal'), body: `<div class="bk-rows"><div><span>${T('原始本金', 'Principal')}</span><b>${RM(q.principal)}</b></div><div><span>${T('当前定期累计利息', 'Fixed interest so far')}</span><b>+${RM(q.fixedInt)}</b></div><div><span>${T(`按活期利率重算（${q.days} 天）`, `Recalculated at demand rate (${q.days} d)`)}</span><b>+${RM(q.demandInt)}</b></div>
      <div><span>${T('利息调整差额', 'Adjustment')}</span><b class="neg">${q.adj < 0 ? '−' : '+'}${RM(Math.abs(q.adj))}</b></div><div class="hi"><span>${T('最终可取出金额（退回钱包）', 'You receive (to wallet)')}</span><b>${RM(q.payout)}</b></div></div><p class="tiny muted">${T('不收手续费。取出后这笔定期关闭，名额释放。', 'No fee. This deposit closes and frees its slot.')}</p>`, foot: `<button class="btn danger block" id="bkEaOk">${T('确认提前取出', 'Withdraw early')}</button>` });
    ov.querySelector('#bkEaOk').addEventListener('click', async e => { e.target.disabled = true; try { const r = await srv('bankFixedEarly', [App.me, f.id, rid()]); ov._close(); toast(T(`已取出 ${RM(r.payout != null ? r.payout : q.payout)} 到钱包`, 'Withdrawn to wallet'), 'ok'); App.render(); } catch (x) { e.target.disabled = false; err(x); } }); };
  /* ---------- 小金库 ---------- */
  const VART = ['chest', 'safe', 'bag', 'coins', 'badge'];
  function vaultHTML(v) { const vint = v.vaults.reduce((a, x) => a + x.int, 0);
    const card = (x, i) => `<div class="bk-vault"><img src="${D}${VART[i % VART.length]}.webp" alt=""><div class="bk-vn"><b>${esc(x.name)}</b><button class="bk-mini" data-a="bkVMenu" data-id="${x.id}">⋯</button></div>
      <div class="bk-rows two"><div class="hi"><span>${T('余额', 'Balance')}</span><b>${RM(x.bal)}</b></div><div><span>${T('累计利息', 'Interest')}</span><b>+${RM(x.int)}</b></div><div><span>${T('预计每日', 'Est. daily')}</span><b>+${RM(Math.floor(x.bal * v.cfg.demandMicro / 1e6))}</b></div></div>
      <div class="bk-acts"><button class="btn sm" data-a="bkVMove" data-id="${x.id}" data-k="in">↓ ${T('存入', 'Deposit')}</button><button class="btn sm ghost" data-a="bkVMove" data-id="${x.id}" data-k="out">↑ ${T('取出', 'Withdraw')}</button></div></div>`;
    const empty = Array.from({ length: Math.max(0, 5 - v.vaults.length - 1) }, () => '<div class="bk-vault lock"><span>🔒</span></div>').join('');
    return `<section class="bk-card wide"><div class="bk-rows"><div><span>${T('已创建', 'Created')}</span><b>${v.vaults.length} / 5</b></div><div class="hi"><span>${T('小金库总余额', 'Vault total')}</span><b>${RM(v.vaultTotal)}</b></div><div><span>${T('累计小金库利息', 'Vault interest')}</span><b>+${RM(vint)}</b></div></div>
      <div class="bk-vaults">${v.vaults.map(card).join('')}${v.vaults.length < 5 ? `<button class="bk-vault add" data-a="bkVNew"><b>＋</b><span>${T('新增小金库', 'New vault')}</span></button>` : ''}${empty}</div>
      <p class="tiny muted">${T(`与活期相同利率：每日 ${pct(v.cfg.demandMicro)}；可以自定义名称；空的小金库可以删除（记录永久保留）。存入最低 ${RM(v.cfg.minDeposit)}。`, `Same rate as demand (${pct(v.cfg.demandMicro)}/day). Rename any time; empty vaults can be deleted (history is kept). Min deposit ${RM(v.cfg.minDeposit)}.`)}</p></section>`; }
  act.bkVNew = () => { const pre = [T('生日基金', 'Birthday fund'), T('礼物基金', 'Gift fund'), T('旅行基金', 'Travel fund'), T('未来基金', 'Future fund'), T('我的秘密金库', 'My secret vault')];
    const ov = modal({ id: 'bkVN', cls: 'bk-modal', title: T('新增小金库', 'New vault'), body: `<input class="input" id="bkVName" maxlength="16" placeholder="${T('小金库名称', 'Vault name')}"><div class="bk-quick mt8">${pre.map(p => `<button type="button" data-pre="${esc(p)}">${esc(p)}</button>`).join('')}</div>`, foot: `<button class="btn go block" id="bkVOk">${T('创建', 'Create')}</button>` });
    ov.querySelectorAll('[data-pre]').forEach(b => b.addEventListener('click', () => { ov.querySelector('#bkVName').value = b.dataset.pre; }));
    ov.querySelector('#bkVOk').addEventListener('click', async e => { const n = ov.querySelector('#bkVName').value.trim(); if (!n) return toast(T('请输入名称', 'Enter a name'), 'err'); e.target.disabled = true; try { await srv('bankVaultOpen', [App.me, n, rid()]); ov._close(); toast(T('小金库已创建', 'Vault created'), 'ok'); App.render(); } catch (x) { e.target.disabled = false; err(x); } }); };
  act.bkVMove = el => { const v = view(); const x = v.vaults.find(q => q.id === el.dataset.id); if (!x) return; const isIn = el.dataset.k === 'in';
    const ov = modal({ id: 'bkVM', cls: 'bk-modal', title: (isIn ? T('存入 · ', 'Deposit · ') : T('取出 · ', 'Withdraw · ')) + esc(x.name), body: `<div class="bk-rows"><div><span>${T('钱包', 'Wallet')}</span><b>${RM(v.wallet)}</b></div><div class="hi"><span>${T('小金库余额', 'Vault balance')}</span><b>${RM(x.bal)}</b></div></div>${amtBox('bkVAmt', '', isIn ? T('存入金额', 'Amount') : T('取出金额', 'Amount'), [1000, 5000, 10000, 50000])}<button class="btn ghost block mt8" id="bkVAll">${isIn ? T('全部存入', 'All') : T('全部取出', 'All')}</button>`, foot: `<button class="btn go block" id="bkVGo">${T('确认', 'Confirm')}</button>` });
    ov.querySelectorAll('[data-a="bkQuick"]').forEach(b => b.addEventListener('click', ev => { ev.stopPropagation(); act.bkQuick(b); }));
    ov.querySelector('#bkVAll').addEventListener('click', () => { ov.querySelector('#bkVAmt').value = ((isIn ? v.wallet : x.bal) / 100).toFixed(2); });
    ov.querySelector('#bkVGo').addEventListener('click', async e => { const amt = parseAmt(ov.querySelector('#bkVAmt').value); if (!amt || isNaN(amt)) return toast(T('请输入有效金额', 'Enter a valid amount'), 'err'); e.target.disabled = true; try { await srv(isIn ? 'bankVaultIn' : 'bankVaultOut', [App.me, x.id, amt, rid()]); ov._close(); toast(isIn ? T(`已存入 ${RM(amt)}`, 'Deposited') : T(`已取出 ${RM(amt)} 到钱包`, 'Withdrawn'), 'ok'); App.render(); coinFly(); } catch (q) { e.target.disabled = false; err(q); } }); };
  act.bkVMenu = el => { const v = view(); const x = v.vaults.find(q => q.id === el.dataset.id); if (!x) return;
    const ov = modal({ id: 'bkVMenuM', cls: 'bk-modal', title: T('管理小金库', 'Manage vault'), body: `<label class="bk-lab">${T('名称', 'Name')}</label><input class="input" id="bkVRen" maxlength="16" value="${esc(x.name)}"><button class="btn block mt8" id="bkVRenGo">${T('保存名称', 'Save name')}</button>
      <button class="btn danger block mt12" id="bkVDel" ${x.bal ? 'disabled' : ''}>${T('删除小金库', 'Delete vault')}</button>${x.bal ? `<p class="tiny muted">${T('有余额的小金库要先把钱取出才能删除。', 'Withdraw the balance before deleting.')}</p>` : `<p class="tiny muted">${T('删除后历史记录仍然永久保留。', 'History is kept after deleting.')}</p>`}` });
    ov.querySelector('#bkVRenGo').addEventListener('click', async e => { e.target.disabled = true; try { await srv('bankVaultRename', [App.me, x.id, ov.querySelector('#bkVRen').value, rid()]); ov._close(); App.render(); } catch (q) { e.target.disabled = false; err(q); } });
    ov.querySelector('#bkVDel').addEventListener('click', async e => { e.target.disabled = true; try { await srv('bankVaultClose', [App.me, x.id, rid()]); ov._close(); toast(T('小金库已删除', 'Vault deleted'), 'ok'); App.render(); } catch (q) { e.target.disabled = false; err(q); } }); };
  /* ---------- 银行流水 ---------- */
  const TYPE = { deposit: ['存入', 'Deposit', 'bank_in', 1], withdraw: ['取出', 'Withdraw', 'bank_out', -1], interest: ['利息收益', 'Interest', 'coins2', 1], fixed_open: ['定期存款', 'Fixed deposit', 'hourglass', 1], fixed_mature: ['定期到期', 'Fixed matured', 'calendar', 0], fixed_adjust: ['定期利息调整', 'Fixed adjustment', 'clipboard', 1], fixed_early: ['定期提前取出', 'Early withdrawal', 'hourglass', -1],
    vault_in: ['小金库存入', 'Vault deposit', 'chest', 1], vault_out: ['小金库取出', 'Vault withdraw', 'chest', -1], vault_open: ['新增小金库', 'New vault', 'chest', 0], vault_rename: ['小金库改名', 'Vault renamed', 'chest', 0], vault_close: ['删除小金库', 'Vault deleted', 'chest', 0] };
  const CATS = [['all', '全部', 'All'], ['in', '存入', 'Deposits'], ['out', '取出', 'Withdrawals'], ['int', '利息', 'Interest'], ['fixed', '定期', 'Fixed'], ['vault', '小金库', 'Vault']];
  const inCat = (e, c) => c === 'all' || (c === 'in' && ['deposit', 'vault_in', 'fixed_open'].includes(e.type)) || (c === 'out' && ['withdraw', 'vault_out', 'fixed_early'].includes(e.type)) || (c === 'int' && ['interest', 'fixed_adjust'].includes(e.type)) || (c === 'fixed' && /^fixed/.test(e.type)) || (c === 'fixed' && e.kind === 'fixed' && e.type === 'interest') || (c === 'vault' && /^vault/.test(e.type)) || (c === 'vault' && e.kind === 'vault' && e.type === 'interest');
  const acctName = e => e.kind === 'demand' || e.acct === 'demand' ? T('活期存款', 'Demand') : e.kind === 'fixed' ? T(`${parseInt(e.name) || ''} 天定期`, `${parseInt(e.name) || ''}-day fixed`) : e.kind === 'vault' ? T('小金库 · ', 'Vault · ') + esc(e.name || '') : '—';
  const placeName = p => ({ wallet: T('克拉金钱包', 'Wallet'), demand: T('活期存款', 'Demand'), fixed: T('定期存款', 'Fixed'), vault: T('小金库', 'Vault') })[p] || '—';
  function logRow(e, i) { const t = TYPE[e.type] || [e.type, e.type, 'scroll', 0]; const sign = e.type === 'fixed_adjust' ? (e.amt < 0 ? -1 : 1) : t[3]; const amt = Math.abs(e.amt || 0);
    return `<button class="bk-log" data-a="bkLogOne" data-i="${i}"><img src="${D}${t[2]}.webp" alt=""><div><b>${T(t[0], t[1])}</b><small>${acctName(e)}${e.type === 'interest' ? ' (' + pct(e.micro) + ')' : ''}</small></div><span class="tiny muted">${dt(e.at)}</span><b class="amt ${sign > 0 ? 'up' : sign < 0 ? 'down' : ''}">${sign > 0 ? '+ ' : sign < 0 ? '− ' : ''}${amt ? RM(amt) : '—'}</b></button>`; }
  function logHTML(v) { const st = ui.bkLog = ui.bkLog || { cat: 'all', from: '', to: '', older: [] }; const fromT = st.from ? ymdStart(st.from) : 0, toT = st.to ? ymdStart(st.to) + 86400000 : Infinity;
    const all = v.log.concat(st.older || []).filter((e, i, a) => a.findIndex(x => x.id === e.id) === i).sort((a, b) => b.at - a.at); ui.bkLogList = all.filter(e => inCat(e, st.cat) && e.at >= fromT && e.at < toT);
    return `<section class="bk-card wide"><div class="bk-cats">${CATS.map(c => `<button class="${st.cat === c[0] ? 'on' : ''}" data-a="bkCat" data-k="${c[0]}">${T(c[1], c[2])}</button>`).join('')}</div>
      <div class="bk-dates"><img src="${D}calendar.webp" alt=""><input type="date" value="${st.from}" data-input="bkDate" data-k="from"><span>—</span><input type="date" value="${st.to}" data-input="bkDate" data-k="to"></div>
      <div class="bk-logs">${ui.bkLogList.map(logRow).join('') || `<div class="empty small muted">${T('没有记录', 'No records')}</div>`}</div>
      ${window.CaratCloud && window.CaratCloud.live ? `<button class="btn ghost block mt8" data-a="bkOlder">${T('载入更早的记录', 'Load older records')}</button>` : ''}</section>`; }
  act.bkCat = el => { ui.bkLog.cat = el.dataset.k; App.render(); };
  act.bkDate = el => { ui.bkLog[el.dataset.k] = el.value; App.render(); };
  act.bkOlder = async el => { const CL = window.CaratCloud; el.disabled = true; try { const st = ui.bkLog; const before = (st.older && st.older.length) ? st.older[st.older.length - 1].at : (view().log[0] || {}).at || Date.now(); const r = await CL.arch('bank', before); st.older = (st.older || []).concat(r.list); if (!r.list.length) toast(T('没有更早的记录', 'No older records'), 'ok'); App.render(); } catch (e) { el.disabled = false; err(e); } };
  act.bkLogOne = el => { const e = (ui.bkLogList || [])[+el.dataset.i]; if (!e) return; const t = TYPE[e.type] || [e.type, e.type];
    const row = (a, b) => b == null || b === '' ? '' : `<div><span>${a}</span><b>${b}</b></div>`;
    modal({ id: 'bkLogM', cls: 'bk-modal', title: T(t[0], t[1]), body: `<div class="bk-rows">${row(T('交易编号', 'Transaction ID'), `<span class="mono">${esc(e.id)}</span>`)}${row(T('金额', 'Amount'), RM(Math.abs(e.amt || 0)))}${row(T('资金来源', 'From'), e.from ? placeName(e.from) : '')}${row(T('资金去向', 'To'), e.to ? placeName(e.to) : '')}${row(T('对应账户', 'Account'), acctName(e))}
      ${row(T('交易时间', 'Time'), dt(e.at))}${row(T('交易前余额', 'Balance before'), e.before != null ? RM(e.before) : '')}${row(T('交易后余额', 'Balance after'), e.after != null ? RM(e.after) : '')}${e.type === 'interest' ? row(T('计息日期', 'Interest day'), e.day) + row(T('计息本金', 'Interest base'), RM(e.base)) + row(T('利率', 'Rate'), pct(e.micro)) : ''}
      ${e.type === 'fixed_adjust' ? row(T('原定期利息', 'Fixed interest'), RM(e.fixedInt)) + row(T('按活期重算', 'At demand rate'), RM(e.demandInt)) : ''}${e.type === 'fixed_early' ? row(T('原始本金', 'Principal'), RM(e.principal)) + row(T('利息调整', 'Adjustment'), RM(e.adj)) : ''}${row(T('状态', 'Status'), T('已完成', 'Done'))}</div>` }); };
  /* ---------- 规则 ---------- */
  act.bankRules = () => { const v = view(); modal({ id: 'bkRules', cls: 'bk-modal', title: T('克拉银行规则', 'Bank rules'), body: `<ul class="bk-rules">
    <li>${T('只能存克拉金（RM），币币不能存。银行里的钱要先取回钱包才能使用。', 'Only Carat Gold (RM). Bank money must go back to your wallet before you can spend it.')}</li>
    <li>${T(`存取不收手续费，最低单笔存入 ${RM(v.cfg.minDeposit)}。`, `No fees. Minimum deposit ${RM(v.cfg.minDeposit)}.`)}</li>
    <li>${T(`活期和小金库每日利率 ${pct(v.cfg.demandMicro)}；定期 7 / 15 / 30 / 90 天每日 ${C.BANK_TERMS.map(t => pct(v.cfg.fixedMicro[t])).join(' / ')}。`, `Demand and vaults ${pct(v.cfg.demandMicro)}/day; fixed 7/15/30/90 days ${C.BANK_TERMS.map(t => pct(v.cfg.fixedMicro[t])).join(' / ')} per day.`)}</li>
    <li>${T('每天马来西亚时间 00:00 自动结算前一天的利息，自动存入账户（复利），不用上线领取。当天新存入的钱隔天开始计息；当天取出会降低当天的计息余额。', 'Interest for the previous day is settled at 00:00 Malaysia time and compounds automatically. New deposits earn from the next day; withdrawals lower that day\'s interest base.')}</li>
    <li>${T('不足 RM0.01 的利息尾数会保留，累积满 RM0.01 再入账。', 'Fractions below RM0.01 are kept and paid once they add up to RM0.01.')}</li>
    <li>${T('定期每种期限限一笔、最多 4 笔，不能追加；到期自动转入活期，不自动续存；可以整笔提前取出（按活期利率重算，退回钱包）。', 'Fixed: one per term, up to 4, no top-ups; moves to demand at maturity; early withdrawal recalculated at the demand rate and returned to your wallet.')}</li>
    <li>${T('最多 5 个小金库，可以自定义名称；空的可以删除。所有银行记录永久保存。', 'Up to 5 vaults with your own names; empty ones can be deleted. All records are kept permanently.')}</li></ul>` }); };
  /* ---------- 页面 ---------- */
  P.bank = { tab: 'money', title: () => T('克拉银行', 'Carat Bank'), render() { if (!C.workOpenFor(App.me)) return `<div class="page">${back(T('克拉银行', 'Carat Bank'))}<div class="empty">${T('即将开放', 'Coming soon')}</div></div>`;
    const sub = App.parse().arg || ''; const v = view(); if (!v.on && sub) return closed();
    const names = { demand: ['活期存款', 'Demand Deposit'], fixed: ['定期存款', 'Fixed Deposit'], vault: ['小金库', 'Savings Vault'], log: ['银行流水', 'Bank Transactions'] };
    if (!names[sub]) return homeHTML(false);
    const body = sub === 'demand' ? demandHTML(v) : sub === 'fixed' ? fixedHTML(v) : sub === 'vault' ? vaultHTML(v) : logHTML(v);
    return `<div class="page bk-page bk-p-${sub}">${head(T(...names[sub]), names[sub][1])}${body}</div>`; } };
})();
