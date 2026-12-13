# THE LONG DRY: Milestone 2, "First blood"

## FIRST ACTION

Save this entire message, word for word, to `MILESTONE2.md` in the repository root and commit it. Then read `SPEC.md`, `CLAUDE.md`, `PLAN.md` and `PROGRESS.md`. Re-read the relevant part of this file before each phase. Where this file and `SPEC.md` differ, this file wins: update `SPEC.md` to match and note it in `PROGRESS.md`.

The repository also holds `05_combat.png`, `06_vision_and_noise.png`, `07_animation_poses.png` and `08_death_screen.png`. Move them into `reference/` and look at each one. If any are missing, stop and tell me.

Be ambitious within this milestone. Do not start Milestone 3.

## Where we are

I play tested Milestone 1. It works well and I love it. Keep everything that works: the Pryor place, movement, doors, fading walls, day and night, sound, menus and debug tools. Do not redraw or restructure them unless this milestone needs it. All existing tests must still pass.

## How to read the reference images

- They show layout, poses and effects. They are simpler than your game. **Never make the existing art worse to match them.**
- Floating labels and red rings with captions are notes to you, not part of the game. The red ring alone is wanted as an attack warning.
- `06` is a rules diagram and is not to scale. It is roughly what a debug overlay should show.
- Your character stays at about 58 px tall, as you decided.

## Phases

Work in this order. Commit after each. Do not move on while the current phase is broken. Keep going without asking between phases.

### Phase A: clear the known problems
1. Fix the faint lines between ground tiles at every zoom from 0.75x to 2.5x.
2. Cache wall and fence drawing so it is not redone every frame, while fading still works.
3. Stress test with 150 moving placeholders and record frame times before and after.

### Phase B: zombies and senses
### Phase C: getting around
### Phase D: fighting
### Phase E: health and death
### Phase F: polish and proof

---

## Time

All seconds below are simulation seconds at 1x (one of which is one game minute on the clock). They scale with 5x and 20x and stop when paused. Every number goes in `data/`.

## Zombies

| Property | Value |
|---|---|
| Health | 60 to 80 |
| Walk / chase speed | 1.1 / 2.0 m/s, varied by 10% each |
| Body radius | 0.3 m |
| Attack range | 0.9 m |
| Attack wind-up / strike / cooldown | 0.6 / 0.15 / 1.0 s |
| Damage per hit | 8 to 14 |
| Most attacking you at once | 4 |

Each differs in shirt, trousers, hair, skin tone, posture and gait, chosen from the seed.

**States:** idle, wander, investigate, chase, attack, bash, feed, stunned, down, dead. Draw a transition table in `ARCHITECTURE.md` and test every transition. `feed` is used only after you die.

**Spawning:** 12 in a new game, all outdoors, at least 20 m from your start. No respawning. `?zombies=N` overrides the count.

## Sight

- Zombie: 110 degree cone, 14 m by day, 8 m at night, blended through dawn and dusk.
- Walls and closed doors block sight. Windows, open doors and fences do not. The shed, tank and tree trunks block it.
- Detection is a meter from 0 to 1. While you are visible it fills per second by `1 / (0.2 + 2.3 * (d - 2) / (range - 2))`, where `d` is distance in metres, never below 2.
- Multipliers: standing still 0.7, walking 1.0, running 1.5, sneaking 0.5. Sneaking behind saltbush halves it again.
- At 0.35 the zombie turns and investigates. At 1.0 it chases. Touching it sets 1.0 at once.
- Unseen, the meter falls by 0.35 per second.
- After losing you it goes to where it last saw you and searches within 6 m for 30 to 90 s, then wanders.

## Your sight

- 120 degree cone toward the mouse, 20 m by day, 6 m at night, plus 2 m all round.
- Zombies you cannot see are not drawn. Fade them in and out over 0.2 s.
- Dim the ground outside your view slightly. It must stay readable.
- An unseen zombie that makes a noise near you leaves a brief faint ripple and a log line with a direction.
- At 5x or 20x, drop to 1x when a zombie comes into view.

## Noise

| Source | Radius |
|---|---|
| Sneak step | 2 m |
| Walk step | 5 m |
| Run step | 10 m |
| Door or gate | 6 m |
| Melee hit | 8 m |
| Zombie bashing | 10 m |
| Zombie alert cry | 12 m |
| Window smashing | 20 m |
| Your shout (new key: Q) | 25 m |

- Each wall or closed door between source and listener multiplies the radius by 0.6.
- A zombie that hears a noise goes to where it was made. A newer, louder noise replaces an older one.
- A chasing zombie that can see you ignores noise.
- A zombie cries once when it starts chasing, at most once every 30 s. Idle groans are sound only and attract nothing.

## Getting around

- A* pathfinding that respects walls on tile edges, doors, gates and furniture. Never cut corners.
- Steer straight when the way is clear. Limit path searches per step; repath a chase every 0.5 s.
- Zombies push apart and never stack. No jitter, no sticking on corners or door frames.
- If one makes no progress for 2 s, it repaths, then gives up.

## Doors and windows

| Barrier | Health |
|---|---|
| Interior door | 60 |
| Exterior door | 120 |
| Gate | 80 |
| Window | 30 |

