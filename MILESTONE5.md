# THE LONG DRY: Milestone 5, "The town"

## FIRST ACTION

Save this entire message, word for word, to `MILESTONE5.md` in the repository root and commit it. Then read `SPEC.md`, `CLAUDE.md`, `PLAN.md`, `PROGRESS.md` and `IDEAS.md`. Re-read the relevant part of this file before each phase. Where this file and `SPEC.md` differ, this file wins: update `SPEC.md` to match and note it in `PROGRESS.md`. Run `npm run hooks` in this fresh copy.

The repository also holds `17_town_layout.png`, `18_main_street.png`, `19_map_screen.png` and `20_menu_and_saves.png`. Move them into `reference/` and look at each one. If any are missing, stop and tell me.

Be ambitious within this milestone. Do not start Milestone 6.

## Where we are

Version 0.4.0 has needs, heat, food, wounds, first aid, illness and sleep. Keep it all working. All 243 existing tests and earlier play-throughs must still pass, or change only where this file changes a rule. New files must keep working with your stale-file detection. If I add play-test notes under this message, deal with those first.

## Reference images

`17` is a layout plan, not something the player sees. The others show layout and ideas and are simpler than your game. **Never make existing art worse to match them.** Your town should look far richer than `18`.

## Phases

Work in order, commit after each, and keep going without asking. Saving comes early on purpose, so every later addition gets saved and tested.

- **A. World in chunks**, with the Pryor place moved into it unchanged.
- **B. Saving and loading** of everything that exists now.
- **C. Building templates and roads.**
- **D. The town.**
- **E. Farms, outskirts and bush.**
- **F. Loot and zombies across the map.**
- **G. Map screen and menus.**
- **H. Proof.**

---

## The map

320 x 320 m in 32 x 32 chunks. x runs east, y runs south, from the north-west corner. The tables are the plan. You may nudge a building by a few metres to make things fit and look natural, and note it. Nothing may overlap, and every door must be reachable.

The **Pryor place** is the block at x 0, y 192, size 128 x 128. Keep its contents exactly as they are. If its existing road does not meet the Pryor link road, add a bend outside or at the edge of the block.

### Roads and rail

| Name | x | y | Size | Surface |
|---|---|---|---|---|
| Main Street | 20 | 120 | 300 x 8 | sealed |
| Station Road | 196 | 44 | 8 x 206 | sealed |
| Pryor link road | 60 | 128 | 8 x 64 | dirt |
| Wattle Street | 92 | 75 | 104 x 6 | sealed |
| Kurrajong Street | 92 | 170 | 104 x 6 | sealed |
| Silo Road | 204 | 56 | 100 x 6 | dirt |

The railway runs east to west at y 34 to 39. The dry creek runs (150,319) to (165,285) to (200,268) to (235,262) to (265,240) to (290,232) to (319,205), with a few waterholes, and joins the Pryor creek if that looks natural.

### Town centre

| Building | x | y | Size | Loot table |
|---|---|---|---|---|
| The Dry Paddock Hotel | 150 | 98 | 22 x 18 | pub |
| Brigalow Fuel (servo) | 228 | 98 | 18 x 16 | servo |
| Harkin's Foodmart | 150 | 132 | 28 x 22 | supermarket |
| Carrow Chemist | 182 | 132 | 12 x 14 | pharmacy |
| Carrow Creek Clinic | 208 | 132 | 18 x 18 | clinic |
| Carrow Creek Police | 208 | 98 | 16 x 16 | police |
| Mulga Hardware | 120 | 132 | 24 x 18 | hardware |
| Soldiers' Memorial Hall | 122 | 98 | 20 x 16 | hall |
| Carrow Creek State School | 232 | 134 | 40 x 30 | school |
| Tindall Rural Supplies | 254 | 98 | 22 x 16 | farm store |

### Outskirts

| Place | x | y | Size | Loot table |
|---|---|---|---|---|
| Grain silos | 268 | 42 | 24 x 12 | silo |
| Rail siding shed | 228 | 42 | 22 x 10 | shed |
| Brolga Caravan Park | 24 | 92 | 44 x 24 | caravan |
| Footy oval and clubrooms | 232 | 184 | 56 x 40 | clubrooms |
| Cemetery | 24 | 44 | 36 x 26 | none |
| Rubbish tip | 282 | 66 | 30 x 28 | tip |

