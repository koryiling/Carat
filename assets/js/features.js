/* 功能清单：已完成 / 模拟 / 待确认（用户端与 Admin 共用） */
(function () {
  'use strict';
  const L = (...a) => window.CaratI18n.L(...a);
  const DONE = [
    ['底部严格 4 个 Tab：首页 / 聊天与好友 / 动态 / 我', 'Exactly 4 tabs: Home / Chats / Moments / Me'],
    ['登录：欢迎页 1.5 秒、用户名/ID、密码、记住我、忘记密码（提交给 Admin）', 'Login: 1.5s splash, username/ID, password, remember me, forgot password → Admin'],
    ['连续 10 天未登录需重新登录', 'Re-login after 10 days of inactivity'],
    ['首次登录填写性别与生日月日；生日不可修改、不显示年份', 'First login: gender + birthday (month/day), locked, no year'],
    ['首页仅房间卡片（封面/厅名/人数），点击进入；申请开房由 Admin 审核', 'Home shows room cards only; room requests reviewed by Admin'],
    ['房间固定 9 麦位、独立文字公屏；房主任免房管、邀请上麦/抱下麦/锁麦/闭麦', '9 seats, per-room text chat; owner appoints mods, invites/removes/locks/mutes'],
    ['礼物面板（热门/应援/特效/豪华/背包）与送礼特效；可送给自己（计入财富等级与 VIP）、可多选 / 全麦一次送多人（整笔原子交易）', 'Gift panel; gift yourself (counts toward level & VIP) or many people at once (atomic)'],
    ['双钱包：新用户 RM150 / 0 币币；RM1 = 300；600 币币 = RM1；整数存储，禁止负余额', 'Dual wallet: RM150/0; RM1=300; 600=RM1; integer amounts, no negatives'],
    ['礼物 100% 扣款 / 70% 收礼 / 30% 平台；奖励只从平台 30% 支出', 'Gifts: 100% / 70% / 30%; rewards from platform 30% only'],
    ['首充三档每档每人一次，+RM3 返现，赠币不计充值流水', 'Three first packs, once each, +RM3 cashback, bonus not counted'],
    ['账单只追加、唯一交易 ID、按类别筛选与合计，区分礼物原价与实际入账', 'Append-only ledger, unique IDs, filters & totals, face vs credited'],
    ['幂等请求 ID 防重复提交；兑换码每人一次、不超领', 'Idempotent request IDs; codes once per user, never over-claimed'],
    ['商城 7 类商品，永久/7天/30天；首次装备才计时、卸下暂停、到期失效', 'Mall: 7 categories; timer starts on equip, pauses, expires'],
    ['聊天：关键词搜索、置顶、归档、单删、批量删（确认不可恢复）、手机右滑', 'Chat: search, pin, archive, delete, batch delete, swipe'],
    ['Following / Followers / Blacklist；点击头像进入主页', 'Following / Followers / Blacklist; tap avatar for profile'],
    ['动态：照片或 ≤30 秒视频、@通知、All/Friends/Pinned、Like/Bad/评论/举报、删除', 'Moments: photos or ≤30s video, @mentions, filters, like/bad/comment/report/delete'],
    ['举报 → Admin 下架 → 弹窗通知违规用户；动态浏览日志仅 Admin 可见', 'Report → Admin takedown → popup; view logs Admin-only'],
    ['访客：普通用户仅最新一条模糊；VIP 完整记录；与动态浏览严格分离', 'Visitors: blurred latest for regular, full for VIP; separate from moment views'],
    ['等级只计送礼消费，每 20 级换色，显示距下一级', 'Level counts gifts sent only; colour every 20 levels'],
    ['他人主页：资料、在线状态、所在房间可进入、照片墙、礼物展示柜；好友/粉丝数仅本人可见', 'Profiles: info, online, current room, photos, cabinet; counts private'],
    ['公会：创建 Admin 审核、加入公会审核、每人一个、四级角色、退出立即批准或暂缓', 'Guilds: Admin-approved creation, guild-approved joining, one per user, roles, exit flow'],
    ['公会流水、排行榜、距下一档、已发奖励；任务中心仅公会成员', 'Guild flow, ranking, next tier, paid rewards; tasks for members only'],
    ['独立 Admin 后台：独立登录与角色权限、敏感操作需原因并写入审计', 'Separate Admin with own login, roles, reasons & audit log'],
    ['盲盒礼物「甜趣日常」100 币币：按公示概率开出 8 个小兔礼物；头像挂件 60 秒、金币掉落、爱心升空、1314 甜蜜童话 8 秒全屏 + 全站飘屏；公屏显示价值', 'Blind box Sweet Daily (100): 8 bunny prizes by published odds, pendant / coin rain / hearts / 8s fairytale + broadcast'],
    ['官方吉祥物「克拉 Cara」表情包 18 张（12 表情 + 6 动作），房间公屏与私聊均可发送', 'Cara mascot sticker pack (18): send in rooms and DMs'],
    ['中文 / English 全站切换；手机/平板/桌面三种布局', 'Full zh/en switch; mobile/tablet/desktop layouts']
  ];
  const SIM = [
    ['全部数据存于浏览器 localStorage，无服务器；"原子交易"为本地模拟', 'All data in localStorage; atomic transactions simulated locally'],
    ['房间其他用户发言、私聊自动回复、你画我猜的猜词玩家均为模拟', 'Room chatter, DM replies and guessing players are bots'],
    ['无真实语音；无真实付款；无真实现金提现', 'No real voice, payments or cash-out'],
    ['密码仅简易哈希；无服务器鉴权、会话过期、速率限制、上传校验', 'Simple hash only; no server auth, rate-limits or upload validation'],
    ['大于 2.5MB 的视频仅本次会话可播放', 'Videos >2.5MB play only in the current session'],
    ['多标签页通过 storage 事件同步（可同时打开用户端与 Admin 观察效果）', 'Tabs sync via storage events (open user app + Admin side by side)'],
    ['Admin 可"模拟时间推进"以测试 10 天登录、商城到期与公会自动退出', 'Admin time-travel to test re-login, expiry and auto-exit']
  ];
  const PENDING = [
    ['提现 / 分账舍入规则（原型：提现须 600 倍数，收礼向下取整、余数归平台）', 'Rounding (prototype: withdraw in 600s, receiver floor)'],
    ['Delete Password 语义（原型：删除后无法登录，需 Admin 重设；不允许无密码登录）', 'Delete Password meaning (prototype: blocks login until reset)'],
    ['开放自助注册（私人圈子，原型默认开启，可在 Admin 关闭）', 'Self sign-up (on by default, toggle in Admin)'],
    ['首充礼物价值及入背包/直接赠送；背包礼物收礼方 70% 由平台承担', 'First-pack gift value & delivery; backpack gift funding'],
    ['等级曲线（示例：累计 500 × n²）', 'Level curve (sample 500 × n²)'],
    ['VIP 周期、门槛、计算口径与福利；隐身是否隐藏房间/访客记录', 'VIP period, thresholds, basis, perks; invisibility scope'],
    ['商城重复购买（原型累积时长）、赠送他人、声纹在文字房的用途', 'Mall repeat purchase, gifting, voiceprint use'],
    ['游戏具体玩法与经济规则（原型不产生交易）', 'Game rules & economy (no transactions)'],
    ['盲盒结算：收礼方按开出礼物价值的 70% 入账，平台 = 100 − 入账（开出 300 / 520 / 1314 时平台承担差额）', 'Blind box payout: recipient gets 70% of prize value; platform covers the difference on big prizes'],
    ['公会奖励比例、结算周期、流水口径、成员分配、奖励预算比例', 'Guild reward ratios, period, basis, split, budget %'],
    ['公会退出暂缓 3 天后自动批准', 'Auto-approve exit after 3-day deferral'],
    ['徽章、粉丝勋章、房间勋章的获取 / 升级 / 奖励规则', 'Badge & medal rules'],
    ['Admin 调整克拉金（默认关闭）；充值活动规则', 'Admin RM adjustment (off); top-up event rules'],
    ['异常交易判定阈值（原型：单笔 ≥ 50,000 币币、调整与冲正）', 'Anomaly thresholds (prototype: ≥50k, adjustments, reversals)']
  ];
  window.App = window.App || {};
  window.CaratFeatures = { DONE, SIM, PENDING };
  window.App.featureList = () => {
    const sec = (title, cls, list) => `<section class="card feat ${cls}"><h3>${title} <span class="tag">${list.length}</span></h3><ul>${list.map(([z, e]) => `<li>${L(z, e)}</li>`).join('')}</ul></section>`;
    return `<div class="feat-wrap">${sec('✅ ' + L('已完成（可交互）', 'Done (interactive)'), 'done', DONE)}${sec('◎ ' + L('模拟功能', 'Simulated'), 'sim', SIM)}${sec('⚠ ' + L('待确认（可配置示例）', 'Pending (configurable samples)'), 'pend', PENDING)}
      <section class="card feat"><h3>${L('正式版建议', 'Production notes')}</h3><p class="small">${L('后端采用 Java（Spring Boot）+ 关系型数据库 + WebSocket。服务端鉴权、密码哈希（bcrypt/argon2）、会话过期、上传校验、速率限制、交易幂等键与数据库事务均须在服务端实现；前端不可修改余额或读取被模糊的访客真实数据。', 'Backend: Java (Spring Boot) + RDBMS + WebSocket. Server auth, bcrypt/argon2, session expiry, upload validation, rate limits, idempotency keys and DB transactions must be server-side; the client can never change balances or read blurred visitor data.')}</p></section></div>`;
  };
})();
