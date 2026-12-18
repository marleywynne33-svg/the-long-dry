/**
 * What the week-long bot does each day (see playthrough8.mjs): day 1 is for gathering and securing the Pryor house, the rest are a routine of
 * eating, drinking, mending barricades, waiting indoors and sleeping, with a fight whenever something gets in.
 */

/** Page-side look-ups, written once. */
const LOOK = {
  /** Container ids of a building, with room names. */
  boxes: (b) => { const s = window.__longdry.game.sim; return [...s.containers.values()].filter((c) => c.buildingId === b && c.kind !== 'body').map((c) => ({ id: c.id, room: c.roomLocal, kind: c.kind, x: c.x, y: c.y, searched: c.searched, n: c.items.length, furn: c.ref && c.ref.id, type: c.furnType })); },
  /** Food in the pack with the names the window shows. */
  foods: () => {
    const s = window.__longdry.game.sim, defs = new Map(s.data.files.items.items.map((i) => [i.id, i]));
    return s.player.inv.filter((i) => { const d = defs.get(i.id); return d && (d.category === 'food') && !(d.tags || []).includes('raw'); }).map((i) => ({ id: i.id, name: defs.get(i.id).name, hunger: defs.get(i.id).hunger, tin: (defs.get(i.id).tags || []).includes('tin'), open: !!i.open, spoil: i.age || 0 }));
  },
  /** Windows and doors of the Pryor house with their centres and what is nailed over them. */
  barriers: () => {
    const s = window.__longdry.game.sim, w = s.world, out = [];
    const keep = (x, y) => x >= 55 && x <= 71 && y >= 243 && y <= 258;
    w.windows.forEach((q, i) => { if (keep(q.x, q.y) && !q.broken) out.push({ t: 'window', i, side: q.side, cx: q.x + (q.side === 'N' ? 0.5 : 0), cy: q.y + (q.side === 'N' ? 0 : 0.5), pieces: q.bar ? q.bar.pieces.length : 0, metal: !!(q.bar && q.bar.pieces.some((p) => p.k === 'metal')), tarp: !!(q.bar && q.bar.tarp), hp: q.hp }); else if (keep(q.x, q.y)) out.push({ t: 'window', i, side: q.side, cx: q.x + (q.side === 'N' ? 0.5 : 0), cy: q.y + (q.side === 'N' ? 0 : 0.5), pieces: 0, broken: true }); });
    w.doors.forEach((q, i) => { if (keep(q.x, q.y) && q.exterior) out.push({ t: 'door', i, name: q.name, side: q.side, cx: q.x + (q.side === 'N' ? 0.5 : 0), cy: q.y + (q.side === 'N' ? 0 : 0.5), pieces: q.bar ? q.bar.pieces.length : 0, broken: !!q.broken }); });
    return out;
  },
  /** Zombies awake within r metres of you, nearest first. */
  threats: (r) => { const s = window.__longdry.game.sim, p = s.player; return s.zombies.filter((z) => z.state !== 'dead' && !z.dormant && Math.hypot(z.x - p.x, z.y - p.y) < r).map((z) => ({ id: z.id, x: z.x, y: z.y, d: Math.hypot(z.x - p.x, z.y - p.y), state: z.state })).sort((a, b) => a.d - b.d); },
  /** Is this spot free for standing? */
  free: async ([x, y]) => { const { isFree } = await import('/src/world/collision.js'); return isFree(window.__longdry.game.sim.world, x, y, 0.28); },
  /** Is this door open? */
  doorOpen: (i) => !!window.__longdry.game.sim.world.doors[i].open,
  /** Why a plank cannot go on this barrier now. */
  why: async ([t, i]) => { const { barricadeBlocked } = await import('/src/systems/barricade.js'); const s = window.__longdry.game.sim; return barricadeBlocked(s, 'plank', t === 'door' ? s.world.doors[i] : s.world.windows[i]); },
};

