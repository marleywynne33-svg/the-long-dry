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

## Broken / known rough edges
- Headless Chromium (software drawing) runs 20-35 fps; real Chrome with a graphics card should
  hold 60. Frames that bake new ground chunks take 20-30 ms in headless runs.
- The git pre-commit hook lives in `.git/hooks`, so a fresh clone does not have it: run
  `npm run hooks` once after cloning (noted in CLAUDE.md).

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
- Milestone 4 "Staying alive" in progress (MILESTONE4.md, PLAN.md).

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
