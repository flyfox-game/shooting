/* ==========================================================================
   逐光 · RIFT RUNNER — 零依赖软件 3D 渲染器（Canvas 2D）
   自研透视投影、近平面裁剪、背面剔除、平面光照、雾化、画家算法与加色发光通道。
   坐标系：+X 右，+Y 上，+Z 向前（远离镜头）。
   ========================================================================== */

const TAU = Math.PI * 2;

// ───────────────────────── 3x3 变换 ─────────────────────────

function mulMat3(a, b) {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

/** 旋转顺序：先 Z（翻滚），再 X（俯仰），最后 Y（偏航） */
function rotMat(rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const mZ = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  const mX = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const mY = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  return mulMat3(mulMat3(mY, mX), mZ);
}

/** 生成变换矩阵 T = {m:[9], t:[3]} */
function makeT(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const r = (rx || ry || rz) ? rotMat(rx, ry, rz) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
  return {
    m: [r[0] * sx, r[1] * sy, r[2] * sz, r[3] * sx, r[4] * sy, r[5] * sz, r[6] * sx, r[7] * sy, r[8] * sz],
    t: [x, y, z],
  };
}

/** 组合变换：先应用 child（局部），再应用 parent */
function mulT(parent, child) {
  const a = parent.m, b = child.m, at = parent.t, bt = child.t;
  return {
    m: mulMat3(a, b),
    t: [
      a[0] * bt[0] + a[1] * bt[1] + a[2] * bt[2] + at[0],
      a[3] * bt[0] + a[4] * bt[1] + a[5] * bt[2] + at[1],
      a[6] * bt[0] + a[7] * bt[1] + a[8] * bt[2] + at[2],
    ],
  };
}

/** 仅平移的轻量变换 */
function makeTranslate(x, y, z) {
  return { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [x, y, z] };
}

// ───────────────────────── 网格与基础几何体 ─────────────────────────

class MeshBuilder {
  constructor() {
    this.verts = [];
    this.faces = [];
  }

  add(mesh, T = null, colorOverride = null, faceOpts = null) {
    const base = this.verts.length / 3;
    const vs = mesh.verts;
    if (T) {
      const m = T.m, t = T.t;
      for (let i = 0; i < vs.length; i += 3) {
        const x = vs[i], y = vs[i + 1], z = vs[i + 2];
        this.verts.push(
          m[0] * x + m[1] * y + m[2] * z + t[0],
          m[3] * x + m[4] * y + m[5] * z + t[1],
          m[6] * x + m[7] * y + m[8] * z + t[2]
        );
      }
    } else {
      for (let i = 0; i < vs.length; i++) this.verts.push(vs[i]);
    }
    const fs = mesh.faces;
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i];
      const nf = { v: f.v.map((idx) => idx + base), c: colorOverride || f.c };
      if (f.e) nf.e = f.e;
      if (f.ds) nf.ds = true;
      if (f.st) nf.st = f.st;
      if (f.a !== undefined) nf.a = f.a;
      if (faceOpts) Object.assign(nf, faceOpts);
      this.faces.push(nf);
    }
    return this;
  }

  build() {
    return { verts: this.verts, faces: this.faces };
  }
}

/** 翻转面片绕序，使法线背离 center（凸体自动朝外） */
function orientFaces(verts, faces, center) {
  for (const f of faces) {
    const a = f.v[0] * 3, b = f.v[1] * 3, c = f.v[2] * 3;
    const e1x = verts[b] - verts[a], e1y = verts[b + 1] - verts[a + 1], e1z = verts[b + 2] - verts[a + 2];
    const e2x = verts[c] - verts[a], e2y = verts[c + 1] - verts[a + 1], e2z = verts[c + 2] - verts[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    let cx = 0, cy = 0, cz = 0;
    for (const idx of f.v) {
      cx += verts[idx * 3];
      cy += verts[idx * 3 + 1];
      cz += verts[idx * 3 + 2];
    }
    cx = cx / f.v.length - center[0];
    cy = cy / f.v.length - center[1];
    cz = cz / f.v.length - center[2];
    if (nx * cx + ny * cy + nz * cz < 0) f.v.reverse();
  }
  return faces;
}

function primBox(w, h, d, color, opts = {}) {
  const x = w / 2, y = h / 2, z = d / 2;
  const verts = [
    -x, -y, -z, x, -y, -z, x, -y, z, -x, -y, z,
    -x, y, -z, x, y, -z, x, y, z, -x, y, z,
  ];
  const faceOpts = {};
  if (opts.e) faceOpts.e = opts.e;
  if (opts.ds) faceOpts.ds = true;
  if (opts.st) faceOpts.st = opts.st;
  const mk = (v, c) => Object.assign({ v, c: c || color }, faceOpts);
  const faces = [
    mk([3, 2, 6, 7], opts.frontColor), // +z
    mk([1, 0, 4, 5], opts.backColor), // -z
    mk([0, 3, 7, 4], opts.leftColor), // -x
    mk([2, 1, 5, 6], opts.rightColor), // +x
    mk([7, 6, 5, 4], opts.topColor), // +y
    mk([0, 1, 2, 3], opts.bottomColor), // -y
  ];
  return { verts, faces };
}

/** 平截头棱柱：底面在 y=0，顶面在 y=h */
function primFrustum(rBot, rTop, h, sides, color, opts = {}) {
  const verts = [];
  const faces = [];
  const rot = opts.rot || 0;
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    verts.push(Math.cos(a) * rBot, 0, Math.sin(a) * rBot);
  }
  if (rTop > 0.0001) {
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * TAU;
      verts.push(Math.cos(a) * rTop, h, Math.sin(a) * rTop);
    }
  }
  const topIdx = rTop > 0.0001 ? sides : 0;
  const faceOpts = {};
  if (opts.e) faceOpts.e = opts.e;
  if (opts.ds) faceOpts.ds = true;
  const sideColor = opts.sideColor || color;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    if (topIdx) {
      faces.push(Object.assign({ v: [i, topIdx + i, topIdx + j, j], c: sideColor }, faceOpts));
    } else {
      faces.push(Object.assign({ v: [i, j, 0], c: sideColor }, faceOpts));
    }
  }
  if (topIdx && opts.top !== false) {
    const top = [];
    for (let i = 0; i < sides; i++) top.push(topIdx + i);
    faces.push(Object.assign({ v: top, c: opts.topColor || color }, faceOpts));
  }
  if (opts.bottom === true) {
    const bot = [];
    for (let i = 0; i < sides; i++) bot.push(i);
    faces.push(Object.assign({ v: bot, c: opts.bottomColor || color }, faceOpts));
  }
  orientFaces(verts, faces, [0, h / 2, 0]);
  return { verts, faces };
}

