/* ==========================================================================
   逐光 · RIFT RUNNER — 世界：昼夜天空、远景台地、平滑放样峡谷岩体、砾石路肩、路面与护栏
   ========================================================================== */

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hash2(a, b) {
  return hash01(a * 17.13 + b * 57.31 + 3.7);
}

/** 平滑放样山峰：三种形态（平顶方山 mesa / 细高石塔 spire / 尖锐岩峰 crag），高度与体量各异，轮廓圆滑而崎岖 */
function addMountain(b, x, z, R, H, rng, style, segs, far, zs = 1) {
  const dark = rng() < 0.5 ? 'cliffDark' : 'cliffNear';
  const mid = rng() < 0.55 ? 'cliffMid' : 'cliffNear';
  const pale = rng() < 0.7 ? 'cliffPale' : 'cliffFar';
  const top = rng() < 0.6 ? 'cliffPale' : 'cliffFar';
  // 每个轮廓元素为 [高度比例, 半径比例, 该环起始色带的颜色]
  const MESA_N = [
    [0.000, 1.46, 'talus'], [0.090, 1.26, 'talus'], [0.185, 1.04, dark], [0.285, 0.99, pale],
    [0.300, 0.89, mid], [0.455, 0.83, pale], [0.475, 0.74, mid], [0.640, 0.69, dark],
    [0.790, 0.60, pale], [1.000, 0.36, pale],
  ];
  const MESA_F = [
    [0.000, 1.46, 'talus'], [0.190, 1.12, dark], [0.300, 0.92, pale], [0.360, 0.87, mid],
    [0.620, 0.72, pale], [0.720, 0.64, dark], [0.900, 0.55, pale], [1.000, 0.36, pale],
  ];
  // 较矮的方山 / 岩丘：层数更少
  const BUTTE_N = [
    [0.000, 1.48, 'talus'], [0.100, 1.22, 'talus'], [0.210, 1.02, dark], [0.360, 0.95, pale],
    [0.405, 0.86, mid], [0.640, 0.78, pale], [0.685, 0.68, mid], [0.880, 0.55, pale], [1.000, 0.34, pale],
  ];
  const BUTTE_F = [
    [0.000, 1.48, 'talus'], [0.150, 1.16, dark], [0.360, 0.94, pale], [0.660, 0.72, mid],
    [0.880, 0.54, pale], [1.000, 0.34, pale],
  ];
  // 细高石塔：坡积裙 → 收分的塔身 → 小顶盖（顶部收拢成圆顶）
  const SPIRE_N = [
    [0.000, 1.56, 'talus'], [0.100, 1.26, 'talus'], [0.250, 0.88, dark], [0.400, 0.76, mid],
    [0.445, 0.68, pale], [0.620, 0.62, mid], [0.820, 0.50, dark], [0.940, 0.36, pale], [1.000, 0.15, pale],
  ];
  const SPIRE_F = [
    [0.000, 1.56, 'talus'], [0.140, 1.12, dark], [0.400, 0.78, mid], [0.680, 0.56, pale],
    [0.900, 0.34, pale], [1.000, 0.15, pale],
  ];
  // 尖锐岩峰：节理明显的锥形山峰，顶部收成尖峰
  const CRAG_N = [
    [0.000, 1.58, 'talus'], [0.120, 1.20, 'talus'], [0.270, 0.96, dark], [0.360, 0.86, pale],
    [0.530, 0.72, mid], [0.720, 0.50, pale], [0.890, 0.26, dark], [1.000, 0, pale],
  ];
  const CRAG_F = [
    [0.000, 1.58, 'talus'], [0.160, 1.16, dark], [0.360, 0.86, pale], [0.600, 0.58, mid],
    [0.840, 0.28, pale], [1.000, 0, pale],
  ];
  let prof;
  if (style === 'spire') prof = far ? SPIRE_F : SPIRE_N;
  else if (style === 'crag') prof = far ? CRAG_F : CRAG_N;
  else if (style === 'butte') prof = far ? BUTTE_F : BUTTE_N;
  else prof = far ? MESA_F : MESA_N;

  const ph0 = rng() * TAU, ph1 = rng() * TAU, ph2 = rng() * TAU;
  const leanK = style === 'mesa' || style === 'butte' ? 0.22 : 0.3;
  const leanX = (rng() - 0.5) * R * leanK, leanZ = (rng() - 0.5) * R * leanK;
  const rings = prof.map(([t, rr, c]) => ({
    y: t * H,
    rx: R * rr,
    rz: rr === 0 ? 0 : R * rr * zs * (0.9 + 0.1 * Math.sin(ph1 + t * 2.2)),
    ox: leanX * t + Math.sin(ph0 + t * 3.1) * R * 0.06,
    oz: leanZ * t + Math.cos(ph1 + t * 2.6) * R * 0.06,
    c,
  }));
  const rug = style === 'mesa' || style === 'butte' ? 1 : 1.5;
  const radialFn = (k, i, sg) => {
    const a = (i / sg) * TAU;
    return 1 + rug * (0.055 * Math.sin(a * 2 + ph0 + k * 0.38) + 0.036 * Math.sin(a * 3 + ph1 - k * 0.27) + 0.02 * Math.sin(a * 5 + ph2 + k * 0.5));
  };
  rng(); // 保留一次随机消耗，山体不做整体偏航，保证拉长后的长轴始终沿道路方向、不会横向侵入路面
  b.add(primLoft(rings, segs, pale, { radialFn, topColor: top, bottom: false }), makeT(x, -0.8, z, 0, 0, 0));
}

/** 圆润巨石：纬向放样椭球 + 轻微径向扰动，替代多面体感较强的二十面体 */
function addBoulder(b, x, y, z, s, color, alt, rng, lon = 7, lat = 4) {
  const mesh = primEllipsoid(1, 1, 1, lon, lat, color, { altColor: alt });
  const v = mesh.verts;
  const ph = rng() * TAU;
  for (let i = 0; i < v.length; i += 3) {
    const f = 1 + 0.1 * Math.sin(v[i] * 2.6 + ph) + 0.08 * Math.cos(v[i + 2] * 2.2 + v[i + 1] * 1.7 + ph);
    v[i] *= f; v[i + 1] *= f; v[i + 2] *= f;
  }
  b.add(mesh, makeT(x, y, z, (rng() - 0.5) * 0.5, rng() * TAU, (rng() - 0.5) * 0.5, s * (0.92 + rng() * 0.35), s * (0.64 + rng() * 0.3), s * (0.9 + rng() * 0.3)));
}

/** 路肩干枯灌木丛：两支低伏的圆滑枝叶锥体 */
function addShrub(b, x, z, s, rng) {
  const cA = rng() < 0.5 ? 'scrub' : 'scrubDry';
  for (let i = 0; i < 2; i++) {
    const hh = (0.6 + rng() * 0.45) * s;
    const c = i === 1 ? 'scrubDry' : cA;
    const mesh = primLoft([
      { y: 0, rx: 0.25 * s, rz: 0.25 * s, c },
      { y: hh * 0.45, rx: 0.13 * s, rz: 0.13 * s, c },
      { y: hh, rx: 0, rz: 0, c },
    ], 4, c, { bottom: false });
    b.add(mesh, makeT(x + (rng() - 0.5) * 0.42 * s, 0.0, z + (rng() - 0.5) * 0.42 * s, (rng() - 0.5) * 0.75, rng() * TAU, (rng() - 0.5) * 0.75));
  }
}

