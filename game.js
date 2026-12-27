/* ==========================================================================
   逐光 · RIFT RUNNER — 合并后的游戏脚本（经典脚本，无模块、无第三方依赖）
   纯原生 JavaScript + Canvas 2D 软件 3D 渲染 + Web Audio API 实时合成音频。
   本文件由 src/ 源码合并生成；修改源码后运行 node tools/build.mjs 重新生成。
   直接双击 index.html 即可离线运行，无需构建或联网。
   ========================================================================== */
(function () {
  'use strict';

  /* ───────────── 00-config.js ───────────── */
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

  /* ───────────── 10-audio.js ───────────── */
// 逐光 · RIFT RUNNER — 全程序化音频引擎（Web Audio API，无任何外部音频资源）
// 音乐：112 BPM 自适应合成器循环，随白昼/黑夜切换和声、音色与律动
// 环境：裂谷风声 + 随航速变化的引擎声
// 音效：射击、击中怪物、击中星核、撞击障碍物、游戏结束等均为独立合成音色

const midiToFreq = (n) => 440 * Math.pow(2, (n - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);

const MOODS = {
  day: {
    progression: [
      { root: 38, chord: [62, 65, 69, 74] }, // Dm
      { root: 34, chord: [58, 62, 65, 70] }, // Bb
      { root: 41, chord: [57, 60, 65, 69] }, // F
      { root: 36, chord: [60, 64, 67, 72] }, // C
    ],
    bass: [0, null, 0, 12, 0, null, 7, 12, 0, null, 0, 12, 0, 7, 12, 7],
    arp: [
      [0, 0], [1, 0], [2, 0], [3, 1],
      [2, 0], [1, 0], [2, 0], [3, 0],
      [0, 0], [1, 0], [2, 0], [3, 1],
      [2, 0], [3, 0], [2, 0], [1, 0],
    ],
    padCutoff: 1250,
    arpCutoff: 2500,
    lead: [[3, 0], null, null, null, [2, 0], null, null, [1, 0], null, null, null, null, [2, 0], null, null, null],
  },
  night: {
    progression: [
      { root: 38, chord: [62, 65, 69, 74] }, // Dm
      { root: 34, chord: [58, 62, 65, 70] }, // Bb
      { root: 31, chord: [55, 58, 62, 67] }, // Gm
      { root: 33, chord: [57, 61, 64, 69] }, // A
    ],
    bass: [0, null, null, 0, null, 0, 12, null, 0, null, 7, null, 0, 12, null, 7],
    arp: [
      [0, 0], null, [2, 0], null,
      [3, 1], null, [2, 0], null,
      [1, 0], null, [2, 0], null,
      [3, 0], null, [2, 1], null,
    ],
    padCutoff: 640,
    arpCutoff: 1750,
    lead: [[2, 0], null, null, null, null, null, null, null, [3, 0], null, null, null, null, null, null, null],
  },
};

function makeDistortionCurve(amount = 20) {
  const n = 1024;
  const curve = new Float32Array(n);
  const deg = Math.PI / 180;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.playing = false;
    this.paused = false;
    this.muted = false;
    this.mood = 'day';
    this.barMood = 'day';
    this.timer = null;
    this.step = 0;
    this.nextStepTime = 0;
    this.tempo = 112;
    this.stepDur = 60 / this.tempo / 4;
    this.musicVolume = 0.5;
    this.masterVolume = 0.84;
    this.engineLevel = 0;
    this.sfxLog = [];
  }

  _logSfx(name) {
    this.sfxLog.push(name);
    if (this.sfxLog.length > 64) this.sfxLog.shift();
  }

  /** 必须在用户手势中调用（点击 / 按键） */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      this.init();
    } catch (err) {
      console.warn('[audio] Web Audio 初始化失败，游戏将静音运行', err);
      this.ctx = null;
      return;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.started = true;
    this.startAmbience();
    this.startMusic();
  }

  init() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error('Web Audio API unavailable');
    const ctx = new Ctx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.masterVolume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.master.connect(comp);
    comp.connect(this.analyser);
    comp.connect(ctx.destination);
    this._levelBuf = new Float32Array(this.analyser.fftSize);

    // 分轨
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.95;
    this.sfxBus.connect(this.master);

    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0.62;
    this.ambBus.connect(this.master);

    // 噪声素材
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // 失真曲线
    this.curveSoft = makeDistortionCurve(22);
    this.curveHard = makeDistortionCurve(70);
    this.curveMid = makeDistortionCurve(40);

    // 混响（程序化脉冲响应）
    const conv = ctx.createConvolver();
    conv.buffer = this.makeImpulse(2.4, 2.6);
    this.reverbIn = ctx.createGain();
    this.reverbIn.gain.value = 1;
    const revOut = ctx.createGain();
    revOut.gain.value = 0.55;
    this.reverbIn.connect(conv);
    conv.connect(revOut);
    revOut.connect(this.master);

    // 附点八分延迟
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = this.stepDur * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    const dFilter = ctx.createBiquadFilter();
    dFilter.type = 'lowpass';
    dFilter.frequency.value = 2300;
    this.delayIn = ctx.createGain();
    this.delayIn.gain.value = 1;
    this.delayIn.connect(delay);
    delay.connect(dFilter);
    dFilter.connect(fb);
    fb.connect(delay);
    const dOut = ctx.createGain();
    dOut.gain.value = 0.42;
    dFilter.connect(dOut);
    dOut.connect(this.master);
    const dToRev = ctx.createGain();
    dToRev.gain.value = 0.12;
    dFilter.connect(dToRev);
    dToRev.connect(this.reverbIn);
  }

  makeImpulse(seconds = 2.4, decay = 2.6) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      }
    }
    return buf;
  }

  ready() {
    return !!this.ctx;
  }

  now() {
    return this.ctx.currentTime + 0.002;
  }

  // ───────────────────────── 环境声与引擎声 ─────────────────────────

  startAmbience() {
    const ctx = this.ctx;
    // 裂谷风声：带通噪声 + 缓慢 LFO
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuf;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 430;
    windFilter.Q.value = 0.65;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.055;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ambBus);
    wind.start();

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 150;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.17;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 0.018;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(windGain.gain);
    lfo.start();
    lfo2.start();

    // 低频沙尘底噪
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.noiseBuf;
    rumble.loop = true;
    rumble.playbackRate.value = 0.5;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 160;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.06;
    rumble.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.ambBus);
    rumble.start();

    // 悬浮引擎：双锯齿波 + 气流噪声
    const engGain = ctx.createGain();
    engGain.gain.value = 0.0001;
    engGain.connect(this.sfxBus);
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;
    engFilter.Q.value = 2.2;
    engFilter.connect(engGain);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 58;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 87;
    osc2.detune.value = 9;
    const g1 = ctx.createGain();
    g1.gain.value = 0.5;
    const g2 = ctx.createGain();
    g2.gain.value = 0.2;
    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(engFilter);
    g2.connect(engFilter);
    osc1.start();
    osc2.start();

    const jet = ctx.createBufferSource();
    jet.buffer = this.noiseBuf;
    jet.loop = true;
    const jetFilter = ctx.createBiquadFilter();
    jetFilter.type = 'bandpass';
    jetFilter.frequency.value = 900;
    jetFilter.Q.value = 0.9;
    const jetGain = ctx.createGain();
    jetGain.gain.value = 0.0001;
    jet.connect(jetFilter);
    jetFilter.connect(jetGain);
    jetGain.connect(this.sfxBus);
    jet.start();

    this.engine = { osc1, osc2, filter: engFilter, gain: engGain, jetFilter, jetGain };
  }

  /** 每帧可调用；level 为 0..1 的航速归一化值 */
  setEngine(level, active) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const target = active && !this.paused ? 0.045 + level * 0.07 : 0.0001;
    const freq = 52 + level * 66;
    this.engine.osc1.frequency.setTargetAtTime(freq, t, 0.08);
    this.engine.osc2.frequency.setTargetAtTime(freq * 1.5, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(280 + level * 560, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(target, t, 0.08);
    this.engine.jetFilter.frequency.setTargetAtTime(760 + level * 1000, t, 0.1);
    this.engine.jetGain.gain.setTargetAtTime(active && !this.paused ? 0.012 + level * 0.035 : 0.0001, t, 0.08);
  }

  // ───────────────────────── 背景音乐调度 ─────────────────────────

  startMusic() {
    if (this.timer) return;
    this.nextStepTime = this.ctx.currentTime + 0.15;
    this.step = 0;
    this.timer = setInterval(() => this.tick(), 25);
  }

  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const horizon = this.ctx.currentTime + 0.16;
    let guard = 0;
    while (this.nextStepTime < horizon && guard++ < 8) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.step = (this.step + 1) % 64;
      this.nextStepTime += this.stepDur;
    }
    // 若标签页被挂起后恢复，避免时间堆积
    if (this.nextStepTime < this.ctx.currentTime - 0.5) {
      this.nextStepTime = this.ctx.currentTime + 0.1;
    }
  }

  scheduleStep(step, t) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    if (s === 0) this.barMood = this.mood;
    const mood = MOODS[this.barMood] || MOODS.day;
    const isNight = this.barMood === 'night';
    const chordInfo = mood.progression[bar];
    const sd = this.stepDur;

    // —— 鼓组 ——
    const kickSteps = [0, 4, 8, 12];
    if (isNight ? bar === 3 && s === 14 : (bar % 2 === 1 && s === 14)) kickSteps.push(14);
    if (!isNight && bar === 2 && s === 10) kickSteps.push(10);
    if (kickSteps.includes(s)) this._musicKick(t, s === 0 ? 1 : 0.88);

    if (s === 4 || s === 12) this._musicSnare(t, s === 12 ? 1 : 0.9);
    if ((bar === 1 || bar === 3) && s === 15) this._musicSnare(t + sd * 0.5, 0.28);

    if (isNight) {
      if (s === 2 || s === 6 || s === 10 || s === 14) this._musicHat(t, s === 14 ? 0.2 : 0.12, true);
    } else {
      if (s % 2 === 0) this._musicHat(t, s % 4 === 2 ? 0.15 : 0.09, false);
      else this._musicHat(t, 0.045, false);
      if (s === 14) this._musicHat(t, 0.12, true);
    }

    // —— 贝斯 ——
    const bassOff = mood.bass[s];
    if (bassOff !== null && bassOff !== undefined) {
      const note = chordInfo.root + bassOff;
      this._musicBass(t, midiToFreq(note), sd * 0.92, s % 4 === 0 ? 1 : 0.82, isNight);
    }

    // —— 和声垫 ——
    if (s === 0) this._musicPad(t, chordInfo.chord, sd * 16, mood.padCutoff, isNight);

    // —— 琶音 ——
    const arp = mood.arp[s];
    if (arp) {
      const [idx, oct] = arp;
      const note = chordInfo.chord[idx] + 12 * oct;
      this._musicPluck(t, midiToFreq(note), mood.arpCutoff, sd * (isNight ? 1.6 : 1.1), isNight);
    }

    // —— 主旋律（稀疏）——
    const lead = mood.lead[s];
    if (lead) {
      const [idx, oct] = lead;
      const note = chordInfo.chord[idx] + 12 * oct;
      this._musicLead(t, midiToFreq(note), sd * (isNight ? 7 : 3.4), isNight);
    }
  }

  _musicKick(t, vel = 1) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.85 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + 0.3);
    this._noise({ t, dur: 0.018, gain: 0.12 * vel, type: 'highpass', f0: 1800, Q: 0.7, dest: this.musicBus });
  }

  _musicSnare(t, vel = 1) {
    const ctx = this.ctx;
    this._noise({ t, dur: 0.17, gain: 0.22 * vel, type: 'bandpass', f0: 1950, f1: 1300, Q: 0.7, attack: 0.002, dest: this.musicBus });
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(135, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + 0.13);
    this._sendReverb(g, 0.08);
  }

  _musicHat(t, vel, open) {
    this._noise({
      t,
      dur: open ? 0.2 : 0.04,
      gain: vel,
      type: 'highpass',
      f0: open ? 6200 : 7600,
      f1: open ? 5600 : 8500,
      Q: 0.8,
      attack: 0.001,
      dest: this.musicBus,
    });
  }

  _musicBass(t, freq, dur, vel, isNight) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(freq * 0.5, t);
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = isNight ? 5 : 3.5;
    filter.frequency.setValueAtTime(isNight ? 900 : 1300, t);
    filter.frequency.exponentialRampToValueAtTime(isNight ? 180 : 260, t + dur * 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.23 * vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.04);
    osc2.stop(t + dur + 0.04);
  }

  _musicPad(t, chord, dur, cutoff, isNight) {
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff * 0.85, t);
    filter.frequency.linearRampToValueAtTime(cutoff * 1.18, t + dur * 0.5);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.8, t + dur);
    filter.Q.value = 0.8;

    // 侧链压缩感：每个重拍短暂压低
    const duck = ctx.createGain();
    const base = isNight ? 0.052 : 0.046;
    duck.gain.setValueAtTime(0.0001, t);
    duck.gain.linearRampToValueAtTime(base, t + 0.22);
    for (let beat = 1; beat < 4; beat++) {
      const bt = t + beat * this.stepDur * 4;
      duck.gain.setValueAtTime(base, bt - 0.02);
      duck.gain.linearRampToValueAtTime(base * 0.42, bt + 0.03);
      duck.gain.linearRampToValueAtTime(base * 1.06, bt + 0.2);
    }
    duck.gain.setValueAtTime(base * 1.02, t + dur - 0.5);
    duck.gain.linearRampToValueAtTime(0.0001, t + dur + 0.25);

    filter.connect(duck);
    duck.connect(bus);
    bus.connect(this.musicBus);
    this._sendReverb(bus, 0.35);

    const voices = isNight ? [chord[0], chord[1], chord[2], chord[3]] : [chord[0], chord[2], chord[3]];
    voices.forEach((note, i) => {
      const f = midiToFreq(note);
      for (const det of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.detune.value = det + (isNight ? -4 : 0);
        const vg = ctx.createGain();
        vg.gain.value = i === 0 ? 0.75 : 0.42;
        osc.connect(vg);
        vg.connect(filter);
        osc.start(t);
        osc.stop(t + dur + 0.35);
      }
    });
  }

  _musicPluck(t, freq, cutoff, dur, isNight) {
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.musicBus);
    this._sendDelay(bus, 0.26);
    this._sendReverb(bus, 0.16);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, cutoff * 0.32), t + dur);
    filter.Q.value = isNight ? 3 : 1.6;
    filter.connect(bus);

    const mk = (type, mult, level) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * mult, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    };
    mk('triangle', 1, 0.085);
    mk('sawtooth', 1.003, 0.03);
  }

  _musicLead(t, freq, dur, isNight) {
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.musicBus);
    this._sendDelay(bus, 0.32);
    this._sendReverb(bus, 0.3);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isNight ? 1300 : 1900, t);
    filter.Q.value = 1.2;
    filter.connect(bus);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.002, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(filter);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
  }

  // ───────────────────────── 合成基础件 ─────────────────────────

  _sendReverb(node, amount) {
    if (!this.reverbIn || amount <= 0) return;
    const g = this.ctx.createGain();
    g.gain.value = amount;
    node.connect(g);
    g.connect(this.reverbIn);
  }

  _sendDelay(node, amount) {
    if (!this.delayIn || amount <= 0) return;
    const g = this.ctx.createGain();
    g.gain.value = amount;
    node.connect(g);
    g.connect(this.delayIn);
  }

  _tone(opts) {
    if (!this.ctx) return null;
    const ctx = this.ctx;
    const {
      type = 'sine',
      f0 = 440,
      f1 = f0,
      t = ctx.currentTime,
      dur = 0.2,
      gain = 0.2,
      attack = 0.005,
      dest = this.sfxBus,
      detune = 0,
      pan = 0,
      linearFreq = false,
    } = opts;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t);
    if (f1 !== f0) {
      if (linearFreq) osc.frequency.linearRampToValueAtTime(Math.max(1, f1), t + dur);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    }
    if (detune) osc.detune.value = detune;
    const g = ctx.createGain();
    const atk = Math.min(attack, dur * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    let out = g;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t);
      g.connect(p);
      out = p;
    }
    out.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.04);
    return { osc, gain: g, out };
  }

  _noise(opts) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const {
      t = ctx.currentTime,
      dur = 0.2,
      gain = 0.2,
      type = 'bandpass',
      f0 = 1000,
      f1 = f0,
      Q = 0.8,
      attack = 0.004,
      dest = this.sfxBus,
      rate = 1,
      shape = null,
      linearFreq = false,
    } = opts;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) {
      if (linearFreq) filter.frequency.linearRampToValueAtTime(Math.max(20, f1), t + dur);
      else filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    }
    filter.Q.value = Q;
    const g = ctx.createGain();
    const atk = Math.min(attack, dur * 0.85);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    if (shape) {
      const ws = ctx.createWaveShaper();
      ws.curve = shape;
      filter.connect(ws);
      ws.connect(g);
    } else {
      filter.connect(g);
    }
    g.connect(dest);
    src.start(t, Math.random() * 1.2);
    src.stop(t + dur + 0.05);
  }

  // ───────────────────────── 游戏音效 ─────────────────────────

  playClick() {
    if (!this.ready()) return;
    this._logSfx('click');
    const t = this.now();
    this._tone({ t, type: 'sine', f0: 920, f1: 640, dur: 0.055, gain: 0.055, attack: 0.002 });
  }

  playSelect() {
    if (!this.ready()) return;
    this._logSfx('select');
    const t = this.now();
    this._tone({ t, type: 'triangle', f0: 520, f1: 700, dur: 0.08, gain: 0.06, attack: 0.003 });
  }

  /** 发射脉冲激光 */
  playFire() {
    if (!this.ready()) return;
    this._logSfx('fire');
    const t = this.now();
    const det = rand(0.93, 1.07);
    const bus = this.ctx.createGain();
    bus.gain.value = 1;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1350;
    bp.Q.value = 0.6;
    bus.connect(bp);
    bp.connect(this.sfxBus);
    this._tone({ t, type: 'sawtooth', f0: 780 * det, f1: 170 * det, dur: 0.115, gain: 0.15, attack: 0.002, dest: bus });
    this._tone({ t, type: 'square', f0: 1450 * det, f1: 320 * det, dur: 0.07, gain: 0.055, attack: 0.001, dest: bus });
    this._noise({ t, dur: 0.045, gain: 0.07, type: 'highpass', f0: 2800, f1: 5400, Q: 0.8 });
  }

  /** 击中恐龙：血肉脆响 + 低频冲击 + 恐龙尖啸 */
  playHitMonster() {
    if (!this.ready()) return;
    this._logSfx('hitMonster');
    const ctx = this.ctx;
    const t = this.now();
    const p = rand(0.9, 1.1);

    // 低频重击
    this._tone({ t, type: 'sine', f0: 175 * p, f1: 44, dur: 0.24, gain: 0.62, attack: 0.003 });
    // 粘稠的撕裂脆响（带通扫频 + 软失真）
    this._noise({ t, dur: 0.27, gain: 0.5, type: 'bandpass', f0: 2700 * p, f1: 320, Q: 1.15, attack: 0.002, shape: this.curveSoft });
    // 湿润的拍击层
    this._noise({ t, dur: 0.2, gain: 0.4, type: 'lowpass', f0: 1100, f1: 150, Q: 0.8, attack: 0.002 });
    // 高频碎裂飞溅
    this._noise({ t: t + 0.015, dur: 0.09, gain: 0.17, type: 'highpass', f0: 3200, f1: 5600, Q: 0.8 });

    // 怪物尖啸（带颤音的锯齿波下坠）
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980 * p, t);
    osc.frequency.exponentialRampToValueAtTime(190 * p, t + 0.2);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(42, t);
    lfo.frequency.linearRampToValueAtTime(18, t + 0.2);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(70, t);
    lfoGain.gain.linearRampToValueAtTime(18, t + 0.2);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1500, t);
    bp.frequency.exponentialRampToValueAtTime(520, t + 0.2);
    bp.Q.value = 1.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    this._sendReverb(g, 0.1);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.24);
    lfo.stop(t + 0.24);
  }

  /** 击中能量包：明亮的上行水晶钟琴 + 温暖的低频托底 + 闪烁尾音 */
  playHitEnergy() {
    if (!this.ready()) return;
    this._logSfx('hitEnergy');
    const ctx = this.ctx;
    const t = this.now();
    const bellBus = ctx.createGain();
    bellBus.gain.value = 1;
    bellBus.connect(this.sfxBus);
    this._sendDelay(bellBus, 0.24);
    this._sendReverb(bellBus, 0.3);

    const notes = [1046.5, 1318.5, 1568.0, 2093.0, 2637.0, 3136.0];
    notes.forEach((f, i) => {
      const tt = t + i * 0.042;
      const g = 0.2 - i * 0.018;
      this._tone({ t: tt, type: 'sine', f0: f, dur: 0.55 + i * 0.07, gain: g, attack: 0.004, dest: bellBus });
      this._tone({ t: tt, type: 'triangle', f0: f * 2.0, dur: 0.22, gain: g * 0.28, attack: 0.003, dest: bellBus });
      this._tone({ t: tt, type: 'sine', f0: f * 1.5, dur: 0.4, gain: g * 0.16, attack: 0.006, dest: bellBus });
    });

    // 温暖的上行托底
    this._tone({ t, type: 'sine', f0: 130.8, f1: 261.6, dur: 0.42, gain: 0.3, attack: 0.04 });
    this._tone({ t: t + 0.03, type: 'triangle', f0: 392.0, f1: 523.25, dur: 0.6, gain: 0.09, attack: 0.02 });

    // 向上飘散的能量闪烁
    this._noise({ t, dur: 0.55, gain: 0.11, type: 'bandpass', f0: 1500, f1: 7800, Q: 2.4, attack: 0.14, dest: bellBus });
    this._noise({ t: t + 0.1, dur: 0.3, gain: 0.05, type: 'highpass', f0: 6000, f1: 9000, Q: 1.0, attack: 0.05 });
  }

  /** 撞击障碍物：低频轰鸣 + 岩石/金属重击 + 金属余响 + 碎屑滚落 */
  playHitObstacle() {
    if (!this.ready()) return;
    this._logSfx('hitObstacle');
    const ctx = this.ctx;
    const t = this.now();

    // 极低频撞击
    this._tone({ t, type: 'sine', f0: 112, f1: 30, dur: 0.55, gain: 0.85, attack: 0.003 });
    this._tone({ t: t + 0.015, type: 'triangle', f0: 74, f1: 38, dur: 0.36, gain: 0.34, attack: 0.004 });

    // 重物碎裂（强失真低通噪声）
    this._noise({ t, dur: 0.52, gain: 0.6, type: 'lowpass', f0: 1700, f1: 110, Q: 0.8, attack: 0.003, shape: this.curveHard });
    // 中频岩石崩裂
    this._noise({ t: t + 0.008, dur: 0.3, gain: 0.36, type: 'bandpass', f0: 950, f1: 220, Q: 0.7 });
    // 低沉的余震
    this._noise({ t: t + 0.06, dur: 0.5, gain: 0.2, type: 'lowpass', f0: 260, f1: 65, Q: 0.9, attack: 0.05 });

    // 金属护栏的铿锵余响
    const clangBus = ctx.createGain();
    clangBus.gain.value = 1;
    const clangLp = ctx.createBiquadFilter();
    clangLp.type = 'lowpass';
    clangLp.frequency.value = 3400;
    clangBus.connect(clangLp);
    clangLp.connect(this.sfxBus);
    this._sendReverb(clangBus, 0.16);
    const partials = [
      [307, 0.24, 0.2],
      [463, 0.18, 0.26],
      [731, 0.13, 0.22],
      [1129, 0.08, 0.16],
      [1711, 0.045, 0.12],
    ];
    partials.forEach(([f, g, d], i) => {
      const f0 = f * rand(0.97, 1.04);
      this._tone({ t: t + i * 0.004, type: i % 2 ? 'triangle' : 'square', f0, f1: f0 * 0.93, dur: d, gain: g, attack: 0.002, dest: clangBus });
    });

    // 碎石滚落
    for (let i = 0; i < 6; i++) {
      const tt = t + 0.08 + Math.random() * 0.3;
      this._noise({
        t: tt,
        dur: 0.035,
        gain: 0.15 * Math.pow(0.82, i),
        type: 'bandpass',
        f0: rand(900, 2600),
        Q: 2.2,
        attack: 0.001,
        pan: rand(-0.4, 0.4),
      });
    }
  }

  /** 游戏结束：巨大爆炸 + 能量骤降 */
  playGameOver() {
    if (!this.ready()) return;
    this._logSfx('gameOver');
    const t = this.now();
    this._noise({ t, dur: 1.25, gain: 0.72, type: 'lowpass', f0: 2600, f1: 65, Q: 0.8, attack: 0.004, shape: this.curveHard });
    this._tone({ t, type: 'sine', f0: 150, f1: 26, dur: 1.15, gain: 0.9, attack: 0.004 });
    this._noise({ t: t + 0.04, dur: 0.4, gain: 0.34, type: 'bandpass', f0: 1700, f1: 300, Q: 0.8 });
    const bus = this.ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.sfxBus);
    this._sendReverb(bus, 0.25);
    this._tone({ t: t + 0.08, type: 'sawtooth', f0: 466, f1: 52, dur: 1.2, gain: 0.2, attack: 0.01, dest: bus });
    this._tone({ t: t + 0.08, type: 'triangle', f0: 311, f1: 40, dur: 1.25, gain: 0.16, attack: 0.02, dest: bus });
    this._tone({ t: t + 1.0, type: 'sine', f0: 196, f1: 98, dur: 0.6, gain: 0.1, attack: 0.06, dest: bus });
  }

  /** 出发 */
  playStart() {
    if (!this.ready()) return;
    this._logSfx('start');
    const t = this.now();
    this._noise({ t, dur: 0.65, gain: 0.17, type: 'bandpass', f0: 240, f1: 2600, Q: 1.1, attack: 0.28 });
    this._tone({ t: t + 0.03, type: 'sine', f0: 73.4, f1: 146.8, dur: 0.55, gain: 0.3, attack: 0.08 });
    const bus = this.ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.sfxBus);
    this._sendDelay(bus, 0.22);
    this._sendReverb(bus, 0.25);
    [62, 69, 74, 81].forEach((n, i) => {
      this._tone({ t: t + 0.2 + i * 0.065, type: 'triangle', f0: midiToFreq(n), dur: 0.42, gain: 0.075, attack: 0.008, dest: bus });
    });
  }

  /** 擦身而过 */
  playNearMiss() {
    if (!this.ready()) return;
    this._logSfx('nearMiss');
    const t = this.now();
    this._noise({ t, dur: 0.26, gain: 0.1, type: 'bandpass', f0: 480, f1: 1900, Q: 1.4, attack: 0.09 });
  }

  // ───────────────────────── 状态控制 ─────────────────────────

  setMood(mood) {
    this.mood = mood === 'night' ? 'night' : 'day';
  }

  setPlaying(playing) {
    this.playing = playing;
    if (!this.ctx) return;
    const target = this.paused ? 0.12 : this.musicVolume;
    this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
  }

  setPaused(paused) {
    this.paused = paused;
    if (!this.ctx) return;
    const target = paused ? 0.12 : this.playing ? this.musicVolume : this.musicVolume * 0.92;
    this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    if (paused && this.engine) {
      this.engine.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      this.engine.jetGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** 供自动化测试检查是否真的有音频输出 */
  getLevel() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this._levelBuf);
    let sum = 0;
    for (let i = 0; i < this._levelBuf.length; i++) sum += this._levelBuf[i] * this._levelBuf[i];
    return Math.sqrt(sum / this._levelBuf.length);
  }

  getDebugState() {
    return {
      started: this.started,
      state: this.ctx ? this.ctx.state : 'none',
      mood: this.mood,
      barMood: this.barMood,
      step: this.step,
      muted: this.muted,
      paused: this.paused,
      playing: this.playing,
      level: this.getLevel(),
    };
  }
}

  /* ───────────── 20-render.js ───────────── */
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

  /* ───────────── 30-models.js ───────────── */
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

  /* ───────────── 40-world.js ───────────── */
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

