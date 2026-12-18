# THE LONG DRY: complete build specification

## FIRST ACTION

Save this entire message, word for word, to `SPEC.md` in the repository root and commit it. It is the source of truth. Re-read the relevant sections before each task, because your memory of this message will fade as the session grows.

Then write `CLAUDE.md` (under 100 lines: how to run, how to test, folder map, conventions, gotchas), `PLAN.md` (Milestone 1 broken into checkable tasks, later milestones as headings) and `PROGRESS.md` (done, broken, next, decisions made). Then build Milestone 1 without waiting for approval.

Be ambitious within each milestone: handle empty states, error states and edge cases, not just the happy path. Do not work ahead into later milestones.

---

## REFERENCE IMAGES

The repository holds four concept images. Move them into `reference/`, open and look at every one before writing any drawing or interface code. If any are missing, stop and tell me.

| File | Match this |
|---|---|
| `01_gameplay_day.png` | camera angle, scale, colours, see-through near walls, HUD layout |
| `02_gameplay_night.png` | darkness, torch cone, small glow around the player |
| `03_inventory_and_health.png` | window style, item lists, body diagram |
| `04_style_sheet.png` | palette, character shapes, tiles, props |

They set the direction and the minimum quality. Improve on the detail (animation, texture, shading) but keep the look. Draw everything in code; do not use these images as game assets. Where an image and the written spec disagree, the spec wins (for example, unseen zombies are not drawn, even though the images show them all).

Whenever you finish visual work, screenshot the game in the same situation at 1600x900, compare it side by side with the reference, list the differences, fix them and repeat. Show me both.

---

## 1. Context you cannot get from the repo

- I am not a programmer. Explain things in plain language. Never ask me to edit code or run terminal commands.
- I use Claude Code on the web in Chrome. I have no game engine and nothing installed locally.
- The game must run in desktop Chrome from a GitHub Pages link.
- I test by playing. Your report at the end of each milestone must tell me exactly what to click and what should happen.
- This is a new, standalone, original game. Do not copy any existing game's names, art, map, text, UI layout or audio.

## 2. Technical rules

- Plain HTML, CSS and JavaScript (ES modules) with Canvas 2D. No framework, no bundler, no build step, no CDN, no runtime dependencies. All paths relative, so it works from a Pages subfolder.
- `index.html` at the root. Code in `src/`, data in `data/` (JSON), tests in `tests/`, tools in `tools/`.
- Folders in `src/`: `core` (loop, events, random, time), `world`, `entities`, `ai`, `systems`, `render`, `ui`, `audio`, `save`, `debug`.
- JSDoc types on all exported functions. One job per file, aim for under 300 lines.
- **Simulation never touches the DOM or canvas**, so it runs under Node. Rendering only reads state.
- Fixed simulation step of 1/30 s with render interpolation. Cap catch-up at 5 steps per frame.
- One seeded random generator for all gameplay randomness. `Math.random` is banned in `src/` outside audio noise.
- Systems talk through an event bus.
- All balance numbers live in `data/`, never buried in code. The numbers in this spec are starting values; put them there.
- Target 60 fps with 150 active zombies; stay playable at 300. Off-screen zombies update at lower frequency. Cache static tiles to offscreen canvases per chunk. No per-frame allocations in hot loops.
- Show a readable on-screen error panel for uncaught errors, with a "copy error" button so I can paste it to you.

### Chrome traps (handle all of these)
- Do not bind Ctrl, F5 or any browser shortcut (Ctrl+W closes the tab).
- Suppress the context menu over the canvas.
- Audio starts only after the first click.
- Auto-pause when the tab is hidden or loses focus, and clear held keys.
- Handle window resize and high-DPI screens. Keep pixel art crisp.
- Stop the page scrolling on Space and arrow keys.
- Warn before closing the tab with unsaved progress.

## 3. Verification (required)

- `npm test` runs `node --test` with no packages needed. Cover time, needs, damage, infection, inventory weight, loot, pathfinding, line of sight, noise, crafting and save round-trip.
- For visuals, drive the real game in headless Chromium with Playwright as a development-only tool. Check for an already installed browser first. Take screenshots, look at them, and check the console has no errors. If you cannot get a browser working, tell me plainly and do not claim the visuals are verified.
- Add `?seed=`, `?debug=1` and `?scenario=` URL parameters so any situation can be reproduced.
- A task is done only when tests pass, the game loads with a clean console and you have seen the feature working. Show me the command output and screenshots as evidence.
- At the end of each milestone, have a fresh subagent review the work against this spec and report gaps that affect correctness or play. Fix them.

