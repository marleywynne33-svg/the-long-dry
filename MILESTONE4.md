# THE LONG DRY: Milestone 4, "Staying alive"

## FIRST ACTION

Save this entire message, word for word, to `MILESTONE4.md` in the repository root and commit it. Then read `SPEC.md`, `CLAUDE.md`, `PLAN.md`, `PROGRESS.md` and `IDEAS.md`. Re-read the relevant part of this file before each phase. Where this file and `SPEC.md` differ, this file wins: update `SPEC.md` to match and note it in `PROGRESS.md`. Run `npm run hooks` in this fresh copy.

The repository also holds `13_need_icons.png`, `14_health_window.png`, `15_hurt_in_game.png` and `16_sleeping.png`. Move them into `reference/` and look at each one. If any are missing, stop and tell me.

Be ambitious within this milestone. Do not start Milestone 5.

## Where we are

Version 0.3.0 has items, loot, inventory, weight, new weapons, the lure and the torch. Keep all of it working. All 185 existing tests must still pass, or be changed only where this file changes the rule. New files must keep working with your stale-file detection. If I add play-test notes under this message, deal with those first.

## Reference images

They show layout and ideas and are simpler than your game. **Never make existing art worse to match them.** Notes and captions inside them are for you unless they are clearly part of a window.

## Phases

Work in order, commit after each, and keep going without asking.

- **A. Tidy up:** picking up a weapon with E takes 0.8 s in total. On "plentiful", raise the stack limit per container from 5 to 8 so loot really is about 1.5 times normal.
- **B. Needs.**
- **C. Food, water and spoilage.**
- **D. Wounds and clothing.**
- **E. First aid and illness.**
- **F. Sleep.**
- **G. Interface, sound and death.**
- **H. Proof.**

---

Every number goes in `data/`. "Per hour" means per **game** hour, which is 60 simulation seconds (one real minute at 1x). Combat and action times stay in seconds.

## Needs

All run 0 to 100. Stages start at 25, 50, 70 and 90. Below 25 no icon shows.

| Need | Rises | Stage names | Effects |
|---|---|---|---|
| Thirst | 4 per hour | Thirsty, Very thirsty, Parched, Dehydrated | 50: stamina recovery x0.75. 70: x0.5. 90: lose 4 condition per hour |
| Hunger | 2.5 per hour | Peckish, Hungry, Very hungry, Starving | 50: damage x0.9. 70: x0.75, no healing. 90: lose 1 condition per hour |
| Tiredness | 5 per hour awake | Drowsy, Tired, Exhausted, Nodding off | 50: view range x0.8. 70: actions take x1.3. 90: view x0.6, actions x1.6. 100: you collapse asleep |
| Heat | see below | Warm, Hot, Heat exhaustion, Heat stroke | 50: stamina recovery x0.75. 70: x0.5, speed x0.85. 90: lose 12 condition per hour |
| Stress | events | Uneasy, Stressed, Panicky, Terrified | 50: damage x0.85, heartbeat. 90: damage x0.7, cannot sleep |
| Boredom | 2 per hour indoors and idle | Restless, Bored, Very bored, Going spare | 50: stress rises 1 per hour |
| Pain | from wounds | Sore, Hurting, Bad pain, Agony | 50: actions x1.3. 70: speed x0.85, cannot sleep |

- Multiply speed penalties together, including load. Never go below x0.35.
- **Stress:** +1 per second while any zombie in view is chasing you, +15 when hit. After 10 s with none in view it falls 0.5 per second, or 1 indoors with outside doors shut.
- **Boredom** falls 30 from reading a newspaper or playing with the deck of cards (20 s each, 60 minute cooldown).
- Drop to 1x when any need reaches its last stage.

## Heat

Heat changes each hour by: sun + clothing + exertion - cooling.

- **Sun:** (air temperature - 30) x 0.8, never below 0. Multiply by 0.4 in shade or indoors.
- **Clothing:** the warmth of what you wear (table below), only when air temperature is over 30.
- **Exertion:** +20 running, +10 fighting, +5 carrying more than your limit.
- **Cooling:** 15 indoors or in shade when not running or fighting, otherwise 0. At night in the open, 10.
- Splashing water at a tap, tank or trough takes 3 s and gives -25 once per 30 minutes.
- Thirst rises x1.5 when heat is 25 or more, and x2 when 50 or more, or while running.

## Food and drink

Set these values (replace earlier stored ones).

