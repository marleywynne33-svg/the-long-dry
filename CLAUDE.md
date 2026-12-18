# The Long Dry: working notes for Claude

SPEC.md is the source of truth. Re-read the relevant section before each task.
PLAN.md holds the milestone checklist; PROGRESS.md holds done / broken / next / decisions.
The owner is not a programmer: explain in plain language and never ask them to edit code or run commands.

## Run
- Plain static site, no build step. ES modules need http, so `file://` will not work.
- Local server: `npm run serve` (serves the repo root on http://localhost:8080).
- URL parameters: `?seed=abc` fixes randomness, `?debug=1` opens the debug panel,
  `?scenario=<id>` skips the menu and loads a situation from `data/scenarios.json`,
  `?mute=1` silences audio (used by automated screenshots), `?infection=off|low` turns the two
  infections off or makes them a quarter as likely, `?map=homestead` plays the old one-house test map,
  `?load=1` loads that save slot, `?power=N` and `?water=N` fix the day the mains power or water fails in a new game (0: already off).

## Test
- `npm test` runs `node --test "tests/*.test.js"` with no packages.
- Visual check: `node tools/shots.mjs [scenario ...]` drives the real game in headless Chromium
  (pre-installed Playwright) at 1600x900, saves PNGs to `shots/` and fails on console errors.
- Side by side with a reference: `node tools/compare.mjs shots/<file>.png reference/<file>.png out.png`.
- Milestone 5: `node tools/playthrough5.mjs` (nine play-throughs: walk Pryor to Main Street, search the supermarket,
  crowbar a locked door, save and reopen the browser, export and import, permadeath on and off, the map, every kind of
  building), `node tools/m5shots.mjs` (pictures beside references 18, 19, 20), `node tools/perf5.mjs [frames hitch load memory]`,
  `node tools/checktown.mjs [map] [seed]` (lints a map), `node tools/gen/all.mjs` (rewrites furniture, walls, buildings,
  `data/maps/carrow.json` and the loot tables from the generators in `tools/gen`; the JSON is what the game reads).
- Play-throughs: `node tools/playthrough.mjs` (Milestone 2), `node tools/playthrough3.mjs` (Milestone 3,
  about 15 minutes) and `node tools/playthrough4.mjs` (Milestone 4, about 4 minutes);
  `node tools/m3shots.mjs` (references 09, 10, 12), `node tools/m4shots.mjs` (14, 15, 16); `node tools/lootreport.mjs`.
- Milestone 6: `node tools/playthrough6.mjs` (seven play-throughs: dismantle and barricade, two zombies break a window, read a book,
  build, the power and water fail with a generator, a campfire and boiling, a night with a lit window), `node tools/playthrough8.mjs [seed] [lastDay]`
  (the scripted week: a bot plays by keys and clicks from a new game, skipping only idle time with the real-simulation skip in
  `src/debug/skip.js`; writes `shots/week8_report.txt`), `node tools/m6shots.mjs` (pictures beside references 26 to 30),
  `node tools/siegeperf.mjs` (150 zombies against a barricaded house), `node tools/crowdperf.mjs`.
- A task is done only when tests pass, the game loads with a clean console, and you have looked at a screenshot.

## Folder map
- `index.html`: entry. `src/main.js`: boots data, sim, renderer, UI.
- `src/core`: loop, event bus, seeded random, game clock, URL params, data loading.
- `src/world`: tile/edge world model, building templates, map builder, collision, doors, queries.
- `src/entities`: player (later zombies). `src/ai`: zombie brains (Milestone 2+).
- `src/systems`: the simulation (`sim.js` creates and steps it), player control, interaction.
- `src/render`: iso projection, camera, depth sort, sprite bank, drawing of terrain, walls, furniture,
  props, characters, roofs, lighting, fading; `renderer.js` orchestrates a frame.
- `src/ui`: input, HUD, menus, windows, error panel, styles. `src/audio`: Web Audio synthesis.
- `src/entities/items.js`: item instances. Containers, loot, carrying, timed actions, commands, throwing and
  the torch are in `src/systems` (see ARCHITECTURE.md); icons in `src/render/icon*.js`.
- Milestone 4 body systems are in `src/systems` (needs, heat, condition, wounds, protection, firstaid,
  illness, sleep, spoil, water, pastime); the health window is `src/ui/healthwin.js`, the sleep panel
  `src/ui/sleepui.js`; body sounds `src/audio/body.js` (see ARCHITECTURE.md, The body).
- `src/save`: settings in localStorage (`settings.js`); game saves (Milestone 5: `snapshot.js`, `format.js`,
  `saves.js`, `autosave.js`, `store.js`, `idbstore.js`, see ARCHITECTURE.md, Saving). `src/debug`: overlay and panel.
- `src/world/chunks.js`: the 32 x 32 chunk grid, the 5 x 5 simulation window and per-chunk buckets.
- Milestone 5 also: `src/ai/lod.js` (dormant zombies), `src/systems/{explore,spawntown}.js`, `src/world/{mirror,names}.js`,
  `src/render/mapdraw.js`, `src/ui/{mapscreen,mainmenu,menupanels}.js`, `src/debug/worldtools.js`, `tools/gen/*.mjs`.
- Milestone 6 (see ARCHITECTURE.md, Holding out): `src/systems/{skills,books,barricade,dismantle,crafting,traps,building,utilities,schedule,weather,radio,fire,generator,fuelpump,pressure}.js`,
  `src/world/{bars,structs,removal}.js`, `src/ui/{skillswin,makewin,placing}.js`, `src/render/{bardraw,ghostdraw,trapdraw,firedraw}.js`,
  `src/debug/{skip,m6tools}.js`, `data/{skills,barricades,dismantle,crafting,buildables,utilities,pressure}.json`.
- `data/`: every balance number and definition (JSON). `data/manifest.json` lists what the browser loads.
- `tests/`: node:test files. `tools/`: dev server, screenshots, compare, version stamp.
- `reference/`: concept images. Direction only, never loaded by the game.

## Conventions
- Simulation (`core`, `world`, `entities`, `ai`, `systems`) never touches DOM, window or canvas. Rendering only reads state.
- Fixed step 1/30 s, render interpolates (`prevX/prevY`). Catch-up capped (see `data/engine.json`).
- `Math.random` is banned in `src/` except `src/audio`. Use `src/core/random.js` (sim RNG) or
  `hash2/hashFloat` (stateless, for visuals). A test enforces this.
- Systems talk through the event bus (`sim.bus`). UI and audio subscribe; they never reach into systems.
- Balance numbers live in `data/`. JSDoc on every exported function (a test checks). One job per file, aim < 300 lines.
- World axes: x goes down-right on screen (east), y goes down-left (south). North is up-right.
  Tile (x,y) covers [x,x+1]x[y,y+1]. Edge `N` of a tile is its y=ty side, edge `W` its x=tx side.
- Projection: u = (x-y)*32, v = (x+y)*16 - z*32 (world px at zoom 1). View direction is (1,1,1).
- Sprites are looked up by ID in the sprite bank, so a PNG can replace any of them later.
- Australian English in all player-facing text. Dry, quiet tone; no jokes in warnings.

## Gotchas
- Depth order is a topological sort of 3D boxes (`src/render/depthsort.js`), not a tile walk.
  Keep sort boxes slightly inside collision boxes so touching objects stay separable.
- Do not bind Ctrl/Meta/Alt combos or F5. Space must not click a focused button: blur after clicks.
- Audio context is created on the first click or key press only.
- Bump `version` in package.json for each milestone; the pre-commit hook runs `tools/stamp-version.mjs`
  so `data/version.json` (shown on the main menu) and `src/core/build.js` carry the commit date; the
  game compares the two at start-up and refreshes a stale browser copy (`src/ui/fresh.js`).
  The hook lives in `.git/hooks`, which a fresh clone lacks: run `npm run hooks` once after cloning.
- GitHub Pages serves from `main`, root folder; all paths must stay relative. `.nojekyll` must stay.

## Tools (in `.claude/skills/`, loaded at session start)
- **webapp-testing**: after gameplay changes, load the game, check the console for errors and take a screenshot.
  Python Playwright is not installed here: use the Node Playwright the tools already use (`node tools/shots.mjs <scenario>`).
- **frontend-design**: only for menus, the HUD and inventory screens. Keep the game's existing visual style (ignore its push for a new look).
- **feature-dev**: only for big systems (saves, zombie AI, map). Ask the owner first, because it uses more tokens.
- **ponytail**: use for code changes, but not for game feel (hit reactions, sound, screen shake, animation).
