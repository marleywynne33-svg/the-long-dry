/**
 * Regenerates the town's data: furniture recipes, wall types, building templates, and the map file.
 * Usage: node tools/gen/all.mjs
 */
await import('./recipes.mjs');
await import('./walls.mjs');
const { build } = await import('./buildings.mjs');
const ids = build();
const { layOutTown } = await import('./town.mjs');
layOutTown(ids);
await import('./loot.mjs');