/** Open the doors off the hall by walking up to each and pressing E. */
export async function openHallDoors(bot, S) {
  await bot.go(63.2, 252.8);
  await bot.openDoor(62, 252.5);
  await bot.openDoor(64, 252.5);
  await bot.go(63.2, 248.8); await bot.openDoor(64, 248.5);
  await bot.go(63.2, 245.8); await bot.openDoor(64, 245.5);
  await bot.go(65.6, 245.8); await bot.openDoor(67, 245.5);
  await bot.note('opened the doors off the hall');
}

/** Eat the most perishable thing if hungry; drink if thirsty. Returns what it did. */
export async function feed(bot, S, { force = false } = {}) {
  let s = await bot.status();
  const did = [];
  if (s.needs.thirst >= (force ? 15 : 35)) {
    for (let k = 0; k < 4 && (await bot.status()).needs.thirst > 20; k++) {
      const bottle = (await S.ev(() => window.__longdry.game.sim.player.inv.filter((i) => i.id === 'water_bottle').length)) > 0;
      if (bottle) { await bot.useItem('Water bottle', /^Drink/); did.push('drank from a bottle'); continue; }
      await bot.go(58.5, 245.4);
      const t = await bot.rightClick(58.5, 244.5, 0.9, /^Drink/);
      if (!t) break;
      await bot.idle(20000); did.push('drank at the tap');
    }
  }
  s = await bot.status();
  if (s.needs.hunger >= (force ? 25 : 40)) {
    const foods = await S.ev(LOOK.foods);
    const rank = (f) => (/soft_drink|milk|muesli|chocolate|apple|biscuits|cheese|jam/.test(f.id) ? 0 : f.tin ? 2 : 1) + (f.spoil > 0 ? -0.1 : 0);
    foods.sort((a, b) => rank(a) - rank(b));
    if (foods[0]) {
      const verb = foods[0].id === 'soft_drink' || /milk/.test(foods[0].id) ? /^Drink/ : /^(Open and eat|Eat)/;
      const t = await bot.useItem(foods[0].name, verb);
      if (t) did.push('ate ' + foods[0].name.toLowerCase());
    }
  }
  if (did.length) await bot.note(did.join(', '));
  return did;
}

/** Search every container in a building, in the order given, taking everything that fits. */
export async function lootBuilding(bot, S, building, order) {
  const boxes = await S.ev(LOOK.boxes, building);
  const rank = (b) => { const i = order.indexOf(b.room); return i < 0 ? 99 : i; };
  boxes.sort((a, b) => rank(a) - rank(b) || a.x - b.x);
  let taken = 0;
  for (const b of boxes) {
    if (b.searched || b.type === 'counter_sink') continue;
    const r = await bot.takeAll(b.id);
    if (r.ok) taken++;
    await bot.note(r.ok ? `searched the ${b.type} in the ${b.room} (took ${r.took.toFixed(1)} kg)` : `could not reach the ${b.type} in the ${b.room}`);
  }
  const s = await bot.status();
  await bot.note(`searched ${taken} of ${boxes.length} containers in the ${building}; carrying ${s.load?.toFixed(1)} of ${s.limit?.toFixed(1)} kg; food: ${s.food.join(', ')}`);
}

/** Put on the best bag and hold the best weapon. */
export async function dressAndArm(bot, S) {
  const has = (id) => S.ev((id) => window.__longdry.game.sim.player.inv.some((i) => i.id === id), id);
  if (await has('backpack')) { const t = await bot.useItem('Backpack', /^(Put on|Wear|Carry)/); if (t) await bot.note('put on the backpack'); }
  for (const [id, name] of [['steel_pipe', 'Steel pipe'], ['kitchen_knife', 'Kitchen knife']]) {
    if (await has(id)) { const t = await bot.useItem(name, /^Equip/); if (t) { await bot.note('took up the ' + name.toLowerCase()); break; } }
  }
}

