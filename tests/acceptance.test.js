/* 运行：node tests/acceptance.test.js  —— 验证 PDF §04 / §06 的核心业务规则 */
global.CARAT_DEMO = true;
require('../assets/js/store.js');
const C = globalThis.CaratStore;
let pass = 0, failN = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { failN++; console.log('  ✘ ' + name, info !== undefined ? JSON.stringify(info) : ''); } };
const throws = (fn, code) => { try { fn(); return false; } catch (e) { return e.code === code || e.message; } };

C.reset();
const uid = C.register({ username: 'qa_user', password: '123456', nickname: 'QA' });
const peer = C.register({ username: 'qa_peer', password: '123456', nickname: 'Peer' });
const u = () => C.S.users[uid];
// 直送礼物已按 Admin 指令 5.1 清理；测试改用 Super Admin 在后台新建并上架的测试礼物
const SUPER = C.findUser('adminyue').id;
const mkGift = (zh, price) => { const id = C.saveGift(SUPER, { zh, price, art: 'img:assets/gifts/sweet/fx_heart.png' }); C.setGiftListed(SUPER, id, true); return id; };
const G500 = mkGift('测试礼物500', 500), G800 = mkGift('测试礼物800', 800), G50000 = mkGift('测试礼物50000', 50000), G1200 = mkGift('测试礼物1200', 1200);

console.log('§04 双钱包');
ok('新用户 RM500.00 / 0 币币', u().rmCents === 50000 && u().coins === 0, [u().rmCents, u().coins]);
C.rechargePack(uid, 'FP30', 'r1');
ok('RM30 配套后 RM473 / 9500', u().rmCents === 47300 && u().coins === 9500, [u().rmCents, u().coins]);
ok('背包获得首充礼物', (C.S.backpack[uid] || {}).g_fp_ketu === 1);
ok('同一配套不可重复', throws(() => C.rechargePack(uid, 'FP30', 'r2'), 'PACK_USED') === true);
const dup = C.rechargePack(uid, 'FP30', 'r1');
ok('同一请求 ID 幂等（不重复扣款）', dup.duplicate === true && u().rmCents === 47300);
C.withdraw(uid, 600, 'w1');
ok('提现 600 币币后 RM474 / 8900（汇率 600 = RM1）', u().rmCents === 47400 && u().coins === 8900, [u().rmCents, u().coins]);
ok('提现非 600 倍数被拒（舍入规则待确认）', throws(() => C.withdraw(uid, 750, 'w2'), 'WITHDRAW_STEP') === true);
const peerBefore = C.S.users[peer].coins, platBefore = C.S.platform.coins;
// 1000 币币礼物：wand 300 ×… 用 g_heart 500 ×2
C.sendGift(uid, peer, G500, 2, null, 'g1');
ok('送 1000：发送者 −1000', u().coins === 7900, u().coins);
ok('送 1000：接收者 +700', C.S.users[peer].coins - peerBefore === 700);
ok('送 1000：平台 +300', C.S.platform.coins - platBefore === 300);
ok('等级只计送礼：giftSpent = 1000', u().giftSpent === 1000);
ok('余额不足拒绝且不产生负数', throws(() => C.sendGift(uid, peer, G50000, 1, null, 'g2'), 'INSUFFICIENT_COINS') === true && u().coins === 7900);
ok('RM 余额不足拒绝', throws(() => C.recharge(uid, 99999999, null, 'r9'), 'INSUFFICIENT_RM') === true);
C.recharge(uid, 1000, null, 'r3');
ok('自定义充值 RM10 = 3000 币币', u().coins === 10900 && u().rmCents === 46400);
const sums = C.S.ledger.filter(e => e.userId === uid);
ok('账单每笔有唯一 ID', new Set(sums.map(e => e.id)).size === sums.length);

console.log('§04 兑换码');
const S = C.S;
S.redeemCodes.push({ code: 'QA2', coins: 100, maxClaims: 2, perUserOnce: true, expiresAt: null, active: true, exclusive: [], claims: [] }); C.save();
const third = C.register({ username: 'qa_third', password: '123456' });
C.redeem(uid, 'QA2', 'c1'); C.redeem(peer, 'qa2', 'c2');
ok('每账号每码一次', throws(() => C.redeem(uid, 'QA2', 'c3'), 'CODE_CLAIMED') === true);
ok('领取人数不超上限', throws(() => C.redeem(third, 'QA2', 'c4'), 'CODE_SOLD_OUT') === true && C.S.redeemCodes.find(c => c.code === 'QA2').claims.length === 2);

console.log('§03 商城计时');
const FRAME = C.saveMallItem(SUPER, { zh: '测试头像框', cat: 'frame', prices: { d7: 800 }, img: 'assets/gifts/sweet/fx_ring.png', listed: true });
C.buyMall(uid, FRAME, 'd7', 'm1');
const inst = () => C.S.inventory[uid][0];
ok('未装备不计时', C.remainingOf(inst()) === 7 * C.DAY);
C.equip(uid, inst().instId);
C.setTimeOffset(2 * C.DAY);
ok('装备 2 天后剩余 5 天', Math.abs(C.remainingOf(inst()) - 5 * C.DAY) < 5000);
C.unequip(uid, inst().instId);
C.setTimeOffset(4 * C.DAY);
ok('卸下后暂停计时', Math.abs(C.remainingOf(inst()) - 5 * C.DAY) < 5000);
C.equip(uid, inst().instId); C.setTimeOffset(10 * C.DAY); C.sweepExpired(uid); C.save();
ok('到期自动失效', C.isExpired(inst()) && !inst().equipped);
C.setTimeOffset(0);

console.log('§04 冲正');
const giftTx = C.S.ledger.find(e => e.userId === uid && e.cat === 'gift_send').txId;
const before = [u().coins, C.S.users[peer].coins];
C.reverse('admin', giftTx, 'QA test', 'rv1');
ok('冲正恢复双方余额', u().coins === before[0] + 1000 && C.S.users[peer].coins === before[1] - 700);
ok('账单只追加（原分录仍在）', C.S.ledger.some(e => e.txId === giftTx));
ok('不可重复冲正', throws(() => C.reverse('admin', giftTx, 'x', 'rv2'), 'ALREADY_REVERSED') === true);

console.log('§05 公会');
const aina = C.findUser('aina').id, han = C.findUser('han').id;
const app = C.S.guildJoinApps.find(a => a.uid === han && a.status === 'pending');
C.reviewGuildJoin(aina, app.id, true);
ok('公会审核加入', C.guildOf(han) && C.guildOf(han).id === 'G1');
ok('每人仅一个公会', throws(() => C.applyGuildJoin(han, 'G2', ''), 'ALREADY_IN_GUILD') === true);
C.requestGuildExit(han, 'bye');
const ex = C.S.guildExits.find(x => x.uid === han && x.status === 'pending');
C.reviewGuildExit(aina, ex.id, 'defer');
C.setTimeOffset(3 * C.DAY + 1000); C.processAutoExits();
ok('暂缓 3 天后自动批准（待确认）', !C.guildOf(han));
C.setTimeOffset(0);

console.log('送礼：送自己 / 一次送多人');
{
  const a = C.register({ username: 'qa_multi', password: '123456' }), b1 = peer, b2 = third;
  C.recharge(a, 1000, null, 'm_r1'); // 3000 币币
  const ua = () => C.S.users[a].coins, plat0 = C.S.platform.coins;
  C.sendGift(a, a, G500, 2, null, 'm_self');
  ok('可以送给自己：扣 1000、自己入账 700，净 −300', ua() === 2700, ua());
  ok('送给自己：平台 +300', C.S.platform.coins - plat0 === 300);
  ok('送给自己计入财富等级（已确认）', C.S.users[a].giftSpent === 1000);
  ok('VIP 只算自己充值的币币（收礼不算）', C.vipSpend(a) === 3000);
  const p1 = C.S.users[b1].coins, p2 = C.S.users[b2].coins, plat1 = C.S.platform.coins;
  const r = C.sendGift(a, [b1, b2], G500, 1, null, 'm_multi');
  ok('一次送 2 人：送礼者 −1000', ua() === 1700, ua());
  ok('一次送 2 人：每人 +350', C.S.users[b1].coins - p1 === 350 && C.S.users[b2].coins - p2 === 350);
  ok('一次送 2 人：平台 +300', C.S.platform.coins - plat1 === 300);
  ok('多人送礼共用一个交易号', C.S.ledger.filter(e => e.txId === r.txId && e.cat === 'gift_send').length === 2);
  const before = [ua(), C.S.users[b1].coins, C.S.users[b2].coins];
  ok('余额不足以送全部人时整体拒绝', throws(() => C.sendGift(a, [b1, b2, a], G1200, 1, null, 'm_fail'), 'INSUFFICIENT_COINS') === true);
  ok('拒绝后任何人余额都不变（原子）', ua() === before[0] && C.S.users[b1].coins === before[1] && C.S.users[b2].coins === before[2]);
}

console.log('盲盒「甜趣日常」');
{
  const a = C.register({ username: 'qa_box', password: '123456' }), b = peer;
  C.recharge(a, 2000, null, 'bx_r'); // 6000 币币
  const setPick = pct => C.setRng(() => pct / 100); // 累计概率位置：0~30 小兔赖着你、30~50 草莓糖 … 99~100 甜蜜童话
  const snap = () => [C.S.users[a].coins, C.S.users[b].coins, C.S.platform.coins, C.S.users[a].giftSpent];
  let s0 = snap(); setPick(10); const r1 = C.sendGift(a, b, 'g_box_sweet', 1, null, 'bx1'); let s1 = snap();
  ok('开出「小兔赖着你」(0)：送礼者 −100、收礼方 +0、平台 +100', r1.draws[0].prize === 'g_sw_cuddle' && s1[0] - s0[0] === -100 && s1[1] - s0[1] === 0 && s1[2] - s0[2] === 100);
  ok('「小兔赖着你」挂在收礼人头像 60 秒', C.S.pendants[b] && C.S.pendants[b].until - C.now() > 55000);
  ok('盲盒按盒价 100 计入财富等级', s1[3] - s0[3] === 100);
  s0 = snap(); setPick(97); const r2 = C.sendGift(a, b, 'g_box_sweet', 1, null, 'bx2'); s1 = snap();
  ok('开出「兔兔爱你」(520)：收礼方 +364、平台 −264（平台承担）', r2.draws[0].prize === 'g_sw_love' && s1[1] - s0[1] === 364 && s1[2] - s0[2] === -264);
  const bc0 = C.S.broadcasts.length; setPick(99.5); const r3 = C.sendGift(a, b, 'g_box_sweet', 1, null, 'bx3');
  ok('开出「甜蜜童话」(1314) 触发全站飘屏', r3.draws[0].prize === 'g_sw_carriage' && C.S.broadcasts.length === bc0 + 1);
  ok('收礼历史记录开出的礼物与价值', C.S.ledger.some(e => e.txId === r3.txId && e.cat === 'gift_recv' && e.meta.giftId === 'g_sw_carriage' && e.meta.value === 1314 && e.meta.box === 'g_box_sweet'));
  C.setRng(); const r4 = C.sendGift(a, [a, b], 'g_box_sweet', 3, null, 'bx4');
  ok('一次送 2 人 × 3 盒 = 独立开 6 次', r4.draws.length === 6);
  ok('开盒礼物不能直接送', throws(() => C.sendGift(a, b, 'g_sw_carriage', 1, null, 'bx5'), 'BOX_ONLY') === true);
  const cnt = {}; for (let i = 0; i < 100000; i++) { const p = C.drawBox('sweet').id; cnt[p] = (cnt[p] || 0) + 1; }
  const exp = { g_sw_cuddle: 30, g_sw_strawberry: 20, g_sw_milktea: 15, g_sw_pudding: 12, g_sw_popper: 10, g_sw_rich: 8, g_sw_love: 4, g_sw_carriage: 1 };
  ok('10 万次开盒概率与设定一致（误差 < 0.6%）', Object.keys(exp).every(k => Math.abs(cnt[k] / 1000 - exp[k]) < 0.6), Object.fromEntries(Object.entries(cnt).map(([k, v]) => [k, v / 1000])));
}

console.log('榜单与送礼记录');
{
  const a = C.register({ username: 'qa_rank', password: '123456' }), b = C.register({ username: 'qa_rank2', password: '123456' });
  C.recharge(a, 3000, null, 'rk_r'); // 9000 币币
  C.sendGift(a, b, G800, 2, 'R3', 'rk1');        // 1600
  C.sendGift(a, a, G500, 1, 'R3', 'rk2');        // 500 送自己
  const w = C.rankings('wealth', 'hour', 'R3'), ch = C.rankings('charm', 'hour', 'R3');
  ok('财富榜（本小时·本房间）= 实际送出 2100', (w.find(x => x.uid === a) || {}).value === 2100);
  ok('魅力榜（本小时·本房间）= 收到礼物价值', (ch.find(x => x.uid === b) || {}).value === 1600 && (ch.find(x => x.uid === a) || {}).value === 500);
  ok('榜单从高到低排序', w.every((x, i) => i === 0 || w[i - 1].value >= x.value));
  ok('上小时榜不含本小时数据', !C.rankings('wealth', 'lasthour', 'R3').some(x => x.uid === a));
  ok('全站周榜包含本房间数据', C.rankings('wealth', 'week').some(x => x.uid === a && x.value >= 2100));
  ok('其他房间不计入本房间榜', !C.rankings('wealth', 'hour', 'R1').some(x => x.uid === a));
  const log = C.roomGiftLog('R3', 100);
  ok('房间送礼记录最新在前、最多 100 条', log.length <= 100 && log[0].meta.giftId === G500 && log[1].meta.giftId === G800);
}

