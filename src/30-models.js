/* ==========================================================================
   逐光 · RIFT RUNNER — 主题调色板与全部 3D 模型（纯几何体拼装）
   ========================================================================== */

const PALETTE_KEYS = [
  'skyZenith', 'skyHorizon', 'skyGround', 'skyGlow', 'bandColor', 'sunColor',
  'fog', 'cliffDark', 'cliffNear', 'cliffMid', 'cliffPale', 'cliffFar',
  'talus', 'ground', 'gravel', 'scrub', 'scrubDry',
  'road', 'roadLine', 'curb', 'edgeGlow', 'post', 'postGlow',
  'particle', 'lineColor', 'cloudColor', 'crystalA', 'crystalB',
];

// 实体材质：白天 / 黑夜两种取值（自然、低饱和的写实基调；夜间在冷月光下略提亮）
const ENTITY_COLORS = {
  hull: ['#f3e8d4', '#f3e8d4'],
  hullDark: ['#27232f', '#1e2038'],
  accent: ['#ff5a1f', '#ff7a35'],
  glass: ['#1b6678', '#39d8f2'],
  glassDark: ['#0e3340', '#0d2a48'],

  flame: ['#ffb145', '#58e7ff'],
  flameCore: ['#fff3cf', '#e6fcff'],

  // 恐龙：自然保护色 —— 迅猛龙（橄榄绿 + 锈褐斑纹）、翼龙（赤褐翼膜 + 骨质头冠）、霸王龙（炭灰 + 浅腹 + 锈色背纹）
  raptorBody: ['#6e7a46', '#5d9478'],
  raptorDark: ['#49522f', '#3d6b5c'],
  raptorBelly: ['#c8ba8f', '#a8c1b7'],
  raptorStripe: ['#8a5b2e', '#a26a3c'],
  raptorEye: ['#d7a42c', '#efc055'],

  pteraBody: ['#7a4a44', '#7b5b88'],
  pteraWing: ['#a25c4c', '#8d6ba9'],
  pteraWingTip: ['#5f3934', '#51417a'],
  pteraWingInner: ['#c5906a', '#b08db9'],
  pteraBelly: ['#c9b593', '#a9b4c8'],
  pteraCrest: ['#c9a56b', '#cbb89a'],
  pteraBeak: ['#d8c7a4', '#cfc6de'],
  pteraEye: ['#d7a42c', '#efc055'],

  rexBody: ['#4a5054', '#4c5878'],
  rexDark: ['#30353a', '#333c58'],
  rexBelly: ['#b3a58a', '#a6b1c6'],
  rexStripe: ['#7c4b36', '#8a5a4a'],
  rexEye: ['#dba43a', '#f0c157'],
  teeth: ['#e8dcc2', '#d8d6e8'],

  energyCore: ['#ffe07a', '#fff0a8'],
  energyCore2: ['#ffc94d', '#ffe27a'],
  energyHalo: ['#ffd166', '#ffd166'],
  energyRingB: ['#36d9f2', '#66f5ff'],
  energyWire: ['#6cf2ff', '#9af7ff'],

  bulletCore: ['#fff8dc', '#ffffff'],
  bulletGlow: ['#ffaf24', '#9cf0ff'],

  obstacleRock: ['#7c6353', '#3c3f60'],
  obstacleRock2: ['#695242', '#343856'],
  obstacleMetal: ['#57514b', '#3b405c'],
  obstacleMetalTop: ['#726a61', '#4b5070'],
  obstacleGlow: ['#ffb703', '#ffcf6a'],
  hazard: ['#eeb42c', '#eeb42c'],

  crystalA: ['#3da69f', '#44cfc8'],
  crystalB: ['#cf7f5e', '#d47490'],
  postCap: ['#efc27c', '#ffd29c'],
};

const _entityRgbCache = {};
for (const k of Object.keys(ENTITY_COLORS)) {
  _entityRgbCache[k] = [hexToRgb(ENTITY_COLORS[k][0]), hexToRgb(ENTITY_COLORS[k][1])];
}

function normalize3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** 计算某一昼夜混合比例（0=白天，1=黑夜）下的完整调色板 */
function buildPalette(mix) {
  const D = THEMES.day, N = THEMES.night;
  const colors = {};
  for (const k of PALETTE_KEYS) {
    colors[k] = mixRgb(hexToRgb(D[k]), hexToRgb(N[k]), mix);
  }
  for (const k of Object.keys(_entityRgbCache)) {
    colors[k] = mixRgb(_entityRgbCache[k][0], _entityRgbCache[k][1], mix);
  }
  // 晶体发光：夜间略微提亮，但保持自然矿物色调
  const glowA = lerp(1.0, 1.12, mix);
  const glowB = lerp(1.0, 1.12, mix);
  colors.crystalA = colors.crystalA.map((v) => Math.min(255, v * glowA));
  colors.crystalB = colors.crystalB.map((v) => Math.min(255, v * glowB));

  const sunVisual = normalize3(
    lerp(D.sunDir[0], N.sunDir[0], mix),
    lerp(D.sunDir[1], N.sunDir[1], mix),
    lerp(D.sunDir[2], N.sunDir[2], mix)
  );
  // 低角度暖阳自左前上方照入；夜间改为冷色月光自右前上方照入
  const lightDir = normalize3(
    lerp(-0.5, 0.34, mix),
    lerp(0.68, 0.62, mix),
    lerp(-0.54, -0.68, mix)
  );

  const raw = {
    fogNear: lerp(D.fogNear, N.fogNear, mix),
    fogFar: lerp(D.fogFar, N.fogFar, mix),
    bandStrength: lerp(D.bandStrength, N.bandStrength, mix),
    starOpacity: lerp(D.starOpacity, N.starOpacity, mix),
    moonOpacity: lerp(D.moonOpacity, N.moonOpacity, mix),
    cloudOpacity: lerp(D.cloudOpacity, N.cloudOpacity, mix),
    haloOpacity: lerp(D.haloOpacity, N.haloOpacity, mix),
    particleOpacity: lerp(D.particleOpacity, N.particleOpacity, mix),
    particleSize: lerp(D.particleSize, N.particleSize, mix),
    postGlowIntensity: lerp(D.postGlowIntensity, N.postGlowIntensity, mix),
    edgeGlowIntensity: lerp(D.edgeGlowIntensity, N.edgeGlowIntensity, mix),
    crystalPulse: lerp(0.25, 0.85, mix),
  };

  return {
    mix,
    colors,
    raw,
    sunDir: sunVisual,
    fog: colors.fog,
    fogNear: raw.fogNear,
    fogFar: raw.fogFar,
    lightDir,
    lightColor: flipRgb([1.0, 0.9, 0.78], [0.64, 0.75, 1.0], mix, 1),
    lightInt: lerp(0.76, 0.54, mix),
    ambSky: flipRgb([0.5, 0.54, 0.62], [0.33, 0.38, 0.6], mix, 1),
    ambGround: flipRgb([0.34, 0.27, 0.22], [0.11, 0.1, 0.21], mix, 1),
    glow: {
      flame: colors.flame,
      flameCore: colors.flameCore,
      energy: colors.energyHalo,
      energyRingB: colors.energyRingB,
      edgeGlow: colors.edgeGlow,
      postGlow: colors.postGlow,
      raptorEye: colors.raptorEye,
      pteraEye: colors.pteraEye,
      rexEye: colors.rexEye,
      crystalA: colors.crystalA,
      crystalB: colors.crystalB,
      obstacleGlow: colors.obstacleGlow,
      bulletGlow: colors.bulletGlow,
      bulletCore: colors.bulletCore,
      particle: colors.particle,
      lineColor: colors.lineColor,
      dust: [178, 152, 124],
    },
  };
}

