/* CARAT 原创矢量素材：图标、钻石吉祥物、拟人头像、礼物、房间封面、照片插画。全部原创 SVG，无外部图片。 */
(function (G) {
  'use strict';
  const P = { cream: '#F8F6EA', mint: '#E6EED5', pista: '#BFD3A1', matcha: '#83AA75', forest: '#496E50', peach: '#F5C9AB' };
  const ic = (d, extra = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  const ICONS = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/>',
    feed: '<path d="M12 3l2.2 5.4L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.6z"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    back: '<path d="m15 5-7 7 7 7"/>', next: '<path d="m9 5 7 7-7 7"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
    gift: '<rect x="3" y="9" width="18" height="11" rx="2"/><path d="M3 13h18M12 9v11"/><path d="M12 9c-2-4-6-4-6-1.5S10 9 12 9c2 0 6 .5 6-1.5S14 5 12 9z"/>',
    game: '<rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="15.5" cy="11.5" r="1"/><circle cx="17.5" cy="14" r="1"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1.2"/><path d="M6 6l9-3 1 3"/>',
    shop: '<path d="M4 8h16l-1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A16 16 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    badge: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/>',
    medal: '<path d="M7 3h4l1 5M17 3h-4"/><circle cx="12" cy="15" r="6"/><path d="M12 12v6M10 14l2-2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    heart: '<path d="M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.4 12 20 12 20z"/>',
    bad: '<path d="M7 4h10v9l-4 7a2 2 0 0 1-2-2v-4H5a2 2 0 0 1-2-2l1.5-6A2 2 0 0 1 6.4 4z" transform="translate(1 0)"/>',
    comment: '<path d="M4 5h16v11H9l-5 4z"/>', flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    share: '<path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/>', pin: '<path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    check: '<path d="m5 12 5 5L20 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>', video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .7 3 2.3 3.5 5"/>',
    door: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18"/><circle cx="15" cy="12" r="1"/>', logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    star: '<path d="M12 3l2.6 5.8 6.4.6-4.8 4.3 1.4 6.3L12 16.8 6.4 20l1.4-6.3L3 9.4l6.4-.6z"/>', diamond: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M9 3 7.5 9 12 21M15 3l1.5 6L12 21"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M8 12l4-5 4 5-4 5z"/>', chart: '<path d="M4 20V4M4 20h16"/><path d="m7 15 4-4 3 3 5-6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6H3z" transform="translate(0 -1)"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', micOff: '<path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 9.3V6a3 3 0 0 0-5.9-.8"/><path d="M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.4 2.3M12 18v3"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>', grid: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
    sparkle: '<path d="M12 3c.5 4 2 5.5 6 6-4 .5-5.5 2-6 6-.5-4-2-5.5-6-6 4-.5 5.5-2 6-6z"/><path d="M19 15c.2 1.5.8 2.1 2.3 2.3-1.5.2-2.1.8-2.3 2.3-.2-1.5-.8-2.1-2.3-2.3 1.5-.2 2.1-.8 2.3-2.3z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>', download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
    at: '<circle cx="12" cy="12" r="4"/><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1"/>', user_plus: '<circle cx="9" cy="8" r="4"/><path d="M2 21c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5M19 8v6M16 11h6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', rank: '<path d="M4 20h16M6 20v-6h4v6M10 20V8h4v12M14 20v-9h4v9"/>', puzzle: '<path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4v-4a2 2 0 1 0 0-4z"/>',
    brush: '<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 3 2 9 2 10-3"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    task: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 9 2 2 4-4M8 15h8"/>', log: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',
    swap: '<path d="M7 7h13l-4-4M17 17H4l4 4"/>', audit: '<path d="M9 3h6l1 2h3v16H5V5h3z"/><path d="m9 13 2 2 4-4"/>', room: '<rect x="3" y="4" width="18" height="14" rx="3"/><path d="M8 21h8M12 18v3"/><circle cx="12" cy="11" r="3"/>'
  };
  function icon(name, cls = '') { return ic(ICONS[name] || ICONS.star, cls ? `data-c="${cls}"` : ''); }

  /* --- seeded random --- */
  function rng(seed) { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

  /* --- 拟人可爱头像（原创） --- */
  const HAIR = ['#3B2F2F', '#5A4033', '#8B5E3C', '#2E3A4B', '#6B4C7A', '#A8754F', '#3E4A3A', '#C98E6E'];
  const BG = ['#DCE3D3', '#E9DCCB', '#D5DFE2', '#E1D9DE', '#E8E0C9', '#D3DDD0', '#E3D6D2', '#D8DCE6'];
  const SKIN = ['#FCE3D0', '#F8D9C2', '#F3CFB3', '#FFE7D6'];
  function avatar(seed, size = 48) {
    const r = rng(seed + 7); const hair = HAIR[seed % HAIR.length]; const bg = BG[(seed * 3) % BG.length]; const skin = SKIN[seed % SKIN.length];
    const style = seed % 4; const acc = Math.floor(r() * 4);
    let hairShape;
    if (style === 0) hairShape = `<path d="M14 34c-2-14 6-22 18-22s20 8 18 22c-2-6-6-10-10-11-4 4-12 6-18 5-4 1-6 3-8 6z" fill="${hair}"/><path d="M14 34c-1 8 0 16 3 22l3-20z" fill="${hair}"/><path d="M50 34c1 8 0 16-3 22l-3-20z" fill="${hair}"/>`;
    else if (style === 1) hairShape = `<path d="M13 33c-1-13 7-21 19-21s20 8 19 21c-3-5-8-8-12-8l-2-5-3 5c-6 0-15 2-21 8z" fill="${hair}"/>`;
    else if (style === 2) hairShape = `<path d="M12 36c-2-15 7-24 20-24s22 9 20 24c-2-4-5-7-8-8-6 2-16 2-24 0-3 1-6 4-8 8z" fill="${hair}"/><circle cx="14" cy="22" r="6" fill="${hair}"/><circle cx="50" cy="22" r="6" fill="${hair}"/>`;
    else hairShape = `<path d="M14 32c0-12 8-20 18-20s18 8 18 20c-5-3-9-8-10-12-4 6-14 10-26 12z" fill="${hair}"/><path d="M13 32c-1 10 1 20 6 26l2-24z" fill="${hair}"/><path d="M51 32c1 10-1 20-6 26l-2-24z" fill="${hair}"/>`;
    const accs = [
      `<path d="M45 16l2.5 4 4 1-3 3 1 4-4.5-2-4 2 .8-4-3-3 4-1z" fill="#F2C46D"/>`,
      `<path d="M44 15h8l2.5 3.5-6.5 7.5-6.5-7.5z" fill="#BFE3F0" stroke="#7FB2C9" stroke-width=".8"/>`,
      `<path d="M10 34a22 22 0 0 1 44 0" stroke="${P.matcha}" stroke-width="3.5" fill="none"/><rect x="6" y="31" width="7" height="11" rx="3.5" fill="${P.matcha}"/><rect x="51" y="31" width="7" height="11" rx="3.5" fill="${P.matcha}"/>`,
      `<path d="M40 14c3-3 7-2 8 1-3 0-5 1-8-1z" fill="#83AA75"/><path d="M40 14c-1-4 1-7 4-8 0 3-1 5-4 8z" fill="#9DC08B"/>`
    ][acc];
    return `<svg class="ava-svg" viewBox="0 0 64 64" width="${size}" height="${size}"><rect width="64" height="64" fill="${bg}"/><path d="M20 64c0-9 5-14 12-14s12 5 12 14z" fill="${['#3B5C48', '#7A6A55', '#4E5F6E', '#6E5B66'][seed % 4]}"/><ellipse cx="32" cy="36" rx="15" ry="15.5" fill="${skin}"/>${hairShape}<ellipse cx="26" cy="38" rx="1.9" ry="2" fill="#3A2E2A"/><ellipse cx="38" cy="38" rx="1.9" ry="2" fill="#3A2E2A"/><circle cx="26.6" cy="37.2" r=".6" fill="#fff"/><circle cx="38.6" cy="37.2" r=".6" fill="#fff"/><path d="M29.5 44.5q2.5 2 5 0" stroke="#C9776A" stroke-width="1.3" fill="none" stroke-linecap="round"/>${accs}</svg>`;
  }

  /* --- 钻石吉祥物「小克拉」（原创：带耳机的钻石精灵） --- */
  function mascot(size = 120, mood = 'happy') {
    return `<svg class="mascot" viewBox="0 0 120 120" width="${size}" height="${size}">
      <ellipse cx="60" cy="110" rx="30" ry="5" fill="#496E50" opacity=".12"/>
      <path d="M30 40h60l16 22-46 44-46-44z" fill="url(#mg1)" stroke="#9CC3D6" stroke-width="1.5"/>
      <path d="M14 62h92M44 40l-8 22 24 44M76 40l8 22-24 44M44 40l16 22 16-22" stroke="#fff" stroke-width="1.2" opacity=".75" fill="none"/>
      <path d="M38 44l-4 12" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>
      <path d="M22 54a38 38 0 0 1 76 0" stroke="#83AA75" stroke-width="5" fill="none" stroke-linecap="round"/>
      <rect x="12" y="50" width="12" height="20" rx="6" fill="#83AA75"/><rect x="96" y="50" width="12" height="20" rx="6" fill="#83AA75"/>
      <rect x="15" y="54" width="6" height="12" rx="3" fill="#F5C9AB"/><rect x="99" y="54" width="6" height="12" rx="3" fill="#F5C9AB"/>
      <ellipse cx="50" cy="70" rx="3.2" ry="${mood === 'sleep' ? 1 : 4}" fill="#2F4733"/><ellipse cx="70" cy="70" rx="3.2" ry="${mood === 'sleep' ? 1 : 4}" fill="#2F4733"/>
      <circle cx="51" cy="68.5" r="1.1" fill="#fff"/><circle cx="71" cy="68.5" r="1.1" fill="#fff"/>
      <ellipse cx="43" cy="78" rx="5" ry="2.6" fill="#F5A9A0" opacity=".6"/><ellipse cx="77" cy="78" rx="5" ry="2.6" fill="#F5A9A0" opacity=".6"/>
      <path d="M55 78q5 5 10 0" stroke="#2F4733" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M96 22l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#F2C46D"/><circle cx="22" cy="28" r="2" fill="#BFD3A1"/><circle cx="104" cy="44" r="1.5" fill="#F5C9AB"/>
      <defs><linearGradient id="mg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2FBFF"/><stop offset=".55" stop-color="#D3ECF5"/><stop offset="1" stop-color="#BFE0D2"/></linearGradient></defs></svg>`;
  }
  function logoDiamond(size = 28) {
    return `<svg viewBox="0 0 32 32" width="${size}" height="${size}"><path d="M8 6h16l6 8-14 16L2 14z" fill="#E6F4F1" stroke="#83AA75" stroke-width="1.6" stroke-linejoin="round"/><path d="M2 14h28M12 6l-2 8 6 16M20 6l2 8-6 16M12 6l4 8 4-8" stroke="#83AA75" stroke-width="1.1" fill="none" stroke-linejoin="round"/></svg>`;
  }

  /* --- 礼物插画 --- */
  const GIFT_ART = {
    star: `<path d="M32 8l7 15 16 2-12 11 3 16-14-8-14 8 3-16L9 25l16-2z" fill="#F7D774" stroke="#E2B53E" stroke-width="2" stroke-linejoin="round"/><circle cx="27" cy="28" r="2" fill="#5B4A2A"/><circle cx="37" cy="28" r="2" fill="#5B4A2A"/><path d="M29 34q3 3 6 0" stroke="#5B4A2A" stroke-width="1.6" fill="none"/>`,
    clover: `<g fill="#8CC47A" stroke="#5E9A50" stroke-width="1.5"><circle cx="24" cy="24" r="10"/><circle cx="40" cy="24" r="10"/><circle cx="24" cy="38" r="10"/><circle cx="40" cy="38" r="10"/></g><path d="M32 32q6 14 2 26" stroke="#5E9A50" stroke-width="3" fill="none"/>`,
    wand: `<rect x="29" y="30" width="6" height="28" rx="3" fill="#E9D7F5" stroke="#B79AD1" stroke-width="1.5"/><path d="M20 12h24l8 10-20 18-20-18z" fill="#DFF1FA" stroke="#88BBD3" stroke-width="2" stroke-linejoin="round"/><path d="M12 22h40M26 12l-2 10 8 18M38 12l2 10-8 18" stroke="#fff" stroke-width="1.4" fill="none"/><circle cx="50" cy="8" r="2" fill="#F2C46D"/><circle cx="12" cy="12" r="1.5" fill="#F5C9AB"/>`,
    heart: `<path d="M32 46S12 34 12 21a10 10 0 0 1 20-3 10 10 0 0 1 20 3c0 13-20 25-20 25z" fill="#F59FA8" stroke="#E07A86" stroke-width="2"/><path d="M20 20q2-5 7-5" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M32 46q-3 6 0 14" stroke="#B9A08C" stroke-width="1.5" fill="none"/>`,
    cake: `<rect x="12" y="34" width="40" height="20" rx="4" fill="#F8D6C0" stroke="#E2A884" stroke-width="1.8"/><rect x="17" y="22" width="30" height="14" rx="4" fill="#FCE9DC" stroke="#E2A884" stroke-width="1.8"/><path d="M12 42q5 4 10 0t10 0 10 0 10 0" stroke="#fff" stroke-width="3" fill="none"/><rect x="30" y="12" width="4" height="10" rx="2" fill="#BFD3A1"/><path d="M32 6q3 3 0 6-3-3 0-6z" fill="#F2C46D"/><circle cx="24" cy="28" r="2" fill="#F59FA8"/><circle cx="40" cy="28" r="2" fill="#83AA75"/>`,
    ring: `<circle cx="32" cy="40" r="14" fill="none" stroke="#E8C77A" stroke-width="5"/><path d="M24 12h16l6 8-14 14-14-14z" fill="#E2F4FB" stroke="#7FB2C9" stroke-width="2" stroke-linejoin="round"/><path d="M18 20h28M28 12l-2 8 6 14M36 12l2 8-6 14" stroke="#fff" stroke-width="1.3" fill="none"/>`,
    headset: `<path d="M14 36a18 18 0 0 1 36 0" stroke="#83AA75" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="8" y="32" width="12" height="18" rx="6" fill="#83AA75"/><rect x="44" y="32" width="12" height="18" rx="6" fill="#83AA75"/><rect x="11" y="36" width="6" height="10" rx="3" fill="#F5C9AB"/><rect x="47" y="36" width="6" height="10" rx="3" fill="#F5C9AB"/><path d="M28 14h8l3 4-7 7-7-7z" fill="#E2F4FB" stroke="#7FB2C9" stroke-width="1.5"/>`,
    firework: `<g stroke-width="3" stroke-linecap="round"><path d="M32 32 32 8M32 32 52 18M32 32 56 36M32 32 46 54M32 32 18 54M32 32 8 36M32 32 12 18" stroke="#F59FA8"/><path d="M32 32 42 10M32 32 22 10M32 32 54 46M32 32 10 46" stroke="#F2C46D"/></g><circle cx="32" cy="32" r="5" fill="#fff" stroke="#E2B53E" stroke-width="2"/>`,
    castle: `<rect x="12" y="28" width="40" height="28" rx="2" fill="#EFE3F7" stroke="#B79AD1" stroke-width="1.8"/><rect x="8" y="20" width="12" height="36" rx="2" fill="#E3D3F0" stroke="#B79AD1" stroke-width="1.8"/><rect x="44" y="20" width="12" height="36" rx="2" fill="#E3D3F0" stroke="#B79AD1" stroke-width="1.8"/><path d="M6 20l8-10 8 10zM42 20l8-10 8 10z" fill="#F59FA8"/><path d="M24 28l8-14 8 14z" fill="#F5C9AB"/><path d="M27 56v-9a5 5 0 0 1 10 0v9z" fill="#B79AD1"/><circle cx="50" cy="8" r="2" fill="#F2C46D"/>`,
    car: `<path d="M8 40l6-12h28l10 12h4a2 2 0 0 1 2 2v6H6v-6a2 2 0 0 1 2-2z" fill="#F2DDF0" stroke="#C69AC0" stroke-width="2" stroke-linejoin="round"/><path d="M18 30h10v10H14zM31 30h10l8 10H31z" fill="#DFF1FA"/><circle cx="18" cy="49" r="5" fill="#6C6070"/><circle cx="46" cy="49" r="5" fill="#6C6070"/><circle cx="18" cy="49" r="2" fill="#fff"/><circle cx="46" cy="49" r="2" fill="#fff"/><path d="M52 18l1.5 3.5 3.5 1-3 2.5 1 3.5-3-2-3 2 1-3.5-3-2.5 3.5-1z" fill="#F2C46D"/>`,
    jet: `<path d="M6 38l44-14c6-2 10 1 8 5L18 44H8z" fill="#F4F6FA" stroke="#9AA9C0" stroke-width="2" stroke-linejoin="round"/><path d="M28 32l-6-16h6l12 12zM24 42l-2 10h6l8-12z" fill="#CFE0F0" stroke="#9AA9C0" stroke-width="1.5"/><path d="M40 28h3M45 27h3" stroke="#7FB2C9" stroke-width="2.4" stroke-linecap="round"/>`,
    yacht: `<path d="M6 40h52l-8 12H14z" fill="#F4F6FA" stroke="#7FB2C9" stroke-width="2" stroke-linejoin="round"/><path d="M16 40V30h26l8 10z" fill="#DFF1FA" stroke="#7FB2C9" stroke-width="1.8"/><path d="M22 30v-8h14l4 8" fill="#fff" stroke="#7FB2C9" stroke-width="1.6"/><path d="M4 56q7-4 14 0t14 0 14 0 14 0" stroke="#8FC6E8" stroke-width="2.5" fill="none"/>`
  };
  function giftArt(art, size = 48) { if (art && art.startsWith('asset:')) return `<span class="gift-slot" style="width:${size}px;height:${size}px"><img src="${art.slice(6)}" alt="" loading="lazy" draggable="false" onerror="this.parentNode.classList.add('empty');this.remove()"></span>`; if (art && art.startsWith('img:')) return `<img class="gift-svg gift-img" src="${art.slice(4)}" width="${size}" height="${size}" alt="" loading="lazy" draggable="false">`; return `<svg class="gift-svg" viewBox="0 0 64 64" width="${size}" height="${size}">${GIFT_ART[art] || GIFT_ART.star}</svg>`; }

  /* --- 房间封面 & 照片插画 --- */
  /* 房间封面：克制的夜景 / 暮色风景（6 套配色），线条金钻点缀 */
  const COVER = [
    ['#1E3B2C', '#3E6E52', '#E9C98A', '#2A4B3A', '#183126'], ['#3A2E2A', '#9A5E4A', '#F3C58E', '#5A4034', '#2E2420'],
    ['#2A2440', '#5E4C78', '#E8B8C8', '#3A3150', '#211C32'], ['#16323A', '#2F6170', '#BFE0D8', '#244A52', '#14282E'],
    ['#2E3A24', '#6E7A44', '#F2D79A', '#465230', '#232C1A'], ['#121E33', '#24406A', '#9FE8C8', '#1E3354', '#0F1828']
  ];
  function cover(i, w = 160, h = 100) {
    const [top, mid, glow, far, near] = COVER[i % COVER.length]; const k = i % COVER.length;
    const sx = 30 + (k * 23) % 100;
    const stars = [[12, 10], [40, 18], [70, 8], [118, 14], [146, 22], [96, 26]].map(([x, y], j) => `<circle cx="${(x + k * 17) % 160}" cy="${y}" r="${j % 2 ? .5 : .8}" opacity=".7"/>`).join('');
    return `<svg class="cover-svg" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><defs><linearGradient id="cv${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".62" stop-color="${mid}"/><stop offset=".64" stop-color="${far}"/><stop offset="1" stop-color="${near}"/></linearGradient><radialGradient id="cg${k}" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="${glow}" stop-opacity=".75"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs>
      <rect width="160" height="100" fill="url(#cv${k})"/><ellipse cx="${sx + 30}" cy="62" rx="70" ry="26" fill="url(#cg${k})"/>
      <g fill="#fff">${stars}</g>
      <path d="M${128 - k * 9} 14a7 7 0 1 0 6 10 5.6 5.6 0 1 1-6-10z" fill="#FFF3D6" opacity=".9"/>
      <path d="M0 62l18-9 14 5 20-12 22 14 16-7 24 10 18-11 28 10v2H0z" fill="${far}"/>
      <path d="M0 64l26-6 22 5 30-7 26 6 24-5 32 7v3H0z" fill="${near}" opacity=".9"/>
      <g stroke="${glow}" stroke-linecap="round" opacity=".45"><path d="M${sx + 18} 72h24M${sx + 10} 80h40M${sx + 22} 88h16"/></g>
      <g transform="translate(72 26)" fill="none" stroke="#E9CF8A" stroke-width=".9" stroke-linejoin="round" opacity=".85"><path d="M4 0h8l4 5-8 10L0 5z"/><path d="M0 5h16M6 0 5 5l3 10M10 0l1 5-3 10"/></g></svg>`;
  }
  const PHOTO = {
    beach: `<rect width="100" height="100" fill="#BFE3F0"/><circle cx="74" cy="30" r="12" fill="#FCE7B5"/><path d="M0 60q25-6 50 0t50 0v40H0z" fill="#7FC4DC"/><path d="M0 76q30-8 60 0t40-2v26H0z" fill="#F7E3C4"/>`,
    palm: `<rect width="100" height="100" fill="#DDF0F6"/><path d="M0 78h100v22H0z" fill="#F4E2C6"/><path d="M58 80q-2-30 4-48" stroke="#8B6B4A" stroke-width="4" fill="none"/><g fill="#6FAE6A"><path d="M62 32q-20-10-32 4 16-6 32-4z"/><path d="M62 32q20-12 30 4-14-6-30-4z"/><path d="M62 32q-6-18 6-24-2 12-6 24z"/><path d="M62 32q-18 6-22 22 10-14 22-22z"/></g>`,
    sunset: `<defs><linearGradient id="ss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9C7A4"/><stop offset="1" stop-color="#F7E5C4"/></linearGradient></defs><rect width="100" height="100" fill="url(#ss)"/><circle cx="50" cy="62" r="16" fill="#F6A27E"/><path d="M0 64h100v36H0z" fill="#8FB7C9"/><path d="M10 72h30M55 78h35M25 86h40" stroke="#F9D9C2" stroke-width="2"/>`,
    coffee: `<rect width="100" height="100" fill="#F6EBDD"/><rect x="30" y="34" width="36" height="44" rx="6" fill="#fff" stroke="#D9C2A5" stroke-width="2"/><rect x="34" y="44" width="28" height="30" rx="4" fill="#C69C72"/><path d="M66 46q12 0 10 12t-10 8" stroke="#D9C2A5" stroke-width="3" fill="none"/><path d="M40 22q4 4 0 8M50 20q4 4 0 8" stroke="#BFD3A1" stroke-width="2" fill="none"/>`
  };
  function photo(art) { return `<svg class="photo-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">${PHOTO[art] || PHOTO.beach}</svg>`; }

  /* --- 徽章 --- */
  function badgeArt(icon, color = '#83AA75', size = 56) {
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}"><path d="M32 4l24 10v18c0 14-10 24-24 28C18 56 8 46 8 32V14z" fill="${color}" opacity=".18"/><path d="M32 8l20 8v16c0 12-8 20-20 24-12-4-20-12-20-24V16z" fill="#fff" stroke="${color}" stroke-width="2"/><g transform="translate(20 20) scale(1)" stroke="${color}" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[{ sprout: 'feed', heart: 'heart', shield: 'shield', home: 'home', crown: 'crown', diamond: 'diamond', gift: 'gift' }[icon] || 'star']}</g></svg>`;
  }

  /* --- 个人主页插画横幅（原创：晚霞、月亮、花枝、灯笼） --- */
  function heroBanner() {
    const blossom = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-7" rx="5" ry="7.5" fill="#FBE3EA" stroke="#F2BACB" stroke-width=".8" transform="rotate(${a})"/>`).join('')}<circle r="3" fill="#F2C46D"/></g>`;
    return `<svg class="hero-svg" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
      <defs><linearGradient id="hsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9F95CF"/><stop offset=".45" stop-color="#D9B5D3"/><stop offset=".8" stop-color="#F7D2BE"/><stop offset="1" stop-color="#FBE8CF"/></linearGradient>
        <radialGradient id="hglow" cx=".72" cy=".2" r=".5"><stop offset="0" stop-color="#FFF6D8" stop-opacity=".8"/><stop offset="1" stop-color="#FFF6D8" stop-opacity="0"/></radialGradient>
        <radialGradient id="hlamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFE7A3"/><stop offset="1" stop-color="#FFE7A3" stop-opacity="0"/></radialGradient></defs>
      <rect width="1200" height="300" fill="url(#hsky)"/><rect width="1200" height="300" fill="url(#hglow)"/>
      <g fill="#fff" opacity=".55"><ellipse cx="300" cy="190" rx="120" ry="26"/><ellipse cx="390" cy="176" rx="80" ry="22"/><ellipse cx="760" cy="222" rx="150" ry="30"/><ellipse cx="880" cy="206" rx="90" ry="24"/><ellipse cx="1080" cy="240" rx="140" ry="28"/></g>
      <path d="M898 58a34 34 0 1 0 30 50 28 28 0 1 1-30-50z" fill="#FFF4D2"/>
      <g fill="#fff">${[[120, 40], [520, 30], [640, 70], [980, 120], [1120, 60], [760, 30], [420, 90]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 1.6 : 2.4}" opacity=".85"/>`).join('')}</g>
      <path d="M0 300V250q160-40 330-10t360-6 330 0 180 6v60z" fill="#F7E6CE" opacity=".8"/>
      <g stroke="#6B5A3E" stroke-width="2" fill="none"><path d="M70 0v70"/><path d="M200 0v40"/></g>
      <circle cx="70" cy="100" r="46" fill="url(#hlamp)"/><circle cx="200" cy="66" r="34" fill="url(#hlamp)"/>
      <g><path d="M56 70h28l-4 8H60z" fill="#3B3020"/><rect x="58" y="78" width="24" height="34" rx="4" fill="#FFD98A" stroke="#6B5A3E" stroke-width="2"/><path d="M56 112h28l-4 8H60z" fill="#3B3020"/></g>
      <g><path d="M190 40h20l-3 6h-14z" fill="#3B3020"/><rect x="191" y="46" width="18" height="26" rx="3" fill="#FFD98A" stroke="#6B5A3E" stroke-width="1.6"/><path d="M190 72h20l-3 6h-14z" fill="#3B3020"/></g>
      <g stroke="#7A5F45" stroke-width="5" fill="none" stroke-linecap="round"><path d="M1200 20q-120 10-220 70"/><path d="M1090 40q-30 30-40 70"/></g>
      <g fill="#7FA66A">${[[1150, 18, -20], [1080, 46, 30], [1020, 70, -10], [1060, 96, 60], [990, 92, 20], [1180, 50, 40]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="6" transform="rotate(${r} ${x} ${y})"/>`).join('')}</g>
      ${blossom(1120, 30, 1.2)}${blossom(1040, 62)}${blossom(1000, 86, .9)}${blossom(1060, 110, 1.1)}${blossom(1170, 70, .9)}${blossom(965, 100, .7)}
      <g fill="#5E7F4E" opacity=".9">${[[10, 10, 40], [40, 4, -20], [250, 8, 30], [140, 6, -40]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="16" ry="6" transform="rotate(${r} ${x} ${y})"/>`).join('')}</g>
      <g transform="translate(560 150)" opacity=".75"><path d="M10 0h20l8 10-18 22L0 10z" fill="#F4FBFF" stroke="#C9B37A" stroke-width="1.4"/><path d="M0 10h38" stroke="#fff"/></g></svg>`;
  }
  /* --- 礼物展馆：玻璃罩展台 --- */

  /* 正式徽章图优先；图片缺失时回退到程序绘制的 SVG */
  const artOr = (src, svg, size) => `<span class="wb-art" style="width:${size}px;height:${Math.round(size * .9)}px"><img src="${src}" alt="" draggable="false" onerror="var t=this.nextElementSibling;this.replaceWith(t.content.cloneNode(true));t.remove()"><template>${svg}</template></span>`;
  /* 财富等级徽章（程序绘制，等级数字动态渲染；正式徽章素材提供后可替换） */
  const WB = [null, ['#2E8B57', '#7DDB9A', '#E9FFEF'], ['#2F6FB8', '#8EC8FF', '#EAF6FF'], ['#7246B8', '#C9A2FF', '#F5EDFF'], ['#B07A1E', '#FFD27A', '#FFF6DF'], ['#C23E7A', '#FF9CC8', '#FFEAF3']];
  function wealthBadge(level, size = 64, opt = {}) {
    if (!level) return '';
    const t = Math.min(5, Math.ceil(level / 20)); const [d, m, l] = WB[t]; const id = 'wb' + t + '_' + Math.random().toString(36).slice(2, 6);
    const sub = (level - 1) % 20; // 每阶段内细节递增
    const wing = t >= 2 || sub >= 10 ? `<g opacity=".95"><path d="M30 46 C14 40 6 28 4 16 C14 22 22 24 30 30 Z" fill="url(#${id}w)"/><path d="M70 46 C86 40 94 28 96 16 C86 22 78 24 70 30 Z" fill="url(#${id}w)"/>${t >= 3 ? `<path d="M28 54 C12 52 4 44 0 34 C10 38 20 40 30 42 Z" fill="url(#${id}w)" opacity=".8"/><path d="M72 54 C88 52 96 44 100 34 C90 38 80 40 70 42 Z" fill="url(#${id}w)" opacity=".8"/>` : ''}</g>` : `<path d="M26 60 C18 50 18 36 24 26" stroke="${m}" stroke-width="3" fill="none"/><path d="M74 60 C82 50 82 36 76 26" stroke="${m}" stroke-width="3" fill="none"/>`;
    const crown = t >= 4 ? `<path d="M38 14 L42 4 L47 11 L50 1 L53 11 L58 4 L62 14 Z" fill="url(#${id}c)" stroke="${d}" stroke-width=".8"/>` : t >= 2 ? `<path d="M50 4 L54 12 L50 15 L46 12 Z" fill="${l}" stroke="${m}" stroke-width="1"/>` : '';
    const halo = t === 5 ? `<ellipse cx="50" cy="6" rx="22" ry="4" fill="none" stroke="${l}" stroke-width="1.6" opacity=".9"/>` : '';
    const gems = t >= 3 ? `<path d="M14 66 l4 -7 l4 7 l-4 5 z" fill="${m}"/><path d="M78 66 l4 -7 l4 7 l-4 5 z" fill="${m}"/>` : '';
    const svg = `<svg class="wb-svg" viewBox="0 0 100 92" width="${size}" height="${size * .92}" aria-hidden="true"><defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></linearGradient>
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="${l}"/><stop offset="1" stop-color="${m}"/></linearGradient>
      <linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${l}"/><stop offset="1" stop-color="${m}"/></linearGradient>
      <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1C4"/><stop offset="1" stop-color="#D9A93E"/></linearGradient></defs>
      ${halo}${wing}${gems}<path d="M50 12 L76 22 L74 52 C72 66 62 74 50 80 C38 74 28 66 26 52 L24 22 Z" fill="url(#${id}s)" stroke="#F6E2A6" stroke-width="2.2"/>
      <path d="M50 18 L70 26 L68 51 C66 62 59 69 50 74 C41 69 34 62 32 51 L30 26 Z" fill="none" stroke="${l}" stroke-opacity=".55" stroke-width="1"/>
      <g transform="translate(50 46)"><path d="M-15 -6 L-8 -14 L8 -14 L15 -6 L0 14 Z" fill="url(#${id}g)" stroke="#fff" stroke-width="1.2"/><path d="M-15 -6 L15 -6 M-8 -14 L-4 -6 L0 14 M8 -14 L4 -6 L0 14 M-4 -6 L0 -14 L4 -6" stroke="#fff" stroke-opacity=".7" stroke-width=".9" fill="none"/></g>${crown}</svg>`;
    const art = artOr('assets/badges/wb_t' + t + '.webp', svg, size);
    if (opt.svgOnly) return art;
    return `<span class="wbadge t${t} ${opt.cls || ''}" title="Lv.${level}">${art}<b>Lv.${level}</b></span>`;
  }
  /* 昵称旁小型财富徽章 */
  function wealthPill(level) { if (!level) return '<span class="wpill t0">Lv.0</span>'; const t = Math.min(5, Math.ceil(level / 20)); return `<span class="wpill t${t}">${wealthBadge(level, 18, { svgOnly: true })}<b>${level}</b></span>`; }

  /* 魅力等级徽章：爱心钻石（每 20 级换色系，等级数字动态渲染） */
  const CB = [null, ['#D9578F', '#FFB3CF', '#FFF0F6'], ['#7E4FC9', '#CDB0FF', '#F6EEFF'], ['#C21F4E', '#FF7A99', '#FFE6EC'], ['#B07F25', '#F3D38A', '#FFF7E3'], ['#4664D0', '#A6C2FF', '#EEF4FF']];
  function charmBadge(level, size = 64, opt = {}) {
    if (!level) return '';
    const t = Math.min(5, Math.ceil(level / 20)); const [d, m, l] = CB[t]; const id = 'cb' + t + '_' + Math.random().toString(36).slice(2, 6);
    const wing = `<path d="M30 44 C14 40 5 28 3 15 C13 22 22 25 31 31 Z" fill="url(#${id}w)"/><path d="M70 44 C86 40 95 28 97 15 C87 22 78 25 69 31 Z" fill="url(#${id}w)"/>${t >= 3 ? `<path d="M29 52 C13 51 4 43 0 33 C10 37 20 39 30 41 Z" fill="url(#${id}w)" opacity=".8"/><path d="M71 52 C87 51 96 43 100 33 C90 37 80 39 70 41 Z" fill="url(#${id}w)" opacity=".8"/>` : ''}`;
    const crown = t >= 4 ? `<path d="M39 13 L43 3 L47 10 L50 0 L53 10 L57 3 L61 13 Z" fill="url(#${id}c)" stroke="#9C7A2A" stroke-width=".7"/>` : t >= 2 ? `<path d="M50 3 L54 11 L50 14 L46 11 Z" fill="${l}" stroke="${m}"/>` : '';
    const rainbow = t === 5 ? `<path d="M50 20 C40 8 22 12 22 30 C22 46 40 58 50 70 C60 58 78 46 78 30 C78 12 60 8 50 20 Z" fill="none" stroke="url(#${id}r)" stroke-width="2.4" opacity=".8"/>` : '';
    const svg = `<svg class="wb-svg" viewBox="0 0 100 86" width="${size}" height="${size * .86}" aria-hidden="true"><defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></linearGradient>
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="${l}"/><stop offset="1" stop-color="${m}"/></linearGradient>
      <linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${m}"/></linearGradient>
      <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1C4"/><stop offset="1" stop-color="#D9A93E"/></linearGradient>
      <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB3CF"/><stop offset=".35" stop-color="#FFE7A3"/><stop offset=".7" stop-color="#A8E6CF"/><stop offset="1" stop-color="#A6C2FF"/></linearGradient></defs>
      ${wing}${rainbow}<path d="M50 22 C42 10 26 13 26 30 C26 44 41 55 50 66 C59 55 74 44 74 30 C74 13 58 10 50 22 Z" fill="url(#${id}s)" stroke="#F6E2A6" stroke-width="2.2"/>
      <path d="M50 28 C44 20 34 22 34 32 C34 41 43 49 50 57 C57 49 66 41 66 32 C66 22 56 20 50 28 Z" fill="url(#${id}g)" opacity=".9"/><path d="M38 31 L50 57 L62 31 M42 25 L50 34 L58 25" stroke="#fff" stroke-opacity=".7" stroke-width="1" fill="none"/>${crown}</svg>`;
    const art = artOr('assets/badges/cb_t' + t + '.webp', svg, size);
    if (opt.svgOnly) return art;
    return `<span class="wbadge cbadge c${t} ${opt.cls || ''}" title="Lv.${level}">${art}<b>Lv.${level}</b></span>`;
  }
  function charmPill(level) { if (!level) return '<span class="wpill cpill c0">♡0</span>'; const t = Math.min(5, Math.ceil(level / 20)); return `<span class="wpill cpill c${t}">${charmBadge(level, 18, { svgOnly: true })}<b>${level}</b></span>`; }
  function giftDome(art, size = 92) {
    return `<svg class="dome-svg" viewBox="0 0 100 120" width="${size}" height="${size * 1.2}">
      <defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".3" stop-color="#fff" stop-opacity=".08"/><stop offset=".8" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".35"/></linearGradient>
        <linearGradient id="dp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3DFA6"/><stop offset="1" stop-color="#B98F3E"/></linearGradient></defs>
      <ellipse cx="50" cy="104" rx="40" ry="8" fill="#000" opacity=".25"/>
      <path d="M12 96h76l-4 12H16z" fill="url(#dp)"/><rect x="10" y="90" width="80" height="8" rx="4" fill="#E9CF8A"/>
      <circle cx="50" cy="62" r="26" fill="#FFF3C9" opacity=".35"/>
      ${art && (art.startsWith('img:') || art.startsWith('asset:')) ? `<image href="${art.startsWith('asset:') ? art.slice(6) : art.slice(4)}" x="16" y="28" width="68" height="68" preserveAspectRatio="xMidYMid meet"/>` : `<g transform="translate(22 34) scale(.875)">${GIFT_ART[art] || GIFT_ART.star}</g>`}
      <path d="M16 90V46a34 34 0 0 1 68 0v44" fill="url(#dg)" stroke="#fff" stroke-opacity=".7" stroke-width="1.5"/>
      <path d="M24 44a26 26 0 0 1 14-20" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".8"/>
      <circle cx="50" cy="10" r="3" fill="#E9CF8A"/></svg>`;
  }

  /* --- 新礼物插画 --- */
  Object.assign(GIFT_ART, {
    butterfly: `<g stroke="#9C7BC9" stroke-width="1.5"><path d="M32 30C22 12 6 12 8 26c1 9 12 12 24 6z" fill="#D9C8F2"/><path d="M32 30C42 12 58 12 56 26c-1 9-12 12-24 6z" fill="#C7E4F5"/><path d="M32 32C22 38 12 48 18 54c6 5 12-6 14-18z" fill="#F4C8DD"/><path d="M32 32c10 6 20 16 14 22-6 5-12-6-14-18z" fill="#E9D8F7"/></g><rect x="30.5" y="22" width="3" height="24" rx="1.5" fill="#6C55A8"/><path d="M31 22q-4-8-8-9M33 22q4-8 8-9" stroke="#6C55A8" stroke-width="1.3" fill="none"/><circle cx="16" cy="22" r="2.5" fill="#fff" opacity=".8"/><circle cx="48" cy="22" r="2.5" fill="#fff" opacity=".8"/>`,
    rose: `<path d="M24 58l8-22 8 22z" fill="#F7E3C9" stroke="#D9B565" stroke-width="1.5"/><path d="M32 36v-6" stroke="#5E9A50" stroke-width="2"/>${[[22, 24], [42, 24], [32, 16], [26, 34], [38, 34]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="8" fill="#F4A9B8" stroke="#E07A86" stroke-width="1.2"/><path d="M-4 0a4 4 0 0 1 8 0M-2 2a2.5 2.5 0 0 0 5-1" stroke="#E07A86" stroke-width="1.1" fill="none"/></g>`).join('')}<path d="M14 30q-4 4 0 8M50 30q4 4 0 8" stroke="#83AA75" stroke-width="3" fill="none"/>`,
    cat: `<path d="M14 30l4-14 9 9h10l9-9 4 14v16c0 8-8 12-18 12S14 54 14 46z" fill="#fff" stroke="#E2B8B8" stroke-width="1.6"/><path d="M18 18l6 7M46 18l-6 7" stroke="#F4A9B8" stroke-width="3" stroke-linecap="round"/><ellipse cx="25" cy="36" rx="2.2" ry="3" fill="#3A2E2A"/><ellipse cx="39" cy="36" rx="2.2" ry="3" fill="#3A2E2A"/><path d="M30 42q2 2 4 0" stroke="#C9776A" stroke-width="1.4" fill="none"/><ellipse cx="21" cy="41" rx="3" ry="1.8" fill="#F4A9A0" opacity=".6"/><ellipse cx="43" cy="41" rx="3" ry="1.8" fill="#F4A9A0" opacity=".6"/><path d="M24 12l3-7 5 5 5-5 3 7z" fill="#F2C46D" stroke="#C9A24B" stroke-width="1"/><circle cx="32" cy="9" r="1.6" fill="#BFE3F0"/><path d="M22 50h20" stroke="#F4A9B8" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="52" r="3" fill="#F2C46D"/>`,
    moon: `<path d="M38 8a24 24 0 1 0 18 34A20 20 0 1 1 38 8z" fill="#F6E2A6" stroke="#D9B565" stroke-width="1.8"/><circle cx="24" cy="40" r="3" fill="#E9CF8A"/><circle cx="32" cy="50" r="2" fill="#E9CF8A"/><path d="M48 14l1.5 3.5 3.5 1-3 2.5 1 3.5-3-2-3 2 1-3.5-3-2.5 3.5-1z" fill="#fff"/><circle cx="54" cy="30" r="1.5" fill="#fff"/>`
  });
  /* --- 夜景湖面横幅（极光、远山、湖面、月亮、樱花枝） --- */
  function nightBanner() {
    const blossom = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-6.5" rx="4.6" ry="7" fill="#FBE6EE" stroke="#F0B9CB" stroke-width=".7" transform="rotate(${a})"/>`).join('')}<circle r="2.6" fill="#F2C46D"/></g>`;
    const branch = (flip) => `<g ${flip ? 'transform="translate(1200 0) scale(-1 1)"' : ''}><path d="M0 30q120 0 230 60M90 40q20 30 70 40M170 70q30-10 60-40" stroke="#5B4636" stroke-width="5" fill="none" stroke-linecap="round"/>${[[40, 26, 1.3], [80, 40, 1], [120, 34, 1.2], [150, 62, 1], [190, 70, 1.3], [215, 46, 1], [100, 60, .9], [60, 50, .8], [230, 88, 1.1], [20, 40, .9], [140, 86, .8], [175, 40, .9]].map(([x, y, s]) => blossom(x, y, s)).join('')}</g>`;
    return `<svg class="hero-svg" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
      <defs><linearGradient id="nsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14262E"/><stop offset=".45" stop-color="#22434A"/><stop offset=".72" stop-color="#5D7A78"/><stop offset="1" stop-color="#C9B8A0"/></linearGradient>
        <linearGradient id="nlake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7F9A92"/><stop offset="1" stop-color="#E8DCC4"/></linearGradient>
        <filter id="nblur"><feGaussianBlur stdDeviation="14"/></filter></defs>
      <rect width="1200" height="320" fill="url(#nsky)"/>
      <g filter="url(#nblur)" opacity=".75"><path d="M220 150q200-120 420-60t420-40" stroke="#5FE0A8" stroke-width="36" fill="none"/><path d="M300 120q180-90 380-30t360-50" stroke="#9AF0C8" stroke-width="16" fill="none" opacity=".7"/></g>
      <g fill="#fff">${Array.from({ length: 34 }, (_, i) => `<circle cx="${(i * 137) % 1200}" cy="${(i * 53) % 130 + 6}" r="${i % 3 ? 1 : 1.8}" opacity="${.4 + (i % 4) * .15}"/>`).join('')}</g>
      <path d="M840 52a30 30 0 1 0 26 44 24 24 0 1 1-26-44z" fill="#FFF6D8"/><circle cx="830" cy="80" r="46" fill="#FFF6D8" opacity=".08"/>
      <path d="M0 210l90-50 70 30 110-70 120 80 90-40 140 60 110-70 130 70 100-40 120 60 120-30v60H0z" fill="#2C4A4C"/>
      <path d="M0 222l140-30 120 26 160-36 150 34 140-28 170 30 150-22 170 28v20H0z" fill="#3E5F5C"/>
      <rect y="236" width="1200" height="84" fill="url(#nlake)"/>
      <g stroke="#FFF6D8" stroke-linecap="round" opacity=".55"><path d="M800 250h60M780 262h100M810 276h50M770 290h120"/></g>
      <g stroke="#B6E9CF" opacity=".25" stroke-width="3"><path d="M300 248h200M560 258h160M380 270h140"/></g>
      ${branch(false)}${branch(true)}
      <g transform="translate(1010 196)" opacity=".9"><path d="M0 40V14l24-14 24 14v26" fill="#3B3A33"/><path d="M-6 16 24-4l30 20" stroke="#C9A24B" stroke-width="3" fill="none"/><rect x="8" y="22" width="10" height="18" fill="#FFD98A"/><rect x="30" y="22" width="10" height="18" fill="#FFD98A"/></g></svg>`;
  }
  /* --- 华丽头像金框（皇冠、花、钻石） --- */
  function avatarFrame() {
    const fl = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-5.5" rx="4" ry="6" fill="#FFFDF6" stroke="#E8D3A2" stroke-width=".7" transform="rotate(${a})"/>`).join('')}<circle r="2.2" fill="#F2C46D"/></g>`;
    const leaf = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="3" fill="#C9A24B" transform="rotate(${r} ${x} ${y})"/>`;
    return `<svg class="frame-svg" viewBox="0 0 200 200" width="100%" height="100%">
      <defs><linearGradient id="fg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1C4"/><stop offset=".35" stop-color="#D9B565"/><stop offset=".6" stop-color="#F6E2A6"/><stop offset="1" stop-color="#B48F3E"/></linearGradient></defs>
      <circle cx="100" cy="104" r="80" fill="none" stroke="url(#fg)" stroke-width="7"/>
      <circle cx="100" cy="104" r="86" fill="none" stroke="#F6E2A6" stroke-width="1.2" opacity=".8"/>
      <circle cx="100" cy="104" r="74" fill="none" stroke="#FFF6D8" stroke-width="1.2" opacity=".9"/>
      ${leaf(40, 60, -40)}${leaf(160, 60, 40)}${leaf(28, 130, 70)}${leaf(172, 130, -70)}${leaf(56, 170, 30)}${leaf(144, 170, -30)}
      ${fl(34, 76, 1.2)}${fl(166, 76, 1.2)}${fl(24, 112)}${fl(176, 112)}${fl(44, 156, 1.1)}${fl(156, 156, 1.1)}${fl(70, 182, .9)}${fl(130, 182, .9)}
      <g transform="translate(100 22)"><path d="M-30 6l-6-22 18 12 18-22 18 22 18-12-6 22z" fill="url(#fg)" stroke="#B48F3E" stroke-width="1.2"/><rect x="-31" y="5" width="62" height="7" rx="3" fill="#E9CF8A" stroke="#B48F3E" stroke-width="1"/><path d="M0-12l5 6-5 6-5-6z" fill="#D6ECF7" stroke="#8FB8D0" stroke-width=".8"/><circle cx="-18" cy="-2" r="2.4" fill="#F4C8DD"/><circle cx="18" cy="-2" r="2.4" fill="#F4C8DD"/><circle cx="-36" cy="-16" r="2.4" fill="#FFF6D8"/><circle cx="36" cy="-16" r="2.4" fill="#FFF6D8"/></g>
      <g transform="translate(100 186)"><path d="M-12-6h24l7 8-19 14-19-14z" fill="#E6F4FB" stroke="#C9A24B" stroke-width="1.6"/><path d="M-19 2h38M-6-6l-2 8 8 14 8-14-2-8" stroke="#fff" stroke-width="1" fill="none"/></g></svg>`;
  }

  /* 克制的品牌标志（用户端替代卡通吉祥物） */
  function emblem(size = 96) {
    return `<svg class="emblem" viewBox="0 0 120 120" width="${size}" height="${size}"><defs><linearGradient id="emg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E2A6"/><stop offset=".55" stop-color="#C9A24B"/><stop offset="1" stop-color="#8E6C2C"/></linearGradient></defs><circle cx="60" cy="60" r="52" fill="none" stroke="url(#emg)" stroke-width="1.5" opacity=".6"/><path d="M38 40h44l14 18-36 42-36-42z" fill="rgba(244,228,182,.12)" stroke="url(#emg)" stroke-width="2.4" stroke-linejoin="round"/><path d="M24 58h72M50 40l-6 18 16 42M70 40l6 18-16 42M50 40l10 18 10-18" stroke="url(#emg)" stroke-width="1.6" fill="none" stroke-linejoin="round"/></svg>`;
  }

  G.CaratArt = { P, icon, avatar, mascot, emblem, logoDiamond, giftArt, cover, photo, badgeArt, heroBanner, nightBanner, avatarFrame, giftDome, ICONS , wealthBadge, wealthPill, charmBadge, charmPill };
})(typeof window !== 'undefined' ? window : globalThis);
