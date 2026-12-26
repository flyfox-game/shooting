# 游戏结束战绩分享 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在「任务终止」结算界面提供战绩分享：打开分享弹层预览 1080×1440 战报海报，可保存 PNG、复制战绩文案（带剪贴板回退），并在支持的设备上调用系统分享。

**Architecture:** 新增纯绘制/文案模块 `src/65-share.js`（常量、`buildShareText`、`renderShareCard`），由 `src/70-ui.js` 负责弹层状态、导出、剪贴板与系统分享；`index.html` 增加入口按钮与弹层节点，`src/styles.css` 增加样式，`src/80-main.js` 暴露调试接口；构建脚本按编号自动合并 `src/`。

**Tech Stack:** 原生经典脚本（无模块、无依赖）、Canvas 2D、Web Audio、DOM/CSS；Node.js 内置 `node:test` + DevTools 协议驱动本机 Edge/Chrome 做端到端测试。

**Spec:** `docs/superpowers/specs/2026-12-26-share-result-design.md`

## Global Constraints

- 零第三方依赖、零外部资源请求，`file://` 离线直接运行必须可用。
- 分享链接固定为 `https://shooting.lucumt.info`；海报尺寸固定 `1080×1440` PNG。
- 海报中文只用已有界面出现过的汉字（得意黑为子集内嵌字体），数字与拉丁字符用 `Barlow Condensed`；绘制前等待 `document.fonts.load`。
- 不新增 localStorage 键、不新增全局快捷键、不做二维码/上传/短链。
- 源码改动位于 `src/` 与 `index.html`；每次改动后运行 `node tools/build.mjs` 生成 `game.js` / `styles.css`，再运行 `node --test tests/game.test.mjs`。
- 用户偏好（优先于技能默认）：**不执行 git commit / push**，各任务以“构建 + 测试通过”收尾，跳过提交步骤。

## Review Focus

- **极端分数与标签组合**：0 分、5 位以上分数，以及「上榜 + 新纪录 / 仅上榜 / 仅新纪录 / 都没有」四种组合下，海报数字与标签正常绘制不抛错，文案正确省略第 3 行对应片段（由 Task 1、Task 2 测试覆盖，Task 4 目视复核）。
- **场景截图异常**：`scene` 为 `null`、尺寸异常或尚未绘制时，海报仍完整绘制并退化为主题渐变，不抛错（由 Task 1 覆盖）。
- **剪贴板全面不可用**：`navigator.clipboard.writeText` 不存在或被拒绝、`document.execCommand('copy')` 也失败或不存在时，无未捕获异常并提示手动选择文案（由 Task 3 覆盖）。
- **系统分享异常**：`navigator.share` 抛 `AbortError`（用户取消）应静默保持弹层；带文件分享被拒时退回不带文件的文字分享；整体失败回退复制文案；`canShare` 缺失或抛错不阻断流程（由 Task 3 覆盖）。
- **弹层与按键/状态竞争**：打开期间按 `Enter` 不重开、`Esc` 关闭并回焦、`L` 不叠加榜单、重复点击不重复打开、开始新一局/返回机库会关闭并清空旧数据（由 Task 2 覆盖）。

## 文件结构

- Create: `src/65-share.js` — 分享常量、战绩文案拼装、海报 Canvas 2D 绘制。
- Modify: `index.html` — 结束界面「分享战绩」按钮与 `#screenShare` 弹层。
- Modify: `src/70-ui.js` — 弹层状态、打开/关闭、导出、复制、系统分享、按键与状态清理。
- Modify: `src/80-main.js` — 调试接口暴露 `share` 与 `overlay.share`。
- Modify: `src/styles.css` — 分享按钮、弹层、预览与响应式样式。
- Modify: `tests/game.test.mjs` — 新增三组端到端分享用例。
- Modify: `README.md`、`README.en.md`、`ARCHITECTURE.zh-CN.md`、`ARCHITECTURE.md` — 同步功能、操作、结构、测试与调试接口说明。
- Generated: `game.js`、`styles.css` — 由 `node tools/build.mjs` 生成。

---