## 4. Git and publishing

- Small commits with clear messages. Push often.
- Add `.nojekyll`. At the end of Milestone 1, give me click-by-click steps to create the pull request, merge it and turn on GitHub Pages (deploy from `main`, root folder), and tell me the URL to expect.
- Show the version and commit date on the main menu so I can tell whether the live page has updated.

---

# GAME DESIGN

## 5. Pitch

An isometric zombie survival simulation set in **Carrow Creek**, a fictional Australian country town in its fourth year of drought. The outbreak has happened. No rescue is coming. Survive as long as you can. There is no win screen; death shows how long you lasted, what killed you, distance walked, zombies put down, hits taken, injuries and skills, and the last five events with clock times.

**Priorities, in order:** tension, consequences, systems over scripts, readability. One zombie is manageable, three are dangerous, eight mean run. Every death must be traceable to something the player could have noticed.

**Tone:** dry, quiet, understated. Australian English. No jokes in warnings or injury text. Violence is readable but not gory: small blood marks, no dismemberment.

## 6. World, time and space

- Grid of tiles, 1 tile = 1 metre. Isometric 2:1 diamonds, 64x32 px at 1x zoom. Zoom 0.75x to 2.5x on the mouse wheel.
- Map 320x320 tiles in 32x32 chunks. Simulate 5x5 chunks around the player in full; the rest abstractly.
- Data model supports floors -1 to 2. Only ground floor until Milestone 6; Milestone 6B adds the upper floor (level 1) and stairs (MILESTONE6B.md).
- Walls, doors, windows and fences sit on tile edges. Furniture occupies tiles.
- Depth sorting must be correct from every side. Roofs hide when you are inside. Walls between the camera and you fade to 30% opacity.
- 1 real second = 1 game minute (a day lasts 24 real minutes). Start at 07:00 on 14 January, high summer.
- Speeds: paused, 1x, 5x, 20x. Drop to 1x when a zombie is seen, you are hurt, or a need turns critical.

## 7. Art direction (all generated by code)

Palette: bleached grass `#b9a66a`, red dirt `#a4522d`, bitumen `#3d3b39`, iron roof `#9aa3a6`, timber `#7a5534`, gum leaf `#6f7f5a`, water `#3f6f7a`, night `#0d1830`, danger `#d1432f`, safe `#7fa65a`.

- Draw sprites procedurally to offscreen canvases at load, with seeded variation. Look everything up by sprite ID so any image can later be swapped for a PNG.
- Characters about 58 px tall (a 1.8 m person at 1x zoom; changed from 48 px after Milestone 1), 8 directions. Animations: idle, walk, run, sneak, swing, shove, stagger, fall, lie, die.
- Zombies vary in clothing, hair, skin tone, posture and gait, and must be distinguishable from the player at a glance (hunched, uneven walk).
- Terrain: dirt, dry grass, bitumen, gravel, concrete, floorboards, carpet, lino, creek bed, water.
- Props: beds, couches, tables, chairs, fridges, stoves, sinks, cupboards, wardrobes, shelves, counters, toilets, sheds, rainwater tanks, windmills, fences, gum trees, dead trees, shrubs, rubbish.
- Lighting: smooth day and night tint, warm window light while power is on, torch cone, soft shadows under objects, heat shimmer at midday (can be switched off).

## 8. Sound (synthesised with Web Audio)

Footsteps by surface, door open and close, locked rattle, window smash, melee whoosh and impact, zombie idle groan, alert cry and banging, heartbeat at high stress, wind, cicadas by day, crickets by night, rain, generator hum, UI clicks. Positional volume and panning, muffled through walls. Separate volume sliders and mute. No music except a short, sparse menu drone.

## 9. Controls (rebindable)