console.log('Admin 修改指令（本轮）');
{
  const S2 = new Proxy({}, { get: (_, k) => C.S[k] }); const get = n => C.findUser(n).id;
  const kyo = get('kyo'), han = get('han'), aina = get('aina'), zz = get('zhuzhu');
  ok('adminyue 为 Super Admin，旧共用后台账号已停用', C.isSuper(SUPER) && C.findUser('adminyue').username === 'adminyue' && (S2.admins || []).length === 0);
  // 01 钱包
  const c0 = S2.users[han].coins, r0 = S2.users[han].rmCents;
  C.walletOp(SUPER, han, 'coin', 'add', 1000, '', 'w_a1'); C.walletOp(SUPER, han, 'rm', 'add', 500, '', 'w_a2');
  C.walletOp(SUPER, han, 'coin', 'deduct', 300, '', 'w_a3'); C.walletOp(SUPER, han, 'rm', 'deduct', 100, '', 'w_a4');
  ok('01 增加 / 扣除币币与克拉金', S2.users[han].coins === c0 + 700 && S2.users[han].rmCents === r0 + 400);
  ok('01 手动发放计入正式充值流水', S2.ledger.filter(e => e.userId === han && e.cat === 'recharge' && e.meta.manual).length === 2);
  const op = S2.walletOps[0];
  ok('01 操作记录含管理员 / 对象 / 钱包 / 类型 / 金额 / 前后余额', op.admin === SUPER && op.userId === han && op.wallet === 'rm' && op.op === 'deduct' && op.amount === 100 && op.after === op.before - 100);
  ok('01 不可扣成负数', throws(() => C.walletOp(SUPER, han, 'coin', 'deduct', 99999999, '', 'w_a5'), 'INSUFFICIENT_COINS') === true);
  C.saveAdmin(SUPER, kyo, ['recharge']);
  C.walletOp(kyo, han, 'coin', 'recharge', 600, '', 'w_r1');
  ok('08.5 代充管理员可以代充', S2.walletOps[0].admin === kyo && S2.walletOps[0].op === 'recharge');
  ok('08.5 代充管理员默认不能扣除 / 任意增加', throws(() => C.walletOp(kyo, han, 'coin', 'deduct', 1, '', 'w_r2'), 'NO_PERMISSION') === true && throws(() => C.walletOp(kyo, han, 'coin', 'add', 1, '', 'w_r3'), 'NO_PERMISSION') === true && throws(() => C.walletOp(kyo, han, 'rm', 'add', 1, '', 'w_r4'), 'NO_PERMISSION') === true);
  // 02 内容审核
  const mHao = S2.moments.find(m => m.author === get('haoran') && m.status === 'ok');
  C.takedownMoment(SUPER, mHao.id);
  ok('02 下架无需原因、自动通知发布者、举报转为已处理', S2.moments.find(m => m.id === mHao.id).status === 'removed' && (S2.notifications[mHao.author] || [])[0].type === 'takedown' && S2.reports.every(r => r.targetId !== mHao.id || r.status === 'resolved'));
  const mFree = S2.moments.find(m => m.status === 'ok' && !S2.reports.some(r => r.targetId === m.id));
  C.takedownMoment(SUPER, mFree.id);
  ok('02 无举报也可主动下架并留记录', S2.moments.find(m => m.id === mFree.id).status === 'removed' && S2.modLogs[0].proactive === true && S2.modLogs[0].admin === SUPER);
  C.report(han, 'user', zz, 'spam', ''); const rp = S2.reports[S2.reports.length - 1]; C.dismissReport(SUPER, rp.id);
  { const x = S2.reports.find(q => q.id === rp.id); ok('02 驳回举报无需原因并记录处理人 / 时间 / 结果', x.status === 'dismissed' && x.handledBy === SUPER && x.handledAt && x.result === 'dismissed'); }
  // 03 房间
  C.applyRoom(han, '测试厅A', ''); const ap1 = S2.roomApps[S2.roomApps.length - 1];
  const newRid = C.reviewRoomApp(SUPER, ap1.id, true);
  ok('03 批准开厅无需原因并通知申请人', S2.roomApps.find(x => x.id === ap1.id).status === 'approved' && S2.rooms.some(r => r.id === newRid) && (S2.notifications[han] || [])[0].type === 'system');
  C.applyRoom(han, '测试厅B', ''); const ap2 = S2.roomApps[S2.roomApps.length - 1];
  ok('03 拒绝开厅必须填写原因', throws(() => C.reviewRoomApp(SUPER, ap2.id, false, ''), 'REASON_REQUIRED') === true);
  C.reviewRoomApp(SUPER, ap2.id, false, '名称重复');
  ok('03 拒绝通知包含原因', JSON.stringify((S2.notifications[han] || [])[0].text).includes('名称重复'));
  ok('03 关厅必须填写原因', throws(() => C.setRoomStatus(SUPER, newRid, false, ''), 'REASON_REQUIRED') === true);
  C.setRoomStatus(SUPER, newRid, false, '测试关厅');
  ok('03 关厅后通知房间负责人', S2.rooms.find(r => r.id === newRid).status === 'closed' && JSON.stringify((S2.notifications[han] || [])[0].text).includes('测试关厅'));
  ok('03/04 平台关公会旗下房间也必须写原因', throws(() => C.setRoomStatus(SUPER, 'R1', false, ''), 'REASON_REQUIRED') === true);
  C.report(han, 'room', 'R1', 'spam', ''); const rpRoom = S2.reports[S2.reports.length - 1]; C.setRoomStatus(SUPER, 'R1', false, '违规内容');
  ok('03/04 平台可以关违规的公会房间；同房间的举报自动结案并通知举报人', S2.rooms.find(r => r.id === 'R1').status === 'closed' && S2.reports.find(x => x.id === rpRoom.id).result === 'room_closed' && JSON.stringify((S2.notifications[han] || [])[0].text).includes('关闭'));
  C.setRoomStatus(SUPER, 'R1', true); ok('03/04 平台可以重新开放', S2.rooms.find(r => r.id === 'R1').status === 'open');
  C.report(han, 'user', zz, 'spam', '再举报'); const rp2 = S2.reports[S2.reports.length - 1]; C.resolveReport(SUPER, rp2.id, '已警告');
  ok('02 举报可以「标记已处理」：结案并通知举报人', S2.reports.find(x => x.id === rp2.id).status === 'resolved' && S2.reports.find(x => x.id === rp2.id).result === 'handled' && JSON.stringify((S2.notifications[han] || [])[0].text).includes('已处理'));
  ok('03/04 Super Admin 不能任免公会房间管理员', throws(() => C.adminSetRoomAdmin(SUPER, 'R1', han, true), 'GUILD_ROOM') === true);
  C.adminSetRoomAdmin(SUPER, newRid, zz, true);
  ok('03 Super Admin 可任免官方房间管理员', S2.rooms.find(r => r.id === newRid).admins.includes(zz));
  // 04 公会隔离
  const jHan = (C.applyGuildJoin(zz === zz ? get('tingting') : zz, 'G1', ''), S2.guildJoinApps[S2.guildJoinApps.length - 1]);
  ok('04 Super Admin 不能审批公会入会', throws(() => C.reviewGuildJoin(SUPER, jHan.id, true), 'NO_PERMISSION') === true);
  C.saveAdmin(SUPER, aina, ['guild_leader']);
  ok('04 公会长角色自动限定在所属公会', C.adminAcct(aina).scope.guildId === 'G1');
  C.adminSetRoomAdmin(aina, 'R1', han, true);
  ok('04 公会长可任免本公会房间管理员', S2.rooms.find(r => r.id === 'R1').admins.includes(han));
  ok('04 公会长关自己公会的房间也要写原因', throws(() => C.setRoomStatus(aina, 'R1', false, ''), 'REASON_REQUIRED') === true);
  C.setRoomStatus(aina, 'R1', false, '装修中'); ok('04 公会长可以关闭本公会房间，房主收到「公会关闭」通知', S2.rooms.find(r => r.id === 'R1').status === 'closed');
  C.setRoomStatus(aina, 'R1', true); ok('04 公会长可以重新开放本公会房间', S2.rooms.find(r => r.id === 'R1').status === 'open');
  ok('04 一般玩家不能关别人的房间', throws(() => C.setRoomStatus(han, 'R1', false, 'x')) !== false);
  ok('04 公会长不能管理其他公会房间', throws(() => C.adminSetRoomAdmin(aina, 'R3', han, true), 'GUILD_ROOM') === true);
  C.reviewGuildJoin(aina, jHan.id, true);
  ok('04 公会长可审批本公会入会', S2.guildJoinApps.find(x => x.id === jHan.id).status === 'approved');
  ok('04 解散公会必须填写原因', throws(() => C.dissolveGuild(SUPER, 'G2', ''), 'REASON_REQUIRED') === true);
  ok('04 公会长无权解散公会', throws(() => C.dissolveGuild(aina, 'G1', 'x'), 'NO_PERMISSION') === true);
  C.dissolveGuild(SUPER, 'G2', '测试解散');
  const g2 = S2.guilds.find(g => g.id === 'G2');
  ok('04 解散保留原因 / 操作人 / 时间，成员与房间记录不删除', g2.status === 'dissolved' && g2.dissolveReason === '测试解散' && g2.dissolvedBy === SUPER && g2.members.length > 0 && S2.rooms.some(r => r.guildId === 'G2'));
  // 05 礼物与商城
  ok('05 直送礼物与商城商品已清理（停用保留历史）', S2.gifts.filter(g => !g.box && !g.boxOnly && !g.series && !String(g.name.zh).startsWith('测试')).every(g => g.retired && !g.listed) && S2.mall.filter(m => !m.deco && !m.name.zh.startsWith('测试')).every(m => m.retired));
  ok('05 已清理礼物不能直送', throws(() => C.sendGift(aina, kyo, 'g_castle', 1, null, 'gx1'), 'GIFT_UNAVAILABLE') === true);
  ok('05 历史送礼账单仍完整可读', S2.ledger.some(e => e.cat === 'gift_send' && e.meta.giftId === 'g_castle') && !!S2.gifts.find(g => g.id === 'g_castle'));
  C.setRng(() => .05); const bx = C.sendGift(aina, kyo, 'g_box_sweet', 1, 'R1', 'gx2'); C.setRng();
  ok('05 清理后盲盒仍正常运行', bx.draws.length === 1 && bx.draws[0].prize === 'g_sw_cuddle');
  ok('05 盲盒及盲盒礼物不可在后台修改', throws(() => C.saveGift(SUPER, { id: 'g_box_sweet', zh: 'x', price: 1 }), 'BOX_LOCKED') === true);
  // 06 兑换码
  const code = C.createCode(SUPER, { code: 'MULTI1', maxClaims: 2, days: 0, rewards: [{ type: 'coin', amount: 1000 }, { type: 'rm', amount: 1000 }, { type: 'gift', itemId: G500, amount: 1 }, { type: 'frame', itemId: FRAME, days: 7 }, { type: 'badge', itemId: 'b_vip' }] });
  ok('06 原因选填、有效期 0 为永久', !!code && S2.redeemCodes.find(c => c.code === 'MULTI1').expiresAt === null);
  ok('06 未完成模块（VIP / 房间背景）不能作为奖励', throws(() => C.createCode(SUPER, { code: 'VIPX', maxClaims: 1, rewards: [{ type: 'vip', amount: 1 }] }), 'REWARD_UNAVAILABLE') === true);
  const t1 = C.register({ username: 'qa_code1', password: '123456' }), t2 = C.register({ username: 'qa_code2', password: '123456' }), t3 = C.register({ username: 'qa_code3', password: '123456' });
  const before1 = [S2.users[t1].coins, S2.users[t1].rmCents];
  C.redeem(t1, 'multi1', 'cd1');
  ok('06 多奖励同时到账（币币 / 克拉金 / 礼物背包 / 头像框 / 徽章）', S2.users[t1].coins === before1[0] + 1000 && S2.users[t1].rmCents === before1[1] + 1000 && (S2.backpack[t1] || {})[G500] === 1 && (S2.inventory[t1] || []).some(i => i.itemId === FRAME) && (S2.userBadges[t1] || []).some(b => b.id === 'b_vip'));
  ok('06 兑换礼物不计入收礼流水', !S2.ledger.some(e => e.userId === t1 && e.cat === 'gift_recv'));
  ok('06 每账号每码限领一次', throws(() => C.redeem(t1, 'MULTI1', 'cd2'), 'CODE_CLAIMED') === true);
  C.redeem(t2, 'MULTI1', 'cd3');
  ok('06 不超出领取人数上限', throws(() => C.redeem(t3, 'MULTI1', 'cd4'), 'CODE_SOLD_OUT') === true && S2.redeemCodes.find(c => c.code === 'MULTI1').claims.length === 2);
  ok('06 领取名单记录奖励', S2.redeemCodes.find(c => c.code === 'MULTI1').claims[0].rewards.length === 5);
  ok('06 预算预览 = 每人奖励 × 上限', C.codeBudget([{ type: 'coin', amount: 1000 }, { type: 'rm', amount: 1000 }], 100)['coin'] === 100000 && C.codeBudget([{ type: 'rm', amount: 1000 }], 100)['rm'] === 100000);
  C.setCodeActive(SUPER, 'CARAT2026', false);
  ok('06 可提前停用兑换码', throws(() => C.redeem(t3, 'CARAT2026', 'cd5'), 'CODE_DISABLED') === true);
  // 07 聊天记录保留
  const dm = S2.dms.find(d => d.users.includes(aina) && d.users.includes(kyo)); const n0 = dm.msgs.length;
  C.deleteConvs(aina, [dm.id]);
  ok('07 玩家删除聊天后后台记录仍保留', dm.msgs.length === n0 && C.convMeta(aina, dm.id).deletedBefore > 0);
  // 08 角色与权限
  C.saveAdmin(SUPER, zz, ['custom'], ['report.view', 'admin.manage', 'privacy.view', 'chat.audit']);
  ok('08 自定义权限生效，Super Admin 专属权限无法分配', C.hasPerm(zz, 'report.view') && !C.hasPerm(zz, 'admin.manage') && !C.hasPerm(zz, 'privacy.view') && !C.hasPerm(zz, 'chat.audit'));
  C.saveAdmin(SUPER, zz, ['content', 'cs']);
  ok('08 一个账号可拥有多个角色', C.hasPerm(zz, 'moment.takedown') && C.hasPerm(zz, 'user.pwreset'));
  ok('08 普通管理员不能任命管理员', throws(() => C.saveAdmin(zz, han, ['content']), 'NO_PERMISSION') === true);
  C.setAdminStatus(SUPER, zz, 'suspended');
  ok('08 暂停后权限立即失效', !C.hasPerm(zz, 'moment.takedown'));
  C.setAdminStatus(SUPER, zz, 'active'); ok('08 恢复后权限恢复', C.hasPerm(zz, 'moment.takedown'));
  C.setAdminStatus(SUPER, zz, 'revoked');
  ok('08 撤销管理员身份不影响玩家账号', !C.adminAcct(zz) && !!S2.users[zz] && S2.users[zz].status === 'active');
  ok('08 不能移除最后一位 Super Admin', throws(() => C.saveAdmin(SUPER, SUPER, ['content']), 'LAST_SUPER') === true);
  ok('08 普通玩家不能登录后台', throws(() => C.adminLogin('han', '123456'), 'NOT_ADMIN') === true);
  ok('08 adminyue 可登录后台', C.adminLogin('adminyue', '1234') === SUPER);
  ok('08 敏感操作均写入操作日志', ['add_coin', 'deduct_rm', 'recharge_coin', 'takedown', 'reject_room', 'close_room', 'dissolve_guild', 'create_code', 'add_admin', 'suspend_admin', 'revoke_admin'].every(a => S2.audit.some(x => x.action === a)));
  // 13 账单完整性
  ok('13 账单只追加：每笔分录 ID 唯一', new Set(S2.ledger.map(e => e.id)).size === S2.ledger.length);
}

console.log('表情包');
C.roomSticker('R1', uid, 'cara_happy');
ok('公屏可发送克拉表情包', C.S.roomMsgs.R1.slice(-1)[0].sticker === 'cara_happy');
ok('无效表情包被拒绝', throws(() => C.sendDm(uid, peer, '', 'cara_nope'), 'NOT_FOUND') === true);
C.sendDm(uid, peer, '', 'cara_love');
ok('私聊可发送表情包', C.S.dms.find(d => d.users.includes(uid) && d.users.includes(peer)).msgs.slice(-1)[0].sticker === 'cara_love');