/** 金字塔：底面在 y=0，顶点在 y=h */
function primPyramid(r, h, sides, color, opts = {}) {
  const verts = [];
  const faces = [];
  const rot = opts.rot || 0;
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    verts.push(Math.cos(a) * r, 0, Math.sin(a) * r);
  }
  verts.push(0, h, 0);
  const apex = sides;
  const faceOpts = {};
  if (opts.e) faceOpts.e = opts.e;
  if (opts.ds) faceOpts.ds = true;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    faces.push(Object.assign({ v: [i, j, apex], c: opts.sideColor || color }, faceOpts));
  }
  if (opts.bottom === true) {
    const bot = [];
    for (let i = 0; i < sides; i++) bot.push(i);
    faces.push(Object.assign({ v: bot, c: opts.bottomColor || color }, faceOpts));
  }
  orientFaces(verts, faces, [0, h / 3, 0]);
  return { verts, faces };
}

/** 八面体（宝石形） */
function primOcta(rx, ry, rz, color, opts = {}) {
  const verts = [
    rx, 0, 0, -rx, 0, 0,
    0, ry, 0, 0, -ry, 0,
    0, 0, rz, 0, 0, -rz,
  ];
  const faceOpts = {};
  if (opts.e) faceOpts.e = opts.e;
  if (opts.ds) faceOpts.ds = true;
  const mk = (v, c) => Object.assign({ v, c: c || color }, faceOpts);
  const faces = [
    mk([2, 4, 0]), mk([2, 1, 4]), mk([2, 5, 1]), mk([2, 0, 5]),
    mk([3, 0, 4]), mk([3, 4, 1]), mk([3, 1, 5]), mk([3, 5, 0]),
  ];
  orientFaces(verts, faces, [0, 0, 0]);
  return { verts, faces };
}

let _icoBase = null;
function getIcoBase() {
  if (_icoBase) return _icoBase;
  const t = (1 + Math.sqrt(5)) / 2;
  const raw = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const len = Math.hypot(1, t, 0);
  const verts = [];
  for (const v of raw) verts.push(v[0] / len, v[1] / len, v[2] / len);
  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  _icoBase = { verts, faces };
  return _icoBase;
}

function primIcosa(r, color, opts = {}) {
  const base = getIcoBase();
  const sx = (opts.sx || 1) * r, sy = (opts.sy || 1) * r, sz = (opts.sz || 1) * r;
  const verts = new Array(base.verts.length);
  for (let i = 0; i < base.verts.length; i += 3) {
    verts[i] = base.verts[i] * sx;
    verts[i + 1] = base.verts[i + 1] * sy;
    verts[i + 2] = base.verts[i + 2] * sz;
  }
  const faceOpts = {};
  if (opts.e) faceOpts.e = opts.e;
  if (opts.ds) faceOpts.ds = true;
  const faces = base.faces.map((v, i) => {
    const nf = Object.assign({ v: v.slice(), c: opts.altColor && i % 3 === 0 ? opts.altColor : color }, faceOpts);
    return nf;
  });
  orientFaces(verts, faces, [0, 0, 0]);
  return { verts, faces };
}

/**
 * 放样旋转体（平滑曲面基元）：rings 自下而上排列，每环为 { y, rx, rz?, ox?, oz?, c? }；
 * rx 或 rz 为 0 时该环退化为极点。适合躯干、岩体、树冠等“截面渐变”的形体，用 10–14 段即可得到流畅轮廓。
 * opts: { rot?, colorFn?(band, seg, segs), radialFn?(ring, seg, segs), top?, bottom?, topColor?, bottomColor?, e?, ds?, st? }
 */
