# THE LONG DRY: Milestone 6, "Holding out"

## FIRST ACTION

Save this entire message, word for word, to `MILESTONE6.md` in the repository root and commit it. Then read `SPEC.md`, `CLAUDE.md`, `PLAN.md`, `PROGRESS.md`, `IDEAS.md` and `ARCHITECTURE.md`. Re-read the relevant part of this file before each phase. Where this file and `SPEC.md` differ, this file wins: update `SPEC.md` and note it in `PROGRESS.md`. Run `npm run hooks` in this fresh copy.

Check that `main` contains Milestone 5 (version 0.5.0). If it does not, stop and tell me how to merge it.

The repository also holds `25_more_interiors.png`, `26_barricades.png`, `27_build_window.png`, `28_skills_and_book.png`, `29_secured_house.png` and `30_lights_out.png`. Move them into `reference/` and look at every one. If any are missing, stop and tell me which.

Be ambitious within this milestone. Do not start Milestone 6B or 7.

## Where we are

Version 0.5.0 has the whole of Carrow Creek, saving, a map, needs, wounds and about 250 zombies. All 312 tests and the earlier play-throughs must still pass, or change only where this file changes a rule. New files must keep working with the stale-file detection. If I add play-test notes under this message, deal with those first.

**Decided: upper floors are NOT in this milestone.** They move to a new Milestone 6B, "Upstairs". Add it to `SPEC.md` and `PLAN.md`. Do not ask me about it.

## Tools in `.claude/skills/`

For this milestone these rules win over the Tools section of `CLAUDE.md`:

- **Do not use `ponytail`.** This milestone asks for full features and rich detail, not the smallest change. Build everything written here.
- **Do not use `feature-dev`,** and do not stop to ask me about it.
- `webapp-testing` and `frontend-design` are fine. Use the Node Playwright tools already in the repo, and keep the game's existing look.

## Reference images

| File | Use it for |
|---|---|
| `25` | the school, hall, servo and farm shed interiors you built without it: compare and improve |
| `26` | every barricade state on windows and doors |
| `27` | the build window |
| `28` | the skills window and reading a book |
| `29` | what a secured house can look like on day 7 |
| `30` | night after the power fails: lit windows, campfire, generator noise |

`26`, `29` and `30` are flat block drawings. Your game is far more detailed: **never make existing art worse to match them.** `27` and `28` are drawn over your real game; match your existing window style. Where an image and this text disagree, the text wins.

## Phases

Work in order, commit and push after each, and keep going without asking. Every new thing is saved and loaded in the same phase that adds it.

- **A. Tidy up.**
- **B. Skills and books.**
- **C. Barricades.**
- **D. Dismantling, materials and crafting.**
- **E. Building.**
- **F. Power and water fail.**
- **G. Pressure: lights, noise, night visitors.**
- **H. Proof.**

---

## A. Tidy up

1. **Shop signs.** On Main Street the chemist's sign is half hidden behind its own verandah roof; the letters are cut off and hard to read. Check every sign in town from the street and make each fully readable.
2. **Parked cars** look like green boxes on black pegs. Give them wheels that sit in arches, a bonnet, a boot, a sloped windscreen, side windows, lights and a soft shadow, in every colour and facing. The ute has a tray.
3. **Crowd frame rate.** You measured 37 to 40 fps with 150 zombies packed into view. Profile it and aim for 55. Report before and after honestly.
4. **Slow frame** of about 67 ms when walking into new ground: aim under 35 ms.
5. Compare the school, hall, servo and farm shed with `25` and fix what is missing.
6. **Main menu on narrow windows.** The two columns are a fixed 1,192 px wide, so below about 1,250 px the buttons slide off the left and nothing scrolls. The menu and the New game, Load game and Import panels must fit, stacking or scrolling as needed, at 1920x1080, 1366x768, 1093x614 (1366x768 at 125% zoom) and 1024x600. Esc closes the New game and Load panels.
7. **Message box over the Condition and Stamina panel** at about 1,130 px wide and under. They must never overlap, with a log line showing.
8. **Death screen** loses its top below about 655 px of window height. Fit it, or let it scroll.

Test 6 to 8 at those sizes with screenshots. Every new window in this milestone (build, craft, skills, book) must fit and scroll at 1024x600 too.

## B. Skills and books

- K opens the skills window (`28`). Levels 0 to 10. Going from level n-1 to n costs 100 x n XP (so totals of 100, 300, 600, 1000...).
- In use now: Carpentry, Blunt, Blade, Sneak, Fitness, Strength, First Aid, Electrical. The others are listed as "not yet in use".

