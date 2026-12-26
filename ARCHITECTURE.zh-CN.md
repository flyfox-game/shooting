# 逐光 · RIFT RUNNER — 架构设计文档

> 文档版本：1.1  
> 对应代码：`index.html`（329 行）、`styles.css`（2717 行，构建产物）、`game.js`（6748 行，构建产物）；开发源码位于 `src/`（9 个脚本模块合计 6,721 行，外加样式源码 2,716 行，共约 9,437 行）；`tests/game.test.mjs`（801 行）、`tools/build.mjs`（54 行）  
> 语言：简体中文 | [English](./ARCHITECTURE.md)

---

## 1. 概述

### 1.1 项目目标

用纯 HTML、CSS 与原生 JavaScript 实现一个可直接双击 `index.html` 离线运行的 **3D 视角裂谷射击跑酷游戏**，同时满足以下体验目标：

- **有纵深感的 3D 表现**：不引入任何 3D 引擎，在 Canvas 2D 上自研透视投影、裁剪、光照、雾化、深度排序与加色发光管线，呈现掠光艇、赤漠峡谷、石拱、发光晶簇、行走与飞行的恐龙、障碍物与星核。
- **完整可玩的循环**：主菜单与三档难度 → 开始游戏 → 连续射击、变道、加减速 → 恐龙波次、星核与障碍行按分数动态生成 → 撞击扣分/无敌帧/漏怪/擦身而过 → 被恐龙触碰进入死亡演出与结算 → 重开或返回机库。
- **白昼与黑夜两套完整世界**：天空、日/月、星空、云、峡谷、路面、晶簇、粒子、HUD 与配乐编曲同步切换，约 1.1 秒平滑过渡并记住偏好。
- **全程序化音频**：112 BPM 自适应合成器配乐、峡谷风声、随航速变化的引擎声，以及九种带独立层次的实时合成音效；背景音乐在首次交互解锁后贯穿菜单、游戏、暂停（压低）与结束界面。
- **恐龙题材**：三种恐龙分别为陆行快速的迅猛龙、陆行重装的霸王龙与飞行盘旋的翼龙；均由基础几何体程序化拼装并带解析动画。
- **零依赖、离线、可验证**：沿用同级 `tank-war` 的组织原则——经典脚本 + IIFE（不使用受 `file://` CORS 限制的 ES Module）、无第三方库、无 CDN、无外部资源请求；提供 `window.__RIFT__` 调试接口与零依赖端到端测试。

### 1.2 关键约束与设计取舍

| 约束 | 架构决策 |
| --- | --- |
| 双击 HTML 即可运行，不经过构建工具 | 运行产物为静态文件：`index.html` 仅引用同目录 `styles.css` 与 `game.js`；`game.js` 是经典脚本 + 单一 IIFE，不使用 ES Module。`tools/build.mjs` 仅用于开发期合并源码，运行游戏不需要 Node.js |
| 零第三方依赖、离线可用 | 不引入 Three.js、游戏引擎、音频文件或图片。3D 渲染、模型、粒子、星空、远山、云团、爆炸、音乐与音效全部由原生 Canvas 2D / Web Audio API 代码实时生成；唯一外部素材是两套开源字体（得意黑子集 + Barlow Condensed），已以 base64 内嵌进 `styles.css`，避免 `file://` 字体跨域问题 |
| 已有 `tank-war` 作为实现范式 | 保持“原生脚本 + Canvas + Web Audio + Node 内置测试驱动本机浏览器”的技术路线与文件组织方式；在此之上新增源码模块合并工具与更完整的端到端测试 |
| 需要“3D 视角”而非 2D 伪透视 | 自研轻量软件 3D：真实相机基向量、透视投影、近平面裁剪、背面剔除、世界法线光照、线性雾、画家算法与深度排序的加色发光通道；所有实体以三维网格与变换矩阵描述 |
| 恐龙需同时包含行走与飞行 | 图鉴固定为 `raptor`（陆行）、`rex`（陆行）、`ptera`（飞行）；每类恐龙的碰撞半径、速度修正、权重、根节点高度与可动部件独立配置；`MONSTER_INFO.kind` 标明 `walk` / `fly` |
| 恐龙、岩壁与道路需要写实、线条平滑 | 新增 `primLoft / primSpine / primEllipsoid` 三种平滑放样基元：恐龙躯干、颈、颅吻、尾、四肢与石拱均为连续椭圆截面放样，轮廓圆润；峡谷岩壁为沿道路放样的连续阶地截面（近景 18 列、远景 8 列），石塔巨峰用放样旋转体；配色改为自然低饱和保护色 / 反荫蔽与砂岩地层，移除霓虹灯条、出生光环、弹跳缩放与夸张摆动 |
| 道路两侧需呈现连续峡谷，高低错落、部分直入云霄且不占据路面 | 每侧整段生成首尾无缝的阶地峡谷岩壁（`addCanyonWall`，全局相位周期 352 与区块循环一致）：三层陡直崖壁 + 两级水平岩棚 + 盖岩平顶，崖高 15–55 随里程起伏；36% 概率在岩壁之后追加 54–81 的擎天石塔；崖脚最内侧顶点 x ≥ 15.2，全部岩壁与路侧景物都在路缘（|x| = 13.8）之外 |
| 静音模式需要可切换按键 | `M` 键在任意界面切换全部声音静音 / 恢复；右上角声音按钮带 `M` 角标，HUD 底部提示、主菜单操作条与暂停弹层都显示 `M 静音` |
| 游戏须随分数动态变化难度 | 所有生成参数都是 `(difficulty, score)` 的纯函数：分数每增加 120 威胁等级 +1（最高 9 级），波次数量、速度、间隔、同屏上限、障碍间隔随等级连续变化；`game.params` 每帧刷新 |
| 声音贯穿全流程且提示音彼此区分 | 单一 `AudioEngine` 拥有独立音乐、音效、环境声总线；配乐按小节读取昼夜情绪；暂停只压低音乐不停止调度；静音作用于主增益；三类命中音效使用完全不同的合成配方 |
| 动画与性能需要兼顾 | 巡航场景约 1,100–1,500 个可见面片、困难极限波次约 30 FPS；峡谷区块分近 / 远景两套 LOD 网格；发光使用量化颜色缓存的 64×64 贴图；渲染倍率按屏幕上限 1.5 / 1.25；远雾面片、屏幕外与亚像素面片剔除；放样管只在可见端保留端盖，不可见端面在建模阶段省略 |
| 可测试、可复现 | 所有逻辑通过 `window.__RIFT__` 暴露；测试使用 Node.js 22+ 内置 `node:test`、`fetch` 与 `WebSocket` 通过 DevTools 协议驱动本机 Edge / Chrome，直接打开 `file://` 页面 |

### 1.3 需求追踪矩阵

| 需求 | 主要实现位置 | 自动化验证（`tests/game.test.mjs`） |
| --- | --- | --- |
| 1. 白天 / 黑夜模式 | `src/00-config.js`（`THEMES`）、`src/30-models.js`（`buildPalette`）、`src/40-world.js`（`drawSky`、主题过渡）、`src/70-ui.js`（`setTheme`）、`src/10-audio.js`（`setMood`） | 第 2 组：按钮与 `N` 键切换、`themeMix` 过渡、`data-theme`、`audio.mood` |
| 2. 左右方向键移动 | `src/00-config.js`（`stepPlayerPhysics`）、`src/60-game.js`（`updatePlaying`、`_updateCamera`、`_submitEntities`）、`src/70-ui.js`（`KEY_ACTIONS`） | 第 4 组：方向键位移、左右边界 ±10.6 |
| 3. 上下方向键加 / 减速 | `stepPlayerPhysics`、`src/60-game.js`（引擎声、镜头 FOV）、`src/70-ui.js`（速度面板、速度晕影） | 第 4 组：加速 / 减速、上限 44、下限 17、HUD 数值 |
| 4. 3D 视角显示运动与射击 | `src/20-render.js`（`Renderer3D`）、`src/30-models.js`、`src/40-world.js`、`src/50-effects.js` | 视觉截图、页面无异常、`renderer.stats` |
| 5. 三档难度与递增 | `DIFFICULTIES`、`getSpawnParams`、`src/70-ui.js`（难度卡片与摘要） | 第 3 组：菜单交互与三档参数单调性 |
| 6. 恐龙触碰即结束 | `src/60-game.js`（`_updateMonsters`、`_triggerGameOver`、`updateDying`）、`src/70-ui.js`（`onDying`、`showGameOver`） | 第 10 组：`dying → gameover`、结算文案 |
| 7. 击中怪物 +10 | `src/60-game.js`（`_fire`、`_updateBullets`、`_destroyMonster`）、`src/70-ui.js`（`onScoreChange`） | 第 5 组：命中 +10、错线不命中、击杀计数 |
| 8. 障碍物与 −20 扣分 | `src/60-game.js`（`_spawnObstacleRow`、`_updateObstacles`）、`src/30-models.js`（两类障碍） | 第 5 组：碰撞 −20、无敌帧、变道躲避 |
| 9. 初始分数 100 | `START_SCORE`、`Game.startGame` | 第 1、4 组 |
| 10. 星核随机生成与 +100 | `src/60-game.js`（`_maybeSpawnEnergy`、`_spawnEnergy`、`_collectEnergy`）、`src/30-models.js`（`submitEnergy`） | 第 5 组：星核 +100；第 6 组：波次混入星核 |
| 11. 按分数动态生成 | `getThreat`、`getSpawnParams`、`rollWaveSize`、`_updateSpawning`、`_spawnWave` | 第 3 组纯函数；第 8 组 4 秒实际生成对比 |
| 12. 全过程背景音效 | `src/10-audio.js`（`startMusic`、`startAmbience`、`setEngine`、`setPaused`、`setPlaying`）、`src/70-ui.js`（首次交互解锁） | 第 4 组输出电平；第 10 组结束界面持续运行与调度推进 |
| 13. 三种不同逼真提示音 | `playHitMonster`、`playHitEnergy`、`playHitObstacle`（`src/10-audio.js`） | 第 5 组：三种音效记录互相独立；调试日志 `audio.sfxLog` |
| 追加：恐龙（行走 + 飞行） | `MONSTER_INFO`、`rollMonsterType`、`buildRaptorModel`、`buildPteraModel`、`buildRexModel` | 第 6 组：图鉴、`kind` 与生成池 |
| 追加：仿照 `tank-war` 直接打开无依赖 | 经典脚本产物、字体内嵌、`tools/build.mjs` | 第 1 组：无外部资源、仅引用同目录 `game.js` / `styles.css` |
| 追加：写实恐龙 / 峡谷道路与平滑线条 | `src/20-render.js`（`primLoft / primSpine / primEllipsoid`）、`src/30-models.js`（三种放样恐龙、`countershade`）、`src/40-world.js`（`addMountain`、`addRockArch`、`drawGround`、`drawRoad`）、`src/00-config.js`（`THEMES`） | 视觉截图、面数统计与全程无异常 |
| 追加：连续峡谷岩壁、高墙与直入云霄石塔、不占据路面 | `src/40-world.js`（`addCanyonWall`、`getCanyonPhases`、`wrapBump`、`addMountain` 石塔、`buildSceneryChunk`）、LOD 提交 | 第 7 组：非石拱区块最小 \|x\| ≥ 14.0、石拱跨路净空、存在 ≥ 54 高峰 |
| 追加：静音切换按键 `M` | `src/70-ui.js`（`onKeyDown` 的 `KeyM`、`toggleSound`、`updateSoundUI`）、`index.html`（HUD / 菜单 / 暂停提示与按钮 `M` 角标） | 第 9 组：`M` 静音与四处提示文案 |
| 追加：本地排行榜（按得分由高到低） | `src/60-game.js`（`RECORDS_KEY`、`loadRecords` / `saveRecords` / `normalizeRecord` / `sortRecords`、`_saveRecord`）、`src/70-ui.js`（`renderMenuBoard`、`renderBoard`、`openBoard` / `closeBoard`）、`index.html`（`#menuBoard`、`#screenBoard`、`#boardBtn`、`#overRank`、`#overBoardBtn`） | 第 11 组：空榜、自动记录、降序排序、同分与脏数据、前 10 截断、TOP 5 卡片、弹层与「本局」高亮、刷新持久化 |

---

## 2. 总体架构

### 2.1 分层视图

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                              浏览器运行时（file://）                          │
│                                                                              │
│  index.html（语义骨架：Canvas / HUD / 准星 / 浮动文字 / 菜单 / 暂停 / 结算 / 触控）│
│      │ DOM 事件（click / pointerdown / keydown / visibilitychange）           │
│      ▼                                                                       │
│  styles.css（设计令牌 + 昼夜主题变量 + 布局 + 动效 + 响应式，内嵌 5 个字体）    │
│      ▲ class / style / textContent                                          │
│      │                                                                       │
│  src/70-ui.js — UI 控制器                                                    │
│      │ 调用状态动作                     ▲ 回调（onScoreChange / showGameOver…）│
│      ▼                                  │                                    │
│  src/60-game.js — Game（状态机 / 物理 / 生成 / 碰撞 / 计分 / 镜头 / 渲染提交） │
│      │            │               │                  │                       │
│      ▼            ▼               ▼                  ▼                       │
│  src/40-world.js  src/50-effects.js  src/30-models.js  src/20-render.js      │
│  World（天空/   Effects（粒子池 /  Models（调色板 /   Renderer3D（变换 /     │
│  峡谷/路面）      冲击波 / 碎片）      网格 / 提交辅助）  裁剪 / 光照 / 合批）  │
│      │                                                            ▲          │
│      └────────────────────── 提交至同一帧缓冲 ────────────────────┘          │
│                                                                              │
│  src/10-audio.js — AudioEngine（独立于渲染：Web Audio 配乐 / 环境 / 引擎 / 音效）│
│  src/00-config.js — 纯数据与纯函数（常量 / 难度 / 威胁公式 / 物理 / 色板）       │
│  src/80-main.js — 启动、resize、requestAnimationFrame 主循环、window.__RIFT__   │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 每帧运行时序

```
requestAnimationFrame(now)
  │  dt = clamp((now - last)/1000, 0, 0.1)；传给 Game 后内部再限制到 0.05
  ▼
Game.frame(dt)
  ├─ state === 'playing' → time += dt → updatePlaying(dt)
  │    输入合并 → stepPlayerPhysics → 加速状态平滑 → 开火/炮口计时 → 震屏衰减
  │    → 玩家尾焰粒子 → _updateSpawning → _updateMonsters（可能触发死亡）
  │    → _updateEnergies → _updateObstacles（可能扣分）→ _updateBullets（命中结算）
  │    → 弹道/星核粒子 → Effects.update → _refreshThreat
  ├─ state === 'menu'    → time += dt → updateMenu(dt)（展示艇巡游、缓慢滚动）
  ├─ state === 'dying'   → time += dt → updateDying(dt)（慢速推进、计时 1.1s 后进入 gameover）
  ├─ state === 'paused' / 'gameover' → 不推进游戏时间
  └─ World.update(worldDt, dt, time, worldSpeed)
       ├─ 主题 mix 向目标插值（使用真实 dt，暂停时也生效）→ 重建调色板
       ├─ 瓦片 / 峡谷区块按世界速度滚动并循环
       └─ 浮尘、速度线推进
  ▼
Game.render(dt)
  ├─ _updateCamera(dt)（暂停时保持不变）
  ├─ Renderer3D.beginFrame(palette)
  ├─ World.drawSky → drawGround → drawRoad（直接绘制层）
  ├─ World.submitScenery（峡谷区块网格 + 晶簇光晕）
  ├─ _submitEntities（障碍、恐龙、星核、玩家、尾焰、炮口、子弹）
  ├─ Effects.submit（3D 碎片进入实体通道，粒子与冲击波环进入发光通道）
  ├─ Renderer3D.flushDecals（阴影贴花）
  ├─ World.submitGlows（路缘延长线、浮尘、速度线）
  ├─ Renderer3D.flush（实体深度排序绘制 → 加色通道排序绘制）
  └─ UI.updateFrame（准星投影/锁定、障碍预警、航速、动态威胁、计数）
```