function flipRgb(a, b, t, scale) {
  return [lerp(a[0], b[0], t) * scale, lerp(a[1], b[1], t) * scale, lerp(a[2], b[2], t) * scale];
}

// ───────────────────────── 玩家：掠光艇 ─────────────────────────

function buildPlayerMesh() {
  return buildMerged((b) => {
    // 箭头形主机身（+Z 为机头）
    const hull = [[0, 2.75], [0.42, 1.25], [0.56, -0.75], [0.34, -1.75], [-0.34, -1.75], [-0.56, -0.75], [-0.42, 1.25]];
    b.add(prismXZ(hull, -0.24, 0.28, 'hull', { topColor: 'hull', sideColor: 'hull', bottomColor: 'hullDark' }));
    // 腹部滑橇
    b.add(primBox(0.58, 0.18, 2.9, 'hullDark'), makeT(0, -0.3, -0.1));
    // 信号橙脊线
    b.add(primBox(0.14, 0.06, 2.45, 'accent'), makeT(0, 0.31, 0.65));
    b.add(primBox(0.05, 0.05, 0.5, 'glassDark'), makeT(0.25, 0.305, 1.35));
    b.add(primBox(0.05, 0.05, 0.5, 'glassDark'), makeT(-0.25, 0.305, 1.35));

    for (const side of [-1, 1]) {
      const x = side * 1.06;
      // 两侧浮筒
      b.add(primOcta(0.3, 0.22, 1.5, 'hullDark', { altColor: 'hullDark' }), makeT(x, -0.02, 0.0));
      b.add(primBox(0.12, 0.06, 1.6, 'accent'), makeT(x, 0.15, -0.1));
      // 浮筒前端信号橙撞角
      b.add(primOcta(0.17, 0.17, 0.62, 'accent', { altColor: 'accent' }), makeT(x, -0.02, 1.78));
      // 连接梁
      for (const z of [-0.35, 0.65]) {
        b.add(primBox(0.74, 0.1, 0.4, 'hullDark'), makeT(side * 0.66, -0.04, z));
      }
      // 尾翼（外倾）
      const finT = makeT(side * 0.72, 0.38, -1.02, 0, 0, side * -0.55);
      b.add(primBox(0.08, 0.72, 0.78, 'hullDark'), finT);
      b.add(primBox(0.11, 0.22, 0.8, 'accent'), mulT(finT, makeT(0, 0.4, 0)));
      // 引擎舱
      b.add(primOcta(0.27, 0.25, 0.72, 'hullDark', { altColor: 'hullDark' }), makeT(side * 0.62, 0.02, -1.32));
      b.add(primOcta(0.3, 0.27, 0.14, 'accent', { altColor: 'accent' }), makeT(side * 0.62, 0.02, -1.9));
      // 机炮
      b.add(primBox(0.09, 0.09, 1.6, 'hullDark'), makeT(x, 0.24, 1.05));
      b.add(primBox(0.16, 0.16, 0.2, 'accent'), makeT(x, 0.24, 1.82));
    }

    // 座舱盖
    b.add(primIcosa(0.42, 'glass', { sx: 0.82, sy: 0.56, sz: 1.45, altColor: 'glass' }), makeT(0, 0.36, 0.32));
  });
}

// ───────────────────────── 恐龙模型 ─────────────────────────
// 三种恐龙均面向 -Z（朝向玩家/镜头），采用自然保护色、写实解剖比例与低幅度关节动画：
//   · 迅猛龙 raptor —— 双足奔跑的陆行恐龙，橄榄绿体色、锈褐斑纹，三段式后肢自然跨步
//   · 翼龙   ptera  —— 滑翔盘旋的飞行恐龙，赤褐翼膜、骨质长冠，双段翼面缓慢起伏
//   · 霸王龙 rex    —— 炭灰重型陆行恐龙，浅色腹部、锈色背纹，粗壮三段式后肢沉重迈步

// ───────────────────────── 恐龙模型（平滑放样基元）─────────────────────────
// 三种恐龙均面向 -Z（朝向玩家/镜头），采用自然保护色、反荫蔽配色与圆润的放样曲面；
// 放样管只在可见端保留端盖，细小部件采用较少分段，在流畅线条与面数预算之间取得平衡：
//   · 迅猛龙 raptor —— 橄榄绿体色、深色背线、锈褐鞍纹与头冠羽；躯干、颈、颅吻、尾、四肢均为连续放样管
//   · 翼龙   ptera  —— 赤褐翼膜、骨质长冠与无齿长喙；翼膜后缘用多段折线拟合弧线，翼骨改为圆润骨管
//   · 霸王龙 rex    —— 炭灰蓝厚重身躯、浅色腹部、锈褐背纹；颅骨、上下颌、粗颈、长尾与后肢同样为平滑放样体

/** 反荫蔽配色：按截面朝向（背 / 侧 / 腹）与指定色带叠加条纹，供放样基元的 colorFn 使用 */
function countershade(side, back, belly, backLine = 0.86, bellyLine = -0.18, stripes = null, stripeBands = null, stripeMin = 0.8) {
  return (band, k, segs) => {
    const s = Math.sin(((k + 0.5) / segs) * TAU);
    if (stripes && stripeBands && stripeBands.indexOf(band) >= 0 && s > stripeMin) return stripes;
    if (s > backLine) return back;
    if (s < bellyLine) return belly;
    return side;
  };
}

const NO_CAPS = { capStart: false, capEnd: false };
const END_CAP = { capStart: false };

