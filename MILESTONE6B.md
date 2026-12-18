# THE LONG DRY: Milestone 6B, "Upstairs"

## FIRST ACTION

Save this entire message, word for word, to `MILESTONE6B.md` in the repository root and commit it. Then read `SPEC.md`, `CLAUDE.md`, `PLAN.md`, `PROGRESS.md`, `IDEAS.md` and `ARCHITECTURE.md`. Re-read the relevant part of this file before each phase. Where this file and `SPEC.md` differ, this file wins: update `SPEC.md` and note it in `PROGRESS.md`. Run `npm run hooks` in this fresh copy.

Check that `main` contains Milestone 6 (version 0.6.0). If it does not, stop and tell me how to merge it.

The repository also holds `31_two_storey_house.png`, `32_floor_plans.png`, `33_stairs_and_falls.png` and `34_upstairs_interiors.png`. Move them into `reference/` and look at every one. If any are missing, stop and tell me which.

Be ambitious within this milestone. Do not start Milestone 7.

## Tools in `.claude/skills/`

These rules win over the Tools section of `CLAUDE.md` for this milestone: do not use `ponytail` (build everything written here, with full detail), do not use `feature-dev` and do not stop to ask me about it. `webapp-testing` and `frontend-design` are fine. Use the Node Playwright tools already in the repo and keep the game's existing look.

## Where we are

Version 0.6.0 has barricades, building, crafting, skills, power and water failing, generators, storms and night visitors. All 399 tests and the older play-throughs must still pass, or change only where this file changes a rule. If I add play-test notes under this message, deal with those first. The data model already allows floors -1 to 2; this milestone uses **ground (0) and upper (1) only**. No basements, no third storey, no roofs you can walk on.

## Reference images

| File | Use it for |
|---|---|
| `31` | what you see outside, upstairs and downstairs, and the floor indicator |
| `32` | which buildings get an upper floor and where the stairs go |
| `33` | stairs, a barricade on stairs, shoving on stairs, leaving by a window |
| `34` | the hotel's guest rooms and the Foodmart storeroom |

They are flat block drawings, layout and ideas only. Your game is far richer: **never make existing art worse to match them.** Where an image and this text disagree, the text wins. In `32`, the strip labelled "verandah roof" is only a drawing aid: a window drops straight to the ground.

## Phases

Work in order, commit and push after each, and keep going without asking. Every new thing is saved and loaded in the same phase that adds it.

- **A. Carry-over fixes.**
- **B. Floors, stairs and the world model.**
- **C. Seeing floors.**
- **D. Buildings.**
- **E. Moving, hearing and zombies on stairs.**
- **F. Windows, rope and falls.**
- **G. Barricading and building upstairs.**
- **H. Saving.**
- **I. Proof.**

---

## A. Carry-over fixes

1. **Fences and sight.** Built fences do not block sight. Keep the 1 m "Fence" see-over, and add a "Tall fence" recipe (3 planks, 6 nails, Carpentry 0, 8 s, 100 hit points, 1.8 m, blocks sight and movement, zombies bash it like a wall). Show it in the Build tab and draw it taller than the low fence.
2. **Play-through 3** must pass on its first pass, not only alone. Remove the timing sensitivity.
3. Check the 0.6.0 cars and shop signs on Main Street from a normal view and fix anything still cut off.

## B. Floors, stairs and the world model

- The world holds two levels. Entities, containers, doors, windows, furniture, barricades and built structures all have a level. The player and each zombie have a level and a height that eases between floors while on stairs.
- **Stairs** are a new kind of object, straight, 1.2 m wide and 3 m long with 7 treads, rising 2.7 m (see `32` and `33`). Each has a lower end and an upper end, and the cell above its lower end is open (the stairwell, drawn with a rail as in `34`). Stairs are never blocked by furniture. They are 1 m of walking space either side of their ends.
- Collision, line of sight, noise and pathfinding all know about levels. A* searches both floors and uses stairs as links; a zombie never stands inside the stairwell hole.
- Unit tests for each of these, including every building's stairs being reachable from every door and every room on both floors.

## C. Seeing floors

Match `31`.

