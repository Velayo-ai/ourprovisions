// CHANGES BY OTHERS, IN PLACE (one add, 2026-11-28; removals by person, 090 deleted_by, 2026-11-29) — never a toast
// per change.
//   While the List is open: rows another member adds arrive with the glow and "Added by {name}"; a row another member
//   takes off fades to a struck-through ghost, "{name} removed this" (list_items.deleted_by, stamped by 090's trigger
//   on every removal path); their check-offs show checked, with their name in the In cart tray.
//   Arriving on the List: adds by others since this phone last showed it arrive in place (glow, "Added by", "New");
//   other people's removals of rows it showed get ONE dismissible line, "{name} removed {item}" ("{name} removed 3 ·
//   see" for several).
// "Others" = not this person, by PERSON, not device: added_by ≠ me, deleted_by ≠ me — a member's own removal on any
// of their phones leaves no ghost and no line. A removal with deleted_by null (before 090, or no JWT user) shows
// nothing. `mine` (the catalog ids this phone's own writes took off) still answers at once, before the read. A row
// that was in the cart (bought) and is gone was wrapped up, not removed — and Wrap up isn't a removal at all (091,
// Dan 2026-11-29): the rows a Wrap up drops are stamped deleted_via 'wrap_up' and get_list_removals leaves them out,
// so they get no ghost and no line.

export const ARRIVAL_LABEL_MS = 4000;   // "Added by {name}" beside an arriving row
export const GHOST_MS = 3000;           // the struck-through ghost of a removed row
export const SINCE_KEY = "op_one_add_list_seen";
export const SINCE_SETTLE_MS = 3000;    // arriving on the List: the first read after arrival counts toward the line

// WHO PUT THIS ROW ON THE LIST NOW (2026-12-01, others.js's missing arrival marks, 3/3). list_items.added_by is set
// once, when the row is first created, and never moves: a removal soft-deletes the row and the next add of the same
// item REVIVES it, still naming whoever added it the first time. So another member's add of an item THIS person once
// put on the list arrived as "mine" — no glow, no "Added by" (dev: Harness A's Bananas, added_by = Harness A, revived
// by A2 on every run). The contributor ledger is the truth (a removal clears it; each add writes a row with its time):
// the newest contribution names the adder; added_by only when the ledger has nothing (an older row, a failed read).
// contribs: [{ user_id, added_at }] for one row.
export function currentAdder(contribs, addedBy = null) {
  let best = null;
  for (const c of contribs || []) {
    if (!c || !c.user_id) continue;
    if (!best || new Date(c.added_at) > new Date(best.added_at)) best = c;
  }
  return best ? best.user_id : (addedBy ?? null);
}

// THE EVENTS' ROWS on the host's list follow the same rule (Dan 2026-12-26: Bananas, removed and added back by another member, read
// "Added by someone"; with another item of theirs on that event the frozen added_by would have named the wrong person).
// ledger: { ids: Set of the row ids the last good read covered, rows: its contributions }. A row it didn't cover, or with
// no contribution, has no known adder: null, never the frozen added_by.
export function eventAdder(ledger, row) {
  if (!ledger || !ledger.ids.has(row.id)) return null;
  return currentAdder(ledger.rows.filter((c) => c.list_item_id === row.id));
}
// What tells a poll that an event's rows changed since the ledger was read.
export const eventRowsPrint = (householdId, rows) => `${householdId}|${(rows || []).map((r) => `${r.id}:${r.quantity}`).sort().join(",")}`;

// "Added by you", "Added by Paige", or null when it isn't known who: never "someone" (Dan 2026-12-26).
export function addedByLine(userId, me, name) {
  if (!userId) return null;
  if (userId === me) return "Added by you";
  const first = firstName(name);
  return first ? `Added by ${first}` : null;
}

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

// The removals worth saying to this member (get_list_removals rows, newest first): someone else's (deletedBy set and
// not me), of a row this phone had shown (`seen`), not back on the List now (`live`), not taken off by this phone
// (`mine`). One per item.
export function othersRemovals(removals, { me = null, seen = new Set(), live = new Set(), mine = new Set() } = {}) {
  const out = [];
  const ids = new Set();
  for (const r of removals || []) {
    const id = r.catalogItemId;
    if (!r.deletedBy || r.deletedBy === me || !seen.has(id) || live.has(id) || mine.has(id) || ids.has(id)) continue;
    ids.add(id);
    out.push(r);
  }
  return out;
}
// The arrival line: per remover, in the order of their latest removal — one item names it, several count them —
// "Paige removed Milk", "Paige removed 3", joined " · ". `see` when a count hides names; `details` lists them per
// person. nameOf(userId) → a first name ("" → "Someone"). null when there is nothing to say.
export function removedLine(rows, nameOf = () => "") {
  const by = new Map();
  for (const r of rows || []) { if (!by.has(r.deletedBy)) by.set(r.deletedBy, []); by.get(r.deletedBy).push(r.name); }
  if (!by.size) return null;
  const parts = [];
  const details = [];
  let see = false;
  for (const [uid, names] of by) {
    const who = nameOf(uid) || "Someone";
    parts.push(names.length === 1 ? `${who} removed ${names[0]}` : `${who} removed ${names.length}`);
    if (names.length > 1) see = true;
    details.push(`${who}: ${names.join(", ")}`);
  }
  return { line: parts.join(" · "), see, details };
}
// The live ghost: the remover, when it's someone else; null (no ghost) for my own removal on any device, a removal
// the read doesn't have, or one with no name (deletedBy null).
export function ghostRemover(removals, catalogItemId, me = null) {
  const r = (removals || []).find((x) => x.catalogItemId === catalogItemId);
  return r && r.deletedBy && r.deletedBy !== me ? r.deletedBy : null;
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
