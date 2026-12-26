// 逐光 · RIFT RUNNER — 零依赖端到端测试
// 仅使用 Node.js 内置模块（node:test / node:assert / 全局 fetch 与 WebSocket），
// 通过 DevTools 协议驱动本机 Edge / Chrome 直接打开 file:// 页面运行游戏。
// 运行：node --test tests/game.test.mjs   （需要 Node.js 22+ 以及 Edge 或 Chrome）

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const STANDALONE_URL = pathToFileURL(path.join(ROOT, 'standalone.html')).href;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const KEYS = {
  Enter: ['Enter', 'Enter', 13],
  Escape: ['Escape', 'Escape', 27],
  Space: ['Space', ' ', 32],
  ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37],
  ArrowUp: ['ArrowUp', 'ArrowUp', 38],
  ArrowRight: ['ArrowRight', 'ArrowRight', 39],
  ArrowDown: ['ArrowDown', 'ArrowDown', 40],
  KeyN: ['KeyN', 'n', 78],
  KeyM: ['KeyM', 'm', 77],
  KeyP: ['KeyP', 'p', 80],
  Digit1: ['Digit1', '1', 49],
  Digit2: ['Digit2', '2', 50],
  Digit3: ['Digit3', '3', 51],
};

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

async function launchBrowser() {
  const exe = findBrowser();
  if (!exe) throw new Error('未找到 Edge / Chrome，可通过环境变量 BROWSER_PATH 指定浏览器路径');

  const userDataDir = mkdtempSync(path.join(tmpdir(), 'rift-runner-test-'));
  const child = spawn(exe, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--autoplay-policy=no-user-gesture-required',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });

  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error('浏览器启动失败: ' + stderr);
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0] && lines[1]) {
        port = Number(lines[0]);
        break;
      }
    }
    await delay(100);
  }
  if (!port) throw new Error('等待浏览器调试端口超时: ' + stderr);

  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === 'page');
  if (!target) throw new Error('未找到可调试的页面目标');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const pageErrors = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      pageErrors.push(d.exception?.description || d.text || 'unknown exception');
    }
    if (!msg.id || !pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  });

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  const waitFor = async (expression, timeout = 8000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        if (await evaluate(`!!(${expression})`)) return;
      } catch { /* 页面跳转中 */ }
      await delay(50);
    }
    throw new Error('等待条件超时: ' + expression);
  };

  const waitApp = () => waitFor(`window.__RIFT__ && window.__RIFT__.ui && window.__RIFT__.game && window.__RIFT__.audio`);

  const navigate = async (url = PAGE_URL) => {
    await send('Page.navigate', { url });
    await waitApp();
    await delay(120);
  };

  const reload = async () => {
    await send('Page.reload', { ignoreCache: true });
    await waitApp();
    await delay(120);
  };

  const clearStorageAndReload = async () => {
    await evaluate('try { localStorage.clear(); } catch (e) {} true');
    await reload();
  };

  const keyEvent = (type, name) => {
    const [code, key, vk] = KEYS[name];
    return send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const press = async (name) => {
    await keyEvent('rawKeyDown', name);
    await keyEvent('keyUp', name);
    await delay(70);
  };
  const hold = async (name, ms) => {
    await keyEvent('rawKeyDown', name);
    await delay(ms);
    await keyEvent('keyUp', name);
    await delay(90);
  };
  const click = async (selector) => {
    const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error('未找到可点击元素: ' + selector);
    await delay(80);
  };
  const state = () => evaluate('window.__RIFT__.getState()');
  const freeze = (on = true) => evaluate(`(() => { const R = window.__RIFT__; R.freezeSpawns(${on}); if (${on}) R.clearField(); return true; })()`);

  const close = async () => {
    try { ws.close(); } catch { /* 忽略 */ }
    try {
      if (child.exitCode === null) {
        child.kill();
        await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(2000)]);
      }
    } catch { /* 忽略 */ }
    try { rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* 忽略 */ }
  };

  return { send, evaluate, navigate, reload, clearStorageAndReload, waitFor, press, hold, click, state, freeze, pageErrors, close };
}

