# Architecture

How the game is put together, for whoever works on it next. CLAUDE.md has the folder map and
conventions; this file explains how the moving parts fit.

## One simulation step (src/systems/sim.js, 30 per second at 1x)

1. Clock, route-search budget reset (`searchesPerStep`).
2. Player: sneak toggle, shout (Q), movement (`systems/control.js`), stamina later in the step.
3. Doors swing, barriers stop shaking (`world/doors.js`, `world/barriers.js`).
4. E: pick up a weapon or open/close a door (`systems/interact.js`, `systems/items.js`).
5. Zombies think and move (`ai/brain.js` -> `ai/senses.js`, `ai/navigate.js`, `ai/attack.js`).
6. Crowding: overlapping bodies are eased apart (`ai/crowd.js`).
7. Player attacks land (`systems/combat.js`).
8. Body: stamina, warnings, dragged down, getting up (`systems/body.js`); damage and death in
   `systems/health.js`.
9. What the player can see (`systems/vision.js`): hides unseen zombies, drops 5x/20x to 1x
   (not while asleep: your eyes are shut).
10. Milestone 4, the body: needs and heat (`systems/needs.js`, `heat.js`), wounds (bleeding,
    dirty bandages, healing, pain: `wounds.js`), illness (`illness.js`), healing of condition and
    blood (`condition.js` `stepRecovery`), sleep (collapse, waking rested: `sleep.js`), food
    getting older (`spoil.js`). Before the step, `player.mods` gathers load, needs, wounds and
    blood into one set of multipliers (`modifiers.js`) that control, stamina, combat, timed actions
    and sight read. Asleep, every key but the commands (Wake up) is ignored.

