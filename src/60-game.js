/* ==========================================================================
   逐光 · RIFT RUNNER — 游戏核心：状态机、生成、碰撞、计分与镜头
   ========================================================================== */

function easeOutBack(t) {
  const c1 = 1.70158, c3 = c1 + 1;
  const x = clamp(t, 0, 1) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

const BEST_KEY = 'rift-runner-best-v1';
const PREFS_KEY = 'rift-runner-prefs-v1';
const RECORDS_KEY = 'rift-runner-records-v1';
const MAX_RECORDS = 10; // 本地排行榜保留前 10 名

function loadBests() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (e) {
    return {};
  }
}

function saveBests(bests) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bests));
  } catch (e) { /* 本地存储不可用时忽略 */ }
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (e) {
    return {};
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (e) { /* 忽略 */ }
}

/** 规范化单条战绩记录（容错读取本地存储中的脏数据） */
function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const score = Number(raw.score);
  if (!Number.isFinite(score)) return null;
  const date = Number(raw.date);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : 'r' + (Number.isFinite(date) ? Math.abs(Math.floor(date)) : 0) + '-' + Math.floor(Math.random() * 1e6),
    score: Math.max(0, Math.round(score)),
    difficulty: DIFFICULTIES[raw.difficulty] ? raw.difficulty : 'medium',
    kills: Math.max(0, Math.floor(Number(raw.kills) || 0)),
    cores: Math.max(0, Math.floor(Number(raw.cores) || 0)),
    distance: Math.max(0, Math.round(Number(raw.distance) || 0)),
    elapsed: Math.max(0, Math.round((Number(raw.elapsed) || 0) * 10) / 10),
    date: Number.isFinite(date) ? date : 0,
  };
}

/** 排行榜排序：得分由高到低；同分依次比较里程、击落数与达成时间（先达成者靠前） */
function sortRecords(list) {
  list.sort((a, b) => b.score - a.score || b.distance - a.distance || b.kills - a.kills || a.date - b.date);
  return list;
}

function loadRecords() {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return sortRecords(arr.map(normalizeRecord).filter(Boolean)).slice(0, MAX_RECORDS);
  } catch (e) {
    return [];
  }
}

function saveRecords(records) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch (e) { /* 本地存储不可用时忽略 */ }
}

class Game {
  constructor(renderer, world, effects, audio) {
    this.renderer = renderer;
    this.world = world;
    this.effects = effects;
    this.audio = audio;
    this.ui = null;

    this.state = 'menu';
    this.difficulty = 'medium';
    this.theme = 'day';
    this.time = 0;
    this.realTime = 0;
    this.lastDt = 0;

    this.keys = { left: false, right: false, up: false, down: false, fire: false };
    this.touch = { left: false, right: false, up: false, down: false, fire: false };
    this.mouseFire = false;

    this.monsters = [];
    this.energies = [];
    this.obstacles = [];
    this.bullets = [];

    this.score = START_SCORE;
    this.kills = 0;
    this.cores = 0;
    this.hits = 0;
    this.elapsed = 0;
    this.distance = 0;

    this.player = this._newMenuPlayer();
    this.params = getSpawnParams(this.difficulty, START_SCORE);
    this.fireCooldown = 0;
    this.bulletSide = 0;
    this.spawnTimer = 0.7;
    this.obstacleTimer = 2.2;
    this.nextEnergyTime = 2.6;
    this.shake = 0;
    this.muzzleKick = 0;
    this.exhaustTimer = 0;
    this.trailTimer = 0;

    this.cam = { x: 1.5, roll: 0.01, fov: 57 };
    this.deathTimer = 0;
    this.deathStats = null;
    this.lastDeathSpeed = BASE_SPEED;
    this.newRecord = false;
    this.lastThreatTier = -1;

    this.bests = loadBests();
    this.records = loadRecords();
    this.lastRunRecord = null;
    this.prefs = loadPrefs();
    if (DIFFICULTIES[this.prefs.difficulty]) this.difficulty = this.prefs.difficulty;
    this.params = getSpawnParams(this.difficulty, START_SCORE);
    this.reduceMotion = false;
    this.debugFreeze = false;
    this.debugNoDamage = false;

    this.stats = { spawnedMonsters: 0, waves: 0, energySpawned: 0, obstaclesSpawned: 0, shots: 0, frames: 0, drawMs: 0 };
  }

  _newMenuPlayer() {
    return {
      x: 3.0, vx: 0, speed: 14, invuln: 0, dead: false,
      accelSm: 0, muzzle: [0, 0], yawOff: 0,
    };
  }

  _newRunPlayer() {
    return {
      x: 0, vx: 0, speed: BASE_SPEED, invuln: 0, dead: false,
      accelSm: 0, muzzle: [0, 0], yawOff: 0,
    };
  }