function primLoft(rings, segs, color, opts = {}) {
  const verts = [];
  const faces = [];
  const rot = opts.rot || 0;
  const nR = rings.length;
  const faceOpts = {};
  if (opts.e) faceOpts.e = opts.e;
  if (opts.ds) faceOpts.ds = true;
  if (opts.st) faceOpts.st = opts.st;
  const start = [];
  const count = [];
  for (let k = 0; k < nR; k++) {
    const r = rings[k];
    const rx = r.rx, rz = r.rz === undefined ? r.rx : r.rz;
    start.push(verts.length / 3);
    if (rx < 1e-5 || rz < 1e-5) {
      verts.push(r.ox || 0, r.y, r.oz || 0);
      count.push(1);
    } else {
      for (let i = 0; i < segs; i++) {
        const a = rot + (i / segs) * TAU;
        const m = opts.radialFn ? opts.radialFn(k, i, segs) : 1;
        verts.push((r.ox || 0) + Math.cos(a) * rx * m, r.y, (r.oz || 0) + Math.sin(a) * rz * m);
      }
      count.push(segs);
    }
  }
  for (let k = 0; k < nR - 1; k++) {
    const a0 = start[k], b0 = start[k + 1], ca = count[k], cb = count[k + 1];
    const bandC = rings[k].c || color;
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      if (ca === 1 && cb === 1) continue;
      const c = opts.colorFn ? (opts.colorFn(k, i, segs) || bandC) : bandC;
      let v;
      if (ca === 1) v = [a0, b0 + j, b0 + i];
      else if (cb === 1) v = [a0 + i, a0 + j, b0];
      else v = [a0 + i, a0 + j, b0 + j, b0 + i];
      faces.push(Object.assign({ v, c }, faceOpts));
    }
  }
  if (count[0] > 1 && opts.bottom !== false) {
    const cap = [];
    for (let i = 0; i < segs; i++) cap.push(start[0] + i);
    faces.push(Object.assign({ v: cap, c: opts.bottomColor || rings[0].c || color }, faceOpts));
  }
  const last = nR - 1;
  if (count[last] > 1 && opts.top !== false) {
    const cap = [];
    for (let i = 0; i < segs; i++) cap.push(start[last] + i);
    faces.push(Object.assign({ v: cap, c: opts.topColor || rings[last].c || color }, faceOpts));
  }
  let ox = 0, oz = 0;
  for (const r of rings) { ox += r.ox || 0; oz += r.oz || 0; }
  orientFaces(verts, faces, [ox / nR, (rings[0].y + rings[last].y) / 2, oz / nR]);
  return { verts, faces };
}

/** 按参考点翻转面片绕序（参考点位于形体内部，面片法线应背离它） */
function orientFaceToward(verts, f, refX, refY, refZ) {
  const a = f.v[0] * 3, b = f.v[1] * 3, c = f.v[2] * 3;
  const e1x = verts[b] - verts[a], e1y = verts[b + 1] - verts[a + 1], e1z = verts[b + 2] - verts[a + 2];
  const e2x = verts[c] - verts[a], e2y = verts[c + 1] - verts[a + 1], e2z = verts[c + 2] - verts[a + 2];
  const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
  let cx = 0, cy = 0, cz = 0;
  for (const idx of f.v) { cx += verts[idx * 3]; cy += verts[idx * 3 + 1]; cz += verts[idx * 3 + 2]; }
  const inv = 1 / f.v.length;
  if (nx * (cx * inv - refX) + ny * (cy * inv - refY) + nz * (cz * inv - refZ) < 0) f.v.reverse();
}

/**
 * 沿三维折线放样的椭圆截面圆管（颈部、尾巴、四肢、长喙、翼骨、石拱）：
 * points[i] 为截面中心，radii[i] 为半径数字或 [横向半径, 纵向半径]，得到流畅的弯曲轮廓。
 * opts: { colors?: [逐段颜色], colorFn?(band, seg, segs), capStart?, capEnd?, capColor?, e?, ds?, st? }
 */
