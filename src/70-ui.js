/* ==========================================================================
   逐光 · RIFT RUNNER — 界面交互、HUD 同步、键鼠与触屏输入
   ========================================================================== */

const KEY_ACTIONS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'fire',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

const PREVENT_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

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
      if (code === 'KeyP' || code === 'Escape') {
        ev.preventDefault();
        if (!ev.repeat) {
          this.audio.playClick();
          g.setPaused(false);
        }
      } else if ((code === 'Enter' || code === 'NumpadEnter') && !ev.repeat) {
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
      if ((code === 'Enter' || code === 'NumpadEnter') && !ev.repeat) {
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
  }

  // ───────────────────────── 游戏事件回调 ─────────────────────────

  onGameStart(game) {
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
