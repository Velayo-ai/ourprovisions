// ONE VISIT TO THE ADD SHEET, for the event pills (E24, Dan 2026-12-26). The pills are filters only: an add always goes to the
// home's list. So when something was added with an event's pill picked, the List goes to All as the sheet closes, and the
// new item is on screen; with nothing added, the pill stays. The sheet's own count (the rows added this visit) misses two
// real adds: one whose answer isn't back when Done is tapped, and an item in the cart that was added again.
export const newVisit = () => ({ out: 0, again: new Set(), moved: false });

// Runs an add that is really being sent (the no-signal check has passed), counted while its answer is out.
export async function countAdd(visit, run) {
  visit.out += 1;
  try { return await run(); } finally { visit.out -= 1; }
}

// At close: { ids: what to highlight, added: whether anything was added }.
export function visitResult(visit, freshIds, statusOf) {
  const again = [...visit.again].filter((id) => statusOf(id) === "on");
  const ids = [...new Set([...(freshIds || []), ...again])];
  return { ids, added: ids.length > 0 || visit.out > 0 };
}
