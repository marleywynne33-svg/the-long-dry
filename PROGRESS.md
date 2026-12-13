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

## Broken / known rough edges
- Headless Chromium (software drawing) runs 20-35 fps; real Chrome with a graphics card should
  hold 60. Frames that bake new ground chunks take 20-30 ms in headless runs.
- The git pre-commit hook lives in `.git/hooks`, so a fresh clone does not have it: run
  `npm run hooks` once after cloning (noted in CLAUDE.md).

## Performance log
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
- Milestone 2 "First blood" in progress (MILESTONE2.md, PLAN.md).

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
- Keys for later milestones (inventory, health, crafting, skills, map, F6/F9 quicksave, shove) show a one-line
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