console.log('\n[V3 玩家端：41 款礼物 / 首充 / 财富等级 / 背包开盒 / 飘屏]');
{
  const direct = C.S.gifts.filter(g => g.series === 'direct');
  ok('41 款直送礼物（17 静态 + 24 动态）', direct.length === 41 && direct.filter(g => g.kind === 'static').length === 17 && direct.filter(g => g.kind === 'dynamic').length === 24);
  ok('动态礼物从 5,200 开始，时长按配置', direct.filter(g => g.anim).every(g => g.price >= 5200) && C.S.gifts.find(g => g.id === 'g_d41').anim.dur === 15 && C.S.gifts.find(g => g.id === 'g_d41').price === 1000000);
  ok('盲盒及奖池保持不变', C.S.gifts.find(g => g.id === 'g_box_sweet').price === 100 && C.S.config.blindBoxes.sweet.prizes.length === 8);
  ok('首充三款礼物：克兔迎新 / 心动初遇 / 一见倾心', ['FP30:g_fp_ketu:500', 'FP50:g_fp_carao:1000', 'FP100:g_fp_cara:2500'].every(x => { const [p, g, v] = x.split(':'); return C.S.config.firstPacks.find(q => q.id === p).giftId === g && C.S.gifts.find(q => q.id === g).price === +v; }));
  ok('首充数值 9000+500 / 15000+1000 / 30000+2500', C.S.config.firstPacks.map(p => p.coins + '+' + p.bonus).join() === '9000+500,15000+1000,30000+2500');
  ok('首充礼物不在直送列表', C.S.gifts.filter(g => g.packOnly).every(g => g.listed === false));
  const T2 = C.WEALTH_TABLE;
  ok('财富等级节点正确', T2[0] === 0 && T2[1] === 1000 && T2[5] === 10000 && T2[35] === 1600000 && T2[36] === 1780000 && T2[39] === 2320000 && T2[40] === 2500000 && T2[100] === 300000000);
  ok('Lv.2–4 线性', T2[2] === 3250 && T2[3] === 5500 && T2[4] === 7750);
  ok('Lv.0–100 严格递增且为整数', T2.length === 101 && T2.every((v, i) => Number.isInteger(v) && (i === 0 || v > T2[i - 1])));
  ok('一次跨多级', C.levelOf(50000).level === 10 && C.levelOf(49999).level === 9 && C.levelOf(0).level === 0 && C.levelOf(999).level === 0);
  ok('满级不显示下一级', C.levelOf(400000000).level === 100 && C.levelOf(400000000).next === null);
  ok('徽章色系每 20 级', C.levelOf(1000).tier === 1 && C.levelOf(T2[20]).tier === 1 && C.levelOf(T2[21]).tier === 2 && C.levelOf(T2[81]).tier === 5 && C.levelOf(0).tier === 0);
  const a = C.register({ username: 'vthreea', password: '123456', nickname: 'V3A' }), b = C.register({ username: 'vthreeb', password: '123456', nickname: 'V3B' });
  C.tx(() => { C.S.users[a].coins = 45000; });
  const sp0 = C.S.users[a].giftSpent;
  C.sendGift(a, [a, b], 'g_d09', 7, null, 'v3g1');
  ok('自定义数量 × 多人：扣 520×7×2', C.S.users[a].coins === 45000 - 7280 + 2548 && C.S.users[a].giftSpent === sp0 + 7280);
  ok('非法数量拒绝', ['0', -1, 1.5, 'x'].every(q => { try { C.sendGift(a, b, 'g_d01', q, null, 'bad' + q); return false; } catch (e) { return e.code === 'BAD_QTY'; } }));
  const bc0 = C.S.broadcasts.length; C.sendGift(a, b, 'g_d05', 99, 'R1', 'v3g2');
  ok('合计 < 10,000 不飘屏', C.S.broadcasts.length === bc0);
  const r1 = C.sendGift(a, [a, b], 'g_d18', 1, 'R1', 'v3g3');
  ok('合计 10,400（5,200×2）→ 房间飘屏，一次合并', C.S.broadcasts.length === bc0 + 1 && C.S.broadcasts.slice(-1)[0].scope === 'room' && r1.anim === true);
  C.tx(() => { C.S.users[a].coins = 2000000; });
  C.sendGift(a, b, 'g_d37', 1, 'R1', 'v3g4');
  ok('500,000 → 全服飘屏', C.S.broadcasts.slice(-1)[0].scope === 'global');
  const r2 = C.sendGift(a, b, 'g_d17', 1, 'R1', 'v3g5');
  ok('5,000 静态礼物不播放动画', r2.anim === false);
  C.tx(() => { C.S.backpack[a] = C.S.backpack[a] || {}; C.S.backpack[a].g_box_sweet = 5; });
  C.setRng(() => 0.995); const o1 = C.openBox(a, 'g_box_sweet', 3, 'op1'); const o1b = C.openBox(a, 'g_box_sweet', 3, 'op1');
  ok('批量开启 3 个：扣库存、奖品入背包', C.S.backpack[a].g_box_sweet === 2 && C.S.backpack[a].g_sw_carriage === 3 && o1.prizes.length === 3);
  ok('同一请求不重复开启', o1b.duplicate === true && C.S.boxOpens.filter(x => x.userId === a).length === 1);
  ok('库存不足拒绝', (() => { try { C.openBox(a, 'g_box_sweet', 3, 'op2'); return false; } catch (e) { return e.code === 'NO_BACKPACK'; } })());
  const sp1 = C.S.users[a].giftSpent, c1 = C.S.users[a].coins;
  C.sendGift(a, b, 'g_sw_carriage', 1, null, 'v3g6', true);
  ok('背包奖品可赠送，不扣钱包、不计财富', C.S.users[a].coins === c1 && C.S.users[a].giftSpent === sp1 && C.S.backpack[a].g_sw_carriage === 2);
  C.setRng(null);
}


console.log('\n[细节修改：心动值 / @ / 回复 / 粉丝牌 / 踩房]');
{
  const room = C.S.rooms.find(r => r.status === 'open'); const owner = room.owner;
  const a = C.register({ username: 'vfoura', password: '123456', nickname: '甲甲' }), b = C.register({ username: 'vfourb', password: '123456', nickname: '乙乙' });
  C.tx(() => { C.S.users[a].coins = 100000; });
  C.sendGift(a, [b], 'g_d05', 3, room.id, 'hv1');
  ok('收礼累计心动值（本小时）', C.heartOf(room.id, b) === 300);
  ok('普通用户不能清除心动值', throws(() => C.clearHeart(room.id, a, b), 'NO_PERMISSION') === true);
  C.clearHeart(room.id, owner, b); ok('房主清除指定麦位心动值', C.heartOf(room.id, b) === 0);
  C.sendGift(a, [b], 'g_d05', 1, room.id, 'hv2'); C.tx(() => { C.S.meta.timeOffset += 3600000; });
  ok('心动值每小时自动清零', C.heartOf(room.id, b) === 0); C.tx(() => { C.S.meta.timeOffset -= 3600000; });
  C.roomSend(room.id, a, '你好 @乙乙 一起玩'); const m1 = C.S.roomMsgs[room.id].slice(-1)[0];
  ok('公屏 @ 记录被艾特对象', (m1.mentions || []).includes(b));
  C.roomSend(room.id, b, '好呀', m1.id); const m2 = C.S.roomMsgs[room.id].slice(-1)[0];
  ok('回复指定消息', m2.replyTo && m2.replyTo.id === m1.id && m2.replyTo.uid === a);
  ok('单条消息最多 200 字', throws(() => C.roomSend(room.id, a, 'x'.repeat(201)), 'TOO_LONG') === true);
  ok('粉丝牌名称：超过 6 字拒绝', throws(() => C.setFanMedalName(a, '一二三四五六七'), 'FM_NAME_BAD') === true);
  ok('粉丝牌名称：特殊符号拒绝', throws(() => C.setFanMedalName(a, '克兔♡'), 'FM_NAME_BAD') === true);
  C.setFanMedalName(a, '克兔团');
  ok('粉丝牌名称不可重复', throws(() => C.setFanMedalName(b, '克兔团'), 'FM_NAME_TAKEN') === true);
  C.roomStep(a, b, room.id); const m3 = C.S.roomMsgs[room.id].slice(-1)[0];
  ok('踩房提示记录', m3.kind === 'step' && m3.uid === a && m3.host === b);
  const mid = C.postMoment(a, '今天好开心', [], [b]); C.commentMoment(b, mid, '好棒！');
  ok('动态评论可发布、数量更新', C.S.moments.find(x => x.id === mid).comments.length === 1);
  ok('动态 @ 好友收到通知', (C.S.notifications[b] || []).some(n => n.type === 'mention' && n.momentId === mid));
}