/** Put down what a week at home does not need (fuel, wire, spare clothes, odds and ends), so the pack has room for planks. */
export async function dropJunk(bot, S) {
  const KEEP = /^(plank|nails|rag|tarp|duct_tape|hammer|saw|crowbar|can_opener|lighter|matches|torch|batteries|painkillers|antiseptic|bandage|antibiotics|adhesive_strips|suture_kit|empty_bottle|water_bottle|backpack|steel_pipe|kitchen_knife|sheet_metal|chocolate|muesli_bar|tinned_.*|corned_beef|long_life_milk|soft_drink|biscuits|apple|cheese|jam|scissors)$/;
  const junk = await S.ev((src) => { const re = new RegExp(src); const s = window.__longdry.game.sim, defs = new Map(s.data.files.items.items.map((i) => [i.id, i])); return s.player.inv.filter((i) => !i.slot && !re.test(i.id)).map((i) => ({ id: i.id, name: defs.get(i.id).name })); }, KEEP.source);
  let dropped = 0;
  for (const j of junk) { if (await bot.useItem(j.name, /^Drop/)) dropped++; }
  const s = await bot.status();
  await bot.note(`put down ${dropped} things we do not need; carrying ${s.load?.toFixed(1)} of ${s.limit?.toFixed(1)} kg`);
}

export const fight = (bot) => bot.fight();

/** Walk up to a barrier on a side we can stand on, and put planks on it with the right-click menu. */
export async function nail(bot, S, b, planks) {
  const nx = b.side === 'N' ? 0 : 1, ny = b.side === 'N' ? 1 : 0;
  const cands = [];
  // A door swings a metre either way and will not shut on you: stand clear of it.
  for (const d of b.t === 'door' ? [1.4, 1.55, 1.25, 1.7] : [0.75, 1.0, 1.3, 0.55]) for (const sg of [1, -1]) for (const off of [0, 0.3, -0.3]) cands.push([b.cx + nx * d * sg + ny * off, b.cy + ny * d * sg + nx * off]);
  const where = `${b.t} at ${b.cx.toFixed(1)},${b.cy.toFixed(1)}`;
  let used = 0;
  for (let k = 0; k < planks; k++) {
    const why = await S.ev(LOOK.why, [b.t, b.i]);
    if (why === 'barFull' || why === 'barMetalUp') break;
    if (why === 'outOfReach' || k === 0) {
      let ok = false;
      for (const [x, y] of cands) {
        if (!(await S.ev(LOOK.free, [x, y]))) continue;
        await bot.go(x, y, { timeout: 9000 });
        const st = await bot.status();
        if (Math.hypot(st.x - b.cx, st.y - b.cy) <= 1.7) { ok = true; break; }
      }
      if (!ok) { await bot.note(`could not get next to the ${where}`); return used; }
    }
    // An open door cannot be nailed: shut it first.
    if (b.t === 'door' && (await S.ev(LOOK.doorOpen, b.i))) {
      await bot.rightClick(b.cx, b.cy, 1.0, /^Close/); await S.sleep(700);
      if (await S.ev(LOOK.doorOpen, b.i)) { const m = await S.ev(() => { const q = window.__longdry.game.sim, p = q.player; const near = q.zombies.filter((z) => z.state !== 'dead' && !z.dormant && Math.hypot(z.x - p.x, z.y - p.y) < 3).length; const items = q.items.filter((i) => Math.hypot(i.x - p.x, i.y - p.y) < 1.6).map((i) => i.id).join(','); return `zombies near ${near}; items near [${items}]; player ${p.x.toFixed(1)},${p.y.toFixed(1)}`; }); await bot.note('could not shut the ' + (b.name || 'door').toLowerCase() + ' (' + m + ')'); return used; }
    }
    const t = await bot.rightClick(b.cx, b.cy, b.t === 'door' ? 1.0 : 1.4, /^Nail up a plank/);
    if (!t) { const w2 = await S.ev(LOOK.why, [b.t, b.i]); await bot.note(`no plank on the ${where}: ${w2 || 'the menu had no such line'}`); return used; }
    await bot.idle(30000);
    used++;
  }
  return used;
}

