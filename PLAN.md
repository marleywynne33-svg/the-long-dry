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
- [x] Fresh subagent review against the spec; fix gaps
- [x] Report with click-by-click PR / merge / Pages steps

## Milestone 2: First blood

Details and numbers: MILESTONE2.md (wins over SPEC.md). Seconds are simulation seconds at 1x.

### Phase A: clear the known problems
- [x] No faint lines between ground tiles at any zoom 0.75x-2.5x
- [x] Walls and fences cached as pictures, fading still works
- [x] Stress test: 150 moving placeholders, frame times before and after

### Phase B: zombies and senses
- [x] Zombie data (health, speeds, radius, attack timings, damage, max 4 attackers) and seeded looks
- [x] Spawning: 12 outdoors, at least 20 m from the start, no respawn, `?zombies=N`
- [x] State machine: idle, wander, investigate, chase, attack, bash, feed, stunned, down, dead; table in ARCHITECTURE.md
- [x] Zombie sight: 110 degree cone, 14 m day / 8 m night blended; walls, closed doors, shed, tank, trunks block
- [x] Detection meter with distance formula, movement multipliers, saltbush cover, thresholds, decay, touch
- [x] Last known position search (6 m, 30-90 s), then wander
- [x] Player sight: 120 degree cone to the mouse, 20 m / 6 m, 2 m all round; unseen zombies hidden with 0.2 s fade
- [x] Ground outside the view dimmed a little; ripple and log line for unseen noises nearby
- [x] Drop to 1x when a zombie comes into view
- [x] Noise events with radii, x0.6 per wall or closed door, newer louder replaces, chasers ignore noise
- [x] Shout (Q), alert cry once per 30 s, idle groans (sound only)

### Phase C: getting around
- [x] A* on tiles respecting edge walls, doors, gates and furniture; no corner cutting; budget per step
- [x] Straight steering when clear; chase repath every 0.5 s; stuck detection (2 s), repath, give up
- [x] Separation: no stacking, no jitter, no sticking on corners or frames
- [x] Barrier health (interior door 60, exterior 120, gate 80, window 30); bashing 10 per 1.2 s, shake, damage marks
- [x] Broken doors stay broken; broken windows climbable in 2 s, hittable while climbing