function buildRaptorModel() {
  const body = buildMerged((b) => {
    // 躯干：尾根 → 髋 → 胸 → 肩，连续放样并带反荫蔽与鞍状锈纹
    b.add(primSpine(
      [[0, 0.3, 0.86], [0, 0.34, 0.5], [0, 0.36, 0.06], [0, 0.39, -0.42], [0, 0.5, -0.78]],
      [[0.19, 0.21], [0.32, 0.35], [0.35, 0.39], [0.36, 0.43], [0.26, 0.3]],
      9, 'raptorBody', { colorFn: countershade('raptorBody', 'raptorDark', 'raptorBelly', 0.86, -0.18, 'raptorStripe', [1, 3]), capStart: false, capEnd: false }
    ));
    // 颈部：肩部上扬至颅后
    b.add(primSpine(
      [[0, 0.55, -0.8], [0, 0.72, -0.95], [0, 0.9, -1.1], [0, 1.02, -1.28]],
      [[0.23, 0.27], [0.19, 0.22], [0.155, 0.18], [0.15, 0.165]],
      7, 'raptorBody', { colorFn: countershade('raptorBody', 'raptorDark', 'raptorBelly', 0.8, -0.2, 'raptorStripe', [1], 0.75), capStart: false, capEnd: false }
    ));
    // 颅骨与长吻：后颅 → 颅顶 → 吻根 → 吻中 → 吻尖，一体放样
    b.add(primSpine(
      [[0, 1.02, -1.2], [0, 1.05, -1.4], [0, 0.99, -1.66], [0, 0.93, -1.94], [0, 0.89, -2.2]],
      [[0.165, 0.17], [0.185, 0.185], [0.15, 0.14], [0.1, 0.1], [0.04, 0.045]],
      8, 'raptorBody', { colorFn: countershade('raptorBody', 'raptorDark', 'raptorBelly', 0.72, -0.05), ...END_CAP }
    ));
    // 鼻梁脊线
    b.add(primSpine([[0, 1.085, -1.62], [0, 1.01, -1.9], [0, 0.96, -2.14]], [[0.035, 0.03], [0.028, 0.025], [0.014, 0.014]], 5, 'raptorDark', NO_CAPS));
    for (const side of [-1, 1]) {
      // 眉脊与琥珀色眼球（眼球略突出于颅侧）
      b.add(primSpine([[side * 0.12, 1.13, -1.4], [side * 0.16, 1.12, -1.55], [side * 0.14, 1.09, -1.68]], [[0.045, 0.035], [0.045, 0.03], [0.02, 0.016]], 5, 'raptorDark', NO_CAPS));
      b.add(primEllipsoid(0.055, 0.05, 0.06, 6, 2, 'raptorDark'), makeT(side * 0.16, 1.055, -1.6));
      b.add(primEllipsoid(0.038, 0.036, 0.038, 6, 2, 'raptorEye', { e: 0.75 }), makeT(side * 0.196, 1.06, -1.615));
      // 上颌细齿
      for (const [z, yy, r] of [[-1.78, 0.875, 0.105], [-1.95, 0.84, 0.07], [-2.1, 0.83, 0.045]]) {
        b.add(primPyramid(0.032, 0.11 + r * 0.15, 4, 'teeth'), makeT(side * r * 0.82, yy, z, Math.PI - 0.06, Math.PI / 4, 0));
      }
      // 贴体小臂、腕部与双爪
      b.add(primSpine([[side * 0.28, 0.42, -0.76], [side * 0.38, 0.3, -0.9], [side * 0.34, 0.15, -1.04]], [[0.075, 0.07], [0.06, 0.055], [0.04, 0.04]], 5, 'raptorBody', { colors: ['raptorBody', 'raptorBelly'], ...NO_CAPS }));
      b.add(primSpine([[side * 0.34, 0.15, -1.04], [side * 0.33, 0.08, -1.13], [side * 0.32, 0.03, -1.2]], [[0.028, 0.028], [0.02, 0.02], [0.005, 0.005]], 4, 'raptorDark', NO_CAPS));
      b.add(primSpine([[side * 0.36, 0.15, -1.03], [side * 0.37, 0.09, -1.11], [side * 0.37, 0.05, -1.17]], [[0.026, 0.026], [0.018, 0.018], [0.005, 0.005]], 4, 'raptorDark', NO_CAPS));
      // 低伏的锈色头冠羽（薄刃放样，自颅顶向后上方扫出）
      b.add(primSpine([[side * 0.07, 1.17, -1.3], [side * 0.12, 1.27, -1.14], [side * 0.14, 1.27, -0.96]], [[0.022, 0.06], [0.018, 0.055], [0.005, 0.01]], 4, 'raptorStripe', NO_CAPS));
    }
    b.add(primSpine([[0, 1.19, -1.32], [0, 1.31, -1.16], [0, 1.33, -0.94]], [[0.028, 0.075], [0.022, 0.07], [0.006, 0.012]], 5, 'raptorStripe', NO_CAPS));
  });

  // 可开合的下颌（绕头骨后下方铰接，仅做轻微呼吸式张合）
  const jaw = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0, 0], [0, -0.045, -0.3], [0, -0.04, -0.62], [0, -0.02, -0.78]],
      [[0.125, 0.065], [0.1, 0.05], [0.06, 0.035], [0.02, 0.016]],
      6, 'raptorBelly', { colors: ['raptorBelly', 'raptorBelly', 'raptorDark'], ...END_CAP }
    ));
    for (const side of [-1, 1]) {
      for (const [z, yy, h] of [[-0.26, 0.02, 0.1], [-0.46, 0.01, 0.085]]) {
        b.add(primPyramid(0.026, h, 4, 'teeth'), makeT(side * 0.06, yy, z, 0.04, Math.PI / 4, 0));
      }
    }
  });

  // 收细的平衡尾（带两道锈色环纹）
  const tail = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0.02, 0], [0, 0.0, 0.42], [0, -0.04, 0.9], [0, -0.09, 1.36], [0, -0.15, 1.78], [0, -0.2, 2.08]],
      [[0.2, 0.22], [0.155, 0.175], [0.12, 0.135], [0.085, 0.095], [0.05, 0.06], [0.014, 0.018]],
      8, 'raptorBody', { colorFn: countershade('raptorBody', 'raptorDark', 'raptorBelly', 0.86, -0.25, 'raptorStripe', [1, 3]), ...END_CAP }
    ));
  });

  // 后肢三段式结构：大腿（股部）→ 小腿（胫部）→ 足掌与三趾利爪，均为圆润放样体
  const L1 = 0.52, L2 = 0.56;
  const thighMesh = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0.07, 0.02], [0, -0.14, 0.03], [0, -0.36, 0.0], [0, -L1 - 0.01, -0.02]],
      [[0.15, 0.2], [0.2, 0.27], [0.16, 0.2], [0.085, 0.1]],
      7, 'raptorBody', { colorFn: countershade('raptorBody', 'raptorDark', 'raptorBelly', 0.84, -0.3), ...NO_CAPS }
    ));
  });
  const shinMesh = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0.0, 0.0], [0, -0.28, 0.02], [0, -L2, 0.03]],
      [[0.085, 0.095], [0.06, 0.07], [0.045, 0.055]],
      5, 'raptorBody', { colorFn: countershade('raptorBody', 'raptorDark', 'raptorBelly', 0.82, -0.2), ...NO_CAPS }
    ));
  });
  const footMesh = buildMerged((b) => {
    b.add(primEllipsoid(0.085, 0.05, 0.14, 6, 2, 'raptorBody', { altColor: 'raptorDark' }), makeT(0, -0.055, -0.07));
    for (const tx of [-0.07, 0, 0.07]) {
      b.add(primSpine(
        [[tx * 0.8, -0.055, -0.12], [tx * 1.15, -0.068, -0.3], [tx * 1.35, -0.075, -0.45]],
        [[0.042, 0.04], [0.034, 0.032], [0.022, 0.02]], 4, 'raptorBody', NO_CAPS
      ));
      b.add(primSpine(
        [[tx * 1.35, -0.072, -0.44], [tx * 1.48, -0.085, -0.53], [tx * 1.52, -0.115, -0.6]],
        [[0.026, 0.026], [0.017, 0.018], [0.004, 0.005]], 4, 'raptorDark', NO_CAPS
      ));
    }
  });

  const leg = (t, side) => {
    const ph = t * 5.8 + (side > 0 ? Math.PI : 0) + 0.35;
    const hip = 0.16 + 0.44 * Math.sin(ph);
    const lift = Math.max(0, Math.cos(ph));
    const knee = -0.42 - 0.5 * lift;
    const footTarget = 0.06 + 0.28 * lift;
    const ankle = footTarget - hip - knee;
    return {
      hipT: makeT(side * 0.3, 0.14, 0.42, hip, 0, side * 0.035),
      kneeT: makeT(0, -L1, -0.02, knee, 0, 0),
      ankleT: makeT(0, -L2, 0.03, ankle, 0, 0),
    };
  };

  const parts = [
    {
      mesh: jaw,
      T: (t) => makeT(0, 0.86, -1.44, -(0.035 + 0.03 * (0.5 + 0.5 * Math.sin(t * 1.5 + 0.7))), 0, 0),
    },
    {
      mesh: tail,
      T: (t) => makeT(0, 0.3, 0.82, 0.015, Math.sin(t * 2.4 + 0.5) * 0.05, 0),
    },
  ];
  for (const side of [-1, 1]) {
    parts.push({ mesh: thighMesh, T: (t) => leg(t, side).hipT });
    parts.push({ mesh: shinMesh, T: (t) => { const l = leg(t, side); return mulT(l.hipT, l.kneeT); } });
    parts.push({ mesh: footMesh, T: (t) => { const l = leg(t, side); return mulT(mulT(l.hipT, l.kneeT), l.ankleT); } });
  }

  return {
    type: 'raptor',
    rootY: 1.03,
    bobAmp: 0.018,
    bobFreq: 11.6,
    rollAmp: 0.01,
    rollFreq: 2.9,
    lean: -0.03,
    pitchAmp: 0.006,
    pitchFreq: 11.6,
    body,
    parts,
    glows: [
      { x: -0.2, y: 1.06, z: -1.65, r: 0.2, c: 'raptorEye', a: 0.12 },
      { x: 0.2, y: 1.06, z: -1.65, r: 0.2, c: 'raptorEye', a: 0.12 },
    ],
    shadow: { rx: 0.82, rz: 1.55, alpha: 0.26 },
  };
}