console.log('\n[五大游戏：测试币币环境]');
{
  const u = C.register({ username: 'gameuser1', password: '123456', nickname: '游戏玩家' }); const v = C.register({ username: 'gameuser2', password: '123456', nickname: '小克兔' });
  ok('童话奇遇记默认开放，其余四款默认不开放', C.gameCfg().dww.open === true && ['yyj', 'carrot', 'treasure', 'slot'].every(k => C.gameCfg()[k].open === false));
  ok('未开放时不能游戏', throws(() => C.slotSpin(u, 100, 'g5closed'), 'GAME_CLOSED') === true);
  ['dww', 'yyj', 'carrot', 'treasure', 'slot'].forEach(k => C.setGameOpen(SUPER, k, true));
  ok('Admin 可开放游戏', ['dww', 'yyj', 'carrot', 'treasure', 'slot'].every(k => C.gameCfg()[k].open === true));
  C.walletOp(SUPER, u, 'coin', 'add', 1000000, '游戏测试', 'g5top0'); const real0 = C.S.users[u].coins; const sim0 = C.simBal(u);
  ok('测试币币独立初始余额', sim0 === C.gameCfg().simStart);
  // 克拉欢乐机
  C.setRng(() => 0.05); const s1 = C.slotSpin(u, 1000, 'g5sl1');
  ok('欢乐机三个相同 → 1.5 倍（赚 50%）', s1.result.kind === 'three' && s1.reward === 1500 && C.S.users[u].coins === real0 - 1000 + 1500);
  const nt = C.S.games.notices.slice(-1)[0]; ok('欢乐机三连：公屏游戏类别纯文字通报，不发全服横幅', nt.game === 'slot' && nt.style === 'plain' && !C.S.broadcasts.some(b => b.kind === 'game' && b.game === 'slot'));
  let seq = [0.3, 0.1, 0.5, 0.2]; C.setRng(() => seq.shift()); const s2 = C.slotSpin(u, 100, 'g5sl2'); ok('两个相同 → 拿回本金', s2.result.kind === 'two' && s2.reward === 100);
  seq = [0.9, 0.1, 0.5, 0.9]; C.setRng(() => seq.shift()); const s3 = C.slotSpin(u, 100, 'g5sl3'); ok('三个不同 → 0', s3.result.kind === 'none' && s3.reward === 0);
  const s1b = C.slotSpin(u, 1000, 'g5sl1'); ok('同一操作不重复结算', s1b.duplicate === true);
  ok('开放后游戏使用真实币币', C.S.users[u].coins === real0 + 400 && C.simBal(u) === sim0);
  C.setGameOpen(SUPER, 'slot', false); ok('未开放：普通玩家不能玩', throws(() => C.slotSpin(u, 100, 'g5t1'), 'GAME_CLOSED') === true);
  const sb0 = C.simBal(SUPER), sc0 = C.S.users[SUPER].coins, nb0 = C.S.games.notices.length; C.setRng(() => 0.05); C.slotSpin(SUPER, 1000, 'g5t2');
  ok('未开放：Super Admin 用测试币币测试，不影响真实币币、不发通报', C.simBal(SUPER) === sb0 + 500 && C.S.users[SUPER].coins === sc0 && C.S.games.notices.length === nb0);
  C.setGameOpen(SUPER, 'slot', true);
  // 克兔挖萝卜
  C.setRng(() => 0.99999); const d1 = C.digCarrot(u, 10, 'g5cd1');
  ok('挖 10 次扣 1,000、奖励全部为币币并汇总', d1.cost === 1000 && d1.rewardType === 'coin' && Object.values(d1.gifts).reduce((a, b) => a + b, 0) === 10);
  ok('七彩萝卜 ≥5,000 → 全服横幅', C.S.broadcasts.some(b => b.kind === 'game' && b.game === 'carrot' && b.total >= 5000));
  C.tx(() => { C.S.games.carrot.harvest[u] = { pct: 95, day: C.mytDay(C.now()) - 1 }; }); ok('丰收值每日扣 10 个百分点', C.harvestOf(u).pct === 85);
  C.tx(() => { C.S.games.carrot.harvest[u] = { pct: 5, day: C.mytDay(C.now()) - 3 }; }); ok('丰收值最低 0%', C.harvestOf(u).pct === 0);
  C.tx(() => { C.S.games.carrot.harvest[u] = { pct: 99.5, day: C.mytDay(C.now()) }; C.S.games.carrot.chests[u] = 0; }); C.setRng(() => 0.5); C.digCarrot(u, 1, 'g5cd2');
  ok('丰收值满 100% → 获得藏宝箱并进入下一轮', C.S.games.carrot.chests[u] === 1 && C.harvestOf(u).pct < 100);
  C.openCarrotChest(u, 'g5ch1'); ok('藏宝箱开启后币币到账、记录保存', C.S.games.carrot.chests[u] === 0 && C.S.games.records.slice(-1)[0].kind === 'chest');
  const midnight = Date.UTC(2026, 5, 1, 16, 5); ok('黄金萝卜田 MYT 00:00–00:10 开放', C.goldenState(midnight).on === true && C.goldenState(midnight + 6 * 60000).on === false);
  const gs0 = C.goldenState(); ok('黄金萝卜田未开放时：选黄金模式不能挖', gs0.on || throws(() => C.digCarrot(u, 1, 'g5cg1', 'gold'), 'GOLDEN_CLOSED') === true);
  C.setRng(() => 0.5); const dn = C.digCarrot(u, 1, 'g5cn1', 'normal'); ok('普通萝卜田全天可挖（不用黄金倍率）', dn.golden === false && dn.cost === 100);
  ok('超级大丰收：预留但不启用', C.gameCfg().carrot.superHarvest.enabled === false);
  // 童话奇遇记
  const rd = C.dwwRound(); ok('DWW 回合 41 秒（30 下注 + 5 结算 + 6 开奖）', rd.endsAt - rd.startAt === 41000 && rd.betEndsAt - rd.startAt === 30000 && rd.revealAt - rd.startAt === 35000);
  C.tx(() => { C.S.meta.timeOffset += (rd.startAt + 1000 - C.now()); });
  C.walletOp(SUPER, u, 'coin', 'add', 100000, '游戏测试', 'g5top'); const coin0 = C.S.users[u].coins;
  const r1 = C.dwwRound(); C.dwwBet(u, 'fairy', 100, 'g5dw1'); C.dwwBet(u, 'red', 1000, 'g5dw2');
  C.tx(() => { C.S.meta.timeOffset += 31000; }); ok('开奖阶段停止下注', throws(() => C.dwwBet(u, 'red', 100, 'g5dw3'), 'DWW_CLOSED') === true);
  C.tx(() => { C.S.meta.timeOffset += 5000; }); C.tx(() => C.dwwSync()); const res = C.dwwResult(r1.no);
  const rec = C.S.games.records.find(x => x.game === 'dww' && x.round === r1.no && x.uid === u);
  const expect = (res.win.includes('fairy') ? 4500 : 0) + (res.win.includes('red') ? 5000 : 0);
  ok('DWW 按人物倍数结算（含本金），一人一回合一条记录', rec && rec.cost === 1100 && rec.reward === expect);
  ok('DWW 使用真实币币下注与派奖', C.S.users[u].coins === coin0 - 1100 + expect);
  C.tx(() => C.dwwSync()); ok('DWW 不重复结算', C.S.games.records.filter(x => x.game === 'dww' && x.round === r1.no && x.uid === u).length === 1);
  ok('DWW 结果固定（同一回合重复读取一致）', JSON.stringify(C.dwwResult(r1.no).win) === JSON.stringify(res.win));
  // 星月奇遇
  C.yyjBuy(u, 'star', 10, 'g5yb1'); ok('购买星星 10 个扣 2,000，库存独立', C.S.games.yyj.inv[u].star === 10);
  C.setRng(() => 0.999); C.yyjUse(u, 'star', 10, 'g5yu1');
  const mats = C.yyjMaterials(u); ok('星星获得礼物进入游戏背包并记录来源', mats.length > 0 && mats.every(m => m.source === 'yyj_star'));
  C.tx(() => { const b = C.S.games.bag[u]; b['g_d09|gifted'] = 3; }); ok('他人赠送来源不能作为合成材料', !C.yyjMaterials(u).some(m => m.source === 'gifted'));
  const key = mats[0].key; const pr = C.yyjProb('g_yyj_F01', { [key]: 1 });
  ok('合成显示概率 = 测试公式（参考 caratland：k = 5200/6200）', Math.abs(pr.p - Math.min(1, C.gameCfg().yyj.synth.k * pr.value / 5200)) < 1e-9);
  C.setRng(() => 0); const sy = C.yyjSynth(u, 'g_yyj_F01', { [key]: 1 }, 'g5sy1');
  ok('合成成功：材料消耗、目标进入背包（来源=合成）', sy.success === true && (C.S.games.bag[u]['g_yyj_F01|yyj_synth'] || 0) === 1);
  ok('合成获得的礼物可以再当材料（2026-11-28 确认）', C.yyjMaterials(u).some(m => m.source === 'yyj_synth'));
  ok('游戏奖品不能走正式送礼（避免进入真实经济）', throws(() => C.sendGift(u, v, 'g_yyj_F01', 1, null, 'g5gs1', true), 'SIM_GIFT') === true);
  const vc0 = C.S.users[v].coins; C.gameBagSend(u, v, 'g_yyj_F01|yyj_synth', 1, 'g5gb1'); const gr = C.S.ledger.filter(e => e.userId === v && e.cat === 'gift_recv').slice(-1)[0];
  ok('游戏奖品送出与背包礼物相同：对方拿 70% 币币、计入魅力（收礼记录）', C.S.users[v].coins === vc0 + 3640 && gr && gr.meta.giftId === 'g_yyj_F01' && gr.meta.value === 5200 && !(C.S.games.bag[v] || {})['g_yyj_F01|gifted']);
  { const G = C.S.games, cy = C.gameCfg().yyj; ok('星星 / 月亮奖池各 12 款、各自独立（不混抽）', cy.starPool.length === 12 && cy.moonPool.length === 12 && !cy.starPool.some(([id]) => cy.moonPool.some(([m]) => m === id)));
    ok('星月合成 6 款专属礼物，不在普通奖池', cy.synth.targets.length === 6 && !cy.synth.targets.some(t => cy.starPool.concat(cy.moonPool).some(([id]) => id === t)));
    const invBefore = JSON.stringify(G.yyj.inv[u]); C.tx(() => { G.yyjV2 = false; }); C.load(); ok('星月奇遇升级不会清掉玩家已买的星星 / 月亮', JSON.stringify(C.S.games.yyj.inv[u]) === invBefore);
    C.yyjBuy(u, 'moon', 1, 'g5ymb'); const br = C.S.games.records.filter(r => r.uid === u && r.game === 'yyj' && r.kind === 'buy').slice(-1)[0]; ok('购买记录保存购买后道具余额', br.invAfter === C.S.games.yyj.inv[u].moon);
    C.yyjUse(u, 'moon', 1, 'g5ymu'); const mk = C.yyjMaterials(u)[0].key; const before = C.yyjMaterials(u).find(m => m.key === mk).qty; C.setRng(() => 0.9999);
    const sf = C.yyjSynth(u, 'g_yyj_F06', { [mk]: 1 }, 'g5syf'); const after = (C.yyjMaterials(u).find(m => m.key === mk) || { qty: 0 }).qty;
    ok('合成失败：材料照扣、不给目标礼物', sf.success === false && after === before - 1 && !(C.S.games.bag[u]['g_yyj_F06|yyj_synth'] > 0)); C.setRng(null); }
  { C.setGameOpen(SUPER, 'yyj', false); C.walletOp(SUPER, SUPER, 'coin', 'add', 1, '', 'g5tb0'); C.yyjBuy(SUPER, 'star', 10, 'g5tb1'); C.yyjUse(SUPER, 'star', 10, 'g5tb2'); const tb = C.S.games.bag[SUPER] || {}; const tk = Object.keys(tb).find(k => k.endsWith('|test_yyj_star'));
    ok('游戏未开放（管理员测试）：奖品进测试背包，可拿来测试合成', !!tk && C.yyjMaterials(SUPER).some(m => m.key === tk));
    ok('测试背包的礼物不能送人、不算进正式背包', throws(() => C.gameBagSend(SUPER, v, tk, 1, 'g5tb3'), 'SIM_GIFT') === true && C.gameBagCount(SUPER, tk.split('|')[0]) === 0); C.setGameOpen(SUPER, 'yyj', true); }
  { // 装饰商城
    const DAY = C.DAY; const it = C.S.mall.filter(m => m.deco && !m.titleOnly); ok('装饰商城 32 款：头像框 10 / 气泡 10 / 尾灯 6 / 名片 6', it.length === 32 && ['frame', 'bubble', 'chattail', 'namecard'].map(c => it.filter(m => m.cat === c).length).join() === '10,10,6,6');
    ok('取消的分类不再出售（坐骑 / 进场等）', !C.S.mall.some(m => m.listed && !m.deco && ['vehicle', 'entrance'].includes(m.cat)));
    C.walletOp(SUPER, v, 'coin', 'add', 100000, '', 'dc0'); const F = 'dc_frame_emerald_blossom', c0 = C.S.users[v].coins; const r7 = C.buyDeco(v, F, 'd7', 'dc1'); const inst = () => C.S.inventory[v].find(i => i.itemId === F && i.source === 'mall');
    ok('7 天：扣 500，到期 = 购买时间 + 168 小时', C.S.users[v].coins === c0 - 500 && Math.abs(inst().expiresAt - (C.now() + 7 * DAY)) < 5000);
    ok('重复提交同一订单不重复扣款', C.buyDeco(v, F, 'd7', 'dc1').duplicate === true && C.S.users[v].coins === c0 - 500);
    const e1 = inst().expiresAt; C.buyDeco(v, F, 'd30', 'dc2'); ok('未过期续费：原到期 + 30 天，不生成第二件', inst().expiresAt === e1 + 30 * DAY && C.S.inventory[v].filter(i => i.itemId === F).length === 1);
    C.equip(v, inst().instId); ok('卸下 / 佩戴不暂停有效期', (C.unequip(v, inst().instId), inst().expiresAt === e1 + 30 * DAY));
    C.buyDeco(v, F, 'perm', 'dc3'); ok('限时升级永久：不再有到期时间', inst().perm === true && inst().expiresAt === null);
    ok('永久拥有不能再买', throws(() => C.buyDeco(v, F, 'd7', 'dc4'), 'ALREADY_PERM') === true);
    { const w = Object.keys(C.S.users).find(x => x !== SUPER && x !== v && x !== u); C.tx(() => { C.S.users[w].coins = 100; }); const n0 = (C.S.inventory[w] || []).length; ok('余额不足：不扣款、不发放，提示需要与现有', throws(() => C.buyDeco(w, 'dc_bubble_emerald_blossom', 'd7', 'dc5'), 'INSUFFICIENT_COINS') === true && C.S.users[w].coins === 100 && (C.S.inventory[w] || []).length === n0); }
    const B1 = 'dc_bubble_sakura_story', B2 = 'dc_bubble_ocean_dream'; C.buyDeco(v, B1, 'd7', 'dc6'); C.buyDeco(v, B2, 'd7', 'dc7'); const i1 = C.S.inventory[v].find(i => i.itemId === B1), i2 = C.S.inventory[v].find(i => i.itemId === B2);
    C.equip(v, i1.instId); C.equip(v, i2.instId); ok('同分类只能佩戴一款（换装自动卸下原装饰，不删除）', !i1.equipped && i2.equipped && C.equippedOf(v).bubble.id === B2 && C.S.inventory[v].includes(i1));
    C.equip(v, inst().instId); ok('四个分类互不冲突（头像框 + 气泡同时佩戴）', C.equippedOf(v).frame.id === F && C.equippedOf(v).bubble.id === B2);
    C.tx(() => { i2.expiresAt = C.now() - 1; }); C.tx(() => C.sweepExpired(v)); ok('到期自动卸下、恢复默认、保留记录', !i2.equipped && !C.equippedOf(v).bubble && C.S.inventory[v].includes(i2));
    const paid = C.S.decoOrders.filter(o => o.uid === v && o.itemId === F).map(o => o.paid).join(); C.saveDecoItem(SUPER, F, { prices: { d7: 999 } }); ok('Admin 改价：新价生效、历史订单保留当时价格', C.S.mall.find(m => m.id === F).prices.d7 === 999 && C.S.decoOrders.filter(o => o.uid === v && o.itemId === F).map(o => o.paid).join() === paid);
    C.saveDecoItem(SUPER, F, { listed: false }); ok('下架后不能再买，但已拥有的照常使用', throws(() => C.buyDeco(u, F, 'd7', 'dc8'), 'NOT_FOUND') === true && C.equippedOf(v).frame && C.equippedOf(v).frame.id === F); C.saveDecoItem(SUPER, F, { listed: true });
    const vc = C.S.users[u].coins; C.adminGrantDeco(SUPER, u, 'dc_namecard_bunny_wish', 3, '活动', 'dc9'); const gi = C.S.inventory[u].find(i => i.itemId === 'dc_namecard_bunny_wish');
    ok('Admin 发放：不扣币币、来源 = Admin、自定义天数', C.S.users[u].coins === vc && gi.source === 'admin' && Math.abs(gi.expiresAt - (C.now() + 3 * DAY)) < 5000);
    ok('装饰购买进入账单（装饰商城消费），不计财富等级', C.S.ledger.some(e => e.userId === v && e.cat === 'deco') && C.S.decoOrders.length >= 5); }
  // 夺宝乐园
  C.walletOp(SUPER, v, 'coin', 'add', 10000, '游戏测试', 'g5top1'); C.buyGems(u, 100, 'g5gm1'); C.buyGems(v, 3, 'g5gm2'); ok('100 币币 = 1 颗克拉宝石', C.S.games.treasure.gems[u] === 100);
  const it = C.S.games.treasure.items[0]; C.joinTreasure(v, it.id, 2, 'g5tj1'); ok('夺宝每轮所需 = 向上取整(价值×105%÷100)：5,200 → 55 颗；6 款常驻、不限时', C.trNeed(5200) === 55 && C.trNeed(80000) === 840 && C.S.games.treasure.items.filter(x => x.status === 'on').length === 6 && C.S.games.treasure.items.every(x => x.endAt == null));
  ok('参与数量不能超过本轮剩余', throws(() => C.joinTreasure(u, it.id, 54, 'g5tjx'), 'TR_OVER') === true);
  C.setRng(() => 0.99); const j = C.joinTreasure(u, it.id, 53, 'g5tj2');
  ok('投入不超过本轮所需（55 颗）', j.put === 53 && j.draw);
  const rn = C.S.games.treasure.rounds.find(r => r.itemId === it.id && r.status === 'drawn');
  ok('每轮唯一得主，礼物进入游戏背包', rn && (C.S.games.bag[rn.winner][it.giftId + '|treasure'] || 0) >= 1);
  ok('夺宝通报只进公屏游戏类别（不发全服横幅）', C.S.games.notices.slice(-1)[0].game === 'treasure' && !C.S.broadcasts.some(b => b.kind === 'game' && b.game === 'treasure'));
  ok('未到期自动开启下一轮', !!C.S.games.treasure.rounds.find(r => r.itemId === it.id && r.status === 'open' && r.filled === 0));
  ok('荣耀榜按礼物价值排序', C.trBoard()[0].uid === rn.winner);
  C.setRng(null); C.tx(() => { C.S.meta.timeOffset = 0; });
  ok('测试审计：无重复结算、测试余额与流水一致', C.gameAudit().length === 0);
}

console.log('克拉金转账 + DC 代充');
{
  const DAY = 86400000; const mk = n => C.register({ username: 'xf_' + n, password: '123456', nickname: 'XF' + n });
  const a = mk('a'), b = mk('b'), c = mk('c'), d = mk('d'); const U = id => C.S.users[id];
  C.walletOp(SUPER, a, 'rm', 'add', 100000, '', 'xf0');
  const a0 = U(a).rmCents, b0 = U(b).rmCents;
  const r = C.transferRm(a, b, 12345, '午餐', 'xf1');
  ok('普通转账：立即到账、0 手续费', U(a).rmCents === a0 - 12345 && U(b).rmCents === b0 + 12345, [U(a).rmCents, U(b).rmCents]);
  ok('交易编号 + 收款人系统通知', /^TR\d{14}$/.test(r.no) && (C.S.notifications[b] || [])[0].kind === 'xfer');
  ok('重复提交不重复扣款', C.transferRm(a, b, 12345, '', 'xf1').duplicate === true && U(a).rmCents === a0 - 12345);
  ok('非好友也能用 UID 转账（不要求关注）', !C.isFriend(a, c) && C.transferRm(a, c, 100, '', 'xf2').no);
  ok('收款方不用在线', (U(c).online = false, C.transferRm(a, c, 1, '', 'xf3').no));
  ok('不能转给自己', throws(() => C.transferRm(a, a, 100, '', 'xf4'), 'XFER_SELF') === true);
  ok('最低 RM0.01', throws(() => C.transferRm(a, b, 0, '', 'xf5'), 'XFER_MIN') === true);
  ok('余额不足拒绝，不产生负数', throws(() => C.transferRm(a, b, 999999999, '', 'xf6'), 'INSUFFICIENT_RM') === true && U(a).rmCents >= 0);
  C.toggleBlock(b, a); ok('对方把你拉黑：不能转', throws(() => C.transferRm(a, b, 100, '', 'xf7'), 'XFER_BLOCKED') === true);
  ok('你把对方拉黑：对方也不能转给你', throws(() => C.transferRm(b, a, 100, '', 'xf8'), 'XFER_BLOCKED') === true); C.toggleBlock(b, a);
  ok('备注最多 30 字', throws(() => C.transferRm(a, b, 100, 'x'.repeat(31), 'xf9'), 'NOTE_TOO_LONG') === true);
  const vip0 = C.vipSpend(b), gs0 = U(b).giftSpent; ok('转账不算充值 / VIP / 财富', C.vipSpend(b) === vip0 && U(b).giftSpent === gs0 && !C.S.ledger.some(e => e.userId === b && e.cat === 'recharge'));
  const sent0 = C.S.ledger.filter(e => e.userId === a && e.cat === 'xfer_out' && C.mytYmd(e.at) === C.mytYmd(C.now())).reduce((x, e) => x - e.amount, 0); C.adminXferRule(SUPER, a, { maxPer: 500, maxDay: sent0 + 800, maxCount: 0 }, 'xr1');
  ok('后台单笔上限', throws(() => C.transferRm(a, b, 501, '', 'xf10'), 'XFER_MAX_PER') === true);
  C.transferRm(a, b, 500, '', 'xf11'); ok('后台每日金额上限', throws(() => C.transferRm(a, b, 400, '', 'xf12'), 'XFER_MAX_DAY') === true);
  C.adminXferRule(SUPER, a, { noOut: true }, 'xr2'); ok('后台禁止转出', throws(() => C.transferRm(a, b, 1, '', 'xf13'), 'XFER_OUT_OFF') === true);
  C.adminXferRule(SUPER, b, { noIn: true }, 'xr3'); C.adminXferRule(SUPER, a, {}, 'xr4'); ok('后台禁止收款', throws(() => C.transferRm(a, b, 1, '', 'xf14'), 'XFER_IN_OFF') === true);
  C.adminXferRule(SUPER, b, {}, 'xr5'); ok('恢复权限后可以转', !!C.transferRm(a, b, 1, '', 'xf15').no && !C.S.xferRules[a] && !C.S.xferRules[b]);
  ok('普通玩家不能改转账限制', throws(() => C.adminXferRule(a, b, { noIn: true }, 'xr6'), 'NO_PERMISSION') === true);

  // DC
  ok('普通玩家不能代充', throws(() => C.dcTopup(a, b, 100, null, 'zdc1'), 'DC_ONLY') === true);
  ok('普通玩家不能授予 DC', throws(() => C.adminDcGrant(a, a, null, 'zdg0'), 'NO_PERMISSION') === true);
  C.adminDcGrant(SUPER, d, null, 'zdg1'); ok('授予 DC：本月免费额度 1,000,000', C.dcView(d).free === 1000000 && C.dcActive(d));
  ok('不能给自己代充', throws(() => C.dcTopup(d, d, 100, null, 'zdc2'), 'DC_SELF') === true);
  const t0 = U(b).coins, d0 = U(d).coins; const r1 = C.dcTopup(d, b, 30000, 10000, 'zdc3');
  ok('代充：玩家拿完整 30,000，DC 得 10% = 3,000，额度扣 30,000', U(b).coins === t0 + 30000 && U(d).coins === d0 + 3000 && C.dcView(d).free === 970000, [U(b).coins - t0, U(d).coins - d0, C.dcView(d).free]);
  ok('10% 奖励四舍五入：15,005 → 1,501；15,004 → 1,500', C.dcReward(15005) === 1501 && C.dcReward(15004) === 1500, [C.dcReward(15005), C.dcReward(15004)]);
  ok('重复提交不重复发币 / 扣额度', C.dcTopup(d, b, 30000, 10000, 'zdc3').duplicate === true && U(b).coins === t0 + 30000 && C.dcView(d).free === 970000);
  ok('代充不记成普通充值，但算进玩家的 VIP 充值（2026-11-29 确认）', !C.S.ledger.some(e => e.userId === b && e.cat === 'recharge') && C.vipSpend(b) >= 30000, C.vipSpend(b));
  const nu0 = C.S.config.newUserRmCents; ok('普通玩家不能改初始克拉金', throws(() => C.adminSetNewUserRm(a, 15000, 'znu0'), 'NO_PERMISSION') === true);
  C.adminSetNewUserRm(SUPER, 15000, 'znu1'); const nu = C.register({ username: 'xf_new', password: '123456', nickname: 'New' });
  ok('Super Admin 改初始克拉金：新用户拿 RM150，旧用户不变', C.S.users[nu].rmCents === 15000 && C.S.users[b].rmCents !== 15000); C.adminSetNewUserRm(SUPER, nu0, 'znu2');
  C.walletOp(SUPER, d, 'rm', 'add', 100000, '', 'zdcw'); const rm0 = U(d).rmCents; C.dcBuy(d, 10000, 'zdb1');
  ok('自费额度：RM100 = 40,000，扣 DC 克拉金', U(d).rmCents === rm0 - 10000 && C.dcView(d).paid === 40000);
  C.adminDcFree(SUPER, d, 5000, 'zdf1'); C.dcBuy(d, 5000, 'zdb2'); // 免费 5,000；自费 40,000 + 20,000
  C.dcTopup(d, c, 10000, null, 'zdc4'); const v = C.dcView(d);
  ok('混合扣：先扣免费 5,000，再扣自费 5,000（最早一批先扣）', v.free === 0 && v.paid === 55000 && C.S.dc[d].batches[0].left === 35000 && C.S.dc[d].batches[1].left === 20000, [v.free, v.paid]);
  ok('额度不足禁止代充', throws(() => C.dcTopup(d, c, 55001, null, 'zdc5'), 'DC_QUOTA_LOW') === true);
  const e0 = C.dcView(d); C.tx(() => { C.S.meta.timeOffset += 32 * DAY; });
  ok('下个月：免费额度重置为 1,000,000，上月剩余作废；自费额度保留', C.dcView(d).free === 1000000 && C.dcView(d).paid === e0.paid);
  C.dcTopup(d, c, 1, null, 'zdc6'); ok('同月只发一次', C.S.dcRecs.filter(x => x.kind === 'grant' && x.dc === d && x.month === C.mytMonth(C.now())).length === 1 && C.dcView(d).free === 999999);
  C.adminDcMonthly(SUPER, d, false, 'zdm1'); C.tx(() => { C.S.meta.timeOffset += 32 * DAY; }); ok('暂停每月发放：下个月免费 0', C.dcView(d).free === 0);
  C.adminDcStatus(SUPER, d, 'paused', '', 'zds1'); ok('暂停期间不能代充', throws(() => C.dcTopup(d, c, 1, null, 'zdc7'), 'DC_PAUSED') === true);
  C.adminDcStatus(SUPER, d, 'active', '', 'zds2'); const rmB = U(d).rmCents, paidB = C.dcView(d).paid; const coinsB = U(d).coins;
  C.adminDcStatus(SUPER, d, 'revoked', '', 'zds3');
  ok('撤销：自费额度按原汇率退回克拉金（55,000 → RM137.50），奖励不追回', U(d).rmCents === rmB + paidB / 4 && U(d).coins === coinsB && !C.dcActive(d), [U(d).rmCents - rmB, paidB]);
  ok('重复撤销不重复退款', C.adminDcStatus(SUPER, d, 'revoked', '', 'zds3').duplicate === true && throws(() => C.adminDcStatus(SUPER, d, 'revoked', '', 'zds4'), 'NOT_FOUND') === true && U(d).rmCents === rmB + paidB / 4);
  ok('撤销后代充记录保留', C.S.dcRecs.filter(x => x.kind === 'topup' && x.dc === d).length === 3);
  ok('后台操作都有审计记录', C.S.audit.filter(x => x.module === 'dc' && x.target === d).length >= 5);
  C.tx(() => { C.S.meta.timeOffset = 0; });
}

