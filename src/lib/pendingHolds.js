// OPTIMISTIC VALUES VS. THE POLL (2026-12-02, the meal confirmation fix). A1's rule, for what a tap ADDS: a value
// the app shows before its write has landed — the meal just made, its ✓ / "This week" placement, its "On the list"
// provenance — is never overwritten by a snapshot (the 2 s poll, a loadMeals) OLDER than it. lib/removeHolds is the
// same rule for what a tap takes away.
//
// A hold store: { seq, map: Map key → { value, settledAt } }. seq counts every hold, settle and release.
//   holdValue   the value is shown now; its write is in flight (settledAt null).
//   settleHold  the write landed: settledAt = the sequence at that moment.
//   releaseHold the write failed: the hold goes, and the caller puts back what was there.
//   readMark    a read records the sequence when it is SENT.
// When a read answers, every hold settled at or before its mark is retired (the server's word stands from then on,
// whatever it says); every other hold's value wins over what the read returned — the read may have been answered
// before the write landed, so it is older than the value on screen.
// freshRead(h, mark): call when a read answers, BEFORE applying it. false = drop the whole answer: a read sent
// later has already been applied (and may have retired a hold), so this one is older than what's on screen — the
// race the meal-confirm walk caught on its first run: the fresh read after the write landed retired the ✓'s hold,
// then a poll sent BEFORE the write answered late and took the ✓ away. Marks only move when holds do, so with no
// holds every read is fresh, exactly as before.
export const makeHolds = () => ({ seq: 0, map: new Map(), applied: -1 });
export function freshRead(h, mark) { if (mark < h.applied) return false; h.applied = mark; return true; }
export function holdValue(h, key, value) { h.seq += 1; h.map.set(key, { value, settledAt: null }); }
export function settleHold(h, key) { const x = h.map.get(key); if (!x) return; h.seq += 1; x.settledAt = h.seq; }
export function releaseHold(h, key) { h.seq += 1; h.map.delete(key); }
export const readMark = (h) => h.seq;
export const isHeld = (h, key) => h.map.has(key);

function retire(h, seqAtStart) {
  h.map.forEach((x, k) => { if (x.settledAt != null && x.settledAt <= seqAtStart) h.map.delete(k); });
}

// An object keyed like the holds (placements: meal id → placement).
export function applyHoldsToMap(snapshot, h, seqAtStart) {
  retire(h, seqAtStart);
  if (h.map.size === 0) return snapshot;
  const out = { ...snapshot };
  h.map.forEach((x, k) => { out[k] = x.value; });
  return out;
}

// A list of rows with ids (meals): a held row replaces the read's copy, or is added at the front when the read
// doesn't have it yet (newest first, the meals read's own order).
export function applyHoldsToList(list, h, seqAtStart, idOf = (r) => r.id) {
  retire(h, seqAtStart);
  if (h.map.size === 0) return list;
  const rows = list || [];
  const seen = new Set();
  const out = rows.map((r) => { const x = h.map.get(idOf(r)); if (!x) return r; seen.add(idOf(r)); return x.value; });
  const front = [];
  h.map.forEach((x, k) => { if (!seen.has(k)) front.unshift(x.value); });
  return front.length ? [...front, ...out] : out;
}

// The provenance map (catalog item id → [{ mealId, … }]), held per MEAL: the value is that meal's own entries,
// { [catalogItemId]: entry }. A held meal's entries replace whatever the read had for it.
export function applyHoldsToProvenance(snapshot, h, seqAtStart) {
  retire(h, seqAtStart);
  if (h.map.size === 0) return snapshot;
  const out = {};
  Object.entries(snapshot || {}).forEach(([cid, list]) => {
    const kept = list.filter((e) => !h.map.has(e.mealId));
    if (kept.length) out[cid] = kept;
  });
  h.map.forEach((x) => {
    Object.entries(x.value || {}).forEach(([cid, entry]) => { out[cid] = [...(out[cid] || []), entry]; });
  });
  return out;
}
