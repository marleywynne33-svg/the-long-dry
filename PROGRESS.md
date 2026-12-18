# Progress

## Done
- Spec saved (SPEC.md), reference images in reference/.
- Milestone 1 "Walkabout" (version 0.1.0): seeded random, event bus, game clock, fixed-step loop,
  homestead map (house with verandah, shed, tank, windmill, fences, gates, road, creek, trees),
  movement with walk/run/sneak, collision with sliding, doors and gates, isometric renderer with
  box depth sorting, roof hiding and wall fading, camera follow and zoom, day/night with room and
  window light, menus, settings, HUD, draggable windows, error panel, synthesised audio,
  Chrome traps, debug overlay and panel, 15 test scenarios.
- Checks: `npm test` (73 tests, including a sweep that stands the player at every legal spot
  next to every object and checks the draw order against ray casting), `node tools/playcheck.mjs`
  (30 end-to-end checks in Chromium), `node tools/shots.mjs` (every scenario, clean console).
- Independent review against SPEC.md done at the end of Milestone 1. Fixed from it: checkboxes and
  sliders no longer swallow the keyboard (Esc, WASD, Space); depth order at corners (round sort
  boxes now fit inside their collision circles, intersecting boxes order along their least-overlap
  axis, T-junction walls and gate posts no longer intersect); the ground cache now frees chunks
  unseen for longest under a 48-megapixel budget and stays sharp on high-DPI screens; less garbage
  per frame (fences, colours, light gradients, character pose); Ctrl+wheel is left to Chrome and
  trackpads zoom smoothly; E/C pressed while paused are ignored; Resume always resumes; Tab and
  Enter work in menus; a door reopened mid-swing no longer jumps; all text at least 14 px; JSDoc on
  public class methods (now tested).

- Milestone 2 "First blood" (version 0.2.0): twelve zombies with ten states, sight and hearing,
  detection meter, A* routes and crowds, doors and windows that get bashed in, bat, picket, fists,
  shove and stomp, stamina, health, being dragged down, death screen with Try again / New seed.
  Checks: `npm test` (125 tests), `node tools/playcheck.mjs` (30 checks),
  `node tools/playthrough.mjs` (the seven Milestone 2 situations, all pass with a clean console).
- Independent review of Milestone 2 against MILESTONE2.md done. Fixed from it: no hits, grabs or
  touches through unbroken glass; new zombies only spawn where they can reach the player; a chaser
  with no route waits 1 s before searching again and zombies take turns at the route budget;
  zombies are solid to the player and press in while waiting to strike, so crowds hem you in and
  can drag you down; doors will not shut on a zombie; the message log clears on a new game; a
  chaser that lost sight runs to a noise and keeps chasing; the loop rechecks the speed after every
  step (20x drops to 1x at once); feeders walk to the body; the picket has its own impact sound;
  tired blows are judged before the swing's cost; bodies lie clear of walls and fences; a stuck
  zombie re-plans once, then gives up; the debug "kill all" is not counted; New seed is always new.
  Ten new tests cover these, and the lure and sneak play-throughs were made stricter.

- Milestone 3 "Scavenger" (version 0.3.0): 93 items with drawn icons; every cupboard, drawer unit,
  fridge, wardrobe, shelf, workbench, drum, bin and the letterbox is a container, plus bodies and
  the floor; loot from the seed and the container id, one table per room type, scarcity and the
  guarantees; carrying with bags and four load stages; inventory windows (drag and drop,
  double-click, Shift-click, Take all, sort, filter, tooltips); right-click menus on anything; E on
  what the mouse points at; timed actions with a bar over your head that a move, a hit, a swing, a
  shove or Esc cancels whole; tins, serves and empties; seven new weapons; throwing a lure (G); the
  torch (T); item debug tools and a loot report over 1000 seeds; six m3 scenarios.
  Checks: `npm test` (185 tests), `node tools/playthrough3.mjs` (the eight Milestone 3 situations),
  `node tools/m3shots.mjs` (references 09, 10 and 12 side by side), and the Milestone 1 and 2 tools.
- Independent review of Milestone 3 against MILESTONE3.md done. Fixed from it: scarcity now really
  halves (or adds half again to) what turns up; E no longer takes a weapon through a wall or window
  and swapping one takes the move and equip time; anything put down beside you stays on your side
  of a wall; reach to a thing on the floor is measured to the thing; Esc while paused goes on to
  the windows and the pause menu (and commands while paused say so); a torch on the belt can be
  dropped straight away; alike loot shares a stack; pressing E twice does not search twice, and
  Take all twice does not queue things twice; Take says "carrying too much" past 150%. Six new
  tests (tests/review3.test.js).
- Found while testing Milestone 3 and fixed: pressing Tab or Enter during play in 0.2.0 raised an
  error (a window check written as a property but called as a function).

- Milestone 4 "Staying alive" (version 0.4.0): seven needs (thirst, hunger, tiredness, heat,
  stress, boredom, pain) plus Sickness, with stages, effects and need cards; heat from sun,
  clothing, exertion and shade; food values, fresh, stale and rotten, the fridge; drinking at the
  taps, the tank and the creek, filling bottles, splashing; condition and blood in words instead of
  the health bar; wounds on eleven body parts with clothing that blocks and wears; bleeding,
  healing and pain; first aid (bandage, rag, strips, antiseptic, stitches, splint, painkillers,
  antibiotics) and tearing clothes into rags; the health window (H); bacterial and zombie
  infection, never named; sleep on a bed, couch or the floor at 20x and every reason to wake;
  newspapers and cards for boredom; death causes with their own last five events; body sounds;
  a limp, a hunch and lying asleep; body debug tools; scenarios m4_hurt, m4_bitten, m4_heat,
  m4_dehydrated, m4_spoiled, m4_sleep and m4_stress150.
  Checks: `npm test` (243 tests), `node tools/playthrough4.mjs` (the eight Milestone 4
  situations, all pass), `node tools/m4shots.mjs` (references 14, 15 and 16 side by side), and the
  earlier tools: playcheck 30/30, Milestone 2 play-throughs 7/7, Milestone 3 play-throughs 8/8,
  every scenario screenshot (38) with a clean console.

- Independent review of Milestone 4 against MILESTONE4.md done. Fixed from it: getting worse in
  your sleep (Healthy to Hurt, and so on) now wakes you, so you cannot bleed to death asleep at
  20x; you cannot lie down while thirst, hunger, heat, sickness or boredom is at its worst (the
  reason is given); painkillers take 50 off the pain after it is capped at 100, so they still help
  with many wounds; the stitching pain fades over 12 hours from data/ (it was a hidden fallback);
  asleep, the treatment buttons are greyed and any other command says "You are asleep"; an
  infection caught on the blow that kills you is on the death record; the need-card tooltip no
  longer sticks when a card is rebuilt; "bleeding badly" moved to data/; the turning's death line
  no longer blames a bite; dying asleep leaves you on the bed; zombies in view when you wake are
  warned about. Four new tests.

- Milestone 5 "The town" (version 0.5.0): Carrow Creek, a 320 x 320 m map in 32 m chunks with the Pryor place stamped in
  unchanged; ten town-centre buildings, 30 houses (six designs, mirrored and recoloured), seven farms, silos, rail siding,
  caravan park, footy oval, cemetery, tip, dry creek, railway; every building enterable, some exterior doors locked (crowbar,
  8 s, 12 m of noise); 16 new loot tables with guarantees at every scarcity and food that ages from the start of the game;
  about 250 zombies by district with a dormant tier outside the 5 x 5 chunks; saving to IndexedDB (3 slots, backup, export and
  import, autosave, permadeath per game); the map screen (M) with fog, names, markers and a compass; a new main menu, New game
  options and pause Save and Save and quit; debug tools and six m5 scenarios.
  Checks: `npm test` (312 tests), `node tools/playthrough5.mjs` (nine play-throughs, all pass), `node tools/m5shots.mjs`
  (pictures beside references 18, 19, 20), `node tools/perf5.mjs`, and the Milestone 1 to 4 checks again.