console.log('金钱诱惑 · 工作系统');
{
  const DAY = 86400000, HOUR = 3600000; const adv = ms => C.tx(() => { C.S.meta.timeOffset += ms; });
  const p = C.register({ username: 'wk_p', password: '123456', nickname: 'Worker' }); const U = () => C.S.users[p];
  const bobaBuild = o => { const z = n => Array(n).fill(0); const tea = z(4), milk = z(4), sugar = z(3), top = z(4); tea[o.tea] = o.tv; milk[o.milk] = o.mv; sugar[o.sugar] = o.s; top[o.top] = o.q; return { cap: o.cap, tea, milk, sugar, top, ice: o.ice, mixed: true, sealed: true, straw: true }; };
  ok('开关默认关闭：玩家不能工作', throws(() => C.workStart(p, 'boba', 0, 'wk0'), 'WORK_CLOSED') === true && !C.workCfg().open);
  ok('Super Admin 在关闭时也能测试', !!C.workStart(SUPER, 'boba', 0, 'wk0s').sess); C.workSettle(SUPER, 'boba', C.S.work[SUPER].sess.boba.id, 'wk0e');
  ok('普通玩家不能改设定', throws(() => C.adminWorkCfg(p, { open: true }, 'wkc0'), 'NO_PERMISSION') === true);
  C.adminWorkCfg(SUPER, { open: true }, 'wkc1'); C.adminWorkCfg(SUPER, { jobs: { store: { enabled: false } } }, 'wkc1x'); ok('职业关闭：玩家不能玩，Super Admin 照样可以测试', throws(() => C.workStart(p, 'store', 0, 'wkx1'), 'WORK_JOB_CLOSED') === true && C.workStart(SUPER, 'store', 0, 'wkx2').ok && C.workView(SUPER).jobs.find(j => j.k === 'store').hidden === true); C.adminWorkCfg(SUPER, { jobs: { store: { enabled: true } } }, 'wkc1y'); ok('后台打开后玩家可以工作，设定有记录', C.workCfg().open && C.S.workCfgLog[0].admin === SUPER);
  const rm0 = U().rmCents; let r = C.workStart(p, 'boba', 0, 'wk1'); const sid = r.sess; let o = r.order;
  ok('每个职业只能有一轮进行中', throws(() => C.workStart(p, 'boba', 0, 'wk1b'), 'WORK_HAS_SAVE') === true);
  for (let i = 0; i < 5; i++) { adv(10000); const s = C.workSubmit(p, 'boba', sid, bobaBuild(o), 'wks' + i); if (!s.correct) console.log('    wrong', JSON.stringify(s)); o = s.order; }
  const st = C.workSettle(p, 'boba', sid, 'wkst1');
  ok('奶茶简单 5 单全对（工资 ×2 后）：基础 5×RM1 + 连续 3 单 RM0.40 + 满分 RM2 = RM7.40（Lv.1 ×1.0）', st.cents === 740 && U().rmCents === rm0 + 740, st);
  ok('经验 5×5 = 25；工资不算充值 / VIP', C.jobInfo(p, 'boba').exp === 25 && C.vipSpend(p) === 0);
  ok('重复结算不重复发工资', C.workSettle(p, 'boba', sid, 'wkst1').duplicate === true && U().rmCents === rm0 + 740);
  // 错误订单与提前结算
  r = C.workStart(p, 'boba', 1, 'wk2'); let s2 = r.sess; o = r.order; adv(10000); C.workSubmit(p, 'boba', s2, bobaBuild(o), 'wk2a'); adv(10000);
  const wr = C.workSubmit(p, 'boba', s2, { cap: 500 }, 'wk2b'); const rmB = U().rmCents; const e2 = C.workSettle(p, 'boba', s2, 'wk2c');
  ok('错误订单：没有工资和经验，不扣钱；提前结算不发满分奖励', !wr.correct && e2.cents === 150 && e2.perfect === 0 && U().rmCents === rmB + 150, e2);
  r = C.workStart(p, 'boba', 0, 'wk3'); adv(1000); const fast = C.workSubmit(p, 'boba', r.sess, bobaBuild(r.order), 'wk3a');
  ok('不可能的速度（1 秒完成）不给工资并留记录', !fast.correct && fast.fast && C.S.workFlags.some(f => f.uid === p)); adv(100000);
  const to = C.workSubmit(p, 'boba', r.sess, bobaBuild(fast.order), 'wk3b'); ok('超时算错', to.timeout && !to.correct); C.workSettle(p, 'boba', r.sess, 'wk3c');
  // 保存与继续
  r = C.workStart(p, 'dessert', 0, 'wk4'); C.workSave(p, 'dessert', r.sess, { step: 2 }, 'wk4s'); adv(3600000); const rs = C.workResume(p, 'dessert', r.sess, 'wk4r');
  ok('保存后暂停计时，继续时剩余时间不变，进度可取回', rs.left >= 89 && rs.snap && rs.snap.step === 2, rs.left); C.workSettle(p, 'dessert', r.sess, 'wk4e');
  // 挂机
  ok('挂机每日工资上限默认 RM300', C.workView(p).cap.cap === 30000, C.workView(p).cap); C.S.workCfg.idle.dailyCapCents = 10000; // 下面用 RM100 测上限逻辑
  const toMid = () => { const t = C.now(); const mid = (Math.floor((t + 8 * HOUR) / DAY) + 1) * DAY - 8 * HOUR; return mid - t; };
  adv(toMid() + 2 * HOUR); // 马来西亚时间 02:00
  const i1 = C.idleStart(p, 'farm', 12, 'wi1'); C.idleStart(p, 'florist', 12, 'wi2');
  ok('最多同时 2 个职业挂机', throws(() => C.idleStart(p, 'store', 1, 'wi3'), 'IDLE_FULL') === true);
  ok('同一个职业不能挂两次', throws(() => C.idleStart(p, 'farm', 1, 'wi3b'), 'IDLE_SAME_JOB') === true);
  adv(13 * HOUR); const rmI = U().rmCents; const cl = C.idleClaim(p, 'all', 'wic1');
  ok('两个 12 小时挂机 = RM120，但每日共用上限 RM100；经验照拿（各 120）', cl.cents === 10000 && U().rmCents === rmI + 10000 && C.jobInfo(p, 'farm').exp === 120 && C.jobInfo(p, 'florist').exp === 120, cl);
  ok('重复领取不重复发', C.idleClaim(p, 'all', 'wic1').duplicate === true && throws(() => C.idleClaim(p, 'all', 'wic2'), 'IDLE_NOTHING') === true);
  adv(toMid() - 3 * HOUR); C.idleStart(p, 'store', 6, 'wi4'); adv(6 * HOUR); const cx = C.idleClaim(p, 'all', 'wic3'); // 21:00 → 03:00 跨日
  ok('跨日挂机按实际日期分开算（前一天额度已满 → 只拿后一天 3 小时 RM15）', cx.cents === 1500, cx);
  C.idleStart(p, 'packing', 3, 'wi5'); adv(HOUR); C.idleStop(p, C.idleView(p).find(x => x.job === 'packing').id, 'wis5'); const ce = C.idleClaim(p, 'all', 'wic4');
  ok('提前结束：按实际 1 小时计算 RM5 + 10 经验，立刻释放名额', ce.cents === 500 && ce.exp === 10 && C.idleView(p).length === 0, ce);
  // 等级奖励
  const rmL = U().rmCents; C.tx(() => { C.S.work[p].exp.cashier = 0; }); r = C.workStart(p, 'boba', 2, 'wk6'); C.workSettle(p, 'boba', r.sess, 'wk6e');
  C.tx(() => { const w = C.S.work[p]; w.exp.delivery = 0; }); const big = C.S.work[p];
  const lvr = (() => { C.tx(() => {}); return null; })();
  C.adminWorkCfg(SUPER, { expIdleHour: 170 }, 'wkc2'); C.idleStart(p, 'delivery', 12, 'wi6'); adv(12 * HOUR); C.idleClaim(p, 'all', 'wic6');
  ok('一次跨过多个奖励等级：Lv.5/10 奖励全部补发（RM10 + RM25），只发一次', C.jobInfo(p, 'delivery').lv >= 10 && C.S.work[p].rewards.delivery.includes(5) && C.S.work[p].rewards.delivery.includes(10) && C.S.ledger.filter(e => e.userId === p && e.cat === 'work_reward' && e.meta.job === 'delivery').reduce((a, e) => a + e.amount, 0) === 3500);
  ok('Lv.10 工资倍率 ×1.2，挂机每小时 RM6', C.jobInfo(p, 'delivery').mult === 1.2 && C.jobInfo(p, 'delivery').idleHourCents === 600);
  // 农场
  r = C.workStart(p, 'farm', 2, 'wf1'); const fo = r.order; const fsum = Object.values(fo.items).reduce((a, b) => a + b, 0);
  ok('农场困难订单：3–4 种作物、7–12 份，作物都在启用名单内', Object.keys(fo.items).length >= 3 && Object.keys(fo.items).length <= 4 && fsum >= 7 && fsum <= 12 && Object.keys(fo.items).every(k => C.FARM_CROPS.some(c => c[0] === k)), fo);
  adv(30000); const fw = C.workSubmit(p, 'farm', r.sess, { packed: Object.assign({}, fo.items, { pumpkin: (fo.items.pumpkin || 0) + 1 }), boxed: true }, 'wf2');
  ok('农场：多放一个作物算错（不扣钱）', !fw.correct); adv(30000); const fo2 = fw.order;
  ok('农场：种类和数量完全符合、已封箱才算对', C.workSubmit(p, 'farm', r.sess, { packed: Object.assign({}, fo2.items), boxed: true }, 'wf3').correct === true);
  ok('农场：没有封箱算错', C.checkBuild('farm', fo2, { packed: fo2.items, boxed: false }).ok === false); C.workSettle(p, 'farm', r.sess, 'wf4');
  C.adminWorkCfg(SUPER, { games: { farm: { crops: { pumpkin: { grow: 30, on: false } }, fert: 0.4 } } }, 'wfc1');
  ok('后台可改农场：南瓜停用后不会出现在订单、施肥比例可改', (() => { for (let i = 0; i < 20; i++) { const q = C.workStart(p, 'farm', 2, 'wfx' + i); const has = 'pumpkin' in q.order.items; C.workSettle(p, 'farm', q.sess, 'wfy' + i); if (has) return false; } return C.workCfg().games.farm.fert === 0.4; })());
  C.adminWorkCfg(SUPER, { games: { farm: { crops: { pumpkin: { grow: 18, on: true } }, fert: 0.3 } } }, 'wfc2');
  // 职业 04 快递 / 05 花坊 / 06 便利店
  r = C.workStart(p, 'delivery', 2, 'wd1'); let dv = r.order; ok('快递困难：15 件包裹、4 个地区、有特殊件', dv.parcels.length === 15 && dv.regions.length === 4, dv);
  const goodSort = o => ({ sort: Object.fromEntries(o.parcels.map(x => [x.id, { scanned: true, bin: x.type === 'fragile' ? 'fragile' : x.type === 'urgent' ? 'urgent' : x.type === 'oversize' ? 'large' : x.region, region: x.region, prot: x.type === 'fragile' }])), loaded: true });
  adv(30000); ok('快递：全部扫描、分对地区、特殊件进专区并记地区、装车 → 正确', C.workSubmit(p, 'delivery', r.sess, goodSort(dv), 'wd2').correct); dv = C.S.work[p].sess.delivery.orders.slice(-1)[0];
  const bad = goodSort(dv); const anyP = dv.parcels[0]; bad.sort[anyP.id].scanned = false; adv(30000); ok('快递：有一件没扫描 → 整批不算', !C.workSubmit(p, 'delivery', r.sess, bad, 'wd3').correct);
  const fr = { parcels: [{ id: 'P1', type: 'fragile', region: 'moon' }] }; ok('快递：易碎件没加保护材料 → 不对', !C.checkBuild('delivery', fr, { sort: { P1: { scanned: true, bin: 'fragile', region: 'moon', prot: false } }, loaded: true }).ok); C.workSettle(p, 'delivery', r.sess, 'wd4');
  r = C.workStart(p, 'florist', 2, 'wl1'); const fo3 = r.order; ok('花坊困难：3–5 种花、8–12 枝、要包装纸 + 丝带 + 贺卡', Object.keys(fo3.items).length >= 3 && Object.values(fo3.items).reduce((a, b) => a + b, 0) >= 8 && fo3.paper && fo3.ribbon && fo3.card, fo3);
  const stems = o => [].concat(...Object.keys(o.items).map(f => Array.from({ length: o.items[f] }, () => ({ f, trim: true, x: 0, y: 0, r: 0, z: 0 }))));
  adv(30000); ok('花坊：花材数量、修剪、包装纸、丝带、贺卡都对 → 正确', C.workSubmit(p, 'florist', r.sess, { stems: stems(fo3), paper: fo3.paper, ribbon: fo3.ribbon, card: fo3.card, wrapped: true }, 'wl2').correct);
  const fo4 = C.S.work[p].sess.florist.orders.slice(-1)[0]; const st4 = stems(fo4); st4[0].trim = false; adv(30000); ok('花坊：有一枝没修剪 → 不对', !C.workSubmit(p, 'florist', r.sess, { stems: st4, paper: fo4.paper, ribbon: fo4.ribbon, card: fo4.card, wrapped: true }, 'wl3').correct); C.workSettle(p, 'florist', r.sess, 'wl4');
  r = C.workStart(p, 'store', 1, 'ws1'); const so = r.order; const scan = o => [].concat(...Object.keys(o.items).map((k, j) => Array.from({ length: o.items[k] }, (_, i) => ({ inst: k + j + '_' + i, sku: k }))));
  adv(20000); ok('便利店：每件商品各扫描一次、数量对、已装袋 → 正确', C.workSubmit(p, 'store', r.sess, { scanned: scan(so), bagged: true }, 'ws2').correct);
  const so2 = C.S.work[p].sess.store.orders.slice(-1)[0]; const sc2 = scan(so2); sc2.push(Object.assign({}, sc2[0])); adv(20000); ok('便利店：同一件商品重复扫描 → 不算', !C.workSubmit(p, 'store', r.sess, { scanned: sc2, bagged: true }, 'ws3').correct); C.workSettle(p, 'store', r.sess, 'ws4');
  ok('相似商品分开计算：桃子饮料不能当成青苹果饮料', !C.checkBuild('store', { items: { peach: 1 } }, { scanned: [{ inst: 'a', sku: 'apple' }], bagged: true }).ok);
  // ---- 职业 07 心意打包屋 ----
  const pg = () => C.workCfg().games.packing; const GZ = Object.fromEntries(C.PACK_GIFTS.map(x => [x[0], [x[3], x[4]]]));
  const packBuild = o => { const B = pg().boxes[o.size || o.fit]; const list = []; Object.keys(o.items).forEach(k => { for (let i = 0; i < o.items[k]; i++) list.push({ id: k }); }); if (o.gift) list.push({ id: o.gift, gift: true });
    list.forEach((x, i) => { x.inst = 'p' + i; const sz = x.gift ? GZ[x.id] : [pg().items[x.id].w, pg().items[x.id].h]; x.r = sz[1] > sz[0] ? 90 : 0; x.w = Math.max(sz[0], sz[1]); x.h = Math.min(sz[0], sz[1]); if (!x.gift && pg().items[x.id].fragile) x.prot = 'bubble'; });
    list.sort((a, b) => b.h - a.h); let cx = 0, cy = 0, rowH = 0; list.forEach(x => { if (x.w > B.w) { [x.w, x.h] = [x.h, x.w]; x.r = (x.r + 90) % 180; } if (cx + x.w > B.w) { cx = 0; cy += rowH; rowH = 0; } x.x = cx + x.w / 2; x.y = cy + x.h / 2; cx += x.w; rowH = Math.max(rowH, x.h); delete x.w; delete x.h; });
    return { box: { size: o.size || o.fit, color: o.color }, filler: o.filler || 'natural', items: list, card: o.card, paper: o.paper, ribbon: o.ribbon, labels: o.labels.slice(), sealed: true, wrapped: !!o.paper }; };
  const genOrders = (job, d, n) => { const out = []; for (let i = 0; i < n; i++) { const r0 = C.workStart(p, job, d, 'gen' + job + d + '_' + i); out.push(r0.order); C.workSettle(p, job, r0.sess, 'gens' + job + d + '_' + i); } return out; };
  let feas = 0, tot = 0, frag = 0, gifts = 0; const pOrders = [0, 1, 2].map(d => genOrders('packing', d, 60));
  pOrders.forEach((list, d) => list.forEach(o => { tot++; const b = packBuild(o); if (C.checkBuild('packing', o, b).ok) feas++; else if (tot - feas < 3) console.log('    infeasible', d, JSON.stringify(o)); if (Object.keys(o.items).some(k => pg().items[k].fragile)) frag++; if (o.gift) gifts++; }));
  ok(`打包屋：随机 ${tot} 张订单全部都有可行的摆法`, feas === tot);
  ok('打包屋：简单没有易碎商品、没有包装纸；普通 / 困难会出现易碎和赠品；困难要包装纸、丝带、订单标签', pOrders[0].every(o => !Object.keys(o.items).some(k => pg().items[k].fragile) && !o.paper && !o.labels.length) && frag > 0 && gifts > 0 && pOrders[2].every(o => o.paper && o.ribbon && o.labels.includes('order')));
  const po = pOrders[2].find(o => Object.keys(o.items).some(k => pg().items[k].fragile)) || pOrders[2][0]; const pb = () => JSON.parse(JSON.stringify(packBuild(po)));
  let bb = pb(); bb.items[1].x = bb.items[0].x; bb.items[1].y = bb.items[0].y; ok('打包屋：两件商品严重重叠 → 不对', !C.checkBuild('packing', po, bb).ok);
  bb = pb(); bb.items[0].x = -20; ok('打包屋：商品超出盒子 → 不对', !C.checkBuild('packing', po, bb).ok);
  bb = pb(); const fi = bb.items.find(x => !x.gift && pg().items[x.id].fragile); if (fi) delete fi.prot; ok('打包屋：易碎商品没有包气泡膜 / 蜂窝纸 → 不对', !fi || !C.checkBuild('packing', po, bb).ok);
  bb = pb(); bb.items.push(Object.assign({}, bb.items[0], { inst: 'extra' })); ok('打包屋：多放一件 → 不对', !C.checkBuild('packing', po, bb).ok);
  bb = pb(); bb.items[1].inst = bb.items[0].inst; ok('打包屋：同一个实例记两次 → 不对', !C.checkBuild('packing', po, bb).ok);
  bb = pb(); bb.sealed = false; ok('打包屋：没封箱 → 不对', !C.checkBuild('packing', po, bb).ok);
  bb = pb(); bb.labels = bb.labels.slice(1); ok('打包屋：少贴标签 → 不对', !C.checkBuild('packing', po, bb).ok);
  bb = pb(); bb.ribbon = bb.ribbon === 'pink' ? 'green' : 'pink'; ok('打包屋：丝带颜色错 → 不对', !C.checkBuild('packing', po, bb).ok);
  bb = pb(); bb.box.size = po.size === 'l' ? 'm' : 'l'; ok('打包屋：盒子尺寸不对 → 不对', !C.checkBuild('packing', po, bb).ok);
  const one = { items: { mug: 1 }, size: null, color: 'cream', filler: null, gift: null, card: null, paper: null, ribbon: null, labels: [] };
  ok('打包屋：商品转 90 度后，占用的范围也跟着转', C.checkBuild('packing', one, { box: { size: 's', color: 'cream' }, items: [{ inst: 'a', id: 'mug', x: 50, y: 33, r: 90, prot: 'bubble' }], sealed: true }).ok && !C.checkBuild('packing', one, { box: { size: 's', color: 'cream' }, items: [{ inst: 'a', id: 'mug', x: 15, y: 33, r: 0, prot: 'bubble' }], sealed: true }).ok && C.checkBuild('packing', one, { box: { size: 's', color: 'cream' }, items: [{ inst: 'a', id: 'mug', x: 15, y: 33, r: 90, prot: 'bubble' }], sealed: true }).ok);
  r = C.workStart(p, 'packing', 2, 'wp1'); adv(30000); ok('打包屋：照订单整盒打包 → 正确', C.workSubmit(p, 'packing', r.sess, packBuild(r.order), 'wp2').correct); C.workSettle(p, 'packing', r.sess, 'wp3');
  // ---- 职业 08 克拉收银台 ----
  ok('5 sen 现金舍入：1、2 → 0；3、4 → 5；6、7 → 5；8、9 → 下一个 10', [[3671, 3670], [3672, 3670], [3673, 3675], [3674, 3675], [3675, 3675], [3676, 3675], [3677, 3675], [3678, 3680], [3679, 3680], [3670, 3670]].every(([a, b]) => C.round5(a) === b));
  const cOrders = [0, 1, 2].map(d => genOrders('cashier', d, 120)); let good = true, bad1 = '';
  const cashBuild = o => { const scanned = []; o.items.forEach((x, i) => { for (let k = 0; k < x.q; k++) scanned.push('c' + i + '_' + k); }); let left = (o.type === 'short' ? o.paid2 : o.paid) - o.due; const change = {}; C.CASH_DENOMS.forEach(dd => { while (left >= dd) { change[dd] = (change[dd] || 0) + 1; left -= dd; } }); return { scanned, change, short: o.type === 'short' }; };
  cOrders.forEach(list => list.forEach(o => { const sub = o.items.reduce((a, x) => a + x.q * x.price, 0); const paid = o.type === 'short' ? o.paid2 : o.paid;
    const okk = sub === o.sub && o.due % 5 === 0 && o.due === C.round5(o.sub - o.disc) && o.adj === o.due - (o.sub - o.disc) && paid >= o.due && o.pay.concat(o.topup).every(x => C.CASH_DENOMS.includes(x)) && (o.type !== 'exact' || o.paid === o.due) && (o.type !== 'short' || o.paid < o.due) && (o.type !== 'discount' || o.disc > 0) && C.checkBuild('cashier', o, cashBuild(o)).ok;
    if (!okk && good) { good = false; bad1 = JSON.stringify(o); } }));
  if (!good) console.log('    bad', bad1);
  ok('收银台：随机 360 位顾客金额都算得对、都有合法找零（整数 sen、5 sen 舍入、付款够）', good);
  ok('收银台：简单只有普通 / 刚好付款；困难出现付款不足、优惠、大额、零钱', cOrders[0].every(o => ['normal', 'exact'].includes(o.type)) && ['short', 'discount', 'big', 'small'].every(t => cOrders[2].some(o => o.type === t)));
  const co = cOrders[1].find(o => o.paid > o.due); let cb = cashBuild(co); cb.change[Object.keys(cb.change)[0]]++;
  ok('收银台：找零多了 → 不对', !C.checkBuild('cashier', co, cb).ok);
  cb = cashBuild(co); cb.change = { 3: 1 }; ok('收银台：用不存在的面额 → 不对', !C.checkBuild('cashier', co, cb).ok);
  cb = cashBuild(co); cb.change = { 5: (co.paid - co.due) / 5 }; ok('收银台：不用最少张数也可以（全部用 5 sen）', C.checkBuild('cashier', co, cb).ok);
  cb = cashBuild(co); cb.scanned.push(cb.scanned[0]); ok('收银台：同一件商品扫描两次 → 不对', !C.checkBuild('cashier', co, cb).ok);
  const ex = cOrders[0].concat(cOrders[1]).find(o => o.type === 'exact'); ok('收银台：刚好付款 → 不用找零也算对', C.checkBuild('cashier', ex, { scanned: cashBuild(ex).scanned, change: {} }).ok);
  const sh = cOrders[2].find(o => o.type === 'short'); cb = cashBuild(sh); cb.short = false; ok('收银台：付款不足没按「付款不足」 → 不对；按了、补款后再找零 → 对', !C.checkBuild('cashier', sh, cb).ok && C.checkBuild('cashier', sh, cashBuild(sh)).ok);
  r = C.workStart(p, 'cashier', 0, 'wc1'); const rm1 = U().rmCents; let o8 = r.order; const bs = []; for (let i = 0; i < 5; i++) { adv(8000); const b8 = cashBuild(o8); if (i === 1) b8.wrong = 1; const s8 = C.workSubmit(p, 'cashier', r.sess, b8, 'wcs' + i); bs.push(s8); o8 = s8.order; }
  const st8 = C.workSettle(p, 'cashier', r.sess, 'wc9'); const df8 = C.workCfg().games.cashier.diff[0];
  ok('收银台：找错后改对 → 有基本工资，但不算连击、没有满分奖励', bs[1].correct && bs[1].flaw && st8.correct === 5 && st8.perfect === 0 && st8.base === 5 * df8.base && st8.bonus === df8.streak);
  ok('收银台：工资进克拉金', U().rmCents - rm1 === st8.cents && st8.cents > 0);
  ok('收银台：后台售价必须是 5 sen 的倍数', throws(() => C.adminWorkCfg(SUPER, { games: { cashier: { prices: { cookie: { sen: 237 } } } } }, 'wcx1'), 'BAD_CONFIG') === true);
  C.adminWorkCfg(SUPER, { expIdleHour: 10, open: false }, 'wkc3');
  ok('工作记录永久保存、只含自己', C.S.workRecs.filter(x => x.uid === p).length >= 8);
  C.tx(() => { C.S.meta.timeOffset = 0; });
}