function primSpine(points, radii, segs, color, opts = {}) {
  const n = points.length;
  const verts = [];
  const faces = [];
  const faceOpts = {};
  if (opts.e) faceOpts.e = opts.e;
  if (opts.ds) faceOpts.ds = true;
  if (opts.st) faceOpts.st = opts.st;
  const starts = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const pa = points[Math.max(0, i - 1)], pb = points[Math.min(n - 1, i + 1)];
    let tx = pb[0] - pa[0], ty = pb[1] - pa[1], tz = pb[2] - pa[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    // 水平切向时 side 水平、up 朝上；竖直切向时回退到固定参考轴
    let sx, sy, sz;
    if (Math.abs(ty) > 0.94) { sx = 1; sy = 0; sz = 0; } else { sx = tz; sy = 0; sz = -tx; }
    const sl = Math.hypot(sx, sy, sz) || 1;
    sx /= sl; sy /= sl; sz /= sl;
    const ux = ty * sz - tz * sy, uy = tz * sx - tx * sz, uz = tx * sy - ty * sx;
    starts.push(verts.length / 3);
    const r = radii[i];
    const rx = Array.isArray(r) ? r[0] : r;
    const rz = Array.isArray(r) ? r[1] : r;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU;
      const c = Math.cos(a) * rx, s = Math.sin(a) * rz;
      verts.push(p[0] + sx * c + ux * s, p[1] + sy * c + uy * s, p[2] + sz * c + uz * s);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const a0 = starts[i], b0 = starts[i + 1];
    const mx = (points[i][0] + points[i + 1][0]) * 0.5;
    const my = (points[i][1] + points[i + 1][1]) * 0.5;
    const mz = (points[i][2] + points[i + 1][2]) * 0.5;
    const bandC = (opts.colors && opts.colors[i]) || color;
    for (let k = 0; k < segs; k++) {
      const j = (k + 1) % segs;
      const c = opts.colorFn ? (opts.colorFn(i, k, segs) || bandC) : bandC;
      const f = Object.assign({ v: [a0 + k, a0 + j, b0 + j, b0 + k], c }, faceOpts);
      orientFaceToward(verts, f, mx, my, mz);
      faces.push(f);
    }
  }
  const addCap = (ringIdx, atStart) => {
    const p = points[ringIdx];
    const q = points[atStart ? 1 : n - 2];
    const cIdx = verts.length / 3;
    verts.push(p[0], p[1], p[2]);
    const cBand = (opts.colors && opts.colors[atStart ? 0 : n - 2]) || color;
    const c = (atStart ? opts.capColor : opts.capColorEnd) || opts.capColor || cBand;
    // 参考点取管内邻近截面中心，使端盖法线朝向管外
    const refX = 2 * q[0] - p[0], refY = 2 * q[1] - p[1], refZ = 2 * q[2] - p[2];
    for (let k = 0; k < segs; k++) {
      const j = (k + 1) % segs;
      const f = Object.assign({ v: [cIdx, starts[ringIdx] + k, starts[ringIdx] + j], c }, faceOpts);
      orientFaceToward(verts, f, refX, refY, refZ);
      faces.push(f);
    }
  };
  if (opts.capStart !== false) addCap(0, true);
  if (opts.capEnd !== false) addCap(n - 1, false);
  return { verts, faces };
}

/** 以 primLoft 生成椭球（极点 + 若干纬度环），用于眼球、岩块等圆润小体量 */
function primEllipsoid(rx, ry, rz, lon, lat, color, opts = {}) {
  const rings = [];
  for (let i = 0; i <= lat; i++) {
    const t = -Math.PI / 2 + (i / lat) * Math.PI;
    const edge = i === 0 || i === lat;
    const rr = Math.cos(t);
    rings.push({ y: Math.sin(t) * ry, rx: edge ? 0 : rr * rx, rz: edge ? 0 : rr * rz });
  }
  return primLoft(rings, lon, color, opts);
}

/** 沿 Y 方向拉伸 XZ 平面多边形，底面 y0、顶面 y1 */
function prismXZ(points, y0, y1, color, opts = {}) {
  const n = points.length;
  const verts = [];
  for (const p of points) verts.push(p[0], y0, p[1]);
  for (const p of points) verts.push(p[0], y1, p[1]);
  const faces = [];
  const baseOpts = {};
  if (opts.e) baseOpts.e = opts.e;
  if (opts.ds) baseOpts.ds = true;
  // 顶面与底面
  const top = [];
  const bot = [];
  for (let i = 0; i < n; i++) {
    top.push(n + i);
    bot.push(i);
  }
  faces.push(Object.assign({ v: top, c: opts.topColor || color }, baseOpts));
  faces.push(Object.assign({ v: bot, c: opts.bottomColor || color }, baseOpts));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    faces.push(Object.assign({ v: [i, j, n + j, n + i], c: opts.sideColor || color }, baseOpts));
  }
  let cx = 0, cz = 0;
  for (const p of points) { cx += p[0]; cz += p[1]; }
  orientFaces(verts, faces, [cx / n, (y0 + y1) / 2, cz / n]);
  return { verts, faces };
}

/** 合并若干静态网格为一个（构建期使用） */
function buildMerged(fn) {
  const b = new MeshBuilder();
  fn(b);
  return b.build();
}

// ───────────────────────── 渲染器 ─────────────────────────

