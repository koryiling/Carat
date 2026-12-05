/* 中文 / English 全站切换 */
(function (G) {
  'use strict';
  const KEY = 'carat_lang';
  let lang = 'zh';
  try { lang = G.localStorage.getItem(KEY) || 'zh'; } catch (e) { /* ignore */ }
  const L = (zh, en) => (lang === 'en' ? en : zh);
  const T = o => (o == null ? '' : typeof o === 'string' ? o : (o[lang] || o.zh || o.en || ''));
  function setLang(l) { lang = l; try { G.localStorage.setItem(KEY, l); } catch (e) { /* ignore */ } document.documentElement.lang = l === 'en' ? 'en' : 'zh-CN'; }
  const ERR = {
    LOGIN_FAILED: ['用户名/ID 或密码错误', 'Wrong username/ID or password'],
    PW_DELETED: ['该账号密码已被管理员删除，请联系平台 Admin 重设密码', 'Password was deleted by Admin. Contact Admin to reset it'],
    BANNED: ['账号已被停用，请联系平台 Admin', 'Account suspended. Please contact Admin'],
    REG_CLOSED: ['注册暂未开放', 'Registration is closed'],
    BAD_USERNAME: ['用户名需 3–20 位字母、数字或下划线', 'Username: 3–20 letters, digits or _'],
    BAD_PASSWORD: ['密码至少 6 位', 'Password needs at least 6 characters'],
    USERNAME_TAKEN: ['用户名已被使用', 'Username already taken'],
    BIRTHDAY_LOCKED: ['生日填写后不可修改', 'Birthday cannot be changed once set'],
    BAD_GENDER: ['请选择性别', 'Please choose a gender'], BAD_DATE: ['日期无效', 'Invalid date'],
    XFER_SELF: ['不能转账给自己', 'You cannot transfer to yourself'], XFER_MIN: ['最低转账金额 RM0.01', 'Minimum transfer is RM0.01'], XFER_BLOCKED: ['你们之间有黑名单，无法转账', 'Transfer blocked (blacklist)'],
    XFER_OUT_OFF: ['你的转出功能已被暂停，请联系客服', 'Your outgoing transfers are disabled'], XFER_IN_OFF: ['对方暂时不能收款', 'This player cannot receive transfers right now'],
    XFER_MAX_PER: ['超过你的单笔转账上限', 'Above your per-transfer limit'], XFER_MAX_DAY: ['超过你今天的转账金额上限', 'Above your daily transfer limit'], XFER_MAX_COUNT: ['今天的转账次数已用完', 'Daily transfer count reached'],
    NOTE_TOO_LONG: ['备注最多 30 个字', 'Note: max 30 characters'], ACCOUNT_LOCKED: ['账户状态异常，无法交易', 'Account is restricted'],
    DC_ONLY: ['只有有效 DC 可以使用', 'DC only'], DC_PAUSED: ['你的 DC 资格已暂停，暂时不能代充', 'Your DC status is paused'], DC_SELF: ['不能给自己的账户代充', 'You cannot top up your own account'],
    DC_QUOTA_LOW: ['代充额度不足', 'Not enough top-up quota'], DC_EXISTS: ['此玩家已经是 DC', 'Already a DC'], BAD_AMOUNT: ['金额不正确', 'Invalid amount'], HB_MIN: ['红包金额低于最低限额', 'Below the minimum amount'], BAD_STATUS: ['状态不正确', 'Invalid status'],
    INSUFFICIENT_RM: ['克拉金余额不足', 'Not enough Carat Gold (RM)'], INSUFFICIENT_COINS: ['币币余额不足', 'Not enough coins'],
    NOT_INTEGER: ['金额必须为整数', 'Amount must be an integer'], MIN_RECHARGE: ['低于最低充值金额', 'Below minimum top-up'],
    PACK_USED: ['该首充配套每人仅限一次', 'This first top-up pack is once per user'], PACK_MIN: ['首充配套单笔须超过 RM20', 'Pack must exceed RM20'],
    WITHDRAW_STEP: ['提现数量须为 600 币币的整数倍（600 币币 = RM1，舍入规则待确认）', 'Withdraw in multiples of 600 coins (600 = RM1; rounding rule pending)'],
    NO_RECIPIENT: ['请先选择送礼对象', 'Choose who to send to'], BOX_ONLY: ['该礼物只能从盲盒中开出', 'This gift only comes from blind boxes'], BAD_QTY: ['数量无效', 'Invalid quantity'], BLOCKED: ['对方（或其中一位）已将你拉黑', 'You are blocked by this user (or one of them)'],
    YOU_BLOCKED: ['你已拉黑对方，请先移出黑名单', 'You blocked this user. Unblock first'],
    NO_BACKPACK: ['背包礼物不足', 'Not enough backpack gifts'], NOT_FOUND: ['未找到', 'Not found'], BAD_DURATION: ['无效期限', 'Invalid duration'],
    EXPIRED: ['商品已过期', 'Item expired'], CODE_INVALID: ['兑换码无效', 'Invalid code'], CODE_DISABLED: ['兑换码已停用', 'Code disabled'],
    CODE_EXPIRED: ['兑换码已过期', 'Code expired'], CODE_NOT_FOR_YOU: ['此为专属兑换码，你无法领取', 'This code is exclusive to other users'],
    CODE_CLAIMED: ['你已领取过此兑换码', 'You already claimed this code'], CODE_SOLD_OUT: ['兑换码已领完', 'Code fully claimed'],
    REASON_REQUIRED: ['请填写操作原因', 'Reason is required'], PENDING_FEATURE: ['该功能待确认，已在系统设置中关闭', 'Pending feature — disabled in settings'],
    ALREADY_REVERSED: ['该交易已冲正', 'Already reversed'], PLATFORM_BUDGET: ['平台余额不足', 'Platform balance insufficient'],
    REWARD_BUDGET: ['超出平台奖励预算', 'Exceeds platform reward budget'], ALREADY_SETTLED: ['该周期已结算', 'Period already settled'], NO_TIER: ['未达到奖励档位', 'No reward tier reached'],
    ALREADY_IN_GUILD: ['每人仅能加入一个公会', 'You can only be in one guild'], ALREADY_APPLIED: ['已提交申请，请等待审核', 'Already applied, awaiting review'],
    EMPTY: ['内容不能为空', 'Cannot be empty'], NO_PERMISSION: ['没有权限', 'No permission'], NOT_IN_GUILD: ['你不在公会中', 'Not in a guild'],
    LEADER_CANNOT_EXIT: ['会长不能直接退出，请先联系 Admin 转让', 'Leader cannot exit; contact Admin to transfer'], BAD_ROLE: ['角色无效', 'Invalid role'],
    GUILD_ONLY: ['任务中心仅公会成员可用', 'Task center is for guild members only'], TASK_CLAIMED: ['奖励已领取', 'Already claimed'], TASK_INCOMPLETE: ['任务未完成', 'Task not complete'],
    GOLDEN_CLOSED: ['黄金萝卜田还没开放', 'The golden field is not open yet'],
    BAD_THRESHOLDS: ['门槛需 5 个、由小到大的正整数', 'Need 5 increasing positive whole numbers'],
    NOT_HOST: ['加入公会后才是主播', 'Join a guild to become a host'],
    TASK_NOT_DONE: ['任务还没完成', 'Task not finished yet'],
    ALREADY_CLAIMED: ['已经领取过了', 'Already claimed'],
    BAD_ROOM_PW: ['房间密码需 4–8 位数字', 'Room password must be 4–8 digits'],
    BAD_NAME: ['名称需 1–20 个字', 'Name must be 1–20 characters'],
    DWW_CLOSED: ['本轮已停止下注，这一注没有成功', 'Betting has closed for this round — that bet did not go through'],
    NOT_ADMIN: ['该账号不是管理员', 'This account is not an admin'], ADMIN_SUSPENDED: ['管理员权限已暂停', 'Admin access is suspended'], 
    GIFT_UNAVAILABLE: ['该礼物已下架', 'This gift is not available'], BOX_BACKPACK_PENDING: ['背包盲盒的赠送规则待确认', 'Sending boxes from the backpack is pending'],
    GUILD_ROOM: ['公会旗下房间由公会自行管理', 'Guild rooms are managed by their guild'], GUILD_ROOM_SCOPE: ['公会房间不能授权给房间管理员角色', 'Guild rooms cannot be assigned to a Room Admin'],
    NOT_GUILD_LEADER: ['该用户不是任何公会的会长', 'This user does not lead a guild'], LAST_SUPER: ['至少保留一名 Super Admin', 'At least one Super Admin must remain'], NO_ROLE: ['请至少选择一个角色', 'Choose at least one role'],
    BOX_LOCKED: ['盲盒及其奖品本轮不可修改', 'The blind box and its prizes are locked this round'], IMAGE_REQUIRED: ['请上传静态图片', 'Please upload a static image'], BAD_CAT: ['分类无效', 'Invalid category'],
    REWARD_UNAVAILABLE: ['该奖励类型尚未开放', 'This reward type is not available yet'], BAD_REWARD: ['奖励配置无效（请选择物品）', 'Invalid reward (choose an item)'], NO_REWARD: ['请至少添加一个奖励', 'Add at least one reward'],
    BAD_CODE: ['兑换码只能包含 3–24 位字母、数字、- 或 _', 'Codes are 3–24 letters, digits, - or _'], CODE_EXISTS: ['兑换码已存在', 'Code already exists'], ALREADY_HANDLED: ['已处理过', 'Already handled'], BAD_OP: ['操作无效', 'Invalid operation'],
    BAD_FILE: ['文件格式不支持', 'Unsupported file type'],
    FM_NAME_BAD: ['粉丝牌名称为 1–6 个中英文或数字，不能有符号', 'Fan medal name: 1–6 letters, digits or Chinese characters, no symbols'], FM_NAME_TAKEN: ['这个粉丝牌名称已被使用', 'This fan medal name is taken'],
    SIM_INSUFFICIENT: ['模拟币不足', 'Not enough sim coins'], SIM_GIFT: ['夺宝奖品为测试奖品，暂不可赠送', 'Treasure prizes are test items and cannot be sent yet'], GAME_CLOSED: ['游戏暂未开放', 'Game is closed'], NO_CHEST: ['没有可开启的藏宝箱', 'No chest to open'], TREASURE_CLOSED: ['该夺宝已结束', 'This treasure hunt has ended'], NO_GEMS: ['克拉宝石不足', 'Not enough Carat Gems'], TR_OVER: ['超过本轮剩余所需的宝石数量', 'More than this round still needs'], ALREADY_PERM: ['你已经永久拥有这款装饰', 'You already own this permanently'], BAD_TIME: ['时间设置无效', 'Invalid time range'],
    SELF: ['不能对自己操作', 'Not allowed on yourself'], TOO_LONG: ['内容过长', 'Too long'], ALREADY_REPORTED: ['你已举报，等待审核', 'Already reported'],
    SEAT_BUSY: ['该麦位已有人或已锁定', 'Seat taken or locked'], FIELD_LOCKED: ['该字段不可修改', 'This field cannot be edited'], VIP_ONLY: ['VIP 专属功能', 'VIP only'],
    VIDEO_TOO_LONG: ['视频最长 30 秒', 'Video must be 30s or shorter'], FILE_TOO_BIG: ['文件过大（原型限制 3MB）', 'File too large (prototype limit 3MB)'],
    STORAGE_FULL: ['本地存储已满，请删除部分图片或重置演示数据', 'Local storage full — remove media or reset demo data']
  };
  function errMsg(e) {
    const code = e && (e.code || e.message);
    if (e && e.name === 'QuotaExceededError') return L(...ERR.STORAGE_FULL);
    const m = ERR[code]; return m ? L(m[0], m[1]) : (L('操作失败：', 'Failed: ') + (code || e));
  }
  G.CaratI18n = { get lang() { return lang; }, L, T, setLang, errMsg };
})(window);
