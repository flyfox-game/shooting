# 逐光 · RIFT RUNNER — Architecture Design Document

> Document version: 1.1  
> Code covered: `index.html` (329 lines), `styles.css` (2,717 lines, build output), `game.js` (6,748 lines, build output); development sources live in `src/` (9 script modules totalling 6,721 lines plus 2,716 lines of stylesheet source, about 9,437 lines); `tests/game.test.mjs` (801 lines), `tools/build.mjs` (54 lines)  
> Language: English | [简体中文](./ARCHITECTURE.zh-CN.md)

---

## 1. Overview

### 1.1 Project Goals

Build a **3D rail-shooter runner** in pure HTML, CSS and vanilla JavaScript that runs offline by double-clicking `index.html`, while meeting these experience goals:

- **A real sense of 3D depth**: no 3D engine is used. A custom software pipeline on Canvas 2D handles perspective projection, clipping, lighting, fog, depth sorting and an additive glow pass to present the Lumen Skiff, the Crimson Canyon, rock arches, glowing crystals, walking and flying dinosaurs, obstacles and Star Cores.
- **A complete playable loop**: main menu and three difficulties → start run → continuous firing, lane steering and throttle → dinosaur waves, Star Cores and obstacle rows spawned dynamically from the current score → obstacle penalties / invulnerability frames / escaped dinosaurs / near misses → death sequence and results when a dinosaur touches the skiff → restart or return to hangar.
- **Two complete worlds — day and night**: sky, sun / moon, stars, clouds, canyon, road, crystals, particles, HUD and music arrangement switch together, blending smoothly over about 1.1 s and remembering the preference.
- **Fully procedural audio**: a 112 BPM adaptive synth soundtrack, canyon wind, speed-dependent engine hum and nine real-time synthesized sound effects with independent layers. Once unlocked by the first interaction, background music runs through the menu, gameplay, pause (ducked) and the game-over screen.
- **Dinosaur theme**: three species — the fast walking Raptor, the heavy walking T-Rex and the weaving, flying Pterosaur. All are assembled procedurally from basic primitives with analytic animation.
- **Zero dependencies, offline, verifiable**: following the sibling `tank-war` project — classic scripts + IIFE (no ES Modules, which are restricted by `file://` CORS), no third-party libraries, no CDN, no external resource requests; `window.__RIFT__` provides a debug interface and a zero-dependency end-to-end test suite drives a real browser.

### 1.2 Key Constraints and Design Trade-offs

| Constraint | Architectural decision |
| --- | --- |
| Must run by double-clicking the HTML, no build tool at runtime | Runtime artifacts are static files: `index.html` only references `styles.css` and `game.js` in the same folder; `game.js` is a classic script inside a single IIFE and uses no ES Modules. `tools/build.mjs` only merges sources during development — playing never requires Node.js |
| Zero third-party dependencies, works offline | No Three.js, game engine, audio files or images. 3D rendering, models, particles, stars, distant ridges, clouds, explosions, music and sound effects are all generated live by native Canvas 2D / Web Audio API code. The only external assets are two open-source typefaces (Smiley Sans subset + Barlow Condensed), embedded as base64 in `styles.css` to avoid `file://` font CORS issues |
| An existing `tank-war` project as the implementation model | Keep the “native scripts + Canvas + Web Audio + Node built-in tests driving a local browser” approach and file organisation; on top of that add a source concatenation tool and a fuller end-to-end suite |
| “3D view” rather than 2D fake perspective | A custom lightweight software 3D pipeline: real camera basis vectors, perspective projection, near-plane clipping, back-face culling, world-normal lighting, linear fog, painter's sorting and a depth-sorted additive glow pass. Every entity is described by 3D meshes and transform matrices |
| Dinosaurs must include walking and flying kinds | The bestiary is fixed to `raptor` (walk), `rex` (walk) and `ptera` (fly). Each species has its own hit radius, speed modifier, spawn weight, root height and animated parts; `MONSTER_INFO.kind` marks `walk` / `fly` |
| Dinosaurs, canyon walls and road must look realistic with smooth lines | Three smooth lofting primitives (`primLoft / primSpine / primEllipsoid`) build continuous elliptical-section bodies for dinosaur torsos, necks, skulls, tails and limbs and the arch tube; canyon walls are continuous terraced cross-sections lofted along the road (18 columns near, 8 far) and stone towers use lofted solids; natural low-saturation countershading and sandstone strata replace neon strips, spawn rings, bounce scaling and exaggerated swings |
| Both sides should read as a continuous canyon, varied in height, some piercing the sky, never on the road | Each side gets one seamless terraced canyon wall per chunk (`addCanyonWall`, global phase period 352 matching the chunk loop): three steep cliff tiers + two horizontal ledges + cap rock and flat rim, wall height undulating between 15 and 55 along the road; a 36% chance of a 54–81 stone tower behind the wall; the innermost cliff-foot vertex stays at x ≥ 15.2, so walls and all roadside props remain outside the road edge (|x| = 13.8) |
| Mute mode needs a toggle key | `M` toggles mute for all sound on any screen; the top-right sound button carries an `M` badge, and the HUD hint bar, main menu control strip and pause dialog all label `M 静音` |
| Difficulty must adapt dynamically to the score | Every spawn parameter is a pure function of `(difficulty, score)`: every 120 points raise the threat tier by 1 (up to 9 levels), and wave size, speed, interval, alive cap and obstacle interval all scale continuously. `game.params` is refreshed every frame |
| Sound must span the whole flow and cues must differ | A single `AudioEngine` owns separate music, SFX and ambience buses; music reads the day/night mood at each bar; pause only ducks music without stopping the scheduler; mute acts on master gain; the three hit cues use completely different synthesis recipes |
| Animation quality and performance must coexist | About 1,100–1,500 visible faces while cruising, about 30 FPS in an extreme Hard wave; canyon chunks ship near / far LOD meshes; glows use a quantised-colour cache of 64×64 sprites; render scale caps at 1.5 / 1.25 depending on screen; faces deep in fog, off-screen or sub-pixel are culled; lofted tubes keep end caps only where visible |
| Testable and reproducible | All logic is exposed through `window.__RIFT__`; tests use Node.js 22+ built-in `node:test`, `fetch` and `WebSocket` to speak the DevTools protocol to a local Edge / Chrome and open the `file://` page directly |

### 1.3 Requirements Traceability Matrix