### Task 1: 分享核心模块（文案 + 海报绘制）

**Files:**
- Create: `src/65-share.js`
- Modify: `src/80-main.js`（`debug` 对象内新增 `share` 字段）
- Test: `tests/game.test.mjs`（在最后一个 `全程无未捕获的运行时异常` 之前插入新子测试）

**Interfaces:**
- Produces（同一 IIFE 作用域内全局可用，同时挂在 `window.__RIFT__.share`）：
  - `SITE_URL = 'https://shooting.lucumt.info'`
  - `SHARE_CARD = { width: 1080, height: 1440 }`
  - `buildShareText(payload) -> string`，`payload = { stats, newRecord, entered, rank, url? }`；`stats` 字段与 `game.deathStats` 一致：`{ score, kills, cores, hits, distance, elapsed, difficulty }`
  - `renderShareCard(ctx, payload, scene) -> void`，`payload = { stats, newRecord, entered, rank, date, theme, url? }`，`scene` 为 `#scene` 画布或 `null`；在 1080×1440 坐标系内同步绘制，不修改 `ctx` 的变换/全局状态（内部用 `save/restore`）。

- [ ] **Step 1: 写失败测试**

在 `tests/game.test.mjs` 主测试末尾的 `全程无未捕获的运行时异常` 之前加入：

```js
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tools/build.mjs; node --test tests/game.test.mjs`
Expected: 新子测试 FAIL（`Cannot read properties of undefined (reading 'buildShareText')`），其余既有子测试保持通过。

- [ ] **Step 3: 实现 `src/65-share.js` 与调试暴露**

按设计文档第「海报内容」与「战绩文案」节实现：
- `buildShareText`：4 行结构；第 1 行 `【逐光 · RIFT RUNNER】我在「<难度名>」难度拿下 <Math.round(score)> 分！`；第 2 行 `击落恐龙 <kills> 只 · 回收星核 <cores> 枚 · 撞击障碍 <hits> 次 · 飞行 <Math.round(distance)> m · 存活 <elapsed.toFixed(1)> s`；第 3 行由 `entered && rank > 0` → `本地排行榜第 <rank> 名`、`newRecord` → `刷新个人新纪录` 以 ` · ` 连接并以 `！` 结尾，两者都没有则整行省略；第 4 行 `来裂谷一决高下：<payload.url || SITE_URL>`。
- `renderShareCard`：主题色板——白昼 `{ ink:[18,12,9], accent:'#ff6b2c', accentInk:'#1c0d06', accentText:'#ffb27c', paper:'#fff3e0', gold:'#ffd166' }`，黑夜 `{ ink:[5,8,23], accent:'#3ee6ff', accentInk:'#031019', accentText:'#7cecff', paper:'#ecf7ff', gold:'#ffd166' }`。依次绘制：
  1. 整幅填充墨色底；
  2. 顶部 0–760 区域 cover 裁切绘制场景（`try/catch`；`scene` 为空或 `width/height <= 0` 时用主题色垂直渐变兜底），再叠加底部向墨色过渡的渐变与左侧压暗渐变保证品牌文字可读；
  3. 左上：圆形太阳标（强调色圆 + 墨色横条）+「逐光」（Smiley Sans 58px 纸白）+「RIFT RUNNER」（Barlow Condensed 700 26px 强调色文字）；右上：难度斜切标签 `<难度名> · <latin>`；
  4. 文案区：强调色竖条 +「任务终止 · 裂谷战绩」、「最终得分」、超大斜体分数（`italic 800` Barlow Condensed，字号 260px，超过 620px 宽时逐步缩小到不小于 150px）、右侧堆叠标签「新纪录」（金底深字）与「本地排行榜 第 N 名」（强调色底 `accentInk` 字），条件不满足不画；
  5. 分隔线下方 3 列 × 2 行统计：击落恐龙 / 回收星核 / 撞击障碍 / 飞行里程（`m`）/ 存活时间（`s`）/ 航程难度（与结束界面数值一致）；
  6. 页脚：`逐光 · RIFT RUNNER` + `YYYY.MM.DD`（由 `payload.date` 生成，缺省当前时间）与右对齐 `shooting.lucumt.info`（Barlow Condensed 700 强调色）；
  7. 画布最底部 14px 高的整宽纯强调色装饰条（像素测试采样 `(540, 1436)`）。
  - 所有以 `ctx.save()` 开始的裁剪/对齐/字体设置成对 `ctx.restore()`；字体栈统一写全回退：中文 `"Smiley Sans", "PingFang SC", "Microsoft YaHei", sans-serif`，数字与拉丁 `"Barlow Condensed", "Arial Narrow", sans-serif`（混排中文的值用 `"Barlow Condensed", "Smiley Sans", sans-serif`）。