{ // 通知：点一条就读那一条
  const t = C.register({ username: 'nt_t', password: '123456', nickname: 'T' }), f1 = C.register({ username: 'nt_a', password: '123456', nickname: 'A' }), f2 = C.register({ username: 'nt_b', password: '123456', nickname: 'B' });
  C.toggleFollow(f1, t); C.toggleFollow(f2, t); const ns = C.S.notifications[t] || []; const one = ns[0];
  if (one) C.readNotifs(t, one.id);
  ok('通知：点一条只读那一条，其他还是未读', ns.length >= 2 && ns.find(x => x.id === one.id).read === true && ns.filter(x => x.id !== one.id).every(x => !x.read), ns.length);
}

{ // ===== 克拉银行 =====
  const SUP = C.findUser('adminyue').id; const b1 = C.register({ username: 'bk_a', password: '123456', nickname: 'Saver' }); const W = () => C.S.users[b1].rmCents;
  const dayMs = 86400000; const setT = ms => C.tx(() => { C.S.meta.timeOffset += ms - C.now(); });
  const ymd0 = C.mytYmd(C.now()); const start = (() => { const [y, m, d] = ymd0.split('-').map(Number); return Date.UTC(y, m - 1, d) - 8 * 3600000; })(); // 今天马来西亚 00:00
  const at = (day, h) => setT(start + day * dayMs + h * 3600000); at(1, 1);
  C.adminAdjust(SUP, b1, 'rm', 500000, '银行测试', 'bkadj1'); const w0 = W();
  ok('银行：低于 RM10 不能存', throws(() => C.bankDeposit(b1, 999, 'bk1'), 'BANK_MIN') === true);
  ok('银行：钱包不够不能存', throws(() => C.bankDeposit(b1, w0 + 100, 'bk2'), 'INSUFFICIENT_RM') === true);
  ok('银行：零 / 负数不能存取', throws(() => C.bankWithdraw(b1, 0, 'bk3'), 'BAD_AMOUNT') === true && throws(() => C.bankDeposit(b1, -1000, 'bk4'), 'BAD_AMOUNT') === true);
  C.bankDeposit(b1, 50000, 'bk5'); C.bankDeposit(b1, 50000, 'bk5'); ok('银行：存入 RM500 → 钱包少 RM500、活期 RM500；同一个请求重复送出只算一次', W() === w0 - 50000 && C.bankView(b1).demand.bal === 50000);
  C.bankWithdraw(b1, 10000, 'bk6'); ok('银行：取出 RM100 回钱包', W() === w0 - 40000 && C.bankView(b1).demand.bal === 40000);
  ok('银行：活期余额不够不能取', throws(() => C.bankWithdraw(b1, 40001, 'bk7'), 'BANK_LOW') === true);
  ok('银行：钱包账单有记录（分类 bank），不算 VIP 消费', C.S.ledger.filter(e => e.userId === b1 && e.cat === 'bank').length === 2 && C.vipSpend(b1) === 0);
  at(2, 1); C.bankSettle(); ok('银行：当天存入当天就计息；当天取出会降低计息余额（RM500 存、RM100 取 → 按 RM400 算 = RM0.80）', C.bankView(b1).demand.bal === 40080 && C.bankView(b1).interest === 80);
  
  at(3, 1); C.bankSettle(); ok('银行：复利 + 不足 1 sen 的尾数留着：RM400.80 × 0.2% = RM0.8016 → 入账 RM0.80，尾数 0.16 sen 留着', C.bankView(b1).demand.bal === 40160 && C.bankView(b1).demand.frac === 160000);
  C.bankSettle(); C.bankSettle(); ok('银行：同一天重复结算不会多给利息', C.bankView(b1).demand.bal === 40160);
  at(4, 1); C.bankSettle();
  at(10, 1); C.bankSettle(); { let bal = 40240, frac = 480000; for (let i = 0; i < 6; i++) { const t = bal * 2000 + frac; bal += Math.floor(t / 1e6); frac = t % 1e6; } ok('银行：离线 6 天，回来一次补齐 6 天复利，分毫不差', C.bankView(b1).demand.bal === bal && C.bankView(b1).demand.frac === frac, [C.bankView(b1).demand.bal, bal]); }
  ok('银行：利息留在银行，不会进钱包', W() === w0 - 40000);
  // 定期
  C.bankFixedOpen(b1, 7, 100000, 'bkf7'); ok('定期：同一种期限只能有一笔', throws(() => C.bankFixedOpen(b1, 7, 10000, 'bkf7b'), 'FIXED_TERM_TAKEN') === true);
  C.bankFixedOpen(b1, 15, 100000, 'bkf15'); C.bankFixedOpen(b1, 30, 100000, 'bkf30'); C.bankFixedOpen(b1, 90, 10000, 'bkf90');
  ok('定期：四种期限各一笔，从钱包扣本金', C.bankView(b1).fixed.length === 4 && W() === w0 - 40000 - 310000);
  ok('定期：没有「追加本金」这个动作，只能开新的（同期限被挡）', typeof C.bankFixedAdd === 'undefined');
  C.adminBankCfg(SUP, { fixedMicro: { 30: 9000 }, demandMicro: 2000 }, 'bkc1'); ok('定期：后台改利率，已经存在的定期照旧用开户时的利率', C.bankView(b1).fixed.find(f => f.term === 30).micro === 5000 && C.S.bank.cfg.fixedMicro[30] === 9000 && C.S.bank.cfgLog[0].admin === SUP);
  C.adminBankCfg(SUP, { fixedMicro: { 30: 5000 } }, 'bkc2');
  const f7 = C.bankView(b1).fixed.find(f => f.term === 7); const demandBefore = C.bankView(b1).demand.bal;
  { const fo = C.S.bank.accts[b1].fixed.find(f => f.id === f7.id); at(11, 1); C.bankSettle(); ok('定期：存入当天就开始计息（当天过完 00:00 就有第 1 天利息），7 天期第 7 天过完到期', fo.days.length === 1 && fo.int === 300 && fo.v2 === 1, [fo.days, fo.endDay]); }
  for (let d = 12; d <= 19; d++) { at(d, 1); C.bankSettle(); }
  { const fx = C.S.bank.accts[b1].fixed.find(f => f.id === f7.id); let bal = 100000, frac = 0; for (let i = 0; i < 7; i++) { const t = bal * 3000 + frac; bal += Math.floor(t / 1e6); frac = t % 1e6; }
    ok('定期：7 天到期 → 整整 7 天 0.3% 复利，自动转入活期并关闭', fx.status === 'matured' && fx.days.length === 7 && fx.int === bal - 100000, [fx.status, fx.days.length, fx.int, bal - 100000]);
    ok('定期：到期通知用实际金额', JSON.stringify(C.S.notifications[b1][0].text).includes('RM' + (bal / 100).toFixed(2)) && JSON.stringify(C.S.notifications[b1][0].text).includes('已到期'));
    ok('定期：到期释放名额，可以再开 7 天', !!C.bankFixedOpen(b1, 7, 10000, 'bkf7c').ok); }
  { const f15 = C.S.bank.accts[b1].fixed.find(f => f.term === 15 && f.status === 'active'); const n = f15.days.length; const wB = W();
    let bal = 100000, frac = 0; for (let i = 0; i < n; i++) { const t = bal * 2000 + frac; bal += Math.floor(t / 1e6); frac = t % 1e6; }
    const r = C.bankFixedEarly(b1, f15.id, 'bke1');
    ok(`定期提前取出：按活期利率把已计息的 ${n} 天重算（不是直接退定期余额），退回钱包`, r.payout === bal && W() === wB + bal && r.adj === (bal - 100000) - f15.int && r.adj < 0, r);
    ok('定期提前取出：留下「利息调整」和「提前取出」两笔流水，原本的利息记录不删', C.S.bank.log.some(e => e.type === 'fixed_adjust' && e.acct === f15.id) && C.S.bank.log.some(e => e.type === 'fixed_early' && e.acct === f15.id) && C.S.bank.log.filter(e => e.type === 'interest' && e.acct === f15.id).length === n); }
  // 小金库
  const vids = []; for (let i = 0; i < 5; i++) vids.push(C.bankVaultOpen(b1, '基金' + i, 'bkv' + i).id);
  ok('小金库：最多 5 个', throws(() => C.bankVaultOpen(b1, '第六个', 'bkv6'), 'VAULT_FULL') === true);
  C.bankVaultIn(b1, vids[0], 20000, 'bkvi'); C.bankVaultOut(b1, vids[0], 5000, 'bkvo'); ok('小金库：存入 / 取出（跟钱包往来）', C.bankView(b1).vaults[0].bal === 15000);
  ok('小金库：有余额不能删', throws(() => C.bankVaultClose(b1, vids[0], 'bkvc0'), 'VAULT_NOT_EMPTY') === true);
  C.bankVaultClose(b1, vids[4], 'bkvc4'); ok('小金库：空的可以删，删了可以再开一个，记录保留', C.bankView(b1).vaults.length === 4 && !!C.bankVaultOpen(b1, '旅行基金', 'bkv7').ok && C.S.bank.log.some(e => e.type === 'vault_close' && e.acct === vids[4]));
  C.bankVaultRename(b1, vids[0], '生日基金', 'bkvr'); at(21, 1); C.bankSettle(); at(22, 1); C.bankSettle();
  ok('小金库：跟活期同利率计息，存入当天就算（三天：RM150 → RM150.30 → RM150.60 → RM150.90）', C.bankView(b1).vaults.find(v => v.id === vids[0]).bal === 15090 && C.bankView(b1).vaults.find(v => v.id === vids[0]).name === '生日基金');
  { const v = C.bankView(b1); ok('银行：总资产 = 活期 + 定期 + 小金库（利息不重复计算）', v.total === v.demand.bal + v.fixed.reduce((a, f) => a + f.bal, 0) + v.vaults.reduce((a, x) => a + x.bal, 0)); }
  { const st = C.bankAdminStats(); ok('后台：全平台统计（总额 / 利息 / 用户数 / 有效定期）', st.total > 0 && st.interestAll > 0 && st.users >= 1 && st.fixedN >= 1 && st.runs.length > 0); }
  ok('后台：只有 Super Admin 能改银行设定', throws(() => C.adminBankCfg(b1, { demandMicro: 9999 }, 'bkc9'), 'NO_PERMISSION') === true);
  C.adminBankCfg(SUP, { on: false }, 'bkc3'); ok('后台：关闭银行后不能操作', throws(() => C.bankDeposit(b1, 10000, 'bkoff'), 'BANK_CLOSED') === true); C.adminBankCfg(SUP, { on: true }, 'bkc4');
  C.tx(() => { C.S.meta.timeOffset = 0; });
}

