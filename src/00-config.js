/* ==========================================================================
   逐光 · RIFT RUNNER — 核心数值、规则与主题配置（纯数据与纯函数）
   坐标系：+X 向右，+Y 向上，+Z 为前进方向（远离镜头）。镜头位于玩家后方 -Z。
   ========================================================================== */

const START_SCORE = 100;
const SCORE_MONSTER = 10;
const SCORE_ENERGY = 100;
const PENALTY_OBSTACLE = 20;

const THREAT_STEP = 120; // 每增加 120 分，动态威胁提升一级
const MAX_TIER = 8; // 威胁等级 1..9

const ROAD_HALF = 12.9;
const ROAD_EDGE = 13.8; // 含路缘石的外沿
const LANES = [-7.4, 0, 7.4];
const PLAYER_MIN_X = -10.6;
const PLAYER_MAX_X = 10.6;

const BASE_SPEED = 28;
const MIN_SPEED = 17;
const MAX_SPEED = 44;
const SPEED_ACCEL = 15; // 按住 ↑ 的加速度 (单位/秒²)
const SPEED_DECEL = 19; // 按住 ↓ 的减速度 (单位/秒²)
const LATERAL_SPEED = 14;
const LATERAL_RESPONSE = 11;
const KMH_PER_UNIT = 7.2;

const SPAWN_Z = 128;
const DESPAWN_Z = -16;
const BULLET_SPEED = 150;
const FIRE_COOLDOWN = 0.15;

const PLAYER_HALF_WIDTH = 0.62;
const MONSTER_HIT_DX = 1.45;
const OBSTACLE_HALF_WIDTH = 2.0;
const INVULN_TIME = 1.1;

const TILE_LEN = 16;
const TILE_COUNT = 22; // 22 × 16 = 352
const CHUNK_LEN = 44;
const CHUNK_COUNT = 8; // 8 × 44 = 352
const WORLD_SPAN = 352;

const DIFFICULTIES = {
  easy: {
    id: 'easy',
    name: '简单',
    latin: 'EASY',
    blurb: '零星恐龙，慢速逼近。适合第一次驶入裂谷。',
    spawnBase: 2.6,
    spawnMin: 1.35,
    waveBase: 1,
    maxAliveBase: 4,
    maxAliveStep: 1,
    monsterSpeed: 6.2,
    speedStep: 0.08,
    obstacleBase: 3.8,
    obstacleMin: 2.05,
    obstacleMaxActive: 2,
    doubleObstacleTier: 6,
    energyChance: 0.5,
    energyCooldown: 3.8,
    bars: { density: 1, speed: 1, hazard: 1 },
  },
  medium: {
    id: 'medium',
    name: '中等',
    latin: 'MEDIUM',
    blurb: '结伴奔袭，节奏紧凑。推荐给准备好的人。',
    spawnBase: 1.9,
    spawnMin: 0.85,
    waveBase: 2,
    maxAliveBase: 6,
    maxAliveStep: 1,
    monsterSpeed: 9.6,
    speedStep: 0.09,
    obstacleBase: 2.9,
    obstacleMin: 1.45,
    obstacleMaxActive: 3,
    doubleObstacleTier: 4,
    energyChance: 0.46,
    energyCooldown: 3.8,
    bars: { density: 2, speed: 2, hazard: 2 },
  },
  hard: {
    id: 'hard',
    name: '困难',
    latin: 'HARD',
    blurb: '龙群狂潮，极速逼近。每一秒都在试探极限。',
    spawnBase: 1.35,
    spawnMin: 0.55,
    waveBase: 3,
    maxAliveBase: 8,
    maxAliveStep: 1,
    monsterSpeed: 13.2,
    speedStep: 0.1,
    obstacleBase: 2.2,
    obstacleMin: 1.05,
    obstacleMaxActive: 4,
    doubleObstacleTier: 2,
    energyChance: 0.4,
    energyCooldown: 3.8,
    bars: { density: 3, speed: 3, hazard: 3 },
  },
};

const DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];

// 恐龙图鉴：两种陆行恐龙（迅猛龙、霸王龙）+ 一种飞行恐龙（翼龙）
const MONSTER_INFO = {
  raptor: { name: '迅猛龙', kind: 'walk', radius: 1.2, halfDepth: 1.2, speedOffset: 1.8, sway: 0 },
  ptera: { name: '翼龙', kind: 'fly', radius: 1.25, halfDepth: 1.05, speedOffset: 0.4, sway: 0.85 },
  rex: { name: '霸王龙', kind: 'walk', radius: 1.55, halfDepth: 1.35, speedOffset: -2.4, sway: 0 },
};