- `src/80-main.js`：在 `debug` 对象中加入 `share: { SITE_URL, SHARE_CARD, buildShareText, renderShareCard }`。

- [ ] **Step 4: 构建并运行测试确认通过**

Run: `node tools/build.mjs; node --test tests/game.test.mjs`
Expected: 全部 PASS（含新子测试与「全程无未捕获的运行时异常」）。

---

### Task 2: 结束界面入口、分享弹层与海报预览

**Files:**
- Modify: `index.html`（`.over-actions` 内新增按钮；`#screenBoard` 之后新增 `#screenShare` 弹层）
- Modify: `src/styles.css`（`.btn-share`、`#screenShare` / `.dialog--share` / `.share-*` 与窄屏规则）
- Modify: `src/70-ui.js`（构造函数、`bind`、`onKeyDown`、`showGameOver`、`onGameStart`、`onMenu`，新增弹层方法）
- Modify: `src/80-main.js`（`getState().overlay` 增加 `share`）
- Test: `tests/game.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `SITE_URL`、`SHARE_CARD`、`buildShareText`、`renderShareCard`；`formatRecordDate`（已有）。
- Produces（`UI` 实例 / DOM id，Task 3 继续使用）：
  - DOM：`#shareBtn`（结束界面入口，含分享节点 SVG 图标与文字 `分享战绩`）、`#screenShare`、`#shareCloseBtn`、`#shareCanvas`（`width=1080 height=1440`）、`#shareText`、`#shareSaveBtn`、`#shareCopyBtn`、`#shareNativeBtn`（默认 `hidden`）。
  - `ui.lastOver = { stats, newRecord } | null`；`ui.share = { open, opening, token, text, blob, returnFocus }`。
  - `ui.buildSharePayload() -> { stats, newRecord, entered, rank, date, theme, url } | null`；`ui.ensureShareFonts() -> Promise<void>`；`ui.canNativeShare() -> boolean`；`ui.shareAriaLabel(payload) -> string`；`async ui.openShare()`；`ui.closeShare(playSound = true)`。

- [ ] **Step 1: 写失败测试**

在 Task 1 的子测试之后、`全程无未捕获的运行时异常` 之前加入：

