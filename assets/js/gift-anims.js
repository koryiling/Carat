/* CARAT 动态礼物动画脚本（24 款，5,200 币币及以上）— 配合 gift-fx.js
 * card：主视觉（scene = 场景图 / main = 抠图主体，cut: true 时无边框）
 * focus：[[秒, x%, y%, 缩放]] 镜头在主视觉内的推拉路径（按分镜秒数）
 * pops：从卡片跳出的角色 / 道具 { img, t:[开始, 结束], x, y, w（卡片百分比）, from: l/r/u/d, float }
 * fx：Canvas 粒子 { type: petal/heart/sparkle/bubble/snow/star/confetti/firework/diamond/leaf/bokeh/lantern/heartburst, t, rate, pal } */
(function () {
  'use strict';
  window.CaratAnims = {
    g_d18: {"tint":"#FF9EC3","bg":"radial-gradient(ellipse at 50% 52%, rgba(255,236,244,.92), rgba(250,210,228,.86) 45%, rgba(110,66,100,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0,3],"in":"fade","z":1},{"src":"assets/gifts/anim/a18/hd.webp","x":50,"y":60,"w":70,"t":[0,3],"in":"up","fi":0.9,"mv":[0,-10],"float":1,"out":"pop","z":3},{"src":"assets/gifts/anim/a22/cloud.webp","x":15,"y":91,"w":40,"t":[0,6],"in":"up","o":0.95,"z":6},{"src":"assets/gifts/anim/a22/cloud.webp","x":85,"y":92,"w":42,"t":[0.15,6],"in":"up","flip":1,"o":0.95,"z":6}],"fx":[{"type":"heart","t":[0.3,3],"rate":6},{"type":"sparkle","t":[0.5,3],"rate":12},{"type":"heartburst","t":[2.4,3],"n":30,"y":0.4}]},
    g_d19: {"tint":"#FFD36B","bg":"radial-gradient(ellipse at 50% 52%, rgba(255,236,244,.92), rgba(250,210,228,.86) 45%, rgba(110,66,100,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0,3],"in":"fade","z":1},{"html":"<div class=\"gs3-ring\"></div>","x":50,"y":66,"w":98,"t":[1.2,3],"in":"fade","z":2},{"src":"assets/gifts/anim/a19/hd.webp","x":50,"y":54,"w":82,"t":[0,3],"in":"pop","fi":0.6,"zoom":[1,1.06,1.2,2.4],"z":3}],"fx":[{"type":"sparkle","t":[1.2,2.6],"rate":26,"y":0.3},{"type":"star","t":[1,3],"rate":6},{"type":"confetti","t":[2.2,3],"rate":90}]},
    g_d20: {"tint":"#FFB7CE","bg":"radial-gradient(ellipse at 50% 52%, rgba(255,236,244,.92), rgba(250,210,228,.86) 45%, rgba(110,66,100,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0,5],"in":"fade","z":1},{"src":"assets/gifts/anim/a20/hd.webp","x":-30,"y":56,"w":96,"t":[0,5],"in":"fade","fi":0.3,"mv":[80,0],"ease":"cubic-bezier(.15,.7,.3,1)","z":3},{"src":"assets/gifts/anim/a22/cloud.webp","x":15,"y":91,"w":40,"t":[0.2,6],"in":"up","o":0.95,"z":6},{"src":"assets/gifts/anim/a22/cloud.webp","x":85,"y":92,"w":42,"t":[0.35,6],"in":"up","flip":1,"o":0.95,"z":6}],"fx":[{"type":"heart","t":[1,5],"rate":7},{"type":"star","t":[0.5,5],"rate":4},{"type":"confetti","t":[3.8,5],"rate":40,"pal":"pink"}]},
    g_d21: {"tint":"#FF8FB1","bg":"radial-gradient(ellipse at 50% 52%, rgba(255,236,244,.92), rgba(250,210,228,.86) 45%, rgba(110,66,100,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0,6],"in":"fade","z":1},{"html":"<div class=\"gs3-ring\"></div>","x":50,"y":66,"w":98,"t":[2,6],"in":"fade","z":2},{"src":"assets/gifts/anim/a21/hd.webp","x":50,"y":54,"w":84,"t":[0,6],"in":"pop","fi":0.8,"zoom":[1,1.1,1,4],"z":3}],"fx":[{"type":"petal","t":[0,6],"rate":14},{"type":"heart","t":[2,6],"rate":5},{"type":"heartburst","t":[4,4.6],"n":34,"y":0.3},{"type":"sparkle","t":[4,6],"rate":16,"pal":"pink"}]},
    g_d22: {"tint":"#FFE6A3","bg":"radial-gradient(ellipse at 50% 52%, rgba(255,236,244,.92), rgba(250,210,228,.86) 45%, rgba(110,66,100,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0,6],"in":"fade","z":1},{"src":"assets/gifts/anim/a22/hd.webp","x":50,"y":54,"w":90,"t":[0.4,6],"in":"fade","fi":1,"zoom":[1.25,1,0.4,2.6],"z":3},{"src":"assets/gifts/anim/a22/cloud.webp","x":32,"y":50,"w":70,"t":[0,1.8],"in":"fade","mv":[-48,0],"z":7},{"src":"assets/gifts/anim/a22/cloud.webp","x":68,"y":56,"w":70,"t":[0,1.8],"in":"fade","mv":[48,0],"flip":1,"z":7}],"fx":[{"type":"petal","t":[1.5,6],"rate":6},{"type":"sparkle","t":[1.5,6],"rate":14},{"type":"star","t":[2.5,6],"rate":4}]},
    g_d23: {"tint":"#C8F2A6","bg":"radial-gradient(ellipse at 50% 45%, rgba(238,250,255,.94), rgba(214,236,250,.88) 45%, rgba(70,110,130,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0,6],"in":"fade","z":1},{"src":"assets/gifts/anim/a23/hd.webp","x":120,"y":30,"w":84,"t":[0,6],"in":"fade","fi":0.3,"mv":[-70,22],"ease":"cubic-bezier(.2,.8,.3,1)","float":1,"z":3},{"src":"assets/gifts/anim/a22/cloud.webp","x":15,"y":91,"w":40,"t":[0.3,6],"in":"up","o":0.95,"z":6},{"src":"assets/gifts/anim/a22/cloud.webp","x":85,"y":92,"w":42,"t":[0.44999999999999996,6],"in":"up","flip":1,"o":0.95,"z":6}],"fx":[{"type":"star","t":[0,6],"rate":4},{"type":"sparkle","t":[2.4,6],"rate":16},{"type":"confetti","t":[3.6,6],"rate":40,"pal":"green"}]},
    g_d24: {"tint":"#8FD0FF","bg":"#0B3D6B","layers":[{"cover":1,"src":"assets/gifts/anim/a24/bg.webp","t":[0,6],"z":0},{"src":"assets/gifts/anim/a24/hd.webp","x":-20,"y":56,"w":78,"t":[0.3,6],"in":"fade","fi":0.4,"mv":[70,-4],"ease":"cubic-bezier(.2,.75,.3,1)","float":1,"z":3}],"fx":[{"type":"bubble","t":[0,6],"rate":14},{"type":"sparkle","t":[2,6],"rate":8,"pal":"sky"}]},
    g_d25: {"tint":"#9EDB76","bg":"#2E5A2A","layers":[{"cover":1,"src":"assets/gifts/anim/a25/bg.webp","t":[0,6],"z":0},{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":56,"w":110,"t":[1,6],"in":"fade","z":1},{"src":"assets/gifts/anim/a25/hd.webp","x":50,"y":58,"w":78,"t":[0.6,6],"in":"grow","fi":1.2,"float":1,"z":3}],"fx":[{"type":"petal","t":[0.5,6],"rate":12},{"type":"sparkle","t":[1,6],"rate":14,"pal":"green"},{"type":"star","t":[2.5,6],"rate":4}]},
    // 桃桃乐园（6 秒）：0–2 巨型蜜桃乐园从云中升起 → 2–4 镜头推近滑梯、光环旋转 → 4–6 泡泡彩带飞散、收尾（高清透明主视觉 a26/hd）
    g_d26: {"tint":"#FFB7CE","bg":"radial-gradient(ellipse at 50% 52%, rgba(255,236,244,.92), rgba(250,210,228,.86) 45%, rgba(110,66,100,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0.2,6],"in":"fade","z":1},{"html":"<div class=\"gs3-ring\"></div>","x":50,"y":62,"w":98,"t":[1.6,6],"in":"fade","z":2},{"src":"assets/gifts/anim/a26/hd.webp","x":50,"y":52,"w":92,"t":[0,6],"in":"up","fi":1.1,"ease":"cubic-bezier(.2,1.25,.4,1)","zoom":[1,1.12,2,4.2],"z":3},{"src":"assets/gifts/anim/a22/cloud.webp","x":15,"y":91,"w":40,"t":[0,6],"in":"up","o":0.95,"z":6},{"src":"assets/gifts/anim/a22/cloud.webp","x":85,"y":92,"w":42,"t":[0.15,6],"in":"up","flip":1,"o":0.95,"z":6},{"src":"assets/gifts/anim/a22/cloud.webp","x":50,"y":97,"w":62,"t":[0.3,6],"in":"up","o":0.95,"z":6}],"fx":[{"type":"sparkle","t":[1.4,6],"rate":16},{"type":"star","t":[2,6],"rate":4},{"type":"bubble","t":[3.8,6],"rate":16,"pal":"pink"},{"type":"confetti","t":[4,6],"rate":30,"pal":"pink"},{"type":"heart","t":[4,6],"rate":6}]},
    g_d27: {"tint":"#FFD36B","bg":"radial-gradient(ellipse at 50% 52%, rgba(255,236,244,.92), rgba(250,210,228,.86) 45%, rgba(110,66,100,.82))","layers":[{"html":"<div class=\"gs3-glow\"></div>","x":50,"y":52,"w":110,"t":[0,6],"in":"fade","z":1},{"html":"<div class=\"gs3-ring\"></div>","x":50,"y":66,"w":98,"t":[1,6],"in":"fade","z":2},{"src":"assets/gifts/anim/a27/hd.webp","x":50,"y":54,"w":84,"t":[0,6],"in":"pop","fi":0.8,"zoom":[1,1.08,1,5],"z":3}],"fx":[{"type":"petal","t":[0,1.6],"rate":18},{"type":"star","t":[1.5,3],"rate":8},{"type":"leaf","t":[3,4.6],"rate":18},{"type":"snow","t":[4.5,6],"rate":36},{"type":"heartburst","t":[5,5.5],"n":26,"y":0.35}]},
    g_d28: { dark: 1, tint: '#FF9EC3', focus: [[0, 50, 88, 1.45], [1, 50, 62, 1.22], [3, 50, 30, 1.5], [5, 50, 50, 1.05], [6, 50, 50, 1]],
      fx: [{ type: 'firework', t: [3, 5], rate: 1.6 }, { type: 'heartburst', t: [5, 6], n: 30 }, { type: 'star', t: [0, 6], rate: 4 }] },
    g_d29: { dark: 1, tint: '#FFE6A3', focus: [[0, 50, 50, 1.35], [2, 40, 62, 1.4], [4, 72, 40, 1.3], [7, 50, 50, 1]],
      pops: [{ img: 'letter', t: [2.2, 4], x: 40, y: 58, w: 11, from: 'l' }, { img: 'meteor', t: [4, 6], x: 30, y: 12, w: 28, from: 'l' }, { img: 'heart', t: [6, 7], x: 50, y: 14, w: 30 }],
      fx: [{ type: 'star', t: [0, 7], rate: 7 }, { type: 'sparkle', t: [6, 7], rate: 30 }] },
    g_d30: { dark: 1, tint: '#FFE6A3', focus: [[0, 50, 88, 1.35], [1, 72, 25, 1.45], [2, 40, 55, 1.3], [4, 50, 40, 1.15], [7, 62, 50, 1]],
      fx: [{ type: 'star', t: [0, 7], rate: 6 }, { type: 'sparkle', t: [4, 6], rate: 18, pal: 'gold' }] },
    g_d31: { dark: 1, tint: '#9EF0C8', focus: [[0, 50, 88, 1.45], [2, 45, 66, 1.3], [4, 50, 24, 1.35], [6, 50, 28, 1.15], [9, 50, 50, 1]],
      pops: [{ img: 'heart', t: [6, 8.6], x: 50, y: 12, w: 34, float: 1 }], fx: [{ type: 'snow', t: [0, 9], rate: 32 }, { type: 'star', t: [8, 9], rate: 10 }] },
    // 只为你心动（9 秒）：花海展开 → 男女主相向靠近 → 相拥定格、爱心环绕 → 爱心绽放、花海延展淡出
    g_d32: { tint: '#FF8FB1', bg: 'radial-gradient(ellipse at 50% 34%, #FFF1F5 0%, #FBD3E2 38%, #E7BCE3 70%, #B9A3DC 100%)',
      layers: [
        { lottie: 'assets/gifts/lottie/sakura', x: 18, y: 20, w: 46, t: [0, 9], in: 'fade', z: 1 },
        { lottie: 'assets/gifts/lottie/sakura', x: 84, y: 18, w: 42, t: [0.3, 9], in: 'fade', flip: 1, z: 1 },
        { src: 'assets/gifts/anim/a21/heart.webp', x: 51, y: 40, w: 50, t: [4.1, 8.8], in: 'pop', out: 'pop', pulse: 1, z: 2 },
        { lottie: 'assets/gifts/lottie/hearts', x: 50, y: 40, w: 62, t: [4.2, 8.2], in: 'fade', z: 3 },
        { src: 'assets/characters/carao_side.webp', x: 14, y: 60, w: 16, t: [1.8, 4.3], in: 'left', mv: [28, 0], walk: 1, flip: 1, z: 5, ease: 'linear' },
        { src: 'assets/characters/cara_side.webp', x: 86, y: 60, w: 16, t: [1.8, 4.3], in: 'right', mv: [-28, 0], walk: 1, z: 5, ease: 'linear' },
        { src: 'assets/characters/carao_wave.webp', x: 43, y: 59, w: 21, t: [4.1, 9], in: 'fade', fi: .4, float: 1, z: 6 },
        { src: 'assets/characters/cara_wave.webp', x: 58, y: 59, w: 22, t: [4.1, 9], in: 'fade', fi: .4, float: 1, z: 6 },
        { src: 'assets/gifts/anim/a21/sakura.webp', x: 16, y: 91, w: 46, t: [0, 9], in: 'grow', z: 7 },
        { src: 'assets/gifts/anim/a21/sakura.webp', x: 84, y: 91, w: 46, t: [0.3, 9], in: 'grow', flip: 1, z: 7 },
        { src: 'assets/gifts/anim/a21/sakura.webp', x: 50, y: 95, w: 56, t: [0.6, 9], in: 'grow', z: 8 },
        { lottie: 'assets/gifts/lottie/heart', x: 51, y: 24, w: 18, t: [7, 9], in: 'pop', z: 9 }
      ],
      fx: [{ type: 'petal', t: [0, 9], rate: 12 }, { type: 'heart', t: [4.4, 7], rate: 5 }, { type: 'heartburst', t: [7, 7.5], n: 36, y: .4 }, { type: 'sparkle', t: [7, 9], rate: 30, pal: 'pink' }] },
    g_d33: { dark: 1, tint: '#BFE6FF', focus: [[0, 50, 50, 1.75], [2, 60, 40, 1.3], [5, 55, 35, 1.15], [7, 50, 50, 1.05], [9, 50, 50, 1]],
      pops: [{ img: 'island', t: [2.4, 9], x: 90, y: 34, w: 18, float: 1 }], fx: [{ type: 'firework', t: [7, 9], rate: 2.2 }, { type: 'star', t: [5, 9], rate: 5 }] },
    g_d34: { dark: 1, tint: '#FFD36B', focus: [[0, 50, 28, 1.5], [2, 40, 55, 1.25], [4, 50, 60, 1.2], [7, 50, 40, 1.05], [9, 50, 50, 1]],
      pops: [{ img: 'carriage', t: [2, 4.5], x: 14, y: 80, w: 26, from: 'l' }, { img: 'cats', t: [4, 9], x: 86, y: 84, w: 24, from: 'r' }, { img: 'crown', t: [4.5, 9], x: 50, y: 4, w: 14, from: 'd', float: 1 }],
      fx: [{ type: 'firework', t: [7, 9], rate: 2.2 }, { type: 'petal', t: [0, 9], rate: 4, pal: 'violet' }] },
    g_d35: { dark: 1, tint: '#FFD36B', focus: [[0, 50, 30, 1.45], [2, 30, 60, 1.3], [5, 50, 55, 1.2], [8, 50, 40, 1.05], [10, 50, 50, 1]],
      pops: [{ img: 'float', t: [2, 5.2], x: 14, y: 82, w: 28, from: 'l' }], fx: [{ type: 'confetti', t: [2, 8], rate: 22 }, { type: 'firework', t: [8, 10], rate: 2.6 }, { type: 'star', t: [0, 10], rate: 4 }] },
    g_d36: { dark: 1, tint: '#FFB36B', focus: [[0, 72, 28, 1.5], [2, 40, 50, 1.3], [4, 45, 55, 1.15], [7, 62, 30, 1.1], [10, 50, 50, 1]],
      pops: [{ img: 'lantern', t: [0.6, 10], x: 8, y: 80, w: 12, from: 'l' }], fx: [{ type: 'lantern', t: [0, 10], rate: 3 }, { type: 'leaf', t: [2, 10], rate: 5 }, { type: 'firework', t: [7, 10], rate: 2 }] },
    g_d37: { dark: 1, tint: '#C9A2FF', focus: [[0, 80, 30, 1.5], [2, 60, 40, 1.3], [4, 35, 55, 1.2], [7, 50, 45, 1.05], [10, 50, 50, 1]],
      pops: [{ img: 'ship', t: [2, 4.6], x: 16, y: 16, w: 24, from: 'l' }, { img: 'planet', t: [1, 10], x: 90, y: 12, w: 14, float: 1 }],
      fx: [{ type: 'star', t: [0, 10], rate: 7 }, { type: 'heartburst', t: [7, 7.6], n: 32, pal: 'violet' }] },
    g_d38: { dark: 1, tint: '#FFE6A3', focus: [[0, 50, 20, 1.5], [2, 50, 45, 1.3], [5, 55, 60, 1.4], [8, 50, 40, 1.15], [11, 50, 45, 1.05], [13, 50, 50, 1]],
      pops: [{ img: 'rings', t: [5, 8], x: 50, y: 86, w: 16 }, { img: 'bouquet', t: [5.4, 13], x: 10, y: 82, w: 14, from: 'l' }],
      fx: [{ type: 'petal', t: [8, 13], rate: 12, pal: 'white' }, { type: 'firework', t: [11, 13], rate: 2.6 }, { type: 'sparkle', t: [5, 8], rate: 14 }] },
    g_d39: { dark: 1, tint: '#C9A2FF', focus: [[0, 70, 28, 1.5], [2, 35, 50, 1.3], [5, 25, 30, 1.4], [8, 60, 25, 1.15], [13, 50, 50, 1]],
      pops: [{ img: 'book', t: [0, 4], x: 50, y: 84, w: 22 }, { img: 'owl', t: [3, 13], x: 90, y: 80, w: 12, from: 'r' }, { img: 'circle', t: [5, 8], x: 50, y: 50, w: 46, z: 1 }],
      fx: [{ type: 'star', t: [0, 13], rate: 6, pal: 'violet' }, { type: 'sparkle', t: [5, 8], rate: 24, pal: 'violet' }, { type: 'firework', t: [8, 13], rate: 1.2, pal: 'gold' }] },
    g_d40: { dark: 1, tint: '#D8B8FF', focus: [[0, 50, 82, 1.5], [3, 50, 40, 1.3], [5, 35, 35, 1.4], [7, 55, 30, 1.3], [10, 50, 45, 1.1], [13, 50, 50, 1]],
      pops: [{ img: 'lily', t: [2, 13], x: 8, y: 84, w: 15, from: 'l' }, { img: 'lily', t: [3, 13], x: 92, y: 86, w: 13, from: 'r' }, { img: 'butterfly', t: [8, 12], x: 84, y: 16, w: 10, float: 1 }],
      fx: [{ type: 'petal', t: [0, 13], rate: 12, pal: 'violet' }, { type: 'sparkle', t: [8, 11.5], rate: 26, pal: 'violet' }] },
    g_d41: { dark: 1, tint: '#E6D3FF', focus: [[0, 50, 4, 1.85], [1, 50, 10, 1.6], [3, 28, 16, 1.5], [4.5, 50, 30, 1.3], [6, 44, 45, 1.45], [7.5, 56, 50, 1.45], [9, 50, 46, 1.25], [12.5, 50, 50, 1.05], [15, 50, 50, 1]],
      pops: [{ img: 'diamond', t: [1, 3], x: 50, y: 14, w: 18, float: 1 }, { img: 'doves', t: [4.5, 7], x: 84, y: 16, w: 18, from: 'r' }, { img: 'rings', t: [9, 10.5], x: 50, y: 84, w: 14 }],
      fx: [{ type: 'star', t: [0, 2], rate: 10 }, { type: 'petal', t: [4.5, 15], rate: 9 }, { type: 'firework', t: [12.5, 15], rate: 3 }, { type: 'diamond', t: [12.8, 15], rate: 18 }] }
  };
})();