let _canyonPhases = null;

/** 两侧峡谷岩壁的周期性调制相位（周期 352，与区块循环跨度一致，使相邻区块的岩壁在接缝处完全连续） */
function getCanyonPhases() {
  if (_canyonPhases) return _canyonPhases;
  const out = {};
  for (const side of [-1, 1]) {
    const r = mulberry32(4817 + (side > 0 ? 911 : 0));
    const p = {};
    for (let i = 0; i < 28; i++) p[i] = r() * TAU;
    // 两段“高墙”区段（圆滑凸起，峰值加高约 8–16）让部分岩壁明显高出周围
    p.m1 = 74 + side * 53 + r() * 26;
    p.m2 = 236 + side * 61 + r() * 24;
    p.mw1 = 10.5 + r() * 4.5;
    p.mw2 = 9 + r() * 4;
    p.mh1 = 10 + r() * 6;
    p.mh2 = 8 + r() * 5.5;
    out[side] = p;
  }
  _canyonPhases = out;
  return out;
}

/** 周期为 352 的圆滑凸起，用于在指定里程处抬升崖顶 */
function wrapBump(g, center, width) {
  let d = (g - center) % 352;
  if (d > 176) d -= 352;
  if (d < -176) d += 352;
  return Math.exp(-(d * d) / (width * width));
}