// 翼膜俯视轮廓（x 向外、z 向后）：前缘略前探，后缘用多段折线拟合深弧，翼尖收成流畅尖角
function pteraInnerShape(side) {
  const pts = [[0, -0.3], [side * 0.34, -0.32], [side * 0.66, -0.33], [side * 0.97, -0.34]];
  const trail = [[0.97, 0.44], [0.86, 0.62], [0.72, 0.76], [0.56, 0.85], [0.4, 0.85], [0.24, 0.79], [0.1, 0.72], [0, 0.66]];
  for (const [x, z] of trail) pts.push([side * x, z]);
  return pts;
}

function pteraOuterShape(side) {
  const pts = [[0, -0.34], [side * 0.3, -0.22], [side * 0.62, -0.06], [side * 0.86, 0.08], [side * 1.07, 0.22]];
  const trail = [[1.02, 0.29], [0.94, 0.35], [0.84, 0.41], [0.72, 0.46], [0.58, 0.5], [0.44, 0.53], [0.3, 0.53], [0.16, 0.5], [0, 0.44]];
  for (const [x, z] of trail) pts.push([side * x, z]);
  return pts;
}

function pteraTipShape(side) {
  return [
    [side * 0.5, -0.075], [side * 0.8, 0.06], [side * 1.07, 0.22], [side * 0.96, 0.335], [side * 0.8, 0.42], [side * 0.58, 0.47],
  ];
}

