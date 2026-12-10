// The item details on the host's list (E23 / E25; Dan 2026-12-09, prompt c52f7c3): each list's line has + Add's
// quantity picker, and a line can go to 0. A 0 only MARKS that list's row for removal: nothing is deleted while the
// sheet is open, a 0 raised again is as if it never happened, and on close each 0 line's row is removed through its
// own list's path. Every other step saves at once (each list's own row, optimistic). Pure: the sheet holds `zero`.
//
// A line: { listItemId, qty, eventHouseholdId (null for the home row), eventName }. `zero`: { [listItemId]: true }.

// What a step on a line does. Returns { zero, send }: the next pending-zero set, and the delta to save now (0 = none).
export function stepLine(zero, line, delta) {
  const id = line.listItemId;
  const marked = !!zero[id];
  if (!delta) return { zero, send: 0 };
  if (marked) {
    if (delta < 0) return { zero, send: 0 };                  // already 0: nothing below it
    const next = { ...zero }; delete next[id];
    return { zero: next, send: delta - 1 };                   // back to the row's own number (1), then any more
  }
  if (delta < 0 && (line.qty || 0) + delta <= 0) return { zero: { ...zero, [id]: true }, send: 0 };   // to 0: marked, not sent
  return { zero, send: delta };
}

// The number a line's picker shows.
export const shownQty = (zero, line) => (zero[line.listItemId] ? 0 : (line.qty || 0));

// On close: the lines whose rows go (each 0 line). Remove: every line.
export const closePlan = (lines, zero) => lines.filter((l) => !!zero[l.listItemId]);
export const removeAllPlan = (lines) => lines.slice();

// The merged row's total while the sheet is open (a 0 line counts nothing).
export const shownTotal = (lines, zero) => lines.reduce((s, l) => s + shownQty(zero, l), 0);

// The Undo toast: "Apples removed" when the item leaves every list it was on; otherwise "Apples removed from
// Christmas Eve" (the lists named, "Madbury + Christmas Eve" style for more than one).
export function removedToast(name, removed, lines, homeName = "Home") {
  if (!removed.length) return null;
  if (removed.length >= lines.length) return `${name} removed`;
  const listName = (l) => (l.eventHouseholdId ? l.eventName : homeName) || "the list";
  return `${name} removed from ${removed.map(listName).join(" + ")}`;
}