{ // ===== 任务中心 =====
  const SUP = C.findUser('adminyue').id; const dayMs = 86400000; const setT = ms => C.tx(() => { C.S.meta.timeOffset += ms - C.now(); });
  const g = C.S.guilds.find(x => x.status === 'active'); const leader = g.leader; const mem = Object.keys(C.S.users).filter(id => (C.guildOf(id) || {}).id === g.id && id !== leader);
  const m1 = mem[0], m2 = mem[1]; const outsider = C.register({ username: 'tk_out', password: '123456', nickname: 'Out' });
  const ymd0 = C.mytYmd(C.now()); const start = (() => { const [y, m, d] = ymd0.split('-').map(Number); return Date.UTC(y, m - 1, d) - 8 * 3600000; })(); const at = (day, h) => setT(start + day * dayMs + h * 3600000); at(1, 2);
  const others = Object.keys(C.S.users).filter(id => id !== m1 && id !== m2).slice(0, 4);
  const t1 = C.adminTaskSave(SUP, { name: { zh: '私信 2 位用户', en: 'Message 2 users' }, cat: 'daily', metric: 'dm', target: 2, rewards: [{ type: 'rm', amount: 500 }, { type: 'hostExp', amount: 1000 }] }, 'tk1').id;
  ok('任务：只有 Super Admin 能建官方任务', throws(() => C.adminTaskSave(m1, { name: 'x', cat: 'daily', metric: 'dm', target: 1, rewards: [{ type: 'rm', amount: 1 }] }, 'tkx'), 'NO_PERMISSION') === true);
  ok('任务：没加入公会的人看不到任务，也不能领', C.taskView(outsider).list.length === 0 && throws(() => C.taskClaim(outsider, t1, 'tko'), 'NOT_ELIGIBLE') === true);
  ok('任务：未完成不能领', throws(() => C.taskClaim(m1, t1, 'tk2'), 'TASK_NOT_DONE') === true);
  C.sendDm(m1, others[0], 'hi'); C.sendDm(m1, others[1], 'hi'); C.sendDm(m1, others[1], 'again');
  { const st = C.taskView(m1).list.find(x => x.def.id === t1); ok('任务：进度用真实私信数据（2 位不同用户）', st.raw === 2 && st.can, st.raw); }
  const rm1 = C.S.users[m1].rmCents, ex1 = C.S.users[m1].hostExp || 0; C.taskClaim(m1, t1, 'tk3'); C.taskClaim(m1, t1, 'tk3');
  ok('任务：领到克拉金；同一个请求送两次只发一次', C.S.users[m1].rmCents === rm1 + 500);
  ok('任务：主播积分遵守每日上限（不会因为任务奖励 1000 就绕过升级机制）', (C.S.users[m1].hostExp || 0) - ex1 === C.S.tasks2.cfg.hostExpDailyCap, (C.S.users[m1].hostExp || 0) - ex1);
  ok('任务：已领取不能再领', throws(() => C.taskClaim(m1, t1, 'tk4'), 'ALREADY_CLAIMED') === true);
  const t2 = C.adminTaskSave(SUP, { name: '限量 1 名', cat: 'weekly', metric: 'dm', target: 1, slots: 1, rewards: [{ type: 'coin', amount: 300 }] }, 'tk5').id; C.sendDm(m2, others[2], 'yo');
  C.taskClaim(m1, t2, 'tk6'); ok('任务：名额满了，后来的人显示「名额已满」', C.taskView(m2).list.find(x => x.def.id === t2).full && throws(() => C.taskClaim(m2, t2, 'tk7'), 'TASK_FULL') === true);
  const t3 = C.adminTaskSave(SUP, { name: '指定 UID', cat: 'growth', metric: 'dm', target: 1, aud: { type: 'uids', ids: [m2] }, rewards: [{ type: 'coin', amount: 10 }] }, 'tk8').id;
  ok('任务：开放对象「指定 UID」只有那个人看得到', !C.taskView(m1).list.some(x => x.def.id === t3) && C.taskView(m2).list.some(x => x.def.id === t3));
  ok('任务：没有任务的分类会自动隐藏', C.taskView(m1).cats.every(c => C.taskView(m1).list.some(x => x.def.cat === c)) && !C.taskView(m1).cats.includes('limited'));
  // 自动发放：m2 今天完成 t1 但没领 → 隔天 00:00 后自动发
  C.sendDm(m2, others[3], 'a'); C.sendDm(m2, others[0], 'b'); const rm2 = C.S.users[m2].rmCents; at(2, 1); C.tasksSettle();
  ok('任务：每日任务完成没领 → 隔天自动发放，记录标明自动', C.S.users[m2].rmCents === rm2 + 500 && C.S.tasks2.claims.some(c => c.taskId === t1 && c.uid === m2 && c.auto));
  C.tasksSettle(); ok('任务：重复结算不会重复发', C.S.tasks2.claims.filter(c => c.taskId === t1 && c.uid === m2).length === 1);
  ok('任务：新的一天重新开始（昨天的进度不算今天）', C.taskView(m1).list.find(x => x.def.id === t1).raw === 0 && !C.taskView(m1).list.find(x => x.def.id === t1).claimed);
  C.sendDm(m1, others[2], 'x'); C.sendDm(m1, others[3], 'y'); { const r = C.taskClaimAll(m1, 'tkall'); ok('任务：一键领取（官方任务 + 原本的每日主播任务一起）', r.n >= 1 && C.S.tasks2.claims.some(c => c.taskId === t1 && c.uid === m1 && c.key === C.mytYmd(C.now()))); }
  // 公会会长任务
  C.adminAdjust(SUP, leader, 'rm', 1000000, 'tk', 'tkadj'); const lrm = C.S.users[leader].rmCents; const members = Object.keys(C.S.users).filter(id => (C.guildOf(id) || {}).id === g.id).length;
  const spec = { name: '公会冲刺', metric: 'dm', target: 1, rewards: [{ type: 'rm', amount: 1000 }], start: C.now(), end: C.now() + 3 * dayMs };
  ok('公会任务：一般成员不能发布', throws(() => C.guildTaskCreate(m1, spec, 'gt0'), 'NOT_GUILD_LEADER') === true);
  ok('公会任务：不能发装扮 / 主播积分', throws(() => C.guildTaskCreate(leader, Object.assign({}, spec, { rewards: [{ type: 'hostExp', amount: 10 }] }), 'gt1'), 'GUILD_REWARD_TYPE') === true);
  ok('公会任务：预算不够不能发布', throws(() => C.guildTaskCreate(leader, Object.assign({}, spec, { rewards: [{ type: 'rm', amount: 99999999 }] }), 'gt2'), 'BUDGET_SHORT') === true);
  const gt = C.guildTaskCreate(leader, spec, 'gt3'); ok('公会任务：不限名额 → 按成员人数预扣预算（' + members + ' 人 × RM10）', C.S.users[leader].rmCents === lrm - members * 1000 && gt.budget.rm === members * 1000);
  C.sendDm(m2, others[1], 'g'); const rm3 = C.S.users[m2].rmCents; C.taskClaim(m2, gt.id, 'gt4'); ok('公会任务：成员完成后领到奖励（从预算出，不再扣会长）', C.S.users[m2].rmCents === rm3 + 1000 && C.S.users[leader].rmCents === lrm - members * 1000);
  ok('公会任务：其他公会 / 没公会的人看不到', !C.taskView(outsider).list.some(x => x.def.id === gt.id));
  C.guildTaskEnd(leader, gt.id, 'gt5'); { const paid = C.S.tasks2.claims.filter(c => c.taskId === gt.id).length; ok('公会任务：结束时先自动发给已完成的人，没用完的预算退回会长（发出 ' + paid + ' 份）', paid >= 1 && C.S.users[leader].rmCents === lrm - paid * 1000 && C.S.tasks2.defs.find(d => d.id === gt.id).budget.refunded && C.S.tasks2.defs.find(d => d.id === gt.id).status === 'ended'); }
  C.tx(() => { C.S.meta.timeOffset = 0; });
}