function buildPteraModel() {
  const body = buildMerged((b) => {
    // 躯干：尾根 → 胸 → 肩
    b.add(primSpine(
      [[0, 0.02, 0.56], [0, 0.03, 0.26], [0, 0.04, -0.08], [0, 0.09, -0.4]],
      [[0.12, 0.12], [0.25, 0.24], [0.3, 0.28], [0.2, 0.21]],
      8, 'pteraBody', { colorFn: countershade('pteraBody', 'pteraWingTip', 'pteraBelly', 0.8, -0.15), ...NO_CAPS }
    ));
    // 弯曲的颈部
    b.add(primSpine(
      [[0, 0.12, -0.4], [0, 0.24, -0.62], [0, 0.44, -0.82], [0, 0.62, -0.96]],
      [[0.17, 0.18], [0.135, 0.14], [0.115, 0.12], [0.13, 0.13]],
      7, 'pteraBody', { colorFn: countershade('pteraBody', 'pteraWingTip', 'pteraBelly', 0.78, -0.1), ...NO_CAPS }
    ));
    // 颅骨
    b.add(primSpine(
      [[0, 0.63, -0.92], [0, 0.67, -1.08], [0, 0.66, -1.28]],
      [[0.14, 0.145], [0.18, 0.17], [0.115, 0.115]],
      8, 'pteraBody', { colorFn: countershade('pteraBody', 'pteraWingTip', 'pteraBelly', 0.72, -0.05), ...NO_CAPS }
    ));
    // 细长无齿的角质长喙（上喙弯曲收尖，下喙略短并稍向下，留出细缝）
    b.add(primSpine(
      [[0, 0.645, -1.22], [0, 0.63, -1.55], [0, 0.585, -1.9], [0, 0.52, -2.2], [0, 0.47, -2.34]],
      [[0.115, 0.095], [0.08, 0.065], [0.048, 0.038], [0.022, 0.018], [0.006, 0.006]],
      6, 'pteraBeak', { colors: ['pteraBeak', 'pteraBeak', 'pteraCrest', 'pteraCrest'], ...END_CAP }
    ));
    b.add(primSpine(
      [[0, 0.575, -1.2], [0, 0.54, -1.55], [0, 0.49, -1.9], [0, 0.44, -2.14]],
      [[0.085, 0.045], [0.05, 0.03], [0.028, 0.018], [0.006, 0.006]],
      6, 'pteraCrest', END_CAP
    ));
    // 后掠的骨质长冠（薄刃状放样，沿颅顶向后上方扫出）
    b.add(primSpine(
      [[0, 0.74, -1.04], [0, 0.89, -0.82], [0, 0.95, -0.52], [0, 0.93, -0.26]],
      [[0.065, 0.095], [0.055, 0.17], [0.036, 0.135], [0.006, 0.016]],
      6, 'pteraCrest', NO_CAPS
    ));
    for (const side of [-1, 1]) {
      // 眼窝与琥珀色眼球（嵌在颅侧）
      b.add(primEllipsoid(0.048, 0.044, 0.052, 6, 2, 'pteraWingTip'), makeT(side * 0.155, 0.7, -1.2));
      b.add(primEllipsoid(0.034, 0.032, 0.034, 6, 2, 'pteraEye', { e: 0.75 }), makeT(side * 0.188, 0.705, -1.215));
      // 悬垂的细后肢与足部
      b.add(primSpine(
        [[side * 0.14, -0.1, 0.2], [side * 0.175, -0.34, 0.26], [side * 0.18, -0.56, 0.34], [side * 0.17, -0.64, 0.3]],
        [[0.06, 0.065], [0.048, 0.052], [0.036, 0.038], [0.028, 0.028]],
        5, 'pteraBody', { colorFn: countershade('pteraBody', 'pteraWingTip', 'pteraBelly', 0.78, -0.15), ...NO_CAPS }
      ));
      b.add(primSpine([[side * 0.17, -0.635, 0.3], [side * 0.17, -0.67, 0.2], [side * 0.16, -0.685, 0.1]], [[0.036, 0.02], [0.03, 0.016], [0.012, 0.008]], 4, 'pteraWingInner', { colors: ['pteraWingInner', 'pteraWingTip'], ...NO_CAPS }));
    }
    // 短尾
    b.add(primSpine(
      [[0, 0.02, 0.5], [0, 0.005, 0.78], [0, -0.015, 1.02]],
      [[0.1, 0.1], [0.055, 0.052], [0.012, 0.012]],
      6, 'pteraBody', { colorFn: countershade('pteraBody', 'pteraWingTip', 'pteraBelly', 0.78, -0.15), ...NO_CAPS }
    ));
  });

  const parts = [];
  for (const side of [-1, 1]) {
    const innerMesh = buildMerged((b) => {
      b.add(prismXZ(pteraInnerShape(side), -0.025, 0.025, 'pteraWing', { topColor: 'pteraWing', bottomColor: 'pteraWingInner', sideColor: 'pteraWingTip' }));
      // 肱骨：沿前缘的圆润骨管
      b.add(primSpine([[side * 0.05, 0.055, -0.29], [side * 0.5, 0.06, -0.31], [side * 0.95, 0.055, -0.345]], [[0.06, 0.05], [0.07, 0.055], [0.05, 0.045]], 5, 'pteraBody', NO_CAPS));
    });
    const outerMesh = buildMerged((b) => {
      b.add(prismXZ(pteraOuterShape(side), -0.02, 0.02, 'pteraWing', { topColor: 'pteraWing', bottomColor: 'pteraWingInner', sideColor: 'pteraWingTip' }));
      b.add(prismXZ(pteraTipShape(side), 0.024, 0.038, 'pteraWingTip', { topColor: 'pteraWingTip', bottomColor: 'pteraWingTip', sideColor: 'pteraWingTip' }));
      // 翼指骨：自肘部沿前缘扫向翼尖
      b.add(primSpine([[0, 0.055, -0.335], [side * 0.52, 0.06, -0.06], [side * 1.05, 0.055, 0.215]], [[0.06, 0.05], [0.045, 0.04], [0.014, 0.014]], 5, 'pteraBody', NO_CAPS));
    });
    const innerT = (t) => makeT(
      side * 0.24, 0.18, -0.12,
      side * 0.022 * Math.sin(t * 1.7 - 0.3),
      0,
      side * (0.22 + 0.045 * Math.sin(t * 1.7))
    );
    const outerT = (t) => makeT(
      side * 0.95, 0.015, -0.3,
      0,
      side * -0.04,
      side * (-0.05 + 0.06 * Math.sin(t * 1.7 - 0.65))
    );
    parts.push({ mesh: innerMesh, T: innerT });
    parts.push({ mesh: outerMesh, T: (t) => mulT(innerT(t), outerT(t)) });
  }

  return {
    type: 'ptera',
    rootY: 2.55,
    bobAmp: 0.07,
    bobFreq: 1.5,
    rollAmp: 0.018,
    rollFreq: 1.1,
    lean: 0,
    pitchAmp: 0.018,
    pitchFreq: 1.3,
    body,
    parts,
    glows: [
      { x: -0.19, y: 0.705, z: -1.25, r: 0.22, c: 'pteraEye', a: 0.12 },
      { x: 0.19, y: 0.705, z: -1.25, r: 0.22, c: 'pteraEye', a: 0.12 },
    ],
    shadow: { rx: 1.45, rz: 1.2, alpha: 0.13 },
  };
}