| Requirement | Main implementation | Automated verification (`tests/game.test.mjs`) |
| --- | --- | --- |
| 1. Day / night modes | `src/00-config.js` (`THEMES`), `src/30-models.js` (`buildPalette`), `src/40-world.js` (`drawSky`, theme transition), `src/70-ui.js` (`setTheme`), `src/10-audio.js` (`setMood`) | Group 2: button and `N` key switching, `themeMix` transition, `data-theme`, `audio.mood` |
| 2. Left / right arrow movement | `src/00-config.js` (`stepPlayerPhysics`), `src/60-game.js` (`updatePlaying`, `_updateCamera`, `_submitEntities`), `src/70-ui.js` (`KEY_ACTIONS`) | Group 4: displacement, bounds ±10.6 |
| 3. Up / down accelerate / decelerate | `stepPlayerPhysics`, `src/60-game.js` (engine sound, camera FOV), `src/70-ui.js` (speed panel, speed vignette) | Group 4: acceleration / deceleration, max 44, min 17, HUD readout |
| 4. 3D view of movement and shooting | `src/20-render.js` (`Renderer3D`), `src/30-models.js`, `src/40-world.js`, `src/50-effects.js` | Visual screenshots, no page errors, `renderer.stats` |
| 5. Three difficulties with increasing pressure | `DIFFICULTIES`, `getSpawnParams`, `src/70-ui.js` (difficulty cards and summary) | Group 3: menu interaction and monotonic parameters |
| 6. Dinosaur contact ends the run | `src/60-game.js` (`_updateMonsters`, `_triggerGameOver`, `updateDying`), `src/70-ui.js` (`onDying`, `showGameOver`) | Group 10: `dying → gameover`, result copy |
| 7. Each hit on a monster gives +10 | `src/60-game.js` (`_fire`, `_updateBullets`, `_destroyMonster`), `src/70-ui.js` (`onScoreChange`) | Group 5: +10 hit, off-lane miss, kill counter |
| 8. Obstacles and −20 penalty | `src/60-game.js` (`_spawnObstacleRow`, `_updateObstacles`), `src/30-models.js` (two obstacle models) | Group 5: −20 collision, invulnerability frames, lane-change dodge |
| 9. Initial score 100 | `START_SCORE`, `Game.startGame` | Groups 1 and 4 |
| 10. Random Star Core, +100 | `src/60-game.js` (`_maybeSpawnEnergy`, `_spawnEnergy`, `_collectEnergy`), `src/30-models.js` (`submitEnergy`) | Group 5: +100 core; Group 6: core mixed into waves |
| 11. Dynamic spawning from score | `getThreat`, `getSpawnParams`, `rollWaveSize`, `_updateSpawning`, `_spawnWave` | Group 3 pure functions; Group 8 actual 4-second spawn comparison |
| 12. Background sound throughout | `src/10-audio.js` (`startMusic`, `startAmbience`, `setEngine`, `setPaused`, `setPlaying`), `src/70-ui.js` (unlock on first interaction) | Group 4 output level; Group 10 game-over continuity and scheduler progress |
| 13. Three distinct realistic cue sounds | `playHitMonster`, `playHitEnergy`, `playHitObstacle` (`src/10-audio.js`) | Group 5: independent SFX records; debug log `audio.sfxLog` |
| Added: dinosaurs (walking + flying) | `MONSTER_INFO`, `rollMonsterType`, `buildRaptorModel`, `buildPteraModel`, `buildRexModel` | Group 6: bestiary, `kind`, spawn pool |
| Added: `tank-war` style direct-open, zero dependencies | Classic-script artifacts, embedded fonts, `tools/build.mjs` | Group 1: no external resources; only same-folder `game.js` / `styles.css` referenced |
| Added: realistic dinosaurs / canyon road and smooth lines | `src/20-render.js` (`primLoft / primSpine / primEllipsoid`), `src/30-models.js` (three lofted dinosaurs, `countershade`), `src/40-world.js` (`addMountain`, `addRockArch`, `drawGround`, `drawRoad`), `src/00-config.js` (`THEMES`) | Visual screenshots, face counts and zero runtime errors |
| Added: continuous canyon walls, high-wall sections, sky-piercing stone towers, never on the road | `src/40-world.js` (`addCanyonWall`, `getCanyonPhases`, `wrapBump`, `addMountain` towers, `buildSceneryChunk`), near/far LOD submission | Group 7: non-arch chunks min \|x\| ≥ 14.0, arch road clearance, a peak ≥ 54 exists |
| Added: mute toggle key `M` | `src/70-ui.js` (`KeyM` in `onKeyDown`, `toggleSound`, `updateSoundUI`), `index.html` (HUD / menu / pause hints and the button's `M` badge) | Group 9: `M` mute plus all four hint labels |
| Added: local leaderboard sorted by score, highest first | `src/60-game.js` (`RECORDS_KEY`, `loadRecords` / `saveRecords` / `normalizeRecord` / `sortRecords`, `_saveRecord`), `src/70-ui.js` (`renderMenuBoard`, `renderBoard`, `openBoard` / `closeBoard`), `index.html` (`#menuBoard`, `#screenBoard`, `#boardBtn`, `#overRank`, `#overBoardBtn`) | Group 11: empty state, automatic recording, descending sort, ties and malformed entries, top-10 trim, TOP 5 card, dialog and “This run” highlight, persistence across reloads |

---

## 2. Overall Architecture

### 2.1 Layered View

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                        Browser runtime (file://)                              │
│                                                                              │
│  index.html (semantic skeleton: Canvas / HUD / reticle / float text / menu /  │
│              pause / results / touch controls)                                │
│      │ DOM events (click / pointerdown / keydown / visibilitychange)          │
│      ▼                                                                       │
│  styles.css (design tokens + day/night theme variables + layout + motion +    │
│              responsive rules, embedding 5 fonts)                             │
│      ▲ class / style / textContent                                           │
│      │                                                                       │
│  src/70-ui.js — UI controller                                                │
│      │ state actions                    ▲ callbacks (onScoreChange /          │
│      ▼                                  │  showGameOver / onPause …)         │
│  src/60-game.js — Game (state machine / physics / spawning / collisions /     │
│                   scoring / camera / render submission)                       │
│      │            │               │                  │                        │
│      ▼            ▼               ▼                  ▼                        │
│  src/40-world.js  src/50-effects.js  src/30-models.js  src/20-render.js       │
│  World (sky /     Effects (particle  Models (palette /  Renderer3D (transforms│
│  canyon / road)   / rings / debris)  meshes / submit)   / clipping / light /  │
│      │                                                   sorting / flush)     │
│      └────────────────── submit into the same frame ──────┘                   │
│                                                                              │
│  src/10-audio.js — AudioEngine (independent of rendering: Web Audio music,     │
│                    ambience, engine, SFX)                                     │
│  src/00-config.js — pure data and functions (constants / difficulty / threat  │
│                     formulas / physics / themes)                              │
│  src/80-main.js — bootstrap, resize, requestAnimationFrame loop, window.__RIFT__│
└──────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Per-Frame Runtime Sequence

```
requestAnimationFrame(now)
  │  dt = clamp((now - last)/1000, 0, 0.1); Game clamps further to 0.05 internally
  ▼
Game.frame(dt)
  ├─ state === 'playing' → time += dt → updatePlaying(dt)
  │    merge inputs → stepPlayerPhysics → smooth throttle state → firing / muzzle timers
  │    → shake decay → player exhaust particles → _updateSpawning → _updateMonsters
  │      (may trigger death) → _updateEnergies → _updateObstacles (may deduct score)
  │    → _updateBullets (hit resolution) → bullet/core particles → Effects.update
  │    → _refreshThreat
  ├─ state === 'menu'    → time += dt → updateMenu(dt) (showcase skiff cruise, slow scroll)
  ├─ state === 'dying'   → time += dt → updateDying(dt) (slow drift; after 1.1 s → gameover)
  ├─ state === 'paused' / 'gameover' → game time frozen
  └─ World.update(worldDt, dt, time, worldSpeed)
       ├─ theme mix interpolates toward target (real dt, also while paused) → rebuild palette
       ├─ tiles / canyon chunks scroll by world speed and recycle
       └─ dust and speed lines advance
  ▼
Game.render(dt)
  ├─ _updateCamera(dt) (kept unchanged while paused)
  ├─ Renderer3D.beginFrame(palette)
  ├─ World.drawSky → drawGround → drawRoad (direct-draw layers)
  ├─ World.submitScenery (canyon chunk meshes + crystal glows)
  ├─ _submitEntities (obstacles, dinosaurs, Star Core, player, exhaust, muzzles, bullets)
  ├─ Effects.submit (3D debris into the solid pass; particles and rings into the glow pass)
  ├─ Renderer3D.flushDecals (shadow decals)
  ├─ World.submitGlows (edge glow extension lines, dust, speed lines)
  ├─ Renderer3D.flush (depth-sorted solids → depth-sorted additive glow pass)
  └─ UI.updateFrame (reticle projection / lock, obstacle alert, speed, Dynamic Threat, counters)
```

> At the end of `Game.frame`, `AudioEngine.setEngine(level, active)` is also called so the engine sound tracks speed and state continuously.

### 2.3 Module Responsibilities and Dependencies

| Order | Source file | Lines | Exposed within the shared IIFE scope | Responsibility and dependencies |
| --- | --- | --- | --- | --- |
| 00 | `src/00-config.js` | 394 | constants, `DIFFICULTIES`, `MONSTER_INFO`, `THEMES`, pure functions | No dependencies. Single source of truth for values and formulas; also provides `hexToRgb` / `mixRgb` / `rgbStr` / `rgbaStr` / `smoothstep` / `mulberry32` / `shuffle` and other helpers |
| 10 | `src/10-audio.js` | 963 | `AudioEngine` | Depends only on browser Web Audio API. Music scheduling, ambience, engine, SFX synthesis and bus state |
| 20 | `src/20-render.js` | 858 | matrix helpers, `MeshBuilder`, 7 primitive builders, `Renderer3D` | Unaware of game rules; takes meshes, transforms, palettes and glow primitives and outputs batched Canvas draw calls |
| 30 | `src/30-models.js` | 678 | `buildPalette`, model cache `getModels()`, dinosaur/obstacle/energy submit helpers | Depends on config and renderer interfaces. Entity palettes, player, three dinosaurs, Star Core, two obstacles and debris meshes |
| 40 | `src/40-world.js` | 710 | `buildSceneryChunk`, `World` | Depends on config, models (palette) and renderer. Sky, far ridges, ground, road, canyon chunks, dust, speed lines and edge glows |
| 50 | `src/50-effects.js` | 341 | `Effects` | Depends on models (debris cache) and renderer glow API. Pooled particles, shockwave rings, 3D debris and preset combos |
| 60 | `src/60-game.js` | 886 | `Game`, `loadBests` / `savePrefs` etc. | Depends on all of the above plus audio. State machine, input sampling, spawning, collisions, scoring, camera and render submission |
| 65 | `src/65-share.js` | 365 | `SITE_URL`, `SHARE_CARD`, `buildShareText`, `renderShareCard` | Depends on `DIFFICULTIES` from config, `TAU` from the shared build scope and Canvas 2D. Share-text assembly, date / file-stamp helpers and the 1080×1440 battle-report poster renderer |
| 70 | `src/70-ui.js` | 1,277 | `UI`, `KEY_ACTIONS` | Depends on DOM, Game/Audio callbacks and `65-share`. Keyboard / mouse / touch input, HUD synchronisation, menus, overlays and result sharing (poster preview, PNG export, text copy, native share) |
| 80 | `src/80-main.js` | 159 | bootstrap IIFE, `window.__RIFT__` | Wires objects, main loop, resize handling, reduced-motion preference and debug interface (including `share` and `overlay.share`) |

### 2.4 Source Concatenation and Deliverables

```
src/00-config.js ─┐
src/10-audio.js  ─┤
src/20-render.js ─┤
src/30-models.js ─┤   tools/build.mjs (Node built-ins only)
src/40-world.js  ─┼──────────────────────────────────────► game.js (about 276 KB, classic script + IIFE)
src/50-effects.js─┤
src/60-game.js   ─┤
src/65-share.js  ─┤
src/70-ui.js     ─┤   src/styles.css + assets/fonts/*.woff2 ─► styles.css (about 355 KB, fonts as base64)
src/80-main.js   ─┘
```

- The build script lists scripts in `src/` matching `/^\d+-.*\.js$/` in sorted order, trims each, joins them with separator comments, and wraps everything in `(function () { 'use strict'; … })();` with a banner at the top.
- Five font placeholders in `src/styles.css` (`__FONT_SMILEY__`, `__FONT_BARLOW_500__` … `__FONT_BARLOW_800__`) are replaced by the `data:font/woff2;base64,…` form of the matching `.woff2` files to produce `styles.css`.
- Because all scripts end up inside one function scope, modules collaborate through top-level declarations directly — no module loader, no bundler runtime, no `import/export`.

### 2.5 Coordinates, Units and Time

- **World coordinates**: `+X` right, `+Y` up, `+Z` forward (away from camera). The camera sits near `z ≈ -12.8` looking toward `+Z`; the player stays at `z = 0` and the world scrolls by moving tiles, chunks and entities toward `-Z`.
- **Length units**: road half-width 12.9 (curb outer edge 13.8), three lane centres `x = -7.4 / 0 / +7.4`, player lateral range ±10.6, dinosaurs spawn at `z = 128` and recycle past `z = -16`.
- **Speed**: world speed in units/s; the HUD multiplies by 7.2 for km/h (17–44 → 122–317). Dinosaur speeds are extra closing speeds added on top of world speed.
- **Time**: `Game.time` is game time (frozen while paused or on the game-over screen, still advancing during `dying`, used for animation phases); `realTime` always accumulates. `World.update` uses the real frame delta for theme transitions, so day/night switching also works while paused.
- **Frame delta**: `80-main.js` clamps raw `dt` to 0.1 s; `Game.frame` clamps it further to 0.05 s to prevent large-step tunnelling after a stall. In `dying`, the world advances at only `0.22 × dt`.

---

## 3. Configuration and Numeric System (`src/00-config.js`)

### 3.1 Core Constants

| Group | Constant | Value | Meaning |
| --- | --- | --- | --- |
| Scoring | `START_SCORE` / `SCORE_MONSTER` / `SCORE_ENERGY` / `PENALTY_OBSTACLE` | 100 / 10 / 100 / 20 | Initial score, dinosaur destroyed, Star Core, obstacle hit |
| Threat | `THREAT_STEP` / `MAX_TIER` | 120 / 8 | +1 threat tier every 120 points; tier 0..8 maps to HUD T1..T9 |
| Road | `ROAD_HALF` / `ROAD_EDGE` / `LANES` | 12.9 / 13.8 / `[-7.4, 0, 7.4]` | Surface half-width, curb outer edge, three lane centres |
| Lateral | `PLAYER_MIN_X` / `PLAYER_MAX_X` / `LATERAL_SPEED` / `LATERAL_RESPONSE` | -10.6 / 10.6 / 14 / 11 | Position bounds, max lateral speed (units/s), exponential response factor |
| Speed | `BASE_SPEED` / `MIN_SPEED` / `MAX_SPEED` / `SPEED_ACCEL` / `SPEED_DECEL` / `KMH_PER_UNIT` | 28 / 17 / 44 / 15 / 19 / 7.2 | Default cruise, floor, cap, acceleration, deceleration, display conversion |
| Entities | `SPAWN_Z` / `DESPAWN_Z` / `BULLET_SPEED` / `FIRE_COOLDOWN` | 128 / -16 / 150 / 0.15 | Spawn plane, despawn plane, bullet forward speed, fire cooldown (s) |
| Collision | `PLAYER_HALF_WIDTH` / `MONSTER_HIT_DX` / `OBSTACLE_HALF_WIDTH` / `INVULN_TIME` | 0.62 / 1.45 / 2.0 / 1.1 | Player half-width, base dinosaur touch dx, obstacle half-width, post-hit invulnerability |
| World | `TILE_LEN` / `TILE_COUNT` / `CHUNK_LEN` / `CHUNK_COUNT` / `WORLD_SPAN` | 16 / 22 / 44 / 8 / 352 | 22×16 = 8×44 = 352; tiles and chunks share one loop span |

### 3.2 Difficulty Configuration

| Field | Easy | Medium | Hard | Meaning |
| --- | --- | --- | --- | --- |
| `spawnBase` / `spawnMin` | 2.6 / 1.35 | 1.9 / 0.85 | 1.35 / 0.55 | Base and minimum dinosaur wave interval (s) |
| `waveBase` | 1 | 2 | 3 | Base dinosaurs per wave |
| `maxAliveBase` / `maxAliveStep` | 4 / 1 | 6 / 1 | 8 / 1 | On-screen cap base and increment per threat tier |
| `monsterSpeed` / `speedStep` | 6.2 / 0.08 | 9.6 / 0.09 | 13.2 / 0.10 | Dinosaur base speed and multiplier increment per tier |
| `obstacleBase` / `obstacleMin` | 3.8 / 2.05 | 2.9 / 1.45 | 2.2 / 1.05 | Base and minimum obstacle row interval |
| `obstacleMaxActive` | 2 | 3 | 4 | On-screen obstacle row cap |
| `doubleObstacleTier` | 6 | 4 | 2 | From this tier, double-obstacle rows are allowed (58% chance) |
| `energyChance` / `energyCooldown` | 0.5 / 3.8 | 0.46 / 3.8 | 0.4 / 3.8 | Star Core chance per eligible wave and cooldown |
| `bars` | 1 / 1 / 1 | 2 / 2 / 2 | 3 / 3 / 3 | Display-only pip values for menu cards (Dinosaur / Speed / Obstacle) |

### 3.3 Dynamic Threat Pure Functions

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

Other pure functions: `rollWaveSize(params, aliveCount)` takes the upper bound with 55% probability between `waveMin..waveMax`, limited by remaining on-screen room; `rollMonsterType(tier)` picks a dinosaur by tier weights; `applyScoreDelta(score, delta)` enforces the zero floor; `stepPlayerPhysics(state, input, dt)` handles exponential lateral interpolation, boundary clamping and speed changes, shared by tests and production logic; `speedToKmh` / `speedRatio` normalise values for the HUD and camera.

Spawn parameters per difficulty at T1 and T9:

| Difficulty | First wave (T1) | Speed range T1 → T9 | Wave interval T1 → T9 | On-screen cap T1 → T9 | Obstacle interval T1 → T9 |
| --- | --- | --- | --- | --- | --- |
| Easy | 1 | 5.3–7.1 → 8.7–11.6 | 2.60 s → 1.35 s | 4 → 12 | 3.80 s → 2.43 s |
| Medium | 2 | 8.3–10.9 → 14.2–18.8 | 1.90 s → 0.85 s | 6 → 14 | 2.90 s → 1.86 s |
| Hard | 3 | 11.4–15.0 → 20.4–27.1 | 1.35 s → 0.59 s | 8 → 16 | 2.20 s → 1.41 s |

### 3.4 Dinosaur Bestiary Configuration `MONSTER_INFO`

| Key | Name | `kind` | Hit radius | Half-depth | Speed modifier | Lateral weave |
| --- | --- | --- | --- | --- | --- | --- |
| `raptor` | 迅猛龙 (Raptor) | `walk` | 1.20 | 1.20 | +1.8 | 0 |
| `ptera` | 翼龙 (Pterosaur) | `fly` | 1.25 | 1.05 | +0.4 | ±0.85-unit sine |
| `rex` | 霸王龙 (T-Rex) | `walk` | 1.55 | 1.35 | -2.4 | 0 |

Spawn weights: `tier < 1` gives Raptor 62 / Pterosaur 38; `1 ≤ tier < 3` gives 48 / 34 / T-Rex 18; `tier ≥ 3` gives 42 / 33 / 25. Within one wave, three consecutive identical rolls are replaced by a Raptor or Pterosaur.

### 3.5 Day / Night `THEMES` and Palette Construction

`THEMES.day` and `THEMES.night` each define natural low-saturation colours for sky, fog, strata cliffs (`cliffDark / cliffNear / cliffMid / cliffPale / cliffFar`), talus, ground, gravel, scrub, road, curb, reflectors, particles and clouds, plus scalars such as fog near/far, cloud amount, star and moon opacity, particle size/opacity, crystal glow and reflector intensity. `buildPalette(mix)` in `src/30-models.js` is the only place that interpolates a theme into a render palette:

- linearly interpolates per channel across `PALETTE_KEYS` and the entity colour table (`ENTITY_COLORS`: player, dinosaurs, Star Core, obstacles, bullets, etc.);
- brightens crystals additionally (×1.12 at night, keeping natural mineral tones);
- derives visual sun/moon direction `sunDir` and lighting direction `lightDir` (day `[-0.5, 0.68, -0.54]` → night `[0.34, 0.62, -0.68]`, normalised: low warm sun from the front-left on high, cold moonlight from the front-right at night);
- outputs shading parameters: `lightInt` 0.76→0.54, `lightColor` (day `[1, 0.9, 0.78]` → night `[0.64, 0.75, 1]`), `ambSky` (`[0.5, 0.54, 0.62]` → `[0.33, 0.38, 0.6]`), `ambGround` (`[0.34, 0.27, 0.22]` → `[0.11, 0.1, 0.21]`); `fog` and fog near/far come from the theme;
- outputs `raw` scalars (`starOpacity`, `moonOpacity`, `cloudOpacity`, `particleOpacity`, `postGlowIntensity`, etc.) and a `glow` colour shortcut table.

The palette is rebuilt only while `themeMix` changes (during a transition); otherwise the same object is reused.

---

## 4. Game Loop and State Machine (`src/60-game.js`)

### 4.1 State Machine

```
                 ┌─────────────────────────────┐
                 │            menu             │◄──────────── Esc / Back to Hangar
                 └──────────────┬──────────────┘
                        Enter / Ignite & Launch
                                ▼
         P / Esc / Pause     ┌─────────┐  Resume / P / Enter
        ┌────────────────────► paused  ├────────────────────┐
        │                    └────┬────┘                    │
        │                         │ Back to Hangar            ▼
        │                         └──────────────────► menu  │
        ▼                                                   │
   ┌─────────┐  dinosaur touches  ┌───────┐  1.1 s death  ┌──────────┐
   │ playing ├──────────────────►│ dying ├──────────────►│ gameover │
   └────┬────┘                   └───────┘                └────┬─────┘
        │ Restart / Play Again                                   │ Enter / Play Again
        └───────────────────────────► playing ◄────────────────┘
                                        │ Esc / Back to Hangar → menu
```

| State | Time | World scroll | Entity updates | Camera | Audio | HUD |
| --- | --- | --- | --- | --- | --- | --- |
| `menu` | advances | 14–15.5 units/s | showcase skiff exhaust only | showcase cruise rig | music 92%, wind, idle engine, no gameplay cues | menu visible, HUD hidden |
| `playing` | advances | player's current speed | all updates and collisions | chase view | everything on, engine follows speed | fully visible |
| `paused` | frozen | 0 | stopped | holds last frame | music ducked to 12%, engine silent | HUD faded to 12%, pause panel |
| `dying` | advances | `0.22 ×` speed at death | slow drift, no collisions | push-in + tilt + shake | game-over explosion; engine silent; music continues | HUD panels hidden |
| `gameover` | frozen | 0 | stopped | held | music continues (~90%) | results panel, top actions still usable |

### 4.2 Main Loop and Transition Entry Points

- `Game.frame(rawDt)`: global advance and state dispatch; at the end it computes `worldDt / worldSpeed` per state, calls `World.update` and updates the engine sound. Theme transitions can still proceed while paused (`World.update` receives the real `dt`).
- `startGame(diff)`: resets score to 100, kills / cores / hits / bullets / entities / effects and per-run stats (`spawnedMonsters`, `waves`, `energySpawned`, `obstaclesSpawned`, `shots`), sets initial timers (`spawnTimer 0.65`, `obstacleTimer 2.1`, `nextEnergyTime 2.6`), clears inputs and pause state, calls `audio.unlock() / setPaused(false) / setPlaying(true) / playStart()`, then notifies `ui.onGameStart`.
- `setPaused(paused)`: switches only between `playing ↔ paused`; pausing clears all inputs and calls `audio.setPaused(true)`; resuming calls `ui.onPause(false)`, which blurs buttons and re-syncs the HUD.
- `backToMenu()`: clears entities and effects, restores the showcase skiff, returns music to menu level and stops the engine.
- `initTheme(theme)` is called by the bootstrap after reading local preferences and sets `themeMix` to 0 or 1 immediately.
- `toggleTheme(name)`: switches CSS theme and music mood immediately and starts the ~1.1 s (`1 / 1.1` per second) `themeMix` transition; writes preferences.
- `setDifficultyFromMenu(id)`: only valid in `menu`; writes preferences and refreshes the menu summary.

### 4.3 Input Abstraction

`UI` maintains three input sources merged into `Game`:

| Logical action | Keyboard `KEY_ACTIONS` | Touch `data-touch` | Mouse | Merge |
| --- | --- | --- | --- | --- |
| `left` | `ArrowLeft` / `KeyA` | `.tbtn-left` | — | `keys.left \|\| touch.left` |
| `right` | `ArrowRight` / `KeyD` | `.tbtn-right` | — | same |
| `up` | `ArrowUp` / `KeyW` | `.tbtn-up` | — | same |
| `down` | `ArrowDown` / `KeyS` | `.tbtn-down` | — | same |
| `fire` | `Space` | `.tbtn-fire` | left mouse button held on canvas (`mouseFire`) | logical OR of all three |

Touch buttons use Pointer Events + `setPointerCapture` for press-and-hold; `fire` clears its pressed state 110 ms after release (only if the button has not been pressed again), so a quick tap still guarantees at least one shot. Window `blur` clears inputs; hiding the tab pauses the game automatically.

### 4.4 Spawning System

#### Dinosaur Waves

```
_updateSpawning(dt):
  params = getSpawnParams(difficulty, score)        // recomputed from current score every frame
  spawnTimer -= dt
  if spawnTimer <= 0:
    n = rollWaveSize(params, monsters.length)
    if n > 0: _spawnWave(n, params); spawnTimer = params.interval × rand(0.86, 1.14)
    else:     _maybeSpawnEnergy(null); spawnTimer = 0.25     // still check cores when cap is full

_spawnWave(n, params):
  lanes = shuffle([0, 1, 2])
  for the i-th dinosaur:
    type  = rollMonsterType(params.tier) (no three identical in a row)
    lane  = lanes[i % 3]
    x     = clamp(LANES[lane] + rand(-1.15, 1.15), ±(10.6 - 0.7))
    z     = SPAWN_Z + i × 4.6 + rand(0, 2.4) + (waves % 2) × 1.4
    speed = clamp(rand(params.monsterSpeedMin, params.monsterSpeedMax) + type.speedOffset, 3.5, 36)
    age = 0, scale = 0.02 (easeOutBack pop over 0.28 s), random phase / animOffset
    spawn portal particles and an expanding ring (effects.spawnPortal)
  _maybeSpawnEnergy(lanes)
```

- Dinosaurs in a wave are spaced 4.6 units apart in depth; the first three prefer different lanes with ±1.15 lateral jitter.
- Each dinosaur carries its own `speed`, so at high scores both count and individual speed increase.
- `debugFreeze` is only set via the test interface; when set, `_updateSpawning` returns immediately.

#### Star Core (Energy Pack)

- `_maybeSpawnEnergy(lanesHint)` requires `energies.length === 0 && elapsed >= nextEnergyTime`, then rolls `Math.random() < energyChance`; if past the pity deadline (`elapsed >= nextEnergyTime + 7`) a core is guaranteed.
- Placement: takes a random lane from the current wave's `lanesHint`, `x = clamp(LANES[lane] + rand(-1.15, 1.15), ±(10.6 - 0.8))`, `z = SPAWN_Z + rand(4, 15)` — i.e. among the dinosaur wave.
- Afterwards `nextEnergyTime = elapsed + 3.8 + rand(0, 1.6)`. Movement speed is `player.speed + 1.6` with a slight lateral weave `±0.45 × sin(1.6t + phase)`; recycles past the despawn plane.

#### Obstacle Rows

```
obstacleTimer -= dt
if obstacleTimer <= 0:
  maxZ = largest z among current obstacles (the newest row)
  spaced = obstacles.length === 0 || maxZ <= SPAWN_Z - 26     // at least 26 units between rows
  if spaced && obstacles.length < difficulty.obstacleMaxActive:
    _spawnObstacleRow(params)
    obstacleTimer = params.obstacleInterval × rand(0.86, 1.12)
  else:
    obstacleTimer = 0.14                                        // retry shortly
```

- `_spawnObstacleRow`: places one obstacle by default; when `params.doubleObstacle` is true there is a 58% chance to take two lanes from a shuffled three-lane list and place one in each, always leaving at least one lane open.
- Type is chosen equally between `rock` (rock barricade) and `pylon` (steel pylon); position `x = LANES[lane]`, `z = SPAWN_Z + rand(-1.2, 1.2)`.
- Obstacles move toward `-Z` at the player's speed (they are fixed to the road).

### 4.5 Entity Updates and Collision Rules

| Entity | Update | Collision / trigger test |
| --- | --- | --- |
| Player | `stepPlayerPhysics`: lateral `vx += (dir × 14 - vx) × (1 - e^{-11dt})`, position clamped to ±10.6; `↑` accelerates at 15/s², `↓` decelerates at 19/s², clamped 17–44; `invuln` decrements; `accelSm` smoothed exponentially | After an obstacle hit: `invuln = 1.1`, `speed = max(17, speed - 5)` |
| Raptor / T-Rex | `z -= (player.speed + m.speed) × dt`; `scale = 0.9 + 0.1 × smoothstep(0, 0.55, min(1, age / 0.55))` (no bounce scaling; grows smoothly from 0.9× to 1.0× in 0.55 s) | `hd = halfDepth × 0.82`; `m.z - hd ≤ 1.2 && m.z + hd ≥ -0.45` and `|m.x - p.x| < 1.45 + (rex ? 0.28 : 0)` → `_triggerGameOver` |
| Pterosaur | as above, with `x = clamp(baseX + sin(2.2t + phase) × 0.85, ±10.6)`; lateral velocity `swayV = cos(2.2t + phase) × sway × 2.2` gives a target yaw `clamp(swayV × 0.16, ±0.36)` smoothed exponentially (`1 - e^{-3.2dt}`) into `faceYaw` (banking into turns) | as above (no extra radius) |
| Star Core | `z -= (player.speed + 1.6) × dt`; `x = baseX + 0.45 sin(1.6t + phase)` | not collected by contact — must be shot; recycles past `DESPAWN_Z` |
| Obstacle | `z -= player.speed × dt` | if `invuln ≤ 0` and `o.z - halfDepth ≤ 1.2 && o.z + halfDepth ≥ -0.7` and `|o.x - p.x| < 2.0 + 0.62 - 0.08 = 2.54` → −20 points, 1.1 s invulnerability, −5 speed, remove obstacle, crash FX and SFX; while `invuln > 0` neither collision nor near-miss is evaluated |
| Obstacle near miss | — | when not hit and `|dx| < halfWidth + 2.4`, mark `missed`; once `o.z + halfDepth < -0.9` and not yet whooshed, play `playNearMiss` |
| Bullets | `prevZ = b.z; b.z += 150 × dt` (straight along `x` at fire time) | for each dinosaur / Star Core / obstacle, test swept interval overlap and pick the target with the smallest `z` (met first). Dinosaur: `b.z ≥ m.z - (halfDepth × scale + 0.3) && prevZ ≤ m.z + hd && |dx| < radius + 0.18`; Star Core: `±1.15`, `|dx| < 1.35`; obstacle: `±(halfDepth + 0.15)`, `|dx| < halfWidth + 0.12` |

Additional rules:

- Bullets spawn at `(player.x, 1.28, 2.05)`, recycle past `SPAWN_Z + 18`; obstacles block bullets and produce `bulletImpact` sparks without losing health or awarding score.
- Dinosaurs and obstacles update before bullets: if a dinosaur has already touched the player in the same frame, death starts immediately and remaining bullet/obstacle processing is skipped.
- Near misses award nothing; they only provide audio feedback and tension.
- Dinosaur and Star Core hit heights are used only for FX and floating-text placement (Raptor 1.3, T-Rex 1.85, Pterosaur 2.5, Star Core 1.95).

### 4.6 Scoring, Death and Results

- `_destroyMonster(m)`: remove dinosaur, `effects.monsterHit`, `shake = max(shake, 0.24)`, `audio.playHitMonster()`, `kills++`, `score = applyScoreDelta(score, 10)`, notify `ui.onScoreChange(game, applied, 'monster', pos, '+10')`.
- `_collectEnergy(e)`: remove core, `effects.energyHit`, `shake = max(shake, 0.16)`, `audio.playHitEnergy()`, `cores++`, +100 points, and UI triggers the golden flash.
- Obstacle collision branch in `_updateObstacles`: `score = applyScoreDelta(score, -20)`; `applied` can be smaller than 20 because of the zero floor, in which case the actual change is displayed, otherwise `-20`. `hits++`, `invuln = 1.1`, `speed -= 5`, `shake = max(shake, 1.0)`, `effects.obstacleHit`, `audio.playHitObstacle()`, UI red flash and floating text.
- `_triggerGameOver(m)`: records `deathStats` (score, kills, cores, hits, distance, elapsed, difficulty, threat, Chinese `killer` name), plays `playerExplosion + monsterHit`, `shake = 1.5`, `audio.playGameOver()`, `audio.setEngine(0, false)`, notifies `ui.onDying`.
- `updateDying(dt)`: drifts dinosaurs / obstacles / cores at 0.22× speed, updates effects at 0.55×, pushes the camera in; when `deathTimer ≥ 1.1` enters `gameover`: clears shake, calls `_saveBest` (stores `lastPrevBest`, writes back only if the score beats the old record) → `ui.showGameOver(this, deathStats, newRecord)`.
- Results panel: title “任务终止”, cause “掠光艇被〈dinosaur name〉拦截……”, six stats, best score, previous best and new-record tag; final score counts up from 0 to the actual score in 850 ms using `requestAnimationFrame` (instant when `reduceMotion` is set).

### 4.7 Camera Model

| State | Position | Look-at | FOV | Roll |
| --- | --- | --- | --- | --- |
| `menu` | `x = 1.55 + 0.5 sin(0.17t)`, `y = 8.35 + 0.22 sin(0.23t)`, `z = -15.6` | `(0.15 + 0.35 sin(0.13t), 2.55, 22)` | 57° | `0.01 + 0.014 sin(0.19t)` |
| `playing` | `x = 0.36 px` (smoothed), `y = 7.35 - 0.42 sr`, `z = -12.8 - 0.45 sr` | `(0.2 px, 2.15, 26)` | `60.5 + 7.2 sr + 0.25 × muzzleKick` | `-0.042 × clamp(vx / 14)` |
| `dying` / `gameover` | push-in by `k = smoothstep(0, 1.05, deathTimer)`: `y = 7.5 + 0.65k`, `z = -12.8 + 1.6k` | `(0.3 px, 2.3, 26 - 3k)` | `63 + 4.2k` | base roll `+ 0.045k` |
| `paused` | previous frame's `Renderer3D` camera basis is kept unchanged | — | — | — |

- `sr = speedRatio(player.speed)` normalises 17–44 to 0–1; accelerating slightly raises and pulls back the camera and widens FOV for extra speed feel.
- Shake decays exponentially via `e^{-3.6dt}`; positional jitter amplitude is `shake² × (0.5, 0.42)` and roll jitter `0.028`; under `prefers-reduced-motion: reduce` the whole amount is multiplied by 0.25.
- Camera lateral and roll smoothing use the `1 - e^{-7dt}` factor; in `paused`, `_updateCamera` returns early so the last camera basis written to `Renderer3D` stays in place.
- `Renderer3D.setCamera(x, y, z, tx, ty, tz, fovDeg, roll)` builds `forward` from position and look-at, then `right = normalize(up × forward)` and `up' = forward × right`, and finally rotates the basis around `forward` by `roll`.

### 4.8 Render Submission Order (`_submitEntities`)

1. Obstacles (skipped if `z < cam.z - 6`): mesh, shadow ellipse and beacon glows (pulse driven by `sin(7.5t)`).
2. Dinosaurs: `submitMonster` submits the body and animated parts, root bob/roll, shadow and eye glows.
3. Star Core: `submitEnergy` submits the core and 4 satellite meshes and adds 2 radial glows, 2 gyroscope rings, 8 wireframe cage edges and 2 light-beam layers.
4. Player (skipped when dead):
   - root transform `makeT(px, 1.22 + 0.06 sin(3.1t), 0, pitch, -0.12 × bank, -0.46 × bank)`; `bank = clamp(vx / 14)`, pitch contains `0.02 sr + 0.05 accelSm + 0.012 sin(2.2t)`;
   - while `invuln > 0`, the hull blinks at 18 Hz (body mesh skipped on alternate phases);
   - shadow, dual-engine flames (nozzle + core glow + tapering trail line + tip glow) and dual muzzle flashes (0.075 s lifetime).
5. Bullets: one glow at the warhead, a glowing trail line, a bright core line and a tip glow per bullet.
6. `Effects.submit`, followed by `World.submitGlows` and `World.submitScenery` (called from `render()`).

---

## 5. 3D Rendering Pipeline

### 5.1 Transforms and Matrices

- A transform is `T = { m: [9], t: [3] }`: `m` is a row-major 3×3 linear part (rotation + scale), `t` is translation.
- `makeT(x, y, z, rx, ry, rz, sx, sy, sz)` applies rotations in the order `Ry × Rx × Rz` (roll around Z first, then pitch around X, then yaw around Y); `mulT(parent, child)` composes transforms (`m = mp·mc`, `t = mp·tc + tp`); `makeTranslate` is the pure-translation fast path.
- Scenery chunks and obstacles use translation only; the player, dinosaur parts, Star Core and debris use full rigid/scale transforms.
- The camera side does not use a matrix: each vertex relative to the camera is projected onto the `right / up / forward` basis vectors. `project()` and `projectDir()` serve the UI reticle, sky elements and FX placement.

### 5.2 Mesh and Primitive System

**Mesh data structure**:

```js
mesh = {
  verts: [x0, y0, z0, x1, y1, z1, ...],           // flat vertex array
  faces: [{
    v: [i0, i1, i2, ...],                          // 3+ vertex indices (convex/concave polygon)
    c: 'paletteKey' | [r, g, b],                   // palette key or static RGB
    e: 0 | 0.4 | 1,                                // emissive amount (1 = fully emissive, skips lighting)
    ds: true,                                      // optional double-sided (currently unused by models)
    st: 'hazard',                                  // optional special hazard-stripe rendering
    a: 0.8,                                        // optional opacity
  }]
}
```

- `MeshBuilder.add(mesh, T, colorOverride, faceOpts)` transforms child vertices by `T`, merges them into one mesh and remaps face indices; `buildMerged(fn)` builds composite models.
- `orientFaces(verts, faces, center)` flips winding whenever the face normal points toward the convex body's centre, keeping back-face culling correct.
- Primitive builders: `primBox` (6 faces, per-face colours), `primFrustum` (n-sided truncated prism; a top radius of 0.0001 yields a cone; no bottom face by default), `primPyramid` (n-sided pyramid; no bottom face by default), `primOcta` (gem-like octahedron), `primIcosa` (icosahedron with three-axis scale and alternating `altColor`), `prismXZ` (XZ polygon extruded along Y, used for the hull and wing membranes).
- Smooth lofting primitives (added for realism):
  - `primLoft(rings, segs, color, opts)`: a surface of revolution from elliptical rings stacked along Y. A ring `{ y, rx, rz?, ox?, oz?, c? }` with `rx / rz = 0` collapses to a pole; `colorFn(band, seg, segs)` colours faces individually (countershading and stripes) and `radialFn(ring, seg, segs)` scales each vertex radially (erosion lobes on peaks); `orientFaces` fixes winding around the ring centre. Stone towers, arch cap rocks and shrub cones all use it; the continuous canyon walls use the custom ribbon mesh described in 5.5.
  - `primSpine(points, radii, segs, color, opts)`: an elliptical-section tube lofted along a 3D polyline, with `radii[i]` giving lateral / vertical radii. Each centre builds a stable cross-section frame from the tangent (upright for horizontal tangents, a fixed fallback axis for vertical ones); each face is oriented outward relative to its band midpoint (`orientFaceToward`); `colors` / `colorFn` colour per band and per face; `capStart / capEnd` add triangle-fan caps by default and can be disabled when an end is buried in the torso or a neighbouring part. Dinosaur torsos, necks, skulls and snouts, tails, limbs, claws, wing bones and the arch tube all use it.
  - `primEllipsoid(rx, ry, rz, lon, lat, color, opts)`: a latitudinal ellipsoid (two poles plus latitude rings, built on `primLoft`) for eyes, foot pads and rounded boulders.
- Omitting bottom faces and hidden end caps by default is a deliberate optimisation: cross-sections seated in a body or the ground are never visible, and only visible ends keep caps.

### 5.3 `Renderer3D` Main Flow

1. **Frame initialisation**: `beginFrame(palette)` clears the solid, glow and decal queues and resets counters.
2. **Direct layers** (`World.drawSky / drawGround / drawRoad` use `ctx` and `projectWorldPoly` directly):
   - `projectWorldPoly(ptsWorld)` transforms a world polygon to camera space → `_clipCamFlat` runs Sutherland–Hodgman clipping at the near plane `z = 0.5` → perspective division yields a flat screen point array and average depth `z`.
   - Direct layers bypass sorting for background geometry that always lies beneath entities: sky, ground, road, curbs, beacons, lane markings.
3. **`submitMesh(mesh, T)` solid submission**:
   - Vertices are transformed to world space `W[]` and camera space `C[]` using growable `Float64Array` scratch buffers, avoiding per-frame allocations.
   - Per face:
     - compute the world normal from the first three vertices and normalise;
     - back-face culling: skip when `n · (camPos - p0) ≤ 0` (double-sided faces flip the normal);
     - near-plane clipping → projection → screen bounding-box cull (20 px margin) → sub-pixel area cull (`bw × bh < 1.1`) → depth cull beyond `fogFar`;
     - **lighting** (non-hazard faces): `hemi = 0.5 + 0.5 ny`, `amb = mix(ambGround, ambSky, hemi)`, `diff = max(0, n · L) × lightInt`, `rgb = base × (amb + diff × lightColor)`; when `e = 1` use `base × 1.08`; when `0 < e < 1` blend toward the emissive base by `e`;
     - **fog**: `ft = smoothstep(fogNear, fogFar, zAvg)` blended toward `fog`; emissive faces use ×0.88 fog;
     - build a style string and a `stroke` flag (only near faces with `zAvg < 20` and both bounding-box sides > 4 px are stroked to hide anti-aliasing seams) and push into the `solid` queue.
   - Hazard faces (`st === 'hazard'`) skip lighting and are drawn during the flush with a screen-space clip and diagonal stripes across the screen bounding box, alpha attenuated by fog.
4. **Glow and line queues**:
   - `addGlow(worldPos, radius, color, alpha)`: transforms to camera space, computes screen radius `radius × f / zc` (world radius → pixels), culls outside the viewport; stored as `k = 0`.
   - `addLine3D(a, b, color, widthWorld, alpha)`: clips the segment against the near plane, projects both ends and converts width to pixels using average depth; stored as `k = 1`.
   - `addPolyline3D(points, color, widthWorld, alpha, close)`: skips the whole polyline if any point is behind the near plane; stored as `k = 2` (used for shockwave rings, gyroscope rings, etc.).
5. **Decals**: `queueShadow(x, z, rx, rz, alpha, y)` queues a shadow; `flushDecals()` runs before the solid pass, projecting a 10-gon ground ellipse and filling it with low-alpha dark colour faded by fog.
6. **`flush()` batched drawing**:
   - `solid` is sorted by `z` descending. Each face sets `fillStyle = fill`, optional `globalAlpha`, then `beginPath / moveTo / lineTo / closePath / fill`; faces with `stroke` get an extra 0.8 px stroke in the same colour. Hazard faces run `clip` + the stripe loop.
   - `glows` are sorted by `z` descending, under `globalCompositeOperation = 'lighter'`:
     - `k = 0`: fetch the 64×64 radial-gradient sprite from `_getGlowSprite(color)` (colours quantised to 16 levels and cached; cache cleared beyond 220 entries), set `globalAlpha = alpha`, then `drawImage`; radius capped at 760 px;
     - `k = 1 / 2`: stroke with `rgba(color, alpha)` using round caps and joins.
   - Restore compositing mode and opacity.
7. **Debug counters**: `stats.faces` counts faces entering the queue after clipping and culling; `stats.drawn` counts filled faces.

### 5.4 Direct Layer Details

**Sky (`World.drawSky`)**:

- Projects the point 4000 units ahead along the camera's horizontal forward direction to obtain the current horizon screen height `horizonY` (affected by pitch, clamped to 10%–72% of screen height).
- Draws the sky vertical gradient (zenith → mid blend → horizon → glow), the below-horizon base, a horizon light band (`bandColor`, `bandStrength`), then stars (190, with 12% bright stars carrying cross flares and three colour temperatures, each with its own twinkle phase).
- Sun and moon share one sky track `pal.sunDir`: daytime draws a radial halo + warm disc; night-time draws a blue-violet halo + two tilted elliptical rings + a moon face with 5 craters. `moonOpacity` is both the moon's opacity and the sun's `1 - moonOpacity`, so the two bodies swap continuously at the same position.
- Five cloud groups (5 sky directions × 5 radial-gradient puffs each) interpolate colour and opacity with the theme and drift slowly sideways.
- Distant mesa silhouettes use two precomputed ridge sets (`ridgeFar` 12 bumps, `ridgeNear` 14 bumps, span 1500, flat-top profiles built from up-slope/plateau/down-slope `smoothstep`s, with more varied heights and widths than the first version) sampled every 5 px for smooth outlines, with parallax from camera yaw and lateral position, finished with a horizon haze band.

**Ground (`drawGround`)**: each of the 8 chunks is split into two 22-unit ground polygons. Per side, from the road outwards, these are a gravel shoulder (x 13.8–16.4, `y = -0.1`), an outer shoulder slope (16.4 → 19.6, `y` dropping from -0.1 to -0.42) and the canyon floor (19.6 → 130), each with hash-driven tonal variation; on top sit two dune highlight / dry-wash decals per side and 5 shoulder pebbles (height follows the shoulder or slope by x). `_fillPoly` blends toward fog with `smoothstep(fogNear, fogFar, z)`.

**Road (`drawRoad`)**:

- The 22 tiles are processed in descending `z`; each carries a stable `id`, spans `±12.9` across and 16 deep, and is split into two 8-unit sub-quads with subtle tone and warm/cool shifts driven by `hash2(gid, …)`.
- Details use two LOD levels: the base layer draws while `fogApprox < 0.92` (lane dashes with chipped gaps, edge lines, drifted sand strips and sand tongues along the curbs, jointed curb slabs and the thin reflector strip); near-only details are gated by `near = 1 - smoothstep(64, 132, depth)` (up to 2 old/new asphalt patches, wheel-track wear and lane-centre dust for 3 lanes, three-segment crack polylines, curb joints and sand tongues) and are dropped far away to cut fill calls.
- Lane dashes sit at `x = ±3.7` (two 3.8-long dashes per 8-unit span, worn opacity 0.60–0.78 by hash, emissive fog 0.82) with asphalt-coloured chips on some dashes; edge lines sit at `x = ±12.02`; drifted sand strips (≈ 0.75 wide) and random sand tongues overlay the markings.
- Concrete barrier curbs are 0.42 high: an inner face + three top slabs per 8 units with hash tones and joints + a thin top reflector strip (`edgeGlow`, `mul = 0.82 + 0.2 × themeMix`, alpha `0.26 + 0.42 × themeMix`, emissive fog 0.82).
- Slim delineator posts (`_drawPost`) are drawn only on alternating tiles and when `fogApprox < 0.78`, standing on the gravel shoulder at `x = ±14.25`: a concrete plinth, slender shaft, collar band, cap and a forward-facing reflector panel (`e = 1`), with a faint halo only at night (`themeMix`). The old chunky lamp posts, constant glow balls, striped curbs and neon edge strips are gone.

### 5.5 World Loop and Recycling

| Object | Initial `z` | Recycle threshold | Step | Notes |
| --- | --- | --- | --- | --- |
| Road tiles (`tiles`) | `-24 + i × 16`, `i = 0..21` | `z < -32` | `+352` | Even-indexed tiles carry beacon posts; 22 is even, so parity is preserved after recycling |
| Canyon chunks (`chunks`) | `-22 + i × 44`, `i = 0..7` | `z < -45` | `+352` | Each chunk is generated once at startup with `mulberry32(9109 + idx × 7717)` and keeps its `idx` when recycled, giving a 352-unit pattern period; each builds both a near and a far mesh (`mesh` / `meshFar`) |
| Dust (`dust`, 64 particles) | `x ∈ [-23, 23]`, `y ∈ [0.5, 12.5]`, `z ∈ [-8, 88]` | `z < -9.5` | `+100..106` | Drifts back at 0.22× world speed and falls slowly; drawn with `sin` drift and twinkle |
| Speed lines (40) | sides `x ∈ ±[5.5, 20.5]` | `z < -9` | `+84..92` | Opacity grows as a 1.5-power curve once `speedRatio > 0.16`, capped at 0.5 |

**Canyon chunk content** (randomised per side; every vertex lies outside the road edge `|x| = 13.8`):

- One seamless terraced canyon wall per side (`addCanyonWall(b, side, idx, cols)`; 18 columns near, 8 far, spacing about 2.6 / 6.3 units):
  - Each column is generated from periodic functions of global distance `g = idx × 44 + z` (period 352, matching the chunk loop; adjacent chunks on the same side use the same `g` at their joint, so vertices coincide exactly and the canyon has no seams): wall height `H = 28.4 + 4.8 w4 + 2.8 w8 + 1.6 w12 + 2.0 w2 + 1.0 w16 + 0.45 w24 + high-wall bumps` (`w_k` are sines of the matching period, with fixed phases per side), rolling between 15 and 41 along the road and lifted by about 8–16 across two `wrapBump` high-wall sections per side (roughly 45–55 in total); cliff-foot position `Fx = 23.5 + 1.5 w4 + 0.7 w8 + 0.3 w12 + 0.2 w24 + 0.12 w16`, talus width `Wt = 4.3 + 0.8 w4 + 0.4 w8 + 0.14 w24`, innermost vertex `Fx − Wt ≥ 15.2`;
  - 12 profile points form 11 colour bands: talus apron (`Fx − Wt, -1.0` → cliff foot `Fx, yT` with `yT = 0.19H + 0.5`) → three steep cliff tiers (each split into 57% and 43% bands that step outwards by only `b1 / b2 / b3 ≈ 0.65–1.2`, giving near-80° walls) → a horizontal rock ledge between tiers (0.3 units thick, stepping in by `l1 / l2 ≈ 0.4–1.1`, `cliffPale`) → cap rock (0.5 high) and a 3.4-unit flat rim plateau (`cliffFar`);
  - Strata colours: `talus` → lower cliff (right side `cliffNear / cliffDark`, left side `cliffMid / cliffNear`) → ledge `cliffPale` → middle cliff (right `cliffMid / cliffNear`, left `cliffMid / cliffDark`) → ledge → upper cliff (right `cliffMid / cliffPale`, left `cliffNear / cliffPale`) → cap / rim `cliffFar`; left and right walls carry different strata, each running horizontally and continuously along the wall;
  - Vertices go straight into a custom ribbon mesh (12 points per column, 11 quads between adjacent columns); every quad calls `orientFaceToward` with an interior reference point (outermost quad point pushed 2.4 further outwards and 0.9 down) so all faces look toward the road;
- With a 36% chance a sky-piercing stone tower is added behind the wall (`addMountain`, `style = 'spire'`): `x = ±(43 + rng × 9)`, R 5.6–8.0, height 54–81, 10 segments near / 6 far, with an overhanging cap rock, its summit able to pass clouds and far ridges;
- 1 main boulder + 2 small stones (`addBoulder`: `primEllipsoid` 7×4 / 5×3 with radial perturbation; main boulder at `x = ±[17.0, 20.2]`);
- 2 shrubs (`addShrub`: 2 four-segment, two-band branch cones each, at `x = ±[14.9, 16.9]`, near mesh only);
- 72% chance of a crystal cluster (`x = ±[15.0, 15.9]`, two emissive octahedral shards, `e = 1`, one glow anchor; only one shard in the far mesh);
- 2 dune / wash decals and 5 shoulder pebbles (position and colour data only, consumed by `drawGround`);
- When `idx % 4 === 2` (chunks 2 and 6) a natural rock arch spans the canyon (`addRockArch`): 20 centre points along the ellipse `(rx = 18.5, ry = 13.0, baseY = -1.1)` (12 in the far mesh) are lofted with `primSpine` into a 10-segment elliptical tube (6 far), depth radius 2.65–3.4 and in-plane half-thickness 1.55–2.7 (thicker at the feet), coloured along the arch in strata bands; 5 lofted cap rocks (3 far) sit on the crown and shoulders. The feet land at |x| ≈ 15.8, outside the road edge, and the span keeps clearance above the road.
- **LOD submission**: `submitScenery` skips chunks with `ch.z - 20 > camZ + fogFar × 0.82`; otherwise it submits `meshFar` when `ch.z - camZ > 70` and `mesh` near the camera. One chunk is 570–1005 faces near (798 on average) and 192–407 far (317 on average).

### 5.6 Model Inventory

| Model | Faces (visible end caps kept) | Root height / size | Moving parts and animation | Glow points |
| --- | --- | --- | --- | --- |
| Player skiff `player` | 201 | hovers at `y ≈ 1.22`; nose `+Z` 2.75, tail -1.75 | whole-body bank / yaw / pitch driven by pose; flames and muzzles are extra glows submitted in `_submitEntities` | twin thruster flames and muzzle flashes (submitted per frame) |
| Raptor `raptor` | 547 (277 body + 8 parts, 270) | `rootY = 1.03`; head at `-Z` (snout tip z ≈ -2.2), tail reaches `+Z` ≈ 2.9; torso, neck, skull and snout, tail and limbs are continuous `primSpine` lofts | jaw (`sin(1.5t)`, 0.035–0.065 rad), tail (`sin(2.4t) × 0.05`), hip / knee / ankle three-joint legs (stride 5.8, hip ±0.44, foot-plant 0.28); root bob `0.018 sin(11.6t)`, roll `0.01 sin(2.9t)`, lean `-0.03 + 0.006 sin(11.6t)` | amber eye glows (radius 0.2, `a = 0.12 × (0.72 + 0.78 × mix)`) |
| Pterosaur `ptera` | 355 (239 body + 4 wing panels, 116) | `rootY = 2.55`; wingspan ≈ 4.6; curved trailing edges fitted by polylines, wing bones as rounded `primSpine` tubes | inner-wing dihedral `0.22 + 0.045 sin(1.7t)`, outer relative `-0.05 + 0.06 sin(1.7t - 0.65)` (slow flex only), banking `-faceYaw × 0.7` while weaving; root bob `0.07 sin(1.5t)`, roll `0.018 sin(1.1t)`, pitch `0.018 sin(1.3t)` | amber eye glows (radius 0.22, `a = 0.12`) |
| T-Rex `rex` | 624 (318 body + 8 parts, 306) | `rootY = 0.67`; head at `-Z` (snout tip z ≈ -2.6), tail tip `z ≈ +3.8`, head top `y ≈ 2.3` | slow jaw opening (0.045–0.09 rad), tail (`sin(1.5t) × 0.035`), hip / knee / ankle three-joint legs (stride 3.2, hip ±0.34, foot lift 0.22); root bob `0.02 sin(6.4t)`, roll `0.01 sin(1.6t)`, pitch `-0.015 + 0.007 sin(6.4t)` | amber eye glows (radius 0.25, `a = 0.12`) |
| Star Core `energyCore` | 20 (icosahedron) | floats at `y = 1.95 + 0.2 sin(2.6t)` | core spin (Y 2.4 / X 0.9); 4 octahedral satellites orbit at radius 1.4 (`1.8t`) | layered gold + cyan glows, two tilted gyroscope rings (28-segment circles), an 8-edge rotating octahedron wireframe, a two-layer light beam and a top glow |
| Rock barricade `rock` | 106 | blocks ≈ 4.0 wide, ≈ 4.9 high | static; beacon pulse | 2 warning-light glows + hazard-striped bumper facing the camera (`hazard` face) |
| Steel pylon `pylon` | 108 | blocks ≈ 4.0 wide, ≈ 3.8 high | static; beacon pulse | 3 warning-light glows + hazard stripes wrapped on post collars and cross beam |
| Debris `getDebrisMesh` | 8 (octahedron) | cached per colour (one mesh per colour) | parabolic flight, ground bounce, spin and scale driven by `Effects` | — |

> All dinosaurs of a species share one set of rigid meshes; instances only store lightweight state (position, speed, phase, scale). Each frame `submitMonster` computes `rootT = makeT(x, rootY + bob, z, pitch, faceYaw, roll, scale)` and submits every part with `mulT(rootT, part.T(t))`: 8 moving parts for Raptor and T-Rex (jaw, tail, and hip / knee / ankle for both legs) and 4 wing panels for Pterosaur (inner + outer per side). Torsos, necks, skulls and snouts, tails and limbs are continuous `primSpine` lofts; `countershade(side, back, belly, …)` builds countershading and saddle stripes from cross-section direction and selected bands. Lofted tubes keep end caps only where visible, and small parts (claws, quills, scutes, toes) use 4–6 segment sections. On spawn a dinosaur grows smoothly from 0.9× to 1.0× over 0.55 s (`smoothstep`) and raises only 6 low-saturation dust particles; Star Cores still pop with `easeOutBack`.

### 5.7 Effects System (`src/50-effects.js`)

| Pool | Capacity | Data structure and behaviour | Render path |
| --- | --- | --- | --- |
| Particles `particles` | 560 | ring-buffer overwrite; velocity, gravity (default 6), exponential drag (default 1.5), bounce floor `y = 0.08`, world-follow factor `follow`, size shrink and alpha curve | converted to `addGlow` in `submit`, drawn in the depth-sorted additive pass |
| Shockwave rings `rings` | 18 | start/end radius, life, delay, colour, width, flat (ground) or camera-facing (built from the camera's `right/up`) | `circlePoints` builds a 28-segment world polyline → `addPolyline3D` |
| Debris `debrisPool` | 40 | position, velocity, random angular velocity, gravity 22, bounce at `y = 0.24` with decay, scale fade over the last 0.35 s | octahedron mesh looked up by colour and submitted to the solid pass with a full `makeT` |

Preset combos: `monsterHit` (18 + 6 pink/orange/purple/white sparks + shockwave ring + 3 green-toned dinosaur debris chunks), `energyHit` (24 + 12 gold/cyan/white particles + three delayed rings), `obstacleHit` (24 orange/brown sparks + 2 rings + 10 rock chunks + 3 gold chunks), `spawnPortal` (a dinosaur entrance raises only 6 low-saturation dust puffs at alpha 0.32 with no ring; Star Cores keep 10 gold / cyan sparkles and a gold ring), `playerExplosion` (44 five-colour sparks + 3 rings + 12 hull chunks + 6 orange trim chunks), `bulletImpact` (7 sparks).

Continuous emitters: engine exhaust emits one particle per nozzle every 0.07 s (`follow = 1`, backward speed 8–20); bullet trails emit one particle with 22% probability per bullet per frame; Star Cores emit one gold or cyan sparkle every 0.085 s.

### 5.8 Performance Budget

| Scene | Faces entering the solid pass | Measured on headless Edge (1440×900, software raster) |
| --- | --- | --- |
| Main menu / cruising (no or few entities) | scenery ≈ 1,100–1,500 | ≈ 43–55 FPS, `drawMs ≈ 10–13 ms` |
| Regular gameplay (4–8 dinosaurs + obstacles + core) | ≈ 1,600–2,500 | ≈ 32–45 FPS |
| Peak wave (Hard, 16 dinosaurs on screen, score 2200+) | ≈ 2,500 on average, ≈ 3,700 peak | `drawMs ≈ 19–23 ms`, ≈ 28–30 FPS (headless, no GPU; faster with GPU-accelerated Canvas) |

Main optimisations:

- **Canyon LOD**: every chunk builds a detailed near mesh and a lightweight far mesh (near 570–1005 faces, 798 on average; far 192–407, 317 on average). Chunks whose centre is more than 70 units from the camera switch to the far mesh, and chunks beyond 82% of the fog distance are skipped. The far mesh keeps the whole wall (8 coarse columns), towers and the main boulder; only small stones and shrubs are near-only;
- **Model face budget**: lofted tubes cap only visible ends and small parts use 4–6 segment sections; dinosaurs are 355–624 faces each; each canyon wall carries 11 colour bands (18 columns near, 8 far); stone towers carry 12–15 colour bands (10 segments near, 6 far); props stay rounded but lean (7×4 ellipsoid for the main boulder, 5×3 stones, 4-segment shrub cones);
- **Road distance LOD**: patches, wheel wear, cracks, paint chips, sand tongues and curb joints draw only when `near > 0.04` (inside roughly 64–132 units); far tiles keep asphalt tone, lane markings, curbs and reflectors;
- directional glows use cached, colour-quantised sprites (no per-frame `createRadialGradient`);
- `submitMesh` uses growable `Float64Array` scratch buffers and `Math.sqrt` instead of `Math.hypot`;
- deep-fog, off-screen and sub-pixel faces are culled; near faces are stroked with their own fill colour to hide anti-aliasing seams;
- hidden bottom faces are omitted at build time; each dinosaur is a merged body plus 4–8 dynamic part meshes;
- high-DPI render scale caps at 1.5 (1.25 when wider than 1600 px); DOM HUD only writes changed fields (see the `last` cache in 7.3).

---

## 6. Audio System (`src/10-audio.js`)

### 6.1 Audio Graph

```
                              ┌─ musicBus (0.50) ─┬─────────────────────────────┐
  synth voices / sends ───────┤                   ├─▶ reverbIn ─ Convolver ─ revOut(0.55)
                              │                   └─▶ delayIn ─ Delay ─ fb(0.30) ─▶ lowpass(2300) ─ dOut(0.42) ─▶ master
                              ├─ sfxBus (0.95) ────────────────────────────────┤        └─ dToRev(0.12) ─▶ reverbIn
                              ├─ ambBus (0.62) ────────────────────────────────┤
                              └─ engine (dual oscillators + jet noise, 0→~0.115)┘
                                                                               ▼
                                  master(0.84, mute = 0) ─▶ DynamicsCompressor ─▶ Analyser(512) ─▶ destination
```

- Compressor: threshold -14 dB, knee 18 dB, ratio 4.5, attack 4 ms, release 200 ms.
- Reverb: 2.4 s stereo impulse response (white noise × `(1-t)^2.6` decay), `revOut = 0.55`.
- Delay: time = 3 sixteenth notes (≈ 0.402 s at 112 BPM), feedback 0.30, low-pass 2300 Hz, output 0.42, with 0.12 sent to reverb.
- Noise source: a 2 s white-noise buffer; three pre-generated WaveShaper curves (`curveSoft` 22, `curveMid` 40, `curveHard` 70) drive different effects.
- An `AnalyserNode` sits after the compressor; `getLevel()` computes RMS over 512 time-domain samples for health checks and tests.

### 6.2 Unlock and State Control

- `unlock()` is called from any window `pointerdown` / `keydown` or button click handler: the first call creates the `AudioContext` (with `webkitAudioContext` fallback) and `resume()`s it, starts ambience and music; later calls only resume when `suspended`. Initialisation failures are caught and degrade silently (`ready()` returns false).
- `setPlaying(bool)`: `musicBus` target is 0.12 while paused or 0.50 normally.
- `setPaused(bool)`: ducks music to 0.12 and immediately lowers engine and jet noise while paused; on resume restores the level for the current `playing` state.
- `setMuted(bool)`: master gain ramps to 0 or 0.84 without stopping any voices.
- `setMood('day' | 'night')`: only stores the target mood; the scheduler latches it as `barMood` at step 0 of each bar, so the arrangement switches on the next bar boundary.
- `_logSfx(name)` records the last 64 sound-effect names into `sfxLog`, letting tests confirm that dinosaur hits, Star Cores and obstacles take different synthesis paths.

### 6.3 Adaptive Soundtrack Scheduling

| Item | Day `day` | Night `night` |
| --- | --- | --- |
| 4-bar chord progression | Dm (`D2` root) – B♭ – F – C | Dm – B♭ – Gm – A |
| Chord notes per bar (MIDI) | `[62,65,69,74]`, `[58,62,65,70]`, `[57,60,65,69]`, `[60,64,67,72]` | `[62,65,69,74]`, `[58,62,65,70]`, `[55,58,62,67]`, `[57,61,64,69]` |
| Bass pattern (16-step offsets) | `0 · 0 12 · 0 7 12 · 0 0 12 0 7 12 7` (syncopated, octave jumps) | `0 · · 0 · 0 12 · 0 · 7 · 0 12 · 7` (sparser) |
| Arp pattern | continuous 16ths, some notes +12 | 8ths with rests, `[3,1]` and `[2,1]` octave accents |
| Pad / arp low-pass | 1250 Hz / 2500 Hz | 640 Hz / 1750 Hz |
| Lead | 4 shorter triangle notes per bar | 2 long notes per bar |
| Drum differences | kick adds step 14 on the 2nd and 4th bars and step 10 on the 3rd bar; 16th hats + open hat on step 14; quiet ghost snare at the end of the 2nd and 4th bars | kick adds step 14 on the 4th bar; open hats only on steps 2/6/10/14; no 16th closed hats |

- Tempo 112 BPM, `stepDur = 60 / 112 / 4 ≈ 0.1339 s`, a 64-step (4-bar) loop.
- The scheduler (`setInterval(25ms)`) calls `tick()`: while `nextStepTime < currentTime + 0.16` it schedules more steps (at most 8 per tick). After a suspended tab resumes, if `nextStepTime` is more than 0.5 s behind, it resets to current time + 0.1 to avoid a burst.
- Voices: `_musicKick` (sine 155→46→38 Hz + high-pass click noise), `_musicSnare` (band-passed noise + triangle body, light reverb send), `_musicHat` (high-pass noise, open hat 0.2 s), `_musicBass` (saw + sub-octave square through a resonant low-pass envelope), `_musicPad` (3–4 notes per chord × detuned oscillator pairs through a low-pass, with per-beat sidechain-style dips), `_musicPluck` (triangle + slightly detuned saw through a low-pass envelope, sends 0.26/0.16 to delay/reverb), `_musicLead` (triangle + octave sine, sends to delay and reverb).

### 6.4 Ambience and Engine

- **Wind**: 2 s looping noise → band-pass 430 Hz (Q 0.65) → gain 0.055; an 0.11 Hz LFO modulates centre frequency by ±150 Hz and an 0.17 Hz LFO modulates gain by ±0.018.
- **Dust rumble**: the same noise source at 0.5× rate → low-pass 160 Hz → gain 0.06.
- **Engine**: saw 58 Hz (×0.5) + square 87 Hz (+9 cents, ×0.2) → low-pass (Q 2.2) → engine bus, plus band-passed jet noise. `setEngine(level, active)` updates smoothly every frame with `setTargetAtTime`: frequency `52 + 66 × level`, filter `280 + 560 × level`, gain `0.045 + 0.07 × level` (0.0001 when inactive or paused), jet filter `760 + 1000 × level`, jet gain `0.012 + 0.035 × level`. `level` is `speedRatio` during gameplay and 0.25 in the menu.

### 6.5 Sound-Effect Recipes

| Method | `sfxLog` name | Synthesis steps (all times relative to `AudioContext.currentTime`) |
| --- | --- | --- |
| `playClick` | `click` | sine 920→640 Hz, 55 ms, gain 0.055 |
| `playSelect` | `select` | triangle 520→700 Hz, 80 ms, gain 0.06 |
| `playFire` | `fire` | saw `780→170 Hz × rand(0.93..1.07)` 115 ms 0.15 + square `1450→320 Hz` 70 ms 0.055 through band-pass 1350 Hz (Q 0.6); high-pass noise transient 45 ms |
| `playHitMonster` | `hitMonster` | ① sine 175→44 Hz 0.24 s 0.62; ② band-pass noise 2700→320 Hz (Q 1.15) soft distortion 0.27 s 0.50; ③ low-pass noise 1100→150 Hz 0.20 s 0.40; ④ high-pass noise 3200→5600 Hz 0.09 s 0.17; ⑤ saw 980→190 Hz 0.20 s with LFO 42→18 Hz modulating ±70→18 Hz, band-pass 1500→520 Hz, reverb send 0.10 |
| `playHitEnergy` | `hitEnergy` | six notes `[1046.5, 1318.5, 1568, 2093, 2637, 3136] Hz`, 42 ms apart; per note: fundamental sine (0.55 s+, gain decaying from 0.2), octave triangle 0.22 s, fifth sine 0.4 s; low sine 130.8→261.6 Hz 0.42 s + triangle 392→523.25 Hz 0.6 s; rising band-pass noise 1500→7800 Hz 0.55 s and high-pass 6000→9000 Hz 0.3 s; bell bus sends 0.24 to delay and 0.30 to reverb |
| `playHitObstacle` | `hitObstacle` | ① sine 112→30 Hz 0.55 s 0.85 + triangle 74→38 Hz 0.36 s 0.34; ② hard-distorted low-pass noise 1700→110 Hz 0.52 s 0.60; ③ band-pass 950→220 Hz 0.3 s 0.36; ④ low-pass aftershock 260→65 Hz 0.5 s 0.20; ⑤ five inharmonic metal partials `[307, 463, 731, 1129, 1711] Hz` (alternating square/triangle, each ±4% random detune, falling 7%) through 3400 Hz low-pass and reverb 0.16; ⑥ six randomly panned (±0.4) debris ticks, band-pass 900–2600 Hz, decaying as 0.82^i |
| `playGameOver` | `gameOver` | hard-distorted low-pass noise 2600→65 Hz 1.25 s 0.72 + sine 150→26 Hz 1.15 s 0.90 + band-pass 1700→300 Hz 0.4 s 0.34; bus reverb 0.25: saw 466→52 Hz 1.2 s, triangle 311→40 Hz 1.25 s, sine 196→98 Hz 0.6 s after 1.0 s |
| `playStart` | `start` | band-pass noise 240→2600 Hz 0.65 s (attack 0.28 s) + sine 73.4→146.8 Hz 0.55 s; bus sends delay 0.22 and reverb 0.25: four triangle notes MIDI `62, 69, 74, 81`, 65 ms apart |
| `playNearMiss` | `nearMiss` | band-pass noise 480→1900 Hz (Q 1.4, attack 0.09 s) 0.26 s gain 0.10 |

> `_tone(opts)` and `_noise(opts)` are the two low-level builders shared by all sound effects and music voices; they handle attack, exponential decay, frequency sweeps, filtering, distortion, panning and bus routing.

---

## 7. Presentation Layer (`src/70-ui.js`, `index.html`, `src/styles.css`)

### 7.1 DOM Structure

| Region | Elements | Purpose |
| --- | --- | --- |
| Canvas and full-screen overlays | `#scene`, `.vignette`, `#speedVignette`, `#damageFlash`, `#goldFlash` | 3D frame, vignette, speed rim glow, red hit flash, gold core flash |
| Dynamic feedback | `#floatLayer`, `#reticle` + `#reticleLabel`, `#alert`, `#toast` | Floating score texts, reticle and lock label, obstacle warning banner, short toast |
| Top HUD | `.hud-top` (brand + `#scoreValue` + `#scoreDelta`) | Brand and oversized score at top-left; hidden in menu and game-over |
| Top-right actions | `.top-actions` (`#themeDay`, `#themeNight`, `#soundBtn`, `#pauseBtn`, `#boardBtn` and `a.github-link`) | Day/night segmented switch, sound toggle, pause, the local leaderboard button and the GitHub source icon; the Leaderboard button carries a trophy icon and label and is only shown in the menu and on the game-over screen (hidden while playing / paused / dying); `z-index: 30` above all overlays so they work in menu / pause / game over; pause only visible in playing and paused. The GitHub icon follows the `tank-war` top-bar external-link pattern: inline Octocat SVG + `target="_blank"` + `rel="noopener noreferrer"`, with `href` and `title` pointing to `https://github.com/flyfox-game/shooting.git`; hover brightens it onto a deeper glass panel; hit area is 38 px (34 px on mobile, 30 px in compact landscape) |
| Bottom HUD | `.hud-speed` (`#speedValue`, `#speedFill`, `#speedBar`, `#speedState`), `.hud-threat` (9 segments under `#threatSegs`, `#threatLevel`, `#threatMul`, `#killCount`, `#coreCount`, `#threatNext`), `#hudHints` | Speed and Dynamic Threat panels, key hint bar |
| Main menu | `#screenMenu` (`.menu`: logo lock-up, lead copy, three `.diff-card` buttons, `#startBtn`, `#menuBest`, `#menuStats`, control strip and rule summary; `#menuBoard`) | Poster-like left column; the right side is left to the live 3D canyon, with a floating `#menuBoard` TOP 5 card (292 px wide: rank, score, difficulty, kills, distance, date and a “View Full Leaderboard” button) in the upper right on wide screens (> 1180 px and height > 600 px); it fades out outside the menu state |
| Pause | `#screenPause` (`#pauseScore`, `#resumeBtn`, `#restartFromPauseBtn`, `#menuFromPauseBtn`) | `role="dialog" aria-modal="true"`; focuses Resume when opened |
| Game over | `#screenOver` (`#overCause`, `#finalScore`, `#recordTag`, `#statKills/Cores/Hits/Dist/Time/Diff`, `#overBest`, `#overPrevBest`, `#overRank`, `#againBtn`, `#shareBtn`, `#overBoardBtn`, `#overMenuBtn`) | Results panel; `#overRank` shows “本地排行榜第 N 名” or a note that the run missed the top 10; `#shareBtn` (`.btn-share`, share-node SVG + “分享战绩”) opens the share dialog; focuses Play Again when opened |
| Leaderboard dialog | `#screenBoard` (`.dialog--board`: `#boardCloseBtn`, `#boardCloseBtn2`, `#boardList`, `#boardEmpty`, `.board-foot`) | Centered `role="dialog" aria-modal="true"` overlay with `z-index: 40` above the top bar; lists the top 10 by score (rank, score, difficulty badge, kills / cores / distance / survival time, date) with gold / silver / bronze left borders for the top three; when opened from the game-over screen the current run row gets `.is-current` and a “本局” tag; `#app[data-board="open"]` marks the open state; closes on backdrop click, `Esc`, `L` or `Enter` |
| Share dialog | `#screenShare` (`.dialog--share`: `#shareCloseBtn`, `#shareCanvas`, `#shareText`, `#shareSaveBtn`, `#shareCopyBtn`, `#shareNativeBtn`) | Centered `role="dialog" aria-modal="true"` overlay with `z-index: 45` above the top bar; left column is the 1080×1440 poster preview canvas, right column holds the share text and export buttons; `#shareNativeBtn` is shown only when `navigator.share` exists; `#app[data-share="open"]` marks the open state; can only be opened on the game-over screen and closes on backdrop click, `Esc` or the close button, returning focus |
| Touch | `#touchControls` (four directional `.tbtn` + `.tbtn-fire`) | Shown only while playing and when `(hover: none)` / `(pointer: coarse)` / width ≤ 820 px |

`#app[data-state]` drives HUD, reticle and overlay visibility through CSS attribute selectors; `<html data-theme>` drives the whole CSS variable set. An inline script in `<head>` reads `theme` from `rift-runner-prefs-v1` before styles load to avoid a first-paint theme flash.

### 7.2 Keyboard Dispatch Table

Every keydown first calls `audio.unlock()` on `window`; `Ctrl/Meta/Alt` combinations are ignored. `N` (day/night) and `M` (mute) work in every state (holding `M` triggers only once). `L` (leaderboard) works in the menu and on the game-over screen; while the leaderboard dialog is open, `Esc` / `L` / `Enter` / `Space` close it and all other keys are swallowed. While the share dialog is open (or being generated) it takes priority over the leaderboard handling: only `Esc` closes it and every other key returns immediately without preventing default button activation, so it never triggers the game-over `Enter` restart, `Escape` back-to-menu or `L` leaderboard. `toggleSound` updates the top-right button (`M` badge, slashed-speaker icon, `aria-pressed`, `title` and “音效 开 / 关”) and shows a toast; the HUD hint bar, the main-menu control strip and the pause dialog all label `M 静音` / `M 静音 / 恢复声音`. On the game-over screen the global `Enter` handler steps aside when focus is on a control (`onControl`): the browser's native activation then clicks whichever button or link is focused — "Play Again" when the default-focused button is active, "Share Result" when `#shareBtn` is focused, or the respective button action; when focus is not on a control the global handler still restarts at the current difficulty.

| State | Keys | Behaviour |
| --- | --- | --- |
| `playing` | `Arrow*` / `WASD` / `Space` | Set matching `keys` actions and prevent default scrolling for arrows and Space; holding Space auto-fires |
| `playing` | `P` / `Escape` | Pause and play a click |
| `paused` | `P` / `Escape` / `Enter` | Resume (Enter no longer requires focus not to be on a button) |
| `menu` | `ArrowLeft/Right` or `A/D` | Cycle difficulty and refresh the menu |
| `menu` | `1` / `2` / `3` | Pick Easy / Medium / Hard directly |
| `menu` | `Enter` | Start the game (even when focus rests on a difficulty or theme button; `Space` starts only when focus is not on a button) |
| `menu` / `gameover` | `L` | Open the local leaderboard dialog (plays a click) |
| Leaderboard dialog open | `Esc` / `L` / `Enter` / `Space` | Close the dialog and return focus to the element focused before opening; all other keys are ignored |
| Share dialog open | `Esc` | Close the dialog and return focus to the “分享战绩” button; all other keys are ignored (buttons inside respond to `Enter` / `Space` via default activation) |
| `gameover` | `Enter` (focus not on a control) | Restart at the current difficulty |
| `gameover` | `Enter` (focus on a button / link) | Not intercepted: native click activation runs Play Again / Share Result / View Leaderboard / Back to Hangar |
| `gameover` | `Escape` | Return to the main menu |

`keyup` always clears the action mapped by `KEY_ACTIONS`. Clicking any button in the menu (difficulty, theme, sound, start) triggers `audio.unlock()`; `Esc` has no binding in the menu.

### 7.3 Per-Frame HUD Sync and Caching

`UI.updateFrame(game, renderer)` performs the core sync only in `playing`, using the `this.last` cache to skip redundant DOM writes:

- **Reticle**: projects the world point `(player.x, 1.28, 20)` and applies `transform: translate3d`. Lock test: dinosaurs with `4 < z < 88` and `|m.x - p.x| < radius + 0.22`; Star Cores with `4 < z < 88` and `|e.x - p.x| < 1.42`; the smaller `z` wins. On category change it toggles `is-lock` / `is-energy`, and the label switches between “瞄准线 / 锁定 · 恐龙 / 锁定 · 星核”.
- **Obstacle alert**: any obstacle with `2 < z < 64` and `|o.x - p.x| < halfWidth + 1.35` lights “障碍逼近 · 左右闪避”; otherwise it turns off. DOM text is written only when it changes.
- **Speed panel**: `kmh = round(speed × 7.2)` updates on change; bar width uses `speedRatio × 100` with one decimal; state text thresholds `sr ≥ 0.78 → 极速`, `≥ 0.48 → 加速`, `≤ 0.14 → 缓行`, otherwise `巡航`; speed vignette `opacity = clamp((sr - 0.5) / 0.5, 0, 1) × 0.72`, written only when it changes by ≥ 0.01.
- **Dynamic Threat**: calls `getSpawnParams(difficulty, score)` every frame; only when tier changes or progress percentage changes by ≥ 2 does it redraw the 9 segments (`i < tier` full, `i === tier` current via CSS variable `--p`, all full at tier 8) and update `T#`, the strength multiplier `×speedMul` and “再得 N 分进入 T#”.
- **Score feedback** (event-driven, outside the per-frame loop): `onScoreChange` updates the score, adds an `is-pop` or `is-down` animation, shows a delta badge and a `float-text`; `floatText` uses `renderer.project` to map the 3D position to the screen, clamps it inside the viewport, keeps at most 22 nodes and removes them on `animationend`.
- **Full-screen flashes**: `flashDamage` / `flashGold` restart the CSS animation by removing the class, forcing reflow and re-adding it, with 700 / 760 ms cleanup timers.

### 7.4 Themes, Fonts and Responsive Rules

**CSS variables and themes**:

- Default and `html[data-theme="day"]` define day tokens: `--accent #ff6b2c`, `--paper #fff3e0`, `--panel rgba(25,15,10,.62)`, `--scrim-*`, `--card-active-bg`, `--sun-top`, `--speed-from/to` and roughly 40 tokens in total.
- `html[data-theme="night"]` overrides them with ion cyan `#3ee6ff`, cold white `#ecf7ff`, deep-indigo panels and glow colours, and switches the logo sun gradient, selected difficulty card background, speed bar gradient and button text colours.
- Fonts: `@font-face` declares `Smiley Sans` (400) and `Barlow Condensed` (500/600/700/800); body fallback stack is `PingFang SC / HarmonyOS Sans SC / Microsoft YaHei / Noto Sans SC / Hiragino Sans GB`.

**Responsive breakpoints**:

| Breakpoint | Main adjustments |
| --- | --- |
| `max-width: 1240px` | Hide the bottom-center hint bar `#hudHints` so it cannot overlap the side panels |
| `max-width: 1060px` | Menu widens to 66vw; hide `.menu-note` |
| `max-height: 760px` and width > 900px | Compact desktop menu: tighter logo spacing, hide card pips and rule summary, reduced HUD panel padding |
| `max-width: 900px` | Mobile layout: single-column full-width menu with compact two-row difficulty cards; top action buttons keep icons only; HUD panels move to `top: 96px` (152px wide) and the alert to `top: 214px`; the results panel fills the screen and scrolls |
| `max-width: 760px` | Share dialog becomes single-column: the poster preview is centred and shrinks to `min(232px, 60vw)`; `.share-panel` switches to `display: contents` so items reorder to lead → action buttons → share text → note, keeping Save / Copy / Native Share visible on the first screen of narrow phones |
| `(hover: none), (pointer: coarse), (max-width: 820px)` | Show `#touchControls` while `playing`; force-hide on fine-pointer desktop devices |
| `max-width: 950px`, `max-height: 520px`, landscape | Compact phone landscape: menu becomes a two-column grid (title left / difficulties and start right), single-row difficulty cards, secondary text hidden; in game the HUD panels shrink to top 62px, D-pad and Fire shrink, alert moves to bottom-centre |
| `max-width: 420px` / `360px` | Shrink logo and HUD panel widths further, hide some secondary stats |
| `prefers-reduced-motion: reduce` | Global animations and transitions collapse to near-instant, leaving only a brief float-text fade; JS multiplies camera shake by 0.25 |

### 7.5 Accessibility and Interaction Details

- Every icon button has `aria-label` / `title`; day/night buttons use `aria-pressed`, difficulty cards use `role="radio"` + `aria-checked`; `aria-live` is used only for the alert banner, toast and results overlay, so score changes are not announced constantly.
- Pause and game-over panels use `role="dialog" aria-modal="true"` and focus the primary button on open; `blurActive()` on close prevents focus from lingering on hidden buttons. The share dialog is also a modal dialog: it focuses “保存战绩图片” on open and returns focus to `#shareBtn` on close; while open, `setShareBackgroundInert(true)` marks every child of `#app` except `#screenShare` and `#toast` as `inert` (background cannot be focused or clicked, while the toast stays in the accessibility tree for announcements) and close restores exactly the recorded list. The poster canvas has `role="img"` with a dynamic `aria-label` describing difficulty, score, kills / cores, rank and new record.
- Global layering: `.toast` uses `z-index: 50`, above the leaderboard (40) and share dialog (45), so “copied / saved / copy manually” confirmations triggered inside the dialog are never painted under the scrim.
- `button:focus-visible` uses a 2 px theme focus outline; inside `clip-path` containers an inner shadow (`box-shadow: inset 0 0 0 2px var(--focus)`) keeps focus visible.
- Touch buttons use `touch-action: none`, `user-select: none` and `pointercancel` / `lostpointercapture` release fallbacks; `contextmenu` is prevented.
- `visibilitychange` pauses automatically when the tab is hidden; `window.blur` clears all held keys and mouse fire.

### 7.6 Local Leaderboard

- **Recording**: when `Game.updateDying` finishes the death sequence (entering `gameover`) it calls `_saveBest` and then `_saveRecord(this.deathStats)`. The latter builds a run record (`id`, `score`, `difficulty`, `kills`, `cores`, `distance`, `elapsed`, `date`), merges it with existing records, runs `sortRecords` (score descending, then distance and kills descending, then earlier `date` first) and keeps the first `MAX_RECORDS = 10`. If the run makes the cut the list is written back to `localStorage` and `{ record, rank, entered }` is stored in `game.lastRunRecord`; otherwise only `game.lastRunRecord = { rank: 0, entered: false }` is kept and the board is untouched.
- **Loading and tolerance**: `loadRecords()` runs in the `Game` constructor: non-arrays fall back to `[]`; `normalizeRecord` drops entries without a numeric score and fills defaults for missing fields (invalid difficulty falls back to `medium`, numbers are clamped to non-negative); the result is sorted and trimmed to 10 entries again on load.
- **Main-menu card**: at the end of `UI.refreshMenu()`, `renderMenuBoard()` renders the first 5 records from `game.records` into `#menuBoard`; an empty board shows “还没有战绩，完成一局后自动记录”; the “View Full Leaderboard” button uses event delegation to call `openBoard()`. Under `#app:not([data-state="menu"])` the card fades out and stops receiving pointer events; at widths ≤ 1180 px or heights ≤ 600 px it is `display: none`.
- **Full leaderboard dialog**: `openBoard()` works only in `menu` / `gameover`: it remembers the focused element, builds rows in `renderBoard()` with DOM APIs (`createElement` / `textContent`), reveals `#screenBoard` and sets `data-board="open"` on `#app`; `closeBoard()` hides the dialog and restores focus, and accepts `playSound = false` so `onGameStart` / `onMenu` / `showGameOver` can force-close it silently.
- **Game-over screen**: `showGameOver()` writes `#overRank` from `game.lastRunRecord` (“本地排行榜第 N 名” if the run made the top 10, otherwise a note that it did not); opening the dialog from the “查看排行榜” button (`#overBoardBtn`) highlights the matching row through `lastRunRecord.record.id` and adds the “本局” tag.
- **Date format**: `formatRecordDate(ts)` formats the timestamp as local time `MM-DD HH:mm`, showing `—` when missing or invalid.

### 7.7 Result Sharing

- **Payload**: `showGameOver()` stores `{ stats, newRecord }` in `ui.lastOver`; `buildSharePayload()` combines it with `game.lastRunRecord` (`entered`, `rank`, `record.date`) and `game.theme` to produce `{ stats, newRecord, entered, rank, date, theme, url: SITE_URL }`. `onGameStart` / `onMenu` clear `lastOver` and silently close the dialog with `closeShare(false)`.
- **Text builder** (`src/65-share.js`): `buildShareText(payload)` returns four lines — title (difficulty name and rounded score), stats (kills / cores / hits / distance / survival time with one decimal), achievements (`本地排行榜第 N 名` and `刷新个人新纪录` joined by ` · ` when applicable, omitted entirely otherwise) and the fixed link line (defaults to `https://shooting.lucumt.info`, overridable via `payload.url`). `formatShareDate(ts)` / `formatShareStamp(ts)` produce `YYYY.MM.DD` and `YYYYMMDD`.
- **Poster renderer**: `renderShareCard(ctx, payload, scene)` draws synchronously in a 1080×1440 coordinate space with paired `save/restore`. It fills the ink background (`#120c09` day / `#050817` night), cover-draws the `#scene` snapshot into the top 760 px (falling back to a theme gradient when the scene is empty or throws), overlays a fade into ink plus left / top scrims, then draws the striped sun mark with “逐光 / RIFT RUNNER”, the top-right slanted difficulty pill, the “任务终止 · 裂谷战绩” kicker, the final score (`italic 800` Barlow Condensed, 260 px, shrinking to 150 px when wider than 620 px), right-aligned slanted “新纪录” (gold) and “本地排行榜 第 N 名” (accent) tags, a 3×2 grid of six stats, the date and host footer, and a full-width 14 px accent bar at the bottom. Chinese text uses Smiley Sans (the embedded subset covers every Chinese character and punctuation mark appearing in the current `index.html` and `src/`); digits and Latin use Barlow Condensed; `document.fonts.load` waits for the fonts before drawing.
- **Dialog state**: `ui.share = { open, opening, token, gen, text, blob, returnFocus, sharing, inerted }`. `openShare()` only accepts the `gameover` state with `lastOver` present; it captures a `token` and awaits `ensureShareFonts()`; afterwards it aborts if the token changed, the state left `gameover`, the dialog was cancelled or the leaderboard opened (and `openBoard()` itself returns immediately while sharing is open / opening, preventing stacked dialogs); otherwise it rebuilds `payload` (so a theme change during the font wait is not missed), calls `drawSharePoster(payload)` to reset the canvas to 1080×1440 and redraw the poster, fills `#shareText` and the canvas `aria-label`, sets `#shareNativeBtn.hidden = !canNativeShare()`, shows the dialog, marks the background `inert`, focuses the save button and immediately calls `getShareBlob()` to pre-generate the PNG Blob. `onThemeChange()` calls `refreshSharePoster()` after applying the theme: while the dialog is open it redraws the poster with the current data and new theme, refreshes the `aria-label`, bumps `gen`, clears the cache and regenerates the Blob, so pressing `N` recolours the poster together with the dialog chrome. `closeShare(playSound)` hides the dialog, bumps `token` / `gen` to invalidate any pending open and stale Blob, clears the cached Blob and `sharing` flag, restores the background `inert` state and restores focus.
- **Export and fallbacks**:
  - Save: `getShareBlob()` produces and caches a PNG Blob via `shareCanvas.toBlob('image/png')`; it writes to the cache only when both `token` and `gen` are unchanged and re-requests the latest version if the canvas was redrawn in the meantime, so stale dialog or old-theme callbacks never pollute the cache; `saveShareImage()` clicks a temporary `<a download="rift-runner-<score>-<YYYYMMDD>.png">` and revokes the Object URL after about 2 s, re-checking `open` and `token` after the `await`.
  - Copy: `writeClipboard(text)` tries `navigator.clipboard.writeText`, then falls back to a temporary read-only `<textarea>` + `document.execCommand('copy')`; the temporary textarea is removed in a `finally` block so a throwing `select()` / `execCommand` leaves nothing behind; if both fail, `copyShareText()` prompts for manual copying and selects `#shareText`.
  - Native share: `nativeShare()` guards against re-entry with `sharing` (extra taps while a share sheet is pending are ignored); it reads the pre-generated / cached Blob first so `navigator.share` is invoked synchronously inside the click gesture (avoiding WebKit losing user activation across the asynchronous `toBlob` callback); it attaches the poster `File` when `navigator.canShare({ files })` allows it, otherwise shares title, text and link; `AbortError` (user cancel) returns silently; a file-share failure retries text-only; any remaining failure falls back to `copyShareText()`.
  - Every async step (font wait, `toBlob`, native share) abandons further UI work if the dialog has been closed or `token` changed in the meantime.

---

## 8. Data Persistence and Debug Interface

### 8.1 `localStorage`

| Key | Structure | Read / write | Failure handling |
| --- | --- | --- | --- |
| `rift-runner-best-v1` | `{ "easy": number, "medium": number, "hard": number }` | `loadBests` / `saveBests` (`src/60-game.js`) | Wrapped in `try/catch`; falls back to an in-memory object |
| `rift-runner-prefs-v1` | `{ "difficulty": "easy"\|"medium"\|"hard", "theme": "day"\|"night" }` | `loadPrefs` / `savePrefs`; the inline `<head>` script only reads `theme` | Same; non-object parse results become `{}` |
| `rift-runner-records-v1` | `[{ "id": string, "score": number, "difficulty": "easy"\|"medium"\|"hard", "kills": number, "cores": number, "distance": number, "elapsed": number, "date": epochMs }]`, sorted by `score` descending (ties: `distance`, `kills` descending, `date` ascending), at most 10 entries | `loadRecords` / `saveRecords`, `normalizeRecord`, `sortRecords` (`src/60-game.js`); written by `Game._saveRecord` | Same; non-arrays fall back to `[]`, entries without a numeric score are dropped, missing fields get defaults, and loaded data is sorted and trimmed to 10 |

- Scores are saved only when `updateDying` enters `gameover`: `_saveBest(diff, score)` records `lastPrevBest`, writes back when `score > prev` and returns `true` (UI shows “新纪录”).
- Preferences are written immediately on difficulty change, theme change and game start.
- Leaderboard records are written when `updateDying` enters `gameover`: `_saveRecord` inserts the run, re-sorts, trims to 10 and persists only when the run made the cut.

### 8.2 `window.__RIFT__`

| Member | Description |
| --- | --- |
| `game` / `renderer` / `world` / `effects` / `audio` / `ui` | Core object instances for console inspection |
| `models` | Cached model collection returned by `getModels()` (includes face counts) |
| `share` | Share core exports: `SITE_URL`, `SHARE_CARD` (`{ width: 1080, height: 1440 }`), `buildShareText(payload)`, `renderShareCard(ctx, payload, scene)` |
| `logic` | Constants and pure functions: `START_SCORE`, `SCORE_MONSTER`, `SCORE_ENERGY`, `PENALTY_OBSTACLE`, `THREAT_STEP`, `MAX_TIER`, `DIFFICULTIES`, `DIFFICULTY_ORDER`, `THEMES`, `MONSTER_INFO`, `LANES`, `BASE_SPEED`, `MIN_SPEED`, `MAX_SPEED`, `SPAWN_Z`, `getThreat`, `getSpawnParams`, `applyScoreDelta`, `rollWaveSize`, `rollMonsterType`, `stepPlayerPhysics`, `speedToKmh`, `speedRatio`, `clamp`, `lerp`, `smoothstep` |
| `getState()` | Runtime snapshot: `state`, `score`, `difficulty`, `theme`, `themeMix`, `playerX`, `playerSpeed`, `playerVx`, `invuln`, entity counts, `kills`, `cores`, `hits`, `elapsed`, `distance`, `params`, `threat`, `bests`, `audio` (debug state), `audioLog`, `stats`, `rendererStats`, `dpr`, `overlay` (visibility of the four overlays: `menu`, `pause`, `over`, `share`) |
| `spawnMonster(type, x, z, speed)` | Spawns a fully grown dinosaur at a position (defaults: `raptor`, player's current `x`, `z = 20`, speed 0.01 for fixed-position tests) |
| `spawnEnergy(x, z)` | Spawns a fixed-position Star Core (`age = 1, scale = 1`) |
| `spawnObstacle(lane, z, type)` | Spawns an obstacle at a lane index, depth and type (`rock` / `pylon`) |
| `setScore(v)` | Sets the score directly and syncs the HUD score text and `ui.last.score` (used to test high-score dynamic threat) |
| `clearField()` | Removes all dinosaurs, cores, obstacles and bullets |
| `freezeSpawns(on)` | Sets `game.debugFreeze`, pausing automatic spawning (dinosaurs, cores, obstacles) |
| `setNoDamage(on)` | Sets `game.debugNoDamage`, disabling dinosaur death and obstacle collisions while keeping spawning and updates (used for spawn comparisons) |
| `makeInvulnerable(sec)` | Grants the player the given seconds of obstacle invulnerability |

`AudioEngine` separately provides `getDebugState()` (`started`, `state`, `mood`, `barMood`, `step`, `muted`, `paused`, `playing`, `level`) and `getLevel()` (output RMS).

---

## 9. Build, Fonts and Delivery

### 9.1 Build Script `tools/build.mjs`

| Step | Description | Output |
| --- | --- | --- |
| 1 | List files in `src/` matching `/^\d+-.*\.js$/`, sort by name → `00-config … 80-main`; add separator comments and trim each file | merged body |
| 2 | Prepend a 7-line banner and wrap in `(function () { 'use strict'; … })();` | `game.js` (about 276 KB, about 7,480 lines) |
| 3 | Read `src/styles.css` and replace 5 font placeholders with base64 Data URIs of `assets/fonts/*.woff2` | `styles.css` (about 355 KB, 2,893 lines) |

The script imports only `node:fs`, `node:path` and `node:url` and depends on no npm package. Sizes drift slightly with file headers and the font subset.

### 9.2 Fonts and Subsetting

- `assets/fonts/` holds the full Smiley Sans woff2 (about 1.15 MB, used to generate the subset), the Smiley Sans subset `SmileySans-Subset.woff2` (about 136 KB / 1,264 glyphs, now covering the 1,100+ unique characters appearing in the current `index.html` and `src/` plus Latin letters, digits and common punctuation), Barlow Condensed 500/600/700/800 (about 20–22 KB each), and `LICENSE.txt`. The subset includes every Chinese character needed by the current UI and poster, such as 战绩 / 排行榜 / 分享 / 名次 / 修改说明 (regenerated on 2026-12-26 and verified by the glyph-coverage test).
- Fonts are embedded into the final `styles.css` via `@font-face` `data:font/woff2;base64,…`; `index.html` makes no direct font requests, so there is no CORS issue under `file://`.
- The subset is generated once on a development machine with `subset-font` (HarfBuzz WASM) and committed as a static source; `tools/build.mjs` itself does not depend on that tool. If new Chinese text is added to the UI or poster, regenerate the subset before building — `document.fonts.check()` still returns `true` when a glyph is missing, so the end-to-end suite compares canvas rasters (`"Smiley Sans"` against the plain sans-serif fallback) to confirm every CJK character in the poster and share dialog is actually drawn in Smiley Sans.

### 9.3 Zero-Dependency Guarantee

- No external resource is ever loaded automatically: the page only requests `styles.css` and `game.js` from the same folder (fonts and icons are fully inlined). The only external hyperlink in `index.html` is the GitHub icon pointing to `https://github.com/flyfox-game/shooting.git`; it opens the repository in a new tab only when clicked and takes no part in initialisation. The favicon data URI also contains the XML namespace string `http://www.w3.org/2000/svg`, which triggers no request.
- The runtime folder contains no `node_modules`, `package.json` or build cache; only `tools/build.mjs` and `tests/game.test.mjs` are executed by Node.js during development and verification.
- `deepseek.svg` in the repository root is only used by the DeepSeek generation notice at the top of the README, and `shooting-game-page.png` plus `assets/screenshots/` are only used for documentation; the game page never loads them.

---

## 10. Test Strategy and Acceptance

### 10.1 Zero-Dependency Test Driver

`tests/game.test.mjs` imports only `node:test`, `node:assert/strict`, `node:child_process`, `node:fs`, `node:os`, `node:path` and `node:url`, and requires Node.js 22+ (global `fetch` and `WebSocket`). Driver flow:

```
findBrowser(): BROWSER_PATH → Edge (x86 / x64 / Program Files) → Chrome → common cross-platform paths
spawn(browser, --headless=new --disable-gpu --autoplay-policy=no-user-gesture-required
              --remote-debugging-port=0 --user-data-dir=<temp dir> about:blank)
read <userDataDir>/DevToolsActivePort to get the port
fetch /json/list → take the page target's webSocketDebuggerUrl → new WebSocket(...)
wrap send(method, params) / evaluate(expression, returnByValue, awaitPromise)
Page.enable / Runtime.enable / Emulation.setDeviceMetricsOverride(1440×900, dpr 1, desktop)
listen to Runtime.exceptionThrown and collect every uncaught exception in pageErrors
```

Helpers: `waitFor(expression, timeout)` polling; `navigate / reload / clearStorageAndReload`; `press` / `hold` using `Input.dispatchKeyEvent` (`rawKeyDown` + `keyUp` with `code / key / windowsVirtualKeyCode / nativeVirtualKeyCode`); `click(selector)` invoking the element's `click()` inside the page; `freeze(on)` wrapping `freezeSpawns` + `clearField`. Every timing-sensitive assertion uses `waitFor` or state polling so headless frame-rate fluctuations cannot cause false negatives.

### 10.2 Test Groups and Coverage

| Group | What it verifies | Main assertions |
| --- | --- | --- |
| 1. Offline load and main menu | Initial state, fonts, resource requests, initial score, top-bar GitHub icon | `state === 'menu'`, `score === 100`, both `document.fonts.check` calls true, no `http(s)` entries in `performance` resources, only `game.js` / `styles.css` referenced, 3 difficulty cards; `.top-actions a.github-link` exists and is visible, `href === 'https://github.com/flyfox-game/shooting.git'`, `target === '_blank'`, `rel` contains `noopener` and `noreferrer`, contains an inline SVG path, hit area ≥ 34 px, and both `aria-label` and `title` include the repository URL |
| 2. Day / night modes | Button and `N` switching, scene transition, music mood, UI state | After clicking `#themeNight`: `themeMix > 0.97`, `data-theme=night`, active button and `aria-pressed`, `audio.state === 'running'`, `audio.mood === 'night'`; after `N`: `themeMix < 0.03` |
| 3. Difficulty settings | Pure-function scaling, menu interaction | First waves 1 < 2 < 3, increasing cap and speed, decreasing intervals; Medium T6 vs T1/T9 wave size, interval, speed and cap; zero floor; `→` / `←` / `←`, number key `2`, clicking the Hard card, `aria-checked`, summary “首波 3 只” |
| 4. Start and arrow keys | Start flow, audio, movement, bounds, speed | `Enter` → `playing`, score 100, `audio.level > 0.0005`; right > 2.2, left moves back, bounds ±10.6; `↑` speeds up, `↓` slows down, max 44, min 17; HUD km/h equals `17 × 7.2` |
| 5. Shooting, scoring, SFX | +10, off-lane, +100, −20, invulnerability, lane change, SFX log | Raptor kill → `kills=1`, +10, `sfxLog` contains `fire` and `hitMonster`; other lane no score; core +100 and `hitEnergy`; obstacle −20 and `hitObstacle` isolated from other SFX entries; second obstacle during invulnerability costs nothing; after lane change the obstacle leaves and `hits` stays unchanged |
| 6. Bestiary and core mixing | Three species config, spawn pool, core spawned with waves | Names and `kind` of `raptor/ptera/rex`; 300 samples contain all three; deterministic `_spawnWave(3)` yields 3 dinosaurs + 1 core, wave contains both `raptor` and `ptera` |
| 7. Canyon clearance and giants | Peaks and roadside props never on the road, arch clearance, sky-piercing peaks exist | Across near / far meshes of all 8 chunks: non-arch chunks (\`idx % 4 !== 2\`) have minimum \|x\| ≥ 14.0; arch-chunk vertices inside the road edge have y ≥ 3.5; the tallest near-mesh summit y ≥ 54 |
| 8. Actual dynamic spawning | Low vs high score over the same 4 seconds | On Hard, 4-second spawn count at 100 points `low`, at 1300 points `high ≥ 1.4 × low`; top speed among surviving dinosaurs `high > low + 3`; `high.tier > low.tier` |
| 9. Pause and mute | Keyboard / button pause, freeze, mute and shortcut hints | `P` → `paused`, overlay visible, `audio.paused`, `elapsed` unchanged for 350 ms, button label becomes “继续”; `P` and button resume; `M` and button toggle mute and update `aria-pressed` / “音效 关”; HUD hints, menu control strip and pause dialog contain `M 静音`, the sound button has an `M` badge and its `title` contains `(M)` |
| 10. Death, results and persistence | Death sequence, result fields, music continuity, restart, best score, persistence across reload | Spawned Pterosaur touch goes `dying → gameover` with `gameOver` SFX; title “任务终止”, cause contains “翼龙”, final score rolls to 345, new-record tag shown and best 345; game-over screen keeps `audio.state === 'running'`, `level > 0.0005`, `step` changes after 700 ms; `Enter` restarts at 100; a second lower-scoring death shows no new record; Back to Hangar shows 345; after `reload()` difficulty, best score, card best and active state persist |
| 11. Local leaderboard | Empty state, automatic recording, descending score order, ties and malformed entries, top-10 trim, opening the dialog from every entry point, current-run highlight and persistence | After clearing storage `game.records.length === 0`, `#menuBoard` shows the placeholder and the control strip contains “L 排行榜”; `#boardBtn` and the menu card are hidden while playing; after three runs scoring 210 → 520 → 345, `records` become `[210]`, `[520,210]`, `[520,345,210]`, `#overRank` shows ranks 1 / 1 / 2 and localStorage matches; clicking “查看排行榜” on the game-over screen lists `520 / 345 / 210` with only the current row carrying `.is-current` and a “本局” tag, and `Esc` returns to game over; back in the menu the TOP 5 card matches and both `L` and `#boardBtn` toggle the dialog; records survive a reload; seeding 13 unsorted records plus 2 malformed ones yields `[999,900,880,810,730,640,560,480,420,310]` (10 entries), with only the top 5 on the menu card and all 10 in the dialog |
| 12. Share core | Share-text assembly and omission across rank / record combinations, link override; theme-aware poster drawing with fallback scenes | All four `buildShareText` combinations match line by line (line 3 omitted when neither ranked nor a record, `url` overridable); `renderShareCard` produces opaque multi-colour output for night + real scene, day + `null` + 5-digit score, day + 0 score and day + 0×0 canvas, with the bottom bar pixel equal to ion cyan `[62,230,255]` / signal orange `[255,107,44]` |
| 13. Share entry and dialog | Entry only at game over, keyboard activation, preview on open, modal isolation, key isolation, closing and state cleanup | While playing `#shareBtn` is not visible and `openShare()` does nothing; at game over the dialog starts hidden and the button sits inside `.over-actions`; focusing `#shareBtn` and pressing a realistic Enter (with `\r`) opens the dialog instead of restarting; once open, `overlay.share === true`, `#shareCanvas` is 1080×1440 with > 24 colours, the preview keeps its aspect ratio, `aria-label` mentions difficulty and score, the text matches the run line by line, focus lands on `shareSaveBtn`, and `#shareNativeBtn.hidden === !hasShare`; `#screenOver` and `.top-actions` are `inert`, `#boardBtn` cannot be focused, `#toast` is not inert and `ui.openBoard()` does nothing; a pointerdown inside the dialog does not close it; pressing `N` while open switches the poster's bottom bar from signal orange to ion cyan, regenerates the Blob and keeps the dialog open, and pressing `N` again returns to day colours; `Enter` does not restart and `L` does not stack the leaderboard while open; `Esc` / backdrop / close button all close it back to the results screen, `Esc` returns focus to `#shareBtn` and restores `inert`, and with focus blurred `Enter` restarts normally afterwards; `Esc` during a delayed `ensureShareFonts()` cancels the pending open without leaving `inert` behind; `game.startGame` / `backToMenu` close the dialog automatically |
| 14. Share export and fallbacks | Blob pre-generation, toast layering, PNG save, three-level copy fallback, native share success / re-entry guard / cancel / failure chain | The PNG `Blob` is pre-generated as soon as the dialog opens; after copying, the toast has `.is-on` and a computed `z-index` above `#screenShare`; Clipboard API writes the full text and toasts, a rejecting `writeText` falls back to `execCommand('copy')`, and when both fail or `clipboard` / `execCommand` are entirely missing the toast prompts for manual copying; when the fallback `textarea.select()` throws, the toast still prompts for manual copying and `document.querySelectorAll('textarea').length === 0` (nothing left behind); saving yields a `blob:` URL for `rift-runner-345-YYYYMMDD.png` whose fetched Blob is `image/png`, > 20 KB and decodes to 1080×1440 via `createImageBitmap`; `navigator.share` receives title, text, URL and the PNG file; while a share promise is pending, repeated taps call `navigator.share` only once and keep `sharing` set until it resolves; `AbortError` neither retries nor copies and keeps the dialog open; a file-share failure retries without files; a total failure with a throwing `canShare` falls back to copying the text |
| 15. Smiley Sans glyph coverage | Whether the embedded subset really contains every Chinese character used by the poster and share dialog | Collects CJK characters from the poster strings and `#screenOver` / `#screenShare` (must be > 80; actually 140), rasterises each with `"Smiley Sans", sans-serif` and with `sans-serif`, and compares alpha pixels — zero difference means the glyph fell back; the missing list must be empty (before the fix it was 绩榜名享看案友聊社 among others) |
| 16. Exception check | No uncaught exceptions throughout | `pageErrors` is empty |

Most recent run (Windows 10, Node.js v26.15.1, headless Edge): **17 passed (16 subtests + top-level runner), 0 failed, about 80–90 seconds**.

### 10.3 Manual Verification Supplement

Before delivery the following checks were also performed:

- screenshot reviews at desktop 1440×900 / 1280×720 and phone portrait 390×844 / landscape 844×390 (menu, gameplay, pause, game over, share dialog) confirming no horizontal overflow, visible touch buttons, and menu / HUD not blocking critical play areas;
- exported share posters reviewed visually across day / night themes, 3-digit and 5-digit scores and ranked / new-record / tag-free combinations, confirming the brand, difficulty pill, score, tags, six stats and footer never overlap or overflow; on a portrait phone the share dialog shows the poster preview and the Save / Copy / Native Share buttons on its first screen; after regenerating the Smiley Sans subset, “裂谷战绩”, “分享战绩” and “本地排行榜 第 N 名” were re-checked for consistent Smiley Sans rendering, and a toast triggered inside the dialog was confirmed to render above the scrim;
- an auto-play bot on Easy / Medium / Hard for 14–22 s each, confirming Star Core frequency, wave and obstacle density rising with difficulty and score, with no console errors;
- day / night and menu screenshots saved in `assets/screenshots/` and the root `shooting-game-page.png` for documentation and visual regression reference.

---

## 11. Known Constraints and Future Directions

### 11.1 Current Constraints

- **Chinese-only in-game UI**: all in-game copy is Simplified Chinese; English coverage is limited to documentation (README / ARCHITECTURE). An English UI would require a message dictionary in `src/` and routing `UI` copy through lookups.
- **Pure software rendering**: the Canvas 2D software 3D pipeline has no GPU depth buffer and relies on painter's sorting and back-face culling; extreme near overlaps (for example a T-Rex tail against its body at some angles) can show mild sorting artifacts. On headless / GPU-less environments a synthetic crowd of 12+ dinosaurs drops to 35–50 FPS.
- **No audio files or recordings**: all sound effects are synthesised in real time with an arcade / sci-fi synth character; day/night music changes take effect on bar boundaries rather than cross-fading mid-bar.
- **Fixed gameplay envelope**: three lanes, one weapon, no power-ups, no boss and no leaderboard; invulnerability only protects against obstacles (an intentional rule).
- **Font subset**: `SmileySans-Subset.woff2` only covers characters currently present in the UI; new Chinese copy added without regenerating the subset falls back to the system font (still readable, but loses the Smiley Sans style).
- **Browser storage**: some browsers may restrict `localStorage` under `file://`; in that case best scores and preferences only last for the current page session, without affecting gameplay.
- **Test environment dependency**: the zero-dependency tests need Edge or Chrome locally; otherwise point `BROWSER_PATH` at a compatible browser, or the tests fail with a clear message.

### 11.2 Future Directions

1. **Configurable content**: move difficulty and dinosaur configuration into JSON-like data and add a “custom difficulty” screen, similar to `tank-war`'s manual enemy count.
2. **Localised UI**: extract DOM copy into a dictionary selected by `navigator.language` or a setting, and regenerate the font subset alongside it.
3. **Rendering enhancements**: add a screen-space depth sort key for near objects (grouping by object), pre-render static distant layers off-screen, optionally add a WebGL backend, and offer quality presets on low-end devices.
4. **Audio system upgrades**: master limiting, richer score sections (layering percussion with threat tier), per-bus volume settings and persisted mute state.
5. **Gameplay expansion**: elite dinosaur variants, kill-streak multiplier, near-miss rewards, level-based challenges and daily deterministic seeds.
6. **Test expansion**: add screenshot comparison (pixel thresholds) and touch pointer-sequence replay on top of the existing CDP end-to-end suite to cover mobile layout regressions.

---

*End of document.*