> `Game.frame` 结束时还会调用 `AudioEngine.setEngine(level, active)`，让引擎声随航速与状态连续变化。

### 2.3 模块职责与依赖

| 顺序 | 源文件 | 行数 | 对外暴露（同一 IIFE 作用域内） | 职责与依赖 |
| --- | --- | --- | --- | --- |
| 00 | `src/00-config.js` | 394 | 常量、`DIFFICULTIES`、`MONSTER_INFO`、`THEMES`、纯函数 | 无依赖。所有数值与公式的唯一事实来源；也提供 `hexToRgb` / `mixRgb` / `rgbStr` / `rgbaStr` / `smoothstep` / `mulberry32` / `shuffle` 等基础工具 |
| 10 | `src/10-audio.js` | 963 | `AudioEngine` | 仅依赖浏览器 Web Audio API。音乐调度、环境声、引擎、音效合成与总线状态机 |
| 20 | `src/20-render.js` | 858 | 矩阵工具、`MeshBuilder`、7 种几何体生成器、`Renderer3D` | 不感知游戏规则；输入网格、变换、调色板与发光原语，输出合批后的 Canvas 绘制 |
| 30 | `src/30-models.js` | 678 | `buildPalette`、模型缓存 `getModels()`、恐龙/障碍/星核提交函数 | 依赖 config 与 renderer 接口。定义实体色板、玩家、三种恐龙、星核核心、两类障碍与碎片网格 |
| 40 | `src/40-world.js` | 710 | `buildSceneryChunk`、`World` | 依赖 config、models（调色板）与 renderer。天空、远山、地面、路面、峡谷区块、浮尘、速度线与路缘发光 |
| 50 | `src/50-effects.js` | 341 | `Effects` | 依赖 models（碎片网格缓存）与 renderer 发光接口。对象池粒子、冲击波环、3D 碎片与组合特效 |
| 60 | `src/60-game.js` | 886 | `Game`、`loadBests` / `savePrefs` 等 | 依赖全部上述模块与 audio。状态机、输入采样、生成、碰撞、计分、镜头与渲染提交 |
| 65 | `src/65-share.js` | 365 | `SITE_URL`、`SHARE_CARD`、`buildShareText`、`renderShareCard` | 依赖 config 的 `DIFFICULTIES`、构建作用域中的 `TAU` 与 Canvas 2D。战绩文案拼装、日期 / 文件名时间戳工具与 1080×1440 战报海报绘制 |
| 70 | `src/70-ui.js` | 1,277 | `UI`、`KEY_ACTIONS` | 依赖 DOM、Game/Audio 的回调接口与 `65-share`。键盘 / 鼠标 / 触屏输入、HUD 同步、菜单、弹层与战绩分享（海报预览、PNG 导出、文案复制、系统分享） |
| 80 | `src/80-main.js` | 159 | 启动 IIFE、`window.__RIFT__` | 组装对象、主循环、尺寸适配、减少动态效果偏好与调试接口（含 `share` 与 `overlay.share`） |

### 2.4 源码合并与交付产物

```
src/00-config.js ─┐
src/10-audio.js  ─┤
src/20-render.js ─┤
src/30-models.js ─┤   tools/build.mjs（仅 Node 内置模块）
src/40-world.js  ─┼──────────────────────────────────────► game.js（约 276 KB，经典脚本 + IIFE）
src/50-effects.js─┤
src/60-game.js   ─┤
src/65-share.js  ─┤
src/70-ui.js     ─┤   src/styles.css + assets/fonts/*.woff2 ─► styles.css（约 355 KB，字体转 base64）
src/80-main.js   ─┘
```

- 构建脚本按正则 `/^\d+-.*\.js$/` 排序读取 `src/` 下的脚本，各自去掉首尾空白后以注释分隔拼入 `(function () { 'use strict'; … })();`，文件顶部写入说明性 banner。
- `src/styles.css` 中的五个字体占位符（`__FONT_SMILEY__`、`__FONT_BARLOW_500__` … `__FONT_BARLOW_800__`）被替换为对应 `.woff2` 的 `data:font/woff2;base64,…`，生成 `styles.css`。
- 由于所有脚本最终位于同一函数作用域，模块之间通过顶层声明直接协作，没有模块加载器、没有打包运行时、没有 `import/export`。

### 2.5 坐标、单位与时间约定

- **世界坐标**：`+X` 向右，`+Y` 向上，`+Z` 为前进方向（远离镜头）。镜头位于 `z ≈ -12.8` 附近朝 `+Z` 观察；玩家固定在 `z = 0` 平面，世界通过让瓦片、区块与实体向 `-Z` 移动来滚动。
- **长度单位**：道路半宽 12.9（含路缘外沿 13.8），三条车道中心 `x = -7.4 / 0 / +7.4`，玩家横向范围 `±10.6`，恐龙生成于 `z = 128`，越过 `z = -16` 后回收。
- **速度**：世界航速单位/秒，HUD 用 `× 7.2` 换算为 km/h（17–44 → 122–317）；恐龙速度以“相对玩家的额外逼近速度”叠加在航速上。
- **时间**：`Game.time` 为游戏时间（暂停、结束冻结，`dying` 仍缓慢推进，用于动画相位）；`realTime` 始终累计。`World.update` 的主题过渡使用真实帧间隔，因此暂停时切换昼夜依然生效。
- **帧间隔**：`80-main.js` 将原始 `dt` 限制在 0.1 秒以内；`Game.frame` 内部再限制到 0.05 秒，避免切后台或卡顿后出现大跨度碰撞穿透。`dying` 状态下世界只按 `0.22 × dt` 推进。

---

## 3. 配置与数值系统（`src/00-config.js`）

### 3.1 核心常量

| 分组 | 常量 | 值 | 说明 |
| --- | --- | --- | --- |
| 计分 | `START_SCORE` / `SCORE_MONSTER` / `SCORE_ENERGY` / `PENALTY_OBSTACLE` | 100 / 10 / 100 / 20 | 初始分、击落恐龙、回收星核、撞击障碍 |
| 威胁 | `THREAT_STEP` / `MAX_TIER` | 120 / 8 | 每 120 分升 1 级；tier 0..8 对应 HUD 的 T1..T9 |
| 道路 | `ROAD_HALF` / `ROAD_EDGE` / `LANES` | 12.9 / 13.8 / `[-7.4, 0, 7.4]` | 路面半宽、路缘外沿、三条车道 |
| 横向 | `PLAYER_MIN_X` / `PLAYER_MAX_X` / `LATERAL_SPEED` / `LATERAL_RESPONSE` | -10.6 / 10.6 / 14 / 11 | 位置边界、最大横移速度（单位/秒）、指数响应系数 |
| 航速 | `BASE_SPEED` / `MIN_SPEED` / `MAX_SPEED` / `SPEED_ACCEL` / `SPEED_DECEL` / `KMH_PER_UNIT` | 28 / 17 / 44 / 15 / 19 / 7.2 | 默认巡航、下限、上限、加速度、减速度、显示换算 |
| 实体 | `SPAWN_Z` / `DESPAWN_Z` / `BULLET_SPEED` / `FIRE_COOLDOWN` | 128 / -16 / 150 / 0.15 | 生成面、回收面、子弹前进速度、射击冷却（秒） |
| 碰撞 | `PLAYER_HALF_WIDTH` / `MONSTER_HIT_DX` / `OBSTACLE_HALF_WIDTH` / `INVULN_TIME` | 0.62 / 1.45 / 2.0 / 1.1 | 玩家半宽、恐龙触碰纵向阈值、障碍半宽、撞击无敌时长 |
| 世界 | `TILE_LEN` / `TILE_COUNT` / `CHUNK_LEN` / `CHUNK_COUNT` / `WORLD_SPAN` | 16 / 22 / 44 / 8 / 352 | 22×16 = 8×44 = 352，瓦片与区块共用同一循环跨度 |

### 3.2 难度配置

| 字段 | 简单 | 中等 | 困难 | 含义 |
| --- | --- | --- | --- | --- |
| `spawnBase` / `spawnMin` | 2.6 / 1.35 | 1.9 / 0.85 | 1.35 / 0.55 | 恐龙波次基础间隔与最小间隔（秒） |
| `waveBase` | 1 | 2 | 3 | 基础上限内每波恐龙数 |
| `maxAliveBase` / `maxAliveStep` | 4 / 1 | 6 / 1 | 8 / 1 | 同屏上限基数与每级威胁增量 |
| `monsterSpeed` / `speedStep` | 6.2 / 0.08 | 9.6 / 0.09 | 13.2 / 0.10 | 恐龙基准速度与每级威胁乘数增量 |
| `obstacleBase` / `obstacleMin` | 3.8 / 2.05 | 2.9 / 1.45 | 2.2 / 1.05 | 障碍行基础 / 最小间隔 |
| `obstacleMaxActive` | 2 | 3 | 4 | 同屏障碍行上限 |
| `doubleObstacleTier` | 6 | 4 | 2 | 从该 tier 起允许生成双障碍行（概率 58%） |
| `energyChance` / `energyCooldown` | 0.5 / 3.8 | 0.46 / 3.8 | 0.4 / 3.8 | 每次符合条件波次的星核概率与冷却 |
| `bars` | 1 / 1 / 1 | 2 / 2 / 2 | 3 / 3 / 3 | 菜单卡片刻度条的显示数据（恐龙 / 速度 / 障碍） |

### 3.3 动态威胁纯函数

```js
getThreat(score)
  above    = max(0, score - 100)
  tier     = min(8, floor(above / 120))            // 0..8
  progress = tier >= 8 ? 1 : (above % 120) / 120
  toNext   = tier >= 8 ? 0 : 120 - (above % 120)

getSpawnParams(difficultyId, score)
  waveMin          = min(6, waveBase + floor(tier * 0.5))
  waveMax          = min(6, waveMin + (tier >= 1 ? 1 : 0))
  interval         = max(spawnMin, spawnBase * (1 - tier * 0.07))
  speedMul         = 1 + tier * speedStep
  monsterSpeedMin  = monsterSpeed * 0.86 * speedMul
  monsterSpeedMax  = monsterSpeed * 1.14 * speedMul
  maxAlive         = maxAliveBase + tier * maxAliveStep
  obstacleInterval = max(obstacleMin, obstacleBase * (1 - tier * 0.045))
  doubleObstacle   = tier >= doubleObstacleTier
```

其他纯函数：`rollWaveSize(params, aliveCount)` 在 `waveMin..waveMax` 间按 55% 概率取上限并受剩余同屏空间限制；`rollMonsterType(tier)` 按威胁分段抽取恐龙；`applyScoreDelta(score, delta)` 实现 0 分下限；`stepPlayerPhysics(state, input, dt)` 负责横向指数插值、边界截断与速度加减，被单元测试与正式逻辑共用；`speedToKmh` / `speedRatio` 负责显示与镜头归一化。

各难度在 T1 与 T9 的生成参数：

| 难度 | 首波（T1） | 速度区间 T1 → T9 | 波次间隔 T1 → T9 | 同屏上限 T1 → T9 | 障碍间隔 T1 → T9 |
| --- | --- | --- | --- | --- | --- |
| 简单 | 1 | 5.3–7.1 → 8.7–11.6 | 2.60s → 1.35s | 4 → 12 | 3.80s → 2.43s |
| 中等 | 2 | 8.3–10.9 → 14.2–18.8 | 1.90s → 0.85s | 6 → 14 | 2.90s → 1.86s |
| 困难 | 3 | 11.4–15.0 → 20.4–27.1 | 1.35s → 0.59s | 8 → 16 | 2.20s → 1.41s |

### 3.4 恐龙图鉴配置 `MONSTER_INFO`

| 键 | 名称 | `kind` | 碰撞半径 | 半深 | 速度修正 | 横向摆动 |
| --- | --- | --- | --- | --- | --- | --- |
| `raptor` | 迅猛龙 | `walk` | 1.20 | 1.20 | +1.8 | 0 |
| `ptera` | 翼龙 | `fly` | 1.25 | 1.05 | +0.4 | ±0.85 单位正弦 |
| `rex` | 霸王龙 | `walk` | 1.55 | 1.35 | -2.4 | 0 |

生成权重：`tier < 1` 时迅猛龙 62 / 翼龙 38；`1 ≤ tier < 3` 时 48 / 34 / 霸王龙 18；`tier ≥ 3` 时 42 / 33 / 25。单个波次内连续三次抽到同一类型会被强制替换为迅猛龙或翼龙。

### 3.5 昼夜主题 `THEMES` 与调色板构建

`THEMES.day` / `THEMES.night` 各自定义天空、雾、地层崖壁（`cliffDark / cliffNear / cliffMid / cliffPale / cliffFar`）、坡积裙、地表、砾石、灌木、道路、路缘、反光片、粒子与云等自然低饱和主题色，以及雾近远、云量、星空与月亮透明度、粒子大小 / 透明度、晶体发光、反光片强度等标量。`src/30-models.js` 的 `buildPalette(mix)` 是唯一把主题插值成渲染调色板的地方：

- 对 `PALETTE_KEYS` 与实体色表（`ENTITY_COLORS`：玩家、恐龙、星核、障碍、子弹等）逐通道线性插值；
- 对晶体额外提亮（夜间 ×1.12，保持自然矿物色调）；
- 计算视觉太阳/月亮方向 `sunDir` 与光照方向 `lightDir`（白昼 `[-0.5, 0.68, -0.54]` → 黑夜 `[0.34, 0.62, -0.68]` 归一化；低角度暖阳自左前上方，夜间冷月光自右前上方）；
- 输出着色参数：`lightInt` 0.76→0.54、`lightColor`（白昼 `[1, 0.9, 0.78]` → 黑夜 `[0.64, 0.75, 1]`）、`ambSky`（`[0.5, 0.54, 0.62]` → `[0.33, 0.38, 0.6]`）、`ambGround`（`[0.34, 0.27, 0.22]` → `[0.11, 0.1, 0.21]`）；`fog` 与雾近远来自主题；
- 输出 `raw` 标量（`starOpacity`、`moonOpacity`、`cloudOpacity`、`particleOpacity`、`postGlowIntensity` 等）与 `glow` 颜色快捷表。

调色板仅在 `themeMix` 变化（过渡进行中）时重建，平时复用同一对象。

---

## 4. 游戏循环与状态机（`src/60-game.js`）

### 4.1 状态机

```
                 ┌─────────────────────────────┐
                 │            menu             │◄──────────── Esc / 返回机库
                 └──────────────┬──────────────┘
                        Enter / 点火出发
                                ▼
         P / Esc / 暂停按钮  ┌─────────┐  继续 / P / Enter
        ┌────────────────────► paused  ├────────────────────┐
        │                    └────┬────┘                    │
        │                         │ 返回机库                  ▼
        │                         └──────────────────► menu  │
        ▼                                                   │
   ┌─────────┐  恐龙触碰掠光艇  ┌───────┐  1.1s 死亡演出  ┌──────────┐
   │ playing ├────────────────►│ dying ├────────────────►│ gameover │
   └────┬────┘                 └───────┘                 └────┬─────┘
        │ 重新开始 / 重开                                       │ Enter / 再战一局
        └───────────────────────────► playing ◄────────────────┘
                                        │ Esc / 返回机库 → menu
```

| 状态 | 时间 | 世界滚动 | 实体推进 | 镜头 | 音频 | HUD |
| --- | --- | --- | --- | --- | --- | --- |
| `menu` | 推进 | 14–15.5 单位/秒 | 仅展示艇尾焰 | 展示巡游机位 | 音乐 92%、风声、怠速引擎、无玩法音效 | 菜单可见，HUD 隐藏 |
| `playing` | 推进 | 玩家当前航速 | 全部更新与碰撞 | 追尾视角 | 全部开启，引擎随航速 | 全部显示 |
| `paused` | 冻结 | 0 | 停止 | 保持上一帧 | 音乐压至 12%，引擎静音 | HUD 淡出至 12%，暂停面板 |
| `dying` | 推进 | `0.22 ×` 死亡时航速 | 慢速漂移、无碰撞 | 推近 + 上摇 + 震动 | 游戏结束爆炸音；引擎静音；音乐继续 | HUD 面板隐藏 |
| `gameover` | 冻结 | 0 | 停止 | 保持 | 音乐继续（90% 左右） | 结算面板，顶部操作仍可用 |

