/**
 * Loading a save made before upper floors existed (Milestone 6B). The world is rebuilt from the seed, and now holds the upstairs
 * doors, windows and furniture, numbered after everything on the ground floor and before anything built during play. A save from
 * 0.6.0 or earlier numbers its built doors and built furniture straight after the ground floor, so those numbers move up by the
 * number of upstairs ones; the upper floors themselves load untouched (nothing searched, no zombies, stairs clear). A save made
 * with upper floors says so (`floors: 2`) and needs none of this.
 */

/**
 * Bring an older snapshot's numbering in line with a world that has upper floors. Call before anything is restored.
 * @param {any} w the freshly built world (nothing built yet)
 * @param {any} st the snapshot (changed in place)
 * @returns {void}
 */
export function fitOldLayout(w, st) {
  if (st.floors) return;
  const d0 = w.doors.filter((d) => !d.z).length, du = w.doors.length - d0;
  const w0 = w.windows.filter((x) => !x.z).length, wu = w.windows.length - w0;
  const f0 = w.furniture.filter((f) => !f.z).length, fu = w.furniture.length - f0;
  st.floors = 2;
  if (!du && !wu && !fu) return;
  const door = (i) => (i >= d0 ? i + du : i);
  const furn = (i) => (i >= f0 ? i + fu : i);
  // Doors: the old list is the ground floor then the built ones; the upstairs ones go in between, left as the world made them.
  st.doors = [...st.doors.slice(0, d0), ...Array(du).fill(null), ...st.doors.slice(d0)];
  st.windows = [...st.windows.slice(0, w0), ...Array(wu).fill(null), ...st.windows.slice(w0)];
  for (const c of st.containers || []) if (c.id.startsWith('f:')) c.id = 'f:' + furn(Number(c.id.slice(2)));
  st.removed = (st.removed || []).map(furn);
  for (const z of st.zombies || []) {
    const r = z.bash && z.bash.ref;
    if (r && r.t === 'door') r.i = door(r.i);
  }
}
