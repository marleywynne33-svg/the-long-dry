# Plan

Tick items only when tests pass, the game loads with a clean console, and the feature was seen working.

## Milestone 1: Walkabout

### Foundations
- [x] Repo scaffolding: index.html, .nojekyll, package.json, folders, CLAUDE.md, PLAN.md, PROGRESS.md
- [x] Seeded random (xoshiro128**), stateless hashes, state save/restore
- [x] Event bus
- [x] Game clock: 07:00 14 Jan start, 1 real s = 1 game min, speeds paused/1x/5x/20x, drop-to-1x hook, daylight, air temperature
- [x] Fixed-step loop (1/30 s) with interpolation and catch-up cap
- [x] URL params: seed, debug, scenario, mute
- [x] Data loading (browser fetch / Node fs) and data validation
- [x] Version stamp (data/version.json) and pre-commit hook

### World
- [x] Tile + edge world model with levels (only ground used), chunks, rooms, buildings
- [x] Terrain types (all 10 from the spec) in data
- [x] Building templates as data (rooms, doors, windows, furniture, roofs); walls derived from rooms
- [x] Homestead map: one weatherboard house with verandah, yard, fences, gates, shed, tank, windmill, trees, road
- [x] Map validation: unknown ids, furniture overlap, blocked doors, every door reachable

### Movement and interaction
- [x] Player: screen-relative WASD, walk 2.2 / run 4.2 / sneak 1.2 tiles/s, faces the mouse
- [x] Collision: circle vs walls, closed doors, windows, fences, furniture, props, map edge; slide, no sticking, never inside
- [x] Doors and gates: E to open/close, swing away from the opener, blocked if something is in the way
- [x] Footstep events by surface

### Rendering
- [x] Iso projection, camera follow, smooth zoom 0.75x-2.5x on the wheel, high-DPI, crisp output
- [x] Sprite bank (ID lookup, lazy bake per scale, PNG override hook)
- [x] Terrain chunk caches (8x8 tiles), seeded variation, baked soft shadows
- [x] Walls: weatherboard / interior / iron / fences, windows, door frames, corner handling
- [x] Furniture recipes (boxes, cylinders, decals) in all four facings
- [x] Props: gum trees, dead tree, shrubs, tank, windmill (turning), clothes line, woodpile, posts, barriers
- [x] Player sprite: 8 directions; idle, walk, run, sneak (other animations come with Milestone 2)
- [x] Depth sort: topological sort of 3D boxes, correct from every side
- [x] Roofs hide when inside; walls and roofs between camera and player fade to 30%
- [x] Day/night tint, small glow round the player, warm room and window light while power is on

### Interface, audio, Chrome traps
- [x] Main menu (version + commit date), pause menu, settings (audio volumes, mute), controls help
- [x] HUD: time + temperature top centre, hands + movement mode bottom left, message log bottom right, door hint
- [x] Draggable windows that remember position; Esc closes
- [x] Error panel with "copy error"; loading failure message
- [x] Audio after first click: footsteps by surface, doors, gate, wind, cicadas, crickets, UI clicks, menu drone
- [x] Chrome traps: no browser shortcuts, no context menu, auto-pause on blur, resize/DPI, no scroll keys, leave warning

### Debug (?debug=1)
- [x] FPS, entity/chunk/drawable counts; grid, collision, chunk borders, sort order, rooms overlays
- [x] Set time, speed, teleport, open/close all doors

### Verification
- [x] Tests: random, events, time, loop, world build, edges, collision fuzz, doors, depth sort (ray-cast ground truth), sim determinism, data, Math.random ban, JSDoc, DOM-free sim
- [x] Playwright screenshots of scenarios, compared side by side with reference 01 and 02
- [ ] Fresh subagent review against the spec; fix gaps
- [ ] Report with click-by-click PR / merge / Pages steps

## Milestone 2: First blood
## Milestone 3: Scavenger
## Milestone 4: Staying alive
## Milestone 5: The town
## Milestone 6: Holding out
## Milestone 7: The long haul
## Milestone 8: Who you are
## Milestone 9: Wheels
## Milestone 10: Polish