/** Pick up planks lying about in the house (what the furniture gave) until the pack holds `want` or the weight says stop. */
export async function gatherPlanks(bot, S, want) {
  const skip = new Set();
  for (let k = 0; k < 40; k++) {
    const st = await bot.status();
    if (st.planks >= want || (st.load ?? 0) > (st.limit ?? 18) * 1.45) break;
    const item = await S.ev((skipList) => { const s = window.__longdry.game.sim, p = s.player; return s.items.filter((i) => i.id === 'plank' && !skipList.includes(i.uid) && i.x > 55 && i.x < 71 && i.y > 243 && i.y < 258).map((i) => ({ uid: i.uid, x: i.x, y: i.y })).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] || null; }, [...skip]);
    if (!item) break;
    if (!(await bot.go(item.x, item.y, { near: 0.7, timeout: 9000 }))) { skip.add(item.uid); continue; }
    const got = await bot.rightClick(item.x, item.y, 0.05, /^Take\b/);
    if (!got) { skip.add(item.uid); continue; }
    await bot.idle(20000);
  }
  const s = await bot.status();
  return s.planks;
}

/** Plank the windows and outer doors of the house twice (two planks hide the light), nearest first, fetching planks from the floor as they run out. */
export async function secureHouse(bot, S, { want = 2 } = {}) {
  let used = 0, idleRounds = 0;
  for (let round = 0; round < 60 && idleRounds < 3; round++) {
    const list = (await S.ev(LOOK.barriers)).filter((b) => !b.broken && !b.metal && !b.tarp && b.pieces < want);
    if (!list.length) break;
    let st = await bot.status();
    if (st.planks < 2) { await gatherPlanks(bot, S, Math.min(8, 2 * list.length)); st = await bot.status(); }
    if (st.planks < 1) { await bot.note('no planks left to fetch with ' + list.length + ' barriers short'); break; }
    list.sort((a, b) => Math.hypot(a.cx - st.x, a.cy - st.y) - Math.hypot(b.cx - st.x, b.cy - st.y));
    const n = await nail(bot, S, list[0], Math.min(want - list[0].pieces, st.planks));
    used += n;
    idleRounds = n ? 0 : idleRounds + 1;
    if (!n) { list[0].pieces = want; }
  }
  const s = await bot.status();
  await bot.note(`nailed up ${used} planks; ${s.planksUp} planks are up, ${s.planks} left in the pack`);
  return used;
}

/** Take furniture apart for planks until the pack has at least `want`, working through a list of furniture ids. */
export async function dismantleFor(bot, S, want, ids) {
  for (const id of ids) {
    if ((await bot.status()).planks >= want) break;
    const f = await S.ev((id) => { const s = window.__longdry.game.sim, f = s.world.furniture[id]; if (!f || f.removed) return null; const c = s.containers.get('f:' + id); return { x: (f.collide[0] + f.collide[2]) / 2, y: (f.collide[1] + f.collide[3]) / 2, full: !!(c && c.items.length), unsearched: !!(c && !c.searched) }; }, id);
    if (!f || f.full || f.unsearched) continue;
    const spots = [[f.x, f.y + 1.1], [f.x, f.y - 1.1], [f.x + 1.1, f.y], [f.x - 1.1, f.y], [f.x + 0.7, f.y + 0.7], [f.x - 0.7, f.y - 0.7]];
    let there = false;
    for (const [x, y] of spots) { if (!(await S.ev(LOOK.free, [x, y]))) continue; if (await bot.go(x, y, { timeout: 9000 })) { there = true; break; } }
    if (!there) { await bot.note(`could not get to furniture ${id}`); continue; }
    const t = await bot.rightClick(f.x, f.y, 0.5, /^Take apart/);
    if (!t) { await bot.note(`could not take furniture ${id} apart`); continue; }
    await bot.idle(60000);
    await bot.note(`took furniture ${id} apart (${t})`);
  }
  const s = await bot.status();
  await bot.note(`${s.planks} planks, ${s.nails} nails in the pack after taking furniture apart`);
}