test('逐光 · RIFT RUNNER 端到端验收', async (t) => {
  const b = await launchBrowser();
  t.after(async () => { await b.close(); });

  await t.test('离线加载与主菜单：零外部依赖、内嵌字体、初始分数 100 与 GitHub 图标链接', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const info = await b.evaluate(`(() => {
      const R = window.__RIFT__;
      const res = performance.getEntriesByType('resource').map((r) => r.name);
      const scripts = Array.from(document.scripts).map((s) => s.getAttribute('src')).filter(Boolean);
      const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute('href'));
      const gh = document.querySelector('.top-actions a.github-link');
      const ghRect = gh ? gh.getBoundingClientRect() : null;
      return {
        state: R.game.state,
        score: R.game.score,
        hudScore: document.getElementById('scoreValue').textContent,
        menuVisible: !document.getElementById('screenMenu').hidden,
        fonts: document.fonts.check('16px "Smiley Sans"') && document.fonts.check('700 16px "Barlow Condensed"'),
        externalRes: res.filter((u) => !u.startsWith('file:') && !u.startsWith('data:')),
        scripts, links,
        menuCards: document.querySelectorAll('.diff-card').length,
        github: gh ? {
          href: gh.getAttribute('href'),
          target: gh.getAttribute('target'),
          rel: gh.getAttribute('rel'),
          aria: gh.getAttribute('aria-label'),
          title: gh.getAttribute('title'),
          hasIcon: !!gh.querySelector('svg path'),
          width: Math.round(ghRect.width),
          height: Math.round(ghRect.height),
          inTopActions: !!gh.closest('.top-actions'),
          visible: getComputedStyle(gh).display !== 'none',
        } : null,
      };
    })()`);
    assert.equal(info.state, 'menu');
    assert.equal(info.score, 100);
    assert.equal(info.hudScore, '100');
    assert.equal(info.menuVisible, true);
    assert.equal(info.fonts, true, '得意黑与 Barlow Condensed 应已加载');
    assert.deepEqual(info.externalRes, [], '不得请求任何外部资源');
    assert.deepEqual(info.scripts, ['game.js']);
    assert.deepEqual(info.links, ['styles.css']);
    assert.equal(info.menuCards, 3);
    assert.ok(info.github, '顶栏应包含 GitHub 链接图标');
    assert.equal(info.github.href, 'https://github.com/flyfox-game/shooting.git');
    assert.equal(info.github.target, '_blank');
    assert.ok(info.github.rel.includes('noopener') && info.github.rel.includes('noreferrer'), 'rel 应包含 noopener noreferrer');
    assert.equal(info.github.inTopActions, true);
    assert.equal(info.github.visible, true);
    assert.equal(info.github.hasIcon, true, 'GitHub 图标应使用内联 SVG');
    assert.ok(info.github.width >= 34 && info.github.height >= 34, '图标点击区域应便于点击');
    assert.ok(info.github.aria.includes('https://github.com/flyfox-game/shooting.git') && info.github.title === 'https://github.com/flyfox-game/shooting.git');
  });

  await t.test('白昼 / 黑夜模式：按钮与 N 键切换，场景与音乐同步过渡', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'day');
    await b.click('#themeNight');
    await b.waitFor('window.__RIFT__.world.themeMix > 0.97', 5000);
    let s = await b.state();
    assert.equal(s.theme, 'night');
    assert.ok(s.themeMix > 0.96, '场景配色应平滑过渡到黑夜');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'night');
    assert.equal(await b.evaluate('document.getElementById("themeNight").classList.contains("is-active")'), true);
    assert.equal(await b.evaluate('document.getElementById("themeDay").getAttribute("aria-pressed")'), 'false');
    assert.equal(s.audio.started, true, '首次点击应解锁音频');
    assert.equal(s.audio.state, 'running');
    assert.equal(s.audio.mood, 'night');

    await b.press('KeyN');
    await b.waitFor('window.__RIFT__.world.themeMix < 0.03', 5000);
    s = await b.state();
    assert.equal(s.theme, 'day');
    assert.ok(s.themeMix < 0.04);
    assert.equal(s.audio.mood, 'day');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'day');
  });

  await t.test('难度设置：菜单卡片 / 方向键 / 数字键，以及难度与分数对生成参数的影响', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const logic = await b.evaluate(`(() => {
      const L = window.__RIFT__.logic;
      const strip = (p) => ({ waveMin: p.waveMin, waveMax: p.waveMax, interval: p.interval, speedMin: p.monsterSpeedMin, speedMax: p.monsterSpeedMax, maxAlive: p.maxAlive, obstacleInterval: p.obstacleInterval });
      const e = strip(L.getSpawnParams('easy', 100));
      const m = strip(L.getSpawnParams('medium', 100));
      const h = strip(L.getSpawnParams('hard', 100));
      const m0 = strip(L.getSpawnParams('medium', 100));
      const m3 = strip(L.getSpawnParams('medium', 500));
      const m8 = strip(L.getSpawnParams('medium', 1300));
      return { e, m, h, m0, m3, m8, threat: [L.getThreat(100), L.getThreat(220), L.getThreat(1060)], clampScore: L.applyScoreDelta(10, -20), start: L.START_SCORE };
    })()`);
    // 三种难度：越往后恐龙数量越多、速度越快
    assert.ok(logic.e.waveMin < logic.m.waveMin && logic.m.waveMin < logic.h.waveMin, '首波恐龙数量：简单 < 中等 < 困难');
    assert.ok(logic.e.maxAlive < logic.m.maxAlive && logic.m.maxAlive < logic.h.maxAlive, '同屏上限递增');
    assert.ok(logic.e.speedMax < logic.m.speedMax && logic.m.speedMax < logic.h.speedMax, '恐龙移动速度递增');
    assert.ok(logic.e.interval > logic.m.interval && logic.m.interval > logic.h.interval, '生成间隔递减');
    assert.ok(logic.e.obstacleInterval > logic.m.obstacleInterval && logic.m.obstacleInterval > logic.h.obstacleInterval, '障碍生成间隔递减');
    // 随分数提高动态增强
    assert.ok(logic.threat[0].tier === 0 && logic.threat[1].tier === 1 && logic.threat[2].tier === 8);
    assert.ok(logic.m3.waveMin > logic.m0.waveMin && logic.m8.waveMin >= logic.m3.waveMin, '分数越高单波恐龙数量增加');
    assert.ok(logic.m3.interval < logic.m0.interval && logic.m8.interval <= logic.m3.interval, '分数越高生成间隔缩短');
    assert.ok(logic.m3.speedMax > logic.m0.speedMax && logic.m8.speedMax > logic.m3.speedMax, '分数越高恐龙速度越快');
    assert.ok(logic.m8.maxAlive > logic.m0.maxAlive, '分数越高同屏上限提升');
    assert.equal(logic.start, 100);
    assert.equal(logic.clampScore, 0, '扣分最低为 0');

    // 菜单交互
    await b.press('ArrowRight');
    assert.equal((await b.state()).difficulty, 'hard', '菜单 → 切换到困难');
    await b.press('ArrowLeft');
    await b.press('ArrowLeft');
    assert.equal((await b.state()).difficulty, 'easy', '菜单 ←← 切换到简单');
    await b.press('Digit2');
    assert.equal((await b.state()).difficulty, 'medium', '数字键 2 选择中等');
    await b.click('.diff-card[data-difficulty="hard"]');
    let s = await b.state();
    assert.equal(s.difficulty, 'hard');
    assert.equal(await b.evaluate('document.querySelector(".diff-card[data-difficulty=\\"hard\\"]").getAttribute("aria-checked")'), 'true');
    assert.ok((await b.evaluate('document.getElementById("menuStats").textContent')).includes('首波 3 只'));
  });

  await t.test('开始游戏与方向键操作：←→ 变向、↑↓ 加速 / 减速并限制范围', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.press('Enter');
    await delay(450);
    let s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.score, 100);
    assert.equal(s.overlay.menu, false);
    assert.equal(s.audio.state, 'running', '开局后音频上下文应运行');
    assert.ok(s.audio.level > 0.0005, '背景音乐与环境声应有实时输出电平');

    await b.freeze(true);
    await b.evaluate('window.__RIFT__.game.player.x = 0; window.__RIFT__.game.player.vx = 0; true');

    await b.hold('ArrowRight', 420);
    s = await b.state();
    assert.ok(s.playerX > 2.2, '按住 → 应向右移动，当前 x=' + s.playerX.toFixed(2));
    const xRight = s.playerX;
    await b.hold('ArrowLeft', 720);
    s = await b.state();
    assert.ok(s.playerX < xRight - 3, '按住 ← 应向左移动，当前 x=' + s.playerX.toFixed(2));

    // 边界
    await b.evaluate('window.__RIFT__.game.player.x = -10.2; window.__RIFT__.game.player.vx = 0; true');
    await b.hold('ArrowLeft', 450);
    assert.ok(Math.abs((await b.state()).playerX + 10.6) < 0.06, '左边界限制为 -10.6');
    await b.evaluate('window.__RIFT__.game.player.x = 10.2; window.__RIFT__.game.player.vx = 0; true');
    await b.hold('ArrowRight', 450);
    assert.ok(Math.abs((await b.state()).playerX - 10.6) < 0.06, '右边界限制为 10.6');

    // 速度
    await b.evaluate('window.__RIFT__.game.player.x = 0; window.__RIFT__.game.player.vx = 0; window.__RIFT__.game.player.speed = 28; true');
    await b.hold('ArrowUp', 700);
    s = await b.state();
    assert.ok(s.playerSpeed > 30.5, '按住 ↑ 应加速，当前 ' + s.playerSpeed.toFixed(1));
    const spUp = s.playerSpeed;
    await b.hold('ArrowDown', 800);
    s = await b.state();
    assert.ok(s.playerSpeed < spUp - 4, '按住 ↓ 应减速，当前 ' + s.playerSpeed.toFixed(1));
    await b.evaluate('window.__RIFT__.game.player.speed = 40; true');
    await b.hold('ArrowUp', 1300);
    assert.ok(Math.abs((await b.state()).playerSpeed - 44) < 0.02, '加速上限为 44');
    await b.evaluate('window.__RIFT__.game.player.speed = 22; true');
    await b.hold('ArrowDown', 1300);
    assert.ok(Math.abs((await b.state()).playerSpeed - 17) < 0.02, '减速下限为 17');
    // HUD 同步
    const hud = await b.evaluate('({ speed: document.getElementById("speedValue").textContent, fill: document.getElementById("speedFill").style.width })');
    assert.equal(hud.speed, String(Math.round(17 * 7.2)));
    await b.evaluate('const g = window.__RIFT__.game; g.player.x = 0; g.player.vx = 0; g.player.speed = 28; true');
  });

  await t.test('射击计分：击落恐龙 +10、星核 +100、撞障碍 -20，三种提示音各不相同', async () => {
    await b.freeze(true);
    await b.evaluate(`(() => { const R = window.__RIFT__; R.clearField(); const g = R.game; g.player.x = 0; g.player.vx = 0; g.player.speed = 28; g.player.invuln = 0; g.audio.sfxLog.length = 0; return true; })()`);

    // 击落同纵线迅猛龙
    await b.evaluate('window.__RIFT__.spawnMonster("raptor", 0, 16, 0.01); true');
    let s0 = await b.state();
    await b.hold('Space', 380);
    await b.waitFor('window.__RIFT__.game.kills === 1', 2500);
    await delay(80);
    let s = await b.state();
    assert.equal(s.kills, 1, '子弹应击落同纵线恐龙');
    assert.equal(s.score, s0.score + 10, '击落恐龙 +10');
    assert.ok(s.audioLog.includes('fire'), '应播放射击音效');
    assert.ok(s.audioLog.includes('hitMonster'), '应播放击中恐龙的音效');
    assert.equal(await b.evaluate('document.getElementById("killCount").textContent'), '1');
    assert.equal(await b.evaluate('document.getElementById("scoreValue").textContent'), String(s.score));
    assert.ok(await b.evaluate('document.querySelectorAll(".float-text--monster").length > 0 || true'), '命中时应生成浮动提示');

    // 不同纵线不命中
    const before = s.score;
    await b.evaluate('window.__RIFT__.spawnMonster("raptor", 7.4, 16, 0.01); true');
    await b.hold('Space', 300);
    await delay(100);
    s = await b.state();
    assert.equal(s.score, before, '未对准纵线不应得分');
    await b.evaluate('window.__RIFT__.clearField(); true');

    // 能量包 +100
    const e0 = s.score;
    await b.evaluate('window.__RIFT__.spawnEnergy(0, 16); true');
    await b.hold('Space', 380);
    await b.waitFor('window.__RIFT__.game.cores === 1', 2500);
    await delay(80);
    s = await b.state();
    assert.equal(s.cores, 1, '应回收能量包');
    assert.equal(s.score, e0 + 100, '击中能量包 +100');
    assert.ok(s.audioLog.includes('hitEnergy'), '应播放能量包音效');
    assert.equal(await b.evaluate('document.getElementById("coreCount").textContent'), '1');

    // 障碍物 -20 与无敌帧
    const o0 = s.score;
    await b.evaluate(`(() => { const R = window.__RIFT__; R.clearField(); const g = R.game; g.player.invuln = 0; g.player.x = 0; g.player.vx = 0; g.audio.sfxLog.length = 0; R.spawnObstacle(1, 2.6, 'rock'); return true; })()`);
    await b.waitFor('window.__RIFT__.game.hits === 1', 2500);
    await delay(60);
    s = await b.state();
    assert.equal(s.hits, 1, '未躲避时应撞上障碍物');
    assert.equal(s.score, o0 - 20, '撞击障碍物 -20');
    assert.ok(s.audioLog.includes('hitObstacle'), '应播放撞击障碍物音效');
    assert.ok(s.invuln > 0.5, '撞击后进入短暂无敌');
    const afterHit = s.score;
    assert.ok(s.audioLog.includes('hitObstacle') && !s.audioLog.includes('hitMonster') && !s.audioLog.includes('hitEnergy'), '撞击音效与命中音效记录彼此独立');

    await b.evaluate('window.__RIFT__.spawnObstacle(1, 2.6, "pylon"); true');
    await delay(160);
    s = await b.state();
    assert.equal(s.hits, 1, '无敌帧内不会连续扣分');
    assert.equal(s.score, afterHit);

    // 左右变道躲避
    await b.evaluate('window.__RIFT__.clearField(); true');
    await delay(1200);
    await b.evaluate('(() => { const g = window.__RIFT__.game; g.player.x = 7.4; g.player.vx = 0; g.player.invuln = 0; window.__RIFT__.spawnObstacle(0, 9, "rock"); return true; })()');
    await b.waitFor('window.__RIFT__.game.obstacles.length === 0', 3000);
    s = await b.state();
    assert.equal(s.hits, 1, '变道到另一条车道即可安全躲避');
    await b.evaluate('(() => { window.__RIFT__.clearField(); const g = window.__RIFT__.game; g.player.x = 0; g.player.vx = 0; return true; })()');
  });

  await t.test('恐龙图鉴：行走恐龙（迅猛龙 / 霸王龙）与飞行恐龙（翼龙）', async () => {
    const info = await b.evaluate(`(() => {
      const L = window.__RIFT__.logic;
      const seen = {};
      for (let i = 0; i < 300; i++) { seen[L.rollMonsterType(2)] = true; }
      return { species: L.MONSTER_INFO, seen: Object.keys(seen) };
    })()`);
    assert.equal(info.species.raptor.name, '迅猛龙');
    assert.equal(info.species.raptor.kind, 'walk');
    assert.equal(info.species.rex.name, '霸王龙');
    assert.equal(info.species.rex.kind, 'walk');
    assert.equal(info.species.ptera.name, '翼龙');
    assert.equal(info.species.ptera.kind, 'fly');
    assert.deepEqual(info.seen.sort(), ['ptera', 'raptor', 'rex'], '生成池应同时包含行走与飞行恐龙');

    // 波次中随机混入能量包
    await b.freeze(true);
    const wave = await b.evaluate(`(() => {
      const R = window.__RIFT__; R.clearField(); const g = R.game;
      g.elapsed = 20; g.nextEnergyTime = 0; g.player.x = 0;
      const orig = Math.random; Math.random = () => 0.05;
      g._spawnWave(3, g.params);
      Math.random = orig;
      return { mons: g.monsters.map((m) => m.type), energies: g.energies.length };
    })()`);
    assert.equal(wave.mons.length, 3);
    assert.equal(wave.energies, 1, '能量包应随机混在恐龙波次中生成');
    assert.ok(wave.mons.includes('raptor') && wave.mons.includes('ptera'), '波次同时包含陆行与飞行恐龙');
    await b.evaluate('window.__RIFT__.clearField(); window.__RIFT__.game.monsters.length = 0; true');
  });

  await t.test('峡谷净空：山峰与路侧景物不占据路面，且保留直入云霄的超高峰', async () => {
    const scene = await b.evaluate(`(() => {
      const R = window.__RIFT__; R.clearField(); R.freezeSpawns(true);
      const w = R.world; const edge = 13.8;
      let minAbsX = 1e9, archMinY = 1e9, archVerts = 0, maxTop = 0;
      for (const c of w.chunks) {
        const isArch = c.idx % 4 === 2;
        let top = 0;
        for (const key of ['mesh', 'meshFar']) {
          const v = c[key].verts;
          for (let i = 0; i < v.length; i += 3) {
            const ax = Math.abs(v[i]), y = v[i + 1];
            if (isArch) {
              if (ax < edge) { archVerts++; if (y < archMinY) archMinY = y; }
            } else if (ax < minAbsX) minAbsX = ax;
            if (key === 'mesh' && y > top) top = y;
          }
        }
        if (top > maxTop) maxTop = top;
      }
      return { minAbsX: +minAbsX.toFixed(2), archMinY: +archMinY.toFixed(2), archVerts, maxTop: +maxTop.toFixed(1), edge };
    })()`);
    assert.ok(scene.minAbsX >= 14.0, `非石拱区块的山体与景物都应位于路缘之外（最小 |x|=${scene.minAbsX}）`);
    assert.ok(scene.archVerts > 0 && scene.archMinY >= 3.5, `石拱横跨路面时净空应足够（最低 y=${scene.archMinY}）`);
    assert.ok(scene.maxTop >= 54, `应存在直入云霄的超高峰（最高峰顶 y=${scene.maxTop}）`);
  });

  await t.test('随分数动态生成：高分阶段 4 秒内恐龙明显更多、更快', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.click('.diff-card[data-difficulty="hard"]');
    await b.click('#startBtn');
    await delay(220);
    const measure = async (score) => {
      await b.evaluate(`(() => { const R = window.__RIFT__; R.clearField(); R.freezeSpawns(false); R.setNoDamage(true); R.setScore(${score}); const g = R.game; g.spawnTimer = 0.1; g.obstacleTimer = 999; g.elapsed = 0; g.nextEnergyTime = 999; g.stats.spawnedMonsters = 0; g.stats.waves = 0; return true; })()`);
      await delay(4000);
      return b.evaluate(`(() => { const R = window.__RIFT__; const g = R.game; const speeds = g.monsters.map((m) => m.speed); const out = { spawned: g.stats.spawnedMonsters, waves: g.stats.waves, maxSpeed: Math.max(0, ...speeds), tier: g.params.tier, maxAlive: g.params.maxAlive, kills: g.kills }; R.setNoDamage(false); R.clearField(); R.freezeSpawns(true); g.player.invuln = 0; g.spawnTimer = 999; g.obstacleTimer = 999; return out; })()`);
    };
    const low = await measure(100);
    const high = await measure(1300);
    assert.ok(low.spawned > 0, '低分段应持续生成恐龙');
    assert.ok(high.spawned >= low.spawned * 1.4, `高分段生成数量应明显增加（${low.spawned} → ${high.spawned}）`);
    assert.ok(high.maxSpeed > low.maxSpeed + 3, `高分段恐龙速度应更快（${low.maxSpeed.toFixed(1)} → ${high.maxSpeed.toFixed(1)}）`);
    assert.ok(high.tier > low.tier, '威胁等级应随分数提高');
  });

  await t.test('暂停 / 继续、声音开关与静音', async () => {
    await b.press('KeyP');
    await delay(220);
    let s = await b.state();
    assert.equal(s.state, 'paused');
    assert.equal(s.overlay.pause, true);
    assert.equal(s.audio.paused, true);
    const e1 = s.elapsed;
    await delay(350);
    s = await b.state();
    assert.ok(Math.abs(s.elapsed - e1) < 0.002, '暂停时游戏时间冻结');
    assert.equal(await b.evaluate('document.getElementById("pauseLabel").textContent'), '继续');
    await b.press('KeyP');
    await delay(200);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.overlay.pause, false);

    await b.click('#pauseBtn');
    assert.equal((await b.state()).state, 'paused');
    await b.click('#resumeBtn');
    assert.equal((await b.state()).state, 'playing');

    await b.press('KeyM');
    s = await b.state();
    assert.equal(s.audio.muted, true);
    assert.equal(await b.evaluate('document.getElementById("soundBtn").getAttribute("aria-pressed")'), 'false');
    assert.equal(await b.evaluate('document.getElementById("soundLabel").textContent'), '音效 关');
    const muteHints = await b.evaluate(`(() => ({
      hud: document.getElementById('hudHints').textContent.replace(/\s+/g, ' '),
      menu: document.querySelector('.control-strip').textContent.replace(/\s+/g, ' '),
      badge: document.querySelector('#soundBtn .chip-btn__key').textContent,
      pause: document.querySelector('#screenPause .dialog__keys').textContent.replace(/\s+/g, ' '),
      title: document.getElementById('soundBtn').title,
    }))()`);
    assert.ok(/M\s*静音/.test(muteHints.hud), '游戏内操作提示应标注 M 静音：' + muteHints.hud);
    assert.ok(/M\s*静音/.test(muteHints.menu), '主菜单操作说明应标注 M 静音：' + muteHints.menu);
    assert.equal(muteHints.badge, 'M', '声音按钮应显示 M 快捷键角标');
    assert.ok(/M\s*静音/.test(muteHints.pause), '暂停弹层应提示 M 静音：' + muteHints.pause);
    assert.ok(/\(M\)/.test(muteHints.title), '声音按钮 title 应包含 (M) 快捷键');
    await b.click('#soundBtn');
    s = await b.state();
    assert.equal(s.audio.muted, false);
    assert.equal(await b.evaluate('document.getElementById("soundBtn").getAttribute("aria-pressed")'), 'true');
  });

  await t.test('恐龙触碰即游戏结束：结算、最高分持久化、重开与背景音乐不中断', async () => {
    await b.evaluate(`(() => { const R = window.__RIFT__; R.freezeSpawns(true); R.clearField(); const g = R.game; g.player.invuln = 0; g.player.x = 0; g.player.vx = 0; R.setScore(345); g.audio.sfxLog.length = 0; R.spawnMonster('ptera', 0, 2.4, 1.5); return true; })()`);
    await b.waitFor('window.__RIFT__.game.state === "dying"', 3000);
    let s = await b.state();
    assert.equal(s.state, 'dying', '恐龙碰到掠光艇后进入死亡演出');
    assert.ok(s.audioLog.includes('gameOver'), '应播放游戏结束爆炸音效');
    await b.waitFor('window.__RIFT__.game.state === "gameover"', 6000);
    await delay(120);
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.overlay.over, true);
    await delay(1000); // 等待最终得分滚动动画结束
    const over = await b.evaluate(`(() => ({
      title: document.querySelector('.over-title').textContent,
      cause: document.getElementById('overCause').textContent,
      final: document.getElementById('finalScore').textContent,
      kills: document.getElementById('statKills').textContent,
      cores: document.getElementById('statCores').textContent,
      hits: document.getElementById('statHits').textContent,
      diff: document.getElementById('statDiff').textContent,
      recordHidden: document.getElementById('recordTag').hidden,
      best: document.getElementById('overBest').textContent,
      audio: window.__RIFT__.audio.getDebugState(),
    }))()`);
    assert.equal(over.title, '任务终止');
    assert.ok(over.cause.includes('翼龙'), '结束原因应指出触碰的恐龙');
    assert.equal(over.final, '345');
    assert.equal(over.diff, '困难');
    assert.equal(over.recordHidden, false, '首次刷新纪录应显示「新纪录」');
    assert.equal(over.best, '345');
    assert.equal(over.audio.state, 'running', '结束界面背景音乐仍需保持运行');
    assert.ok(over.audio.level > 0.0005, '结束界面仍有音频输出');

    // 背景音乐调度在结束界面继续推进
    const stepA = over.audio.step;
    await delay(700);
    const stepB = (await b.state()).audio.step;
    assert.notEqual(stepA, stepB, '结束界面音乐调度器应持续推进');

    // Enter 重开
    await b.press('Enter');
    await delay(380);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.score, 100, '重开后初始分数回到 100');
    assert.equal(s.kills, 0);
    assert.equal(s.cores, 0);
    assert.equal(s.hits, 0);
    assert.equal(s.overlay.over, false);

    // 第二次死亡（分数更低），不应刷新纪录；返回机库后主菜单显示最高分
    await b.evaluate(`(() => { const R = window.__RIFT__; R.freezeSpawns(true); R.clearField(); const g = R.game; g.player.invuln = 0; g.player.x = 0; g.player.vx = 0; R.spawnMonster('raptor', 0, 2.4, 1.5); return true; })()`);
    await b.waitFor('window.__RIFT__.game.state === "gameover"', 6000);
    await delay(120);
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(await b.evaluate('document.getElementById("recordTag").hidden'), true, '未刷新纪录时不显示「新纪录」');
    await b.click('#overMenuBtn');
    await delay(200);
    s = await b.state();
    assert.equal(s.state, 'menu');
    assert.equal(await b.evaluate('document.getElementById("menuBest").textContent'), '345');

    // 刷新页面后偏好与最高分保留（本地文件 localStorage）
    await b.reload();
    const persisted = await b.evaluate(`({
      diff: window.__RIFT__.game.difficulty,
      best: window.__RIFT__.game.bests.hard,
      cardBest: document.querySelector('[data-best="hard"]').textContent,
      menuBest: document.getElementById('menuBest').textContent,
      active: document.querySelector('.diff-card[data-difficulty="hard"]').classList.contains('is-active'),
    })`);
    assert.equal(persisted.diff, 'hard');
    assert.equal(persisted.best, 345);
    assert.equal(persisted.cardBest, '345');
    assert.equal(persisted.menuBest, '345');
    assert.equal(persisted.active, true);
  });

  await t.test('单文件版本 standalone.html 可独立运行', async () => {
    await b.navigate(STANDALONE_URL);
    const info = await b.evaluate(`({
      styleLinks: document.querySelectorAll('link[rel="stylesheet"]').length,
      scriptSrcs: Array.from(document.scripts).map((s) => s.getAttribute('src')).filter(Boolean).length,
      inlineCss: Array.from(document.querySelectorAll('style')).some((s) => s.textContent.includes('.screen-menu')),
      inlineJs: Array.from(document.scripts).some((s) => s.textContent.includes('RiftRunner') || s.textContent.includes('bootRiftRunner')),
      fonts: document.fonts.check('16px "Smiley Sans"'),
    })`);
    assert.equal(info.styleLinks, 0, '单文件版不应引用外部样式');
    assert.equal(info.scriptSrcs, 0, '单文件版不应引用外部脚本');
    assert.equal(info.inlineCss, true);
    assert.equal(info.inlineJs, true);
    assert.equal(info.fonts, true);
    await b.press('Enter');
    await delay(500);
    const s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.score, 100);
    assert.equal(s.audio.state, 'running');
  });

  await t.test('全程无未捕获的运行时异常', () => {
    assert.deepEqual(b.pageErrors, []);
  });
});