| Action | Key |
|---|---|
| Move | WASD |
| Run | Shift |
| Sneak (toggle) | C |
| Face and aim | Mouse |
| Attack | Left click |
| Context menu | Right click |
| Shove or stomp | F |
| Shout | Q |
| Throw a lure (hold to aim) | G |
| Torch on or off | T |
| Interact | E |
| Inventory | I or Tab |
| Health | H |
| Crafting | B |
| Skills | K |
| Map | M |
| Pause | Space |
| Speed | 1, 2, 3 |
| Quicksave / quickload | F6 / F9 |
| Close window or pause menu | Esc |

WASD is relative to the screen: W moves up the screen.

Speeds in tiles per second: sneak 1.2, walk 2.2, run 4.2. Zombie walk 1.1, chase 2.0. Injuries, load and exhaustion reduce your speed.

## 10. Needs (each 0 to 100, with four named stages, an icon and a tooltip saying cause and cure)

MILESTONE4.md holds the exact numbers and wins over this section. Stages start at 25, 50, 70 and 90.

| Need | Rise per game hour | Effect at worst |
|---|---|---|
| Thirst | 4; x1.5 when hot (heat 25+), x2 when very hot (50+) or running | condition loss, then death |
| Hunger | 2.5 | weaker swings, no healing, condition loss |
| Tiredness | 5 while awake | shorter sight, slower actions, collapse into sleep at 100 |
| Heat | sun + clothing + exertion - cooling | slower stamina recovery, slower, then heat stroke |
| Stress | +1/s while chased in view, +15 when hit; falls when safe | weaker swings, heartbeat, no sleep at 90 |
| Boredom | 2 indoors and idle | feeds stress; reading or cards relieve it |
| Pain | from wounds | slow actions, slower, no sleep |

- **Stamina** 0 to 100: running costs 6/s, a swing 4 to 14; recovers 8/s still, 4/s walking. Below 20, damage halves. An attack that costs more than you have still happens but takes 1.5 times as long. Under 5 you cannot run again until you reach 20.
- **Heat** (the body-temperature need): sun (air over 30 degrees, less in shade or indoors), the warmth of clothing worn, running, fighting and carrying too much heat you; shade, indoors and night cool you; splashing water at a tap, tank or trough cools you at once. Summer days 38 to 44 degrees C.
- **Sleep:** on a bed (tiredness -12 per hour), a couch (-9) or the floor after collapsing (-6), at 20x with the screen darkened. Needs no zombie in view, pain under 70 and stress under 90. A noise louder than a walk, being hurt, being rested or Esc wakes you.
- **Food and water** have hunger and thirst values and spoil (fresh, stale, rotten; a fridge with power slows it five times). Taps, the tank and the creek give water; creek water can make you sick.

## 11. Health and injuries

MILESTONE4.md holds the exact numbers and wins over this section.

- Body parts: head, neck, torso, left and right arm, hand, leg, foot (11). A body diagram shows each.
- Hidden **condition** and **blood** (0 to 100), shown only as words: Healthy, Hurt, Badly hurt, Critical, from the lower of the two. Either at 0 kills you. They replace the Milestone 2 health bar.
- Wounds: scratch, laceration, bite, fracture, burn. Each has condition lost at once, bleeding, pain, the time bleeding stops by itself, healing time and cleanliness.
- A zombie hit lands 70% scratch, 22% laceration, 8% bite. Clothing on that part can block it (bites at half the chance), and wears for it.
- Zombie infection chance: scratch 7%, laceration 25%, bite 96%. `?infection=off` or `low` until settings exist. The player is never told for certain: queasy at 6 to 12 h, fever at 24 h, death at 48 to 72 h. Bacterial infection looks the same.
- Bacterial infection: from unclean wounds and dirty bandages, curable with antibiotics.
- Treatment: disinfect, bandage or rag (becomes dirty, needs changing), adhesive strips, stitch, splint, painkillers, antibiotics, rest. Tear clothing into rags. The health window opens with H.

## 12. Skills and character

Skills 0 to 10, learned by doing: Blunt, Blade, Firearms, Sneak, Fitness, Strength, Carpentry, Mechanics, First Aid, Cooking, Farming, Fishing, Foraging, Electrical. Level n needs 100 x n XP. Skill books double XP for a level range.

**Occupations** (points to spend on traits in brackets): Unemployed (8), Nurse (+3 First Aid; 4), Sparky (+3 Electrical; 4), Farmhand (+2 Farming, +1 Strength; 4), Chef (+3 Cooking, +1 Blade; 4), Mechanic (+3 Mechanics; 4), Teacher (books 25% faster; 6), Police (+2 Firearms, +1 Fitness; 2), Chippy (+3 Carpentry; 4).