### Phase D: fighting
- [x] Cricket bat on the verandah, fence picket by the woodpile; E swaps; punch when empty-handed
- [x] Attacks per the weapons table: wind-up, 0.1 s active strike, recover, arc, reach, targets, durability
- [x] Head hits (10%, double), stagger 0.5 s, knockdown 2.5-4 s, knockback never through walls
- [x] Shove and stomp on F
- [x] Stamina rules (run cost, recovery, under 20 half damage, overdraft 1.5x time, can't run under 5 until 20)
- [x] Zombie attack: wind-up 0.6 s with rearing pose and red ring, strike 0.15 s, cooldown 1 s, 8-14 damage, max 4
- [x] Combat feel: 60 ms hit pause, white flash, blood mark, weapon sounds, screen shake (setting), whoosh
- [x] Animations: player and zombie poses from reference 07, any direction, blended

### Phase E: health and death
- [x] Health 0-100; under 30: 85% speed and darkened screen edge
- [x] Drag down by 3+ in contact for 1.5 s; down: 1.5x damage, no attacks, F shoves off, 1.5 s to stand
- [x] Death: animation, zombies feed, 2 s fade, death screen (cause, time, distance, kills, hits, last five events)
- [x] Try again (same seed), New seed, Main menu; everything resets cleanly
- [x] HUD: health and stamina bottom centre, weapon and condition bottom left

### Phase F: polish and proof
- [x] Sounds: groan, alert cry, bashing, door breaking, glass, whoosh, impacts per weapon, grunt, breathing, heartbeat, body fall; positional and muffled
- [x] Debug overlays (sight cones, detection, noise circles, paths, states); spawn at cursor, kill all, god mode
- [x] Scenarios m2_sneak, m2_lure, m2_duel, m2_horde8, m2_door_bash, m2_night, m2_stress150
- [x] Tests for everything listed under "Proof required"
- [x] Seven browser play-throughs with screenshots; compare with references 05 and 08
- [x] 150 zombies performance numbers; fresh subagent review; IDEAS.md; report

## Milestone 3: Scavenger

Details and numbers: MILESTONE3.md (wins over SPEC.md). Seconds are simulation seconds at 1x.

### A. Tidy up
- [x] Fallen bodies never lie across furniture

### B. Items
- [x] 93 items in data (id, name, category, weight, condition, stack limit, uses, spoil time, tags, sprite ID, nutrition and water for food and drink)
- [x] A distinct drawn icon for every item; look-alikes (boxes, packets, cans) easy to tell apart
- [x] Item instances with condition and uses; stacking (nails 100, small food and medical 10)

### C. Containers and loot
- [x] Containers: every cupboard, drawer unit, fridge, wardrobe, shelf, workbench, drum, bin, letterbox; zombie bodies (0-2 small items); the floor of each tile
- [x] Capacities (drawer 8, cupboard 20, fridge 30, wardrobe 30, shelf 15, workbench 25, drum 30, bin 40, letterbox 2)
- [x] Loot tables per room type; 0-5 items; about 1 in 5 empty; seed + container id; any search order gives the same result
- [x] Scarcity (plentiful 1.5, normal 1, scarce 0.5; `?loot=`), guarantees, persistence, "searched" marker
- [x] Reach 1.6 m with no wall or glass between

### D. Inventory windows
- [x] I or Tab: yours left, container and floor right; drag and drop, double-click, Shift-click, Take all
- [x] Sort (name, weight, category), filter by category, tooltips; clear messages (empty, full, too heavy, out of reach)
- [x] Game keeps running; clicks on windows never swing; WASD works; walking off closes the container panel; Esc order

### E. Right-click menu and timed actions
- [x] Right-click containers, items, floor, doors, windows, bodies; greyed actions with reasons; E does the most obvious action
- [x] Timed actions with a progress bar over your head; queue; cancel on move, damage, attack, shove or Esc; nothing lost or copied
- [x] A zombie coming into view drops speed to 1x and warns, without cancelling; searching 3 m noise, knife on a tin 6 m

### F. Eating, drinking, weight, bags, weapons
- [x] Tins need an opener (4 s) or knife (8 s); serves (bottles 3); empty cans and bottles; nutrition and water stored
- [x] Slots and bags (fanny 1, shopping 3, backpack 6, duffel 8); start in work shirt, jeans and boots
- [x] Load stages with HUD words; over 150% cannot pick up
- [x] Hammer, crowbar, axe, shovel, steel pipe, kitchen knife, machete per the table

### G. Throwing and the torch
- [x] G: hold to aim (arc and landing ring), release; bottle smashes (14 m), can clatters (10 m); walls stop it
- [x] T: torch in off hand or on belt; night view 14 m; detected from 14 m; 360 s battery; flicker under 10%; batteries refill

### H. Proof
- [x] Debug: spawn any item, show a container's contents, refill containers, loot report over 1000 seeds
- [x] Scenarios m3_loot, m3_overloaded, m3_interrupt, m3_lure_throw, m3_night_torch, m3_kitchen
- [x] Tests for everything listed under "Proof required"
- [x] Eight browser play-throughs with screenshots; compare with references 09, 10 and 12
- [x] Frame time with inventory open and 150 zombies; fresh subagent review; IDEAS.md; report

## Milestone 4: Staying alive

Details and numbers: MILESTONE4.md (wins over SPEC.md). "Per hour" is per game hour (60 simulation seconds).

### A. Tidy up
- [x] Picking up a weapon with E takes 0.8 s in total
- [x] Plentiful: up to 8 stacks per container, so loot is about 1.5 times normal

### B. Needs
- [x] Thirst, hunger, tiredness, heat, stress, boredom, pain: rates, stages at 25/50/70/90, effects
- [x] Speed penalties multiply (with load), never below x0.35; drop to 1x at a need's last stage
- [x] Heat from sun, clothing, exertion and cooling; splashing water; thirst x1.5 / x2

### C. Food, water and spoilage
- [x] New hunger and thirst values; fresh, stale, rotten; fridge x5 with power; food sickness
- [x] Taps (kitchen, bathroom, laundry), the tank, the creek: drink, fill a bottle, splash; creek can make you sick
- [x] Balance check test

### D. Wounds and clothing
- [x] Condition and blood replace the health bar; words; death at 0; low blood dims the view
- [x] Hit type and location odds; fractures when dragged down; wound table; neck bleeds double
- [x] Clothing blocks (bites at half), wears 10 per block, warmth; tear clothing into rags

### E. First aid and illness
- [x] Health window (H): body with 11 parts, wounds with state and buttons, how you feel
- [x] Bandage, rag, strips, disinfect, stitch, splint (or picket/plank + 2 rags), painkillers, antibiotics
- [x] Bacterial infection and zombie infection, the same words; `?infection=off|low`

### F. Sleep
- [x] Sleep on a bed or couch (refusals say why), collapse at 100; 20x, darkened; wake reasons

### G. Interface, sound and death
- [x] Need icons top right (shape, colour, dots, words, hover cause and cure); condition words and stamina bottom centre
- [x] Log warnings when a stage changes; death causes with the last five events
- [x] Sounds: drinking, eating, tearing, bandaging, a wince, coughing, snoring; limp, hunch, lying asleep

### H. Proof
- [x] Debug: set needs, add wounds, force infections, skip hours, age an item; scenarios m4_*
- [x] Tests for everything under "Proof required"; eight play-throughs; compare with 14, 15, 16
- [x] Frame time with 150 zombies and all needs running; fresh subagent review; IDEAS.md; report

## Milestone 5: The town

Details and numbers: MILESTONE5.md (wins over SPEC.md). Reference images 17 to 24 (25 did not arrive).

### A. World in chunks
- [x] Map composed of blocks: the town map stamps the Pryor place at (0,192) unchanged (tile-for-tile test against the homestead map)
- [x] Chunk buckets (drawables, containers, lights, zombie tiers); speed and memory measured on a full-size dummy map before any art
- [x] Pryor link road meets Carrow Creek Road with a bend outside the block

### B. Saving and loading
- [x] Everything saved; load = rebuild from seed, then overlay; identical next 1,000 steps (test written first)
- [x] IndexedDB, 3 slots, versioned with migration, checksum, full write before replace, backup used if damaged
- [x] Autosave (3 game hours, sleep and wake, tab hidden or closed), "Saved" note, export and import, storage messages
- [x] Permadeath per game (F6, F9, death)

### C. Building templates and roads
- [x] Templates for every building kind, six or more house designs (mirrored, recoloured), signs, roofs, new furniture
- [x] Locked exterior doors, "Locked" in the menu, crowbar 8 s with 12 m noise
- [x] Roads (sealed and dirt), footpaths, railway

### D. The town
- [x] Ten town-centre buildings and 30 houses on the brief's coordinates, no overlaps, every door reachable

### E. Farms, outskirts and bush
- [x] Seven farms, silos, rail siding, caravan park, footy oval, cemetery, tip, dry creek with waterholes, yards, trees, bushland

### F. Loot and zombies across the map
- [x] Sixteen loot tables; guarantees over 200 seeds; food ages from the start of the game
- [x] About 250 zombies by district; full simulation in 5 x 5 chunks, cheap drift outside; none lost, copied or in a wall

### G. Map screen and menus
- [x] Map (M): turned to the view, compass, fog, names when near, no zombies, drag and zoom, markers
- [x] Main menu (Continue, New game, Load, Import, Settings), new game options, pause Save and Save and quit

### H. Proof
- [x] Debug tools and m5 scenarios; tests; eight play-throughs; visual check against 18, 19, 20; speed and memory; review; report

## Milestone 6: Holding out

Details and numbers: MILESTONE6.md (wins over SPEC.md). Reference images 25 to 30. Upper floors are NOT in this milestone (see 6B).

### A. Tidy up
- [x] Shop signs readable from the street; parked cars with wheels, bonnet, boot, windscreen, lights, shadow; ute with a tray
- [x] Crowd frame rate (150 zombies in view) profiled, aim 55 fps; walking into new ground under 35 ms
- [x] School, hall, servo and farm shed compared with 25 and improved
- [x] Menus fit and scroll at 1920x1080, 1366x768, 1093x614, 1024x600; Esc closes the New game and Load panels; log never covers Condition and Stamina; death screen fits

### B. Skills and books
- [x] Skills window (K), eight skills with XP and effects, log line and sound on a new level (Carpentry and Electrical XP are earned by the later phases that add what earns it)
- [x] Eight books, reading rules, XP doubling, old skill books migrate; Carpentry book guaranteed in hardware and school

### C. Barricades
- [x] Planks, sheet metal, tarp on windows and doors from either side; hit points; 2-attacker limit; removal; every state in 26 readable

### D. Dismantling, materials and crafting
- [x] Dismantle furniture; materials counted from hands, bags and the floor within 2 m; guarantees in hardware, farm sheds, Pryor shed
- [x] Craft tab with six recipes and the new weapons

### E. Building
- [x] Build tab with ghost placement; seven structures; built edges block movement, sight and paths; saved as changes

### F. Power and water fail
- [x] Seeded failure days, radio warnings, tanks with volume, storms, rain collectors, campfire boiling, generator and fuel, hand pump

### G. Pressure
- [x] Lit windows and campfires draw zombies at night; nightly passers-by from existing zombies; wake-ups with direction; death summary additions

### H. Proof
- [x] `?power=N&water=N`, debug tools, tests, eight play-throughs including a scripted week (reached day 8 on the tenth try), performance with 150 zombies against a barricaded house, review, 0.5.0 fixture and migration

## Milestone 6B: Upstairs

Details and numbers: MILESTONE6B.md (wins over SPEC.md). Reference images 31 to 34. Ground (0) and upper (1) floors only. Version 0.6.5.

### A. Carry-over fixes
- [x] Tall fence recipe (3 planks, 6 nails, 8 s, 100 hp, 1.8 m, blocks sight and movement), drawn taller; low fence still sees over
- [x] Play-through 3 passes on its first pass (no timing sensitivity)
- [x] Main Street cars and shop signs checked from a normal view; nothing cut off

### B. Floors, stairs and the world model
- [ ] Two levels; everything placed has a level; people have a level and a height that eases on stairs
- [ ] Stairs (1.2 m x 3 m, 7 treads, 2.7 m), stairwell hole with a rail, clear space at both ends
- [ ] Collision, sight, noise and A* by level; stairs as links; never inside the hole; tests

### C. Seeing floors
- [ ] Outside: both storeys and roof; upstairs: roof and ceiling hidden, ground floor as a plain block; downstairs: upper floor hidden, fades in on the stairs
- [ ] Floor indicator; sight between floors only through a stairwell within 3 m; depth order on both floors
- [ ] Map screen per floor (Page Up / Page Down, buttons), explored ground and markers per floor

### D. Buildings
- [ ] Upper floors for house designs B, D, F, farmhouse B, the hotel, the Foodmart, the hardware loft, the school block (generators in tools/gen)
- [ ] Ground floors unchanged (test); stairs only on 0.6.0 empty floor; roofs over the upper floor
- [ ] Suitcase, storeroom table, hardware loft at 60%, Home Carpentry 3-4 guarantee; 15% of indoor zombies upstairs; Pryor start unchanged

### E. Moving, hearing and zombies on stairs
- [ ] Stair speeds, stair footsteps, sound through floors and stairwells
- [ ] Zombies follow up and down, search upstairs, queue on stairs, at most 2 attack at the top
- [ ] Shove on stairs knocks the ones below; swings 20% slower on the move; no drag-down on stairs

### F. Windows, rope and falls
- [ ] Upper windows open to look out; zombies below see a lit one
- [ ] Rope: tie 4 s, down 6 s, up 10 s, untie 3 s; drawn down the wall
- [ ] Jump with a warning: 25-40 condition, 1 in 3 fracture, 15 m noise, 2 s stagger

### G. Barricading and building upstairs
- [ ] Stair barricade (3 planks at the top, +80 hp each), from upstairs only, refusing one that traps you
- [ ] Build, craft and dismantle on either floor; ghost reasons; outdoor-only structures
- [ ] Generator powers both floors; utilities upstairs; lit upstairs windows draw from 25 m

### H. Saving
- [ ] Format raised with a migration; two-part fingerprint; real 0.6.0 fixture; everything mid-way identical for 1,000 steps

### I. Proof
- [ ] Debug tools (floor teleport, stairs and floor ids, group on a floor, give rope)
- [ ] Tests from the brief; seven browser play-throughs; the scripted week, version 2
- [ ] Performance (150 round a two-storey house, 250 across the town); fresh review; fixes; report

## Milestone 7: The long haul
## Milestone 8: Who you are
## Milestone 9: Wheels
## Milestone 10: Polish