### 4.2 主循环与状态转移入口

- `Game.frame(rawDt)`：全局推进与状态分发；末尾按状态计算 `worldDt / worldSpeed` 调用 `World.update`，并更新引擎声。主题过渡在暂停时仍可进行（`World.update` 接收真实 `dt`）。
- `startGame(diff)`：重置分数 100、击杀/星核/撞击/弹道/实体/特效与统计（`spawnedMonsters`、`waves`、`energySpawned`、`obstaclesSpawned`、`shots`），设置初始计时器（`spawnTimer 0.65`、`obstacleTimer 2.1`、`nextEnergyTime 2.6`），清空输入与暂停状态，调用 `audio.unlock() / setPaused(false) / setPlaying(true) / playStart()`，最后通知 `ui.onGameStart`。
- `setPaused(paused)`：仅在 `playing ↔ paused` 间切换；暂停时清空所有输入并调用 `audio.setPaused(true)`；恢复时 `ui.onPause(false)` 会失焦按钮并让 HUD 重新同步。
- `backToMenu()`：清空实体与特效、恢复展示艇、音乐回到菜单音量并停止引擎。
- `initTheme(theme)` 由启动脚本在读取本地偏好后调用，立即设置 `themeMix` 为 0 或 1。
- `toggleTheme(name)`：立即切换 CSS 主题与音乐情绪，并启动世界约 1.1 秒（`1 / 1.1` 每秒）的 `themeMix` 过渡；写入偏好。
- `setDifficultyFromMenu(id)`：仅在 `menu` 状态生效，写入偏好并刷新菜单摘要。

### 4.3 输入抽象

`UI` 维护三套输入源并合并到 `Game`：

| 逻辑动作 | 键盘 `KEY_ACTIONS` | 触控 `data-touch` | 鼠标 | 合并方式 |
| --- | --- | --- | --- | --- |
| `left` | `ArrowLeft` / `KeyA` | `.tbtn-left` | — | `keys.left \|\| touch.left` |
| `right` | `ArrowRight` / `KeyD` | `.tbtn-right` | — | 同上 |
| `up` | `ArrowUp` / `KeyW` | `.tbtn-up` | — | 同上 |
| `down` | `ArrowDown` / `KeyS` | `.tbtn-down` | — | 同上 |
| `fire` | `Space` | `.tbtn-fire` | 按住画布左键 `mouseFire` | 三者取或 |

触控按钮通过 Pointer Events + `setPointerCapture` 实现按住；`fire` 松开后延迟 110ms 才清除按下态（且仅当按钮未被再次按下），保证轻点也至少发射一发。窗口失焦或切到后台时 `blur` 监听清空输入；隐藏标签页时自动进入暂停。

### 4.4 生成系统

#### 恐龙波次

```
_updateSpawning(dt):
  params = getSpawnParams(difficulty, score)        // 每帧按当前分数重算
  spawnTimer -= dt
  if spawnTimer <= 0:
    n = rollWaveSize(params, monsters.length)
    if n > 0: _spawnWave(n, params); spawnTimer = params.interval × rand(0.86, 1.14)
    else:     _maybeSpawnEnergy(null); spawnTimer = 0.25     // 同屏已满时仍检查星核

_spawnWave(n, params):
  lanes = shuffle([0, 1, 2])
  对第 i 只恐龙：
    type  = rollMonsterType(params.tier)（防三连相同）
    lane  = lanes[i % 3]
    x     = clamp(LANES[lane] + rand(-1.15, 1.15), ±(10.6 - 0.7))
    z     = SPAWN_Z + i × 4.6 + rand(0, 2.4) + (waves % 2) × 1.4
    speed = clamp(rand(params.monsterSpeedMin, params.monsterSpeedMax) + type.speedOffset, 3.5, 36)
    age = 0, scale = 0.02（easeOutBack 弹出 0.28s）, phase / animOffset 随机
    生成传送门粒子与扩散环（effects.spawnPortal）
  _maybeSpawnEnergy(lanes)
```

- 波次内恐龙按 4.6 单位的纵向间距依次排开，前三只尽量落在不同车道，附加 ±1.15 的横向抖动。
- 每只恐龙携带自己的 `speed`，因此高分阶段既有数量增长，也有个体速度增长。
- `debugFreeze` 仅由测试接口开启，开启后 `_updateSpawning` 直接返回。

#### 星核（能量包）

- `_maybeSpawnEnergy(lanesHint)` 在 `energies.length === 0 && elapsed >= nextEnergyTime` 时，掷骰 `Math.random() < energyChance`；若已超过保底时间（`elapsed >= nextEnergyTime + 7`）则必定生成。
- 位置：从当前波次 `lanesHint` 随机挑一条车道，`x = clamp(LANES[lane] + rand(-1.15, 1.15), ±(10.6 - 0.8))`，`z = SPAWN_Z + rand(4, 15)`，即位于恐龙波次之中。
- 生成后 `nextEnergyTime = elapsed + 3.8 + rand(0, 1.6)`。移动速度为 `player.speed + 1.6`，横向做 `±0.45 × sin(1.6t + phase)` 轻微摆动，越界回收。

#### 障碍行

```
obstacleTimer -= dt
if obstacleTimer <= 0:
  maxZ = 当前障碍中最大的 z（最新生成的一行）
  spaced = obstacles.length === 0 || maxZ <= SPAWN_Z - 26     // 行间距至少 26 单位
  if spaced && obstacles.length < difficulty.obstacleMaxActive:
    _spawnObstacleRow(params)
    obstacleTimer = params.obstacleInterval × rand(0.86, 1.12)
  else:
    obstacleTimer = 0.14                                        // 稍后重试
```

- `_spawnObstacleRow`：基础生成 1 个障碍；当 `params.doubleObstacle` 为真时有 58% 概率从打乱的三条车道中取两条各放一个，始终留下至少一条空车道。
- 类型在 `rock`（岩堆路障）与 `pylon`（钢架路障）之间等概率选择；位置 `x = LANES[lane]`、`z = SPAWN_Z + rand(-1.2, 1.2)`。
- 障碍以与玩家相同的航速向 `-Z` 移动（停在路面上的参照系）。

### 4.5 实体更新与碰撞规则

| 实体 | 更新 | 碰撞 / 触发判定 |
| --- | --- | --- |
| 玩家 | `stepPlayerPhysics`：横移 `vx += (dir × 14 - vx) × (1 - e^{-11dt})`，位置截断至 ±10.6；`↑` 以 15/s² 加速、`↓` 以 19/s² 减速，夹在 17–44；`invuln` 递减；`accelSm` 指数平滑 | 撞障碍后 `invuln = 1.1`、`speed = max(17, speed - 5)` |
| 迅猛龙 / 霸王龙 | `z -= (player.speed + m.speed) × dt`；`scale = 0.9 + 0.1 × smoothstep(0, 0.55, min(1, age / 0.55))`（不再弹跳缩放，0.55 秒内由 0.9 倍平滑长到 1.0 倍） | `hd = halfDepth × 0.82`；`m.z - hd ≤ 1.2 && m.z + hd ≥ -0.45` 且 `|m.x - p.x| < 1.45 + (rex ? 0.28 : 0)` → `_triggerGameOver` |
| 翼龙 | 同上，且 `x = clamp(baseX + sin(2.2t + phase) × 0.85, ±10.6)`；以横向速度 `swayV = cos(2.2t + phase) × sway × 2.2` 计算目标偏航 `clamp(swayV × 0.16, ±0.36)`，再以 `1 - e^{-3.2dt}` 指数平滑得到 `faceYaw`（盘旋压坡度） | 同上（无额外半径） |
| 星核 | `z -= (player.speed + 1.6) × dt`；`x = baseX + 0.45 sin(1.6t + phase)` | 不被玩家直接拾取，必须被子弹击中；越过 `DESPAWN_Z` 回收 |
| 障碍 | `z -= player.speed × dt` | 若 `invuln ≤ 0` 且 `o.z - halfDepth ≤ 1.2 && o.z + halfDepth ≥ -0.7` 且 `|o.x - p.x| < 2.0 + 0.62 - 0.08 = 2.54` → 扣 20 分、无敌 1.1 秒、减速 5、移除障碍、触发撞击特效与音效；`invuln > 0` 时不判碰撞也不计擦身 |
| 障碍擦身 | — | 未命中且 `|dx| < halfWidth + 2.4` 时标记 `missed`；当 `o.z + halfDepth < -0.9` 且尚未呼啸过时播放 `playNearMiss` |
| 子弹 | `prevZ = b.z; b.z += 150 × dt`（沿玩家开火时的 `x` 直线前进） | 对每个恐龙 / 星核 / 障碍计算本帧扫掠区间是否相交，取 `z` 最小（最先遇到）的目标；恐龙：`b.z ≥ m.z - (halfDepth × scale + 0.3) && prevZ ≤ m.z + hd && |dx| < radius + 0.18`；星核：`±1.15`、`|dx| < 1.35`；障碍：`±(halfDepth + 0.15)`、`|dx| < halfWidth + 0.12` |

补充规则：

- 子弹生成于 `(player.x, 1.28, 2.05)`，越过 `SPAWN_Z + 18` 后回收；障碍会拦截子弹并产生 `bulletImpact` 火花，但不扣血也不得分。
- 恐龙与障碍的更新顺序在子弹之前：若同一帧恐龙已触碰玩家，则立即进入死亡流程，不再处理后续子弹与障碍。
- 擦身而过不会给分，仅提供声音反馈与紧张感。
- 恐龙与星核的命中高度仅用于特效与浮动文字定位（迅猛龙 1.3、霸王龙 1.85、翼龙 2.5、星核 1.95）。

### 4.6 计分、死亡与结算

- `_destroyMonster(m)`：移除恐龙、`effects.monsterHit`、`shake = max(shake, 0.24)`、`audio.playHitMonster()`、`kills++`、`score = applyScoreDelta(score, 10)`，通知 `ui.onScoreChange(game, applied, 'monster', pos, '+10')`。
- `_collectEnergy(e)`：移除星核、`effects.energyHit`、`shake = max(shake, 0.16)`、`audio.playHitEnergy()`、`cores++`、+100 分，并通过 UI 触发金色闪光。
- `_updateObstacles` 碰撞分支：`score = applyScoreDelta(score, -20)`；`applied` 可能因 0 分下限小于 20，此时显示实际变化值；否则显示 `-20`。`hits++`、`invuln = 1.1`、`speed -= 5`、`shake = max(shake, 1.0)`、`effects.obstacleHit`、`audio.playHitObstacle()`、UI 红色闪光与浮动文字。
- `_triggerGameOver(m)`：记录 `deathStats`（score、kills、cores、hits、distance、elapsed、difficulty、threat、killer 中文名）、播放 `playerExplosion + monsterHit`、`shake = 1.5`、`audio.playGameOver()`、`audio.setEngine(0, false)`、通知 `ui.onDying`。
- `updateDying(dt)`：以 0.22 倍速漂移恐龙 / 障碍 / 星核，特效以 0.55 倍速更新，镜头推近；`deathTimer ≥ 1.1` 时进入 `gameover`：清空震动，调用 `_saveBest`（记录 `lastPrevBest` 并仅当超过旧纪录时写回）→ `ui.showGameOver(this, deathStats, newRecord)`。
- 结束面板：标题「任务终止」，原因「掠光艇被〈恐龙名〉拦截……」，六项统计、最高纪录、此前纪录与新纪录标签；最终得分以 `requestAnimationFrame` 在 850ms 内从 0 滚动到实际分数（`reduceMotion` 时直接显示）。

### 4.7 镜头模型

| 状态 | 位置 | 注视点 | FOV | 翻滚（roll） |
| --- | --- | --- | --- | --- |
| `menu` | `x = 1.55 + 0.5 sin(0.17t)`，`y = 8.35 + 0.22 sin(0.23t)`，`z = -15.6` | `(0.15 + 0.35 sin(0.13t), 2.55, 22)` | 57° | `0.01 + 0.014 sin(0.19t)` |
| `playing` | `x = 0.36 px`（平滑追踪），`y = 7.35 - 0.42 sr`，`z = -12.8 - 0.45 sr` | `(0.2 px, 2.15, 26)` | `60.5 + 7.2 sr + 0.25 × muzzleKick` | `-0.042 × clamp(vx / 14)` |
| `dying` / `gameover` | 以 `k = smoothstep(0, 1.05, deathTimer)` 推近：`y = 7.5 + 0.65k`，`z = -12.8 + 1.6k` | `(0.3 px, 2.3, 26 - 3k)` | `63 + 4.2k` | 基准翻滚 `+ 0.045k` |
| `paused` | 保持上一帧 `Renderer3D` 相机基不变 | — | — | — |

- `sr = speedRatio(player.speed)` 把 17–44 归一化到 0–1；加速时镜头略微拉高拉远并扩大 FOV，强化速度感。
- 震动 `shake` 每帧按 `e^{-3.6dt}` 指数衰减；位移抖动幅度为 `shake² × (0.5, 0.42)`，滚转抖动 `0.028`；`prefers-reduced-motion: reduce` 时整体乘以 0.25。
- 相机横向与翻滚使用 `1 - e^{-7dt}` 指数平滑；`paused` 时 `_updateCamera` 直接返回，保留上一帧写入 `Renderer3D` 的相机正交基。
- `Renderer3D.setCamera(x, y, z, tx, ty, tz, fovDeg, roll)` 由位置与注视点构造 `forward`，以 `right = normalize(up × forward)`、`up' = forward × right` 构成正交基，再绕 `forward` 旋转 `roll`。

### 4.8 渲染提交顺序（`_submitEntities`）

1. 障碍物（若 `z < cam.z - 6` 跳过）：提交网格、阴影椭圆与信标光晕（脉冲由 `sin(7.5t)` 驱动）。
2. 恐龙：调用 `submitMonster` 提交刚体与可动部件、根节点浮动/侧倾、阴影、眼睛光晕。
3. 星核：`submitEnergy` 提交核心与 4 颗卫星网格，并加入 2 个径向光晕、2 个陀螺环、8 条线框棱与 2 层光柱。
4. 玩家（死亡后跳过）：
   - 根变换 `makeT(px, 1.22 + 0.06 sin(3.1t), 0, 俯仰, -0.12 × bank, -0.46 × bank)`；`bank = clamp(vx / 14)`，俯仰含 `0.02 sr + 0.05 accelSm + 0.012 sin(2.2t)`；
   - `invuln > 0` 时以 18Hz 闪烁（隔帧跳过船体网格）；
   - 阴影、双引擎尾焰（喷口 + 焰心光晕 + 渐细拖线 + 末端光晕）、双炮口闪光（0.075 秒生命周期）。
5. 子弹：每发一个弹头光晕、发光拖线、亮芯线与前端光晕。
6. `Effects.submit` 与（随后由 `render()` 调用的）`World.submitGlows`、`World.submitScenery`。

---

## 5. 3D 渲染管线

### 5.1 变换与矩阵

- 变换 `T = { m: [9], t: [3] }`，`m` 为行主序 3×3 线性部分（旋转 + 缩放），`t` 为平移。
- `makeT(x, y, z, rx, ry, rz, sx, sy, sz)` 的旋转顺序为 `Ry × Rx × Rz`（先绕 Z 翻滚，再绕 X 俯仰，最后绕 Y 偏航）；`mulT(parent, child)` 组合父子变换（`m = mp·mc`，`t = mp·tc + tp`）；`makeTranslate` 提供纯平移快速路径。
- 场景区块与障碍只使用平移；玩家、恐龙部件、星核、碎片使用完整刚体/缩放变换。
- 相机侧变换不使用矩阵，而是把每个顶点相对相机的位置投影到 `right / up / forward` 三个基向量上；`project()` 与 `projectDir()` 供 UI 准星、天空元素与特效定位使用。