/**
 * 连续峡谷岩壁：沿道路方向无缝延展的阶地崖壁带（近景约每 2.6 单位一列截面，远景约每 6.3 单位一列）。
 * 每列截面自路边向外依次为：坡积裙 → 三层陡直崖壁（上下两段微收分、夹薄标志层）→ 两级浅色水平岩棚 → 崖顶盖岩与平顶台地。
 * 崖高、崖脚位置、坡积裙宽度与各层比例都随全局里程 g 以 44 / 88 / 176 / 352 周期平滑起伏；
 * 相邻区块在接缝处使用同一个 g，因此两侧岩壁首尾严格连续、没有拼接缝，也不存在彼此分离的“孤峰”。
 */
function addCanyonWall(b, side, idx, cols) {
  const P = getCanyonPhases()[side];
  const C = side > 0
    ? { lowA: 'cliffNear', lowB: 'cliffDark', midA: 'cliffMid', midB: 'cliffNear', hiA: 'cliffMid', hiB: 'cliffPale' }
    : { lowA: 'cliffMid', lowB: 'cliffNear', midA: 'cliffMid', midB: 'cliffDark', hiA: 'cliffNear', hiB: 'cliffPale' };
  const NP = 12;
  const zs = [];
  const prof = [];
  for (let j = 0; j < cols; j++) {
    const z = -22 + (j * 44) / (cols - 1);
    const g = idx * 44 + z;
    const w = (k, n) => Math.sin((TAU * k * g) / 352 + P[n]);
    // 崖顶高度：基准约 27，沿路在 15–40 之间起伏，并在两处高墙区段升至约 45–55
    const H = 28.4 + 4.8 * w(4, 0) + 2.8 * w(8, 1) + 1.6 * w(12, 2) + 2.0 * w(2, 3) + 1.0 * w(16, 4) + 0.45 * w(24, 20)
      + P.mh1 * wrapBump(g, P.m1, P.mw1) + P.mh2 * wrapBump(g, P.m2, P.mw2);
    // 崖脚位置（坡积裙顶、崖壁底）与坡积裙宽度：最内侧顶点始终在 x ≥ 15.2，不进入路缘（13.8）
    const Fx = 23.5 + 1.5 * w(4, 5) + 0.7 * w(8, 6) + 0.3 * w(12, 7) + 0.2 * w(24, 8) + 0.12 * w(16, 9);
    const Wt = 4.3 + 0.8 * w(4, 10) + 0.4 * w(8, 11) + 0.14 * w(24, 12);
    const yT = 0.19 * H + 0.5;                 // 坡积裙顶高度
    const Hc = H - 0.7 - yT;                   // 三层崖壁总高
    const a1 = 0.33 + 0.05 * w(8, 13);
    const a2 = 0.30 + 0.05 * w(4, 14);
    const h1 = Hc * a1, h2 = Hc * a2, h3 = Hc * (1 - a1 - a2);
    const b1 = 0.95 + 0.28 * w(4, 15);
    const b2 = 0.85 + 0.28 * w(8, 16);
    const b3 = 0.9 + 0.3 * w(4, 17);
    const l1 = 0.78 + 0.32 * w(8, 18);
    const l2 = 0.66 + 0.28 * w(4, 19);
    const x0 = Fx - Wt;
    const x2 = Fx, y2 = yT;
    const x3 = x2 + b1 * 0.55, y3 = y2 + h1 * 0.57;
    const x4 = x2 + b1, y4 = y2 + h1;
    const x5 = x4 + l1, y5 = y4 + 0.3;
    const x6 = x5 + b2 * 0.55, y6 = y5 + h2 * 0.57;
    const x7 = x5 + b2, y7 = y5 + h2;
    const x8 = x7 + l2, y8 = y7 + 0.3;
    const x9 = x8 + b3 * 0.55, y9 = y8 + h3 * 0.58;
    const x10 = x8 + b3, y10 = y8 + h3;
    const x12 = x10 + 0.55, y12 = y10 + 0.5;
    const x13 = x12 + 3.4, y13 = y12 + 0.3;
    zs.push(z);
    prof.push([
      [x0, -1.0], [x2, y2], [x3, y3], [x4, y4], [x5, y5],
      [x6, y6], [x7, y7], [x8, y8], [x9, y9], [x10, y10], [x12, y12], [x13, y13],
    ]);
  }
  // 逐带配色（相邻列一致，沿整条峡谷形成连续的水平地层）
  const bandC = ['talus', C.lowA, C.lowB, 'cliffPale', C.midA, C.midB, 'cliffPale', C.hiA, C.hiB, 'cliffPale', 'cliffFar'];
  const verts = [];
  for (let j = 0; j < cols; j++) for (let i = 0; i < NP; i++) verts.push(side * prof[j][i][0], prof[j][i][1], zs[j]);
  const faces = [];
  for (let j = 0; j < cols - 1; j++) {
    const zm = (zs[j] + zs[j + 1]) * 0.5;
    for (let i = 0; i < NP - 1; i++) {
      const a = j * NP + i, bq = (j + 1) * NP + i, c = (j + 1) * NP + i + 1, d = j * NP + i + 1;
      const xMax = Math.max(prof[j][i][0], prof[j + 1][i][0], prof[j][i + 1][0], prof[j + 1][i + 1][0]);
      const f = { v: [a, bq, c, d], c: bandC[i] };
      orientFaceToward(verts, f, side * (xMax + 2.4), (prof[j][i][1] + prof[j + 1][i][1] + prof[j][i + 1][1] + prof[j + 1][i + 1][1]) * 0.25 - 0.9, zm);
      faces.push(f);
    }
  }
  b.add({ verts, faces });
}

/**
 * 巨型石塔（擎天巨峰）：在连续峡谷岩壁之后竖起的阶地放样石塔，陡直崖壁 + 水平岩棚 + 外挑盖岩，
 * 用于营造“有些山特别高、直入云霄”的远景层次；style 通常为 'spire'（细高石塔）。
 */
