# THE LONG DRY: Milestone 3, "Scavenger"

## FIRST ACTION

Save this entire message, word for word, to `MILESTONE3.md` in the repository root and commit it. Then read `SPEC.md`, `CLAUDE.md`, `PLAN.md`, `PROGRESS.md` and `IDEAS.md`. Re-read the relevant part of this file before each phase. Where this file and `SPEC.md` differ, this file wins: update `SPEC.md` to match and note it in `PROGRESS.md`. Run `npm run hooks` in this fresh copy.

The repository also holds `09_loot_and_weight.png`, `10_context_menu_and_action.png`, `11_item_icons.png` and `12_throw_and_torch.png`. Move them into `reference/`. Look at them and at `reference/03_inventory_and_health.png`. If any are missing, stop and tell me.

Be ambitious within this milestone. Do not start Milestone 4.

## Where we are

Version 0.2.0 is live. I play tested Milestones 1 and 2: everything works, including sound. Keep the movement, combat, zombie behaviour, art, sound and menus as they are unless this file changes them. All 128 existing tests must still pass. New and changed files must keep working with your stale-file detection and reload.

## How to read the reference images

- They show layout and ideas and are simpler than your game. **Never make existing art worse to match them.**
- Floating captions are notes to you, not part of the game.
- In `03`, ignore the Health window. It belongs to Milestone 4.
- Icons in `11` are the minimum. Improve them, and make items that look alike there (boxes, packets, cans) easier to tell apart.

## Phases

Work in order, commit after each, and keep going without asking. Do not move on while a phase is broken.

- **A. Tidy up:** fallen bodies must not lie across furniture.
- **B. Items:** item data, icons, instances with condition and uses.
- **C. Containers and loot.**
- **D. Inventory windows.**
- **E. Right-click menu and timed actions.**
- **F. Eating, drinking, weight, bags and new weapons.**
- **G. Throwing and the torch.**
- **H. Proof.**

---

All seconds are simulation seconds at 1x. Every number goes in `data/`.

## Items (93, weights in kg)

- **Food:** Tinned beans 0.4, Tinned fruit 0.4, Tinned soup 0.4, Tinned corned beef 0.35, Bread 0.4, Frozen snags 0.5, Meat pie 0.25, Biscuits 0.2, Instant noodles 0.1, Rice 1, Pasta 0.5, Flour 1, Apple 0.2, Potatoes 1, Onion 0.15, Eggs 0.35, Cheese 0.25, Jam 0.4, Yeast spread 0.3, Muesli bar 0.05, Chocolate 0.1, Jerky 0.1.
- **Drink:** Water bottle 0.6, Soft drink 0.6, Cordial 1, Long-life milk 1, Beer 0.4, Instant coffee 0.2, Tea bags 0.1, Jerry can of water 10.
- **Medical:** Bandage 0.05, Rag 0.05, Antiseptic 0.2, Painkillers 0.05, Antibiotics 0.05, Suture kit 0.15, Splint 0.3, Adhesive strips 0.05.
- **Weapon:** Cricket bat 1.2, Fence picket 0.9, Hammer 0.8, Crowbar 2, Axe 2.5, Shovel 2.2, Steel pipe 1.8, Kitchen knife 0.3, Machete 0.9.
- **Tool:** Can opener 0.1, Torch 0.5, Batteries 0.1, Radio 0.8, Lighter 0.05, Matches 0.05, Saw 0.8, Screwdriver 0.2, Pliers 0.3, Wrench 0.6, Scissors 0.1, Sewing kit 0.15.
- **Material:** Plank 1.5, Nails 0.01, Sheet metal 4, Tarp 1.5, Rope 1, Duct tape 0.3, Wire 0.5, Glue 0.1, Fuel can 5.
- **Container:** Fanny pack 0.2, Backpack 0.8, Duffel bag 1, Shopping bag 0.05.
- **Clothing:** Wide-brim hat 0.15, Singlet 0.1, Work shirt 0.3, Jumper 0.6, Jeans 0.7, Work shorts 0.4, Boots 1.4, Thongs 0.3, Leather jacket 1.8, Work gloves 0.2.
- **Other:** Skill book 0.5, Newspaper 0.2, Deck of cards 0.1, Seeds 0.05, Fishing line 0.1, Fishing hooks 0.02, Cigarettes 0.05, Photo 0.01, Keys 0.1, Empty bottle 0.3, Empty can 0.05.