function buildRexModel() {
  const body = buildMerged((b) => {
    // 躯干：尾根 → 骨盆 → 胸腹 → 肩，连续放样并叠加锈褐背纹
    b.add(primSpine(
      [[0, 0.98, 1.08], [0, 0.95, 0.6], [0, 0.93, 0.06], [0, 0.99, -0.46], [0, 1.14, -0.86]],
      [[0.4, 0.44], [0.6, 0.68], [0.67, 0.77], [0.64, 0.75], [0.44, 0.52]],
      10, 'rexBody', { colorFn: countershade('rexBody', 'rexDark', 'rexBelly', 0.86, -0.16, 'rexStripe', [1, 3], 0.8), capStart: false, capEnd: false }
    ));
    // 粗壮前倾的颈部
    b.add(primSpine(
      [[0, 1.12, -0.78], [0, 1.38, -0.98], [0, 1.64, -1.18], [0, 1.8, -1.36]],
      [[0.45, 0.5], [0.41, 0.45], [0.36, 0.38], [0.36, 0.35]],
      8, 'rexBody', { colorFn: countershade('rexBody', 'rexDark', 'rexBelly', 0.86, -0.2, 'rexStripe', [1], 0.75), capStart: false, capEnd: false }
    ));
    // 颅骨与厚重上颌（自后颅向前收窄）
    b.add(primSpine(
      [[0, 1.82, -1.28], [0, 1.93, -1.52], [0, 1.9, -1.84], [0, 1.82, -2.14], [0, 1.76, -2.42], [0, 1.73, -2.58]],
      [[0.34, 0.32], [0.41, 0.37], [0.35, 0.3], [0.275, 0.235], [0.2, 0.17], [0.085, 0.08]],
      9, 'rexBody', { colorFn: countershade('rexBody', 'rexDark', 'rexBelly', 0.72, -0.55), ...END_CAP }
    ));
    for (const side of [-1, 1]) {
      // 厚重眉脊与深陷眼窝
      b.add(primSpine([[side * 0.24, 2.03, -1.5], [side * 0.33, 2.01, -1.68], [side * 0.3, 1.97, -1.86]], [[0.1, 0.075], [0.1, 0.07], [0.05, 0.04]], 5, 'rexDark', NO_CAPS));
      b.add(primEllipsoid(0.078, 0.066, 0.082, 6, 2, 'rexDark'), makeT(side * 0.325, 1.93, -1.86));
      b.add(primEllipsoid(0.052, 0.048, 0.052, 6, 2, 'rexEye', { e: 0.75 }), makeT(side * 0.386, 1.935, -1.88));
      // 鼻孔脊
      b.add(primSpine([[side * 0.08, 1.93, -2.4], [side * 0.11, 1.9, -2.5]], [[0.045, 0.03], [0.03, 0.022]], 4, 'rexDark', NO_CAPS));
      // 上颌利齿（沿吻部两侧向后递减）
      for (const [z, yy, xx, h] of [[-1.92, 1.62, 0.3, 0.26], [-2.1, 1.6, 0.27, 0.25], [-2.27, 1.58, 0.22, 0.22], [-2.42, 1.575, 0.16, 0.19]]) {
        b.add(primPyramid(0.062, h, 4, 'teeth'), makeT(side * xx, yy, z, Math.PI - 0.05, Math.PI / 4, 0));
      }
      // 标志性的小前肢（两段放样 + 双爪）
      b.add(primSpine([[side * 0.6, 0.94, -0.82], [side * 0.7, 0.82, -0.98], [side * 0.66, 0.68, -1.1]], [[0.095, 0.1], [0.075, 0.08], [0.05, 0.055]], 5, 'rexBody', { colors: ['rexBody', 'rexBelly'], ...NO_CAPS }));
      b.add(primSpine([[side * 0.66, 0.68, -1.1], [side * 0.62, 0.6, -1.2], [side * 0.6, 0.54, -1.27]], [[0.032, 0.032], [0.024, 0.024], [0.006, 0.006]], 4, 'rexDark', NO_CAPS));
      b.add(primSpine([[side * 0.7, 0.68, -1.09], [side * 0.71, 0.61, -1.19], [side * 0.71, 0.56, -1.25]], [[0.03, 0.03], [0.022, 0.022], [0.006, 0.006]], 4, 'rexDark', NO_CAPS));
    }
    // 低伏的圆润背脊鳞板
    for (const [sx, sy, sz, sh] of [[0, 1.82, -0.3, 0.16], [0, 1.82, 0.16, 0.17], [0, 1.78, 0.62, 0.16], [0, 1.68, 1.04, 0.14]]) {
      b.add(primSpine([[sx, sy - 0.08, sz], [sx, sy + sh * 0.45, sz + 0.05], [sx, sy + sh, sz + 0.14]], [[0.09, 0.06], [0.075, sh * 0.55], [0.02, 0.02]], 5, 'rexDark', NO_CAPS));
    }
  });

  // 可开合的下颌（绕颅骨后下方铰接，仅做轻微呼吸式开合）
  const jaw = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0, 0], [0, -0.07, -0.42], [0, -0.06, -0.9], [0, -0.02, -1.2]],
      [[0.3, 0.15], [0.275, 0.14], [0.21, 0.11], [0.07, 0.05]],
      8, 'rexBelly', { colorFn: countershade('rexBelly', 'rexDark', 'rexBelly', 0.35, -0.1), ...END_CAP }
    ));
    for (const side of [-1, 1]) {
      for (const [z, xx, h] of [[-0.44, 0.2, 0.2], [-0.74, 0.165, 0.18], [-1.0, 0.115, 0.15]]) {
        b.add(primPyramid(0.052, h, 4, 'teeth'), makeT(side * xx, 0.015, z, 0.05, Math.PI / 4, 0));
      }
    }
  });

  // 收细的沉重长尾（带两道锈色环纹，仅做小幅度平衡摆动）
  const tailMesh = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0, 0], [0, -0.03, 0.6], [0, -0.09, 1.2], [0, -0.16, 1.8], [0, -0.23, 2.35], [0, -0.27, 2.78]],
      [[0.42, 0.46], [0.34, 0.38], [0.26, 0.29], [0.18, 0.2], [0.1, 0.11], [0.024, 0.028]],
      8, 'rexBody', { colorFn: countershade('rexBody', 'rexDark', 'rexBelly', 0.85, -0.2, 'rexStripe', [1, 3], 0.8), ...END_CAP }
    ));
  });

  // 后肢三段式结构：粗壮大腿 → 小腿 → 厚重足掌与三趾利爪，均为圆润放样体
  const L1 = 0.72, L2 = 0.62;
  const thighMesh = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0.1, 0.03], [0, -0.16, 0.05], [0, -0.44, 0.03], [0, -L1 - 0.01, 0.0]],
      [[0.27, 0.4], [0.33, 0.46], [0.27, 0.36], [0.16, 0.2]],
      7, 'rexBody', { colorFn: countershade('rexBody', 'rexDark', 'rexBelly', 0.86, -0.3), ...NO_CAPS }
    ));
  });
  const shinMesh = buildMerged((b) => {
    b.add(primSpine(
      [[0, 0.02, 0.0], [0, -0.28, 0.02], [0, -L2, 0.04]],
      [[0.17, 0.2], [0.13, 0.155], [0.115, 0.135]],
      6, 'rexBody', { colorFn: countershade('rexBody', 'rexDark', 'rexBelly', 0.8, -0.1), ...NO_CAPS }
    ));
  });
  const footMesh = buildMerged((b) => {
    b.add(primEllipsoid(0.19, 0.1, 0.26, 7, 2, 'rexDark', { altColor: 'rexBody' }), makeT(0, -0.02, -0.1));
    for (const tx of [-0.14, 0, 0.14]) {
      b.add(primSpine(
        [[tx * 0.8, -0.03, -0.22], [tx * 1.05, -0.045, -0.48], [tx * 1.2, -0.055, -0.68]],
        [[0.085, 0.075], [0.07, 0.062], [0.045, 0.04]], 5, 'rexBody', NO_CAPS
      ));
      b.add(primSpine(
        [[tx * 1.2, -0.052, -0.67], [tx * 1.28, -0.06, -0.8], [tx * 1.3, -0.1, -0.9]],
        [[0.05, 0.048], [0.034, 0.034], [0.007, 0.008]], 4, 'rexBelly', NO_CAPS
      ));
    }
  });

  const leg = (t, side) => {
    const ph = t * 3.2 + (side > 0 ? Math.PI : 0) + 0.3;
    const hip = 0.12 + 0.34 * Math.sin(ph);
    const lift = Math.max(0, Math.cos(ph));
    const knee = -0.36 - 0.42 * lift;
    const footTarget = 0.05 + 0.22 * lift;
    const ankle = footTarget - hip - knee;
    return {
      hipT: makeT(side * 0.56, 0.8, 0.52, hip, 0, side * 0.03),
      kneeT: makeT(0, -L1, 0.0, knee, 0, 0),
      ankleT: makeT(0, -L2, 0.04, ankle, 0, 0),
    };
  };

  const parts = [
    {
      mesh: jaw,
      T: (t) => makeT(0, 1.61, -1.66, -(0.045 + 0.045 * (0.5 + 0.5 * Math.sin(t * 1.3 + 0.6))), 0, 0),
    },
    {
      mesh: tailMesh,
      T: (t) => makeT(0, 0.99, 1.0, 0.015, Math.sin(t * 1.5 + 0.3) * 0.035, 0),
    },
  ];
  for (const side of [-1, 1]) {
    parts.push({ mesh: thighMesh, T: (t) => leg(t, side).hipT });
    parts.push({ mesh: shinMesh, T: (t) => { const l = leg(t, side); return mulT(l.hipT, l.kneeT); } });
    parts.push({ mesh: footMesh, T: (t) => { const l = leg(t, side); return mulT(mulT(l.hipT, l.kneeT), l.ankleT); } });
  }

  return {
    type: 'rex',
    rootY: 0.67,
    bobAmp: 0.02,
    bobFreq: 6.4,
    rollAmp: 0.01,
    rollFreq: 1.6,
    lean: -0.015,
    pitchAmp: 0.007,
    pitchFreq: 6.4,
    body,
    parts,
    glows: [
      { x: -0.39, y: 1.94, z: -1.9, r: 0.25, c: 'rexEye', a: 0.12 },
      { x: 0.39, y: 1.94, z: -1.9, r: 0.25, c: 'rexEye', a: 0.12 },
    ],
    shadow: { rx: 1.5, rz: 2.1, alpha: 0.28 },
  };
}