Systems talk through the event bus (`sim.bus`). Noises are made by subscribing to the bus
(`footstep`, `door`) or by calling `emitNoise` directly (shout, bash, cry, melee hit, window).
The UI, audio, renderer and the event log (`systems/eventlog.js`, the death screen's "What
happened") only listen.

## Zombie states (src/ai/brain.js)

| From | To | When |
|---|---|---|
| idle | wander | its idle timer runs out and there is a free spot within 7 m |
| wander | idle | it arrives, gets stuck, or the spot cannot be reached |
| idle, wander, investigate | investigate | it hears a noise (a newer one replaces an older only if as loud), or its detection meter passes 0.35 while it can see the player |
| idle, wander, investigate, bash | chase | the meter reaches 1, or the player touches it (alert cry, at most once per 30 s) |
| investigate | (searching) | it reaches the spot: searches within 6 m for 30-90 s |
| investigate (searching) | idle | the search time is up |
| chase | attack | the player is seen within 0.9 m, its cooldown is over, and fewer than 4 are attacking |
| attack | chase | after the 0.6 s wind-up and 0.15 s strike; a 1 s cooldown follows |
| chase | investigate | it lost sight of the player and reached where it last saw them |
| chase, investigate | bash | a closed door, gate or window is on its route |
| bash | chase / investigate | the barrier breaks or is no longer in the way (back to what it was doing) |
| any but dead | stunned | a blow lands without knocking it down (0.5 s) |
| any but dead | down | a blow knocks it down (2.5-4 s, then about 1 s getting up) |
| stunned, down | chase | it recovers (it knows where you are now) |
| any | dead | its health reaches 0 |
| chase, attack, bash, stunned, down | feed | the player is dead and it is within 6 m |

Climbing through a broken window is part of moving (`z.climb`, 2 s), not a separate state; the
zombie can be hit while climbing. Every transition is tested in `tests/states.test.js`.

## Senses (src/ai/senses.js, src/systems/noise.js, src/systems/vision.js)

- Sight: walls and closed doors block (`world/lineofsight.js`, mode `sight`); windows, open doors
  and fences do not; props with `blocksSight` (tank, tree trunks) block with their circle.
- Zombie detection meter: fills by `1 / (0.2 + 2.3 (d - 2) / (range - 2))` per second while it can
  see you (d never below 2), times 0.7 still / 1 walking / 1.5 running / 0.5 sneaking (x0.5 again
  just behind saltbush); falls by 0.35 per second unseen.
- Noise: each wall, unbroken window or closed door between source and listener multiplies the radius
  by 0.6 (`countCrossings` in mode `sound`).
- Player sight: 120 degree cone toward the mouse, 20 m day / 6 m night, plus 2 m all round.

## Getting around (src/ai/path.js, src/ai/navigate.js, src/ai/crowd.js)

- A* on the 1 m tile grid. A tile is blocked if furniture, a prop or water fills its middle (built
  once per world). Edges are free, costed (closed door 10, window 14, broken window 3 for zombies that
  may bash) or impassable. Diagonals only when both side steps are free, so no corner cutting.
- A zombie walks straight when a body-wide line is clear; otherwise it follows its route, skipping
  ahead whenever the next point is directly reachable. Chasers re-plan every 0.5 s if the target moved.
- No headway for 2 s: re-plan; after 2 fruitless re-plans it gives up.
- Crowds: overlaps are eased apart a little each step with wall-safe moves.

## Rendering (src/render)

`renderer.js` draws a frame: ground chunks (cached, pixel-aligned), flats, blood marks and loose
weapons, the dimmed ground outside the player's view, shadows, attack rings, then one depth-sorted
pass (walls and fences from the sprite cache, furniture, props, doors, the player, zombies, roofs),
night lighting, the low-health edge and the death fade. Characters are 3D paper dolls
(`character.js` + `poses.js`); `actors.js` turns simulation state into poses.

## Data

Every number is in `data/`: `zombies.json`, `combat.json`, `noise.json`, `player.json` (sight),
`walls.json` (barrier health), `scenarios.json` (reproducible situations, `?scenario=`).

## Items, containers and timed actions (Milestone 3)

```
 interface (ui/invwindow, ui/itemui, ui/contextmenu, ui/picker, E, G, T)
        │ game.command({do: ...}) and step input (useTarget, throwAt, torchPressed)
        ▼
 systems/commands ──► systems/actions (queue: one bar at a time, cancelled whole)
        │                     │ when a bar fills
        ▼                     ▼
 systems/choices       systems/inventory (moves), useitems (eat, drink, open, wear),
 (what can be done,    containers (search, floor), items (weapon swap and wear)
  greyed with why)            │
                              ▼
                  entities/items (instances, stacks, weights)   systems/loot (first search)
```

- An item instance is `{uid, id, qty, cond, uses, open?, charge?, lit?, slot?, x?, y?}`. It lives in
  exactly one list: the player's `inv`, a container's `items`, or a floor tile's `items`. Moving
  takes it out of one list and adds it to another in the same step, so counts always add up.
- Containers are `sim.containers` (furniture `f:<id>`, props `p:<id>`, bodies `z:<id>`) and
  `sim.floor` (`floor:x,y`). Contents are rolled on first search from `seed + ':loot:' + id`, with
  their own random numbers, and then kept as they are.
- The interface reads the simulation to draw lists and menus, but never changes it: every change is
  a command, checked when it is queued and again when its bar fills.
- Throws and the torch: `systems/throw.js` (lures in the air in `sim.projectiles`, noise where they
  land) and `systems/torch.js` (sight ranges for the player and for zombies, battery).

## The body (Milestone 4)

```
 zombie strike (ai/attack) ──► wounds.zombieHit: part, type ──► protection.rollBlock (clothing)
        │                                   │ not blocked
        ▼                                   ▼
 health.strikePlayer (flash, stagger,   wounds.addWound ──► condition.loseCondition (cause)
 playerHit: stress, wince, cancel)          │           └─► illness.catchFromWound (zombie)
                                            ▼
              each step: wounds.stepWounds (bleed -> condition.loseBlood, bandage dirty, heal,
              pain -> needs.pain), illness.stepIllness (stomach, bacterial risk per hour, turning
              -> needs.sickness), condition.stepRecovery, sleep.stepSleep
```

- `player.needs` (0..100 each) and `player.needStage` (with 3 points of hysteresis, so a value
  hovering on a threshold stays quiet). Pain is the sum of wounds and illness; Sickness is set by
  illness and never says which one. `player.mods` is recomputed each step.
- `player.condition` and `player.blood` (hidden); `player.health` is the lower of the two so older
  code still reads one number. Every loss names a cause; at 0 `sim.death.cause` says which, and
  `sim.death.illness` lists any illness (the death screen may name it).
- `player.wounds`: `{id, part, type, age, bleedLeft, clean, bandage {kind, age, dirty}, strips,
  stitched, splinted, extraPain}`. First aid (`firstaid.js`) checks with `treatBlocked` (the
  reason a button is greyed) when asked and again when the bar fills, so a cancelled treatment
  uses nothing. The health window draws `healthview.healthReport(sim)`, which tests can read.
- Sleep: `player.sleep = {where, id, since, from}`; beds and couches are `sim.beds` (`b:<id>`).
  Waking listens for `playerHit`, `noise` (louder than a walk and still carrying after walls) and
  `needStage` (a need at its worst), plus the `wake` command (Esc).
- Food: perishable items carry `age` (and `openAge`) in hours; `spoil.freshness` says fresh, stale
  or rotten; a powered fridge ages things at a fifth. Water sources are `sim.water`.
- The death screen's events are `sim.log` lines tagged with the causes they bear on
  (`systems/deathlog.js`); untagged lines are about zombies.

## Saving (Milestone 5)

```
 Game (ui/game.js: slot, permadeath, id)  ◄── main.js: F6, F9, Continue, ?load=
        │                                        │
 Autosaver (save/autosave.js) ── every 3 game hours, sleep, wake, tab hidden ── died(): permadeath delete
        │ save(slot, sim, game)
        ▼
 SaveManager (save/saves.js) ── slots(), save(), load(), remove(), exportSlot(), importText()
        │  snapshotSim / restoreSim (save/snapshot.js)      openRecord / migrate / validate (save/format.js)
        ▼
 store: commit(key, backupKey, record, rotate)  ── idbstore.js (IndexedDB) or store.js (memory)
```

- A record is `{game, format, savedAt, checksum, bytes, meta, text}`; `text` is the JSON of
  `{format, meta, state}` and `checksum` is over `text`. `meta` has the game id, seed, map, permadeath,
  options and the slot summary.
- `snapshotSim` lists what a save holds (`SAVED_KEYS`) and what a load rebuilds (`REBUILT_KEYS`); a test
  fails if `sim` gains a key in neither list. Zombies, the player, containers and floor items are saved whole;
  doors and windows by their changing fields; the world itself is never saved.
- Add a format: bump `FORMAT`, add `MIGRATIONS[old]`, generate a new fixture with `tools/make-save-fixture.mjs`
  and keep every old one.
- Format 2 (the map screen) adds `explored`, `known`, `markers` and `nextMarker`; `MIGRATIONS[1]` gives an
  older game nothing explored. `tests/fixtures/save_v2.json` is a real town save kept for the next migration.

## The town (Milestone 5)

```
 data/maps/carrow.json  ◄── tools/gen/*.mjs (recipes, walls, houses, shops, farms, town, outskirts, loot)
   320 x 320 m, 32 x 32 m chunks;  blocks: the Pryor place (the homestead map) stamped at (0,192) first
   buildings[]: template + at + id + mirror + wall + roof colour + lock   districts[]: zombie quotas   streets[]
 world/mapbuild.js  buildWorld(): blocks, then terrain, buildings (world/templates.js, mirror.js), fences, props, scatter
 world/chunks.js    chunkIdAt, windowAround, buildChunkIndex (furniture/props/doors/buildings per chunk)
```

- Buildings are data (`data/buildings/*.json`, written by `tools/gen/*.mjs`; edit the JSON freely): rooms, doors, windows,
  furniture, optional clutter that the seed decides, roofs. `mirror: "x" | "y" | "xy"` flips one; `wall` and `roof`
  recolour it; `lock: ["Back door"]` locks doors by name. Rooms carry a type, and a type picks a loot table (`data/loot.json`
  `roomTables`). Furniture recipes (`data/furniture.json`) can name an `emptyVariant`: a shelf or fridge that has been
  searched empty is drawn with it (`renderer.rc.bare`).
- Locked doors: `door.locked`; a crowbar forces one in 8 s with a 12 m noise (`systems/actions.js` `force`). Saved with the doors.
- Loot is rolled the first time a container is searched, from the seed and the container id, so search order changes
  nothing. Food in it has been ageing since the game began (`hoursSinceStart` in `systems/loot.js`; a powered fridge five times
  slower). Guarantees can name a building and room, or a `share` of buildings chosen from the seed ("a can opener in 60% of the houses").
- Zombies (`systems/spawntown.js`): the quotas in `districts` are shared out in proportion when `?zombies=N` is given.
  `ai/lod.js` keeps a zombie dormant when it is more than 8 m outside the 5 x 5 chunks round the player: it keeps its place,
  drifts a few steps now and then (collision applies) and has no senses or route finding; waking one makes it idle where it
  stands. The tier is saved with the zombie (`dormant`, `homeX`, `homeY`, `district`).
- Rendering a big map: ground chunks bake at most one missing chunk a frame and one ahead of the view; wall pieces that look
  alike share one picture (`edgeSpriteKey` in `render/scene.js`); `Renderer.warmAhead` bakes a few pictures a frame just
  outside the view.

## The map screen (Milestone 5)

- `systems/explore.js` keeps `sim.explored` (a byte per 2 m cell), `sim.known` (buildings you have been close to) and
  `sim.markers`; `stepExplore` runs every 5th step. `render/mapdraw.js` draws them (`MapView`): the world is turned 45 degrees
  so up on the map is the way W walks you (north-west); the compass shows north up and to the right, like the log's
  compass words (`systems/vision.js`). `ui/mapscreen.js` is the window (M); `world/names.js` says what each building is called.
- Menus: `ui/mainmenu.js` (Continue, New game, Load, Import, Settings) builds the panels in `ui/menupanels.js`; the pause menu
  gains Save and Save and quit.


## Holding out (Milestone 6)

```
 data/skills.json  barricades.json  dismantle.json  crafting.json  buildables.json  utilities.json  pressure.json   (every number)
 systems/skills.js books.js            XP, levels, what a level gives (skillBonus), handbooks that double XP, reading as a timed action
 world/bars.js  systems/barricade.js   what is nailed over a door or window: pieces take blows first, then the glass or the door
 systems/dismantle.js crafting.js traps.js  furniture to planks and nails, six recipes, the can tripwire
 systems/building.js  world/structs.js  fences, walls, built doors and furniture as real edges and objects; `sim.built` is the save
 systems/schedule.js utilities.js weather.js radio.js   when the water and power fail (from the seed), storms, tanks, the radio
 systems/fire.js generator.js fuelpump.js  campfire fuel and boiling, generator fuel/lead/fumes, servo pumps
 systems/pressure.js                   lit windows and fires draw the zombies that see them; nightly visitors; wake-ups from your defences
 systems/utilactions.js utilchoices.js the timed jobs and right-click lines for all of the above
 ui/makewin.js placing.js skillswin.js the B window (Craft, Build, Barricade), the placing ghost, the K window and book panel
 render/bardraw.js ghostdraw.js trapdraw.js firedraw.js   barricades, the ghost, wires, flames, the generator's lead, gloom and rain
 debug/skip.js m6tools.js              a fast, real-simulation skip; materials, skill, storm, jump to day, group spawn
```

- **Barricades.** `door.bar` / `window.bar` = `{face, pieces:[{k, hp, max, slot}], tarp, fallen}`. A blow goes to the newest piece first and
  only then to the glass or the door (`absorbBlow`). At most two zombies bash one barrier (checked when a bash starts); the others wait
  beside it. Route finding counts a barricade's remaining hit points (`barricadePerHp`), so a heavily planked window makes another way in
  the cheaper one. Two planks, sheet metal or a tarp stop sight (`blocksSight`), and the same rule keeps the light of a lit room in.
- **Built things are changes.** `sim.built` is a list of records in the order they were made; a load replays it (`restoreBuilt`) before
  anything else, so doors, furniture and containers get the same numbers they had. The map's fingerprint is taken when the world is
  built (`world.layoutSignature`) and never again, so building cannot make a save look like it belongs to another map.
  Walls and fences are edges with a wall type (`built_wall`, `built_fence`); a built door is a real door. Zombies with no way round bash the
  nearest barrier (`path.js` prices a built edge at `structureCost` plus its hit points) and never pass through.
- **Utilities.** Failure days and the storm calendar are pure functions of the world seed and the day (`schedule.js`), never drawn from
  the game's random stream, so loot and zombies are what they always were. `sim.util` holds what has happened (`waterOut`, `powerOut`,
  the failure minutes, fumes, the servo's fuel). A building's `wired` says whether it has mains at all; `power` is what it has now
  (mains on, or a running generator connected to it); lights, window glow and fridges read `power`. `stepUtilities` ticks once a
  game minute: failures, storm start and end, rain into collectors, fires, generators, the radio.
- **Pressure.** Every 2 s at night `pressure.js` sends calm zombies that can see a lit window or campfire within 20 m to look. From the
  second night a few that already exist (awake or dormant, 9 to 150 m away) are sent to a spot 10 to 20 m from you at seeded times.
  A barricaded or built barrier being hit, or a tripwire rattling, within 45 m wakes you, names the compass direction and drops to 1x.
- **Saving.** Format 3. `MIGRATIONS[2]` (`save/migrate3.js`) gives a 0.5.0 save skills at 0 and turns the generic skill book into one of
  eight; everything else added in this milestone (`util`, `pressure`, `built`, `removed`, `traps`, barricades) has a default in `restoreSim`.
  A route a zombie is following is saved as plain numbers (where the barrier is, not the barrier).
- **Skipping time for tests.** `debug/skip.js` `fastForward` steps the real simulation with nothing pressed and without drawing; it
  is what the debug panel's "Jump to day" and the scripted week use. It stops when the condition drops or something awake is after you.
