// CHANGES BY OTHERS, IN PLACE (one add, 2026-11-28) — never a toast per change.
//   While the List is open: rows another member adds arrive with the glow and "Added by {name}"; rows someone else
//   removes fade to a struck-through ghost ("Removed" — removals don't record who: list_items has no deleted_by and
//   list_item_events logs checks only; naming the remover needs a migration); their check-offs show checked, with
//   their name in the In cart tray.
//   Opening the List after others changed it: ONE dismissible line at the top, "Since you were here: {name} added N ·
//   removed {item}" (a tap shows the details), from a per-household snapshot of the list this phone last showed.
// "Others" = not this person: added_by ≠ me (any of my phones is me). A removal is someone else's unless this phone
// made it (`mine`: the catalog ids this phone's own writes took off the list). A row that was in the cart (bought)
// and is gone was wrapped up, not removed.

export const ARRIVAL_LABEL_MS = 4000;   // "Added by {name}" beside an arriving row
export const GHOST_MS = 3000;           // the struck-through ghost of a removed row
export const SINCE_KEY = "op_one_add_list_seen";
export const SINCE_SETTLE_MS = 3000;    // arriving on the List: the first read after arrival counts toward the line

// rows: [{ catalogItemId, name, category, status, addedBy }]
export function listDiff(prev, next, { me = null, mine = new Set() } = {}) {
  const before = new Map((prev || []).map((r) => [r.catalogItemId, r]));
  const now = new Map((next || []).map((r) => [r.catalogItemId, r]));
  const added = [];
  const removed = [];
  for (const [id, r] of now) {
    if (before.has(id)) continue;
    if (r.addedBy && r.addedBy !== me && !mine.has(id)) added.push(r);
  }
  for (const [id, r] of before) {
    if (now.has(id) || mine.has(id) || r.status === "bought") continue;
    removed.push(r);
  }
  return { added, removed };
}

export const firstName = (full) => String(full || "").trim().split(/\s+/)[0] || "";

const joinItems = (names) => (names.length <= 2 ? names.join(" and ") : `${names[0]} + ${names.length - 1}`);

// "Since you were here: Paige added 3 · removed Milk" — added grouped by person (in the order they appear), removed
// with no name. nameOf(userId) → a first name ("" → "Someone").
export function sinceLine({ added = [], removed = [] } = {}, nameOf = () => "") {
  const parts = [];
  const byPerson = new Map();
  for (const r of added) byPerson.set(r.addedBy, (byPerson.get(r.addedBy) || 0) + 1);
  for (const [uid, n] of byPerson) parts.push(`${nameOf(uid) || "Someone"} added ${n}`);
  if (removed.length) parts.push(`removed ${joinItems(removed.map((r) => r.name))}`);
  return parts.length ? `Since you were here: ${parts.join(" · ")}` : null;
}
// The details under the line: one per person who added (their items by name), then what was removed.
export function sinceDetails({ added = [], removed = [] } = {}, nameOf = () => "") {
  const byPerson = new Map();
  for (const r of added) { const k = r.addedBy; if (!byPerson.has(k)) byPerson.set(k, []); byPerson.get(k).push(r.name); }
  const out = [...byPerson].map(([uid, names]) => `${nameOf(uid) || "Someone"} added ${names.join(", ")}`);
  if (removed.length) out.push(`Removed ${removed.map((r) => r.name).join(", ")}`);
  return out;
}

// The snapshot: { [householdId]: { at, rows: [{ catalogItemId, name, category, status, addedBy }], mine: [ids] } }.
export function sinceRead(storage, householdId) {
  try { const v = JSON.parse(storage?.getItem(SINCE_KEY) || "{}"); return (v && v[householdId]) || null; } catch { return null; }
}
export function sinceWrite(storage, householdId, snap) {
  try {
    const v = JSON.parse(storage?.getItem(SINCE_KEY) || "{}") || {};
    v[householdId] = snap;
    storage?.setItem(SINCE_KEY, JSON.stringify(v));
    return true;
  } catch { return false; }
}
export const slimRows = (rows) => (rows || []).map((r) => ({ catalogItemId: r.catalogItemId, name: r.name, category: r.category, status: r.status, addedBy: r.addedBy ?? null }));