Each has: id, name, category, weight, condition (0 to 100), stack limit, uses, spoil time, tags, sprite ID. Spoil time is stored now and used in Milestone 4. Nails stack to 100, small food and medical items to 10, everything else does not stack. No brand names.

## Containers

- Every cupboard, drawer unit, fridge, wardrobe, shelf, workbench, drum, wheelie bin and the letterbox in the Pryor place is a container, plus zombie bodies (0 to 2 small items) and the floor of each tile.
- Each has a weight capacity: drawer 8, cupboard 20, fridge 30, wardrobe 30, shelf 15, workbench 25, drum 30, bin 40, letterbox 2.
- Contents are decided on first search from the game seed plus that container's id, so the order you search in changes nothing.
- A searched container stays exactly as you leave it until the run ends, and shows as searched.
- You must be within 1.6 m, with no wall or glass between.

## Loot

- One table per room type: kitchen, lounge, hallway, bathroom, laundry, bedroom, shed, outdoors. Entries have a chance and a quantity range. Contents must make sense for the place.
- A container gets 0 to 5 items. About 1 in 5 is empty.
- Scarcity multiplies quantities: plentiful 1.5, normal 1, scarce 0.5. Default normal; `?loot=scarce` overrides until the settings screen exists.
- Guaranteed at every scarcity: in the kitchen, 3 full water bottles, 2 tins of food and a can opener; in the small bedroom, a backpack; in the laundry, a torch with batteries.
- The bat stays on the verandah and the picket by the woodpile.

## Carrying

- 12 kg is comfortable. Bags add to that: fanny pack 1 (belt), shopping bag 3 (off hand), backpack 6 (back), duffel 8 (back). Only one bag per slot.
- Bags and everything in them count towards your load. Worn clothing does not.

| Load compared with your limit | Effect |
|---|---|
| Up to 100% | none |
| Over 100% to 125% | speed x0.9, stamina costs x1.25 |
| Over 125% to 150% | speed x0.75, stamina costs x1.5, cannot run |
| Over 150% | cannot pick anything more up |

- If taking off a bag puts you over 150%, you keep what you hold but cannot add more.
- The current stage is always visible on the HUD in words, not only colour.
- Slots: head, torso, legs, feet, hands, back, belt, main hand, off hand. Bags hold items but not other bags with things in them.
- You start with a work shirt, jeans and boots, and nothing else. Clothing protects from Milestone 4.

## Inventory windows

- I or Tab. Yours on the left, the open container and floor on the right.
- Drag and drop, double-click to move one stack, Shift-click to move all of a kind, Take all.
- Sort by name, weight or category. Filter by category. Tooltips with weight, condition, uses and what it does.
- Take all moves as much as fits and says what was left.
- The game does **not** pause. Clicks on a window never swing your weapon. WASD still works.
- Walking out of reach closes the container panel. Esc cancels the current action first, then closes the top window, then opens the pause menu.
- Empty, full, too heavy and out of reach each have a clear message.

## Right-click menu

Right-click anything: container, item, floor, door, window, body. Only show actions that make sense; show unavailable ones greyed with the reason. Examples: search, take, take all, eat, drink, equip, wear, take off, drop, open, close, inspect. E does the most obvious action on what the mouse points at within reach, otherwise the nearest.

## Timed actions

| Action | Seconds |
|---|---|
| First search of a container | 1.5 |
| Move an item | 0.5 + 0.5 per kg, at most 4 |
| Equip a weapon | 0.8 |
| Wear clothing / put on a bag | 2 / 1.5 |
| Open a tin with opener / with a knife | 4 / 8 |
| Eat | 4 |
| Drink one serve | 2 |

- A progress bar shows over your head. Several moves queue.
- Moving, taking damage, attacking, shoving or Esc cancels the whole queue. A cancelled action changes nothing: no item is ever lost or copied.
- A zombie coming into view does **not** cancel. It drops speed to 1x and warns you in the log, so the choice is yours.
- Searching makes 3 m of noise. Opening a tin with a knife makes 6 m.

