// REMOVALS VS. THE POLL (2026-12-01). A row taken off the list stays off until a list read SENT AFTER the
// removal settled says otherwise — the rule checks and quantities already follow (lib/checkWrites
// mergePolledById): a pending local change is never overwritten by an older snapshot.
// Found on a phone in a moving car (dev 034489b): two items removed, the last one came back for ~20 s and
// vanished again, and Wrap up appeared as it vanished. The swipe took the row off the screen only; every
// poll sent before the slow delete landed carried the row, and each put it straight back.
//
// holds: Map catalog_item_id → { hhId, busy, seq }. busy while the removal is in flight; seq = the shared
// write sequence when it was sent, then when it settled. A read remembers the sequence when it was sent
// (seqAtStart). Returns the rows to show; retires (deletes) each hold a read sent after it settled has
// answered, because from then on the server's word stands — even if someone put the item back.
export function applyRemovalHolds(rows, holds, householdId, seqAtStart, cidOf = (r) => r.catalog_item_id) {
  if (!holds || holds.size === 0) return rows;
  holds.forEach((h, cid) => { if (h.hhId === householdId && !h.busy && h.seq <= seqAtStart) holds.delete(cid); });
  if (holds.size === 0) return rows;
  const kept = rows.filter((r) => { const h = holds.get(cidOf(r)); return !(h && h.hhId === householdId); });
  return kept.length === rows.length ? rows : kept;
}
