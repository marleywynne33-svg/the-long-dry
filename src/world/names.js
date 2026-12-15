/**
 * What a building is called on the map and in the save slots (data/mapscreen.json): its kind (shop, house,
 * farm, other) and the name shown once you know it. Houses and sheds have no name.
 */

/** The colour for a building: its kind, from the template lists in data/mapscreen.json. */
export function buildingKind(ms, b) {
  for (const [kind, k] of Object.entries(ms.kinds)) if (k.templates.includes(b.template)) return kind;
  return 'other';
}

/** The name the map shows for a building once you know it, or null for none (houses and sheds have none). */
export function buildingLabel(ms, b) {
  const L = ms.labels;
  if (L.special[b.id]) return L.special[b.id];
  if (L.hide.includes(b.template)) return null;
  if (L.farmHouses.includes(b.template)) return b.id.endsWith('_house') ? b.id.replace(/_house$/, '').replace(/^./, (c) => c.toUpperCase()) + ' farm' : null;
  return b.name || null;
}