### 5.2 网格与几何体系统

**网格数据结构**：

```js
mesh = {
  verts: [x0, y0, z0, x1, y1, z1, ...],           // 扁平顶点数组
  faces: [{
    v: [i0, i1, i2, ...],                          // 3 个及以上顶点索引（凸/凹多边形）
    c: 'paletteKey' | [r, g, b],                   // 调色板键或静态 RGB
    e: 0 | 0.4 | 1,                                // 自发光程度（1 = 完全自发光，跳过光照）
    ds: true,                                      // 可选：双面（目前模型未使用）
    st: 'hazard',                                  // 可选：警示条纹特殊绘制
    a: 0.8,                                        // 可选：透明度
  }]
}
```

- `MeshBuilder.add(mesh, T, colorOverride, faceOpts)` 把子网格顶点经 `T` 变换后并入一个网格并重映射面索引；`buildMerged(fn)` 用于构建复合模型。
- `orientFaces(verts, faces, center)` 统一按“面法线应背离凸体中心”翻转绕序，保证背面剔除正确。
- 基础几何体：`primBox`（6 面，可按面指定颜色）、`primFrustum`（n 边平截头棱柱，可设顶半径 0.0001 生成锥体；默认不生成底面）、`primPyramid`（n 边棱锥；默认不生成底面）、`primOcta`（宝石形八面体）、`primIcosa`（二十面体，支持三轴缩放与 `altColor` 间隔着色）、`prismXZ`（XZ 平面多边形沿 Y 拉伸，用于机身与翼膜）。
- 平滑放样基元（写实化新增）：
  - `primLoft(rings, segs, color, opts)`：沿 Y 轴排列椭圆截面环的旋转体。环 `{ y, rx, rz?, ox?, oz?, c? }` 在 `rx / rz = 0` 时退化为极点；`colorFn(band, seg, segs)` 逐面配色（反荫蔽与条纹），`radialFn(ring, seg, segs)` 为每个顶点的径向起伏（山体的侵蚀叶瓣）；最后由 `orientFaces` 按环中心统一翻转绕序。石塔巨峰、拱顶盖岩、灌木枝叶均使用它；连续峡谷岩壁则使用下文 5.5 的自定义带状网格。
  - `primSpine(points, radii, segs, color, opts)`：沿三维折线放样的椭圆截面管，`radii[i]` 可分别指定横向 / 纵向半径；每个中心点由切向构造稳定正交截面（水平切向时截面朝上，竖直切向回退到固定参考轴）；每个面以所在段中点为参考做朝向翻转（`orientFaceToward`）；`colors` / `colorFn` 支持逐段、逐面配色；`capStart / capEnd` 默认生成三角扇端盖，可在端部埋入躯干或相邻部件时关闭以节省面数。恐龙的躯干、颈、颅吻、尾、四肢、爪、翼骨与石拱岩管都使用它。
  - `primEllipsoid(rx, ry, rz, lon, lat, color, opts)`：按纬度环生成的椭球（两极 + 若干纬度环，内部调用 `primLoft`），用于眼球、足掌与圆润巨石。
- 底部面片与端盖默认省略是有意的性能策略：嵌入躯干 / 地面的截面不可见，只有可见端才保留端盖。

### 5.3 `Renderer3D` 主流程

1. **帧初始化**：`beginFrame(palette)` 清空实体、发光、贴花队列并重置计数。
2. **直接层**（`World.drawSky / drawGround / drawRoad` 直接使用 `ctx` 与 `projectWorldPoly`）：
   - `projectWorldPoly(ptsWorld)` 把世界多边形变换到相机空间 → `_clipCamFlat` 在近平面 `z = 0.5` 处执行 Sutherland–Hodgman 裁剪 → 透视除法得到屏幕扁平点数组与平均深度 `z`。
   - 直接层不进入排序，用于天空、地面、路面、路缘、信标、车道线等“永远位于实体之下”的背景几何。
3. **`submitMesh(mesh, T)` 实体提交**：
   - 顶点变换到世界空间 `W[]` 与相机空间 `C[]`（复用按需扩容的 `Float64Array` 暂存区，避免逐帧分配）。
   - 对每个面：
     - 由前三个顶点求世界法线与单位化；
     - 背面剔除：`n · (camPos - p0) ≤ 0` 跳过（双面面片则翻转法线）；
     - 近平面裁剪 → 投影 → 屏幕包围盒外剔除（20px 余量）→ 亚像素面积剔除（`bw × bh < 1.1`）→ 深度超过 `fogFar` 剔除；
     - **光照**（非警示面）：`hemi = 0.5 + 0.5 ny`，`amb = mix(ambGround, ambSky, hemi)`，`diff = max(0, n · L) × lightInt`，`rgb = base × (amb + diff × lightColor)`；`e = 1` 时改为 `base × 1.08`，`0 < e < 1` 时按 `e` 向自发光色混合；
     - **雾化**：`ft = smoothstep(fogNear, fogFar, zAvg)`，向 `fog` 色混合；自发光面雾化系数 ×0.88；
     - 生成样式字符串、`stroke` 标记（仅 `zAvg < 20` 且包围盒两边 > 4px 的近面片描边，用于遮蔽抗锯齿缝）并推入 `solid` 队列。
   - 警示面（`st === 'hazard'`）不参与光照，在合批阶段以屏幕空间裁剪 + 斜条纹填充围绕屏幕包围盒绘制，透明度按雾衰减。
4. **发光与文字队列**：
   - `addGlow(worldPos, radius, color, alpha)`：相机空间变换后计算屏幕半径 `radius × f / zc`，世界半径 → 屏幕像素半径，超出视口剔除；存入 `k = 0`。
   - `addLine3D(a, b, color, widthWorld, alpha)`：两端点做近平面线段裁剪后投影，宽度按平均深度换算为像素，存入 `k = 1`。
   - `addPolyline3D(points, color, widthWorld, alpha, close)`：整条折线任一点在近平面后则跳过，存入 `k = 2`（用于冲击波环、陀螺环、月晕外的环绕线等）。
5. **贴花**：`queueShadow(x, z, rx, rz, alpha, y)` 入队；`flushDecals()` 在实体通道之前把 10 边形地面椭圆投影并以低透明深色填充，按深度雾淡出。
6. **`flush()` 合批绘制**：
   - `solid` 按 `z` 降序排序；逐面 `fillStyle = fill`、可选 `globalAlpha`、`beginPath` / `moveTo` / `lineTo` / `closePath` / `fill`，带 `stroke` 的面片再以同色 0.8px 描边。`hazard` 面片执行 `clip` + 条纹循环。
   - `glows` 按 `z` 降序排序；进入 `globalCompositeOperation = 'lighter'`：
     - `k = 0`：从 `_getGlowSprite(color)` 取 64×64 径向渐变贴图（颜色按 16 级量化缓存，最多 220 条后清空），`globalAlpha = alpha` 后 `drawImage`，半径上限 760px；
     - `k = 1 / 2`：`rgba(color, alpha)` 描边（圆头、圆角连接）。
   - 恢复合成模式与透明度。
7. **调试计数**：`stats.faces` 记录通过裁剪与剔除后进入队列的实体面数；`stats.drawn` 记录实际填充的面数。

### 5.4 直接绘制层细节

**天空（`World.drawSky`）**：

- 通过把相机水平前方 4000 单位处的点投影得到当前地平线屏幕高度 `horizonY`（受俯仰影响，限制在屏幕高度 10%–72%）。
- 先绘制天空垂直渐变（天顶 → 中部混合 → 地平线 → 天空辉光），再绘制地平线以下底色、地平线光带（颜色 `bandColor`，强度 `bandStrength`）与星空（190 颗，含 12% 亮星十字光芒与三色色温，闪烁相位独立）。
- 太阳与月亮共用同一条天空轨迹 `pal.sunDir`：白昼绘制径向光晕 + 暖色圆盘；黑夜绘制蓝紫光晕 + 两道倾斜椭圆星环 + 带 5 个陨石坑的月面。`moonOpacity` 同时作为月面透明度与太阳透明度 `1 - moonOpacity`，因此切换时日月在同一位置连续交替。
- 云层由 5 组预定义天空方向 + 每组 5 个径向渐变团块组成，颜色与透明度随主题插值，并带缓慢水平漂移。
- 远景台地剪影使用两套预计算台地（`ridgeFar` 12 个、`ridgeNear` 14 个，跨度 1500，平台型剖面 `smoothstep` 起坡 + 平顶 + 下坡；高度与宽度随机但较初版更参差），每 5px 采样一次形成平滑剪影，按相机偏航与横向位置产生视差，最后叠一层地平线雾带。

**地面（`drawGround`）**：8 个区块各自分为 2 段 22 单位长的地面多边形；每侧由内向外依次为砾石路肩（x 13.8–16.4，`y = -0.1`）、路肩外缘缓坡（16.4 → 19.6，`y` 由 -0.1 降至 -0.42）与峡谷地表（19.6 → 130），各区段按哈希做轻微色差；其上叠加每侧 2 块沙丘高光 / 干涸冲沟贴花与 5 颗路肩散石（按 x 位置落在路肩或缓坡高度上）。`_fillPoly` 按 `smoothstep(fogNear, fogFar, z)` 融合雾色。

**路面（`drawRoad`）**：

- 22 块瓦片按 `z` 降序处理；每块带稳定 `id`、宽 `±12.9`、长 16，被拆成两块 8 单位子面，用 `hash2(gid, …)` 做细微色差与冷热变化。
- 细节分两级 LOD：基础层在 `fogApprox < 0.92` 时绘制（车道虚线及其掉漆缺口、路侧实线、靠路缘积沙带与沙舌、分段路缘石顶面与细反光条）；附加的近处细节由 `near = 1 - smoothstep(64, 132, depth)` 控制（至多 2 块新旧沥青修补块、3 条车道的轮迹磨损与中部浮尘、三段折线裂缝、路缘石接缝与沙舌），远处自动省略以降低填充次数。
- 车道虚线位于 `x = ±3.7`（每 8 单位段 2 段，长 3.8，磨损透明度按哈希在 0.60–0.78 之间，自发光雾化 0.82），部分虚线叠加路面色掉漆缺口；路侧实线位于 `x = ±12.02`；靠路缘的积沙带（宽约 0.75）与随机沙舌覆盖在标线之上。
- 混凝土路缘石高 0.42：内侧立面 + 每 8 单位 3 段、带哈希明度与接缝的顶面 + 顶部细反光条（颜色 `edgeGlow`，`mul = 0.82 + 0.2 × themeMix`，透明度 `0.26 + 0.42 × themeMix`，自发光雾化 0.82）。
- 路侧轮廓标 `_drawPost` 仅在隔块瓦片且 `fogApprox < 0.78` 时绘制，落在 `x = ±14.25` 的砾石路肩上：由混凝土基座、细杆身、分隔箍、顶帽与朝前的反光片（`e = 1`）组成，夜间（`themeMix`）才叠加淡淡光晕；旧版的粗灯柱、常亮光球、条纹路缘与霓虹边条已全部移除。

### 5.5 场景循环与回收

| 对象 | 初始 `z` | 回收阈值 | 回收步长 | 说明 |
| --- | --- | --- | --- | --- |
| 路面瓦片（`tiles`） | `-24 + i × 16`，`i = 0..21` | `z < -32` | `+352` | 偶数编号瓦片带信标柱；22 为偶数，回收后奇偶性保持不变 |
| 峡谷区块（`chunks`） | `-22 + i × 44`，`i = 0..7` | `z < -45` | `+352` | 每块启动时用 `mulberry32(9109 + idx × 7717)` 生成一次，回收时保留 `idx`，图案周期 352 单位；同时生成近景 / 远景两套网格（`mesh` / `meshFar`） |
| 浮尘（`dust`，64 粒） | `x ∈ [-23, 23]`，`y ∈ [0.5, 12.5]`，`z ∈ [-8, 88]` | `z < -9.5` | `+100..106` | 随世界速度 0.22 倍后退并缓慢下落；绘制时叠 `sin` 漂移与闪烁 |
| 速度线（40 条） | 两侧 `x ∈ ±[5.5, 20.5]` | `z < -9` | `+84..92` | 透明度在 `speedRatio > 0.16` 后按 1.5 次幂增长，最大 0.5 |

**峡谷区块内容**（每侧独立随机；所有几何体顶点都位于路缘 `|x| = 13.8` 之外）：

- 每侧一整段连续无缝的阶地峡谷岩壁（`addCanyonWall(b, side, idx, cols)`；近景 18 列、远景 8 列，列距约 2.6 / 6.3 单位）：
  - 每列截面由全局里程 `g = idx × 44 + z` 处的周期函数生成（周期 352，与区块循环跨度一致；同一侧相邻区块在接缝处使用同一个 `g`，顶点一一重合，整条峡谷没有拼接缝）：崖顶高度 `H = 28.4 + 4.8 w4 + 2.8 w8 + 1.6 w12 + 2.0 w2 + 1.0 w16 + 0.45 w24 + 高墙凸起`（`w_k` 为对应周期的正弦项，相位按左右侧各自固定），沿路在 15–41 之间起伏，并在每侧两处由 `wrapBump` 形成的高墙区段抬升约 8–16（合计约 45–55）；崖脚位置 `Fx = 23.5 + 1.5 w4 + 0.7 w8 + 0.3 w12 + 0.2 w24 + 0.12 w16`，坡积裙宽度 `Wt = 4.3 + 0.8 w4 + 0.4 w8 + 0.14 w24`，最内侧顶点 `Fx − Wt ≥ 15.2`；
  - 12 个截面点构成 11 条色带：坡积裙（`Fx − Wt, -1.0` → 崖脚 `Fx, yT`，`yT = 0.19H + 0.5`）→ 三层陡直崖壁（每层拆成 57% 与 43% 两段，横向只外移 `b1 / b2 / b3 ≈ 0.65–1.2`，形成近 80° 的陡壁）→ 每层之间的水平岩棚（0.3 单位厚、向内收 `l1 / l2 ≈ 0.4–1.1`、`cliffPale`）→ 崖顶盖岩（0.5 高）与 3.4 单位宽的平顶台地（`cliffFar`）；
  - 地层配色：`talus` → 下层崖壁（右侧 `cliffNear / cliffDark`，左侧 `cliffMid / cliffNear`）→ 岩棚 `cliffPale` → 中层（右侧 `cliffMid / cliffNear`，左侧 `cliffMid / cliffDark`）→ 岩棚 → 上层（右侧 `cliffMid / cliffPale`，左侧 `cliffNear / cliffPale`）→ 盖岩 / 台地 `cliffFar`，左右两侧地层不同、沿崖壁水平连续；
  - 顶点直接写入自定义带状网格（每列 12 点、相邻两列之间 11 个四边形）；每个四边形以“岩体内部参考点”（该四边形最外点再向外 2.4、向下 0.9）调用 `orientFaceToward` 统一朝向路面；
- 约 36% 概率在岩壁之后追加一座擎天石塔（`addMountain`，`style = 'spire'`）：`x = ±(43 + rng × 9)`，R 5.6–8.0，高 54–81，近景 10 段 / 远景 6 段，带外挑盖岩，峰顶可越过云层与远山；
- 1 块主巨石 + 2 块碎石（`addBoulder`：`primEllipsoid` 7×4 / 5×3 段并做径向扰动；主石位于 `x = ±[17.0, 20.2]`）；
- 2 丛灌木（`addShrub`：每丛 2 支 4 段 2 色带的枝叶锥体，位于 `x = ±[14.9, 16.9]`，仅近景网格）；
- 约 72% 概率 1 簇晶簇（`x = ±[15.0, 15.9]`，2 根八面体晶柱，自发光 `e = 1`，记录 1 个光晕锚点，远景仅保留 1 根）；
- 2 块沙丘 / 冲沟贴花与 5 颗路肩砾石（仅位置与颜色数据，供 `drawGround` 使用）；
- 当 `idx % 4 === 2`（区块 2 与 6）时生成横跨峡谷的天然石拱 `addRockArch`：沿椭圆弧 `(rx = 18.5, ry = 13.0, baseY = -1.1)` 取 20 个中心点（远景 12 个），用 `primSpine` 放样成 10 段椭圆截面岩管（远景 6 段），进深半径 2.65–3.4、面内厚度 1.55–2.7（拱脚更厚），颜色沿拱圈按地层色带排列；拱顶与两肩再放 5 块放样盖岩（远景 3 块）。拱脚落地处 |x| ≈ 15.8，位于路缘之外，拱下净空足够。
- **LOD 提交**：`submitScenery` 跳过 `ch.z - 20 > camZ + fogFar × 0.82` 的区块；其余区块在 `ch.z - camZ > 70` 时提交 `meshFar`，否则提交 `mesh`。单个区块近景 570–1005 面（平均 798）、远景 192–407 面（平均 317）。