```js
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

  await b.click('#shareBtn');
  await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
  await delay(80);
  const opened = await b.evaluate(`(() => {
    const cv = document.getElementById('shareCanvas');
    const ctx = cv.getContext('2d');
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const seen = new Set();
    for (let i = 0; i < data.length; i += 4 * 173) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    const rect = cv.getBoundingClientRect();
    return {
      hidden: document.getElementById('screenShare').hidden,
      overlay: window.__RIFT__.getState().overlay.share,
      width: cv.width, height: cv.height, colors: seen.size,
      aria: cv.getAttribute('aria-label'),
      text: document.getElementById('shareText').textContent,
      nativeHidden: document.getElementById('shareNativeBtn').hidden,
      hasShare: typeof navigator.share === 'function',
      previewW: Math.round(rect.width), previewH: Math.round(rect.height),
      focused: document.activeElement && document.activeElement.id,
    };
  })()`);
  assert.equal(opened.hidden, false);
  assert.equal(opened.overlay, true);
  assert.equal(opened.width, 1080);
  assert.equal(opened.height, 1440);
  assert.ok(opened.colors > 24, '海报应绘制出丰富画面，实际颜色数 ' + opened.colors);
  assert.ok(opened.previewW > 160 && opened.previewH > opened.previewW, '预览应等比显示');
  assert.ok(opened.aria.includes('困难') && opened.aria.includes('345'), '海报无障碍描述应包含难度与得分：' + opened.aria);
  assert.equal(opened.text, [
    '【逐光 · RIFT RUNNER】我在「困难」难度拿下 345 分！',
    '击落恐龙 14 只 · 回收星核 3 枚 · 撞击障碍 2 次 · 飞行 1234 m · 存活 45.6 s',
    '本地排行榜第 1 名 · 刷新个人新纪录！',
    '来裂谷一决高下：https://shooting.lucumt.info',
  ].join('\n'));
  assert.equal(opened.nativeHidden, !opened.hasShare, '系统分享按钮仅在有 navigator.share 时显示');
  assert.equal(opened.focused, 'shareSaveBtn');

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
  await b.press('Enter');
  await delay(320);
  assert.equal((await b.state()).state, 'playing', '弹层关闭后 Enter 正常重开');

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
  await b.click('#shareBtn');
  await b.waitFor('window.__RIFT__.ui.share.open === true', 3000);
  await b.evaluate('window.__RIFT__.game.backToMenu(); true');
  await delay(180);
  assert.equal((await b.state()).state, 'menu');
  assert.equal(await b.evaluate('window.__RIFT__.ui.share.open'), false);
  assert.equal(await b.evaluate('document.getElementById("screenShare").hidden'), true);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tools/build.mjs; node --test tests/game.test.mjs`
Expected: 新子测试 FAIL（找不到 `#shareBtn` / `overlay.share` 为 `undefined`）。

- [ ] **Step 3: 实现 DOM、样式与 UI 弹层逻辑**

1. `index.html`：
   - `.over-actions` 中 `#againBtn` 之后插入 `<button type="button" class="btn btn-ghost btn-share" id="shareBtn">`，内含 16×16 `viewBox` 的分享节点 SVG（三圆点 + 两条连线，`aria-hidden="true" focusable="false"`）与 `<span>分享战绩</span>`。
   - `#screenBoard` 之后插入 `<section class="screen screen-center screen-share" id="screenShare" role="dialog" aria-modal="true" aria-label="分享战绩" hidden>`：`.dialog.dialog--share` 内含 `.share-head`（kicker `裂谷战绩 · 分享`、标题 `分享战绩`、关闭按钮 `#shareCloseBtn` 复用 `.board-close` 类并带 `<kbd>Esc</kbd>`）、`.share-body` 左列 `<figure class="share-preview"><canvas id="shareCanvas" width="1080" height="1440" role="img" aria-label="分享卡片预览"></canvas></figure>`、右列 `.share-panel`（说明 `.share-lead`、文案 `<p class="share-text" id="shareText"></p>`、`.share-actions` 内依次 `#shareSaveBtn`（`.btn.btn-primary`，主文案 `保存战绩图片`）、`#shareCopyBtn`（`.btn.btn-ghost`，`复制战绩文案`）、`#shareNativeBtn`（`.btn.btn-ghost`，`系统分享`，带 `hidden`）、说明 `.share-note`：`图片为 1080×1440 PNG，保存在本机后可直接发到聊天或社交平台。`）。
2. `src/styles.css`：
   - `.btn-share`：在 `.btn-ghost` 基础上强调色描边 + 强调色文字 + 淡强调色底，`display:inline-flex; align-items:center; gap:8px`，SVG `17px`，hover 变为强调色底 `accentInk` 字；不破坏 `.over-actions .btn-ghost` 的 `height: 50px`。
   - 新增「战绩分享弹层」段落：`#screenShare { z-index: 45 }`；`.dialog--share` 宽 `min(940px, 94vw)`、`max-height: 92vh`、`overflow-y: auto`、内边距 `28px 32px 26px`；`.share-head` 两端对齐；`.dialog__title--share` 字号 `clamp(40px, 4.2vw, 56px)`；`.share-body` 两栏网格 `minmax(0, 330px) minmax(0, 1fr)`、`gap: 28px`；`.share-preview` 带切角边框与顶部强调色短条，`#shareCanvas { display:block; width:100%; height:auto; aspect-ratio: 3 / 4; background: var(--ink) }`；`.share-text { white-space: pre-wrap; word-break: break-word; user-select: text; -webkit-user-select: text }` 并配左侧强调色竖条与边框；`.share-actions` 换行按钮组（主按钮 `height:48px`，幽灵按钮 `height:46px`）；`.share-note` 小号弱化文字。窄屏 `@media (max-width: 760px)` 下改单列、预览居中 `width: min(280px, 72vw)`、按钮整宽。
