// WHAT A CHECK-OFF LANDED AS, until the list says so itself (2026-12-26, "the Butter flip"). A list read that began before the
// check landed still carries the old status, and it can be applied after the answer (it waits for the contributors read). An
// event's row was held only until its answer, so that older read showed it undone until the next one. Its status is
// kept here instead: over every read that began before the answer, and never over one that began after it, so somebody
// else's change shows with the first read that can know it. A refused check never comes here: it goes back at once.
// A map: list item id → { status, sure, after }. after = the number of the newest read begun when the answer came.
// sure = the server confirmed this change; false when it changed nothing (already so, or a newer change won).
export function noteLanded(map, id, status, sure, after) { map.set(id, { status, sure, after }); }

// Call with a read's number when it is applied, before its rows are shown.
export function retireLanded(map, readNo) { map.forEach((x, id) => { if (readNo > x.after) map.delete(id); }); }

// An event row's status on screen: a change still being sent or waiting, then what just landed, then what the read says.
export function eventStatus(row, pending, landed) {
  if (pending.has(row.id)) return pending.get(row.id);
  return landed.has(row.id) ? landed.get(row.id).status : row.status;
}

// What the server is known to have (true = bought, null = not known), for a tap made with no signal: a tap back to it is
// dropped as "nothing changed". The last read alone is not enough: checked with signal, then unchecked with none before the
// next read, it still said "to buy", and the uncheck was lost (home and event rows, 2026-12-26). readSays: that read's word.
export function syncedStatus(id, landed, readSays) {
  const x = landed.get(id);
  if (!x) return readSays;
  return x.sure ? x.status === "bought" : null;
}