function addMountain(b, x, z, R, H, rng, style, segs, far, zs = 1) {
  rng(); // 保留一次随机消耗以保持与旧版布局一致
  const wallA = rng() < 0.55 ? 'cliffMid' : 'cliffNear';
  const wallB = wallA === 'cliffMid' ? 'cliffNear' : 'cliffMid';
  const accent = rng() < 0.65 ? 'cliffDark' : wallB;
  const pale = rng() < 0.7 ? 'cliffPale' : 'cliffFar';
  const top = rng() < 0.55 ? 'cliffPale' : 'cliffFar';

  const isSpire = style === 'spire';
  const isMesa = style === 'mesa';
  const nTiers = isMesa ? (rng() < 0.55 ? 2 : 3) : (isSpire ? 3 + (rng() < 0.45 ? 1 : 0) : 3);
  const topR = isMesa ? 0.62 + rng() * 0.12 : (isSpire ? 0.22 + rng() * 0.09 : 0.42 + rng() * 0.1);
  const talusT = isSpire ? 0.085 + rng() * 0.035 : 0.14 + rng() * 0.05;
  const minDt = 0.32 / H;

  // 轮廓分段：[高度比例, 段末半径比例, 该段颜色]；半径以崖脚 1.0R 为基准
  const bands = [];
  const add = (dt, r1, c) => bands.push([Math.max(dt, minDt), r1, c]);
  let r = 1.46;

  // 1) 坡积裙：两段放缓的碎石坡，自 1.46R 收到崖脚 1.0R
  add(talusT * 0.48, 1.27, 'talus');
  add(talusT * 0.52, 1.0, 'talus');
  const talusDt = bands.reduce((a, bd) => a + bd[0], 0);
  r = 1.0;

  // 2) 崖壁与岩棚：每层先是一段近垂直崖壁（上下两段微收分），再向内收出一道水平岩棚
  const ledgeStep = isSpire ? 0.055 + rng() * 0.025 : 0.07 + rng() * 0.035;
  const nLedges = nTiers - 1;
  const wallDropTotal = Math.max(0.12, 1 - topR - nLedges * ledgeStep - 0.04);
  const ledgeT = 0.42 / H;
  const capT = (isMesa ? 0.8 : 0.6) / H;
  // 崖壁高度自下而上递减：底层最厚实，顶层略矮
  const hw = [];
  let hwSum = 0;
  for (let i = 0; i < nTiers; i++) { const w = Math.pow(0.8, i); hw.push(w); hwSum += w; }
  const wallZoneT = 1 - talusDt - (nLedges + 2) * ledgeT - capT - (isSpire ? 0.3 / H : 0);
  for (let i = 0; i < nTiers; i++) {
    const wallDrop = wallDropTotal / nTiers;
    const h = wallZoneT * hw[i] / hwSum;
    // 石塔顶层在崖壁前外挑出盖岩，形成背光的盖岩底面
    if (isSpire && i === nTiers - 1) {
      r += 0.05 + rng() * 0.045;
      add(0.3 / H, r, accent);
    }
    const upperC = (i === 0 || i === nTiers - 1) ? wallA : accent;
    const lowerC = i % 2 === 0 ? wallB : wallA;
    const rEnd = r - wallDrop;
    add(h * 0.56, r - wallDrop * 0.52, upperC);
    add(h * 0.44, rEnd, lowerC);
    r = rEnd;
    if (i < nLedges) {
      r -= ledgeStep;
      add(ledgeT, r, pale);
    }
  }
  // 3) 顶部岩棚、倒角与平顶
  r = Math.max(0.12, r - 0.035);
  add(ledgeT, r, pale);
  add(capT, r * 0.86, pale);

  const totalT = bands.reduce((a, bd) => a + bd[0], 0);
  const ph0 = rng() * TAU, ph1 = rng() * TAU, ph2 = rng() * TAU;
  const leanX = (rng() - 0.5) * R * 0.1, leanZ = (rng() - 0.5) * R * 0.08;
  const rings = [];
  let tt = 0, rr = 1.46;
  for (let k = 0; k < bands.length; k++) {
    const bd = bands[k];
    const f = tt / totalT;
    rings.push({ y: f * H, rx: R * rr, rz: R * rr * zs, ox: leanX * f, oz: leanZ * f, c: bd[2] });
    tt += bd[0];
    rr = bd[1];
  }
  rings.push({ y: H, rx: R * rr, rz: R * rr * zs, ox: leanX, oz: leanZ, c: pale });
  // 轻微的岩壁起伏（扶壁与侵蚀凹槽），保持崖面基本平直、转角清晰
  const rug = isSpire ? 1.25 : 1;
  const radialFn = (k, i, sg) => {
    const a = (i / sg) * TAU;
    return 1 + rug * (0.032 * Math.sin(a * 2 + ph0 + k * 0.16) + 0.02 * Math.sin(a * 3 + ph1 - k * 0.12) + 0.012 * Math.sin(a * 5 + ph2 + k * 0.2));
  };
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
    // 道路两侧：连续无缝的阶地峡谷岩壁（近景每 2 单位一列、远景每 4 单位一列，左右两侧地形与地层不同）
    addCanyonWall(near, side, idx, 18);
    addCanyonWall(far, side, idx, 8);
    // 少数“直入云霄”的擎天石塔：立在峡谷岩壁之后，高 54–81，细高陡峭，
    // 峰顶越过远山与云层直抵天际，与 15–55 的连续崖壁形成强烈落差
    if (rng() < 0.36) {
      const gx = side * (43 + rng() * 9);
      const gz = (rng() - 0.5) * 28;
      const gR = 5.6 + rng() * 2.4;
      const gH = 54 + rng() * 27;
      const salt = 91 + side * 7 + (idx & 3);
      addMountain(near, gx, gz, gR, gH, subRng(salt), 'spire', 10, false);
      addMountain(far, gx, gz, gR, gH, subRng(salt), 'spire', 6, true);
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
      const farLod = ch.z - camZ > 70;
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

  /* ───────────── 50-effects.js ───────────── */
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

  /* ───────────── 60-game.js ───────────── */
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

  /* ───────────── 65-share.js ───────────── */
/* ==========================================================================
   逐光 · RIFT RUNNER — 战绩分享：分享文案与 1080×1440 战报海报绘制
   ========================================================================== */

const SITE_URL = 'https://shooting.lucumt.info';
const SHARE_CARD = { width: 1080, height: 1440 };

const SHARE_FONT_CN = '"Smiley Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
const SHARE_FONT_NUM = '"Barlow Condensed", "Arial Narrow", sans-serif';
const SHARE_FONT_MIX = '"Barlow Condensed", "Smiley Sans", sans-serif';

const SHARE_PALETTES = {
  day: {
    ink: '#120c09',
    inkRgb: [18, 12, 9],
    accent: '#ff6b2c',
    accentInk: '#1c0d06',
    accentText: '#ffb27c',
    paper: '#fff3e0',
    paperRgb: [255, 243, 224],
    gold: '#ffd166',
    goldInk: '#1e1405',
    fallbackTop: '#8a5636',
    fallbackBottom: '#2a1a12',
  },
  night: {
    ink: '#050817',
    inkRgb: [5, 8, 23],
    accent: '#3ee6ff',
    accentInk: '#031019',
    accentText: '#7cecff',
    paper: '#ecf7ff',
    paperRgb: [236, 247, 255],
    gold: '#ffd166',
    goldInk: '#1e1405',
    fallbackTop: '#1a2850',
    fallbackBottom: '#0a1026',
  },
};

function shareRgba(rgb, alpha) {
  return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
}

function shareFont(weight, size, family) {
  return weight + ' ' + size + 'px ' + family;
}

function sharePad2(n) {
  return String(n).padStart(2, '0');
}

/** 海报日期：YYYY.MM.DD */
function formatShareDate(ts) {
  const t = Number(ts);
  const d = new Date(Number.isFinite(t) && t > 0 ? t : Date.now());
  return d.getFullYear() + '.' + sharePad2(d.getMonth() + 1) + '.' + sharePad2(d.getDate());
}

/** 下载文件名中的日期：YYYYMMDD */
function formatShareStamp(ts) {
  const t = Number(ts);
  const d = new Date(Number.isFinite(t) && t > 0 ? t : Date.now());
  return String(d.getFullYear()) + sharePad2(d.getMonth() + 1) + sharePad2(d.getDate());
}

/**
 * 生成可复制的战绩文案。
 * payload: { stats, newRecord, entered, rank, url? }
 * stats 字段与 game.deathStats 一致：score / kills / cores / hits / distance / elapsed / difficulty
 */
function buildShareText(payload) {
  const p = payload || {};
  const s = p.stats || {};
  const d = DIFFICULTIES[s.difficulty] || DIFFICULTIES.medium;
  const score = Math.max(0, Math.round(Number(s.score) || 0));
  const kills = Math.max(0, Math.floor(Number(s.kills) || 0));
  const cores = Math.max(0, Math.floor(Number(s.cores) || 0));
  const hits = Math.max(0, Math.floor(Number(s.hits) || 0));
  const distance = Math.max(0, Math.round(Number(s.distance) || 0));
  const elapsed = Math.max(0, Number(s.elapsed) || 0);

  const lines = [];
  lines.push('【逐光 · RIFT RUNNER】我在「' + d.name + '」难度拿下 ' + score + ' 分！');
  lines.push(
    '击落恐龙 ' + kills + ' 只 · 回收星核 ' + cores + ' 枚 · 撞击障碍 ' + hits + ' 次 · ' +
    '飞行 ' + distance + ' m · 存活 ' + elapsed.toFixed(1) + ' s'
  );
  const marks = [];
  const rank = Math.floor(Number(p.rank) || 0);
  if (p.entered && rank > 0) marks.push('本地排行榜第 ' + rank + ' 名');
  if (p.newRecord) marks.push('刷新个人新纪录');
  if (marks.length) lines.push(marks.join(' · ') + '！');
  lines.push('来裂谷一决高下：' + (p.url || SITE_URL));
  return lines.join('\n');
}

// ───────────────────────── 海报绘制辅助 ─────────────────────────

function drawShareScene(ctx, scene, pal, w, sceneH) {
  let drawn = false;
  if (scene && scene.width > 0 && scene.height > 0) {
    try {
      const sw = scene.width;
      const sh = scene.height;
      const scale = Math.max(w / sw, sceneH / sh);
      const cw = w / scale;
      const ch = sceneH / scale;
      ctx.drawImage(scene, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, sceneH);
      drawn = true;
    } catch (e) {
      drawn = false;
    }
  }
  if (!drawn) {
    const g = ctx.createLinearGradient(0, 0, 0, sceneH);
    g.addColorStop(0, pal.fallbackTop);
    g.addColorStop(1, pal.fallbackBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, sceneH);
  }
  // 底部渐变融入墨色底
  const fadeStart = sceneH * 0.34;
  const fade = ctx.createLinearGradient(0, fadeStart, 0, sceneH);
  fade.addColorStop(0, shareRgba(pal.inkRgb, 0));
  fade.addColorStop(0.62, shareRgba(pal.inkRgb, 0.82));
  fade.addColorStop(1, shareRgba(pal.inkRgb, 1));
  ctx.fillStyle = fade;
  ctx.fillRect(0, fadeStart, w, sceneH - fadeStart);
  // 左侧与顶部压暗，保证品牌与标签可读
  const side = ctx.createLinearGradient(0, 0, 760, 0);
  side.addColorStop(0, shareRgba(pal.inkRgb, 0.68));
  side.addColorStop(1, shareRgba(pal.inkRgb, 0));
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 760, sceneH);
  const top = ctx.createLinearGradient(0, 0, 0, 190);
  top.addColorStop(0, shareRgba(pal.inkRgb, 0.45));
  top.addColorStop(1, shareRgba(pal.inkRgb, 0));
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, 190);
}

function drawShareBrand(ctx, pal) {
  // 横向切割的太阳圆盘
  ctx.save();
  ctx.beginPath();
  ctx.arc(92, 94, 27, 0, TAU);
  ctx.closePath();
  ctx.fillStyle = pal.accent;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = pal.ink;
  ctx.fillRect(58, 90, 68, 5);
  ctx.fillRect(64, 101, 56, 4);
  ctx.fillRect(72, 111, 40, 4);
  ctx.restore();

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = shareFont(400, 58, SHARE_FONT_CN);
  ctx.fillStyle = pal.paper;
  ctx.fillText('逐光', 136, 107);
  ctx.font = shareFont(700, 27, SHARE_FONT_NUM);
  ctx.fillStyle = pal.accentText;
  ctx.fillText('RIFT RUNNER', 139, 144);
  ctx.restore();
}

function drawShareDifficulty(ctx, pal, d, right, top) {
  const cnFont = shareFont(400, 31, SHARE_FONT_CN);
  const enFont = shareFont(700, 31, SHARE_FONT_NUM);
  ctx.save();
  ctx.font = cnFont;
  const wCn = ctx.measureText(d.name).width;
  ctx.font = enFont;
  const wEn = ctx.measureText(d.latin).width;
  const gap = 18;
  const padX = 26;
  const skew = 12;
  const h = 58;
  const w = Math.ceil(wCn + wEn + gap + padX * 2 + skew);
  const x = right - w;
  ctx.beginPath();
  ctx.moveTo(x + skew, top);
  ctx.lineTo(x + w, top);
  ctx.lineTo(x + w - skew, top + h);
  ctx.lineTo(x, top + h);
  ctx.closePath();
  ctx.fillStyle = shareRgba(pal.inkRgb, 0.72);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = shareRgba(pal.paperRgb, 0.34);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const ty = top + h / 2 + 2;
  const tx = x + padX + skew * 0.5;
  ctx.font = cnFont;
  ctx.fillStyle = pal.paper;
  ctx.fillText(d.name, tx, ty);
  ctx.font = enFont;
  ctx.fillStyle = pal.accentText;
  ctx.fillText(d.latin, tx + wCn + gap, ty);
  ctx.restore();
}

/** 右对齐的斜切标签，返回标签宽度 */
function drawShareTag(ctx, right, top, h, text, font, bg, color, padX, skew) {
  ctx.save();
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const w = Math.ceil(tw) + padX * 2 + skew;
  const x = right - w;
  ctx.beginPath();
  ctx.moveTo(x + skew, top);
  ctx.lineTo(x + w, top);
  ctx.lineTo(x + w - skew, top + h);
  ctx.lineTo(x, top + h);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + skew * 0.5, top + h / 2 + 1);
  ctx.restore();
  return w;
}

function fitShareScoreFont(ctx, text, maxW, maxPx, minPx) {
  let px = maxPx;
  while (px > minPx) {
    ctx.font = 'italic 800 ' + px + 'px ' + SHARE_FONT_NUM;
    if (ctx.measureText(text).width <= maxW) break;
    px -= 8;
  }
  return 'italic 800 ' + px + 'px ' + SHARE_FONT_NUM;
}

/**
 * 在 1080×1440 画布上绘制本局战报海报（用户返回后释放）。
 * payload: { stats, newRecord, entered, rank, date, theme, url? }
 * scene: 游戏主画布（#scene），可为 null / 空画布
 */