| Skill | XP earned | Effect per level |
|---|---|---|
| Carpentry | 15 per plank or sheet put up, 10 per item dismantled, 10 per material used building or crafting | work 5% quicker, barricades and structures +5% hit points |
| Blunt, Blade | 5 per hit that lands | +4% damage, 2% less stamina |
| Sneak | 1 per second sneaking unseen within 12 m of a zombie, at most 60 per zombie | detection builds 3% slower, sneak noise 3% smaller |
| Fitness | 1 per 5 s running | stamina recovers 3% faster |
| Strength | 1 per 10 s walking while over 75% of your limit | comfortable carry +0.5 kg |
| First Aid | 10 per treatment that was needed | treatment 5% quicker |
| Electrical | 20 per generator connect or refuel | generator uses 3% less fuel |

- A small log line and soft sound on a new level. No pop-up.
- **Books:** replace the generic skill book with eight: Carpentry, Blunt, First Aid and Electrical, each "levels 1 to 2" and "levels 3 to 4". Reading takes 60 game minutes, can be stopped and resumed (progress belongs to that copy), needs daylight, a lit room or a torch, and cannot be done with a zombie in view. Then XP for that skill is doubled until you pass the last level in the range. Old saves' skill books become a random one, from the seed.
- Guarantee at least one Carpentry 1-2 book in the hardware store and one in the school.

## C. Barricades

- Right-click a window or exterior or interior door, or use the Barricade tab. Works from the side you stand on; the planks are drawn on that side.
- Hammer anywhere in your inventory.

| Barricade | Needs | Time | Hit points added | Sight and light |
|---|---|---|---|---|
| Plank (window: up to 4, door: up to 3) | 1 plank, 4 nails | 4 s | +80 each | 1 plank: see through; 2 or more: blocked |
| Sheet metal (1, replaces planks) | 1 sheet, 8 nails | 8 s | +250 | blocked |
| Tarp (window only, can go with planks) | 1 tarp, 1 use of duct tape | 3 s | none | blocked, silent to put up |

- Hammering makes a 25 m noise for each plank or sheet. Cancelling uses nothing.
- A barricaded door cannot be opened until the barricade is off. A barricaded window cannot be climbed.
- Removing: hammer or crowbar, 3 s per piece, 12 m noise; returns the plank 3 times in 4 and 2 nails.
- Zombies bash barricades with the existing 10 damage per 1.2 s. At most 2 zombies can bash one door or window at once. So a full window (30 + 320 = 350) lasts 42 s against one and 21 s against two. Planks visibly crack, hang and fall one by one as in `26`, with sound, and splinters on the ground.
- Every state in `26` must be readable at 1x zoom, inside and out, with near walls faded.

## D. Dismantling, materials and crafting

**Dismantle** (right-click furniture; it must be empty; needs a saw, or a hammer for wooden items at twice the time). Noise 10 m. Materials drop on the floor.

| Furniture | Time | Gives |
|---|---|---|
| Chair | 4 s | 1 plank, 2 nails |
| Coffee or hall table, bedside | 5 s | 2 planks, 4 nails |
| Dining table, desk | 8 s | 3 planks, 6 nails |
| Bed | 10 s | 4 planks, 8 nails, 2 rags |
| Wardrobe, bookshelf, dresser | 12 s | 5 planks, 10 nails |
| Couch, armchair | 10 s | 2 planks, 4 rags |
| Metal shop shelving | 10 s, needs screwdriver or wrench | 1 sheet metal |

Give other furniture sensible yields; sinks, stoves, toilets, baths and vehicles cannot be dismantled.

- **Materials** are counted from your hands, bags and the floor or containers within 2 m, so a pile can be left beside the job. Planks weigh 1.5 kg: keep it that way, so fetching them is a real trip.
- **Guarantees:** hardware: 24 planks, 200 nails, 2 saws, 2 hammers, 4 sheets, 2 tarps, 2 duct tape. Each farm shed: 6 planks and 30 nails. Pryor shed (new games): 1 hammer, 6 planks, 40 nails.

**Craft** (B, Craft tab; show every input with what you have; grey out with the reason):

| Makes | Inputs | Tool | Carpentry | Time |
|---|---|---|---|---|
| Wooden spear (long reach, weak, breaks after 20) | 1 plank | knife | 0 | 8 s |
| Sharpened picket (more damage, breaks after 12) | 1 fence picket | knife | 0 | 5 s |
| Nailed cricket bat (more damage) | 1 bat, 6 nails | hammer | 1 | 6 s |
| Splint | 1 plank, 2 rags | saw | 0 | 6 s |
| Can tripwire (rattles 12 m when a zombie crosses) | 2 empty cans, 1 wire | none | 0 | 6 s |
| Spear with knife | 1 spear, 1 kitchen knife, 1 duct tape use | none | 1 | 5 s |

New weapons get a row in the combat data, an icon, and a look in the hand.

## E. Building

B, Build tab (`27`). A ghost follows the mouse, green or red with the reason; R turns it; click to walk there and start; Esc cancels. Outdoors or indoors unless stated.

