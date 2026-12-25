// A RENAMED PLACE REACHES EVERY OPEN PHONE (Dan 2026-12-24). The header reads the open place's own row, loaded on a
// switch; the Places list reads get_my_households, which the 30 s presence check repeats. So another member's rename
// showed in Places and not in the header. The open place now takes its name from the same read (openPlaceRenamed), and
// opening Places asks for that read at once.
//
// NEWEST WINS. A read that started before a rename can answer after it, with the old name. Each read takes a number
// when it starts; a rename made on this phone takes one when it lands. A read never replaces a name learned after the
// read began: only the name is held back, the rest of its answer (who is still a member) stands as it came.

export function createPlaceNames() {
  let clock = 0;
  const known = new Map();   // place id → { name, at }
  return {
    startRead: () => { clock += 1; return clock; },
    renamedHere: (id, name) => { clock += 1; known.set(id, { name, at: clock }); },
    settle: (readAt, households) => (households || []).map((h) => {
      const k = known.get(h.id);
      if (k && k.at > readAt) return k.name === h.name ? h : { ...h, name: k.name };
      known.set(h.id, { name: h.name, at: readAt });
      return h;
    }),
  };
}

// The app's one record: ActiveHouseholdContext's reads and useProvisions' renames share it.
export const placeNames = createPlaceNames();

// The open place under the name the households read gives it, or null when there's nothing to change. Only the name:
// never which place is open.
export function openPlaceRenamed(household, households) {
  const row = household && (households || []).find((h) => h.id === household.id);
  return row && row.name && row.name !== household.name ? { ...household, name: row.name } : null;
}
