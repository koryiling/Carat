/* =========================================================================
 * CARAT 克拉岛 · V1 原型数据层 (Prototype data layer)
 * -------------------------------------------------------------------------
 * ⚠ 模拟说明 / SIMULATION NOTICE
 *   - 全部数据保存在浏览器 localStorage，没有服务器。这不是生产安全机制。
 *   - "原子交易" 通过 tx(): 重新读取 → 在副本上计算 → 校验 → 一次性写回 模拟。
 *   - 生产环境须由 Java/Spring Boot 服务端 + 数据库事务 + 幂等键 + 鉴权实现。
 * 金额单位：克拉金 = 整数 RM 分 (cents)；币币 = 整数币。禁止负余额。
 * ========================================================================= */
(function (G) {
  'use strict';
  const KEY = 'carat_v1_state';
  const VERSION = 10;
  const memStore = {};
  const realLS = (() => {
    try { const t = '__c'; G.localStorage.setItem(t, t); G.localStorage.removeItem(t); return G.localStorage; }
    catch (e) { return null; }
  })();
  // G.CARAT_MEM（线上版由 cloud.js 打开）：读写都在本分页内存，浏览器存档只当下次打开的缓存
  const LS = {
    getItem: k => { if (!realLS || G.CARAT_MEM) { if (!(k in memStore) && realLS) { try { const v = realLS.getItem(k); if (v != null) memStore[k] = v; } catch (e) { /* ignore */ } } return k in memStore ? memStore[k] : null; } return realLS.getItem(k); },
    setItem: (k, v) => { if (!realLS || G.CARAT_MEM) { memStore[k] = String(v); if (realLS) { try { realLS.setItem(k, v); } catch (e) { /* 缓存满了不影响使用 */ } } return; } realLS.setItem(k, v); },
    removeItem: k => { delete memStore[k]; if (realLS) realLS.removeItem(k); }
  };

  const DAY = 86400000;
  let S = null;              // current state
  let lastRaw = null;        // 上次写入存储的内容（没变就不重新解析）
  const listeners = [];
  let seedClock = null;      // used only while seeding

  /* ---------- utilities ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  let fixedT = null; // 服务器与本机用同一个时间戳执行同一动作 → 生成相同的 id
  let skew = 0; // 本机时钟与服务器的差（线上版自动对时）
  function setClockSkew(ms) { skew = Math.round(+ms || 0); }
  const T0 = () => fixedT != null ? fixedT : Date.now() + skew;
  function withTime(ms, fn) { const p = fixedT; fixedT = ms; try { return fn(); } finally { fixedT = p; } }
  function now() { return seedClock != null ? seedClock : T0() + ((S && S.meta && S.meta.timeOffset) || 0); }
  let evSalt = null, evCtr = 0; // 事件里生成的 id：只看「时间 + 事件编号」，每台设备都一样
  function uid(prefix) {
    if (evSalt) return prefix + T0().toString(36).toUpperCase().slice(-6) + evSalt + (evCtr++).toString(36).toUpperCase();
    S.meta.seq = (S.meta.seq || 0) + 1;
    return prefix + T0().toString(36).toUpperCase().slice(-5) + S.meta.seq.toString(36).toUpperCase().padStart(4, '0');
  }
  function hashPw(pw) { // ⚠ 原型简易哈希，仅防止明文显示；生产必须使用 bcrypt/argon2 于服务端
    let h = 5381; for (let i = 0; i < pw.length; i++) h = ((h << 5) + h + pw.charCodeAt(i)) >>> 0;
    return 'h$' + h.toString(16);
  }
  class BizError extends Error { constructor(code, extra) { super(code); this.code = code; this.extra = extra; } }
  const fail = (code, extra) => { throw new BizError(code, extra); };
  const isInt = n => Number.isInteger(n);
  let rng = Math.random; // ⚠ 原型：前端随机。正式版须由服务端安全随机数抽取并留存抽奖记录
  function drawBox(boxKey) {
    const prizes = S.config.blindBoxes[boxKey].prizes; const sum = prizes.reduce((s, p) => s + p[1], 0);
    let r = rng() * sum; for (const [gid, w] of prizes) { r -= w; if (r < 0) return S.gifts.find(x => x.id === gid); }
    return S.gifts.find(x => x.id === prizes[prizes.length - 1][0]);
  }

  /* ---------- default configuration (可配置 / 部分待确认) ---------- */
  function defaultConfig() {
    return {
      newUserRmCents: 50000,           // 已确认：新用户 RM500.00 克拉金
      newUserCoins: 0,                 // 已确认
      coinsPerRm: 300,                 // 已确认：RM1 = 300 币币
      withdrawCoinsPerRm: 600,         // 已确认：600 币币 = RM1
      withdrawStep: 600,               // 待确认：舍入规则 → 原型要求 600 的整数倍（整 RM）
      customRechargeMinCents: 100,     // 待确认：自定义充值最低 RM1
      giftReceiverPct: 70,             // 已确认
      giftPlatformPct: 30,             // 已确认
      giftRounding: 'floor_receiver',  // 待确认：收礼方向下取整，余数归平台
      firstPacks: [                    // 已确认：每档每人一次，单笔 > RM20，额外返 RM3
        { id: 'FP30', rmCents: 3000, coins: 9000, bonus: 500, cashbackCents: 300, giftId: 'g_ring', giftQty: 1 },
        { id: 'FP50', rmCents: 5000, coins: 15000, bonus: 1000, cashbackCents: 300, giftId: 'g_firework', giftQty: 1 },
        { id: 'FP100', rmCents: 10000, coins: 30000, bonus: 2500, cashbackCents: 300, giftId: 'g_castle', giftQty: 1 }
      ],
      firstPackMinCents: 2001,         // "单笔超过 RM20"
      firstPackGiftTo: 'backpack',     // 待确认：礼物入背包 / 平台直接赠送
      level: { base: 500, exp: 2, max: 100, colorStep: 20 }, // 示例曲线：累计 = base × n^exp
      vip: { periodDays: 30, basis: 'recharge', tiers: [ { lv: 1, threshold: 900000 }, { lv: 2, threshold: 3000000 }, { lv: 3, threshold: 9000000 } ] }, // 近 30 天自己充值的币币（RM3,000 / RM10,000 / RM30,000，大哥标准）
      vipHideRoom: false,              // 待确认：隐身是否隐藏所在房间
      vipHideVisit: true,              // 待确认：隐身是否不留访客记录
      reloginDays: 10,                 // 已确认
      guild: { exitDeferDays: 3, exitAutoApprove: true, flowBasis: 'received', periodDays: 7,
        rewardTiers: [ { flow: 20000, leaderPct: 2, memberPct: 1 }, { flow: 100000, leaderPct: 3, memberPct: 1.5 }, { flow: 300000, leaderPct: 4, memberPct: 2 } ] },
      rewardBudgetPct: 50,             // 待确认：奖励预算 = 平台 30% 收入 × 50%
      mallRepeat: 'stack',             // 待确认：重复购买累积时长
      mallGifting: false,              // 待确认：商城商品赠送他人
      rmAdjustEnabled: false,          // 待确认：Admin 调整克拉金
      registrationOpen: true,          // 待确认：是否开放自助注册（私人圈子）
      fanMedal: { expPerLevel: 2000, maxLevel: 20 }, // 待确认
      games: { drawCost: 0, puzzleCost: 0, rewardCoins: 0 }, // 待确认：游戏经济规则，原型免费
      blindBoxes: { sweet: { prizes: [ ['g_sw_cuddle', 30], ['g_sw_strawberry', 20], ['g_sw_milktea', 15], ['g_sw_pudding', 12], ['g_sw_popper', 10], ['g_sw_rich', 8], ['g_sw_love', 4], ['g_sw_carriage', 1] ] } }, // 已确认：概率；待确认：收礼方按开出礼物价值的 70% 入账，平台 = 盒价 − 入账（可为负，由平台承担）
      pendantMs: 60000                // 已确认：「小兔赖着你」头像挂件 60 秒
    };
  }

  /* ---------- catalogs ---------- */
  const GIFTS = [
    { id: 'g_star', name: { zh: '小星星', en: 'Little Star' }, price: 10, cat: 'hot', art: 'star' },
    { id: 'g_clover', name: { zh: '幸运草', en: 'Lucky Clover' }, price: 100, cat: 'cheer', art: 'clover' },
    { id: 'g_wand', name: { zh: '克拉棒', en: 'Carat Wand' }, price: 300, cat: 'hot', art: 'wand' },
    { id: 'g_heart', name: { zh: '爱心气球', en: 'Heart Balloon' }, price: 500, cat: 'hot', art: 'heart' },
    { id: 'g_cake', name: { zh: '蛋糕派对', en: 'Cake Party' }, price: 800, cat: 'cheer', art: 'cake' },
    { id: 'g_ring', name: { zh: '水晶戒指', en: 'Crystal Ring' }, price: 1200, cat: 'cheer', art: 'ring' },
    { id: 'g_headset', name: { zh: '小岛耳机', en: 'Isle Headset' }, price: 1500, cat: 'cheer', art: 'headset' },
    { id: 'g_rose', name: { zh: '玫瑰花束', en: 'Rose Bouquet' }, price: 1314, cat: 'cheer', art: 'rose' },
    { id: 'g_firework', name: { zh: '烟花', en: 'Fireworks' }, price: 2000, cat: 'effect', art: 'firework' },
    { id: 'g_butterfly', name: { zh: '梦幻蝴蝶', en: 'Dream Butterfly' }, price: 3000, cat: 'effect', art: 'butterfly' },
    { id: 'g_castle', name: { zh: '梦幻城堡', en: 'Dream Castle' }, price: 5000, cat: 'effect', art: 'castle' },
    { id: 'g_cat', name: { zh: '皇冠猫猫', en: 'Crown Kitty' }, price: 6600, cat: 'effect', art: 'cat' },
    { id: 'g_moon', name: { zh: '星月之约', en: 'Moonlit Promise' }, price: 8800, cat: 'luxury', art: 'moon' },
    { id: 'g_car', name: { zh: '星光汽车', en: 'Starlight Car' }, price: 10000, cat: 'luxury', art: 'car' },
    { id: 'g_jet', name: { zh: '私人飞机', en: 'Private Jet' }, price: 20000, cat: 'luxury', art: 'jet' },
    { id: 'g_yacht', name: { zh: '海上游艇', en: 'Yacht' }, price: 50000, cat: 'luxury', art: 'yacht' },
    /* 盲盒「甜趣日常」：100 币币，随机开出下列 8 个小兔礼物（素材裁切自 design-reference/gift-box-sweet.png） */
    { id: 'g_box_sweet', name: { zh: '甜趣日常', en: 'Sweet Daily Box' }, price: 100, cat: 'box', art: 'img:assets/gifts/sweet/box.png', box: 'sweet' },
    { id: 'g_sw_cuddle', name: { zh: '小兔赖着你', en: 'Bunny Cuddle' }, price: 0, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p0_cuddle.png', fx: 'pendant' },
    { id: 'g_sw_strawberry', name: { zh: '草莓糖', en: 'Strawberry Candy' }, price: 10, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p10_strawberry.png' },
    { id: 'g_sw_milktea', name: { zh: '奶茶续命', en: 'Milk Tea Boost' }, price: 30, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p30_milktea.png' },
    { id: 'g_sw_pudding', name: { zh: '甜甜布丁', en: 'Sweet Pudding' }, price: 50, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p50_pudding.png' },
    { id: 'g_sw_popper', name: { zh: '快乐加倍', en: 'Double Joy' }, price: 100, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p100_popper.png' },
    { id: 'g_sw_rich', name: { zh: '富贵兔兔', en: 'Rich Bunny' }, price: 300, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p300_rich.png', fx: 'coins' },
    { id: 'g_sw_love', name: { zh: '兔兔爱你', en: 'Bunny Loves You' }, price: 520, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p520_love.png', fx: 'hearts' },
    { id: 'g_sw_carriage', name: { zh: '甜蜜童话', en: 'Sweet Fairytale' }, price: 1314, cat: 'box', boxOnly: true, art: 'img:assets/gifts/sweet/p1314_carriage.png', fx: 'fairytale' }
  ];
  // ===== 装饰商城（2026-11-28 规格）：四个分类、32 款，价格统一放在这里（Admin 可改；改价不影响历史订单） =====
  const DECO_T = { emerald_blossom: ['翡翠花语', 'Emerald Blossom'], sakura_story: ['樱花物语', 'Sakura Story'], celestial_dream: ['星月梦境', 'Celestial Dream'], crystal_frost: ['冰晶幻影', 'Crystal Frost'], creamy_teddy: ['奶油熊熊', 'Creamy Teddy'], bunny_wish: ['克兔星愿', 'Bunny Wish'], ocean_dream: ['蔚蓝鲸梦', 'Ocean Dream'], rose_promise: ['玫瑰之约', 'Rose Promise'], butterfly_waltz: ['幻蝶之舞', 'Butterfly Waltz'], angel_heart: ['天使之心', 'Angel Heart'] };
  const DECO_CATS = [['frame', '头像框', 'Avatar Frame'], ['bubble', '聊天气泡', 'Chat Bubble'], ['chattail', '聊天尾灯', 'Chat Tail Effect'], ['namecard', '个人名片', 'Profile Card']];
  const DECO_PRICE = { // [7 天, 30 天, 永久]
    frame: { emerald_blossom: [500, 1500, 5000], sakura_story: [500, 1500, 5000], celestial_dream: [800, 2400, 8000], crystal_frost: [800, 2400, 8000], creamy_teddy: [500, 1500, 5000], bunny_wish: [800, 2400, 8000], ocean_dream: [1000, 3000, 10000], rose_promise: [1314, 3942, 13140], butterfly_waltz: [1500, 4500, 15000], angel_heart: [2000, 6000, 20000] },
    bubble: { emerald_blossom: [300, 900, 3000], sakura_story: [300, 900, 3000], celestial_dream: [500, 1500, 5000], crystal_frost: [500, 1500, 5000], creamy_teddy: [300, 900, 3000], bunny_wish: [500, 1500, 5000], ocean_dream: [660, 1980, 6600], rose_promise: [800, 2400, 8000], butterfly_waltz: [1000, 3000, 10000], angel_heart: [1314, 3942, 13140] },
    chattail: { emerald_blossom: [800, 2400, 8000], sakura_story: [800, 2400, 8000], celestial_dream: [1000, 3000, 10000], crystal_frost: [1000, 3000, 10000], bunny_wish: [1314, 3942, 13140], butterfly_waltz: [1500, 4500, 15000] },
    namecard: { emerald_blossom: [1000, 3000, 10000], sakura_story: [1000, 3000, 10000], celestial_dream: [1500, 4500, 15000], crystal_frost: [1500, 4500, 15000], bunny_wish: [2000, 6000, 20000], butterfly_waltz: [2500, 7500, 25000] } };
  const DECO_DESC = { frame: ['围绕头像显示，中央透明，不遮挡真实头像。', 'Shown around your avatar; the centre stays clear.'], bubble: ['房间公屏与私聊的发言气泡，会按文字长度自动调整。', 'Your chat bubble in rooms and DMs; adapts to message length.'], chattail: ['显示在公屏昵称后面的小装饰。', 'A small flourish after your name in room chat.'], namecard: ['别人在房间点你头像时看到的个人名片。', 'The card others see when they tap your avatar in a room.'] };
  const DA = 'assets/decorations/';
  function decoCatalog() { const out = []; let sort = 0; DECO_CATS.forEach(([cat]) => Object.keys(DECO_PRICE[cat]).forEach(t => { const [p7, p30, pp] = DECO_PRICE[cat][t];
    const art = cat === 'frame' ? { main: DA + 'avatar-frames/avatar_frame_' + t + '.png', preview: DA + 'previews/frame_' + t + '.webp' } : cat === 'bubble' ? { short: DA + 'chat-bubbles/chat_bubble_' + t + '_short.png', long: DA + 'chat-bubbles/chat_bubble_' + t + '_long.png', preview: DA + 'previews/bubble_' + t + '.webp' } : cat === 'chattail' ? { main: DA + 'chat-tails/chat_tail_' + t + '.png', preview: DA + 'previews/tail_' + t + '.webp' } : { main: DA + 'profile-cards/profile_card_' + t + '.png', preview: DA + 'previews/card_' + t + '.webp' };
    out.push({ id: 'dc_' + cat + '_' + t, cat, theme: t, name: { zh: DECO_T[t][0], en: DECO_T[t][1] }, desc: { zh: DECO_DESC[cat][0], en: DECO_DESC[cat][1] }, art, prices: { d7: p7, d30: p30, perm: pp }, listed: true, sort: ++sort, deco: true, color: '#E9C987' }); })); return out; }
  const MALL = [
    { id: 'vp_star', cat: 'voiceprint', name: { zh: '星光声纹', en: 'Starlight Voiceprint' }, color: '#83AA75', prices: { d7: 600, d30: 2000, perm: 9000 } },
    { id: 'vp_peach', cat: 'voiceprint', name: { zh: '蜜桃声纹', en: 'Peach Voiceprint' }, color: '#E9A47E', prices: { d7: 600, d30: 2000 } },
    { id: 'fr_leaf', cat: 'frame', name: { zh: '嫩芽头像框', en: 'Sprout Frame' }, color: '#83AA75', prices: { d7: 800, d30: 2500, perm: 12000 } },
    { id: 'fr_diamond', cat: 'frame', name: { zh: '钻石头像框', en: 'Diamond Frame' }, color: '#8FC6E8', prices: { d7: 1500, d30: 5000 } },
    { id: 'fr_peach', cat: 'frame', name: { zh: '蜜桃头像框', en: 'Peach Frame' }, color: '#F5C9AB', prices: { d7: 800, d30: 2500 } },
    { id: 'car_cloud', cat: 'vehicle', name: { zh: '云朵小车', en: 'Cloud Car' }, color: '#BFD3A1', prices: { d7: 2000, d30: 6000 } },
    { id: 'car_star', cat: 'vehicle', name: { zh: '星光跑车', en: 'Star Racer' }, color: '#F2C46D', prices: { d7: 5000, d30: 15000, perm: 60000 } },
    { id: 'en_petal', cat: 'entrance', name: { zh: '花瓣进场', en: 'Petal Entrance' }, color: '#F5C9AB', prices: { d7: 1000, d30: 3000 } },
    { id: 'en_spark', cat: 'entrance', name: { zh: '星闪进场', en: 'Sparkle Entrance' }, color: '#83AA75', prices: { d7: 1500, d30: 4500, perm: 20000 } },
    { id: 'bb_mint', cat: 'bubble', name: { zh: '薄荷气泡', en: 'Mint Bubble' }, color: '#DDEBC8', prices: { d7: 500, d30: 1500, perm: 6000 } },
    { id: 'bb_peach', cat: 'bubble', name: { zh: '蜜桃气泡', en: 'Peach Bubble' }, color: '#FBE0CC', prices: { d7: 500, d30: 1500 } },
    { id: 'tl_star', cat: 'taillight', name: { zh: '星星尾灯', en: 'Star Taillight' }, color: '#F2C46D', prices: { d7: 700, d30: 2000 } },
    { id: 'tl_heart', cat: 'taillight', name: { zh: '爱心尾灯', en: 'Heart Taillight' }, color: '#EE8F8F', prices: { d7: 700, d30: 2000, perm: 8000 } },
    { id: 'cd_island', cat: 'card', name: { zh: '小岛资料卡', en: 'Island Card' }, color: '#BFD3A1', prices: { d7: 1000, d30: 3000 } },
    { id: 'cd_sunset', cat: 'card', name: { zh: '晚霞资料卡', en: 'Sunset Card' }, color: '#F5C9AB', prices: { d7: 1000, d30: 3000, perm: 15000 } }
  ];
  const BADGES = [
    { id: 'b_new', name: { zh: '初登小岛', en: 'New Islander' }, icon: 'sprout' },
    { id: 'b_gift', name: { zh: '第一份心意', en: 'First Gift' }, icon: 'heart' },
    { id: 'b_guild', name: { zh: '公会成员', en: 'Guild Member' }, icon: 'shield' },
    { id: 'b_owner', name: { zh: '房主', en: 'Room Owner' }, icon: 'home' },
    { id: 'b_vip', name: { zh: 'VIP 之星', en: 'VIP Star' }, icon: 'crown' },
    { id: 'b_lv20', name: { zh: '闪耀 20 级', en: 'Shining Lv20' }, icon: 'diamond' },
    { id: 'b_pack', name: { zh: '首充达人', en: 'First Top-up' }, icon: 'gift' }
  ];
  /* 官方吉祥物「克拉 Cara」表情包（裁切自 design-reference/cara-character-sheet.png） */
  const STICKERS = [
    ['happy', '开心', 'Happy'], ['love', '比心', 'Love you'], ['starry', '星星眼', 'Starry eyes'], ['laugh', '大笑', 'LOL'], ['surprised', '惊讶', 'Wow'], ['confused', '疑惑', 'Huh?'],
    ['cry', '大哭', 'Crying'], ['angry', '生气', 'Grr'], ['cool', '酷', 'Cool'], ['sleepy', '困了', 'Sleepy'], ['excited', '期待', 'Can\'t wait'], ['shy', '害羞', 'Shy'],
    ['diamond', '送你钻石', 'Diamond for you'], ['laptop', '工作中', 'Working'], ['milktea', '喝奶茶', 'Milk tea'], ['music', '听歌', 'Music'], ['reading', '看书', 'Reading'], ['selfie', '自拍', 'Selfie']
  ].flatMap(([k, zh, en]) => [['cara', 'png'], ['ketu', 'webp'], ['carao', 'webp']].map(([set, ext]) => ({ id: set + '_' + k, set, name: { zh, en }, src: 'assets/stickers/' + set + '_' + k + '.' + ext, group: ['diamond', 'laptop', 'milktea', 'music', 'reading', 'selfie'].includes(k) ? 'action' : 'face' })));
  const GUILD_TASKS = [ // 待确认：任务及奖励示例
    { id: 't_lv5', type: 'level', target: 5, reward: 300, name: { zh: '财富等级达到 Lv5', en: 'Reach Lv5' } },
    { id: 't_lv10', type: 'level', target: 10, reward: 800, name: { zh: '财富等级达到 Lv10', en: 'Reach Lv10' } },
    { id: 't_gift5k', type: 'weekSend', target: 5000, reward: 200, name: { zh: '本周送出礼物 5,000 币币', en: 'Send 5,000 coins of gifts this week' } },
    { id: 't_recv10k', type: 'weekRecv', target: 10000, reward: 300, name: { zh: '本周收到礼物 10,000 币币', en: 'Receive 10,000 coins of gifts this week' } },
    { id: 't_chat', type: 'roomMsgs', target: 20, reward: 50, name: { zh: '在公会房间发言 20 次', en: 'Post 20 messages in guild rooms' } }
  ];

  /* ---------- seed ---------- */
  const NAMES = [
    ['aina', 'Aina', 'F'], ['kyo', 'Kyo', 'M'], ['xiaoyu', '小鱼', 'F'], ['han', 'Han', 'M'], ['zhuzhu', '珠珠', 'F'],
    ['yuanyuan', '圆圆', 'F'], ['jiaqi', '佳琪', 'F'], ['haoran', '浩然', 'M'], ['shishi', '诗诗', 'F'], ['mumu', '木木', 'M'],
    ['tingting', '婷婷', 'F'], ['lele', '乐乐', 'M'], ['nana', '娜娜', 'F'], ['coco', 'Coco', 'F'], ['sunny', 'Sunny', 'M'],
    ['momo', '默默', 'F'], ['dodo', '豆豆', 'M'], ['yiyi', '依依', 'F'], ['star', '小星', 'F'], ['ocean', '海洋', 'M'],
    ['berry', 'Berry', 'F'], ['pino', 'Pino', 'M'], ['lulu', '露露', 'F'], ['qiqi', '琪琪', 'F'], ['ah_jun', '阿俊', 'M'],
    ['meimei', '美美', 'F'], ['tutu', '兔兔', 'F'], ['bobo', '波波', 'M'], ['kiki', 'Kiki', 'F'], ['rui', '小睿', 'M'],
    ['test', '新岛民', null]
  ];
  const REGIONS = ['Kuala Lumpur', 'Penang', 'Johor Bahru', 'Selangor', 'Ipoh', 'Melaka', 'Kuching', 'Kota Kinabalu'];
  const SIGNS = ['今天也要闪闪发光 ✨', '小岛上的一颗钻石 💎', '喜欢听歌、喜欢晚霞', 'Very nice to meet you!', '慢慢来，比较快', '耳机里住着整个夏天 🎧', '把快乐分你一半'];

  function freshState() {
    return { meta: { version: VERSION, seq: 0, timeOffset: 0, createdAt: Date.now() }, config: defaultConfig(),
      users: {}, rooms: [], roomMsgs: {}, roomApps: [], guilds: [], guildApps: [], guildJoinApps: [], guildExits: [],
      follows: [], blacklist: {}, pinnedUsers: {}, dms: [], convMeta: {},
      moments: [], momentViews: [], profileVisits: [], reports: [], notifications: {}, popups: {},
      ledger: [], processed: {}, platform: { coins: 0, rmCents: 0, giftIncome: 0, rewardsPaid: 0 },
      gifts: clone(GIFTS), mall: clone(MALL).map(m => ({ ...m, listed: true })), badges: clone(BADGES), guildTasks: clone(GUILD_TASKS),
      inventory: {}, backpack: {}, userBadges: {}, fanMedals: [], roomMedals: [], taskClaims: [], guildRewards: [],
      redeemCodes: [], activities: [], pwRequests: [], audit: [], pendants: {}, broadcasts: [],
      admins: [ { username: 'admin', pw: hashPw('admin123'), role: 'super', name: 'Super Admin' },
                { username: 'mod', pw: hashPw('mod123'), role: 'moderator', name: 'Moderator' },
                { username: 'finance', pw: hashPw('fin123'), role: 'finance', name: 'Finance' } ] };
  }

  /* 初始数据：网页版默认「干净模式」——只有 adminyue（Super Admin）与 yue 两个账号 + 官方房间；自动测试或 ?demo=1 使用演示数据 */
  function seed() { if (G.CARAT_DEMO || (G.location && /[?&]demo=1/.test(G.location.search || ''))) return seedDemo(); return seedClean(); }
  function seedClean() {
    S = freshState(); seedClock = null; S.meta.clean = true;
    migrateAll(); // 建立 adminyue（Super Admin，密码 1234）、礼物目录、游戏数据
    const admin = Object.values(S.users).find(u => u.username === 'adminyue'); admin.nickname = 'Yue'; admin.region = 'Kuala Lumpur'; admin.online = true; admin.profileDone = true;
    S.meta.seededAt = Date.now(); save();
  }
  function seedDemo() {
    S = freshState();
    const base = Date.now();
    seedClock = base - 9 * DAY;
    NAMES.forEach(([username, nick, gender], i) => {
      seedClock = base - (9 - (i % 9)) * DAY + i * 3600000;
      const u = createUserRaw({ username, password: '123456', nickname: nick });
      u.displayId = nextUserId();
      if (gender) { u.gender = gender; u.birthday = { m: (i % 12) + 1, d: ((i * 7) % 27) + 1 }; u.profileDone = true; }
      u.region = REGIONS[i % REGIONS.length];
      u.signature = SIGNS[i % SIGNS.length];
      u.online = username === 'test' ? false : i % 3 !== 2;
      u.avatarSeed = i;
      if (i < 6) u.photos = [ { art: 'beach' }, { art: 'palm' }, { art: 'coffee' } ].slice(0, 3 - (i % 3));
    });
    const id = un => Object.values(S.users).find(u => u.username === un).id;
    const A = id('aina'), K = id('kyo'), X = id('xiaoyu'), H = id('han'), Z = id('zhuzhu');
    // bots get some coins via recharge (through the real ledger functions)
    seedClock = base - 8 * DAY;
    Object.values(S.users).forEach((u, i) => {
      if (u.username === 'test') return;
      seedClock += 60000;
      recharge(u.id, 3000 + (i % 4) * 1000, null, 'seed_r_' + u.id);
    });
    seedClock = base - 7 * DAY;
    rechargePack(A, 'FP100', 'seed_fp_a');
    rechargePack(K, 'FP50', 'seed_fp_k');
    // guilds
    seedClock = base - 7 * DAY + 3600000;
    const g1 = { id: 'G1', name: '克拉团', nameEn: 'Carat Crew', displayId: '520888', leader: A, notice: { zh: '欢迎来到克拉团！本周一起冲榜 ♡', en: 'Welcome to Carat Crew! Let\'s climb the ranks ♡' },
      members: [ { uid: A, role: 'leader', joinedAt: now() }, { uid: K, role: 'vice', joinedAt: now() }, { uid: X, role: 'admin', joinedAt: now() }, { uid: Z, role: 'member', joinedAt: now() }, { uid: id('yuanyuan'), role: 'member', joinedAt: now() }, { uid: id('shishi'), role: 'member', joinedAt: now() } ],
      createdAt: now(), status: 'active', fanMedalName: null };
    const g2 = { id: 'G2', name: '晚霞小队', nameEn: 'Sunset Squad', displayId: '520666', leader: id('haoran'), notice: { zh: '一起看晚霞吧', en: 'Let\'s watch the sunset' },
      members: [ { uid: id('haoran'), role: 'leader', joinedAt: now() }, { uid: id('mumu'), role: 'vice', joinedAt: now() }, { uid: id('lele'), role: 'member', joinedAt: now() }, { uid: id('coco'), role: 'member', joinedAt: now() } ],
      createdAt: now(), status: 'active' };
    S.guilds.push(g1, g2);
    g1.members.forEach(m => { S.users[m.uid].guildId = 'G1'; });
    g2.members.forEach(m => { S.users[m.uid].guildId = 'G2'; });
    // rooms
    const mkRoom = (rid, name, tags, owner, guildId, cover, cat) => {
      const r = { id: rid, displayId: String(100500 + S.rooms.length * 7), name, tags, owner, guildId, cover, cat,
        admins: [], seats: Array(9).fill(null).map(() => ({ uid: null, locked: false, muted: false })),
        notice: { zh: '欢迎来到房间～文字交流，友善发言 ♡', en: 'Welcome! Text chat only, be kind ♡' }, createdAt: now(), status: 'open', hot: 0 };
      r.seats[0].uid = owner; S.rooms.push(r); S.roomMsgs[rid] = []; return r;
    };
    const r1 = mkRoom('R1', { zh: '克拉岛 · 聊天厅', en: 'Carat Isle · Lounge' }, ['chat', 'friends'], A, 'G1', 0, 'hot');
    const r2 = mkRoom('R2', { zh: '17 的歌单厅 ♪', en: 'Playlist 17 ♪' }, ['music', 'karaoke'], K, 'G1', 1, 'fun');
    const r3 = mkRoom('R3', { zh: '一起玩游戏 ♪', en: 'Game Night ♪' }, ['game', 'fun'], id('haoran'), 'G2', 2, 'fun');
    const r4 = mkRoom('R4', { zh: '晚霞树洞', en: 'Sunset Hideout' }, ['chat'], id('coco'), 'G2', 3, 'friends');
    const r5 = mkRoom('R5', { zh: '小岛自习室', en: 'Island Study Room' }, ['study'], H, null, 4, 'rec');
    const r6 = mkRoom('R6', { zh: '钻石茶话会', en: 'Diamond Tea Party' }, ['chat', 'friends'], X, 'G1', 5, 'friends');
    r1.admins = [K, X];
    const fill = (r, names) => names.forEach((n, i) => { r.seats[i + 1].uid = id(n); });
    fill(r1, ['zhuzhu', 'kyo', 'jiaqi', 'xiaoyu', 'shishi', 'haoran', 'mumu']);
    fill(r2, ['yuanyuan', 'lele', 'nana']);
    fill(r3, ['coco', 'sunny', 'momo', 'dodo']);
    fill(r4, ['yiyi', 'star']);
    fill(r5, ['ocean']);
    fill(r6, ['berry', 'pino', 'lulu', 'qiqi']);
    S.rooms.forEach(r => { r.hot = r.seats.filter(s => s.uid).length * 137 + (r.id.charCodeAt(1) * 31) % 400; });
    // gifts (through real 70/30 split)
    seedClock = Math.max(base - 3 * DAY, periodRange(periodIndex(base))[0] + 60000);
    const gifts = [ [A, K, 'g_castle', 2, 'R1'], [K, A, 'g_firework', 3, 'R1'], [A, Z, 'g_heart', 4, 'R1'], [X, A, 'g_wand', 10, 'R1'],
      [id('haoran'), id('coco'), 'g_cake', 3, 'R3'], [id('jiaqi'), A, 'g_ring', 2, 'R1'], [A, X, 'g_car', 1, 'R1'], [Z, K, 'g_wand', 5, 'R2'], [A, K, 'g_jet', 1, 'R1'], [K, A, 'g_butterfly', 2, 'R1'], [X, A, 'g_rose', 3, 'R1'], [Z, A, 'g_cat', 1, 'R2'], [id('jiaqi'), A, 'g_moon', 1, 'R1'], [K, A, 'g_castle', 1, 'R1'] ];
    gifts.forEach(([f, t, g, q, r], i) => { seedClock = Math.min(seedClock + 600000, base - 60000); sendGift(f, t, g, q, r, 'seed_g' + i); });
    // follows
    const fl = (a, b) => S.follows.push({ from: a, to: b, at: now() });
    [[A, K], [K, A], [A, X], [X, A], [A, Z], [Z, A], [H, A], [id('jiaqi'), A], [id('yuanyuan'), A], [A, id('haoran')], [K, X], [X, K]].forEach(([a, b]) => fl(a, b));
    S.blacklist[A] = [id('bobo')];
    S.pinnedUsers[A] = [K];
    // DMs
    seedClock = base - 2 * DAY;
    const dm = (a, b, list) => { const c = getOrCreateDm(a, b); list.forEach(([who, text], i) => { seedClock += 600000; c.msgs.push({ id: uid('M'), from: who === 0 ? a : b, text, at: now() }); }); };
    dm(A, K, [[1, '好啊！几人？'], [0, '晚上一起玩游戏吗？'], [1, '我先去房间等你～']]);
    dm(A, X, [[1, '我刚发了新动态～'], [0, '看到啦，好好看！']]);
    dm(A, Z, [[1, '谢谢你的爱心气球 💗'], [0, '不客气呀']]);
    // moments
    seedClock = base - 30 * 3600000;
    const mom = (author, text, media, extra = {}) => { seedClock += 2 * 3600000; const m = { id: uid('P'), author, text, media, mentions: [], likes: [], bads: [], comments: [], status: 'ok', createdAt: now(), ...extra }; S.moments.unshift(m); return m; };
    const m1 = mom(A, '克拉岛的日常 🌿✨', [{ type: 'art', art: 'beach' }, { type: 'art', art: 'palm' }, { type: 'art', art: 'sunset' }, { type: 'art', art: 'coffee' }]);
    m1.likes = [K, X, Z]; m1.comments.push({ id: uid('C'), uid: K, text: '好美！', at: now() });
    mom(K, '今天的咖啡 ☕', [{ type: 'art', art: 'coffee' }]).likes = [A];
    const m3 = mom(X, '和 @Aina 一起去看海啦～', [{ type: 'art', art: 'sunset' }], { mentions: [A] }); m3.likes = [A, K];
    mom(id('haoran'), '游戏房今晚 9 点开黑，欢迎来玩！', []);
    mom(Z, '收到了好多礼物，谢谢大家 💐', [{ type: 'art', art: 'palm' }]);
    // moment view logs (admin only)
    S.moments.forEach((m, i) => { [K, X, H, Z].forEach((v, j) => { if ((i + j) % 2 === 0 && v !== m.author) S.momentViews.push({ momentId: m.id, viewer: v, at: now() - j * 600000 }); }); });
    // profile visits
    [[A, K, 3], [A, X, 1], [A, H, 2], [A, id('jiaqi'), 1], [A, id('star'), 4], [K, A, 2]].forEach(([host, v, n]) => { for (let i = 0; i < n; i++) S.profileVisits.push({ host, visitor: v, at: now() - (i + 1) * 3 * 3600000 - v.length }); });
    // notifications
    pushNotif(A, { type: 'mention', from: X, momentId: m3.id });
    pushNotif(A, { type: 'pinnedPost', from: K, momentId: S.moments.find(m => m.author === K).id });
    pushNotif(A, { type: 'system', text: { zh: `欢迎来到克拉岛！新用户福利已发放 RM${S.config.newUserRmCents / 100} 克拉金。`, en: `Welcome to Carat Isle! RM${S.config.newUserRmCents / 100} Carat Gold has been credited.` } });
    // reports
    S.reports.push({ id: uid('RP'), type: 'moment', targetId: S.moments.find(m => m.author === id('haoran')).id, reporter: id('lulu'), reason: 'spam', note: '疑似广告', status: 'pending', at: now() });
    // room apps / guild apps / pw requests
    S.roomApps.push({ id: uid('RA'), uid: id('nana'), name: '娜娜的音乐角', reason: '想和朋友们一起聊音乐', guildId: null, status: 'pending', at: now() });
    S.guildApps.push({ id: uid('GA'), uid: id('sunny'), name: '阳光岛', reason: '希望和朋友建立公会', status: 'pending', at: now() });
    S.guildJoinApps.push({ id: uid('GJ'), uid: id('jiaqi'), guildId: 'G1', note: '想加入克拉团！', status: 'pending', at: now() });
    S.guildJoinApps.push({ id: uid('GJ'), uid: H, guildId: 'G1', note: 'Hi~', status: 'pending', at: now() });
    S.guildExits.push({ id: uid('GX'), uid: id('shishi'), guildId: 'G1', reason: '最近比较忙', status: 'pending', at: now() - DAY, autoAt: now() + 2 * DAY });
    S.pwRequests.push({ id: uid('PW'), username: 'meimei', note: '忘记密码了', status: 'pending', at: now() });
    // redeem codes & activity
    S.redeemCodes.push({ code: 'CARAT2026', coins: 520, maxClaims: 100, perUserOnce: true, expiresAt: base + 30 * DAY, active: true, exclusive: [], claims: [], createdBy: 'admin', createdAt: now() });
    S.redeemCodes.push({ code: 'HELLO17', coins: 170, maxClaims: 2, perUserOnce: true, expiresAt: base + 7 * DAY, active: true, exclusive: [], claims: [], createdBy: 'admin', createdAt: now() });
    S.activities.push({ id: 'AC1', title: { zh: '新用户首充福利', en: 'First Top-up Bonus' }, desc: { zh: '首充三档配套每档限一次，额外返 RM3 + 礼物', en: 'Three first top-up packs, once each, +RM3 cashback + gift' }, active: true, kind: 'firstPack' });
    S.activities.push({ id: 'AC2', title: { zh: '周末充值活动（示例）', en: 'Weekend Top-up Event (demo)' }, desc: { zh: '活动规则待确认，此处仅展示配置位', en: 'Rules pending — config placeholder only' }, active: false, kind: 'rechargeEvent', bonusPct: 5 });
    // room messages
    seedClock = base - 3600000;
    const rm = (r, who, text) => { seedClock += 60000; S.roomMsgs[r].push({ id: uid('RM'), uid: who, text, at: now(), kind: 'text' }); };
    rm('R1', Z, '新歌太好听了！💎'); rm('R1', H, '今天有游戏吗？✨'); rm('R1', id('jiaqi'), '一起拼图吧～');
    rm('R2', K, '欢迎大家来歌单厅 ♪'); rm('R3', id('haoran'), '你画我猜马上开始！');
    // fan medals & room medals from gift history already created via sendGift
    seedClock = null;
    S.meta.seededAt = Date.now();
    S.users[A].lastLoginAt = Date.now();
    migrateAll();
    save();
  }

  /* ---------- persistence ---------- */
  function load() {
    try { const raw = LS.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s.meta && s.meta.version === VERSION) { S = s; lastRaw = raw; if (migrateAll()) { lastRaw = JSON.stringify(S); LS.setItem(KEY, lastRaw); } return S; } } } catch (e) { /* ignore */ }
    seed(); return S;
  }
  function prune() { // 仅清理非关键数据：防重复请求记录、过长的房间消息、旧通知、旧开盒记录
    const keep = now() - DAY; Object.keys(S.processed || {}).forEach(k => { if ((S.processed[k].at || 0) < keep) delete S.processed[k]; });
    Object.keys(S.roomMsgs || {}).forEach(k => { const m = S.roomMsgs[k]; if (m.length > 200) m.splice(0, m.length - 200); });
    Object.keys(S.notifications || {}).forEach(k => { const n = S.notifications[k]; if (n.length > 100) n.length = 100; });
    if (S.boxOpens && S.boxOpens.length > 300) S.boxOpens.length = 300; if (S.broadcasts && S.broadcasts.length > 30) S.broadcasts.splice(0, S.broadcasts.length - 30);
  }
  // 懒存档（只在服务器打开）：动作只改内存，标记「有改动」；要用文字版时再 flush()
  let lazy = false, dirty = false, mut = 0;
  function setLazy(on) { lazy = !!on; }
  function useState(obj) { S = obj; dirty = true; } // 直接换成这份资料（不转文字、不存浏览器）
  function flush() { if (!dirty) return false; const js = JSON.stringify(S); LS.setItem(KEY, js); lastRaw = js; dirty = false; return true; }
  function save() { mut++; if (lazy) { dirty = true; listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); return; } scheduleExternalize(); try { let js = JSON.stringify(S); if (js.length > 3500000) { prune(); js = JSON.stringify(S); } LS.setItem(KEY, js); lastRaw = js; } catch (e) { if (e && (e.name === 'QuotaExceededError' || e.code === 22)) { prune(); lastRaw = JSON.stringify(S); LS.setItem(KEY, lastRaw); } else throw e; } listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }
  function reset() { LS.removeItem(KEY); if (G.ImgStore) G.ImgStore.clear().catch(() => {}); seed(); return S; }
  /* 图片 / 动效 / 音效转存 IndexedDB（ImgStore）：localStorage 只保留 "idb:key" 引用，避免本地存储已满 */
  let extTimer = null; const DATA_RE = /^(img:)?(data:(?:image|video|audio)\/[\s\S]*)$/;
  function scheduleExternalize() {
    if (G.CARAT_NO_EXT || !G.ImgStore || !G.indexedDB || extTimer) return;
    extTimer = setTimeout(async () => {
      extTimer = null;
      try {
        const found = new Set(); (function walk(o) { for (const k in o) { const v = o[k]; if (typeof v === 'string') { if (v.length > 1024 && DATA_RE.test(v)) found.add(v); } else if (v && typeof v === 'object') walk(v); } })(S);
        if (!found.size) return; const map = {};
        for (const v of found) { const m = v.match(DATA_RE); const key = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); await G.ImgStore.save(key, m[2], { compress: false }); map[v] = (m[1] || '') + 'idb:' + key; }
        tx(() => { (function walk(o) { for (const k in o) { const v = o[k]; if (typeof v === 'string') { if (map[v]) o[k] = map[v]; } else if (v && typeof v === 'object') walk(v); } })(S); });
      } catch (e) { console.warn('[ImgStore] externalize failed', e); }
    }, 300);
  }
  function subscribe(fn) { listeners.push(fn); }
  function replaceState(obj) { S = obj; migrateAll(); save(); } // 用服务器的数据整份替换（只写一次）
  /* 原子事务模拟：从存储重新读取 → 在副本上执行 → 若抛错则整体放弃 → 成功后一次写回 */
  function tx(fn) {
    gTest = false;
    if (seedClock != null) return fn();
    if (lazy) { const r = fn(); save(); return r; } // 懒存档：失败时由服务器自己恢复（回到上次 flush 的版本再补事件）
    // 存储没变就不重新解析（加快每个动作）；其他分页改过才重新读取
    try { const raw = LS.getItem(KEY); if (raw && raw !== lastRaw) { const s = JSON.parse(raw); if (s.meta && s.meta.version === VERSION) { S = s; migrateAll(); lastRaw = raw; } } } catch (e) { /* ignore */ }
    const backupRaw = lastRaw; const backup = backupRaw ? null : clone(S);
    try { const r = fn(); save(); return r; } catch (e) { S = backup || JSON.parse(backupRaw); throw e; }
  }
  function once(reqId, fn) { // 幂等：同一请求 ID 只执行一次
    if (reqId && S.processed[reqId]) return { duplicate: true, ...S.processed[reqId] };
    const r = fn();
    if (reqId) S.processed[reqId] = { ok: true, txId: r && r.txId, at: now() };
    return r;
  }

  /* ---------- users ---------- */
  /* 用户 ID：随机 5 位数、不重复、看不出注册先后；避开 11111、12345 这类易记号（可留作靓号） */
  const prettyId = n => { const d = String(n); return /^(d){3,}/.test(d) || /(d){3}$/.test(d) || '0123456789'.includes(d) || '9876543210'.includes(d) || /^(dd)/.test(d) && d[4] === d[0]; };
  function nextUserId() { const used = new Set(Object.values(S.users).map(u => u.displayId)); for (let k = 0; k < 1000; k++) { const n = 10000 + Math.floor(rng() * 90000); if (!used.has(String(n)) && !prettyId(n)) return String(n); } throw new BizError('ID_EXHAUSTED'); }
  function createUserRaw({ username, password, nickname }) {
    const id = 'U' + (Object.keys(S.users).length + 1).toString().padStart(4, '0');
    const u = { id, username, displayId: nextUserId(), pw: hashPw(password), nickname: nickname || username,
      gender: null, birthday: null, profileDone: false, region: '', signature: '', photos: [], avatarSeed: Object.keys(S.users).length, avatarImg: null, bgImg: null,
      rmCents: 0, coins: 0, giftSpent: 0, status: 'active', online: true, invisible: false, guildId: null, packsUsed: [],
      createdAt: now(), lastLoginAt: now(), equipped: {}, vipOverride: null, roomId: null };
    S.users[id] = u;
    postEntry(u, 'rm', S.config.newUserRmCents, 'init', { note: 'new_user_bonus' });
    S.userBadges[id] = [{ id: 'b_new', at: now() }];
    return u;
  }
  function register({ username, password, nickname }) {
    return tx(() => {
      if (!S.config.registrationOpen) fail('REG_CLOSED');
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username || '')) fail('BAD_USERNAME');
      if (!password || password.length < 6) fail('BAD_PASSWORD');
      if (findUser(username)) fail('USERNAME_TAKEN');
      return createUserRaw({ username, password, nickname }).id;
    });
  }
  function findUser(q) { q = String(q || '').trim().toLowerCase(); return Object.values(S.users).find(u => u.username.toLowerCase() === q || u.displayId === q); }
  function login(q, pw) {
    return tx(() => {
      const u = findUser(q);
      if (!u) fail('LOGIN_FAILED');
      if (!u.pw) fail('PW_DELETED');            // Delete Password → 不允许无密码登录
      if (u.pw !== hashPw(pw)) fail('LOGIN_FAILED');
      if (u.status === 'banned') fail('BANNED');
      u.lastLoginAt = now(); u.online = true; return u.id;
    });
  }
  function completeProfile(userId, { gender, m, d }) {
    return tx(() => {
      const u = S.users[userId]; if (u.profileDone) fail('BIRTHDAY_LOCKED');
      if (!['M', 'F'].includes(gender)) fail('BAD_GENDER');
      m = +m; d = +d; const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
      if (!max || d < 1 || d > max) fail('BAD_DATE');
      u.gender = gender; u.birthday = { m, d }; u.profileDone = true; return true;
    });
  }
  function updateProfile(userId, patch) {
    return tx(() => {
      const u = S.users[userId]; const allowed = ['nickname', 'region', 'signature', 'photos', 'avatarImg', 'bgImg', 'invisible'];
      Object.keys(patch).forEach(k => { if (!allowed.includes(k)) fail('FIELD_LOCKED', k); });
      if (patch.invisible && !vipLevel(userId)) fail('VIP_ONLY');
      if ('nickname' in patch && !String(patch.nickname).trim()) fail('EMPTY');
      Object.assign(u, patch); return true;
    });
  }

  /* ---------- ledger (append-only) ---------- */
  function postEntry(u, wallet, amount, cat, meta = {}, txId) {
    if (!isInt(amount)) fail('NOT_INTEGER');
    const field = wallet === 'rm' ? 'rmCents' : 'coins';
    const next = u[field] + amount;
    if (next < 0) fail('INSUFFICIENT_' + (wallet === 'rm' ? 'RM' : 'COINS'));
    u[field] = next;
    const e = { id: uid('E'), txId: txId || uid('T'), userId: u.id, wallet, amount, balanceAfter: next, cat, meta, at: now() };
    S.ledger.push(e); return e;
  }
  function platformEntry(amount, cat, meta, txId) {
    const next = S.platform.coins + amount; if (next < 0) fail('PLATFORM_BUDGET');
    S.platform.coins = next;
    S.ledger.push({ id: uid('E'), txId, userId: 'PLATFORM', wallet: 'coin', amount, balanceAfter: next, cat, meta, at: now() });
  }

  function recharge(userId, rmCents, _unused, reqId) {
    return tx(() => once(reqId, () => {
      const u = S.users[userId]; if (!u) fail('NO_USER');
      if (!isInt(rmCents) || rmCents < S.config.customRechargeMinCents) fail('MIN_RECHARGE');
      const coins = rmCents * S.config.coinsPerRm / 100;
      if (!isInt(coins)) fail('NOT_INTEGER');
      const txId = uid('TX');
      postEntry(u, 'rm', -rmCents, 'recharge', { coins }, txId);
      postEntry(u, 'coin', coins, 'recharge', { rmCents, base: coins }, txId);
      S.platform.rmCents += rmCents;
      return { txId, coins };
    }));
  }
  function rechargePack(userId, packId, reqId) {
    return tx(() => once(reqId, () => {
      const u = S.users[userId]; const p = S.config.firstPacks.find(x => x.id === packId);
      if (!p) fail('NO_PACK');
      if (u.packsUsed.includes(packId)) fail('PACK_USED');
      if (p.rmCents < S.config.firstPackMinCents) fail('PACK_MIN');
      const txId = uid('TX');
      postEntry(u, 'rm', -p.rmCents, 'recharge', { pack: packId, coins: p.coins }, txId);
      postEntry(u, 'coin', p.coins, 'recharge', { pack: packId, rmCents: p.rmCents, base: p.coins }, txId);
      postEntry(u, 'coin', p.bonus, 'reward', { pack: packId, kind: 'pack_bonus', countsAsRecharge: false }, txId); // 额外赠币不计充值流水
      postEntry(u, 'rm', p.cashbackCents, 'cashback', { pack: packId }, txId);
      if (p.giftId) { S.backpack[userId] = S.backpack[userId] || {}; S.backpack[userId][p.giftId] = (S.backpack[userId][p.giftId] || 0) + (p.giftQty || 1); }
      S.platform.rmCents += p.rmCents;
      u.packsUsed.push(packId);
      grantBadge(userId, 'b_pack');
      return { txId };
    }));
  }
  function withdraw(userId, coins, reqId) {
    return tx(() => once(reqId, () => {
      const u = S.users[userId]; const c = S.config;
      if (!isInt(coins) || coins <= 0 || coins % c.withdrawStep !== 0) fail('WITHDRAW_STEP', c.withdrawStep);
      const rm = coins * 100 / c.withdrawCoinsPerRm; if (!isInt(rm)) fail('NOT_INTEGER');
      const txId = uid('TX');
      postEntry(u, 'coin', -coins, 'withdraw', { rmCents: rm }, txId);
      postEntry(u, 'rm', rm, 'withdraw', { coins }, txId);
      return { txId, rmCents: rm };
    }));
  }
  function splitGift(value) {
    const recv = Math.floor(value * S.config.giftReceiverPct / 100);
    return { recv, platform: value - recv };
  }
  /* 送礼：可送给自己；可一次送给多人（toIds 为数组）。
   * 多人送礼在同一个事务内完成：先校验总额 / 背包总量，任何一人失败则整体不生效；所有分录共用同一个交易号，可整笔冲正。
   * 每位收礼者：送礼者扣原价 100%，收礼者入账 70%，平台 30%（送给自己同样适用）。 */
  function sendGift(fromId, toIds, giftId, qty, roomId, reqId, fromBackpack) {
    return tx(() => once(reqId, () => {
      const list = [...new Set(Array.isArray(toIds) ? toIds : [toIds])].filter(Boolean);
      if (!list.length) fail('NO_RECIPIENT');
      const from = S.users[fromId]; const g = S.gifts.find(x => x.id === giftId);
      if (!from || !g || list.some(t => !S.users[t])) fail('NOT_FOUND');
      qty = +qty; if (!isInt(qty) || qty < 1 || qty > 9999) fail('BAD_QTY');
      const blocked = list.filter(t => t !== fromId && (S.blacklist[t] || []).includes(fromId));
      if (blocked.length) fail('BLOCKED', blocked);
      const value = g.price * qty; const { recv, platform } = splitGift(value);
      const total = value * list.length;
      if (g.boxOnly && !fromBackpack) fail('BOX_ONLY');
      if (g.simOnly || g.treasureOnly || g.gameOnly) fail('SIM_GIFT'); // 夺宝礼物为模拟环境奖品，暂不可赠送（避免进入正式经济） // 盲盒奖品只能从背包赠送（背包开盒所得）
      if (!fromBackpack && (g.retired || g.listed === false)) fail('GIFT_UNAVAILABLE');
      if (g.box && fromBackpack) fail('BOX_BACKPACK_PENDING');
      if (fromBackpack) { const bp = S.backpack[fromId] || {}; if ((bp[giftId] || 0) < qty * list.length) fail('NO_BACKPACK'); }
      else if (from.coins < total) fail('INSUFFICIENT_COINS');
      const txId = uid('TX'); const draws = [];
      list.forEach(toId => {
        const to = S.users[toId];
        if (g.box) { // 盲盒：每个盒子独立开奖；同一收礼人同一奖品合并为一笔记录（金额与逐盒记账完全相同）
          const by = {};
          for (let n = 0; n < qty; n++) { const prize = drawBox(g.box); by[prize.id] = (by[prize.id] || 0) + 1; draws.push({ to: toId, prize: prize.id }); }
          postEntry(from, 'coin', -g.price * qty, 'gift_send', { to: toId, giftId: g.id, qty, value: g.price * qty, roomId, self: toId === fromId, box: true, prizes: by }, txId);
          from.giftSpent += g.price * qty; grantBadge(fromId, 'b_gift');
          if (toId !== fromId) { let fm = S.fanMedals.find(f => f.holder === fromId && f.idol === toId); if (!fm) { fm = { holder: fromId, idol: toId, exp: 0, at: now() }; S.fanMedals.push(fm); } fm.exp += g.price * qty; }
          if (roomId) { let rmd = S.roomMedals.find(r => r.uid === fromId && r.roomId === roomId); if (!rmd) { rmd = { uid: fromId, roomId, exp: 0, at: now() }; S.roomMedals.push(rmd); } rmd.exp += g.price * qty; }
          Object.keys(by).forEach(pid => {
            const prize = S.gifts.find(x => x.id === pid); const n = by[pid];
            const recvAmt = Math.floor(prize.price * S.config.giftReceiverPct / 100) * n; const plat = g.price * n - recvAmt;
            postEntry(to, 'coin', recvAmt, 'gift_recv', { from: fromId, giftId: pid, box: g.id, qty: n, value: prize.price * n, paid: g.price * n, roomId, self: toId === fromId }, txId);
            platformEntry(plat, 'gift_commission', { from: fromId, to: toId, value: g.price * n, box: g.id, prize: pid, qty: n }, txId);
            S.platform.giftIncome += plat;
            if (prize.fx === 'pendant') S.pendants[toId] = { img: prize.art.slice(4), until: now() + S.config.pendantMs, from: fromId };
            if (prize.fx === 'fairytale') { S.broadcasts.push({ id: uid('BC'), scope: roomId ? 'room' : 'global', from: fromId, to: toId, giftId: pid, qty: n, roomId, at: now() }); if (S.broadcasts.length > 50) S.broadcasts.shift(); }
            if (roomId) addHeart(roomId, toId, prize.price * n);
            if (roomId && S.roomMsgs[roomId]) S.roomMsgs[roomId].push({ id: uid('RM'), uid: fromId, kind: 'gift', to: toId, giftId: pid, box: g.id, qty: n, at: now() });
          });
          if (roomId && S.roomMsgs[roomId] && S.roomMsgs[roomId].length > 300) S.roomMsgs[roomId].splice(0, S.roomMsgs[roomId].length - 300);
          return;
        }
        if (toId !== fromId) { taskStat(fromId, "giftSend", value); taskStat(toId, "giftRecv", value); } // 任务中心统计：送给自己不算
        if (fromBackpack) { // 背包礼物（首充赠送）：待确认 — 由平台承担收礼方 70%
          S.backpack[fromId][giftId] -= qty;
          // 背包礼物本来就是玩家自己的：想送就送，不经过平台余额、不做任何额外限制
          postEntry(to, 'coin', recv, 'gift_recv', { from: fromId, giftId, qty, value, backpack: true, roomId, self: toId === fromId }, txId);
        } else {
          postEntry(from, 'coin', -value, 'gift_send', { to: toId, giftId, qty, value, roomId, self: toId === fromId, batch: list.length }, txId);
          postEntry(to, 'coin', recv, 'gift_recv', { from: fromId, giftId, qty, value, roomId, self: toId === fromId }, txId);
          platformEntry(platform, 'gift_commission', { from: fromId, to: toId, value }, txId);
          S.platform.giftIncome += platform;
          from.giftSpent += value; // 等级只计实际送出礼物；已确认：送给自己的礼物同样计入财富等级与 VIP
          grantBadge(fromId, 'b_gift');
          if (toId !== fromId) { // 粉丝勋章只在送给他人时累积
            let fm = S.fanMedals.find(f => f.holder === fromId && f.idol === toId);
            if (!fm) { fm = { holder: fromId, idol: toId, exp: 0, at: now() }; S.fanMedals.push(fm); }
            fm.exp += value;
          }
          if (roomId) { let rmd = S.roomMedals.find(r => r.uid === fromId && r.roomId === roomId); if (!rmd) { rmd = { uid: fromId, roomId, exp: 0, at: now() }; S.roomMedals.push(rmd); } rmd.exp += value; }
        }
        if (roomId) addHeart(roomId, toId, value);
        if (roomId && S.roomMsgs[roomId]) S.roomMsgs[roomId].push({ id: uid('RM'), uid: fromId, kind: 'gift', to: toId, giftId, qty, at: now() });
      });
      if (!fromBackpack && levelOf(from.giftSpent).level >= 20) grantBadge(fromId, 'b_lv20');
      const bc = !g.box && !g.boxOnly && g.broadcast; let bscope = null;
      if (bc && bc.mode === 'tiered') { bscope = tierBroadcast(g, value, list.length); if (bscope) { S.broadcasts.push({ id: uid('BC'), scope: bscope, from: fromId, to: list[0], tos: list.slice(), giftId: g.id, qty, total: value * list.length, roomId, at: now() }); if (S.broadcasts.length > 50) S.broadcasts.shift(); } }
      else if (bc && bc.mode !== 'none' && (bc.mode === 'all' || value >= (+bc.min || 0))) list.forEach(toId => { S.broadcasts.push({ id: uid('BC'), scope: roomId ? 'room' : 'global', from: fromId, to: toId, giftId: g.id, qty, roomId, at: now() }); if (S.broadcasts.length > 50) S.broadcasts.shift(); });
      S.ledger.filter(e => e.txId === txId && e.cat === 'gift_recv').forEach(e => collect(e.userId, (e.meta || {}).giftId)); // 收藏：收到的每种礼物
      S.ledger.filter(e => e.txId === txId && e.cat === 'gift_recv').forEach(e => { if (!S.ledger.some(x => x.userId === e.userId && x.cat === 'gift_recv' && x.txId !== txId && (x.meta || {}).giftId === e.meta.giftId)) hostTrack(e.userId, d => { d.newGift++; }); }); // 点亮新礼物图标
      return { txId, value, recv, platform, count: list.length, total, draws, broadcast: bscope, anim: g.price >= (S.config.animMinPrice || 5200) };
    }));
  }

  /* ---------- level & VIP ---------- */
  /* 财富等级（已确认）：Lv.0–100，累计有效送礼消费，永久累计，不重置、不掉级 */
  function levelThreshold(n) { return WEALTH_TABLE[Math.max(0, Math.min(100, n))]; }
  function levelOf(spent) {
    spent = spent || 0; let lv = 0;
    while (lv < 100 && WEALTH_TABLE[lv + 1] <= spent) lv++;
    const next = lv < 100 ? WEALTH_TABLE[lv + 1] : null;
    return { level: lv, next, need: next == null ? 0 : next - spent, cur: WEALTH_TABLE[lv], tier: lv === 0 ? 0 : Math.ceil(lv / 20), max: lv === 100 };
  }
  function vipSpend(userId) {
    const since = now() - S.config.vip.periodDays * DAY;
    // 2026-11-27：只算自己充值得到的币币（含后台代充）；收礼返币、首充额外赠币、奖励都不算
    return S.ledger.filter(e => e.userId === userId && e.wallet === 'coin' && (e.cat === 'recharge' || e.cat === 'dc_topup') && e.amount > 0 && e.at >= since).reduce((a, e) => a + e.amount, 0); // 红包不算 VIP（已确认）
  }
  function vipLevel(userId) {
    const u = S.users[userId]; if (!u) return 0;
    if (u.vipOverride != null) return u.vipOverride;
    const sp = vipSpend(userId); let lv = 0;
    S.config.vip.tiers.forEach(t => { if (sp >= t.threshold) lv = Math.max(lv, t.lv); });
    return lv;
  }

  /* ---------- mall ---------- */
  const DUR = { d7: 7 * DAY, d30: 30 * DAY, perm: null };
  function buyMall(userId, itemId, dur, reqId) {
    return tx(() => once(reqId, () => {
      const u = S.users[userId]; const it = S.mall.find(m => m.id === itemId);
      if (!it || !it.listed) fail('NOT_FOUND');
      const price = it.prices[dur]; if (!price) fail('BAD_DURATION');
      const txId = uid('TX');
      postEntry(u, 'coin', -price, 'mall', { itemId, dur }, txId);
      S.platform.mallIncome = (S.platform.mallIncome || 0) + price;
      const inv = S.inventory[userId] = S.inventory[userId] || [];
      let inst = inv.find(i => i.itemId === itemId && !isExpired(i));
      if (inst && S.config.mallRepeat === 'stack') {
        if (inst.perm || DUR[dur] == null) { inst.perm = true; inst.remainingMs = null; }
        else inst.remainingMs += DUR[dur];
      } else {
        inst = { instId: uid('I'), itemId, cat: it.cat, perm: DUR[dur] == null, remainingMs: DUR[dur], activeSince: null, equipped: false, acquiredAt: now() };
        inv.push(inst);
      }
      return { txId, instId: inst.instId };
    }));
  }
  // 装饰商城购买：选期限 → 检查余额 → 扣币币 → 发放（同款续费 / 升级永久）→ 账单 + 订单（保存当时价格与到期时间）
  function decoGive(userId, it, ms, source, sourceId) { const inv = S.inventory[userId] = S.inventory[userId] || []; let inst = inv.find(i => i.itemId === it.id && i.source === source && i.expiresAt !== undefined);
    const before = inst ? (inst.perm ? 'perm' : inst.expiresAt) : null;
    if (!inst) { inst = { instId: uid('I'), itemId: it.id, cat: it.cat, perm: ms == null, expiresAt: ms == null ? null : now() + ms, equipped: false, acquiredAt: now(), source, sourceId: sourceId || null }; inv.push(inst); }
    else if (ms == null) { inst.perm = true; inst.expiresAt = null; } // 升级永久：不重复生成同款
    else inst.expiresAt = Math.max(inst.expiresAt || 0, now()) + ms; // 未过期：原到期 + 期限；已过期：现在 + 期限
    return { inst, before, after: inst.perm ? 'perm' : inst.expiresAt }; }
  function buyDeco(userId, itemId, dur, reqId) {
    return tx(() => once(reqId, () => { const u = S.users[userId]; const it = S.mall.find(m => m.id === itemId && m.deco); if (!u || !it || !it.listed) fail('NOT_FOUND');
      const price = +it.prices[dur]; if (!(price > 0) || !(dur in DUR)) fail('BAD_DURATION');
      const own = (S.inventory[userId] || []).find(i => i.itemId === itemId && i.source === 'mall'); if (own && own.perm) fail('ALREADY_PERM');
      if (u.coins < price) fail('INSUFFICIENT_COINS', { need: price, have: u.coins });
      const txId = uid('TX'); const b0 = u.coins; postEntry(u, 'coin', -price, 'deco', { itemId, dur, name: it.name }, txId); S.platform.mallIncome = (S.platform.mallIncome || 0) + price;
      const g = decoGive(userId, it, DUR[dur], 'mall', txId);
      const order = { id: uid('DO'), uid: userId, itemId, cat: it.cat, name: Object.assign({}, it.name), dur, paid: price, at: now(), before: b0, after: u.coins, expBefore: g.before, expAfter: g.after, status: 'ok', txId };
      (S.decoOrders = S.decoOrders || []).push(order); return { orderId: order.id, instId: g.inst.instId, expiresAt: g.inst.expiresAt, perm: g.inst.perm, paid: price }; }));
  }
  function adminGrantDeco(actor, userId, itemId, days, note, reqId) {
    return tx(() => once(reqId, () => { need(actor, 'shop.manage'); const u = S.users[userId]; const it = S.mall.find(m => m.id === itemId && m.deco); if (!u || !it) fail('NOT_FOUND');
      const ms = days == null || days === '' ? null : (+days > 0 && isInt(+days) ? +days * DAY : fail('BAD_DURATION'));
      const g = decoGive(userId, it, ms, 'admin', actor);
      (S.decoOrders = S.decoOrders || []).push({ id: uid('DO'), uid: userId, itemId, cat: it.cat, name: Object.assign({}, it.name), dur: ms == null ? 'perm' : 'd' + days, paid: 0, at: now(), expBefore: g.before, expAfter: g.after, status: 'grant', admin: actor, note: note || '' });
      alog(actor, 'shop', 'grant_deco', userId, 'ok', { itemId, days: ms == null ? 'perm' : +days, note: note || '' });
      adminNotify(userId, `管理员「${nickOf(actor)}」送给你装饰「${it.name.zh}」${ms == null ? '（永久）' : '（' + days + ' 天）'}，已放入「我的装饰」`, `Admin "${nickOf(actor)}" gave you the decoration "${it.name.en}" ${ms == null ? '(permanent)' : '(' + days + ' days)'}`);
      return { instId: g.inst.instId }; }));
  }
  function saveDecoItem(actor, id, d) {
    return tx(() => { need(actor, 'shop.manage'); const it = S.mall.find(m => m.id === id && m.deco); if (!it) fail('NOT_FOUND'); const before = JSON.stringify({ name: it.name, prices: it.prices, listed: it.listed, sort: it.sort });
      const pr = d.prices || {}; ['d7', 'd30', 'perm'].forEach(k => { if (pr[k] != null) { const v = +pr[k]; if (!isInt(v) || v < 1) fail('NOT_INTEGER'); it.prices[k] = v; } });
      if (d.zh) it.name.zh = String(d.zh).slice(0, 20); if (d.en) it.name.en = String(d.en).slice(0, 40); if (d.descZh != null) it.desc.zh = String(d.descZh).slice(0, 120); if (d.descEn != null) it.desc.en = String(d.descEn).slice(0, 200);
      if (d.listed != null) it.listed = !!d.listed; if (d.sort != null && isInt(+d.sort)) it.sort = +d.sort; if (d.art) Object.assign(it.art, d.art);
      alog(actor, 'shop', 'save_deco', id, 'ok', { before, after: JSON.stringify({ name: it.name, prices: it.prices, listed: it.listed, sort: it.sort }) }); return true; });
  }
  function remainingOf(inst) {
    if (inst.perm) return Infinity; if (inst.expiresAt != null) return Math.max(0, inst.expiresAt - now()); // 新装饰：固定到期时间（不因卸下而暂停）
    return Math.max(0, inst.remainingMs - (inst.activeSince != null ? now() - inst.activeSince : 0));
  }
  function isExpired(inst) { return !inst.perm && remainingOf(inst) <= 0; }
  function sweepExpired(userId) { // 到期自动失效
    const inv = S.inventory[userId] || []; let changed = false;
    inv.forEach(i => { if (i.equipped && isExpired(i)) { i.equipped = false; if (i.expiresAt == null) { i.remainingMs = 0; i.activeSince = null; } changed = true; } }); // 到期：自动卸下、恢复默认，不删记录
    return changed;
  }
  function equip(userId, instId) {
    return tx(() => {
      const inv = S.inventory[userId] || []; const inst = inv.find(i => i.instId === instId);
      if (!inst) fail('NOT_FOUND'); if (isExpired(inst)) fail('EXPIRED');
      inv.filter(i => i.cat === inst.cat && i.equipped && i !== inst).forEach(pauseInst); // 同类只能装备一件
      inst.equipped = true; if (!inst.perm && inst.expiresAt == null) inst.activeSince = now(); // 旧装饰：装备才计时；新装饰：到期时间固定
      return true;
    });
  }
  function pauseInst(i) { if (i.expiresAt != null) { i.equipped = false; return; } if (!i.perm && i.activeSince != null) { i.remainingMs = Math.max(0, i.remainingMs - (now() - i.activeSince)); } i.activeSince = null; i.equipped = false; }
  function unequip(userId, instId) {
    return tx(() => { const inst = (S.inventory[userId] || []).find(i => i.instId === instId); if (!inst) fail('NOT_FOUND'); pauseInst(inst); return true; });
  }
  function equippedOf(userId) {
    const out = {}; (S.inventory[userId] || []).forEach(i => { if (i.equipped && !isExpired(i)) out[i.cat] = S.mall.find(m => m.id === i.itemId); });
    return out;
  }

  /* ---------- redeem codes ---------- */
  function redeem(userId, code, reqId) {
    return tx(() => once(reqId, () => {
      const c = S.redeemCodes.find(r => r.code.toUpperCase() === String(code || '').trim().toUpperCase());
      if (!c) fail('CODE_INVALID');
      if (!c.active) fail('CODE_DISABLED');
      if (c.expiresAt && now() > c.expiresAt) fail('CODE_EXPIRED');
      if (c.exclusive.length && !c.exclusive.includes(userId)) fail('CODE_NOT_FOR_YOU');
      if (c.claims.some(x => x.userId === userId)) fail('CODE_CLAIMED'); // 每个账号每个兑换码限领一次
      if (c.claims.length >= c.maxClaims) fail('CODE_SOLD_OUT');
      const rewards = normRewards(c); rewards.forEach(checkReward); // 先全部校验，任何一项不可发放则整体不发放
      const u = S.users[userId]; const txId = uid('TX'); let coins = 0;
      rewards.forEach(rw => {
        if (rw.type === 'coin') { postEntry(u, 'coin', +rw.amount, 'redeem', { code: c.code }, txId); coins += +rw.amount; }
        else if (rw.type === 'rm') postEntry(u, 'rm', +rw.amount, 'redeem', { code: c.code }, txId);
        else if (rw.type === 'gift' || rw.type === 'box') { const bp = S.backpack[userId] = S.backpack[userId] || {}; bp[rw.itemId] = (bp[rw.itemId] || 0) + (+rw.amount); }
        else if (['frame', 'vehicle', 'bubble'].includes(rw.type)) grantItem(userId, S.mall.find(m => m.id === rw.itemId), +rw.days || 0);
        else if (rw.type === 'badge') grantBadge(userId, rw.itemId);
      });
      c.claims.push({ userId, at: now(), txId, rewards: rewards.map(x => Object.assign({}, x)) });
      return { txId, coins, rewards };
    }));
  }

  /* ---------- admin finance ---------- */
  function audit(admin, action, target, reason, detail) {
    S.audit.unshift({ id: uid('AU'), admin, action, target, reason: reason || '', detail: detail || null, at: now() });
  }
  function adminAdjust(admin, userId, wallet, delta, reason, reqId) {
    return tx(() => once(reqId, () => {
      if (!reason || !reason.trim()) fail('REASON_REQUIRED');
      if (!isInt(delta) || delta === 0) fail('NOT_INTEGER');
      if (wallet === 'rm' && !S.config.rmAdjustEnabled) fail('PENDING_FEATURE');
      const txId = uid('TX');
      postEntry(S.users[userId], wallet, delta, 'admin_adjust', { admin, reason }, txId);
      { const a = amtText(wallet, Math.abs(delta)), n = noteText(reason), who = nickOf(admin); adminNotify(userId, delta >= 0 ? `管理员「${who}」为你的账户增加了 ${a.zh}${n.zh}` : `管理员「${who}」从你的账户扣除了 ${a.zh}${n.zh}`, delta >= 0 ? `Admin "${who}" added ${a.en} to your account${n.en}` : `Admin "${who}" deducted ${a.en}${n.en}`); }
      audit(admin, 'adjust_' + wallet, userId, reason, { delta, txId });
      return { txId };
    }));
  }
  function reverse(admin, entryTxId, reason, reqId) { // 冲正：追加反向分录，不删除历史
    return tx(() => once(reqId, () => {
      if (!reason || !reason.trim()) fail('REASON_REQUIRED');
      const entries = S.ledger.filter(e => e.txId === entryTxId && !e.meta.reversalOf);
      if (!entries.length) fail('NOT_FOUND');
      if (S.ledger.some(e => e.meta && e.meta.reversalOf === entryTxId)) fail('ALREADY_REVERSED');
      const txId = uid('RV');
      entries.forEach(e => {
        if (e.userId === 'PLATFORM') platformEntry(-e.amount, 'reversal', { reversalOf: entryTxId, admin, reason }, txId);
        else { postEntry(S.users[e.userId], e.wallet, -e.amount, 'reversal', { reversalOf: entryTxId, admin, reason, origCat: e.cat }, txId);
          const a = amtText(e.wallet, Math.abs(e.amount)), n = noteText(reason); adminNotify(e.userId, `管理员「${nickOf(admin)}」撤回了你的一笔交易（${e.amount > 0 ? '扣回' : '退回'} ${a.zh}）${n.zh}`, `Admin "${nickOf(admin)}" reversed one of your transactions (${a.en})${n.en}`); }
        if (e.cat === 'gift_send') S.users[e.userId].giftSpent = Math.max(0, S.users[e.userId].giftSpent + e.amount);
        if (e.cat === 'gift_commission') S.platform.giftIncome -= e.amount;
      });
      audit(admin, 'reversal', entryTxId, reason, { txId });
      return { txId };
    }));
  }
  function rewardBudget() {
    const cap = Math.floor(S.platform.giftIncome * S.config.rewardBudgetPct / 100);
    return { cap, paid: S.platform.rewardsPaid, left: Math.max(0, cap - S.platform.rewardsPaid), platformCoins: S.platform.coins };
  }
  function payReward(userId, coins, kind, meta, txId) { // 所有奖励由平台 30% 承担，不可超预算
    if (!isInt(coins) || coins <= 0) fail('NOT_INTEGER');
    if (rewardBudget().left < coins) fail('REWARD_BUDGET');
    platformEntry(-coins, 'reward_out', { to: userId, kind, ...meta }, txId);
    postEntry(S.users[userId], 'coin', coins, 'reward', { kind, ...meta }, txId);
    S.platform.rewardsPaid += coins;
  }

  /* ---------- guild ---------- */
  function guildOf(userId) { const u = S.users[userId]; return u && u.guildId ? S.guilds.find(g => g.id === u.guildId && g.status === 'active') : null; }
  function guildRole(userId) { const g = guildOf(userId); if (!g) return null; const m = g.members.find(x => x.uid === userId); return m && m.role; }
  const canManageGuild = r => ['leader', 'vice', 'admin'].includes(r);
  function periodIndex(ts) { return Math.floor(ts / (S.config.guild.periodDays * DAY)); }
  function periodRange(idx) { const p = S.config.guild.periodDays * DAY; return [idx * p, (idx + 1) * p]; }
  // 公会流水：只算在「这个公会底下的房间」里的送礼；个人厅、别的公会的厅都不算
  function memberFlow(userId, idx, gid) {
    const [a, b] = periodRange(idx); const cat = S.config.guild.flowBasis === 'sent' ? 'gift_send' : 'gift_recv';
    if (gid === undefined) { const u = S.users[userId]; gid = u && u.guildId; } if (!gid) return 0;
    const rooms = new Set(S.rooms.filter(r => r.guildId === gid).map(r => r.id)); if (!rooms.size) return 0;
    return S.ledger.filter(e => e.userId === userId && e.cat === cat && e.at >= a && e.at < b && rooms.has((e.meta || {}).roomId)).reduce((s, e) => s + (e.meta.value || Math.abs(e.amount)), 0);
  }
  function guildFlow(gid, idx) {
    const g = S.guilds.find(x => x.id === gid); if (!g) return { total: 0, members: [] };
    const members = g.members.map(m => ({ uid: m.uid, role: m.role, flow: memberFlow(m.uid, idx, gid) })).sort((a, b) => b.flow - a.flow);
    return { total: members.reduce((s, m) => s + m.flow, 0), members };
  }
  function guildRanking(idx) {
    return S.guilds.filter(g => g.status === 'active').map(g => ({ g, ...guildFlow(g.id, idx) })).sort((a, b) => b.total - a.total);
  }
  function tierFor(flow) { let t = null; S.config.guild.rewardTiers.forEach(x => { if (flow >= x.flow) t = x; }); return t; }
  function nextTier(flow) { return S.config.guild.rewardTiers.find(x => x.flow > flow) || null; }
  function guildRewardPreview(gid, idx) {
    const f = guildFlow(gid, idx); const t = tierFor(f.total); if (!t) return { tier: null, items: [], total: 0, flow: f };
    const g = S.guilds.find(x => x.id === gid);
    const items = [{ uid: g.leader, kind: 'leader', coins: Math.floor(f.total * t.leaderPct / 100) }];
    f.members.forEach(m => { const c = Math.floor(m.flow * t.memberPct / 100); if (c > 0) items.push({ uid: m.uid, kind: 'member', coins: c }); });
    return { tier: t, items, total: items.reduce((s, i) => s + i.coins, 0), flow: f };
  }
  function settleGuild(admin, gid, idx, reqId) {
    return tx(() => once(reqId, () => {
      if (S.guildRewards.some(r => r.gid === gid && r.period === idx)) fail('ALREADY_SETTLED');
      const p = guildRewardPreview(gid, idx); if (!p.tier) fail('NO_TIER');
      if (rewardBudget().left < p.total) fail('REWARD_BUDGET');
      const txId = uid('GR');
      p.items.forEach(i => payReward(i.uid, i.coins, 'guild_' + i.kind, { gid, period: idx }, txId));
      S.guildRewards.push({ gid, period: idx, total: p.total, items: p.items, txId, admin, at: now() });
      audit(admin, 'guild_settle', gid, 'period ' + idx, { total: p.total });
      return { txId, total: p.total };
    }));
  }
  function applyGuildCreate(userId, name, reason) {
    return tx(() => {
      if (guildOf(userId)) fail('ALREADY_IN_GUILD');
      if (S.guildApps.some(a => a.uid === userId && a.status === 'pending')) fail('ALREADY_APPLIED');
      if (!name || !name.trim()) fail('EMPTY');
      S.guildApps.push({ id: uid('GA'), uid: userId, name: name.trim(), reason, status: 'pending', at: now() }); return true;
    });
  }
  function applyGuildJoin(userId, gid, note) {
    return tx(() => {
      if (guildOf(userId)) fail('ALREADY_IN_GUILD'); // 每人仅一个公会
      if (S.guildJoinApps.some(a => a.uid === userId && a.guildId === gid && a.status === 'pending')) fail('ALREADY_APPLIED');
      S.guildJoinApps.push({ id: uid('GJ'), uid: userId, guildId: gid, note: note || '', status: 'pending', at: now() }); return true;
    });
  }
  function reviewGuildJoin(actorId, appId, approve) {
    return tx(() => {
      const a = S.guildJoinApps.find(x => x.id === appId); if (!a || a.status !== 'pending') fail('NOT_FOUND');
      const g = S.guilds.find(x => x.id === a.guildId);
      const ag = guildOf(actorId);
      if (!(ag && ag.id === g.id && canManageGuild(guildRole(actorId)))) fail('NO_PERMISSION');
      if (approve) {
        if (guildOf(a.uid)) { a.status = 'void'; fail('ALREADY_IN_GUILD'); }
        g.members.push({ uid: a.uid, role: 'member', joinedAt: now() }); S.users[a.uid].guildId = g.id; grantBadge(a.uid, 'b_guild');
        S.guildJoinApps.filter(x => x.uid === a.uid && x.status === 'pending' && x !== a).forEach(x => { x.status = 'void'; });
        pushNotif(a.uid, { type: 'system', text: { zh: `你已加入公会「${g.name}」`, en: `You joined guild "${g.nameEn || g.name}"` } });
      } else pushNotif(a.uid, { type: 'system', text: { zh: `公会「${g.name}」拒绝了你的申请`, en: `Guild "${g.nameEn || g.name}" declined your request` } });
      a.status = approve ? 'approved' : 'rejected'; a.reviewer = actorId; a.reviewedAt = now(); return true;
    });
  }
  function requestGuildExit(userId, reason) {
    return tx(() => {
      const g = guildOf(userId); if (!g) fail('NOT_IN_GUILD');
      if (g.leader === userId) fail('LEADER_CANNOT_EXIT');
      if (S.guildExits.some(x => x.uid === userId && x.status === 'pending')) fail('ALREADY_APPLIED');
      S.guildExits.push({ id: uid('GX'), uid: userId, guildId: g.id, reason: reason || '', status: 'pending', at: now(), autoAt: null }); return true;
    });
  }
  function removeMember(g, userId) { g.members = g.members.filter(m => m.uid !== userId); S.users[userId].guildId = null; }
  function reviewGuildExit(actorId, exitId, action) { // action: approve | defer
    return tx(() => {
      const x = S.guildExits.find(e => e.id === exitId); if (!x || x.status !== 'pending') fail('NOT_FOUND');
      const g = S.guilds.find(q => q.id === x.guildId);
      if (g.leader !== actorId) fail('NO_PERMISSION'); // 退出申请由会长处理
      if (action === 'approve') { removeMember(g, x.uid); x.status = 'approved'; pushNotif(x.uid, { type: 'system', text: { zh: `会长已批准你退出「${g.name}」`, en: `Your exit from "${g.nameEn || g.name}" was approved` } }); }
      else if (action === 'defer') { x.autoAt = now() + S.config.guild.exitDeferDays * DAY; x.deferred = true; }
      x.reviewer = actorId; return true;
    });
  }
  function processAutoExits() { // 待确认：暂缓 3 天后自动批准
    if (!S.config.guild.exitAutoApprove) return;
    let changed = false;
    S.guildExits.forEach(x => { if (x.status === 'pending' && x.autoAt && now() >= x.autoAt) { const g = S.guilds.find(q => q.id === x.guildId); if (g) removeMember(g, x.uid); x.status = 'auto_approved'; changed = true; } });
    if (changed) save();
  }
  function setGuildRole(actorId, gid, targetId, role) {
    return tx(() => {
      const g = S.guilds.find(x => x.id === gid); if (g.leader !== actorId) fail('NO_PERMISSION');
      if (!['vice', 'admin', 'member'].includes(role)) fail('BAD_ROLE');
      const m = g.members.find(x => x.uid === targetId); if (!m || m.role === 'leader') fail('NO_PERMISSION');
      m.role = role; return true;
    });
  }
  function weekTaskProgress(userId, t) {
    const [a, b] = periodRange(periodIndex(now()));
    if (t.type === 'level') return levelOf(S.users[userId].giftSpent).level;
    if (t.type === 'weekSend') return S.ledger.filter(e => e.userId === userId && e.cat === 'gift_send' && e.at >= a && e.at < b).reduce((s, e) => s - e.amount, 0);
    if (t.type === 'weekRecv') return S.ledger.filter(e => e.userId === userId && e.cat === 'gift_recv' && e.at >= a && e.at < b).reduce((s, e) => s + (e.meta.value || 0), 0);
    if (t.type === 'roomMsgs') { const g = guildOf(userId); if (!g) return 0; const rids = S.rooms.filter(r => r.guildId === g.id).map(r => r.id); return rids.reduce((s, r) => s + (S.roomMsgs[r] || []).filter(m => m.uid === userId && m.kind === 'text').length, 0); }
    return 0;
  }
  function claimTask(userId, taskId, reqId) {
    return tx(() => once(reqId, () => {
      if (!guildOf(userId)) fail('GUILD_ONLY'); // 任务中心仅公会成员
      const t = S.guildTasks.find(x => x.id === taskId); if (!t) fail('NOT_FOUND');
      const key = t.type === 'level' ? 'once' : String(periodIndex(now()));
      if (S.taskClaims.some(c => c.uid === userId && c.taskId === taskId && c.key === key)) fail('TASK_CLAIMED');
      if (weekTaskProgress(userId, t) < t.target) fail('TASK_INCOMPLETE');
      const txId = uid('TK');
      payReward(userId, t.reward, 'task', { taskId }, txId);
      S.taskClaims.push({ uid: userId, taskId, key, at: now(), txId });
      return { txId };
    }));
  }

  /* ---------- social ---------- */
  const isFollowing = (a, b) => S.follows.some(f => f.from === a && f.to === b);
  const isFriend = (a, b) => isFollowing(a, b) && isFollowing(b, a);
  function toggleFollow(a, b) { return tx(() => { if (a === b) fail('SELF'); const i = S.follows.findIndex(f => f.from === a && f.to === b); if (i >= 0) S.follows.splice(i, 1); else { if ((S.blacklist[b] || []).includes(a)) fail('BLOCKED'); S.follows.push({ from: a, to: b, at: now() }); pushNotif(b, { type: 'follow', from: a }); } return i < 0; }); }
  function toggleBlock(a, b) { return tx(() => { const l = S.blacklist[a] = S.blacklist[a] || []; const i = l.indexOf(b); if (i >= 0) l.splice(i, 1); else { l.push(b); S.follows = S.follows.filter(f => !(f.from === a && f.to === b) && !(f.from === b && f.to === a)); } return i < 0; }); }
  function togglePinUser(a, b) { return tx(() => { const l = S.pinnedUsers[a] = S.pinnedUsers[a] || []; const i = l.indexOf(b); if (i >= 0) l.splice(i, 1); else l.push(b); return i < 0; }); }
  function pushNotif(userId, n) { (S.notifications[userId] = S.notifications[userId] || []).unshift({ id: uid('N'), read: false, at: now(), ...n }); }
  function pushPopup(userId, p) { (S.popups[userId] = S.popups[userId] || []).push({ id: uid('PU'), at: now(), ...p }); }

  function dmKey(a, b) { return [a, b].sort().join('|'); }
  function getOrCreateDm(a, b) { const k = dmKey(a, b); let c = S.dms.find(d => d.key === k); if (!c) { c = { id: uid('D'), key: k, users: [a, b], msgs: [] }; S.dms.push(c); } return c; }
  /* ===================== 收藏等级（独立等级：收集过多少种不同的礼物） =====================
     u.coll = { 礼物ID: 第一次收藏的时间 } —— 永久保存；删除商城礼物、改门槛都不会清掉 */
  const COLL_NAMES = [['未解锁', 'Locked'], ['初遇', 'First Discovery'], ['珍藏', 'Collector'], ['瑰宝', 'Precious Treasure'], ['稀世', 'Rare Treasure'], ['传奇', 'Legendary Collector']];
  const collThresholds = () => ((S.config.collection && S.config.collection.thresholds) || [20, 40, 80, 160, 320]);
  function collect(uidv, giftId, at) { const u = S.users[uidv]; if (!u || !giftId) return; const c = u.coll = u.coll || {}; if (!c[giftId]) c[giftId] = at || now(); }
  function collCount(uidv) { const u = S.users[uidv]; return u && u.coll ? Object.keys(u.coll).length : 0; }
  function collLevelOf(n) { const t = collThresholds(); let lv = 0; while (lv < 5 && n >= t[lv]) lv++; return { level: lv, count: n, next: lv < 5 ? t[lv] : null, need: lv < 5 ? t[lv] - n : 0, prev: lv ? t[lv - 1] : 0, name: COLL_NAMES[lv] }; }
  function collLevel(uidv) { return collLevelOf(collCount(uidv)); }

  /* ===================== 主播任务（只有加入公会的人才是主播） ===================== */
  const HOST_EXP = [0, 300, 1000, 3000, 8000, 20000]; // Lv.0–5 所需累计经验
  const HOST_TASKS = [['seat', 60, 10, '排挡时长', '分钟'], ['heart', 500, 50, '累计获得心动', ''], ['dm', 5, 10, '与用户发送私信', '位'], ['msg', 2, 10, '在公聊广场发送消息', '条'], ['moment', 1, 20, '发布有效动态（图片 + 15 字以上）', '条'], ['gift', 1, 20, '点亮礼物新图标', '个']];
  const isHostU = id => !!guildOf(id);
  function hostLevelOf(exp) { exp = exp || 0; let lv = 0; while (lv < 5 && exp >= HOST_EXP[lv + 1]) lv++; return { level: lv, exp, cur: HOST_EXP[lv], next: lv < 5 ? HOST_EXP[lv + 1] : null }; }
  function hostLevel(id) { const u = S.users[id]; return u && isHostU(id) ? hostLevelOf(u.hostExp).level : 0; }
  function hostDay(id) { const u = S.users[id]; const day = mytDay(now()); if (!u.hostDay || u.hostDay.day !== day) u.hostDay = { day, seatMs: 0, heart: 0, dm: [], msg: 0, moment: 0, newGift: 0, claimed: [] }; return u.hostDay; }
  function hostTrack(id, fn) { if (!(S.users[id] && isHostU(id))) return; const d = hostDay(id); const b = { heart: d.heart, dm: d.dm.length, msg: d.msg, moment: d.moment, newGift: d.newGift }; fn(d); // 任务中心统计（每天）
    taskStat(id, "heart", d.heart - b.heart); taskStat(id, "dm", d.dm.length - b.dm); taskStat(id, "msg", d.msg - b.msg); taskStat(id, "moment", d.moment - b.moment); taskStat(id, "newGift", d.newGift - b.newGift); }
  function syncSeatClock() { // 上麦计时：在麦上开始计，下麦时加进今天的排挡时长
    const seated = new Set(); S.rooms.forEach(r => r.seats.forEach(x => { if (x.uid) seated.add(x.uid); }));
    Object.values(S.users).forEach(u => { if (seated.has(u.id)) { if (!u.seatSince) u.seatSince = now(); } else if (u.seatSince) { if (isHostU(u.id)) { const ds = mytDay(now()) * DAY - MYT; const add = now() - Math.max(u.seatSince, ds); hostDay(u.id).seatMs += add; taskStat(u.id, "seatMs", add); } u.seatSince = null; } });
  }
  function hostProgress(id) {
    const u = S.users[id]; if (!u) return []; const day = mytDay(now()); const d = u.hostDay && u.hostDay.day === day ? u.hostDay : null; const ds = day * DAY - MYT;
    const cur = { seat: Math.floor(((d ? d.seatMs : 0) + (u.seatSince ? now() - Math.max(u.seatSince, ds) : 0)) / 60000), heart: d ? d.heart : 0, dm: d ? d.dm.length : 0, msg: d ? d.msg : 0, moment: d ? d.moment : 0, gift: d ? d.newGift : 0 };
    return HOST_TASKS.map(([tid, need, exp, zh, unit]) => ({ id: tid, need, exp, zh, unit, cur: Math.min(cur[tid], need), done: cur[tid] >= need, claimed: !!(d && d.claimed.includes(tid)) }));
  }
  function hostGrant(id, tid) { // 发放经验（服务器先检查过任务完成）
    return tx(() => { if (!isHostU(id)) fail('NOT_HOST'); const t = HOST_TASKS.find(x => x[0] === tid); if (!t) fail('NOT_FOUND'); const d = hostDay(id); if (d.claimed.includes(tid)) fail('ALREADY_CLAIMED');
      const u = S.users[id]; const before = hostLevelOf(u.hostExp).level; d.claimed.push(tid); u.hostExp = (u.hostExp || 0) + t[2]; const after = hostLevelOf(u.hostExp).level;
      if (after > before) pushNotif(id, { type: 'system', text: { zh: `恭喜升级为主播 Lv.${after}！奖励已解锁，可在「任务中心 → 奖励」查看。`, en: `You reached Host Lv.${after}! Rewards unlocked.` } });
      return { exp: t[2], total: u.hostExp, level: after }; });
  }
  function claimHostTask(id, tid) { const p = hostProgress(id).find(x => x.id === tid); if (!isHostU(id)) fail('NOT_HOST'); if (!p) fail('NOT_FOUND'); if (p.claimed) fail('ALREADY_CLAIMED'); if (!p.done) fail('TASK_NOT_DONE'); return hostGrant(id, tid); }
  function hostRank() { return Object.values(S.users).filter(u => isHostU(u.id) && u.status !== 'banned').map(u => ({ uid: u.id, exp: u.hostExp || 0, level: hostLevelOf(u.hostExp).level })).sort((a, b) => b.exp - a.exp).slice(0, 50); }
  function sendDm(a, b, text, sticker) {
    return tx(() => {
      text = String(text || '').trim(); if (sticker && !STICKERS.some(x => x.id === sticker)) fail('NOT_FOUND'); if (!text && !sticker) fail('EMPTY'); if (text.length > 500) fail('TOO_LONG');
      if ((S.blacklist[b] || []).includes(a)) fail('BLOCKED');
      if ((S.blacklist[a] || []).includes(b)) fail('YOU_BLOCKED');
      const c = getOrCreateDm(a, b); const m = { id: uid('M'), from: a, text: sticker ? '' : text, at: now() }; if (sticker) m.sticker = sticker; c.msgs.push(m);
      if (a !== b) hostTrack(a, d => { if (!d.dm.includes(b)) d.dm.push(b); });
      [a, b].forEach(x => { const meta = convMeta(x, c.id); meta.archived = false; meta.deletedBefore = meta.deletedBefore || 0; });
      return c.id;
    });
  }
  function convMeta(userId, cid) { const all = S.convMeta[userId] = S.convMeta[userId] || {}; return all[cid] = all[cid] || { pinned: false, archived: false, deletedBefore: 0, readAt: 0 }; }
  function setConv(userId, cids, patch) { return tx(() => { cids.forEach(cid => Object.assign(convMeta(userId, cid), patch)); return true; }); }
  function deleteConvs(userId, cids) { return tx(() => { cids.forEach(cid => { const m = convMeta(userId, cid); m.deletedBefore = now() + 1; m.pinned = false; m.archived = false; }); return true; }); }

  function postMoment(userId, text, media, mentions) {
    return tx(() => {
      text = String(text || '').trim(); if (!text && !(media && media.length)) fail('EMPTY');
      const m = { id: uid('P'), author: userId, text, media: media || [], mentions: mentions || [], likes: [], bads: [], comments: [], status: 'ok', createdAt: now() };
      S.moments.unshift(m);
      m.mentions.forEach(x => pushNotif(x, { type: 'mention', from: userId, momentId: m.id }));
      Object.keys(S.pinnedUsers).forEach(owner => { if (S.pinnedUsers[owner].includes(userId)) pushNotif(owner, { type: 'pinnedPost', from: userId, momentId: m.id }); });
      return m.id;
    });
  }
  function deleteMoment(userId, mid) { return tx(() => { const m = S.moments.find(x => x.id === mid); if (!m || m.author !== userId) fail('NO_PERMISSION'); m.status = 'deleted'; m.deletedAt = now(); return true; }); }
  function reactMoment(userId, mid, kind) {
    return tx(() => { const m = S.moments.find(x => x.id === mid); if (!m) fail('NOT_FOUND');
      const other = kind === 'likes' ? 'bads' : 'likes';
      const i = m[kind].indexOf(userId); if (i >= 0) m[kind].splice(i, 1); else { m[kind].push(userId); m[other] = m[other].filter(x => x !== userId); }
      return true; });
  }
  function commentMoment(userId, mid, text) { return tx(() => { text = String(text || '').trim(); if (!text) fail('EMPTY'); const m = S.moments.find(x => x.id === mid); m.comments.push({ id: uid('C'), uid: userId, text, at: now() }); if (m.author !== userId) pushNotif(m.author, { type: 'comment', from: userId, momentId: mid }); return true; }); }
  function report(userId, type, targetId, reason, note) { return tx(() => { if (S.reports.some(r => r.reporter === userId && r.targetId === targetId && r.status === 'pending')) fail('ALREADY_REPORTED'); S.reports.push({ id: uid('RP'), type, targetId, reporter: userId, reason, note: note || '', status: 'pending', at: now() }); return true; }); }
  function logMomentView(userId, mid) { // 仅 Admin 可查看浏览日志
    const last = S.momentViews.findLast ? S.momentViews.findLast(v => v.momentId === mid && v.viewer === userId) : null;
    if (last && now() - last.at < 600000) return;
    S.momentViews.push({ momentId: mid, viewer: userId, at: now() }); LS.setItem(KEY, JSON.stringify(S));
  }
  function logProfileVisit(visitor, host) {
    if (visitor === host) return;
    const u = S.users[visitor];
    if (u.invisible && vipLevel(visitor) && S.config.vipHideVisit) return; // 待确认：隐身不留访客记录
    S.profileVisits.push({ host, visitor, at: now() }); LS.setItem(KEY, JSON.stringify(S));
  }
  function grantBadge(userId, bid) { const l = S.userBadges[userId] = S.userBadges[userId] || []; if (!l.some(b => b.id === bid)) l.push({ id: bid, at: now() }); }

  /* ---------- rooms ---------- */
  function roomRole(r, userId) { if (r.owner === userId) return 'owner'; if (r.admins.includes(userId)) return 'admin'; return 'member'; }
  const hourKey = t => Math.floor(t / 3600000);
  function addHeart(rid, toId, v) { hostTrack(toId, d => { d.heart += v || 0; }); const R = S.roomHeart = S.roomHeart || {}; const m = R[rid] = R[rid] || {}; const h = hourKey(now()); if (!m[toId] || m[toId].h !== h) m[toId] = { v: 0, h }; m[toId].v += v; }
  function heartOf(rid, userId) { const o = ((S.roomHeart || {})[rid] || {})[userId]; return o && o.h === hourKey(now()) ? o.v : 0; }
  function clearHeart(rid, actor, target) {
    return tx(() => { const r = S.rooms.find(x => x.id === rid); if (!r) fail('NOT_FOUND'); const role = roomRole(r, actor); if (role !== 'owner' && role !== 'admin') fail('NO_PERMISSION');
      const m = (S.roomHeart || {})[rid] || {}; if (target) delete m[target]; else Object.keys(m).forEach(k => delete m[k]); return true; });
  }
  /* 踩房：通过个人主页进入对方所在房间 */
  function roomStep(userId, hostId, rid) { return tx(() => { const msgs = S.roomMsgs[rid]; if (!msgs || !S.users[hostId]) fail('NOT_FOUND'); msgs.push({ id: uid('RM'), kind: 'step', uid: userId, host: hostId, at: now() }); if (msgs.length > 300) msgs.splice(0, msgs.length - 300); return true; }); }
  /* 粉丝牌名称：最多 6 字，仅中英文与数字，不可重复 */
  function setFanMedalName(userId, name) {
    return tx(() => { name = String(name || '').trim(); if (!/^[\u3400-\u9fffA-Za-z0-9]{1,6}$/.test(name)) fail('FM_NAME_BAD');
      if (Object.values(S.users).some(u => u.id !== userId && (u.fanMedalName || '').toLowerCase() === name.toLowerCase())) fail('FM_NAME_TAKEN');
      S.users[userId].fanMedalName = name; return name; });
  }
  function roomSend(rid, userId, text, replyId) {
    return tx(() => { text = String(text || '').trim(); if (!text) fail('EMPTY'); if (text.length > 200) fail('TOO_LONG');
      const msgs = S.roomMsgs[rid];
      const mentions = Object.values(S.users).filter(u => u.id !== userId && text.includes('@' + u.nickname)).sort((a, b) => b.nickname.length - a.nickname.length).map(u => u.id);
      const m = { id: uid('RM'), uid: userId, text, at: now(), kind: 'text' }; if (mentions.length) m.mentions = mentions;
      const rp = replyId && msgs.find(x => x.id === replyId); if (rp) m.replyTo = { id: rp.id, uid: rp.uid, text: String(rp.text || (rp.sticker ? '[表情]' : '')).slice(0, 40) };
      msgs.push(m); hostTrack(userId, d => { d.msg++; });
      if (msgs.length > 300) msgs.splice(0, msgs.length - 300); return true; });
  }
  function roomSticker(rid, userId, sticker) {
    return tx(() => { if (!STICKERS.some(x => x.id === sticker)) fail('NOT_FOUND');
      const msgs = S.roomMsgs[rid]; msgs.push({ id: uid('RM'), uid: userId, kind: 'sticker', sticker, text: '', at: now() });
      if (msgs.length > 300) msgs.splice(0, msgs.length - 300); return true; });
  }
  function seatAction(rid, actorId, idx, action, targetId) {
    return tx(() => { syncSeatClock();
      const r = S.rooms.find(x => x.id === rid); const role = roomRole(r, actorId); const seat = r.seats[idx];
      const isMgr = role === 'owner' || role === 'admin';
      const sys = (zh, en) => S.roomMsgs[rid].push({ id: uid('RM'), kind: 'sys', text: { zh, en }, at: now() });
      const nm = id => S.users[id].nickname;
      if (action === 'take') { if (seat.uid || seat.locked) fail('SEAT_BUSY'); if (idx === 0 && role !== 'owner') fail('NO_PERMISSION'); r.seats.forEach(s => { if (s.uid === actorId) s.uid = null; }); seat.uid = actorId; sys(`${nm(actorId)} 上了 ${idx + 1} 号麦`, `${nm(actorId)} took seat ${idx + 1}`); }
      else if (action === 'leave') { if (seat.uid !== actorId) fail('NO_PERMISSION'); seat.uid = null; sys(`${nm(actorId)} 下麦了`, `${nm(actorId)} left the seat`); }
      else if (action === 'kick') { if (!isMgr || !seat.uid || seat.uid === r.owner) fail('NO_PERMISSION'); if (role === 'admin' && r.admins.includes(seat.uid)) fail('NO_PERMISSION'); sys(`${nm(seat.uid)} 被抱下麦`, `${nm(seat.uid)} was moved off the seat`); seat.uid = null; }
      else if (action === 'invite') { if (!isMgr) fail('NO_PERMISSION'); if (seat.uid) fail('SEAT_BUSY'); r.seats.forEach(s => { if (s.uid === targetId) s.uid = null; }); seat.uid = targetId; sys(`${nm(targetId)} 被邀请上 ${idx + 1} 号麦`, `${nm(targetId)} was invited to seat ${idx + 1}`); }
      else if (action === 'lock') { if (!isMgr || idx === 0) fail('NO_PERMISSION'); seat.locked = !seat.locked; if (seat.locked) seat.uid = null; }
      else if (action === 'mute') { if (!isMgr) fail('NO_PERMISSION'); seat.muted = !seat.muted; }
      syncSeatClock(); return true;
    });
  }
  function setRoomAdmin(rid, actorId, targetId, on) {
    return tx(() => { const r = S.rooms.find(x => x.id === rid); if (r.owner !== actorId) fail('NO_PERMISSION'); r.admins = r.admins.filter(x => x !== targetId); if (on) r.admins.push(targetId); return true; });
  }
  function applyRoom(userId, name, reason) {
    return tx(() => { if (!name || !name.trim()) fail('EMPTY'); if (S.roomApps.some(a => a.uid === userId && a.status === 'pending')) fail('ALREADY_APPLIED');
      const g = guildOf(userId); S.roomApps.push({ id: uid('RA'), uid: userId, name: name.trim(), reason: reason || '', guildId: g && canManageGuild(guildRole(userId)) ? g.id : null, status: 'pending', at: now() }); return true; });
  }
  function enterRoom(userId, rid) { const u = S.users[userId]; if (u.roomId !== rid) { u.roomId = rid; const r = S.rooms.find(x => x.id === rid); if (r) r.hot += 1; LS.setItem(KEY, JSON.stringify(S)); } }

  /* =====================================================================
   * Admin 权限、钱包操作、审核、房间 / 公会、礼物商城、兑换码、审计
   * ⚠ 原型：权限在本机数据层校验，不是服务器鉴权。正式后端须对每次操作独立验证权限与管理范围。
   * ===================================================================== */
  const PERM_GROUPS = [
    ['user', '用户管理', 'User management', [['user.view', '查看用户资料', 'View user profiles'], ['user.suspend', '停用用户账号', 'Suspend accounts'], ['user.restore', '恢复用户账号', 'Restore accounts'], ['user.pwreset', '重设密码', 'Reset passwords']]],
    ['wallet', '钱包与财务', 'Wallet & finance', [['wallet.view', '查看用户钱包余额', 'View wallet balances'], ['wallet.recharge', '代充操作', 'Agent top-up'], ['wallet.coin.add', '增加币币', 'Add coins'], ['wallet.coin.deduct', '扣除币币', 'Deduct coins'], ['wallet.rm.add', '增加克拉金', 'Add Carat Gold'], ['wallet.rm.deduct', '扣除克拉金', 'Deduct Carat Gold'], ['finance.recharge', '查看充值记录', 'View top-up records'], ['finance.tx', '查看交易记录', 'View transactions'], ['finance.stats', '查看财务统计', 'View finance stats'], ['finance.settle', '财务结算', 'Settlement', 'pending']]],
    ['room', '房间与公会', 'Rooms & guilds', [['room.review', '审核开厅申请', 'Review room requests'], ['room.create', '创建房间', 'Create rooms'], ['room.close', '关闭房间', 'Close rooms'], ['room.admins', '任免房间管理员', 'Appoint room mods'], ['guild.flow', '查看所属公会流水', 'View own guild flow'], ['guild.members', '管理所属公会成员', 'Manage own guild members'], ['guild.rooms', '管理所属公会旗下房间', 'Manage own guild rooms']]],
    ['event', '活动与奖励', 'Events & rewards', [['code.create', '创建兑换码', 'Create codes'], ['code.manage', '管理兑换码', 'Manage codes'], ['code.disable', '停用兑换码', 'Disable codes'], ['reward.grant', '发放活动奖励', 'Grant event rewards', 'pending'], ['reward.log', '查看奖励发放记录', 'View reward logs'], ['rank.rewards', '管理排行榜奖励', 'Manage ranking rewards', 'pending']]],
    ['gift', '礼物与商城', 'Gifts & mall', [['gift.view', '查看礼物', 'View gifts'], ['gift.add', '新增礼物', 'Add gifts'], ['gift.edit', '修改礼物', 'Edit gifts'], ['gift.list', '上架及下架礼物', 'List / unlist gifts'], ['shop.manage', '管理商城商品', 'Manage mall items'], ['upload.image', '上传图片', 'Upload images'], ['upload.fx', '上传动态特效', 'Upload effects'], ['upload.sound', '上传音效', 'Upload sounds']]],
    ['content', '内容与系统', 'Content & system', [['report.view', '查看举报', 'View reports'], ['report.handle', '处理举报', 'Handle reports'], ['moment.takedown', '下架动态', 'Take down moments'], ['feedback.handle', '处理用户反馈', 'Handle feedback', 'pending'], ['notice.send', '发送平台通知', 'Send platform notices', 'pending'], ['release.notice', '管理版本公告', 'Manage release notes', 'pending']]]
  ];
  const SUPER_ONLY = [['admin.manage', '任命及撤销管理员、分配权限', 'Appoint admins & permissions'], ['econ.rules', '修改平台经济规则', 'Edit economy rules'], ['econ.rate', '修改充值汇率', 'Edit top-up rate'], ['econ.withdraw', '修改内部提现汇率', 'Edit withdraw rate'], ['econ.split', '修改礼物分成', 'Edit gift split'], ['privacy.view', '查看隐私日志', 'View privacy logs'], ['chat.audit', '审查聊天记录', 'Audit chats'], ['guild.assignRoom', '分配房间给公会', 'Assign rooms to guilds'], ['guild.dissolve', '解散公会', 'Dissolve guilds'], ['release.decide', '决定正式版本发布时间', 'Decide release timing']].map(x => x[0]);
  const SUPER_ONLY_META = { 'admin.manage': ['任命及撤销管理员、分配权限', 'Appoint admins & assign permissions'], 'econ.rules': ['修改平台经济规则', 'Edit economy rules'], 'econ.rate': ['修改充值汇率', 'Edit top-up rate'], 'econ.withdraw': ['修改内部提现汇率', 'Edit withdraw rate'], 'econ.split': ['修改礼物分成', 'Edit gift split'], 'privacy.view': ['查看隐私日志', 'View privacy logs'], 'chat.audit': ['审查聊天记录', 'Audit chats'], 'guild.assignRoom': ['分配房间给公会', 'Assign rooms to guilds'], 'guild.dissolve': ['解散公会', 'Dissolve guilds'], 'release.decide': ['决定正式版本发布时间', 'Decide release timing'] };
  const ROLES = [
    ['super', '超级管理员', 'Super Admin', []],
    ['recharge', '代充管理员', 'Recharge Admin', ['user.view', 'wallet.recharge']],
    ['finance', '财务管理员', 'Finance Admin', ['user.view', 'wallet.view', 'finance.recharge', 'finance.tx', 'finance.stats', 'finance.settle']],
    ['guild_leader', '公会长', 'Guild Leader', ['guild.flow', 'guild.members', 'guild.rooms', 'room.admins']],
    ['room_admin', '房间管理员', 'Room Admin', ['room.admins']],
    ['operations', '运营管理员', 'Operations Admin', ['code.create', 'code.manage', 'code.disable', 'reward.grant', 'reward.log', 'rank.rewards', 'notice.send']],
    ['asset', '素材管理员', 'Asset Admin', ['gift.view', 'gift.add', 'gift.edit', 'gift.list', 'shop.manage', 'upload.image', 'upload.fx', 'upload.sound']],
    ['content', '内容管理员', 'Content Admin', ['report.view', 'report.handle', 'moment.takedown']],
    ['cs', '客服管理员', 'Customer Service Admin', ['user.view', 'user.suspend', 'user.restore', 'user.pwreset', 'feedback.handle']],
    ['custom', '自定义管理员', 'Custom Admin', []]
  ];
  const ALL_PERMS = PERM_GROUPS.flatMap(g => g[3].map(p => p[0]));
  const PENDING_PERMS = PERM_GROUPS.flatMap(g => g[3].filter(p => p[3] === 'pending').map(p => p[0]));
  function adminAcct(uidv) { return (S.adminAccts || []).find(a => a.uid === uidv); }
  function isSuper(uidv) { const a = adminAcct(uidv); return !!(a && a.status === 'active' && a.roles.includes('super')); }
  function hasPerm(uidv, perm) {
    const a = adminAcct(uidv); if (!a || a.status !== 'active') return false;
    if (a.roles.includes('super')) return true;
    if (SUPER_ONLY.includes(perm)) return false; // 专属权限不可分配
    return a.perms.includes(perm);
  }
  const need = (actor, perm) => { if (!hasPerm(actor, perm)) fail('NO_PERMISSION'); };
  function permsFromRoles(roles) { return [...new Set(roles.flatMap(r => (ROLES.find(x => x[0] === r) || [, , , []])[3]))]; }
  /* 管理员操作日志 */
  function alog(actor, module, action, target, result, extra) {
    S.audit.unshift(Object.assign({ id: uid('AU'), admin: actor, module, action, target: target == null ? '' : target, result: result || 'ok', at: now() }, extra || {}));
    if (S.audit.length > 3000) S.audit.length = 3000;
  }
  function adminLogin(q, pw) {
    return tx(() => {
      const u = findUser(q); if (!u || !u.pw || u.pw !== hashPw(pw)) fail('LOGIN_FAILED');
      const a = adminAcct(u.id); if (!a) fail('NOT_ADMIN'); if (a.status !== 'active') fail('ADMIN_SUSPENDED');
      if (u.status === 'banned') fail('BANNED');
      alog(u.id, 'auth', 'login', u.id); return u.id;
    });
  }
  function validateScope(roles, scope, uidv) {
    const sc = { guildId: null, roomIds: [] };
    if (roles.includes('guild_leader')) { const g = S.guilds.find(x => x.leader === uidv && x.status === 'active'); if (!g) fail('NOT_GUILD_LEADER'); sc.guildId = g.id; }
    if (roles.includes('room_admin')) { const ids = (scope && scope.roomIds) || []; ids.forEach(rid => { const r = S.rooms.find(x => x.id === rid); if (!r) fail('NOT_FOUND'); if (r.guildId && (S.guilds.find(g => g.id === r.guildId) || {}).status === 'active') fail('GUILD_ROOM_SCOPE'); }); sc.roomIds = ids.slice(); }
    return sc;
  }
  function saveAdmin(actor, uidv, roles, perms, scope) {
    return tx(() => {
      need(actor, 'admin.manage');
      if (!S.users[uidv]) fail('NOT_FOUND');
      roles = [...new Set(roles || [])].filter(r => ROLES.some(x => x[0] === r)); if (!roles.length) fail('NO_ROLE');
      const finalPerms = [...new Set(perms || permsFromRoles(roles))].filter(p => ALL_PERMS.includes(p)); // 专属权限自动剔除
      const sc = validateScope(roles, scope, uidv);
      let a = adminAcct(uidv); const before = a ? { roles: a.roles.slice(), perms: a.perms.slice(), scope: a.scope } : null;
      if (a && a.roles.includes('super') && !roles.includes('super') && (S.adminAccts.filter(x => x.roles.includes('super') && x.status === 'active').length <= 1)) fail('LAST_SUPER');
      if (!a) { a = { uid: uidv, roles, perms: finalPerms, scope: sc, status: 'active', addedBy: actor, at: now() }; S.adminAccts.push(a); }
      else Object.assign(a, { roles, perms: finalPerms, scope: sc });
      alog(actor, 'admins', before ? 'update_admin' : 'add_admin', uidv, 'ok', { before, after: { roles, perms: finalPerms, scope: sc } });
      adminNotify(uidv, before ? `「${nickOf(actor)}」更新了你的管理员权限。` : `「${nickOf(actor)}」已任命你为管理员，可以从「我 → 管理后台」进入。`, before ? 'Your admin permissions were updated.' : 'You have been appointed as an admin. Open Me → Admin console.');
      return true;
    });
  }
  function setAdminStatus(actor, uidv, status) {
    return tx(() => {
      need(actor, 'admin.manage'); const a = adminAcct(uidv); if (!a) fail('NOT_FOUND');
      if (uidv === actor) fail('SELF');
      const before = a.status; if (status === 'revoked') { if (a.roles.includes('super') && S.adminAccts.filter(x => x.roles.includes('super') && x.status === 'active').length <= 1) fail('LAST_SUPER'); S.adminAccts = S.adminAccts.filter(x => x !== a); }
      else a.status = status; // active / suspended：立即生效
      alog(actor, 'admins', status === 'revoked' ? 'revoke_admin' : status === 'suspended' ? 'suspend_admin' : 'restore_admin', uidv, 'ok', { before: { status: before }, after: { status } });
      adminNotify(uidv, status === 'revoked' ? `你的管理员身份已被「${nickOf(actor)}」撤销。` : status === 'suspended' ? `你的管理员身份已被「${nickOf(actor)}」暂停。` : `你的管理员身份已由「${nickOf(actor)}」恢复。`, status === 'revoked' ? 'Your admin role was revoked.' : status === 'suspended' ? 'Your admin role was suspended.' : 'Your admin role was restored.');
      return true;
    });
  }

  /* 钱包操作：代充 / 增加 / 扣除，独立权限；手动发放计入正式充值流水 */
  /* 管理员对用户做的操作 → 通知该用户（聊天里的系统通知） */
  const nickOf = id => (S.users[id] ? S.users[id].nickname : '') || '';
  const amtText = (wallet, amount) => wallet === 'rm' ? { zh: 'RM' + (amount / 100).toFixed(2) + ' 克拉金', en: 'RM' + (amount / 100).toFixed(2) + ' Carat Gold' } : { zh: Number(amount).toLocaleString('en-US') + ' 币币', en: Number(amount).toLocaleString('en-US') + ' coins' };
  const noteText = n => (n && String(n).trim() ? { zh: '。备注：' + String(n).trim(), en: '. Note: ' + String(n).trim() } : { zh: '。', en: '.' });
  function adminNotify(userId, zh, en) { if (S.users[userId]) pushNotif(userId, { type: 'system', admin: true, text: { zh, en } }); }
  // 管理员补发礼物：mode = 'bag'（放进对方背包，对方自己决定何时送） / 'send'（直接送：对方获得 70% 币币 + 魅力，平台承担）
  function adminGrantGift(actor, userId, giftId, qty, mode, note, reqId) {
    return tx(() => once(reqId, () => { need(actor, 'wallet.coin.add'); const u = S.users[userId]; if (!u) fail('NOT_FOUND'); const g = S.gifts.find(x => x.id === giftId); if (!g) fail('NOT_FOUND');
      qty = +qty; if (!isInt(qty) || qty < 1 || qty > 9999) fail('BAD_QTY'); if (mode !== 'bag' && mode !== 'send') fail('BAD_OP'); if (mode === 'send' && g.box) fail('BOX_BACKPACK_PENDING');
      const value = g.price * qty; let txId = null, recv = 0;
      if (mode === 'bag') { if (g.gameOnly) { const G = ensureGames(); const b = G.bag[userId] = G.bag[userId] || {}; const k = g.id + '|admin'; b[k] = (b[k] || 0) + qty; } else { const bp = S.backpack[userId] = S.backpack[userId] || {}; bp[g.id] = (bp[g.id] || 0) + qty; } }
      else { recv = splitGift(value).recv; txId = uid('TX'); postEntry(u, 'coin', recv, 'gift_recv', { from: actor, giftId: g.id, qty, value, backpack: true, adminGrant: true, note: note || '' }, txId); collect(userId, g.id); }
      const rec = { id: uid('GG'), admin: actor, userId, giftId: g.id, qty, mode, value, recv, note: note || '', txId, at: now() };
      (S.giftGrants = S.giftGrants || []).unshift(rec); if (S.giftGrants.length > 2000) S.giftGrants.length = 2000;
      alog(actor, 'wallet', 'grant_gift_' + mode, userId, 'ok', { giftId: g.id, qty, value, recv, note: note || '' });
      { const who = nickOf(actor), n = noteText(note);
        if (mode === 'bag') adminNotify(userId, `管理员「${who}」发给你「${g.name.zh}」×${qty}，已放入背包${n.zh}`, `Admin "${who}" sent you "${g.name.en}" ×${qty} — it's in your backpack${n.en}`);
        else adminNotify(userId, `管理员「${who}」送给你「${g.name.zh}」×${qty}，你获得 ${recv.toLocaleString('en-US')} 币币${n.zh}`, `Admin "${who}" gave you "${g.name.en}" ×${qty} — you received ${recv.toLocaleString('en-US')} coins${n.en}`); }
      return rec; }));
  }
  function walletOp(actor, userId, wallet, op, amount, note, reqId) {
    return tx(() => once(reqId, () => {
      const permMap = { recharge: wallet === 'coin' ? 'wallet.recharge' : null, add: wallet === 'coin' ? 'wallet.coin.add' : 'wallet.rm.add', deduct: wallet === 'coin' ? 'wallet.coin.deduct' : 'wallet.rm.deduct' };
      const perm = permMap[op]; if (!perm) fail('BAD_OP'); need(actor, perm);
      const u = S.users[userId]; if (!u) fail('NOT_FOUND');
      if (!isInt(amount) || amount <= 0) fail('NOT_INTEGER');
      const field = wallet === 'rm' ? 'rmCents' : 'coins'; const before = u[field];
      const txId = uid('AW');
      if (op === 'deduct') postEntry(u, wallet, -amount, 'admin_deduct', { admin: actor, note: note || '', op }, txId);
      else postEntry(u, wallet, amount, 'recharge', { admin: actor, manual: true, op, note: note || '', countsAsRecharge: true }, txId);
      const after = u[field];
      const rec = { id: uid('WO'), admin: actor, userId, wallet, op, amount, before, after, note: note || '', txId, at: now() };
      S.walletOps.unshift(rec);
      alog(actor, 'wallet', op + '_' + wallet, userId, 'ok', { amount, before, after, wallet, txId });
      { const a = amtText(wallet, amount), n = noteText(note), who = nickOf(actor);
        if (op === 'deduct') adminNotify(userId, `管理员「${who}」从你的账户扣除了 ${a.zh}${n.zh}`, `Admin "${who}" deducted ${a.en} from your account${n.en}`);
        else adminNotify(userId, `管理员「${who}」为你充值了 ${a.zh}，已到账${n.zh}`, `Admin "${who}" topped up ${a.en} for you${n.en}`); }
      return { txId, before, after };
    }));
  }

  /* 内容审核：下架 / 驳回无需原因 */
  function takedownMoment(actor, mid, note) {
    return tx(() => {
      need(actor, 'moment.takedown'); const m = S.moments.find(x => x.id === mid); if (!m) fail('NOT_FOUND'); if (m.status !== 'ok') fail('ALREADY_HANDLED');
      m.status = 'removed'; m.removedBy = actor; m.removedAt = now();
      const reps = S.reports.filter(r => r.targetId === mid && r.status === 'pending');
      reps.forEach(r => { r.status = 'resolved'; r.result = 'takedown'; r.handledBy = actor; r.handledAt = now(); });
      pushNotif(m.author, { type: 'takedown', momentId: mid, reason: note || '' });
      pushPopup(m.author, { text: { zh: '你的一条动态因违反社区规范已被平台下架。', en: 'One of your moments was removed for violating community rules.' }, reason: note || '' });
      S.modLogs.unshift({ id: uid('ML'), action: 'takedown', momentId: mid, author: m.author, content: (m.text || '').slice(0, 200), reportIds: reps.map(r => r.id), proactive: !reps.length, admin: actor, note: note || '', at: now() });
      notifyReporters(reps, 'takedown'); alog(actor, 'content', 'takedown', mid, 'ok', { reports: reps.length, proactive: !reps.length });
      return true;
    });
  }
  function notifyReporters(reps, result) { const txt = { takedown: ['你举报的动态已核实并下架，谢谢你帮忙守护克拉岛。', 'The moment you reported was verified and removed. Thank you!'], room_closed: ['你举报的房间已核实并关闭，谢谢你帮忙守护克拉岛。', 'The room you reported was verified and closed. Thank you!'], handled: ['你的举报已处理，谢谢你帮忙守护克拉岛。', 'Your report has been handled. Thank you!'], dismissed: ['你的举报经核查未发现违规，谢谢你的关心。', 'We reviewed your report and found no violation. Thank you!'] }[result];
    const seen = new Set(); reps.forEach(r => { if (seen.has(r.reporter) || !S.users[r.reporter]) return; seen.add(r.reporter); pushNotif(r.reporter, { type: 'system', text: { zh: txt[0], en: txt[1] } }); }); }
  function resolveReport(actor, rid, note) { // 已处理（例如已警告、已私下处理）：结案并通知举报人
    return tx(() => {
      need(actor, 'report.handle'); const r = S.reports.find(x => x.id === rid); if (!r || r.status !== 'pending') fail('NOT_FOUND');
      r.status = 'resolved'; r.result = 'handled'; r.handledBy = actor; r.handledAt = now(); r.handleNote = note || '';
      S.modLogs.unshift({ id: uid('ML'), action: 'resolve', reportId: rid, targetId: r.targetId, admin: actor, note: note || '', at: now() });
      notifyReporters([r], 'handled'); alog(actor, 'content', 'resolve_report', rid, 'ok'); return true;
    });
  }
  function dismissReport(actor, rid, note) {
    return tx(() => {
      need(actor, 'report.handle'); const r = S.reports.find(x => x.id === rid); if (!r || r.status !== 'pending') fail('NOT_FOUND');
      r.status = 'dismissed'; r.result = 'dismissed'; r.handledBy = actor; r.handledAt = now();
      S.modLogs.unshift({ id: uid('ML'), action: 'dismiss', reportId: rid, targetId: r.targetId, admin: actor, note: note || '', at: now() }); notifyReporters([r], 'dismissed');
      alog(actor, 'content', 'dismiss_report', rid, 'ok'); return true;
    });
  }

  /* 房间：开厅审核（拒绝须原因）、官方开厅 / 关厅（关厅须原因）、任免房管（遵守公会范围） */
  function guildActive(gid) { const g = gid && S.guilds.find(x => x.id === gid); return g && g.status === 'active' ? g : null; }
  /* 房间设定：房主可改名称 / 公告 / 密码 / 背景；房管只能改公告；平台 Super Admin 都可以 */
  function updateRoomSettings(actor, rid, patch) {
    return tx(() => {
      const r = S.rooms.find(x => x.id === rid); if (!r) fail('NOT_FOUND');
      const role = roomRole(r, actor); const sup = isSuper(actor); if (role === 'member' && !sup) fail('NO_PERMISSION');
      const ownerLike = role === 'owner' || sup; patch = patch || {};
      Object.keys(patch).forEach(k => { if (!['name', 'notice', 'password', 'bg', 'coverImg'].includes(k)) fail('FIELD_LOCKED', k); if (k !== 'notice' && !ownerLike) fail('NO_PERMISSION'); });
      if ('name' in patch) { const n = String(patch.name || '').trim(); if (!n || n.length > 20) fail('BAD_NAME'); r.name = { zh: n, en: n }; }
      if ('notice' in patch) { const n = String(patch.notice || '').trim().slice(0, 120); r.notice = { zh: n, en: n }; }
      if ('password' in patch) { const p = String(patch.password || '').trim(); if (p && !/^\d{4,8}$/.test(p)) fail('BAD_ROOM_PW'); r.pwHash = p ? hashPw('room:' + p) : null; }
      if ('bg' in patch) r.bg = patch.bg || null;
      if ('coverImg' in patch) r.coverImg = patch.coverImg || null; // 房间封面（头像）
      return true;
    });
  }
  function checkRoomPw(rid, pw) { const r = S.rooms.find(x => x.id === rid); return !!(r && (!r.pwHash || r.pwHash === hashPw('room:' + String(pw || '').trim()))); }
  function makeRoom(name, owner, guildId) {
    const n = S.rooms.length; const room = { id: 'R' + (n + 1) + T0().toString(36).slice(-3), displayId: String(100500 + n * 7), name: { zh: name, en: name }, tags: ['chat'], owner, guildId: guildId || null, cover: n % 6, cat: 'rec', admins: [], seats: Array.from({ length: 9 }, () => ({ uid: null, locked: false, muted: false })), notice: { zh: '欢迎来到新房间 ♡', en: 'Welcome to the new room ♡' }, createdAt: now(), status: 'open', hot: 0 };
    room.seats[0].uid = owner; S.rooms.push(room); S.roomMsgs[room.id] = []; grantBadge(owner, 'b_owner'); return room;
  }
  function reviewRoomApp(actor, appId, approve, reason) {
    return tx(() => {
      need(actor, 'room.review'); const a = S.roomApps.find(x => x.id === appId); if (!a || a.status !== 'pending') fail('NOT_FOUND');
      if (!approve && !(reason || '').trim()) fail('REASON_REQUIRED');
      let room = null; if (approve) room = makeRoom(a.name, a.uid, a.guildId && guildActive(a.guildId) ? a.guildId : null);
      a.status = approve ? 'approved' : 'rejected'; a.by = actor; a.reviewedAt = now(); a.rejectReason = approve ? '' : reason.trim(); if (room) a.roomId = room.id;
      pushNotif(a.uid, { type: 'system', text: approve ? { zh: `你的开厅申请「${a.name}」已通过，房间已创建！`, en: `Your room "${a.name}" was approved and created!` } : { zh: `你的开厅申请「${a.name}」未通过。原因：${reason.trim()}`, en: `Your room request "${a.name}" was declined. Reason: ${reason.trim()}` } });
      alog(actor, 'rooms', approve ? 'approve_room' : 'reject_room', appId, 'ok', { reason: approve ? '' : reason.trim(), roomId: room && room.id });
      return room ? room.id : true;
    });
  }
  function createOfficialRoom(actor, name, ownerUid) {
    return tx(() => { need(actor, 'room.create'); if (!(name || '').trim()) fail('EMPTY'); if (!S.users[ownerUid]) fail('NOT_FOUND');
      const room = makeRoom(name.trim(), ownerUid, null); room.official = true;
      pushNotif(ownerUid, { type: 'system', text: { zh: `官方为你开设了房间「${room.name.zh}」`, en: `An official room "${room.name.en}" was opened for you` } });
      alog(actor, 'rooms', 'create_room', room.id, 'ok', { owner: ownerUid }); return room.id; });
  }
  function setRoomStatus(actor, rid, open, reason) {
    return tx(() => {
      const r = S.rooms.find(x => x.id === rid); if (!r) fail('NOT_FOUND'); const g = guildActive(r.guildId);
      const byLeader = !!(g && g.leader === actor && hasPerm(actor, 'guild.rooms')); // 公会会长管自己公会的房间
      if (!byLeader) need(actor, open ? 'room.create' : 'room.close'); // 平台：违规时公会房间也能关（必须写原因、通知房主）
      if (!open && !(reason || '').trim()) fail('REASON_REQUIRED');
      r.status = open ? 'open' : 'closed'; r.closeReason = open ? '' : reason.trim();
      if (!open) { r.seats.forEach(s => { if (s.uid !== r.owner) s.uid = null; }); const who = byLeader ? ['公会', 'your guild'] : ['平台', 'the platform']; pushNotif(r.owner, { type: 'system', text: { zh: `你的房间「${r.name.zh}」已被${who[0]}关闭。原因：${reason.trim()}`, en: `Your room "${r.name.en}" was closed by ${who[1]}. Reason: ${reason.trim()}` } });
        const reps = S.reports.filter(x => x.type === 'room' && x.targetId === rid && x.status === 'pending'); reps.forEach(x => { x.status = 'resolved'; x.result = 'room_closed'; x.handledBy = actor; x.handledAt = now(); }); if (reps.length) { S.modLogs.unshift({ id: uid('ML'), action: 'close_room', targetId: rid, reportIds: reps.map(x => x.id), admin: actor, note: reason.trim(), at: now() }); notifyReporters(reps, 'room_closed'); } }
      else pushNotif(r.owner, { type: 'system', text: { zh: `你的房间「${r.name.zh}」已重新开放`, en: `Your room "${r.name.en}" has reopened` } });
      alog(actor, 'rooms', open ? 'open_room' : 'close_room', rid, 'ok', { reason: open ? '' : reason.trim() }); return true;
    });
  }
  function canAdminRoom(actor, r) {
    if (!hasPerm(actor, 'room.admins')) return false;
    const g = guildActive(r.guildId);
    if (g) return g.leader === actor && hasPerm(actor, 'guild.rooms'); // 公会房间：只有该公会会长
    const a = adminAcct(actor); return isSuper(actor) || (a && a.scope && (a.scope.roomIds || []).includes(r.id));
  }
  function adminSetRoomAdmin(actor, rid, targetId, on) {
    return tx(() => { const r = S.rooms.find(x => x.id === rid); if (!r) fail('NOT_FOUND'); if (!canAdminRoom(actor, r)) fail(guildActive(r.guildId) ? 'GUILD_ROOM' : 'NO_PERMISSION');
      if (!S.users[targetId] || targetId === r.owner) fail('NOT_FOUND');
      r.admins = r.admins.filter(x => x !== targetId); if (on) r.admins.push(targetId);
      pushNotif(targetId, { type: 'system', text: on ? { zh: `你已被任命为房间「${r.name.zh}」的管理员`, en: `You are now a mod of "${r.name.en}"` } : { zh: `你已不再是房间「${r.name.zh}」的管理员`, en: `You are no longer a mod of "${r.name.en}"` } });
      alog(actor, 'rooms', on ? 'appoint_room_admin' : 'revoke_room_admin', rid, 'ok', { target: targetId }); return true; });
  }
  function assignRoomToGuild(actor, rid, gid) {
    return tx(() => { need(actor, 'guild.assignRoom'); const r = S.rooms.find(x => x.id === rid); const g = guildActive(gid); if (!r || !g) fail('NOT_FOUND'); if (guildActive(r.guildId)) fail('GUILD_ROOM');
      r.guildId = g.id; r.admins = []; S.adminAccts.forEach(a => { if (a.scope && a.scope.roomIds) a.scope.roomIds = a.scope.roomIds.filter(x => x !== rid); });
      pushNotif(g.leader, { type: 'system', text: { zh: `官方已将房间「${r.name.zh}」分配给公会「${g.name}」，由公会自行管理`, en: `Room "${r.name.en}" was assigned to your guild "${g.nameEn || g.name}"` } });
      alog(actor, 'guilds', 'assign_room', rid, 'ok', { guild: gid }); return true; });
  }
  function dissolveGuild(actor, gid, reason) {
    return tx(() => { need(actor, 'guild.dissolve'); const g = S.guilds.find(x => x.id === gid); if (!g || g.status !== 'active') fail('NOT_FOUND'); if (!(reason || '').trim()) fail('REASON_REQUIRED');
      g.status = 'dissolved'; g.dissolvedAt = now(); g.dissolvedBy = actor; g.dissolveReason = reason.trim(); // 不删除成员、房间、流水记录；处理规则待确认
      S.guildJoinApps.forEach(a => { if (a.guildId === gid && a.status === 'pending') a.status = 'void'; });
      S.guildExits.forEach(x => { if (x.guildId === gid && x.status === 'pending') x.status = 'void'; });
      g.members.forEach(m => pushNotif(m.uid, { type: 'system', text: { zh: `公会「${g.name}」已被平台解散。原因：${reason.trim()}`, en: `Guild "${g.nameEn || g.name}" was dissolved. Reason: ${reason.trim()}` } }));
      S.adminAccts.forEach(a => { if (a.scope && a.scope.guildId === gid) a.status = 'suspended'; });
      alog(actor, 'guilds', 'dissolve_guild', gid, 'ok', { reason: reason.trim(), members: g.members.length }); return true; });
  }
  function updateGuildProfile(actor, gid, patch) {
    return tx(() => { const g = guildActive(gid); if (!g || g.leader !== actor || !hasPerm(actor, 'guild.members')) fail('NO_PERMISSION');
      if (patch.notice != null) g.notice = { zh: String(patch.notice).slice(0, 80), en: String(patch.notice).slice(0, 80) };
      alog(actor, 'guilds', 'update_profile', gid, 'ok'); return true; });
  }

  /* 礼物与商城 */
  function saveGift(actor, data) {
    return tx(() => {
      const existing = data.id && S.gifts.find(x => x.id === data.id);
      need(actor, existing ? 'gift.edit' : 'gift.add');
      if (existing && (existing.box || existing.boxOnly)) fail('BOX_LOCKED'); // 盲盒及盲盒礼物本轮不可修改
      if (data.art && data.art.startsWith('img:data:')) need(actor, 'upload.image');
      if (data.fx && data.fx.src) need(actor, 'upload.fx');
      if (data.sound) need(actor, 'upload.sound');
      if (!(data.zh || '').trim()) fail('EMPTY'); const price = +data.price; if (!isInt(price) || price < 1) fail('NOT_INTEGER');
      if (!existing && !data.art) fail('IMAGE_REQUIRED');
      const g = existing || { id: 'g_' + T0().toString(36) + (S.meta.seq = (S.meta.seq || 0) + 1).toString(36), listed: false, createdAt: now() };
      Object.assign(g, { name: { zh: data.zh.trim(), en: (data.en || data.zh).trim() }, price, cat: data.cat || 'hot', broadcast: data.broadcast || { mode: 'none', min: 0 } });
      if (data.art) g.art = data.art; if (data.fx !== undefined) g.fx = data.fx || null; if (data.sound !== undefined) g.sound = data.sound || null;
      if (!existing) S.gifts.push(g);
      alog(actor, 'shop', existing ? 'edit_gift' : 'add_gift', g.id, 'ok', { price, name: g.name.zh }); return g.id;
    });
  }
  function setGiftListed(actor, gid, listed) {
    return tx(() => { need(actor, 'gift.list'); const g = S.gifts.find(x => x.id === gid); if (!g || g.retired) fail('NOT_FOUND'); if (g.box || g.boxOnly) fail('BOX_LOCKED');
      g.listed = !!listed; alog(actor, 'shop', listed ? 'list_gift' : 'unlist_gift', gid, 'ok'); return true; });
  }
  function saveMallItem(actor, data) {
    return tx(() => { need(actor, 'shop.manage'); if (data.img) need(actor, 'upload.image');
      const existing = data.id && S.mall.find(x => x.id === data.id);
      if (!(data.zh || '').trim()) fail('EMPTY'); if (!['voiceprint', 'frame', 'vehicle', 'entrance', 'bubble', 'taillight', 'card'].includes(data.cat)) fail('BAD_CAT');
      const prices = {}; ['d7', 'd30', 'perm'].forEach(d => { const p = +((data.prices || {})[d]); if (isInt(p) && p > 0) prices[d] = p; }); if (!Object.keys(prices).length) fail('NOT_INTEGER');
      if (!existing && !data.img) fail('IMAGE_REQUIRED');
      const m = existing || { id: 'm_' + T0().toString(36) + (S.meta.seq = (S.meta.seq || 0) + 1).toString(36), listed: false, createdAt: now() };
      Object.assign(m, { cat: data.cat, name: { zh: data.zh.trim(), en: (data.en || data.zh).trim() }, prices, color: data.color || '#C9A24B' }); if (data.img) m.img = data.img;
      if (data.listed != null) m.listed = !!data.listed;
      if (!existing) S.mall.push(m);
      alog(actor, 'shop', existing ? 'edit_item' : 'add_item', m.id, 'ok', { prices }); return m.id; });
  }
  function setMallListed(actor, mid, listed) { return tx(() => { need(actor, 'shop.manage'); const m = S.mall.find(x => x.id === mid); if (!m || m.retired) fail('NOT_FOUND'); m.listed = !!listed; alog(actor, 'shop', listed ? 'list_item' : 'unlist_item', mid, 'ok'); return true; }); }

  /* 兑换码：多奖励组合；原因选填；每账号每码一次；全部到账或全部不到账 */
  const REWARD_TYPES = [['coin', '币币', 'Coins', true], ['rm', '克拉金', 'Carat Gold', true], ['gift', '礼物', 'Gift', true], ['box', '盲盒', 'Blind box', true], ['vip', 'VIP', 'VIP', false], ['frame', '头像框', 'Avatar frame', true], ['vehicle', '座驾', 'Vehicle', true], ['bubble', '聊天气泡框', 'Chat bubble', true], ['roombg', '房间背景', 'Room background', false], ['badge', '徽章', 'Badge', true]];
  function checkReward(rw) {
    const t = REWARD_TYPES.find(x => x[0] === rw.type); if (!t) fail('BAD_REWARD'); if (!t[3]) fail('REWARD_UNAVAILABLE');
    const n = +rw.amount;
    if (rw.type === 'coin' || rw.type === 'rm') { if (!isInt(n) || n <= 0) fail('NOT_INTEGER'); return; }
    if (rw.type === 'gift' || rw.type === 'box') { const g = S.gifts.find(x => x.id === rw.itemId); if (!g || g.boxOnly || (rw.type === 'box') !== !!g.box) fail('BAD_REWARD'); if (!isInt(n) || n <= 0) fail('NOT_INTEGER'); return; }
    if (['frame', 'vehicle', 'bubble'].includes(rw.type)) { const m = S.mall.find(x => x.id === rw.itemId); if (!m || m.cat !== rw.type) fail('BAD_REWARD'); const d = +rw.days; if (!isInt(d) || d < 0) fail('NOT_INTEGER'); return; }
    if (rw.type === 'badge') { if (!S.badges.some(b => b.id === rw.itemId)) fail('BAD_REWARD'); return; }
  }
  function normRewards(c) { return c.rewards || [{ type: 'coin', amount: c.coins }]; }
  function createCode(actor, cfg) {
    return tx(() => {
      need(actor, 'code.create');
      const code = String(cfg.code || ('C' + Math.floor(rng() * 2176782336).toString(36))).trim().toUpperCase(); if (!/^[A-Z0-9_-]{3,24}$/.test(code)) fail('BAD_CODE');
      if (S.redeemCodes.some(c => c.code === code)) fail('CODE_EXISTS');
      const rewards = (cfg.rewards || []).map(r => ({ type: r.type, itemId: r.itemId || null, amount: +r.amount || 0, days: r.days == null ? 0 : +r.days }));
      if (!rewards.length) fail('NO_REWARD'); rewards.forEach(checkReward);
      const max = +cfg.maxClaims; if (!isInt(max) || max < 1) fail('NOT_INTEGER');
      const days = +cfg.days || 0; if (!isInt(days) || days < 0) fail('NOT_INTEGER');
      const exclusive = (cfg.exclusive || []).filter(x => S.users[x]);
      const c = { code, rewards, maxClaims: max, perUserOnce: true, expiresAt: days ? now() + days * DAY : null, active: true, exclusive, claims: [], createdBy: actor, createdAt: now(), reason: (cfg.reason || '').trim() };
      S.redeemCodes.push(c);
      alog(actor, 'events', 'create_code', code, 'ok', { rewards, maxClaims: max, days, exclusive: exclusive.length, reason: c.reason }); return code;
    });
  }
  function setCodeActive(actor, code, active) {
    return tx(() => { need(actor, active ? 'code.manage' : 'code.disable'); const c = S.redeemCodes.find(x => x.code === code); if (!c) fail('NOT_FOUND'); c.active = !!active; c.disabledAt = active ? null : now(); alog(actor, 'events', active ? 'enable_code' : 'disable_code', code, 'ok'); return true; });
  }
  function codeBudget(rewards, max) { const out = {}; rewards.forEach(r => { const k = r.type + (r.itemId ? ':' + r.itemId : ''); out[k] = (out[k] || 0) + (r.type === 'badge' ? 1 : (r.type === 'frame' || r.type === 'vehicle' || r.type === 'bubble') ? 1 : (+r.amount || 0)) * max; }); return out; }
  function grantItem(userId, item, days) {
    const inv = S.inventory[userId] = S.inventory[userId] || []; const ms = days ? days * DAY : null;
    let inst = inv.find(i => i.itemId === item.id && !isExpired(i));
    if (inst && S.config.mallRepeat === 'stack') { if (inst.perm || ms == null) { inst.perm = true; inst.remainingMs = null; } else inst.remainingMs += ms; }
    else { inst = { instId: uid('I'), itemId: item.id, cat: item.cat, perm: ms == null, remainingMs: ms, activeSince: null, equipped: false, acquiredAt: now(), source: 'redeem' }; inv.push(inst); }
  }

  /* 通用受控事务：先在数据层校验权限，再执行（perm = 'super' 表示仅 Super Admin） */
  function adminTx(actor, perm, fn) {
    return tx(() => { if (perm === 'super') { if (!isSuper(actor)) fail('NO_PERMISSION'); } else need(actor, perm); return fn(S); });
  }
  /* 用户账号：停用 / 恢复 / 重设密码 / 删除密码（独立权限） */
  function setUserStatus(actor, userId, status, note) {
    return tx(() => { need(actor, status === 'banned' ? 'user.suspend' : 'user.restore'); const u = S.users[userId]; if (!u) fail('NOT_FOUND');
      if (status === 'banned' && adminAcct(userId) && adminAcct(userId).roles.includes('super')) fail('NO_PERMISSION');
      const before = u.status; u.status = status; if (status === 'banned') u.online = false;
      alog(actor, 'users', status === 'banned' ? 'suspend_user' : 'restore_user', userId, 'ok', { before: { status: before }, after: { status }, note: note || '' }); return true; });
  }
  function resetUserPw(actor, userId, pw) {
    return tx(() => { need(actor, 'user.pwreset'); const u = S.users[userId]; if (!u) fail('NOT_FOUND'); if (!pw || pw.length < 6) fail('BAD_PASSWORD');
      if (adminAcct(userId) && adminAcct(userId).roles.includes('super') && actor !== userId && !isSuper(actor)) fail('NO_PERMISSION');
      u.pw = hashPw(pw); S.pwRequests.filter(p => p.username === u.username && p.status === 'pending').forEach(p => { p.status = 'resolved'; p.by = actor; });
      alog(actor, 'users', 'reset_password', userId, 'ok'); adminNotify(userId, `管理员「${nickOf(actor)}」已为你重设密码，请使用新密码登录。`, `Admin "${nickOf(actor)}" reset your password. Please use the new password.`); return true; });
  }
  function deleteUserPw(actor, userId) {
    return tx(() => { need(actor, 'user.pwreset'); const u = S.users[userId]; if (!u) fail('NOT_FOUND'); if (adminAcct(userId)) fail('NO_PERMISSION');
      u.pw = null; alog(actor, 'users', 'delete_password', userId, 'ok'); return true; });
  }
  /* 公会创建审核（平台层面，Super Admin）：通过无需原因，拒绝须原因 */
  function reviewGuildApp(actor, appId, approve, reason) {
    return tx(() => { if (!isSuper(actor)) fail('NO_PERMISSION'); const a = S.guildApps.find(x => x.id === appId); if (!a || a.status !== 'pending') fail('NOT_FOUND');
      if (!approve && !(reason || '').trim()) fail('REASON_REQUIRED');
      if (approve) { if (guildOf(a.uid)) fail('ALREADY_IN_GUILD'); const n = S.guilds.length + 1; const g = { id: 'G' + n + T0().toString(36).slice(-3), name: a.name, nameEn: a.name, displayId: String(520000 + n * 111), leader: a.uid, notice: { zh: '新公会成立啦 ♡', en: 'A new guild is born ♡' }, members: [{ uid: a.uid, role: 'leader', joinedAt: now() }], createdAt: now(), status: 'active' }; S.guilds.push(g); S.users[a.uid].guildId = g.id; grantBadge(a.uid, 'b_guild'); a.guildId = g.id; }
      a.status = approve ? 'approved' : 'rejected'; a.by = actor; a.rejectReason = approve ? '' : reason.trim();
      pushNotif(a.uid, { type: 'system', text: approve ? { zh: `公会「${a.name}」创建成功，你是会长！`, en: `Guild "${a.name}" created — you are the leader!` } : { zh: `公会创建申请未通过。原因：${reason.trim()}`, en: `Guild request declined. Reason: ${reason.trim()}` } });
      alog(actor, 'guilds', approve ? 'approve_guild' : 'reject_guild', appId, 'ok', { reason: approve ? '' : reason.trim() }); return true; });
  }
  /* 会长移除本公会成员（仅限所属公会） */
  function guildRemoveMember(actor, gid, targetId) {
    return tx(() => { const g = guildActive(gid); if (!g || g.leader !== actor || !hasPerm(actor, 'guild.members')) fail('NO_PERMISSION'); if (targetId === g.leader || !g.members.some(m => m.uid === targetId)) fail('NO_PERMISSION');
      removeMember(g, targetId); pushNotif(targetId, { type: 'system', text: { zh: `你已被移出公会「${g.name}」`, en: `You were removed from guild "${g.nameEn || g.name}"` } });
      alog(actor, 'guilds', 'remove_member', targetId, 'ok', { guild: gid }); return true; });
  }
  /* 隐私查询审计（不弹原因） */
  function privacyLog(actor, category, target) {
    return tx(() => { if (!isSuper(actor)) fail('NO_PERMISSION'); alog(actor, 'privacy', 'query_' + category, target || '', 'ok', { category }); return true; });
  }

  /* =====================================================================
   * 玩家端 V3：41 款直送礼物、首充限定礼物「克拉初遇」、财富等级、背包开盒、礼物动画与飘屏分级
   * 素材：正式图片放入 assets/gifts/direct/dNN.png、assets/gifts/firstpack/*.png；缺失时显示中性占位，不冒充正式素材。
   * ===================================================================== */
  const DIRECT_GIFTS = [ // [编号, 中文, English, 价值, 动画秒数(0 = 静态)]
    [1, '啵一个', 'A Little Kiss', 1, 0], [2, '给你花花', 'Flowers for You', 10, 0], [3, '捏捏脸', 'Cheek Squish', 30, 0], [4, '晚安啦', 'Good Night', 50, 0],
    [5, '超级喜欢', 'Super Like', 100, 0], [6, '粉丝卡', 'Fan Card', 100, 0], [7, '给你充电', 'Power Up', 300, 0], [8, '养你呀', "I've Got You", 500, 0],
    [9, '心里有你', "You're in My Heart", 520, 0], [10, '幸运降临', 'Lucky Clover', 660, 0], [11, '鲜花使者', 'Flower Messenger', 1000, 0], [12, '永不分离', 'Never Apart', 1314, 0],
    [13, '财运滚滚', 'Fortune Rolls In', 1888, 0], [14, '带你兜风', 'Joyride', 2500, 0], [15, '克兔小屋', "Ketu's Cottage", 2888, 0], [16, '专属陪伴', 'Just Us Two', 3344, 0],
    [17, '克兔乐园', 'Ketu Land', 5000, 0],
    [18, '心动气球', 'Heart Balloon', 5200, 3], [19, '生日蛋糕', 'Birthday Cake', 5200, 3], [20, '猫猫列车', 'Kitty Express', 10000, 5], [21, '偏偏喜欢你', 'Only You', 13140, 6],
    [22, '奶油小镇', 'Cream Town', 15000, 6], [23, '好运派送员', 'Lucky Courier', 18880, 6], [24, '海底奇遇', 'Undersea Adventure', 20000, 6], [25, '花花世界', 'Blossom World', 25000, 6],
    [26, '桃桃乐园', 'Peach Paradise', 28880, 6], [27, '四季有你', 'Four Seasons with You', 33440, 6], [28, '心动摩天轮', 'Ferris Wheel of Love', 52000, 6], [29, '星星邮局', 'Star Post Office', 68880, 7],
    [30, '月亮船', 'Moon Boat', 99000, 7], [31, '极光之旅', 'Aurora Journey', 100000, 9], [32, '只为你心动', 'My Heart Beats for You', 131400, 9], [33, '云端城堡', 'Castle in the Clouds', 150000, 9],
    [34, '喵星王国', 'Kingdom of Meow', 188880, 9], [35, '梦境巡游', 'Dream Parade', 200000, 10], [36, '岁岁年年', 'Year After Year', 334400, 10], [37, '星河漫游', 'Galaxy Voyage', 500000, 10],
    [38, '浪漫婚礼', 'Romantic Wedding', 520000, 13], [39, '神奇魔法学院', 'Magic Academy', 666600, 13], [40, '万物为你盛开', 'All Blooms for You', 888800, 13],
    [41, '克拉岛之梦·世纪婚礼', 'Carat Island Dream · Wedding of the Century', 1000000, 15]
  ];
  const FIRSTPACK_GIFTS = [ // 克拉初遇：仅首充获得，不在商城售卖
    ['g_fp_ketu', '克兔迎新', "Ketu's Welcome", 500, 'FP30', 'fp_ketu'], ['g_fp_carao', '心动初遇', 'First Heartbeat', 1000, 'FP50', 'fp_carao'], ['g_fp_cara', '一见倾心', 'Love at First Sight', 2500, 'FP100', 'fp_cara']
  ];
  const giftCatOf = (n, price) => n <= 9 ? 'hot' : price < 5200 ? 'cheer' : price < 131400 ? 'effect' : 'luxury';
  function makeDirectGift([n, zh, en, price, dur]) {
    const nn = String(n).padStart(2, '0');
    return { id: 'g_d' + nn, name: { zh, en }, price, cat: giftCatOf(n, price), art: 'asset:assets/gifts/direct/d' + nn + '.webp', kind: dur ? 'dynamic' : 'static',
      anim: dur ? { dur, src: null, type: null } : null, sound: null, listed: true, broadcast: { mode: 'tiered' }, sort: n, series: 'direct', createdAt: now() };
  }
  /* 财富等级：Lv.0–100，按确认节点线性插值（整数，严格递增） */
  const WEALTH_NODES = [[0, 0], [1, 1000], [5, 10000], [10, 50000], [15, 150000], [20, 300000], [25, 600000], [30, 1000000], [35, 1600000], [40, 2500000], [45, 4000000], [50, 6000000], [55, 9000000], [60, 13000000], [65, 18000000], [70, 25000000], [75, 35000000], [80, 50000000], [85, 70000000], [90, 100000000], [95, 150000000], [100, 300000000]]; // 2026-11-27 加大跨度（约原来 10 倍）
  const WEALTH_TABLE = (() => { const t = []; for (let i = 0; i < WEALTH_NODES.length - 1; i++) { const [a, va] = WEALTH_NODES[i], [b, vb] = WEALTH_NODES[i + 1]; for (let n = a; n < b; n++) t[n] = va + (vb - va) * (n - a) / (b - a); } t[100] = 300000000; return t; })();
  /* 魅力等级（已确认）：Lv.0–100，累计收到礼物原价（不计自己送给自己），节点间线性插值 */
  const CHARM_NODES = [[0, 0], [1, 1000], [20, 300000], [40, 3000000], [60, 15000000], [80, 60000000], [100, 300000000]]; // 2026-11-27 加大跨度（约原来 6 倍）
  const CHARM_TABLE = (() => { const t = []; for (let i = 0; i < CHARM_NODES.length - 1; i++) { const [a, va] = CHARM_NODES[i], [b, vb] = CHARM_NODES[i + 1]; for (let n = a; n < b; n++) t[n] = Math.round(va + (vb - va) * (n - a) / (b - a)); } t[100] = 300000000; return t; })();
  const CHARM_TIERS = [['', '未升级', 'Unranked'], ['sakura', '初绽 · 樱粉', 'Bloom · Sakura Pink'], ['lilac', '心悦 · 薰紫', 'Delight · Lilac'], ['rose', '倾心 · 玫红', 'Devotion · Rose'], ['champagne', '璀璨 · 香槟金', 'Radiance · Champagne'], ['iris', '绝世 · 幻彩蓝', 'Peerless · Iris Blue']];
  function charmValue(userId) { if (S.charmTotals && userId in S.charmTotals) return S.charmTotals[userId] + (S.charmExtra && S.charmExtra[userId] || 0); return S.ledger.filter(e => e.userId === userId && e.cat === 'gift_recv').reduce((a, e) => a + (e.meta.value || 0), 0); }
  function charmOf(v) { v = v || 0; let lv = 0; while (lv < 100 && CHARM_TABLE[lv + 1] <= v) lv++; const next = lv < 100 ? CHARM_TABLE[lv + 1] : null; return { level: lv, next, need: next == null ? 0 : next - v, cur: CHARM_TABLE[lv], tier: lv === 0 ? 0 : Math.ceil(lv / 20), max: lv === 100, value: v }; }
  const WEALTH_TIERS = [['', '未升级', 'Unranked'], ['emerald', '初阶 · 翠绿', 'Novice · Emerald'], ['ice', '进阶 · 冰蓝', 'Advanced · Ice Blue'], ['violet', '精英 · 梦紫', 'Elite · Dream Violet'], ['gold', '尊贵 · 耀金', 'Noble · Radiant Gold'], ['rose', '巅峰 · 星粉', 'Apex · Star Pink']];

  /* 背包开盒：扣库存 → 抽奖 → 奖品进入背包；保留开启记录；幂等防重复 */
  function openBox(userId, boxId, count, reqId) {
    return tx(() => once(reqId, () => {
      const g = S.gifts.find(x => x.id === boxId); if (!g || !g.box) fail('NOT_FOUND');
      count = +count; const max = S.config.boxOpenMax || 99;
      if (!isInt(count) || count < 1) fail('BAD_QTY'); if (count > max) fail('OPEN_MAX', max);
      const bp = S.backpack[userId] = S.backpack[userId] || {}; if ((bp[boxId] || 0) < count) fail('NO_BACKPACK');
      bp[boxId] -= count; const prizes = [];
      for (let i = 0; i < count; i++) { const p = drawBox(g.box); bp[p.id] = (bp[p.id] || 0) + 1; prizes.push(p.id); collect(userId, p.id); } // 收藏：盲盒开出的礼物
      const rec = { id: uid('BO'), userId, boxId, count, prizes, at: now() };
      S.boxOpens = S.boxOpens || []; S.boxOpens.unshift(rec); if (S.boxOpens.length > 2000) S.boxOpens.length = 2000;
      return rec;
    }));
  }
  /* 飘屏分级：单次单款赠送总价值（多接收者合并方式待确认，默认按合计） */
  function tierBroadcast(g, value, count) {
    const c = S.config.giftBroadcast; const total = c.basis === 'perRecipient' ? value : value * count;
    return total >= c.globalMin ? 'global' : total >= c.roomMin ? 'room' : null;
  }

  function migratePlayerV3() {
    if (S.meta.playerV3) { // 素材改为 webp（本机已迁移的数据同步修正）
      if (S.meta.playerV3b) return false;
      S.gifts.forEach(g => { if (g.art && g.art.startsWith('asset:assets/gifts/') && g.art.endsWith('.png') && (g.series === 'direct' || g.series === 'firstpack')) g.art = g.art.slice(0, -4) + '.webp'; });
      S.meta.playerV3b = true; return true;
    }
    S.meta.playerV3b = true;
    DIRECT_GIFTS.forEach(d => { const g = makeDirectGift(d); if (!S.gifts.some(x => x.id === g.id)) S.gifts.push(g); });
    FIRSTPACK_GIFTS.forEach(([id, zh, en, price, pack, file]) => { if (!S.gifts.some(x => x.id === id)) S.gifts.push({ id, name: { zh, en }, price, cat: 'pack', art: 'asset:assets/gifts/firstpack/' + file + '.webp', kind: 'static', anim: null, sound: null, listed: false, packOnly: true, series: 'firstpack', broadcast: { mode: 'tiered' }, createdAt: now() });
      const p = S.config.firstPacks.find(x => x.id === pack); if (p) { p.giftId = id; p.giftQty = 1; } });
    S.config.giftBroadcast = S.config.giftBroadcast || { roomMin: 10000, globalMin: 500000, basis: 'total', merge: true }; // 多接收者合并方式待确认
    S.config.animMinPrice = S.config.animMinPrice || 5200;
    S.config.boxOpenMax = S.config.boxOpenMax || 99; // 批量开启上限待确认
    S.boxOpens = S.boxOpens || [];
    S.meta.playerV3 = true;
    return true;
  }

  /* =====================================================================
   * 五大游戏（V1.0 第一阶段框架）：童话奇遇记 DWW / 星月奇遇 YYJ / 克兔挖萝卜 / 夺宝乐园 / 克拉欢乐机
   * ⚠ 测试环境：使用独立「测试币币」（不可充值、不可兑现、与真实币币分开），游戏奖品进入独立的「游戏背包（测试）」。
   * ⚠ 所有概率、奖池、档位标记为【测试参数，待确认】，可在 Admin 修改并留版本日志；不代表正式上线参数。
   * ⚠ localStorage 原型：DWW 全服回合由时间推导（同一设备内一致），真正的全服同步、事务与防重复需后端。
   * ===================================================================== */
  const MYT = 8 * 3600000;
  const mytDay = t => Math.floor((t + MYT) / DAY);
  const GEPOCH = Date.UTC(2026, 0, 1) - MYT;
  const CARROTS = [['c_normal', '普通橙萝卜', 'Orange Carrot', '#F28C38'], ['c_jade', '白玉萝卜', 'White Jade', '#EFE8D6'], ['c_emerald', '翡翠萝卜', 'Emerald', '#3FAE6A'], ['c_sakura', '樱花萝卜', 'Sakura', '#F7A8C4'], ['c_star', '星空萝卜', 'Starry', '#5B7FE0'], ['c_amethyst', '紫晶萝卜', 'Amethyst', '#9B6BE0'], ['c_gold', '黄金萝卜', 'Golden', '#E8B530'], ['c_diamond', '钻石萝卜', 'Diamond', '#BFE3FF'], ['c_rainbow', '七彩萝卜', 'Rainbow', '#FF9EC3']].map(([id, zh, en, color]) => ({ id, name: { zh, en }, color }));
  const DWW_CHARS = [['red', '小红帽', 'Little Red', 'forest', 5, '#E0525A'], ['prince', '小王子', 'Little Prince', 'forest', 5, '#E8B530'], ['snow', '白雪公主', 'Snow White', 'forest', 5, '#5B7FE0'], ['jack', '杰克', 'Jack', 'forest', 5, '#3FAE6A'], ['cinder', '灰姑娘', 'Cinderella', 'dream', 10, '#8FC4F2'], ['rapunzel', '长发公主', 'Rapunzel', 'dream', 15, '#C79BE8'], ['mermaid', '美人鱼', 'Mermaid', 'dream', 25, '#4FC3C8'], ['fairy', '魔法仙子', 'Magic Fairy', 'dream', 45, '#FF9EC3']].map(([id, zh, en, series, mult, color]) => ({ id, name: { zh, en }, series, mult, color }));
  const SLOT_SYMS = [['cara', '克拉', 'Cara', 'assets/stickers/cara_happy.png'], ['carao', '克拉男孩', 'Carao', 'assets/stickers/carao_happy.webp'], ['ketu', '克兔', 'Ketu', 'assets/stickers/ketu_happy.webp']].map(([id, zh, en, img]) => ({ id, name: { zh, en }, img }));
  // 夺宝乐园：6 款常驻专属礼物（沿用原礼物 ID，历史记录不断）；最后两款已下架（素材与记录保留）
  // 星月奇遇（2026-11-28 规格）：[ID, 中文, English, 价值, 素材, 动画秒数（≥5,000 才有）]
  const YA = 'assets/games/yyj/gifts/';
  const YYJ_STAR = [['g_yyj_S01', '星星糖', 'Star Candy', 10], ['g_yyj_S02', '星愿饼干', 'Wish Cookie', 30], ['g_yyj_S03', '星星布丁', 'Star Pudding', 50], ['g_yyj_S04', '星光奶茶', 'Starlight Milk Tea', 100], ['g_yyj_S05', '星愿信封', 'Wish Letter', 200], ['g_yyj_S06', '星星抱枕', 'Star Pillow', 300], ['g_yyj_S07', '星光花束', 'Starlight Bouquet', 520], ['g_yyj_S08', '幸运星瓶', 'Lucky Star Jar', 660], ['g_yyj_S09', '星兔玩偶', 'Star Bunny Plush', 1000], ['g_yyj_S10', '星愿魔法棒', 'Wish Wand', 1314], ['g_yyj_S11', '星光热气球', 'Starlight Balloon', 2500], ['g_yyj_S12', '星星旋转木马', 'Star Carousel', 5200, 5]];
  const YYJ_MOON = [['g_yyj_M01', '月牙糖', 'Crescent Candy', 30], ['g_yyj_M02', '月光曲奇', 'Moonlight Cookie', 50], ['g_yyj_M03', '月兔蛋糕', 'Moon Bunny Cake', 100], ['g_yyj_M04', '月光香水', 'Moonlight Perfume', 200], ['g_yyj_M05', '月亮抱枕', 'Moon Pillow', 300], ['g_yyj_M06', '月兔花篮', 'Moon Bunny Basket', 500], ['g_yyj_M07', '月光铃铛', 'Moonlight Bell', 1000], ['g_yyj_M08', '月夜情书', 'Moonlit Love Letter', 1314], ['g_yyj_M09', '月光宝盒', 'Moonlight Treasure Box', 1888], ['g_yyj_M10', '月兔摇篮', 'Moon Bunny Cradle', 3344], ['g_yyj_M11', '月光马车', 'Moonlight Carriage', 5200, 5], ['g_yyj_M12', '月夜城堡', 'Moonlit Castle', 10000, 6]];
  const YYJ_FUSION = [['g_yyj_F01', '星星糖果屋', 'Star Candy House', 5200, 3], ['g_yyj_F02', '星月光精灵', 'Star & Moon Sprite', 10000, 5], ['g_yyj_F03', '星月兔花园', 'Star & Moon Bunny Garden', 16600, 6], ['g_yyj_F04', '星辰八音盒', 'Starry Music Box', 33440, 6], ['g_yyj_F05', '星月之约', 'Star & Moon Promise', 52000, 8], ['g_yyj_F06', '永恒星月', 'Eternal Star & Moon', 99990, 10]];
  // 测试奖池权重（参考 caratland：星星回报率 ≈ 52%、月亮 ≈ 50%）—— 正式概率待你确认
  const YYJ_STAR_W = [35459, 20000, 16000, 14000, 9000, 5000, 3000, 1500, 800, 400, 150, 50];
  const YYJ_MOON_W = [14666, 22000, 18000, 12000, 9000, 6000, 3500, 1800, 1000, 500, 150, 50];
  const TREASURE_GIFTS = [['g_tr_flower', '樱花幻境', 'Sakura Wonderland', 5200, 'sakura.png'], ['g_tr_ocean', '深海王国', 'Deep Sea Kingdom', 10000, 'ocean.png'], ['g_tr_forest', '翡翠森林', 'Emerald Forest', 20000, 'forest.jpg'], ['g_tr_dream', '云上天国', 'Heaven Above the Clouds', 30000, 'cloud.png'], ['g_tr_star', '极光仙境', 'Aurora Wonderland', 50000, 'aurora.png'], ['g_tr_moon', '银河彼岸', 'Beyond the Galaxy', 80000, 'galaxy.png'], ['g_tr_phoenix', '日曜神域', 'Solar Sanctuary', 100000, null, 'off'], ['g_tr_isle', '永恒之岛', 'Eternal Isle', 200000, null, 'off']];
  const YYJ_SYNTH = [['g_yyj_s1', '星星糖果屋', 'Star Candy House', 5200], ['g_yyj_s2', '月光精灵', 'Moonlight Sprite', 10000], ['g_yyj_s3', '星愿信笺', 'Star Wish Letter', 13140], ['g_yyj_s4', '月兔花园', 'Moon Bunny Garden', 16600], ['g_yyj_s5', '星辰八音盒', 'Star Music Box', 18800], ['g_yyj_s6', '星月之约', 'Star & Moon Promise', 33440], ['g_yyj_s7', '银河恋曲', 'Galaxy Love Song', 52000], ['g_yyj_s8', '永恒星月', 'Eternal Star & Moon', 99990]]; // 名称暂定，价值已确认
  const trThreshold = v => Math.ceil(v * 1.05 / 100) * 100;
  const trNeed = v => Math.ceil(v * 1.05 / 100); // 每轮所需克拉宝石（例：5,200 → 55 颗）
  function defaultGameConfig() {
    return { ver: 1, simStart: 1000000, broadcastMin: 5000,
      dww: { open: false, roundSec: 41, betSec: 30, lockSec: 5, chips: [100, 1000, 5000, 10000],
        weights: { red: 1900, prince: 1900, snow: 1900, jack: 1900, cinder: 950, rapunzel: 630, mermaid: 380, fairy: 210 }, // 【测试参数】普通人物权重
        special: { forest: 0.0005, dream: 0.0005, all: 0.00025 } }, // 【测试参数】特殊结果概率（文档暂定值）
      yyj: { open: false, starPrice: 200, moonPrice: 500, qtys: [1, 10, 30],
        starPool: [['g_d02', 3000], ['g_d03', 2400], ['g_d04', 1800], ['g_d05', 1200], ['g_d07', 700], ['g_d08', 450], ['g_d09', 300], ['g_d10', 150]], starNewSlots: 4, // 候选礼物 + 4 款新礼物待定
        moonPool: [['g_d11', 2600], ['g_d12', 2000], ['g_d13', 1600], ['g_d14', 1200], ['g_d15', 900], ['g_d16', 700], ['g_d17', 500], ['g_d18', 300]], moonNewSlots: 4,
        synth: { targets: YYJ_SYNTH.map(x => x[0]), k: 0.9, reuseProducts: false }, // 【测试公式】成功率 = min(1, k × 材料总价值 ÷ 目标价值)；合成产物能否再合成待确认
        jackpot: { enabled: false, threshold: 0, total: 0 } }, // 全服大奖：释放门槛 / 数量待确认
      carrot: { open: false, prices: { 1: 100, 10: 1000, 100: 10000 },
        rewards: { c_normal: 50, c_jade: 80, c_emerald: 120, c_sakura: 200, c_star: 400, c_amethyst: 1000, c_gold: 3000, c_diamond: 5000, c_rainbow: 10000 },
        weights: { c_normal: 6523, c_jade: 2100, c_emerald: 900, c_sakura: 300, c_star: 120, c_amethyst: 40, c_gold: 12, c_diamond: 4, c_rainbow: 1 }, // 普通田约 81.6%（不含宝箱）
        goldenWeights: { c_normal: 6706, c_jade: 2000, c_emerald: 800, c_sakura: 300, c_star: 110, c_amethyst: 45, c_gold: 25, c_diamond: 10, c_rainbow: 4 }, // 黄金田约 90.5%（不含宝箱）；大奖机率是普通田的 2.3 倍
        harvestPerDig: 1, decayPct: 10, chest: [[200, 60], [500, 25], [1000, 10], [3000, 4], [10000, 1]],
        golden: { slots: ['00:00', '06:00', '12:00', '18:00'], minutes: 10 }, superHarvest: { enabled: false, chance: 0.002, mode: 'allNine' } }, // 超级大丰收：规则未确认，暂不启用
      treasure: { open: false, gemPrice: 100, luckyShare: 0.05,
        normalTpl: [{ zh: '🎉 恭喜「{name}」成功夺得「{gift}」，价值{value}币币！', en: '🎉 Congrats {name} on winning "{gift}", worth {value} coins!' }],
        luckyTpl: [{ zh: '🍀 离谱！「{name}」居然只用了{gems}颗克拉宝石，就抱走了价值{value}币币的「{gift}」！', en: '🍀 Unbelievable! {name} won "{gift}" worth {value} coins with just {gems} Carat Gem(s)!' }, { zh: '🐰 克兔都看傻了！「{name}」仅投入{gems}颗克拉宝石，就成功夺得价值{value}币币的「{gift}」！', en: '🐰 Ketu is stunned! {name} put in only {gems} Carat Gem(s) and won "{gift}" worth {value} coins!' }] },
      slot: { open: false, bets: [100, 1000, 10000], mult: { three: 1.5, two: 1, none: 0 }, odds: { three: 0.10, two: 0.55 }, weights: { cara: 1, carao: 1, ketu: 1 } } // 2026-11-27：两个相同 = 拿回本金；三个相同 = 1.5 倍
    };
  }
  function ensureGames() {
    if (S.games && S.games.v === 2) { if (!S.games.openInit) { ['dww', 'yyj', 'carrot', 'treasure', 'slot'].forEach(k => { S.games.cfg[k].open = false; }); S.games.openInit = true; } return S.games; } // 游戏默认不开放，由 Admin 开启
    S.games = { v: 2, openInit: true, cfg: defaultGameConfig(), cfgLog: [], sim: {}, simLog: [], records: [], notices: [], bag: {},
      dww: { bets: {}, settled: {}, results: {} }, yyj: { inv: {}, jackpot: { progress: 0, remain: 0, carry: 0 } },
      carrot: { harvest: {}, chests: {} }, treasure: { gems: {}, gemLog: [], items: [], rounds: [], entries: [] } };
    const t0 = now(); const G = S.games;
    const addG = (id, zh, en, v, series) => { if (!S.gifts.some(g => g.id === id)) S.gifts.push({ id, name: { zh, en }, price: v, cat: 'game', art: 'asset:assets/games/' + series + '/' + id + '.webp', kind: 'static', listed: false, gameOnly: true, simOnly: true, series, createdAt: t0 }); };
    TREASURE_GIFTS.forEach(([id, zh, en, v, img, st], i) => { addG(id, zh, en, v, 'treasure'); if (img) S.gifts.find(g => g.id === id).art = 'asset:assets/games/treasure/gifts/' + img; G.treasure.items.push({ id: 'TR' + (i + 1), giftId: id, value: v, startAt: t0 - DAY, endAt: null, status: st || 'on', createdAt: t0 }); });
    YYJ_SYNTH.forEach(([id, zh, en, v]) => addG(id, zh, en, v, 'yyj'));
    return G;
  }
  const gameCfg = () => ensureGames().cfg;
  /* 正式币币：游戏下注 / 奖励直接走真实钱包与账单 */
  function coinPost(u, delta, cat, meta) { const x = S.users[u]; if (!x) fail('NO_USER'); const before = x.coins; postEntry(x, 'coin', delta, cat, meta || {}); return { before, after: x.coins }; }
  let dwwDraw = null, dwwRemote = false; // 服务器：用密钥开奖；线上网页：只显示服务器给的结果
  function setDwwDraw(fn) { dwwDraw = fn; } function setDwwRemote(v) { dwwRemote = !!v; }
  function simBal(u) { const G = ensureGames(); if (G.sim[u] == null) G.sim[u] = G.cfg.simStart; return G.sim[u]; }
  function simPost(u, delta, kind, meta) { const G = ensureGames(); const before = simBal(u); if (before + delta < 0) fail('SIM_INSUFFICIENT'); G.sim[u] = before + delta; G.simLog.push({ id: uid('SL'), uid: u, delta, kind, meta: meta || {}, before, after: G.sim[u], at: now() }); if (G.simLog.length > 30000) G.simLog.splice(0, G.simLog.length - 30000); return { before, after: G.sim[u] }; }
  function gameRecord(r) { const G = ensureGames(); const rec = Object.assign({ id: uid('GR'), at: now(), status: 'settled' }, r, gTest ? { test: true } : {}); G.records.push(rec); if (G.records.length > 50000) G.records.splice(0, G.records.length - 50000); return rec; }
  function gameNotice(n) { if (gTest) return; const G = ensureGames(); G.notices.push(Object.assign({ id: uid('GN'), at: now() }, n)); if (G.notices.length > 300) G.notices.shift(); }
  function gameBroadcast(u, game, label, value) { if (gTest) return; if (value < gameCfg().broadcastMin) return; S.broadcasts.push({ id: uid('BC'), scope: 'global', kind: 'game', game, from: u, label, total: value, at: now() }); if (S.broadcasts.length > 50) S.broadcasts.shift(); }
  // 测试模式（游戏未开放、管理员测试）：奖品放进「测试背包」（来源前缀 test_），只能拿来测试合成，不能送人、不进正式经济
  function bagAdd(u, giftId, source, n) { if (gTest) source = 'test_' + source; const G = ensureGames(); const b = G.bag[u] = G.bag[u] || {}; const k = giftId + '|' + source; b[k] = (b[k] || 0) + n; }
  function bagTake(u, key, n) { const b = (ensureGames().bag[u] || {}); if ((b[key] || 0) < n) fail('NO_BACKPACK'); b[key] -= n; if (!b[key]) delete b[key]; }
  function pickW(w, r) { const ks = Object.keys(w); const sum = ks.reduce((s, k) => s + w[k], 0); let x = (r || rng)() * sum; for (const k of ks) { x -= w[k]; if (x < 0) return k; } return ks[ks.length - 1]; }
  function seeded(n) { let a = (n * 2654435761 + 0x9E3779B9) >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  let gTest = false; // 本次动作是否为「测试模式」（游戏未开放，Super Admin 测试）
  // 开放 = 开关打开且已到开放时间（没设时间 = 马上）；未开放时所有在职管理员可进入测试模式
  function gameLive(g) { const c = gameCfg()[g]; return !!(c && c.open && (!c.openAt || now() >= c.openAt)); }
  const isStaff = u => { const a = adminAcct(u); return !!(a && a.status === 'active'); };
  const gameOpen = (g, u) => { if (gameLive(g)) { gTest = false; return; } if (u && isStaff(u)) { gTest = true; return; } fail('GAME_CLOSED'); };
  // 测试模式：用测试币币；正式：真实币币
  function pay(u, delta, cat, meta) { return gTest ? simPost(u, delta, cat, Object.assign({ test: true }, meta || {})) : coinPost(u, delta, cat, meta); }

  /* ---------- 01 童话奇遇记：全服同一回合（30 秒下注 + 5 秒开奖） ---------- */
  // 一轮 = 下注 betSec + 结算 lockSec（停止下注、服务器开奖派奖、大家同步） + 开奖 revealSec（揭晓 + 动画）
  // epochAt / baseNo：改成新节奏时，轮次编号接着旧的继续
  function dwwRound(t) {
    const c = gameCfg().dww; t = t == null ? now() : t;
    if (!c.epochAt || t < c.epochAt) { const L0 = (c.epochAt ? (c.oldRoundSec || 35) : c.roundSec) * 1000, B0 = (c.epochAt ? 30 : c.betSec) * 1000; const no = Math.floor((t - GEPOCH) / L0); const st0 = GEPOCH + no * L0;
      const lk = c.epochAt ? 0 : (c.lockSec || 0) * 1000; return { no, startAt: st0, betEndsAt: st0 + B0, revealAt: st0 + B0 + lk, endsAt: st0 + L0, phase: t < st0 + B0 ? 'bet' : t < st0 + B0 + lk ? 'lock' : 'draw' }; }
    const L = c.roundSec * 1000; const no = c.baseNo + Math.floor((t - c.epochAt) / L); const s0 = c.epochAt + (no - c.baseNo) * L;
    const be = s0 + c.betSec * 1000, rv = be + (c.lockSec || 0) * 1000;
    return { no, startAt: s0, betEndsAt: be, revealAt: rv, endsAt: s0 + L, phase: t < be ? 'bet' : t < rv ? 'lock' : 'draw' };
  }
  function dwwResult(no) { // 回合结果由回合号确定性推导并在首次计算后固定（同设备全局一致；正式版由服务端产生并留存）
    const G = ensureGames(); if (G.dww.results[no]) return G.dww.results[no]; if (dwwRemote) return null; const c = G.cfg.dww; const r = dwwDraw ? dwwDraw(no) : seeded(no); const x = r(); let res;
    if (x < c.special.all) res = { type: 'all', win: DWW_CHARS.map(ch => ch.id) };
    else if (x < c.special.all + c.special.forest) res = { type: 'forest', win: DWW_CHARS.filter(ch => ch.series === 'forest').map(ch => ch.id) };
    else if (x < c.special.all + c.special.forest + c.special.dream) res = { type: 'dream', win: DWW_CHARS.filter(ch => ch.series === 'dream').map(ch => ch.id) };
    else res = { type: 'single', win: [pickW(c.weights, r)] };
    res.cfgVer = G.cfg.ver; if (no < dwwRound().no || dwwRound().phase !== 'bet') G.dww.results[no] = res; return res;
  }
  // 连续点的多笔下注合并成一次（list = [[人物, 金额], …]），整批同时判断是否还在下注时间
  /* 线上快速通道：下注先记在服务器的下注表，开奖时整轮一次结算（rows = [{uid, char, amount, test}]，按下注先后）
     余额不够的注（例如下注后把币币花在别处）按先后顺序自动作废，不扣款 */
  function dwwPeek(no) { // 只计算，不写入（服务器用来把结果放进结算事件）
    const G = ensureGames(); if (G.dww.results[no]) return G.dww.results[no]; const c = G.cfg.dww; const r = dwwDraw ? dwwDraw(no) : seeded(no); const x = r(); let res;
    if (x < c.special.all) res = { type: 'all', win: DWW_CHARS.map(ch => ch.id) };
    else if (x < c.special.all + c.special.forest) res = { type: 'forest', win: DWW_CHARS.filter(ch => ch.series === 'forest').map(ch => ch.id) };
    else if (x < c.special.all + c.special.forest + c.special.dream) res = { type: 'dream', win: DWW_CHARS.filter(ch => ch.series === 'dream').map(ch => ch.id) };
    else res = { type: 'single', win: [pickW(c.weights, r)] };
    res.cfgVer = G.cfg.ver; return res;
  }
  function dwwSettleRound(no, rows, given) {
    return tx(() => {
      const G = ensureGames(); if (G.dww.settled[no]) return false;
      const res = given || dwwResult(no); if (!res) return false; G.dww.results[no] = res;
      const by = {}; (rows || []).forEach(r => { if (!S.users[r.uid] || !DWW_CHARS.some(x => x.id === r.char)) return; const k = r.uid + (r.test ? '|t' : ''); (by[k] = by[k] || { uid: r.uid, test: !!r.test, list: [] }).list.push({ charId: r.char, amount: +r.amount }); });
      Object.values(by).forEach(o => {
        gTest = o.test; const u = o.uid; let avail = gTest ? simBal(u) : S.users[u].coins; const ok = [];
        o.list.forEach(b => { if (b.amount > 0 && b.amount <= avail) { avail -= b.amount; ok.push(b); } });
        if (!ok.length) { gTest = false; return; }
        const cost = ok.reduce((s, b) => s + b.amount, 0); const betsBy = {}; ok.forEach(b => { betsBy[b.charId] = (betsBy[b.charId] || 0) + b.amount; });
        const p0 = pay(u, -cost, 'game_bet', { game: 'dww', round: no, bets: betsBy });
        const reward = ok.reduce((s, b) => s + (res.win.includes(b.charId) ? b.amount * DWW_CHARS.find(x => x.id === b.charId).mult : 0), 0);
        const p1 = reward ? pay(u, reward, 'game_reward', { game: 'dww', round: no }) : p0;
        gameRecord({ uid: u, game: 'dww', round: no, at: now(), cost, used: Object.keys(betsBy).map(c => ({ charId: c, amount: betsBy[c] })), result: res, rewardType: 'coin', reward, before: p0.before, after: p1.after, cfgVer: res.cfgVer });
        if (reward) gameBroadcast(u, 'dww', { zh: '童话奇遇记', en: 'Fairy Tale Adventure' }, reward);
        gTest = false;
      });
      G.dww.settled[no] = true;
      const keep = no - 300; Object.keys(G.dww.results).forEach(k => { if (+k < keep) { delete G.dww.results[k]; delete G.dww.settled[k]; delete G.dww.bets[k]; } });
      return true;
    });
  }
  function dwwBets(u, list, reqId) {
    return tx(() => once(reqId, () => { gameOpen('dww', u); const G = ensureGames(), c = G.cfg.dww; const rd = dwwRound(); if (rd.phase !== 'bet') fail('DWW_CLOSED');
      const items = (Array.isArray(list) ? list : []).slice(0, 300); if (!items.length) fail('BAD_QTY'); let bal = null;
      items.forEach(([charId, amount]) => { if (!DWW_CHARS.some(x => x.id === charId)) fail('NOT_FOUND'); amount = +amount; if (!c.chips.includes(amount)) fail('BAD_QTY');
        bal = pay(u, -amount, 'game_bet', { game: 'dww', round: rd.no, charId }); const bets = G.dww.bets[rd.no] = G.dww.bets[rd.no] || []; bets.push({ uid: u, charId, amount, at: now(), before: bal.before, test: gTest || undefined }); });
      return { round: rd.no, n: items.length, bal: bal.after }; }));
  }
  function dwwBet(u, charId, amount, reqId) {
    return tx(() => once(reqId, () => { gameOpen('dww', u); const G = ensureGames(), c = G.cfg.dww; const rd = dwwRound(); if (rd.phase !== 'bet') fail('DWW_CLOSED');
      if (!DWW_CHARS.some(x => x.id === charId)) fail('NOT_FOUND'); amount = +amount; if (!c.chips.includes(amount)) fail('BAD_QTY');
      const bal = pay(u, -amount, 'game_bet', { game: 'dww', round: rd.no, charId }); const bets = G.dww.bets[rd.no] = G.dww.bets[rd.no] || []; bets.push({ uid: u, charId, amount, at: now(), before: bal.before, test: gTest || undefined });
      return { round: rd.no, bal: bal.after }; }));
  }
  function dwwSync() { // 结算所有已结束的回合（幂等：settled 标记防重复）
    const G = ensureGames(); const cur = dwwRound(); let ch = false;
    if (cur.phase !== 'bet' && !G.dww.results[cur.no]) { const r0 = dwwResult(cur.no); if (r0) { G.dww.results[cur.no] = r0; ch = true; } } // 开奖时刻就固定结果
    Object.keys(G.dww.bets).forEach(k => { const no = +k; if (G.dww.settled[no] || (no === cur.no && cur.phase === 'bet')) return;
      const res = dwwResult(no); if (!res) return; G.dww.results[no] = res; const by = {};
      G.dww.bets[no].forEach(b => { const o = by[b.uid] = by[b.uid] || { cost: 0, reward: 0, bets: [], test: !!b.test }; o.cost += b.amount; o.bets.push({ charId: b.charId, amount: b.amount }); if (res.win.includes(b.charId)) o.reward += b.amount * DWW_CHARS.find(x => x.id === b.charId).mult; });
      Object.keys(by).forEach(u => { const o = by[u]; gTest = o.test; const before = gTest ? simBal(u) : (S.users[u] ? S.users[u].coins : 0); const p = o.reward ? pay(u, o.reward, 'game_reward', { game: 'dww', round: no }) : { before, after: before };
        gameRecord({ uid: u, game: 'dww', round: no, at: now(), cost: o.cost, used: o.bets, result: res, rewardType: 'coin', reward: o.reward, before: p.before, after: p.after, cfgVer: res.cfgVer });
        if (o.reward) gameBroadcast(u, 'dww', { zh: '童话奇遇记', en: 'Fairy Tale Adventure' }, o.reward); gTest = false; });
      G.dww.settled[no] = true; ch = true; });
    const keep = cur.no - 300; Object.keys(G.dww.results).forEach(k => { if (+k < keep) { delete G.dww.results[k]; delete G.dww.bets[k]; delete G.dww.settled[k]; } });
    return ch;
  }
  function dwwBoardDay(t) { const d = mytDay(t == null ? now() : t); const by = {}; ensureGames().records.filter(r => r.game === 'dww' && r.reward > 0 && mytDay(r.at) === d).forEach(r => { by[r.uid] = (by[r.uid] || 0) + r.reward; }); return Object.keys(by).map(u => ({ uid: u, reward: by[u] })).sort((a, b) => b.reward - a.reward).slice(0, 20); }
  function dwwRoundTop(no) { return ensureGames().records.filter(r => r.game === 'dww' && r.round === no && r.reward > 0).sort((a, b) => b.reward - a.reward).slice(0, 3); }

  /* ---------- 02 星月奇遇：星星 / 月亮（购买与使用分开）+ 心愿合成 ---------- */
  function yyjBuy(u, kind, n, reqId) {
    return tx(() => once(reqId, () => { gameOpen('yyj', u); const G = ensureGames(), c = G.cfg.yyj; if (!['star', 'moon'].includes(kind) || !(Number.isInteger(+n) && +n >= 1 && +n <= 9999)) fail('BAD_QTY'); n = +n; // 可自选数量 1–9999
      const cost = n * (kind === 'star' ? c.starPrice : c.moonPrice); const p = pay(u, -cost, 'game_bet', { game: 'yyj', kind, n });
      const inv = G.yyj.inv[u] = G.yyj.inv[u] || { star: 0, moon: 0 }; inv[kind] += n;
      gameRecord({ uid: u, game: 'yyj', kind: 'buy', cost, used: { [kind]: n }, invAfter: inv[kind], rewardType: 'none', reward: 0, before: p.before, after: p.after }); return inv; }));
  }
  function yyjUse(u, kind, n, reqId) {
    return tx(() => once(reqId, () => { gameOpen('yyj', u); const G = ensureGames(), c = G.cfg.yyj; n = +n; if (!['star', 'moon'].includes(kind) || !isInt(n) || n < 1 || n > 30) fail('BAD_QTY');
      const inv = G.yyj.inv[u] = G.yyj.inv[u] || { star: 0, moon: 0 }; if (inv[kind] < n) fail('NO_ITEM'); inv[kind] -= n;
      const pool = {}; (kind === 'star' ? c.starPool : c.moonPool).forEach(([id, w]) => { pool[id] = w; }); const got = {};
      for (let i = 0; i < n; i++) { const gid = pickW(pool); got[gid] = (got[gid] || 0) + 1; bagAdd(u, gid, 'yyj_' + kind, 1); const g = S.gifts.find(x => x.id === gid); gameBroadcast(u, 'yyj', g.name, g.price); yyjLucky(u, gid, kind); }
      G.yyj.jackpot.progress += n; const pr = G.yyj.progress = G.yyj.progress || { star: 0, moon: 0 }; pr[kind] = (pr[kind] || 0) + n; // 全服累计（分池；释放规则待定）
      const value = Object.keys(got).reduce((s, k) => s + S.gifts.find(x => x.id === k).price * got[k], 0);
      return gameRecord({ uid: u, game: 'yyj', kind: 'use', used: { [kind]: n }, gifts: got, rewardType: 'gift', reward: value, cost: 0 }); }));
  }
  // 全服幸运记录：单件 ≥ 5,000 的礼物（奇遇 / 合成），永久保存在平台资料（最多 500 笔）
  function yyjLucky(u, gid, via) { if (gTest) return; const g = S.gifts.find(x => x.id === gid); if (!g || g.price < 5000) return; const G = ensureGames(); const l = G.yyj.lucky = G.yyj.lucky || []; l.push({ uid: u, giftId: gid, value: g.price, via, at: now() }); if (l.length > 500) l.splice(0, l.length - 500); }
  const yyjSource = key => key.split('|')[1];
  function yyjMaterials(u) { const c = gameCfg().yyj; const b = ensureGames().bag[u] || {}; const ok = ['yyj_star', 'yyj_moon'].concat(c.synth.reuseProducts ? ['yyj_synth'] : []); const srcs = gameLive('yyj') ? ok : ok.map(x => 'test_' + x); return Object.keys(b).filter(k => srcs.includes(yyjSource(k)) && b[k] > 0).map(k => ({ key: k, giftId: k.split('|')[0], source: yyjSource(k), qty: b[k], price: S.gifts.find(g => g.id === k.split('|')[0]).price })); }
  function yyjProb(targetId, mats) { const c = gameCfg().yyj.synth; const t = S.gifts.find(g => g.id === targetId); const v = Object.keys(mats || {}).reduce((s, k) => s + S.gifts.find(g => g.id === k.split('|')[0]).price * mats[k], 0); return { value: v, p: t ? Math.min(1, c.k * v / t.price) : 0 }; }
  function yyjSynth(u, targetId, mats, reqId) {
    return tx(() => once(reqId, () => { gameOpen('yyj', u); const c = gameCfg().yyj.synth; if (!c.targets.includes(targetId)) fail('NOT_FOUND');
      const allowed = yyjMaterials(u).map(m => m.key); const ks = Object.keys(mats || {}).filter(k => mats[k] > 0); if (!ks.length) fail('NO_MATERIAL');
      ks.forEach(k => { if (!allowed.includes(k) || !isInt(+mats[k])) fail('BAD_MATERIAL'); }); const { value, p } = yyjProb(targetId, mats);
      ks.forEach(k => bagTake(u, k, +mats[k])); const ok = rng() < p; const t = S.gifts.find(g => g.id === targetId);
      if (ok) { bagAdd(u, targetId, 'yyj_synth', 1); const lk = (c.luckyBcPct == null ? 10 : c.luckyBcPct) / 100; // 2026-12-02：机率低于 10% 却合成成功 → 全服欧气飘屏（代替一般飘屏，不重复）
        if (p < lk && !gTest) { S.broadcasts.push({ id: uid('BC'), scope: 'global', kind: 'game', game: 'yyj', lucky: true, prob: p, from: u, label: t.name, total: t.price, at: now() }); if (S.broadcasts.length > 50) S.broadcasts.shift(); } else gameBroadcast(u, 'yyj', t.name, t.price); yyjLucky(u, targetId, 'fusion'); }
      return gameRecord({ uid: u, game: 'yyj', kind: 'synth', target: targetId, used: Object.assign({}, mats), matValue: value, prob: p, success: ok, rewardType: ok ? 'gift' : 'none', reward: ok ? t.price : 0, gifts: ok ? { [targetId]: 1 } : {}, cost: 0 }); }));
  }
  // 送礼面板送出游戏奖品：可以多人、可以在房间里（与背包礼物相同：收礼方 70% 币币 + 魅力；房间加热度、公屏显示）
  function gameBagCount(u, gid) { const b = (ensureGames().bag[u] || {}); return Object.keys(b).filter(k => k.split('|')[0] === gid && !String(k.split('|')[1] || '').startsWith('test_')).reduce((a, k) => a + (b[k] || 0), 0); }
  function gameBagGive(u, tos, gid, qty, roomId, reqId) {
    return tx(() => once(reqId, () => { const list = [...new Set(Array.isArray(tos) ? tos : [tos])].filter(Boolean); if (!list.length) fail('NO_RECIPIENT'); qty = +qty; if (!isInt(qty) || qty < 1 || qty > 9999) fail('BAD_QTY');
      if (list.some(t => !S.users[t])) fail('NOT_FOUND'); const blocked = list.filter(t => t !== u && (S.blacklist[t] || []).includes(u)); if (blocked.length) fail('BLOCKED', blocked);
      const g = S.gifts.find(x => x.id === gid); if (!g) fail('NOT_FOUND'); if (gameBagCount(u, gid) < qty * list.length) fail('NO_BACKPACK');
      const b = ensureGames().bag[u]; let need = qty * list.length; Object.keys(b).filter(k => k.split('|')[0] === gid && !String(k.split('|')[1] || '').startsWith('test_')).sort((x, y) => (x.endsWith('|treasure') ? 0 : 1) - (y.endsWith('|treasure') ? 0 : 1)).forEach(k => { const t = Math.min(need, b[k] || 0); if (t) { b[k] -= t; need -= t; if (!b[k]) delete b[k]; } });
      const value = g.price * qty; const { recv } = splitGift(value); const txId = uid('TX');
      list.forEach(to => { postEntry(S.users[to], 'coin', recv, 'gift_recv', { from: u, giftId: gid, qty, value, backpack: true, gameBag: true, roomId, self: to === u }, txId); collect(to, gid);
        if (roomId) addHeart(roomId, to, value); if (roomId && S.roomMsgs[roomId]) S.roomMsgs[roomId].push({ id: uid('RM'), uid: u, kind: 'gift', to, giftId: gid, qty, at: now() }); });
      if (roomId && S.roomMsgs[roomId] && S.roomMsgs[roomId].length > 300) S.roomMsgs[roomId].splice(0, S.roomMsgs[roomId].length - 300);
      gameRecord({ uid: u, game: 'bag', kind: 'send', to: list[0], tos: list, gifts: { [gid]: qty * list.length }, rewardType: 'none', reward: 0, cost: 0, value: value * list.length, roomId });
      return { txId, value, recv, count: list.length, anim: g.price >= (S.config.animMinPrice || 5200) }; }));
  }
  // 只由服务器调用（不在玩家可用的动作清单里）：补发对账后少给的夺宝礼物
  function trCompensate(list, tag) { return tx(() => { const G = ensureGames(); const fl = tag || 'trComp1'; if (G[fl]) return false; G[fl] = true; G.treasure.comp = G.treasure.comp || []; // 每一次对账（tag）只做一次
    (list || []).forEach(x => { const g = S.gifts.find(y => y.id === x.giftId); if (!g || !S.users[x.uid] || !(x.n > 0)) return; bagAdd(x.uid, g.id, 'treasure', x.n); G.treasure.comp.push({ uid: x.uid, giftId: g.id, n: x.n, at: now() }); });
    return G.treasure.comp.length; }); }
  function gameBagSend(u, to, key, n, reqId) { // 2026-11-28 已确认：游戏奖品送出与背包礼物相同 —— 收礼方获得礼物价值 70% 币币（平台承担）并增加魅力
    return tx(() => once(reqId, () => { n = +n; if (!isInt(n) || n < 1) fail('BAD_QTY'); if (String(key.split('|')[1] || '').startsWith('test_')) fail('SIM_GIFT'); const toU = S.users[to]; if (!toU) fail('NOT_FOUND'); if (to !== u && (S.blacklist[to] || []).includes(u)) fail('BLOCKED', [to]);
      const gid = key.split('|')[0]; const g = S.gifts.find(x => x.id === gid); if (!g) fail('NOT_FOUND'); bagTake(u, key, n);
      const value = g.price * n; const { recv } = splitGift(value); const txId = uid('TX');
      postEntry(toU, 'coin', recv, 'gift_recv', { from: u, giftId: gid, qty: n, value, backpack: true, gameBag: true, self: to === u }, txId); collect(to, gid);
      gameRecord({ uid: u, game: 'bag', kind: 'send', to, gifts: { [gid]: n }, rewardType: 'none', reward: 0, cost: 0, value, recv }); return { txId, value, recv }; }));
  }

  /* ---------- 03 克兔挖萝卜 ---------- */
  function harvestOf(u) { const G = ensureGames(); const h = G.carrot.harvest[u] = G.carrot.harvest[u] || { pct: 0, day: mytDay(now()) }; const d = mytDay(now()); if (d > h.day) { h.pct = Math.max(0, h.pct - G.cfg.carrot.decayPct * (d - h.day)); h.day = d; } return h; }
  function goldenState(t) { const c = gameCfg().carrot.golden; t = t == null ? now() : t; const local = (t + MYT) % DAY; const day0 = t - local;
    for (const s of c.slots) { const [hh, mm] = s.split(':').map(Number); const a = (hh * 60 + mm) * 60000, b = a + c.minutes * 60000; if (local >= a && local < b) return { on: true, endsAt: day0 + b }; }
    const n = c.slots.map(s => { const [hh, mm] = s.split(':').map(Number); let a = day0 + (hh * 60 + mm) * 60000; if (a <= t) a += DAY; return a; }).sort((x, y) => x - y); return { on: false, nextAt: n[0] }; }
  // mode：'normal' 普通萝卜田（全天）/ 'gold' 黄金萝卜田（只在开放的 10 分钟内）；不传 = 旧行为（开放时自动用黄金）
  function digCarrot(u, n, reqId, mode) {
    return tx(() => once(reqId, () => { gameOpen('carrot', u); const G = ensureGames(), c = G.cfg.carrot; if (![1, 10, 100].includes(+n)) fail('BAD_QTY'); n = +n;
      const gs = goldenState(); if (mode === 'gold' && !gs.on) fail('GOLDEN_CLOSED'); const useGold = mode === 'gold' || (mode == null && gs.on); const gold = { on: useGold };
      const p0 = pay(u, -c.prices[n], 'game_bet', { game: 'carrot', n, mode: useGold ? 'gold' : 'normal' }); const w = useGold ? c.goldenWeights : c.weights; const h = harvestOf(u);
      const counts = {}; let total = 0, chests = 0, supers = 0;
      for (let i = 0; i < n; i++) { const k = pickW(w); counts[k] = (counts[k] || 0) + 1; const v = c.rewards[k]; total += v; gameBroadcast(u, 'carrot', CARROTS.find(x => x.id === k).name, v);
        if (c.superHarvest.enabled && rng() < c.superHarvest.chance) { const sv = CARROTS.reduce((s, x) => s + c.rewards[x.id], 0); supers++; total += sv; gameBroadcast(u, 'carrot', { zh: '超级萝卜大丰收', en: 'Super Harvest' }, sv); }
        h.pct += c.harvestPerDig; while (h.pct >= 100) { h.pct -= 100; chests++; } }
      if (chests) G.carrot.chests[u] = (G.carrot.chests[u] || 0) + chests; const p1 = pay(u, total, 'game_reward', { game: 'carrot', n });
      return gameRecord({ uid: u, game: 'carrot', kind: 'dig', n, cost: c.prices[n], gifts: counts, chests, supers, golden: gold.on, rewardType: 'coin', reward: total, before: p0.before, after: p1.after, cfgVer: G.cfg.ver }); }));
  }
  // n：一次开几个（不传 = 1，旧事件照旧）；奖励一次入账、记录汇总；全服横幅只按单个宝箱最大奖励判断一次
  function openCarrotChest(u, reqId, n) {
    return tx(() => once(reqId, () => { gameOpen('carrot', u); const G = ensureGames(); n = n == null ? 1 : +n; if (!isInt(n) || n < 1) fail('BAD_QTY'); if (!((G.carrot.chests[u] || 0) >= n)) fail('NO_CHEST'); G.carrot.chests[u] -= n;
      const w = {}; G.cfg.carrot.chest.forEach(([v, wt], i) => { w[i] = wt; }); const vals = []; for (let i = 0; i < n; i++) vals.push(G.cfg.carrot.chest[+pickW(w)][0]);
      const total = vals.reduce((a, v) => a + v, 0); const by = {}; vals.forEach(v => { by[v] = (by[v] || 0) + 1; }); const p = pay(u, total, 'game_reward', { game: 'carrot', kind: 'chest', n });
      gameBroadcast(u, 'carrot', { zh: '克兔藏宝箱', en: 'Ketu Treasure Chest' }, Math.max(...vals));
      return gameRecord({ uid: u, game: 'carrot', kind: 'chest', n, chestBy: by, cost: 0, rewardType: 'coin', reward: total, before: p.before, after: p.after }); }));
  }

  /* ---------- 04 夺宝乐园 ---------- */
  function buyGems(u, n, reqId) { return tx(() => once(reqId, () => { gameOpen('treasure', u); const G = ensureGames(); n = +n; if (!isInt(n) || n < 1 || n > 100000) fail('BAD_QTY'); const p = pay(u, -n * G.cfg.treasure.gemPrice, 'game_bet', { game: 'treasure', n }); G.treasure.gems[u] = (G.treasure.gems[u] || 0) + n; G.treasure.gemLog.push({ id: uid('GX'), uid: u, kind: 'buy', n, cost: n * G.cfg.treasure.gemPrice, before: p.before, after: p.after, gemsAfter: (G.treasure.gems[u] || 0), at: now() }); return G.treasure.gems[u]; })); }
  function trSweep() { const G = ensureGames(); const t = now(); let ch = false; G.treasure.items.forEach(it => { if (it.status === 'on' && it.endAt != null && t >= it.endAt) { it.status = 'expired'; ch = true; G.treasure.rounds.filter(r => r.itemId === it.id && r.status === 'open').forEach(r => { r.status = 'expired'; r.endedAt = t; }); } }); return ch; }
  const trOnShelf = it => it.status === 'on' && now() >= (it.startAt || 0) && (it.endAt == null || now() < it.endAt); // 常驻：没有结束时间
  function trRound(it, create) { const G = ensureGames(); let r = G.treasure.rounds.find(x => x.itemId === it.id && x.status === 'open'); if (!r && create !== false && trOnShelf(it)) { r = { id: uid('RD'), itemId: it.id, no: G.treasure.rounds.filter(x => x.itemId === it.id).length + 1, need: trNeed(it.value), filled: 0, status: 'open', openedAt: now() }; G.treasure.rounds.push(r); } return r; }
  function joinTreasure(u, itemId, gems, reqId) {
    return tx(() => once(reqId, () => { gameOpen('treasure', u); const G = ensureGames(); trSweep(); const it = G.treasure.items.find(x => x.id === itemId); if (!it || !trOnShelf(it)) fail('TREASURE_CLOSED');
      gems = +gems; if (!isInt(gems) || gems < 1) fail('BAD_QTY'); if ((G.treasure.gems[u] || 0) < gems) fail('NO_GEMS');
      const r = trRound(it); if (gems > r.need - r.filled) fail('TR_OVER', { left: r.need - r.filled }); const put = gems; G.treasure.gems[u] -= put; r.filled += put; G.treasure.entries.push({ id: uid('TE'), roundId: r.id, itemId: it.id, uid: u, gems: put, at: now() });
      let draw = null;
      if (r.filled >= r.need) { const by = {}; G.treasure.entries.filter(e => e.roundId === r.id).forEach(e => { by[e.uid] = (by[e.uid] || 0) + e.gems; });
        const win = pickW(by); const share = by[win] / r.need; const lucky = share <= G.cfg.treasure.luckyShare; Object.assign(r, { status: 'drawn', winner: win, winnerGems: by[win], share, lucky, drawnAt: now() });
        const g = S.gifts.find(x => x.id === it.giftId); bagAdd(win, g.id, 'treasure', 1);
        const tpl = (lucky ? G.cfg.treasure.luckyTpl : G.cfg.treasure.normalTpl); const tp = tpl[Math.floor(rng() * tpl.length)];
        const fill = s => s.replace(/\{name\}/g, S.users[win].nickname).replace(/\{gift\}/g, '__G__').replace(/\{value\}/g, it.value.toLocaleString('en-US')).replace(/\{gems\}/g, by[win]);
        gameNotice({ game: 'treasure', style: lucky ? 'lucky' : 'card', uid: win, giftId: g.id, value: it.value, gems: by[win], text: { zh: fill(tp.zh).replace('__G__', g.name.zh), en: fill(tp.en || tp.zh).replace('__G__', g.name.en) } });
        Object.keys(by).forEach(pu => gameRecord({ uid: pu, game: 'treasure', round: r.id, roundNo: r.no, itemId: it.id, used: { gems: by[pu] }, cost: 0, rewardType: pu === win ? 'gift' : 'none', reward: pu === win ? it.value : 0, gifts: pu === win ? { [g.id]: 1 } : {}, win: pu === win }));
        draw = { winner: win, lucky, giftId: g.id }; trRound(it); }
      return { put, filled: r.filled, need: r.need, draw }; }));
  }
  function trRefundRound(r, why) { const G = ensureGames(); const by = {}; G.treasure.entries.filter(e => e.roundId === r.id).forEach(e => { by[e.uid] = (by[e.uid] || 0) + e.gems; });
    Object.keys(by).forEach(u => { G.treasure.gems[u] = (G.treasure.gems[u] || 0) + by[u]; G.treasure.gemLog.push({ id: uid('GX'), uid: u, kind: 'refund', n: by[u], cost: 0, roundId: r.id, why, gemsAfter: G.treasure.gems[u], at: now() }); });
    r.status = 'refunded'; r.refundedAt = now(); r.refundWhy = why; return Object.keys(by).length; }
  function trRefundOpen(it, why) { ensureGames().treasure.rounds.filter(r => r.itemId === it.id && r.status === 'open').forEach(r => trRefundRound(r, why)); }
  // 游戏奖品（夺宝 / 星月…）还没有正式动画：先用静态礼物图 + 光效（以后上传正式动画会自动取代）
  function migrateGameFx() { if (S.meta.gameFxV1) return false; S.meta.gameFxV1 = true; S.gifts.filter(g => g.gameOnly && !g.anim && g.price >= 5200).forEach(g => { g.anim = { kind: 'static', dur: 4 }; }); return true; }
  // 暂时特效加上每款礼物自己的纯场景背景（没有场景图的用礼物图模糊 / 水晶宫殿）
  function migrateGameFx2() { if (S.meta.gameFxV2) return false; S.meta.gameFxV2 = true; const T = 'assets/games/treasure/'; const BG = { g_tr_flower: T + 'scenes/sakura.webp', g_tr_ocean: T + 'scenes/ocean.webp', g_tr_forest: T + 'gifts/forest.jpg', g_tr_dream: T + 'scenes/cloud.webp', g_tr_star: T + 'scenes/aurora.webp', g_tr_moon: T + 'scenes/galaxy.webp' };
    S.gifts.filter(g => g.anim && g.anim.kind === 'static').forEach(g => { g.anim.bg = BG[g.id] || T + 'bg/palace.webp'; if (g.id === 'g_tr_forest') g.anim.blurBg = true; g.anim.dur = 5; }); return true; }
  function migrateTrArt() { if (S.meta.trArtV1) return false; S.meta.trArtV1 = true; ['g_tr_phoenix', 'g_tr_isle'].forEach(id => { const g = S.gifts.find(x => x.id === id); if (g && String(g.art || '').includes('treasure/g_tr_')) g.art = 'asset:assets/games/treasure/ui/gem.png'; }); return true; } // 下架的两款没有素材：先用宝石图标
  function migrateYyjV2() { const G = ensureGames(); if (G.yyjV2) return false; G.yyjV2 = true; const t0 = now(); // 只加礼物、换奖池；不动任何人的星星 / 月亮余额与背包
    const add = (list, grp, src) => list.forEach(([id, zh, en, v, dur]) => { let g = S.gifts.find(x => x.id === id); const big = v >= 5000;
      const art = 'asset:' + YA + grp + '/' + (big ? id.slice(-3) + '/subject.png' : id.slice(-3) + '.png');
      if (!g) { g = { id, name: { zh, en }, price: v, cat: 'game', kind: big ? 'anim' : 'static', listed: false, gameOnly: true, simOnly: true, series: 'yyj', yyjGroup: src, createdAt: t0 }; S.gifts.push(g); }
      g.name = { zh, en }; g.price = v; g.art = art; if (big) g.anim = { kind: 'static', bg: YA + grp + '/' + id.slice(-3) + '/background.webp', dur: dur || 5 }; });
    add(YYJ_STAR, 'star', 'star'); add(YYJ_MOON, 'moon', 'moon'); add(YYJ_FUSION, 'fusion', 'fusion');
    YYJ_SYNTH.forEach(([id]) => { const g = S.gifts.find(x => x.id === id); if (g) g.retired = true; }); // 旧 8 款合成礼物：停用（已在背包里的保留、照样可以送）
    const c = G.cfg.yyj; c.starPrice = 200; c.moonPrice = 500; c.qtys = [1, 10, 30];
    c.starPool = YYJ_STAR.map(([id], i) => [id, YYJ_STAR_W[i]]); c.moonPool = YYJ_MOON.map(([id], i) => [id, YYJ_MOON_W[i]]); c.starNewSlots = 0; c.moonNewSlots = 0;
    c.synth = Object.assign({}, c.synth, { targets: YYJ_FUSION.map(x => x[0]), k: +(5200 / 6200).toFixed(4), reuseProducts: false, formula: 'min(1, k × 材料总值 ÷ 目标价值)' });
    c.test = { note: '测试参数：奖池权重参考 caratland（星星≈52% / 月亮≈50%）；合成 k = 5200/6200（参考 caratland 许愿池）；正式概率待确认' };
    c.jackpotPools = { star: { enabled: false, threshold: null, rewardId: null, count: 0, note: '规则待定' }, moon: { enabled: false, threshold: null, rewardId: null, count: 0, note: '规则待定' } };
    G.yyj.progress = G.yyj.progress || { star: 0, moon: 0 }; G.cfg.ver = (G.cfg.ver || 1) + 1; return true; }
  // 2026-11-28 已确认：奖池机率（星星≈52% / 月亮≈50%）与合成系数 k = 5200/6200 为正式参数；全服累计照 caratland（没有累计奖池，只保留计数）；合成礼物可以再当材料
  // 2026-11-28 用户要求：星星回报率提高到 70%、月亮 75%（大奖机率按价值同步提高；道具价格不变）
  const YYJ_STAR_W2 = [27700, 18614, 16154, 15785, 11333, 6716, 4399, 2284, 1302, 680, 282, 106];
  const YYJ_MOON_W2 = [10116, 17205, 16679, 13174, 10911, 8243, 5697, 3132, 1902, 1093, 365, 143];
  // 2026-11-30：童话奇遇记三个特殊结果（森林全中 / 梦境全中 / 全部中奖）提高出现机率，引导多玩；同时微调单中权重，让每个人物的返还率一样（约 99%），玩家不会稳赚
  function migrateDwwSpecial2() { const G = ensureGames(); if (G.dwwSpecial2) return false; G.dwwSpecial2 = true; const c = G.cfg.dww;
    c.special = { forest: 0.003, dream: 0.002, all: 0.0005 }; c.weights = { red: 1956, prince: 1956, snow: 1956, jack: 1956, cinder: 970, rapunzel: 638, mermaid: 373, fairy: 196 };
    c.rtpNote = { at: now(), rtp: 99, note: '特殊结果机率提高（森林 0.3% / 梦境 0.2% / 全中 0.05%），单中权重按各人物返还率 99% 重新平衡' }; G.cfg.ver = (G.cfg.ver || 1) + 1; return true; }
  function migrateYyjV4() { const G = ensureGames(); if (G.yyjV4) return false; G.yyjV4 = true; const c = G.cfg.yyj; c.starPool = YYJ_STAR.map(([id], i) => [id, YYJ_STAR_W2[i]]); c.moonPool = YYJ_MOON.map(([id], i) => [id, YYJ_MOON_W2[i]]); c.rtpNote = { at: now(), star: 70, moon: 75 }; return true; }
  function migrateYyjV3() { const G = ensureGames(); if (G.yyjV3) return false; G.yyjV3 = true; const c = G.cfg.yyj; c.synth.reuseProducts = true; c.test = null; c.confirmed = { at: now(), note: '奖池机率、合成系数已确认为正式参数；全服累计不设奖池（照 caratland）；合成礼物可再当材料' };
    c.jackpotPools = { star: { enabled: false, hidden: true }, moon: { enabled: false, hidden: true } }; G.cfg.ver = (G.cfg.ver || 1) + 1; return true; }
  function migrateDecoV1() { if (S.meta.decoV1) return false; S.meta.decoV1 = true;
    S.mall.forEach(m => { if (!m.deco && !m.vipOnly && !m.hostOnly && !m.rankOnly) { m.listed = false; m.retiredFromShop = true; } });
    decoCatalog().forEach(d => { if (!S.mall.some(m => m.id === d.id)) S.mall.push(d); }); S.decoOrders = S.decoOrders || []; return true; }
  function migrateTreasureV2() { const G = ensureGames(); if (G.trV2) return false; G.trV2 = true;
    TREASURE_GIFTS.forEach(([id, zh, en, v, img, st]) => { const g = S.gifts.find(x => x.id === id); if (g) { g.name = { zh, en }; if (img) g.art = 'asset:assets/games/treasure/gifts/' + img; }
      const it = G.treasure.items.find(x => x.giftId === id); if (!it) return; it.endAt = null; it.value = v; if (st === 'off') { if (it.status !== 'off') trRefundOpen(it, 'off'); it.status = 'off'; } else it.status = 'on'; });
    G.treasure.rounds.filter(r => r.status === 'expired').forEach(r => trRefundRound(r, 'expired')); // 旧版「到期取消」的轮次：宝石全部退还
    return true; }
  function trCycle(t) { const i = Math.floor(((t == null ? now() : t) - GEPOCH) / (30 * DAY)); return { i, a: GEPOCH + i * 30 * DAY, b: GEPOCH + (i + 1) * 30 * DAY }; }
  function trBoard() { const G = ensureGames(); const { a, b } = trCycle(); const by = {}; G.treasure.rounds.filter(r => r.status === 'drawn' && r.drawnAt >= a && r.drawnAt < b).forEach(r => { const it = G.treasure.items.find(x => x.id === r.itemId); const o = by[r.winner] = by[r.winner] || { uid: r.winner, sum: 0, gifts: {} }; o.sum += it.value; o.gifts[it.giftId] = (o.gifts[it.giftId] || 0) + 1; }); return Object.values(by).sort((x, y) => y.sum - x.sum).slice(0, 20); }

  /* ---------- 05 克拉欢乐机 ---------- */
  function slotSpin(u, bet, reqId) {
    return tx(() => once(reqId, () => { gameOpen('slot', u); const G = ensureGames(), c = G.cfg.slot; bet = +bet; if (!c.bets.includes(bet)) fail('BAD_QTY');
      const p0 = pay(u, -bet, 'game_bet', { game: 'slot' }); // 先按设定概率决定结果，再排出对应的图案（玩家长期约拿回 70%）
      const od = c.odds || { three: 0.10, two: 0.55 }; const x = rng(); const kind = x < od.three ? 'three' : x < od.three + od.two ? 'two' : 'none';
      const syms = Object.keys(c.weights); const pickS = ex => { const l = syms.filter(k => !ex.includes(k)); return l[Math.floor(rng() * l.length) % l.length]; };
      let reels; if (kind === 'three') { const a1 = pickS([]); reels = [a1, a1, a1]; } else if (kind === 'two') { const a1 = pickS([]), b1 = pickS([a1]); reels = [a1, a1, b1]; const p = Math.floor(rng() * 3) % 3; [reels[p], reels[2]] = [reels[2], reels[p]]; } else { const a1 = pickS([]), b1 = pickS([a1]); reels = [a1, b1, pickS([a1, b1])]; } const reward = Math.floor(bet * c.mult[kind]); const p1 = reward ? pay(u, reward, 'game_reward', { game: 'slot' }) : p0;
      if (kind === 'three') gameNotice({ game: 'slot', style: 'plain', uid: u, value: reward, text: { zh: `🎰 恭喜「${S.users[u].nickname}」在克拉欢乐机赢得${reward.toLocaleString('en-US')}币币！`, en: `🎰 Congrats ${S.users[u].nickname} on winning ${reward.toLocaleString('en-US')} coins on Carat Fun!` } });
      return gameRecord({ uid: u, game: 'slot', cost: bet, result: { reels, kind }, rewardType: 'coin', reward, before: p0.before, after: p1.after, cfgVer: G.cfg.ver }); }));
  }

  /* ---------- Admin：配置（版本日志）、开关、夺宝礼物、测试模拟（不写入数据） ---------- */
  function gameAdmin(actor, fn) { return tx(() => { if (!isSuper(actor)) fail('NO_PERMISSION'); return fn(ensureGames()); }); }
  function setGameConfig(actor, game, obj, note) { return gameAdmin(actor, G => { if (!G.cfg[game] || !obj || typeof obj !== 'object') fail('BAD_CONFIG'); const before = JSON.stringify(G.cfg[game]); Object.keys(G.cfg[game]).forEach(k => { if (!(k in obj)) fail('BAD_CONFIG'); }); G.cfg[game] = JSON.parse(JSON.stringify(obj)); G.cfg.ver++; G.cfgLog.unshift({ id: uid('GC'), admin: actor, game, before, after: JSON.stringify(obj), ver: G.cfg.ver, note: note || '', at: now() }); alog(actor, 'games', 'set_config', game, 'ok', { ver: G.cfg.ver, note }); return G.cfg.ver; }); }
  const GAME_STATUS = ['test', 'bug', 'maint']; // 未开放时显示的状态：测试 / Bug / 维修
  function setGameStatus(actor, game, status) { return gameAdmin(actor, G => { if (!G.cfg[game] || !GAME_STATUS.includes(status)) fail('BAD_OP'); const before = G.cfg[game].status || 'test'; G.cfg[game].status = status; G.cfgLog.unshift({ id: uid('GC'), admin: actor, game, before, after: status, ver: G.cfg.ver, note: 'status', at: now() }); alog(actor, 'games', 'game_status', game, 'ok', { before, after: status }); return true; }); }
  function setGameOpen(actor, game, open, openAt) { return gameAdmin(actor, G => { G.cfg[game].openAt = open && openAt ? +openAt : null; G.cfg[game].open = !!open; G.cfgLog.unshift({ id: uid('GC'), admin: actor, game, before: String(!open), after: String(!!open), ver: G.cfg.ver, note: open ? 'open' : 'pause', at: now() }); alog(actor, 'games', open ? 'open_game' : 'pause_game', game, 'ok'); return true; }); }
  function saveTreasureItem(actor, d) { return gameAdmin(actor, G => { const v = +d.value; if (!isInt(v) || v < 100) fail('NOT_INTEGER'); let it = d.id && G.treasure.items.find(x => x.id === d.id); let g;
    if (!it) { const gid = 'g_tr_' + T0().toString(36); g = { id: gid, name: { zh: d.zh, en: d.en || d.zh }, price: v, cat: 'game', art: d.img ? 'img:' + d.img : 'asset:assets/games/treasure/' + gid + '.webp', kind: 'static', listed: false, gameOnly: true, simOnly: true, series: 'treasure', createdAt: now() }; S.gifts.push(g); it = { id: 'TR' + Date.now().toString(36), giftId: gid, createdAt: now() }; G.treasure.items.push(it); }
    else { g = S.gifts.find(x => x.id === it.giftId); if (d.zh) g.name = { zh: d.zh, en: d.en || d.zh }; if (d.img) g.art = 'img:' + d.img; g.price = v; }
    const st = d.status === 'off' ? 'off' : 'on'; if (st === 'off' && it.status !== 'off') trRefundOpen(it, 'off'); // 下架：进行中的一轮退还宝石
    Object.assign(it, { value: v, startAt: it.startAt || now(), endAt: null, status: st }); alog(actor, 'games', 'save_treasure', it.id, 'ok', { value: v, need: trNeed(v), status: st }); return it.id; }); } // 价值只影响之后的新轮次；进行中的一轮所需数量不变
  function setSim(actor, u, amount) { return gameAdmin(actor, G => { const d = amount - simBal(u); simPost(u, d, 'admin_set'); alog(actor, 'games', 'set_sim', u, 'ok', { after: amount }); return true; }); }
  function simulateGame(game, n) { // 用独立随机源跑 n 次，只返回统计，不写入任何数据
    const c = gameCfg()[game]; const out = {}; const add = k => { out[k] = (out[k] || 0) + 1; };
    for (let i = 0; i < n; i++) {
      if (game === 'dww') { const x = Math.random(); const sp = c.special; add(x < sp.all ? '★all' : x < sp.all + sp.forest ? '★forest' : x < sp.all + sp.forest + sp.dream ? '★dream' : pickW(c.weights, Math.random)); }
      else if (game === 'carrot') add(pickW(c.weights, Math.random));
      else if (game === 'slot') { const r = [0, 1, 2].map(() => pickW(c.weights, Math.random)); const u = new Set(r).size; add(u === 1 ? 'three' : u === 2 ? 'two' : 'none'); }
      else if (game === 'yyj') { const w = {}; c.starPool.forEach(([k, v]) => { w[k] = v; }); add(pickW(w, Math.random)); }
    }
    return out;
  }
  function gameAudit() { // 测试：钱包与记录一致性、重复结算检查
    const G = ensureGames(); const issues = []; const reqs = new Set(); G.records.forEach(r => { if (reqs.has(r.id)) issues.push('dup ' + r.id); reqs.add(r.id); });
    Object.keys(G.dww.settled).forEach(no => { const n = G.records.filter(r => r.game === 'dww' && r.round === +no).length; const users = new Set((G.dww.bets[no] || []).map(b => b.uid)).size; if (n !== users) issues.push('dww round ' + no + ' records ' + n + ' vs users ' + users); });
    Object.keys(G.sim).forEach(u => { const sum = G.simLog.filter(l => l.uid === u).reduce((s, l) => s + l.delta, 0); if (G.cfg.simStart + sum !== G.sim[u]) issues.push('sim mismatch ' + u); });
    return issues;
  }

  function migrateIds() { // 旧的 6 位数用户 ID → 5 位数（保持原顺序、不重复）
    if (S.meta.idsRand) return false; S.meta.idsRand = true; S.meta.ids5 = true;
    const all = Object.values(S.users); all.forEach(u => { u.displayId = ''; }); all.forEach(u => { u.displayId = nextUserId(); }); return all.length > 0; // 全部重新随机分配
  }
  function migrateRooms() { if (!S.meta.clean || S.meta.roomsCleared) return false; S.meta.roomsCleared = true; const n = S.rooms.length; S.rooms = S.rooms.filter(r => !(r.official && !(S.roomMsgs[r.id] || []).some(m => m.uid && m.kind !== 'enter'))); return S.rooms.length !== n; } // 干净模式：移除预建且无人发言的官方房间
  function migrateYue() { // 干净模式：yue 与 adminyue 为同一账号，移除单独的 yue 玩家账号（无任何账单时）
    if (!S.meta.clean || S.meta.yueMerged) return false; S.meta.yueMerged = true;
    const y = Object.values(S.users).find(u => u.username === 'yue'); const a = Object.values(S.users).find(u => u.username === 'adminyue'); if (a) a.nickname = 'Yue';
    if (y && !S.ledger.some(e => e.userId === y.id) && !C_isAdmin(y.id)) { delete S.users[y.id]; S.rooms.forEach(r => r.seats.forEach(st => { if (st.uid === y.id) st.uid = null; })); } return true;
  }
  function C_isAdmin(id) { return (S.adminAccts || []).some(x => x.uid === id); }
  function migrateRm500() { // 新用户克拉金改为 RM500；只领过新人福利、未动用克拉金的账号补发差额（追加分录）
    if (S.meta.rm500) return false; S.meta.rm500 = true; const old = S.config.newUserRmCents; S.config.newUserRmCents = 50000; if (old >= 50000) return true;
    Object.values(S.users).forEach(u => { const es = S.ledger.filter(e => e.userId === u.id && e.wallet === 'rm'); if (es.length === 1 && es[0].cat === 'init') postEntry(u, 'rm', 50000 - old, 'init', { note: 'new_user_bonus_adjust' }); }); return true;
  }
  function migrateVipV2() { if (S.meta.vipV2) return false; S.meta.vipV2 = true; S.config.vip = { periodDays: 30, basis: 'recharge', tiers: [ { lv: 1, threshold: 30000 }, { lv: 2, threshold: 150000 }, { lv: 3, threshold: 600000 } ] }; return true; }
  function migrateVipV3() { if (S.meta.vipV3) return false; S.meta.vipV3 = true; S.config.vip = { periodDays: 30, basis: 'recharge', tiers: [ { lv: 1, threshold: 900000 }, { lv: 2, threshold: 3000000 }, { lv: 3, threshold: 9000000 } ] }; return true; }
  function migrateDww41() { // 30 秒下注 + 5 秒结算 + 6 秒开奖；轮次编号接着旧的继续
    const G = ensureGames(); if (G.dww41) return false; G.dww41 = true; const c = G.cfg.dww;
    if (c.lockSec != null && c.roundSec === 41 && !c.epochAt) return true; // 新建的数据已经是新节奏
    const old = dwwRound(now()); c.oldRoundSec = c.roundSec; c.epochAt = old.endsAt; c.baseNo = old.no + 1; c.roundSec = 41; c.betSec = 30; c.lockSec = 5; return true;
  }
  function migrateCarrotV2() { const G = ensureGames(); if (G.carrotV2) return false; G.carrotV2 = true; G.cfg.carrot.superHarvest.enabled = false; return true; } // 超级大丰收暂不启用
  function migrateSlotV2() { const G = ensureGames(); if (G.slotV2) return false; G.slotV2 = true; G.cfg.slot.mult = { three: 1.5, two: 1, none: 0 }; return true; }
  // 2026-12-02 用户：萝卜价值去掉 20、最大改成 5000 / 10000（图标不变）；黄金田大奖机率明显提高（普通田 2.3 倍，七彩 4 倍），回报率维持原本水准
  function migrateCarrotV5() { const G = ensureGames(); if (G.carrotV5) return false; G.carrotV5 = true; const c = G.cfg.carrot; c.rewards = { c_normal: 50, c_jade: 80, c_emerald: 120, c_sakura: 200, c_star: 400, c_amethyst: 1000, c_gold: 3000, c_diamond: 5000, c_rainbow: 10000 }; c.weights = { c_normal: 6523, c_jade: 2100, c_emerald: 900, c_sakura: 300, c_star: 120, c_amethyst: 40, c_gold: 12, c_diamond: 4, c_rainbow: 1 }; c.goldenWeights = { c_normal: 6706, c_jade: 2000, c_emerald: 800, c_sakura: 300, c_star: 110, c_amethyst: 45, c_gold: 25, c_diamond: 10, c_rainbow: 4 }; G.cfg.ver = (G.cfg.ver || 1) + 1; return true; }
  function migrateCarrotV4() { const G = ensureGames(); if (G.carrotV4) return false; G.carrotV4 = true; const c = G.cfg.carrot; c.weights = { c_normal: 4405, c_jade: 2600, c_emerald: 1400, c_sakura: 800, c_star: 450, c_amethyst: 230, c_gold: 80, c_diamond: 30, c_rainbow: 5 }; c.goldenWeights = { c_normal: 3941, c_jade: 2600, c_emerald: 1600, c_sakura: 900, c_star: 550, c_amethyst: 280, c_gold: 90, c_diamond: 30, c_rainbow: 9 }; G.cfg.ver = (G.cfg.ver || 1) + 1; return true; } // 回报率稍微调高：普通 ~87.5% / 黄金 ~97.5%
  function migrateDwwChips2() { const G = ensureGames(); if (G.dwwChips2) return false; G.dwwChips2 = true; G.cfg.dww.chips = [100, 1000, 5000, 10000]; return true; } // 筹码改成 100 / 1,000 / 5,000 / 10,000
  function migrateCarrotV3() { const G = ensureGames(); if (G.carrotV3) return false; G.carrotV3 = true; const c = G.cfg.carrot; c.weights = { c_normal: 4700, c_jade: 2600, c_emerald: 1300, c_sakura: 700, c_star: 400, c_amethyst: 200, c_gold: 70, c_diamond: 25, c_rainbow: 5 }; c.goldenWeights = { c_normal: 4037, c_jade: 2600, c_emerald: 1600, c_sakura: 900, c_star: 500, c_amethyst: 250, c_gold: 80, c_diamond: 25, c_rainbow: 8 }; c.chest = [[200, 60], [500, 25], [1000, 10], [3000, 4], [10000, 1]]; G.cfg.ver = (G.cfg.ver || 1) + 1; return true; } // 回报率调低：原本普通 124% / 黄金 223%（平台亏钱）→ 约 81% / 92%
  function migrateSlotV3() { const G = ensureGames(); if (G.slotV3) return false; G.slotV3 = true; G.cfg.slot.odds = { three: 0.10, two: 0.55 }; return true; } // 玩家长期约拿回 70%
  function migrateGamesLive() { const G = ensureGames(); if (G.liveV1) return false; G.liveV1 = true; G.cfg.dww.open = true; G.cfg.dww.chips = [100, 500, 1000, 5000]; delete G.cfg.dww.chipsPending; G.cfg.yyj.open = false; return true; } // 童话奇遇记正式开放（真币币）；星月奇遇做好但先关闭
  function migrateCollection() {
    if (S.meta.collV1) return false; S.meta.collV1 = true;
    if (!S.config.collection) S.config.collection = { thresholds: [20, 40, 80, 160, 320] };
    S.ledger.forEach(e => { if (e.cat === 'gift_recv' && e.meta && e.meta.giftId) collect(e.userId, e.meta.giftId, e.at); });
    (S.boxOpens || []).forEach(r => (r.prizes || []).forEach(p => collect(r.userId, p, r.at)));
    return true;
  }
  function setCollThresholds(actor, list) { return tx(() => { if (!isSuper(actor)) fail('NO_PERMISSION'); const t = (list || []).map(Number); if (t.length !== 5 || t.some((v, i) => !isInt(v) || v < 1 || (i && v <= t[i - 1]))) fail('BAD_THRESHOLDS'); const before = collThresholds().slice(); S.config.collection = { thresholds: t }; alog(actor, 'econ', 'collection_thresholds', 'collection', 'ok', { before, after: t }); return true; }); }
  function migrateAll() { const r5 = migrateRm500(); const rm0 = migrateRooms(); const ym = migrateYue(); const i5 = migrateIds(); const a = migrateAdminV2(); const b = migratePlayerV3(); const c = !S.games; ensureGames(); const gl = migrateGamesLive(); const sv = migrateSlotV2() | migrateSlotV3() | migrateVipV2() | migrateVipV3() | migrateDww41() | migrateCollection() | migrateCarrotV2() | migrateCarrotV3() | migrateDwwChips2() | migrateCarrotV4() | migrateCarrotV5() | migrateTreasureV2() | migrateGameFx() | migrateGameFx2() | migrateTrArt() | migrateYyjV2() | migrateYyjV3() | migrateYyjV4() | migrateDwwSpecial2() | migrateDecoV1() | migrateDcRound() | migrateWorkFarm() | migrateWork456() | migrateWork78() | migrateWorkPay2() | migrateIdleCap300() | migrateKoiTitles(); return r5 || rm0 || ym || i5 || a || b || c || gl || sv; }
  /* 迁移：本轮 Admin 修改（不增加版本号，保留全部历史数据） */
  function migrateAdminV2() {
    if (S.meta.adminV2) { // 已迁移的本地数据：Super Admin 初始密码更新为 1234（仅当仍为旧初始密码时）
      const y = Object.values(S.users).find(u => u.username === 'adminyue');
      if (y && !S.meta.yuePw2 && y.pw === hashPw('yue123456')) { y.pw = hashPw('1234'); S.meta.yuePw2 = true; return true; }
      return false;
    }
    S.meta.yuePw2 = true;
    // 5.1 清理直送礼物与商城商品：仅停用（retired），保留对象供历史账单 / 送礼记录显示
    S.gifts.forEach(g => { if (!g.box && !g.boxOnly) { g.retired = true; g.listed = false; } else if (g.listed == null) g.listed = true; });
    S.mall.forEach(m => { m.retired = true; m.listed = false; });
    // 兑换码：单一币币 → 奖励组合
    S.redeemCodes.forEach(c => { if (!c.rewards) c.rewards = [{ type: 'coin', itemId: null, amount: c.coins, days: 0 }]; c.perUserOnce = true; });
    S.config.rmAdjustEnabled = true; // 01：克拉金增加 / 扣除已确认
    S.walletOps = S.walletOps || []; S.modLogs = S.modLogs || []; S.adminAccts = S.adminAccts || [];
    // 08：管理员 = 用户账号 + 角色；建立 adminyue 为 Super Admin；停用旧的共用后台账号
    let yue = Object.values(S.users).find(u => u.username === 'adminyue');
    if (!yue) { yue = createUserRaw({ username: 'adminyue', password: '1234', nickname: 'Yue' }); yue.gender = 'F'; yue.birthday = { m: 1, d: 1 }; yue.profileDone = true; yue.online = false; yue.region = 'Kuala Lumpur'; yue.signature = 'Carat 克拉岛 · Super Admin'; }
    if (!adminAcct(yue.id)) S.adminAccts.push({ uid: yue.id, roles: ['super'], perms: [], scope: { guildId: null, roomIds: [] }, status: 'active', addedBy: 'system', at: now() });
    S.legacyAdmins = (S.admins || []).map(a => ({ username: a.username, role: a.role, disabledAt: now() })); S.admins = [];
    S.meta.adminV2 = true;
    return true;
  }

  /* ---------- 榜单与送礼记录 ---------- */
  // 周期：hour 当前整点至今 / lasthour 上一个整点小时 / day 今天 0 点起 / week 本周一 0 点起 / month 本月 1 号起
  function rankRange(period, t = now()) {
    const d = new Date(t); const hour = new Date(d); hour.setMinutes(0, 0, 0); const day = new Date(d); day.setHours(0, 0, 0, 0);
    if (period === 'hour') return [hour.getTime(), t + 1];
    if (period === 'lasthour') return [hour.getTime() - 3600000, hour.getTime()];
    if (period === 'day') return [day.getTime(), t + 1];
    if (period === 'week') return [day.getTime() - ((day.getDay() + 6) % 7) * DAY, t + 1];
    if (period === 'month') return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), t + 1];
    return [0, t + 1];
  }
  // kind: wealth 财富榜（实际送出币币）/ charm 魅力榜（收到礼物价值）；roomId 为空 = 全站
  function rankings(kind, period, roomId) { if (kind === 'room') return roomRankings(period);
    const [a, b] = rankRange(period); const cat = kind === 'wealth' ? 'gift_send' : 'gift_recv'; const sum = {};
    S.ledger.forEach(e => { if (e.cat !== cat || e.userId === 'PLATFORM' || e.at < a || e.at >= b) return; if (roomId && (e.meta || {}).roomId !== roomId) return;
      const v = kind === 'wealth' ? -e.amount : (e.meta.value || 0); sum[e.userId] = (sum[e.userId] || 0) + v; });
    return Object.entries(sum).filter(([, v]) => v > 0).map(([uid, value]) => ({ uid, value })).sort((x, y) => y.value - x.value);
  }
  // 厅榜：每个房间在这段时间收到的礼物总价值（厅魅力）
  function roomRankings(period) {
    const [a, b] = rankRange(period); const sum = {};
    S.ledger.forEach(e => { if (e.cat !== 'gift_recv' || e.at < a || e.at >= b) return; const rid = (e.meta || {}).roomId; if (!rid) return; sum[rid] = (sum[rid] || 0) + (e.meta.value || 0); });
    return Object.entries(sum).filter(([rid, v]) => v > 0 && S.rooms.some(r => r.id === rid)).map(([rid, value]) => ({ rid, value })).sort((x, y) => y.value - x.value);
  }
  // 房间最近 N 条送礼记录（来自永久账单，不受公屏 300 条上限影响）
  function roomGiftLog(roomId, limit = 100) {
    const out = []; for (let i = S.ledger.length - 1; i >= 0 && out.length < limit; i--) { const e = S.ledger[i]; if (e.cat === 'gift_send' && (e.meta || {}).roomId === roomId) out.push(e); }
    return out;
  }

  /* ---------- stats ---------- */
  function sumCat(cat, wallet) { return S.ledger.filter(e => e.cat === cat && e.userId !== 'PLATFORM' && (!wallet || e.wallet === wallet)).reduce((s, e) => s + e.amount, 0); }
  function anomalies() { // 异常交易示例规则（待确认阈值）
    return S.ledger.filter(e => e.userId !== 'PLATFORM' && ((e.wallet === 'coin' && Math.abs(e.amount) >= 50000) || e.cat === 'admin_adjust' || e.cat === 'reversal'));
  }

  /* ---------- 云端账号（Supabase）→ 本地镜像 ---------- */
  function setCloudWallet(localId, w, packs) {
    return tx(() => {
      const u = S.users[localId]; if (!u || !w) return false;
      u.rmCents = +w.rm_cents; u.coins = +w.coins;
      if (packs) u.packsUsed = Array.from(new Set([...(u.packsUsed || []), ...packs]));
      return true;
    });
  }
  function mirrorCloudUsers(list) { // Admin：把云端所有用户镜像到本机（不改登录状态）
    return tx(() => list.map(p => {
      let u = Object.values(S.users).find(x => x.cloudId === p.id) || Object.values(S.users).find(x => x.username.toLowerCase() === String(p.username).toLowerCase());
      if (!u) { u = createUserRaw({ username: p.username, password: uid('PW'), nickname: p.nickname }); u.online = false; }
      u.cloudId = p.id;
      if (p.display_id && !Object.values(S.users).some(x => x !== u && x.displayId === p.display_id)) u.displayId = p.display_id;
      u.nickname = p.nickname || u.nickname; u.signature = p.signature || ''; u.region = p.region || '';
      if (p.profile_done) { u.gender = p.gender; u.birthday = p.birthday; u.profileDone = true; }
      if (p._wallet) { u.rmCents = +p._wallet.rm_cents; u.coins = +p._wallet.coins; }
      u.status = p.status === 'banned' ? 'banned' : 'active'; if (u.status === 'banned') u.online = false;
      return u.id;
    }));
  }
  const byCloud = c => Object.values(S.users).find(u => u.cloudId === c);
  function mirrorRooms(list) {
    return tx(() => { list.forEach(c => {
      const ow = byCloud(c.owner); if (!ow || S.rooms.some(x => x.id === c.id)) return;
      const r = JSON.parse(JSON.stringify(c.data || {})); r.id = c.id; r.owner = ow.id; r.admins = []; r.hot = r.hot || 0;
      r.seats = Array.from({ length: 9 }, () => ({ uid: null, locked: false, muted: false })); r.seats[0].uid = ow.id;
      r.guildId = null; S.rooms.push(r); S.roomMsgs[r.id] = S.roomMsgs[r.id] || [];
    }); return true; });
  }
  function mirrorRoomApps(list) {
    return tx(() => { list.forEach(c => {
      const u = byCloud(c.user_id); if (!u) return;
      let a = S.roomApps.find(x => x.cloudId === c.id) || S.roomApps.find(x => !x.cloudId && x.uid === u.id && x.name === c.name && x.status === 'pending');
      if (!a) { a = { id: uid('RA'), uid: u.id, name: c.name, reason: c.reason || '', guildId: null, status: 'pending', at: Date.parse(c.created_at) || now() }; S.roomApps.push(a); }
      a.cloudId = c.id;
      if (a.status === 'pending' && c.status !== 'pending') {
        a.status = c.status; a.rejectReason = c.reject_reason || ''; a.roomId = c.room_id || null; a.reviewedAt = now();
        pushNotif(u.id, { type: 'system', text: c.status === 'approved' ? { zh: `你的开厅申请「${a.name}」已通过，房间已创建！`, en: `Your room "${a.name}" was approved and created!` } : { zh: `你的开厅申请「${a.name}」未通过。原因：${a.rejectReason}`, en: `Your room request "${a.name}" was declined. Reason: ${a.rejectReason}` } });
      }
    }); return true; });
  }
  function ingestRoomMsgs(list) {
    return tx(() => { let n = 0; list.forEach(c => {
      const u = byCloud(c.user_id), msgs = S.roomMsgs[c.room_id], b = c.body || {}; if (!u || !msgs) return;
      if (msgs.some(m => m.cloudId === c.id || (b.lid && m.id === b.lid))) return;
      const m = { id: uid('RM'), cloudId: c.id, uid: u.id, text: String(b.text || '').slice(0, 200), at: Date.parse(c.created_at) || now(), kind: 'text' };
      const ms = Object.values(S.users).filter(x => x.id !== u.id && m.text.includes('@' + x.nickname)).map(x => x.id); if (ms.length) m.mentions = ms;
      if (b.replyTo) m.replyTo = b.replyTo;
      msgs.push(m); n++;
    });
    if (n) Object.values(S.roomMsgs).forEach(ms => { ms.sort((a, b) => a.at - b.at); if (ms.length > 300) ms.splice(0, ms.length - 300); });
    return n; });
  }
  /* 其他设备的送礼事件 → 本机呈现（心动值、魅力、财富、房间消息、飘屏） */
  function ingestGifts(list, mine) {
    return tx(() => {
      const seen = S.meta.giftSeen = S.meta.giftSeen || []; const out = [];
      list.forEach(ev => {
        const b = ev.body || {}; if (S.meta.giftCursor && ev.id <= S.meta.giftCursor) return;
        S.meta.giftCursor = Math.max(S.meta.giftCursor || 0, ev.id);
        if (b.lid && seen.includes(b.lid)) return;
        const from = byCloud(ev.from_user); if (!from) return;
        if (!b.bag) from.giftSpent = (from.giftSpent || 0) + (+b.spent || 0);
        const rid = ev.room_id && S.rooms.some(r => r.id === ev.room_id) ? ev.room_id : null;
        (b.recv || []).forEach(r => { const to = byCloud(r.to); if (!to) return;
          S.ledger.push({ id: uid('E'), txId: b.lid || uid('T'), userId: to.id, wallet: 'coin', amount: +r.coins || 0, balanceAfter: to.coins, cat: 'gift_recv', meta: { from: from.id, giftId: r.giftId, qty: r.qty, value: +r.value || 0, roomId: rid, self: to.id === from.id, remote: true }, at: now() }); });
        const tos = (b.tos || []).map(byCloud).filter(Boolean).map(u => u.id);
        if (rid) tos.forEach(t => { addHeart(rid, t, +b.heart || 0); if (S.roomMsgs[rid]) S.roomMsgs[rid].push({ id: uid('RM'), uid: from.id, kind: 'gift', to: t, giftId: b.giftId, qty: b.qty, at: now() }); });
        (b.bcs || []).forEach(x => { S.broadcasts.push({ id: uid('BC'), scope: x.scope, from: from.id, to: tos[0], tos: tos.slice(), giftId: x.giftId || b.giftId, qty: b.qty, total: x.total, roomId: rid, at: now() }); if (S.broadcasts.length > 50) S.broadcasts.shift(); });
        out.push({ from: from.id, tos, giftId: b.giftId, qty: b.qty, roomId: rid, anim: !!b.anim });
      });
      if (mine) mine.forEach(l => { seen.push(l); }); if (seen.length > 200) seen.splice(0, seen.length - 200);
      return out;
    });
  }
  /* 通用共享数据：整条覆盖本机（items 已转换为本机用户 id） */
  function applyDocs(coll, items) {
    return tx(() => { const arr = S[coll]; if (!Array.isArray(arr)) return false;
      items.forEach(({ id, data, deleted }) => { const i = arr.findIndex(x => x.id === id); if (deleted) { if (i >= 0) arr.splice(i, 1); return; } if (i >= 0) arr[i] = data; else arr.push(data); });
      if (coll === 'guilds') { const inG = {}; S.guilds.forEach(g => { if (g.status === 'active') (g.members || []).forEach(m => { inG[m.uid] = g.id; }); });
        Object.values(S.users).forEach(u => { if (!u.cloudId) return; u.guildId = inG[u.id] || null; }); }
      return true; });
  }
  function applyRoomMeta(id, data, status) {
    return tx(() => { const r = S.rooms.find(x => x.id === id); if (!r) return false;
      ['name', 'notice', 'tags', 'cover', 'cat', 'official', 'closeReason', 'guildId', 'admins'].forEach(k => { if (k in data) r[k] = data[k]; });
      r.status = status === 'closed' ? 'closed' : 'open'; return true; });
  }
  function markGiftSeen(lid) { S.meta.giftSeen = S.meta.giftSeen || []; S.meta.giftSeen.push(lid); }
  function applySeats(rid, seats) { // 云端麦位 → 本机
    return tx(() => { const r = S.rooms.find(x => x.id === rid); if (!r || !Array.isArray(seats)) return false;
      seats.forEach((c, i) => { if (!r.seats[i]) return; const u = c && c.u ? byCloud(c.u) : null; r.seats[i].uid = u ? u.id : null; r.seats[i].locked = !!(c && c.locked); r.seats[i].muted = !!(c && c.muted); });
      return true; });
  }
  function setPresence(map, meId) { // map: cloudId → roomId|null（在线名单）
    return tx(() => { Object.values(S.users).forEach(u => { if (!u.cloudId || u.id === meId) return; const on = Object.prototype.hasOwnProperty.call(map, u.cloudId); u.online = on; u.roomId = on ? (map[u.cloudId] || null) : null; }); return true; });
  }
  /* 原本写在页面里的小动作 → 改为数据层函数（服务器可执行） */
  function leaveRoom(userId, rid) { return tx(() => { syncSeatClock(); const r = S.rooms.find(x => x.id === rid); if (r) r.seats.forEach(s => { if (s.uid === userId) s.uid = null; }); if (S.users[userId]) S.users[userId].roomId = null; syncSeatClock(); return true; }); }
  function roomEnterMsg(userId, rid, vehicle, entrance) { return tx(() => { const m = S.roomMsgs[rid]; if (!m) return false; for (let i = m.length - 1; i >= 0 && i >= m.length - 60; i--) { const x = m[i]; if (x.kind === 'enter' && x.uid === userId && now() - x.at < 10 * 60000) return false; } m.push({ id: uid('RM'), kind: 'enter', uid: userId, at: now(), vehicle: vehicle || null, entrance: entrance || null }); if (m.length > 300) m.splice(0, m.length - 300); return true; }); }
  function addPwRequest(q, note) { return tx(() => { const u = findUser(q); S.pwRequests.push({ id: uid('PW'), username: u ? u.username : String(q || '').slice(0, 30), note: String(note || '').slice(0, 200), status: 'pending', at: now() }); return true; }); }
  function ackPopup(userId) { return tx(() => { (S.popups[userId] || []).shift(); return true; }); }
  function readNotifs(userId, which) { return tx(() => { (S.notifications[userId] || []).forEach(n => { if (which === 'all' || (which === 'sys' && (n.type === 'system' || n.type === 'takedown')) || n.momentId === which || n.id === which) n.read = true; }); return true; }); }
  function openDm(a, b) { return tx(() => { const c = getOrCreateDm(a, b); convMeta(a, c.id).archived = false; return c.id; }); }
  function digest() {
    let h = 7; const add = str => { for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0; };
    Object.keys(S.users).sort().forEach(k => { const u = S.users[k]; add(k + ':' + u.coins + ':' + u.rmCents + ':' + (u.giftSpent || 0) + ';'); });
    (S.rooms || []).forEach(r => add(r.id + '=' + r.seats.map(x => x.uid || '-').join(',') + ';'));
    return h;
  }
  // 事件重放入口：服务器与每台设备用同一个时间、同一个随机种子执行同一个动作 → 结果完全一样
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function applyEvent(e) {
    const prev = rng, ps = evSalt, pc = evCtr; rng = mulberry(e.seed || 1); evSalt = String(e.cid || e.seed || 'x').replace(/[^A-Za-z0-9]/g, '').slice(-5).toUpperCase(); evCtr = 0;
    try { return withTime(e.t, () => tx(() => { if (e.me && S.users[e.me]) sweepExpired(e.me); return RAW[e.fn](...(e.args || [])); })); }
    finally { rng = prev; evSalt = ps; evCtr = pc; }
  }
  function setStateQuiet(obj) { S = obj; const js = JSON.stringify(S); LS.setItem(KEY, js); lastRaw = js; dirty = false; } // 换成确认过的数据（不通知页面）
  function adminPatch(actor, perm, patch) { // 后台的批量修改：本机算出改动，服务器按权限套用
    return adminTx(actor, perm, s => { Object.keys(patch.top || {}).forEach(k => { if (k === 'users' || k === 'meta' || k === 'processed' || k === 'rooms') return; s[k] = patch.top[k]; });
      Object.keys(patch.items || {}).forEach(k => { const arr = s[k]; if (!Array.isArray(arr) || k === 'ledger') return; (patch.items[k] || []).forEach(it => { if (!it || !it.id) return; const i = arr.findIndex(x => x && x.id === it.id);
        if (k === 'rooms') { if (i < 0) return; const cur = arr[i]; arr[i] = Object.assign({}, it, { seats: cur.seats, hot: cur.hot, owner: cur.owner }); return; } // 麦位 / 热度 / 房主以服务器为准
        if (i >= 0) arr[i] = it; else arr.push(it); }); });
      Object.keys(patch.users || {}).forEach(id => { const old = s.users[id]; if (!old) return; const nu = patch.users[id]; nu.pw = old.pw; nu.cloudId = old.cloudId; nu.rmCents = old.rmCents; nu.coins = old.coins; s.users[id] = nu; }); return true; });
  }
  function upsertCloudUser(p, adm, password) {
    return tx(() => {
      let u = Object.values(S.users).find(x => x.cloudId === p.id) || Object.values(S.users).find(x => x.username.toLowerCase() === String(p.username).toLowerCase());
      if (!u) u = createUserRaw({ username: p.username, password: password || uid('PW'), nickname: p.nickname });
      u.cloudId = p.id;
      if (password) u.pw = hashPw(password);
      if (p.display_id && !Object.values(S.users).some(x => x !== u && x.displayId === p.display_id)) u.displayId = p.display_id;
      u.nickname = p.nickname || u.nickname; u.signature = p.signature || ''; u.region = p.region || '';
      if (p.profile_done) { u.gender = p.gender; u.birthday = p.birthday; u.profileDone = true; }
      u.status = p.status === 'banned' ? 'banned' : 'active';
      if (adm && adm.status === 'active' && !adminAcct(u.id)) S.adminAccts.push({ uid: u.id, roles: adm.roles, perms: adm.perms || [], scope: { guildId: null, roomIds: [] }, status: 'active', addedBy: 'cloud', at: now() });
      if (u.status === 'banned') fail('BANNED');
      if (p._wallet) { u.rmCents = +p._wallet.rm_cents; u.coins = +p._wallet.coins; }
      if (p._packs) u.packsUsed = Array.from(new Set([...(u.packsUsed || []), ...p._packs]));
      u.lastLoginAt = now(); u.online = true; return u.id;
    });
  }

  /* ===================== 克拉金转账 + DC 代充（2026-11-29） =====================
     金额一律用整数：克拉金 = 仙（rmCents），币币 = 整数。每个动作都是一次完整交易（tx + once 防重复）。 */
  const pad2 = n => String(n).padStart(2, '0');
  const mytDate = t => new Date(t + MYT);
  const mytYmd = t => { const d = mytDate(t); return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); };
  const mytMonth = t => { const d = mytDate(t); return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1); };
  const nextMonthStart = t => { const d = mytDate(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - MYT; };
  const DC_FREE = 1000000, DC_BUY_RATE = 400, DC_RATE = 300, DC_REWARD_PCT = 10, XFER_NOTE_MAX = 30;
  const superOnly = actor => { if (!isSuper(actor)) fail('NO_PERMISSION'); };
  function dcAcct(u) { return (S.dc || {})[u] || null; }
  function dcActive(u) { const d = dcAcct(u); return !!(d && d.status === 'active'); }
  function dcFreeNow(d, t) { // 每月 1 日 00:00（马来西亚）自动有 1,000,000；上月没用完的作废；后台可暂停发放
    if (!d || d.status === 'revoked') return 0; const m = mytMonth(t == null ? now() : t);
    if (d.freeMonth === m) return d.free; return d.grantOn === false ? 0 : DC_FREE;
  }
  function dcPaidLeft(d) { return d ? (d.batches || []).reduce((a, b) => a + b.left, 0) : 0; }
  function dcMaterialize(d) { // 把本月免费额度落实到资料（同一个月只发一次）
    const m = mytMonth(now()); if (d.freeMonth === m) return;
    const amt = d.grantOn === false ? 0 : DC_FREE; d.free = amt; d.freeBase = amt; d.freeMonth = m;
    if (amt) dcRec({ kind: 'grant', dc: d.uid, quota: amt, month: m });
  }
  function dcRec(r) { const rec = Object.assign({ id: uid('DR'), at: now() }, r); (S.dcRecs = S.dcRecs || []).push(rec); return rec; }
  function xferNo() { S.meta.xferSeq = (S.meta.xferSeq || 0) + 1; return 'TR' + mytYmd(now()).replace(/-/g, '') + String(S.meta.xferSeq).padStart(6, '0'); }
  function dcNo() { S.meta.dcSeq = (S.meta.dcSeq || 0) + 1; return 'DC' + mytYmd(now()).replace(/-/g, '') + String(S.meta.dcSeq).padStart(6, '0'); }
  function xferRule(u) { return (S.xferRules || {})[u] || {}; }
  function xferToday(u) { // 今天（马来西亚时间）已转出的金额 / 次数
    const day = mytYmd(now()); let sum = 0, cnt = 0;
    for (let i = S.ledger.length - 1; i >= 0; i--) { const e = S.ledger[i]; if (mytYmd(e.at) !== day && e.at < now() - DAY) break; if (e.userId === u && e.cat === 'xfer_out' && mytYmd(e.at) === day) { sum += -e.amount; cnt++; } }
    return { sum, cnt };
  }
  // 玩家之间转克拉金：0 手续费、立即到账、不可撤销；不算充值 / 财富 / 魅力 / VIP
  function transferRm(from, to, cents, note, reqId) {
    return tx(() => once(reqId, () => {
      const a = S.users[from], b = S.users[to]; if (!a || !b) fail('NOT_FOUND'); if (from === to) fail('XFER_SELF');
      if (a.status === 'banned' || b.status === 'banned') fail('ACCOUNT_LOCKED');
      cents = +cents; if (!isInt(cents) || cents < 1) fail('XFER_MIN');
      note = String(note || '').trim(); if ([...note].length > XFER_NOTE_MAX) fail('NOTE_TOO_LONG', XFER_NOTE_MAX);
      if ((S.blacklist[to] || []).includes(from) || (S.blacklist[from] || []).includes(to)) fail('XFER_BLOCKED');
      const ra = xferRule(from), rb = xferRule(to);
      if (ra.noOut) fail('XFER_OUT_OFF'); if (rb.noIn) fail('XFER_IN_OFF');
      if (ra.maxPer && cents > ra.maxPer) fail('XFER_MAX_PER', ra.maxPer);
      if (ra.maxDay || ra.maxCount) { const td = xferToday(from); if (ra.maxDay && td.sum + cents > ra.maxDay) fail('XFER_MAX_DAY', ra.maxDay - td.sum); if (ra.maxCount && td.cnt + 1 > ra.maxCount) fail('XFER_MAX_COUNT', ra.maxCount); }
      if (a.rmCents < cents) fail('INSUFFICIENT_RM');
      const no = xferNo(), txId = uid('TX');
      const eo = postEntry(a, 'rm', -cents, 'xfer_out', { to, no, note }, txId);
      const ei = postEntry(b, 'rm', cents, 'xfer_in', { from, no, note }, txId);
      pushNotif(to, { type: 'system', kind: 'xfer', no, text: { zh: `你收到了来自【${a.nickname}】的 RM${(cents / 100).toFixed(2)} 克拉金转账。`, en: `You received RM${(cents / 100).toFixed(2)} Carat Gold from ${a.nickname}.` } });
      return { txId, no, at: eo.at, cents, after: eo.balanceAfter, toAfter: ei.balanceAfter };
    }));
  }
  // DC：用自己的克拉金买自费额度（RM1 = 400）；每一批都记住当时的汇率，撤销时按原汇率退
  function dcBuy(u, cents, reqId) {
    return tx(() => once(reqId, () => {
      const d = dcAcct(u); if (!d || d.status !== 'active') fail('DC_ONLY'); cents = +cents; if (!isInt(cents) || cents < 1) fail('BAD_AMOUNT');
      const quota = cents * DC_BUY_RATE / 100; if (!isInt(quota)) fail('NOT_INTEGER'); const before = dcPaidLeft(d);
      const txId = uid('TX'); const no = dcNo();
      postEntry(S.users[u], 'rm', -cents, 'dc_buy', { quota, rate: DC_BUY_RATE, no }, txId);
      (d.batches = d.batches || []).push({ id: no, cents, rate: DC_BUY_RATE, quota, left: quota, at: now() });
      const rec = dcRec({ kind: 'buy', dc: u, no, cents, rate: DC_BUY_RATE, quota, before, after: before + quota });
      return { txId, no, quota, rec: rec.id };
    }));
  }
  // DC 代充：先扣免费额度、不够再扣自费额度（最早买的那批先扣）；玩家拿完整币币，DC 另外得 10% 奖励（平台发）
  function dcTopup(u, target, coins, refCents, reqId) {
    return tx(() => once(reqId, () => {
      const d = dcAcct(u); if (!d) fail('DC_ONLY'); if (d.status === 'paused') fail('DC_PAUSED'); if (d.status !== 'active') fail('DC_ONLY');
      const t = S.users[target]; if (!t) fail('NOT_FOUND'); if (target === u) fail('DC_SELF'); if (t.status === 'banned') fail('ACCOUNT_LOCKED');
      coins = +coins; if (!isInt(coins) || coins < 1) fail('BAD_AMOUNT');
      dcMaterialize(d); const free = d.free, paid = dcPaidLeft(d); if (free + paid < coins) fail('DC_QUOTA_LOW', free + paid);
      const useFree = Math.min(free, coins); let usePaid = coins - useFree; d.free -= useFree;
      const used = []; for (const b of d.batches || []) { if (!usePaid) break; const k = Math.min(b.left, usePaid); if (!k) continue; b.left -= k; usePaid -= k; used.push([b.id, k]); }
      const reward = dcReward(coins); // 2026-11-29 确认：四舍五入（开关之前的代充维持当时的舍去结果）
      const no = dcNo(), txId = uid('TX'); const ref = isInt(+refCents) && +refCents > 0 ? +refCents : Math.round(coins * 100 / DC_RATE);
      const et = postEntry(t, 'coin', coins, 'dc_topup', { dc: u, no, refCents: ref }, txId);
      let er = null; if (reward) er = postEntry(S.users[u], 'coin', reward, 'dc_reward', { no, target, coins }, txId);
      const rec = dcRec({ kind: 'topup', dc: u, no, target, coins, refCents: ref, useFree, usePaid: coins - useFree, batches: used, reward, freeAfter: d.free, paidAfter: dcPaidLeft(d) });
      pushNotif(target, { type: 'system', kind: 'dc', no, text: { zh: `DC【${S.users[u].nickname}】为你代充了 ${coins.toLocaleString('en-US')} 币币，已到账。`, en: `DC ${S.users[u].nickname} topped up ${coins.toLocaleString('en-US')} coins for you.` } });
      return { txId, no, coins, useFree, usePaid: coins - useFree, reward, left: d.free + dcPaidLeft(d), rec: rec.id, targetAfter: et.balanceAfter, rewardAfter: er ? er.balanceAfter : null };
    }));
  }
  // Super Admin：授予 / 暂停 / 恢复 / 撤销 DC；首次免费额度；暂停或恢复每月发放
  function adminDcGrant(actor, u, firstFree, reqId) {
    return tx(() => once(reqId, () => { superOnly(actor); if (!S.users[u]) fail('NOT_FOUND'); S.dc = S.dc || {}; const old = S.dc[u];
      if (old && old.status !== 'revoked') fail('DC_EXISTS'); firstFree = firstFree === '' || firstFree == null ? DC_FREE : +firstFree; if (!isInt(firstFree) || firstFree < 0) fail('BAD_AMOUNT');
      const d = S.dc[u] = { uid: u, status: 'active', grantOn: old ? old.grantOn !== false : true, free: firstFree, freeBase: firstFree, freeMonth: mytMonth(now()), batches: old ? old.batches || [] : [], since: now(), by: actor };
      dcRec({ kind: 'status', dc: u, from: old ? old.status : 'none', to: 'active', admin: actor, firstFree }); if (firstFree) dcRec({ kind: 'grant', dc: u, quota: firstFree, month: d.freeMonth, admin: actor, first: true });
      alog(actor, 'dc', 'grant', u, 'ok', { before: old ? old.status : 'none', after: 'active', firstFree });
      pushNotif(u, { type: 'system', kind: 'dc', text: { zh: '恭喜！你已获得克拉岛官方 DC 代充资格，可以在「我 → DC 代充中心」使用。', en: 'You are now an official Carat Isle DC (top-up agent). Open Me → DC Center.' } });
      return { ok: true }; })); }
  function adminDcStatus(actor, u, to, reason, reqId) {
    return tx(() => once(reqId, () => { superOnly(actor); const d = dcAcct(u); if (!d || d.status === 'revoked') fail('NOT_FOUND'); if (!['active', 'paused', 'revoked'].includes(to)) fail('BAD_STATUS'); if (d.status === to) return { ok: true };
      const from = d.status; const extra = {};
      if (to === 'revoked') { // 收回免费额度；自费额度按每一批原本的汇率退回克拉金（退款舍入待确认：目前舍去不足 1 仙）
        dcMaterialize(d); extra.freeTaken = d.free; d.free = 0; let cents = 0; const parts = [];
        (d.batches || []).forEach(b => { if (!b.left) return; const c = Math.floor(b.left * 100 / b.rate); parts.push({ id: b.id, left: b.left, rate: b.rate, cents: c }); cents += c; b.left = 0; });
        extra.refundCents = cents; extra.parts = parts; if (cents) postEntry(S.users[u], 'rm', cents, 'dc_refund', { parts }, uid('TX'));
        dcRec({ kind: 'refund', dc: u, cents, parts, freeTaken: extra.freeTaken, admin: actor });
      }
      d.status = to; dcRec({ kind: 'status', dc: u, from, to, admin: actor, reason: String(reason || '').slice(0, 100) });
      alog(actor, 'dc', 'status', u, 'ok', Object.assign({ before: from, after: to, reason: String(reason || '').slice(0, 100) }, extra));
      const msg = { active: ['你的 DC 代充资格已恢复。', 'Your DC status has been restored.'], paused: ['你的 DC 代充资格已被暂停，暂时不能代充。', 'Your DC status is paused.'], revoked: ['你的 DC 代充资格已被撤销。剩余自费额度已按原购买汇率退回克拉金。', 'Your DC status was revoked. Remaining paid quota was refunded as Carat Gold.'] }[to];
      pushNotif(u, { type: 'system', kind: 'dc', text: { zh: msg[0], en: msg[1] } }); return Object.assign({ ok: true }, extra); })); }
  function adminDcMonthly(actor, u, on, reqId) {
    return tx(() => once(reqId, () => { superOnly(actor); const d = dcAcct(u); if (!d || d.status === 'revoked') fail('NOT_FOUND'); const before = d.grantOn !== false; d.grantOn = !!on;
      dcRec({ kind: 'monthly', dc: u, on: !!on, admin: actor }); alog(actor, 'dc', 'monthly', u, 'ok', { before, after: !!on }); return { ok: true }; })); }
  function adminDcFree(actor, u, amount, reqId) { // 设置本月免费额度（例如月中新增 DC 时）
    return tx(() => once(reqId, () => { superOnly(actor); const d = dcAcct(u); if (!d || d.status === 'revoked') fail('NOT_FOUND'); amount = +amount; if (!isInt(amount) || amount < 0) fail('BAD_AMOUNT');
      dcMaterialize(d); const before = d.free; d.free = amount; d.freeBase = Math.max(amount, d.freeBase || 0); dcRec({ kind: 'setfree', dc: u, before, after: amount, admin: actor }); alog(actor, 'dc', 'set_free', u, 'ok', { before, after: amount }); return { ok: true }; })); }
  // Super Admin：个别玩家的转账限制（默认全部关闭）
  function adminXferRule(actor, u, rule, reqId) {
    return tx(() => once(reqId, () => { superOnly(actor); if (!S.users[u]) fail('NOT_FOUND'); S.xferRules = S.xferRules || {}; const before = Object.assign({}, S.xferRules[u] || {});
      const num = v => { if (v === '' || v == null || +v === 0) return 0; v = +v; if (!isInt(v) || v < 0) fail('BAD_AMOUNT'); return v; };
      const r = { maxPer: num(rule.maxPer), maxDay: num(rule.maxDay), maxCount: num(rule.maxCount), noOut: !!rule.noOut, noIn: !!rule.noIn };
      if (!r.maxPer && !r.maxDay && !r.maxCount && !r.noOut && !r.noIn) delete S.xferRules[u]; else S.xferRules[u] = r;
      alog(actor, 'wallet', 'xfer_rule', u, 'ok', { before, after: r }); return { ok: true }; })); }
  function dcReward(coins) { const x = coins * DC_REWARD_PCT / 100; return S.meta.dcRound ? Math.round(x) : Math.floor(x); }
  // Super Admin：新用户初始克拉金（只影响之后注册的人）
  function adminSetNewUserRm(actor, cents, reqId) { return tx(() => once(reqId, () => { superOnly(actor); cents = +cents; if (!isInt(cents) || cents < 0 || cents > 10000000) fail('BAD_AMOUNT'); const before = S.config.newUserRmCents; S.config.newUserRmCents = cents; alog(actor, 'config', 'new_user_rm', '', 'ok', { before, after: cents }); return { ok: true }; })); }
  function migrateWorkFarm() { const c = S.workCfg; if (!c || (c.games.farm && c.jobs.farm.play)) return false; if (!c.games.farm) c.games.farm = farmDefault(); c.jobs.farm.play = true; return true; }
  function migrateDcRound() { if (S.meta.dcRound) return false; S.meta.dcRound = 1; return true; } // 之后的代充奖励改为四舍五入
  function dcView(u) { const d = dcAcct(u); if (!d) return null; const t = now(); const free = d.status === 'active' || d.status === 'paused' ? dcFreeNow(d, t) : 0; const paid = dcPaidLeft(d);
    const base = d.freeMonth === mytMonth(t) ? (d.freeBase != null ? d.freeBase : DC_FREE) : free; return { status: d.status, grantOn: d.grantOn !== false, free, base: Math.max(base, free), paid, total: free + paid, month: mytMonth(t), nextGrant: nextMonthStart(t), since: d.since }; }


  /* ===================== 金钱诱惑 · 工作系统（2026-11-29 第一阶段） =====================
     工资一律克拉金（仙，整数）；经验可有小数。订单由服务器产生（事件随机种子），交付由服务器核对配方与时间。
     开关：S.workCfg.open = false 时只有 Super Admin 可以使用（测试）。 */
  const WORK_JOBS = [['boba', '克兔奶茶屋', 'Carat Boba Shop'], ['dessert', '奶油甜品屋', 'Carat Dessert Shop'], ['farm', '克拉欢乐农场', 'Carat Happy Farm'], ['delivery', '星星快递站', 'Star Delivery Station'], ['florist', '四季花坊', 'Four Seasons Florist'], ['store', '克拉便利店', 'Carat Convenience Store'], ['packing', '心意打包屋', 'Heartfelt Packing Shop'], ['cashier', '克拉收银台', 'Carat Cashier']];
  // 职业 03 · 克拉欢乐农场（暂定数值，后台可改）：作物成长秒数 / 产量；天气概率；虫害、杂草每秒概率；订单作物种类与总数范围
  const FARM_CROPS = [['carrot', '胡萝卜', 'Carrot', 8], ['lettuce', '生菜', 'Lettuce', 10], ['tomato', '番茄', 'Tomato', 12], ['strawberry', '草莓', 'Strawberry', 12], ['blueberry', '蓝莓', 'Blueberry', 12], ['corn', '玉米', 'Corn', 15], ['pumpkin', '南瓜', 'Pumpkin', 18]];
  function farmDefault() { return { diff: [{ n: 3, sec: 120, base: 100, streak: 50, perfect: 100, kinds: [1, 2], total: [3, 5], pest: 0, weed: 0.012 }, { n: 5, sec: 100, base: 150, streak: 75, perfect: 200, kinds: [2, 3], total: [5, 8], pest: 0.01, weed: 0.02 }, { n: 8, sec: 90, base: 200, streak: 100, perfect: 300, kinds: [3, 4], total: [7, 12], pest: 0.02, weed: 0.03 }],
    minSec: 10, efficiency: null, plots: 9, fert: 0.3, crops: Object.fromEntries(FARM_CROPS.map(([k, , , g]) => [k, { grow: g, yield: 1, on: true }])), weather: { sun: 0.6, cloud: 0.25, rain: 0.15, cloudSlow: 0.1, everySec: 30 } }; }

  // 职业 04 · 星星快递站 / 05 · 四季花坊 / 06 · 克拉便利店（暂定数值，后台可改）
  const DLV_REGIONS = [['star', '星星镇', 'Star Town'], ['moon', '月亮湾', 'Moon Bay'], ['peach', '桃桃村', 'Peach Village'], ['jade', '翡翠城', 'Emerald City']];
  const DLV_TYPES = [['small', '小型纸箱', 'Small box'], ['medium', '中型纸箱', 'Medium box'], ['large', '大型纸箱', 'Large box'], ['bag', '快递袋', 'Mailer bag'], ['long', '长条包裹', 'Long parcel'], ['fragile', '易碎品', 'Fragile'], ['urgent', '加急件', 'Urgent'], ['oversize', '超大型包裹', 'Oversize']];
  const FLW_FLOWERS = [['rose_red', '红玫瑰', 'Red rose'], ['rose_pink', '粉玫瑰', 'Pink rose'], ['rose_cream', '香槟玫瑰', 'Champagne rose'], ['lily', '百合', 'Lily'], ['tulip', '郁金香', 'Tulip'], ['sunflower', '向日葵', 'Sunflower'], ['hydrangea', '绣球花', 'Hydrangea'], ['carnation', '康乃馨', 'Carnation'], ['babysbreath', '满天星', "Baby's breath"], ['lavender', '薰衣草', 'Lavender'], ['daisy', '小雏菊', 'Daisy'], ['eucalyptus', '尤加利叶', 'Eucalyptus']];
  const FLW_PAPERS = [['pink', '樱花粉', 'Sakura pink'], ['cream', '奶油白', 'Cream'], ['matcha', '抹茶绿', 'Matcha'], ['gingham', '粉格纹', 'Pink gingham'], ['floral', '小碎花', 'Floral']];
  const FLW_RIBBONS = [['pink', '粉色丝带', 'Pink ribbon'], ['green', '绿色丝带', 'Green ribbon'], ['cream', '奶油丝带', 'Cream ribbon'], ['gold', '金色丝带', 'Gold ribbon']];
  const FLW_CARDS = [['bunny', '生日快乐', 'Happy birthday'], ['heart', '送给最特别的你', 'For someone special'], ['clover', '天天开心', 'Be happy'], ['wreath', '永远陪伴', 'Always with you'], ['plain', '谢谢你', 'Thank you']];
  const FLW_THEMES = [['spring', '春日心动', 'Spring Crush'], ['summer', '夏日晴空', 'Summer Sky'], ['autumn', '秋日暖阳', 'Autumn Sun'], ['winter', '冬日初雪', 'First Snow'], ['bday', '生日快乐', 'Birthday'], ['love', '浪漫告白', 'Confession'], ['care', '温柔陪伴', 'Gentle Care'], ['luck', '幸运花束', 'Lucky Bouquet']];
  const STORE_SKUS = [['water', '矿泉水', 'Mineral water', 'drink'], ['peach', '桃子饮料', 'Peach drink', 'drink'], ['apple', '青苹果饮料', 'Green apple drink', 'drink'], ['soda', '桃子汽水', 'Peach soda', 'drink'], ['strawmilk', '草莓牛奶', 'Strawberry milk', 'drink'], ['noodle', '杯面', 'Cup noodles', 'food'], ['onigiri', '饭团', 'Onigiri', 'food'], ['sandwich', '三明治', 'Sandwich', 'food'], ['pudding', '布丁', 'Pudding', 'food'], ['bread', '奶油面包', 'Cream bread', 'bakery'], ['donut', '甜甜圈', 'Donut', 'bakery'], ['cookie', '克兔饼干', 'Bunny cookie', 'bakery'], ['chips', '薯片', 'Potato chips', 'snack'], ['chocolate', '巧克力', 'Chocolate', 'snack'], ['lollipop', '棒棒糖', 'Lollipop', 'snack'], ['candy', '水果糖', 'Fruit candy', 'snack']];
  const onMap = list => Object.fromEntries(list.map(x => [x[0], { on: true }]));
  function deliveryDefault() { return { diff: [{ n: 3, sec: 60, base: 100, streak: 50, perfect: 100, parcels: 6, regions: 2, special: 0 }, { n: 5, sec: 75, base: 150, streak: 75, perfect: 200, parcels: 10, regions: 3, special: 0.2 }, { n: 8, sec: 90, base: 250, streak: 100, perfect: 300, parcels: 15, regions: 4, special: 0.35 }],
    minSec: 15, efficiency: null, beltSec: 9, spawnSec: 2.2, pendingCap: 4, regionsOn: onMap(DLV_REGIONS), typesOn: onMap(DLV_TYPES) }; }
  function floristDefault() { return { diff: [{ n: 3, sec: 90, base: 100, streak: 50, perfect: 100, kinds: [1, 2], total: [3, 5], ribbon: 0, card: 0 }, { n: 5, sec: 90, base: 150, streak: 75, perfect: 200, kinds: [2, 3], total: [5, 8], ribbon: 1, card: 0 }, { n: 8, sec: 100, base: 250, streak: 100, perfect: 300, kinds: [3, 5], total: [8, 12], ribbon: 1, card: 1 }],
    minSec: 15, efficiency: null, flowersOn: onMap(FLW_FLOWERS), papersOn: onMap(FLW_PAPERS), ribbonsOn: onMap(FLW_RIBBONS), cardsOn: onMap(FLW_CARDS) }; }
  function storeDefault() { return { diff: [{ n: 5, sec: 45, base: 50, streak: 20, perfect: 100, kinds: [2, 3], total: [3, 5] }, { n: 8, sec: 40, base: 75, streak: 30, perfect: 200, kinds: [3, 4], total: [5, 8] }, { n: 10, sec: 35, base: 120, streak: 50, perfect: 300, kinds: [4, 6], total: [8, 12] }],
    minSec: 8, efficiency: null, skusOn: onMap(STORE_SKUS) }; }
  const NEW_GAMES = { delivery: deliveryDefault, florist: floristDefault, store: storeDefault };
  const enabledOf = (list, on) => list.map(x => x[0]).filter(k => !on || !on[k] || on[k].on !== false);
  function spread(keys, total) { const items = {}; keys.forEach(k => { items[k] = 1; }); total -= keys.length; while (total-- > 0) { const k = keys[rnd(keys.length)]; items[k]++; } return items; }
  function pickN(pool, n) { pool = pool.slice(); const out = []; for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(rnd(pool.length), 1)[0]); return out; }
  const inRange = r => r[0] + rnd(r[1] - r[0] + 1);
  function makeOrder456(job, d) { const g = workCfg().games[job], df = g.diff[d];
    if (job === 'delivery') { const regions = pickN(enabledOf(DLV_REGIONS, g.regionsOn), df.regions); const types = enabledOf(DLV_TYPES, g.typesOn); const normal = types.filter(t => !['fragile', 'urgent', 'oversize'].includes(t)), special = types.filter(t => ['fragile', 'urgent', 'oversize'].includes(t));
      const parcels = []; for (let i = 0; i < df.parcels; i++) { const sp = special.length && rng() < df.special; parcels.push({ id: 'P' + (i + 1), type: sp ? special[rnd(special.length)] : normal[rnd(normal.length)], region: regions[rnd(regions.length)] }); }
      return { no: 'D' + String(1 + rnd(899)).padStart(3, '0'), regions, parcels }; }
    if (job === 'florist') { const fl = enabledOf(FLW_FLOWERS, g.flowersOn); const kinds = Math.min(fl.length, inRange(df.kinds)); const items = spread(pickN(fl, kinds), Math.max(kinds, inRange(df.total)));
      const papers = enabledOf(FLW_PAPERS, g.papersOn), ribbons = enabledOf(FLW_RIBBONS, g.ribbonsOn), cards = enabledOf(FLW_CARDS, g.cardsOn);
      return { no: 'B' + String(1 + rnd(899)).padStart(3, '0'), theme: FLW_THEMES[rnd(FLW_THEMES.length)][0], items, paper: papers[rnd(papers.length)], ribbon: df.ribbon ? ribbons[rnd(ribbons.length)] : null, card: df.card ? cards[rnd(cards.length)] : null }; }
    if (job === 'store') { const sk = enabledOf(STORE_SKUS, g.skusOn); const kinds = Math.min(sk.length, inRange(df.kinds)); return { no: 'S' + String(1 + rnd(899)).padStart(3, '0'), items: spread(pickN(sk, kinds), Math.max(kinds, inRange(df.total))) }; }
    return null; }
  function checkBuild456(job, o, b) {
    if (job === 'delivery') { const sort = b.sort || {}; const ids = o.parcels.map(p => p.id); const per = o.parcels.map(p => { const s = sort[p.id] || {}; if (!s.scanned) return false;
        if (p.type === 'fragile') return s.bin === 'fragile' && !!s.prot && s.region === p.region; if (p.type === 'urgent') return s.bin === 'urgent' && s.region === p.region; if (p.type === 'oversize') return s.bin === 'large' && s.region === p.region; return s.bin === p.region; });
      const c = [Object.keys(sort).every(k => ids.includes(k)), per.every(Boolean), !!b.loaded]; return { ok: c.every(Boolean), score: per.filter(Boolean).length + (b.loaded ? 1 : 0), of: per.length + 1 }; }
    if (job === 'florist') { const st = Array.isArray(b.stems) ? b.stems : []; const cnt = {}; st.forEach(x => { cnt[x.f] = (cnt[x.f] || 0) + 1; }); const want = Object.keys(o.items);
      const c = [Object.keys(cnt).length === want.length && want.every(k => cnt[k] === o.items[k]), st.length > 0 && st.every(x => !!x.trim), b.paper === o.paper, o.ribbon ? b.ribbon === o.ribbon : true, o.card ? b.card === o.card : !b.card || true, !!b.wrapped];
      return { ok: c.every(Boolean), score: c.filter(Boolean).length, of: c.length }; }
    if (job === 'store') { const sc = Array.isArray(b.scanned) ? b.scanned : []; const seen = new Set(); let dup = false; const cnt = {}; sc.forEach(x => { if (!x || seen.has(x.inst)) { dup = true; return; } seen.add(x.inst); cnt[x.sku] = (cnt[x.sku] || 0) + 1; }); const want = Object.keys(o.items);
      const c = [!dup, Object.keys(cnt).length === want.length && want.every(k => cnt[k] === o.items[k]), !!b.bagged]; return { ok: c.every(Boolean), score: c.filter(Boolean).length, of: c.length }; }
    return { ok: false, score: 0, of: 1 }; }
  function migrateWork456() { const c = S.workCfg; if (!c) return false; let ch = false; Object.keys(NEW_GAMES).forEach(k => { if (!c.games[k]) { c.games[k] = NEW_GAMES[k](); ch = true; } if (c.jobs[k] && !c.jobs[k].play) { c.jobs[k].play = true; ch = true; } }); return ch; }

  // 职业 07 · 心意打包屋 / 08 · 克拉收银台（暂定数值，后台可改）
  // 打包屋：盒内用「格子单位」计算占用（不是整张图片的矩形）；商品可转 0/90/180/270 度
  const PACK_ITEMS = [['bunny', '克兔玩偶', 'Bunny plush', 40, 42, 0, 1], ['bear', '小熊玩偶', 'Teddy bear', 42, 42, 0, 1], ['mug', '马克杯', 'Mug', 34, 28, 1, 0], ['choco', '爱心巧克力', 'Heart chocolates', 38, 30, 0, 0],
    ['candy', '糖果罐', 'Candy jar', 26, 34, 1, 0], ['perfume', '香水', 'Perfume', 22, 30, 1, 0], ['globe', '水晶球', 'Snow globe', 30, 34, 1, 0], ['notebook', '笔记本', 'Notebook', 32, 40, 0, 0],
    ['keychain', '克兔钥匙扣', 'Bunny keychain', 16, 22, 0, 0], ['pillow', '抱枕', 'Cushion', 60, 44, 0, 1], ['blanket', '毛毯', 'Blanket', 62, 38, 0, 1], ['frame', '相框', 'Photo frame', 32, 38, 1, 0]];
  const PACK_BOX = [['s', '小型包装盒', 'Small box', 100, 66], ['m', '中型包装盒', 'Medium box', 140, 92], ['l', '大型包装盒', 'Large box', 190, 120]];
  const PACK_COLORS = [['cream', '奶油白', 'Cream'], ['matcha', '抹茶绿', 'Matcha'], ['sakura', '樱花粉', 'Sakura'], ['gold', '香槟金', 'Champagne']];
  const PACK_FILLERS = [['natural', '原色碎纸', 'Natural shred'], ['pink', '粉色碎纸', 'Pink shred'], ['lavender', '紫色碎纸', 'Lavender shred'], ['matcha', '绿色碎纸', 'Green shred'], ['tissue', '包装薄纸', 'Tissue paper']];
  const PACK_PROT = [['bubble', '气泡膜', 'Bubble wrap'], ['honey', '蜂窝保护纸', 'Honeycomb paper']];
  const PACK_GIFTS = [['keychain', '克兔钥匙扣', 'Bunny keychain', 16, 22], ['sticker', '小贴纸', 'Sticker sheet', 22, 16], ['tag', '小型感谢卡', 'Mini thank-you tag', 16, 22]];
  const PACK_CARDS = [['bday', '生日快乐', 'Happy birthday'], ['happy', '天天开心', 'Be happy every day'], ['thanks', '谢谢你', 'Thank you'], ['always', '永远陪伴', 'Always with you'], ['special', '送给最特别的你', 'For someone special']];
  const PACK_PAPERS = [['matcha', '抹茶格纹', 'Matcha gingham'], ['sakura', '樱花格纹', 'Sakura gingham'], ['heart', '奶油爱心', 'Cream hearts'], ['floral', '白色小花', 'White florals'], ['star', '金色星星', 'Gold stars']];
  const PACK_RIBBONS = [['green', '绿色丝带', 'Green'], ['pink', '粉色丝带', 'Pink'], ['cream', '奶油白丝带', 'Cream'], ['gold', '香槟金丝带', 'Champagne gold'], ['lavender', '薰衣草紫丝带', 'Lavender']];
  const PACK_LABELS = [['ship', '普通快递标签', 'Shipping label'], ['fragile', '易碎标签', 'Fragile'], ['water', '防水标签', 'Keep dry'], ['up', '向上放置', 'This way up'], ['order', '订单编号标签', 'Order number']];
  const PACK_THEMES = [['bday', '生日礼盒', 'Birthday box'], ['gentle', '温柔陪伴', 'Gentle care'], ['surprise', '惊喜礼物', 'Surprise gift'], ['thanks', '谢谢有你', 'Thank you box'], ['cozy', '暖暖冬日', 'Cozy winter'], ['sweet', '甜蜜心意', 'Sweet wishes']];
  const OVERLAP_MAX = 0.12; // 两件商品重叠面积 ≤ 较小一件的 12%
  function packingDefault() { return { diff: [{ n: 3, sec: 60, base: 100, streak: 50, perfect: 100, total: [2, 4], fragile: 0, wrap: 0, gift: 0, card: 0.5 }, { n: 5, sec: 90, base: 150, streak: 75, perfect: 200, total: [4, 6], fragile: 0.35, wrap: 1, gift: 0.3, card: 0.7 }, { n: 8, sec: 120, base: 250, streak: 100, perfect: 300, total: [6, 10], fragile: 0.5, wrap: 1, gift: 1, card: 1 }],
    minSec: 15, efficiency: null, items: Object.fromEntries(PACK_ITEMS.map(x => [x[0], { w: x[3], h: x[4], fragile: !!x[5], on: true }])), boxes: Object.fromEntries(PACK_BOX.map(x => [x[0], { w: x[3], h: x[4] }])) }; }
  // 收银台：金额全部用整数 sen
  const CASH_DENOMS = [10000, 5000, 2000, 1000, 500, 100, 50, 20, 10, 5];
  const CASH_SKUS = [['strawmilk', '草莓牛奶', 'Strawberry milk', 300], ['peach', '桃子饮料', 'Peach drink', 450], ['water', '矿泉水', 'Mineral water', 150], ['sandwich', '三明治', 'Sandwich', 300], ['onigiri', '饭团', 'Onigiri', 390], ['donut', '甜甜圈', 'Donut', 250], ['bento', '便当', 'Bento', 890], ['pudding', '布丁', 'Pudding', 330],
    ['chocolate', '巧克力', 'Chocolate', 480], ['cookie', '克兔饼干', 'Bunny cookie', 235], ['apple', '青苹果饮料', 'Green apple drink', 420], ['soda', '桃子汽水', 'Peach soda', 380], ['noodle', '杯面', 'Cup noodles', 520], ['bread', '奶油面包', 'Cream bread', 280], ['chips', '薯片', 'Potato chips', 460], ['lollipop', '棒棒糖', 'Lollipop', 120], ['candy', '水果糖', 'Fruit candy', 260]];
  const CASH_TYPES = [['normal', '普通顾客', 'Regular'], ['exact', '刚好付款', 'Exact change'], ['small', '零钱顾客', 'Pays in small change'], ['big', '大额付款', 'Big note'], ['discount', '优惠顾客', 'Discount'], ['short', '付款不足', 'Underpays']];
  function cashierDefault() { return { diff: [{ n: 5, sec: 45, base: 50, streak: 20, perfect: 100, total: [1, 3], hint: 2 }, { n: 10, sec: 30, base: 80, streak: 30, perfect: 200, total: [3, 5], hint: 1 }, { n: 15, sec: 20, base: 120, streak: 50, perfect: 300, total: [5, 8], hint: 0 }],
    minSec: 3, efficiency: null, round5: true, hintBreaksPerfect: false, prices: Object.fromEntries(CASH_SKUS.map(x => [x[0], { sen: x[3], on: true }])),
    types: [{ normal: 0.8, exact: 0.2, small: 0, big: 0, discount: 0, short: 0 }, { normal: 0.35, exact: 0.15, small: 0.2, big: 0.15, discount: 0.15, short: 0 }, { normal: 0.2, exact: 0.1, small: 0.2, big: 0.15, discount: 0.2, short: 0.15 }],
    discounts: [{ pct: 10 }, { pct: 20 }, { off: 100 }, { off: 200 }] }; }
  const G78 = { packing: packingDefault, cashier: cashierDefault };
  const round5 = sen => { const r = sen % 10; return r <= 2 ? sen - r : r <= 7 ? sen - r + 5 : sen - r + 10; }; // 马来西亚 5 sen 现金舍入
  const breakDown = (sen, split) => { const out = []; let left = sen; CASH_DENOMS.forEach(d => { while (left >= d) { if (split && d >= 1000 && d <= 5000 && rng() < 0.4) { const h = d === 5000 ? 2000 : d / 2; if (CASH_DENOMS.includes(h)) { out.push(h, h); if (d === 5000) out.push(1000); left -= d; continue; } } out.push(d); left -= d; } }); return out; };
  const pickW78 = w => { const ks = Object.keys(w).filter(k => w[k] > 0); const tot = ks.reduce((a, k) => a + w[k], 0); let r = rng() * tot; for (const k of ks) { r -= w[k]; if (r < 0) return k; } return ks[ks.length - 1] || 'normal'; };
  // 几何：商品占用矩形（转 90/270 时宽高互换）
  const fp = (g, it) => { const sz = it.gift ? (PACK_GIFTS.find(x => x[0] === it.id) || [0, 0, 0, 16, 16]) : null; let w = sz ? sz[3] : (g.items[it.id] || {}).w || 30, h = sz ? sz[4] : (g.items[it.id] || {}).h || 30; if (((+it.r || 0) / 90) % 2) [w, h] = [h, w]; return { x: +it.x, y: +it.y, w, h }; };
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)) * Math.max(0, Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2));
  function packFits(g, box, list) { // 一定有解：用「排架」把全部东西放进盒子（可以转向）
    const B = g.boxes[box]; const rects = list.map(id => { const it = g.items[id] || {}; const gz = PACK_GIFTS.find(x => x[0] === id && !g.items[id]); return gz ? [gz[3], gz[4]] : [it.w, it.h]; }).map(([w, h]) => (h > w ? [h, w] : [w, h])).sort((a, b) => b[1] - a[1]);
    let x = 0, y = 0, rowH = 0; for (const [w, h] of rects) { if (w > B.w && h > B.w) return false; let ww = w, hh = h; if (ww > B.w) [ww, hh] = [hh, ww]; if (x + ww > B.w) { x = 0; y += rowH; rowH = 0; } if (y + hh > B.h) return false; x += ww; rowH = Math.max(rowH, hh); } return true; }
  function makeOrder78(job, d) { const g = workCfg().games[job], df = g.diff[d];
    if (job === 'packing') { const on = PACK_ITEMS.filter(x => g.items[x[0]] && g.items[x[0]].on !== false); const soft = on.filter(x => !g.items[x[0]].fragile); const pool = rng() < df.fragile ? on : soft;
      for (let tries = 0; tries < 40; tries++) { const want = inRange(df.total); const kinds = Math.min(pool.length, Math.max(1, Math.min(want, 1 + rnd(4)))); const items = spread(pickN(pool.map(x => x[0]), kinds), Math.max(kinds, want));
        const gift = rng() < df.gift ? PACK_GIFTS[rnd(PACK_GIFTS.length)][0] : null; const list = []; Object.keys(items).forEach(k => { for (let i = 0; i < items[k]; i++) list.push(k); }); if (gift) list.push(gift);
        const size = ['s', 'm', 'l'].find(b => packFits(g, b, list)); if (!size) continue; // 太多放不下 → 重抽
        const fragile = Object.keys(items).some(k => g.items[k].fragile); const labels = df.wrap ? ['order'].concat(fragile ? ['fragile'] : []).concat(d === 2 && rng() < 0.5 ? [['up', 'water'][rnd(2)]] : []) : [];
        return { no: 'G' + String(1 + rnd(899)).padStart(3, '0'), theme: PACK_THEMES[rnd(PACK_THEMES.length)][0], items, size: d ? size : null, fit: size, color: PACK_COLORS[rnd(PACK_COLORS.length)][0], filler: d ? PACK_FILLERS[rnd(PACK_FILLERS.length)][0] : null,
          gift, card: rng() < df.card ? PACK_CARDS[rnd(PACK_CARDS.length)][0] : null, paper: df.wrap ? PACK_PAPERS[rnd(PACK_PAPERS.length)][0] : null, ribbon: df.wrap ? PACK_RIBBONS[rnd(PACK_RIBBONS.length)][0] : null, labels }; }
      return { no: 'G' + String(1 + rnd(899)).padStart(3, '0'), theme: 'bday', items: { bunny: 1 }, size: 's', color: 'cream', filler: null, gift: null, card: null, paper: null, ribbon: null, labels: [] }; }
    if (job === 'cashier') { const on = CASH_SKUS.filter(x => g.prices[x[0]] && g.prices[x[0]].on !== false); const type = pickW78(g.types[d] || { normal: 1 }); const total = inRange(df.total);
      const kinds = Math.min(on.length, Math.max(1, Math.min(total, 1 + rnd(3)))); const cnt = spread(pickN(on.map(x => x[0]), kinds), Math.max(kinds, total));
      const items = Object.keys(cnt).map(k => ({ sku: k, q: cnt[k], price: Math.round(g.prices[k].sen) })); const sub = items.reduce((a, x) => a + x.q * x.price, 0);
      let disc = 0, discInfo = null; if (type === 'discount') { const dd = g.discounts[rnd(g.discounts.length)]; disc = dd.pct ? Math.round(sub * dd.pct / 500) * 5 : Math.min(dd.off, sub - 50); discInfo = dd; }
      const net = sub - disc; const due = g.round5 ? round5(net) : net; const adj = due - net;
      const bigger = [100, 500, 1000, 2000, 5000, 10000].map(x => x); const note = n => bigger.find(b => b >= n) || Math.ceil(n / 10000) * 10000;
      let pay = [], topup = [];
      if (type === 'exact') pay = breakDown(due);
      else if (type === 'small') pay = breakDown(Math.ceil((due + 1) / 50) * 50 + (rng() < 0.5 ? 0 : 100), true);
      else if (type === 'big') pay = due > 5000 ? breakDown(Math.ceil(due / 10000) * 10000) : [rng() < 0.5 && due <= 5000 ? 5000 : 10000];
      else if (type === 'short') { let have = due >= 1000 ? Math.floor(due / 1000) * 1000 : Math.floor(due / 100) * 100; if (have >= due) have -= due >= 1000 ? 500 : 50; if (have <= 0) have = 5; pay = breakDown(have); topup = [note(due - have)]; }
      else { const nn = note(due); pay = nn > 10000 ? breakDown(nn) : d === 0 || rng() < 0.5 ? [nn] : breakDown(nn, true); }
      const paid = pay.reduce((a, b) => a + b, 0), paid2 = paid + topup.reduce((a, b) => a + b, 0);
      return { no: 'C' + String(1 + rnd(899)).padStart(3, '0'), cust: rnd(5), type, items, sub, disc, discInfo, adj, due, pay, paid, topup, paid2 }; }
    return null; }
  function checkBuild78(job, o, b) {
    if (job === 'packing') { const g = workCfg().games.packing; const B = g.boxes[(b.box || {}).size]; const list = Array.isArray(b.items) ? b.items : []; const ids = new Set(); let dup = false; list.forEach(x => { if (!x || ids.has(x.inst)) dup = true; ids.add(x && x.inst); });
      const cnt = {}; list.filter(x => !x.gift).forEach(x => { cnt[x.id] = (cnt[x.id] || 0) + 1; }); const gifts = list.filter(x => x.gift); const want = Object.keys(o.items);
      const rects = list.map(x => fp(g, x)); const inside = !!B && rects.every(r => r.x - r.w / 2 >= -0.5 && r.x + r.w / 2 <= B.w + 0.5 && r.y - r.h / 2 >= -0.5 && r.y + r.h / 2 <= B.h + 0.5);
      let clash = false; for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) if (overlap(rects[i], rects[j]) > OVERLAP_MAX * Math.min(rects[i].w * rects[i].h, rects[j].w * rects[j].h)) clash = true;
      const labels = Array.isArray(b.labels) ? b.labels.slice().sort() : []; const wantL = (o.labels || []).slice().sort();
      const c = [!dup && Object.keys(cnt).length === want.length && want.every(k => cnt[k] === o.items[k]), o.gift ? gifts.length === 1 && gifts[0].id === o.gift : gifts.length === 0, !!B && (!o.size || b.box.size === o.size) && b.box.color === o.color,
        list.length > 0 && inside && !clash, list.filter(x => !x.gift && g.items[x.id] && g.items[x.id].fragile).every(x => ['bubble', 'honey'].includes(x.prot)), o.filler ? b.filler === o.filler : true,
        o.card ? b.card === o.card : !b.card, o.paper ? b.paper === o.paper : true, o.ribbon ? b.ribbon === o.ribbon : true, labels.length === wantL.length && labels.every((x, i) => x === wantL[i]), !!b.sealed, o.paper ? !!b.wrapped : true];
      return { ok: c.every(Boolean), score: c.filter(Boolean).length, of: c.length }; }
    if (job === 'cashier') { const want = []; o.items.forEach((x, i) => { for (let k = 0; k < x.q; k++) want.push('c' + i + '_' + k); }); const sc = Array.isArray(b.scanned) ? b.scanned : []; const seen = new Set(sc);
      const ch = b.change && typeof b.change === 'object' ? b.change : {}; let bad = false, sum = 0; Object.keys(ch).forEach(k => { const d = +k, n = +ch[k]; if (!CASH_DENOMS.includes(d) || !Number.isInteger(n) || n < 0) bad = true; else sum += d * n; });
      const paid = o.type === 'short' ? o.paid2 : o.paid; const c = [sc.length === want.length && seen.size === want.length && want.every(x => seen.has(x)), o.type === 'short' ? !!b.short : !b.short, !bad && sum === paid - o.due];
      return { ok: c.every(Boolean), score: c.filter(Boolean).length, of: c.length }; }
    return { ok: false, score: 0, of: 1 }; }
  // 2026-12-02 用户：亲自工作的工资太低 → 八个职业的每单基本工资、连击奖励、满分奖励全部 ×2（挂机、经验不变；后台可再调）
  function migrateWorkPay2() { const c = S.workCfg; if (!c || c.pay2) return false; c.pay2 = { at: now(), x: 2 }; Object.keys(c.games || {}).forEach(k => (c.games[k].diff || []).forEach(d => { ['base', 'streak', 'perfect'].forEach(f => { if (typeof d[f] === 'number') d[f] = Math.round(d[f] * 2); }); })); return true; }
  // 2026-12-05 用户：挂机每日工资上限调到最高 RM300（只改一次，之后后台可再调）
  function migrateIdleCap300() { const c = S.workCfg; if (!c || c.cap300) return false; c.cap300 = now(); c.idle.dailyCapCents = 30000; return true; }
  function migrateWork78() { const c = S.workCfg; if (!c) return false; let ch = false; Object.keys(G78).forEach(k => { if (!c.games[k]) { c.games[k] = G78[k](); ch = true; } if (c.jobs[k] && !c.jobs[k].play) { c.jobs[k].play = true; ch = true; } }); return ch; }
  function workCfgDefault() {
    return { v: 1, open: false,
      jobs: Object.fromEntries(WORK_JOBS.map(([k]) => [k, { enabled: true, play: true }])),
      expTable: [0, 100, 200, 350, 500, 700, 950, 1250, 1600, 2000, 2500, 3000, 3600, 4300, 5000, 6000, 7000, 8000, 9000, 10000],
      tiers: [[1, '实习', 'Intern', 1.0], [6, '正式', 'Staff', 1.2], [11, '资深', 'Senior', 1.5], [16, '金牌', 'Gold', 1.8], [20, '大师', 'Master', 2.0]],
      rewards: { 5: 1000, 10: 2500, 15: 5000, 20: 10000 },
      expIdleHour: 10, expOrder: [5, 7.5, 10],
      idle: { hourCents: 500, dailyCapCents: 30000, hours: [1, 3, 6, 12], slots: 2 },
      games: {
        boba: { diff: [{ n: 5, sec: 60, base: 50, streak: 20, perfect: 100 }, { n: 8, sec: 45, base: 75, streak: 30, perfect: 200 }, { n: 10, sec: 30, base: 100, streak: 50, perfect: 300 }], minSec: 5, efficiency: null },
        farm: farmDefault(), delivery: deliveryDefault(), florist: floristDefault(), store: storeDefault(), packing: packingDefault(), cashier: cashierDefault(),
        dessert: { diff: [{ n: 3, sec: 90, base: 100, streak: 50, perfect: 100 }, { n: 5, sec: 75, base: 150, streak: 75, perfect: 200 }, { n: 8, sec: 60, base: 200, streak: 100, perfect: 300 }], minSec: 15, efficiency: null }
      },
      graceSec: 5 };
  }
  function workCfg() { if (!S.workCfg) { S.workCfg = workCfgDefault(); migrateWorkPay2(); migrateIdleCap300(); } return S.workCfg; }
  function workOpenFor(u) { const c = workCfg(); return c.open || isSuper(u); }
  const jobOn = (u, k) => { const j = workCfg().jobs[k]; return !!j && (j.enabled || isSuper(u)); }; // Super Admin 测试：职业关闭也能玩
  function needWork(u) { if (!S.users[u]) fail('NOT_FOUND'); if (!workOpenFor(u)) fail('WORK_CLOSED'); }
  function workOf(u) { S.work = S.work || {}; return S.work[u] = S.work[u] || { exp: {}, rewards: {}, idle: [], sess: {}, cap: {}, stats: { total: 0, job: {}, day: {} } }; }
  function jobLevel(exp) { const t = workCfg().expTable; let lv = 1; for (let i = 0; i < t.length; i++) if (exp >= t[i]) lv = i + 1; return Math.min(lv, t.length); }
  function jobTier(lv) { const ts = workCfg().tiers; let t = ts[0]; ts.forEach(x => { if (lv >= x[0]) t = x; }); return { zh: t[1], en: t[2], mult: t[3] }; }
  function jobInfo(u, job) { const w = (S.work || {})[u]; const exp = (w && w.exp[job]) || 0; const lv = jobLevel(exp); const t = workCfg().expTable; const tier = jobTier(lv);
    return { exp, lv, max: lv >= t.length, cur: t[lv - 1] || 0, next: t[lv] == null ? null : t[lv], tier, mult: tier.mult, idleHourCents: Math.round(workCfg().idle.hourCents * tier.mult) }; }
  function addWorkExp(u, job, x, rec) { // 加经验；跨过的奖励等级全部补发（每个节点终身一次）
    const w = workOf(u); const before = jobLevel(w.exp[job] || 0); w.exp[job] = Math.round(((w.exp[job] || 0) + x) * 100) / 100; const after = jobLevel(w.exp[job]);
    const got = (w.rewards[job] = w.rewards[job] || []); const rw = workCfg().rewards; let paid = 0;
    Object.keys(rw).map(Number).sort((a, b) => a - b).forEach(lv => { if (after >= lv && !got.includes(lv) && rw[lv] > 0) { got.push(lv); paid += rw[lv]; postEntry(S.users[u], 'rm', rw[lv], 'work_reward', { job, lv, rec: rec || null }); } });
    if (after > before) pushNotif(u, { type: 'system', kind: 'work', text: { zh: `${WORK_JOBS.find(j => j[0] === job)[1]} 升到 Lv.${after}！${paid ? `获得升级奖励 RM${(paid / 100).toFixed(2)}` : ''}`, en: `${WORK_JOBS.find(j => j[0] === job)[2]} reached Lv.${after}!${paid ? ` Level reward RM${(paid / 100).toFixed(2)}` : ''}` } });
    return { before, after, rewardCents: paid };
  }
  function workStat(u, job, cents, mode) { const st = workOf(u).stats; const day = mytYmd(now()); st.total += cents; st.job[job] = (st.job[job] || 0) + cents; st.day[day] = (st.day[day] || 0) + cents;
    const keys = Object.keys(st.day).sort(); while (keys.length > 62) delete st.day[keys.shift()]; }
  function workRec(r) { const rec = Object.assign({ id: 'WK' + mytYmd(now()).replace(/-/g, '') + String((S.meta.workSeq = (S.meta.workSeq || 0) + 1)).padStart(6, '0'), at: now() }, r); (S.workRecs = S.workRecs || []).push(rec); return rec; }
  // ---------- 订单（服务器产生） ----------
  const BOBA_N = { tea: ['红茶', '绿茶', '乌龙茶', '黑茶'], teaEn: ['Black tea', 'Green tea', 'Oolong', 'Dark tea'], milk: ['鲜牛奶', '燕麦奶', '草莓奶', '巧克力奶'], milkEn: ['Fresh milk', 'Oat milk', 'Strawberry milk', 'Chocolate milk'], sugar: ['黑糖', '蜂蜜', '草莓糖浆'], sugarEn: ['Brown sugar', 'Honey', 'Strawberry syrup'], top: ['珍珠', '椰果', '芒果布丁', '红豆'], topEn: ['Pearls', 'Coconut jelly', 'Mango pudding', 'Red bean'] };
  const rnd = n => Math.floor(rng() * n);
  function makeOrder(job, d) {
    if (NEW_GAMES[job]) return makeOrder456(job, d); if (G78[job]) return makeOrder78(job, d);
    if (job === 'farm') { const g = workCfg().games.farm, df = g.diff[d]; const crops = FARM_CROPS.map(x => x[0]).filter(k => g.crops[k] && g.crops[k].on !== false);
      const kinds = Math.min(crops.length, df.kinds[0] + rnd(df.kinds[1] - df.kinds[0] + 1)); let total = Math.max(kinds, df.total[0] + rnd(df.total[1] - df.total[0] + 1));
      const pool = crops.slice(); const pick = []; for (let i = 0; i < kinds; i++) pick.push(pool.splice(rnd(pool.length), 1)[0]);
      const items = {}; pick.forEach(k => { items[k] = 1; }); total -= kinds; while (total-- > 0) { const k = pick[rnd(pick.length)]; items[k]++; }
      return { no: 'F' + String(1 + rnd(899)).padStart(3, '0'), items }; }
    if (job === 'boba') { const cap = rnd(2) ? 700 : 500; return { cap, tea: rnd(d + 2), milk: rnd(d + 2), sugar: rnd(d + 1), s: 1 + rnd(3), ice: rnd(3), top: rnd(d + 2), q: 1 + rnd(d + 1), tv: cap === 500 ? 250 : 350, mv: cap === 500 ? 150 : 200 }; }
    const f = ['strawberry', 'blueberry', 'raspberry'][rnd(3)];
    return { f, flour: 100 + 25 * rnd(d + 2), sugar: 30 + 10 * rnd(2), butter: 20, egg: 2, milk: 50 + 25 * rnd(d + 1), temp: 170 + (d ? 10 * (rnd(3) - 1) : 0), secs: 5 + d * 2, fruit: 4 + d, pipe: 300 + d * 150, coat: 90 };
  }
  function checkBuild(job, o, b) { // 核对交付：全部符合才算正确
    b = b || {};
    if (NEW_GAMES[job]) return checkBuild456(job, o, b); if (G78[job]) return checkBuild78(job, o, b);
    if (job === 'farm') { const p = b.packed || {}; const keys = Object.keys(p).filter(k => +p[k] > 0); const want = Object.keys(o.items);
      const c = [keys.length === want.length && want.every(k => keys.includes(k)), want.every(k => +p[k] === o.items[k]), !!b.boxed]; return { ok: c.every(Boolean), score: c.filter(Boolean).length, of: c.length }; } const sum = a => (Array.isArray(a) ? a : []).reduce((x, y) => x + (+y || 0), 0); const ex = (arr, i, v) => Array.isArray(arr) && (+arr[i] || 0) === v && sum(arr) === v;
    if (job === 'boba') { const c = [b.cap === o.cap, ex(b.tea, o.tea, o.tv), ex(b.milk, o.milk, o.mv), ex(b.sugar, o.sugar, o.s), +b.ice === o.ice, ex(b.top, o.top, o.q), !!b.mixed, !!b.sealed, !!b.straw]; return { ok: c.every(Boolean), score: c.filter(Boolean).length, of: c.length }; }
    const a = b.a || {}; const fr = b.fruits || {}; const fk = Object.keys(fr).filter(k => fr[k] > 0);
    const c = [['flour', 'sugar', 'butter', 'egg', 'milk'].every(k => +a[k] === o[k]), +b.mix >= 100, !!b.baked && +b.temp === o.temp && +b.secs === o.secs, +b.coat >= o.coat, +b.pipe >= o.pipe, fk.length === 1 && fk[0] === o.f && +fr[o.f] === o.fruit, !!b.packed];
    return { ok: c.every(Boolean), score: c.filter(Boolean).length, of: c.length };
  }
  // ---------- 亲自工作 ----------
  function workStart(u, job, d, reqId) {
    return tx(() => once(reqId, () => { needWork(u); const c = workCfg(); const g = c.games[job]; if (!g || !jobOn(u, job) || !c.jobs[job].play) fail('WORK_JOB_CLOSED');
      d = +d; if (![0, 1, 2].includes(d)) fail('BAD_DIFF'); const w = workOf(u); if (w.sess[job]) fail('WORK_HAS_SAVE');
      const df = g.diff[d]; const s = w.sess[job] = { id: uid('WS'), job, d, n: df.n, startAt: now(), orders: [makeOrder(job, d)], idx: 0, orderAt: now(), paused: null, results: [], streak: 0, base: 0, bonus: 0, exp: 0, snap: null };
      return { ok: true, sess: s.id, order: s.orders[0], sec: df.sec };
    }));
  }
  function liveSess(u, job, sid) { const w = workOf(u); const s = w.sess[job]; if (!s || s.id !== sid) fail('WORK_NO_SESSION'); return s; }
  function workSubmit(u, job, sid, build, reqId) {
    return tx(() => once(reqId, () => { needWork(u); const s = liveSess(u, job, sid); if (s.paused) fail('WORK_PAUSED'); const c = workCfg(), g = c.games[job], df = g.diff[s.d];
      const used = (now() - s.orderAt) / 1000; const o = s.orders[s.idx]; if (!o || s.idx >= s.n) fail('WORK_ROUND_DONE'); /* 这一轮已经做完（例如倒数结束和交付同时送出）：当成规则错误，不要让服务器出错重读资料 */ const timeout = build === 'timeout' || used > df.sec + c.graceSec;
      const chk = timeout ? { ok: false, score: 0, of: 0 } : checkBuild(job, o, build); let ok = chk.ok;
      const flaw = ok && !timeout && ((+(build || {}).wrong > 0) || (g.hintBreaksPerfect && !!(build || {}).hint)); const fast = !timeout && ok && used < g.minSec; if (fast) { ok = false; (S.workFlags = S.workFlags || []).push({ uid: u, job, sid, at: now(), sec: Math.round(used * 10) / 10, kind: 'too_fast' }); if (S.workFlags.length > 500) S.workFlags.shift(); }
      s.results.push(ok); if (ok && flaw) { s.flaw = (s.flaw || 0) + 1; s.streak = 0; s.base += df.base; s.exp += c.expOrder[s.d]; } else if (ok) { s.streak++; s.base += df.base; s.exp += c.expOrder[s.d]; if (s.streak % 3 === 0) s.bonus += df.streak; } else s.streak = 0;
      s.idx++; const done = s.idx >= s.n; if (!done) { s.orders.push(makeOrder(job, s.d)); s.orderAt = now(); }
      return { ok: true, correct: ok, flaw, timeout, fast, score: chk.score, of: chk.of, done, idx: s.idx, order: done ? null : s.orders[s.idx], base: s.base, bonus: s.bonus, exp: s.exp, streak: s.streak };
    }));
  }
  function workSettle(u, job, sid, reqId) { // 整轮完成或提前结算：一次发放（提前结算不发满分奖励）
    return tx(() => once(reqId, () => { needWork(u); const s = liveSess(u, job, sid); const c = workCfg(), df = c.games[job].diff[s.d]; const w = workOf(u);
      const correct = s.results.filter(Boolean).length, done = s.results.length; const full = done >= s.n; const perfect = full && correct === s.n && !s.flaw ? df.perfect : 0;
      const info = jobInfo(u, job); const gross = s.base + s.bonus + perfect; const cents = Math.round(gross * info.mult);
      const rec = workRec({ uid: u, job, mode: 'play', d: s.d, start: s.startAt, end: now(), orders: done, correct, wrong: done - correct, baseCents: s.base, bonusCents: s.bonus, perfectCents: perfect, mult: info.mult, cents, exp: s.exp, early: !full, status: 'paid', paidAt: now() });
      if (cents) postEntry(S.users[u], 'rm', cents, 'work', { job, mode: 'play', rec: rec.id }); workStat(u, job, cents);
      const lvr = addWorkExp(u, job, s.exp, rec.id); rec.lvBefore = lvr.before; rec.lvAfter = lvr.after; rec.rewardCents = lvr.rewardCents; delete w.sess[job];
      return { ok: true, rec: rec.id, cents, correct, done, perfect, base: s.base, bonus: s.bonus, mult: info.mult, exp: s.exp, lv: lvr.after, lvUp: lvr.after > lvr.before, rewardCents: lvr.rewardCents };
    }));
  }
  function workSave(u, job, sid, snap, reqId) { // 保存并退出：暂停计时；不发工资
    return tx(() => once(reqId, () => { needWork(u); const s = liveSess(u, job, sid); const raw = JSON.stringify(snap == null ? null : snap); if (raw.length > 20000) fail('TOO_LARGE');
      if (!s.paused) s.paused = now(); s.snap = snap == null ? null : JSON.parse(raw); return { ok: true }; })); }
  function workResume(u, job, sid, reqId) {
    return tx(() => once(reqId, () => { needWork(u); const s = liveSess(u, job, sid); if (s.paused) { s.orderAt += now() - s.paused; s.paused = null; }
      return { ok: true, order: s.orders[s.idx], idx: s.idx, sec: workCfg().games[job].diff[s.d].sec, left: Math.max(0, workCfg().games[job].diff[s.d].sec - (now() - s.orderAt) / 1000), snap: s.snap }; })); }
  // ---------- 挂机 ----------
  function idleStart(u, job, hours, reqId) {
    return tx(() => once(reqId, () => { needWork(u); const c = workCfg(); if (!jobOn(u, job)) fail('WORK_JOB_CLOSED'); hours = +hours; if (!c.idle.hours.includes(hours)) fail('BAD_HOURS');
      const w = workOf(u); const run = w.idle.filter(x => !x.stopAt && now() < x.end); if (run.some(x => x.job === job)) fail('IDLE_SAME_JOB'); if (run.length >= c.idle.slots) fail('IDLE_FULL');
      const info = jobInfo(u, job); const it = { id: uid('IW'), job, h: hours, start: now(), end: now() + hours * 3600000, stopAt: null, mult: info.mult, rateCents: Math.round(c.idle.hourCents * info.mult), claimed: false };
      w.idle.push(it); return { ok: true, id: it.id, end: it.end }; })); }
  function idleStop(u, id, reqId) {
    return tx(() => once(reqId, () => { needWork(u); const it = workOf(u).idle.find(x => x.id === id); if (!it) fail('NOT_FOUND'); if (it.stopAt || now() >= it.end) return { ok: true }; it.stopAt = now(); return { ok: true }; })); }
  function idleSplit(it) { // 按马来西亚日期切开实际工作时间 → { day: 毫秒 }
    const end = Math.min(it.end, it.stopAt || it.end); const out = {}; let t = it.start;
    while (t < end) { const dayEnd = (Math.floor((t + MYT) / DAY) + 1) * DAY - MYT; const e = Math.min(end, dayEnd); const k = mytYmd(t); out[k] = (out[k] || 0) + (e - t); t = e; }
    return out; }
  function idleClaimOne(u, it) { const c = workCfg(); const w = workOf(u); let cents = 0, ms = 0; const days = {};
    const split = idleSplit(it); Object.keys(split).sort().forEach(day => { const raw = Math.floor(split[day] / 3600000 * it.rateCents); const used = w.cap[day] || 0; const give = Math.max(0, Math.min(raw, c.idle.dailyCapCents - used)); w.cap[day] = used + give; days[day] = { raw, paid: give }; cents += give; ms += split[day]; });
    const capKeys = Object.keys(w.cap).sort(); while (capKeys.length > 40) delete w.cap[capKeys.shift()];
    const exp = Math.round(ms / 3600000 * c.expIdleHour * 100) / 100;
    const rec = workRec({ uid: u, job: it.job, mode: 'idle', start: it.start, end: Math.min(it.end, it.stopAt || it.end), ms, h: it.h, early: !!it.stopAt, mult: it.mult, rateCents: it.rateCents, cents, exp, days, status: 'paid', paidAt: now() });
    if (cents) postEntry(S.users[u], 'rm', cents, 'work', { job: it.job, mode: 'idle', rec: rec.id }); workStat(u, it.job, cents);
    const lvr = addWorkExp(u, it.job, exp, rec.id); rec.lvAfter = lvr.after; rec.rewardCents = lvr.rewardCents; it.claimed = true; it.claimAt = now(); it.rec = rec.id; it.cents = cents; it.exp = exp;
    return { id: it.id, cents, exp, capped: Object.values(days).some(x => x.paid < x.raw), rewardCents: lvr.rewardCents }; }
  function idleClaim(u, id, reqId) { // id = 'all' 一键领取全部已完成
    return tx(() => once(reqId, () => { needWork(u); const w = workOf(u); const done = x => !x.claimed && (x.stopAt || now() >= x.end);
      const list = id === 'all' ? w.idle.filter(done) : w.idle.filter(x => x.id === id && done(x)); if (!list.length) fail('IDLE_NOTHING');
      const res = list.map(it => idleClaimOne(u, it)); w.idle = w.idle.filter(x => !x.claimed || now() - x.claimAt < 7 * DAY); // 已领取的保留一星期显示，记录永久在工作记录
      return { ok: true, items: res, cents: res.reduce((a, r) => a + r.cents, 0), exp: res.reduce((a, r) => a + r.exp, 0) }; })); }
  function idleView(u) { const w = (S.work || {})[u]; if (!w) return []; const c = workCfg(); const t = now();
    return w.idle.filter(x => !x.claimed).map(it => { const end = Math.min(it.end, it.stopAt || it.end); const worked = Math.max(0, Math.min(t, end) - it.start);
      return Object.assign({}, it, { worked, left: Math.max(0, end - t), done: !!it.stopAt || t >= it.end, estCents: Math.floor(worked / 3600000 * it.rateCents), estExp: Math.round(worked / 3600000 * c.expIdleHour * 100) / 100 }); }); }
  function idleCapLeft(u) { const w = (S.work || {})[u]; const c = workCfg(); const day = mytYmd(now()); const used = (w && w.cap[day]) || 0;
    const pend = idleView(u).reduce((a, it) => { const sp = idleSplit(Object.assign({}, it, { end: Math.min(it.end, now()), stopAt: it.stopAt })); return a + Math.floor((sp[day] || 0) / 3600000 * it.rateCents); }, 0);
    return { cap: c.idle.dailyCapCents, used, pending: pend, left: Math.max(0, c.idle.dailyCapCents - used - pend) }; }
  // ---------- Super Admin：开关与经济配置 ----------
  function adminWorkCfg(actor, patch, reqId) {
    return tx(() => once(reqId, () => { superOnly(actor); const c = workCfg(); const before = JSON.parse(JSON.stringify(c)); const p = patch || {};
      const num = (v, lo, hi) => { v = +v; if (!Number.isFinite(v) || v < lo || v > hi) fail('BAD_CONFIG'); return v; };
      if ('open' in p) c.open = !!p.open;
      if (p.jobs) Object.keys(p.jobs).forEach(k => { if (!c.jobs[k]) fail('BAD_CONFIG'); if ('enabled' in p.jobs[k]) c.jobs[k].enabled = !!p.jobs[k].enabled; });
      if (p.expTable) { const t = p.expTable.map(x => num(x, 0, 1e7)); if (t[0] !== 0 || t.some((x, i) => i && x <= t[i - 1])) fail('BAD_CONFIG'); c.expTable = t; }
      if (p.tiers) c.tiers = p.tiers.map(x => [num(x[0], 1, 99), String(x[1]).slice(0, 8), String(x[2]).slice(0, 16), num(x[3], 0, 10)]);
      if (p.rewards) { const r = {}; Object.keys(p.rewards).forEach(k => { r[num(k, 1, 99)] = Math.round(num(p.rewards[k], 0, 1e7)); }); c.rewards = r; }
      if ('expIdleHour' in p) c.expIdleHour = num(p.expIdleHour, 0, 1000); if (p.expOrder) c.expOrder = p.expOrder.map(x => num(x, 0, 1000));
      if (p.idle) { const i = p.idle; if ('hourCents' in i) c.idle.hourCents = Math.round(num(i.hourCents, 0, 1e6)); if ('dailyCapCents' in i) c.idle.dailyCapCents = Math.round(num(i.dailyCapCents, 0, 1e7)); if (i.hours) c.idle.hours = i.hours.map(x => num(x, 1, 48)); if ('slots' in i) c.idle.slots = Math.round(num(i.slots, 1, 8)); }
      if (p.games) Object.keys(p.games).forEach(k => { const g = c.games[k]; if (!g) fail('BAD_CONFIG'); const q = p.games[k]; if ('minSec' in q) g.minSec = num(q.minSec, 0, 600);
        if (q.diff) g.diff = q.diff.map((x, i) => { const o = { n: Math.round(num(x.n, 1, 50)), sec: Math.round(num(x.sec, 5, 900)), base: Math.round(num(x.base, 0, 1e6)), streak: Math.round(num(x.streak, 0, 1e6)), perfect: Math.round(num(x.perfect, 0, 1e6)) };
          if (NEW_GAMES[k] || G78[k]) { const old = g.diff[i] || {}; Object.keys(old).forEach(f => { if (f in o) return; const v = f in x ? x[f] : old[f]; o[f] = Array.isArray(v) ? [Math.round(num(v[0], 0, 99)), Math.round(num(v[1], 0, 99))] : num(v, 0, 999); }); }
          if (k === 'farm') { const old = (g.diff[i] || {}); const rng2 = (v, lo, hi) => { v = v || old[v === x.kinds ? 'kinds' : 'total']; return [Math.round(num(v[0], lo, hi)), Math.round(num(v[1], lo, hi))]; }; o.kinds = rng2(x.kinds || old.kinds, 1, 7); o.total = rng2(x.total || old.total, 1, 40); if (o.kinds[0] > o.kinds[1] || o.total[0] > o.total[1]) fail('BAD_CONFIG'); o.pest = num(x.pest == null ? old.pest : x.pest, 0, 1); o.weed = num(x.weed == null ? old.weed : x.weed, 0, 1); }
          return o; });
        if (NEW_GAMES[k]) { ['beltSec', 'spawnSec', 'pendingCap'].forEach(f => { if (f in q) g[f] = num(q[f], 0.5, 60); }); Object.keys(q).filter(f => /On$/.test(f) && g[f]).forEach(f => Object.keys(q[f]).forEach(id => { if (!g[f][id]) fail('BAD_CONFIG'); g[f][id].on = q[f][id].on !== false; })); }
        if (k === 'packing') { if (q.items) Object.keys(q.items).forEach(id => { const it = g.items[id], v = q.items[id]; if (!it) fail('BAD_CONFIG'); if ('w' in v) it.w = Math.round(num(v.w, 8, 120)); if ('h' in v) it.h = Math.round(num(v.h, 8, 120)); if ('fragile' in v) it.fragile = !!v.fragile; if ('on' in v) it.on = v.on !== false; });
          if (q.boxes) Object.keys(q.boxes).forEach(id => { const bx = g.boxes[id], v = q.boxes[id]; if (!bx) fail('BAD_CONFIG'); if ('w' in v) bx.w = Math.round(num(v.w, 40, 400)); if ('h' in v) bx.h = Math.round(num(v.h, 30, 300)); }); if (PACK_ITEMS.some(x => g.items[x[0]].on !== false && !packFits(g, 'l', [x[0]]))) fail('BAD_CONFIG'); }
        if (k === 'cashier') { if ('round5' in q) g.round5 = !!q.round5; if ('hintBreaksPerfect' in q) g.hintBreaksPerfect = !!q.hintBreaksPerfect;
          if (q.prices) Object.keys(q.prices).forEach(id => { const pr = g.prices[id], v = q.prices[id]; if (!pr) fail('BAD_CONFIG'); if ('sen' in v) { const x = Math.round(num(v.sen, 5, 100000)); if (x % 5) fail('BAD_CONFIG'); pr.sen = x; } if ('on' in v) pr.on = v.on !== false; });
          if (q.types) g.types = q.types.map(t => Object.fromEntries(CASH_TYPES.map(([tk]) => [tk, num(t[tk] || 0, 0, 1)])));
          if (q.discounts) g.discounts = q.discounts.map(x => x.pct ? { pct: Math.round(num(x.pct, 1, 90)) } : { off: Math.round(num(x.off, 5, 100000) / 5) * 5 }); }
        if (k === 'farm') { if ('fert' in q) g.fert = num(q.fert, 0, 0.9); if ('plots' in q) g.plots = Math.round(num(q.plots, 4, 16)); if (q.crops) Object.keys(q.crops).forEach(ck => { if (!g.crops[ck]) fail('BAD_CONFIG'); const cc = q.crops[ck]; if ('grow' in cc) g.crops[ck].grow = num(cc.grow, 2, 600); if ('yield' in cc) g.crops[ck].yield = Math.round(num(cc.yield, 1, 10)); if ('on' in cc) g.crops[ck].on = !!cc.on; });
          if (q.weather) { const w = q.weather; ['sun', 'cloud', 'rain', 'cloudSlow'].forEach(kk => { if (kk in w) g.weather[kk] = num(w[kk], 0, 1); }); if ('everySec' in w) g.weather.everySec = Math.round(num(w.everySec, 5, 600)); } } });
      if ('graceSec' in p) c.graceSec = num(p.graceSec, 0, 60);
      (S.workCfgLog = S.workCfgLog || []).unshift({ at: now(), admin: actor, before, after: JSON.parse(JSON.stringify(c)) }); if (S.workCfgLog.length > 200) S.workCfgLog.length = 200;
      alog(actor, 'work', 'config', '', 'ok', { keys: Object.keys(p) }); return { ok: true }; })); }
  function workView(u) { return { open: workOpenFor(u), cfg: workCfg(), jobs: WORK_JOBS.map(([k, zh, en]) => Object.assign({ k, zh, en }, jobInfo(u, k), { play: workCfg().jobs[k].play, enabled: jobOn(u, k), hidden: !workCfg().jobs[k].enabled, sess: ((S.work || {})[u] || { sess: {} }).sess[k] || null })), idle: idleView(u), cap: idleCapLeft(u), stats: ((S.work || {})[u] || { stats: null }).stats }; }


  /* ===================== 克拉银行（只收克拉金 RM；金额全部整数 sen；利率用「百万分之几 / 天」整数保存） =====================
     · 利息每天马来西亚时间 00:00 结算前一天：当日利息 = 计息余额 × 每日利率；不足 1 sen 的尾数留着（frac，单位 1/1,000,000 sen），累积满 1 sen 才入账
     · 计息余额（basis）：'min' = 当天最低余额，但当天新存入的钱当天就算（存入会同时加进最低余额；当天取出会降低计息余额），后台可改成 'close'（结算当下余额）
     · 定期：开户当天就开始计息（当天算第 1 天），整整 N 天；（12/3 之前开的旧定期 v<2 照旧：隔天开始）第 N 天结算完自动转入活期；提前取出按「活期利率」重算全部已计息天数，退回钱包
     · 由服务器每天第一次请求时补结算（离线 / 重启不会漏）；每一天只会结算一次（lastDay） */
  const BANK_TERMS = [7, 15, 30, 90]; const MICRO = 1000000;
  function bankCfgDefault() { return { on: true, demandMicro: 2000, fixedMicro: { 7: 3000, 15: 4000, 30: 5000, 90: 6000 }, minDeposit: 1000, maxDeposit: 0, basis: 'min' }; }
  const ymdAdd = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.getUTCFullYear() + '-' + pad2(t.getUTCMonth() + 1) + '-' + pad2(t.getUTCDate()); };
  const ymdStart = ymd => { const [y, m, d] = ymd.split('-').map(Number); return Date.UTC(y, m - 1, d) - 8 * 3600000; }; // 马来西亚时间当天 00:00
  function bankS() { if (!S.bank) S.bank = { cfg: bankCfgDefault(), accts: {}, log: [], runs: [], cfgLog: [], lastDay: mytYmd(now()), totals: { interest: 0, byDay: {}, demand: 0, fixed: 0, vault: 0 } }; return S.bank; }
  function bankAcct(u) { const B = bankS(); return B.accts[u] || (B.accts[u] = { demand: { bal: 0, min: 0, frac: 0, int: 0 }, fixed: [], vaults: [], int: 0 }); }
  const growMicro = (bal, frac, micro) => { const tot = bal * micro + frac; return [Math.floor(tot / MICRO), tot % MICRO]; }; // [入账 sen, 新尾数]
  function bankLog(e) { const B = bankS(); const x = Object.assign({ id: uid('BK'), at: now(), status: 'done' }, e); B.log.push(x); return x; }
  function settleDay(D) { // 结算 D 这一天（D 已经过完）
    const B = bankS(), c = B.cfg; let total = 0, accts = 0, users = 0; const by = { demand: 0, fixed: 0, vault: 0 };
    Object.keys(B.accts).forEach(u => { const A = B.accts[u]; let got = 0;
      const pay = (o, micro, kind, acctId, name) => { const base = kind === 'fixed' ? o.bal : (c.basis === 'close' ? o.bal : Math.min(o.min, o.bal)); if (base <= 0) return 0; const [add, frac] = growMicro(base, o.frac, micro); o.frac = frac; if (!add) return 0;
        const before = o.bal; o.bal += add; o.int += add; A.int += add; accts++; by[kind] += add; bankLog({ uid: u, type: 'interest', acct: acctId, kind, name: name || null, amt: add, base, micro, before, after: o.bal, day: D, at: ymdStart(ymdAdd(D, 1)) }); return add; };
      got += pay(A.demand, c.demandMicro, 'demand', 'demand');
      A.vaults.filter(v => v.status === 'active').forEach(v => { got += pay(v, c.demandMicro, 'vault', v.id, v.name); });
      A.fixed.filter(f => f.status === 'active').forEach(f => { if (f.v2 ? f.openDay <= D : f.openDay < D) { const a = pay(f, f.micro, 'fixed', f.id, f.term + 'd'); f.days.push(a); got += a; }
        if (ymdAdd(D, 1) >= f.endDay) { // 到期：转入活期（这一天的利息已经算在定期里，活期从明天才开始算，不会重复）
          const amt = f.bal; f.status = 'matured'; f.closedAt = ymdStart(ymdAdd(D, 1)); const before = A.demand.bal; A.demand.bal += amt;
          bankLog({ uid: u, type: 'fixed_mature', acct: f.id, kind: 'fixed', name: f.term + 'd', amt, from: 'fixed', to: 'demand', principal: f.principal, interest: f.int, before, after: A.demand.bal, day: D, at: f.closedAt });
          if (S.users[u]) pushNotif(u, { type: 'system', kind: 'bank', text: { zh: `你的 ${f.term} 天定期存款已到期，RM${(amt / 100).toFixed(2)} 已自动转入活期账户。`, en: `Your ${f.term}-day fixed deposit matured; RM${(amt / 100).toFixed(2)} moved to your demand account.` } }); } });
      A.demand.min = A.demand.bal; A.vaults.forEach(v => { v.min = v.bal; }); if (got) { users++; total += got; } });
    B.totals.interest += total; B.totals.byDay[D] = total; B.totals.demand += by.demand; B.totals.fixed += by.fixed; B.totals.vault += by.vault;
    B.runs.push({ day: D, at: now(), users, accts, interest: total, by, ok: true }); if (B.runs.length > 400) B.runs.shift();
    const keys = Object.keys(B.totals.byDay).sort(); if (keys.length > 400) keys.slice(0, keys.length - 400).forEach(k => { delete B.totals.byDay[k]; }); }
  function bankCatchUp() { const B = bankS(); const today = mytYmd(now()); let n = 0; while (B.lastDay < today && n < 400) { settleDay(B.lastDay); B.lastDay = ymdAdd(B.lastDay, 1); n++; } return n; }
  function bankDue() { return !!S.bank && S.bank.lastDay < mytYmd(now()); }
  function bankSettle() { return tx(() => ({ ok: true, days: bankCatchUp() })); } // 服务器每天自动执行（不开放给玩家）
  const needBank = u => { if (!S.users[u]) fail('NOT_FOUND'); if (!bankS().cfg.on) fail('BANK_CLOSED'); bankCatchUp(); return bankAcct(u); };
  const amtOk = a => { a = Math.round(+a); if (!Number.isInteger(a) || a <= 0) fail('BAD_AMOUNT'); return a; };
  const depOk = a => { const c = bankS().cfg; a = amtOk(a); if (a < c.minDeposit) fail('BANK_MIN', { min: c.minDeposit }); if (c.maxDeposit > 0 && a > c.maxDeposit) fail('BANK_MAX', { max: c.maxDeposit }); return a; };
  const walletOut = (u, a, meta) => { if ((S.users[u].rmCents || 0) < a) fail('INSUFFICIENT_RM'); postEntry(S.users[u], 'rm', -a, 'bank', meta); };
  const walletIn = (u, a, meta) => { postEntry(S.users[u], 'rm', a, 'bank', meta); };
  function bankDeposit(u, amt, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const a = depOk(amt); walletOut(u, a, { op: 'deposit', acct: 'demand' }); const before = A.demand.bal; A.demand.bal += a; A.demand.min += a; // 当天存入当天计息
    bankLog({ uid: u, type: 'deposit', acct: 'demand', kind: 'demand', amt: a, from: 'wallet', to: 'demand', before, after: A.demand.bal }); return { ok: true, bal: A.demand.bal }; })); }
  function bankWithdraw(u, amt, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const a = amtOk(amt); if (a > A.demand.bal) fail('BANK_LOW'); const before = A.demand.bal; A.demand.bal -= a; A.demand.min = Math.min(A.demand.min, A.demand.bal);
    walletIn(u, a, { op: 'withdraw', acct: 'demand' }); bankLog({ uid: u, type: 'withdraw', acct: 'demand', kind: 'demand', amt: a, from: 'demand', to: 'wallet', before, after: A.demand.bal }); return { ok: true, bal: A.demand.bal }; })); }
  function bankFixedOpen(u, term, amt, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const c = bankS().cfg; term = +term; if (!BANK_TERMS.includes(term) || !c.fixedMicro[term]) fail('BAD_TERM');
    const act = A.fixed.filter(f => f.status === 'active'); if (act.some(f => f.term === term)) fail('FIXED_TERM_TAKEN'); if (act.length >= 4) fail('FIXED_FULL');
    const a = depOk(amt); walletOut(u, a, { op: 'fixed_open', term }); const day = mytYmd(now());
    const f = { id: uid('FD'), term, micro: c.fixedMicro[term], principal: a, bal: a, frac: 0, int: 0, openAt: now(), openDay: day, endDay: ymdAdd(day, term), v2: 1, days: [], status: 'active' }; A.fixed.push(f);
    bankLog({ uid: u, type: 'fixed_open', acct: f.id, kind: 'fixed', name: term + 'd', amt: a, from: 'wallet', to: 'fixed', micro: f.micro, before: 0, after: a, endAt: ymdStart(f.endDay) }); return { ok: true, id: f.id, endAt: ymdStart(f.endDay) }; })); }
  function fixedEarlyQuote(f, demandMicro) { // 提前取出：原始本金按活期利率，把已经计息的天数重算一次（同样的尾数规则）
    let bal = f.principal, frac = 0; f.days.forEach(() => { const [add, fr] = growMicro(bal, frac, demandMicro); bal += add; frac = fr; });
    return { principal: f.principal, fixedInt: f.int, demandInt: bal - f.principal, adj: (bal - f.principal) - f.int, payout: bal, days: f.days.length }; }
  function bankFixedEarly(u, fid, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const f = A.fixed.find(x => x.id === fid && x.status === 'active'); if (!f) fail('NOT_FOUND'); const q = fixedEarlyQuote(f, bankS().cfg.demandMicro);
    if (q.adj) bankLog({ uid: u, type: 'fixed_adjust', acct: f.id, kind: 'fixed', name: f.term + 'd', amt: q.adj, before: f.bal, after: f.bal + q.adj, fixedInt: q.fixedInt, demandInt: q.demandInt, micro: bankS().cfg.demandMicro });
    f.status = 'early'; f.closedAt = now(); f.early = q; const before = f.bal + q.adj; f.bal = 0; walletIn(u, q.payout, { op: 'fixed_early', term: f.term });
    bankLog({ uid: u, type: 'fixed_early', acct: f.id, kind: 'fixed', name: f.term + 'd', amt: q.payout, from: 'fixed', to: 'wallet', principal: q.principal, adj: q.adj, before, after: 0 }); return Object.assign({ ok: true }, q); })); }
  function bankVaultOpen(u, name, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); name = String(name || '').trim().slice(0, 16); if (!name) fail('NAME_REQUIRED'); if (A.vaults.filter(v => v.status === 'active').length >= 5) fail('VAULT_FULL');
    const v = { id: uid('SV'), name, bal: 0, min: 0, frac: 0, int: 0, status: 'active', openAt: now() }; A.vaults.push(v); bankLog({ uid: u, type: 'vault_open', acct: v.id, kind: 'vault', name, amt: 0 }); return { ok: true, id: v.id }; })); }
  const vaultOf = (A, vid) => { const v = A.vaults.find(x => x.id === vid && x.status === 'active'); if (!v) fail('NOT_FOUND'); return v; };
  function bankVaultRename(u, vid, name, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const v = vaultOf(A, vid); name = String(name || '').trim().slice(0, 16); if (!name) fail('NAME_REQUIRED'); const old = v.name; v.name = name; bankLog({ uid: u, type: 'vault_rename', acct: v.id, kind: 'vault', name, old, amt: 0 }); return { ok: true }; })); }
  function bankVaultClose(u, vid, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const v = vaultOf(A, vid); if (v.bal > 0) fail('VAULT_NOT_EMPTY'); v.status = 'closed'; v.closedAt = now(); bankLog({ uid: u, type: 'vault_close', acct: v.id, kind: 'vault', name: v.name, amt: 0 }); return { ok: true }; })); }
  function bankVaultIn(u, vid, amt, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const v = vaultOf(A, vid); const a = depOk(amt); walletOut(u, a, { op: 'vault_in', acct: v.id }); const before = v.bal; v.bal += a; v.min += a;
    bankLog({ uid: u, type: 'vault_in', acct: v.id, kind: 'vault', name: v.name, amt: a, from: 'wallet', to: 'vault', before, after: v.bal }); return { ok: true, bal: v.bal }; })); }
  function bankVaultOut(u, vid, amt, reqId) { return tx(() => once(reqId, () => { const A = needBank(u); const v = vaultOf(A, vid); const a = amtOk(amt); if (a > v.bal) fail('BANK_LOW'); const before = v.bal; v.bal -= a; v.min = Math.min(v.min, v.bal);
    walletIn(u, a, { op: 'vault_out', acct: v.id }); bankLog({ uid: u, type: 'vault_out', acct: v.id, kind: 'vault', name: v.name, amt: a, from: 'vault', to: 'wallet', before, after: v.bal }); return { ok: true, bal: v.bal }; })); }
  function bankView(u) { const B = (S.bank || { cfg: bankCfgDefault(), accts: {}, log: [], runs: [], cfgLog: [], lastDay: mytYmd(now()), totals: { interest: 0, byDay: {}, demand: 0, fixed: 0, vault: 0 } }), c = B.cfg; const A = B.accts[u] || { demand: { bal: 0, min: 0, frac: 0, int: 0 }, fixed: [], vaults: [], int: 0 };
    const fx = A.fixed.filter(f => f.status === 'active'), vs = A.vaults.filter(v => v.status === 'active');
    const est = (bal, micro) => Math.floor(bal * micro / MICRO); const fixedTotal = fx.reduce((a, f) => a + f.bal, 0), vaultTotal = vs.reduce((a, v) => a + v.bal, 0);
    return { cfg: c, on: c.on, wallet: (S.users[u] || {}).rmCents || 0, demand: A.demand, fixed: fx, fixedAll: A.fixed, vaults: vs, vaultsAll: A.vaults, total: A.demand.bal + fixedTotal + vaultTotal, fixedTotal, vaultTotal, interest: A.int,
      estDaily: est(A.demand.bal, c.demandMicro) + vs.reduce((a, v) => a + est(v.bal, c.demandMicro), 0) + fx.reduce((a, f) => a + est(f.bal, f.micro), 0), nextFixed: fx.map(f => ymdStart(f.endDay)).sort((a, b) => a - b)[0] || null,
      log: B.log.filter(e => e.uid === u), nextSettle: ymdStart(ymdAdd(mytYmd(now()), 1)) }; }
  function adminBankCfg(actor, patch, reqId) { return tx(() => once(reqId, () => { superOnly(actor); const B = bankS(), c = B.cfg; const before = JSON.parse(JSON.stringify(c)); const p = patch || {};
    const num = (v, lo, hi) => { v = +v; if (!Number.isFinite(v) || v < lo || v > hi) fail('BAD_CONFIG'); return Math.round(v); };
    if ('on' in p) c.on = !!p.on; if ('demandMicro' in p) c.demandMicro = num(p.demandMicro, 0, 100000); if (p.fixedMicro) BANK_TERMS.forEach(t => { if (t in p.fixedMicro) c.fixedMicro[t] = num(p.fixedMicro[t], 0, 100000); });
    if ('minDeposit' in p) c.minDeposit = num(p.minDeposit, 1, 1e9); if ('maxDeposit' in p) c.maxDeposit = num(p.maxDeposit, 0, 1e12); if ('basis' in p) { if (!['min', 'close'].includes(p.basis)) fail('BAD_CONFIG'); c.basis = p.basis; }
    B.cfgLog.unshift({ at: now(), admin: actor, before, after: JSON.parse(JSON.stringify(c)) }); if (B.cfgLog.length > 200) B.cfgLog.length = 200; alog(actor, 'bank', 'config', '', 'ok', { keys: Object.keys(p) }); return { ok: true }; })); }
  function bankAdminStats() { const B = (S.bank || { cfg: bankCfgDefault(), accts: {}, log: [], runs: [], cfgLog: [], lastDay: mytYmd(now()), totals: { interest: 0, byDay: {}, demand: 0, fixed: 0, vault: 0 } }); let demand = 0, fixed = 0, vault = 0, users = 0, fixedN = 0; const dist = [0, 0, 0, 0, 0, 0]; const edges = [0, 10000, 100000, 1000000, 10000000];
    Object.keys(B.accts).forEach(u => { const A = B.accts[u]; const d = A.demand.bal, f = A.fixed.filter(x => x.status === 'active').reduce((a, x) => a + x.bal, 0), v = A.vaults.filter(x => x.status === 'active').reduce((a, x) => a + x.bal, 0); fixedN += A.fixed.filter(x => x.status === 'active').length;
      demand += d; fixed += f; vault += v; const t = d + f + v; if (t > 0 || A.fixed.length || A.vaults.length) users++; let i = 0; while (i < edges.length && t > edges[i]) i++; dist[i]++; });
    const today = mytYmd(now()), y = ymdAdd(today, -1); const sumDays = n => Array.from({ length: n }, (_, i) => B.totals.byDay[ymdAdd(today, -1 - i)] || 0).reduce((a, b) => a + b, 0);
    return { demand, fixed, vault, total: demand + fixed + vault, users, fixedN, interestToday: B.totals.byDay[y] || 0, interestAll: B.totals.interest, week: sumDays(7), month: sumDays(30), split: { demand: B.totals.demand, fixed: B.totals.fixed, vault: B.totals.vault }, dist, edges, runs: B.runs.slice(-60).reverse(), cfgLog: B.cfgLog.slice(0, 30), lastDay: B.lastDay }; }

  /* ===================== 任务中心（官方任务 + 公会会长任务；只限公会成员；马来西亚时间） =====================
     统计：每个公会成员每天的真实数据（tasks2.stats[uid][ymd]）；任务进度 = 统计窗口内的加总
     周期：daily 每天 00:00、weekly 每周一 00:00、growth 永久、guild 自定义天数、limited 到结束时间；周期结束时已完成没领的自动发放
     公会任务：会长发布前从自己的钱包 / 背包预扣全部预算，结束后没用完的退回；只能发克拉金、币币、礼物、盲盒 */
  const TASK_METRICS = [['seat', '排挡时长', 'Seat time', '分钟', 'min'], ['heart', '获得心动', 'Hearts received', '', ''], ['dm', '私信用户', 'Users messaged', '位', ''], ['msg', '公聊消息', 'Public messages', '条', ''], ['moment', '有效动态', 'Valid moments', '条', ''], ['newGift', '点亮新礼物', 'New gift icons', '个', ''], ['giftSend', '送出礼物价值', 'Gifts sent (value)', '币币', 'coins'], ['giftRecv', '收到礼物价值', 'Gifts received (value)', '币币', 'coins'], ['active', '活跃天数', 'Active days', '天', 'days']];
  const TASK_CATS = [['daily', '每日', 'Daily'], ['weekly', '每周', 'Weekly'], ['growth', '成长', 'Growth'], ['guild', '公会', 'Guild'], ['limited', '限时', 'Limited']];
  const TASK_REWARDS = [['rm', '克拉金', 'Carat Gold'], ['coin', '币币', 'Coins'], ['gift', '礼物', 'Gift'], ['box', '盲盒', 'Blind box'], ['deco', '装扮', 'Decoration'], ['hostExp', '主播积分', 'Host points']];
  const tkr = () => S.tasks2 || { defs: [], claims: [], stats: {}, log: [], hostExpDay: {}, cfg: {} };
  const tks = () => S.tasks2 || (S.tasks2 = { defs: [], claims: [], stats: {}, log: [], lastDay: mytYmd(now()), hostExpDay: {}, cfg: { hostExpDailyCap: HOST_TASKS.reduce((a, t) => a + t[2], 0), statDays: 120 } });
  function taskStat(uidv, key, n) { if (!n || !S.users[uidv] || !isHostU(uidv)) return; const T2 = tks(); const day = mytYmd(now()); const st = T2.stats[uidv] = T2.stats[uidv] || {}; let d = st[day];
    if (!d) { d = st[day] = { active: 1 }; const keys = Object.keys(st).sort(); const keep = T2.cfg.statDays || 120; if (keys.length > keep) keys.slice(0, keys.length - keep).forEach(k => { delete st[k]; }); }
    d[key] = (d[key] || 0) + n; }
  const ymdDow = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  const weekOf = ymd => ymdAdd(ymd, -((ymdDow(ymd) + 6) % 7)); // 这一周的星期一
  function taskKey(def, t) { const day = mytYmd(t); if (def.cat === 'daily') return day; if (def.cat === 'weekly') return weekOf(day);
    if (def.cat === 'guild' && def.cycleDays > 0 && def.start) return 'c' + Math.max(0, Math.floor((t - def.start) / (def.cycleDays * DAY))); return 'once'; }
  function taskWindow(def, key) { const today = mytYmd(now()); const ymd = t => mytYmd(t);
    if (def.count === 'range' && def.start && def.end) return [ymd(def.start), ymd(def.end - 1)];
    if (def.count === 'since') return [ymd(def.createdAt), def.end ? ymd(def.end - 1) : today];
    if (def.cat === 'daily') return [key, key]; if (def.cat === 'weekly') return [key, ymdAdd(key, 6)];
    if (key[0] === 'c') { const i = +key.slice(1); const a = def.start + i * def.cycleDays * DAY; return [ymd(a), ymd(a + def.cycleDays * DAY - 1)]; }
    return [ymd(def.start || def.createdAt), def.end ? ymd(def.end - 1) : today]; }
  function taskProgress(def, uidv, key) { const st = (tkr().stats[uidv]) || {}; const [a, b] = taskWindow(def, key); let s = 0;
    Object.keys(st).forEach(d => { if (d >= a && d <= b) s += def.metric === 'seat' ? (st[d].seatMs || 0) : (st[d][def.metric] || 0); }); if (def.metric === 'seat') { const u = S.users[uidv]; const today = mytYmd(now()); if (u && u.seatSince && today >= a && today <= b) s += now() - Math.max(u.seatSince, ymdStart(today)); return Math.floor(s / 60000); } return s; } // 排挡：还在麦上的时间也算
  function taskEligible(def, uidv) { if (!S.users[uidv] || !isHostU(uidv)) return false; const g = guildOf(uidv); if (def.scope === 'guild') return !!g && g.id === def.guildId;
    const a = def.aud || { type: 'all' }; if (a.type === 'guilds') return !!g && (a.ids || []).includes(g.id); if (a.type === 'uids') return (a.ids || []).includes(uidv);
    if (a.type === 'hostLv') return hostLevel(uidv) >= (+a.min || 0); if (a.type === 'vip') return vipLevel(uidv) >= (+a.min || 0); return true; }
  const taskLive = (def, t) => def.status === 'active' && (!def.start || t >= def.start) && (!def.end || t < def.end);
  const claimOf = (tid, uidv, key) => tkr().claims.find(c => c.taskId === tid && c.uid === uidv && c.key === key);
  const takenOf = (tid, key) => { const n = tkr().claims.filter(c => c.taskId === tid && c.key === key).length; const d = tkr().defs.find(x => x.id === tid); return Math.max(n, (d && d._taken && d._taken[key]) || 0); }; // 玩家端只看得到自己的领取记录：名额数由服务器先算好（_taken）
  function taskState(def, uidv, t) { const key = taskKey(def, t == null ? now() : t); const cur = taskProgress(def, uidv, key); const c = claimOf(def.id, uidv, key);
    const full = !c && def.slots > 0 && takenOf(def.id, key) >= def.slots; const budgetOut = !c && def.scope === 'guild' && !budgetCovers(def);
    return { key, cur: Math.min(cur, def.target), raw: cur, target: def.target, claimed: !!c, auto: !!(c && c.auto), done: cur >= def.target, full: full || budgetOut, can: !c && !full && !budgetOut && cur >= def.target }; }
  /* ---- 奖励 ---- */
  function checkTaskReward(rw, guild) { const n = +rw.amount; if (!TASK_REWARDS.some(x => x[0] === rw.type)) fail('BAD_REWARD'); if (guild && !['rm', 'coin', 'gift', 'box'].includes(rw.type)) fail('GUILD_REWARD_TYPE');
    if (!isInt(n) || n <= 0 || n > 1e9) fail('NOT_INTEGER');
    if (rw.type === 'gift' || rw.type === 'box') { const g = S.gifts.find(x => x.id === rw.itemId); if (!g || g.boxOnly || (rw.type === 'box') !== !!g.box) fail('BAD_REWARD'); }
    if (rw.type === 'deco') { const m = S.mall.find(x => x.id === rw.itemId); if (!m) fail('BAD_REWARD'); const d = +(rw.days || 0); if (!isInt(d) || d < 0) fail('NOT_INTEGER'); } }
  function giveReward(uidv, rw, meta) { const u = S.users[uidv];
    if (rw.type === 'rm') postEntry(u, 'rm', +rw.amount, 'task_reward', meta); else if (rw.type === 'coin') postEntry(u, 'coin', +rw.amount, 'task_reward', meta);
    else if (rw.type === 'gift' || rw.type === 'box') { const bp = S.backpack[uidv] = S.backpack[uidv] || {}; bp[rw.itemId] = (bp[rw.itemId] || 0) + (+rw.amount); }
    else if (rw.type === 'deco') { const m = S.mall.find(x => x.id === rw.itemId); if (m) grantItem(uidv, m, +rw.days || 0); }
    else if (rw.type === 'hostExp') { const T2 = tks(); const day = mytYmd(now()); const used = ((T2.hostExpDay[uidv] || {})[day]) || 0; const give = Math.max(0, Math.min(+rw.amount, T2.cfg.hostExpDailyCap - used)); // 遵守每日主播积分上限
      if (give) { T2.hostExpDay[uidv] = { [day]: used + give }; const before = hostLevelOf(u.hostExp).level; u.hostExp = (u.hostExp || 0) + give; const after = hostLevelOf(u.hostExp).level;
        if (after > before) pushNotif(uidv, { type: 'system', text: { zh: `恭喜升级为主播 Lv.${after}！奖励已解锁，可在「任务中心 → 奖励」查看。`, en: `You reached Host Lv.${after}! Rewards unlocked.` } }); } return Object.assign({}, rw, { amount: give, capped: give < +rw.amount }); }
    return Object.assign({}, rw); }
  const bundle = rewards => { const b = { rm: 0, coin: 0, gifts: {} }; rewards.forEach(r => { if (r.type === 'rm') b.rm += +r.amount; else if (r.type === 'coin') b.coin += +r.amount; else b.gifts[r.itemId] = (b.gifts[r.itemId] || 0) + (+r.amount); }); return b; };
  function budgetCovers(def) { const b = def.budget; if (!b) return true; const one = bundle(def.rewards); return b.left.rm >= one.rm && b.left.coin >= one.coin && Object.keys(one.gifts).every(k => (b.left.gifts[k] || 0) >= one.gifts[k]); }
  function grantTask(def, uidv, key, auto) { const one = bundle(def.rewards); if (def.scope === 'guild') { if (!budgetCovers(def)) fail('TASK_FULL'); const L0 = def.budget.left; L0.rm -= one.rm; L0.coin -= one.coin; Object.keys(one.gifts).forEach(k => { L0.gifts[k] -= one.gifts[k]; }); }
    const cid = uid('TC'); const meta = { task: def.id, claim: cid, scope: def.scope, auto: !!auto }; const given = def.rewards.map(r => giveReward(uidv, r, meta));
    const c = { id: cid, taskId: def.id, uid: uidv, key, at: now(), auto: !!auto, rewards: given }; tks().claims.push(c); tks().log.push({ id: uid('TL'), type: auto ? 'auto' : 'claim', task: def.id, uid: uidv, key, at: now(), rewards: given }); return c; }
  /* ---- 领取 ---- */
  function taskClaim(u, tid, reqId) { return tx(() => once(reqId, () => { tasksCatchUp(); const def = tks().defs.find(d => d.id === tid); if (!def || !taskLive(def, now())) fail('NOT_FOUND'); if (!taskEligible(def, u)) fail('NOT_ELIGIBLE');
    const st = taskState(def, u); if (st.claimed) fail('ALREADY_CLAIMED'); if (st.full) fail('TASK_FULL'); if (!st.done) fail('TASK_NOT_DONE'); return { ok: true, claim: grantTask(def, u, st.key, false) }; })); }
  function taskClaimAll(u, reqId) { return tx(() => once(reqId, () => { tasksCatchUp(); let n = 0; const got = [];
    tks().defs.filter(d => taskLive(d, now()) && taskEligible(d, u)).forEach(d => { const st = taskState(d, u); if (st.can) { got.push(grantTask(d, u, st.key, false)); n++; } });
    let exp = 0; hostProgress(u).filter(p => p.done && !p.claimed).forEach(p => { exp += hostGrant(u, p.id).exp; n++; }); // 原本的每日主播任务也一起领
    return { ok: true, n, claims: got, hostExp: exp }; })); }
  /* ---- 周期结束：自动发放已完成没领的；限时 / 公会任务结束 → 退回剩余预算 ---- */
  function periodEnded(def, key, t) { const today = mytYmd(t); if (def.cat === 'daily') return key < today; if (def.cat === 'weekly') return ymdAdd(key, 7) <= today;
    if (key[0] === 'c') return def.start + (+key.slice(1) + 1) * def.cycleDays * DAY <= t; return !!def.end && t >= def.end; }
  function settleDef(def, t) { def.settled = def.settled || {}; const users = Object.keys(S.users).filter(x => taskEligible(def, x)); const keys = new Set();
    if (def.cat === 'daily') { const last = def.lastKey || mytYmd(def.createdAt); for (let d = last, i = 0; d < mytYmd(t) && i < 40; d = ymdAdd(d, 1), i++) keys.add(d); }
    else if (def.cat === 'weekly') { let w = def.lastKey || weekOf(mytYmd(def.createdAt)); for (let i = 0; i < 12 && ymdAdd(w, 7) <= mytYmd(t); i++, w = ymdAdd(w, 7)) keys.add(w); }
    else if (def.cat === 'guild' && def.cycleDays > 0) { const n = Math.floor((Math.min(t, def.end || t) - def.start) / (def.cycleDays * DAY)); for (let i = Math.max(0, n - 30); i < n; i++) keys.add('c' + i); if (def.end && t >= def.end) keys.add('c' + n); }
    else if (def.end && t >= def.end) keys.add('once');
    keys.forEach(k => { if (def.settled[k] || !periodEnded(def, k, t)) return; users.forEach(x => { if (claimOf(def.id, x, k)) return; if (def.slots > 0 && takenOf(def.id, k) >= def.slots) return; if (def.scope === 'guild' && !budgetCovers(def)) return;
      if (taskProgress(def, x, k) >= def.target) grantTask(def, x, k, true); }); def.settled[k] = true; if (def.cat === 'daily' || def.cat === 'weekly') def.lastKey = def.cat === 'daily' ? ymdAdd(k, 1) : ymdAdd(k, 7); });
    if (def.end && t >= def.end && def.status === 'active') { def.status = 'ended'; refundBudget(def, 'ended'); } }
  function refundBudget(def, why) { const b = def.budget; if (!b || b.refunded) return; const L0 = b.left; const owner = S.users[b.from]; if (!owner) return;
    if (L0.rm > 0) postEntry(owner, 'rm', L0.rm, 'task_refund', { task: def.id }); if (L0.coin > 0) postEntry(owner, 'coin', L0.coin, 'task_refund', { task: def.id });
    Object.keys(L0.gifts).forEach(k => { if (L0.gifts[k] > 0) { const bp = S.backpack[b.from] = S.backpack[b.from] || {}; bp[k] = (bp[k] || 0) + L0.gifts[k]; } });
    b.refunded = { at: now(), rm: L0.rm, coin: L0.coin, gifts: Object.assign({}, L0.gifts), why }; tks().log.push({ id: uid('TL'), type: 'refund', task: def.id, uid: b.from, at: now(), refund: b.refunded });
    pushNotif(b.from, { type: 'system', kind: 'task', text: { zh: `公会任务「${def.name.zh}」已结束，剩余预算已退回（克拉金 RM${(L0.rm / 100).toFixed(2)}、币币 ${L0.coin}${Object.keys(L0.gifts).length ? '、礼物' : ''}）。`, en: `Guild task "${def.name.en || def.name.zh}" ended; unused budget refunded.` } });
    L0.rm = 0; L0.coin = 0; Object.keys(L0.gifts).forEach(k => { L0.gifts[k] = 0; }); }
  function tasksCatchUp() { const T2 = tks(); const t = now(); const today = mytYmd(t); if (T2.lastDay === today && !T2.defs.some(d => d.status === 'active' && d.end && t >= d.end)) return 0;
    T2.defs.filter(d => d.status === 'active').forEach(d => settleDef(d, t)); T2.lastDay = today; return 1; }
  function tasksDue() { if (!S.tasks2) return false; const t = now(); return S.tasks2.lastDay < mytYmd(t) || S.tasks2.defs.some(d => d.status === 'active' && d.end && t >= d.end); }
  function tasksSettle() { return tx(() => ({ ok: true, n: tasksCatchUp() })); }
  /* ---- 建立 / 修改 ---- */
  function normTask(spec, guild) { const s = spec || {}; const name = { zh: String((s.name || {}).zh || s.name || '').trim().slice(0, 40), en: String((s.name || {}).en || '').trim().slice(0, 60) }; if (!name.zh) fail('NAME_REQUIRED');
    const cat = guild ? 'guild' : String(s.cat); if (!TASK_CATS.some(c => c[0] === cat)) fail('BAD_CONFIG'); if (!TASK_METRICS.some(m => m[0] === s.metric)) fail('BAD_CONFIG');
    const target = Math.round(+s.target); if (!isInt(target) || target < 1 || target > 1e9) fail('BAD_CONFIG'); const rewards = (Array.isArray(s.rewards) ? s.rewards : []).slice(0, 8).map(r => ({ type: String(r.type), itemId: r.itemId || null, amount: Math.round(+r.amount), days: r.days == null ? null : Math.round(+r.days) }));
    if (!rewards.length) fail('REWARD_REQUIRED'); rewards.forEach(r => checkTaskReward(r, guild)); const count = ['period', 'since', 'range'].includes(s.count) ? s.count : 'period';
    const start = s.start ? +s.start : null, end = s.end ? +s.end : null; if ((cat === 'limited' || guild || count === 'range') && !(start && end && end > start)) fail('TIME_REQUIRED'); if (end && end - (start || now()) > 366 * DAY) fail('BAD_CONFIG');
    const aud = guild ? { type: 'all' } : { type: ['all', 'guilds', 'uids', 'hostLv', 'vip'].includes((s.aud || {}).type) ? s.aud.type : 'all', ids: ((s.aud || {}).ids || []).map(String).slice(0, 500), min: Math.round(+((s.aud || {}).min || 0)) };
    return { name, icon: String(s.icon || 'star').slice(0, 20), cat, metric: s.metric, target, rewards, aud, slots: Math.max(0, Math.round(+s.slots || 0)), count, start, end, cycleDays: guild ? Math.max(0, Math.round(+s.cycleDays || 0)) : 0 }; }
  function adminTaskSave(actor, spec, reqId) { return tx(() => once(reqId, () => { superOnly(actor); tasksCatchUp(); const T2 = tks(); const n = normTask(spec, false);
    if (spec.id) { const d = T2.defs.find(x => x.id === spec.id && x.scope === 'official'); if (!d) fail('NOT_FOUND'); const before = JSON.parse(JSON.stringify(d)); Object.assign(d, n, { updatedAt: now() }); T2.log.push({ id: uid('TL'), type: 'edit', task: d.id, uid: actor, at: now(), before }); return { ok: true, id: d.id }; }
    const d = Object.assign({ id: uid('TK'), scope: 'official', guildId: null, status: 'active', createdBy: actor, createdAt: now(), settled: {} }, n); T2.defs.push(d); T2.log.push({ id: uid('TL'), type: 'create', task: d.id, uid: actor, at: now() }); alog(actor, 'tasks', 'create', d.id, 'ok'); return { ok: true, id: d.id }; })); }
  function adminTaskStatus(actor, tid, status, reqId) { return tx(() => once(reqId, () => { superOnly(actor); const d = tks().defs.find(x => x.id === tid && x.scope === 'official'); if (!d) fail('NOT_FOUND'); if (!['active', 'off', 'ended'].includes(status)) fail('BAD_CONFIG');
    if (status !== 'active') settleDef(Object.assign(d, { end: d.end && d.end < now() ? d.end : now() }), now()); d.status = status; tks().log.push({ id: uid('TL'), type: 'status', task: tid, uid: actor, at: now(), status }); return { ok: true }; })); }
  function guildTaskBudget(spec, guildId) { const n = normTask(spec, true); const g = S.guilds.find(x => x.id === guildId); const members = Object.keys(S.users).filter(x => (guildOf(x) || {}).id === guildId).length;
    const winners = n.slots > 0 ? n.slots : members; const periods = n.cycleDays > 0 ? Math.ceil((n.end - n.start) / (n.cycleDays * DAY)) : 1; const one = bundle(n.rewards); const k = winners * periods;
    return { n, winners, periods, members, total: { rm: one.rm * k, coin: one.coin * k, gifts: Object.fromEntries(Object.keys(one.gifts).map(x => [x, one.gifts[x] * k])) }, guild: g }; }
  function guildTaskCreate(actor, spec, reqId) { return tx(() => once(reqId, () => { const g = guildOf(actor); if (!g || g.leader !== actor) fail('NOT_GUILD_LEADER'); tasksCatchUp(); const q = guildTaskBudget(spec, g.id); const u = S.users[actor]; const bp = S.backpack[actor] || {};
    if ((u.rmCents || 0) < q.total.rm || (u.coins || 0) < q.total.coin || Object.keys(q.total.gifts).some(k => (bp[k] || 0) < q.total.gifts[k])) fail('BUDGET_SHORT', q.total); // 预算不够不能发布
    const d = Object.assign({ id: uid('TK'), scope: 'guild', guildId: g.id, status: 'active', createdBy: actor, createdAt: now(), settled: {} }, q.n);
    if (q.total.rm) postEntry(u, 'rm', -q.total.rm, 'task_budget', { task: d.id }); if (q.total.coin) postEntry(u, 'coin', -q.total.coin, 'task_budget', { task: d.id }); Object.keys(q.total.gifts).forEach(k => { bp[k] -= q.total.gifts[k]; });
    d.budget = { from: actor, total: q.total, left: JSON.parse(JSON.stringify(q.total)), winners: q.winners, periods: q.periods }; tks().defs.push(d); tks().log.push({ id: uid('TL'), type: 'create', task: d.id, uid: actor, at: now(), budget: q.total }); return { ok: true, id: d.id, budget: q.total }; })); }
  function guildTaskEnd(actor, tid, reqId) { return tx(() => once(reqId, () => { const d = tks().defs.find(x => x.id === tid && x.scope === 'guild'); if (!d) fail('NOT_FOUND'); const g = guildOf(actor); if (!g || g.leader !== actor || g.id !== d.guildId) fail('NOT_GUILD_LEADER'); if (d.status !== 'active') fail('ALREADY_HANDLED');
    d.end = Math.min(d.end || now(), now()); settleDef(d, now()); if (d.status === 'active') { d.status = 'ended'; refundBudget(d, 'cancelled'); } return { ok: true, refund: d.budget.refunded }; })); }
  function taskView(u) { const T2 = S.tasks2 || { defs: [], claims: [] }; const t = now(); const list = T2.defs.filter(d => taskLive(d, t) && taskEligible(d, u)).map(d => Object.assign({ def: d }, taskState(d, u, t)));
    return { list, cats: TASK_CATS.filter(c => list.some(x => x.def.cat === c[0])).map(c => c[0]), leaderOf: (guildOf(u) && guildOf(u).leader === u) ? guildOf(u).id : null, mine: T2.defs.filter(d => d.scope === 'guild' && d.createdBy === u) }; }

  /* ===================== 红包（房间内发送；币币；不抽成、不计财富 / 魅力 / 心动 / 各榜 / 公会业绩） =====================
     普通：自订金额拼手气随机分；66 / 666：自订金额（2026-12-05 起，最低 100 / 1000 币币），锦鲤一份固定 66 / 666 币币（2026-12-05 用户：不是 60%；拿到这份才有锦鲤称号，锦鲤不一定拿最多），其他份拼手气随机分剩下的；每份至少 1
     立即开启 = 5 分钟领取；延时 = 等 5 分钟再领 5 分钟；领完立即结束；到期剩余退回；锦鲤没人领到 → 从已领取者随机抽一位再加发锦鲤那一份（66 / 666） */
  const HB_TYPES = { normal: { zh: '普通红包', en: 'Red Packet' }, '66': { zh: '66红包', en: '66 Packet', total: 100, min: 100, koi: 66 }, '666': { zh: '666红包', en: '666 Packet', total: 1000, min: 1000, koi: 666 } };
  const hbs = () => S.hb || (S.hb = { packets: [], cfg: { openSec: 300, delaySec: 300, vipCount: false } });
  const hbr = () => S.hb || { packets: [], cfg: { openSec: 300, delaySec: 300, vipCount: false } };
  function hbSplit(type, amount, count) { // 每一份的金额（已经打乱顺序）+ 锦鲤是第几份
    const spread = (total, n) => { const base = Math.floor(total / n); const arr = Array(n).fill(base); let rest = total - base * n; const idx = arr.map((_, i) => i); while (rest > 0) { const k = idx.splice(rnd(idx.length), 1)[0]; arr[k]++; rest--; } return arr; };
    // 2026-12-05 用户：不要平均分配 → 拼手气（二倍均值法：每份随机 1 ~ 剩余平均的 2 倍，最后一份拿剩下的；每份至少 1；再打乱顺序）
    const luck = (total, n) => { const arr = []; let rest = total; for (let i = n; i > 1; i--) { const hi = Math.max(1, Math.min(rest - (i - 1), Math.floor(rest / i * 2) - 1)); const v = 1 + rnd(hi); arr.push(v); rest -= v; } arr.push(rest); for (let i = arr.length - 1; i > 0; i--) { const j = rnd(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    if (type === 'normal') return { shares: luck(amount, count), king: -1 };
    const kingAmt = HB_TYPES[type].koi; const others = luck(amount - kingAmt, count - 1); const king = rnd(count); const shares = others.slice(0, king).concat([kingAmt], others.slice(king)); return { shares, king }; }
  const hbActive = p => p.status === 'waiting' || p.status === 'open';
  function hbRoomPacket(rid) { return hbr().packets.find(p => p.roomId === rid && hbActive(p)) || null; }
  function hbSend(u, rid, type, amount, count, wish, delay, reqId) { return tx(() => once(reqId, () => { const user0 = S.users[u]; if (!user0) fail('NOT_FOUND'); const r = S.rooms.find(x => x.id === rid); if (!r || r.status !== 'open') fail('NOT_FOUND');
    if (!HB_TYPES[type]) fail('BAD_TYPE'); hbCatchUp(); if (hbRoomPacket(rid)) fail('HB_ROOM_BUSY'); count = Math.round(+count); if (!isInt(count) || count < 1) fail('HB_BAD_COUNT');
    amount = type === 'normal' || +amount ? Math.round(+amount) : HB_TYPES[type].min; if (!isInt(amount) || amount < 1) fail('BAD_AMOUNT'); if (type !== 'normal' && amount < HB_TYPES[type].min) fail('HB_MIN', { min: HB_TYPES[type].min }); // 66 / 666 自订金额，有最低
    if (type === 'normal' ? count > amount : (count < 2 || count - 1 > amount - HB_TYPES[type].koi)) fail('HB_BAD_COUNT', { max: type === 'normal' ? amount : amount - HB_TYPES[type].koi + 1 }); // 每份至少 1 币币
    if ((user0.coins || 0) < amount) fail('INSUFFICIENT_COINS'); wish = String(wish || '').trim().slice(0, 30) || '大吉大利，今晚吃鸡';
    const c = hbs().cfg; const t = now(); const openAt = delay ? t + c.delaySec * 1000 : t; const sp = hbSplit(type, amount, count); const id = uid('HB'); const txId = uid('TX');
    postEntry(user0, 'coin', -amount, 'hb_send', { hb: id, type, roomId: rid }, txId);
    const p = { id, type, from: u, roomId: rid, roomName: r.name, pub: !r.pwHash, amount, count, wish, createdAt: t, openAt, endAt: openAt + c.openSec * 1000, status: delay ? 'waiting' : 'open', shares: sp.shares, king: sp.king, claims: [], second: null, refund: 0, vipAmt: 0, settledAt: null };
    hbs().packets.push(p);
    if (p.pub) { S.broadcasts.push({ id: uid('BC'), scope: 'global', kind: 'hb', hb: id, hbType: type, from: u, roomId: rid, total: amount, at: t }); if (S.broadcasts.length > 50) S.broadcasts.shift(); } // 密码厅不飘屏、不进公聊
    S.roomMsgs[rid] = S.roomMsgs[rid] || []; S.roomMsgs[rid].push({ id: uid('RM'), uid: u, kind: 'hb', hb: id, at: t, text: '' }); if (S.roomMsgs[rid].length > 300) S.roomMsgs[rid].splice(0, S.roomMsgs[rid].length - 300);
    return { ok: true, id, txId }; })); }
  function hbClaim(u, hid, reqId) { return tx(() => once(reqId, () => { hbCatchUp(); const p = hbs().packets.find(x => x.id === hid); if (!p) fail('NOT_FOUND'); const user0 = S.users[u]; if (!user0) fail('NOT_FOUND');
    if (p.status === 'waiting' && now() < p.openAt) fail('HB_NOT_OPEN'); if (p.status === 'waiting') p.status = 'open'; if (p.status !== 'open') fail('HB_ENDED');
    if (user0.roomId !== p.roomId) fail('HB_NOT_IN_ROOM'); if (p.claims.some(c => c.uid === u)) fail('HB_CLAIMED'); const idx = p.claims.length; if (idx >= p.count) fail('HB_EMPTY');
    const amt = p.shares[idx]; const king = idx === p.king; const txId = uid('TX'); postEntry(user0, 'coin', amt, 'hb_recv', { hb: p.id, type: p.type, king, from: p.from }, txId);
    const c = { uid: u, amt, at: now(), idx, king, txId }; p.claims.push(c); if (king) koiGrant(p, u, 'first', amt); if (p.claims.length >= p.count) hbFinish(p); return { ok: true, amt, king, claim: c }; })); }
  function hbFinish(p) { if (p.settledAt) return; const t = now();
    if (p.king >= 0 && !p.claims.some(c => c.king) && p.claims.length) { // 锦鲤没人领到 → 已领取的人里抽一位，加发锦鲤那一份（66 / 666）
      const w = p.claims[rnd(p.claims.length)]; const amt = p.shares[p.king]; postEntry(S.users[w.uid], 'coin', amt, 'hb_king2', { hb: p.id, type: p.type }, uid('TX')); p.second = { uid: w.uid, amt, at: t }; koiGrant(p, w.uid, 'second', amt);
      pushNotif(w.uid, { type: 'system', kind: 'hb', text: { zh: `恭喜！你在「${p.roomName.zh || ''}」的${HB_TYPES[p.type].zh}抽中锦鲤，额外获得 ${amt} 币币！`, en: `You became the koi of a ${HB_TYPES[p.type].en}! +${amt} coins.` } }); }
    const paid = p.claims.reduce((a, c) => a + c.amt, 0) + (p.second ? p.second.amt : 0); p.refund = p.amount - paid;
    if (p.refund > 0) postEntry(S.users[p.from], 'coin', p.refund, 'hb_refund', { hb: p.id, type: p.type }, uid('TX'));
    const self = p.claims.filter(c => c.uid === p.from).reduce((a, c) => a + c.amt, 0) + (p.second && p.second.uid === p.from ? p.second.amt : 0);
    p.vipAmt = Math.max(0, p.amount - p.refund - self); p.status = p.claims.length >= p.count ? 'done' : 'expired'; p.settledAt = t; }
  function hbCatchUp() { const t = now(); let n = 0; hbr().packets.forEach(p => { if (p.status === 'waiting' && t >= p.openAt) p.status = 'open'; if (hbActive(p) && t >= p.endAt) { hbFinish(p); n++; } }); return n; }
  function hbDue() { const t = now(); return !!S.hb && S.hb.packets.some(p => (p.status === 'waiting' && t >= p.openAt) || (hbActive(p) && t >= p.endAt)); }
  function hbSettle() { return tx(() => ({ ok: true, n: hbCatchUp() })); }
  function hbView(hid) { const p = hbr().packets.find(x => x.id === hid); if (!p) return null; const t = now(); const st = p.status === 'waiting' && t >= p.openAt ? 'open' : (hbActive(p) && t >= p.endAt ? 'ending' : p.status);
    return Object.assign({}, p, { state: st, left: p.count - p.claims.length }); }
  /* ---------- 锦鲤称号：66 → 幸运锦鲤 72 小时；666 → 天选锦鲤 168 小时（普通红包没有） ----------
     · 首次领到锦鲤 / 二次抽中锦鲤都发；新到期 = max(现在, 原到期) + 时长（用装饰的 decoGive，来源 koi）；两款各自计算
     · 每个红包只会发一次（p.koiEv = 唯一中奖事件 ID）；奖金、称号都在服务器交易里发，不靠动画
     · 放在「我的装饰 › 称号」：同时只能佩戴一个；到期自动卸下，不自动换另一个 */
  const KOI_T = { '66': { id: 'tt_lucky', ms: 72 * 3600000, zh: '幸运锦鲤', en: 'Lucky Koi' }, '666': { id: 'tt_chosen', ms: 168 * 3600000, zh: '天选锦鲤', en: 'Chosen Koi' } };
  function koiTitleItems() { return [['tt_lucky', 'lucky', '幸运锦鲤', 'Lucky Koi', '66', 72, '#F2A0B0'], ['tt_chosen', 'chosen', '天选锦鲤', 'Chosen Koi', '666', 168, '#E9B44C']].map(([id, th, zh, en, ty, hrs, color], i) => ({ id, cat: 'title', theme: th, name: { zh, en },
    desc: { zh: `在 ${ty} 红包成为锦鲤（首次或二次抽中）自动获得，每次 +${hrs} 小时，可累加。`, en: `Earned by becoming the koi of a ${ty} packet (first or second draw); +${hrs} hours each time, stacking.` },
    art: { main: 'assets/hb/koi/plate_' + th + '.webp', en: 'assets/hb/koi/plate_' + th + '_en.webp', badge: 'assets/hb/koi/badge_' + th + '.webp', preview: 'assets/hb/koi/badge_' + th + '.webp' }, prices: {}, listed: false, deco: true, titleOnly: true, sort: 900 + i, color })); }
  function migrateKoiTitles() { let ch = false; koiTitleItems().forEach(d => { if (!S.mall.some(m => m.id === d.id)) { S.mall.push(d); ch = true; } }); return ch; }
  function koiGrant(p, u, kind, amt) { const K = KOI_T[p.type]; if (!K || p.koiEv || !S.users[u]) return null; migrateKoiTitles(); const it = S.mall.find(m => m.id === K.id);
    const ev = 'KOI_' + p.id; p.koiEv = ev; const g = decoGive(u, it, K.ms, 'koi', p.id); const t = now();
    (S.koiLog = S.koiLog || []).push({ id: ev, uid: u, hb: p.id, type: p.type, title: K.id, kind, amt, at: t, before: g.before, after: g.after, roomId: p.roomId });
    S.roomMsgs[p.roomId] = S.roomMsgs[p.roomId] || []; S.roomMsgs[p.roomId].push({ id: uid('RM'), uid: u, kind: 'koi', hb: p.id, hbType: p.type, title: K.id, amt, ev, at: t, text: '' }); // 只在红包所在的房间播特效
    if (S.roomMsgs[p.roomId].length > 300) S.roomMsgs[p.roomId].splice(0, S.roomMsgs[p.roomId].length - 300);
    pushNotif(u, { type: 'system', kind: 'hb', text: { zh: `恭喜你成为${K.zh}！称号「${K.zh}」有效期 +${K.ms / 3600000} 小时，可在「我的装饰 › 称号」佩戴。`, en: `You are now the ${K.en}! Title +${K.ms / 3600000}h — wear it in My decorations › Titles.` } });
    return ev; }
  function koiTitleOf(u) { const it = equippedOf(u).title; return it && it.titleOnly ? it : null; }
  G.CaratStore = {
    get S() { return S; }, setStateQuiet, setLazy, flush, prune, useState, mutCount: () => mut, applyEvent, digest, dwwPeek, setClockSkew, rawState: () => LS.getItem(KEY), load, replaceState, save, reset, subscribe, tx, now, DAY, uid, hashPw, BizError, clone,
    setTimeOffset(ms) { S.meta.timeOffset = ms; save(); },
    register, login, findUser, completeProfile, updateProfile, upsertCloudUser, withTime, leaveRoom, roomEnterMsg, addPwRequest, ackPopup, readNotifs, openDm, adminPatch, setCloudWallet, mirrorCloudUsers, mirrorRooms, mirrorRoomApps, ingestRoomMsgs, ingestGifts, markGiftSeen, applyDocs, applyRoomMeta, applySeats, setPresence,
    transferRm, dcBuy, dcTopup, adminDcGrant, adminDcStatus, adminDcMonthly, adminDcFree, adminXferRule, dcView, dcActive, dcReward, workStart, workSubmit, workSettle, workSave, workResume, idleStart, idleStop, idleClaim, adminWorkCfg, workCfg, workView, jobInfo, idleView, idleCapLeft, workOpenFor, WORK_JOBS, BOBA_N, FARM_CROPS, DLV_REGIONS, DLV_TYPES, FLW_FLOWERS, FLW_PAPERS, FLW_RIBBONS, FLW_CARDS, FLW_THEMES, STORE_SKUS, PACK_ITEMS, PACK_BOX, PACK_COLORS, PACK_FILLERS, PACK_PROT, PACK_GIFTS, PACK_CARDS, PACK_PAPERS, PACK_RIBBONS, PACK_LABELS, PACK_THEMES, CASH_DENOMS, CASH_SKUS, CASH_TYPES, OVERLAP_MAX, round5, checkBuild, adminSetNewUserRm, hbSend, hbClaim, hbSettle, hbDue, hbView, hbSplit, hbRoomPacket, HB_TYPES, KOI_T, koiTitleOf, taskClaim, taskClaimAll, tasksSettle, tasksDue, adminTaskSave, adminTaskStatus, guildTaskCreate, guildTaskEnd, guildTaskBudget, taskView, taskState, TASK_METRICS, TASK_CATS, TASK_REWARDS, bankDeposit, bankWithdraw, bankFixedOpen, bankFixedEarly, fixedEarlyQuote, bankVaultOpen, bankVaultRename, bankVaultClose, bankVaultIn, bankVaultOut, bankView, bankSettle, bankDue, adminBankCfg, bankAdminStats, BANK_TERMS, mytYmd, mytMonth, DC_RATE, DC_BUY_RATE, DC_REWARD_PCT,
    recharge, rechargePack, withdraw, sendGift, splitGift, buyMall, equip, unequip, remainingOf, isExpired, sweepExpired, equippedOf,
    redeem, adminAdjust, reverse, rewardBudget, audit, levelOf, levelThreshold, vipLevel, vipSpend,
    guildOf, guildRole, canManageGuild, periodIndex, periodRange, guildFlow, guildRanking, tierFor, nextTier, guildRewardPreview, settleGuild,
    applyGuildCreate, applyGuildJoin, reviewGuildJoin, requestGuildExit, reviewGuildExit, processAutoExits, setGuildRole, removeMember, weekTaskProgress, claimTask, collCount, collLevel, collLevelOf, setCollThresholds, COLL_NAMES, claimHostTask, hostGrant, hostProgress, hostLevel, hostLevelOf, hostRank, HOST_EXP, HOST_TASKS,
    isFollowing, isFriend, toggleFollow, toggleBlock, togglePinUser, pushNotif, pushPopup, getOrCreateDm, sendDm, convMeta, setConv, deleteConvs,
    postMoment, deleteMoment, reactMoment, commentMoment, report, logMomentView, logProfileVisit, grantBadge,
    rankRange, rankings, roomGiftLog,
    PERM_GROUPS, SUPER_ONLY, SUPER_ONLY_META, ROLES, ALL_PERMS, PENDING_PERMS, REWARD_TYPES, adminAcct, isSuper, hasPerm, permsFromRoles, alog, adminLogin, saveAdmin, setAdminStatus,
    walletOp, takedownMoment, dismissReport, resolveReport, reviewRoomApp, createOfficialRoom, setRoomStatus, canAdminRoom, adminSetRoomAdmin, assignRoomToGuild, dissolveGuild, updateGuildProfile,
    saveGift, setGiftListed, saveMallItem, setMallListed, createCode, setCodeActive, codeBudget, normRewards, migrateAdminV2,
    heartOf, clearHeart, roomStep, setFanMedalName,
    CARROTS, DWW_CHARS, SLOT_SYMS, TREASURE_GIFTS, YYJ_SYNTH, YYJ_STAR, YYJ_MOON, YYJ_FUSION, trThreshold, trNeed, ensureGames, gameCfg, simBal, harvestOf, goldenState, digCarrot, openCarrotChest, adminGrantGift, buyDeco, adminGrantDeco, saveDecoItem, DECO_CATS, remainingOf, isExpired, trCompensate, gameBagCount, gameBagGive, buyGems, joinTreasure, trSweep, trRound, trCycle, trBoard,
    gameLive, setGameStatus, GAME_STATUS, dwwRound, dwwResult, dwwBet, dwwBets, dwwSettleRound, dwwSync, dwwBoardDay, dwwRoundTop, yyjBuy, yyjUse, yyjMaterials, yyjProb, yyjSynth, gameBagSend, slotSpin, setGameConfig, setGameOpen, saveTreasureItem, setSim, defaultGameConfig, simulateGame, gameAudit, mytDay,
    CHARM_TABLE, CHARM_TIERS, charmValue, charmOf,
    openBox, tierBroadcast, migratePlayerV3, DIRECT_GIFTS, WEALTH_TABLE, WEALTH_TIERS,
    adminTx, setUserStatus, resetUserPw, deleteUserPw, reviewGuildApp, guildRemoveMember, privacyLog,
    STICKERS, roomSticker, drawBox, setRng(fn) { rng = fn || Math.random; }, setDwwDraw, setDwwRemote,
    roomRole, roomRankings, updateRoomSettings, checkRoomPw, roomSend, seatAction, setRoomAdmin, applyRoom, enterRoom, sumCat, anomalies, payReward
  };
  const RAW = Object.assign({}, G.CaratStore);
})(typeof window !== 'undefined' ? window : globalThis);