/** Open the health window and press every treatment button that is not greyed out, wound by wound (bandage, rag, strips, disinfect). */
export async function firstAid(bot, S) {
  const st = await bot.status();
  if (!st.wounds) return 0;
  await S.page.keyboard.press('KeyH'); await S.sleep(500);
  let pressed = 0;
  const tried = [];
  for (let round = 0; round < 12; round++) {
    const how = await S.ev((done) => { const b = [...document.querySelectorAll('.wound-card .btn.treat[data-how]')].find((q) => !q.classList.contains('greyed') && ['disinfect', 'bandage', 'rag', 'strips', 'stitch'].includes(q.dataset.how) && !done.includes(q.dataset.how + '|' + (q.closest('.wound-card').dataset.wound || ''))); return b ? b.dataset.how + '|' + (b.closest('.wound-card').dataset.wound || '') : null; }, tried);
    if (!how) break;
    const clicked = await S.ev((h) => { const [a, w] = h.split('|'); const b = [...document.querySelectorAll('.wound-card')].filter((c) => (c.dataset.wound || '') === w).flatMap((c) => [...c.querySelectorAll('.btn.treat[data-how]')]).find((q) => q.dataset.how === a && !q.classList.contains('greyed')); if (!b) return false; b.click(); return true; }, how);
    if (!clicked) break;
    pressed++; tried.push(how);
    await bot.idle(30000);
    if ((await bot.status()).dead) break;
  }
  await S.page.keyboard.press('Escape'); await S.sleep(200);
  if (await S.ev(() => !!document.querySelector('.health'))) { await S.page.keyboard.press('KeyH'); await S.sleep(200); }
  const s = await bot.status();
  await bot.note(`first aid (${tried.join(' ')}): ${pressed} treatments; ${s.wounds} wounds, blood ${s.blood.toFixed(0)}, condition ${s.condition.toFixed(0)}`);
  return pressed;
}

/** What the body asks for, whatever else is going on: wake up, drink, eat, sleep. True if it did something. */
export async function tend(bot, S) {
  let s = await bot.status();
  if (s.dead) return false;
  if (s.asleep) { while ((await bot.status()).asleep) { const r = await bot.skip(30, 'sleep'); if (r.stopped) break; } return true; }
  if ((s.bleeding || s.wounds) && !s.chasing && s.minutes - (bot.lastAid ?? -999) >= (s.bleeding ? 5 : 30)) { bot.lastAid = s.minutes; if (await firstAid(bot, S)) return true; }
  if (s.needs.thirst >= 40 || s.needs.hunger >= 50) { const did = await feed(bot, S); if (did.length) return true; }
  s = await bot.status();
  if (s.needs.tiredness >= 75 && !s.chasing) { return sleepThrough(bot, S); }
  return false;
}

const ROOM = { x0: 63.4, y0: 249.5, x1: 71.1, y1: 255.9 };   // the main bedroom: its door and its three windows

/** The bedroom's door and windows, with what is nailed over them. */
LOOK.roomBarriers = (box) => {
  const s = window.__longdry.game.sim, w = s.world, out = [];
  const inside = (x, y) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;
  const c = (q) => [q.x + (q.side === 'N' ? 0.5 : 0), q.y + (q.side === 'N' ? 0 : 0.5)];
  w.windows.forEach((q, i) => { const [cx, cy] = c(q); if (inside(cx, cy)) out.push({ t: 'window', i, side: q.side, cx, cy, pieces: q.bar ? q.bar.pieces.length : 0, metal: !!(q.bar && q.bar.pieces.some((p) => p.k === 'metal')), tarp: !!(q.bar && q.bar.tarp), broken: !!q.broken }); });
  w.doors.forEach((q, i) => { const [cx, cy] = c(q); if (inside(cx, cy) && q.name === 'Main bedroom door') out.push({ t: 'door', i, name: q.name, side: q.side, cx, cy, pieces: q.bar ? q.bar.pieces.length : 0, broken: !!q.broken }); });
  return out;
};

