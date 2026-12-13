# Plan

Tick items only when tests pass, the game loads with a clean console, and the feature was seen working.

## Milestone 1: Walkabout

### Foundations
- [ ] Repo scaffolding: index.html, .nojekyll, package.json, folders, CLAUDE.md, PLAN.md, PROGRESS.md
- [ ] Seeded random (xoshiro128**), stateless hashes, state save/restore
- [ ] Event bus
- [ ] Game clock: 07:00 14 Jan start, 1 real s = 1 game min, speeds paused/1x/5x/20x, drop-to-1x hook, daylight, air temperature
- [ ] Fixed-step loop (1/30 s) with interpolation and catch-up cap
- [ ] URL params: seed, debug, scenario, mute
- [ ] Data loading (browser fetch / Node fs) and data validation
- [ ] Version stamp (data/version.json) and pre-commit hook

### World
- [ ] Tile + edge world model with levels (only ground used), chunks, rooms, buildings
- [ ] Terrain types (all 10 from the spec) in data
- [ ] Building templates as data (rooms, doors, windows, furniture, roofs); walls derived from rooms
- [ ] Homestead map: one weatherboard house with verandah, yard, fences, gates, shed, tank, windmill, trees, road
- [ ] Map validation: unknown ids, furniture overlap, blocked doors, every door reachable

### Movement and interaction
- [ ] Player: screen-relative WASD, walk 2.2 / run 4.2 / sneak 1.2 tiles/s, faces the mouse
- [ ] Collision: circle vs walls, closed doors, windows, fences, furniture, props, map edge; slide, no sticking, never inside
- [ ] Doors and gates: E to open/close, swing away from the opener, blocked if something is in the way
- [ ] Footstep events by surface

### Rendering
- [ ] Iso projection, camera follow, smooth zoom 0.75x-2.5x on the wheel, high-DPI, crisp output
- [ ] Sprite bank (ID lookup, lazy bake per scale, PNG override hook)
- [ ] Terrain chunk caches (8x8 tiles), seeded variation, baked soft shadows
- [ ] Walls: weatherboard / interior / iron / fences, windows, door frames, corner handling
- [ ] Furniture recipes (boxes, cylinders, decals) in all four facings
- [ ] Props: gum trees, dead tree, shrubs, tank, windmill (turning), clothes line, woodpile, posts, barriers
- [ ] Player sprite: 8 directions; idle, walk, run, sneak (other animations come with Milestone 2)
- [ ] Depth sort: topological sort of 3D boxes, correct from every side
- [ ] Roofs hide when inside; walls and roofs between camera and player fade to 30%
- [ ] Day/night tint, small glow round the player, warm room and window light while power is on

### Interface, audio, Chrome traps
- [ ] Main menu (version + commit date), pause menu, settings (audio volumes, mute), controls help
- [ ] HUD: time + temperature top centre, hands + movement mode bottom left, message log bottom right, door hint
- [ ] Draggable windows that remember position; Esc closes
- [ ] Error panel with "copy error"; loading failure message
- [ ] Audio after first click: footsteps by surface, doors, gate, wind, cicadas, crickets, UI clicks, menu drone
- [ ] Chrome traps: no browser shortcuts, no context menu, auto-pause on blur, resize/DPI, no scroll keys, leave warning

### Debug (?debug=1)
- [ ] FPS, entity/chunk/drawable counts; grid, collision, chunk borders, sort order, rooms overlays
- [ ] Set time, speed, teleport, open/close all doors

### Verification
- [ ] Tests: random, events, time, loop, world build, edges, collision fuzz, doors, depth sort (ray-cast ground truth), sim determinism, data, Math.random ban, JSDoc, DOM-free sim
- [ ] Playwright screenshots of scenarios, compared side by side with reference 01 and 02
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
