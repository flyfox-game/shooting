/* ==========================================================================
   逐光 · RIFT RUNNER — 粒子、冲击波与碎片特效
   ========================================================================== */

const FX_PARTICLE_CAP = 560;
const FX_RING_CAP = 18;
const FX_DEBRIS_CAP = 40;

class Effects {
  constructor(renderer) {
    this.renderer = renderer;

    this.particles = [];
    for (let i = 0; i < FX_PARTICLE_CAP; i++) {
      this.particles.push({
        active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        c: [255, 255, 255], size: 0.4, life: 0, maxLife: 1,
        gravity: 6, drag: 1.5, alpha: 1, follow: 1, shrink: 0.5,
      });
    }
    this.pCursor = 0;
    this.activeParticles = 0;

    this.rings = [];
    for (let i = 0; i < FX_RING_CAP; i++) {
      this.rings.push({
        active: false, x: 0, y: 0, z: 0, r0: 0.5, r1: 4, life: 0, maxLife: 1,
        delay: 0, c: [255, 255, 255], width: 0.12, flat: false, opacity: 1, segs: 28,
      });
    }
    this.rCursor = 0;

    this.debrisPool = [];
    for (let i = 0; i < FX_DEBRIS_CAP; i++) {
      this.debrisPool.push({
        active: false, mesh: null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0,
        life: 0, maxLife: 1, scale: 1, bounced: false, follow: 1,
      });
    }
    this.dCursor = 0;
  }

  emit(x, y, z, vx, vy, vz, color, size, life, opts = {}) {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % FX_PARTICLE_CAP;
    if (!p.active) this.activeParticles++;
    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    const c = hexToRgb(color);
    p.c[0] = c[0]; p.c[1] = c[1]; p.c[2] = c[2];
    p.size = size;
    p.life = life;
    p.maxLife = life;
    p.gravity = opts.gravity === undefined ? 6 : opts.gravity;
    p.drag = opts.drag === undefined ? 1.5 : opts.drag;
    p.alpha = opts.alpha === undefined ? 1 : opts.alpha;
    p.follow = opts.follow === undefined ? 1 : opts.follow;
    p.shrink = opts.shrink === undefined ? 0.5 : opts.shrink;
  }