### 5.6 模型清单

| 模型 | 面数（可见端盖保留后） | 根高度 / 尺寸 | 可动部件与动画 | 发光点 |
| --- | --- | --- | --- | --- |
| 玩家掠光艇 `player` | 201 | 悬停 `y ≈ 1.22`，机头 `+Z` 2.75、尾部 -1.75 | 整体银行 / 偏航 / 俯仰由游戏姿态驱动；尾焰、炮口由 `_submitEntities` 额外叠加发光 | 双引擎尾焰与炮口闪光（每帧提交） |
| 迅猛龙 `raptor` | 547（刚体 277 + 8 部件 270） | `rootY = 1.03`；头在 `-Z`（吻尖 z ≈ -2.2），尾伸至 `+Z` 约 2.9；躯干、颈、颅吻、尾与四肢均为 `primSpine` 连续放样 | 下颌开合（`sin(1.5t)`，0.035–0.065 rad）、尾部摆动（`sin(2.4t) × 0.05`）、双腿髋 / 膝 / 踝三段（步频 5.8，髋摆 ±0.44，落脚补偿 0.28）；根浮动 `0.018 sin(11.6t)`、滚转 `0.01 sin(2.9t)`、前倾 `-0.03 + 0.006 sin(11.6t)` | 双眼琥珀光（半径 0.2，`a = 0.12 × (0.72 + 0.78 × mix)`） |
| 翼龙 `ptera` | 355（刚体 239 + 4 翼面 116） | `rootY = 2.55`；翼展约 4.6；翼膜后缘为多段折线弧线，翼骨为圆润 `primSpine` 骨管 | 内翼上反 `0.22 + 0.045 sin(1.7t)`、外翼相对 `-0.05 + 0.06 sin(1.7t - 0.65)`（仅缓慢起伏）、横移转向压坡度 `-faceYaw × 0.7`；根浮动 `0.07 sin(1.5t)`、滚转 `0.018 sin(1.1t)`、俯仰 `0.018 sin(1.3t)` | 双眼琥珀光（半径 0.22，`a = 0.12`） |
| 霸王龙 `rex` | 624（刚体 318 + 8 部件 306） | `rootY = 0.67`；头在 `-Z`（吻尖 z ≈ -2.6），尾端 `z ≈ +3.8`，头顶约 `y ≈ 2.3` | 下颌缓慢开合（0.045–0.09 rad）、尾部摆动（`sin(1.5t) × 0.035`）、双腿髋 / 膝 / 踝三段（步频 3.2，髋摆 ±0.34，抬脚 0.22）；根浮动 `0.02 sin(6.4t)`、滚转 `0.01 sin(1.6t)`、俯仰 `-0.015 + 0.007 sin(6.4t)` | 双眼琥珀光（半径 0.25，`a = 0.12`） |
| 星核核心 `energyCore` | 20（二十面体） | 悬浮于 `y = 1.95 + 0.2 sin(2.6t)` | 核心自转（Y 2.4 / X 0.9）；4 颗八面体卫星沿半径 1.4 轨道运行（`1.8t`） | 金色 + 青色双层光晕、两枚倾斜陀螺环（28 段圆环）、旋转八面体线框 8 条棱、双层光柱与顶端光晕 |
| 岩堆路障 `rock` | 106 | 占道宽约 4.0，高约 4.9 | 静态；信标脉冲 | 2 个警示灯光晕 + 正面「STOP 风格」警示条纹防撞梁（`hazard` 面） |
| 钢架路障 `pylon` | 108 | 占道宽约 4.0，高约 3.8 | 静态；信标脉冲 | 3 个警示灯光晕 + 多处警示条纹包裹（立柱套环、横梁警示板） |
| 碎片 `getDebrisMesh` | 8（八面体） | 按颜色缓存（最多每色一份） | 由 `Effects` 驱动抛物线、落地弹跳、旋转与缩放 | — |

> 所有恐龙部件共用同一套刚体网格，实例化仅保存位置、速度、相位与缩放等轻量状态；`submitMonster` 每帧计算根节点 `rootT = makeT(x, rootY + bob, z, pitch, faceYaw, roll, scale)`，再以 `mulT(rootT, part.T(t))` 提交各部件：迅猛龙与霸王龙的面部、尾部与后肢共 8 个部件，翼龙为每侧内翼 + 外翼共 4 个部件。恐龙的躯干、颈、颅吻、尾与四肢由 `primSpine` 连续放样，`countershade(side, back, belly, …)` 按截面朝向与色带生成反荫蔽与鞍纹；放样管只在可见端保留端盖，细小部件（爪、冠羽、背脊鳞板、脚趾）使用 4–6 段截面。恐龙出场时在 0.55 秒内由 0.9 倍平滑 (`smoothstep`) 长到 1.0 倍，并只扬起 6 粒低饱和尘土；星核仍用 `easeOutBack` 弹出。

### 5.7 特效系统（`src/50-effects.js`）

| 池 | 容量 | 数据结构与行为 | 渲染路径 |
| --- | --- | --- | --- |
| 粒子 `particles` | 560 | 环形覆盖；速度、重力（默认 6）、指数阻力（默认 1.5）、回弹地面 `y = 0.08`、跟随世界滚动系数 `follow`、尺寸收缩与透明度二次曲线 | `submit` 中转为 `addGlow`（径向光晕贴图），随深度排序在加色通道绘制 |
| 冲击波环 `rings` | 18 | 起始/结束半径、寿命、延迟、颜色、线宽、平面（贴地）或面向相机（使用当前相机 `right/up` 构造圆） | `circlePoints` 生成 28 段世界坐标折线 → `addPolyline3D` |
| 碎片 `debrisPool` | 40 | 位置、速度、随机角速度、重力 22、地面 `y = 0.24` 弹跳并衰减、寿命末 0.35 秒缩放淡出 | 按颜色取八面体网格，以完整 `makeT` 提交到实体通道 |

预置组合：`monsterHit`（18 + 6 粒粉/橙/紫/白火花 + 冲击波环 + 3 块绿色系恐龙碎片）、`energyHit`（24 + 12 粒金/青/白粒子 + 三层延迟环）、`obstacleHit`（24 粒橙/棕火花 + 2 个爆炸环 + 10 块岩石碎片 + 3 块金色碎片）、`spawnPortal`（恐龙现身只扬起 6 粒低饱和尘土、透明度 0.32，不再有扩散环；星核保留 10 粒金 / 青闪烁与金色扩散环）、`playerExplosion`（44 粒五色火花 + 3 个冲击环 + 12 块机身碎片 + 6 块橙色饰件）、`bulletImpact`（7 粒火花）。

持续粒子来源：引擎尾焰每 0.07 秒每喷口 1 粒（跟随 `follow = 1`、向后速度 8–20）、子弹拖尾每发每帧 22% 概率 1 粒、星核每 0.085 秒 1 粒金色或青色闪烁。

### 5.8 性能预算

| 场景 | 进入实体通道的面数 | 无头 Edge 实测（1440×900，软件光栅） |
| --- | --- | --- |
| 主菜单 / 巡航（无实体或仅少量障碍） | 场景约 1,100–1,500 面 | 约 43–55 FPS，`drawMs ≈ 10–13 ms` |
| 常规游戏（4–8 只恐龙 + 障碍 + 星核） | 约 1,600–2,500 面 | 约 32–45 FPS |
| 高峰波次（困难、16 只恐龙同屏，分数 2200+） | 平均约 2,500 面、峰值约 3,700 面 | `drawMs ≈ 19–23 ms`，约 28–30 FPS（无 GPU 的无头环境；GPU 加速 Canvas 下更快） |

主要优化：

- **峡谷 LOD**：每个区块同时生成近景高精度网格与远景低精度网格（近景 570–1005 面、平均 798；远景 192–407 面、平均 317），区块中心距离镜头超过 70 单位切换为远景网格，超过雾区 82% 直接跳过提交；远景网格保留整段岩壁（8 列粗截面）、石塔与主巨石，近景才出现的只有小碎石与灌木细节；
- **模型面数控制**：放样管只在可见端生成端盖，细小部件使用 4–6 段截面；恐龙单只 355–624 面；岩壁每侧 11 条色带（近景 18 列、远景 8 列）；石塔巨峰 12–15 条色带（近景 10 段、远景 6 段）；场景道具（主巨石 7×4 段椭球、碎石 5×3 段、灌木 4 段枝叶锥体）保持圆润但面数克制；
- **路面距离 LOD**：修补块、轮迹、裂缝、掉漆缺口、沙舌与路缘接缝仅在 `near > 0.04`（约 64–132 单位以内）绘制；远处仅保留沥青底色、车道线、路缘与反光条；
- 方向光晕使用贴图缓存 + 量化颜色（避免每帧 `createRadialGradient`）；
- `submitMesh` 使用可扩容 `Float64Array` 暂存区，并用 `Math.sqrt` 替代 `Math.hypot`；
- 远雾、屏幕外、亚像素面片剔除；近处面片补同色描边遮盖抗锯齿缝；
- 模型建模阶段删除不可见底面；每只恐龙由刚体 + 4–8 个动态部件网格组成；
- 高 DPI 屏渲染倍率上限 1.5（宽度 > 1600 时为 1.25）；DOM 层 HUD 只更新变化字段（见 7.3 的 `last` 缓存）。

---

## 6. 音频系统（`src/10-audio.js`）

### 6.1 音频图

```
                              ┌─ musicBus (0.50) ─┬─────────────────────────────┐
  合成器声部 / 音乐发送 ───────┤                   ├─▶ reverbIn ─ Convolver ─ revOut(0.55)
                              │                   └─▶ delayIn ─ Delay ─ fb(0.30) ─▶ lowpass(2300) ─ dOut(0.42) ─▶ master
                              ├─ sfxBus (0.95) ────────────────────────────────┤        └─ dToRev(0.12) ─▶ reverbIn
                              ├─ ambBus (0.62) ────────────────────────────────┤
                              └─ engine (双振荡器 + 气流噪声, 0→~0.115) ───────┘
                                                                               ▼
                                  master(0.84, 静音为 0) ─▶ DynamicsCompressor ─▶ Analyser(512) ─▶ destination
```

- 压缩器：阈值 -14 dB、拐点 18 dB、比率 4.5、启动 4 ms、释放 200 ms。
- 混响：2.4 秒双声道脉冲响应（白噪声 × `(1-t)^2.6` 衰减），`revOut = 0.55`。
- 延迟：延迟时间为 3 个十六分音符（112 BPM 下约 0.402 秒），反馈 0.30、低通 2300 Hz、输出 0.42，并送 0.12 到混响。
- 噪声素材为 2 秒白噪声缓冲；失真曲线预生成三档（`curveSoft` 22、`curveMid` 40、`curveHard` 70），用于不同音效的 WaveShaper。
- `AnalyserNode` 放在压缩器之后，`getLevel()` 读取 512 点时域数据计算 RMS，用于健康检查与自动化测试。

### 6.2 解锁与状态控制

- `unlock()` 在任意窗口 `pointerdown` / `keydown` 或按钮点击处理器中调用：首次创建 `AudioContext`（兼容 `webkitAudioContext`）并 `resume()`，启动环境声与音乐；后续调用只在 `suspended` 时恢复。初始化失败时捕获异常并静默降级（`ready()` 返回 false）。
- `setPlaying(bool)`：`musicBus` 目标为暂停态 0.12 或常规 0.50。
- `setPaused(bool)`：暂停时音乐压到 0.12 并立即压低引擎与气流噪声；恢复时回到当前 `playing` 对应音量。
- `setMuted(bool)`：主增益 0 ms 目标斜坡到 0 或 0.84，不停止任何声部。
- `setMood('day' | 'night')`：只记录目标情绪；调度器在每小节第 0 步锁存为 `barMood`，使编曲在下一小节整拍切换。
- `_logSfx(name)` 把最近 64 次音效名称记录到 `sfxLog`，供测试确认“命中恐龙 / 星核 / 障碍”走到了不同合成入口。

### 6.3 自适应配乐调度

| 项目 | 白昼 `day` | 黑夜 `night` |
| --- | --- | --- |
| 4 小节和声进行 | Dm (`D2` 根) – B♭ – F – C | Dm – B♭ – Gm – A |
| 每小节和弦音（MIDI） | `[62,65,69,74]`、`[58,62,65,70]`、`[57,60,65,69]`、`[60,64,67,72]` | `[62,65,69,74]`、`[58,62,65,70]`、`[55,58,62,67]`、`[57,61,64,69]` |
| 贝斯型（16 步偏移） | `0 · 0 12 · 0 7 12 · 0 0 12 0 7 12 7`（切分、含八度跳） | `0 · · 0 · 0 12 · 0 · 7 · 0 12 · 7`（更稀疏） |
| 琶音型 | 16 分连续，部分音高八度 +12 | 8 分音符，空拍多，含 `[3,1]` 与 `[2,1]` 高八度点缀 |
| 铺底 / 琶音低通 | 1250 Hz / 2500 Hz | 640 Hz / 1750 Hz |
| 主旋律 | 每小节 4 个较短的三角波音符 | 每小节 2 个长音 |
| 鼓组差异 | 底鼓在第 2、4 小节加 14 步、第 3 小节加 10 步；16 分踩镲 + 14 步开镲；第 2、4 小节末尾轻军鼓 | 第 4 小节加 14 步底鼓；仅 2/6/10/14 步开镲；无 16 分闭镲 |

- 速度 112 BPM，`stepDur = 60 / 112 / 4 ≈ 0.1339 s`，64 步（4 小节）一循环。
- 调度器 `setInterval(25ms)` 调用 `tick()`：只要 `nextStepTime < currentTime + 0.16` 就继续排程（每 tick 最多补 8 步）；标签页挂起恢复后若 `nextStepTime` 落后超过 0.5 秒则重置到当前时间 + 0.1，避免“补课风暴”。
- 声部实现：`_musicKick`（正弦 155→46→38 Hz + 高通点击噪声）、`_musicSnare`（带通噪声 + 三角鼓腔，少量送混响）、`_musicHat`（高通噪声，开镲 0.2 秒）、`_musicBass`（锯齿 + 低八度方波经带谐振低通包络）、`_musicPad`（每和弦 3–4 音 × 双失谐振荡器经低通，带每拍侧链式音量压低）、`_musicPluck`（三角 + 微失谐锯齿经低通包络，送延迟与混响 0.26/0.16）、`_musicLead`（三角 + 高八度正弦，送延迟与混响）。

### 6.4 环境声与引擎

- **风声**：2 秒循环噪声 → 带通 430 Hz（Q 0.65）→ 增益 0.055；LFO 0.11 Hz 调制中心频率 ±150 Hz，LFO 0.17 Hz 调制增益 ±0.018。
- **沙尘底噪**：同噪声源降速 0.5 倍 → 低通 160 Hz → 增益 0.06。
- **引擎**：锯齿 58 Hz（×0.5 增益）+ 方波 87 Hz（+9 cent，×0.2 增益）→ 低通（Q 2.2）→ 引擎总线；另有带通气流噪声。`setEngine(level, active)` 每帧以 `setTargetAtTime` 平滑更新：频率 `52 + 66 × level`，滤波 `280 + 560 × level`，增益 `0.045 + 0.07 × level`（非激活或暂停时为 0.0001），气流滤波 `760 + 1000 × level`、增益 `0.012 + 0.035 × level`。`level` 在游戏状态取 `speedRatio`，菜单取 0.25。