  initTheme(theme) {
    this.theme = theme === 'night' ? 'night' : 'day';
    this.world.setTheme(this.theme, true);
    this.audio.setMood(this.theme);
  }

  input() {
    const k = this.keys, t = this.touch;
    return {
      left: k.left || t.left,
      right: k.right || t.right,
      up: k.up || t.up,
      down: k.down || t.down,
      fire: k.fire || t.fire || this.mouseFire,
    };
  }

  clearInputs() {
    for (const key of Object.keys(this.keys)) this.keys[key] = false;
    for (const key of Object.keys(this.touch)) this.touch[key] = false;
    this.mouseFire = false;
  }

  setDifficultyFromMenu(id) {
    if (!DIFFICULTIES[id] || this.state !== 'menu') return;
    this.difficulty = id;
    this.prefs.difficulty = id;
    savePrefs(this.prefs);
    this.params = getSpawnParams(this.difficulty, START_SCORE);
    if (this.ui) this.ui.onDifficultyChange(this);
  }

  toggleTheme(name) {
    const target = name === 'day' || name === 'night' ? name : (this.theme === 'day' ? 'night' : 'day');
    if (target === this.theme) return;
    this.theme = target;
    this.world.setTheme(this.theme, false);
    this.audio.setMood(this.theme);
    this.prefs.theme = this.theme;
    savePrefs(this.prefs);
    if (this.ui) this.ui.onThemeChange(this);
  }

  startGame(diff) {
    if (diff && DIFFICULTIES[diff]) this.difficulty = diff;
    this.prefs.difficulty = this.difficulty;
    savePrefs(this.prefs);
    this.score = START_SCORE;
    this.kills = 0;
    this.cores = 0;
    this.hits = 0;
    this.elapsed = 0;
    this.distance = 0;
    this.monsters.length = 0;
    this.energies.length = 0;
    this.obstacles.length = 0;
    this.bullets.length = 0;
    this.effects.clear();
    this.player = this._newRunPlayer();
    this.params = getSpawnParams(this.difficulty, this.score);
    this.fireCooldown = 0;
    this.bulletSide = 0;
    this.spawnTimer = 0.65;
    this.obstacleTimer = 2.1;
    this.nextEnergyTime = 2.6;
    this.shake = 0;
    this.muzzleKick = 0;
    this.exhaustTimer = 0;
    this.trailTimer = 0;
    this.deathTimer = 0;
    this.deathStats = null;
    this.newRecord = false;
    this.lastRunRecord = null;
    this.lastThreatTier = -1;
    this.state = 'playing';
    this.clearInputs();
    this.cam.x = 0;
    this.cam.roll = 0;
    this.stats.spawnedMonsters = 0;
    this.stats.waves = 0;
    this.stats.energySpawned = 0;
    this.stats.obstaclesSpawned = 0;
    this.stats.shots = 0;

    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.setPlaying(true);
    this.audio.playStart();
    if (this.ui) this.ui.onGameStart(this);
  }

  backToMenu() {
    this.state = 'menu';
    this.monsters.length = 0;
    this.energies.length = 0;
    this.obstacles.length = 0;
    this.bullets.length = 0;
    this.effects.clear();
    this.player = this._newMenuPlayer();
    this.clearInputs();
    this.shake = 0;
    this.audio.setPlaying(false);
    this.audio.setPaused(false);
    this.audio.setEngine(0, false);
    if (this.ui) this.ui.onMenu(this);
  }

  setPaused(paused) {
    if (paused && this.state === 'playing') {
      this.state = 'paused';
      this.clearInputs();
      this.audio.setPaused(true);
      if (this.ui) this.ui.onPause(this, true);
    } else if (!paused && this.state === 'paused') {
      this.state = 'playing';
      this.audio.setPaused(false);
      if (this.ui) this.ui.onPause(this, false);
    }
  }

  togglePause() {
    if (this.state === 'playing') this.setPaused(true);
    else if (this.state === 'paused') this.setPaused(false);
  }

  // ───────────────────────── 主循环入口 ─────────────────────────

  frame(rawDt) {
    const dt = clamp(rawDt, 0, 0.05);
    this.realTime += dt;
    this.lastDt = dt;
    this.stats.frames++;

    if (this.state === 'playing') {
      this.time += dt;
      this.updatePlaying(dt);
    } else if (this.state === 'menu') {
      this.time += dt;
      this.updateMenu(dt);
    } else if (this.state === 'dying') {
      this.time += dt;
      this.updateDying(dt);
    }

    // 世界滚动：不同状态不同速度
    const st = this.state;
    let worldDt = 0, worldSpeed = 0;
    if (st === 'playing') { worldDt = dt; worldSpeed = this.player.speed; }
    else if (st === 'menu') { worldDt = dt; worldSpeed = this.menuSpeed || 14; }
    else if (st === 'dying') { worldDt = dt * 0.22; worldSpeed = this.lastDeathSpeed; }
    this.world.update(worldDt, dt, this.time, worldSpeed);

    // 引擎声随航速变化
    if (this.audio.ctx) {
      const sr = st === 'menu' ? 0.25 : speedRatio(this.player.speed);
      this.audio.setEngine(sr, st === 'playing' || st === 'menu');
    }
  }

