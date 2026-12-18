/**
 * Loot tables for the town (Milestone 5, Phase F): pub, servo, supermarket, pharmacy, clinic, police, school,
 * hardware, farm store, house, farm, silo, caravan, clubrooms and tip, plus small tables for storerooms and staff
 * rooms. Merged into data/loot.json (the existing M3 tables are kept). Each entry is [item, chance, [min, max], ...kinds];
 * kinds are the container kinds (data/loot.json "kinds") or furniture types the entry can be found in.
 * Run: node tools/gen/loot.mjs   (also part of node tools/gen/all.mjs)
 */
import { readFileSync, writeFileSync } from 'node:fs';

const PATH = new URL('../../data/loot.json', import.meta.url);
const E = (item, chance, qty, ...inKinds) => ({ item, chance, qty: Array.isArray(qty) ? qty : [qty, qty], ...(inKinds.length ? { in: inKinds } : {}) });

const TABLES = {
  supermarket: [
    ...[['tinned_beans', 0.8, [2, 5]], ['tinned_fruit', 0.6, [1, 4]], ['tinned_soup', 0.7, [2, 4]], ['corned_beef', 0.5, [1, 3]], ['instant_noodles', 0.6, [2, 6]], ['rice', 0.4, [1, 2]], ['pasta', 0.5, [1, 3]], ['flour', 0.3, [1, 2]],
      ['biscuits', 0.5, [1, 3]], ['jam', 0.3, [1, 2]], ['yeast_spread', 0.3, [1, 2]], ['muesli_bar', 0.5, [2, 5]], ['chocolate', 0.4, [1, 3]], ['jerky', 0.3, [1, 3]], ['cordial', 0.3, 1], ['tea_bags', 0.3, 1], ['instant_coffee', 0.3, 1],
      ['water_bottle', 0.5, [2, 5]], ['soft_drink', 0.4, [2, 4]], ['bread', 0.4, [1, 2]], ['batteries', 0.15, [1, 2]], ['matches', 0.15, [1, 2]], ['lighter', 0.1, 1], ['shopping_bag', 0.12, 1], ['can_opener', 0.1, 1], ['rag', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'aisle')),
    ...[['soft_drink', 0.6, [2, 6]], ['water_bottle', 0.6, [2, 5]], ['long_life_milk', 0.3, [1, 2]], ['cheese', 0.3, [1, 2]], ['eggs', 0.3, [1, 2]], ['beer', 0.3, [2, 4]], ['frozen_snags', 0.25, [1, 2]], ['meat_pie', 0.25, [1, 2]], ['apple', 0.2, [1, 3]]].map(([i, c, q]) => E(i, c, q, 'display_fridge')),
    ...[['cigarettes', 0.3, 1], ['lighter', 0.2, 1], ['matches', 0.2, 1], ['keys', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'till')),
    ...[['tinned_beans', 0.6, [3, 6]], ['tinned_soup', 0.5, [2, 5]], ['pasta', 0.5, [2, 4]], ['rice', 0.4, [1, 2]], ['flour', 0.3, [1, 2]], ['instant_noodles', 0.5, [3, 8]], ['potatoes', 0.3, [1, 2]], ['onion', 0.3, [1, 3]], ['water_bottle', 0.4, [3, 6]], ['shopping_bag', 0.3, [1, 2]], ['rag', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'crate')),
    ...[['shopping_bag', 0.5, [1, 2]], ['lighter', 0.2, 1], ['matches', 0.2, 1], ['newspaper', 0.3, 1], ['can_opener', 0.2, 1], ['batteries', 0.2, 1], ['muesli_bar', 0.2, [1, 2]], ['chocolate', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['fuel_can', 0.2, 1], ['rag', 0.4, [1, 2]], ['empty_can', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'drum')),
  ],
  storeroom: [
    ...[['tinned_beans', 0.5, [2, 6]], ['tinned_soup', 0.4, [2, 5]], ['tinned_fruit', 0.3, [1, 4]], ['rice', 0.3, [1, 2]], ['flour', 0.3, [1, 2]], ['pasta', 0.4, [2, 4]], ['instant_noodles', 0.4, [3, 8]], ['water_bottle', 0.5, [2, 6]], ['soft_drink', 0.3, [2, 5]], ['beer', 0.3, [3, 8]],
      ['rag', 0.3, [1, 2]], ['tarp', 0.1, 1], ['rope', 0.1, 1], ['shopping_bag', 0.2, [1, 3]], ['batteries', 0.1, 1], ['skill_book', 0.05, 1]].map(([i, c, q]) => E(i, c, q, 'crate', 'shelf')),
    ...[['fuel_can', 0.3, 1], ['rag', 0.4, [1, 2]], ['empty_bottle', 0.3, 1], ['rope', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'drum')),
  ],
  staff: [
    ...[['biscuits', 0.5, [1, 2]], ['tea_bags', 0.5, 1], ['instant_coffee', 0.5, 1], ['muesli_bar', 0.4, [1, 3]], ['jam', 0.2, 1], ['can_opener', 0.15, 1], ['matches', 0.2, 1], ['rag', 0.2, 1], ['scissors', 0.15, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['jumper', 0.3, 1], ['work_gloves', 0.3, 1], ['work_shirt', 0.3, 1], ['jeans', 0.2, 1], ['boots', 0.15, 1], ['keys', 0.3, 1], ['torch', 0.15, 1], ['newspaper', 0.3, 1], ['wide_brim_hat', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'locker')),
  ],
  pub: [
    ...[['beer', 0.8, [2, 6]], ['soft_drink', 0.3, [1, 3]], ['cigarettes', 0.3, 1], ['lighter', 0.2, 1], ['matches', 0.2, 1], ['keys', 0.1, 1], ['jerky', 0.3, [1, 2]], ['chocolate', 0.2, 1], ['kitchen_knife', 0.05, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['beer', 0.8, [2, 6]], ['soft_drink', 0.4, [1, 3]], ['cordial', 0.2, 1], ['empty_bottle', 0.4, [1, 3]], ['jerky', 0.3, [1, 2]], ['chocolate', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'shelf')),
    ...[['empty_bottle', 0.5, [1, 3]], ['beer', 0.4, [2, 5]], ['rag', 0.3, 1], ['empty_can', 0.4, [1, 3]]].map(([i, c, q]) => E(i, c, q, 'drum', 'crate')),
  ],
  servo: [
    ...[['soft_drink', 0.6, [2, 5]], ['water_bottle', 0.5, [2, 4]], ['chocolate', 0.5, [1, 3]], ['muesli_bar', 0.5, [2, 4]], ['jerky', 0.5, [1, 3]], ['biscuits', 0.4, [1, 2]], ['instant_noodles', 0.3, [1, 3]], ['cigarettes', 0.3, 1], ['batteries', 0.4, [1, 3]], ['matches', 0.3, 1],
      ['lighter', 0.3, 1], ['torch', 0.15, 1], ['radio', 0.08, 1], ['newspaper', 0.3, 1], ['fuel_can', 0.15, 1], ['duct_tape', 0.2, 1], ['rag', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'aisle')),
    ...[['soft_drink', 0.6, [2, 5]], ['water_bottle', 0.5, [2, 4]], ['meat_pie', 0.4, [1, 2]], ['beer', 0.3, [1, 4]]].map(([i, c, q]) => E(i, c, q, 'display_fridge')),
    ...[['lighter', 0.3, 1], ['matches', 0.3, 1], ['cigarettes', 0.3, 1], ['keys', 0.2, 1], ['newspaper', 0.3, 1], ['batteries', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard', 'till')),
    ...[['fuel_can', 0.4, [1, 2]], ['rag', 0.4, [1, 2]], ['empty_can', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'drum')),
  ],
  pharmacy: [
    ...[['bandage', 0.6, [2, 5]], ['adhesive_strips', 0.6, [2, 6]], ['antiseptic', 0.5, [1, 2]], ['painkillers', 0.6, [1, 3]], ['scissors', 0.2, 1], ['sewing_kit', 0.1, 1], ['water_bottle', 0.3, [1, 2]]].map(([i, c, q]) => E(i, c, q, 'aisle')),
    ...[['antibiotics', 0.3, [1, 2]], ['painkillers', 0.5, [1, 3]], ['bandage', 0.5, [2, 4]], ['antiseptic', 0.4, [1, 2]], ['suture_kit', 0.2, 1], ['splint', 0.15, 1], ['adhesive_strips', 0.4, [1, 3]]].map(([i, c, q]) => E(i, c, q, 'cabinet')),
    ...[['painkillers', 0.3, 1], ['adhesive_strips', 0.3, [1, 2]], ['scissors', 0.2, 1], ['keys', 0.2, 1], ['newspaper', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['bandage', 0.5, [3, 8]], ['adhesive_strips', 0.5, [2, 6]], ['antiseptic', 0.3, [1, 2]], ['rag', 0.3, [1, 2]]].map(([i, c, q]) => E(i, c, q, 'crate')),
  ],
  clinic: [
    ...[['bandage', 0.6, [2, 5]], ['antiseptic', 0.5, [1, 2]], ['antibiotics', 0.3, [1, 2]], ['painkillers', 0.5, [1, 3]], ['suture_kit', 0.4, 1], ['splint', 0.3, 1], ['adhesive_strips', 0.5, [1, 4]]].map(([i, c, q]) => E(i, c, q, 'cabinet')),
    ...[['scissors', 0.3, 1], ['adhesive_strips', 0.3, [1, 2]], ['bandage', 0.3, [1, 2]], ['painkillers', 0.2, 1], ['water_bottle', 0.2, 1], ['keys', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['newspaper', 0.3, 1], ['keys', 0.2, 1], ['photo', 0.1, 1], ['skill_book', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'locker')),
    ...[['bandage', 0.5, [3, 6]], ['antiseptic', 0.4, [1, 2]], ['rag', 0.3, [1, 2]], ['splint', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'crate')),
  ],
  police: [
    ...[['torch', 0.25, 1], ['batteries', 0.3, [1, 2]], ['work_gloves', 0.2, 1], ['keys', 0.3, 1], ['radio', 0.1, 1], ['duct_tape', 0.2, 1], ['rope', 0.1, 1], ['leather_jacket', 0.08, 1], ['boots', 0.15, 1], ['water_bottle', 0.2, 1], ['instant_coffee', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'locker')),
    ...[['keys', 0.3, 1], ['lighter', 0.2, 1], ['torch', 0.1, 1], ['newspaper', 0.3, 1], ['deck_of_cards', 0.1, 1], ['cigarettes', 0.1, 1], ['muesli_bar', 0.2, 1], ['instant_coffee', 0.3, 1], ['tea_bags', 0.3, 1], ['biscuits', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'drawer')),
    ...[['torch', 0.2, 1], ['batteries', 0.2, 1], ['duct_tape', 0.15, 1], ['keys', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['newspaper', 0.3, 1], ['skill_book', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'shelf')),
    ...[['duct_tape', 0.3, 1], ['rope', 0.2, 1], ['wire', 0.2, 1], ['batteries', 0.2, 1], ['steel_pipe', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'workbench')),
  ],
  school: [
    ...[['newspaper', 0.2, 1], ['skill_book', 0.08, 1], ['scissors', 0.15, 1], ['glue', 0.2, 1], ['muesli_bar', 0.3, [1, 2]], ['apple', 0.2, 1], ['biscuits', 0.2, 1], ['water_bottle', 0.2, 1], ['empty_bottle', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'drawer')),
    ...[['skill_book', 0.15, 1], ['newspaper', 0.2, 1], ['glue', 0.1, 1], ['deck_of_cards', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'shelf')),
    ...[['tea_bags', 0.3, 1], ['instant_coffee', 0.3, 1], ['biscuits', 0.3, [1, 2]], ['jam', 0.15, 1], ['can_opener', 0.15, 1], ['scissors', 0.15, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['apple', 0.3, [1, 2]], ['cheese', 0.2, 1], ['long_life_milk', 0.3, 1], ['soft_drink', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'fridge')),
    ...[['work_gloves', 0.1, 1], ['jumper', 0.2, 1], ['torch', 0.1, 1], ['keys', 0.3, 1], ['batteries', 0.15, 1], ['newspaper', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'locker')),
    ...[['rope', 0.1, 1], ['tarp', 0.1, 1], ['rag', 0.3, [1, 2]], ['skill_book', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'crate')),
  ],
  hardware: [
    ...[['hammer', 0.3, 1], ['screwdriver', 0.5, [1, 2]], ['pliers', 0.4, 1], ['wrench', 0.4, 1], ['saw', 0.3, 1], ['nails', 0.6, [10, 40]], ['wire', 0.3, [1, 2]], ['duct_tape', 0.4, [1, 2]], ['glue', 0.3, 1], ['work_gloves', 0.3, 1], ['rope', 0.3, 1], ['tarp', 0.2, 1],
      ['batteries', 0.3, [1, 2]], ['torch', 0.25, 1], ['steel_pipe', 0.15, 1], ['shovel', 0.15, 1], ['plank', 0.2, [1, 2]], ['sheet_metal', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'aisle')),
    ...[['hammer', 0.4, 1], ['saw', 0.3, 1], ['screwdriver', 0.4, 1], ['pliers', 0.3, 1], ['nails', 0.5, [10, 40]], ['wrench', 0.3, 1], ['crowbar', 0.1, 1], ['axe', 0.08, 1], ['duct_tape', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'workbench')),
    ...[['fuel_can', 0.3, 1], ['tarp', 0.1, 1], ['rag', 0.3, [1, 2]], ['glue', 0.1, 1], ['empty_can', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'drum')),
    ...[['plank', 0.7, [2, 5]], ['sheet_metal', 0.3, [1, 2]], ['rope', 0.2, 1], ['tarp', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'rack')),
    ...[['nails', 0.6, [20, 60]], ['wire', 0.4, [1, 2]], ['duct_tape', 0.4, 1], ['work_gloves', 0.4, 1], ['plank', 0.3, [1, 3]]].map(([i, c, q]) => E(i, c, q, 'crate')),
    ...[['keys', 0.3, 1], ['lighter', 0.2, 1], ['matches', 0.2, 1], ['batteries', 0.3, 1], ['torch', 0.2, 1], ['can_opener', 0.2, 1], ['scissors', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
  ],
  farmstore: [
    ...[['shovel', 0.2, 1], ['hammer', 0.2, 1], ['pliers', 0.3, 1], ['wire', 0.4, [1, 3]], ['rope', 0.4, 1], ['tarp', 0.3, 1], ['work_gloves', 0.4, 1], ['boots', 0.2, 1], ['wide_brim_hat', 0.3, 1], ['work_shirt', 0.3, 1], ['fuel_can', 0.3, 1], ['seeds', 0.3, [1, 2]],
      ['fishing_line', 0.2, 1], ['fishing_hooks', 0.2, 1], ['batteries', 0.3, 1], ['torch', 0.2, 1], ['matches', 0.3, 1], ['can_opener', 0.1, 1], ['water_bottle', 0.4, [1, 3]], ['jerky', 0.3, [1, 2]], ['machete', 0.05, 1]].map(([i, c, q]) => E(i, c, q, 'aisle')),
    ...[['fuel_can', 0.4, 1], ['rag', 0.3, [1, 2]], ['jerry_water', 0.08, 1], ['empty_can', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'drum')),
    ...[['plank', 0.5, [1, 4]], ['sheet_metal', 0.3, 1], ['wire', 0.3, [1, 2]], ['rope', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'rack')),
    ...[['seeds', 0.4, [1, 3]], ['work_gloves', 0.3, 1], ['tinned_beans', 0.3, [2, 4]], ['flour', 0.3, [1, 2]], ['rice', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'crate')),
    ...[['keys', 0.3, 1], ['cigarettes', 0.2, 1], ['lighter', 0.2, 1], ['newspaper', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
  ],
  house: [
    ...[['rag', 0.3, 1], ['scissors', 0.2, 1], ['matches', 0.3, 1], ['keys', 0.3, 1], ['lighter', 0.2, 1], ['newspaper', 0.3, 1], ['batteries', 0.2, 1], ['tea_bags', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard', 'drawer', 'shelf')),
    ...[['soft_drink', 0.3, 1], ['cheese', 0.3, 1], ['apple', 0.3, [1, 2]], ['beer', 0.3, [1, 3]]].map(([i, c, q]) => E(i, c, q, 'fridge')),
    ...[['jumper', 0.3, 1], ['jeans', 0.3, 1], ['singlet', 0.3, 1], ['work_gloves', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'wardrobe', 'locker')),
  ],
  farm: [
    ...[['hammer', 0.4, 1], ['saw', 0.3, 1], ['screwdriver', 0.4, 1], ['pliers', 0.3, 1], ['wrench', 0.3, 1], ['nails', 0.5, [10, 50]], ['wire', 0.4, [1, 2]], ['duct_tape', 0.3, 1], ['glue', 0.2, 1], ['work_gloves', 0.3, 1], ['crowbar', 0.15, 1], ['axe', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'workbench')),
    ...[['shovel', 0.3, 1], ['axe', 0.08, 1], ['rope', 0.3, 1], ['tarp', 0.3, 1], ['wire', 0.4, [1, 2]], ['work_gloves', 0.3, 1], ['fuel_can', 0.3, 1], ['batteries', 0.2, 1], ['torch', 0.2, 1], ['boots', 0.2, 1], ['wide_brim_hat', 0.2, 1], ['machete', 0.05, 1]].map(([i, c, q]) => E(i, c, q, 'aisle')),
    ...[['fuel_can', 0.4, 1], ['rag', 0.3, [1, 2]], ['jerry_water', 0.12, 1], ['empty_can', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'drum')),
    ...[['tinned_beans', 0.3, [2, 3]], ['rice', 0.2, 1], ['flour', 0.2, 1], ['matches', 0.3, 1], ['lighter', 0.2, 1], ['seeds', 0.3, 1], ['fishing_line', 0.2, 1], ['can_opener', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'shelf')),
  ],
  silo: [
    ...[['keys', 0.4, 1], ['newspaper', 0.3, 1], ['lighter', 0.2, 1], ['instant_coffee', 0.3, 1], ['tea_bags', 0.3, 1], ['biscuits', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'drawer')),
    ...[['keys', 0.3, 1], ['work_gloves', 0.3, 1], ['torch', 0.2, 1], ['batteries', 0.2, 1], ['newspaper', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'locker')),
    ...[['rope', 0.3, 1], ['tarp', 0.3, 1], ['wire', 0.3, 1], ['batteries', 0.2, 1], ['matches', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'shelf')),
    ...[['seeds', 0.5, [1, 3]], ['flour', 0.4, [1, 2]], ['rice', 0.3, 1], ['tarp', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'crate')),
    ...[['fuel_can', 0.4, 1], ['rag', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'drum')),
  ],
  caravan: [
    ...[['jumper', 0.3, 1], ['singlet', 0.3, 1], ['jeans', 0.3, 1], ['work_shorts', 0.2, 1], ['thongs', 0.3, 1], ['wide_brim_hat', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'wardrobe')),
    ...[['tinned_beans', 0.4, [1, 3]], ['instant_noodles', 0.4, [1, 3]], ['biscuits', 0.3, 1], ['tea_bags', 0.4, 1], ['instant_coffee', 0.3, 1], ['matches', 0.3, 1], ['can_opener', 0.3, 1], ['kitchen_knife', 0.2, 1], ['keys', 0.5, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['soft_drink', 0.4, [1, 2]], ['beer', 0.4, [1, 3]], ['cheese', 0.3, 1], ['eggs', 0.3, 1], ['long_life_milk', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'fridge')),
    ...[['deck_of_cards', 0.2, 1], ['newspaper', 0.3, 1], ['fishing_line', 0.2, 1], ['fishing_hooks', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'shelf')),
    ...[['keys', 0.3, 1], ['newspaper', 0.3, 1], ['photo', 0.1, 1]].map(([i, c, q]) => E(i, c, q, 'locker')),
  ],
  clubrooms: [
    ...[['beer', 0.6, [2, 6]], ['soft_drink', 0.4, [1, 3]], ['jerky', 0.2, 1], ['biscuits', 0.4, 1], ['tea_bags', 0.3, 1], ['instant_coffee', 0.3, 1], ['jam', 0.15, 1], ['muesli_bar', 0.3, [1, 2]], ['tinned_soup', 0.2, 1], ['flour', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'cupboard')),
    ...[['beer', 0.5, [2, 6]], ['soft_drink', 0.5, [2, 4]], ['meat_pie', 0.3, [1, 2]], ['frozen_snags', 0.3, [1, 2]], ['water_bottle', 0.3, [1, 2]]].map(([i, c, q]) => E(i, c, q, 'fridge')),
    ...[['boots', 0.3, 1], ['singlet', 0.4, 1], ['work_shorts', 0.3, 1], ['jumper', 0.2, 1], ['thongs', 0.2, 1], ['water_bottle', 0.3, 1]].map(([i, c, q]) => E(i, c, q, 'locker')),
  ],
  tip: [
    ...[['empty_can', 0.5, [1, 3]], ['empty_bottle', 0.4, [1, 3]], ['rag', 0.5, [1, 2]], ['newspaper', 0.4, 1], ['plank', 0.2, 1], ['sheet_metal', 0.1, 1], ['wire', 0.2, 1], ['nails', 0.1, [5, 15]], ['steel_pipe', 0.08, 1], ['fence_picket', 0.15, 1], ['tarp', 0.08, 1], ['rope', 0.08, 1], ['shopping_bag', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'tip', 'bin')),
    ...[['hammer', 0.3, 1], ['screwdriver', 0.3, 1], ['nails', 0.4, [10, 30]], ['duct_tape', 0.2, 1], ['work_gloves', 0.2, 1], ['fuel_can', 0.2, 1], ['rag', 0.3, 1], ['wire', 0.2, 1]].map(([i, c, q]) => E(i, c, q, 'workbench', 'shelf', 'drum', 'crate')),
  ],
};
// The room types the templates use that have no table of their own.
const ROOM_TABLES = { study: 'lounge', supermarket: 'supermarket', storeroom: 'storeroom', staff: 'staff', pub: 'pub', servo: 'servo', pharmacy: 'pharmacy', clinic: 'clinic', police: 'police', school: 'school', hardware: 'hardware', farmstore: 'farmstore', house: 'house', farm: 'farm', silo: 'silo', caravan: 'caravan', clubrooms: 'clubrooms', tip: 'tip' };

const G = (o) => o;
const GUARANTEES = [
  // Between the chemist and the clinic: at least 2 antibiotics and 5 bandages.
  G({ room: 'dispensary', building: 'chemist', in: 'cabinet', items: [{ item: 'antibiotics', qty: 1 }, { item: 'bandage', qty: 3 }] }),
  G({ room: 'store', building: 'clinic', in: 'cabinet', items: [{ item: 'antibiotics', qty: 1 }, { item: 'bandage', qty: 2 }] }),
  // The hardware has a crowbar and an axe.
  G({ room: 'shop', building: 'hardware', in: 'aisle', items: [{ item: 'crowbar', qty: 1 }] }),
  G({ room: 'shop', building: 'hardware', in: 'workbench', items: [{ item: 'axe', qty: 1 }] }),
  // Two bags to carry things in, somewhere in town.
  G({ room: 'staff', building: 'foodmart', in: 'locker', pick: ['backpack', 'duffel_bag'], qty: 1 }),
  G({ room: 'backroom', building: 'police', in: 'locker', pick: ['duffel_bag', 'backpack'], qty: 1 }),
  // A can opener in at least half of the houses (60% of them, chosen from the seed).
  G({ room: 'kitchen', share: { id: '^house_\\d+$', fraction: 0.6 }, in: 'cupboard', items: [{ item: 'can_opener', qty: 1 }] }),
  G({ room: 'kitchen', share: { id: '^[a-z]+_house$', fraction: 0.6 }, in: 'cupboard', items: [{ item: 'can_opener', qty: 1 }] }),
  // ---- Milestone 6 (added last, so the numbers of the older guarantees do not change) ----
  // A Carpentry Book One in the hardware store and another in the school.
  G({ room: 'shop', building: 'hardware', in: 'aisle', items: [{ item: 'book_carpentry_1', qty: 1 }] }),
  G({ room: 'library', building: 'school', in: 'shelf', items: [{ item: 'book_carpentry_1', qty: 1 }] }),
  // The hardware store: 24 planks, 200 nails, 2 saws, 2 hammers, 4 sheets of metal, 2 tarps and 2 rolls of duct tape, spread over containers
  // that no other guarantee uses, so each one fits whatever else is in it.
  G({ room: 'store', building: 'hardware', in: 'timber_rack', items: [{ item: 'plank', qty: 12 }] }),
  G({ room: 'store', building: 'hardware', in: 'crate_stack', items: [{ item: 'plank', qty: 12 }] }),
  G({ room: 'shop', building: 'hardware', in: 'shop_counter', items: [{ item: 'sheet_metal', qty: 4 }] }),
  G({ room: 'shop', building: 'hardware', in: 'paint_stack', items: [{ item: 'tarp', qty: 2 }] }),
  G({ room: 'shop', building: 'hardware', in: 'workbench', items: [{ item: 'nails', qty: 100 }, { item: 'saw', qty: 1 }, { item: 'hammer', qty: 1 }, { item: 'duct_tape', qty: 1 }] }),
  G({ room: 'store', building: 'hardware', in: 'drum', items: [{ item: 'nails', qty: 100 }, { item: 'saw', qty: 1 }, { item: 'hammer', qty: 1 }, { item: 'duct_tape', qty: 1 }] }),
  // Every farm shed has 6 planks and 30 nails; the Pryor place's shed has a hammer, 6 planks and 40 nails.
  G({ room: 'shed', share: { id: '^(kerrigan|osei|delaney|vukovic|nguyen|amaro|whitlock)_shed$', fraction: 1 }, in: 'tool_shelf', items: [{ item: 'plank', qty: 6 }] }),
  G({ room: 'shed', share: { id: '^(kerrigan|osei|delaney|vukovic|nguyen|amaro|whitlock)_shed$', fraction: 1 }, in: 'workbench', items: [{ item: 'nails', qty: 30 }] }),
  G({ room: 'shed', building: 'shed', in: 'workbench', items: [{ item: 'hammer', qty: 1 }, { item: 'nails', qty: 40 }] }),
  G({ room: 'shed', building: 'shed', in: 'shelf', items: [{ item: 'plank', qty: 6 }] }),
  // Power and fuel: a generator (with an empty tank) in the hardware store; four full 5 L cans at the servo, two in each of two drums;
  // one full can in a drum in every farm shed.
  G({ room: 'shop', building: 'hardware', in: 'tool_shelf', items: [{ item: 'generator', qty: 1, uses: 0 }] }),
  G({ room: 'store', building: 'servo', in: 'drum', items: [{ item: 'fuel_can', qty: 2 }] }),
  G({ room: 'store', building: 'servo', in: 'crate_stack', items: [{ item: 'fuel_can', qty: 2 }] }),
  G({ room: 'shed', share: { id: '^(kerrigan|osei|delaney|vukovic|nguyen|amaro|whitlock)_shed$', fraction: 1 }, in: 'drum', items: [{ item: 'fuel_can', qty: 1 }] }),
];

const loot = JSON.parse(readFileSync(PATH, 'utf8'));
for (const [k, v] of Object.entries(TABLES)) loot.tables[k] = v;
// The generic skill book of Milestone 3 is now eight handbooks: the old chance is spread over them (Book One twice as likely as Book Two).
const BOOKS = ['carpentry', 'blunt', 'firstaid', 'electrical'];
for (const t of Object.values(loot.tables)) {
  for (let i = t.length - 1; i >= 0; i--) {
    const e = t[i];
    if (e.item !== 'skill_book') continue;
    const r = (x) => Math.round(x * 1000) / 1000;
    t.splice(i, 1, ...BOOKS.flatMap((b) => [{ ...e, item: `book_${b}_1`, chance: r(e.chance / 4 * 0.67) }, { ...e, item: `book_${b}_2`, chance: r(e.chance / 4 * 0.33) }]));
  }
}
Object.assign(loot.roomTables, ROOM_TABLES);
// Keep the earlier (Pryor house) guarantees, replace ours.
loot.guarantees = loot.guarantees.filter((g) => g.building === 'house').concat(GUARANTEES);
// One table entry or guarantee per line, so the file stays readable and diffs stay small.
const line = (o) => JSON.stringify(o).replace(/,"/g, ', "').replace(/":/g, '": ');
const block = (arr, pad) => '[\n' + arr.map((e) => pad + '  ' + line(e)).join(',\n') + '\n' + pad + ']';
const parts = Object.entries(loot).map(([k, v]) => {
  if (k === 'tables') return '  "tables": {\n' + Object.entries(v).map(([t, es]) => '    ' + JSON.stringify(t) + ': ' + block(es, '    ')).join(',\n') + '\n  }';
  if (k === 'guarantees') return '  "guarantees": ' + block(v, '  ');
  return '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v, null, 2).replace(/\n/g, '\n  ');
});
writeFileSync(PATH, '{\n' + parts.join(',\n') + '\n}\n');
console.log('loot: ' + Object.keys(TABLES).length + ' tables, ' + GUARANTEES.length + ' guarantees');