// ───────────────────────── 基础工具 ─────────────────────────

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function randRange(min, max, rng = Math.random) {
  return min + (max - min) * rng();
}

function pickOne(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)];
}

function pickWeighted(entries, rng = Math.random) {
  let total = 0;
  for (const [, w] of entries) total += w;
  let roll = rng() * total;
  for (const [value, w] of entries) {
    roll -= w;
    if (roll <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const _hexCache = new Map();
function hexToRgb(hex) {
  if (Array.isArray(hex)) return hex;
  let c = _hexCache.get(hex);
  if (!c) {
    const h = hex.replace('#', '');
    c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    _hexCache.set(hex, c);
  }
  return c;
}

function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rgbStr(c, mul = 1, add = 0) {
  const r = clamp(c[0] * mul + add, 0, 255) | 0;
  const g = clamp(c[1] * mul + add, 0, 255) | 0;
  const b = clamp(c[2] * mul + add, 0, 255) | 0;
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function rgbaStr(c, a) {
  return 'rgba(' + (clamp(c[0], 0, 255) | 0) + ',' + (clamp(c[1], 0, 255) | 0) + ',' + (clamp(c[2], 0, 255) | 0) + ',' + clamp(a, 0, 1).toFixed(3) + ')';
}

// ───────────────────────── 规则纯函数 ─────────────────────────

/** 根据当前分数计算威胁等级（0..MAX_TIER）及本级进度 */
function getThreat(score) {
  const safe = Math.max(0, score);
  const above = Math.max(0, safe - START_SCORE);
  const tier = Math.min(MAX_TIER, Math.floor(above / THREAT_STEP));
  const progress = tier >= MAX_TIER ? 1 : (above % THREAT_STEP) / THREAT_STEP;
  const toNext = tier >= MAX_TIER ? 0 : THREAT_STEP - (above % THREAT_STEP);
  return { tier, level: tier + 1, maxLevel: MAX_TIER + 1, progress, toNext };
}

/**
 * 根据难度与当前分数，动态计算恐龙/障碍物的生成参数。
 * 分数越高：每波恐龙越多、逼近越快、生成越密、同屏上限越高。
 */
function getSpawnParams(difficultyId, score) {
  const d = DIFFICULTIES[difficultyId] || DIFFICULTIES.medium;
  const threat = getThreat(score);
  const { tier } = threat;

  const waveMin = Math.min(6, d.waveBase + Math.floor(tier * 0.5));
  const waveMax = Math.min(6, waveMin + (tier >= 1 ? 1 : 0));
  const interval = Math.max(d.spawnMin, d.spawnBase * (1 - tier * 0.07));
  const speedMul = 1 + tier * d.speedStep;
  const monsterSpeedMin = d.monsterSpeed * 0.86 * speedMul;
  const monsterSpeedMax = d.monsterSpeed * 1.14 * speedMul;
  const maxAlive = d.maxAliveBase + tier * d.maxAliveStep;
  const obstacleInterval = Math.max(d.obstacleMin, d.obstacleBase * (1 - tier * 0.045));
  const doubleObstacle = tier >= d.doubleObstacleTier;

  return {
    ...threat,
    waveMin,
    waveMax,
    interval,
    speedMul,
    monsterSpeedMin,
    monsterSpeedMax,
    maxAlive,
    obstacleInterval,
    doubleObstacle,
    difficulty: d.id,
  };
}

/** 分数变化：加分，或撞上障碍物时扣分（最低为 0） */
function applyScoreDelta(score, delta) {
  return Math.max(0, score + delta);
}

/** 计算一次恐龙波的规模（在 waveMin..waveMax 间随机，并受同屏上限约束） */
function rollWaveSize(params, aliveCount, rng = Math.random) {
  const room = Math.max(0, params.maxAlive - aliveCount);
  if (room <= 0) return 0;
  const raw = params.waveMax > params.waveMin && rng() < 0.55 ? params.waveMax : params.waveMin;
  return Math.min(room, raw);
}

/** 恐龙类型权重随威胁等级变化：低威胁以迅猛龙与翼龙为主，高威胁出现更多霸王龙 */
function rollMonsterType(tier, rng = Math.random) {
  if (tier < 1) return pickWeighted([['raptor', 62], ['ptera', 38]], rng);
  if (tier < 3) return pickWeighted([['raptor', 48], ['ptera', 34], ['rex', 18]], rng);
  return pickWeighted([['raptor', 42], ['ptera', 33], ['rex', 25]], rng);
}

/** 玩家横向与速度的纯逻辑步进 */
function stepPlayerPhysics(state, input, dt) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const targetVx = dir * LATERAL_SPEED;
  const k = 1 - Math.exp(-LATERAL_RESPONSE * dt);
  state.vx += (targetVx - state.vx) * k;
  state.x += state.vx * dt;
  if (state.x < PLAYER_MIN_X) {
    state.x = PLAYER_MIN_X;
    state.vx = 0;
  } else if (state.x > PLAYER_MAX_X) {
    state.x = PLAYER_MAX_X;
    state.vx = 0;
  }

  let speed = state.speed;
  if (input.up && !input.down) speed += SPEED_ACCEL * dt;
  else if (input.down && !input.up) speed -= SPEED_DECEL * dt;
  state.speed = clamp(speed, MIN_SPEED, MAX_SPEED);
  return state;
}

function speedToKmh(speed) {
  return Math.round(speed * KMH_PER_UNIT);
}

function speedRatio(speed) {
  return clamp((speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0, 1);
}

// ───────────────────────── 昼夜主题 ─────────────────────────

const THEMES = {
  day: {
    label: '白昼',
    skyZenith: '#315f7f',
    skyHorizon: '#e9ba8e',
    skyGround: '#6d4a35',
    skyGlow: '#ffe8c6',
    bandColor: '#ec9f68',
    bandStrength: 0.14,
    sunDir: [0.05, 0.25, 0.95],
    sunColor: '#ffecc8',
    fog: '#d8b18d',
    fogNear: 52,
    fogFar: 274,
    hemiSky: '#a9c6de',
    hemiGround: '#7d5a41',
    hemiIntensity: 1.0,
    dirColor: '#ffd7a6',
    dirIntensity: 2.2,
    dirPos: [-26, 46, -26],
    ambientColor: '#c9956b',
    ambientIntensity: 0.2,
    exposure: 1.03,
    cliffDark: '#6b4636',
    cliffNear: '#89563f',
    cliffMid: '#9f6647',
    cliffPale: '#b98561',
    cliffFar: '#c99c7a',
    talus: '#a17a5e',
    ground: '#90684a',
    gravel: '#9b806a',
    scrub: '#6c6945',
    scrubDry: '#97855a',
    crystalA: '#3da69f',
    crystalB: '#cf7f5e',
    crystalEmissiveA: 0.1,
    crystalEmissiveB: 0.08,
    road: '#68615c',
    roadLine: '#e8ddca',
    curb: '#aca091',
    edgeGlow: '#e5a35f',
    edgeGlowIntensity: 0.8,
    post: '#4c4038',
    postGlow: '#ffb25f',
    postGlowIntensity: 1.2,
    particle: '#f2dfc4',
    particleOpacity: 0.2,
    particleSize: 0.26,
    lineColor: '#f4e8d6',
    starOpacity: 0,
    moonOpacity: 0,
    cloudColor: '#f3dbc5',
    cloudOpacity: 0.4,
    haloOpacity: 0.72,
    fogHaze: 0.0,
  },
  night: {
    label: '黑夜',
    skyZenith: '#050a1b',
    skyHorizon: '#1a2746',
    skyGround: '#070b18',
    skyGlow: '#b9d6f2',
    bandColor: '#b35e7c',
    bandStrength: 0.18,
    sunDir: [0.27, 0.26, 0.93],
    sunColor: '#d4e8ff',
    fog: '#131b36',
    fogNear: 46,
    fogFar: 252,
    hemiSky: '#6a7cc4',
    hemiGround: '#0d1122',
    hemiIntensity: 0.7,
    dirColor: '#9dc4ff',
    dirIntensity: 1.3,
    dirPos: [34, 54, -18],
    ambientColor: '#3c4a8c',
    ambientIntensity: 0.32,
    exposure: 1.0,
    cliffDark: '#1a1f3f',
    cliffNear: '#242a4f',
    cliffMid: '#2f3561',
    cliffPale: '#3a4070',
    cliffFar: '#484d7d',
    talus: '#2b3055',
    ground: '#191c38',
    gravel: '#232745',
    scrub: '#333a5c',
    scrubDry: '#444862',
    crystalA: '#44cfc8',
    crystalB: '#d47490',
    crystalEmissiveA: 1.8,
    crystalEmissiveB: 1.6,
    road: '#394056',
    roadLine: '#c1cddb',
    curb: '#5c6278',
    edgeGlow: '#b7c8d9',
    edgeGlowIntensity: 1.0,
    post: '#2d324b',
    postGlow: '#ffbe78',
    postGlowIntensity: 1.7,
    particle: '#c9d8f2',
    particleOpacity: 0.46,
    particleSize: 0.3,
    lineColor: '#e2eaf7',
    starOpacity: 1,
    moonOpacity: 1,
    cloudColor: '#394166',
    cloudOpacity: 0.2,
    haloOpacity: 0.0,
    fogHaze: 1.0,
  },
};
