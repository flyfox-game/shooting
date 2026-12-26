# 逐光 · RIFT RUNNER

English | [简体中文](./README.md)

A **3D rail-shooter runner** built with pure HTML + CSS + vanilla JavaScript: pilot a Lumen Skiff through the Crimson Canyon, take down walking and flying dinosaurs, recover Star Cores, dodge obstacles, and survive a dinosaur horde that tightens with every point you score.

- **Play locally or online**: double-click `index.html` to open and play it directly on your computer, or visit <https://shooting.lucumt.info> for the online version.
- **Repository**: <https://github.com/flyfox-game/shooting.git> (the GitHub icon at the top-right of the page opens it directly).
- **Zero dependencies, no build step, no network**: no third-party libraries, no CDN, no npm packages. Every frame of 3D visuals and every sound is generated live with native Canvas 2D and the Web Audio API. No installation or network connection is required to play offline.
- Built on the same principles as the sibling `tank-war` project: classic scripts (`<script src>`, no ES Modules, which avoids `file://` CORS restrictions), Canvas 2D rendering, real-time Web Audio synthesis, and Node built-in tests that drive a local browser over the DevTools protocol.
- For the design and system architecture, see [ARCHITECTURE.md](./ARCHITECTURE.md) ([简体中文](./ARCHITECTURE.zh-CN.md)).

![逐光 · RIFT RUNNER main menu](./shooting-game-page.png)

![Night mode gameplay](assets/screenshots/night.png)

## Table of Contents