  updateMenu(dt) {
    const t = this.time;
    const p = this.player;
    const prevX = p.x;
    p.x = 3.0 + Math.sin(t * 0.42) * 0.7;
    p.vx = ((p.x - prevX) / Math.max(dt, 0.001)) * 0.55;
    p.speed = 14 + Math.sin(t * 0.3) * 1.5;
    this.menuSpeed = p.speed;
    this.effects.update(dt, p.speed);
    this._emitPlayerExhaust(dt, 0.35);
  }

  updatePlaying(dt) {
    const p = this.player;
    const inp = this.input();
    this.elapsed += dt;

    stepPlayerPhysics(p, inp, dt);
    this.distance += p.speed * dt;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);

    const accelTarget = inp.up && !inp.down ? 1 : inp.down && !inp.up ? -1 : 0;
    p.accelSm += (accelTarget - p.accelSm) * (1 - Math.exp(-8 * dt));

    this.fireCooldown -= dt;
    if (inp.fire && this.fireCooldown <= 0) this._fire();
    for (let i = 0; i < 2; i++) p.muzzle[i] = Math.max(0, p.muzzle[i] - dt);
    this.muzzleKick = Math.max(0, this.muzzleKick - dt * 8);
    this.shake *= Math.exp(-3.6 * dt);
    if (this.shake < 0.004) this.shake = 0;

    this._emitPlayerExhaust(dt, speedRatio(p.speed));