function renderShareCard(ctx, payload, scene) {
  const W = SHARE_CARD.width;
  const H = SHARE_CARD.height;
  const SCENE_H = 760;
  const p = payload || {};
  const s = p.stats || {};
  const pal = p.theme === 'night' ? SHARE_PALETTES.night : SHARE_PALETTES.day;
  const d = DIFFICULTIES[s.difficulty] || DIFFICULTIES.medium;
  const score = Math.max(0, Math.round(Number(s.score) || 0));
  const kills = Math.max(0, Math.floor(Number(s.kills) || 0));
  const cores = Math.max(0, Math.floor(Number(s.cores) || 0));
  const hits = Math.max(0, Math.floor(Number(s.hits) || 0));
  const distance = Math.max(0, Math.round(Number(s.distance) || 0));
  const elapsed = Math.max(0, Number(s.elapsed) || 0);
  const rank = Math.floor(Number(p.rank) || 0);
  const left = 64;
  const right = W - 64;

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // 1) 墨色底 + 顶部场景
  ctx.fillStyle = pal.ink;
  ctx.fillRect(0, 0, W, H);
  drawShareScene(ctx, scene, pal, W, SCENE_H);
  drawShareBrand(ctx, pal);
  drawShareDifficulty(ctx, pal, d, right, 64);

  // 2) 标题区
  ctx.fillStyle = pal.accent;
  ctx.fillRect(left, 772, 7, 40);
  ctx.font = shareFont(400, 38, SHARE_FONT_CN);
  ctx.fillStyle = pal.accentText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('任务终止 · 裂谷战绩', left + 24, 806);

  ctx.font = shareFont(400, 31, SHARE_FONT_CN);
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.62);
  ctx.fillText('最终得分', left, 868);

  // 3) 超大分数（位数多时自动缩小）
  const scoreText = String(score);
  ctx.font = fitShareScoreFont(ctx, scoreText, 620, 260, 150);
  ctx.fillStyle = pal.paper;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(scoreText, left - 6, 1082);

  // 4) 标签：新纪录（金）/ 本地排行榜名次（强调色）
  let tagTop = 884;
  const tagFont = shareFont(400, 31, SHARE_FONT_CN);
  if (p.newRecord) {
    drawShareTag(ctx, right, tagTop, 52, '新纪录', tagFont, pal.gold, pal.goldInk, 22, 12);
    tagTop += 66;
  }
  if (p.entered && rank > 0) {
    drawShareTag(ctx, right, tagTop, 52, '本地排行榜 第 ' + rank + ' 名', tagFont, pal.accent, pal.accentInk, 22, 12);
  }

  // 5) 六项统计（3 列 × 2 行，与结束界面一致）
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.2);
  ctx.fillRect(left, 1118, right - left, 2);

  const cells = [
    ['击落恐龙', String(kills)],
    ['回收星核', String(cores)],
    ['撞击障碍', String(hits)],
    ['飞行里程', distance + ' m'],
    ['存活时间', elapsed.toFixed(1) + ' s'],
    ['航程难度', d.name],
  ];
  const colW = (right - left) / 3;
  const labelFont = shareFont(400, 28, SHARE_FONT_CN);
  for (let i = 0; i < cells.length; i++) {
    const col = i % 3;
    const row = i < 3 ? 0 : 1;
    const x = left + col * colW;
    const labelY = row === 0 ? 1162 : 1276;
    const valueY = row === 0 ? 1220 : 1334;
    ctx.font = labelFont;
    ctx.fillStyle = shareRgba(pal.paperRgb, 0.6);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(cells[i][0], x, labelY);
    ctx.font = shareFont(700, 58, SHARE_FONT_MIX);
    ctx.fillStyle = pal.paper;
    ctx.fillText(cells[i][1], x, valueY);
  }

  // 6) 页脚
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.2);
  ctx.fillRect(left, 1356, right - left, 2);

  const dateStr = formatShareDate(p.date);
  ctx.font = shareFont(400, 26, SHARE_FONT_CN);
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.78);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('逐光 · RIFT RUNNER', left, 1400);
  const brandW = ctx.measureText('逐光 · RIFT RUNNER').width;
  ctx.font = shareFont(600, 26, SHARE_FONT_NUM);
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.5);
  ctx.fillText(dateStr, left + brandW + 18, 1400);

  const host = String(p.url || SITE_URL).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  ctx.font = shareFont(700, 30, SHARE_FONT_NUM);
  ctx.fillStyle = pal.accent;
  ctx.textAlign = 'right';
  ctx.fillText(host, right, 1400);
  ctx.textAlign = 'left';

  // 7) 底部整宽强调色装饰条
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, H - 14, W, 14);

  ctx.restore();
}

  /* ───────────── 70-ui.js ───────────── */
/* ==========================================================================
   逐光 · RIFT RUNNER — 界面交互、HUD 同步、键鼠与触屏输入
   ========================================================================== */

const KEY_ACTIONS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'fire',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

const PREVENT_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

