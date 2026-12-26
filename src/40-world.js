/* ==========================================================================
   逐光 · RIFT RUNNER — 世界：昼夜天空、远景台地、峡谷岩柱、晶簇、路面与路缘
   ========================================================================== */

function buildSceneryChunk(idx) {
  const rng = mulberry32(9109 + idx * 7717);
  const b = new MeshBuilder();
  const glows = [];
  const dunes = [];

  for (const side of [-1, 1]) {
    // 路边碎石（近景）
    const nB = 3 + Math.floor(rng() * 2);
    for (let k = 0; k < nB; k++) {
      const x = side * (15.8 + rng() * 6.5);
      const z = (rng() - 0.5) * 36;
      const s = 0.9 + rng() * 1.7;
      const T = makeT(
        x, -0.4 + s * 0.36, z,
        (rng() - 0.5) * 0.7, rng() * TAU, (rng() - 0.5) * 0.7,
        s * (0.95 + rng() * 0.55), s * (0.7 + rng() * 0.6), s * (0.95 + rng() * 0.45)
      );
      b.add(primIcosa(1, 'cliffNear', { altColor: 'cliffMid' }), T);
    }

    // 发光晶簇
    const nC = 2 + (rng() < 0.45 ? 1 : 0);
    for (let k = 0; k < nC; k++) {
      const cx = side * (15.0 + rng() * 4.4);
      const cz = (rng() - 0.5) * 34;
      const colorKey = rng() < 0.55 ? 'crystalA' : 'crystalB';
      const clusterH = 1.7 + rng() * 2.2;
      const nShards = 2 + Math.floor(rng() * 2);
      let topY = 0;
      for (let j = 0; j < nShards; j++) {
        const hh = clusterH * (0.55 + rng() * 0.55);
        const ww = 0.32 + rng() * 0.28;
        const ox = (rng() - 0.5) * 1.5;
        const oz = (rng() - 0.5) * 1.5;
        const tiltX = (rng() - 0.5) * 0.55;
        const tiltZ = (rng() - 0.5) * 0.55;
        const T = makeT(cx + ox, 0.1 + hh * 0.86, cz + oz, tiltX, rng() * TAU, tiltZ, ww, hh, ww);
        b.add(primOcta(1, 1, 1, colorKey, { e: 1, altColor: colorKey }), T);
        if (hh > topY) topY = hh;
      }
      glows.push({ x: cx, y: 0.8 + clusterH * 0.62, z: cz, r: 1.35 + clusterH * 0.32, c: colorKey, phase: rng() * TAU });
    }

    // 中景石柱 / 尖峰
    const nS = 2 + Math.floor(rng() * 2);
    for (let k = 0; k < nS; k++) {
      const x = side * (21.5 + rng() * 10.5);
      const z = (rng() - 0.5) * 38;
      const h = 8 + rng() * 10;
      const r = 2.7 + rng() * 2.6;
      const rot = rng() * TAU;
      b.add(primFrustum(r * 1.12, r * 0.2, h, 5, 'cliffMid', { rot }), makeT(x, -0.6, z, 0, rng() * TAU, 0));
      if (rng() < 0.55) {
        const h2 = h * (0.45 + rng() * 0.3);
        const r2 = r * 0.62;
        b.add(primFrustum(r2 * 1.1, r2 * 0.16, h2, 5, 'cliffNear', { rot: rot + 0.6 }), makeT(x + side * (r * 0.9), -0.6, z + 2.2, 0, rot, 0));
      }
    }

    // 远景平顶台地（两层）
    for (let k = 0; k < 2; k++) {
      const x = side * (37 + rng() * 28);
      const z = (rng() - 0.5) * 44;
      const h = 19 + rng() * 15;
      const r = 7.2 + rng() * 4.8;
      const rot = rng() * TAU;
      b.add(primFrustum(r * 1.28, r, h, 6, 'cliffFar', { rot, bottom: false }), makeT(x, -1.2, z, 0, rng() * TAU, 0));
      b.add(primFrustum(r * 0.78, r * 0.58, h * 0.34, 6, 'cliffFar', { rot: rot + 0.5, bottom: false }), makeT(x, -1.2 + h - 0.15, z, 0, rot, 0));
    }

    // 地面沙丘色块（贴地装饰）
    for (let k = 0; k < 2; k++) {
      dunes.push({
        side,
        x: side * (23 + rng() * 30),
        z: (rng() - 0.5) * 24,
        len: 9 + rng() * 12,
        wid: 3.5 + rng() * 5,
        skew: (rng() - 0.5) * 5,
        shade: rng() < 0.5 ? 1.1 : 0.9,
      });
    }
  }

  // 每隔三块出现一座横跨峡谷的天然石拱
  if (idx % 4 === 2) {
    const za = (rng() - 0.5) * 8;
    const nSeg = 9;
    const rx = 16.9, ry = 13.8;
    const arcLen = (Math.PI * (rx + ry) * 0.5) / nSeg + 1.7;
    for (let i = 0; i < nSeg; i++) {
      const th = ((i + 0.5) / nSeg) * Math.PI;
      const px = Math.cos(th) * rx;
      const py = Math.sin(th) * ry - 0.4;
      const thick = 4.0 + (rng() - 0.5) * 0.7;
      const depth = 5.4 + (rng() - 0.5) * 1.2;
      const col = i % 2 === 0 ? 'cliffNear' : 'cliffMid';
      const T = makeT(px, py, za + (rng() - 0.5) * 1.4, 0, (rng() - 0.5) * 0.25, th);
      b.add(primBox(thick, arcLen, depth, col, { topColor: 'cliffNear' }), T);
    }
  }

  return { mesh: b.build(), glows, dunes };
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
      this.tiles.push({ z: -24 + i * TILE_LEN, hasPost: i % 2 === 0 });
    }
    // 峡谷区块
    this.chunks = [];
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const built = buildSceneryChunk(i);
      this.chunks.push({
        idx: i,
        z: -22 + i * CHUNK_LEN,
        mesh: built.mesh,
        glows: built.glows,
        dunes: built.dunes,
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
    this.ridgeFar = mkRidge(1337, 9, 130, 300, 0.5, 1.0);
    this.ridgeNear = mkRidge(2024, 10, 100, 240, 0.45, 0.95);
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
    const step = 14;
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

  _drawPost(renderer, px, tz, C, raw, time) {
    this._drawBoxDirect(renderer, px, 0, 0.34, tz, 0.54, 0.54, C.post, mixRgb(C.post, C.postGlow, 0.25), 1.0, false);
    this._drawBoxDirect(renderer, px, 0.34, 3.02, tz, 0.17, 0.17, C.post, C.post, 1.05, false);
    this._drawBoxDirect(renderer, px, 3.06, 3.4, tz, 0.34, 0.34, C.postCap, C.postCap, 1.08, true);
    const pulse = 0.82 + 0.18 * Math.sin(time * 3.1 + px * 0.7);
    const alpha = clamp(0.16 + 0.17 * raw.postGlowIntensity, 0.18, 0.62) * pulse;
    renderer.addGlow(px, 3.24, tz, 0.62 + 0.28 * this.themeMix, C.postGlow, alpha);
  }

  drawGround(renderer) {
    const pal = this.pal, C = pal.colors, raw = pal.raw;
    const camZ = renderer.cam.z;
    const chunks = this.chunks.slice().sort((a, b) => b.z - a.z);
    const duneCol = mixRgb(C.ground, C.cliffFar, 0.42);
    for (const ch of chunks) {
      const zStart = ch.z - CHUNK_LEN / 2;
      const zEnd = ch.z + CHUNK_LEN / 2;
      if (zEnd < camZ + 0.5) continue;
      if (zStart > camZ + raw.fogFar + 60) continue;
      for (let s = 0; s < 2; s++) {
        const zA = zStart + s * 22, zB = zA + 22;
        if (zB < camZ + 0.5) continue;
        const mul = 1 + 0.035 * Math.sin(ch.idx * 2.3 + s * 1.7);
        const left = [[-ROAD_EDGE, -0.42, zA], [-130, -0.42, zA], [-130, -0.42, zB], [-ROAD_EDGE, -0.42, zB]];
        const right = [[ROAD_EDGE, -0.42, zA], [130, -0.42, zA], [130, -0.42, zB], [ROAD_EDGE, -0.42, zB]];
        this._fillPoly(renderer, left, C.ground, mul, 1, false);
        this._fillPoly(renderer, right, C.ground, mul * 1.02, 1, false);
      }
      // 沙丘高光
      for (const d of ch.dunes) {
        const wx = d.x;
        const z0 = ch.z + d.z;
        const pts = [
          [wx - d.wid * 0.5, -0.4, z0],
          [wx + d.wid * 0.5, -0.4, z0 + d.skew],
          [wx + d.wid * 0.5, -0.4, z0 + d.skew * 0.5 + d.len],
          [wx - d.wid * 0.5, -0.4, z0 + d.len],
        ];
        this._fillPoly(renderer, pts, duneCol, d.shade, 0.5, false);
      }
    }
  }

  drawRoad(renderer, time) {
    const pal = this.pal, C = pal.colors, raw = pal.raw;
    const cam = renderer.cam;
    const roadC = C.road, lineC = C.roadLine, curbC = C.curb, edgeC = C.edgeGlow;
    const tiles = this.tiles.slice().sort((a, b) => b.z - a.z);
    const y = 0;

    for (const tile of tiles) {
      const tz = tile.z;
      if (tz + TILE_LEN / 2 < cam.z + 0.25) continue;
      const depthApprox = Math.max(0, tz - cam.z);
      if (depthApprox > raw.fogFar + 16) continue;
      const fogApprox = smoothstep(raw.fogNear, raw.fogFar, depthApprox);

      // 路面：两块 8 单位长的子面，带轻微明暗节奏
      for (let s = 0; s < 2; s++) {
        const z0 = tz - 8 + s * 8, z1 = z0 + 8;
        const parity = Math.round((z0 + 4000) / 8) % 2;
        this._fillPoly(renderer, [[-ROAD_HALF, y, z0], [ROAD_HALF, y, z0], [ROAD_HALF, y, z1], [-ROAD_HALF, y, z1]], roadC, parity === 0 ? 1.0 : 1.035, 1, false);
      }

      if (fogApprox < 0.82) {
        // 轮胎磨痕
        for (const laneX of LANES) {
          for (const off of [-1.28, 1.28]) {
            const x0 = laneX + off - 0.44, x1 = laneX + off + 0.44;
            this._fillPoly(renderer, [[x0, y + 0.012, tz - 8], [x1, y + 0.012, tz - 8], [x1, y + 0.012, tz + 8], [x0, y + 0.012, tz + 8]], roadC, 0.8, 0.5 * (1 - fogApprox), false);
          }
        }
        // 车道虚线
        for (const dx of [-3.7, 3.7]) {
          for (const dz of [-4, 4]) {
            const z0 = tz + dz - 2.0, z1 = z0 + 4.0;
            this._fillPoly(renderer, [[dx - 0.14, y + 0.03, z0], [dx + 0.14, y + 0.03, z0], [dx + 0.14, y + 0.03, z1], [dx - 0.14, y + 0.03, z1]], lineC, 1.0, 0.8, true);
          }
        }
        // 内侧边线
        const edgeLine = mixRgb(lineC, roadC, 0.45);
        for (const sgn of [-1, 1]) {
          const x = sgn * 11.55;
          this._fillPoly(renderer, [[x - 0.06, y + 0.02, tz - 8], [x + 0.06, y + 0.02, tz - 8], [x + 0.06, y + 0.02, tz + 8], [x - 0.06, y + 0.02, tz + 8]], edgeLine, 0.85, 0.42, true);
        }
      }

      // 路缘石与发光边条
      for (const side of [-1, 1]) {
        const xi = side * ROAD_HALF, xo = side * ROAD_EDGE;
        // 内侧立面
        this._fillPoly(renderer, [[xi, 0, tz - 8], [xi, 0, tz + 8], [xi, 0.5, tz + 8], [xi, 0.5, tz - 8]], curbC, 0.64, 1, false);
        // 顶面分段明暗（拉力赛道风格）
        const segCount = 4, segLen = TILE_LEN / segCount;
        const baseIdx = Math.round((tz + 4000) / segLen);
        for (let k = 0; k < segCount; k++) {
          const z0 = tz - 8 + k * segLen, z1 = z0 + segLen;
          const light = (baseIdx + k) % 2 === 0;
          this._fillPoly(renderer, [[xi, 0.5, z0], [xo, 0.5, z0], [xo, 0.5, z1], [xi, 0.5, z1]], curbC, light ? 1.06 : 0.7, 1, false);
        }
        // 路缘发光条（顶面 + 朝路内立面）
        const gx0 = side * 12.84, gx1 = side * 12.98;
        this._fillPoly(renderer, [[gx0, 0.505, tz - 8], [gx1, 0.505, tz - 8], [gx1, 0.505, tz + 8], [gx0, 0.505, tz + 8]], edgeC, 1.06, 0.95, true);
        this._fillPoly(renderer, [[gx0, 0.5, tz - 8], [gx0, 0.5, tz + 8], [gx0, 0.66, tz + 8], [gx0, 0.66, tz - 8]], edgeC, 0.92, 0.9, true);
      }

      // 路侧信标柱（每两片瓦片一对）
      if (tile.hasPost && fogApprox < 0.72) {
        for (const side of [-1, 1]) {
          this._drawPost(renderer, side * 14.5, tz + 4, C, raw, time);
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
      if (ch.z - 24 > camZ + raw.fogFar + 24) continue;
      renderer.submitMesh(ch.mesh, makeTranslate(0, 0, ch.z));
      for (const g of ch.glows) {
        const wz = ch.z + g.z;
        if (wz < camZ + 1.5 || wz > camZ + raw.fogFar * 0.9) continue;
        const pulse = 0.72 + 0.28 * Math.sin(time * 2.1 + g.phase);
        const col = pal.glow[g.c] || pal.colors[g.c];
        const alpha = (0.1 + 0.42 * this.themeMix + 0.12 * raw.crystalPulse) * pulse;
        renderer.addGlow(g.x, g.y, wz, g.r * (0.85 + 0.22 * pulse), col, alpha);
      }
    }
  }

  submitGlows(renderer, time, speed) {
    const pal = this.pal, raw = pal.raw, C = pal.colors;
    const cam = renderer.cam;

    // 发光路缘延长线
    const edgeAlpha = 0.12 + 0.28 * Math.max(0, this.themeMix) + 0.1 * raw.edgeGlowIntensity * 0.5;
    for (const side of [-1, 1]) {
      const x = side * 12.9;
      const zNear = Math.max(cam.z + 2.5, -8);
      renderer.addLine3D([x, 0.58, zNear], [x, 0.58, zNear + 150], C.edgeGlow, 0.13, edgeAlpha);
    }

    // 浮尘 / 萤火
    if (raw.particleOpacity > 0.01) {
      for (const p of this.dust) {
        if (p.z < cam.z + 1.2) continue;
        const x = p.x + Math.sin(time * 0.55 + p.ph) * 1.1;
        const y = p.y + Math.sin(time * 0.95 + p.ph * 1.7) * 0.42;
        const tw = 0.7 + 0.3 * Math.sin(time * 2.2 * p.sp + p.ph);
        const r = p.s * (raw.particleSize / 0.34) * (0.8 + 0.25 * tw);
        renderer.addGlow(x, y, p.z, r, C.particle, raw.particleOpacity * tw * 0.95);
      }
    }

    // 速度线
    const sr = speedRatio(speed);
    if (sr > 0.16) {
      const a = Math.pow((sr - 0.16) / 0.84, 1.5) * 0.5;
      const lenMul = 0.7 + sr * 0.9;
      for (const l of this.speedLines) {
        renderer.addLine3D([l.x, l.y, l.z], [l.x, l.y, l.z + l.len * lenMul], C.lineColor, 0.065, a);
      }
    }
  }
}