3. `src/70-ui.js`：
   - 构造函数 `el` 增加 `shareBtn/screenShare/shareCanvas/shareCloseBtn/shareText/shareSaveBtn/shareCopyBtn/shareNativeBtn`；初始化 `this.lastOver = null; this.share = { open: false, opening: false, token: 0, text: '', blob: null, returnFocus: null };`。
   - `bind()`：`#shareBtn` → `openShare()`；`#shareCloseBtn` → `closeShare()`；`#screenShare` 的 `pointerdown` 仅在 `ev.target === e.screenShare` 时 `closeShare()`。
   - `onKeyDown()`：在 `M` / `N` 处理之后、`boardOpen` 判断之前加入：弹层打开或正在打开时，仅 `Escape` 触发 `preventDefault()` 并 `closeShare()`，其余按键直接 `return`（不拦截按钮默认激活）。
   - `showGameOver()`：开头调用 `this.closeShare(false)` 并记录 `this.lastOver = { stats, newRecord: !!newRecord }`。
   - `onGameStart()` / `onMenu()`：调用 `this.closeShare(false)` 并置 `this.lastOver = null`（保留原有 `closeBoard(false)` 等逻辑）。
   - 新增方法：
     - `buildSharePayload()`：无 `lastOver` 返回 `null`；否则从 `game.lastRunRecord` 取 `entered/rank/date`（`date` 缺省 `Date.now()`），附 `theme: game.theme`、`url: SITE_URL`。
     - `canNativeShare()`：`typeof navigator !== 'undefined' && typeof navigator.share === 'function'`。
     - `ensureShareFonts()`：`document.fonts.load` 加载 `400 40px "Smiley Sans"`、`700 40px "Barlow Condensed"`、`800 40px "Barlow Condensed"`，失败吞掉异常。
     - `async openShare()`：仅当 `game.state === 'gameover'` 且未打开/未在打开且 `lastOver` 存在；播放点击音、若榜单打开先 `closeBoard(false)`；`opening = true` 并取 `token = ++this.share.token`；`await ensureShareFonts()` 后若 `token` 已变化或状态不再是 `gameover` 则放弃；设置画布 1080×1440 并复位变换，清空后调用 `renderShareCard(ctx, payload, this.el.canvas)`；写入 `share.text`、重置 `share.blob = null`、设置 `open = true`、`returnFocus = shareBtn`，填充 `#shareText`，设置 `#shareCanvas` 的 `aria-label`（`分享卡片预览：` + 难度 + 分数 + 击落/星核 + 名次/新纪录摘要），`#shareNativeBtn.hidden = !canNativeShare()`，显示弹层、`app.dataset.share = 'open'`、失焦并把焦点移到 `#shareSaveBtn`。
     - `closeShare(playSound = true)`：未打开且不在打开中直接返回；打开时可选播放点击音；`open = false; opening = false; token++`；清空 `blob`；隐藏弹层并 `delete app.dataset.share`；失焦并把焦点还给 `returnFocus`（仍存在于文档中时）。
   - `src/80-main.js`：`getState()` 的 `overlay` 增加 `share: ui.share.open`。

- [ ] **Step 4: 构建并运行测试确认通过**

Run: `node tools/build.mjs; node --test tests/game.test.mjs`
Expected: 全部 PASS。视觉抽查（可选）：用无头浏览器把 `#shareCanvas` 导出到临时 PNG 并目视检查文字不溢出。

---

### Task 3: 导出图片、复制文案与系统分享