**Positive traits (cost):** Fit (4), Strong (4), Light Sleeper (2), Keen Eyes (3), Thick Skin (4), Heat Tolerant (3), Quiet Step (3), Organised (+25% container space, 2), Fast Healer (3).
**Negative traits (refund):** Unfit (4), Weak (4), Heavy Sleeper (2), Short-Sighted (3), Thin Skin (4), Smoker (stress without cigarettes, 2), Clumsy (noisier, 2), Fear of Blood (3), Slow Healer (3), Big Eater (2).

Opposite traits are mutually exclusive. Unspent points may not be negative.

## 13. Inventory and items

- Carry by weight: 12 kg comfortable, plus Strength and bags (fanny pack 1, shopping bag 3, backpack 6, duffel 8; one bag per slot). Bags and their contents count; worn clothing does not. Over 100% to 125%: speed x0.9, stamina costs x1.25. Over 125% to 150%: speed x0.75, stamina x1.5, no running. Over 150%: cannot pick anything more up. The stage shows on the HUD in words.
- Slots: head, torso, legs, feet, hands, back, belt, main hand, off hand. Containers nest once.
- Two panels side by side (yours, and nearby containers and floor). Drag and drop, double-click to move, take all, sort, filter, tooltips with weight, condition and effect.
- Transfers, eating, bandaging and crafting take time, show a progress bar and cancel on movement, damage, attacking, shoving or Esc (a zombie coming into view does not cancel: it drops speed to 1x and warns). A cancelled action changes nothing.
- Each item: id, name, category, weight, condition, stack limit, uses, spoil time, tags, sprite ID.

**At least 90 items, including:** tinned beans, tinned fruit, bread, snags, meat pie, biscuits, instant noodles, rice, apples, potatoes; water bottle, jerry can, soft drink, cordial; bandage, rag, antiseptic, painkillers, antibiotics, suture kit, splint; cricket bat, hammer, crowbar, axe, shovel, fence picket, pipe, kitchen knife, machete; a rare single-barrel shotgun and bolt-action rifle with ammunition; planks, nails, sheet metal, tarp, rope, duct tape, wire, glue; torch, batteries, radio, lighter, matches, can opener; backpack, duffel, fanny pack; wide-brim hat, singlet, work shirt, jeans, boots, leather jacket, gloves; skill books, newspapers, deck of cards; seeds, fishing line, hooks, generator, fuel.

## 14. Loot

Tables per room type: kitchen, bedroom, bathroom, laundry, lounge, hallway, outdoors, shed, pub, servo, supermarket, pharmacy, clinic, police station, school, hardware, farm store. Contents are decided on first opening, from the seed, and then persist. Scarcity setting: plentiful, normal, scarce. Police stations are not guaranteed to hold a gun. The starting house always has water, one day of food and one poor weapon (on the homestead: 3 water bottles, 2 tins and a can opener in the kitchen, a backpack in the small bedroom, a torch with batteries in the laundry, the bat on the verandah and the picket by the woodpile).

## 15. Noise, sight and stealth

Noise radius in tiles: sneak step 2, walk 5, run 10, door 6, melee hit 8, zombie bashing 10, zombie alert cry 12, window smash 20, shouting 25, hammering 25, generator 30, car 35, gunshot 80. Each closed wall or door in the way reduces it by 40%. Rain and wind mask it. Debug view draws the circles.

Player sight: 120 degree cone, 20 tiles by day, 6 at night without light, plus 2 tiles all round for hearing-based awareness. Walls block sight, windows do not. Unseen zombies are not drawn. Explored areas stay dimly remembered.

## 16. Zombies