## Eating and drinking

Tins need a can opener or a knife. Water bottles, soft drink and cordial have 3 serves. Finished tins leave an Empty can and finished bottles an Empty bottle. **No effect on health or needs yet**: hunger and thirst arrive in Milestone 4. Store each food's nutrition and water values now.

## Weapons

The bat, picket, punch, shove and stomp keep their current numbers.

| Weapon | Damage | Reach (m) | Arc | Wind-up / recover (s) | Stamina | Knockback (m) | Knockdown | Targets | Breaks after |
|---|---|---|---|---|---|---|---|---|---|
| Hammer | 14 to 20 | 1.0 | 60 | 0.2 / 0.35 | 6 | 0.3 | 15% | 1 | 80 |
| Crowbar | 20 to 28 | 1.3 | 80 | 0.3 / 0.5 | 11 | 0.6 | 25% | 2 | 200 |
| Axe | 32 to 45 | 1.4 | 80 | 0.45 / 0.65 | 14 | 0.5 | 30% | 2 | 70 |
| Shovel | 18 to 26 | 1.6 | 100 | 0.35 / 0.55 | 12 | 0.9 | 35% | 3 | 60 |
| Steel pipe | 16 to 24 | 1.4 | 90 | 0.25 / 0.45 | 9 | 0.5 | 20% | 2 | 90 |
| Kitchen knife | 10 to 16 | 0.8 | 40 | 0.12 / 0.25 | 3 | 0 | 0% | 1 | 25 |
| Machete | 24 to 34 | 1.1 | 70 | 0.2 / 0.4 | 8 | 0.2 | 10% | 1 | 60 |

No firearms in this milestone.

## Throwing a lure

- New key: G. Hold to aim with an arc and landing ring, release to throw. It throws an Empty bottle, or an Empty can if you have no bottle; right-click an item to choose.
- Range 12 m, wind-up 0.4 s, stamina 3. Walls stop it; it falls on your side.
- A bottle smashes: 14 m noise, gone. A can clatters: 10 m noise, can be picked up.
- The noise comes from where it lands, with normal muffling. It does not give away where you are unless a zombie sees you throw.

## Torch

- New key: T, with the torch in your off hand or on your belt.
- At night your view goes from 6 m to 14 m in the cone.
- A zombie that has you in its cone detects you at night as if its range were 14 m instead of 8 m.
- A full battery lasts 360 s. It flickers below 10%. Batteries refill it.

## Debug

Spawn any item, show a container's contents, refill containers, and a report of loot totals across 1000 seeds. Scenarios: `m3_loot`, `m3_overloaded`, `m3_interrupt`, `m3_lure_throw`, `m3_night_torch`, `m3_kitchen`.

---

## Proof required before you say it is done

**Automated tests** for: every item having valid data and an icon; same seed and container giving the same loot in any search order; guarantees across 1000 seeds at every scarcity; capacity and every load stage at its boundaries; queue and cancel never losing or copying an item; can opening; serves and empties; each new weapon; throw landing, walls and noise; torch range, detection and battery.

**Real browser play-throughs**, each with a screenshot:
1. I can search the whole house.
2. I can put on the backpack, fill it and feel the weight limit.
3. A zombie hit interrupts a search and nothing is lost.
4. What I left in a cupboard is still there when I return.
5. I can open a tin, eat it and be left with an empty can.
6. I can throw a bottle and draw a zombie away without being found.
7. The torch lets me see further, and gets me noticed from further.
8. Using the inventory never swings my weapon by accident.

**Visual check:** screenshot the same situations as `09`, `10` and `12` at 1600x900, compare side by side and fix what matters.

**Performance:** report frame time with inventory open and 150 zombies, and give me the link to check it on my computer.

**Review:** have a fresh subagent check the work against this file line by line. Fix what affects correctness or play.

If something fails or you cannot verify it, say so plainly. Never claim it works if you have not run it.

## Report when finished

Plain language, under one screen: what works, the live link and version, five things to try with what should happen, known problems, decisions you made, and ideas added to `IDEAS.md`. Then stop and wait for me.