/** Plank the bedroom: the door three times, each window twice (two planks hide the light), as far as the planks go. */
export async function secureRoom(bot, S) {
  let used = 0, idleRounds = 0;
  const failed = new Map();
  for (let round = 0; round < 40 && idleRounds < 4; round++) {
    const want = (b) => (b.t === 'door' ? 3 : 2);
    const list = (await S.ev(LOOK.roomBarriers, ROOM)).filter((b) => !b.broken && !b.metal && !b.tarp && b.pieces < want(b) && (failed.get(b.t + b.i) || 0) < 2);
    if (!list.length) break;
    let st = await bot.status();
    const needed = list.reduce((n, b) => n + want(b) - b.pieces, 0);
    if (st.planks < Math.min(4, needed)) { await gatherPlanks(bot, S, Math.min(10, needed)); st = await bot.status(); }
    if (st.planks < 1) { await bot.note('no planks left with ' + list.length + ' bedroom barriers short'); break; }
    list.sort((a, b) => Math.hypot(a.cx - st.x, a.cy - st.y) - Math.hypot(b.cx - st.x, b.cy - st.y));
    const n = await nail(bot, S, list[0], Math.min(want(list[0]) - list[0].pieces, st.planks));
    used += n;
    idleRounds = n ? 0 : idleRounds + 1;
    if (!n) failed.set(list[0].t + list[0].i, (failed.get(list[0].t + list[0].i) || 0) + 1);
  }
  const bars = await S.ev(LOOK.roomBarriers, ROOM), s = await bot.status();
  await bot.note(`the bedroom: ${bars.map((b) => b.t + ' ' + b.pieces).join(', ')}; ${s.planks} planks in the pack`);
  return used;
}

/** Take the planks off the bedroom door by hand (hammer in the pack), and open it. */
async function openUp(bot, S) {
  const door = (await S.ev(LOOK.roomBarriers, ROOM)).find((b) => b.t === 'door');
  await bot.go(65.2, 252.6);
  for (let k = 0; k < 4 && door; k++) {
    const left = (await S.ev(LOOK.roomBarriers, ROOM)).find((b) => b.t === 'door').pieces;
    if (!left) break;
    const t = await bot.rightClick(door.cx, door.cy, 1.0, /^Take a piece off/);
    if (!t) break;
    await bot.idle(30000);
  }
  if (!(await S.ev(LOOK.doorOpen, door.i))) await bot.openDoor(door.cx, door.cy, 1);
  await bot.note('opened up the bedroom door');
}

/** Fill every empty bottle at the kitchen tap (while the mains are on). */
export async function fillBottles(bot, S) {
  await bot.go(58.5, 245.4);
  let n = 0;
  for (let k = 0; k < 8; k++) {
    const t = await bot.rightClick(58.5, 244.5, 0.9, /^Fill an empty bottle/);
    if (!t) break;
    await bot.idle(20000); n++;
  }
  if (n) await bot.note(`filled ${n} bottles at the tap`);
}

/** Lie down on the double bed and sleep until the game wakes you, skipping the hours. Waking for a fight puts the pipe back in hand. */
export async function sleepThrough(bot, S, { maxHours = 10 } = {}) {
  const bed = await S.ev(() => { const s = window.__longdry.game.sim; const b = [...s.beds.values()].find((q) => q.where === 'bed' && /Double/i.test(q.name)) || [...s.beds.values()][0]; return { id: b.id, x: (b.box[0] + b.box[2]) / 2, y: (b.box[1] + b.box[3]) / 2, box: b.box }; });
  await bot.go(bed.box[0] - 0.7, bed.y);
  const t = await bot.rightClick(bed.x, bed.y, 0.4, /^Sleep/);
  if (!t) { await bot.note('could not lie down'); return false; }
  await S.sleep(500);
  const s0 = await bot.status();
  if (!s0.asleep) { await bot.note('the bed refused'); return false; }
  await bot.note('lay down (tiredness ' + s0.needs.tiredness.toFixed(0) + ')');
  let slept = 0;
  while (slept < maxHours * 60) {
    const r = await bot.skip(30, 'sleep', 'hurt');
    slept += r.minutes;
    const s = await bot.status();
    if (!s.asleep || s.dead) break;
    if (r.stopped) { await bot.note('something stopped the sleep: ' + r.stopped); break; }
  }
  const s1 = await bot.status();
  await bot.note(`up after ${(slept / 60).toFixed(1)} h (tiredness ${s1.needs.tiredness.toFixed(0)}, condition ${s1.condition.toFixed(0)})`);
  return true;
}

/**
 * Wait in the room until a clock hour, a quarter of an hour at a time, by running the real simulation fast. Whatever gets in is fought;
 * a barricade the dead have broken is nailed up again as long as there are planks.
 */