let _modelsCache = null;
function getModels() {
  if (_modelsCache) return _modelsCache;
  _modelsCache = {
    player: buildPlayerMesh(),
    raptor: buildRaptorModel(),
    ptera: buildPteraModel(),
    rex: buildRexModel(),
    energyCore: buildMerged((b) => {
      b.add(primIcosa(0.5, 'energyCore', { e: 1, altColor: 'energyCore2' }));
    }),
    energySat: primOcta(0.11, 0.11, 0.11, 'energyHalo', { e: 1 }),
    rockObstacle: buildRockObstacle(),
    pylonObstacle: buildPylonObstacle(),
  };
  return _modelsCache;
}

// ───────────────────────── 能量包辅助 ─────────────────────────

function circlePoints(cx, cy, cz, radius, ux, uy, uz, vx, vy, vz, segs = 28, rot = 0) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = rot + (i / segs) * TAU;
    const ca = Math.cos(a) * radius, sa = Math.sin(a) * radius;
    pts.push([cx + ux * ca + vx * sa, cy + uy * ca + vy * sa, cz + uz * ca + vz * sa]);
  }
  return pts;
}

// ───────────────────────── 障碍物模型 ─────────────────────────

function buildRockObstacle() {
  const glows = [
    { x: -1.62, y: 1.02, z: -1.22, r: 0.75, c: 'obstacleGlow', a: 0.55 },
    { x: 1.62, y: 1.02, z: -1.22, r: 0.75, c: 'obstacleGlow', a: 0.55 },
  ];
  const mesh = buildMerged((b) => {
    // 防撞梁：朝向镜头的一面为警示条纹
    const bumper = primBox(4.0, 0.54, 0.56, 'obstacleMetal', { topColor: 'obstacleMetalTop' });
    bumper.faces[1].c = 'hazard';
    bumper.faces[1].st = 'hazard';
    b.add(bumper, makeT(0, 0.56, -0.92));
    // 支脚
    for (const x of [-1.55, 1.55]) {
      b.add(primBox(0.42, 0.32, 1.7, 'obstacleMetal'), makeT(x, 0.16, 0.1));
    }
    // 三块嶙峋巨石（位于警示梁后方）
    b.add(primIcosa(1.0, 'obstacleRock', { sx: 1.0, sy: 1.75, sz: 1.0, altColor: 'obstacleRock2' }), makeT(-1.15, 1.85, 0.15, 0.2, 0.4, 0.12));
    b.add(primIcosa(1.0, 'obstacleRock', { sx: 1.25, sy: 2.2, sz: 1.12, altColor: 'obstacleRock2' }), makeT(0.32, 2.25, 0.3, 0.15, 1.1, -0.1));
    b.add(primIcosa(1.0, 'obstacleRock', { sx: 0.9, sy: 1.5, sz: 0.94, altColor: 'obstacleRock2' }), makeT(1.26, 1.55, 0.1, 0.25, 2.0, 0.1));
    // 顶部尖岩
    b.add(primPyramid(0.46, 1.2, 4, 'obstacleRock'), makeT(-1.05, 3.5, 0.15, 0, 0.5, 0.25));
    b.add(primPyramid(0.52, 1.25, 4, 'obstacleRock2'), makeT(0.25, 4.35, 0.3, 0, 0.2, -0.15));
    b.add(primPyramid(0.42, 1.1, 4, 'obstacleRock'), makeT(1.25, 2.9, 0.1, 0, 0.7, 0.3));
    // 警示灯
    for (const x of [-1.62, 1.62]) {
      b.add(primOcta(0.17, 0.17, 0.17, 'obstacleGlow', { e: 1 }), makeT(x, 1.02, -1.18));
    }
  });
  return { type: 'rock', mesh, glows, halfWidth: 2.0, halfDepth: 1.15, shadow: { rx: 2.2, rz: 1.5, alpha: 0.34 } };
}

function buildPylonObstacle() {
  const glows = [
    { x: -0.95, y: 3.58, z: -0.2, r: 0.85, c: 'obstacleGlow', a: 0.55 },
    { x: 0.95, y: 3.58, z: -0.2, r: 0.85, c: 'obstacleGlow', a: 0.55 },
    { x: 0, y: 2.15, z: -0.45, r: 0.6, c: 'obstacleGlow', a: 0.4 },
  ];
  const mesh = buildMerged((b) => {
    for (const side of [-1, 1]) {
      // 底座
      b.add(primBox(0.95, 0.3, 2.0, 'obstacleMetal'), makeT(side * 1.32, 0.15, 0.15));
      // 内倾立柱
      const lean = makeT(side * 1.2, 0, 0.05, 0, 0, side * 0.13);
      b.add(primBox(0.4, 3.2, 0.48, 'obstacleMetal'), mulT(lean, makeT(0, 1.72, 0)));
      b.add(primBox(0.5, 0.62, 0.56, 'hazard'), mulT(lean, makeT(0, 2.75, 0)), null, { st: 'hazard' });
      b.add(primBox(0.5, 0.5, 0.56, 'hazard'), mulT(lean, makeT(0, 1.05, 0)), null, { st: 'hazard' });
      b.add(primBox(0.6, 0.16, 0.64, 'obstacleMetalTop'), mulT(lean, makeT(0, 3.36, 0)));
      // 斜撑
      b.add(primBox(0.18, 2.25, 0.18, 'obstacleMetal'), makeT(side * 0.72, 1.5, 0.28, 0, 0, side * 0.72));
      // 顶部警示灯
      b.add(primOcta(0.18, 0.18, 0.18, 'obstacleGlow', { e: 1 }), makeT(side * 0.95, 3.58, -0.16));
    }
    // 横梁与警示板
    b.add(primBox(3.4, 0.36, 0.46, 'obstacleMetal'), makeT(0, 2.15, 0.1));
    b.add(primBox(2.9, 0.58, 0.16, 'hazard'), makeT(0, 1.46, -0.42), null, { st: 'hazard' });
    // 中央警示灯
    b.add(primOcta(0.34, 0.34, 0.22, 'obstacleGlow', { e: 1 }), makeT(0, 2.15, -0.32));
  });
  return { type: 'pylon', mesh, glows, halfWidth: 2.0, halfDepth: 1.1, shadow: { rx: 2.2, rz: 1.25, alpha: 0.34 } };
}

