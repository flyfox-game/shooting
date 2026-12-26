/* ==========================================================================
   逐光 · RIFT RUNNER — 主题调色板与全部 3D 模型（纯几何体拼装）
   ========================================================================== */

const PALETTE_KEYS = [
  'skyZenith', 'skyHorizon', 'skyGround', 'skyGlow', 'bandColor', 'sunColor',
  'fog', 'cliffNear', 'cliffMid', 'cliffFar', 'ground', 'road', 'roadLine',
  'curb', 'edgeGlow', 'post', 'postGlow', 'particle', 'lineColor', 'cloudColor',
];

// 实体材质：白天 / 黑夜两种取值（多数保持稳定，发光体在夜间提亮）
const ENTITY_COLORS = {
  hull: ['#f3e8d4', '#f3e8d4'],
  hullDark: ['#27232f', '#1e2038'],
  accent: ['#ff5a1f', '#ff7a35'],
  glass: ['#1b6678', '#39d8f2'],
  glassDark: ['#0e3340', '#0d2a48'],

  flame: ['#ffb145', '#58e7ff'],
  flameCore: ['#fff3cf', '#e6fcff'],

  // 恐龙：迅猛龙（绿+橙纹）、翼龙（玫红+金冠）、霸王龙（靛紫+橙脊）
  raptorBody: ['#3faf6a', '#39d98f'],
  raptorDark: ['#1f7a4e', '#1a8f6a'],
  raptorStripe: ['#ff9f1c', '#ffc14d'],
  raptorBelly: ['#e8e2ae', '#c9f2c4'],
  raptorEye: ['#ffe14a', '#fff07a'],

  pteraBody: ['#c23a76', '#e24a9a'],
  pteraWing: ['#ff5f8f', '#ff77b8'],
  pteraWingDark: ['#7a235f', '#7c2c86'],
  pteraCrest: ['#ffb03b', '#ffd166'],
  pteraBeak: ['#f3e3c2', '#ece6ff'],
  pteraEye: ['#ffe14a', '#fff5a0'],

  rexBody: ['#5b3bb5', '#6149d8'],
  rexDark: ['#3a2380', '#3c2f9c'],
  rexBelly: ['#d9c9a8', '#cbc4f2'],
  rexStripe: ['#ff6b35', '#ff8a5c'],
  rexEye: ['#ffb703', '#ffd166'],
  teeth: ['#fff4d6', '#f2f0ff'],

  energyCore: ['#ffe07a', '#fff0a8'],
  energyCore2: ['#ffc94d', '#ffe27a'],
  energyHalo: ['#ffd166', '#ffd166'],
  energyRingB: ['#36d9f2', '#66f5ff'],
  energyWire: ['#6cf2ff', '#9af7ff'],

  bulletCore: ['#fff8dc', '#ffffff'],
  bulletGlow: ['#ffaf24', '#9cf0ff'],

  obstacleRock: ['#8a5a45', '#45438f'],
  obstacleRock2: ['#744838', '#3a387e'],
  obstacleMetal: ['#5d504b', '#41447c'],
  obstacleMetalTop: ['#7c6a60', '#555a96'],
  obstacleGlow: ['#ffb703', '#ffd166'],
  hazard: ['#ffc12e', '#ffc12e'],

  crystalA: ['#27c9c2', '#2ef2e2'],
  crystalB: ['#ff7a59', '#ff4d8d'],
  postCap: ['#ff9838', '#3ee6ff'],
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
  // 晶体发光：夜间更亮更饱和
  const glowA = lerp(1.0, 1.22, mix);
  const glowB = lerp(1.0, 1.22, mix);
  colors.crystalA = colors.crystalA.map((v) => Math.min(255, v * glowA));
  colors.crystalB = colors.crystalB.map((v) => Math.min(255, v * glowB));

  const sunVisual = normalize3(
    lerp(D.sunDir[0], N.sunDir[0], mix),
    lerp(D.sunDir[1], N.sunDir[1], mix),
    lerp(D.sunDir[2], N.sunDir[2], mix)
  );
  const lightDir = normalize3(
    lerp(-0.45, 0.36, mix),
    lerp(0.74, 0.68, mix),
    lerp(-0.5, -0.62, mix)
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
    crystalPulse: lerp(0.35, 1.0, mix),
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
    lightColor: flipRgb([1.0, 0.93, 0.82], [0.62, 0.76, 1.0], mix, 1),
    lightInt: lerp(0.74, 0.54, mix),
    ambSky: flipRgb([0.62, 0.66, 0.73], [0.34, 0.38, 0.62], mix, 1),
    ambGround: flipRgb([0.42, 0.33, 0.28], [0.13, 0.11, 0.25], mix, 1),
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
// 三种恐龙均面向 -Z（朝向玩家/镜头）：
//   · 迅猛龙 raptor —— 双足奔跑的陆行恐龙，速度快、体型轻巧
//   · 翼龙   ptera  —— 拍动双翼的飞行恐龙，左右盘旋逼近
//   · 霸王龙 rex    —— 体型庞大的陆行重装恐龙，迈步沉重

function buildRaptorModel() {
  const body = buildMerged((b) => {
    // 流线型躯干
    b.add(primOcta(0.6, 0.58, 1.12, 'raptorBody', { altColor: 'raptorDark' }), makeT(0, 0.16, 0.08, 0.06, 0, 0));
    b.add(primIcosa(0.42, 'raptorBody', { sx: 0.86, sy: 0.86, sz: 1.15, altColor: 'raptorDark' }), makeT(0, 0.2, 0.06, 0.06, 0, 0));
    // 胸腹浅色
    b.add(primOcta(0.5, 0.44, 0.86, 'raptorBelly'), makeT(0, -0.04, -0.22));
    // 颈部
    b.add(primFrustum(0.36, 0.24, 0.95, 5, 'raptorBody', { rot: 0.3, bottom: false }), makeT(0, 0.3, -0.48, -1.0, 0, 0));
    // 颅骨与吻部
    b.add(primBox(0.46, 0.36, 0.58, 'raptorBody', { topColor: 'raptorDark', bottomColor: 'raptorBelly' }), makeT(0, 0.78, -1.36, 0.05, 0, 0));
    b.add(primBox(0.32, 0.23, 0.66, 'raptorBody', { topColor: 'raptorDark', bottomColor: 'raptorBelly' }), makeT(0, 0.74, -1.9, 0.05, 0, 0));
    // 鼻端
    b.add(primPyramid(0.17, 0.26, 4, 'raptorDark'), makeT(0, 0.73, -2.18, -Math.PI / 2, Math.PI / 4, 0));
    // 头冠羽（信号橙）
    b.add(primPyramid(0.1, 0.48, 4, 'raptorStripe'), makeT(0, 0.94, -1.14, 0.76, Math.PI / 4, 0));
    b.add(primPyramid(0.085, 0.4, 4, 'raptorStripe'), makeT(-0.14, 0.92, -1.08, 0.82, Math.PI / 4, -0.25));
    // 上颌利齿（尖端朝下）
    for (const [x, z, h] of [[-0.1, -1.86, 0.21], [0.1, -1.86, 0.21], [0, -2.04, 0.17]]) {
      b.add(primPyramid(0.055, h, 4, 'teeth'), makeT(x, 0.64, z, Math.PI, Math.PI / 4, 0));
    }
    // 发光眼、小前肢
    for (const side of [-1, 1]) {
      b.add(primOcta(0.085, 0.08, 0.055, 'raptorEye', { e: 1 }), makeT(side * 0.235, 0.85, -1.6));
      b.add(primPyramid(0.11, 0.46, 4, 'raptorBody'), makeT(side * 0.34, -0.05, -0.46, Math.PI - 0.55, Math.PI / 4, side * -0.2));
    }
    // 背部橙色条纹
    for (const [z, y, len] of [[-0.36, 0.66, 0.4], [0.16, 0.71, 0.42]]) {
      b.add(primBox(0.46, 0.07, len, 'raptorStripe'), makeT(0, y, z));
    }
  });

  // 可开合的下颌
  const jaw = buildMerged((b) => {
    b.add(primBox(0.28, 0.12, 0.74, 'raptorBelly', { topColor: 'raptorDark' }), makeT(0, -0.08, -0.42));
    for (const [x, z] of [[-0.08, -0.36], [0.08, -0.36]]) {
      b.add(primPyramid(0.05, 0.17, 4, 'teeth'), makeT(x, -0.02, z, 0, Math.PI / 4, 0));
    }
  });

  // 平衡尾（分两段收细，带条纹）
  const tail = buildMerged((b) => {
    b.add(primFrustum(0.36, 0.24, 1.0, 5, 'raptorBody', { rot: 0.3 }), makeT(0, 0, 0, Math.PI / 2, 0, 0));
    b.add(primFrustum(0.24, 0.04, 1.05, 5, 'raptorBody', { rot: 0.3, bottomColor: 'raptorDark' }), makeT(0, 0.02, 0.94, Math.PI / 2 - 0.1, 0, 0));
    b.add(primBox(0.32, 0.07, 0.3, 'raptorStripe'), makeT(0, 0.27, 0.45));
    // 尾部末端保持纯色
  });

  // 后肢（带三趾利爪）
  const leg = buildMerged((b) => {
    b.add(primBox(0.3, 0.6, 0.46, 'raptorBody', { bottomColor: 'raptorDark' }), makeT(0, -0.26, 0.02, -0.2, 0, 0));
    b.add(primBox(0.18, 0.68, 0.2, 'raptorDark'), makeT(0, -0.7, -0.14, 0.32, 0, 0));
    b.add(primBox(0.24, 0.13, 0.56, 'raptorDark'), makeT(0, -1.02, -0.3));
    for (const sx of [-0.08, 0.08]) {
      b.add(primPyramid(0.07, 0.26, 4, 'raptorBelly'), makeT(sx, -0.99, -0.56, -Math.PI / 2, Math.PI / 4, 0));
    }
  });

  const parts = [
    {
      mesh: jaw,
      T: (t) => makeT(0, 0.62, -1.5, -(0.14 + 0.13 * (0.5 + 0.5 * Math.sin(t * 9 + 1.2))), 0, 0),
    },
    {
      mesh: tail,
      T: (t) => makeT(0, 0.16, 0.72, 0.06, Math.sin(t * 5.2) * 0.24, 0),
    },
  ];
  for (const side of [-1, 1]) {
    parts.push({
      mesh: leg,
      T: (t) => {
        const ph = t * 10.5 + (side > 0 ? Math.PI : 0);
        return makeT(side * 0.4, 0.06, 0.56, Math.sin(ph) * 0.62, 0, side * 0.05);
      },
    });
  }

  return {
    type: 'raptor',
    rootY: 1.08,
    bobAmp: 0.07,
    bobFreq: 10.5,
    rollAmp: 0.045,
    rollFreq: 5.2,
    body,
    parts,
    glows: [
      { x: -0.235, y: 0.85, z: -1.68, r: 0.5, c: 'raptorEye', a: 0.5 },
      { x: 0.235, y: 0.85, z: -1.68, r: 0.5, c: 'raptorEye', a: 0.5 },
    ],
    shadow: { rx: 1.0, rz: 1.75, alpha: 0.32 },
  };
}

function pteraWingShape(side) {
  return [
    [0, -0.3], [side * 1.0, -0.36], [side * 2.6, 0.12], [side * 1.95, 0.48],
    [side * 1.1, 0.54], [side * 0.4, 0.76], [0, 0.52],
  ];
}

function buildPteraModel() {
  const body = buildMerged((b) => {
    // 轻盈躯干
    b.add(primOcta(0.6, 0.5, 1.15, 'pteraBody', { altColor: 'pteraWingDark' }), makeT(0, 0.05, 0.05));
    // 颈部
    b.add(primFrustum(0.27, 0.2, 0.78, 5, 'pteraBody', { rot: 0.3 }), makeT(0, 0.22, -0.55, -1.05, 0, 0));
    // 头骨
    b.add(primBox(0.35, 0.3, 0.52, 'pteraBody', { topColor: 'pteraWingDark', bottomColor: 'pteraBeak' }), makeT(0, 0.64, -1.34));
    // 长喙（上、下）
    b.add(primPyramid(0.19, 1.25, 4, 'pteraBeak'), makeT(0, 0.6, -1.55, -Math.PI / 2 + 0.1, Math.PI / 4, 0));
    b.add(primPyramid(0.13, 0.95, 4, 'pteraWingDark'), makeT(0, 0.49, -1.5, -Math.PI / 2 + 0.3, Math.PI / 4, 0));
    // 标志性的后掠头冠
    b.add(primPyramid(0.24, 1.15, 4, 'pteraCrest'), makeT(0, 0.82, -1.05, Math.PI / 2 - 0.42, Math.PI / 4, 0));
    for (const side of [-1, 1]) {
      b.add(primOcta(0.09, 0.085, 0.06, 'pteraEye', { e: 1 }), makeT(side * 0.19, 0.72, -1.5));
      // 悬垂的后肢与爪
      b.add(primBox(0.12, 0.62, 0.14, 'pteraWingDark'), makeT(side * 0.22, -0.48, 0.42, 0.35, 0, 0));
      b.add(primPyramid(0.085, 0.26, 4, 'pteraBeak'), makeT(side * 0.22, -0.77, 0.53, Math.PI - 0.2, Math.PI / 4, 0));
    }
    // 短尾
    b.add(primFrustum(0.16, 0.03, 0.85, 4, 'pteraBody'), makeT(0, 0.04, 0.98, Math.PI / 2 - 0.1, 0, 0));
  });

  const parts = [];
  for (const side of [-1, 1]) {
    const wingMesh = buildMerged((b) => {
      b.add(prismXZ(pteraWingShape(side), -0.045, 0.045, 'pteraWing', { topColor: 'pteraWing', sideColor: 'pteraWingDark', bottomColor: 'pteraWingDark' }));
      // 翼骨前缘
      b.add(primBox(1.0, 0.09, 0.11, 'pteraBody'), makeT(side * 0.5, 0.07, -0.32));
      b.add(primBox(1.55, 0.07, 0.09, 'pteraWingDark'), makeT(side * 1.62, 0.06, -0.06, 0, side * 0.16, 0));
      // 翼膜亮色骨条
      b.add(primBox(0.82, 0.045, 0.065, 'pteraCrest', { e: 0.4 }), makeT(side * 1.0, 0.065, 0.2, 0, side * -0.42, 0));
    });
    parts.push({
      mesh: wingMesh,
      T: (t) => {
        const flap = Math.sin(t * 5.8);
        return makeT(side * 0.3, 0.24, -0.08, 0, side * flap * 0.1, side * (0.07 + flap * 0.42));
      },
    });
  }

  return {
    type: 'ptera',
    rootY: 2.6,
    bobAmp: 0.17,
    bobFreq: 3.4,
    rollAmp: 0.06,
    rollFreq: 2.9,
    body,
    parts,
    glows: [
      { x: -0.19, y: 0.72, z: -1.58, r: 0.46, c: 'pteraEye', a: 0.5 },
      { x: 0.19, y: 0.72, z: -1.58, r: 0.46, c: 'pteraEye', a: 0.5 },
    ],
    shadow: { rx: 1.0, rz: 1.1, alpha: 0.2 },
  };
}

function buildRexModel() {
  const body = buildMerged((b) => {
    // 庞大躯干
    b.add(primIcosa(1.0, 'rexBody', { sx: 0.98, sy: 1.02, sz: 1.48, altColor: 'rexDark' }), makeT(0, 0.5, 0.3, 0.08, 0.2, 0));
    // 浅色腹部
    b.add(primOcta(0.74, 0.6, 1.2, 'rexBelly'), makeT(0, 0.02, -0.05, 0.05, 0, 0));
    // 粗壮颈部
    b.add(primBox(0.92, 0.78, 0.95, 'rexBody', { topColor: 'rexDark', bottomColor: 'rexBelly' }), makeT(0, 1.02, -0.72, -0.32, 0, 0));
    // 巨大头骨与上颌
    b.add(primBox(0.98, 0.78, 1.1, 'rexBody', { topColor: 'rexDark', bottomColor: 'rexBelly' }), makeT(0, 1.34, -1.36, 0.05, 0, 0));
    b.add(primBox(0.8, 0.48, 0.9, 'rexBody', { topColor: 'rexDark', bottomColor: 'rexBelly' }), makeT(0, 1.28, -2.08, 0.05, 0, 0));
    for (const side of [-1, 1]) {
      // 眉脊与发光眼
      b.add(primPyramid(0.15, 0.4, 4, 'rexDark'), makeT(side * 0.34, 1.72, -1.68, -Math.PI / 2 - 0.3, Math.PI / 4, side * 0.2));
      b.add(primOcta(0.12, 0.11, 0.08, 'rexEye', { e: 1 }), makeT(side * 0.43, 1.58, -1.86));
      // 标志性的小前肢
      b.add(primBox(0.17, 0.17, 0.58, 'rexBody'), makeT(side * 0.7, 0.5, -0.92, 0.55, side * 0.12, 0));
      b.add(primPyramid(0.08, 0.22, 4, 'rexBelly'), makeT(side * 0.7, 0.27, -1.12, Math.PI - 0.2, Math.PI / 4, 0));
      // 上颌利齿
      for (const [z, h] of [[-1.9, 0.36], [-2.24, 0.32]]) {
        b.add(primPyramid(0.1, h, 4, 'teeth'), makeT(side * 0.3, 1.06, z, Math.PI, Math.PI / 4, 0));
      }
    }
    // 背脊骨板
    for (const [z, y, h] of [[-0.45, 1.36, 0.42], [0.15, 1.42, 0.44], [0.82, 1.3, 0.38]]) {
      b.add(primPyramid(0.2, h, 4, 'rexStripe'), makeT(0, y, z, 0.55, Math.PI / 4, 0));
    }
  });

  // 可开合的血盆大口
  const jaw = buildMerged((b) => {
    b.add(primBox(0.76, 0.24, 1.3, 'rexBelly', { topColor: 'rexDark' }), makeT(0, -0.1, -0.68));
    for (const side of [-1, 1]) {
      b.add(primPyramid(0.09, 0.32, 4, 'teeth'), makeT(side * 0.27, 0.02, -0.42, 0, Math.PI / 4, 0));
    }
  });

  // 沉重长尾
  const tailMesh = buildMerged((b) => {
    b.add(primFrustum(0.64, 0.42, 1.25, 5, 'rexBody', { rot: 0.4, bottom: false }), makeT(0, 0, 0, Math.PI / 2, 0, 0));
    b.add(primFrustum(0.42, 0.08, 1.55, 5, 'rexBody', { rot: 0.4, bottomColor: 'rexDark' }), makeT(0, 0.03, 1.16, Math.PI / 2 - 0.08, 0, 0));
    b.add(primPyramid(0.16, 0.34, 4, 'rexStripe'), makeT(0, 0.52, 0.42, 0.5, Math.PI / 4, 0));
  });

  // 粗壮后肢
  const legMesh = buildMerged((b) => {
    b.add(primIcosa(0.6, 'rexBody', { sx: 0.82, sy: 1.05, sz: 1.2, altColor: 'rexDark' }), makeT(0, -0.3, 0.0));
    b.add(primBox(0.34, 0.82, 0.38, 'rexDark'), makeT(0, -0.84, -0.14, 0.18, 0, 0));
    b.add(primBox(0.44, 0.24, 0.85, 'rexDark', { topColor: 'rexBody' }), makeT(0, -1.24, -0.36));
    for (const sx of [-0.13, 0.13]) {
      b.add(primPyramid(0.1, 0.32, 4, 'rexBelly'), makeT(sx, -1.22, -0.74, -Math.PI / 2, Math.PI / 4, 0));
    }
  });

  const parts = [
    {
      mesh: jaw,
      T: (t) => makeT(0, 1.0, -1.38, -(0.16 + 0.15 * (0.5 + 0.5 * Math.sin(t * 3.8 + 0.6))), 0, 0),
    },
    {
      mesh: tailMesh,
      T: (t) => makeT(0, 0.38, 1.45, 0.05, Math.sin(t * 3.2) * 0.22, 0),
    },
  ];
  for (const side of [-1, 1]) {
    parts.push({
      mesh: legMesh,
      T: (t) => makeT(side * 0.62, 0.16, 0.58, Math.sin(t * 4.8 + (side > 0 ? 0 : Math.PI)) * 0.42, 0, 0),
    });
  }

  return {
    type: 'rex',
    rootY: 1.24,
    bobAmp: 0.08,
    bobFreq: 4.8,
    rollAmp: 0.05,
    rollFreq: 2.4,
    body,
    parts,
    glows: [
      { x: -0.43, y: 1.58, z: -1.94, r: 0.56, c: 'rexEye', a: 0.55 },
      { x: 0.43, y: 1.58, z: -1.94, r: 0.56, c: 'rexEye', a: 0.55 },
    ],
    shadow: { rx: 1.55, rz: 2.05, alpha: 0.36 },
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
  const roll = Math.sin(t * model.rollFreq + m.phase) * model.rollAmp;
  const rootT = makeT(m.x, model.rootY + bob, m.z, 0, m.faceYaw || 0, roll, m.scale, m.scale, m.scale);
  renderer.submitMesh(model.body, rootT);
  for (let i = 0; i < model.parts.length; i++) {
    const part = model.parts[i];
    renderer.submitMesh(part.mesh, mulT(rootT, part.T(t)));
  }
  // 阴影
  renderer.queueShadow(m.x, m.z + 0.1, model.shadow.rx * m.scale, model.shadow.rz * m.scale, model.shadow.alpha, 0.03);
  // 发光点
  const mT = rootT;
  const gs = model.glows;
  for (let i = 0; i < gs.length; i++) {
    const g = gs[i];
    const p = applyTPoint(mT, g.x, g.y, g.z);
    const col = pal.glow[g.c] || pal.colors[g.c];
    const pulse = 0.85 + 0.15 * Math.sin(t * 5.2 + i * 1.7);
    renderer.addGlow(p[0], p[1], p[2], g.r * m.scale * pulse, col, g.a);
  }
  if (model.ring) {
    const r = model.ring;
    const cx = m.x, cy = model.rootY + bob + r.y * m.scale, cz = m.z;
    const rr = r.radius * m.scale * (1 + Math.sin(t * 4.5) * 0.05);
    const pts = circlePoints(cx, cy, cz, rr, 1, 0, 0, 0, 0, 1, 22, t * 0.8);
    const col = pal.glow[r.c] || pal.colors[r.c];
    renderer.addPolyline3D(pts, col, r.width * m.scale, r.alpha, true);
    renderer.addGlow(cx, cy, cz, rr * 0.9, col, 0.18);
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