/** 本地排行榜记录的日期显示：MM-DD HH:mm */
function formatRecordDate(ts) {
  const t = Number(ts);
  if (!Number.isFinite(t) || t <= 0) return '—';
  const d = new Date(t);
  const pad = (n) => String(n).padStart(2, '0');
  return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

class UI {
  constructor(game) {
    this.game = game;
    this.audio = game.audio;
    game.ui = this;
    this.app = document.getElementById('app');
    this.html = document.documentElement;
    const id = (v) => document.getElementById(v);

    this.el = {
      canvas: id('scene'),
      themeDay: id('themeDay'),
      themeNight: id('themeNight'),
      soundBtn: id('soundBtn'),
      soundLabel: id('soundLabel'),
      pauseBtn: id('pauseBtn'),
      pauseLabel: id('pauseLabel'),
      screenMenu: id('screenMenu'),
      screenPause: id('screenPause'),
      screenOver: id('screenOver'),
      diffGrid: id('diffGrid'),
      startBtn: id('startBtn'),
      menuBest: id('menuBest'),
      menuStats: id('menuStats'),
      scoreValue: id('scoreValue'),
      scoreDelta: id('scoreDelta'),
      speedValue: id('speedValue'),
      speedFill: id('speedFill'),
      speedBar: id('speedBar'),
      speedState: id('speedState'),
      speedVignette: id('speedVignette'),
      threatSegs: id('threatSegs'),
      threatLevel: id('threatLevel'),
      threatMul: id('threatMul'),
      threatNext: id('threatNext'),
      killCount: id('killCount'),
      coreCount: id('coreCount'),
      reticle: id('reticle'),
      reticleLabel: id('reticleLabel'),
      alert: id('alert'),
      floatLayer: id('floatLayer'),
      damageFlash: id('damageFlash'),
      goldFlash: id('goldFlash'),
      pauseScore: id('pauseScore'),
      resumeBtn: id('resumeBtn'),
      restartFromPauseBtn: id('restartFromPauseBtn'),
      menuFromPauseBtn: id('menuFromPauseBtn'),
      overCause: id('overCause'),
      finalScore: id('finalScore'),
      recordTag: id('recordTag'),
      statKills: id('statKills'),
      statCores: id('statCores'),
      statHits: id('statHits'),
      statDist: id('statDist'),
      statTime: id('statTime'),
      statDiff: id('statDiff'),
      overBest: id('overBest'),
      overPrevBest: id('overPrevBest'),
      againBtn: id('againBtn'),
      overMenuBtn: id('overMenuBtn'),
      overBoardBtn: id('overBoardBtn'),
      overRank: id('overRank'),
      shareBtn: id('shareBtn'),
      screenShare: id('screenShare'),
      shareCanvas: id('shareCanvas'),
      shareCloseBtn: id('shareCloseBtn'),
      shareText: id('shareText'),
      shareSaveBtn: id('shareSaveBtn'),
      shareCopyBtn: id('shareCopyBtn'),
      shareNativeBtn: id('shareNativeBtn'),
      boardBtn: id('boardBtn'),
      screenBoard: id('screenBoard'),
      boardList: id('boardList'),
      boardEmpty: id('boardEmpty'),
      boardCloseBtn: id('boardCloseBtn'),
      boardCloseBtn2: id('boardCloseBtn2'),
      menuBoard: id('menuBoard'),
      toast: id('toast'),
      metaTheme: document.querySelector('meta[name="theme-color"]'),
    };

    // 动态威胁 9 段刻度
    this.threatEls = [];
    this.el.threatSegs.replaceChildren();
    for (let i = 0; i <= MAX_TIER; i++) {
      const seg = document.createElement('i');
      this.el.threatSegs.appendChild(seg);
      this.threatEls.push(seg);
    }
    this.diffBtns = Array.from(document.querySelectorAll('.diff-card'));
    this.themeBtns = [this.el.themeDay, this.el.themeNight];
    this.pauseActionBtns = [this.el.resumeBtn, this.el.restartFromPauseBtn, this.el.menuFromPauseBtn];
    this.overActionBtns = [this.el.againBtn, this.el.shareBtn, this.el.overBoardBtn, this.el.overMenuBtn];

    this.last = {
      score: null, kmh: -1, speedState: '', speedFill: -1, vignette: -1,
      threatTier: -1, threatPct: -1, kills: -1, cores: -1,
      alertText: '', reticleCls: 'none', reticleLabel: '',
    };
    this.deltaTimer = 0;
    this.damageTimer = 0;
    this.goldTimer = 0;
    this.toastTimer = 0;
    this.countRaf = 0;
    this.boardOpen = false;
    this.boardReturnFocus = null;
    this.lastOver = null;
    this.share = { open: false, opening: false, token: 0, gen: 0, text: '', blob: null, returnFocus: null, sharing: false, inerted: null };

    this._onKeyDown = this.onKeyDown.bind(this);
    this._onKeyUp = this.onKeyUp.bind(this);
    this._onBlur = this.onBlur.bind(this);
    this._onVisibility = this.onVisibility.bind(this);

    this.bind();
    this.setTheme(game.theme);
    this.updateSoundUI();
    this.refreshMenu();
    this.setAlert(false);
  }

  // ───────────────────────── 事件绑定 ─────────────────────────

  bind() {
    const e = this.el, g = this.game;

    for (const btn of this.themeBtns) {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        g.toggleTheme(btn.dataset.themeChoice);
      });
    }

    e.soundBtn.addEventListener('click', () => this.toggleSound());

    e.pauseBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      if (g.state === 'paused') g.setPaused(false);
      else if (g.state === 'playing') g.setPaused(true);
    });

    for (const btn of this.diffBtns) {
      btn.addEventListener('click', () => this.selectDifficulty(btn.dataset.difficulty));
    }

    e.startBtn.addEventListener('click', () => this.startGame());
    e.resumeBtn.addEventListener('click', () => {
      this.audio.playClick();
      g.setPaused(false);
    });
    e.restartFromPauseBtn.addEventListener('click', () => {
      this.audio.unlock();
      g.setPaused(false);
      g.startGame(g.difficulty);
    });
    e.menuFromPauseBtn.addEventListener('click', () => {
      this.audio.playClick();
      g.backToMenu();
    });
    e.againBtn.addEventListener('click', () => {
      this.audio.unlock();
      g.startGame(g.difficulty);
    });
    e.overMenuBtn.addEventListener('click', () => {
      this.audio.playClick();
      g.backToMenu();
    });
    // 本地排行榜：顶栏按钮、结束界面按钮、主菜单卡片与弹层关闭
    e.boardBtn.addEventListener('click', () => this.openBoard());
    e.overBoardBtn.addEventListener('click', () => this.openBoard());
    e.menuBoard.addEventListener('click', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('[data-board-open]')) this.openBoard();
    });
    e.boardCloseBtn.addEventListener('click', () => this.closeBoard());
    e.boardCloseBtn2.addEventListener('click', () => this.closeBoard());
    e.screenBoard.addEventListener('pointerdown', (ev) => {
      if (ev.target === e.screenBoard) this.closeBoard();
    });
    // 战绩分享：结束界面的入口、弹层关闭与遮罩
    e.shareBtn.addEventListener('click', () => this.openShare());
    e.shareCloseBtn.addEventListener('click', () => this.closeShare());
    e.screenShare.addEventListener('pointerdown', (ev) => {
      if (ev.target === e.screenShare) this.closeShare();
    });
    e.shareSaveBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.saveShareImage();
    });
    e.shareCopyBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.copyShareText();
    });
    e.shareNativeBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.nativeShare();
    });

    // 触屏按钮
    const touchBtns = Array.from(document.querySelectorAll('[data-touch]'));
    for (const btn of touchBtns) {
      const key = btn.dataset.touch;
      const press = (ev) => {
        ev.preventDefault();
        this.audio.unlock();
        g.touch[key] = true;
        btn.classList.add('is-pressed');
        try { btn.setPointerCapture(ev.pointerId); } catch (err) { /* 忽略 */ }
      };
      const release = (ev) => {
        if (ev) ev.preventDefault();
        btn.classList.remove('is-pressed');
        if (key === 'fire' && g.state === 'playing') {
          // 轻点射击按钮也保证至少发射一发子弹（等待一帧以上的输入采样）
          window.setTimeout(() => {
            if (!btn.classList.contains('is-pressed')) g.touch[key] = false;
          }, 110);
        } else {
          g.touch[key] = false;
        }
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', () => release());
      btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    }

    // 鼠标按住画面也可连续射击
    e.canvas.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      this.audio.unlock();
      if (g.state === 'playing') g.mouseFire = true;
    });
    window.addEventListener('pointerup', (ev) => {
      if (ev.pointerType === 'mouse') g.mouseFire = false;
    });
    window.addEventListener('pointercancel', (ev) => {
      if (ev.pointerType === 'mouse') g.mouseFire = false;
    });
    // 首次任意点击（包括空白区域）即解锁音频，让背景音乐尽早响起
    window.addEventListener('pointerdown', () => this.audio.unlock(), { passive: true });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  blurActive() {
    const a = document.activeElement;
    if (a && a !== document.body && typeof a.blur === 'function') a.blur();
  }

  /** 在操作按钮组内用 ← → 循环移动焦点；焦点不在组内时从对应一端进入 */
  moveActionFocus(btns, dir) {
    if (!btns || !btns.length) return;
    const active = document.activeElement;
    const current = btns.indexOf(active);
    const next = current === -1
      ? (dir > 0 ? 0 : btns.length - 1)
      : (current + dir + btns.length) % btns.length;
    const target = btns[next];
    if (!target || target === active) return;
    target.focus({ preventScroll: true });
    this.audio.playSelect();
  }

  onBlur() {
    this.game.clearInputs();
    for (const btn of document.querySelectorAll('.tbtn.is-pressed')) btn.classList.remove('is-pressed');
  }

  onVisibility() {
    if (document.hidden && this.game.state === 'playing') {
      this.game.setPaused(true);
    }
  }

  // ───────────────────────── 键盘 ─────────────────────────

  onKeyDown(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const code = ev.code;
    const tag = (ev.target && ev.target.tagName) || '';
    const onControl = /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(tag);

    // 首次按键同样解锁音频（满足浏览器自动播放策略）
    this.audio.unlock();

    if (code === 'KeyM') {
      if (!ev.repeat) this.toggleSound();
      return;
    }
    if (code === 'KeyN') {
      if (!ev.repeat) {
        this.audio.playClick();
        this.game.toggleTheme();
      }
      return;
    }

    const g = this.game;
    if (this.share.open || this.share.opening) {
      if (code === 'Escape') {
        ev.preventDefault();
        if (!ev.repeat) this.closeShare();
      }
      return;
    }
    if (this.boardOpen) {
      if (code === 'Escape' || code === 'KeyL' || code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
        ev.preventDefault();
        if (!ev.repeat) this.closeBoard();
      }
      return;
    }
    if (code === 'KeyL') {
      if (!ev.repeat && (g.state === 'menu' || g.state === 'gameover')) {
        ev.preventDefault();
        this.openBoard();
      }
      return;
    }
    if (g.state === 'playing') {
      const act = KEY_ACTIONS[code];
      if (act) {
        if (PREVENT_KEYS.has(code)) ev.preventDefault();
        g.keys[act] = true;
      }
      if (code === 'KeyP' || code === 'Escape') {
        ev.preventDefault();
        if (!ev.repeat) {
          this.audio.playClick();
          g.setPaused(true);
        }
      }
      return;
    }

    if (g.state === 'paused') {
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        ev.preventDefault();
        if (!ev.repeat) this.moveActionFocus(this.pauseActionBtns, code === 'ArrowLeft' ? -1 : 1);
      } else if (code === 'KeyP' || code === 'Escape') {
        ev.preventDefault();
        if (!ev.repeat) {
          this.audio.playClick();
          g.setPaused(false);
        }
      } else if ((code === 'Enter' || code === 'NumpadEnter') && !ev.repeat) {
        // 焦点位于暂停操作按钮时交给浏览器原生激活（继续 / 重新出发 / 返回机库）
        if (this.pauseActionBtns.includes(document.activeElement)) return;
        ev.preventDefault();
        this.audio.playClick();
        g.setPaused(false);
      }
      return;
    }

    if (g.state === 'menu') {
      if (code === 'ArrowLeft' || code === 'KeyA') {
        if (PREVENT_KEYS.has(code)) ev.preventDefault();
        if (!ev.repeat) this.cycleDifficulty(-1);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        if (PREVENT_KEYS.has(code)) ev.preventDefault();
        if (!ev.repeat) this.cycleDifficulty(1);
      } else if (code === 'Enter' || code === 'NumpadEnter') {
        if (!ev.repeat) {
          ev.preventDefault();
          this.startGame();
        }
      } else if (code === 'Space' && !onControl) {
        ev.preventDefault();
        if (!ev.repeat) this.startGame();
      } else if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
        const id = DIFFICULTY_ORDER[Number(code.slice(-1)) - 1];
        this.selectDifficulty(id);
      }
      return;
    }

    if (g.state === 'gameover') {
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        ev.preventDefault();
        if (!ev.repeat) this.moveActionFocus(this.overActionBtns, code === 'ArrowLeft' ? -1 : 1);
      } else if ((code === 'Enter' || code === 'NumpadEnter') && !ev.repeat) {
        // 焦点在按钮 / 链接上时交给浏览器原生激活（再战一局、分享战绩、查看排行榜、返回机库）
        if (onControl) return;
        ev.preventDefault();
        g.startGame(g.difficulty);
      } else if (code === 'Escape' && !ev.repeat) {
        g.backToMenu();
      }
    }
  }

  onKeyUp(ev) {
    const act = KEY_ACTIONS[ev.code];
    if (act) this.game.keys[act] = false;
  }

  // ───────────────────────── 菜单动作 ─────────────────────────

  startGame() {
    if (this.game.state !== 'menu') return;
    this.audio.unlock();
    this.audio.playClick();
    this.game.startGame(this.game.difficulty);
  }

  selectDifficulty(id) {
    if (this.game.state !== 'menu' || !DIFFICULTIES[id]) return;
    this.audio.unlock();
    this.audio.playSelect();
    if (id === this.game.difficulty) {
      this.refreshMenu();
      return;
    }
    this.game.setDifficultyFromMenu(id);
  }

  cycleDifficulty(dir) {
    if (this.game.state !== 'menu') return;
    const idx = DIFFICULTY_ORDER.indexOf(this.game.difficulty);
    const next = DIFFICULTY_ORDER[(idx + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
    this.audio.unlock();
    this.audio.playSelect();
    this.game.setDifficultyFromMenu(next);
  }

  toggleSound() {
    this.audio.unlock();
    const muted = !this.audio.muted;
    this.audio.setMuted(muted);
    if (!muted) this.audio.playClick();
    this.updateSoundUI();
    this.toast(muted ? '已静音 · 按 M 或点击喇叭恢复' : '声音已开启 · 背景音乐持续播放');
  }

  updateSoundUI() {
    const muted = this.audio.muted;
    this.el.soundBtn.classList.toggle('is-muted', muted);
    this.el.soundBtn.setAttribute('aria-pressed', String(!muted));
    this.el.soundBtn.title = muted ? '恢复全部声音 (M)' : '静音 / 关闭全部声音 (M)';
    this.el.soundLabel.textContent = muted ? '音效 关' : '音效 开';
  }

  setTheme(theme) {
    this.html.setAttribute('data-theme', theme);
    for (const btn of this.themeBtns) {
      const on = btn.dataset.themeChoice === theme;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    if (this.el.metaTheme) this.el.metaTheme.setAttribute('content', theme === 'night' ? '#050817' : '#1a100b');
  }

  refreshMenu() {
    const g = this.game;
    for (const btn of this.diffBtns) {
      const on = btn.dataset.difficulty === g.difficulty;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    // 让方向键在单选组中随时可用
    for (const btn of this.diffBtns) btn.tabIndex = 0;

    for (const b of document.querySelectorAll('[data-best]')) {
      const v = Number(g.bests[b.dataset.best]) || 0;
      b.textContent = v ? String(v) : '—';
    }
    const best = Number(g.bests[g.difficulty]) || 0;
    this.el.menuBest.textContent = best ? String(best) : '—';
    const p = getSpawnParams(g.difficulty, START_SCORE);
    const waveStr = p.waveMax > p.waveMin ? p.waveMin + '–' + p.waveMax : String(p.waveMin);
    this.el.menuStats.textContent = '首波 ' + waveStr + ' 只 · 速度 ' + Math.round(p.monsterSpeedMin) + '–' + Math.round(p.monsterSpeedMax) + ' · 同屏上限 ' + p.maxAlive;
    this.renderMenuBoard();
  }

  // ───────────────────────── 本地排行榜 ─────────────────────────

  /** 渲染主菜单右侧的 TOP 5 预览卡片 */
  renderMenuBoard() {
    const box = this.el.menuBoard;
    if (!box) return;
    const list = (this.game.records || []).slice(0, 5);
    let rows = '';
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const d = DIFFICULTIES[r.difficulty] || DIFFICULTIES.medium;
      rows += '<li class="menu-board__row' + (i === 0 ? ' is-top' : '') + '">' +
        '<span class="menu-board__rank">' + (i + 1) + '</span>' +
        '<strong class="menu-board__score">' + r.score + '</strong>' +
        '<span class="menu-board__diff" data-diff="' + r.difficulty + '">' + d.name + '</span>' +
        '<span class="menu-board__meta">击落 ' + r.kills + ' · ' + r.distance + ' m · ' + formatRecordDate(r.date) + '</span>' +
        '</li>';
    }
    box.innerHTML =
      '<div class="menu-board__head"><span class="menu-board__title">本地排行榜</span><span class="menu-board__sub">TOP 5 · 按得分</span></div>' +
      (list.length
        ? '<ol class="menu-board__list">' + rows + '</ol>'
        : '<p class="menu-board__empty">还没有战绩，完成一局后自动记录。</p>') +
      '<button type="button" class="menu-board__more" data-board-open><span>查看完整榜单</span><kbd>L</kbd></button>';
  }

  /** 渲染排行榜弹层（前 10 名，按得分由高到低；结束界面打开时高亮“本局”） */
  renderBoard() {
    const g = this.game;
    const list = Array.isArray(g.records) ? g.records : [];
    const highlight = g.state === 'gameover' && g.lastRunRecord && g.lastRunRecord.entered ? g.lastRunRecord.record.id : null;
    const ol = this.el.boardList;
    ol.replaceChildren();
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const d = DIFFICULTIES[r.difficulty] || DIFFICULTIES.medium;
      const li = document.createElement('li');
      li.className = 'board-row' + (i < 3 ? ' is-podium is-podium-' + (i + 1) : '') + (r.id === highlight ? ' is-current' : '');
      li.dataset.rank = String(i + 1);
      const rank = document.createElement('span');
      rank.className = 'board-rank';
      rank.textContent = String(i + 1).padStart(2, '0');
      const score = document.createElement('strong');
      score.className = 'board-score';
      score.textContent = String(r.score);
      const info = document.createElement('span');
      info.className = 'board-info';
      const diff = document.createElement('em');
      diff.className = 'board-diff';
      diff.dataset.diff = r.difficulty;
      diff.textContent = d.name;
      const meta = document.createElement('span');
      meta.className = 'board-meta';
      meta.textContent = '击落 ' + r.kills + ' · 星核 ' + r.cores + ' · ' + r.distance + ' m · ' + Number(r.elapsed).toFixed(1) + ' s';
      info.append(diff, meta);
      const side = document.createElement('span');
      side.className = 'board-side';
      const date = document.createElement('span');
      date.className = 'board-date';
      date.textContent = formatRecordDate(r.date);
      side.append(date);
      if (r.id === highlight) {
        const tag = document.createElement('b');
        tag.className = 'board-tag';
        tag.textContent = '本局';
        side.append(tag);
      }
      li.append(rank, score, info, side);
      ol.append(li);
    }
    ol.hidden = list.length === 0;
    this.el.boardEmpty.hidden = list.length > 0;
  }

  openBoard() {
    const g = this.game;
    if (this.boardOpen) return;
    if (this.share.open || this.share.opening) return;
    if (g.state !== 'menu' && g.state !== 'gameover') return;
    this.audio.unlock();
    this.audio.playClick();
    this.boardOpen = true;
    this.boardReturnFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    this.renderBoard();
    this.el.screenBoard.hidden = false;
    this.app.dataset.board = 'open';
    if (this.el.boardCloseBtn && this.el.boardCloseBtn.focus) this.el.boardCloseBtn.focus({ preventScroll: true });
  }

  closeBoard(playSound = true) {
    if (!this.boardOpen) return;
    if (playSound) this.audio.playClick();
    this.boardOpen = false;
    this.el.screenBoard.hidden = true;
    delete this.app.dataset.board;
    const rf = this.boardReturnFocus;
    this.boardReturnFocus = null;
    this.blurActive();
    if (rf && rf.focus && document.contains(rf)) {
      try { rf.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    }
  }

  // ───────────────────────── 战绩分享 ─────────────────────────

  /** 汇总本局结算数据，供海报与文案使用 */
  buildSharePayload() {
    const o = this.lastOver;
    if (!o || !o.stats) return null;
    const lr = this.game.lastRunRecord;
    const entered = !!(lr && lr.entered);
    const rec = lr && lr.record;
    return {
      stats: o.stats,
      newRecord: !!o.newRecord,
      entered,
      rank: entered ? lr.rank : 0,
      date: (rec && Number(rec.date)) || Date.now(),
      theme: this.game.theme,
      url: SITE_URL,
    };
  }

  canNativeShare() {
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  }

  /** 海报会用到得意黑与 Barlow Condensed，绘制前确保内嵌字体已就绪 */
  async ensureShareFonts() {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await Promise.all([
        document.fonts.load('400 40px "Smiley Sans"', '逐光任务终止'),
        document.fonts.load('700 40px "Barlow Condensed"', 'RIFT RUNNER 0123456789'),
        document.fonts.load('800 40px "Barlow Condensed"', '0123456789'),
      ]);
    } catch (e) { /* 字体加载失败时退回系统字体 */ }
  }

  shareAriaLabel(payload) {
    const s = payload.stats || {};
    const d = DIFFICULTIES[s.difficulty] || DIFFICULTIES.medium;
    let text = '分享卡片预览：' + d.name + '难度，' + Math.max(0, Math.round(Number(s.score) || 0)) + ' 分，击落恐龙 ' +
      Math.max(0, Math.floor(Number(s.kills) || 0)) + ' 只，回收星核 ' + Math.max(0, Math.floor(Number(s.cores) || 0)) + ' 枚';
    if (payload.entered && payload.rank > 0) text += '，本地排行榜第 ' + payload.rank + ' 名';
    if (payload.newRecord) text += '，新纪录';
    return text + '。';
  }

  /** 在当前画布上绘制海报（重新读取当前主题与结算数据，重置画布尺寸即清空旧图） */
  drawSharePoster(payload) {
    const cv = this.el.shareCanvas;
    const ctx = cv.getContext('2d');
    if (!ctx) return false;
    cv.width = SHARE_CARD.width;
    cv.height = SHARE_CARD.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    renderShareCard(ctx, payload, this.el.canvas);
    return true;
  }

  /** 弹层打开期间主题变化（按 N）时按新主题重绘海报、刷新描述并重新生成 Blob */
  refreshSharePoster() {
    if (!this.share.open) return;
    const payload = this.buildSharePayload();
    if (!payload || !this.drawSharePoster(payload)) return;
    this.share.gen++;
    this.share.blob = null;
    this.el.shareCanvas.setAttribute('aria-label', this.shareAriaLabel(payload));
    this.getShareBlob();
  }

  async openShare() {
    const g = this.game;
    if (g.state !== 'gameover' || this.share.open || this.share.opening || !this.lastOver) return;
    this.audio.unlock();
    this.audio.playClick();
    if (this.boardOpen) this.closeBoard(false);
    const token = ++this.share.token;
    this.share.opening = true;
    await this.ensureShareFonts();
    if (token !== this.share.token || g.state !== 'gameover' || !this.share.opening) return;
    if (this.boardOpen) {
      this.share.opening = false;
      return;
    }
    // 字体等待期间主题或结算数据可能已变化，此处重新汇总
    const payload = this.buildSharePayload();
    if (!payload || !this.drawSharePoster(payload)) {
      this.share.opening = false;
      return;
    }

    this.share.text = buildShareText(payload);
    this.share.gen++;
    this.share.blob = null;
    this.share.sharing = false;
    this.share.opening = false;
    this.share.open = true;
    this.share.returnFocus = this.el.shareBtn;
    this.el.shareText.textContent = this.share.text;
    this.el.shareCanvas.setAttribute('aria-label', this.shareAriaLabel(payload));
    this.el.shareNativeBtn.hidden = !this.canNativeShare();
    this.el.screenShare.hidden = false;
    this.app.dataset.share = 'open';
    this.setShareBackgroundInert(true);
    this.blurActive();
    if (this.el.shareSaveBtn && this.el.shareSaveBtn.focus) this.el.shareSaveBtn.focus({ preventScroll: true });
    // 预生成海报 PNG Blob：点击「系统分享」时可直接同步调用 navigator.share，避免 await 丢失用户手势
    this.getShareBlob();
  }

  /** 分享弹层为模态：打开时把 #app 其余子树设为 inert，关闭时恢复（提示条除外，保持读屏可播报） */
  setShareBackgroundInert(on) {
    if (on) {
      if (this.share.inerted) return;
      const list = [];
      for (const el of Array.from(this.app.children)) {
        if (el === this.el.screenShare || el === this.el.toast) continue;
        if (el.inert) continue;
        el.inert = true;
        list.push(el);
      }
      this.share.inerted = list;
    } else {
      const list = this.share.inerted;
      if (!list) return;
      for (const el of list) el.inert = false;
      this.share.inerted = null;
    }
  }

  closeShare(playSound = true) {
    if (!this.share.open && !this.share.opening) return;
    const wasOpen = this.share.open;
    if (playSound && wasOpen) this.audio.playClick();
    this.share.open = false;
    this.share.opening = false;
    this.share.sharing = false;
    this.share.token++;
    this.share.gen++;
    this.share.blob = null;
    this.el.screenShare.hidden = true;
    delete this.app.dataset.share;
    this.setShareBackgroundInert(false);
    const rf = this.share.returnFocus;
    this.share.returnFocus = null;
    if (wasOpen) this.blurActive();
    if (rf && rf.focus && document.contains(rf)) {
      try { rf.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    }
  }

  shareFileName() {
    const o = this.lastOver;
    const rec = this.game.lastRunRecord && this.game.lastRunRecord.record;
    const score = o && o.stats ? Math.max(0, Math.round(Number(o.stats.score) || 0)) : 0;
    const date = (rec && Number(rec.date)) || Date.now();
    return 'rift-runner-' + score + '-' + formatShareStamp(date) + '.png';
  }

  /** 把海报画布转成 PNG Blob（同一次绘制内缓存复用；弹层已关闭或海报已重绘时不写入旧结果） */
  getShareBlob() {
    if (this.share.blob) return Promise.resolve(this.share.blob);
    const token = this.share.token;
    const gen = this.share.gen;
    return new Promise((resolve) => {
      const cv = this.el.shareCanvas;
      if (!cv || typeof cv.toBlob !== 'function') {
        resolve(null);
        return;
      }
      try {
        cv.toBlob((blob) => {
          if (!blob) {
            resolve(null);
          } else if (this.share.token !== token) {
            resolve(blob);
          } else if (this.share.gen !== gen) {
            // 画布在 toBlob 期间已按新主题重绘，改取最新版本
            this.getShareBlob().then(resolve);
          } else {
            this.share.blob = blob;
            resolve(blob);
          }
        }, 'image/png');
      } catch (e) {
        resolve(null);
      }
    });
  }

  async saveShareImage() {
    if (!this.share.open) return;
    const token = this.share.token;
    const filename = this.shareFileName();
    const blob = await this.getShareBlob();
    if (!this.share.open || token !== this.share.token) return;
    if (!blob) {
      this.toast('图片生成失败，请稍后重试');
      return;
    }
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      this.toast('战绩图片已保存 · 可直接发到聊天或社交平台');
    } catch (e) {
      this.toast('图片生成失败，请稍后重试');
    }
  }

  /** 写入剪贴板：优先 Clipboard API，失败时回退 execCommand('copy') */
  async writeClipboard(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* 回退到 execCommand */ }
    let ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) { /* 忽略 */ }
      const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
      return !!ok;
    } catch (e) {
      return false;
    } finally {
      // select() / execCommand 抛错时也要移除临时文本框，避免残留并保持焦点
      if (ta && ta.parentNode) ta.remove();
    }
  }

  selectShareText() {
    try {
      const el = this.el.shareText;
      const sel = window.getSelection && window.getSelection();
      if (!el || !sel) return;
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (e) { /* 忽略 */ }
  }

  async copyShareText() {
    if (!this.share.open) return false;
    const text = this.share.text || '';
    const ok = await this.writeClipboard(text);
    if (ok) {
      this.toast('战绩文案已复制，快去分享吧');
    } else {
      this.toast('当前环境无法自动复制，请手动选择文案复制');
      this.selectShareText();
    }
    return ok;
  }

  async nativeShare() {
    if (!this.share.open || !this.canNativeShare() || this.share.sharing) return;
    const token = this.share.token;
    this.share.sharing = true;
    try {
      const text = this.share.text || '';
      const base = { title: '逐光 · RIFT RUNNER', text, url: SITE_URL };
      let data = base;
      try {
        if (typeof navigator.canShare === 'function') {
          let blob = this.share.blob;
          // 预生成的 Blob 已就绪时这里不会 await，navigator.share 在点击手势内同步调用
          if (!blob) blob = await this.getShareBlob();
          if (blob && typeof File === 'function') {
            const file = new File([blob], this.shareFileName(), { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) data = { ...base, files: [file] };
          }
        }
      } catch (e) {
        data = base;
      }
      if (!this.share.open || token !== this.share.token) return;
      try {
        await navigator.share(data);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      if (!this.share.open || token !== this.share.token) return;
      if (data !== base) {
        try {
          await navigator.share(base);
          return;
        } catch (err2) {
          if (err2 && err2.name === 'AbortError') return;
        }
      }
      if (!this.share.open || token !== this.share.token) return;
      await this.copyShareText();
    } finally {
      if (this.share.token === token) this.share.sharing = false;
    }
  }

  // ───────────────────────── 游戏事件回调 ─────────────────────────

  onGameStart(game) {
    this.closeBoard(false);
    this.closeShare(false);
    this.lastOver = null;
    this.blurActive();
    this.el.screenMenu.hidden = true;
    this.el.screenPause.hidden = true;
    this.el.screenOver.hidden = true;
    this.el.floatLayer.replaceChildren();
    this.app.dataset.state = 'playing';
    this.cancelCountUp();
    this.el.pauseLabel.textContent = '暂停';
    this.el.pauseBtn.setAttribute('aria-label', '暂停游戏');
    this.resetLast();
    this.last.score = game.score;
    this.el.scoreValue.textContent = String(game.score);
    this.el.scoreValue.classList.remove('is-pop', 'is-down');
    this.el.scoreDelta.classList.remove('is-show', 'is-energy', 'is-obstacle');
    this.el.killCount.textContent = '0';
    this.el.coreCount.textContent = '0';
    this.hideReticleLock();
    this.setAlert(false);
    this.updateSoundUI();
  }

  onMenu(game) {
    this.closeBoard(false);
    this.closeShare(false);
    this.lastOver = null;
    this.el.screenMenu.hidden = false;
    this.el.screenPause.hidden = true;
    this.el.screenOver.hidden = true;
    this.el.floatLayer.replaceChildren();
    this.app.dataset.state = 'menu';
    this.cancelCountUp();
    this.resetLast();
    this.hideReticleLock();
    this.setAlert(false);
    this.el.speedVignette.style.opacity = '0';
    this.refreshMenu();
    this.updateSoundUI();
    void game;
  }

  onPause(game, paused) {
    if (paused) {
      this.el.pauseScore.textContent = String(game.score);
      this.el.screenPause.hidden = false;
      this.app.dataset.state = 'paused';
      this.el.pauseLabel.textContent = '继续';
      this.el.pauseBtn.setAttribute('aria-label', '继续游戏');
      this.setAlert(false);
      if (this.el.resumeBtn && this.el.resumeBtn.focus) this.el.resumeBtn.focus({ preventScroll: true });
    } else {
      this.el.screenPause.hidden = true;
      this.app.dataset.state = 'playing';
      this.el.pauseLabel.textContent = '暂停';
      this.el.pauseBtn.setAttribute('aria-label', '暂停游戏');
      this.blurActive();
      this.last.kmh = -1;
    }
  }

  onDying(game, m) {
    this.app.dataset.state = 'dying';
    this.el.screenPause.hidden = true;
    this.setAlert(false);
    this.hideReticleLock();
    void game; void m;
  }

  onDifficultyChange(game) {
    this.refreshMenu();
    void game;
  }

  onThemeChange(game) {
    this.setTheme(game.theme);
    this.refreshSharePoster();
  }

  onThreatChange(game) {
    this.updateThreat(game, true);
  }

  onScoreChange(game, applied, kind, pos, label) {
    this.last.score = game.score;
    const sv = this.el.scoreValue;
    sv.textContent = String(game.score);
    sv.classList.remove('is-pop', 'is-down');
    void sv.offsetWidth;
    sv.classList.add(applied < 0 ? 'is-down' : 'is-pop');

    const sd = this.el.scoreDelta;
    sd.textContent = label ? label : (applied >= 0 ? '+' + applied : String(applied));
    sd.classList.remove('is-show', 'is-energy', 'is-obstacle');
    void sd.offsetWidth;
    if (kind === 'energy') sd.classList.add('is-energy');
    else if (kind === 'obstacle' || applied < 0) sd.classList.add('is-obstacle');
    sd.classList.add('is-show');
    clearTimeout(this.deltaTimer);
    this.deltaTimer = window.setTimeout(() => sd.classList.remove('is-show'), 950);

    const subMap = { monster: '击落', energy: '星核', obstacle: '撞击' };
    this.floatText(kind, pos, label || (applied >= 0 ? '+' + applied : String(applied)), subMap[kind] || '');
  }

  showGameOver(game, stats, newRecord) {
    this.closeBoard(false);
    this.closeShare(false);
    this.lastOver = { stats, newRecord: !!newRecord };
    this.app.dataset.state = 'gameover';
    this.el.screenPause.hidden = true;
    const d = DIFFICULTIES[stats.difficulty] || DIFFICULTIES.medium;
    this.el.overCause.textContent = '掠光艇被' + stats.killer + '拦截。调整航线，再闯一次裂谷。';
    this.el.statKills.textContent = String(stats.kills);
    this.el.statCores.textContent = String(stats.cores);
    this.el.statHits.textContent = String(stats.hits);
    this.el.statDist.textContent = Math.round(stats.distance) + ' m';
    this.el.statTime.textContent = stats.elapsed.toFixed(1) + ' s';
    this.el.statDiff.textContent = d.name;

    const best = Number(game.bests[stats.difficulty]) || 0;
    const prev = Number(game.lastPrevBest) || 0;
    this.el.overBest.textContent = best ? String(best) : '—';
    this.el.overPrevBest.textContent = prev ? String(prev) : '—';
    this.el.recordTag.hidden = !newRecord;
    // 本地排行榜名次
    const lr = game.lastRunRecord;
    if (lr && lr.entered) {
      this.el.overRank.innerHTML = '本地排行榜第 <strong>' + lr.rank + '</strong> 名';
      this.el.overRank.classList.remove('is-miss');
    } else if (lr) {
      this.el.overRank.textContent = '本局未进入本地排行榜前 ' + MAX_RECORDS + ' 名';
      this.el.overRank.classList.add('is-miss');
    }
    this.el.overRank.hidden = !lr;
    this.setAlert(false);
    this.hideReticleLock();
    this.el.screenOver.hidden = false;
    if (this.el.againBtn && this.el.againBtn.focus) this.el.againBtn.focus({ preventScroll: true });
    this.animateNumber(this.el.finalScore, 0, stats.score, 850);
  }

  // ───────────────────────── 视觉反馈 ─────────────────────────

  resetLast() {
    this.last.kmh = -1;
    this.last.speedState = '';
    this.last.speedFill = -1;
    this.last.vignette = -1;
    this.last.threatTier = -1;
    this.last.threatPct = -1;
    this.last.kills = -1;
    this.last.cores = -1;
    this.last.reticleCls = 'none';
    this.last.reticleLabel = '';
    this.last.alertText = '';
  }

  cancelCountUp() {
    if (this.countRaf) {
      cancelAnimationFrame(this.countRaf);
      this.countRaf = 0;
    }
  }

  animateNumber(el, from, to, dur) {
    this.cancelCountUp();
    if (this.game.reduceMotion) {
      el.textContent = String(to);
      return;
    }
    const t0 = performance.now();
    const step = (now) => {
      const t = clamp((now - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      el.textContent = String(Math.round(from + (to - from) * e));
      if (t < 1) this.countRaf = requestAnimationFrame(step);
      else this.countRaf = 0;
    };
    this.countRaf = requestAnimationFrame(step);
  }

  flashDamage() {
    const el = this.el.damageFlash;
    el.classList.remove('is-active');
    void el.offsetWidth;
    el.classList.add('is-active');
    clearTimeout(this.damageTimer);
    this.damageTimer = window.setTimeout(() => el.classList.remove('is-active'), 700);
  }

  flashGold() {
    const el = this.el.goldFlash;
    el.classList.remove('is-active');
    void el.offsetWidth;
    el.classList.add('is-active');
    clearTimeout(this.goldTimer);
    this.goldTimer = window.setTimeout(() => el.classList.remove('is-active'), 760);
  }

  floatText(kind, pos, main, sub) {
    const p = pos && isFinite(pos.x) && isFinite(pos.z) ? this.game.renderer.project(pos.x, pos.y, pos.z) : null;
    let x = window.innerWidth * 0.5;
    let y = window.innerHeight * 0.45;
    if (p) {
      x = clamp(p.x, 54, window.innerWidth - 54);
      y = clamp(p.y, 96, window.innerHeight - 150);
    } else if (pos && pos.fallbackY) {
      y = pos.fallbackY;
    }
    const layer = this.el.floatLayer;
    while (layer.children.length > 22) layer.firstElementChild.remove();
    const el = document.createElement('div');
    el.className = 'float-text float-text--' + kind;
    el.textContent = main;
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      el.appendChild(small);
    }
    el.style.left = x.toFixed(0) + 'px';
    el.style.top = y.toFixed(0) + 'px';
    el.addEventListener('animationend', () => el.remove());
    layer.appendChild(el);
  }

  setAlert(on, text) {
    const key = on ? text || 'alert' : '';
    if (key === this.last.alertText) return;
    this.last.alertText = key;
    const el = this.el.alert;
    if (on) {
      el.textContent = text;
      el.classList.add('is-on');
    } else {
      el.classList.remove('is-on');
      el.textContent = '';
    }
  }

  hideReticleLock() {
    this.el.reticle.classList.remove('is-lock', 'is-energy');
    this.el.reticleLabel.textContent = '瞄准线';
    this.last.reticleCls = '';
    this.last.reticleLabel = '瞄准线';
  }

  toast(msg) {
    const el = this.el.toast;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('is-on'), 2000);
  }

  // ───────────────────────── 每帧 HUD 同步 ─────────────────────────

  updateThreat(game, force) {
    const params = getSpawnParams(game.difficulty, game.score);
    const tier = params.tier;
    const pct = Math.round(params.progress * 100);
    if (!force && tier === this.last.threatTier && Math.abs(pct - this.last.threatPct) < 2) return;
    this.last.threatTier = tier;
    this.last.threatPct = pct;
    for (let i = 0; i < this.threatEls.length; i++) {
      const seg = this.threatEls[i];
      const filled = i < tier || (i === tier && tier >= MAX_TIER);
      const current = i === tier && tier < MAX_TIER;
      seg.classList.toggle('is-on', filled);
      seg.classList.toggle('is-current', current);
      if (current) seg.style.setProperty('--p', Math.max(4, pct) + '%');
    }
    this.el.threatLevel.textContent = 'T' + params.level;
    this.el.threatMul.textContent = '×' + params.speedMul.toFixed(2);
    this.el.threatNext.textContent = tier >= MAX_TIER
      ? '已达最高威胁 T' + params.maxLevel
      : '再得 ' + Math.ceil(params.toNext) + ' 分进入 T' + (params.level + 1);
  }

  updateFrame(game, renderer) {
    const st = game.state;
    if (st !== 'playing') {
      if (this.last.vignette !== 0) {
        this.last.vignette = 0;
        this.el.speedVignette.style.opacity = '0';
      }
      return;
    }
    const p = game.player;

    // 准星位置
    const aim = renderer.project(p.x, 1.28, 20);
    if (aim) {
      this.el.reticle.style.transform = 'translate3d(' + aim.x.toFixed(1) + 'px,' + aim.y.toFixed(1) + 'px,0)';
    } else {
      this.el.reticle.style.transform = 'translate3d(-200px,-200px,0)';
    }

    // 锁定判定
    let lockKind = 0;
    let bestZ = Infinity;
    for (let i = 0; i < game.monsters.length; i++) {
      const m = game.monsters[i];
      if (m.z > 4 && m.z < 88 && Math.abs(m.x - p.x) < m.radius + 0.22 && m.z < bestZ) {
        bestZ = m.z;
        lockKind = 1;
      }
    }
    for (let i = 0; i < game.energies.length; i++) {
      const en = game.energies[i];
      if (en.z > 4 && en.z < 88 && Math.abs(en.x - p.x) < 1.42 && en.z < bestZ) {
        bestZ = en.z;
        lockKind = 2;
      }
    }
    const cls = lockKind === 2 ? 'energy' : lockKind === 1 ? 'monster' : '';
    if (cls !== this.last.reticleCls) {
      this.last.reticleCls = cls;
      this.el.reticle.classList.toggle('is-lock', lockKind > 0);
      this.el.reticle.classList.toggle('is-energy', lockKind === 2);
    }
    const label = lockKind === 2 ? '锁定 · 星核' : lockKind === 1 ? '锁定 · 恐龙' : '瞄准线';
    if (label !== this.last.reticleLabel) {
      this.last.reticleLabel = label;
      this.el.reticleLabel.textContent = label;
    }

    // 障碍预警
    let alertText = '';
    let nearZ = Infinity;
    for (let i = 0; i < game.obstacles.length; i++) {
      const o = game.obstacles[i];
      if (o.z > 2 && o.z < 64 && Math.abs(o.x - p.x) < o.halfWidth + 1.35 && o.z < nearZ) {
        nearZ = o.z;
        alertText = '障碍逼近 · 左右闪避';
      }
    }
    this.setAlert(alertText !== '', alertText);

    // 航速
    const kmh = speedToKmh(p.speed);
    const sr = speedRatio(p.speed);
    const fill = Math.round(sr * 1000) / 10;
    if (fill !== this.last.speedFill) {
      this.last.speedFill = fill;
      this.el.speedFill.style.width = fill.toFixed(1) + '%';
      this.el.speedBar.setAttribute('aria-valuenow', String(Math.round(sr * 100)));
    }
    if (kmh !== this.last.kmh) {
      this.last.kmh = kmh;
      this.el.speedValue.textContent = String(kmh);
    }
    const stateLabel = sr >= 0.78 ? '极速' : sr >= 0.48 ? '加速' : sr <= 0.14 ? '缓行' : '巡航';
    if (stateLabel !== this.last.speedState) {
      this.last.speedState = stateLabel;
      this.el.speedState.textContent = stateLabel;
    }
    const vig = Math.round(clamp((sr - 0.5) / 0.5, 0, 1) * 0.72 * 100) / 100;
    if (vig !== this.last.vignette) {
      this.last.vignette = vig;
      this.el.speedVignette.style.opacity = String(vig);
    }

    // 动态威胁与统计
    this.updateThreat(game, false);
    if (game.kills !== this.last.kills) {
      this.last.kills = game.kills;
      this.el.killCount.textContent = String(game.kills);
    }
    if (game.cores !== this.last.cores) {
      this.last.cores = game.cores;
      this.el.coreCount.textContent = String(game.cores);
    }
  }
}

  /* ───────────── 80-main.js ───────────── */
/* ==========================================================================
   逐光 · RIFT RUNNER — 启动、主循环与调试接口
   ========================================================================== */

(function bootRiftRunner() {
  const canvas = document.getElementById('scene');
  const app = document.getElementById('app');
  if (!canvas || !app) return;

  const renderer = new Renderer3D(canvas);
  const world = new World(renderer);
  const effects = new Effects(renderer);
  const audio = new AudioEngine();
  const game = new Game(renderer, world, effects, audio);
  const ui = new UI(game);

  // 应用上次保存的昼夜主题
  const savedTheme = game.prefs.theme === 'night' ? 'night' : 'day';
  game.initTheme(savedTheme);
  ui.setTheme(savedTheme);
  ui.refreshMenu();

  // 减少动态效果偏好
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const applyMotion = () => { game.reduceMotion = !!(mq && mq.matches); };
  applyMotion();
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', applyMotion);
    else if (mq.addListener) mq.addListener(applyMotion);
  }

  // 尺寸自适应
  const resize = () => {
    const w = Math.max(320, window.innerWidth || document.documentElement.clientWidth || 1280);
    const h = Math.max(320, window.innerHeight || document.documentElement.clientHeight || 720);
    renderer.resize(w, h);
  };
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 80));
  resize();

  // 主循环
  let last = performance.now();
  let fps = 60;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.1) dt = 0.1;
    if (dt > 0) fps = fps * 0.95 + (1 / dt) * 0.05;
    game.stats.fps = Math.round(fps);
    const t0 = performance.now();
    game.frame(dt);
    game.render(dt);
    const ms = performance.now() - t0;
    game.stats.drawMs = game.stats.drawMs * 0.9 + ms * 0.1;
  }
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });

  // 对外调试接口（自动化测试与排查问题使用，不影响正常游戏）
  const debug = {
    game, renderer, world, effects, audio, ui,
    models: getModels(),
    share: { SITE_URL, SHARE_CARD, buildShareText, renderShareCard },
    logic: {
      START_SCORE, SCORE_MONSTER, SCORE_ENERGY, PENALTY_OBSTACLE, THREAT_STEP, MAX_TIER,
      DIFFICULTIES, DIFFICULTY_ORDER, THEMES, MONSTER_INFO, LANES,
      BASE_SPEED, MIN_SPEED, MAX_SPEED, SPAWN_Z,
      getThreat, getSpawnParams, applyScoreDelta, rollWaveSize, rollMonsterType,
      stepPlayerPhysics, speedToKmh, speedRatio, clamp, lerp, smoothstep,
    },
    getState() {
      return {
        state: game.state,
        score: game.score,
        difficulty: game.difficulty,
        theme: game.theme,
        themeMix: world.themeMix,
        playerX: game.player.x,
        playerSpeed: game.player.speed,
        playerVx: game.player.vx,
        invuln: game.player.invuln,
        monsters: game.monsters.length,
        energies: game.energies.length,
        obstacles: game.obstacles.length,
        bullets: game.bullets.length,
        kills: game.kills,
        cores: game.cores,
        hits: game.hits,
        elapsed: game.elapsed,
        distance: game.distance,
        params: game.params,
        threat: getThreat(game.score),
        bests: { ...game.bests },
        audio: audio.getDebugState(),
        audioLog: audio.sfxLog.slice(-14),
        stats: { ...game.stats },
        rendererStats: { ...renderer.stats },
        dpr: renderer.dpr,
        overlay: {
          menu: !ui.el.screenMenu.hidden,
          pause: !ui.el.screenPause.hidden,
          over: !ui.el.screenOver.hidden,
          share: ui.share.open,
        },
      };
    },
    spawnMonster(type, x, z, speed) {
      const m = game._createMonster(type || 'raptor', x === undefined ? game.player.x : x, z === undefined ? 20 : z, speed === undefined ? 0.01 : speed);
      m.age = 1;
      m.scale = 1;
      game.monsters.push(m);
      return m;
    },
    spawnEnergy(x, z) {
      const px = x === undefined ? game.player.x : x;
      const e = { x: px, baseX: px, z: z === undefined ? 20 : z, age: 1, scale: 1, animOffset: 0 };
      game.energies.push(e);
      return e;
    },
    spawnObstacle(lane, z, type) {
      const t = type === 'pylon' ? 'pylon' : 'rock';
      const model = t === 'pylon' ? getModels().pylonObstacle : getModels().rockObstacle;
      const laneIdx = lane === undefined ? 1 : lane;
      const o = {
        type: t, model, x: LANES[laneIdx] || 0, z: z === undefined ? 4 : z,
        halfWidth: model.halfWidth, halfDepth: model.halfDepth,
        passed: false, missed: false, whooshed: false,
      };
      game.obstacles.push(o);
      return o;
    },
    setScore(v) {
      game.score = Math.max(0, v | 0);
      ui.last.score = game.score;
      ui.el.scoreValue.textContent = String(game.score);
    },
    clearField() {
      game.monsters.length = 0;
      game.energies.length = 0;
      game.obstacles.length = 0;
      game.bullets.length = 0;
    },
    freezeSpawns(on) {
      game.debugFreeze = !!on;
    },
    makeInvulnerable(sec) {
      game.player.invuln = Math.max(0, sec);
    },
    setNoDamage(on) {
      game.debugNoDamage = !!on;
    },
  };
  window.__RIFT__ = debug;
})();
})();