### 6.5 音效合成配方

| 方法 | `sfxLog` 名称 | 合成步骤（时间均为相对当前 `AudioContext.currentTime`） |
| --- | --- | --- |
| `playClick` | `click` | 正弦 920→640 Hz，55 ms，增益 0.055 |
| `playSelect` | `select` | 三角 520→700 Hz，80 ms，增益 0.06 |
| `playFire` | `fire` | 锯齿 `780→170 Hz × rand(0.93..1.07)` 115 ms 0.15 + 方波 `1450→320 Hz` 70 ms 0.055，经带通 1350 Hz（Q 0.6）；高通噪声瞬态 45 ms |
| `playHitMonster` | `hitMonster` | ① 正弦 175→44 Hz 0.24s 0.62；② 带通噪声 2700→320 Hz（Q 1.15）软失真 0.27s 0.50；③ 低通噪声 1100→150 Hz 0.20s 0.40；④ 高通噪声 3200→5600 Hz 0.09s 0.17；⑤ 锯齿 980→190 Hz 0.20s，LFO 42→18 Hz 调频 ±70→18 Hz，带通 1500→520 Hz，送混响 0.10 |
| `playHitEnergy` | `hitEnergy` | 六个音 `[1046.5, 1318.5, 1568, 2093, 2637, 3136] Hz`，间隔 42 ms；每音：基频正弦（0.55s+，增益 0.2 递减）、二倍频三角 0.22s、1.5 倍频正弦 0.4s；低音正弦 130.8→261.6 Hz 0.42s + 三角 392→523.25 Hz 0.6s；上行带通噪声 1500→7800 Hz 0.55s 与高通 6000→9000 Hz 0.3s；钟琴总线送延迟 0.24 与混响 0.30 |
| `playHitObstacle` | `hitObstacle` | ① 正弦 112→30 Hz 0.55s 0.85 + 三角 74→38 Hz 0.36s 0.34；② 强失真低通噪声 1700→110 Hz 0.52s 0.60；③ 带通 950→220 Hz 0.3s 0.36；④ 低通余震 260→65 Hz 0.5s 0.20；⑤ 五组金属非谐波部分 `[307, 463, 731, 1129, 1711] Hz`（方波/三角交替、各自 ±4% 随机失谐、下坠 7%），经 3400 Hz 低通与混响 0.16；⑥ 6 颗随机声像（±0.4）的带通 900–2600 Hz 碎屑，按 0.82^i 衰减 |
| `playGameOver` | `gameOver` | 强失真低通噪声 2600→65 Hz 1.25s 0.72 + 正弦 150→26 Hz 1.15s 0.90 + 带通 1700→300 Hz 0.4s 0.34；总线送混响 0.25：锯齿 466→52 Hz 1.2s、三角 311→40 Hz 1.25s、1.0s 后正弦 196→98 Hz 0.6s |
| `playStart` | `start` | 带通噪声 240→2600 Hz 0.65s（attack 0.28s）+ 正弦 73.4→146.8 Hz 0.55s；总线送延迟 0.22 与混响 0.25：四个三角音符 MIDI `62, 69, 74, 81`，间隔 65 ms |
| `playNearMiss` | `nearMiss` | 带通噪声 480→1900 Hz（Q 1.4、attack 0.09s）0.26s 增益 0.10 |

> `_tone(opts)` 与 `_noise(opts)` 是全部音效与配乐声部共用的两个底层构造器，负责起音、指数衰减包络、频率扫掠、滤波、失真、声像与总线路由。

---

## 7. 界面层（`src/70-ui.js`、`index.html`、`src/styles.css`）

### 7.1 DOM 结构分区

| 区域 | 元素 | 作用 |
| --- | --- | --- |
| 画布与全屏叠加 | `#scene`、`.vignette`、`#speedVignette`、`#damageFlash`、`#goldFlash` | 3D 画面、暗角、速度晕影、撞击红闪、星核金闪 |
| 动态反馈层 | `#floatLayer`、`#reticle` + `#reticleLabel`、`#alert`、`#toast` | 浮动得分文字、准星与锁定标签、障碍预警条、短提示条 |
| 顶部 HUD | `.hud-top`（品牌 + `#scoreValue` + `#scoreDelta`） | 左上品牌与超大得分；菜单与结束状态隐藏 |
| 右上操作区 | `.top-actions`（`#themeDay`、`#themeNight`、`#soundBtn`、`#pauseBtn`、`#boardBtn` 与 `a.github-link`） | 昼夜分段开关、声音开关、暂停、本地排行榜「榜单」按钮与 GitHub 源码图标；「榜单」按钮带奖杯图标与文字，仅在主菜单与结束界面显示（游戏中 / 暂停 / 死亡演出时隐藏）；`z-index: 30` 高于所有弹层，菜单 / 暂停 / 结束状态均可操作；暂停按钮仅在游戏与暂停状态显示。GitHub 图标仿照 `tank-war` 顶栏外链实现：内联 SVG 八爪猫图标 + `target="_blank"` + `rel="noopener noreferrer"`，`href` 与 `title` 指向 `https://github.com/flyfox-game/shooting.git`，悬停时提亮并切到更深的毛玻璃面板，点击区域 38px（移动端 34px、横屏 30px） |
| 底部 HUD | `.hud-speed`（`#speedValue`、`#speedFill`、`#speedBar`、`#speedState`）、`.hud-threat`（`#threatSegs` 9 段、`#threatLevel`、`#threatMul`、`#killCount`、`#coreCount`、`#threatNext`）、`#hudHints` | 航速与动态威胁面板、操作提示条 |
| 主菜单 | `#screenMenu`（`.menu`：标题 Logo、引导文案、`.diff-card × 3`、`#startBtn`、`#menuBest`、`#menuStats`、操作条与规则摘要；`#menuBoard`） | 海报式左栏；右侧留给实时 3D 峡谷，宽屏（> 1180px 且高度 > 600px）时右上方悬浮 `#menuBoard` 本地排行榜 TOP 5 卡片（宽 292px，含名次、得分、难度、击落数、里程、日期与「查看完整榜单」按钮），非菜单状态淡出隐藏 |
| 暂停 | `#screenPause`（`#pauseScore`、`#resumeBtn`、`#restartFromPauseBtn`、`#menuFromPauseBtn`） | `role="dialog" aria-modal="true"`；打开时聚焦「继续航程」 |
| 结束 | `#screenOver`（`#overCause`、`#finalScore`、`#recordTag`、`#statKills/Cores/Hits/Dist/Time/Diff`、`#overBest`、`#overPrevBest`、`#overRank`、`#againBtn`、`#shareBtn`、`#overBoardBtn`、`#overMenuBtn`） | 结算面板；`#overRank` 显示「本地排行榜第 N 名」或「本局未进入本地排行榜前 10 名」；`#shareBtn`（`.btn-share`，分享节点 SVG +「分享战绩」）打开分享弹层；打开时聚焦「再战一局」 |
| 排行榜弹层 | `#screenBoard`（`.dialog--board`：`#boardCloseBtn`、`#boardCloseBtn2`、`#boardList`、`#boardEmpty`、`.board-foot`） | `role="dialog" aria-modal="true"` 的居中弹层，`z-index: 40` 盖住顶栏；按得分降序展示前 10 名（名次、得分、难度徽标、击落 / 星核 / 里程 / 存活时间、日期），前三名有金 / 银 / 铜左边框；从结束界面打开时高亮 `.is-current` 并显示「本局」标签；`#app[data-board="open"]` 标记打开状态；支持点击遮罩、`Esc`、`L`、`Enter` 关闭 |
| 分享弹层 | `#screenShare`（`.dialog--share`：`#shareCloseBtn`、`#shareCanvas`、`#shareText`、`#shareSaveBtn`、`#shareCopyBtn`、`#shareNativeBtn`） | `role="dialog" aria-modal="true"` 的居中弹层，`z-index: 45` 盖住顶栏；左栏为 1080×1440 海报预览画布，右栏为战绩文案与导出按钮，`#shareNativeBtn` 仅在支持 `navigator.share` 时显示；`#app[data-share="open"]` 标记打开状态；仅游戏结束状态可打开，点击遮罩、`Esc` 或关闭按钮退出并归还焦点 |
| 触屏 | `#touchControls`（四个方向 `.tbtn` + `.tbtn-fire`） | 仅在游戏状态且 `(hover: none)` / `(pointer: coarse)` / 宽度 ≤ 820px 时显示 |

`#app[data-state]` 通过 CSS 属性选择器统一控制 HUD、准星与弹层显隐；`<html data-theme>` 控制整套 CSS 变量。`<head>` 中的内联脚本在样式加载前读取 `rift-runner-prefs-v1` 的 `theme`，避免首屏主题闪烁。

### 7.2 键盘分发表

所有按键在 `window` 的 `keydown` 中先调用 `audio.unlock()`；带 `Ctrl/Meta/Alt` 时忽略。`N`（昼夜）与 `M`（静音）任意状态有效（`M` 在长按重复时只触发一次）。`L`（排行榜）在主菜单与结束界面有效；排行榜弹层打开时优先拦截 `Esc` / `L` / `Enter` / `Space` 关闭弹层，其余按键直接返回。分享弹层打开（或正在生成）时优先于排行榜处理：仅 `Esc` 关闭弹层，其余按键直接返回（不阻止按钮默认激活），因此不会触发结束界面的 `Enter` 重开、`Escape` 返回机库或 `L` 榜单。结束界面的 `Enter` 在焦点位于按钮 / 链接（`onControl`）时不再被全局处理器拦截，而是交给浏览器原生激活——默认聚焦「再战一局」时仍重开，聚焦「分享战绩」时打开分享弹层，聚焦其他按钮时执行各自点击行为；焦点不在控件上时仍由全局处理器以当前难度重开。`toggleSound` 会同步更新右上角按钮（`M` 角标、斜线喇叭图标、`aria-pressed`、`title` 与「音效 开 / 关」）并弹出 toast；HUD 底部提示、主菜单操作条与暂停弹层都标注 `M 静音` / `M 静音 / 恢复声音`。

| 状态 | 按键 | 行为 |
| --- | --- | --- |
| `playing` | `Arrow*` / `WASD` / `Space` | 设置对应 `keys` 动作并阻止方向键与空格的默认滚动；`Space` 按住可连发 |
| `playing` | `P` / `Escape` | 暂停并播放点击音 |
| `paused` | `P` / `Escape` / `Enter` | 恢复游戏（Enter 不再要求焦点不在按钮上） |
| `menu` | `ArrowLeft/Right` 或 `A/D` | 循环切换难度并刷新菜单 |
| `menu` | `1` / `2` / `3` | 直接选择简单 / 中等 / 困难 |
| `menu` | `Enter` | 开始游戏（即便焦点停留在难度或主题按钮上；`Space` 仅在焦点不在按钮上时开始） |
| `menu` / `gameover` | `L` | 打开本地排行榜弹层（播放点击音） |
| 排行榜弹层打开 | `Esc` / `L` / `Enter` / `Space` | 关闭弹层，焦点归还打开前的元素；其余按键被忽略 |
| 分享弹层打开 | `Esc` | 关闭弹层，焦点归还「分享战绩」按钮；其余按键被忽略（弹层内按钮通过默认激活响应 `Enter` / `Space`） |
| `gameover` | `Enter`（焦点不在控件上） | 以当前难度重新开始 |
| `gameover` | `Enter`（焦点在按钮 / 链接上） | 不拦截，交给原生点击激活：再战一局 / 分享战绩 / 查看排行榜 / 返回机库 |
| `gameover` | `Escape` | 返回主菜单 |

`keyup` 始终按 `KEY_ACTIONS` 清除对应动作。菜单中鼠标点击任意按钮（难度、主题、声音、开始）都会触发 `audio.unlock()`；`Esc` 在菜单中不绑定行为。

### 7.3 HUD 每帧同步与缓存

`UI.updateFrame(game, renderer)` 仅在 `playing` 状态执行核心同步，并用 `this.last` 缓存避免无谓 DOM 写入：

- **准星**：把世界点 `(player.x, 1.28, 20)` 投影到屏幕并设置 `transform: translate3d`。锁定判定：恐龙满足 `4 < z < 88` 且 `|m.x - p.x| < radius + 0.22`；星核满足 `4 < z < 88` 且 `|e.x - p.x| < 1.42`；两者中 `z` 更小者优先。类别变化时切换 `is-lock` / `is-energy` 类，标签在「瞄准线 / 锁定 · 恐龙 / 锁定 · 星核」间切换。
- **障碍预警**：存在障碍满足 `2 < z < 64` 且 `|o.x - p.x| < halfWidth + 1.35` 时点亮「障碍逼近 · 左右闪避」，否则熄灭；仅文字变化时写入 DOM。
- **速度面板**：`kmh = round(speed × 7.2)` 变化时更新；速度条宽度按 `speedRatio × 100` 保留一位小数；状态文字阈值 `sr ≥ 0.78 → 极速`、`≥ 0.48 → 加速`、`≤ 0.14 → 缓行`，否则 `巡航`；速度晕影 `opacity = clamp((sr - 0.5) / 0.5, 0, 1) × 0.72`，变化 ≥ 0.01 才写入。
- **动态威胁**：每帧调用 `getSpawnParams(difficulty, score)`；仅当 tier 变化或进度百分比变化 ≥ 2 时重绘 9 段刻度（`i < tier` 为已满，`i === tier` 为当前段，CSS 变量 `--p` 控制填充宽度；tier 8 时全部填满），并更新 `T#`、强度倍率 `×speedMul` 与「再得 N 分进入 T#」。
- **得分反馈**（事件驱动，不在逐帧循环中）：`onScoreChange` 更新分数、添加 `is-pop` 或 `is-down` 动画、显示增量徽标与 `float-text` 浮动文字；`floatText` 使用 `renderer.project` 将 3D 位置映射到屏幕并限制在视口内，最多保留 22 个节点，依赖 `animationend` 自清理。
- **全屏闪光**：`flashDamage` / `flashGold` 通过移除类、强制回流、重新添加类重启 CSS 动画，并设置 700 / 760ms 清理定时器。

### 7.4 主题、字体与响应式

**CSS 变量与主题**：

- 默认与 `html[data-theme="day"]` 定义白昼变量：`--accent #ff6b2c`、`--paper #fff3e0`、`--panel rgba(25,15,10,.62)`、`--scrim-*`、`--card-active-bg`、`--sun-top`、`--speed-from/to` 等约 40 个令牌。
- `html[data-theme="night"]` 覆盖为离子青 `#3ee6ff`、冷白 `#ecf7ff`、深靛面板与发光色，并切换 Logo 太阳圆盘渐变、选中的难度卡片背景、速度条渐变与按钮文字色。
- 字体：`@font-face` 定义 `Smiley Sans`（400）与 `Barlow Condensed`（500/600/700/800）；正文回退栈为 `PingFang SC / HarmonyOS Sans SC / Microsoft YaHei / Noto Sans SC / Hiragino Sans GB`。

**响应式断点**：

| 断点 | 主要调整 |
| --- | --- |
| `max-width: 1240px` | 隐藏底部居中操作提示条 `#hudHints`，避免与左右面板重叠 |
| `max-width: 1060px` | 菜单加宽至 66vw，隐藏 `.menu-note` |
| `max-height: 760px` 且宽度 > 900px | 紧凑桌面菜单：缩小 Logo 间距、隐藏难度卡片刻度条与规则摘要、压缩 HUD 面板内边距 |
| `max-width: 900px` | 移动布局：菜单单列占满宽度，难度卡片变为紧凑横向两行；顶部操作按钮只保留图标；HUD 面板移至顶部 `top: 96px`（宽度 152px），警示条移至 `top: 214px`；结束面板全屏可滚动 |
| `max-width: 760px` | 分享弹层改为单列：海报预览居中缩至 `min(232px, 60vw)`，`.share-panel` 设为 `display: contents` 并按「说明 → 操作按钮 → 文案 → 提示」重排，保证窄屏首屏即可看到保存 / 复制 / 系统分享按钮 |
| `(hover: none), (pointer: coarse), (max-width: 820px)` | 在 `playing` 状态下显示 `#touchControls`；精细指针桌面设备强制隐藏 |
| `max-width: 950px` 且 `max-height: 520px` 且横屏 | 手机横屏紧凑布局：菜单改为双栏网格（左标题 / 右难度与开始），难度卡片单行显示，隐藏次要文字；游戏内 HUD 面板缩至顶部 62px、方向键与射击按钮缩小、警示条移到底部居中 |
| `max-width: 420px` / `360px` | 进一步缩小 Logo 与 HUD 面板宽度，隐藏部分次要指标 |
| `prefers-reduced-motion: reduce` | 全局动画与过渡缩短到接近即时，仅保留浮动文字的短暂淡出；JS 侧把镜头震动乘以 0.25 |