- Milestone 6 "Holding out" (version 0.6.0): a skills window (K) with eight skills and eight books; planks, sheet metal and a tarp on any window or door from either
  side, with hit points and room for two attackers; taking furniture apart for planks, nails and more; a Make window (B) with Craft and Build tabs and a green or red ghost;
  fences, walls, doors, crates, beds, rain collectors and campfires you build, saved as changes; the mains water and power fail on days from the world seed with warnings on the
  radio, storms that fill collectors, boiling, a petrol generator you carry fuel to and the servo's pumps; lit windows and campfires that draw zombies at night, nightly
  passers-by from zombies already on the map, wake-ups with a compass word when your defences are tested; a death summary with days lasted, planks put up and things built;
  and a tidy-up of signs, cars, four interiors, menu sizes and the crowd frame rate. 0.5.0 saves load. Debug: Give materials, Set skill, Start a storm, Jump to day, group spawns,
  `?power=N&water=N`.
  Checks: `npm test` (399 tests), `node tools/playthrough6.mjs` (seven play-throughs), `node tools/playthrough8.mjs` (the scripted week, alive on day 8), `node tools/m6shots.mjs`
  (pictures beside references 26 to 30), `node tools/siegeperf.mjs`, and the Milestone 2 to 5 play-throughs and every scenario screenshot again.
  Independent review by a fresh agent done; its findings are fixed (see Phase H below).