| Structure | Materials | Carpentry | Time | Hit points |
|---|---|---|---|---|
| Fence, 1 m edge | 2 planks, 4 nails | 0 | 6 s | 80 |
| Wooden wall, 1 m edge | 4 planks, 8 nails | 1 | 12 s | 200 |
| Door and frame | 6 planks, 12 nails | 2 | 18 s | 150 |
| Crate (40 kg storage) | 3 planks, 6 nails | 0 | 8 s | - |
| Bed (sleeps as a bed) | 5 planks, 10 nails, 4 rags | 1 | 15 s | - |
| Rain collector (20 L, outdoors) | 4 planks, 8 nails, 1 tarp | 2 | 20 s | - |
| Campfire (outdoors) | 2 planks, lighter or matches | 0 | 5 s | - |

- Never allow building on a zombie, on you, across a door swing, on roads, rail or water, or sealing yourself in a space with no door or gate.
- Built edges block movement, sight and pathfinding as real walls do. Zombies with no path bash the nearest barrier between them and their target; they never pass through or jitter.
- Player-built things can be taken down for half the materials.
- Built things are **changes** stored in the save. They must not alter the town-layout fingerprint that protects saves.

## F. Power and water fail

- **Mains water** stops on a seeded day from 3 to 15; **power** on a seeded day from 5 to 20. A radio that is on gives vague warnings the day before. A log line marks each.
- Without water: taps run dry. Rainwater tanks now hold a real amount (40 to 80 L from the seed, shown when you look; one drink is 0.3 L).
- Without power: room lights and powered windows go dark, fridges stop slowing spoilage (from that moment only), servo pumps die. A hand pump at the servo still fills fuel cans, noisily (12 m).
- **Storms:** a short, heavy one on one seeded day from 5 to 10, then about 1 day in 6. Rain streaks, sound, noise radii x0.7, and it fills rain collectors. Full weather is Milestone 7.
- **Boiling:** at a campfire, 10 s makes a bottle of creek water safe. A campfire burns 3 game hours on 2 planks and can be fed.
- **Generator:** new item, 15 kg, one guaranteed in the hardware store. Set it down outdoors, connect (within 12 m of a building) to power that building's lights and fridges. Fuel tank 10 L, uses 1 L per game hour; a fuel can holds 5 L. 30 m noise while running. Visible lead as in `29`. Running indoors gives a headache warning after 10 game minutes and kills after 60.
- **Fuel:** 4 full cans at the servo, 1 per farm shed.

## G. Pressure

A secured house must still be tested.

- A lit window with no tarp or second plank, or a campfire, draws zombies within 20 m that can see it, at night.
- Each night, 1 to 4 zombies that already exist within 150 m wander past within 10 to 20 m of where you are. No new zombies are created. Day 1 has none. Put the numbers in data.
- A barricade being bashed or a tripwire rattling wakes you, gives a log line with the compass direction, and drops the speed to 1x.
- Death summary also shows days lasted, planks put up and structures built.

## Saving

Raise the save format and write a migration: a 0.5.0 save loads with no barricades, all skills at 0 (give it the Pryor shed's items only if that shed was never searched), and the failure days rolled from its seed, never in its past. Keep a real 0.5.0 save as a test fixture. A loaded game behaves exactly as if never left, including half-read books, fire and generator fuel, tank levels and barricade damage.

## H. Proof

Add `?power=N&water=N` (failure day) and debug tools: give materials, set skill, start a storm, jump to day, spawn a group at the cursor.

**Tests**, at least: each recipe and structure's inputs and results; cancelling loses nothing; barricade hit points and the 2-attacker limit; zombies breaking through planks, sheet, built wall and door; no path through walls; XP totals and book doubling; failure days and spoilage before and after; fuel use over hours; tank and collector volumes; migration; a save and load with all new things mid-way, identical for the next 1,000 steps.

**Browser play-throughs** using real keys and clicks, with screenshots:

1. Dismantle a table and barricade a window.
2. Two zombies break through it.
3. Read a book, stop, save, reload, finish.
4. Build a fence, a door and a crate; store things.
5. Power and water fail; connect and fuel the generator.
6. Campfire, boil creek water, drink.
7. Night with a lit window, then with it covered.
8. **A scripted week:** from a new game on the Pryor place, gather, secure the house, and reach day 8 alive, using debug only to skip time. Report what nearly killed it, what ran short and how many real minutes a player would need.

Put screenshots beside `26` to `30`. Run performance with 150 zombies against a barricaded house. Then have a fresh subagent review everything against this file, looking first for lost saves and ways to become stuck or unkillable, and fix what it finds.

## Report

Plain language, under one screen: what works, the link to merge, what to try (5 numbered steps with expected results), honest performance numbers, known problems, what you decided yourself, and ideas added to `IDEAS.md`. Never call something working unless you ran it. Version 0.6.0.
