# Progress

## Done
- Spec saved (SPEC.md), reference images in reference/.
- Milestone 1 "Walkabout" (version 0.1.0): seeded random, event bus, game clock, fixed-step loop,
  homestead map (house with verandah, shed, tank, windmill, fences, gates, road, creek, trees),
  movement with walk/run/sneak, collision with sliding, doors and gates, isometric renderer with
  box depth sorting, roof hiding and wall fading, camera follow and zoom, day/night with room and
  window light, menus, settings, HUD, draggable windows, error panel, synthesised audio,
  Chrome traps, debug overlay and panel, 15 test scenarios.
- Checks: `npm test` (68 tests), `node tools/playcheck.mjs` (25 end-to-end checks in Chromium),
  `node tools/shots.mjs` (every scenario, clean console).

## Broken / known rough edges
- Faint seam lines can show between some ground tiles at certain zoom levels.
- Headless Chromium (software drawing) runs 20-35 fps; real Chrome with a graphics card should
  hold 60. Frames that bake new ground chunks take 20-30 ms in headless runs.
- `poseFor` builds a small object each frame for each character. Fine for one player; revisit
  when 150 zombies arrive in Milestone 2.
- The git pre-commit hook lives in `.git/hooks`, so a fresh clone does not have it. Run
  `node tools/stamp-version.mjs` before committing from a new clone.

## Next
- Milestone 2 "First blood" (see PLAN.md), after the owner says "continue".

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
- Sprites can be replaced by PNGs listed under `spriteOverrides` in data/render.json; the list is
  empty for now because all art is drawn in code.