### 7.5 无障碍与交互细节

- 所有图标按钮拥有 `aria-label` / `title`，昼夜按钮使用 `aria-pressed`，难度卡片使用 `role="radio"` + `aria-checked`；`aria-live` 仅用于预警条、提示条与结束弹层，避免得分播报打扰。
- 暂停与结束面板设置 `role="dialog" aria-modal="true"`，打开时自动聚焦主按钮；关闭时 `blurActive()` 防止焦点残留到隐藏按钮。分享弹层同样为模态对话框，打开时聚焦「保存战绩图片」，关闭后把焦点归还 `#shareBtn`；打开期间 `setShareBackgroundInert(true)` 把 `#app` 中除 `#screenShare` 与 `#toast` 外的全部子节点设为 `inert`（背景无法聚焦或点击，提示条仍可被读屏播报），关闭时按记录的列表恢复。海报画布设置 `role="img"`，`aria-label` 动态描述难度、得分、击落 / 星核数、名次与新纪录。
- 全局限定：`.toast` 的 `z-index` 为 50，高于排行榜（40）与分享弹层（45），弹层内触发的「已复制 / 已保存 / 请手动复制」提示不会被遮罩压住。
- `button:focus-visible` 使用 2px 主题焦点色描边；`clip-path` 容器内改用内阴影（`box-shadow: inset 0 0 0 2px var(--focus)`）保证焦点可见。
- 触屏按钮使用 `touch-action: none`、`user-select: none` 与 `pointercancel` / `lostpointercapture` 兜底释放；`contextmenu` 被阻止。
- `visibilitychange` 隐藏页面时自动暂停；`window.blur` 清空所有按键与鼠标按住状态。

### 7.6 本地排行榜

- **记录时机**：`Game.updateDying` 在死亡演出结束（进入 `gameover`）时依次调用 `_saveBest` 与 `_saveRecord(this.deathStats)`；后者生成本局记录（`id`、`score`、`difficulty`、`kills`、`cores`、`distance`、`elapsed`、`date`），与已有记录合并 → `sortRecords`（得分降序，其次里程、击落数降序，达成时间升序）→ 截取前 `MAX_RECORDS = 10` 条。进入前 10 时写回 `localStorage` 并把 `{ record, rank, entered }` 存入 `game.lastRunRecord`；未进入时只保留 `game.lastRunRecord = { rank: 0, entered: false }`，不改写榜单。
- **读取与容错**：`loadRecords()` 在 `Game` 构造时调用：非数组回退 `[]`；`normalizeRecord` 丢弃无法解析得分的条目，并为缺失字段补默认值（难度非法回退 `medium`、数值截断为非负）；读入后同样排序并截断到 10 条。
- **主菜单卡片**：`UI.refreshMenu()` 末尾调用 `renderMenuBoard()`，从 `game.records` 取前 5 条渲染 `#menuBoard`；空榜显示「还没有战绩，完成一局后自动记录」；点击「查看完整榜单」通过事件委托调用 `openBoard()`。`#app:not([data-state="menu"])` 时卡片淡出并禁用点击，宽度 ≤ 1180px 或高度 ≤ 600px 时 `display: none`。
- **完整榜单弹层**：`openBoard()` 仅在 `menu` / `gameover` 状态可用：记录当前焦点 → `renderBoard()` 以 DOM API（`createElement` / `textContent`）生成行 → 显示 `#screenBoard` 并在 `#app` 上写入 `data-board="open"`；`closeBoard()` 隐藏弹层、恢复焦点，可传入 `playSound = false` 供 `onGameStart` / `onMenu` / `showGameOver` 强制静默关闭。
- **结束界面**：`showGameOver()` 根据 `game.lastRunRecord` 写入 `#overRank`（进入前 10 显示「本地排行榜第 N 名」，否则提示未上榜）；「查看排行榜」按钮（`#overBoardBtn`）打开弹层时，`renderBoard()` 用 `lastRunRecord.record.id` 匹配并高亮「本局」行。
- **日期格式**：`formatRecordDate(ts)` 将时间戳格式化为本地时间 `MM-DD HH:mm`，缺失或非法时间显示 `—`。

### 7.7 战绩分享

- **数据汇总**：`showGameOver()` 把本局 `{ stats, newRecord }` 存入 `ui.lastOver`；`buildSharePayload()` 结合 `game.lastRunRecord`（`entered`、`rank`、`record.date`）与 `game.theme` 生成 `{ stats, newRecord, entered, rank, date, theme, url: SITE_URL }`。`onGameStart` / `onMenu` 会清空 `lastOver` 并以 `closeShare(false)` 静默关闭弹层。
- **文案拼装**（`src/65-share.js`）：`buildShareText(payload)` 生成四行文案——标题行（难度名与四舍五入得分）、统计行（击落 / 星核 / 撞击 / 里程 / 存活时间保留 1 位小数）、成就行（`本地排行榜第 N 名` 与 `刷新个人新纪录` 按条件拼接，均不满足时整行省略）以及固定链接行（默认 `https://shooting.lucumt.info`，可被 `payload.url` 覆盖）。`formatShareDate(ts)` / `formatShareStamp(ts)` 分别产出 `YYYY.MM.DD` 与 `YYYYMMDD`。
- **海报绘制**：`renderShareCard(ctx, payload, scene)` 在 1080×1440 坐标内同步绘制，内部成对 `save/restore`：先铺墨色底（白昼 `#120c09` / 黑夜 `#050817`），顶部 760px 以 cover 方式嵌入 `#scene` 截图（空画布或异常时退化为主题色渐变），叠加底部融入墨色与左侧 / 顶部压暗渐变；随后绘制切割太阳标 +「逐光 / RIFT RUNNER」品牌、右上难度斜切标签、「任务终止 · 裂谷战绩」标题、最终得分（`italic 800` Barlow Condensed，初始 260px，宽度超过 620px 逐级缩至最低 150px）、右对齐堆叠的「新纪录」（金）与「本地排行榜 第 N 名」（强调色）斜切标签、3 列 × 2 行六项统计、日期与站点域名页脚，以及底部 14px 整宽强调色条。中文使用得意黑（子集已覆盖当前 `index.html` 与 `src/` 中出现的全部汉字与标点），数字与拉丁使用 Barlow Condensed；`document.fonts.load` 在绘制前确保字体就绪。
- **弹层状态机**：`ui.share = { open, opening, token, gen, text, blob, returnFocus, sharing, inerted }`。`openShare()` 仅接受 `gameover` 状态且需 `lastOver` 存在；先记录 `token` 并 `await ensureShareFonts()`，完成后若 `token` 变化、状态已离开 `gameover`、已取消或排行榜已打开（`openBoard()` 在分享打开 / 正在打开时也会直接返回，避免两层叠加）则放弃；否则重新汇总 `payload`（避免字体等待期间切换主题导致海报沿用旧配色）、调用 `drawSharePoster(payload)` 重设画布 1080×1440 并重绘海报，写入 `#shareText`、画布 `aria-label`、`#shareNativeBtn.hidden = !canNativeShare()`，显示弹层、将背景设为 `inert` 并聚焦保存按钮；随后立即调用 `getShareBlob()` 预生成 PNG Blob。`onThemeChange()` 在设置主题后调用 `refreshSharePoster()`：弹层打开时按当前数据与新主题重绘海报、刷新 `aria-label`、`gen++`、清空缓存并重新生成 Blob，使按 `N` 切换昼夜时海报与弹层界面同步换色。`closeShare(playSound)` 隐藏弹层、`token++` / `gen++` 使未完成的打开与旧 Blob 失效、清空缓存的 Blob 与 `sharing` 标记、恢复背景 `inert` 状态并归还焦点。
- **导出与降级**：
  - 保存：`getShareBlob()` 通过 `shareCanvas.toBlob('image/png')` 生成并缓存 Blob；仅当 `token` 与 `gen` 均未变化时才写入缓存，画布已重绘时自动改取最新版本，旧弹层或旧主题的回调不会污染缓存；`saveShareImage()` 创建临时 `<a download="rift-runner-<得分>-<YYYYMMDD>.png">` 点击下载，约 2 秒后回收 Object URL，并在 `await` 后校验 `token` 与 `open` 防止过期下载。
  - 复制：`writeClipboard(text)` 先尝试 `navigator.clipboard.writeText`，失败或不可用时回退为临时只读 `<textarea>` + `document.execCommand('copy')`；临时文本框在 `finally` 中移除，`select()` / `execCommand` 抛错时也不会残留；仍失败时 `copyShareText()` 提示手动复制并选中 `#shareText` 文本。
  - 系统分享：`nativeShare()` 使用 `sharing` 防重入（进行中重复点击直接忽略）；优先读取已预生成 / 缓存的 Blob，使 `navigator.share` 能在点击手势内同步调用（避免 WebKit 因 `toBlob` 异步回调丢失用户手势）；在 `navigator.canShare({ files })` 允许时附带海报 `File`，否则仅分享标题、文案与链接；`AbortError`（用户取消）静默返回；带文件失败时重试不带文件的文字分享；整体仍失败则回退 `copyShareText()`。
  - 所有异步步骤（字体等待、`toBlob`、系统分享）在弹层已关闭或 `token` 变化后都会放弃后续 UI 动作。

---

## 8. 数据持久化与调试接口

### 8.1 `localStorage`

| 键 | 结构 | 读写位置 | 失败处理 |
| --- | --- | --- | --- |
| `rift-runner-best-v1` | `{ "easy": number, "medium": number, "hard": number }` | `loadBests` / `saveBests`（`src/60-game.js`） | 全部包裹在 `try/catch` 中，不可用时退化为内存对象 |
| `rift-runner-prefs-v1` | `{ "difficulty": "easy"\|"medium"\|"hard", "theme": "day"\|"night" }` | `loadPrefs` / `savePrefs`；`<head>` 内联脚本仅读取 `theme` | 同上；解析结果非对象时使用 `{}` |
| `rift-runner-records-v1` | `[{ "id": string, "score": number, "difficulty": "easy"\|"medium"\|"hard", "kills": number, "cores": number, "distance": number, "elapsed": number, "date": epochMs }]`，按 `score` 降序（同分依次按 `distance`、`kills` 降序与 `date` 升序），最多 10 条 | `loadRecords` / `saveRecords`、`normalizeRecord`、`sortRecords`（`src/60-game.js`）；`Game._saveRecord` 写入 | 同上；非数组回退 `[]`，无法解析得分的条目被过滤，缺失字段补默认值，读入时自动排序并截断到 10 条 |

- 分数更新只发生在 `updateDying` 进入 `gameover` 时：`_saveBest(diff, score)` 记录 `lastPrevBest`，若 `score > prev` 则写回并返回 `true`（UI 显示「新纪录」）。
- 偏好实时写入：切换难度、切换昼夜、开始游戏时。

### 8.2 `window.__RIFT__`

| 成员 | 说明 |
| --- | --- |
| `game` / `renderer` / `world` / `effects` / `audio` / `ui` | 各核心对象实例，便于控制台检查 |
| `models` | `getModels()` 返回的缓存模型集合（含面片数，可用于检查） |
| `share` | 分享核心导出：`SITE_URL`、`SHARE_CARD`（`{ width: 1080, height: 1440 }`）、`buildShareText(payload)`、`renderShareCard(ctx, payload, scene)` |
| `logic` | 常量与纯函数导出：`START_SCORE`、`SCORE_MONSTER`、`SCORE_ENERGY`、`PENALTY_OBSTACLE`、`THREAT_STEP`、`MAX_TIER`、`DIFFICULTIES`、`DIFFICULTY_ORDER`、`THEMES`、`MONSTER_INFO`、`LANES`、`BASE_SPEED`、`MIN_SPEED`、`MAX_SPEED`、`SPAWN_Z`、`getThreat`、`getSpawnParams`、`applyScoreDelta`、`rollWaveSize`、`rollMonsterType`、`stepPlayerPhysics`、`speedToKmh`、`speedRatio`、`clamp`、`lerp`、`smoothstep` |
| `getState()` | 运行状态快照：`state`、`score`、`difficulty`、`theme`、`themeMix`、`playerX`、`playerSpeed`、`playerVx`、`invuln`、实体数量、`kills`、`cores`、`hits`、`elapsed`、`distance`、`params`、`threat`、`bests`、`audio`（调试状态）、`audioLog`、`stats`、`rendererStats`、`dpr`、`overlay`（四个弹层显隐：`menu`、`pause`、`over`、`share`） |
| `spawnMonster(type, x, z, speed)` | 立即在指定位置生成一只已长大的恐龙（默认 `raptor`、玩家当前 `x`、`z = 20`、速度 0.01 便于定点测试） |
| `spawnEnergy(x, z)` | 生成一颗定点星核（`age = 1, scale = 1`） |
| `spawnObstacle(lane, z, type)` | 在指定车道索引、深度与类型（`rock` / `pylon`）生成障碍 |
| `setScore(v)` | 直接设置分数并同步 HUD 分数文本与 `ui.last.score`（用于测试高分动态威胁） |
| `clearField()` | 清空恐龙、星核、障碍与子弹 |
| `freezeSpawns(on)` | 置位 `game.debugFreeze`，暂停自动生成（恐龙、星核、障碍） |
| `setNoDamage(on)` | 置位 `game.debugNoDamage`，关闭恐龙致死与障碍碰撞（保留生成与更新，用于统计对比） |
| `makeInvulnerable(sec)` | 给玩家设置给定秒数的障碍无敌 |

`AudioEngine` 另提供 `getDebugState()`（`started`、`state`、`mood`、`barMood`、`step`、`muted`、`paused`、`playing`、`level`）与 `getLevel()`（输出 RMS）。

---

## 9. 构建、字体与交付

### 9.1 构建脚本 `tools/build.mjs`

| 步骤 | 说明 | 产物 |
| --- | --- | --- |
| 1 | 列出 `src/` 中匹配 `/^\d+-.*\.js$/` 的文件并按名称排序 → `00-config … 80-main`；逐文件添加分隔注释并去除首尾空白 | 合并体 |
| 2 | 前置 7 行说明 banner，包入 `(function () { 'use strict'; … })();` | `game.js`（约 276 KB，约 7,480 行） |
| 3 | 读取 `src/styles.css`，将 5 个字体占位符替换为 `assets/fonts/*.woff2` 的 base64 Data URI | `styles.css`（约 355 KB，2,893 行） |

脚本仅导入 `node:fs`、`node:path`、`node:url`，不依赖任何 npm 包。当前交付物的大小随文件头部与字体子集变化略有浮动。

### 9.2 字体与子集化

- `assets/fonts/` 保存：得意黑完整 woff2（约 1.15 MB，用于生成子集）、得意黑子集 `SmileySans-Subset.woff2`（约 136 KB / 1,264 字形，覆盖当前 `index.html` 与 `src/` 中出现的 1,100 余个去重字符 + 拉丁字母、数字与常用标点）、Barlow Condensed 500/600/700/800（各约 20–22 KB）、`LICENSE.txt`。子集已包含「战绩 / 排行榜 / 分享 / 名次 / 修改说明」等全部当前界面与海报所需汉字（2026-12-26 重新生成并通过测试字形覆盖检查）。
- 字体通过 `@font-face` 的 `data:font/woff2;base64,…` 内嵌到最终 `styles.css`；`index.html` 不直接请求字体文件，因而在 `file://` 下不存在跨域问题。
- 子集字体在开发机用 `subset-font`（HarfBuzz WASM）生成一次后作为静态源文件提交；`tools/build.mjs` 本身不依赖该工具。若界面或海报新增汉字，需要重新生成子集后再构建——`document.fonts.check()` 在缺字时仍返回 `true`，因此端到端测试用画布对比（`"Smiley Sans"` 与无衬线回退的像素差异）检查海报与分享弹层中的全部 CJK 字符是否真正由得意黑绘制。