export async function waitUntil(bot, S, hour, day) {
  for (;;) {
    const s = await bot.status();
    if (s.dead) return s;
    const target = (day - 1) * 1440 + hour * 60;
    if (s.minutes >= target) return s;
    await bot.skip(Math.min(15, target - s.minutes), 'idle', 'hurt');
    if ((await bot.threats(6)).filter((z) => z.state !== 'down').length) await bot.fight();
    await tend(bot, S);
    const weak = (await S.ev(LOOK.roomBarriers, ROOM)).filter((b) => !b.broken && !b.metal && !b.tarp && b.pieces < (b.t === 'door' ? 3 : 2));
    if (weak.length && (await bot.status()).planks > 0 && !(await bot.threats(6)).length) await secureRoom(bot, S);
  }
}

const HOUSE_ORDER = ['bedroom2', 'bedroom1', 'kitchen', 'hall', 'bathroom', 'laundry', 'lounge'];
const ROOM_FURNITURE = [37, 38, 36, 35];

/** One day of the week (07:00 to 07:00). Returns the status at the end. */
export async function dayPlan(bot, S, day, lastDay) {
  await bot.setSpeed(2);
  bot.tendFn = async () => tend(bot, S);
  let s = await bot.status();
  await bot.note(`--- day ${day}: condition ${s.condition.toFixed(0)}, blood ${s.blood.toFixed(0)}, thirst ${s.needs.thirst.toFixed(0)}, hunger ${s.needs.hunger.toFixed(0)}, tiredness ${s.needs.tiredness.toFixed(0)}; ${s.foodItems} food items, tank ${s.tank.toFixed(0)} L, ${s.planksUp} planks up`);
  if (day === 1 && !bot.resumed) {
    await openHallDoors(bot, S);
    await lootBuilding(bot, S, 'house', HOUSE_ORDER);
    await dressAndArm(bot, S);
    await feed(bot, S, { force: true });
    // The shed behind the house: out of the back door and across the yard.
    await dropJunk(bot, S);
    await bot.go(62.6, 245.6); await bot.openDoor(62.5, 244, 1);
    await bot.go(62.5, 242.8); await bot.go(75.5, 240.6);
    await bot.openDoor(75.5, 239, 1);
    await bot.go(75.5, 238.2);
    await lootBuilding(bot, S, 'shed', ['shed']);
    await dressAndArm(bot, S);
    bot.tracking = true;
    await bot.go(62.5, 243.2); await bot.go(62.6, 245.2);
    await bot.openDoor(62.5, 244, 1);
    await S.shot('1_loot');
    await dropJunk(bot, S);
    // One room to hold: the main bedroom. Its wardrobe, dresser and bedsides make planks.
    await dismantleFor(bot, S, 14, ROOM_FURNITURE);
    // A real save, so a later run can carry on from here (F6, then reopen with Continue).
    await S.page.keyboard.press('F6'); await S.sleep(1500);
    await bot.note('saved the game (F6)');
  }
  if (day === 1) {
    await fillBottles(bot, S);
    await feed(bot, S, { force: true });
    await bot.go(65.2, 252.6);
    await secureRoom(bot, S);
    await S.shot('1_secured');
  } else {
    // Out of the room for water and food, then back in and shut up again.
    await openUp(bot, S);
    await feed(bot, S, { force: true });
    await fillBottles(bot, S);
    await bot.go(65.2, 252.6);
    await bot.go(65.6, 252.6);
    await secureRoom(bot, S);
  }
  // In the room until evening, feeding from the pack as needed.
  s = await waitUntil(bot, S, 20, day);
  if (s.dead) return s;
  await feed(bot, S, { force: true });
  await S.shot(`${day}_evening`);
  await sleepThrough(bot, S);
  s = await bot.status();
  if (!s.dead && (await bot.threats(6)).length) { await bot.fight(); s = await bot.status(); }
  if (!s.dead && s.minutes < day * 1440 + 6.8 * 60) s = await waitUntil(bot, S, 6.8, day + 1);
  return await bot.status();
}