- [Quick Start](#quick-start)
- [Controls](#controls)
- [Requirements Traceability](#requirements-traceability)
- [Gameplay Rules](#gameplay-rules)
- [Three Difficulties and Dynamic Threat](#three-difficulties-and-dynamic-threat)
- [Dinosaur Bestiary and Star Cores](#dinosaur-bestiary-and-star-cores)
- [Day / Night Modes and Visual Design](#day--night-modes-and-visual-design)
- [Audio Design](#audio-design)
- [3D Rendering Implementation](#3d-rendering-implementation)
- [File Structure and Architecture](#file-structure-and-architecture)
- [Automated Tests](#automated-tests)
- [Local Data and How to Clear It](#local-data-and-how-to-clear-it)
- [Fonts and Licenses](#fonts-and-licenses)

## Quick Start

> **Two ways to play**: double-click `index.html` to open and play locally, or visit <https://shooting.lucumt.info> for the online version.

1. Double-click **`index.html`** in your file manager (or drag it into a browser window) to open and play locally (keep `styles.css` and `game.js` in the same folder). Desktop Edge / Chrome is recommended; you can also go straight to the online version at <https://shooting.lucumt.info>.
2. On the home screen, pick a difficulty with `←` `→` or the mouse, then press `Enter` or click **点火出发** ("Ignite & Launch").

- Playing the game requires **no** Node.js, npm, third-party packages or network connection, and no build command. `index.html` only references `styles.css` and `game.js` in the same folder; fonts are embedded in `styles.css` as base64, so there is no `file://` font CORS issue.
- Because of browser autoplay policies, the page needs one click or key press before sound starts (clicking a difficulty card, toggling day/night or clicking **点火出发** all work). After that, background music and ambience run through the main menu, gameplay, pause and the game-over screen.
- You can also serve the folder with any static file server (for example `npx serve .` or `python -m http.server 8000`).

## Controls

| Key / Action | Effect |
| --- | --- |
| `←` / `→` (or `A` / `D`) | Steer the Lumen Skiff left/right to dodge obstacles and oncoming dinosaurs |
| `↑` / `↓` (or `W` / `S`) | Accelerate / decelerate (speed 17–44 units/s; gauge shows 122–317 km/h) |
| `Space` (hold to auto-fire) or hold the left mouse button | Fire cannons; bullets travel forward along the skiff's current lane |
| `N` or the top-right Day / Night switch | Switch between day and night modes (world, UI and music transition together) |
| `P` / `Esc` | Pause / resume |
| `M` or the top-right sound button | Mute / unmute all sound: the button carries an `M` key badge, and the in-game hint bar, main-menu control strip and pause dialog all show `M 静音`; when muted the icon switches to a slashed speaker and turns red, and pressing again restores sound |
| Home screen `←` `→` or `1` `2` `3` | Switch difficulty (Easy / Medium / Hard) |
| `Enter` | Start game on home screen; resume on pause screen; "Play Again" on game-over screen |
| Top-right GitHub icon | Open the project repository in a new tab <https://github.com/flyfox-game/shooting.git> |
| Touch devices | On-screen D-pad (▲ ◀ ▼ ▶) and **射击** ("Fire") button at the bottom; a quick tap on Fire still guarantees at least one shot |

The pause and game-over screens provide buttons for "Resume", "Restart", "Back to Hangar" and "Play Again", and the whole flow can also be driven from the keyboard.

## Requirements Traceability

| # | Requirement | Implementation |
| --- | --- | --- |
| 1 | Day and night modes | Top-right segmented switch / `N` key. Sky, sun and ringed moon, stars, clouds, canyon, road, crystals, HUD and music arrangement all change, blending smoothly in about 1.1 s |
| 2 | Left / right arrow keys move left / right | `←` `→` provide smooth continuous steering with inertia, boundary clamping and hull banking; `A` `D` are aliases |
| 3 | Up / down arrow keys accelerate / decelerate | `↑` accelerates, `↓` decelerates with bounds and smooth acceleration; affects world scroll, engine pitch, FOV, speed lines and the HUD speed bar |
| 4 | Show movement and shooting in a 3D view | Custom Canvas 2D software 3D renderer: perspective projection, camera banking, hull pitch/roll, thruster flames and muzzle flashes, bullet tracers, particles and shockwaves |
| 5 | Easy / Medium / Hard: later tiers have more monsters moving faster | The three difficulties step up first-wave size, spawn interval, dinosaur speed, on-screen cap, obstacle density and double-obstacle tier; Dynamic Threat rises one level every 120 points |
| 6 | Game over when a monster touches the player | A dinosaur hitting the skiff triggers the death sequence (explosion, slow motion, camera shake) and then the "任务终止" (Mission Failed) results panel |
| 7 | Player bullets hit monsters, +10 per hit | Space / mouse / touch firing; hitting a Raptor, Pterosaur or T-Rex awards +10 and a floating score label |
| 8 | Random obstacles must be dodged left/right or score drops by 20 | Rock barricades and steel pylons randomly occupy lanes (up to two lanes at high threat, always leaving one lane open); collision costs 20 points, grants ~1.1 s of invulnerability blinking, camera shake and a crash sound |
| 9 | Initial score is 100 | Every run starts at exactly 100 (clamped so it never drops below 0) |
| 10 | Energy packs spawn randomly among monsters; hitting one gives +100 | Golden Star Cores are mixed randomly into dinosaur waves (with cooldown and a 7 s pity timer); shooting one awards +100 with a golden flash, shockwaves and a crystal bell sound |
| 11 | Continuously spawn monsters dynamically from the current score | Threat level `T1–T9` is derived from the score in real time; the continuous spawner recalculates wave size, approach speed, spawn interval and on-screen cap from the current score, and the HUD shows live threat progress |
| 12 | Background sound throughout | 112 BPM synth soundtrack + canyon wind + speed-dependent engine hum; once unlocked by the first interaction it runs through menu, gameplay, pause (ducked) and game over, and keeps advancing on the game-over screen |
| 13 | Distinct, realistic cue sounds for hitting monsters / energy packs / obstacles | Three independent multi-layer Web Audio designs: flesh rip + screech, rising crystal bells + shimmering harmonics, sub-bass impact + metallic clang + debris (see [Audio Design](#audio-design)) |
| Added | Monsters changed to dinosaurs, both walking and flying | Raptor (walking runner), T-Rex (walking heavy), Pterosaur (flying, flapping wings); HUD, copy, bestiary and tests updated together |
| Added | `tank-war` style: open the HTML directly with no extra dependencies | Classic scripts + Canvas 2D + Web Audio; double-click `index.html` to play; zero third-party runtime dependencies and no duplicated single-file build artifact |
| Added | More realistic dinosaurs and canyon road, less cartoon animation | Natural countershaded palettes, three-joint legs, segmented tails and two-piece wing membranes with wing bones; smooth lofted strata peaks, rounded boulders, gravel shoulders and patched / cracked / sand-drifted asphalt; neon strips, spawn rings and bounce scaling replaced by dust puffs and restrained joint motion |
| Added | Mute-mode toggle key | `M` toggles mute for all sound on any screen; the top-right sound button carries an `M` badge, and the HUD hint bar, menu control strip and pause dialog all label `M 静音` |
| Added | Both sides turned into continuous canyon walls — some towering into the sky — without occupying the road | Instead of separate peaks, each side is now a seamless terraced canyon wall: three steep cliff tiers (with thin marker beds) and two pale horizontal rock ledges above a talus apron, finished with a cap rock and flat rim; wall height undulates between 15 and 55 along the road (base range: original ranges raised by half), and occasional 54–81 sky-piercing stone towers rise behind the wall; walls and roadside props stay outside the road edge |

## Gameplay Rules

- **Score**: start at 100. Destroying any dinosaur gives `+10`; recovering a Star Core gives `+100`; hitting an obstacle costs `-20` (score never goes below 0).
- **Shooting**: bullets fly forward along the skiff's current lane. When the reticle lines up with a target it shows "锁定 · 恐龙" (Lock · Dinosaur) or "锁定 · 星核" (Lock · Star Core); different lanes cannot be hit. Obstacles cannot be destroyed, but they block bullets and throw sparks.
- **Touching a dinosaur ends the run**: any dinosaur — walking or flying — that touches the skiff immediately ends the run. Invulnerability blinking only protects against obstacles, not dinosaurs.
- **Obstacles**: spawn randomly; a row may occupy one lane, and at high threat two lanes while always leaving one open. Dodge with `←` `→`; a very close pass triggers a whoosh sound. On collision the obstacle shatters, 20 points are deducted, speed briefly drops and the skiff blinks for about 1.1 s.
- **Star Cores (energy packs)**: spawn randomly among dinosaur waves (on one of the current wave's lanes), with a golden core, spinning gyroscope rings, a cyan wireframe cage and a vertical light beam. Missing one costs no points, but forfeits +100.
- **Pause**: `P` / `Esc` or the top-right pause button. Game time, dinosaurs, obstacles and timers freeze and music is ducked; switching the tab to the background pauses automatically.

## Three Difficulties and Dynamic Threat

### Dynamic Threat Formulas

```text
tier       = min(8, floor(max(0, score - 100) / 120))     // threat levels T1..T9
progress   = (score - 100) % 120 / 120                    // progress inside current level (HUD ticks)
wave size  = min(6, baseWave + floor(tier × 0.5)), with a chance of +1 when tier ≥ 1
interval   = max(minInterval, baseInterval × (1 - tier × 0.07))
dino speed = baseSpeed × random[0.86, 1.14] × (1 + tier × speedStep)
alive cap  = baseAlive + tier
obstacle   = max(minObstacleInterval, baseObstacleInterval × (1 - tier × 0.045))
```

Every threat level makes waves larger, approach faster, spawn denser and raise the on-screen cap; at high levels double-obstacle rows appear. If hitting an obstacle or failing to score lowers the score, threat falls too, producing a pressure curve that stretches with the current score.

| Difficulty | First wave | Base dino speed (T1 → T9) | Spawn interval (T1 → T9) | On-screen cap (T1 → T9) | Obstacle interval (T1 → T9) | Double obstacles from | Star Core chance / cooldown |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 1 | 5.3–7.1 → 8.7–11.6 | 2.60 s → 1.35 s | 4 → 12 | 3.80 s → 2.43 s | T7 (tier 6) | 50% / 3.8 s |
| Medium (default) | 2 | 8.3–10.9 → 14.2–18.8 | 1.90 s → 0.85 s | 6 → 14 | 2.90 s → 1.86 s | T5 (tier 4) | 46% / 3.8 s |
| Hard | 3 | 11.4–15.0 → 20.4–27.1 | 1.35 s → 0.59 s | 8 → 16 | 2.20 s → 1.41 s | T3 (tier 2) | 40% / 3.8 s |

> "Base dino speed" excludes the per-species modifier and random spread: Raptor `+1.8`, Pterosaur `+0.4`, T-Rex `-2.4` units/s. The Star Core chance is rolled once per wave once the cooldown has elapsed; if the wave passes the pity deadline (7 s after cooldown) a core is guaranteed.

### Lumen Skiff Speed

| State | Speed range |
| --- | --- |
| Default cruise | 28 units/s (202 km/h) |
| Hold `↑` | Acceleration 15 units/s², capped at 44 units/s (317 km/h) |
| Hold `↓` | Deceleration 19 units/s², floor at 17 units/s (122 km/h) |
| HUD state text | 缓行 / 巡航 / 加速 / 极速 (Slow / Cruise / Accelerating / Max) |

Accelerating speeds up world scroll, raises FOV and engine pitch, and adds speed lines and an edge glow at high speed. Decelerating keeps obstacles and dinosaurs on screen longer — easier to aim at, but a longer exposure.

## Dinosaur Bestiary and Star Cores

All dinosaurs are assembled procedurally from smooth lofted primitives (`primSpine` elliptical-section tubes, `primLoft` surfaces of revolution and `primEllipsoid` blobs) plus a few pyramids and octahedra: torso, neck, skull and snout, tail and limbs are mostly continuous lofted bodies with rounded, flowing silhouettes, shaded with countershading (dark dorsal line, pale belly) and natural markings. All charge at the player facing `-Z`:

| Dinosaur | Type | Look and animation | Hit radius / half-depth | Speed modifier | Spawn weight |
| --- | --- | --- | --- | --- | --- |
| **Raptor** `raptor` | Walking · fast | Olive-green body with dark saddle stripes, pale belly (countershading), smoothly tapering snout with fine teeth, low rust head quills, tucked arms with claws; torso, neck, skull and snout, tail and limbs are continuous lofts; hip–knee–ankle three-joint legs with foot-plant compensation, knees and ankles flexing as it runs with a slight bob and forward lean, segmented tail trailing and jaw opening subtly; 547 faces / 8 moving parts | 1.20 / 1.20 | +1.8 | T1: 62%; T2–T3: 48%; T4+: 42% |
| **Pterosaur** `ptera` | Flying · weaving | Russet wing membranes with dark tips and pale undersides (trailing edges are deep curves fitted by multi-segment polylines), wing bones built as rounded tubes, swept-back bony crest, long toothless keratin beak, dangling hind legs and short tail; two-piece wings held in a gently arched dihedral that flex only slowly, gliding sideways on a sine path and banking into turns with lateral speed; 355 faces / 4 moving wing panels + body | 1.25 / 1.05 | +0.4 | T1: 38%; T2–T3: 34%; T4+: 33% |
| **T-Rex** `rex` | Walking · heavy | Charcoal-blue heavy body, pale belly and lower jaw, rust back bands and low rounded dorsal scutes, thick neck, one-piece lofted skull and upper snout, teeth in both jaws and the iconic tiny forearms; hip–knee–ankle three-joint legs taking heavy strides, restrained body bob, jaw opening in a slow breathing rhythm and a segmented tail making small balancing swings; 624 faces / 8 moving parts | 1.55 / 1.35 | -2.4 | Not at T1; T2–T3: 18%; T4+: 25% |

- **Star Core**: a golden icosahedron core + cyan rotating wireframe cage + two tilted gyroscope rings + four orbiting satellites + a vertical light beam. When a wave spawns it picks a random lane (among the dinosaurs) and weaves slightly while approaching.
- **Entrances and motion tone**: dinosaurs no longer arrive through a portal or ring — a few low-saturation dust puffs rise instead, and they grow smoothly from 0.9× to full size over 0.55 s. Strides and flight stay deliberately restrained: no bounce scaling, constant eye flares or exaggerated swings.
- Destroyed dinosaurs merely clear the way; missed ones pass you by — but the next one may not be so forgiving.

## Day / Night Modes and Visual Design

The visual direction is **"natural desert canyon × restrained telemetry UI"**: by day, low-saturation sandstone ochre, grey-blue sky and warm dust haze; by night, deep indigo rock under cold blue moonlight, with only small, faint points from cyan / rust crystals and reflectors. The large oblique Chinese logotype **逐光** still sits over a horizontally sliced retro sun disc; the left side is a poster-style hero, the right side is left to the live 3D canyon.

| Element | Day | Night |
| --- | --- | --- |
| Sky | Grey-blue zenith → warm apricot dust haze at the horizon, soft sun halo, faint warm clouds and layered distant mesa silhouettes | Deep indigo sky, sparse slowly twinkling stars, cold white ringed moon with craters, a dim horizon haze band |
| Canyon and crystals | Both sides of the road are continuous, seamless terraced canyon walls (no longer separate peaks): above a talus apron sit three steep cliff tiers (each split into two slightly battered bands) and two pale horizontal rock ledges, topped by a cap rock and flat rim; strata bands run continuously along the cliff faces, wall height undulates between 15 and 55, the cliff foot presses close to the shoulder in places and recedes into alcoves elsewhere, and occasional 54–81 stone towers rise behind the wall into the sky; rounded boulders, shrubs, small cyan / ochre crystal clusters with a faint brightness breathing, and gravel shoulders along the roadside; the arch is built from a continuous lofted rock tube and cap rocks | Deep blue-violet rock with strata still readable, wall tops and stone towers rising into the night sky, low-emissive cyan / pink clusters, a few slow-drifting dust motes and fireflies |
| Road | Grey-brown asphalt (segment tone shifts, old and new patches, hairline cracks, wheel-track wear, lane-centre dust), worn and chipped lane dashes and edge lines, sand drifted against the curbs and sand tongues, jointed concrete barrier curbs, a thin reflector strip, slim delineator posts and gravel shoulders | Cold grey-blue asphalt with the same surface detail; the curb reflector strip, post reflectors and road studs pick up low warm highlights |
| Lumen Skiff | Bone-white hull, signal-orange trim, cyan canopy, orange-gold thrusters | Same silhouette turns blue-grey under cold light; canopy and thrusters turn ion cyan |
| UI accent | Signal orange `#ff6b2c` | Ion cyan `#3ee6ff` |

To reduce the cartoon feel, scenery and dinosaurs share one restrained treatment: the constant glow balls of chunky lamp posts, neon curb faces, the full-length glowing road edge line and spawn rings are gone; crystals, dust, reflectors and speed lines all run at lower brightness and gentler flicker; dinosaurs move only through low-amplitude, slow analytic joint motion.

**Canyon wall shape and road clearance**:

- **Seamless walls**: each canyon chunk builds one whole terraced wall per side (18 cross-section columns × 11 colour bands near, 8 columns far). Adjacent chunks share the same global distance parameter at their joint, so both walls continue strictly end to end with no seams, no separate peaks and no gaps. Wall height, cliff-foot position, talus width and tier proportions are all modulated along the road by smooth functions with periods 44 / 88 / 176 / 352: the cliff foot presses close to the shoulder in places (inner edge around x = 15.2) and recedes into alcoves elsewhere, while the rim rolls between 15 and 41 and rises to about 45–55 across two high-wall sections.
- **Height and sky-piercing towers**: base wall height follows the original ranges raised by half, plus the high-wall sections; with a 36% chance per side a slender 54–81 stone tower (with an overhanging cap rock) rises behind the wall, its summit passing the far ridges and clouds into the sky.
- **Cross-section and strata**: each column runs outwards from the road as talus apron → three steep cliff tiers (each split into two slightly battered bands with a darker marker bed) → two pale horizontal rock ledges 0.3 units thick → cap rock and flat rim. Colour bands continue horizontally along the whole wall (main wall tones + marker beds + pale ledges and cap rock, with different strata on the left and right sides); columns sit every 2.6 units near and 6.3 units far, keeping lines smooth and flowing.
- **Never on the road**: the innermost cliff-foot vertex always stays at x ≥ 15.2, outside the road edge (|x| = 13.8); including boulders, shrubs and crystals, the measured minimum |x| in non-arch chunks is ≈ 14.4. The natural arch only passes overhead and keeps clearance over the road surface.

Interface details:

- **Top HUD**: brand and oversized score at top-left, with a pop/shake and a `+10 / +100 / -20` delta badge on score changes; day/night segmented switch, sound toggle, pause button (during a run) and the GitHub source icon at top-right.
- **Reticle**: projected live onto the firing lane; when aligned with a dinosaur or Star Core it switches to "锁定 · 恐龙 / 锁定 · 星核" and pulses.
- **Speed panel (bottom-left)**: large km/h readout, gradient speed bar with four ticks, and state text (Slow / Cruise / Accelerating / Max).
- **Dynamic Threat panel (bottom-right)**: `T1–T9` badge, nine slanted segments (current segment filled by score progress), dinosaur strength multiplier, kill and core counters, and points to the next level.
- **Alert banner**: an amber "障碍逼近 · 左右闪避" (Obstacle ahead · dodge left/right) banner lights up at the top when an obstacle enters your lane ahead.
- **Floating text**: kills, Star Cores and obstacle hits pop up at the matching 3D position with distinct colors and sizes; a Star Core gives large golden text plus a full-screen golden flash, an obstacle hit gives red shake plus a red edge flash.
- **Main menu**: difficulty cards styled as clipped telemetry tickets showing "Dinosaur / Speed / Obstacle" pip bars and each difficulty's best score; the subtitle line shows live first-wave size, speed range and on-screen cap for the selected difficulty.
- **Results and pause**: clipped panels, oversized oblique titles, six stats (dinosaurs destroyed, Star Cores, obstacle hits, distance, survival time, difficulty), best score and a "New Record" tag.
- **Responsive**: narrow/touch screens automatically show a virtual D-pad and Fire button; portrait phones move the HUD panels to the top to free the skiff; landscape phones use a compact two-column menu and game layout.

## Audio Design

Every sound is synthesized in the browser with the Web Audio API — **there are no audio files**.

### Background Music and Ambience

- **Adaptive soundtrack**: 112 BPM, 4-bar loop, 16-step sequencer scheduling 0.16 s ahead to avoid timing jitter.
  - Day harmony: `Dm – B♭ – F – C` with 16th-note arpeggios, syncopated bass, four-on-the-floor kick, snares on 2/4 and closed/open hats.
  - Night harmony: `Dm – B♭ – Gm – A` with sparser 8th-note arpeggios, a darker pad filter, open hats and long lead notes; switching day/night switches the arrangement at the next bar.
  - Voices: kick, snare, hats, saw/square bass, sidechain-style pad, triangle/saw pluck arpeggio, sparse lead; dotted-eighth delay plus convolution reverb with a generated impulse response (2.4 s decay).
- **Canyon ambience**: band-passed white-noise wind (two slow LFOs modulating filter and gain) + low-frequency dust rumble.
- **Engine**: dual saw/square oscillators through a low-pass filter + band-passed jet noise; frequency and level track speed in real time. Low idle hum in the menu, silent while paused or after game over.
- **Master chain**: a dynamics compressor on the master bus prevents clipping from rapid fire and explosions. Pause ducks music to 12%; the game-over screen keeps playing slightly quieter; mute only affects master gain and never stops the scheduler.

### Game Cue Sounds (each with independent synthesis layers and slight randomization)

| Event | Sound design |
| --- | --- |
| **Hit dinosaur** `hitMonster` | Sub-bass punch (sine 175→44 Hz) + band-passed ripping crunch (2700→320 Hz, soft distortion) + low-passed wet smack + high-frequency splatter + falling vibrato saw screech (980→190 Hz through a band-pass and reverb) — short, visceral and explosive |
| **Hit Star Core** `hitEnergy` | Six rising crystal bell notes (C6–G7; each note layers a sine fundamental, triangle overtone and fifth sine, 42 ms apart) + a warm 130.8→261.6 Hz lift + rising band-passed shimmering noise, sent to delay and reverb for a bright, lingering tail |
| **Hit obstacle** `hitObstacle` | Extreme low-end impact (112→30 Hz sine + 74 Hz triangle) + heavily distorted low-pass crash noise (1700→110 Hz) + mid rock crackle + five inharmonic metallic clang partials (307/463/731/1129/1711 Hz through low-pass and reverb) + six randomly panned debris ticks |
| **Fire** `fire` | Saw 780→170 Hz and square 1450→320 Hz through a band-pass, plus a high-pass transient noise burst, with randomized pitch |
| **Game over** `gameOver` | 1.25 s distorted explosion sweep + 150→26 Hz sub drop + saw/triangle power-down + low closing two-note figure |
| **Start** `playStart` | Rising band-passed whoosh + 73→147 Hz swell + four ascending third-based notes sent to delay/reverb |
| **Near miss** `playNearMiss` | A 0.26 s band-passed noise sweep from 480→1900 Hz — a light whoosh that does not mask the main cues |
| **UI** `playClick` / `playSelect` | Short sine/triangle ticks |

## 3D Rendering Implementation

The project uses **no Three.js or any other 3D library**; instead it implements a lightweight software 3D pipeline on Canvas 2D (`src/20-render.js`):

- **Coordinates and camera**: `+X` right, `+Y` up, `+Z` forward; the camera sits behind and above the skiff looking ahead and builds an orthonormal basis from position, look-at target, FOV and roll. It banks with steering, widens FOV with speed and shakes on impacts (dampened when `prefers-reduced-motion` is set).
- **Projection and clipping**: perspective division; Sutherland–Hodgman clipping for polygons crossing the near plane; off-screen bounding boxes and sub-pixel faces are culled.
- **Visibility and shading**: back-face culling (normal dot view vector); world normals + hemispheric ambient + directional Lambert shading; emissive faces (eyes, crystals, warning lights) skip lighting; linear fog blended smoothly by depth.
- **Painter's algorithm**: every frame gathers all visible polygons from scenery, dinosaurs, obstacles, energy packs, the player and debris, sorts them far-to-near by average camera depth and fills them; near faces are stroked to hide anti-aliasing seams.
- **Additive glow pass**: directional halos, thruster flames, muzzle flashes, tracers, shockwave rings, the energy wireframe, crystal and beacon glows are drawn in the same depth-sorted additive pass; radial glows use quantized-color cached 64×64 textures via `drawImage` to avoid creating gradients every frame.
- **Direct-draw layers**: sky (gradient, sun/moon with ring, stars, clouds, procedural mesa silhouettes, horizon haze) → ground (gravel shoulder, outer slope, canyon floor, dune highlights / dry washes, shoulder pebbles) → road (asphalt segment tones, patches, wheel-track wear, cracked polylines, worn and chipped lane dashes and edge lines, drifted sand and sand tongues, concrete curb slabs / joints / thin reflector strip, slim delineator posts) → shadow decals → sorted solid pass → additive pass. Fine road details fade out with distance (LOD) and only the base surface, markings and curbs are drawn far away.
- **Smooth geometry primitives**: alongside prisms, pyramids, octahedra and icosahedra, three lofting primitives are available — `primLoft` (a surface of revolution from elliptical rings along Y, supporting poles, radial lobes via `radialFn` and per-face colouring via `colorFn`), `primSpine` (an elliptical-section tube lofted along a 3D polyline for curved necks, tails, limbs, beaks and the arch tube, with end caps only where visible) and `primEllipsoid` (a latitudinal lofted ellipsoid for eyes, boulders and foot pads).
- **World loop**: 22 road tiles + 8 canyon chunks (44 units each) recycle over a 352-unit span; geometry is generated once at startup with deterministic seeds. Each canyon chunk builds a seamless terraced canyon wall along both sides of the road (18 columns × 11 colour bands near, 8 columns far, wall height undulating between 15 and 55; a 36% chance of an extra 54–81 slender stone tower behind the wall), plus 1 main boulder + 2 small stones, 2 shrubs, crystal clusters (72% chance), dune and wash decals and 5 shoulder pebbles; every fourth chunk adds a rock arch built from a 20-point continuous lofted tube (12 points in the far mesh) and 5 lofted cap rocks. Every chunk builds both a detailed near mesh and a lightweight far mesh (near 570–1,005 faces, far 192–407, averaging 798 / 317): once a chunk centre is more than 70 units from the camera the far mesh is used, and chunks beyond 82% of the fog distance are skipped entirely.
- **Dinosaur and energy animation**: the Raptor and T-Rex each consist of 8 moving parts (a lofted jaw, a segmented tail, and lofted hip / knee / ankle tubes for both legs); the leg solver drives knee and ankle angles from a foot-plant target and lifts the foot with the gait. The Pterosaur has 4 moving wing panels (inner + outer per side, with deep curved trailing edges fitted by polylines and rounded wing bones) that flex slowly and bank into turns. Torso, neck, skull and snout and tail are continuous `primSpine` lofts; countershading is applied per band by `colorFn` from the cross-section direction. All joints are evaluated analytically over time (face counts: Raptor 547, Pterosaur 355, T-Rex 624); energy packs use multi-axis rotation matrices and sampled 3D rings.
- **Performance**: with near/far chunk LOD and far-chunk culling, a cruising road scene draws roughly 1,100–1,500 visible faces and runs at about 43–55 FPS in headless Edge (software rasteriser, 1440×900; measured drawMs ≈ 10–13 ms); an extreme Hard wave with 16 dinosaurs on screen runs at about 30 FPS (faster on desktop browsers with GPU-accelerated Canvas). On high-DPI screens the render scale is capped (≤1.5, or ≤1.25 on screens wider than 1600 px).

## File Structure and Architecture

```text
shooting/
├── index.html                 # Game page; double-click to play
├── styles.css                 # Build output: complete stylesheet with embedded fonts
├── game.js                    # Build output: merged classic script (no modules, no deps)
├── CNAME                      # GitHub Pages custom domain (shooting.lucumt.info)
├── README.md                  # Chinese README
├── README.en.md               # English README (this file)
├── ARCHITECTURE.zh-CN.md      # Architecture Design Document (Chinese)
├── ARCHITECTURE.md            # Architecture Design Document (English)
├── shooting-game-page.png     # Main menu screenshot
├── assets/
│   ├── fonts/                 # Smiley Sans (full + subset) and Barlow Condensed sources + license notice
│   └── screenshots/           # Day/night preview screenshots
├── src/                       # Development sources (numeric order = concatenation order)
│   ├── 00-config.js           # Constants, difficulties, dynamic threat, physics step, themes
│   ├── 10-audio.js            # Web Audio synth, adaptive soundtrack, ambience and all SFX
│   ├── 20-render.js           # Math, basic and smooth lofted primitives, software 3D renderer
│   ├── 30-models.js           # Palette builder, smooth lofted dinosaurs, player/energy/obstacle models, submit helpers
│   ├── 40-world.js            # Sky, seamless terraced canyon walls and arch (near/far LOD), road, shoulders, dust, speed lines, glows
│   ├── 50-effects.js          # Particle pools, shockwave rings, 3D debris, combined FX
│   ├── 60-game.js             # State machine, spawners, collisions, scoring, camera, render submit
│   ├── 70-ui.js               # DOM/HUD sync, keyboard/mouse/touch input, UI callbacks
│   ├── 80-main.js             # Bootstrap, main loop, resize, debug interface window.__RIFT__
│   └── styles.css             # Stylesheet source (with font URL placeholders)
├── tools/
│   └── build.mjs              # Zero-dependency build: src → game.js / styles.css
└── tests/
    └── game.test.mjs          # Zero-dependency E2E tests (Node built-ins + Edge/Chrome DevTools Protocol)
```

**Data flow**: `80-main.js` creates `Renderer3D → World → Effects → AudioEngine → Game → UI`, then runs a `requestAnimationFrame` loop calling `game.frame(dt)` (state machine, physics, spawning, collisions, scoring) and `game.render(dt)` (camera → sky/ground/road → submit scenery and entities → shadows → glows → flush → sync HUD and reticle).

**State machine**: `menu → playing ⇄ paused`, `playing → dying → gameover → playing / menu`, `paused → menu`. World scroll, entity updates, camera, audio buses and HUD visibility all switch per state; theme transitions and pause-screen redraws are independent of game time.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the layered view, data flow, module interfaces, formulas, rendering and audio pipelines, and test design in depth.

**Source concatenation**: `node tools/build.mjs` uses only Node built-in modules, wraps the numbered sources from `00-…` to `80-…` in a single IIFE to produce `game.js`, replaces font placeholders with `data:font/woff2;base64,…` to produce `styles.css`. This script is never needed at runtime.

**Debug interface**: in the console, `window.__RIFT__` exposes `game / renderer / world / effects / audio / ui / logic`, plus helpers such as `getState()`, `spawnMonster(type, x, z, speed)`, `spawnEnergy(x, z)`, `spawnObstacle(lane, z, type)`, `setScore(v)`, `clearField()`, `freezeSpawns(on)` and `setNoDamage(on)`.

## Automated Tests

The game itself needs no Node.js. Only running the tests or rebuilding requires **Node.js 22+** (using built-in `node:test`, global `fetch` and `WebSocket`) and a locally installed Edge or Chrome (`BROWSER_PATH` overrides the browser path). The tests do not depend on Playwright or any npm package.

```bash
node --test tests/game.test.mjs
```

The tests launch a headless browser through the DevTools protocol and open `file://…/index.html` directly, covering:

1. Offline load, main menu, embedded fonts, zero external resource requests, initial score 100 and the top-bar GitHub icon link (URL, new-tab target, `rel` and accessible attributes);
2. Day/night switching via buttons and the `N` key, scene transition, UI state and music mood sync;
3. Difficulty selection (cards / arrow keys / number keys), increasing counts and speeds across difficulties, and score-driven dynamic parameters;
4. Starting a game, audio unlock and live output level, `←→` steering and bounds, `↑↓` speed changes and limits;
5. Hitting dinosaurs for +10, misses on other lanes, Star Core +100, obstacle collision −20, invulnerability frames and lane-change dodging, and separate sound-effect records;
6. Dinosaur bestiary (walking Raptor / T-Rex, flying Pterosaur) and random Star Cores mixed into waves;
7. Canyon clearance: every mountain and roadside prop in non-arch chunks lies outside the road edge (minimum |x| ≥ 14.0), the arch keeps clearance over the road, and peaks of at least 54 units exist;
8. Actual spawn counts, dinosaur speeds and threat levels compared between low and high score over the same time window;
9. Pause/resume (keyboard and buttons), frozen time, `M` key and button mute, plus the `M 静音` labels in the HUD, main menu and pause dialog and the `M` badge on the sound button;
10. Dinosaur contact ending the run, result data, new records, background music continuing, `Enter` restart, and best score/preferences persisting across reloads;
11. No uncaught runtime exceptions throughout.

## Local Data and How to Clear It

The game only stores two non-sensitive items in browser `localStorage` (it degrades gracefully when `file://` storage is unavailable):

| Key | Content |
| --- | --- |
| `rift-runner-best-v1` | Best score per difficulty, e.g. `{"easy":320,"medium":890,"hard":345}` |
| `rift-runner-prefs-v1` | Last selected difficulty and day/night theme, e.g. `{"difficulty":"hard","theme":"night"}` |

To clear them, run `localStorage.clear()` in the browser DevTools console and refresh, or clear site data for the page in browser settings.

## Fonts and Licenses

- Chinese display typeface: [Smiley Sans / 得意黑](https://github.com/atelier-anchor/smiley-sans) (Atelier Anchor), SIL Open Font License 1.1. The full font is kept in the repository; the subset covering the actual interface text is embedded as base64 in `styles.css`.
- Numerals and Latin typeface: [Barlow Condensed](https://github.com/jpt/barlow) (Jeremy Tribby), SIL Open Font License 1.1; four weights are embedded in `styles.css`.
- All other code, artwork, music and sound effects are original to this project and generated live; there are no third-party runtime dependencies.