**Files:**
- Modify: `src/70-ui.js`（`bind()` 绑定三个导出按钮；新增导出/复制/系统分享方法）
- Test: `tests/game.test.mjs`

**Interfaces:**
- Consumes: Task 2 的 DOM 节点、`ui.share`、`ui.lastOver`、`ui.canNativeShare()`、`ui.closeShare()`。
- Produces：`async ui.saveShareImage()`、`ui.getShareBlob() -> Promise<Blob|null>`、`ui.shareFileName() -> string`（`rift-runner-<分数>-<YYYYMMDD>.png`）、`async ui.copyShareText() -> Promise<boolean>`、`ui.writeClipboard(text) -> Promise<boolean>`、`ui.selectShareText()`、`async ui.nativeShare()`。

- [ ] **Step 1: 写失败测试**

在 Task 2 的子测试之后、`全程无未捕获的运行时异常` 之前加入：

```js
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
  let log = await b.evaluate('window.__shareLog');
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

  // 8) 系统分享整体失败：回退复制文案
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
    HTMLAnchorElement.prototype.click = window.__origAnchorClick;
    document.execCommand = window.__origExecCommand;
    return true;
  })()`);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tools/build.mjs; node --test tests/game.test.mjs`
Expected: 新子测试 FAIL（点击复制/保存/系统分享无效果，或 `toast` 无提示）。

- [ ] **Step 3: 实现导出、复制与系统分享**

在 `src/70-ui.js` 中实现（`bind()` 中为三个按钮绑定点击处理器，点击时先 `audio.playClick()`，与弹层外按钮一致，不再 `audio.unlock()` 之外的动作）：
- `shareFileName()`：用 `this.lastOver.stats.score` 与 `payload` 日期（`game.lastRunRecord.record.date`，缺省 `Date.now()`）生成 `rift-runner-<Math.round(score)>-<YYYYMMDD>.png`。
- `getShareBlob()`：若 `this.share.blob` 已缓存直接返回；否则 `shareCanvas.toBlob(cb, 'image/png')` 包装为 Promise，成功时缓存到 `this.share.blob`，失败或 `toBlob` 不可用返回 `null`。
- `async saveShareImage()`：未打开直接返回；`blob = await getShareBlob()`，期间弹层关闭则放弃；无 blob → toast `图片生成失败，请稍后重试`；否则创建 `URL.createObjectURL(blob)`，临时 `<a download=shareFileName()>` 追加到 `body` 点击后移除，`setTimeout` 约 2 秒后 `URL.revokeObjectURL`；成功 toast `战绩图片已保存 · 可直接发到聊天或社交平台`，异常同样 toast 失败提示。
- `writeClipboard(text)`：先尝试 `navigator.clipboard.writeText(text)`（不存在或抛错则继续）；回退用临时只读 `<textarea>`（移出视口、`opacity: 0`、`readonly`）`select()` + `setSelectionRange` + `document.execCommand('copy')`，读取返回值后立即移除；任何异常返回 `false`。
- `async copyShareText()`：未打开返回 `false`；`ok = await writeClipboard(share.text)`；成功 toast `战绩文案已复制，快去分享吧`；失败 toast `当前环境无法自动复制，请手动选择文案复制` 并调用 `selectShareText()`（用 `window.getSelection` + `Range` 选中 `#shareText` 内容，`try/catch` 包裹）后返回 `ok`。
- `async nativeShare()`：未打开或 `!canNativeShare()` 返回；`base = { title: '逐光 · RIFT RUNNER', text: share.text, url: SITE_URL }`；若 `typeof navigator.canShare === 'function'` 则在 `try/catch` 中取 `blob = await getShareBlob()`，构造 `new File([blob], shareFileName(), { type: 'image/png' })`，仅当 `navigator.canShare({ files: [file] })` 为真时带 `files`；弹层已关闭则放弃；先 `await navigator.share(data)`，捕获到 `err.name === 'AbortError'` 直接返回；若带文件失败且 `data !== base` 再尝试 `navigator.share(base)`（同样遇 `AbortError` 返回）；仍失败则 `await copyShareText()` 回退。
- 复制回退实现注意：测试桩可能替换 `navigator.clipboard` 或 `navigator.clipboard.writeText`，代码始终在调用时读取 `navigator.clipboard`，不要缓存引用。