  burst(pos, opts = {}) {
    const {
      count = 18,
      color = '#ffb347',
      colors = null,
      speedMin = 3,
      speedMax = 10,
      sizeMin = 0.3,
      sizeMax = 0.8,
      lifeMin = 0.3,
      lifeMax = 0.8,
      gravity = 7,
      drag = 1.6,
      up = 2,
      zBias = 0,
      alpha = 1,
      radius = 0.2,
      follow = 1,
    } = opts;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      const speed = randRange(speedMin, speedMax);
      const vx = Math.cos(a) * r * speed;
      const vy = u * speed + up;
      const vz = Math.sin(a) * r * speed + zBias;
      const col = colors ? colors[Math.floor(Math.random() * colors.length)] : color;
      this.emit(
        pos.x + (Math.random() - 0.5) * radius * 2,
        pos.y + (Math.random() - 0.5) * radius * 2,
        pos.z + (Math.random() - 0.5) * radius * 2,
        vx, vy, vz, col,
        randRange(sizeMin, sizeMax),
        randRange(lifeMin, lifeMax),
        { gravity, drag, alpha, follow }
      );
    }
  }

  jet(pos, dir, opts = {}) {
    const {
      count = 4, color = '#ffb347', speedMin = 4, speedMax = 9,
      sizeMin = 0.15, sizeMax = 0.3, lifeMin = 0.15, lifeMax = 0.35,
      spread = 0.35, gravity = 0, drag = 1.2, follow = 1, alpha = 1, zBias = 0,
    } = opts;
    for (let i = 0; i < count; i++) {
      const sp = randRange(speedMin, speedMax);
      this.emit(
        pos[0] + (Math.random() - 0.5) * 0.2,
        pos[1] + (Math.random() - 0.5) * 0.2,
        pos[2] + (Math.random() - 0.5) * 0.3,
        dir[0] * sp + (Math.random() - 0.5) * spread * sp,
        dir[1] * sp + (Math.random() - 0.5) * spread * sp,
        dir[2] * sp + (Math.random() - 0.5) * spread * sp + zBias,
        color,
        randRange(sizeMin, sizeMax),
        randRange(lifeMin, lifeMax),
        { gravity, drag, alpha, follow }
      );
    }
  }

  ring(pos, opts = {}) {
    const {
      color = '#ffffff', startScale = 0.6, endScale = 5, life = 0.4,
      flat = false, delay = 0, opacity = 1, width = 0.1, segs = 28,
    } = opts;
    const r = this.rings[this.rCursor];
    this.rCursor = (this.rCursor + 1) % FX_RING_CAP;
    r.active = true;
    r.x = pos.x; r.y = pos.y; r.z = pos.z;
    r.r0 = startScale; r.r1 = endScale;
    r.life = life; r.maxLife = life;
    r.delay = delay;
    const c = hexToRgb(color);
    r.c[0] = c[0]; r.c[1] = c[1]; r.c[2] = c[2];
    r.flat = flat;
    r.opacity = opacity;
    r.width = width;
    r.segs = segs;
  }

  debris(pos, opts = {}) {
    const {
      count = 8, color = '#7a5a4a', speedMin = 4, speedMax = 11,
      sizeMin = 0.16, sizeMax = 0.36, lifeMin = 0.8, lifeMax = 1.4, up = 4, follow = 1,
    } = opts;
    const mesh = getDebrisMesh(hexToRgb(color));
    for (let i = 0; i < count; i++) {
      const d = this.debrisPool[this.dCursor];
      this.dCursor = (this.dCursor + 1) % FX_DEBRIS_CAP;
      d.active = true;
      d.bounced = false;
      d.mesh = mesh;
      d.x = pos.x + (Math.random() - 0.5) * 0.9;
      d.y = Math.max(0.5, pos.y + (Math.random() - 0.3) * 1.2);
      d.z = pos.z + (Math.random() - 0.5) * 0.9;
      const a = Math.random() * TAU;
      const sp = randRange(speedMin, speedMax);
      d.vx = Math.cos(a) * sp * 0.75;
      d.vy = Math.random() * sp * 0.7 + up;
      d.vz = Math.sin(a) * sp * 0.7 - 2.5;
      d.rx = Math.random() * 3; d.ry = Math.random() * 3; d.rz = Math.random() * 3;
      d.wx = randRange(-9, 9); d.wy = randRange(-9, 9); d.wz = randRange(-9, 9);
      d.life = randRange(lifeMin, lifeMax);
      d.maxLife = d.life;
      d.scale = randRange(sizeMin, sizeMax);
      d.follow = follow;
    }
  }

  // ───────────── 组合特效 ─────────────

  monsterHit(pos) {
    this.burst(pos, { count: 18, colors: ['#ff4d8d', '#ff9a3d', '#b967ff', '#ffe0ef'], speedMin: 4, speedMax: 13, sizeMin: 0.32, sizeMax: 0.9, lifeMin: 0.25, lifeMax: 0.65, gravity: 8, up: 2.5, zBias: -3 });
    this.burst(pos, { count: 6, colors: ['#ffffff', '#ffd0e4'], speedMin: 6, speedMax: 16, sizeMin: 0.15, sizeMax: 0.32, lifeMin: 0.12, lifeMax: 0.28, gravity: 2, drag: 2.4, zBias: -4 });
    this.ring(pos, { color: '#ff6aa8', startScale: 0.5, endScale: 4.2, life: 0.34, width: 0.14 });
    this.debris(pos, { count: 3, color: '#3faf6a', speedMin: 4, speedMax: 10, sizeMin: 0.14, sizeMax: 0.3, lifeMin: 0.7, lifeMax: 1.2 });
  }

  energyHit(pos) {
    this.burst(pos, { count: 24, colors: ['#ffd166', '#fff3c4', '#5cf2ff', '#ffffff'], speedMin: 4, speedMax: 14, sizeMin: 0.3, sizeMax: 0.95, lifeMin: 0.35, lifeMax: 0.9, gravity: 1.2, drag: 1.2, up: 2.5, zBias: -2 });
    this.burst(pos, { count: 12, colors: ['#ffe9a8', '#9ff8ff'], speedMin: 7, speedMax: 17, sizeMin: 0.16, sizeMax: 0.38, lifeMin: 0.4, lifeMax: 0.85, gravity: -1.5, drag: 1.6, up: 3 });
    this.ring(pos, { color: '#ffd166', startScale: 0.7, endScale: 7.5, life: 0.55, width: 0.18 });
    this.ring(pos, { color: '#5cf2ff', startScale: 0.4, endScale: 5.2, life: 0.62, delay: 0.07, width: 0.13 });
    this.ring(pos, { color: '#fff3c4', startScale: 0.5, endScale: 3.4, life: 0.35, delay: 0.02, width: 0.1 });
  }

  obstacleHit(pos) {
    this.burst(pos, { count: 24, colors: ['#ffb703', '#ff7b30', '#ffe4b0', '#9a8070'], speedMin: 5, speedMax: 17, sizeMin: 0.3, sizeMax: 1.0, lifeMin: 0.3, lifeMax: 0.85, gravity: 10, up: 4, zBias: -4 });
    this.ring(pos, { color: '#ffb703', startScale: 0.8, endScale: 6.2, life: 0.42, width: 0.17 });
    this.ring({ x: pos.x, y: 0.18, z: pos.z }, { color: '#ff7b30', startScale: 1.0, endScale: 7.5, life: 0.55, flat: true, width: 0.16 });
    this.debris({ x: pos.x, y: 1.4, z: pos.z }, { count: 10, color: '#7a5142', speedMin: 6, speedMax: 14, sizeMin: 0.22, sizeMax: 0.55, lifeMin: 0.9, lifeMax: 1.6, up: 5 });
    this.debris({ x: pos.x, y: 1.1, z: pos.z }, { count: 3, color: '#ffb703', speedMin: 5, speedMax: 11, sizeMin: 0.12, sizeMax: 0.24, lifeMin: 0.6, lifeMax: 1.0, up: 4 });
  }

  spawnPortal(pos, theme = 'monster') {
    if (theme === 'energy') {
      // 星核出现时保留醒目的金色/青色闪烁与扩散环，保证玩法可读性
      const y = pos.y === undefined ? 2.0 : pos.y;
      this.burst({ x: pos.x, y, z: pos.z }, {
        count: 10,
        colors: ['#ffd166', '#5cf2ff', '#fff3c4'],
        speedMin: 1.2, speedMax: 3.6, sizeMin: 0.22, sizeMax: 0.5, lifeMin: 0.3, lifeMax: 0.6,
        gravity: -1.0, drag: 2.2, up: 1.0, radius: 0.7,
      });
      this.ring({ x: pos.x, y, z: pos.z }, {
        color: '#ffd166', startScale: 0.5, endScale: 3.2, life: 0.42, width: 0.08,
      });
      return;
    }
    // 恐龙现身：只在路面扬起一小团沙尘，不再使用夸张的紫色传送门特效
    const y = pos.y === undefined ? 0.2 : pos.y;
    this.burst({ x: pos.x, y, z: pos.z }, {
      count: 6,
      colors: ['#b7a084', '#a38a6f', '#cbb79d'],
      speedMin: 0.6, speedMax: 1.8, sizeMin: 0.24, sizeMax: 0.48, lifeMin: 0.45, lifeMax: 0.85,
      gravity: 0.25, drag: 2.6, up: 0.5, radius: 0.7, alpha: 0.32,
    });
  }

  playerExplosion(pos) {
    this.burst(pos, { count: 44, colors: ['#ffd27a', '#ff7b30', '#ff4d5e', '#ffffff', '#5cf2ff'], speedMin: 6, speedMax: 22, sizeMin: 0.4, sizeMax: 1.3, lifeMin: 0.45, lifeMax: 1.3, gravity: 7, drag: 1.1, up: 4, zBias: -3 });
    this.ring(pos, { color: '#ffb347', startScale: 0.8, endScale: 10, life: 0.65, width: 0.22 });
    this.ring(pos, { color: '#ffffff', startScale: 0.4, endScale: 6, life: 0.45, delay: 0.05, width: 0.15 });
    this.ring({ x: pos.x, y: 0.2, z: pos.z }, { color: '#ff7b30', startScale: 1.0, endScale: 11, life: 0.7, flat: true, width: 0.2 });
    this.debris(pos, { count: 12, color: '#f2e7d3', speedMin: 7, speedMax: 17, sizeMin: 0.16, sizeMax: 0.38, lifeMin: 1.0, lifeMax: 1.8, up: 6 });
    this.debris(pos, { count: 6, color: '#ff5a1f', speedMin: 6, speedMax: 15, sizeMin: 0.13, sizeMax: 0.28, lifeMin: 0.9, lifeMax: 1.5, up: 5 });
  }

  bulletImpact(pos, color = '#ffd27a') {
    this.burst(pos, { count: 7, colors: [color, '#ffffff', '#b0a090'], speedMin: 2, speedMax: 7, sizeMin: 0.16, sizeMax: 0.36, lifeMin: 0.12, lifeMax: 0.3, gravity: 4, up: 1.5, zBias: -1.5 });
  }

  clear() {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const d of this.debrisPool) d.active = false;
    this.activeParticles = 0;
  }

  update(dt, scrollSpeed) {
    if (dt <= 0) return;
    const ps = this.particles;
    for (let i = 0; i < FX_PARTICLE_CAP; i++) {
      const p = ps[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.activeParticles--;
        continue;
      }
      const df = Math.exp(-p.drag * dt);
      p.vx *= df; p.vy *= df; p.vz *= df;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt - scrollSpeed * dt * p.follow;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy = Math.abs(p.vy) * 0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      if (p.z < this.renderer.cam.z - 4) {
        p.active = false;
        this.activeParticles--;
      }
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }
      r.life -= dt;
      if (r.life <= 0) r.active = false;
      else r.z -= scrollSpeed * dt * 0.35;
    }

    for (const d of this.debrisPool) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0 || d.z < this.renderer.cam.z - 3) {
        d.active = false;
        continue;
      }
      d.vy -= 22 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt - scrollSpeed * dt * d.follow;
      if (d.y < 0.24) {
        d.y = 0.24;
        if (!d.bounced && Math.abs(d.vy) > 2) {
          d.vy = Math.abs(d.vy) * 0.38;
          d.vx *= 0.72;
          d.vz *= 0.72;
          d.bounced = true;
        } else {
          d.vy = 0;
          const k = Math.exp(-4 * dt);
          d.vx *= k; d.vz *= k;
        }
        d.wx *= 0.9; d.wy *= 0.9; d.wz *= 0.9;
      }
      d.rx += d.wx * dt;
      d.ry += d.wy * dt;
      d.rz += d.wz * dt;
    }
  }

  submit(renderer) {
    // 碎片进入实体通道
    for (const d of this.debrisPool) {
      if (!d.active || !d.mesh) continue;
      const fade = clamp(d.life / 0.35, 0, 1);
      const s = d.scale * fade;
      if (s < 0.02) continue;
      renderer.submitMesh(d.mesh, makeT(d.x, d.y, d.z, d.rx, d.ry, d.rz, s, s, s));
    }
    // 粒子进入发光通道
    const ps = this.particles;
    for (let i = 0; i < FX_PARTICLE_CAP; i++) {
      const p = ps[i];
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      renderer.addGlow(p.x, p.y, p.z, p.size * (p.shrink + (1 - p.shrink) * t), p.c, p.alpha * Math.min(1, t * 2.2));
    }
    // 冲击波环
    for (const r of this.rings) {
      if (!r.active || r.delay > 0) continue;
      const t = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      const radius = r.r0 + (r.r1 - r.r0) * ease;
      const alpha = r.opacity * (1 - t) * (1 - t);
      if (alpha < 0.01) continue;
      let pts;
      if (r.flat) {
        pts = circlePoints(r.x, r.y, r.z, radius, 1, 0, 0, 0, 0, 1, r.segs);
      } else {
        const cam = renderer.cam;
        pts = circlePoints(r.x, r.y, r.z, radius, cam.rx, cam.ry, cam.rz, cam.ux, cam.uy, cam.uz, r.segs);
      }
      renderer.addPolyline3D(pts, r.c, r.width, alpha, true);
    }
  }
}