- States: idle, wander, investigate, chase, attack, bash, feed, stunned, down, dead. Each transition is testable.
- Sight: 110 degree cone, 14 tiles by day, 8 at night. Detection builds over time and is slower if you sneak or use cover.
- They remember your last known position and search it for 30 to 90 game minutes.
- A* pathfinding with a per-frame budget; simple steering when the line is clear. They must not jitter, overlap completely or stick on corners.
- Doors, windows and barricades have hit points; several zombies break them faster.
- Attack has a visible wind-up you can dodge. Knocked-down zombies can be stomped. Three or more in contact for 1.5 s drag you down (you take 1.5x damage while down; F shoves them off and you take 1.5 s to stand).
- Groups form loosely and drift. Migration moves groups between areas every few game days.
- Population: about 250 at start (town centre 100, residential streets 90, outskirts 30, rural 30); six rural ones start 25 to 45 m from you and none within 20 m or inside the Pryor house. Some wait inside shops and houses. Full simulation in the 5 x 5 chunks round the player; further out they keep their place and drift cheaply (none lost, copied or put inside a wall). No respawning; `?zombies=N` overrides. On the homestead test map (Milestone 2): 12 at the start, all outdoors and at least 20 m from you. Settings: population, speed, strength, toughness, senses, respawn.

## 17. Combat

Swing has wind-up, arc and recovery. Facing matters. Weapons differ in damage, reach, speed, knockback, stamina cost, durability and targets per swing. Head hits kill faster. Shove is cheap and buys space. Weapons break. Guns jam when poor, reload slowly, scale with skill and bring the neighbourhood.

## 18. The town

