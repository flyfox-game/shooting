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