| Item | Hunger | Thirst | Goes stale after (days) |
|---|---|---|---|
| Tinned beans / soup / corned beef | -30 | -5 (soup -15) | never |
| Tinned fruit | -15 | -15 | never |
| Bread | -25 | 0 | 4 |
| Meat pie | -30 | 0 | 2 |
| Biscuits, muesli bar, chocolate | -10 | +3 | 90 |
| Jerky | -15 | +8 | 180 |
| Apple | -10 | -8 | 10 |
| Cheese, jam, yeast spread | -10 | +3 | cheese 5, others 180 |
| Frozen snags, rice, pasta, flour, potatoes, onion, eggs, instant noodles | needs cooking (Milestone 7) | | snags 1, potatoes and onion 30, eggs 14, others never |
| Water bottle (per serve) | 0 | -25 | never |
| Soft drink, cordial (per serve) | -5 | -20 | never |
| Long-life milk (per serve, 4 serves) | -8 | -20 | 30, then 2 once opened |
| Beer | -3 | -5, and stress -15 | never |

- A fridge makes spoil time 5 times longer while the power is on.
- **Fresh** until its time. **Stale** after it: half the hunger value. **Rotten** after twice its time: 60% chance of food sickness (hunger +20, condition -15 over 6 hours). The state shows in words.
- Greyed reasons for cooking items stay as they are now.

**Water:** add kitchen, bathroom and laundry taps (mains stays on until Milestone 6), the rainwater tank and the creek waterholes. You can drink (-25 thirst per 2 s drink) or fill an Empty bottle (3 s). Taps and tank are safe. Creek water has a 30% chance of making you sick.

## Balance check

At base rates: thirst is 4 x 24 = 96 a day, so about 96 / 25 = 3.8 drinks. In heat at x2 that is about 7.7 drinks. Hunger is 2.5 x 24 = 60 a day, about two tins. From zero with no water: 90 / 4 = 22.5 hours to Dehydrated, then 100 / 4 = 25 hours to die, about 2 days. With no food: 90 / 2.5 = 36 hours, then 100 hours, about 5.7 days. Write a test that checks these.

## Condition, blood and healing

Replace the health bar. You have hidden **condition** (0 to 100) and **blood** (0 to 100), shown only as words: Healthy (80 up), Hurt (50 to 79), Badly hurt (25 to 49), Critical (below 25), using whichever of the two is lower. Either reaching 0 kills you. Below 50 blood your view dims and you move at x0.85.

Condition recovers 1 per hour awake and 3 asleep, only if hunger and thirst are under 50 and you are not bleeding or sick. Blood recovers 2 per hour when not bleeding.

## Wounds

- Each zombie hit: 70% scratch, 22% laceration, 8% bite.
- Where it lands (%): head 5, neck 7, torso 29, each arm 12, each hand 8, each leg 8, each foot 1.5.
- Being dragged down: 10% chance of a fracture to an arm or leg.

| Wound | Condition lost at once | Blood lost per hour | Stops by itself after | Pain | Heals in |
|---|---|---|---|---|---|
| Scratch | 4 | 2 | 2 h | 8 | 24 h |
| Laceration | 8 | 10 | 8 h | 25 | 72 h (48 h stitched) |
| Bite | 12 | 14 | 12 h | 30 | 96 h |
| Fracture | 10 | 0 | n/a | 45 | 14 days (10 splinted) |
| Burn (data and debug only for now) | 6 | 0 | n/a | 30 | 96 h |

- Neck wounds bleed twice as fast.
- Hurt arms or hands: damage x0.8 and actions x1.2. Hurt legs or feet: speed x0.85. A fractured leg: speed x0.5, no running.
- Pain is the total of all wounds, at most 100.

## Clothing protection

A successful block means no wound. Bites are blocked at half the chance. Each block costs the clothing 10 condition.

| Item | Covers | Block chance | Warmth per hour |
|---|---|---|---|
| Singlet | torso | 5% | 0 |
| Work shirt | torso, arms | 15% | 2 |
| Jumper | torso, arms | 25% | 6 |
| Leather jacket | torso, arms | 60% | 8 |
| Jeans | legs | 30% | 2 |
| Work shorts | upper legs | 10% | 0 |
| Boots | feet | 80% | 1 |
| Thongs | feet | 0% | 0 |
| Work gloves | hands | 50% | 1 |
| Wide-brim hat | head | 10% | -3 in sun |

Right-click clothing, Tear into rags: 3 s, gives 2 to 4 rags.

## First aid

Open with H. Also right-click a medical item.