(Milestone 5, MILESTONE5.md wins where it differs: seven farms, not eight.) A 320 x 320 m map in 32 x 32 chunks.
The Pryor place is the block at x 0, y 192 (128 x 128) and is kept exactly as it was. Main Street with the pub
(The Dry Paddock Hotel), servo (Brigalow Fuel), supermarket (Harkin's Foodmart), chemist, clinic, police station,
hardware (Mulga Hardware), Soldiers' Memorial Hall, Carrow Creek State School and Tindall Rural Supplies, and 30
houses on 11 x 11 lots. Outskirts: grain silos, rail siding shed, Brolga Caravan Park, footy oval and clubrooms,
cemetery, rubbish tip. Rural: seven farms (Kerrigan, Osei, Delaney, Vukovic, Nguyen, Amaro, Whitlock) each with a
house, a shed, a windmill or tank and fences; a railway along y 34 to 39; a dry creek with a few waterholes;
bushland. Invented signage and business names only. Buildings are data templates with rooms (at least six house
designs, mirrored and recoloured), so they can be edited. Every building can be entered; some exterior doors are
locked (a crowbar forces one in 8 s with 12 m of noise). The map screen (M) fills in as you explore, is turned to
match the game view, shows building names once you have been close, never shows zombies, and allows markers.

## 19. The world running down

Mains power fails on a random day between 5 and 20, water between 3 and 15. Fridge food spoils. Then: tank water (boil creek water or risk illness), generators (need fuel; fumes kill indoors), gas bottles, campfires (visible and risky). Grass, weeds and broken windows increase over weeks.

## 20. Building, crafting, food

Barricade doors and windows, dismantle furniture, build fences, walls, doors, crates, rain collectors and beds. Craft bandages, splints, spears, torches, traps. Recipes are data with inputs, tools, skill and time, and show what is missing. Cook on stove or fire; food can burn or cause illness. Farm in plots that need water (scarce). Fish the waterholes, forage, set rabbit snares.

## 21. Weather

Clear, heatwave, dust storm, dry lightning, rare heavy storm, bushfire smoke. Forecast on the radio while broadcasts last. Each affects sight, hearing, temperature, water and fire.

## 22. Vehicles (Milestone 9)

Ute, sedan, old tractor. Fuel, battery, tyres, engine condition, boot storage, keys or hotwiring by skill. Momentum-based handling. Crashes injure. Engines draw crowds.

## 23. Interface

- HUD: need icons top right (only when relevant), time and temperature top centre, weapon and stamina bottom left, small message log bottom right.
- Windows are draggable, remember position, close with Esc. UI scale 80 to 150%.
- Menus: main, new game (character, world), load (3 slots), settings (video, audio, controls, accessibility), pause.
- Accessibility: never rely on colour alone, screen shake off switch, readable fonts of at least 14 px.
- A skippable tutorial of short prompts that appear when first relevant.

## 24. Saving

(Milestone 5, MILESTONE5.md wins.) IndexedDB, 3 slots, a versioned format with a migration step. The save holds everything
that exists: seed, time, random state, you, every zombie, bodies, floor items, containers, doors, windows, locks, damage,
the explored map, markers, the log and run statistics. A loaded game behaves exactly as if you had never left; actions in
progress are cancelled. Autosave every 3 game hours, on going to sleep or waking, and when the tab is hidden or closed,
with a small "Saved" note. A save is written in full before the old one is replaced; the old one is kept as a backup and
used (with a message) if the newest is damaged. Export a slot to a file and import it; bad files are refused with a clear
message and nothing changes. If the browser refuses storage, say so plainly, and warn that Incognito games are not kept.
Permadeath is chosen per game, on by default: F6 saves; with it on F9 does nothing and says why and death deletes the save
and backup; with it off F9 loads the last save and the death screen offers "Load last save".

## 25. Debug menu (`?debug=1`)

FPS, entity and chunk counts, spawn item or zombie, teleport, god mode, set time and weather, reveal map, show paths, sight cones and noise.

---

# 26. MILESTONES AND ACCEPTANCE TESTS

Each ends with a playable build. Stop after each and wait for me to say "continue".

1. **Walkabout.** Loop, iso render, one house and yard, movement, collision, doors, depth sorting, camera, zoom, debug overlay. *Accept:* I can walk all round the house, open every door and never walk through a wall or see wrong overlap.
2. **First blood.** Zombies, sight, hearing, pathfinding, shove, melee, stamina, vision cone, simple health, death screen. *Accept:* I can sneak past one, lure it with noise, beat one, and be overwhelmed by eight.
3. **Scavenger.** Inventory, containers, loot, context menu, timed actions, eating and drinking. *Accept:* I can search the house, carry loot in a bag and feel the weight limit.
4. **Staying alive.** All needs, body-part wounds, infection, treatment, sleep, spoilage. *Accept:* I can get hurt, patch myself up and die of neglect.
5. **The town.** Full map, chunks, map screen, save and load, export. *Accept:* save, close Chrome, reload, and everything is as I left it.
6. **Holding out.** Barricades, building, crafting, skills, books, power and water failure. *Accept:* I can secure a house and survive a week. (MILESTONE6.md wins where it differs: upper floors moved to 6B; skills 0 to 10 with the XP table there; mains water fails on a seeded day 3 to 15 and power on day 5 to 20; storms, generators and boiling arrive here, full weather stays in Milestone 7.)
6B. **Upstairs.** Upper floors and stairs: houses with a second storey, roofs and ceilings that fade, windows to climb, zombies on stairs, barricading and building upstairs. (MILESTONE6B.md wins where it differs: ground (0) and upper (1) floors only; stairs 1.2 m x 3 m rising 2.7 m; sight between floors only through a stairwell within 3 m; sound through a floor x0.5, through a stairwell x0.8; stair footsteps walk 7 m, run 12 m, sneak 3 m; a rope or a jump from an upper window; stair barricades of up to 3 planks; a tall fence that blocks sight; save format raised with a two-part town fingerprint.)
7. **The long haul.** Weather, heat, farming, fishing, foraging, cooking, migration.
8. **Who you are.** Character creation, occupations, traits, settings, rebinding, tutorial, accessibility.
9. **Wheels.** Vehicles.
10. **Polish.** Balance from my feedback, performance, audio, bug sweep, a README in plain language.

Not wanted unless I ask: multiplayer, human NPCs, mobile or touch controls, controller support, mods.

## 27. How to report back (every milestone)

In plain language, under one screen: what works, how to get it onto my live link, what to try (5 numbered steps with expected results), known problems, what you decided on your own, and what comes next. Attach screenshots. Never describe something as working unless you ran it.

## 28. When unsure

Decide, note it in `PROGRESS.md` and keep going. Stop and ask only before deleting my work, changing the technology, adding a runtime dependency, or cutting a feature in this spec. If something is too big for one go, split it and say so. When I report a bug, reproduce it with a test or scenario first, then fix the cause.

---

Milestone 2 details (zombie numbers, detection formula, weapons table, barrier health, death screen) are in `MILESTONE2.md`, which wins where the two differ.

Milestone 3 details (the 93 items, container capacities, loot rules, timed actions, new weapons, throwing, the torch) are in `MILESTONE3.md`, which wins where the two differ.

Milestone 6B details (floors and stairs, which buildings get an upper floor, stairs and falls, saving) are in `MILESTONE6B.md`, which wins where the two differ.