/** 横跨峡谷的天然石拱：沿椭圆弧放样的连续岩管 + 地层色带 + 拱顶盖岩 */
function addRockArch(b, idx, rng, far = false) {
  const za = (rng() - 0.5) * 6;
  const rx = 18.5, ry = 13.0, baseY = -1.1;
  const n = far ? 12 : 20;
  const segs = far ? 6 : 10;
  const pts = [];
  const radii = [];
  const colors = [];
  const bands = ['cliffDark', 'cliffDark', 'cliffNear', 'cliffNear', 'cliffNear', 'cliffMid', 'cliffMid', 'cliffMid', 'cliffMid', 'cliffPale', 'cliffPale', 'cliffPale', 'cliffMid', 'cliffMid', 'cliffMid', 'cliffNear', 'cliffNear', 'cliffNear', 'cliffDark', 'cliffDark', 'cliffDark'];
  const shift = idx % 5;
  for (let i = 0; i < n; i++) {
    const th = (i / (n - 1)) * Math.PI;
    const wob = (rng() - 0.5) * 0.05;
    pts.push([Math.cos(th) * rx * (1 + wob), baseY + Math.sin(th) * ry * (1 + wob), za + Math.sin(th * 2.3 + idx) * 1.2 + (rng() - 0.5) * 0.8]);
    const thick = 1.55 + 1.15 * Math.pow(1 - Math.sin(th), 1.2) + 0.22 * Math.sin(th * 5 + idx); // 拱脚更厚
    const depth = 2.65 + 0.75 * (1 - Math.sin(th)) + 0.2 * Math.sin(th * 3 + idx * 1.7);
    radii.push([depth, thick]);
    colors.push(bands[(i * 2 + shift) % bands.length]);
  }
  b.add(primSpine(pts, radii, segs, 'cliffMid', { colors }), null);
  // 拱顶与两肩的盖岩（圆润放样体）
  const caps = far ? [[-4.4, 12.05, 1.95], [0.3, 12.55, 2.2], [5.0, 12.1, 1.9]] : [[-7.6, 9.6, 1.7], [-4.4, 12.05, 1.95], [0.3, 12.55, 2.2], [5.0, 12.1, 1.9], [8.4, 9.9, 1.65]];
  for (const [cx, cy, R] of caps) {
    const rock = primLoft([
      { y: -R * 0.5, rx: R * 0.72, rz: R * 0.86, c: 'cliffMid' },
      { y: -R * 0.12, rx: R * 1.04, rz: R * 1.12, c: 'cliffPale' },
      { y: R * 0.3, rx: R * 0.74, rz: R * 0.82, c: 'cliffPale' },
      { y: R * 0.52, rx: 0, rz: 0, c: 'cliffFar' },
    ], far ? 5 : 7, 'cliffPale', { radialFn: (k, i, sg) => 1 + 0.06 * Math.sin((i / sg) * TAU * 2 + k + cx) });
    b.add(rock, makeT(cx, cy, za + (rng() - 0.5) * 2.4, (rng() - 0.5) * 0.22, rng() * TAU, (rng() - 0.5) * 0.22));
  }
}

function buildSceneryChunk(idx) {
  const rng = mulberry32(9109 + idx * 7717);
  const near = new MeshBuilder();
  const far = new MeshBuilder();
  const glows = [];
  const dunes = [];
  const pebbles = [];
  let sub = 0;
  const subRng = (salt) => mulberry32((9109 + idx * 7717 + (++sub) * 7919 + salt * 104729) | 0);

  for (const side of [-1, 1]) {
    // 道路两侧的连续山峰带：再次减半为前后两排各 1 座（每侧每块仅 2 座），沿 z 向以 22 单位等距交错排布，
    // 山体沿道路方向大幅拉长（z 半径 ×1.9–2.0）而横向保持窄陡，前后排山体深度交叠（重叠 12 单位以上）、与相邻区块首尾相接，不在路侧留下空隙；
    // 高度在初版方案区间基础上整体提高一半（前排 15–24.75，后排 24.75–36），不设低矮小峰；
    // 轮廓采用圆滑放样 + 高陡的塔身比例（高宽比 2.4–5），形态在方山 / 岩丘 / 尖峰 / 石塔之间随机
    {
      const rows = [
        { xb: 31, xj: 5.5, rb: 6.6, rj: 1.4, zs: 1.9, hb: 24.75, hj: 11.25, zPhase: 0.5, zj: 0.7, styles: ['mesa', 'crag', 'spire', 'mesa'], segN: 11, segF: 6 },
        { xb: 26.2, xj: 1.8, rb: 5.4, rj: 1.0, zs: 2.0, hb: 15, hj: 9.75, zPhase: 0.0, zj: 0.7, styles: ['butte', 'crag', 'spire', 'butte'], segN: 9, segF: 5 },
      ];
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const sx = side * (row.xb + rng() * row.xj);
        const sz = -22 + row.zPhase * 44 + (rng() - 0.5) * 2 * row.zj;
        const R = row.rb + rng() * row.rj;
        const H = row.hb + rng() * row.hj;
        const style = row.styles[Math.floor(rng() * row.styles.length)];
        const salt = r + 1 + side * 17 + (idx & 3) * 5;
        addMountain(near, sx, sz, R, H, subRng(salt), style, row.segN, false, row.zs);
        addMountain(far, sx, sz, R, H, subRng(salt), style, row.segF, true, row.zs);
      }
      // 少数“直入云霄”的擎天巨峰：立在后排之后，高 54–81，细高陡峭，
      // 峰顶越过远山与云层直抵天际，与周围 15–36 的群峰形成强烈落差
      if (rng() < 0.36) {
        const gx = side * (42 + rng() * 9);
        const gz = (rng() - 0.5) * 28;
        const gR = 5.6 + rng() * 2.4;
        const gH = 54 + rng() * 27;
        const gStyle = rng() < 0.72 ? 'spire' : 'crag';
        const salt = 91 + side * 7 + (idx & 3);
        addMountain(near, gx, gz, gR, gH, subRng(salt), gStyle, 11, false);
        addMountain(far, gx, gz, gR, gH, subRng(salt), gStyle, 6, true);
      }
    }

    // 路肩与坡脚巨石：一块较大的圆润放样岩体 + 两块较小的碎石（远景仅保留主石）
    {
      const s = 1.0 + rng() * 1.15;
      const bx = side * (17.0 + rng() * 3.2);
      const bz = (rng() - 0.5) * 34;
      const col = rng() < 0.5 ? 'cliffNear' : 'cliffDark';
      addBoulder(near, bx, -0.36 + s * 0.38, bz, s, col, 'cliffMid', subRng(3), 7, 4);
      addBoulder(far, bx, -0.36 + s * 0.38, bz, s, col, 'cliffMid', subRng(3), 5, 3);
      for (let k = 0; k < 2; k++) {
        const s2 = 0.55 + rng() * 0.8;
        addBoulder(near, side * (16.4 + rng() * 5.0), 0.1 + s2 * 0.28, (rng() - 0.5) * 38, s2, rng() < 0.5 ? 'talus' : 'cliffNear', 'cliffDark', subRng(4 + k), 5, 3);
      }
    }

    // 干枯灌木（贴近路肩，提供尺度参照；远景省略）
    for (let k = 0; k < 2; k++) {
      addShrub(near, side * (14.9 + rng() * 2.0), (rng() - 0.5) * 38, 0.8 + rng() * 0.5, subRng(6 + k));
    }

    // 少量低饱和晶体（保留昼夜标志性元素，但收敛尺寸与数量）
    if (rng() < 0.72) {
      const cx = side * (15.0 + rng() * 0.9);
      const cz = (rng() - 0.5) * 34;
      const colorKey = rng() < 0.55 ? 'crystalA' : 'crystalB';
      const clusterH = 1.15 + rng() * 1.5;
      for (let j = 0; j < 2; j++) {
        const hh = clusterH * (0.65 + rng() * 0.45);
        const ww = 0.24 + rng() * 0.18;
        const T = makeT(cx + (rng() - 0.5) * 0.9, 0.08 + hh * 0.84, cz + (rng() - 0.5) * 0.9, (rng() - 0.5) * 0.42, rng() * TAU, (rng() - 0.5) * 0.42, ww, hh, ww);
        near.add(primOcta(1, 1, 1, colorKey, { e: 1, altColor: colorKey }), T);
        if (j === 0) far.add(primOcta(1, 1, 1, colorKey, { e: 1, altColor: colorKey }), T);
      }
      glows.push({ x: cx, y: 0.55 + clusterH * 0.62, z: cz, r: 0.7 + clusterH * 0.3, c: colorKey, phase: rng() * TAU });
    }

    // 地面沙斑 / 干涸冲沟（供 drawGround 使用的贴地装饰）
    for (let k = 0; k < 2; k++) {
      dunes.push({
        side,
        x: side * (22 + rng() * 30),
        z: (rng() - 0.5) * 24,
        len: 9 + rng() * 12,
        wid: 3.5 + rng() * 5,
        skew: (rng() - 0.5) * 5,
        shade: rng() < 0.5 ? 1.08 : 0.88,
      });
    }
    // 路肩砾石斑点
    for (let k = 0; k < 5; k++) {
      pebbles.push({
        side,
        x: side * (14.4 + rng() * 5.6),
        z: (rng() - 0.5) * 42,
        s: 0.22 + rng() * 0.52,
        col: Math.floor(rng() * 3),
      });
    }
  }

  // 每隔四块出现一座横跨峡谷的天然石拱
  if (idx % 4 === 2) {
    addRockArch(near, idx, subRng(20), false);
    addRockArch(far, idx, subRng(20), true);
  }

  return { mesh: near.build(), meshFar: far.build(), glows, dunes, pebbles };
}