| Treatment | Needs | Time | Effect |
|---|---|---|---|
| Bandage | Bandage | 4 s | Stops all bleeding from a scratch, 80% from larger wounds |
| Rag bandage | Rag | 4 s | As above at 60%, and gets dirty twice as fast |
| Adhesive strips | strips (10 uses) | 2 s | Scratches only, stops bleeding |
| Disinfect | Antiseptic (10 uses) | 2 s | Makes a wound clean |
| Stitch | Suture kit (3 uses) | 10 s | Laceration: stops bleeding, heals faster. Pain +10 |
| Splint | Splint, or a fence picket or plank plus 2 rags | 6 s | Fracture heals faster, penalties halved |
| Painkillers | 12 uses | 2 s | Pain -50 for 6 hours |
| Antibiotics | 6 doses | 2 s | 3 doses, 8 hours apart, cure bacterial infection |

Bandages turn dirty after 12 hours and can be changed or removed. Treatments use the same interrupt rules as other actions: nothing is used up if cancelled.

## Illness

**Bacterial infection:** an unclean wound or a dirty bandage gives a chance per hour: scratch 0.5%, laceration 2%, bite 2%. It adds pain 10 and fever. After 24 hours it costs 1 condition per hour until cured. Disinfecting before infection removes the risk.

**Zombie infection:** chance per wound: scratch 7%, laceration 25%, bite 96%. Nothing cures it. Queasy at 6 to 12 hours, feverish at 24, death at 48 to 72. **The game never says which illness you have.** Both use the same words and the same Sickness icon. `?infection=off` or `low` (quarter chances) changes it until settings exist. The death screen may then say what it was.

## Sleep

- Right-click a bed or couch, Sleep. Needs tiredness 25 or more, no zombie in view, pain under 70 and stress under 90. Say why if refused.
- Time runs at 20x with the screen darkened (see `16`). Zombies keep acting.
- Tiredness falls per hour: bed 12, couch 9, floor after collapse 6. Thirst and hunger rise at half rate.
- You wake when rested, when hurt, when a noise louder than a walk reaches you, or with Esc. On waking, speed is 1x and the log says why you woke.

## Interface

- Need icons top right, only when at stage 1 or worse, worst first (see `13`). Each has shape, colour, dots and words. Hover gives cause and cure.
- Bottom centre: condition in words, and the stamina bar.
- Health window: the body with 11 parts you can click, a list of wounds with their state and buttons, and plain sentences about how you feel (see `14`). The game does not pause, and WASD still works.
- Log warnings when a stage changes, without repeating.
- Death screen causes must cover thirst, hunger, heat, blood loss, infection, the turning and zombies, each with the last five events that led there.

## Sound and animation

Drinking, eating, tearing cloth, bandaging, a wince when hit, coughing when sick, snoring while asleep. Limping with a leg wound, hunched posture when exhausted or very ill, lying down to sleep.

## Debug

Set any need, add any wound to any part, force either infection, skip hours, age an item. Scenarios: `m4_hurt`, `m4_dehydrated`, `m4_heat`, `m4_bitten`, `m4_sleep`, `m4_spoiled`.

---

## Proof required before you say it is done

**Automated tests** for: every need rate and stage boundary; the balance check; heat indoors, in shade and in sun; hit location and wound odds over 100,000 rolls; each clothing block; bleeding, bandages and each treatment; both infections; spoilage in and out of a fridge; sleep and every wake reason; cancelled treatment using nothing; same seed giving the same result.

**Real browser play-throughs**, each with a screenshot:
1. I get hurt, open the health window and stop the bleeding.
2. I tear a shirt into rags and use one.
3. I drink from the tap and fill a bottle.
4. I get very hot outside and cool down indoors.
5. I sleep through a night and wake rested.
6. A noise wakes me early.
7. I ignore thirst and die, and the death screen says why.
8. Spoiled food shows as spoiled and makes me sick when the dice say so.

**Visual check:** screenshot the same situations as `14`, `15` and `16` at 1600x900, compare side by side and fix what matters.

**Performance:** report frame time with 150 zombies and all needs running, with the link to check it on my computer.

**Review:** have a fresh subagent check the work against this file line by line. Fix what affects correctness or play.

If something fails or you cannot verify it, say so plainly. Never claim it works if you have not run it.

## Report when finished

Plain language, under one screen: what works, the steps to merge, the live link and version, five things to try with what should happen, known problems, decisions you made, and ideas added to `IDEAS.md`. Then stop and wait for me.