### Farms

Each has a house, a shed, a windmill or tank, and fences inside its plot.

| Farm | x | y | Plot size | Loot table |
|---|---|---|---|---|
| Kerrigan farm | 12 | 136 | 36 x 32 | farm |
| Osei farm | 96 | 8 | 36 x 20 | farm |
| Delaney farm | 164 | 8 | 36 x 20 | farm |
| Vukovic farm | 280 | 136 | 36 x 32 | farm |
| Nguyen farm | 140 | 194 | 40 x 36 | farm |
| Amaro farm | 214 | 276 | 44 x 36 | farm |
| Whitlock farm | 274 | 262 | 40 x 36 | farm |

### Houses

30 houses, each on an 11 x 11 lot with north-west corner at: (92,62); (106,62); (120,62); (134,62); (148,62); (162,62); (176,62); (92,83); (106,83); (120,83); (134,83); (148,83); (162,83); (176,83); (92,158); (106,158); (120,158); (134,158); (148,158); (162,158); (176,158); (92,177); (106,177); (120,177); (134,177); (148,177); (162,177); (176,177); (74,96); (74,135).

Fill the rest with yards, fences, gum trees, saltbush, rubbish, abandoned cars (scenery only until Milestone 9) and bushland.

## More reference: buildings and interiors

The repository also holds `21_buildings.png`, `22_house_interiors.png`, `23_shop_interiors.png`, `24_service_interiors.png` and `25_more_interiors.png`. Move them into `reference/` too and study them before Phase C.

They show **what belongs in each place and how it is arranged**. They are rough blockouts: walls, furniture and roofs in your game must be more detailed, textured and shaded. Room sizes come from the map tables, not from these images. Every doorway must be clear, with at least 1 m to walk between furniture.

| Place | Must have | Image |
|---|---|---|
| Every building outside | its own silhouette, roof colour and, for businesses, sign, readable at a glance | 21 |
| House | kitchen (bench, sink, stove, fridge, table and chairs), lounge (couch, coffee table, TV), bathroom (bath, toilet), laundry (washer), 1 to 3 bedrooms (bed, wardrobe, drawers) | 22 |
| Supermarket | rows of stocked aisles, drink fridges, 2 checkouts, storeroom crates | 23 |
| Hardware | tool shelving, timber racks, paint drums, workbench, counter | 23 |
| Pub | long bar with stools, bottle shelves, pool table, tables and chairs | 24 |
| Police | front counter, desks, cabinets, barred cell with a bunk | 24 |
| Clinic | waiting chairs, reception, treatment beds, medicine cabinets, sink | 24 |
| Chemist | medicine aisles, counter, dispensary shelves behind it | 24 |
| School | classrooms with desks, chairs, blackboard, bookshelves | 25 |
| Hall | stage, rows of chairs, trestle table | 25 |
| Servo | drink fridges, snack shelves, counter, drums, fuel pumps outside | 25 and 21 |
| Farm shed | workbench, tool shelving, drums, hay, an old tractor (scenery) | 25 |

Shelves must look emptier once you have taken things from them. Vary clutter from the seed so two houses never look identical: chairs pushed out, a mug on a table, rubbish, a knocked-over drum.

Add to the play-throughs: I enter one of each kind of building, with a screenshot of each compared with its reference.

## Buildings

- Data templates with rooms, doors, windows, furniture and containers, so I can have them edited later.
- At least 6 house designs, mirrored and recoloured, so neighbours differ.
- **Every building can be entered**, and roofs and walls fade as they do now.
- Shops have big front windows, counters and aisles. The school has classrooms. The police station has a lockable back room. The hall is one big room. Caravans are tiny.
- Signs use these invented names only. No real businesses or brands.
- Some exterior doors are locked. Right-click shows "Locked". A crowbar forces one in 8 s with 12 m of noise; breaking a window works as now. Never lock the only way in if the windows are unbreakable.

## Loot across the town

New tables: pub, servo, supermarket, pharmacy, clinic, police, school, hardware, farm store, house, farm, silo, shed, caravan, clubrooms, tip.

- Contents must suit the place. Supermarkets hold food, hardware holds tools and materials, the chemist and clinic hold medical supplies.
- No firearms yet.
- **Food ages from the start of the game**, not from when you first open the container.
- Guaranteed at every scarcity: at least 2 antibiotics and 5 bandages between chemist and clinic; a crowbar and an axe in the hardware; 2 backpacks or duffels somewhere in town; a can opener in at least half of all houses.
- At least one bed or couch in every house.