class World {
  constructor(renderer) {
    this.renderer = renderer;
    this.themeName = 'day';
    this.themeTarget = 0;
    this.themeMix = 0;
    this.pal = buildPalette(0);
    this.themeAnimating = false;
    this.horizonY = 200;

    // 路面瓦片
    this.tiles = [];
    for (let i = 0; i < TILE_COUNT; i++) {
      this.tiles.push({ id: i, z: -24 + i * TILE_LEN, hasPost: i % 2 === 0 });
    }
    // 峡谷区块
    this.chunks = [];
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const built = buildSceneryChunk(i);
      this.chunks.push({
        idx: i,
        z: -22 + i * CHUNK_LEN,
        mesh: built.mesh,
        meshFar: built.meshFar,
        glows: built.glows,
        dunes: built.dunes,
        pebbles: built.pebbles,
      });
    }

    // 星空方向
    const rng = mulberry32(424242);
    this.stars = [];
    for (let i = 0; i < 190; i++) {
      const az = (rng() - 0.5) * 2.3;
      const el = 0.03 + Math.pow(rng(), 0.75) * 1.3;
      const ce = Math.cos(el);
      const tint = rng();
      this.stars.push({
        x: Math.sin(az) * ce, y: Math.sin(el), z: Math.cos(az) * ce,
        b: 0.35 + rng() * 0.65,
        s: rng() < 0.12 ? 1.9 : 0.7 + rng() * 0.9,
        tw: rng() * TAU,
        tint: tint < 0.68 ? 0 : tint < 0.86 ? 1 : 2,
      });
    }
    // 云端方向
    this.clouds = [
      { dx: -0.86, dy: 0.19, dz: 0.88, w: 0.3, h: 0.055, a: 0.9 },
      { dx: -0.38, dy: 0.28, dz: 0.94, w: 0.24, h: 0.045, a: 0.7 },
      { dx: 0.62, dy: 0.17, dz: 0.9, w: 0.34, h: 0.06, a: 0.85 },
      { dx: 1.02, dy: 0.27, dz: 0.8, w: 0.22, h: 0.045, a: 0.65 },
      { dx: 0.1, dy: 0.37, dz: 0.92, w: 0.42, h: 0.04, a: 0.5 },
    ].map((c) => {
      const l = Math.hypot(c.dx, c.dy, c.dz);
      return { ...c, dx: c.dx / l, dy: c.dy / l, dz: c.dz / l };
    });

    // 远山台地轮廓（程序化山脊）
    this.ridges = [];
    const mkRidge = (seed, count, minW, maxW, minH, maxH) => {
      const r = mulberry32(seed);
      const bumps = [];
      for (let i = 0; i < count; i++) {
        bumps.push({
          start: (i / count) * 1500 + (r() - 0.5) * 90,
          width: minW + r() * (maxW - minW),
          height: minH + r() * (maxH - minH),
          slope: 0.12 + r() * 0.1,
        });
      }
      return bumps;
    };
    this.ridgeFar = mkRidge(1337, 12, 100, 280, 0.45, 1.15);
    this.ridgeNear = mkRidge(2024, 14, 76, 220, 0.4, 1.0);
    this.ridgeSpan = 1500;

    // 环境浮尘 / 萤火
    const prng = mulberry32(778899);
    this.dust = [];
    for (let i = 0; i < 64; i++) {
      this.dust.push({
        x: (prng() - 0.5) * 46,
        y: 0.5 + prng() * 12,
        z: -8 + prng() * 96,
        s: 0.16 + prng() * 0.34,
        ph: prng() * TAU,
        sp: 0.5 + prng() * 1.2,
      });
    }