- [ ] **Step 4: 构建并运行测试确认通过**

Run: `node tools/build.mjs; node --test tests/game.test.mjs`
Expected: 全部 PASS。若测试桩因浏览器对 `navigator.clipboard` 的限制失败，调整测试桩方式（而非改动产品行为）直到通过。

---

### Task 4: 文档同步、海报目视复核与整体验证

**Files:**
- Modify: `README.md`、`README.en.md`、`ARCHITECTURE.zh-CN.md`、`ARCHITECTURE.md`
- 临时脚本（不进入仓库）：导出海报 PNG 到临时目录供目视检查

**Interfaces:**
- Consumes: Task 1–3 的全部功能与调试接口。

- [ ] **Step 1: 更新中文文档 `README.md`**

- 「操作方式」表格：在 `Enter` 行附近补充「结束界面「分享战绩」按钮：弹出分享弹层，可保存 1080×1440 战绩海报、复制战绩文案；支持 `navigator.share` 的设备可调起系统分享」。
- 「需求对照」表格末尾追加一行「追加 | 游戏结束后可分享战绩 | ...」概述入口、海报内容、文案复制回退与系统分享回退。
- 「玩法规则」新增「分享战绩」条目：说明入口、海报内容、复制与系统分享行为、弹层关闭方式。
- 「昼夜模式与视觉设计 → 界面细节」的结算与暂停条目补充分享弹层描述。
- 「文件结构与架构」树中加入 `src/65-share.js` 与 `docs/` 说明，并说明海报由该模块绘制。
- 「自动化测试」列表补充第 12 项（分享核心、入口与弹层、导出/复制/系统分享），原第 12 项顺延为第 13 项。
- 检查「操作方式」段落中列举的结束界面按钮，补充「分享战绩」。

- [ ] **Step 2: 更新英文文档 `README.en.md` 与架构文档**

- `README.en.md`：在 Controls 表、Requirements Traceability（Added 行）、Gameplay Rules、Interface details、File Structure、Automated Tests 对应位置补充英文说明，与中文版内容一致。
- `ARCHITECTURE.zh-CN.md` / `ARCHITECTURE.md`：模块职责表加入 `65-share.js`；「界面层」的 DOM 分区、键盘分发表（分享弹层打开时按键处理）、无障碍与交互细节补充分享弹层，并新增「战绩分享」小节（`buildShareText`、`renderShareCard`、弹层状态与方法、导出与降级链路）；「调试接口」补充 `share` 与 `overlay.share`；「测试策略」补充分享用例。

- [ ] **Step 3: 目视复核海报与弹层**

写一个临时 Node 脚本（放在系统临时目录，不提交）：用与 `tests/game.test.mjs` 相同的 CDP 方式启动无头 Edge 打开 `index.html`，设置困难难度、写入具体数据（含 `kills/cores/hits/distance/elapsed/score`，分别测试白昼、黑夜与未上榜未破纪录的一局），进入结束界面并点击 `#shareBtn`，通过 `Page.captureScreenshot` 截图分享弹层、并把 `#shareCanvas` 的 `toDataURL('image/png')` 写入临时目录的 PNG，用 Read 工具查看图片：
- 确认品牌、难度标签、分数、标签、六项统计、日期、链接均可读且不重叠、不溢出；
- 确认 5 位分数（如 12345）与 0 分时布局仍正常；
- 确认白昼 / 黑夜配色正确、场景截图清晰融入背景；
- 发现问题则调整 `src/65-share.js` / `src/styles.css` 后重跑构建与测试。

- [ ] **Step 4: 最终验证**

Run: `node tools/build.mjs; node --test tests/game.test.mjs`
Expected: 全部子测试 PASS（含新增分享相关子测试与「全程无未捕获的运行时异常」），无跳过项。检查 `git status` 确认只有预期文件被改动，`game.js` 与 `styles.css` 已与 `src/` 同步；不执行 git commit。