A zombie that is chasing or investigating and is blocked bashes for 10 damage every 1.2 s. Several together break through faster. Show damage and shake on each hit. A broken door stays broken. Zombies take 2 s to climb through a broken window and can be hit while doing it.

## Weapons

There is no inventory yet. A cricket bat lies on the verandah and a fence picket by the woodpile. E picks one up and drops the one you hold. With nothing, you punch.

| Attack | Damage | Reach | Arc | Wind-up / recover (s) | Stamina | Knockback | Knockdown | Targets | Breaks after |
|---|---|---|---|---|---|---|---|---|---|
| Cricket bat | 22 to 30 | 1.4 m | 90° | 0.25 / 0.45 | 9 | 0.6 m | 25% | 2 | 40 hits |
| Fence picket | 12 to 18 | 1.3 m | 70° | 0.2 / 0.35 | 6 | 0.35 m | 10% | 1 | 15 hits |
| Punch | 4 to 6 | 0.8 m | 45° | 0.15 / 0.35 | 4 | 0.1 m | 0% | 1 | never |
| Shove (F) | 0 | 1.0 m | 120° | 0.1 / 0.4 | 8 | 1.0 m | 30% | 3 | never |
| Stomp (F) | 35 | 0.8 m | n/a | 0.35 / 0.5 | 10 | none | n/a | 1 | never |

- Left click attacks toward the mouse. The strike is active for 0.1 s after the wind-up.
- F stomps if a downed zombie is in front within 0.8 m, and shoves otherwise.
- 10% of weapon hits are head hits and do double damage.
- A hit staggers for 0.5 s. A knockdown lasts 2.5 to 4 s.
- Knockback never pushes anyone through a wall or door.

## Stamina

0 to 100. Running costs 6 per second. Recovery is 8 per second standing and 4 walking. Below 20, your damage halves. If an attack costs more than you have, it still happens, but takes 1.5 times as long. At under 5 you cannot run again until you reach 20.

## Combat feel

On a solid hit: 60 ms pause, white flash on the target, knockback, a small blood mark, an impact sound that differs by weapon, and a slight screen shake (off if the setting is off). A miss whooshes. A zombie wind-up shows a rearing pose and a red ring, so you can step out of it. Violence stays restrained: no dismemberment.

## Animation

Follow `07`. Player: idle, walk, run, sneak, swing (wind-up, strike, recover), shove, stomp, stagger, fall, get up, die. Zombie: idle sway, uneven walk, chase, attack, bash, climb, stagger, fall, lie, get up, die. All in 8 directions, blended without popping.

## Health and death

- Simple health, 0 to 100. No wounds, bleeding or infection yet (Milestone 4). No healing yet.
- Below 30 health you move at 85% speed and the screen edge darkens.
- Three or more zombies in contact for 1.5 s drag you down. While down you take 1.5 times damage and cannot attack. F shoves them off and you take 1.5 s to stand.
- At 0 health: death animation, zombies feed, 2 s fade, then the screen in `08`.
- Death screen: cause in one plain sentence, time survived, distance walked, zombies put down, hits taken, and the last five events with clock times. Buttons: Try again (same seed), New seed, Main menu.

## HUD

Time and temperature top centre. Weapon and condition bottom left. Health and stamina bottom centre. Message log bottom right. No need icons yet. Use `05` for placement.

## Sound (made in code, as before)

Zombie groan, alert cry, bashing, door breaking, glass, whoosh, a different impact for each weapon, your grunt and heavy breathing when tired, heartbeat at low health, body fall. Positional, and muffled through walls.

## Debug

Add overlays for sight cones, detection meters, noise circles, paths and state names. Add spawn zombie at cursor, kill all, god mode.

Scenarios: `m2_sneak`, `m2_lure`, `m2_duel`, `m2_horde8`, `m2_door_bash`, `m2_night`, `m2_stress150`.

---

## Proof required before you say it is done

**Automated tests** for: detection timing at 2 m and 14 m; sneak and cover multipliers; sight through walls, windows and doors; noise muffling; every state transition; paths through doors and round furniture; no overlap after a crowd settles; damage, stamina and durability; knockback against walls; drag down; death and restart; same seed giving the same result.

**Real browser play-throughs**, each with a screenshot:
1. I can sneak past one zombie.
2. I can lure one away with a shout.
3. I can beat one with the bat.
4. Eight overwhelm a player who stands and fights.
5. Eight can be escaped by running and using doors.
6. A closed door holds for a while, then breaks.
7. Die, try again, and everything resets cleanly.

**Visual check:** screenshot the same situations as `05` and `08` at 1600x900, compare side by side, list differences and fix what matters.

**Performance:** 150 zombies, aiming for 60 fps. You have no graphics card, so give me your frame times and the exact link to check it on my computer.

**Review:** have a fresh subagent check the work against this file line by line. Fix what affects correctness or play.

If something fails or you cannot verify it, say so plainly. Never claim it works if you have not run it.

## Report when finished

Plain language, under one screen: what works, how to get it onto my live link, five things to try with what should happen, the debug link for the stress test, known problems, decisions you made, and ideas you added to `IDEAS.md`. Then stop and wait for me.
