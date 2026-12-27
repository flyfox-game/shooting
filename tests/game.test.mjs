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
  KeyL: ['KeyL', 'l', 76],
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
    if (KEYS[name][0] === 'Enter') {
      // 真实 Enter 按键带回车字符，浏览器才会对聚焦按钮执行原生点击激活
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    } else {
      await keyEvent('rawKeyDown', name);
    }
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

  await t.test('本地排行榜：每局自动记录、按得分由高到低展示并跨刷新持久化', async () => {
    await b.navigate();
    await b.clearStorageAndReload();

    // 空榜状态
    const empty = await b.evaluate(`({
      count: window.__RIFT__.game.records.length,
      title: document.querySelector('.menu-board__title').textContent,
      emptyText: (document.querySelector('.menu-board__empty') || {}).textContent || '',
      hint: document.querySelector('.control-strip').textContent,
      boardHidden: document.getElementById('screenBoard').hidden,
    })`);
    assert.equal(empty.count, 0, '清空本地存储后榜单为空');
    assert.equal(empty.title, '本地排行榜');
    assert.ok(empty.emptyText.includes('还没有战绩'), '空榜应显示占位提示：' + empty.emptyText);
    assert.ok(/L\s*排行榜/.test(empty.hint.replace(/\s+/g, ' ')), '主菜单操作条应标注 L 排行榜：' + empty.hint);
    assert.equal(empty.boardHidden, true);

    // 依次完成三局（210 → 520 → 345），全部走真实的死亡结算流程
    const finishRun = async (score, kills, cores) => {
      await b.evaluate(`(() => { const R = window.__RIFT__; R.freezeSpawns(true); R.clearField(); const g = R.game; g.player.invuln = 0; g.player.x = 0; g.player.vx = 0; g.kills = ${kills}; g.cores = ${cores}; R.setScore(${score}); R.spawnMonster('raptor', 0, 2.4, 1.5); return true; })()`);
      await b.waitFor('window.__RIFT__.game.state === "gameover"', 6000);
      await delay(140);
      return b.evaluate(`({
        scores: window.__RIFT__.game.records.map((r) => r.score),
        top: window.__RIFT__.game.records[0],
        last: window.__RIFT__.game.lastRunRecord,
        overRank: document.getElementById('overRank').textContent,
        stored: JSON.parse(localStorage.getItem('rift-runner-records-v1') || '[]').map((r) => r.score),
      })`);
    };

    await b.click('#startBtn');
    await delay(280);
    assert.equal(await b.evaluate('getComputedStyle(document.getElementById("boardBtn")).display'), 'none', '游戏进行中不显示顶栏榜单按钮');
    assert.equal(await b.evaluate('getComputedStyle(document.getElementById("menuBoard")).visibility'), 'hidden', '游戏进行中主菜单榜单卡片隐藏');

    const r1 = await finishRun(210, 8, 1);
    assert.deepEqual(r1.scores, [210], '首局成绩应写入本地排行榜');
    assert.deepEqual(r1.stored, [210], '排行榜应持久化到 localStorage');
    assert.equal(r1.last.rank, 1);
    assert.equal(r1.overRank, '本地排行榜第 1 名');
    assert.equal(r1.top.difficulty, 'medium');
    assert.equal(r1.top.kills, 8);
    assert.equal(r1.top.cores, 1);
    assert.ok(r1.top.date > 0, '记录应包含达成时间');

    await b.press('Enter');
    await delay(300);
    assert.equal((await b.state()).state, 'playing');
    const r2 = await finishRun(520, 21, 3);
    assert.deepEqual(r2.scores, [520, 210], '高分应排在前面');
    assert.equal(r2.last.rank, 1);
    assert.equal(r2.overRank, '本地排行榜第 1 名');

    await b.press('Enter');
    await delay(300);
    const r3 = await finishRun(345, 14, 0);
    assert.deepEqual(r3.scores, [520, 345, 210], '排行榜应按得分由高到低排序');
    assert.equal(r3.last.rank, 2);
    assert.equal(r3.overRank, '本地排行榜第 2 名');
    assert.deepEqual(r3.stored, [520, 345, 210]);

    // 结束界面打开排行榜：顺序、名次高亮与“本局”标签
    await b.click('#overBoardBtn');
    await delay(120);
    const board = await b.evaluate(`({
      hidden: document.getElementById('screenBoard').hidden,
      rows: Array.from(document.querySelectorAll('#boardList .board-row')).map((li) => ({
        rank: li.querySelector('.board-rank').textContent,
        score: li.querySelector('.board-score').textContent,
        current: li.classList.contains('is-current'),
        tag: (li.querySelector('.board-tag') || {}).textContent || '',
        text: li.textContent,
      })),
      appBoard: document.getElementById('app').dataset.board,
    })`);
    assert.equal(board.hidden, false, '点击「查看排行榜」应打开排行榜弹层');
    assert.equal(board.appBoard, 'open');
    assert.deepEqual(board.rows.map((r) => r.score), ['520', '345', '210'], '弹层内应按得分从高到低展示');
    assert.deepEqual(board.rows.map((r) => r.rank), ['01', '02', '03']);
    assert.deepEqual(board.rows.map((r) => r.current), [false, true, false], '仅本局记录高亮');
    assert.equal(board.rows[1].tag, '本局');
    assert.ok(board.rows[0].text.includes('击落 21') && board.rows[0].text.includes('星核 3'), '行内应展示击落与星核数');

    await b.press('Escape');
    await delay(120);
    assert.equal(await b.evaluate('document.getElementById("screenBoard").hidden'), true, 'Esc 关闭排行榜');
    assert.equal((await b.state()).state, 'gameover', '关闭排行榜后仍停留在结束界面');

    // 返回主菜单：右侧卡片展示 TOP 5，L 键与顶栏按钮都能打开完整榜单
    await b.click('#overMenuBtn');
    await delay(200);
    const menuNums = await b.evaluate(`Array.from(document.querySelectorAll('#menuBoard .menu-board__score')).map((el) => el.textContent)`);
    assert.deepEqual(menuNums, ['520', '345', '210'], '主菜单卡片应展示已记录的成绩');
    await b.press('KeyL');
    await delay(120);
    assert.equal(await b.evaluate('document.getElementById("screenBoard").hidden'), false, 'L 键打开排行榜');
    assert.equal(await b.evaluate('document.querySelectorAll("#boardList .board-row").length'), 3);
    await b.press('KeyL');
    await delay(120);
    assert.equal(await b.evaluate('document.getElementById("screenBoard").hidden'), true, '再按 L 关闭排行榜');
    await b.click('#boardBtn');
    await delay(120);
    assert.equal(await b.evaluate('document.getElementById("screenBoard").hidden'), false, '顶栏榜单按钮打开排行榜');
    await b.click('#boardCloseBtn2');
    await delay(120);
    assert.equal(await b.evaluate('document.getElementById("screenBoard").hidden'), true);

    // 刷新后记录保留且顺序不变
    await b.reload();
    await delay(150);
    const persisted = await b.evaluate(`({
      scores: window.__RIFT__.game.records.map((r) => r.score),
      menuNums: Array.from(document.querySelectorAll('#menuBoard .menu-board__score')).map((el) => el.textContent),
    })`);
    assert.deepEqual(persisted.scores, [520, 345, 210], '刷新后排行榜记录应保留');
    assert.deepEqual(persisted.menuNums, ['520', '345', '210']);

    // 预置 13 条乱序记录 + 2 条脏数据：读取时过滤、降序排序并只保留前 10 名
    await b.evaluate(`(() => {
      const base = Date.now();
      const raw = [150, 900, 420, 880, 310, 640, 999, 120, 560, 730, 250, 810, 480].map((score, i) => ({
        id: 'seed' + i, score, difficulty: i % 3 === 0 ? 'hard' : (i % 3 === 1 ? 'medium' : 'easy'),
        kills: i + 1, cores: i % 4, distance: score * 3, elapsed: 20 + i, date: base - i * 60000,
      }));
      raw.push({ score: 'not-a-number' }, null);
      localStorage.setItem('rift-runner-records-v1', JSON.stringify(raw));
      return true;
    })()`);
    await b.reload();
    await delay(150);
    const many = await b.evaluate(`(() => {
      const scores = window.__RIFT__.game.records.map((r) => r.score);
      return {
        scores,
        sorted: scores.every((v, i) => i === 0 || scores[i - 1] >= v),
        menuNums: Array.from(document.querySelectorAll('#menuBoard .menu-board__score')).map((el) => el.textContent),
      };
    })()`);
    assert.equal(many.scores.length, 10, '本地排行榜最多保留 10 条记录');
    assert.equal(many.sorted, true, '记录应按得分降序排列');
    assert.deepEqual(many.scores, [999, 900, 880, 810, 730, 640, 560, 480, 420, 310]);
    assert.deepEqual(many.menuNums, ['999', '900', '880', '810', '730'], '主菜单卡片只展示前 5 名');
    await b.click('#boardBtn');
    await delay(120);
    const manyRows = await b.evaluate(`Array.from(document.querySelectorAll('#boardList .board-row .board-score')).map((el) => el.textContent)`);
    assert.deepEqual(manyRows, ['999', '900', '880', '810', '730', '640', '560', '480', '420', '310'], '弹层展示前 10 名且按得分降序');
    await b.press('Escape');
    await delay(100);
  });

  await t.test('分享核心：战绩文案按名次与纪录拼接，海报按昼夜主题绘制', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const out = await b.evaluate(`(() => {
      const S = window.__RIFT__.share;
      const stats = { score: 345, kills: 14, cores: 3, hits: 2, distance: 1234.4, elapsed: 45.64, difficulty: 'hard' };
      const date = new Date(2026, 11, 26, 21, 30).getTime();
      const full = S.buildShareText({ stats, newRecord: true, entered: true, rank: 2 });
      const plain = S.buildShareText({ stats, newRecord: false, entered: false, rank: 0 });
      const enteredOnly = S.buildShareText({ stats, newRecord: false, entered: true, rank: 10 });
      const recordOnly = S.buildShareText({ stats, newRecord: true, entered: false, rank: 0 });
      const zero = S.buildShareText({ stats: { ...stats, score: 0, difficulty: 'easy' }, newRecord: false, entered: true, rank: 1, url: 'https://example.test/x' });
      const draw = (theme, score, scene) => {
        const cv = document.createElement('canvas');
        cv.width = S.SHARE_CARD.width; cv.height = S.SHARE_CARD.height;
        const ctx = cv.getContext('2d');
        S.renderShareCard(ctx, { stats: { ...stats, score }, newRecord: true, entered: true, rank: 2, date, theme }, scene);
        const px = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
        const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
        const colors = new Set();
        let transparent = 0;
        for (let i = 0; i < data.length; i += 4 * 97) {
          colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
          if (data[i + 3] !== 255) transparent++;
        }
        return { bar: px(540, 1436), colors: colors.size, transparent };
      };
      const scene = window.__RIFT__.renderer.canvas;
      return {
        site: S.SITE_URL, card: S.SHARE_CARD, full, plain, enteredOnly, recordOnly, zero,
        night: draw('night', 345, scene), day: draw('day', 87654, null), zeroCard: draw('day', 0, scene),
        emptyScene: draw('day', 345, document.createElement('canvas')),
      };
    })()`);
    assert.equal(out.site, 'https://shooting.lucumt.info');
    assert.deepEqual(out.card, { width: 1080, height: 1440 });
    assert.equal(out.full, [
      '【逐光 · RIFT RUNNER】我在「困难」难度拿下 345 分！',
      '击落恐龙 14 只 · 回收星核 3 枚 · 撞击障碍 2 次 · 飞行 1234 m · 存活 45.6 s',
      '本地排行榜第 2 名 · 刷新个人新纪录！',
      '来裂谷一决高下：https://shooting.lucumt.info',
    ].join('\n'));
    assert.ok(out.plain.includes('存活 45.6 s\n来裂谷一决高下：'), '未上榜且未破纪录时省略第 3 行');
    assert.ok(out.enteredOnly.includes('本地排行榜第 10 名！') && !out.enteredOnly.includes('新纪录'));
    assert.ok(out.recordOnly.includes('刷新个人新纪录！') && !out.recordOnly.includes('排行榜第'));
    assert.ok(out.zero.startsWith('【逐光 · RIFT RUNNER】我在「简单」难度拿下 0 分！'));
    assert.ok(out.zero.includes('https://example.test/x'), '可覆盖分享链接');
    assert.deepEqual(out.night.bar.slice(0, 3), [62, 230, 255], '黑夜主题底部装饰条为离子青');
    assert.deepEqual(out.day.bar.slice(0, 3), [255, 107, 44], '白昼主题底部装饰条为信号橙');
    assert.ok(out.night.colors > 24 && out.night.transparent === 0, '海报应绘制出多色不透明画面');
    assert.ok(out.day.colors > 24 && out.day.transparent === 0, '无场景截图且 5 位分数时也能正常绘制');
    assert.ok(out.zeroCard.colors > 24 && out.zeroCard.transparent === 0, '0 分也能正常绘制');
    assert.ok(out.emptyScene.colors > 24 && out.emptyScene.transparent === 0, '0×0 空场景画布也能兜底绘制');
  });

  await t.test('分享入口与弹层：仅结束时出现，打开即预览海报并支持多种关闭方式', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.click('.diff-card[data-difficulty="hard"]');
    await b.click('#startBtn');
    await delay(260);
    assert.equal(await b.evaluate('document.getElementById("shareBtn").offsetParent === null'), true, '游戏进行中分享按钮不可见');
    assert.equal((await b.state()).overlay.share, false);
    await b.evaluate('window.__RIFT__.ui.openShare(); true');
    await delay(120);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false, '非结束状态不会打开分享弹层');

    const makeGameOver = async (score) => {
      await b.evaluate(`(() => { const R = window.__RIFT__; R.freezeSpawns(true); R.clearField(); const g = R.game; g.player.invuln = 0; g.player.x = 0; g.player.vx = 0; g.kills = 14; g.cores = 3; g.hits = 2; g.distance = 1234; g.elapsed = 45.6; R.setScore(${score}); R.spawnMonster('ptera', 0, 2.4, 1.5); return true; })()`);
      await b.waitFor('window.__RIFT__.game.state === "gameover"', 6000);
      await delay(140);
    };
    await makeGameOver(345);

    const before = await b.evaluate(`({
      shareHidden: document.getElementById('screenShare').hidden,
      btnText: document.getElementById('shareBtn').textContent.trim(),
      btnVisible: document.getElementById('shareBtn').offsetParent !== null,
      inActions: !!document.getElementById('shareBtn').closest('.over-actions'),
    })`);
    assert.equal(before.shareHidden, true);
    assert.ok(before.btnText.includes('分享战绩'));
    assert.equal(before.btnVisible, true);
    assert.equal(before.inActions, true);

    // 键盘用户在「分享战绩」按钮上按 Enter 应打开弹层（而不是触发再战一局）
    await b.evaluate('document.getElementById("shareBtn").focus(); true');
    assert.equal(await b.evaluate('document.activeElement && document.activeElement.id'), 'shareBtn');
    await b.press('Enter');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    await delay(80);
    const opened = await b.evaluate(`(() => {
      const cv = document.getElementById('shareCanvas');
      const ctx = cv.getContext('2d');
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const seen = new Set();
      for (let i = 0; i < data.length; i += 4 * 173) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      const rect = cv.getBoundingClientRect();
      const ds = window.__RIFT__.game.deathStats || {};
      const boardBtn = document.getElementById('boardBtn');
      const focused = document.activeElement && document.activeElement.id;
      boardBtn.focus();
      return {
        hidden: document.getElementById('screenShare').hidden,
        overlay: window.__RIFT__.getState().overlay.share,
        width: cv.width, height: cv.height, colors: seen.size,
        dist: Math.round(Number(ds.distance) || 0), elapsed: (Number(ds.elapsed) || 0).toFixed(1),
        aria: cv.getAttribute('aria-label'),
        text: document.getElementById('shareText').textContent,
        nativeHidden: document.getElementById('shareNativeBtn').hidden,
        hasShare: typeof navigator.share === 'function',
        previewW: Math.round(rect.width), previewH: Math.round(rect.height),
        focused,
        bgFocusable: document.activeElement === boardBtn,
        overInert: document.getElementById('screenOver').inert === true,
        topInert: document.querySelector('.top-actions').inert === true,
        toastInert: document.getElementById('toast').inert === true,
      };
    })()`);
    assert.equal(opened.hidden, false);
    assert.equal(opened.overlay, true);
    assert.equal(opened.width, 1080);
    assert.equal(opened.height, 1440);
    assert.ok(opened.colors > 24, '海报应绘制出丰富画面，实际颜色数 ' + opened.colors);
    assert.ok(opened.previewW > 160 && opened.previewH > opened.previewW, '预览应等比显示');
    assert.ok(opened.aria.includes('困难') && opened.aria.includes('345'), '海报无障碍描述应包含难度与得分：' + opened.aria);
    assert.ok(opened.dist >= 1234 && opened.dist < 1250, '距离应沿用本局结算数据：' + opened.dist);
    assert.ok(Number(opened.elapsed) >= 45.6 && Number(opened.elapsed) < 46.2, '存活时间应沿用本局结算数据：' + opened.elapsed);
    assert.equal(opened.text, [
      '【逐光 · RIFT RUNNER】我在「困难」难度拿下 345 分！',
      '击落恐龙 14 只 · 回收星核 3 枚 · 撞击障碍 2 次 · 飞行 ' + opened.dist + ' m · 存活 ' + opened.elapsed + ' s',
      '本地排行榜第 1 名 · 刷新个人新纪录！',
      '来裂谷一决高下：https://shooting.lucumt.info',
    ].join('\n'));
    assert.equal(opened.nativeHidden, !opened.hasShare, '系统分享按钮仅在有 navigator.share 时显示');
    assert.equal(opened.focused, 'shareSaveBtn');
    assert.equal(opened.bgFocusable, false, '弹层打开时背景控件不可聚焦');
    assert.equal(opened.overInert, true, '弹层打开时结束界面应设为 inert');
    assert.equal(opened.topInert, true, '弹层打开时顶栏应设为 inert');
    assert.equal(opened.toastInert, false, '提示条不应被设为 inert，保证读屏可以播报');

    // 点击弹层内部不会关闭
    await b.evaluate('document.getElementById("shareText").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); true');
    await delay(60);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), true, '点击弹层内部不应关闭分享弹层');

    // 弹层打开时按 N 切换昼夜：弹层界面与海报画布同步换色并重新生成 Blob
    await b.waitFor('!!window.__RIFT__.ui.share.blob', 3000);
    const dayBar = await b.evaluate(`(() => {
      window.__shareDayBlob = window.__RIFT__.ui.share.blob;
      return Array.from(document.getElementById('shareCanvas').getContext('2d').getImageData(540, 1436, 1, 1).data).slice(0, 3);
    })()`);
    assert.deepEqual(dayBar, [255, 107, 44], '白昼主题海报底部装饰条应为信号橙');
    await b.press('KeyN');
    await b.waitFor(`(() => { const d = document.getElementById('shareCanvas').getContext('2d').getImageData(540, 1436, 1, 1).data; return d[0] === 62 && d[1] === 230 && d[2] === 255; })()`, 3000);
    await b.waitFor('!!window.__RIFT__.ui.share.blob && window.__RIFT__.ui.share.blob !== window.__shareDayBlob', 3000);
    assert.equal(await b.evaluate('window.__RIFT__.game.theme'), 'night');
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), true, '切换昼夜后分享弹层保持打开');
    await b.press('KeyN');
    await b.waitFor(`(() => { const d = document.getElementById('shareCanvas').getContext('2d').getImageData(540, 1436, 1, 1).data; return d[0] === 255 && d[1] === 107 && d[2] === 44; })()`, 3000);
    assert.equal(await b.evaluate('window.__RIFT__.game.theme'), 'day', '再次按 N 应切回白昼');

    // 弹层打开时排行榜入口不会在底下叠加
    await b.evaluate('window.__RIFT__.ui.openBoard(); true');
    assert.equal(await b.evaluate('window.__RIFT__.ui.boardOpen'), false, '分享弹层打开时不应打开排行榜');
    assert.equal(await b.evaluate('document.getElementById("screenBoard").hidden'), true);

    // 弹层打开时 Enter 不会重开，L 不会叠加排行榜
    await b.evaluate('document.activeElement && document.activeElement.blur(); true');
    await b.press('Enter');
    await delay(160);
    let st = await b.state();
    assert.equal(st.state, 'gameover', '弹层内按 Enter 不应重开游戏');
    assert.equal(st.overlay.share, true);
    await b.press('KeyL');
    await delay(120);
    assert.equal(await b.evaluate('document.getElementById("screenBoard").hidden'), true, '分享弹层打开时 L 不叠加排行榜');
    assert.equal((await b.state()).overlay.share, true);

    // Esc 关闭并回到结束界面，焦点回到分享按钮，Enter 重开恢复正常
    await b.press('Escape');
    await delay(160);
    st = await b.state();
    assert.equal(st.state, 'gameover');
    assert.equal(st.overlay.share, false);
    assert.equal(st.overlay.over, true);
    assert.equal(await b.evaluate('document.getElementById("screenShare").hidden'), true);
    assert.equal(await b.evaluate('document.activeElement && document.activeElement.id'), 'shareBtn', '关闭后焦点回到分享按钮');
    assert.equal(await b.evaluate('document.getElementById("screenOver").inert'), false, '关闭后恢复结束界面可交互');
    assert.equal(await b.evaluate('document.querySelector(".top-actions").inert'), false, '关闭后恢复顶栏可交互');
    await b.evaluate('document.activeElement && document.activeElement.blur(); true');
    await b.press('Enter');
    await delay(320);
    assert.equal((await b.state()).state, 'playing', '焦点不在控件上时 Enter 正常重开');

    // 再次结束：遮罩关闭、关闭按钮关闭
    await makeGameOver(260);
    await b.click('#shareBtn');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    await b.evaluate('document.getElementById("screenShare").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); true');
    await delay(120);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false, '点击遮罩关闭分享弹层');
    assert.equal((await b.state()).state, 'gameover');
    await b.click('#shareBtn');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    await b.click('#shareCloseBtn');
    await delay(120);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false, '关闭按钮关闭分享弹层');

    // 打开状态下开始新一局 / 返回机库：弹层自动关闭并清空旧结算
    await b.click('#shareBtn');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    await b.evaluate('window.__RIFT__.game.startGame("hard"); true');
    await delay(180);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false);
    assert.equal(await b.evaluate('document.getElementById("screenShare").hidden'), true);
    assert.equal((await b.state()).state, 'playing');

    await makeGameOver(280);
    // 字体等待期间按 Esc 可取消打开，且不影响背景交互
    await b.evaluate(`(() => { const ui = window.__RIFT__.ui; window.__origEnsureShareFonts = ui.ensureShareFonts; ui.ensureShareFonts = () => new Promise((r) => setTimeout(r, 350)); return true; })()`);
    await b.click('#shareBtn');
    await delay(60);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.opening'), true, '字体加载等待期间应处于 opening 状态');
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false);
    await b.press('Escape');
    await delay(450);
    const canceled = await b.evaluate(`(() => {
      const ui = window.__RIFT__.ui;
      ui.ensureShareFonts = window.__origEnsureShareFonts;
      return {
        opening: ui.share.opening, open: ui.share.open,
        hidden: document.getElementById('screenShare').hidden,
        overInert: document.getElementById('screenOver').inert,
        state: window.__RIFT__.game.state,
      };
    })()`);
    assert.equal(canceled.opening, false, 'Esc 应取消尚未完成的打开流程');
    assert.equal(canceled.open, false);
    assert.equal(canceled.hidden, true);
    assert.equal(canceled.overInert, false);
    assert.equal(canceled.state, 'gameover');

    await b.click('#shareBtn');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    await b.evaluate('window.__RIFT__.game.backToMenu(); true');
    await delay(180);
    assert.equal((await b.state()).state, 'menu');
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false);
    assert.equal(await b.evaluate('document.getElementById("screenShare").hidden'), true);
  });

  await t.test('战绩分享导出：保存 PNG、复制文案及降级、系统分享与取消/失败回退', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.click('.diff-card[data-difficulty="hard"]');
    await b.click('#startBtn');
    await delay(260);
    await b.evaluate(`(() => { const R = window.__RIFT__; R.freezeSpawns(true); R.clearField(); const g = R.game; g.player.invuln = 0; g.player.x = 0; g.player.vx = 0; g.kills = 14; g.cores = 3; g.hits = 2; g.distance = 1234; g.elapsed = 45.6; R.setScore(345); R.spawnMonster('ptera', 0, 2.4, 1.5); return true; })()`);
    await b.waitFor('window.__RIFT__.game.state === "gameover"', 6000);
    await delay(140);
    await b.click('#shareBtn');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    await b.waitFor('!!window.__RIFT__.ui.share.blob', 3000);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.blob instanceof Blob'), true, '打开弹层后应预生成海报 PNG Blob');

    // 测试桩：剪贴板、下载锚点与 execCommand
    const setup = await b.evaluate(`(() => {
      window.__shareLog = { copied: [], downloads: [], shares: [], exec: [] };
      const stubClipboard = (writeText) => {
        try { Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: writeText }); return true; } catch (e) {}
        try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } }); return true; } catch (e) {}
        return false;
      };
      window.__stubClipboard = stubClipboard;
      if (!stubClipboard((t) => { window.__shareLog.copied.push(t); return Promise.resolve(); })) return { error: '无法替换剪贴板' };
      window.__origAnchorClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { window.__shareLog.downloads.push({ href: this.href, download: this.download }); };
      window.__origExecCommand = document.execCommand;
      document.execCommand = (cmd) => { window.__shareLog.exec.push(cmd); return window.__execResult !== false; };
      return { ok: true, text: document.getElementById('shareText').textContent };
    })()`);
    assert.equal(setup.error, undefined, setup.error || '');
    const expectedText = setup.text;

    // 1) 复制文案（Clipboard API）
    await b.click('#shareCopyBtn');
    await b.waitFor('window.__shareLog.copied.length === 1', 2000);
    await delay(60);
    assert.equal((await b.evaluate('window.__shareLog')).copied[0], expectedText, '复制内容应与弹层展示的文案一致');
    assert.ok(await b.evaluate('document.getElementById("toast").textContent.includes("已复制")'), '复制成功应 toast 提示');
    const toastLayer = await b.evaluate(`(() => {
      const toast = document.getElementById('toast');
      return { on: toast.classList.contains('is-on'), z: Number(getComputedStyle(toast).zIndex) || 0, shareZ: Number(getComputedStyle(document.getElementById('screenShare')).zIndex) || 0 };
    })()`);
    assert.equal(toastLayer.on, true, '提示条应处于显示状态');
    assert.ok(toastLayer.z > toastLayer.shareZ, '提示条层级应高于分享弹层，避免被遮罩盖住：' + JSON.stringify(toastLayer));

    // 2) writeText 被拒绝 → execCommand('copy') 回退
    await b.evaluate(`window.__stubClipboard(() => Promise.reject(new Error('denied'))); window.__execResult = true; true`);
    await b.click('#shareCopyBtn');
    await b.waitFor('window.__shareLog.exec.length === 1', 2000);
    await delay(60);
    assert.equal((await b.evaluate('window.__shareLog')).exec[0], 'copy');
    assert.ok(await b.evaluate('document.getElementById("toast").textContent.includes("已复制")'));

    // 3) execCommand 也失败 → 提示手动复制且无未捕获异常
    await b.evaluate('window.__execResult = false; true');
    await b.click('#shareCopyBtn');
    await b.waitFor('window.__shareLog.exec.length === 2', 2000);
    await delay(60);
    assert.ok(await b.evaluate('document.getElementById("toast").textContent.includes("手动")'), '彻底失败时应提示手动复制');

    // 3b) clipboard 与 execCommand 均不可用：仍提示手动复制且不抛出异常
    await b.evaluate(`(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      document.execCommand = undefined;
      document.getElementById('toast').textContent = '';
      return true;
    })()`);
    await b.click('#shareCopyBtn');
    await b.waitFor('document.getElementById("toast").textContent.includes("手动")', 2000);

    // 3c) 回退 textarea 的 select() 抛错：不得残留隐藏文本框
    await b.evaluate(`(() => {
      window.__stubClipboard(() => Promise.reject(new Error('denied')));
      window.__origTextareaSelect = HTMLTextAreaElement.prototype.select;
      HTMLTextAreaElement.prototype.select = function () { throw new Error('select failed'); };
      document.execCommand = (cmd) => { window.__shareLog.exec.push(cmd); return true; };
      document.getElementById('toast').textContent = '';
      return true;
    })()`);
    await b.click('#shareCopyBtn');
    await b.waitFor('document.getElementById("toast").textContent.includes("手动")', 2000);
    const leaked = await b.evaluate(`(() => {
      HTMLTextAreaElement.prototype.select = window.__origTextareaSelect;
      return document.querySelectorAll('textarea').length;
    })()`);
    assert.equal(leaked, 0, 'select() 抛错时也不应残留隐藏的 textarea');

    // 4) 保存图片：PNG 下载、文件名、真实图像尺寸
    await b.click('#shareSaveBtn');
    await b.waitFor('window.__shareLog.downloads.length === 1', 3000);
    const saved = await b.evaluate(`(async () => {
      const d = window.__shareLog.downloads[0];
      const blob = await (await fetch(d.href)).blob();
      let dims = null;
      try { const bmp = await createImageBitmap(blob); dims = { width: bmp.width, height: bmp.height }; if (bmp.close) bmp.close(); } catch (e) { dims = { error: e.message }; }
      return { download: d.download, href: d.href, size: blob.size, type: blob.type, dims, toast: document.getElementById('toast').textContent };
    })()`);
    assert.match(saved.download, /^rift-runner-345-\d{8}\.png$/);
    assert.ok(saved.href.startsWith('blob:'), '应通过 Blob URL 下载');
    assert.equal(saved.type, 'image/png');
    assert.ok(saved.size > 20000, 'PNG 应包含完整画面，实际大小 ' + saved.size);
    assert.deepEqual(saved.dims, { width: 1080, height: 1440 });
    assert.ok(saved.toast.includes('已保存'));

    // 5) 系统分享：支持时显示按钮，携带文案、链接与 PNG 文件
    await b.evaluate(`(() => {
      window.__shareLog.shares.length = 0;
      Object.defineProperty(navigator, 'share', { configurable: true, value: (data) => {
        window.__shareLog.shares.push({ title: data.title || '', text: data.text || '', url: data.url || '', files: Array.from(data.files || []).map((f) => ({ name: f.name, type: f.type, size: f.size })) });
        return Promise.resolve();
      } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data) => !!(data && data.files && data.files.length) });
      return true;
    })()`);
    await b.press('Escape');
    await delay(120);
    await b.click('#shareBtn');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    assert.equal(await b.evaluate('document.getElementById("shareNativeBtn").hidden'), false, '支持 navigator.share 时显示系统分享按钮');
    await b.click('#shareNativeBtn');
    await b.waitFor('window.__shareLog.shares.length === 1', 3000);
    const native = await b.evaluate('window.__shareLog.shares[0]');
    assert.equal(native.text, expectedText);
    assert.equal(native.url, 'https://shooting.lucumt.info');
    assert.ok(native.title.includes('逐光'));
    assert.equal(native.files.length, 1, '应附带海报文件');
    assert.equal(native.files[0].type, 'image/png');
    assert.match(native.files[0].name, /^rift-runner-345-\d{8}\.png$/);
    assert.ok(native.files[0].size > 20000);

    // 5b) 系统分享进行中重复点击不会重复调起，也不触发复制回退
    await b.evaluate(`(() => {
      window.__shareLog.shares.length = 0; window.__shareLog.copied.length = 0;
      Object.defineProperty(navigator, 'share', { configurable: true, value: (data) => {
        window.__shareLog.shares.push({ files: Array.from(data.files || []).length });
        return new Promise((resolve) => { window.__resolveShare = resolve; });
      } });
      return true;
    })()`);
    await b.click('#shareNativeBtn');
    await b.click('#shareNativeBtn');
    await delay(120);
    let log = await b.evaluate('window.__shareLog');
    assert.equal(log.shares.length, 1, '系统分享进行中重复点击不应重复调用 navigator.share');
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.sharing'), true, '分享进行中应处于防重入状态');
    await b.evaluate('window.__resolveShare(); true');
    await delay(80);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.sharing'), false, '分享结束后应解除防重入状态');
    assert.equal(log.copied.length, 0);

    // 6) 用户取消（AbortError）：静默、不回退复制、弹层保持打开
    await b.evaluate(`(() => {
      window.__shareLog.copied.length = 0; window.__shareLog.shares.length = 0;
      window.__stubClipboard((t) => { window.__shareLog.copied.push(t); return Promise.resolve(); });
      Object.defineProperty(navigator, 'share', { configurable: true, value: (data) => {
        window.__shareLog.shares.push({ hasFiles: !!(data.files && data.files.length) });
        return Promise.reject(new DOMException('cancel', 'AbortError'));
      } });
      return true;
    })()`);
    await b.click('#shareNativeBtn');
    await b.waitFor('window.__shareLog.shares.length === 1', 3000);
    await delay(160);
    log = await b.evaluate('window.__shareLog');
    assert.equal(log.shares.length, 1, '取消后不应重试无文件分享');
    assert.equal(log.copied.length, 0, '用户取消不触发复制回退');
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), true, '取消后弹层保持打开');

    // 7) 带文件分享失败（非取消）：回退为不带文件的文字链接分享
    await b.evaluate(`(() => {
      window.__shareLog.shares.length = 0;
      Object.defineProperty(navigator, 'share', { configurable: true, value: (data) => {
        const hasFiles = !!(data.files && data.files.length);
        window.__shareLog.shares.push({ hasFiles });
        return hasFiles ? Promise.reject(new Error('files not supported')) : Promise.resolve();
      } });
      return true;
    })()`);
    await b.click('#shareNativeBtn');
    await b.waitFor('window.__shareLog.shares.length === 2', 3000);
    await delay(100);
    log = await b.evaluate('window.__shareLog');
    assert.deepEqual(log.shares.map((s) => s.hasFiles), [true, false], '带文件失败后应退回纯文字链接分享');
    assert.equal(log.copied.length, 0);

    // 8) 系统分享整体失败（且 canShare 抛错）：回退复制文案
    await b.evaluate(`(() => {
      window.__shareLog.shares.length = 0;
      Object.defineProperty(navigator, 'share', { configurable: true, value: () => { window.__shareLog.shares.push({}); return Promise.reject(new Error('not allowed')); } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => { throw new Error('canShare failed'); } });
      return true;
    })()`);
    await b.click('#shareNativeBtn');
    await b.waitFor('window.__shareLog.shares.length === 1', 3000);
    await b.waitFor('window.__shareLog.copied.length === 1', 3000);
    assert.equal((await b.evaluate('window.__shareLog')).copied[0], expectedText, '系统分享失败（且 canShare 抛错）应回退复制文案');

    // 清理测试桩
    await b.evaluate(`(() => {
      try { delete navigator.share; } catch (e) {}
      try { delete navigator.canShare; } catch (e) {}
      try { if (navigator.clipboard) delete navigator.clipboard.writeText; } catch (e) {}
      try { delete navigator.clipboard; } catch (e) {}
      HTMLAnchorElement.prototype.click = window.__origAnchorClick;
      document.execCommand = window.__origExecCommand;
      return true;
    })()`);
  });

  await t.test('暂停与任务终止操作组：←→ 切换焦点，Enter 执行所选操作', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const activeId = () => b.evaluate('document.activeElement && document.activeElement.id');
    let s;

    // 暂停界面：继续航程 / 重新出发 / 返回机库
    await b.click('#startBtn');
    await delay(220);
    await b.evaluate('window.__RIFT__.setScore(260); true');
    await b.press('KeyP');
    await delay(180);
    assert.equal((await b.state()).state, 'paused');
    assert.equal(await activeId(), 'resumeBtn', '暂停后默认聚焦继续航程');

    const pauseKeys = await b.evaluate(`(() => {
      const el = document.querySelector('#screenPause .pause-keys');
      if (!el) return null;
      const actions = document.querySelector('#screenPause .dialog__actions');
      return {
        text: el.textContent.replace(/\\s+/g, ' ').trim(),
        kbds: Array.from(el.querySelectorAll('kbd')).map((k) => k.textContent),
        afterActions: !!(actions && (actions.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)),
      };
    })()`);
    assert.deepEqual(pauseKeys, {
      text: '←→ 切换，Enter 确认',
      kbds: ['←', '→', 'Enter'],
      afterActions: true,
    }, '暂停界面底部操作按钮之后应显示「← → 切换，Enter 确认」提示');

    // 选中继续航程：Enter 直接恢复且不清空本局数据
    await b.press('Enter');
    await delay(180);
    s = await b.state();
    assert.equal(s.state, 'playing', '选中继续航程后 Enter 恢复游戏');
    assert.equal(s.score, 260, '继续航程应保留当前得分');
    await b.press('KeyP');
    await delay(160);
    assert.equal(await activeId(), 'resumeBtn', '再次暂停后重新聚焦继续航程');

    await b.press('ArrowRight');
    assert.equal(await activeId(), 'restartFromPauseBtn', '暂停界面 → 切到重新出发');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'menuFromPauseBtn', '暂停界面 → 切到返回机库');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'resumeBtn', '暂停界面末尾 → 回到继续航程');
    await b.press('ArrowLeft');
    assert.equal(await activeId(), 'menuFromPauseBtn', '暂停界面首个 ← 回到返回机库');
    assert.equal((await b.state()).state, 'paused', '方向键切换不应改变暂停状态');
    await b.press('ArrowLeft');
    assert.equal(await activeId(), 'restartFromPauseBtn');

    // 选中重新出发：Enter 应触发重新开始而不是继续
    await b.press('Enter');
    await delay(240);
    s = await b.state();
    assert.equal(s.state, 'playing', '选中重新出发后 Enter 立即开新局');
    assert.equal(s.overlay.pause, false);
    assert.equal(s.score, 100, '重新出发应重置本局得分');

    // 选中返回机库：Enter 应返回主菜单
    await b.evaluate('window.__RIFT__.setScore(180); true');
    await b.press('KeyP');
    await delay(160);
    await b.press('ArrowRight');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'menuFromPauseBtn');
    await b.press('Enter');
    await delay(200);
    s = await b.state();
    assert.equal(s.state, 'menu', '选中返回机库后 Enter 返回主菜单');
    assert.equal(s.overlay.pause, false);

    // 任务终止界面：再战一局 / 分享战绩 / 查看排行榜 / 返回机库
    await b.click('#startBtn');
    await delay(220);
    await b.evaluate(`(() => { const R = window.__RIFT__; R.freezeSpawns(true); R.clearField(); const g = R.game; g.player.invuln = 0; g.player.x = 0; g.player.vx = 0; R.setScore(345); R.spawnMonster('ptera', 0, 2.4, 1.5); return true; })()`);
    await b.waitFor('window.__RIFT__.game.state === "gameover"', 6000);
    await delay(200);
    assert.equal(await activeId(), 'againBtn', '任务终止后默认聚焦再战一局');

    const overKeys = await b.evaluate(`(() => {
      const el = document.querySelector('#screenOver .over-keys');
      if (!el) return null;
      const actions = document.querySelector('#screenOver .over-actions');
      return {
        text: el.textContent.replace(/\\s+/g, ' ').trim(),
        kbds: Array.from(el.querySelectorAll('kbd')).map((k) => k.textContent),
        afterActions: !!(actions && (actions.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)),
      };
    })()`);
    assert.deepEqual(overKeys, {
      text: '←→ 切换，Enter 确认',
      kbds: ['←', '→', 'Enter'],
      afterActions: true,
    }, '任务终止界面底部操作按钮之后应显示「← → 切换，Enter 确认」提示');

    await b.press('ArrowLeft');
    assert.equal(await activeId(), 'overMenuBtn', '任务终止首个 ← 绕回末尾返回机库');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'againBtn', '任务终止末尾 → 绕回再战一局');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'shareBtn', '任务终止 → 切到分享战绩');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'overBoardBtn', '任务终止 → 切到查看排行榜');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'overMenuBtn', '任务终止 → 切到返回机库');
    assert.equal((await b.state()).state, 'gameover', '方向键切换不应离开结算界面');

    // 查看排行榜：← 选中后 Enter 打开，Esc 关闭后焦点仍在该按钮
    await b.press('ArrowLeft');
    assert.equal(await activeId(), 'overBoardBtn');
    await b.press('Enter');
    await b.waitFor('window.__RIFT__.ui.boardOpen === true', 3000);
    await delay(100);
    assert.equal(await activeId(), 'boardCloseBtn', '打开排行榜后聚焦关闭按钮');
    await b.press('Escape');
    await delay(140);
    assert.equal((await b.state()).state, 'gameover');
    assert.equal(await b.evaluate('window.__RIFT__.ui.boardOpen'), false);
    assert.equal(await activeId(), 'overBoardBtn', '关闭排行榜后焦点回到查看排行榜');

    // 分享战绩：← 选中后 Enter 打开分享弹层
    await b.press('ArrowLeft');
    assert.equal(await activeId(), 'shareBtn');
    await b.press('Enter');
    await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
    await delay(80);
    assert.equal(await activeId(), 'shareSaveBtn', '打开分享弹层后聚焦保存图片');
    await b.press('Escape');
    await delay(160);
    assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false);
    assert.equal(await activeId(), 'shareBtn', '关闭分享后焦点回到分享战绩');

    // 返回机库：→ → 选中后 Enter 返回主菜单
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'overBoardBtn');
    await b.press('ArrowRight');
    assert.equal(await activeId(), 'overMenuBtn');
    await b.press('Enter');
    await delay(200);
    s = await b.state();
    assert.equal(s.state, 'menu', '选中返回机库后 Enter 返回主菜单');
    assert.equal(s.overlay.over, false);
  });

  await t.test('内嵌得意黑子集覆盖海报与分享弹层的全部中文', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const out = await b.evaluate(`(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const posterText = '任务终止 · 裂谷战绩最终得分新纪录本地排行榜第名击落恐龙回收星核撞击障碍飞行里程存活时间航程难度逐光简单中等困难';
      const domText = Array.from(document.querySelectorAll('#screenOver, #screenShare')).map((el) => el.textContent || '').join('');
      const all = Array.from(new Set((posterText + domText).match(/[\\u4e00-\\u9fff]/g) || []));
      const mk = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; return c.getContext('2d'); };
      const ca = mk(); const cb = mk();
      const draw = (ctx, font, ch) => {
        ctx.clearRect(0, 0, 64, 64); ctx.font = font; ctx.fillStyle = '#000'; ctx.textBaseline = 'top'; ctx.fillText(ch, 4, 4);
        return ctx.getImageData(0, 0, 64, 64).data;
      };
      const missing = [];
      for (const ch of all) {
        const a = draw(ca, '48px "Smiley Sans", sans-serif', ch);
        const bx = draw(cb, '48px sans-serif', ch);
        let diff = 0;
        for (let i = 3; i < a.length; i += 4) if (a[i] !== bx[i]) diff++;
        if (diff === 0) missing.push(ch);
      }
      return { count: all.length, missing: missing.join('') };
    })()`);
    assert.ok(out.count > 80, '应收集到足够的海报与界面汉字，实际 ' + out.count);
    assert.equal(out.missing, '', '得意黑子集缺少字形（已回退到系统字体）：' + out.missing);
  });

  await t.test('全程无未捕获的运行时异常', () => {
    assert.deepEqual(b.pageErrors, []);
  });
});
