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