class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.W = 1;
    this.H = 1;
    this.cx = 0.5;
    this.cy = 0.5;
    this.dpr = 1;
    this.f = 500;
    this.near = 0.5;
    this.cam = {
      x: 0, y: 7, z: -13,
      fx: 0, fy: 0, fz: 1,
      rx: 1, ry: 0, rz: 0,
      ux: 0, uy: 1, uz: 0,
      hx: 0, hz: 1,
    };
    this.solid = [];
    this.glows = [];
    this.decals = [];
    this.pal = null;
    this.stats = { faces: 0, drawn: 0 };
    this._glowSprites = new Map();
  }

  /** 量化颜色并缓存径向发光贴图，避免每帧创建大量渐变 */
  _getGlowSprite(c) {
    const r = Math.min(255, Math.round(c[0] / 16) * 16);
    const g = Math.min(255, Math.round(c[1] / 16) * 16);
    const b = Math.min(255, Math.round(c[2] / 16) * 16);
    const key = r + ',' + g + ',' + b;
    let sp = this._glowSprites.get(key);
    if (sp) return sp;
    const size = 64;
    sp = document.createElement('canvas');
    sp.width = sp.height = size;
    const g2 = sp.getContext('2d');
    const grad = g2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
    grad.addColorStop(0.28, 'rgba(' + r + ',' + g + ',' + b + ',0.62)');
    grad.addColorStop(0.62, 'rgba(' + r + ',' + g + ',' + b + ',0.2)');
    grad.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    g2.fillStyle = grad;
    g2.fillRect(0, 0, size, size);
    if (this._glowSprites.size > 220) this._glowSprites.clear();
    this._glowSprites.set(key, sp);
    return sp;
  }

  resize(w, h) {
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(rawDpr, w > 1600 ? 1.25 : 1.5);
    this.dpr = dpr;
    this.W = w;
    this.H = h;
    this.cx = w * 0.5;
    this.cy = h * 0.5;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** 设置相机：位置 + 注视点 + 视场角 + 翻滚角 */
  setCamera(x, y, z, tx, ty, tz, fovDeg, roll) {
    let fx = tx - x, fy = ty - y, fz = tz - z;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    // right = normalize(up × forward)
    let rx = fz, ry = 0, rz = -fx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    // up = forward × right
    let ux = fy * rz - fz * ry;
    let uy = fz * rx - fx * rz;
    let uz = fx * ry - fy * rx;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    if (roll) {
      const c = Math.cos(roll), s = Math.sin(roll);
      const nrx = rx * c + ux * s, nry = ry * c + uy * s, nrz = rz * c + uz * s;
      const nux = -rx * s + ux * c, nuy = -ry * s + uy * c, nuz = -rz * s + uz * c;
      rx = nrx; ry = nry; rz = nrz;
      ux = nux; uy = nuy; uz = nuz;
    }
    const cam = this.cam;
    cam.x = x; cam.y = y; cam.z = z;
    cam.fx = fx; cam.fy = fy; cam.fz = fz;
    cam.rx = rx; cam.ry = ry; cam.rz = rz;
    cam.ux = ux; cam.uy = uy; cam.uz = uz;
    const hl = Math.hypot(fx, fz) || 1;
    cam.hx = fx / hl;
    cam.hz = fz / hl;
    this.f = (this.H * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
  }

  /** 世界坐标 → 相机坐标，返回 [x,y,z] 或写入 out */
  toCam(wx, wy, wz, out) {
    const cam = this.cam;
    const dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    const cx = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    const cy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    const cz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (out) { out[0] = cx; out[1] = cy; out[2] = cz; return out; }
    return [cx, cy, cz];
  }

  /** 世界坐标 → 屏幕坐标；在镜头后方返回 null */
  project(wx, wy, wz) {
    const cam = this.cam;
    const dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    const cx = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    const cz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (cz < this.near) return null;
    const cy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    return { x: this.cx + (cx / cz) * this.f, y: this.cy - (cy / cz) * this.f, z: cz };
  }

  /** 无穷远方向投影（天空元素） */
  projectDir(dx, dy, dz) {
    const cam = this.cam;
    return this.project(cam.x + dx * 3000, cam.y + dy * 3000, cam.z + dz * 3000);
  }

  beginFrame(pal) {
    this.solid.length = 0;
    this.glows.length = 0;
    this.decals.length = 0;
    this.pal = pal;
    this.stats.faces = 0;
    this.stats.drawn = 0;
  }

  // ───────────── 直接绘制层（地面、路面、路缘等）─────────────

  /** 把世界空间多边形裁剪并投影到屏幕，返回扁平点数组 [x,y,...] 与平均深度 */
  projectWorldPoly(ptsWorld) {
    const cam = this.cam;
    const n = ptsWorld.length;
    const camPts = [];
    for (let i = 0; i < n; i++) {
      const p = ptsWorld[i];
      const dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z;
      camPts.push(
        dx * cam.rx + dy * cam.ry + dz * cam.rz,
        dx * cam.ux + dy * cam.uy + dz * cam.uz,
        dx * cam.fx + dy * cam.fy + dz * cam.fz
      );
    }
    const clipped = this._clipCamFlat(camPts);
    if (!clipped) return null;
    const m = clipped.length / 3;
    const pts = new Array(m * 2);
    let zSum = 0;
    for (let i = 0; i < m; i++) {
      const z = clipped[i * 3 + 2];
      const inv = this.f / z;
      pts[i * 2] = this.cx + clipped[i * 3] * inv;
      pts[i * 2 + 1] = this.cy - clipped[i * 3 + 1] * inv;
      zSum += z;
    }
    return { pts, z: zSum / m };
  }

  _clipCamFlat(camPts) {
    const near = this.near;
    const n = camPts.length / 3;
    let allIn = true, allOut = true;
    for (let i = 0; i < n; i++) {
      if (camPts[i * 3 + 2] >= near) allOut = false;
      else allIn = false;
    }
    if (allOut) return null;
    if (allIn) return camPts;
    const out = [];
    let px = camPts[(n - 1) * 3], py = camPts[(n - 1) * 3 + 1], pz = camPts[(n - 1) * 3 + 2];
    let pin = pz >= near;
    for (let i = 0; i < n; i++) {
      const cx = camPts[i * 3], cy = camPts[i * 3 + 1], cz = camPts[i * 3 + 2];
      const cin = cz >= near;
      if (cin !== pin) {
        const t = (near - pz) / (cz - pz);
        out.push(px + (cx - px) * t, py + (cy - py) * t, near);
      }
      if (cin) out.push(cx, cy, cz);
      px = cx; py = cy; pz = cz; pin = cin;
    }
    return out.length >= 9 ? out : null;
  }

  fillScreenPoly(pts, fillStyle) {
    const ctx = this.ctx;
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  }

  strokeScreenPoly(pts, strokeStyle, lineWidth) {
    const ctx = this.ctx;
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.stroke();
  }

  /** 直接填充世界多边形；返回 {pts, z} 或 null */
  fillWorldPoly(worldPts, fillStyle, alpha) {
    const r = this.projectWorldPoly(worldPts);
    if (!r) return null;
    const ctx = this.ctx;
    if (alpha !== undefined && alpha < 1) {
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = prev * alpha;
      this.fillScreenPoly(r.pts, fillStyle);
      ctx.globalAlpha = prev;
    } else {
      this.fillScreenPoly(r.pts, fillStyle);
    }
    return r;
  }

  queueShadow(x, z, rx, rz, alpha, y = 0.028) {
    this.decals.push({ x, z, rx, rz, alpha, y });
  }

  flushDecals() {
    if (!this.decals.length) return;
    const ctx = this.ctx;
    ctx.fillStyle = 'rgb(12,9,18)';
    for (const d of this.decals) {
      if (d.z < this.cam.z - 4) continue;
      const pts = [];
      const segs = 10;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * TAU;
        pts.push([d.x + Math.cos(a) * d.rx, d.y, d.z + Math.sin(a) * d.rz]);
      }
      const r = this.projectWorldPoly(pts);
      if (!r) continue;
      const fog = clamp((r.z - this.pal.fogNear) / (this.pal.fogFar - this.pal.fogNear), 0, 1);
      ctx.globalAlpha = d.alpha * (1 - fog);
      this.fillScreenPoly(r.pts, 'rgb(12,9,18)');
    }
    ctx.globalAlpha = 1;
    this.decals.length = 0;
  }

  // ───────────── 实体网格提交（进入深度排序通道）─────────────

  submitMesh(mesh, T, opts = null) {
    const pal = this.pal;
    const cam = this.cam;
    const vs = mesh.verts;
    const fs = mesh.faces;
    const n = vs.length / 3;
    if (!this._wScratch || this._wScratch.length < n * 3) {
      const cap = Math.max(1024, n * 6);
      this._wScratch = new Float64Array(cap);
      this._cScratch = new Float64Array(cap);
    }
    const W = this._wScratch, C = this._cScratch;
    const m = T.m, t = T.t;
    const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3], m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7], m8 = m[8];
    const tx = t[0], ty = t[1], tz = t[2];
    const cx0 = cam.x, cy0 = cam.y, cz0 = cam.z;
    const rx = cam.rx, ry = cam.ry, rz = cam.rz;
    const ux = cam.ux, uy = cam.uy, uz = cam.uz;
    const fx = cam.fx, fy = cam.fy, fz = cam.fz;
    for (let i = 0; i < n; i++) {
      const lx = vs[i * 3], ly = vs[i * 3 + 1], lz = vs[i * 3 + 2];
      const wx = m0 * lx + m1 * ly + m2 * lz + tx;
      const wy = m3 * lx + m4 * ly + m5 * lz + ty;
      const wz = m6 * lx + m7 * ly + m8 * lz + tz;
      W[i * 3] = wx; W[i * 3 + 1] = wy; W[i * 3 + 2] = wz;
      const dx = wx - cx0, dy = wy - cy0, dz = wz - cz0;
      C[i * 3] = dx * rx + dy * ry + dz * rz;
      C[i * 3 + 1] = dx * ux + dy * uy + dz * uz;
      C[i * 3 + 2] = dx * fx + dy * fy + dz * fz;
    }

    const L = pal.lightDir;
    const fog = pal.fog;
    const fogNear = pal.fogNear, fogFar = pal.fogFar;
    const ambSky = pal.ambSky, ambGround = pal.ambGround;
    const lightColor = pal.lightColor, lightInt = pal.lightInt;

    for (let fi = 0; fi < fs.length; fi++) {
      const f = fs[fi];
      const fv = f.v;
      const a = fv[0], b = fv[1], cc = fv[2];
      const ax = W[a * 3], ay = W[a * 3 + 1], az = W[a * 3 + 2];
      const e1x = W[b * 3] - ax, e1y = W[b * 3 + 1] - ay, e1z = W[b * 3 + 2] - az;
      const e2x = W[cc * 3] - ax, e2y = W[cc * 3 + 1] - ay, e2z = W[cc * 3 + 2] - az;
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nl < 1e-8) continue;
      nx /= nl; ny /= nl; nz /= nl;
      const tocx = cx0 - ax, tocy = cy0 - ay, tocz = cz0 - az;
      const facing = nx * tocx + ny * tocy + nz * tocz;
      if (!f.ds) {
        if (facing <= 0) continue;
      } else if (facing < 0) {
        nx = -nx; ny = -ny; nz = -nz;
      }

      // 近平面裁剪
      const vn = fv.length;
      const camPoly = [];
      for (let k = 0; k < vn; k++) {
        const idx = fv[k] * 3;
        camPoly.push(C[idx], C[idx + 1], C[idx + 2]);
      }
      const clipped = this._clipCamFlat(camPoly);
      if (!clipped) continue;
      const mlen = clipped.length / 3;
      let zSum = 0;
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      const pts = new Array(mlen * 2);
      for (let k = 0; k < mlen; k++) {
        const z = clipped[k * 3 + 2];
        const inv = this.f / z;
        const sx = this.cx + clipped[k * 3] * inv;
        const sy = this.cy - clipped[k * 3 + 1] * inv;
        pts[k * 2] = sx; pts[k * 2 + 1] = sy;
        zSum += z;
        if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
      }
      if (maxX < -20 || minX > this.W + 20 || maxY < -20 || minY > this.H + 20) continue;
      const bw = maxX - minX, bh = maxY - minY;
      if (bw * bh < 1.1) continue;
      const zAvg = zSum / mlen;
      if (zAvg > fogFar) continue;

      const base = typeof f.c === 'string' ? pal.colors[f.c] : f.c;
      if (!base) continue;
      this.stats.faces++;

      let fill = null;
      if (!f.st) {
        const hemi = 0.5 + 0.5 * ny;
        const ar = ambGround[0] + (ambSky[0] - ambGround[0]) * hemi;
        const ag = ambGround[1] + (ambSky[1] - ambGround[1]) * hemi;
        const ab = ambGround[2] + (ambSky[2] - ambGround[2]) * hemi;
        let ndl = nx * L[0] + ny * L[1] + nz * L[2];
        if (ndl < 0) ndl = 0;
        const diff = ndl * lightInt;
        let r = base[0] * (ar + diff * lightColor[0]);
        let g = base[1] * (ag + diff * lightColor[1]);
        let bl = base[2] * (ab + diff * lightColor[2]);
        const em = f.e || 0;
        if (em >= 1) {
          r = base[0] * 1.08; g = base[1] * 1.08; bl = base[2] * 1.08;
        } else if (em > 0) {
          r += (base[0] * 1.06 - r) * em;
          g += (base[1] * 1.06 - g) * em;
          bl += (base[2] * 1.06 - bl) * em;
        }
        let ft = (zAvg - fogNear) / (fogFar - fogNear);
        if (ft > 0) {
          if (ft > 1) ft = 1;
          ft = ft * ft * (3 - 2 * ft);
          if (em >= 1) ft *= 0.88;
          r += (fog[0] - r) * ft;
          g += (fog[1] - g) * ft;
          bl += (fog[2] - bl) * ft;
        }
        fill = 'rgb(' + (r < 0 ? 0 : r > 255 ? 255 : r | 0) + ',' + (g < 0 ? 0 : g > 255 ? 255 : g | 0) + ',' + (bl < 0 ? 0 : bl > 255 ? 255 : bl | 0) + ')';
      }

      this.solid.push({
        z: zAvg,
        pts,
        fill,
        st: f.st || 0,
        a: f.a === undefined ? 1 : f.a,
        fog: clamp((zAvg - fogNear) / (fogFar - fogNear), 0, 1),
        bbox: [minX, minY, maxX, maxY],
        stroke: zAvg < 20 && bw > 4 && bh > 4,
      });
    }
  }

  // ───────────── 加色发光通道 ─────────────

  addGlow(wx, wy, wz, radius, color, alpha) {
    if (alpha <= 0.004) return;
    const cam = this.cam;
    const dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    const zc = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (zc < this.near + 0.2) return;
    const xc = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    const yc = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    const r = (radius * this.f) / zc;
    if (r < 0.25) return;
    const sx = this.cx + (xc / zc) * this.f;
    const sy = this.cy - (yc / zc) * this.f;
    if (sx + r < 0 || sx - r > this.W || sy + r < 0 || sy - r > this.H) return;
    this.glows.push({ k: 0, z: zc, x: sx, y: sy, r, c: color, a: alpha });
  }

  addLine3D(a, b, color, widthWorld, alpha) {
    if (alpha <= 0.004) return;
    const cam = this.cam;
    const near = this.near;
    let ax = a[0] - cam.x, ay = a[1] - cam.y, az = a[2] - cam.z;
    let bx = b[0] - cam.x, by = b[1] - cam.y, bz = b[2] - cam.z;
    let cax = ax * cam.rx + ay * cam.ry + az * cam.rz, cay = ax * cam.ux + ay * cam.uy + az * cam.uz, caz = ax * cam.fx + ay * cam.fy + az * cam.fz;
    let cbx = bx * cam.rx + by * cam.ry + bz * cam.rz, cby = bx * cam.ux + by * cam.uy + bz * cam.uz, cbz = bx * cam.fx + by * cam.fy + bz * cam.fz;
    if (caz < near && cbz < near) return;
    if (caz < near) {
      const t = (near - caz) / (cbz - caz);
      cax += (cbx - cax) * t; cay += (cby - cay) * t; caz = near;
    } else if (cbz < near) {
      const t = (near - cbz) / (caz - cbz);
      cbx += (cax - cbx) * t; cby += (cay - cby) * t; cbz = near;
    }
    const ia = this.f / caz, ib = this.f / cbz;
    const x1 = this.cx + cax * ia, y1 = this.cy - cay * ia;
    const x2 = this.cx + cbx * ib, y2 = this.cy - cby * ib;
    if ((x1 < -60 && x2 < -60) || (x1 > this.W + 60 && x2 > this.W + 60) || (y1 < -60 && y2 < -60) || (y1 > this.H + 60 && y2 > this.H + 60)) return;
    const zAvg = (caz + cbz) * 0.5;
    const w = Math.max(0.55, (widthWorld * this.f) / zAvg);
    this.glows.push({ k: 1, z: zAvg, x1, y1, x2, y2, c: color, a: alpha, w });
  }

  addPolyline3D(points, color, widthWorld, alpha, close = false) {
    if (alpha <= 0.004) return;
    const cam = this.cam;
    const n = points.length;
    const pts = new Array(n * 2);
    let zSum = 0;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z;
      const z = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      if (z < this.near + 0.1) return;
      const x = dx * cam.rx + dy * cam.ry + dz * cam.rz;
      const y = dx * cam.ux + dy * cam.uy + dz * cam.uz;
      const inv = this.f / z;
      pts[i * 2] = this.cx + x * inv;
      pts[i * 2 + 1] = this.cy - y * inv;
      zSum += z;
    }
    const zAvg = zSum / n;
    this.glows.push({ k: 2, z: zAvg, pts, c: color, a: alpha, w: Math.max(0.6, (widthWorld * this.f) / zAvg), close });
  }

  // ───────────── 合批绘制 ─────────────

  flush() {
    const ctx = this.ctx;
    const solid = this.solid;
    solid.sort((a, b) => b.z - a.z);

    for (let i = 0; i < solid.length; i++) {
      const it = solid[i];
      const pts = it.pts;
      if (it.st === 'hazard') {
        const bb = it.bbox;
        const bw = bb[2] - bb[0], bh = bb[3] - bb[1];
        if (bw < 1 || bh < 1) continue;
        ctx.save();
        ctx.globalAlpha = 1 - it.fog * 0.85;
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
        ctx.closePath();
        ctx.clip();
        const baseCol = this.pal.colors.hazard;
        ctx.fillStyle = rgbStr(baseCol);
        ctx.fillRect(bb[0] - 1, bb[1] - 1, bw + 2, bh + 2);
        ctx.fillStyle = '#1b1420';
        const x0 = bb[0] - bh, x1 = bb[2] + 4;
        for (let x = x0; x < x1; x += bh * 1.15) {
          ctx.beginPath();
          ctx.moveTo(x, bb[3] + 1);
          ctx.lineTo(x + bh * 0.52, bb[3] + 1);
          ctx.lineTo(x + bh * 1.52, bb[1] - 1);
          ctx.lineTo(x + bh * 1.0, bb[1] - 1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        this.stats.drawn++;
        continue;
      }
      ctx.fillStyle = it.fill;
      if (it.a !== 1) ctx.globalAlpha = it.a;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
      ctx.closePath();
      ctx.fill();
      if (it.stroke) {
        ctx.strokeStyle = it.fill;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      if (it.a !== 1) ctx.globalAlpha = 1;
      this.stats.drawn++;
    }

    const glows = this.glows;
    if (glows.length) {
      glows.sort((a, b) => b.z - a.z);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < glows.length; i++) {
        const g = glows[i];
        if (g.k === 0) {
          const r = Math.min(g.r, 760);
          ctx.globalAlpha = clamp(g.a, 0, 1);
          ctx.drawImage(this._getGlowSprite(g.c), g.x - r, g.y - r, r * 2, r * 2);
          ctx.globalAlpha = 1;
        } else if (g.k === 1) {
          ctx.strokeStyle = rgbaStr(g.c, g.a);
          ctx.lineWidth = g.w;
          ctx.beginPath();
          ctx.moveTo(g.x1, g.y1);
          ctx.lineTo(g.x2, g.y2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = rgbaStr(g.c, g.a);
          ctx.lineWidth = g.w;
          ctx.beginPath();
          ctx.moveTo(g.pts[0], g.pts[1]);
          for (let k = 2; k < g.pts.length; k += 2) ctx.lineTo(g.pts[k], g.pts[k + 1]);
          if (g.close) ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
}