### 9.3 零依赖保证

- 运行时不会自动加载任何外部资源：页面仅请求同目录的 `styles.css` 与 `game.js`（字体与图标全部内联）。`index.html` 中唯一的外部超链接是右上角 GitHub 图标指向的 `https://github.com/flyfox-game/shooting.git`，仅在用户点击时于新标签页打开仓库，不参与页面初始化；另有 favicon Data URI 内的 XML 命名空间字符串 `http://www.w3.org/2000/svg`，不会发起请求。
- 运行时目录不存在 `node_modules`、`package.json` 或构建缓存；仅 `tools/build.mjs` 与 `tests/game.test.mjs` 在开发/验收时由 Node.js 直接执行。
- 仓库根目录的 `deepseek.svg` 仅用于 README 顶部的 DeepSeek 生成声明，`shooting-game-page.png` 与 `assets/screenshots/` 仅用于文档展示，均不会被游戏页面加载。

---

## 10. 测试策略与验收

### 10.1 零依赖测试驱动

`tests/game.test.mjs` 仅导入 `node:test`、`node:assert/strict`、`node:child_process`、`node:fs`、`node:os`、`node:path`、`node:url`，运行环境要求 Node.js 22+（具备全局 `fetch` 与 `WebSocket`）。测试驱动流程：

```
findBrowser()：BROWSER_PATH → Edge（x86 / x64 / Program Files）→ Chrome → 跨平台常见路径
spawn(browser, --headless=new --disable-gpu --autoplay-policy=no-user-gesture-required
              --remote-debugging-port=0 --user-data-dir=<临时目录> about:blank)
读取 <userDataDir>/DevToolsActivePort 得到端口
fetch /json/list → 取 page 目标的 webSocketDebuggerUrl → new WebSocket(...)
封装 send(method, params) / evaluate(expression, returnByValue, awaitPromise)
Page.enable / Runtime.enable / Emulation.setDeviceMetricsOverride(1440×900, dpr 1, desktop)
监听 Runtime.exceptionThrown，收集全部未捕获异常到 pageErrors
```

辅助方法：`waitFor(expression, timeout)` 轮询；`navigate / reload / clearStorageAndReload`；`press` / `hold` 用 `Input.dispatchKeyEvent`（`rawKeyDown` + `keyUp`，带 `code / key / windowsVirtualKeyCode / nativeVirtualKeyCode`）；`click(selector)` 在页面内触发元素 `click()`；`freeze(on)` 封装 `freezeSpawns` 与 `clearField`。所有依赖时间的断言均使用 `waitFor` 或轮询状态，避免无头浏览器帧率波动导致的假阴性。

### 10.2 测试分组与覆盖

| 分组 | 验证内容 | 主要断言 |
| --- | --- | --- |
| 1. 离线加载与主菜单 | 初始状态、字体、资源请求、初始分数、顶栏 GitHub 图标 | `state === 'menu'`、`score === 100`、`document.fonts.check` 两项字体为真、`performance` 资源中无 `http(s)`、脚本/样式引用仅 `game.js` / `styles.css`、3 张难度卡片；`.top-actions a.github-link` 存在且可见、`href === 'https://github.com/flyfox-game/shooting.git'`、`target === '_blank'`、`rel` 含 `noopener` 与 `noreferrer`、含内联 SVG 路径、点击区域 ≥ 34px、`aria-label` 与 `title` 均包含仓库地址 |
| 2. 白昼 / 黑夜模式 | 按钮与 `N` 键切换、场景过渡、音乐情绪、界面状态 | 点击 `#themeNight` 后 `themeMix > 0.97`、`data-theme=night`、按钮激活态与 `aria-pressed`、`audio.state === 'running'`、`audio.mood === 'night'`；`N` 切回后 `themeMix < 0.03` |
| 3. 难度设置 | 纯函数缩放关系、菜单交互 | 三档首波 1 < 2 < 3、同屏上限与速度递增、间隔递减；中等 T6 对比 T1/T9 的波次、间隔、速度、上限；0 分下限；`→`/`←`/`←`、数字键 `2`、点击困难卡片、`aria-checked`、摘要显示「首波 3 只」 |
| 4. 开始与方向键 | 开始流程、音频、移动、边界、速度 | `Enter` 后 `playing`、分数 100、`audio.level > 0.0005`；右移 > 2.2、左移回退、边界 ±10.6；`↑` 加速、`↓` 减速、上限 44、下限 17；HUD km/h 与 `17 × 7.2` 一致 |
| 5. 射击计分与音效 | +10、错线、+100、−20、无敌帧、变道、音效记录 | 迅猛龙击杀后 `kills=1`、分数 +10、`sfxLog` 含 `fire` 与 `hitMonster`；异线不加分；星核 +100 且 `hitEnergy`；障碍 −20 且 `hitObstacle` 与其它音效记录隔离；无敌期间第二次碰撞不扣分；变道后障碍自行离开且 `hits` 不变 |
| 6. 恐龙图鉴与星核混入 | 三种恐龙配置、生成池、能量包随波生成 | `info.raptor/ptera/rex` 的名称与 `kind`、300 次抽样出现三类；固定随机数调用 `_spawnWave(3)` 后 3 只恐龙 + 1 颗星核，波次同时含 `raptor` 与 `ptera` |
| 7. 峡谷净空与超高峰 | 山峰和路侧景物不占据路面、石拱净空、存在直入云霄的高峰 | 遍历 8 个区块的近 / 远景网格顶点：非石拱区块（`idx % 4 !== 2`）最小 \|x\| ≥ 14.0；石拱区块位于路缘内的顶点最低 y ≥ 3.5；近景网格最高峰顶 y ≥ 54 |
| 8. 实际动态生成 | 相同 4 秒内低分与高分生成对比 | 困难难度下 100 分 4 秒生成数 `low`，1300 分 `high ≥ 1.4 × low`；按当前存活恐龙统计的最高速度 `high > low + 3`；`high.tier > low.tier` |
| 9. 暂停与静音 | 键盘 / 按钮暂停、冻结、静音与快捷键提示 | `P` 后 `paused`、弹层显示、`audio.paused`、350ms 内 `elapsed` 不变、按钮文案变「继续」；`P` 与按钮可恢复；`M` 与点击按钮切换静音并更新 `aria-pressed` /「音效 关」；HUD 提示、主菜单操作条与暂停弹层均含 `M 静音`，声音按钮含 `M` 角标且 `title` 含 `(M)` |
| 10. 死亡、结算与持久化 | 死亡演出、结算字段、音乐持续、重开、最高分、跨刷新持久化 | 生成翼龙触碰后经历 `dying → gameover`，`gameOver` 音效；标题「任务终止」、原因含「翼龙」、最终得分滚动到 345、新纪录显示且最高纪录 345；结束界面 `audio.state === 'running'`、`level > 0.0005`、700ms 后 `step` 变化；`Enter` 重开回到 100 分；二次低分死亡不显示新纪录；返回机库显示 345；`reload()` 后难度、最高分、卡片最高分与激活态保留 |
| 11. 本地排行榜 | 空榜提示、每局自动记录、按得分降序、同分与脏数据、前 10 截断、各入口打开弹层、本局高亮与持久化 | 清空存储后 `game.records.length === 0`、`#menuBoard` 显示占位提示、操作条含「L 排行榜」；游戏中 `#boardBtn` 与菜单卡片隐藏；连续三局 210 → 520 → 345 后 `records` 依次为 `[210]`、`[520,210]`、`[520,345,210]`，`#overRank` 分别显示第 1 / 1 / 2 名，localStorage 同步；结束界面点击「查看排行榜」弹层行序 `520 / 345 / 210`、仅本局行 `.is-current` 且含「本局」标签，`Esc` 关闭后仍在结束界面；返回主菜单后 TOP 5 卡片同步，`L` 键与 `#boardBtn` 均可开关弹层；刷新后记录保留；预置 13 条乱序记录 + 2 条脏数据后刷新得到 `[999,900,880,810,730,640,560,480,420,310]` 共 10 条，菜单只显示前 5 条，弹层显示 10 条 |
| 12. 分享核心 | 文案按名次 / 纪录组合拼接与省略、链接覆盖；海报按主题绘制与异常场景兜底 | 四种 `buildShareText` 组合逐行匹配预期（未上榜未破纪录省略第 3 行，`url` 可覆盖）；`renderShareCard` 在黑夜 + 真实场景、白昼 + `null` + 5 位分数、白昼 + 0 分、白昼 + 0×0 画布下均产出不透明多色画面，底部装饰条像素为离子青 `[62,230,255]` / 信号橙 `[255,107,44]` |
| 13. 分享入口与弹层 | 入口仅结束时可见、键盘激活、打开预览、模态隔离、按键隔离、关闭与状态清理 | 游戏进行中 `#shareBtn` 不可见且 `openShare()` 无效；结束后弹层默认隐藏、按钮位于 `.over-actions`；聚焦 `#shareBtn` 按 Enter（带 `\r` 的真实按键事件）打开弹层而非重开；打开后 `overlay.share === true`、`#shareCanvas` 为 1080×1440、颜色数 > 24、预览等比显示、`aria-label` 含难度与得分、文案逐行匹配本局结算、焦点落在 `shareSaveBtn`、`#shareNativeBtn.hidden === !hasShare`；`#screenOver` 与 `.top-actions` 为 `inert`、背景 `#boardBtn` 无法聚焦、`#toast` 不设为 `inert`、`ui.openBoard()` 不生效；点击弹层内部不关闭；按 `N` 切换昼夜时海报底部装饰条由信号橙变为离子青、Blob 重新生成、弹层保持打开，再按 `N` 切回白昼；弹层内 `Enter` 不重开、`L` 不叠加榜单；`Esc` / 遮罩 / 关闭按钮均可关闭并回到结束界面，`Esc` 关闭后焦点回 `#shareBtn`、`inert` 恢复，失焦后 `Enter` 重开恢复；`ensureShareFonts()` 延迟期间按 `Esc` 可取消打开且不残留 `inert`；`game.startGame` / `backToMenu` 自动关闭弹层 |
| 14. 分享导出与降级 | 预生成 Blob、提示条层级、保存 PNG、复制文案三级回退、系统分享成功 / 防重入 / 取消 / 失败链 | 打开弹层后即预生成 `Blob`；复制后提示条 `.is-on` 且计算 `z-index` 大于 `#screenShare`；Clipboard 成功写入完整文案并 toast，`writeText` 拒绝时回退 `execCommand('copy')`，两者失败或 `clipboard` / `execCommand` 均不存在时提示手动复制；回退 `textarea.select()` 抛错时提示手动复制且 `document.querySelectorAll('textarea').length === 0`（无残留）；保存得到 `rift-runner-345-YYYYMMDD.png` 的 `blob:` 链接，`fetch` 出的 Blob 为 `image/png`、> 20 KB、解码尺寸 1080×1440；`navigator.share` 携带标题、文案、链接与 PNG 文件；进行中重复点击只调用一次并保持 `sharing` 标记，完成后解除；`AbortError` 不重试不回退且弹层保持打开；带文件失败时重试无文件分享；整体失败且 `canShare` 抛错时回退复制文案 |
| 15. 得意黑字形覆盖 | 内嵌子集是否真正包含海报与分享弹层的全部中文 | 收集海报文案与 `#screenOver` / `#screenShare` 中的 CJK 字符（必须 > 80 个，实际 140 个），用画布把 `"Smiley Sans", sans-serif` 与 `sans-serif` 逐字栅格化并比较 alpha 像素，差异为 0 即视为缺字回退；要求缺失列表为空（修复前为 `绩榜名享看案友聊社` 等） |
| 16. 异常检查 | 全程未捕获异常 | `pageErrors` 为空数组 |

最近一次运行（Windows 10、Node.js v26.15.1、Edge 无头模式）结果：**17 项全部通过（16 个子测试 + 顶层验收），0 失败，耗时约 80–90 秒**。

### 10.3 手工验证补充

除自动化测试外，交付前还执行了以下检查：

- 桌面 1440×900 / 1280×720 与手机竖屏 390×844、横屏 844×390 的截图审查（主菜单、游戏、暂停、结束、分享弹层），确认无横向溢出、触控按钮可见、菜单与 HUD 不遮挡关键操作区；
- 导出分享海报 PNG 目视复核：白昼 / 黑夜主题、3 位与 5 位分数、上榜 / 新纪录 / 无标签组合下，品牌、难度标签、分数、标签、六项统计与页脚均不重叠、不溢出；手机竖屏分享弹层首屏即可看到海报预览与保存 / 复制 / 系统分享按钮；重新生成得意黑子集后复核「裂谷战绩」「分享战绩」「本地排行榜 第 N 名」均以得意黑一致渲染，并确认弹层内触发的提示条显示在遮罩之上清晰可读；
- 自动游玩脚本在简单 / 中等 / 困难下各运行 14–22 秒，确认星核出现频率、波次与障碍密度随难度与分数上升，过程中无控制台错误；
- 白昼 / 黑夜场景与主菜单截图保存在 `assets/screenshots/` 与根目录 `shooting-game-page.png`，供文档展示与视觉回归参考。

---

## 11. 已知约束与后续演进方向

### 11.1 现状约束

- **仅中文界面**：游戏内所有文案为简体中文；英文仅覆盖文档（README / ARCHITECTURE）。若需英文界面，应在 `src/` 引入消息字典并把 `UI` 文案改为查表。
- **纯软件渲染**：Canvas 2D 软件 3D 无 GPU 深度缓冲，依赖画家算法与背面剔除；极端近距穿插（例如恐龙尾部与身体在某些角度）可能出现轻微的排序瑕疵。无头/无 GPU 环境下 12 只以上恐龙的合成压力场景帧率会降至 35–50 FPS。
- **无音频文件与离线录音**：所有音效由合成器实时生成，风格偏街机 / 科幻合成；音乐的“昼夜切换”以小节为单位生效，不在小节中途渐变。
- **固定玩法边界**：三条车道、单一武器、无道具成长、无 Boss、无排行榜；无敌帧仅对障碍生效（这是有意的规则设计）。
- **字体子集**：`SmileySans-Subset.woff2` 只覆盖当前界面出现的字符；新增中文文案若未重新子集化，缺失字形会回退到系统字体（仍可读但失去得意黑风格）。
- **浏览器存储**：部分浏览器在 `file://` 下可能限制 `localStorage`；此时最高分与偏好只在当前页面会话有效，不影响游戏运行。
- **测试环境依赖**：零依赖测试需要本机存在 Edge 或 Chrome；若两者都不存在，可通过 `BROWSER_PATH` 指定，否则测试会给出明确报错。

### 11.2 演进方向

1. **可配置内容**：把难度与恐龙配置抽成 JSON 风格数据并增加“自定义难度”界面，类似 `tank-war` 的手工敌军数量。
2. **多语言界面**：抽取 DOM 文案到字典，按 `navigator.language` 或设置选择中 / 英，同步扩展字体子集。
3. **渲染增强**：为近景增加屏幕空间深度排序键（按对象分组排序）、离屏预渲染静态远景层、可选 WebGL 后端；在低端设备上提供画质档位。
4. **系统化音频**：增加母带限幅与更细的配乐段落（按威胁等级叠加打击乐层），提供分区音量设置并持久化静音状态。
5. **玩法扩展**：类型各异的精英恐龙、连续击落积分倍率、擦身而过奖励、关卡式挑战与每日种子（确定性随机数）。
6. **测试扩展**：在现有 CDP 端到端测试基础上加入截图对比（像素阈值）与触屏指针序列回放，以覆盖移动端布局回归。

---

*文档完。*
