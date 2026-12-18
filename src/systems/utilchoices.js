/**
 * The right-click choices for Milestone 6's utilities: the radio and generator in your pack, a campfire, a generator set down, a
 * servo fuel pump, and what Inspect says about water you can count. Pure: reads the simulation, changes nothing.
 */
import { fireBlocked } from './fire.js';
import { genBlocked, buildingsInRange, indoorsOf } from './generator.js';
import { pumpBlocked, pumpPowered, pumpBuilding, reserveOf } from './fuelpump.js';
import { builtRecord, takeDownBlocked } from './building.js';
import { litresLeft } from './utilities.js';

function opt(label, ok, why, cmds, extra) { return { label, ok, why: ok ? undefined : why, cmds: ok ? cmds : undefined, ...(extra || {}) }; }
const texts = (sim) => sim.data.files.text;

/**
 * Choices an item in your pack gets from the utilities: the radio's switch, and setting a generator down.
 * @param {any} sim
 * @param {any} it
 * @param {any} d the item's definition
 * @returns {any[]}
 */
export function utilItemOptions(sim, it, d) {
  const V = texts(sim).inventory.verbs, out = [];
  if (d.id === 'radio') out.push(opt(it.on ? V.radioOff : V.radioOn, true, '', [{ do: 'radio', uid: it.uid }], { primary: true }));
  if (d.id === 'generator') out.push(opt(V.setDown, true, '', [{ do: 'placeGenerator', uid: it.uid }], { primary: true }));
  return out;
}

/** Minutes as words: "2 h 30 min". */
function span(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min';
}

/**
 * Choices for furniture that is a campfire, a set-down generator or a servo pump.
 * @param {any} sim
 * @param {any} f
 * @returns {{options:any[], say:string}|null} null for any other furniture
 */
export function utilFurnitureOptions(sim, f) {
  const T = texts(sim), V = T.inventory.verbs, W = T.inventory.why, U = T.utilities, out = [];
  const go = (kind, label, extra = {}) => {
    const why = kind.startsWith('gen') ? genBlocked(sim, f, kind, extra.b) : fireBlocked(sim, f, kind);
    return opt(label, !why, W[why], [{ do: kind, fid: f.id, ...(extra.b !== undefined ? { b: extra.b } : {}) }], { primary: !!extra.primary });
  };
  if (f.fire) {
    const lit = f.fire.lit, unsafe = sim.player.inv.some((i) => i.id === 'water_bottle' && i.unsafe);
    out.push(go('boil', V.boil, { primary: lit && unsafe }));
    out.push(go('feedFire', V.feedFire, { primary: lit && !unsafe }));
    if (!lit) out.push(go('lightFire', V.lightFire, { primary: true }));
    const say = lit ? U.fireSay.replace('{time}', span(f.fire.fuel)) : U.fireOutSay.replace('{wood}', f.fire.fuel > 0 ? U.fireWood : U.fireNoWood);
    return { options: out, say };
  }
  if (f.gen) {
    const g = f.gen, G = sim.data.files.utilities.generator;
    out.push(go(g.on ? 'genStop' : 'genStart', g.on ? V.genStop : V.genStart, { primary: true }));
    out.push(go('genFuel', V.genFuel));
    for (const b of buildingsInRange(sim, f).slice(0, 3)) if (b.index !== g.link) out.push(go('genConnect', V.genConnect.replace('{building}', b.name), { b: b.index }));
    if (g.link >= 0) out.push(go('genDisconnect', V.genDisconnect));
    const rec = builtRecord(sim, 'furniture', f.id), why = rec ? takeDownBlocked(sim, rec) : 'gone';
    out.push(opt(V.genPickUp, !why, W[why], [{ do: 'takeDown', what: 'furniture', ref: f.id }]));
    const link = g.link >= 0 ? U.genLinked.replace('{building}', sim.world.buildings[g.link].name) : U.genUnlinked;
    const fumes = g.on && indoorsOf(sim, f) >= 0 ? ' ' + U.fumesWarn : '';
    return { options: out, say: U.genSay.replace('{fuel}', String(Math.round(g.fuel * 10) / 10)).replace('{tank}', String(G.tank)).replace('{state}', (g.on ? U.genOn : U.genOffState) + ', ' + link) + fumes };
  }
  if (f.type === 'fuel_pump') {
    const why = pumpBlocked(sim, f), hand = !pumpPowered(sim, f);
    out.push(opt(hand ? V.handPump : V.pump, !why, W[why], [{ do: 'pump', fid: f.id }], { primary: true }));
    const dry = reserveOf(sim, pumpBuilding(sim, f)) <= 0;
    return { options: out, say: U.pumpSay.replace('{power}', dry ? U.pumpDryLine : hand ? U.pumpOff : U.pumpOn) };
  }
  return null;
}

/**
 * What Inspect says at a water source that is counted (a tank, a collector) or a tap with the mains off, or '' if there is nothing to add.
 * @param {any} sim
 * @param {any} src
 * @returns {string}
 */
export function waterSay(sim, src) {
  const U = texts(sim).utilities, n = litresLeft(src);
  if (src.main && sim.util && sim.util.waterOut) return U.tapOffSay;
  if (n === null) return '';
  return (src.kind === 'collector' ? U.collectorSay : U.tankSay).replace('{name}', src.name).replace('{litres}', String(n)).replace('{capacity}', String(src.capacity));
}

/**
 * The words over a water source you could drink from: its name and what is left.
 * @param {any} sim
 * @param {any} src
 * @returns {string}
 */
export function drinkHint(sim, src) {
  const U = texts(sim).utilities, n = litresLeft(src);
  return n === null ? U.drinkHintTap.replace('{name}', src.name.toLowerCase()) : U.drinkHint.replace('{name}', src.name.toLowerCase()).replace('{litres}', String(n));
}