## Zombies

About 250 at the start: town centre 100, residential streets 90, outskirts 30, rural 30.

- 6 of the rural ones start 25 to 45 m from you so the opening still feels alive. None starts within 20 m, and none inside the Pryor house.
- Some wait inside shops and houses.
- Full simulation in the 5 x 5 chunks around you. Further out, keep position and drift cheaply. No zombie may be lost, copied or appear inside a wall when crossing that line.
- No respawning. `?zombies=N` still works.

## Saving

- IndexedDB, 3 slots. A versioned format with a migration step, so later updates never wipe a game.
- **Save everything:** seed, time, random state, your position, needs, wounds, illnesses, condition, blood, stamina, inventory, weapon wear, torch, every zombie and its state, bodies, floor items, searched containers, doors, windows, locks, damage, explored map, markers, log, recent events and run statistics.
- A loaded game must behave exactly as if you had never left. Actions in progress are cancelled.
- **Autosave:** every 3 game hours, on waking or going to sleep, and whenever the tab is hidden or closed. No visible stutter. Show a small "Saved" note.
- Write the new save fully before replacing the old. Keep the previous one as a backup, and use it if the newest is damaged, telling me.
- **Export** a slot to a file and **import** it. Reject bad files with a clear message and change nothing.
- If the browser refuses storage or is full, say so plainly. Warn that games played in an Incognito window are not kept.

### Permadeath

Chosen for each new game, on by default.

| | On | Off |
|---|---|---|
| F6 | saves now | saves now |
| F9 | does nothing, says why | loads the last save |
| Death | save and backup deleted at the moment of death | death screen offers "Load last save" |

## Menus

- **Main:** Continue, New game, Load game, Import save, Settings (see `20`). Continue is hidden with no save.
- **New game:** slot, permadeath, seed, zombie amount, loot scarcity, zombie infection (normal, low, off). Confirm before overwriting.
- **Pause:** add Save, and Save and quit to menu.

## Map screen

- M opens it (see `19`). The game does not pause.
- Turned to match the game view, so up on the map is the direction W walks you. Show a compass that agrees with the directions used in the log.
- Unexplored ground is dark. What you have seen fills in, and building names appear once you have been close.
- Zombies are never shown. Drag to move, wheel to zoom.
- Right-click to add a marker with a short note, a colour and a shape; edit or delete it.

## Speed

- 60 fps with 150 zombies nearby, on my computer.
- No hitch over 50 ms when crossing chunks or saving.
- A new game or a load ready in under 3 s.
- Memory must stay level during a 10 minute walk round the whole map.

## Debug

Show chunk borders and which are fully simulated, teleport by clicking the map, reveal the map, count zombies by district, force a damaged save. Scenarios: `m5_mainstreet`, `m5_foodmart`, `m5_school`, `m5_farm`, `m5_fullmap`, `m5_saveload`.

---

## Proof required before you say it is done

**Automated tests** for: no overlapping buildings; every door and container reachable from the start; same seed building the same town and loot; guarantees over 200 seeds; food age; zombies crossing the simulation line; save then load giving an identical state and identical next 1,000 steps; backup recovery; migration from an older format; bad import; permadeath both ways.

**Real browser play-throughs**, each with a screenshot:
1. I walk from the Pryor place to Main Street.
2. I search the supermarket.
3. I force a locked door with a crowbar.
4. I save, close the browser completely, reopen it, continue, and everything is as I left it.
5. I export a save, delete the slot, import it and carry on.
6. With permadeath on I die and the save is gone.
7. With permadeath off I die and load.
8. The map fills in as I explore and keeps my marker after reloading.

**Visual check:** screenshot the same situations as `18`, `19` and `20` at 1600x900, compare side by side and fix what matters.

**Review:** have a fresh subagent check the work against this file line by line, with special attention to anything that could lose or corrupt my save. Fix what affects correctness or play.

If something fails or you cannot verify it, say so plainly. Never claim it works if you have not run it.

## Report when finished

Plain language, under one screen: what works, the steps to merge, the live link and version, five things to try with what should happen, frame and load times, known problems, decisions you made, and ideas added to `IDEAS.md`. Then stop and wait for me.