## Broken / known rough edges
- Milestone 6: the low built fence does not block sight (by design since 6B: the new tall fence does); the "does this wall close a room" check ignores
  furniture you have already built; the power and water failure days, the storm calendar and the visitors are unproven over a long game beyond the tests and play-throughs 5 to 7
  (the scripted week's seed did not meet them); a collapse from tiredness at 100 ignores the generator-fumes refusal (the sleeper is woken every minute);
  `tools/playthrough6.mjs` is over 400 lines.
- Untreated wounds are as dangerous as the brief's table makes them: a bite bleeds 14 an hour for
  12 hours (168 blood), so an unbandaged bite, or any neck wound, kills in hours. Bandage first.
- The zombie infection ends in death but you do not rise again yet (see IDEAS.md).
- Headless Chromium (software drawing) runs 20-35 fps in busy scenes; real Chrome with a graphics card should
  hold 60. Frames that bake new ground chunks take 15-30 ms in headless runs. With 150 zombies all in view at once in the town it
  drops to 36-40 fps here (see the Milestone 5 performance log).
- Picture memory: the sprite bank may use up to 96 Mpx (about 380 MB) and the ground cache 48 Mpx (about 190 MB); a walk round the
  town settles at about 63 Mpx and 48 Mpx.
- The map reveals a disc of ground through walls (not line of sight).
- The git pre-commit hook lives in `.git/hooks`, so a fresh clone does not have it: run
  `npm run hooks` once after cloning (noted in CLAUDE.md).

## Performance log (Milestone 6, holding out)
Same tools and the same caveats as below (`node tools/siegeperf.mjs`, `node tools/crowdperf.mjs`; headless Chromium draws without a graphics card).
Against the 0.5.0 files, three runs each: 150 zombies wandering 55 to 57 fps (0.5.0: 43 to 49), chasing 49 to 56 fps (0.5.0: 38 to 42), drawing 18 to 21 ms a frame when 150 stand about
(0.5.0: 25 to 30 ms). 150 zombies against a barricaded house: 54 to 60 fps, simulation step 0.7 to 0.8 ms mean and 2.5 to 2.6 ms worst, 35 path searches per game second. The slow
frame when walking into new ground fell from 50 to 67 ms to 26 to 29 ms in Phase A.

## Performance log (Milestone 5, the town)
`node tools/perf5.mjs [frames hitch load memory]` and `node tools/perf.mjs "<query>"` in headless Chromium (no graphics card, so
drawing is done by the processor: treat as relative). Frames are 16.7 ms when it holds 60.
| Check | Result |
|---|---|
| Town, 250 zombies from a new game (most dormant), `?scenario=m5_mainstreet&zombies=250` | 55.9 fps, median 17.0 ms, 95th 23.3, worst 35.5; drawing 6.6 ms, simulation 0.65 ms |
| A lap of the map for 10 minutes, 250 zombies (`perf5 memory`) | 55.5 fps over the last 3,000 frames, 95th 33.3 ms, worst 50.1 ms |
| Memory over those 10 minutes | JS heap 25.1 MB at the start, 26.3 MB at most, 26.1 MB at the end; sprite pictures settle at 63 Mpx after the second minute; the ground cache stays at its 48 Mpx limit; nothing grows after laps 1 and 2 |
| 150 zombies packed round you in the town centre (66 in view), all awake | 36 to 40 fps: simulation 1.5 ms, drawing 8 to 14 ms of processor time; the rest is the browser painting 66 figures without a graphics card (the Milestone 4 150-zombie scene, with about 20 in view, holds 59 fps here) |
| Walking 260 m of Main Street, zombies waking and sleeping, crossing six chunk lines | median 16.7 ms, 99th 33.5 ms, worst 66.7 ms (one frame); a new ground chunk bakes in about 15 ms without a graphics card |
| Saving (250 zombies, 0.4 MB of state) | 4 ms to snapshot, 4 ms to turn into text on the main thread; the database write is asynchronous |
| New game ready / load ready | 0.9 to 1.2 s (the brief wants under 3 s) |

What was changed to get there: ground chunks bake one missing chunk a frame and one ahead of the view; wall pieces that look alike
share one picture; a few wall, furniture and roof pictures a frame are painted just outside the view; far zombies are dormant.

## Performance log (Milestone 4, 150 zombies with every body system running)
`node tools/perf.mjs "<query>" --seconds=6 [--keys=KeyH]` in headless Chromium (no graphics card):

| Situation | fps | frame ms (mean / p95) | renderer ms | simulation step ms |
|---|---|---|---|---|
| m4_stress150 (150 zombies, wounds, an infection, needs part-way) | 59.6 | 16.8 / 18.9 | 1.4 | 0.90 |
| m4_stress150 again | 58.2 | 17.2 / 19.2 | 1.4 | 0.79 |
| m4_stress150 with the health window open | 55.4 | 18.1 / 21.5 | 1.5 | 1.10 |
| m4_sleep with 150 zombies, asleep at 20x (about ten steps a frame) | 52.2 | 19.2 / 21.9 | 2.0 | 0.43 |
| m2_stress150 (for comparison with Milestone 3) | 55.4 | 18.1 / 23.5 | 1.5 | 0.89 |

The needs, wounds and illness add nothing measurable to a step.

## Performance log (Milestone 3, inventory open with 150 zombies)
`node tools/perf.mjs "<query>" --seconds=6 [--keys=KeyI]` in headless Chromium (no graphics card):

| Situation | inventory | fps | frame ms (mean / p95) | renderer ms | simulation step ms |
|---|---|---|---|---|---|
| m3_overloaded + 150 zombies (in view only drawn) | shut | 56.3 | 17.8 / 22.4 | 1.3 | 0.54 |
| m3_overloaded + 150 zombies | open | 54.2 | 18.4 / 23.6 | 1.4 | 0.57 |
| m2_stress150 (150 swarming, all drawn) | shut | 42.8 | 23.4 / 32.1 | 2.1 | 1.16 |
| m2_stress150 | open | 43.2 | 23.1 / 30.3 | 2.1 | 1.06 |

The windows only rebuild their rows when something in them changes, so having them open costs
nothing measurable.

## Performance log (Milestone 2, 150 zombies)
`node tools/perf.mjs "scenario=m2_stress150" --seconds=6` (150 zombies, god mode, headless Chromium
without a graphics card):

| Situation | fps | renderer ms (mean / p95) | simulation step ms (mean / p95) |
|---|---|---|---|
| 150 closing in, only those in view drawn | 58.6 | 1.3 / 2.1 | 0.76 / 1.9 |
| 150 swarming the player, all drawn | 40.0 | 2.3 / 3.2 | 0.73 / 1.4 |
| 300 swarming, all drawn | 28.7 | 3.3 / 4.5 | 1.18 / 2.4 |

The game's own work is about 3 ms a frame at 150 zombies; the rest is the browser painting
without a graphics card. Chrome on a normal computer paints on the graphics card.

## Performance log (Milestone 1 and Phase A)
Measured with `node tools/perf.mjs "<query>" --seconds=5` in headless Chromium at 1600x900, which
draws without a graphics card: treat as relative numbers. fps is capped at 60 by the screen.

| When | Situation | fps | renderer ms (mean / p95) |
|---|---|---|---|
| Before Phase A | yard, zoom 1.3 | 39.9 | 20.4 / 28.6 |
| Before Phase A | yard + 150 placeholders | 22.9 | 27.0 / 28.4 |
| Before Phase A | lounge + 150 placeholders | 22.9 | 3.6 / 4.0 |
| After Phase A | yard, zoom 1.3 | 60.1 | 0.65 / 0.9 |
| After Phase A | yard + 150 placeholders | 35.1 | 2.5 / 3.0 |
| After Phase A | lounge + 150 placeholders | 35.9 | 2.6 / 3.1 |

What changed: fences (about 450 pieces) and walls are painted once into cached pictures; the ground
is re-painted at the exact zoom once zooming stops and copied onto whole pixels instead of being
stretched every frame (stretching cost about 16 ms a frame without a graphics card at zooms such as
1.3x and 2.2x). With 150 figures the remaining time is the browser painting the figures themselves,
which a graphics card does far faster.

## Next
- Milestone 6 "Holding out" (0.6.0) is built and proved; waiting for the owner to merge it and play it. Then Milestone 6B (upper floors and stairs) when asked. Do not start it before.
- Milestone 6B "Upstairs" (version 0.6.5): the brief is saved as `MILESTONE6B.md` (it wins over SPEC.md) and reference images 31 to 34 are in `reference/`
  (they came as attachments to the brief, not in the repository, so they were saved from there). Nothing of 6B is built. It starts at Phase A once Milestone 6
  (pull request 8) is merged into `main`, because the brief says to stop until `main` holds 0.6.0.
- Image 25_more_interiors.png (school, hall, servo, farm shed interiors) never arrived: those four were built from the brief's table. If it turns up, compare and tune.

## Decisions made
- No GitHub repository is attached to this session, so work is committed locally; pushing waits
  until one is connected.
- The player is drawn as a 1.8 m person, about 58 px tall at zoom 1 (spec says about 48 px). At
  48 px the player looks child-sized next to 2.1 m doors and 2.7 m walls. Sized in
  src/render/character.js (joint heights) and the sort box in src/render/renderer.js.
- Default zoom is 1.25x, which frames the house like reference 01.
- Lights in rooms switch on by themselves at night while the power is on (light switches can come
  with the power system later).
- Room light shows only for the building you are inside; from outside you see lit windows and a
  warm spill on the ground in front of windows that face the camera. Lighting whole rooms from
  outside lit up the roof, which looked wrong.
- A roof between the camera and the player fades to 30% like walls do (spec: "walls between the
  camera and you fade to 30%").
- Verandah posts are 2.3 m so the skillion roof sits cleanly on them.
- The debug panel's ` key works only with `?debug=1`, so players cannot open it by accident.
- Keys for later milestones (health, crafting, skills, map, F6/F9 quicksave) show a one-line
  "comes in Milestone N" message instead of doing nothing.
- Screenshots in `shots/` are not committed (they change every run).
- Catch-up: at most 5 steps of catch-up per frame at 1x, as the spec says. Fast-forward adds only
  the steps a 30 fps frame needs at that speed (20x: 24 a frame), so 20x holds at 30 fps or better
  and slows gracefully instead of stalling when frames are slower.
- E (use) and C (sneak) pressed while paused are ignored rather than saved for later.
- Tab is the inventory key in play, but moves between buttons while a menu or window is open.
- A door reopened while still swinging shut turns back the way it was going instead of flipping.
- Round things (player, trees, posts) sort as squares 0.7 x their collision radius
  (data/render.json sortBox), small enough to sit inside the circle.
- Sprites can be replaced by PNGs listed under `spriteOverrides` in data/render.json; the list is
  empty for now because all art is drawn in code.
- Milestone 2 brief (MILESTONE2.md) wins over SPEC.md. SPEC.md updated to match: character height
  58 px, Q to shout, zombie bashing and alert-cry noise radii, 12 zombies on the homestead, stamina
  overdraft and run lockout, drag-down timing, death screen contents.
- Ground tiles get a hairline outline in their own colour, and each ground chunk is grown by about
  1.5 device pixels, which removes the faint grid between tiles and chunks at every zoom.
- Walls and fences are cached pictures; a window wall keeps two (glass dark, glass lit).
- Phases B and C were built together: the zombie brain needs routes to behave, so they share a commit.
- Sight and noise follow the brief exactly; a zombie busy bashing ignores other noises, so a crowd
  at a door does not wander off to each other's banging.
- Zombies at a door spread along it so several can bash at once.
- Doors can be opened or shut from 1.6 m (hands reach 1.35 m), so you can shut a door behind you
  from clear of its swing.
- Clicking on a zombie's body aims at it (the mouse otherwise aims at the ground under it, which is
  behind a standing zombie).
- New games pick a fresh seed (the map's bushes and the zombies change); `?seed=` fixes it, and
  Try again keeps the same seed.
- Bodies lie along the screen's left-right line (north-east to south-west) so they read as lying
  down; end-on they looked like someone standing.
- The death screen fades to 80% black so the world stays faintly visible, as in reference 08.
- The lure play-through: shout from just inside the open front door, shut it and slip away; the
  zombie at the gate comes to the house to look. Shouting from cover round a corner does not work,
  because walls between cut the shout to 60% each.
- Added an `m2_escape8` scenario (eight coming from the road) for the escape play-through; the
  `m2_horde8` ring is the "overwhelmed" test. Added `m2_combat` for the reference 05 comparison.
- A window with furniture under it cannot be climbed through (its tile is blocked).
- `?zombies=N` (0-400) and `?placeholders=N` URL parameters.
- After the first play test ("no zombies"): new-game zombies now start in a ring 20 to 35 m from the
  player (still outdoors, still at least 20 m away), instead of anywhere on the 128 m map; walking
  round the yard, one comes into view within about 10 s. Unseen zombies' groans are heard, and named
  in the log ("You hear a groan to the south-west"), out to 32 m instead of 16, so you know they are
  out there before you see them.
- The game checks its own build stamp (src/core/build.js) against data/version.json at start-up;
  if the browser kept old code after an update (GitHub Pages lets browsers keep files for ten
  minutes), it fetches every game file again and reloads once. The commit hook writes both stamps.
- Milestone 3 brief (MILESTONE3.md) wins over SPEC.md. SPEC.md updated to match: G to throw and T for
  the torch, load stages and bag sizes, what cancels a timed action, homestead loot rooms and guarantees.
- Carrying is one list ("pool"): bags you wear add to how much you can carry comfortably and count
  toward your load, but things are not filed into a particular bag. That is what the brief's rules
  describe (taking a bag off keeps what you hold), and it keeps the windows simple. A bag that is
  not worn is just an item and holds nothing.
- Small food is food of 0.5 kg or less (stacks of 10); drinks do not stack (the brief lists only
  nails, small food and medical as stacking).
- Multi-serve food (bread, cheese, jam...) has serves like drinks; each Eat takes 4 s and one serve.
  Raw food (rice, pasta, flour, potatoes, eggs, frozen snags) and coffee and tea are greyed "Needs
  cooking" / "Needs hot water" until cooking arrives. Medical things are greyed "Nothing to treat yet".
- Taking clothes or a bag off takes as long as putting them on (2 s / 1.5 s); putting a weapon away
  0.5 s. The brief gives only the putting-on times.
- E on a weapon on the floor swaps it for the one in your hand (as in Milestone 2), now taking the
  move time plus the 0.8 s equip time; the weapon you held is put down beside you.
- Kitchen counters count as cupboards (20 kg); bedside tables, the chest of drawers, the desk and
  the hall table as drawer units (8 kg); the TV cabinet, bathroom and laundry cabinets as cupboards;
  the bookshelf as a shelf. The stove, beds and seats hold nothing.
- Guaranteed loot is put into a container chosen from the seed among those that fit (the fridge for
  water, the pantry for tins, one of the kitchen counters for the can opener, the small bedroom's
  wardrobe for the backpack, one of the laundry shelves for the torch and batteries), on top of the
  random loot, five stacks at most. The laundry also gets a spare Batteries with the torch.
- A container holds at most five stacks, so plentiful loot adds about a third, not a full half, to
  what is found (scarce halves it as the brief says).
- Reach (1.6 m, nothing solid between) uses the same rule as sound: walls, closed doors and unbroken
  windows block it; fences and open doorways do not, so you can reach the letterbox over the fence.
- E acts on what the mouse points at when it is in reach (the line of sight through the mouse picks
  the first thing it meets), otherwise on the nearest thing; doors win ties, so E still shuts the
  door you face in a hurry.
- The torch lights the whole view cone a little and a 70 degree beam well. It changes nothing by day.
- A thrown lure goes over fences but not through walls, closed doors or windows (it drops 0.3 m on
  your side). Its noise is muffled like any other.
- Weapons found in containers are worn (35 to 100% condition); the bat and picket start new.
- Milestone 4 brief (MILESTONE4.md) wins over SPEC.md. SPEC.md sections 10 and 11 updated to match:
  thirst x1.5 / x2 with heat, the heat need's parts, stress and boredom effects, sleep rates by bed,
  couch and floor, condition and blood replacing the health bar, clothing wear, `?infection=`.
- Milestone 4 decisions (where the brief left room, or two of its rules met):
  - Boredom's "stress +1 an hour" would never add up, because calm takes stress away at 0.5 to 1 a
    second. So the stress that boredom adds is kept apart and stays while you are bored; calm takes
    away only the stress of being chased or hurt.
  - The old Milestone 2 rule (slower at low health) is gone; below half blood you are slower and
    the view dims instead. player.health is the lower of condition and blood, for older code.
  - A zombie's hit no longer does a fixed 8 to 14 damage: it makes a wound, which costs 4 to 12
    condition at once (x1.5 when you are down) and then bleeds. A hit your clothes block still
    counts as a hit (stress, stagger, it stops what you were doing) but leaves no wound. Clothing
    worn to 0 condition blocks nothing but stays on.
  - Work shorts cover the upper legs only: half of all leg hits land there.
  - Food in the table is eaten whole; drinks go by the serve. Noodles and onion need cooking.
    Found food is already part way to stale (up to 0.6 of its keeping time).
  - The sun has no daylight factor: nights are 21 to 26 degrees, so the sun adds nothing then.
    The verandah, a roof overhead and the shade of a gum tree (2.4 m) count as shade.
  - Taps are on the kitchen sink, the bathroom vanity and the laundry trough, so their right-click
    menu has both search and water lines; E on a sink still searches it. The stock trough is for
    splashing only.
  - "Stops 80% of the bleeding" means the wound bleeds at a fifth of its rate, not an 80% chance.
    Strips are for scratches, stop the bleeding and never get dirty.
  - As in reference 14, a wound has to be unbandaged to be cleaned or stitched. A dirty bandage
    brings back the risk of infection even on a cleaned wound. Stitching hurts (+10) for 12 hours.
  - A splint halves a fracture's penalties and its pain; a splinted broken leg still cannot run.
    A hurt arm, hand, leg or foot counts until it heals; the worst one decides.
  - Antibiotics: a dose less than 8 hours after the last is refused (nothing wasted); a course left
    a day starts again; three doses cure a bacterial infection and nothing else. Painkillers are
    refused while the last ones work.
  - The bacterial infection shows as Feverish at once and Very ill once it starts costing
    condition after a day. The zombie infection shows nothing until Queasy, Feverish at 24 hours,
    Very ill 12 hours before the end and Failing 4 hours before; it does not drain condition first.
  - Asleep you also wake when a need reaches its worst (the brief already drops to 1x then) or
    when your condition word gets worse; you cannot lie down with a need already at its worst.
    Treatments and other commands wait until you are awake.
    Asleep your eyes are shut: no zombie is "seen", so nothing adds stress or drops the speed.
  - Newspapers and cards are not used up; they help once an hour.
- Milestone 5 brief (MILESTONE5.md) wins over SPEC.md. SPEC.md sections 16, 18 and 24 updated to match:
  seven farms (not eight), the zombie counts by district, the full-simulation window, and the saving rules.
- Milestone 5, Phase A decisions: the old one-house map stays as `homestead` (the test map every earlier
  scenario, test and play-through uses, with its old coordinates); the town is a new map, `carrow`, that stamps
  the homestead map in whole at (0,192) before anything else (`blocks` in the map file). A test compares the two
  tile for tile (terrain, rooms, edges, doors, furniture, props and their looks, loot, starting items). To make
  that hold, block terrain noise, prop looks and scatter use block-local positions, and the M3 loot guarantees
  name the Pryor house. A scenario may name its map (`new_town` does); New game uses it. `?map=<id>` picks a map.
  The Pryor link road (dirt, x 60 to 68, y 128 to 184) bends east along y 184 to 191, outside the block, then south
  down x 128 to 135 to meet Carrow Creek Road, which is sealed on 8 m past the block's east edge.
- Speed on a full-size map (40 farmhouses, 250 zombies, headless Chromium with no graphics card): `createSim`
  114 ms, a step 0.44 ms, ready in 0.35 s. The hitch was ground chunks: three or four baked in one frame took
  70 to 97 ms. Now one new chunk is baked a frame and the one just beyond the view is baked ahead; worst frame
  41 to 52 ms while running into new ground (97 before).
- Milestone 5, Phase B decisions (saving):
  - A load rebuilds the world from the seed, map and options (`createSim`), then overwrites the changing state
    in place (`src/save/snapshot.js`). It is in place because several systems keep a handle on `sim.player` in
    event handlers. What a load cancels: queued timed actions, a swing, a throw winding up. Live references are
    saved as indexes and joined up again: a bashing zombie's door or window, a dead zombie's body container, and
    the weapon in your hand (it is the item in the main-hand slot). One closure variable (`wasBleeding`) moved
    onto `sim.flags` so it is saved.
  - A save is one JSON text plus its checksum (a 53-bit hash). A newer save is refused; an older one is brought
    up with migrations in order (none needed yet). `tests/fixtures/save_v1.json` is a real format-1 file kept
    for the migration test. Fields JSON would lose (NaN, Infinity, undefined, Maps, typed arrays) are encoded and
    decoded; the encoder refuses functions and class instances rather than lose them.
  - Storage is one small interface: IndexedDB for real, an in-memory store for tests and for a browser with none.
    Each save replaces the slot and makes the old one the backup in a single transaction, but only within the
    same game (every game has an id): a different game taking a slot drops the old backup, so a backup is never
    another game. Death with permadeath on deletes a slot only if this game has written to it. A delete waits for
    any save on its way. Saves queue so two never race.
  - A game that has no slot (a `?scenario=` test situation) is never saved, and F6 says so. A new game from the
    menu saves into slot 1 with permadeath on until Phase G's New game screen lets you choose.
  - The "identical next 1,000 steps" test compares the save's own view and an independent dump of every key of
    the simulation, and a test makes any new top-level key of `sim` an explicit decision (saved or rebuilt).
  - One save costs about 8 ms on the main thread (a 0.55 MB state, 250 zombies, everything searched); the
    database write is asynchronous.
- Milestone 5, Phase C to F decisions (the town):
  - Buildings are data written by generators in `tools/gen` (furniture recipes, wall types, building templates, the map,
    the loot tables); the JSON they write is the truth the game reads and can be edited by hand. House design for each lot
    is fixed in the map data; the seed varies colour, mirroring and clutter, so a guarantee holds for every seed.
  - The Pryor compound was sealed (road barriers at its east end plus fences): the town hides those eight barrier props
    through the block's `hide` list (their ids are unchanged), so you can walk out onto the road.
  - Locked doors: `locked` on a door record, saved with the doors. A crowbar forces one in 8 s with 12 m of noise (at the
    start and when it gives). Every building has at least one door that is not locked, and windows can always be broken.
  - Food ages from the start of the game: a container's contents are rolled when first searched, with age =
    the usual found age + the hours since the game began (a powered fridge counts one fifth). Same seed, same loot, at any time.
  - "A can opener in at least half the houses" is a `share` guarantee: 60% of the houses, picked by a seeded shuffle.
  - Shelves and fridges are drawn bare once searched and emptied (a bare look is a recipe named in `emptyVariant`).
    Taking only some of the things leaves the stocked look.
  - Zombies: quotas per district in the map file (centre 100, residential 90, outskirts 30, rural 30), shared out in
    proportion for `?zombies=N`, 10 to 30 per cent of each district indoors. A zombie more than 8 m outside the 5 x 5
    chunks round you is dormant: it keeps its place, drifts a few steps now and then and has no senses; waking one makes
    it idle where it stands. Dormant zombies use a hash of their id and the time, not the random generator, so the
    simulation window never changes anything else. The tier is saved.
  - Wall pieces that look alike share one picture (a 3 m repeat), cutting 11,500 sprite records to 6,100 with identical pixels;
    a few pictures a frame are painted just outside the view so walking into a new street does not paint a hundred at once.
- Milestone 5, Phase G and H decisions (map, menus, proof):
  - The map is turned 45 degrees so up on the map is the way W walks you (north-west); the compass shows north up and to the
    right, the same words the log uses. Fog is explored cells of 2 m with soft edges. A building's name shows once you have been
    within 14 m; houses, sheds and caravans have no name. Zombies are never drawn. The game does not pause while it is open.
  - Format 2 of the save adds explored ground, known buildings and markers; format 1 saves load with nothing explored.
  - New game saves into the slot you pick (asking first if it holds a game), with permadeath on by default; the zombie
    amount is Few 125, Normal 250 or Many 375 (the town's usual crowd, scaled), and `?zombies=` still overrides it.
  - Debug (`?debug=1`): chunk borders now also show the 5 x 5 simulated chunks in green; Reveal map; Zombies by district;
    Force a damaged save (the undamaged one becomes the backup); clicking the map teleports you while the panel's teleport
    switch is on.
- Milestone 5, review fixes (an independent reviewer read the whole milestone against the brief, looking first for anything that
  could lose a save):
  - With permadeath off, Try again and New seed on the death screen used to start a new game straight into the slot and
    drop the saved game and its backup. They now ask first ("Slot N still holds your last save"), and Load last save has the focus.
  - A save whose newest record was damaged used to push the damaged record into the backup slot at the next save, losing the
    good one. A damaged record is no longer rotated into the backup (the store has a third mode, `keep`).
  - A save carries a fingerprint of the town's fixed layout (doors, windows, buildings). A save made against a different
    town is refused with its own message, left in the slot and can still be exported, instead of putting locks and damage
    on the wrong doors.
  - A save carries a counter; a tab that loaded a game cannot overwrite what another tab has saved since (it says so).
    Loading waits for saves already on their way. Quitting to the main menu saves first.
  - The main menu comes up even when the browser has no storage at all (every slot empty, and it says so); an imported
    file with no slot summary is refused.
  - Every house now has the kitchen, lounge, bath and bed the brief lists (the furnishing tries every wall and falls back to a
    single bed); no caravan door is locked and every building has a door that is not (a test checks).
  - Not changed: the map reveals ground in a disc, through walls (not line of sight); the map screen and the debug panel call
    the simulation directly for markers and teleporting rather than through commands.
- Milestone 6 brief (MILESTONE6.md) wins over SPEC.md. SPEC.md section 26 updated: upper floors moved to a new Milestone 6B "Upstairs";
  failure days, skills, storms, generators and boiling follow the brief. Tools: ponytail and feature-dev are not used in this milestone.
- Milestone 6 keeps 0.5.0 saves loadable. `tests/fixtures/containers_v2.json` (made once from 0.5.0 by `tools/make-container-fixture.mjs`)
  lists every container, door and window of the town for four seeds, and a test fails if any later change moves or renumbers one. So
  furniture in the four interiors compared with reference 25 is edited in place, and anything new is added at the very end of the
  map's scenery list; windows and doors are not added or moved.
- Milestone 6, Phase A (done): signs, cars, speed, four interiors, menu sizes.
  - Baked pictures now land on whole device pixels (`SpriteBank.drawRec`, zombie-free scene cost fell from about 11 ms to 3 ms of
    drawing in the headless test). Crowd of 150 zombies: 40 to 46 fps before, 54 to 59 after (headless, software drawing).
  - A zombie picture cache was tried (one copy per zombie instead of thirty canvas calls) and dropped: no gain once the pixel
    snapping was in, and it would have quantised the walk.
  - Big pictures (long roofs) are baked in strips of about 600,000 pixels, only the strips in view, and a warm-ahead picture is
    painted straight away within a 5 ms budget per frame. Walking 260 m along Main Street: slowest frame 26 to 29 ms in three runs
    (was 50 to 67).
  - Menu: the two columns shrink to the window (stack under 860 px wide), menu screens scroll, Esc closes New game, Load and Import,
    the message log is as wide as the room beside the Condition panel allows, the death card fits down to 440 px tall.
- Milestone 6, Phase B (done): skills and books.
  - `data/skills.json` holds every number; `src/systems/skills.js` (XP, levels, effects, time-based XP), `books.js` (reading rules and
    progress), `lightcheck.js` (daylight, lit room or lit torch), `src/ui/skillswin.js` (K window and the book panel).
  - Decision: a handbook's doubling lasts while the level is at or below the last level in its range ("until you pass the last level in
    the range", so Book One doubles through level 2 and stops at level 3). It starts when the book is finished, not while it is half read.
  - Decision: reading progress is written on the book copy every step (so saving mid-chapter keeps it); a zombie coming into view or
    the light going puts the book down, keeping what was read.
  - Save format is now 3 (`src/save/migrate3.js`): skills at 0, every generic skill book becomes one of the eight, chosen from the seed
    and the item number. Later phases add their own parts to `restoreSim` with defaults, so one format bump covers the milestone.
  - Existing loot tables: the old skill book chance is spread over the eight (Book One twice as likely as Two); a Carpentry Book One is
    guaranteed in the hardware store and the school (tested over 200 seeds and three scarcities).
  - Play-through 3 (`tools/playthrough6.mjs 3`) reads a book, stops, saves, closes the browser, reopens, finishes it.
- Milestone 6, Phase C (done): barricades.
  - `data/barricades.json` (numbers), `src/world/bars.js` (what a barricade is made of and how a blow is taken), `src/systems/barricade.js`
    (rules, materials, timed work), `src/systems/materials.js` (counts from your pack and what lies or sits within 2 m), `src/render/bardraw.js`
    (planks, sheet metal, tarp, splinters), `src/audio/building.js`.
  - Decision: the pieces are separate objects on the door or window (each with its own hit points) and take the blows first, newest first,
    then the glass or door; so planks visibly fall one by one and a full window (350 in all) lasts 42 s against one zombie, 21 against two.
  - Decision: sheet metal and planks do not go on together: planks come off first (the brief says metal replaces planks). A tarp goes with either.
  - Decision: a zombie waiting for its turn at a barrier stands beside it; the zombies' path cost counts a barricade's remaining hit points
    (`barricadePerHp`), so a fully barricaded window makes the door or another window the cheaper way in.
  - Planks on the far face of a wall are drawn through the opening only, and drawn brighter when the wall is faded, so they stay readable.
  - A barricade, the damage on it and the splinters are saved with the door or window.
- Milestone 6, Phase D (done): dismantling, materials, crafting.
  - `data/dismantle.json`, `src/systems/dismantle.js` (rules, time, yields), `src/world/removal.js` (out of collision and paths; saved as the
    list `sim.removed`), `data/crafting.json` + `src/systems/crafting.js`, `src/systems/traps.js` (can tripwire), `src/ui/makewin.js` (B).
  - Decision: planks now stack 10 (still 1.5 kg each) so 24 of them are 3 stacks; the guarantees for the hardware store are spread over
    containers that no other guarantee uses, and all the new guarantees are added at the END of the list so the numbers of the older ones
    (and what a 0.5.0 save rolls in a container it has not opened) do not change.
  - Decision: "10 Carpentry for each material used" is 10 for each kind of material in a recipe (a bat and nails earn 20), not for each nail.
  - Decision: furniture that cannot be taken apart (sinks, stoves, toilets, baths, fridges, washing machines, vehicles and so on) is simply not in
    `dismantle.json`; loose furniture loses to any item or door when you click on it.
  - A sprung tripwire drops its two cans and its wire; one you set and did not spring is saved and loads as it was.

- Milestone 6, Phase E (done): building.
  - `data/buildables.json` (seven structures: fence, wall, door and frame, crate, bed, rain collector, campfire), `src/systems/building.js`
    (rules, timing, materials, take-down), `src/systems/sealcheck.js` (the "does this close a room" test), `src/world/structs.js`
    (built walls, fences and doors are real edges and doors in the world), `src/ui/placing.js` + `src/render/ghostdraw.js` (the ghost:
    green where it can go, red with the reason where it cannot; R turns it, Esc stops, click builds, you walk over first).
  - Saved as a list of changes (`sim.built`); the layout fingerprint of the map is worked out once when the world is built, so a built
    thing never makes a save look like it belongs to another map (a test checks). Saving and loading gives the same next 1,000 steps.
  - Decision: a built wall, fence or door has hit points (wall 200, fence 80, door 150, raised by Carpentry); zombies bash it like a
    barricade and it is removed when it breaks. Their paths treat it as expensive (`structureCost`), so they try the open way round first.
  - Decision: you cannot build on yourself, a body, a zombie, a door's tile, furniture or water and road ground, and a wall that would
    leave you in a closed space with no door, gate or opening to get out by is refused (`buildSeal`; a door, a gate, an opening and a barricaded door all count as ways out, and so does
    any space as big as 3,500 tiles, which is open country).
  - Decision: taking something down gives back half the materials (rounded down), and a crate must be empty first.
  - A rebuild of the collision index after each build costs about 2 ms in the town (measured), so nothing hitches.
  - The Build tab fits at 1024x600 (bottom 547 of 600). Built things look the same after a save and load (checked in two pictures).
  - The rain collector and the campfire are placed here with their water and fire records; what they do (filling in rain, boiling) is Phase F.
- Milestone 6, Phase F (done): power and water fail, storms, fire, generator, fuel.
  - `data/utilities.json` holds every number. `src/systems/schedule.js` (failure days and the storm calendar, pure functions of the world seed),
    `utilities.js` (state in `sim.util`, one tick a game minute, which buildings have power), `weather.js`, `radio.js`, `fire.js`, `generator.js`,
    `fuelpump.js`, `utilactions.js` and `utilchoices.js` (the jobs and the menus), `src/render/firedraw.js` (flames, exhaust, the lead, gloom and
    rain), `src/audio/utilities.js` (rain, thunder, engine, crackle).
  - Decision: failure days are rolled from the world seed with a stateless hash, never from the game's random stream, so loot and zombies are
    exactly what they were. The water goes on a day from 3 to 15 and the power from 5 to 20, each at an hour from 08:00 to 20:00 (so you see it).
    A 0.5.0 save rolls them from its seed too, but always after the day it is already on.
  - Decision: `building.wired` is what a building has (a template with power), `building.power` is what it has now (mains on, or a running
    generator connected to it). Lights, window glow and fridges all read `power`, so one switch does all three.
  - Decision: a fridge keeps food five times longer only while it has power. Things first found in a fridge after the mains failed have aged a fifth
    as fast only up to the failure (a generator keeping a never-opened fridge cold is not counted back in time).
  - Decision: a fuel can now holds 5 L (it was 20; the item is migrated), a generator comes with an empty tank, and its `uses` is the litres in it.
    The servo's tanks hold 200 L under the forecourt; every fill draws them down. With the power off the same pumps work by hand (14 s, 12 m noise).
  - Decision: a storm lasts 1.5 to 3 hours from 12:00 to 19:00 and fills a collector at 8 to 14 L an hour; the first is on a seeded day from 5 to 10, then
    about a day in six. It dulls every noise to 70%, darkens the sky a little and draws rain. Tanks are not filled by rain (only collectors).
  - Decision: a campfire is lit as it is built, burns 180 minutes, takes 90 more a plank (6 hours at most), and needs a lighter or matches to relight.
  - Decision: the generator is part of `sim.built` (a record with its fuel, switch and connection), so it is saved and restored in order like a crate.
  - Guarantees added at the end of the list: a generator (empty) in the hardware shop's tool shelving, 4 full cans at the servo (two drums/crates),
    1 full can in a drum in every farm shed.
- Milestone 6, Phase G (done): pressure.
  - `data/pressure.json`, `src/systems/pressure.js`. Every 2 s at night (daylight under 0.5) a calm zombie within 20 m that can see a lit window or a lit campfire goes to look
    (`investigate`, kind `light`). A window shows light when the room behind it is lit and powered and nothing over it blocks sight (a tarp, sheet metal or a second plank; the
    same rule `blocksSight` that stops zombies seeing through). The lighting layer uses the same rule, so a covered window no longer glows (reference 29, "Tarp: hides light").
  - Nightly visitors: night 1 (the evening of day 1) has none; each later night 1 to 4 (seeded) calm, active zombies that already exist and are between 9 and 150 m away are each sent to a
    spot 10 to 20 m from you, at a seeded time in the first 7 hours after 20:30. No zombie is ever made for this. A save keeps the night's schedule; an old save is treated as if tonight's had been sent.
  - A barricaded or built barrier being hit (`zombieBash` with `bar` or `built`) or a tripwire rattling within 45 m wakes you, says which way (compass words), and drops 5x or 20x to 1x. The same line comes at most every 20 s.
  - Decision: the older "Something is hammering to the north-east" line (an unseen bash you hear) stays; the new line only comes for a barricade or a wall of yours, so it means "your defences are being tested".
  - Death summary: days lasted (whole days), planks put up (planks and sheets), structures built. The card still fits down to 440 px tall (stats go two to a row in short windows).
  - Play-through 7 (night, lit window, tarp) passes.
- Milestone 6, Phase H (done): debug tools, tests, play-throughs, the scripted week, performance, review.
  - Debug panel, "Holding out": Give materials, Set skill, Start a storm (a saved storm that stands in for the day's own, two hours), Jump to day (see below), spawn a group
    of zombies where you click. `?power=N&water=N` fix the failure days of a new game (0: already off at the start). The generator's 30 m noise ring (and 15 m inside it)
    stays on the Noise circles overlay while it runs (reference 30).
  - Decision: "Jump to day" is not a shortcut through the rules: `src/debug/skip.js` runs the real simulation with nothing pressed, without drawing, in slices, and stops
    at once when the condition drops or something awake is after you. Food ages, fires and fuel burn, failures and visitors happen. About 1 game day takes under a minute.
  - Found by the new save test: a zombie's route kept a live reference to the door or window it meant to break, so a save made mid-route held a copy of it (and a loaded
    game's copy drifted from the real one). Routes now keep only where the barrier is. Saves with the old copies still load.
  - `tests/holdout.test.js`: a zombie breaks a built door and a built wall in the time their hit points give; a real 0.5.0 save loads as 0.6.0 (no barricades, skills 0, failure
    days after its own day, 20 L can becomes 5 L, no visitors owed); the Pryor shed's items reach an unsearched shed and not a searched one; one save in the middle of everything
    (half-read book, boost, damaged wall and barricade, crate, fire, running connected generator, tank and collector, wire, storm, visitors, a zombie mid-bash) matches for the next 1,000 steps.
  - Play-throughs (real keys and clicks in Chromium): `node tools/playthrough6.mjs` has seven (take furniture apart and barricade; two zombies break a window in a
    measured time; read a book; build a fence, wall, crate and bed; the mains power and water fail and a generator, campfire and boiling carry on; a night with a lit
    window and a tarp), all pass with a clean console. The eighth is `node tools/playthrough8.mjs [seed] [lastDay]` (below).
  - Review by a fresh agent (109 tool uses) against MILESTONE6.md. It found the barricade menu was broken for doors and windows (the action's `t` was overwritten by the
    timer: fixed, renamed `bt`, with a test that goes through the menu commands), far visitors that fell asleep on the way (they now stay awake for 360 minutes and walk in
    28 m legs), a broken wall that came back after a save, a damaged wall that kept its damage as its maximum, a generator that lost a hundredth of a litre in a save, and
    smaller things (floor items through walls counted as materials, strings that belong in `data/text.json`). All fixed, each with a test; 399 tests now.
  - Decision: with no hammer or crowbar you can still take planks off by hand, three times as slowly (`remove.bareHandsFactor`), so you can never nail yourself into a room.
    Putting a plank up still needs a hammer.
  - Decision: you will not fall asleep while the generator's fumes are at the warning level in your building (reason: "The air is bad round here..."), and a sleeper is woken
    every minute they are still there.
  - Decision: a built wall that has been broken is `gone` in the save, and a damaged one saves its current hit points apart from its maximum.
  - Play-through 3 failed in two places when it ran at the same time as the week bot, and I first put it down to the loot tables (eight books where there was one). That was wrong:
    the Pryor kitchen and fridge hold exactly what they held on 0.5.0 for that seed (checked by rolling them in both versions). Pass 3 waited a fixed 1.8 s for a search that takes
    1.5 s of game time plus the start-up, which is only just enough, so it now waits for the search to finish (the check itself is as strict as before). Pass 5 found no can opener on one run and
    found it on the next: the same timing. Pass 1 (walk to 22 containers) misses one now and then on 0.5.0 as well. Run alone, all eight pass.
  - Performance (headless Chromium, no graphics card, so relative; `node tools/siegeperf.mjs`, `node tools/crowdperf.mjs`; the 0.5.0 numbers are the same script run on the
    0.5.0 files in a second checkout, three runs each, back to back):
    | Check | 0.5.0 | 0.6.0 |
    |---|---|---|
    | 150 zombies wandering, about 38 in view, frames per second | 42.9, 44.9, 49.4 | 55.2, 57.1, 57.1 |
    | 150 zombies chasing, about 85 in view | 38.1, 40.5, 41.7 | 48.5, 50.8, 56.0 |
    | 150 zombies standing, drawing and painting per frame | 24.8, 25.1, 29.7 ms | 17.9, 20.4, 20.7 ms |
    150 zombies against a house with two planks on all 21 of its windows and doors (siegeperf: the crowd on the house for about 24 seconds of real time in three stretches, then the simulation
    stepped by hand for 30 game seconds), two runs: 54 to 60 frames a second, 95th percentile 16.8 to 33 ms, worst 33 to 50 ms; a simulation step costs 0.7 to 0.8 ms on average, 1.3 to 1.4 ms at the 95th
    percentile and 2.5 to 2.6 ms at worst; the zombies ask for 35 path searches per game second (the budget is 4 a step). The planks came off 3 of the 42 and one door of the house went down, and six zombies
    were inside at the end; four doors or windows of other buildings nearby went down as well (the tool now counts the house's openings and the rest apart).
  - The scripted week, `node tools/playthrough8.mjs week-run 8` (seed `week-run`). A bot plays from a new game on the Pryor place. It walks, fights, opens and nails by real key presses and mouse clicks, and presses the first-aid buttons with in-page clicks; it reads the game's state to decide what
    to do and where things are, sets the game speed through the page (the 1x, 5x and 20x a player has keys for), and uses debug only to skip idle time and sleep, with the real simulation running and the skip
    stopping the moment something is after it or it is hurt. It took ten attempts to get a bot that was not simply stupid; each death came from something the bot did or failed to do, and taught
    it something (drink, eat, sleep when the body asks; fight when something is within 6 m; keep to one room; stand clear of a door's swing to shut and nail it; bandage; keep the
    bandages when it puts the junk down). It secures one room, the main bedroom, not the whole house: the brief says "secure the house", and this is the part of it the bot does. The tenth (the same script with the bandage fixes) reached the morning of day 8 (06:49), 6.99 game days from a new game.
    What it found: the first day is a lot of work (looting the house and shed, then taking furniture apart for planks: about 8 game hours before the save at 15:01); in the last run only one of
    the four pieces came apart (the bot could not reach the others), so it had 5 planks and used them all on day 1; after that it lived by fighting at the bedroom door with a steel pipe (17 down,
    12 hits taken). What nearly killed it: on day 4 a fight left five wounds with no bandages left and blood fell from 92 to 9 over eight hours before the wounds closed on their own.
    What ran short: planks (none after day 1, only 2 up at the end), then bandages and adhesive strips (the game lets you tear clothes into rags, as play-through 4 shows, but the bot put its spare clothes down with the junk and never tore any, so this is the bot's limit, not a shortage in the game), then food (2 items left at 02:38 on day 8, so it had about two more days),
    never water (it filled bottles at the tap while the mains were on). Players would need about 63 real minutes for the week (2,773 game minutes of active play at 1x, 4,161 waiting
    indoors at 5x, 3,473 asleep at 20x); the bot took 32 minutes of wall-clock time. The bot was often refused the bed ("could not lie down"). The rules that do that are a zombie in view, stress or pain at their limit, or a need at its worst; I did not log which applied each time.
    The limits of this proof: on this seed the mains water fails on day 12, the power on day 8 (after the run ended) and the first storm is on day 9, so the week did not meet any
    failure (play-through 5 of `playthrough6.mjs` covers them separately); the bot does not use the Build tab, a campfire, a collector or the generator.
  - Older checks after Milestone 6: `npm test` 399 pass; `playthrough.mjs` 7 of 7; `playthrough3.mjs` 8 of 8 run alone (see above); `playthrough4.mjs` 8 of 8;
    `playthrough5.mjs` 9 of 9; `shots.mjs` 45 scenarios, clean console; `m6shots.mjs` clean, pictures beside references 26 to 30 looked at.
- Milestone 6B brief (MILESTONE6B.md) wins over SPEC.md. SPEC.md section 6 and section 26 (6B) updated to match. Tools: ponytail and feature-dev are not used in this milestone.
- Milestone 6B setup: MILESTONE6B.md and images 31 to 34 had been pushed to the Milestone 6 branch after pull request 8 was merged, so `main` (0.6.0) did not have
  them. The work is on a new branch, `milestone-6b-upstairs`, from `main`, with that one setup commit brought across.
- Milestone 6B, Phase A (done): carry-over fixes.
  - Tall fence: a new buildable (`tallfence`, 3 planks, 6 nails, Carpentry 0, 8 s, 100 hit points) on a new wall type `built_fence_tall` (1.8 m, blocks movement, sight
    and, like a wall, muffles sound). It is drawn as a paling fence, nearly twice the height of the low one, and goes see-through like a wall when it hides you. The low
    "Fence (1 m)" still lets you see over. The new wall type is added at the END of `data/walls.json` so no wall type changes its number. Outdoors only: neither side of
    the edge may be inside a building (the brief's Phase G lists it with the rain collector and campfire). Zombies bash it like any built wall (a test has one break it).
  - Play-through 3 waited fixed times for things that take game time (a search 1.5 s, a transfer, opening a tin 4 s); a busy machine draws fewer frames, so game time
    runs behind the clock and the waits fell short. It now waits for the game's own state (the container searched, the hands free, the tin open, the gate open). Run
    as two copies at once while the test suite and screenshots ran: 8 of 8 on the first pass.
  - Main Street at the normal zoom and from further out (1.25x, 1.0x, 0.75x): every shop sign shows its whole name and every parked car is whole. One thing was wrong:
    standing on the far side of the street, the whole roof of the State School (and other long buildings) vanished. A tall thing fades when it is in front of you
    and overlaps you on screen, and "overlaps" used the picture's bounding rectangle, which for a long building lying across the screen covers empty ground beside it.
    It now uses the box's real outline on screen (a hexagon, `outlineHits` in `src/render/fade.js`), so only what really covers you fades.
- Milestone 6B, Phase B (done): floors, stairs and the world model.
  - `data/floors.json` holds every number (storey 2.7 m; stairs 1.2 x 3 m, 7 treads; speeds; sight 3 m; sound x0.5 and x0.8; stair footsteps).
    `src/world/stairs.js`: a flight's geometry, stepping on and off, climbing (`moveBody` moves any body: on a flight, onto one at its foot or top, or
    along the floor). `src/world/templates.js` `stampUpper`, `src/world/mirror.js`, `src/world/colliders.js` (one index per floor),
    `src/ai/path.js` (A* over both floors, a flight is a link), `src/systems/noise.js` (between floors), `src/ai/senses.js` `sightBetween`.
  - Decision: a flight is one tile wide and three long in the grid; people walk up its middle metre and the treads run 0.1 m under the floor edges
    either side, so it is 1.2 m wide as the brief says while the stairwell above it is a clean 1 x 3 m hole with rails on the tile edges. On the
    ground floor the flight is a solid block you can only step onto at its foot; upstairs the hole is void ground (nobody can stand on it) with a rail on three
    sides, open at the top of the flight. So nothing special is needed to keep people and zombies out of the stairwell: the floor simply is not there.
  - Decision: a body has `z` (the floor whose walls apply; on a flight, the nearer one), `h` (height in metres, eased from 0 to 2.7 up a flight) and `stair`.
    Blows, grabs, pushes and touching only reach within a metre of height, so nobody fights through a floor.
  - Decision: everything upstairs (rooms, doors, windows, furniture, props) is stamped after the WHOLE ground floor of the map, so every ground-floor number
    is what it was in 0.6.0. A two-storey design keeps its single-storey roofs and lists its two-storey roofs with its upper floor; a map entry can say
    `single: true`. Ten of the thirty houses are two-storey (4 of 7 design B, 3 of 6 design D, 3 of 4 design F), chosen in the map without drawing any
    extra random numbers. Design F gets its upper floor in Phase D (its hall is too small for stairs; see there).
  - Decision: sound between floors takes the best of: through the floor or ceiling (x0.5, then x0.6 a wall, along whichever floor has fewer walls) when the
    one below stands under the upper floor; out through the upper walls and over the ground beyond the building when the one below is outside (a noise up high
    clears fences); and down any stairwell (x0.8, walls counted on each floor, the radius scaled because the way round by the opening is longer).
  - Decision: the town fingerprint is now two parts. The ground part is worked out exactly as before (ground-floor doors and windows, buildings), so a 0.6.0
    save still matches; the upper part (upstairs doors, windows, flights) is new and is checked when a save carries it.
  - Loading a save from before upper floors (`src/save/migrate4.js`): its built doors and built furniture were numbered straight after the ground floor, so their
    numbers move up by the number of upstairs ones; upstairs is left as the world makes it (nothing searched, nobody there). The format number goes up in Phase H.
  - Tests: `tests/floors.test.js` (11): the two floors and their numbering; the flight's size, the solid block and the railed hole; climbing up and down with the
    height easing, never on from the side; never into the stairwell upstairs; sight only through a stairwell within 3 m; sound x0.5, x0.5 x0.6 and x0.8 (exact
    values); A* up and down through the stair link; every two-storey building's rooms on both floors and every door reachable from its stairs; no flight on a
    0.6.0 furniture tile and every ground floor identical to 0.6.0 (`tests/fixtures/ground_v060.json`, made from 0.6.0 data before any change); a zombie that walks
    in from the street, up the stairs to the study and back down, never in the stairwell. The town validator now checks each floor (upstairs reached by the stairs).
  - `data/maps/upstairs.json`: a small test block with one two-storey house (design B), for unit tests and `?map=upstairs`.
  - Until Phase C, upstairs furniture is not drawn (the renderer knows only the ground floor) and the two-storey roofs float a storey up.