- **Outside:** both storeys and the roof are drawn. Windows on both floors show light, planks, tarp and sheet as ground-floor ones do.
- **Upstairs (you are on level 1):** the roof and the ceiling are hidden. The ground floor shows only as a plain block, with its walls and windows from outside, so you see where you are. Near walls fade to 30% as before.
- **Downstairs under an upper floor:** the upper floor and roof are hidden like a roof is today. Standing on stairs, the upper floor fades in over about 0.5 s as you rise.
- **Floor indicator** top right, as in `31`: "Up" and "Ground", the current one lit. Not shown outdoors in a single-storey area.
- Sight between floors: you and zombies can see between floors **only through a stairwell**, within 3 m of its opening. Unseen zombies on the other floor stay undrawn. Zombies on a floor you cannot see are never drawn, even through the faded block.
- Depth sorting must be correct on both floors from every side, including stairs and people mid-stair. Roofs, shadows, torch cone, window light and the night tint work on both floors.
- The map screen (M) shows the floor you are on, with a floor switch (Page Up and Page Down, and two buttons). Explored ground is remembered per floor. Markers belong to a floor.

## D. Buildings

Buildings are data. Build upper floors as templates in `tools/gen` like the rest and keep the generated JSON the truth.

| Building | Upper floor |
|---|---|
| House designs B, D and F (about 10 of the 30 town houses) | 2 or 3 bedrooms, a bathroom, a landing, a study (as in `32`) |
| Farmhouse B | bedrooms above the kitchen |
| The Dry Paddock Hotel | six guest rooms, a bathroom, a corridor and the publican's flat (`32`, `34`) |
| Harkin's Foodmart | storeroom, an office and a staff room (`32`, `34`) |
| Mulga Hardware | a loft: stock shelving, 6 m x 8 m |
| Carrow Creek State School | a classroom block upstairs of 3 classrooms and a staff room |

Everything else stays single-storey.