let _debrisCache = new Map();
function getDebrisMesh(color) {
  const key = (color[0] | 0) + ',' + (color[1] | 0) + ',' + (color[2] | 0);
  let mesh = _debrisCache.get(key);
  if (!mesh) {
    const c = [color[0] | 0, color[1] | 0, color[2] | 0];
    mesh = buildMerged((b) => {
      b.add(primOcta(1, 1.1, 1, c, { altColor: [c[0] * 0.82, c[1] * 0.82, c[2] * 0.82] }));
    });
    _debrisCache.set(key, mesh);
  }
  return mesh;
}

// ───────────────────────── 运行时提交辅助 ─────────────────────────

function submitMonster(renderer, m, pal, time) {
  const model = m.model;
  const t = time + m.animOffset;
  const bob = Math.sin(t * model.bobFreq + m.phase) * model.bobAmp;
  let roll = Math.sin(t * model.rollFreq + m.phase) * model.rollAmp;
  if (model.type === 'ptera') roll += -(m.faceYaw || 0) * 0.7; // 盘旋时随转向压坡度
  const pitch = (model.lean || 0) + (model.pitchAmp || 0) * Math.sin(t * (model.pitchFreq || 1) + m.phase);
  const rootT = makeT(m.x, model.rootY + bob, m.z, pitch, m.faceYaw || 0, roll, m.scale, m.scale, m.scale);
  renderer.submitMesh(model.body, rootT);
  for (let i = 0; i < model.parts.length; i++) {
    const part = model.parts[i];
    renderer.submitMesh(part.mesh, mulT(rootT, part.T(t)));
  }
  // 阴影
  renderer.queueShadow(m.x, m.z + 0.1, model.shadow.rx * m.scale, model.shadow.rz * m.scale, model.shadow.alpha, 0.03);
  // 眼部微弱反光（白天几乎不可见，夜间在月光下略明显）
  const gs = model.glows;
  const glowMul = 0.72 + 0.78 * pal.mix;
  for (let i = 0; i < gs.length; i++) {
    const g = gs[i];
    const p = applyTPoint(rootT, g.x, g.y, g.z);
    const col = pal.glow[g.c] || pal.colors[g.c];
    const pulse = 0.94 + 0.06 * Math.sin(t * 2.1 + i * 1.7);
    renderer.addGlow(p[0], p[1], p[2], g.r * m.scale * pulse, col, g.a * glowMul);
  }
}

function applyTPoint(T, x, y, z) {
  const m = T.m, t = T.t;
  return [
    m[0] * x + m[1] * y + m[2] * z + t[0],
    m[3] * x + m[4] * y + m[5] * z + t[1],
    m[6] * x + m[7] * y + m[8] * z + t[2],
  ];
}

function submitObstacle(renderer, o, pal, time) {
  const rootT = makeTranslate(o.x, 0, o.z);
  renderer.submitMesh(o.model.mesh, rootT);
  renderer.queueShadow(o.x, o.z, o.model.shadow.rx, o.model.shadow.rz, o.model.shadow.alpha, 0.03);
  for (let i = 0; i < o.model.glows.length; i++) {
    const g = o.model.glows[i];
    const p = applyTPoint(rootT, g.x, g.y, g.z);
    const pulse = 0.75 + 0.45 * Math.max(0, Math.sin(time * 7.5 + i * Math.PI));
    const col = pal.glow[g.c] || pal.colors[g.c];
    renderer.addGlow(p[0], p[1], p[2], g.r * pulse, col, g.a * (0.75 + 0.25 * pulse));
  }
}

function submitEnergy(renderer, e, pal, time) {
  const models = getModels();
  const t = time + e.animOffset;
  const bobY = 1.95 + Math.sin(t * 2.6) * 0.2;
  const cx = e.x, cy = bobY, cz = e.z;
  const pop = e.scale;
  // 核心宝石
  const coreT = makeT(cx, cy, cz, t * 0.9, t * 2.4, 0, pop, pop, pop);
  renderer.submitMesh(models.energyCore, coreT);
  // 四颗环绕晶体
  for (let i = 0; i < 4; i++) {
    const a = t * 1.8 + (i * Math.PI) / 2;
    const sx = cx + Math.cos(a) * 1.4 * pop;
    const sy = cy + Math.sin(a * 2 + i) * 0.35;
    const sz = cz + Math.sin(a) * 1.4 * pop;
    renderer.submitMesh(models.energySat, makeT(sx, sy, sz, t * 3 + i, t * 2 + i, 0, pop, pop, pop));
  }
  // 加色光环
  const halo = pal.glow.energy;
  const cyan = pal.glow.energyRingB;
  const pulse = 0.9 + 0.12 * Math.sin(t * 4.4);
  renderer.addGlow(cx, cy, cz, 2.6 * pop * pulse, halo, 0.62);
  renderer.addGlow(cx, cy, cz, 1.2 * pop, cyan, 0.32);
  // 两个旋转的倾斜陀螺环：u 与 v 为倾斜平面的正交基
  const tiltA = 1.15, spinA = t * 1.2;
  const ca2 = Math.cos(tiltA), sa2 = Math.sin(tiltA);
  const ringA = circlePoints(
    cx, cy, cz, 1.1 * pop,
    Math.cos(spinA), 0, -Math.sin(spinA),
    Math.cos(sa2) * Math.sin(spinA), -sa2, Math.cos(sa2) * Math.cos(spinA),
    28
  );
  renderer.addPolyline3D(ringA, halo, 0.075, 0.95, true);
  const tiltB = 0.78, spinB = -t * 0.95;
  const cb2 = Math.cos(tiltB), sb2 = Math.sin(tiltB);
  const ringB = circlePoints(
    cx, cy, cz, 1.28 * pop,
    Math.cos(spinB), 0, -Math.sin(spinB),
    cb2 * Math.sin(spinB), sb2, cb2 * Math.cos(spinB),
    28
  );
  renderer.addPolyline3D(ringB, cyan, 0.06, 0.85, true);
  // 线框笼（旋转八面体的 8 条棱）
  const cageR = 0.88 * pop;
  const top = [cx, cy + cageR, cz];
  const bot = [cx, cy - cageR, cz];
  for (let i = 0; i < 4; i++) {
    const phi = t * 0.9 + (i * Math.PI) / 2;
    const cp = Math.cos(phi), sp = Math.sin(phi);
    const p1 = [cx + cp * cageR, cy, cz + sp * cageR];
    const p2 = [cx - sp * cageR, cy, cz + cp * cageR];
    renderer.addLine3D(top, p1, cyan, 0.035, 0.55);
    renderer.addLine3D(top, p2, cyan, 0.035, 0.55);
    renderer.addLine3D(bot, p1, cyan, 0.035, 0.4);
    renderer.addLine3D(bot, p2, cyan, 0.035, 0.4);
  }
  // 光柱
  const beamTop = [cx, cy + 9, cz];
  const beamBottom = [cx, cy + 0.4, cz];
  renderer.addLine3D(beamBottom, beamTop, halo, 0.42, 0.16);
  renderer.addLine3D(beamBottom, beamTop, halo, 0.12, 0.3);
  renderer.addGlow(cx, cy + 8.6, cz, 1.2, halo, 0.35);
}
