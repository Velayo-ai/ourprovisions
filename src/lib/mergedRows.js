// E23 (SPEC_events rev 10, Dan 2026-12-09): in the host's All, the same item on the home list and on a live event's
// list is ONE row. A view, never a merge: the data stays two rows, each on its own household_id; a check, an uncheck
// and each stepper write to each list's own row.
//
// THE MATCHING RULE, exact only: two rows merge when they share a catalog item, or when their names are equal after
// lower-casing and trimming / collapsing spaces. The name rule exists because an event's copy of a host custom item
// is a separate catalog row with the same name. "Apple" and "Apples" never merge (near-duplicates are a separate
// idea, a warning on add, never a merge).
//
// Pure: no React, no Supabase. App.js feeds it the List's rows in All and draws one row per group.

/** The name as the rule compares it: lower case, no surrounding spaces, runs of spaces as one. */
export const mergeName = (name) => String(name == null ? "" : name).trim().replace(/\s+/g, " ").toLowerCase();

/** The merged row's id: stable for the same parts, never a real list_items id ("m:" + the part ids, sorted). */
export const mergedRowId = (ids) => "m:" + [...ids].sort().join("+");

/**
 * mergeGroups(rows) → the groups that merge, each { id, parts }.
 *   rows: [{ list, id, catalogItemId, name }] — list is "home" or the event's household id; id the list_items id.
 *   A group spans at least two lists and holds at most one row per list (a second same-named row on one list is
 *   left as its own row: each list's stepper must name exactly one row). Parts keep the input order, so the home's
 *   row (passed first) leads. Rows in no group are simply not mentioned.
 */
export function mergeGroups(rows) {
  const list = (rows || []).filter((r) => r && r.id != null);
  const parent = list.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb); };
  const byCatalog = new Map(), byName = new Map();
  list.forEach((r, i) => {
    if (r.catalogItemId != null) {
      if (byCatalog.has(r.catalogItemId)) join(byCatalog.get(r.catalogItemId), i); else byCatalog.set(r.catalogItemId, i);
    }
    const n = mergeName(r.name);
    if (n) { if (byName.has(n)) join(byName.get(n), i); else byName.set(n, i); }
  });
  const sets = new Map();
  list.forEach((r, i) => {
    const root = find(i);
    if (!sets.has(root)) sets.set(root, []);
    sets.get(root).push(r);
  });
  const out = [];
  for (const members of sets.values()) {
    const seen = new Set(), parts = [];
    for (const r of members) { if (!seen.has(r.list)) { seen.add(r.list); parts.push(r); } }
    if (parts.length >= 2) out.push({ id: mergedRowId(parts.map((p) => p.id)), parts });
  }
  return out;
}

/** The merged row's second line (E25): the lists it is on, home first — "Madbury + Christmas Eve". */
export const listsLine = (names) => (names || []).filter(Boolean).join(" + ");

/** The merged row is checked only when every part is (never half-checked); a tap moves every part to `want`. */
export const mergedChecked = (parts, isChecked) => (parts || []).length > 0 && parts.every((p) => !!isChecked(p.id));