{ // ===== 红包 =====
  const SUP = C.findUser('adminyue').id; const mk = n => C.register({ username: 'hb_' + n, password: '123456', nickname: 'HB' + n }); const S0 = mk('s'), ps = [1, 2, 3, 4, 5].map(mk);
  const room = C.S.rooms.find(r => r.status === 'open' && !r.pwHash); const rid = room.id; [S0, ...ps].forEach(u => C.enterRoom(u, rid)); C.adminAdjust(SUP, S0, 'coin', 100000, 'hb', 'hbadj'); const coins = u => C.S.users[u].coins;
  const setT = ms => C.tx(() => { C.S.meta.timeOffset += ms - C.now(); }); const base = C.now();
  const giftSpent0 = C.S.users[S0].giftSpent || 0, ledgerCats = () => new Set(C.S.ledger.filter(e => e.userId === S0).map(e => e.cat));
  ok('红包：钱不够不能发', throws(() => C.hbSend(ps[0], rid, 'normal', 1000, 5, '', false, 'hb0'), 'INSUFFICIENT_COINS') === true);
  ok('红包：普通红包人数不能多过金额（每份至少 1 币币）', throws(() => C.hbSend(S0, rid, 'normal', 3, 5, '', false, 'hb1'), 'HB_BAD_COUNT') === true);
  const c0 = coins(S0); const h1 = C.hbSend(S0, rid, 'normal', 1003, 5, '', false, 'hb2').id; const p1 = () => C.S.hb.packets.find(p => p.id === h1);
  ok('红包：发送时一次扣足金额，祝福语预设「大吉大利，今晚吃鸡」', coins(S0) === c0 - 1003 && p1().wish === '大吉大利，今晚吃鸡');
  ok('红包：拼手气随机分配，5 份加起来刚好 1003，每份至少 1', p1().shares.length === 5 && p1().shares.every(x => x >= 1) && p1().shares.reduce((a, b) => a + b) === 1003, p1().shares);
  { let okR = true, diff = false; for (let k = 0; k < 300; k++) { const n = 2 + (k % 60), tot = n + (k * 37) % 5000; const sp = C.hbSplit('normal', tot, n).shares; if (sp.length !== n || sp.some(x => !(x >= 1)) || sp.reduce((a, b) => a + b) !== tot) okR = false; if (new Set(sp).size > 1) diff = true; }
    const sp6 = C.hbSplit('666', 10000, 20); okR = okR && sp6.shares[sp6.king] === 666 && sp6.shares.reduce((a, b) => a + b) === 10000 && sp6.shares.every(x => x >= 1);
    ok('红包：拼手气 300 次随机测试都不会少于 1、总数不变；666 锦鲤固定 666', okR && diff); }
  ok('红包：同一个房间同时只能有一个红包', throws(() => C.hbSend(S0, rid, 'normal', 100, 2, '', false, 'hb3'), 'HB_ROOM_BUSY') === true);
  ok('红包：不在房间里不能领', throws(() => C.hbClaim(C.register({ username: 'hb_out', password: '123456', nickname: 'Out' }), h1, 'hbo'), 'HB_NOT_IN_ROOM') === true);
  const b1 = coins(ps[0]); C.hbClaim(ps[0], h1, 'hc1'); C.hbClaim(ps[0], h1, 'hc1'); ok('红包：领取马上到账；同一个请求送两次只领一次', coins(ps[0]) === b1 + p1().claims[0].amt && p1().claims.length === 1);
  ok('红包：每人每个红包只能领一次', throws(() => C.hbClaim(ps[0], h1, 'hc2'), 'HB_CLAIMED') === true);
  C.hbClaim(S0, h1, 'hc3'); setT(base + 301000); C.hbSettle();
  { const p = p1(); const self = p.claims.find(c => c.uid === S0).amt; ok('红包：5 分钟到期，剩下的退回发送者', p.status === 'expired' && p.refund === 1003 - p.claims.reduce((a, c) => a + c.amt, 0) && coins(S0) === c0 - 1003 + self + p.refund);
    ok('红包：VIP 有效消费 = 发送 − 退款 − 自己领的', p.vipAmt === 1003 - p.refund - self); }
  C.hbSettle(); ok('红包：重复结算不会重复退款', C.S.ledger.filter(e => e.cat === 'hb_refund' && e.meta.hb === h1).length === 1);
  ok('红包：不计财富值、不抽成（送礼累计没变，只有 hb_ 帐目）', (C.S.users[S0].giftSpent || 0) === giftSpent0 && [...ledgerCats()].every(c => !/gift/.test(c)));
  // 66 红包：锦鲤 60%，其他平分 40%
  const h2 = C.hbSend(S0, rid, '66', 0, 5, '恭喜发财', false, 'hb4').id; const p2 = () => C.S.hb.packets.find(p => p.id === h2);
  ok('66 红包：没填金额用最低 100，锦鲤一份固定 66，其他 4 份随机分 34', p2().amount === 100 && p2().shares[p2().king] === 66 && p2().shares.filter((_, i) => i !== p2().king).reduce((a, b) => a + b) === 34);

  const got = []; for (let i = 0; i < 5; i++) got.push(C.hbClaim(ps[i], h2, 'h2c' + i)); ok('66 红包：领完立即结束，刚好一位锦鲤拿 66，金额全部发完', p2().status === 'done' && got.filter(g => g.king).length === 1 && got.find(g => g.king).amt === 66 && p2().refund === 0);
  ok('66 红包：自订金额不能低于 100', throws(() => C.hbSend(S0, rid, '66', 99, 5, '', false, 'hbm1'), 'HB_MIN') === true);
  ok('666 红包：自订金额不能低于 1,000', throws(() => C.hbSend(S0, rid, '666', 999, 5, '', false, 'hbm2'), 'HB_MIN') === true);
  ok('666 红包：锦鲤固定 666，1,000 币币最多 335 人（334 份 + 锦鲤）', !!C.hbSplit('666', 1000, 335) && throws(() => C.hbSend(S0, rid, '666', 1000, 336, '', false, 'hbx2'), 'HB_BAD_COUNT') === true);
  ok('666 红包：人数太多（其他人分不到 1 币币）不能发（最多 335 人）', throws(() => C.hbSend(S0, rid, '666', 0, 402, '', false, 'hbx'), 'HB_BAD_COUNT') === true);
  // 666 红包：锦鲤没人领到 → 已领取者里抽一位加发 600
  setT(C.now() + 1000); const h3 = C.hbSend(S0, rid, '666', 0, 10, '', false, 'hb5').id; const p3 = () => C.S.hb.packets.find(p => p.id === h3);
  const notKing = []; for (let i = 0; i < 10 && notKing.length < 2; i++) { if (i !== p3().king) notKing.push(i); } // 让两个人领到非锦鲤份
  C.tx(() => { const p = p3(); const k = p.king; p.shares.push(p.shares.splice(k, 1)[0]); p.king = p.shares.length - 1; }); // 测试用：把锦鲤份放到最后（只有两人领，所以锦鲤一定没人领到）
  const before = {}; [ps[0], ps[1]].forEach(u => { before[u] = coins(u); }); C.hbClaim(ps[0], h3, 'h3a'); C.hbClaim(ps[1], h3, 'h3b'); setT(C.now() + 301000); C.hbSettle();
  { const p = p3(); const w = p.second; ok('666 红包：锦鲤没人领到 → 从已领取者抽一位，额外加发锦鲤那一份 666，原本领的照样保留', !!w && w.amt === 666 && [ps[0], ps[1]].includes(w.uid) && coins(w.uid) === before[w.uid] + p.claims.find(c => c.uid === w.uid).amt + 666);
    ok('666 红包：只会有一位锦鲤，剩下的退回', !p.claims.some(c => c.king) && p.refund === 1000 - p.claims.reduce((a, c) => a + c.amt, 0) - 666); }
  setT(C.now() + 1000); const h4 = C.hbSend(S0, rid, '66', 0, 3, '', true, 'hb6').id; const p4 = () => C.S.hb.packets.find(p => p.id === h4);
  ok('红包：5 分钟后开启的红包，开启前不能领', throws(() => C.hbClaim(ps[0], h4, 'h4a'), 'HB_NOT_OPEN') === true && p4().endAt - p4().openAt === 300000);
  const c4 = coins(S0); setT(p4().endAt + 1000); C.hbSettle(); ok('红包：完全没人领 → 全额退款、不产生锦鲤', p4().refund === 100 && !p4().second && coins(S0) === c4 + 100);
  ok('红包：记录 / 帐单（发出、领取、二次中奖、退款都有钱包帐单）', ['hb_send', 'hb_recv', 'hb_king2', 'hb_refund'].every(cat => C.S.ledger.some(e => e.cat === cat)));
  // ===== 锦鲤称号 =====
  const H = 3600000; const near = (a, b) => Math.abs(a - b) < 2000; const inst = (u, id) => (C.S.inventory[u] || []).find(i => i.itemId === id && i.source === 'koi'); const klog = hid => (C.S.koiLog || []).filter(e => e.hb === hid);
  const kw = ps[got.findIndex(g => g.king)]; const kc = p2().claims.find(c => c.king);
  ok('锦鲤称号：66 红包锦鲤自动获得「幸运锦鲤」72 小时（从中奖时间算），有记录、有房间特效消息', !!inst(kw, 'tt_lucky') && near(inst(kw, 'tt_lucky').expiresAt, kc.at + 72 * H) && klog(h2).length === 1 && klog(h2)[0].kind === 'first' && (C.S.roomMsgs[rid] || []).some(m => m.kind === 'koi' && m.hb === h2 && m.uid === kw && m.amt === 66));
  ok('锦鲤称号：普通红包不产生称号', klog(h1).length === 0 && !(C.S.roomMsgs[rid] || []).some(m => m.kind === 'koi' && m.hb === h1));
  { const w = p3().second.uid; ok('锦鲤称号：666 二次抽中也发「天选锦鲤」168 小时', !!inst(w, 'tt_chosen') && klog(h3).length === 1 && klog(h3)[0].kind === 'second' && near(inst(w, 'tt_chosen').expiresAt, p3().second.at + 168 * H)); }
  C.hbSettle(); C.hbClaim(ps[0], h2, 'h2c0'); ok('锦鲤称号：重复结算 / 重复请求不会重复发、不会重复累加', klog(h2).length === 1 && klog(h3).length === 1 && near(inst(kw, 'tt_lucky').expiresAt, kc.at + 72 * H));
  const forceKing = (hid, i) => C.tx(() => { const p = C.S.hb.packets.find(x => x.id === hid); p.shares.splice(i, 0, p.shares.splice(p.king, 1)[0]); p.king = i; });
  const winAs = (u, type, tag) => { setT(C.now() + 1000); const other = ps.find(x => x !== u); const id = C.hbSend(S0, rid, type, 0, 2, '', false, 'kw' + tag).id; forceKing(id, 0); C.hbClaim(u, id, 'kwa' + tag); C.hbClaim(other, id, 'kwb' + tag); return id; };
  const e0 = inst(kw, 'tt_lucky').expiresAt; setT(C.now() + 10 * H); winAs(kw, '66', 1); ok('锦鲤称号：还没到期又中 → 在原到期时间上再加 72 小时', inst(kw, 'tt_lucky').expiresAt === e0 + 72 * H && (C.S.inventory[kw] || []).filter(i => i.itemId === 'tt_lucky').length === 1);
  const ch0 = inst(kw, 'tt_chosen'); const chE = Math.max(C.now() + 1000, ch0 ? ch0.expiresAt : 0) + 168 * H; winAs(kw, '666', 2); ok('锦鲤称号：两款各自计算，可以同时拥有', !!inst(kw, 'tt_lucky') && !!inst(kw, 'tt_chosen') && near(inst(kw, 'tt_chosen').expiresAt, chE), [inst(kw, 'tt_chosen').expiresAt - chE]);
  C.equip(kw, inst(kw, 'tt_lucky').instId); ok('锦鲤称号：佩戴幸运锦鲤', C.koiTitleOf(kw).id === 'tt_lucky');
  C.equip(kw, inst(kw, 'tt_chosen').instId); ok('锦鲤称号：同一时间只能佩戴一个（换成天选，幸运自动卸下）', C.koiTitleOf(kw).id === 'tt_chosen' && !inst(kw, 'tt_lucky').equipped);
  C.unequip(kw, inst(kw, 'tt_chosen').instId); ok('锦鲤称号：可以全部不佩戴', C.koiTitleOf(kw) === null);
  C.equip(kw, inst(kw, 'tt_lucky').instId); setT(inst(kw, 'tt_lucky').expiresAt + 1000); ok('锦鲤称号：到期自动卸下，不会自动换成另一个（天选还没到期）', C.koiTitleOf(kw) === null && !C.isExpired(inst(kw, 'tt_chosen')) && throws(() => C.equip(kw, inst(kw, 'tt_lucky').instId), 'EXPIRED') === true);
  winAs(kw, '66', 3); ok('锦鲤称号：过期后再中 → 从现在开始算 72 小时，记录永久保留', near(inst(kw, 'tt_lucky').expiresAt, C.now() + 72 * H) && C.S.koiLog.filter(e => e.uid === kw && e.title === 'tt_lucky').length === 3, [inst(kw, 'tt_lucky').expiresAt - C.now() - 72 * H, C.S.koiLog.filter(e => e.uid === kw).map(e => e.title)]);
  { setT(C.now() + 1000); const id = C.hbSend(S0, rid, '66', 0, 3, '', false, 'kwoff').id; forceKing(id, 2); C.hbClaim(ps[3], id, 'kwo1'); C.hbClaim(ps[4], id, 'kwo2'); C.leaveRoom(ps[3], rid); C.leaveRoom(ps[4], rid); C.tx(() => { C.S.users[ps[3]].online = false; C.S.users[ps[4]].online = false; });
    setT(C.now() + 301000); C.hbSettle(); const w = C.S.hb.packets.find(p => p.id === id).second.uid; ok('锦鲤称号：中奖者已经离开房间 / 离线，二次抽中照样发奖金和称号', !!inst(w, 'tt_lucky') && klog(id).length === 1 && klog(id)[0].kind === 'second'); }
  ok('锦鲤称号：不能购买（不在商城上架）', C.S.mall.filter(m => m.cat === 'title').every(m => !m.listed) && throws(() => C.buyDeco(ps[0], 'tt_lucky', 'd7', 'kbuy'), 'NOT_FOUND') === true);
  C.tx(() => { C.S.meta.timeOffset = 0; });
}

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