- **Keep 0.6.0 saves loadable.** The ground floor of every building keeps its walls, doors, windows, rooms and furniture exactly. The only change allowed on the ground floor is the stairs, placed on floor that was empty in 0.6.0 data (a test checks this for every building). If a building has no empty spot, move the stairs to the outside edge of a room and report it, but never move a door or window.
- Window and door look on the upper floor follows the lower floor. Upper-floor windows can be locked, barred or open.
- Roofs cover the whole building, over the upper floor.
- Loot: guest rooms use the bedroom table, and one in four holds a **suitcase** (new container, 15 slots: clothes, toiletries, a book). New table `storeroom`: tins, packets and bulk food, planks and tools in small numbers, 0 to 6 items a container, about 1 in 5 empty. The hardware loft uses the hardware table at 60%. Upper floors use the same seeded rules: any search order, same result. Guarantee **one Home Carpentry (levels 3 to 4) book** in a hotel room or the school block, and keep every existing guarantee.
- Zombies: the town total stays the same. In each two-storey building, 15% of the zombies already placed indoors start on the upper floor (taken from that building's own share). `?zombies=N` still shares out as before. Never place a zombie inside the stairwell or on a barricade.
- A new game starting at the Pryor place is unchanged.

## E. Moving, hearing and zombies on stairs

| Thing | Rule |
|---|---|
| Your speed on stairs | 70% of what you are doing (walk, run, sneak) |
| Zombie speed on stairs | 60% |
| Footsteps on stairs | walk 7 m, run 12 m, sneak 3 m |
| Sound through a floor or ceiling | radius x0.5 (a wall is still x0.6); through an open stairwell, x0.8 |
| Doors and windows | unchanged |

- Zombies use stairs. They follow you up if they heard or saw you and have a path, tracking the last known position across floors. A zombie that lost you upstairs searches there.
- A zombie never falls through the floor, stands on the rail, or stops half-way on stairs to jitter. Several can queue on stairs; at most 2 may attack someone at the top.
- **Shove on stairs** (F): the zombie falls back down. Every zombie on the stairs below it takes 10 to 20 damage and is stunned for 3 s, and if it is there, so is anyone at the bottom. A shove across a barricade does nothing.
- Fighting while moving on stairs: swings take 20% longer. You cannot be dragged down by a group on stairs: the group still pins you, but you stay on your step.
- Death upstairs works as downstairs. Bodies lie on their own floor and are searchable.

## F. Windows, rope and falls

- Windows on the upper floor can be opened (not climbed through) to look out, and zombies below can see you there if there is light.
- **Rope** (existing item): tie it to a window sill in 4 s, then climb down in 6 s with no damage. The rope stays, draws as a line down the wall, and zombies cannot climb it. You can climb back up in 10 s, or untie it in 3 s from the inside.
- **Jump** from an upper window: condition damage 25 to 40, one leg or foot takes a fracture 1 time in 3 (the existing wound rules), 15 m of noise, and a stagger of 2 s. Not allowed if the window is barricaded. Warn first ("This is a long way down") with a confirm.
- No other way out of the upper floor is ever required, so you can never be stuck: any window can be used with a rope or by jumping, and removing a barricade by hand always works.

## G. Barricading and building upstairs

- **Stairs can be barricaded** at the top with up to 3 planks (4 nails each, 4 s each) as in `33`, adding 80 hit points each on a base of 0. Hammering has the usual 25 m noise. Zombies below bash them like a door, at most 2 at a time. A barricaded stair cannot be used until it is off. Remove planks from the side you stand on at 3 s each, or 9 s by hand.
- **Allowed only from the upstairs side.** A barricade whose removal would trap you is refused with a reason.
- Upstairs windows and doors barricade exactly as downstairs (same table, same hit points).
- Dismantling, crafting, building a bed, crate, wall, door or tall fence work on either floor. The Build ghost goes red with the reason when a floor cell is a stairwell, has no floor below, or would block stairs.
- A rain collector, campfire and tall fence stay outdoors only.
- The generator, once running, powers rooms on both floors of the building it feeds. Power and water failure work upstairs: taps run dry, lights go dark.
- Lights: a lit upstairs window draws zombies within 25 m that can see it, at night (a little further than downstairs, because it is higher). Note it in data.

## H. Saving

Raise the save format and write a migration. A 0.6.0 save loads with the upper floors untouched and empty of zombies and items searched: nothing searched, no new zombies, stairs clear. The save carries the town fingerprint as two parts, a ground-floor part (unchanged from 0.6.0, still checked) and an upper-floor part (new). A save with a wrong ground-floor fingerprint is refused as before. Keep a real 0.6.0 save as a test fixture. A loaded game behaves exactly as if you had never left: your floor and height, anyone mid-stair, stair barricades, ropes, searched upstairs containers, per-floor explored ground and markers.

## I. Proof

Add debug tools: teleport to a floor, show stairs and floor ids, spawn a group on a floor, give a rope.

**Tests**, at least: stair links in A*; every room reachable on both floors in every building; no stairs on a 0.6.0 non-empty cell; sight and sound between floors with the numbers above; zombies following up and down, queuing, never inside the hole; shove damage and stun; stair barricade hit points and the 2-attacker limit; refusing a trapping barricade; rope and jump rules; loot upstairs over 1000 seeds; zombie counts per district unchanged with indoor ones upstairs; migration; and a save with everything mid-way identical for the next 1,000 steps.

**Browser play-throughs** with real keys and clicks, with screenshots beside `31` to `34`:

1. Walk up and down the stairs of a house, the hotel, the Foodmart and the school. Check the floor indicator and fading each time.
2. Lure a zombie upstairs and fight it on the stairs, shoving it down.
3. Barricade the stairs and a window; two zombies break through.
4. Escape by rope, then by jumping; note the damage.
5. Search the hotel rooms and the storeroom.
6. Save mid-climb, reload, continue.
7. Hear a noise from the other floor and see how far it carries.
8. **A scripted week, version 2.** It must fix the limits of last time: start a new game with `?power=3&water=4`, use real key presses and mouse clicks for building, craft and barricading (reading game state to decide is fine), build with the Build tab, light a campfire and boil water, connect and fuel the generator, secure the **whole** house (every opening) and the stairs, and use a two-storey house if it can. Reach day 8. Report what nearly killed it, what ran short, how many real minutes a player would need, and which of those limits remain.

Run performance with 150 zombies packed round a two-storey house, and 250 across the town, and report honestly against 0.6.0 (55 to 57 wandering, 49 to 56 chasing). Then have a fresh subagent review everything against this file, looking first for lost saves, ways to become stuck, zombies stuck on stairs or inside floors, and unkillable situations. Fix what it finds.

## Report

Plain language, under one screen: what works, the link to merge, what to try (5 numbered steps with expected results), honest performance numbers, known problems, what you decided yourself, and ideas added to `IDEAS.md`. Never call something working unless you ran it. Version 0.6.5.