    this._updateSpawning(dt);
    this._updateMonsters(dt);
    if (this.state !== 'playing') return;
    this._updateEnergies(dt);
    this._updateObstacles(dt);
    this._updateBullets(dt);
    this._emitBulletTrails(dt);
    this._emitEnergySparkles(dt);
    this.effects.update(dt, p.speed);
    this._refreshThreat();
  }

  updateDying(dt) {
    this.deathTimer += dt;
    const slow = 0.2;
    const ds = this.lastDeathSpeed;
    for (const m of this.monsters) m.z -= (ds + m.speed) * slow * dt;
    for (const o of this.obstacles) o.z -= ds * slow * dt;
    for (const e of this.energies) e.z -= (ds + 1.6) * slow * dt;
    this.effects.update(dt * 0.55, ds * slow);
    this.shake *= Math.exp(-1.6 * dt);
    if (this.deathTimer >= 1.1) {
      this.state = 'gameover';
      this.shake = 0;
      this.newRecord = this._saveBest(this.difficulty, this.score);
      this.lastRunRecord = this._saveRecord(this.deathStats);
      if (this.ui) this.ui.showGameOver(this, this.deathStats, this.newRecord);
    }
  }

  _saveBest(diff, score) {
    const prev = Number(this.bests[diff]) || 0;
    this.lastPrevBest = prev;
    if (score > prev) {
      this.bests[diff] = score;
      saveBests(this.bests);
      return true;
    }
    return false;
  }

  /** 把本局成绩写入本地排行榜（保持得分降序，仅保留前 MAX_RECORDS 名）并返回名次信息 */
  _saveRecord(stats) {
    if (!stats) return null;
    const rec = {
      id: 'r' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 46656).toString(36),
      score: Math.max(0, Math.round(Number(stats.score) || 0)),
      difficulty: DIFFICULTIES[stats.difficulty] ? stats.difficulty : 'medium',
      kills: Math.max(0, Math.floor(Number(stats.kills) || 0)),
      cores: Math.max(0, Math.floor(Number(stats.cores) || 0)),
      distance: Math.max(0, Math.round(Number(stats.distance) || 0)),
      elapsed: Math.max(0, Math.round((Number(stats.elapsed) || 0) * 10) / 10),
      date: Date.now(),
    };
    const list = this.records.concat(rec);
    sortRecords(list);
    const trimmed = list.slice(0, MAX_RECORDS);
    const idx = trimmed.indexOf(rec);
    if (idx >= 0) {
      this.records = trimmed;
      saveRecords(this.records);
      return { record: rec, rank: idx + 1, entered: true };
    }
    return { record: rec, rank: 0, entered: false };
  }

  _refreshThreat() {
    const threat = this.params.tier;
    if (threat !== this.lastThreatTier) {
      this.lastThreatTier = threat;
      if (this.ui) this.ui.onThreatChange(this);
    }
  }

  // ───────────────────────── 生成 ─────────────────────────

  _updateSpawning(dt) {
    this.params = getSpawnParams(this.difficulty, this.score);
    if (this.debugFreeze) return;

    // 恐龙持续生成：间隔、波次规模、同屏上限均取决于当前分数与难度
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const n = rollWaveSize(this.params, this.monsters.length);
      if (n > 0) {
        this._spawnWave(n, this.params);
        this.spawnTimer = this.params.interval * randRange(0.86, 1.14);
      } else {
        this._maybeSpawnEnergy(null);
        this.spawnTimer = 0.25;
      }
    }

    // 障碍物随机成排生成
    this.obstacleTimer -= dt;
    if (this.obstacleTimer <= 0) {
      const d = DIFFICULTIES[this.difficulty];
      let maxZ = -Infinity;
      for (const o of this.obstacles) if (o.z > maxZ) maxZ = o.z;
      const spaced = this.obstacles.length === 0 || maxZ <= SPAWN_Z - 26;
      if (spaced && this.obstacles.length < d.obstacleMaxActive) {
        this._spawnObstacleRow(this.params);
        this.obstacleTimer = this.params.obstacleInterval * randRange(0.86, 1.12);
      } else {
        this.obstacleTimer = 0.14;
      }
    }
  }

  _createMonster(type, x, z, speed) {
    const info = MONSTER_INFO[type] || MONSTER_INFO.raptor;
    const model = getModels()[type] || getModels().raptor;
    return {
      type,
      model,
      baseX: clamp(x, PLAYER_MIN_X, PLAYER_MAX_X),
      x: clamp(x, PLAYER_MIN_X, PLAYER_MAX_X),
      z,
      speed: speed === undefined ? 8 : speed,
      radius: info.radius,
      halfDepth: info.halfDepth,
      sway: info.sway,
      phase: randRange(0, TAU),
      animOffset: randRange(0, TAU),
      age: 0,
      scale: 0.02,
      alive: true,
      faceYaw: 0,
    };
  }

  _spawnWave(n, params) {
    this.stats.waves++;
    const lanes = shuffle([0, 1, 2]);
    const recent = [];
    for (let i = 0; i < n; i++) {
      let type = rollMonsterType(params.tier);
      if (recent.length >= 2 && recent[recent.length - 1] === type && recent[recent.length - 2] === type) {
        type = type === 'raptor' ? 'ptera' : 'raptor';
      }
      recent.push(type);
      const lane = lanes[i % 3];
      const x = clamp(LANES[lane] + randRange(-1.15, 1.15), PLAYER_MIN_X + 0.7, PLAYER_MAX_X - 0.7);
      const z = SPAWN_Z + i * 4.6 + randRange(0, 2.4) + (this.stats.waves % 2) * 1.4;
      const info = MONSTER_INFO[type];
      const speed = clamp(randRange(params.monsterSpeedMin, params.monsterSpeedMax) + info.speedOffset, 3.5, 36);
      const m = this._createMonster(type, x, z, speed);
      m.age = 0;
      this.monsters.push(m);
      this.stats.spawnedMonsters++;
      this.effects.spawnPortal({ x: m.baseX, y: 0.22, z }, 'monster');
    }

    // 能量包：随机出现在龙群之间（带冷却与保底）
    this._maybeSpawnEnergy(lanes);
  }

  _maybeSpawnEnergy(lanesHint) {
    const d = DIFFICULTIES[this.difficulty];
    const eligible = this.elapsed >= this.nextEnergyTime;
    const pity = this.elapsed >= this.nextEnergyTime + 7;
    if (this.energies.length === 0 && eligible && (pity || Math.random() < d.energyChance)) {
      this._spawnEnergy(lanesHint || null);
      this.nextEnergyTime = this.elapsed + d.energyCooldown + randRange(0, 1.6);
    }
  }

  _spawnEnergy(lanesHint) {
    const lane = lanesHint ? pickOne(lanesHint) : Math.floor(Math.random() * 3);
    const x = clamp(LANES[lane] + randRange(-1.15, 1.15), PLAYER_MIN_X + 0.8, PLAYER_MAX_X - 0.8);
    const z = SPAWN_Z + randRange(4, 15);
    const e = { x, baseX: x, z, age: 0, scale: 0.02, animOffset: randRange(0, TAU) };
    this.energies.push(e);
    this.stats.energySpawned++;
    this.effects.spawnPortal({ x, y: 2.0, z }, 'energy');
    return e;
  }

  _spawnObstacleRow(params) {
    const doubleChance = params.doubleObstacle ? 0.58 : 0;
    const count = params.doubleObstacle && Math.random() < doubleChance ? 2 : 1;
    const lanes = shuffle([0, 1, 2]).slice(0, count);
    const models = getModels();
    for (const lane of lanes) {
      const type = Math.random() < 0.5 ? 'rock' : 'pylon';
      const model = type === 'rock' ? models.rockObstacle : models.pylonObstacle;
      const o = {
        type,
        model,
        x: LANES[lane],
        z: SPAWN_Z + randRange(-1.2, 1.2),
        halfWidth: model.halfWidth,
        halfDepth: model.halfDepth,
        passed: false,
        missed: false,
        whooshed: false,
      };
      this.obstacles.push(o);
      this.stats.obstaclesSpawned++;
    }
  }

  _fire() {
    const p = this.player;
    const side = this.bulletSide;
    this.bulletSide = 1 - this.bulletSide;
    this.fireCooldown = FIRE_COOLDOWN;
    p.muzzle[side] = 0.075;
    this.muzzleKick = 1;
    this.stats.shots++;
    this.bullets.push({ x: p.x, y: 1.28, z: 2.05, side });
    this.audio.playFire();
    const mx = p.x + (side === 0 ? -1.06 : 1.06);
    this.effects.jet({ x: mx, y: 1.45, z: 2.1 }, [0, 0.02, 1], {
      count: 3, color: this.world.pal.colors.bulletGlow, speedMin: 5, speedMax: 12,
      sizeMin: 0.16, sizeMax: 0.3, lifeMin: 0.06, lifeMax: 0.15, spread: 0.4, follow: 0, drag: 2.2,
    });
  }

  _emitPlayerExhaust(dt, sr) {
    const p = this.player;
    this.exhaustTimer += dt;
    const interval = 0.07;
    const pal = this.world.pal;
    while (this.exhaustTimer >= interval) {
      this.exhaustTimer -= interval;
      const bank = clamp(p.vx / LATERAL_SPEED, -1, 1);
      const flame = pal.glow.flame;
      const core = pal.glow.flameCore;
      for (const side of [-1, 1]) {
        this.effects.emit(
          p.x + side * 0.62 + bank * 0.3 + (Math.random() - 0.5) * 0.12,
          1.25 + (Math.random() - 0.5) * 0.12,
          -2.0 - Math.random() * 0.3,
          (Math.random() - 0.5) * 0.8 - bank * 2.2,
          (Math.random() - 0.5) * 0.5 + 0.2,
          -(8 + sr * 9 + Math.random() * 3),
          Math.random() < 0.4 ? core : flame,
          0.22 + Math.random() * 0.2 + sr * 0.12,
          0.12 + Math.random() * 0.11,
          { gravity: -0.6, drag: 1.8, alpha: 0.75, follow: 1.0, shrink: 0.15 }
        );
      }
    }
  }

  _emitBulletTrails(dt) {
    void dt;
    const pal = this.world.pal;
    for (const b of this.bullets) {
      if (Math.random() < 0.22) {
        this.effects.emit(
          b.x + (Math.random() - 0.5) * 0.14, b.y + (Math.random() - 0.5) * 0.1, b.z - 1.4,
          (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 2 + Math.random() * 3,
          pal.colors.bulletGlow, 0.15 + Math.random() * 0.1, 0.1 + Math.random() * 0.08,
          { gravity: 0, drag: 1.5, alpha: 0.65, follow: 0, shrink: 0.2 }
        );
      }
    }
  }

  _emitEnergySparkles(dt) {
    this.trailTimer += dt;
    if (this.trailTimer < 0.085) return;
    this.trailTimer = 0;
    const pal = this.world.pal;
    for (const e of this.energies) {
      if (e.z > SPAWN_Z + 6) continue;
      const gold = Math.random() < 0.55;
      this.effects.emit(
        e.x + (Math.random() - 0.5) * 1.6,
        1.95 + (Math.random() - 0.5) * 1.2,
        e.z + (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 1.2, -2,
        gold ? pal.colors.energyHalo : pal.colors.energyRingB,
        0.15 + Math.random() * 0.12, 0.36 + Math.random() * 0.24,
        { gravity: -0.8, drag: 1.2, alpha: 0.72, follow: 0, shrink: 0.3 }
      );
    }
  }

  // ───────────────────────── 实体更新与碰撞 ─────────────────────────

  _updateMonsters(dt) {
    const p = this.player;
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      m.age += dt;
      // 自然淡入式显现：不做夸张的弹出过冲，恐龙的接近感交给景深、雾与肢体动作
      const grow = smoothstep(0, 0.55, Math.min(1, m.age / 0.55));
      m.scale = 0.9 + 0.1 * grow;
      m.z -= (p.speed + m.speed) * dt;
      if (m.sway) {
        const nx = clamp(m.baseX + Math.sin(this.time * 2.2 + m.phase) * m.sway, PLAYER_MIN_X, PLAYER_MAX_X);
        // 依据横向摆动速度平滑转向并压坡度，使翼龙的盘旋更自然
        const swayV = Math.cos(this.time * 2.2 + m.phase) * m.sway * 2.2;
        const targetYaw = clamp(swayV * 0.16, -0.36, 0.36);
        m.faceYaw += (targetYaw - m.faceYaw) * (1 - Math.exp(-3.2 * dt));
        m.x = nx;
      }
      const hd = m.halfDepth * 0.82;
      const overlapZ = m.z - hd <= 1.2 && m.z + hd >= -0.45;
      const dxLimit = MONSTER_HIT_DX + (m.type === 'rex' ? 0.28 : 0);
      if (!this.debugNoDamage && overlapZ && Math.abs(m.x - p.x) < dxLimit) {
        this._triggerGameOver(m);
        return;
      }
      if (m.z < DESPAWN_Z) this.monsters.splice(i, 1);
    }
  }

  _updateEnergies(dt) {
    const p = this.player;
    for (let i = this.energies.length - 1; i >= 0; i--) {
      const e = this.energies[i];
      e.age += dt;
      e.z -= (p.speed + 1.6) * dt;
      e.x = clamp(e.baseX + Math.sin(this.time * 1.6 + e.animOffset) * 0.45, PLAYER_MIN_X, PLAYER_MAX_X);
      e.scale = Math.max(0.02, easeOutBack(Math.min(1, e.age / 0.3)));
      if (e.z < DESPAWN_Z) this.energies.splice(i, 1);
    }
  }

  _updateObstacles(dt) {
    const p = this.player;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.z -= p.speed * dt;
      const dx = Math.abs(o.x - p.x);
      const overlapZ = o.z - o.halfDepth <= 1.2 && o.z + o.halfDepth >= -0.7;
      if (!this.debugNoDamage && p.invuln <= 0 && overlapZ && dx < o.halfWidth + PLAYER_HALF_WIDTH - 0.08) {
        this.obstacles.splice(i, 1);
        const old = this.score;
        this.score = applyScoreDelta(this.score, -PENALTY_OBSTACLE);
        const applied = this.score - old;
        this.hits++;
        p.invuln = INVULN_TIME;
        p.speed = Math.max(MIN_SPEED, p.speed - 5);
        this.shake = Math.max(this.shake, 1.0);
        const pos = { x: o.x, y: 1.35, z: Math.max(-1.2, o.z) };
        this.effects.obstacleHit(pos);
        this.audio.playHitObstacle();
        if (this.ui) {
          const label = applied === -PENALTY_OBSTACLE ? '-' + PENALTY_OBSTACLE : String(applied);
          this.ui.onScoreChange(this, applied, 'obstacle', { x: p.x, y: 2.3, z: 3.5 }, label);
          this.ui.flashDamage();
        }
        continue;
      }
      // 擦身而过
      if (!o.missed && p.invuln <= 0 && overlapZ && dx < o.halfWidth + 2.4) {
        o.missed = true;
      }
      if (o.missed && !o.whooshed && o.z + o.halfDepth < -0.9) {
        o.whooshed = true;
        this.audio.playNearMiss();
      }
      if (o.z < DESPAWN_Z) this.obstacles.splice(i, 1);
    }
  }

  _updateBullets(dt) {
    if (!this.bullets.length) return;
    const kept = [];
    for (const b of this.bullets) {
      const prevZ = b.z;
      b.z += BULLET_SPEED * dt;
      let hit = null;
      for (const m of this.monsters) {
        const hd = m.halfDepth * m.scale + 0.3;
        if (b.z >= m.z - hd && prevZ <= m.z + hd && Math.abs(b.x - m.x) < m.radius + 0.18) {
          if (!hit || m.z < hit.z) hit = { kind: 'monster', z: m.z, ref: m };
        }
      }
      for (const e of this.energies) {
        if (b.z >= e.z - 1.15 && prevZ <= e.z + 1.15 && Math.abs(b.x - e.x) < 1.35) {
          if (!hit || e.z < hit.z) hit = { kind: 'energy', z: e.z, ref: e };
        }
      }
      for (const o of this.obstacles) {
        if (b.z >= o.z - o.halfDepth - 0.15 && prevZ <= o.z + o.halfDepth + 0.15 && Math.abs(b.x - o.x) < o.halfWidth + 0.12) {
          if (!hit || o.z < hit.z) hit = { kind: 'obstacle', z: o.z, ref: o };
        }
      }
      if (hit) {
        if (hit.kind === 'monster') this._destroyMonster(hit.ref, b);
        else if (hit.kind === 'energy') this._collectEnergy(hit.ref, b);
        else {
          this.effects.bulletImpact({ x: b.x, y: 1.15, z: Math.max(prevZ, hit.ref.z - hit.ref.halfDepth) }, this.world.pal.colors.bulletGlow);
        }
        continue;
      }
      if (b.z < SPAWN_Z + 18) kept.push(b);
    }
    this.bullets = kept;
  }

  _destroyMonster(m) {
    if (!m.alive) return;
    m.alive = false;
    const idx = this.monsters.indexOf(m);
    if (idx >= 0) this.monsters.splice(idx, 1);
    const y = m.type === 'ptera' ? 2.5 : m.type === 'rex' ? 1.85 : 1.3;
    const pos = { x: m.x, y, z: Math.max(-2, m.z - 0.3) };
    this.effects.monsterHit(pos);
    this.shake = Math.max(this.shake, 0.24);
    this.audio.playHitMonster();
    this.kills++;
    const old = this.score;
    this.score = applyScoreDelta(this.score, SCORE_MONSTER);
    const applied = this.score - old;
    if (this.ui) this.ui.onScoreChange(this, applied, 'monster', pos, '+' + SCORE_MONSTER);
  }

  _collectEnergy(e) {
    const idx = this.energies.indexOf(e);
    if (idx >= 0) this.energies.splice(idx, 1);
    const pos = { x: e.x, y: 1.95, z: Math.max(-2, e.z) };
    this.effects.energyHit(pos);
    this.shake = Math.max(this.shake, 0.16);
    this.audio.playHitEnergy();
    this.cores++;
    const old = this.score;
    this.score = applyScoreDelta(this.score, SCORE_ENERGY);
    const applied = this.score - old;
    if (this.ui) {
      this.ui.onScoreChange(this, applied, 'energy', pos, '+' + SCORE_ENERGY);
      this.ui.flashGold();
    }
  }

  _triggerGameOver(m) {
    if (this.state !== 'playing') return;
    this.state = 'dying';
    this.deathTimer = 0;
    this.lastDeathSpeed = this.player.speed;
    this.player.dead = true;
    this.deathStats = {
      score: this.score,
      kills: this.kills,
      cores: this.cores,
      hits: this.hits,
      distance: this.distance,
      elapsed: this.elapsed,
      difficulty: this.difficulty,
      threat: getThreat(this.score),
      killer: m ? (MONSTER_INFO[m.type] ? MONSTER_INFO[m.type].name : '恐龙') : '恐龙',
    };
    this.effects.playerExplosion({ x: this.player.x, y: 1.5, z: 0.7 });
    this.effects.monsterHit({ x: m ? m.x : this.player.x, y: 1.5, z: 0.6 });
    this.shake = 1.5;
    this.audio.playGameOver();
    this.audio.setEngine(0, false);
    if (this.ui) this.ui.onDying(this, m);
  }

  // ───────────────────────── 渲染提交 ─────────────────────────

  render(rawDt) {
    const r = this.renderer;
    const world = this.world;
    const pal = world.pal;
    const dt = this.state === 'paused' ? 0 : clamp(rawDt, 0, 0.05);

    this._updateCamera(dt);
    r.beginFrame(pal);
    world.drawSky(r, this.time);
    world.drawGround(r);
    world.drawRoad(r, this.time);
    world.submitScenery(r, this.time);
    this._submitEntities(r, pal);
    this.effects.submit(r);
    r.flushDecals();
    world.submitGlows(r, this.time, this.state === 'menu' ? (this.menuSpeed || 14) : this.player.speed);
    r.flush();
    if (this.ui) this.ui.updateFrame(this, r);
  }

  _updateCamera(dt) {
    const st = this.state;
    if (st === 'paused') return; // 暂停时保持上一帧镜头
    const t = this.time;
    const p = this.player;
    const cam = this.cam;
    let tx, camY, camZ, lookX, lookY, lookZ, fov, roll;
    const sr = speedRatio(p.speed);

    if (st === 'menu') {
      tx = 1.55 + Math.sin(t * 0.17) * 0.5;
      camY = 8.35 + Math.sin(t * 0.23) * 0.22;
      camZ = -15.6;
      lookX = 0.15 + Math.sin(t * 0.13) * 0.35;
      lookY = 2.55;
      lookZ = 22;
      fov = 57;
      roll = Math.sin(t * 0.19) * 0.014 + 0.01;
    } else if (st === 'dying' || st === 'gameover') {
      const k = smoothstep(0, 1.05, this.deathTimer);
      tx = p.x * 0.36;
      camY = 7.5 + k * 0.65;
      camZ = -12.8 + k * 1.6;
      lookX = p.x * 0.3;
      lookY = 2.3;
      lookZ = 26 - k * 3;
      fov = 63 + k * 4.2;
      roll = -clamp(p.vx / LATERAL_SPEED, -1, 1) * 0.042 + k * 0.045;
    } else {
      tx = p.x * 0.36;
      camY = 7.35 - sr * 0.42;
      camZ = -12.8 - sr * 0.45;
      lookX = p.x * 0.2;
      lookY = 2.15;
      lookZ = 26;
      fov = 60.5 + sr * 7.2 + this.muzzleKick * 0.25;
      roll = -clamp(p.vx / LATERAL_SPEED, -1, 1) * 0.042;
    }

    const k = dt > 0 ? 1 - Math.exp(-7.0 * dt) : 0;
    cam.x += (tx - cam.x) * k;
    cam.roll += (roll - cam.roll) * k;

    let shX = 0, shY = 0, shRoll = 0;
    const sh = Math.min(1.6, this.shake) * (this.reduceMotion ? 0.25 : 1);
    if (sh > 0.002 && st !== 'gameover') {
      shX = (Math.random() - 0.5) * 2 * sh * 0.5;
      shY = (Math.random() - 0.5) * 2 * sh * 0.42;
      shRoll = (Math.random() - 0.5) * 2 * sh * 0.028;
    }

    this.renderer.setCamera(
      cam.x + shX, camY + shY, camZ,
      lookX + shX * 0.4, lookY + shY * 0.5, lookZ,
      fov, cam.roll + shRoll
    );
  }

  _submitEntities(r, pal) {
    const p = this.player;
    const t = this.time;
    const st = this.state;

    // 障碍物、恐龙、能量包
    for (const o of this.obstacles) {
      if (o.z < r.cam.z - 6) continue;
      submitObstacle(r, o, pal, t);
    }
    for (const m of this.monsters) {
      if (m.z < r.cam.z - 5) continue;
      submitMonster(r, m, pal, t);
    }
    for (const e of this.energies) {
      if (e.z < r.cam.z - 5) continue;
      submitEnergy(r, e, pal, t);
    }

    // 玩家掠光艇
    const sr = st === 'menu' ? 0.32 : speedRatio(p.speed);
    const bank = clamp(p.vx / LATERAL_SPEED, -1, 1);
    const bob = Math.sin(t * 3.1) * 0.06;
    const py = 1.22 + bob;
    if (!p.dead) {
      const rootT = makeT(
        p.x, py, 0,
        0.02 * sr + p.accelSm * 0.05 + Math.sin(t * 2.2) * 0.012,
        -bank * 0.12, -bank * 0.46
      );
      const blink = p.invuln <= 0 || Math.floor(t * 18) % 2 === 0;
      if (blink) r.submitMesh(getModels().player, rootT);
      r.queueShadow(p.x, 0.3, 1.45, 2.25, 0.34, 0.03);

      // 双引擎尾焰
      const flame = pal.glow.flame, core = pal.glow.flameCore;
      for (const side of [-1, 1]) {
        const noz = applyTPoint(rootT, side * 0.62, 0.02, -1.98);
        const tip = applyTPoint(rootT, side * 0.62, 0.02, -1.98 - (0.8 + sr * 1.15));
        const flick = 0.9 + 0.1 * Math.sin(t * 43 + side * 2.1);
        r.addGlow(noz[0], noz[1], noz[2], 0.62 + sr * 0.42, flame, 0.74);
        r.addGlow(noz[0], noz[1], noz[2] - 0.15, 0.3 + sr * 0.16, core, 0.85);
        r.addLine3D(noz, tip, flame, (0.2 + sr * 0.13) * flick, 0.5);
        r.addGlow(tip[0], tip[1], tip[2], 0.28 + sr * 0.2, flame, 0.34);
      }

      // 机炮炮口闪光
      for (let side = 0; side < 2; side++) {
        const fl = p.muzzle[side];
        if (fl <= 0) continue;
        const k = fl / 0.075;
        const x = side === 0 ? -1.06 : 1.06;
        const mp = applyTPoint(rootT, x, 0.24, 2.05);
        const fp = applyTPoint(rootT, x, 0.24, 2.05 + 2.4 * k);
        r.addGlow(mp[0], mp[1], mp[2], 0.52 * k + 0.15, core, 0.95);
        r.addGlow(mp[0], mp[1], mp[2], 1.0 * k, pal.colors.bulletGlow, 0.5 * k);
        r.addLine3D(mp, fp, core, 0.12, 0.65 * k);
      }
    }

    // 子弹
    for (const b of this.bullets) {
      if (b.z > SPAWN_Z + 24) continue;
      r.addGlow(b.x, b.y, b.z, 0.62, pal.colors.bulletGlow, 0.8);
      r.addLine3D([b.x, b.y, b.z - 2.0], [b.x, b.y, b.z + 1.7], pal.colors.bulletGlow, 0.3, 0.55);
      r.addLine3D([b.x, b.y, b.z - 0.9], [b.x, b.y, b.z + 1.6], pal.colors.bulletCore, 0.13, 0.95);
      r.addGlow(b.x, b.y, b.z + 1.5, 0.34, pal.colors.bulletCore, 0.85);
    }
  }
}