    // 速度线
    const srng = mulberry32(551199);
    this.speedLines = [];
    for (let i = 0; i < 40; i++) {
      const side = srng() < 0.5 ? -1 : 1;
      this.speedLines.push({
        x: side * (5.5 + srng() * 15),
        y: 0.9 + srng() * 11,
        z: -8 + srng() * 82,
        len: 2.2 + srng() * 3.5,
      });
    }
  }

  setTheme(name, instant = false) {
    this.themeName = name === 'night' ? 'night' : 'day';
    this.themeTarget = this.themeName === 'night' ? 1 : 0;
    if (instant) {
      this.themeMix = this.themeTarget;
      this.pal = buildPalette(this.themeMix);
      this.themeAnimating = false;
    } else if (this.themeMix !== this.themeTarget) {
      this.themeAnimating = true;
    }
  }

  get isNight() {
    return this.themeName === 'night';
  }

  update(dt, realDt, time, speed) {
    // 昼夜平滑过渡（暂停时也响应主题切换）
    if (this.themeMix !== this.themeTarget) {
      const step = (realDt || 0) * (1 / 1.1);
      if (this.themeMix < this.themeTarget) this.themeMix = Math.min(this.themeTarget, this.themeMix + step);
      else this.themeMix = Math.max(this.themeTarget, this.themeMix - step);
      this.pal = buildPalette(this.themeMix);
    }
    // 路面与峡谷滚动
    if (dt > 0 && speed > 0) {
      const dz = speed * dt;
      for (const t of this.tiles) {
        t.z -= dz;
        if (t.z < -32) t.z += WORLD_SPAN;
      }
      for (const c of this.chunks) {
        c.z -= dz;
        if (c.z < -45) c.z += WORLD_SPAN;
      }
    }
    // 浮尘
    if (dt > 0) {
      for (const p of this.dust) {
        p.z -= speed * 0.22 * dt;
        p.y -= dt * 0.14 * p.sp;
        if (p.z < -9.5) {
          p.z += 100 + Math.random() * 6;
          p.x = (Math.random() - 0.5) * 46;
          p.y = 0.8 + Math.random() * 12;
        }
        if (p.y < 0.3) p.y += 12.5;
      }
      const lineSpeed = speed * 1.9 + 6;
      for (const l of this.speedLines) {
        l.z -= lineSpeed * dt;
        if (l.z < -9) {
          l.z += 84 + Math.random() * 8;
          const side = Math.random() < 0.5 ? -1 : 1;
          l.x = side * (5.5 + Math.random() * 15);
          l.y = 0.9 + Math.random() * 11;
          l.len = 2.2 + Math.random() * 3.5;
        }
      }
    }
  }

  // ───────────────────────── 天空 ─────────────────────────

  _ridgeAt(x, bumps, offset) {
    const span = this.ridgeSpan;
    let h = 0;
    for (let i = 0; i < bumps.length; i++) {
      const b = bumps[i];
      let local = (x + offset - b.start) % span;
      if (local < 0) local += span;
      if (local > b.width) continue;
      const t = local / b.width;
      const s = b.slope;
      const up = smoothstep(0, s, t);
      const down = 1 - smoothstep(1 - s, 1, t);
      const top = 0.86 + 0.14 * Math.sin(t * Math.PI);
      const v = b.height * up * down * top;
      if (v > h) h = v;
    }
    return h;
  }

  drawSky(renderer, time) {
    const ctx = renderer.ctx;
    const W = renderer.W, H = renderer.H;
    const cam = renderer.cam;
    const pal = this.pal, raw = pal.raw, C = pal.colors;

    // 地平线屏幕高度（沿镜头水平前方向投影）
    const hp = renderer.project(cam.x + cam.hx * 4000, cam.y, cam.z + cam.hz * 4000);
    const hy = hp ? clamp(hp.y, H * 0.1, H * 0.72) : H * 0.36;
    this.horizonY = hy;

    // 天空渐变
    const sky = ctx.createLinearGradient(0, 0, 0, Math.max(hy, 2));
    sky.addColorStop(0, rgbStr(C.skyZenith));
    sky.addColorStop(0.48, rgbStr(mixRgb(C.skyZenith, C.skyHorizon, 0.52)));
    sky.addColorStop(0.84, rgbStr(C.skyHorizon));
    sky.addColorStop(1, rgbStr(mixRgb(C.skyHorizon, C.skyGlow, 0.3)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, Math.ceil(hy) + 2);

    // 地平线以下底色
    const low = ctx.createLinearGradient(0, hy, 0, H);
    low.addColorStop(0, rgbStr(mixRgb(C.fog, C.skyHorizon, 0.28)));
    low.addColorStop(0.22, rgbStr(C.fog));
    low.addColorStop(1, rgbStr(mixRgb(C.fog, C.ground, 0.55)));
    ctx.fillStyle = low;
    ctx.fillRect(0, Math.floor(hy), W, H - Math.floor(hy) + 1);

    // 地平线光带
    const bandH = H * 0.24;
    const band = ctx.createLinearGradient(0, hy - bandH, 0, hy + 2);
    band.addColorStop(0, rgbaStr(C.bandColor, 0));
    band.addColorStop(0.65, rgbaStr(C.bandColor, 0.14 * (raw.bandStrength / 0.34)));
    band.addColorStop(1, rgbaStr(C.bandColor, 0.42 * (raw.bandStrength / 0.34)));
    ctx.fillStyle = band;
    ctx.fillRect(0, hy - bandH, W, bandH + 2);

    // 星空
    if (raw.starOpacity > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const p = renderer.projectDir(s.x, s.y, s.z);
        if (!p || p.y > hy - 4 || p.x < -4 || p.x > W + 4 || p.y < -4) continue;
        const tw = 0.68 + 0.32 * Math.sin(time * (1.2 + (i % 5) * 0.3) + s.tw);
        const a = raw.starOpacity * s.b * tw;
        if (s.tint === 0) ctx.fillStyle = 'rgba(232,242,255,' + a.toFixed(3) + ')';
        else if (s.tint === 1) ctx.fillStyle = 'rgba(140,225,255,' + a.toFixed(3) + ')';
        else ctx.fillStyle = 'rgba(255,224,160,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, s.s, 0, TAU);
        ctx.fill();
        if (s.s > 1.6) {
          ctx.strokeStyle = 'rgba(220,240,255,' + (a * 0.55).toFixed(3) + ')';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(p.x - 7, p.y); ctx.lineTo(p.x + 7, p.y);
          ctx.moveTo(p.x, p.y - 7); ctx.lineTo(p.x, p.y + 7);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 太阳 / 月亮（沿同一轨迹随主题切换）
    const sunOp = 1 - raw.moonOpacity;
    const moonOp = raw.moonOpacity;
    const cp = renderer.projectDir(pal.sunDir[0], pal.sunDir[1], pal.sunDir[2]);
    if (cp) {
      const R = H * 0.05;
      if (sunOp > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(cp.x, cp.y, R * 0.2, cp.x, cp.y, H * 0.62);
        const sunC = C.sunColor;
        halo.addColorStop(0, rgbaStr(sunC, 0.62 * sunOp * (0.5 + raw.haloOpacity * 0.5)));
        halo.addColorStop(0.25, rgbaStr([255, 176, 96], 0.26 * sunOp));
        halo.addColorStop(1, rgbaStr([255, 140, 70], 0));
        ctx.fillStyle = halo;
        ctx.fillRect(cp.x - H * 0.62, cp.y - H * 0.62, H * 1.24, H * 1.24);
        ctx.restore();
        const disc = ctx.createRadialGradient(cp.x - R * 0.2, cp.y - R * 0.25, R * 0.1, cp.x, cp.y, R);
        disc.addColorStop(0, 'rgba(255,252,238,' + sunOp + ')');
        disc.addColorStop(0.72, rgbaStr([255, 236, 190], sunOp));
        disc.addColorStop(1, rgbaStr([255, 204, 138], sunOp));
        ctx.fillStyle = disc;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, R, 0, TAU);
        ctx.fill();
      }
      if (moonOp > 0.01) {
        const MR = H * 0.054;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(cp.x, cp.y, MR * 0.3, cp.x, cp.y, H * 0.5);
        halo.addColorStop(0, 'rgba(150,208,255,' + (0.36 * moonOp).toFixed(3) + ')');
        halo.addColorStop(0.4, 'rgba(112,108,255,' + (0.15 * moonOp).toFixed(3) + ')');
        halo.addColorStop(1, 'rgba(70,60,200,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(cp.x - H * 0.5, cp.y - H * 0.5, H, H);
        // 倾斜星环
        ctx.strokeStyle = 'rgba(150,222,255,' + (0.42 * moonOp).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.5, H * 0.005);
        ctx.beginPath();
        ctx.ellipse(cp.x, cp.y, MR * 2.25, MR * 0.58, -0.38, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(120,160,255,' + (0.24 * moonOp).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, H * 0.003);
        ctx.beginPath();
        ctx.ellipse(cp.x, cp.y, MR * 2.85, MR * 0.78, -0.38, 0, TAU);
        ctx.stroke();
        ctx.restore();

        const md = ctx.createRadialGradient(cp.x - MR * 0.32, cp.y - MR * 0.34, MR * 0.1, cp.x, cp.y, MR);
        md.addColorStop(0, 'rgba(248,253,255,' + moonOp + ')');
        md.addColorStop(0.65, 'rgba(206,235,255,' + moonOp + ')');
        md.addColorStop(1, 'rgba(150,196,245,' + moonOp + ')');
        ctx.fillStyle = md;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, MR, 0, TAU);
        ctx.fill();
        // 月面阴影（陨石坑）
        ctx.save();
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, MR, 0, TAU);
        ctx.clip();
        ctx.fillStyle = 'rgba(96,140,205,' + (0.26 * moonOp).toFixed(3) + ')';
        const craters = [[-0.3, -0.18, 0.24], [0.26, 0.12, 0.3], [0.02, 0.42, 0.16], [-0.18, 0.28, 0.11], [0.36, -0.3, 0.1]];
        for (const [cx, cy, cr] of craters) {
          ctx.beginPath();
          ctx.ellipse(cp.x + cx * MR, cp.y + cy * MR, cr * MR, cr * MR * 0.85, 0.3, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 云层
    if (raw.cloudOpacity > 0.01) {
      const cc = C.cloudColor;
      for (let i = 0; i < this.clouds.length; i++) {
        const cl = this.clouds[i];
        const p = renderer.projectDir(cl.dx, cl.dy, cl.dz);
        if (!p || p.y > hy - H * 0.03) continue;
        const w = cl.w * W * 0.62;
        const h = cl.h * H;
        const cx = p.x + Math.sin(time * 0.03 + i * 1.7) * W * 0.015;
        const cy = p.y;
        const a = raw.cloudOpacity * cl.a;
        const puffs = [[-0.34, 0.05, 0.32, 0.75], [-0.12, -0.08, 0.36, 1.0], [0.14, -0.03, 0.34, 0.9], [0.36, 0.08, 0.26, 0.66], [0.02, 0.14, 0.42, 0.65]];
        for (const [dx, dy, pr, ph2] of puffs) {
          const px = cx + dx * w, py = cy + dy * h * 2;
          const rx = pr * w, ry = ph2 * h * 2.4;
          const g = ctx.createRadialGradient(px, py, 0, px, py, Math.max(rx, ry));
          g.addColorStop(0, rgbaStr(cc, a * 0.8));
          g.addColorStop(0.55, rgbaStr(cc, a * 0.34));
          g.addColorStop(1, rgbaStr(cc, 0));
          ctx.save();
          ctx.translate(px, py);
          ctx.scale(1, ry / rx);
          ctx.translate(-px, -py);
          ctx.fillStyle = g;
          ctx.fillRect(px - rx * 1.3, py - rx * 1.3, rx * 2.6, rx * 2.6);
          ctx.restore();
        }
      }
    }

    // 远景台地剪影（随视角视差平移）
    const yaw = Math.atan2(cam.fx, cam.fz);
    const off = yaw * 560 + cam.x * 5;
    const farCol = mixRgb(C.cliffFar, C.fog, 0.46 + 0.12 * moonOp);
    const nearCol = mixRgb(C.cliffMid, C.fog, 0.3 + 0.1 * moonOp);
    this._drawRidge(ctx, W, H, hy, this.ridgeFar, off * 0.55 + 210, H * 0.085, farCol, 0.92);
    this._drawRidge(ctx, W, H, hy, this.ridgeNear, off + 640, H * 0.056, nearCol, 0.96);

    // 地平线雾带
    const haze = ctx.createLinearGradient(0, hy - H * 0.06, 0, hy + H * 0.05);
    haze.addColorStop(0, rgbaStr(C.fog, 0));
    haze.addColorStop(0.55, rgbaStr(mixRgb(C.fog, C.skyHorizon, 0.25), 0.55));
    haze.addColorStop(1, rgbaStr(C.fog, 0.9));
    ctx.fillStyle = haze;
    ctx.fillRect(0, hy - H * 0.06, W, H * 0.11);
  }

  _drawRidge(ctx, W, H, hy, bumps, offset, amp, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgbStr(color);
    ctx.beginPath();
    ctx.moveTo(-10, hy + 3);
    const step = 5;
    for (let x = -10; x <= W + step; x += step) {
      const h = this._ridgeAt(x, bumps, offset);
      ctx.lineTo(x, hy + 1 - h * amp);
    }
    ctx.lineTo(W + step, hy + 3);
    ctx.lineTo(W + step, hy + H * 0.16);
    ctx.lineTo(-10, hy + H * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ───────────────────────── 地面与路面（直接绘制层）─────────────────────────

  _fillPoly(renderer, pts, base, mul, alpha, emissive) {
    const r = renderer.projectWorldPoly(pts);
    if (!r) return null;
    const pal = this.pal;
    let ft = smoothstep(pal.fogNear, pal.fogFar, r.z);
    if (emissive) ft *= 0.82;
    const rc = clamp(base[0] * mul, 0, 255), gc = clamp(base[1] * mul, 0, 255), bc = clamp(base[2] * mul, 0, 255);
    const c = [rc + (pal.fog[0] - rc) * ft, gc + (pal.fog[1] - gc) * ft, bc + (pal.fog[2] - bc) * ft];
    const ctx = renderer.ctx;
    if (alpha !== undefined && alpha < 1) {
      ctx.globalAlpha = alpha;
      renderer.fillScreenPoly(r.pts, rgbStr(c));
      ctx.globalAlpha = 1;
    } else {
      renderer.fillScreenPoly(r.pts, rgbStr(c));
    }
    return r;
  }

  _drawBoxDirect(renderer, cx, y0, y1, cz, w, d, sideRgb, topRgb, mul, emissive) {
    const zf = cz - d / 2, zb = cz + d / 2;
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const camX = renderer.cam.x;
    // 朝向镜头中心的内侧面
    if (cx > camX) {
      const x = x0;
      this._fillPoly(renderer, [[x, y0, zf], [x, y0, zb], [x, y1, zb], [x, y1, zf]], sideRgb, mul * 0.72, 1, emissive);
    } else {
      const x = x1;
      this._fillPoly(renderer, [[x, y0, zb], [x, y0, zf], [x, y1, zf], [x, y1, zb]], sideRgb, mul * 0.72, 1, emissive);
    }
    // 正面
    this._fillPoly(renderer, [[x0, y0, zf], [x1, y0, zf], [x1, y1, zf], [x0, y1, zf]], sideRgb, mul * 0.9, 1, emissive);
    // 顶面
    this._fillPoly(renderer, [[x0, y1, zf], [x1, y1, zf], [x1, y1, zb], [x0, y1, zb]], topRgb, mul, 1, emissive);
  }

  _drawPost(renderer, px, tz, C, raw, time, mix) {
    // 细杆轮廓标：混凝土基座 + 深色杆身 + 顶部反光片（不再使用粗灯柱与常亮光球）
    const baseC = mixRgb(C.curb, C.road, 0.35);
    this._drawBoxDirect(renderer, px, -0.46, 0.08, tz, 0.46, 0.46, baseC, mixRgb(C.curb, C.gravel, 0.28), 0.86, false);
    this._drawBoxDirect(renderer, px, 0.08, 2.1, tz, 0.14, 0.14, C.post, C.post, 1.04, false);
    this._drawBoxDirect(renderer, px, 1.2, 1.32, tz, 0.15, 0.15, mixRgb(C.post, C.road, 0.4), mixRgb(C.post, C.road, 0.4), 1.0, false);
    this._drawBoxDirect(renderer, px, 2.1, 2.2, tz, 0.19, 0.19, mixRgb(C.post, C.road, 0.25), C.post, 0.96, false);
    // 反光片（夜间自发光，白天仅作浅色面板）
    this._drawBoxDirect(renderer, px, 1.66, 2.0, tz - 0.085, 0.15, 0.05, C.postCap, C.postCap, 0.98 + 0.16 * mix, true);
    const alpha = 0.04 + 0.2 * mix;
    if (alpha > 0.02) renderer.addGlow(px, 1.83, tz - 0.1, 0.26 + 0.14 * mix, C.postGlow, alpha);
  }

  drawGround(renderer) {
    const pal = this.pal, C = pal.colors, raw = pal.raw;
    const camZ = renderer.cam.z;
    const chunks = this.chunks.slice().sort((a, b) => b.z - a.z);
    const duneCol = mixRgb(C.ground, C.cliffFar, 0.34);
    const washCol = mixRgb(C.ground, C.gravel, 0.5);
    const shA = mixRgb(C.gravel, C.ground, 0.08);
    const shB = mixRgb(C.gravel, C.scrubDry, 0.16);
    const slopeC = mixRgb(C.gravel, C.ground, 0.58);
    const terrainA = mixRgb(C.ground, C.cliffMid, 0.07);
    const terrainB = mixRgb(C.ground, C.scrub, 0.1);
    for (const ch of chunks) {
      const zStart = ch.z - CHUNK_LEN / 2;
      const zEnd = ch.z + CHUNK_LEN / 2;
      if (zEnd < camZ + 0.5) continue;
      if (zStart > camZ + raw.fogFar + 60) continue;
      for (let s = 0; s < 2; s++) {
        const zA = zStart + s * 22, zB = zA + 22;
        if (zB < camZ + 0.5) continue;
        const idx = ch.idx * 2 + s;
        const tA = 0.96 + 0.07 * hash01(idx * 5.3 + 1.2);
        const tB = 0.95 + 0.09 * hash01(idx * 7.9 + 4.4);
        for (let si = 0; si < 2; si++) {
          const side = si === 0 ? -1 : 1;
          const X = (x) => side * x;
          // 路肩砾石带（略低于路缘石顶，与路缘石外沿留出高差）
          const shCol = hash01(idx * 2.7 + si * 9.1 + 0.5) < 0.5 ? shA : shB;
          this._fillPoly(renderer, [[X(ROAD_EDGE), -0.1, zA], [X(16.4), -0.1, zA], [X(16.4), -0.1, zB], [X(ROAD_EDGE), -0.1, zB]], shCol, 0.97 + 0.06 * hash01(idx * 4.1 + si), 1, false);
          // 路肩外缘缓坡
          this._fillPoly(renderer, [[X(16.4), -0.1, zA], [X(19.6), -0.42, zA], [X(19.6), -0.42, zB], [X(16.4), -0.1, zB]], slopeC, tA, 1, false);
          // 峡谷地表
          const terCol = hash01(idx * 3.7 + si * 1.3 + 2) < 0.5 ? terrainA : terrainB;
          this._fillPoly(renderer, [[X(19.6), -0.42, zA], [X(130), -0.42, zA], [X(130), -0.42, zB], [X(19.6), -0.42, zB]], terCol, tB, 1, false);
        }
      }
      // 沙丘高光与干涸冲沟
      for (const d of ch.dunes) {
        const wx = d.x;
        const z0 = ch.z + d.z;
        const pts = [
          [wx - d.wid * 0.5, -0.4, z0],
          [wx + d.wid * 0.5, -0.4, z0 + d.skew],
          [wx + d.wid * 0.5, -0.4, z0 + d.skew * 0.5 + d.len],
          [wx - d.wid * 0.5, -0.4, z0 + d.len],
        ];
        this._fillPoly(renderer, pts, d.shade > 1 ? duneCol : washCol, d.shade, 0.4, false);
      }
      // 路肩散落砾石
      for (const p of ch.pebbles) {
        const wz = ch.z + p.z;
        if (wz < camZ + 0.8 || wz > camZ + raw.fogFar * 0.78) continue;
        const s = p.s;
        const wx = p.x;
        const col = p.col === 0 ? C.cliffPale : (p.col === 1 ? C.cliffMid : C.talus);
        const y = -0.065 - smoothstep(16.4, 19.6, Math.abs(wx)) * 0.32;
        const pts = [
          [wx - s, y, wz - s * 0.45],
          [wx + s * 0.75, y - 0.012, wz - s * 0.9],
          [wx + s * 1.05, y, wz + s * 0.55],
          [wx - s * 0.5, y - 0.012, wz + s * 0.85],
        ];
        this._fillPoly(renderer, pts, col, 0.78 + 0.34 * hash01(wz * 0.37 + wx), 0.78, false);
      }
    }
  }

  drawRoad(renderer, time) {
    const pal = this.pal, C = pal.colors, raw = pal.raw;
    const cam = renderer.cam;
    const roadC = C.road, lineC = C.roadLine, curbC = C.curb, edgeC = C.edgeGlow;
    const tiles = this.tiles.slice().sort((a, b) => b.z - a.z);
    const y = 0;
    const CURB_H = 0.42;
    const darkC = mixRgb(roadC, C.post, 0.55);
    const lightC = mixRgb(roadC, C.gravel, 0.42);
    const sandC = mixRgb(C.talus, roadC, 0.3);
    const wearC = mixRgb(roadC, C.post, 0.22);
    const lineEdge = mixRgb(lineC, roadC, 0.32);

    for (const tile of tiles) {
      const tz = tile.z;
      if (tz + TILE_LEN / 2 < cam.z + 0.25) continue;
      const depthApprox = Math.max(0, tz - cam.z);
      if (depthApprox > raw.fogFar + 16) continue;
      const fogApprox = smoothstep(raw.fogNear, raw.fogFar, depthApprox);
      const detail = 1 - fogApprox;
      const near = 1 - smoothstep(64, 132, depthApprox); // 远距离只保留基础路面与标线，细节交给近处瓦片

      // 1) 沥青底面：按 8 单位分段，用哈希做细微色差与冷热变化
      for (let s = 0; s < 2; s++) {
        const gid = tile.id * 2 + s;
        const z0 = tz - 8 + s * 8, z1 = z0 + 8;
        const tone = 0.955 + 0.075 * hash2(gid, 2.37);
        const base = hash2(gid, 6.11) < 0.5 ? roadC : mixRgb(roadC, C.curb, 0.1);
        this._fillPoly(renderer, [[-ROAD_HALF, y, z0], [ROAD_HALF, y, z0], [ROAD_HALF, y, z1], [-ROAD_HALF, y, z1]], base, tone, 1, false);
      }

      if (detail > 0.08) {
        // 2) 沥青修补块（新旧路面差异）
        for (let k = 0; k < 2; k++) {
          const hv = hash2(tile.id, k * 11.3 + 7.7);
          if (hv > 0.58 || near < 0.04) continue;
          const cx = (hash2(tile.id, k * 5.1 + 1.9) - 0.5) * 15.6;
          const w = 2.0 + hash2(tile.id, k * 3.3 + 4.1) * 2.8;
          const len = 1.8 + hash2(tile.id, k * 7.7 + 2.6) * 2.8;
          const cz = tz + (hash2(tile.id, k * 9.1 + 0.8) - 0.5) * 11;
          const col = hv < 0.28 ? lightC : darkC;
          this._fillPoly(renderer, [[cx - w, y + 0.01, cz - len], [cx + w, y + 0.01, cz - len], [cx + w, y + 0.01, cz + len], [cx - w, y + 0.01, cz + len]], col, 0.94 + 0.1 * hash2(tile.id, k + 3), 0.42 * detail * near, false);
        }

        // 3) 轮迹磨损：轮下略深、车道中部浮尘略浅
        if (near > 0.04) {
          for (let li = 0; li < LANES.length; li++) {
            const laneX = LANES[li];
            for (const off of [-1.28, 1.28]) {
              const x0 = laneX + off - 0.36, x1 = laneX + off + 0.36;
              this._fillPoly(renderer, [[x0, y + 0.012, tz - 8], [x1, y + 0.012, tz - 8], [x1, y + 0.012, tz + 8], [x0, y + 0.012, tz + 8]], wearC, 0.96, 0.3 * detail * near, false);
            }
            this._fillPoly(renderer, [[laneX - 0.42, y + 0.012, tz - 8], [laneX + 0.42, y + 0.012, tz - 8], [laneX + 0.42, y + 0.012, tz + 8], [laneX - 0.42, y + 0.012, tz + 8]], lightC, 0.86, 0.14 * detail * near, false);
          }
        }

        // 4) 裂缝（每片瓦片至多一条，由三段折线组成）
        if (near > 0.04 && hash2(tile.id, 17.3) < 0.62) {
          const cSide = hash2(tile.id, 19.7) < 0.5 ? -1 : 1;
          let cx = cSide * (2.2 + hash2(tile.id, 23.1) * 9.2);
          let cz = tz - 6.5 + hash2(tile.id, 29.3) * 4.5;
          for (let k = 0; k < 3; k++) {
            const segLen = 0.9 + hash2(tile.id, k * 4.9 + 31.1) * 0.9;
            const dx = (hash2(tile.id, k * 6.7 + 37.9) - 0.5) * 0.9;
            const x0 = cx, x1 = cx + dx, z0 = cz, z1 = cz + segLen;
            this._fillPoly(renderer, [[x0 - 0.045, y + 0.02, z0], [x0 + 0.045, y + 0.02, z0], [x1 + 0.035, y + 0.02, z1], [x1 - 0.035, y + 0.02, z1]], darkC, 0.72, 0.5 * detail * near, false);
            cx = x1; cz = z1;
          }
        }

        // 5) 车道虚线（磨损、局部掉漆）
        for (const dx of [-3.7, 3.7]) {
          for (let di = 0; di < 2; di++) {
            const z0 = tz + (di === 0 ? -5.9 : 2.1), z1 = z0 + 3.8;
            const wear = 0.6 + 0.18 * hash2(tile.id, dx * 1.7 + di * 3.3 + 11.1);
            this._fillPoly(renderer, [[dx - 0.13, y + 0.03, z0], [dx + 0.13, y + 0.03, z0], [dx + 0.13, y + 0.03, z1], [dx - 0.13, y + 0.03, z1]], lineC, 0.92, wear * detail, true);
            // 掉漆缺口
            if (near > 0.04 && hash2(tile.id, dx * 2.3 + di * 5.9 + 17) < 0.55) {
              const cz = z0 + 0.5 + hash2(tile.id, di * 2.1 + dx) * 2.6;
              this._fillPoly(renderer, [[dx - 0.135, y + 0.032, cz], [dx + 0.135, y + 0.032, cz], [dx + 0.135, y + 0.032, cz + 0.35], [dx - 0.135, y + 0.032, cz + 0.35]], roadC, 1.0, 0.72 * detail * near, false);
            }
          }
        }
        // 6) 路侧实线（低饱和、被沙尘部分覆盖）
        for (let si = 0; si < 2; si++) {
          const side = si === 0 ? -1 : 1;
          const x = side * 12.02;
          this._fillPoly(renderer, [[x - 0.085, y + 0.02, tz - 8], [x + 0.085, y + 0.02, tz - 8], [x + 0.085, y + 0.02, tz + 8], [x - 0.085, y + 0.02, tz + 8]], lineEdge, 0.82, 0.5 * detail, true);
        }

        // 7) 靠路缘的积沙与沙舌
        for (let si = 0; si < 2; si++) {
          const side = si === 0 ? -1 : 1;
          const xi = side * ROAD_HALF;
          const xin = side * 12.15;
          const wob = 0.18 * (hash2(tile.id, si * 3.1 + 41) - 0.5);
          this._fillPoly(renderer, [[xi, y + 0.04, tz - 8], [xin + side * wob, y + 0.04, tz - 8], [xin - side * wob, y + 0.04, tz + 8], [xi, y + 0.04, tz + 8]], sandC, 0.98, 0.36 * detail, false);
          if (near > 0.04 && hash2(tile.id, si * 7.3 + 43.7) < 0.7) {
            const sz = tz - 6 + hash2(tile.id, si * 2.9 + 47.1) * 12;
            const reach = 0.8 + hash2(tile.id, si * 4.1 + 53.3) * 1.3;
            const half = 0.9 + hash2(tile.id, si * 6.3 + 59.9) * 0.9;
            this._fillPoly(renderer, [[xi, y + 0.042, sz - half], [xi - side * reach, y + 0.042, sz - half * 0.35], [xi - side * reach * 0.9, y + 0.042, sz + half * 0.3], [xi, y + 0.042, sz + half]], sandC, 1.02, 0.4 * detail * near, false);
          }
        }
      }

      // 8) 混凝土路缘石：内侧立面 + 分段顶面 + 接缝 + 细反光条
      for (let si = 0; si < 2; si++) {
        const side = si === 0 ? -1 : 1;
        const xi = side * ROAD_HALF, xo = side * ROAD_EDGE;
        this._fillPoly(renderer, [[xi, 0, tz - 8], [xi, 0, tz + 8], [xi, CURB_H, tz + 8], [xi, CURB_H, tz - 8]], curbC, 0.58, 1, false);
        if (detail > 0.05) {
          const segLen = 8 / 3;
          const baseIdx = Math.round((tz - 8 + 4000) / segLen);
          for (let k = 0; k < 3; k++) {
            const z0 = tz - 8 + k * segLen, z1 = z0 + segLen;
            const tone = 0.9 + 0.16 * hash01((baseIdx + k) * 1.37 + si * 5.1);
            this._fillPoly(renderer, [[xi, CURB_H, z0], [xo, CURB_H, z0], [xo, CURB_H, z1], [xi, CURB_H, z1]], curbC, tone, 1, false);
            // 接缝（远处省略）
            if (near > 0.04) this._fillPoly(renderer, [[xi, CURB_H + 0.004, z0 - 0.035], [xo, CURB_H + 0.004, z0 - 0.035], [xo, CURB_H + 0.004, z0 + 0.035], [xi, CURB_H + 0.004, z0 + 0.035]], darkC, 0.9, 0.5, false);
          }
        }
        // 顶部细反光条（白天为浅色标线，夜间微弱自发光）
        const gx0 = side * 12.93, gx1 = side * 13.07;
        this._fillPoly(renderer, [[gx0, CURB_H + 0.006, tz - 8], [gx1, CURB_H + 0.006, tz - 8], [gx1, CURB_H + 0.006, tz + 8], [gx0, CURB_H + 0.006, tz + 8]], edgeC, 0.82 + 0.2 * this.themeMix, 0.26 + 0.42 * this.themeMix, true);
      }

      // 9) 路侧轮廓标（每两片瓦片一对，落在砾石路肩上）
      if (tile.hasPost && fogApprox < 0.78) {
        for (const side of [-1, 1]) {
          this._drawPost(renderer, side * 14.25, tz + 4, C, raw, time, this.themeMix);
        }
      }
    }
  }

  // ───────────────────────── 场景与发光提交 ─────────────────────────

  submitScenery(renderer, time) {
    const pal = this.pal, raw = pal.raw;
    const camZ = renderer.cam.z;
    for (const ch of this.chunks) {
      if (ch.z + 24 < camZ) continue;
      if (ch.z - 20 > camZ + raw.fogFar * 0.82) continue;
      // 距离 LOD：近处使用高精度放样网格，远处切换为低精度轮廓
      const farLod = ch.z - camZ > 74;
      renderer.submitMesh(farLod ? ch.meshFar : ch.mesh, makeTranslate(0, 0, ch.z));
      for (const g of ch.glows) {
        const wz = ch.z + g.z;
        if (wz < camZ + 1.5 || wz > camZ + raw.fogFar * 0.86) continue;
        const pulse = 0.86 + 0.14 * Math.sin(time * 1.25 + g.phase);
        const col = pal.glow[g.c] || pal.colors[g.c];
        const alpha = (0.04 + 0.25 * this.themeMix + 0.05 * raw.crystalPulse) * pulse;
        renderer.addGlow(g.x, g.y, wz, g.r * (0.82 + 0.12 * pulse), col, alpha);
      }
    }
  }

  submitGlows(renderer, time, speed) {
    const pal = this.pal, raw = pal.raw, C = pal.colors;
    const cam = renderer.cam;
    const mix = this.themeMix;

    // 路缘反光条延伸线（细而弱）
    const edgeAlpha = 0.05 + 0.17 * mix;
    for (const side of [-1, 1]) {
      const x = side * 13.0;
      const zNear = Math.max(cam.z + 2.5, -8);
      renderer.addLine3D([x, 0.48, zNear], [x, 0.48, zNear + 150], C.edgeGlow, 0.06, edgeAlpha);
    }

    // 路侧轮廓标反光片的微弱光晕
    const postAlpha = 0.05 + 0.24 * mix;
    if (postAlpha > 0.03) {
      const zBase = Math.ceil((cam.z - 4) / 16) * 16 + 4;
      for (let z = zBase; z < cam.z + Math.min(118, raw.fogFar * 0.8); z += 16) {
        const fd = smoothstep(raw.fogFar * 0.35, raw.fogFar * 0.8, z - cam.z);
        for (const side of [-1, 1]) {
          renderer.addGlow(side * 14.2, 1.84, z, 0.4, C.postGlow, postAlpha * (1 - fd));
        }
      }
    }

    // 路面道钉（低亮度暖色反光）
    const studAlpha = 0.05 + 0.25 * mix;
    if (studAlpha > 0.03) {
      const zBase = Math.ceil((cam.z + 3) / 8) * 8;
      for (let z = zBase; z < cam.z + Math.min(110, raw.fogFar * 0.75); z += 8) {
        const fd = smoothstep(raw.fogFar * 0.3, raw.fogFar * 0.75, z - cam.z);
        for (const side of [-1, 1]) {
          renderer.addGlow(side * 11.95, 0.06, z, 0.22, C.postGlow, studAlpha * (1 - fd));
        }
      }
    }

    // 浮尘 / 夜间微光粒子（缓慢漂移，低闪烁）
    if (raw.particleOpacity > 0.01) {
      for (const p of this.dust) {
        if (p.z < cam.z + 1.2) continue;
        const x = p.x + Math.sin(time * 0.34 + p.ph) * 0.95;
        const y = p.y + Math.sin(time * 0.58 + p.ph * 1.7) * 0.3;
        const tw = 0.84 + 0.16 * Math.sin(time * 0.85 * p.sp + p.ph);
        const r = p.s * (raw.particleSize / 0.34) * (0.8 + 0.2 * tw);
        renderer.addGlow(x, y, p.z, r, C.particle, raw.particleOpacity * tw * 0.8);
      }
    }

    // 速度线（仅高速时出现，克制强度）
    const sr = speedRatio(speed);
    if (sr > 0.2) {
      const a = Math.pow((sr - 0.2) / 0.8, 1.6) * 0.3;
      const lenMul = 0.7 + sr * 0.8;
      for (const l of this.speedLines) {
        renderer.addLine3D([l.x, l.y, l.z], [l.x, l.y, l.z + l.len * lenMul], C.lineColor, 0.05, a);
      }
    }
  }
}
