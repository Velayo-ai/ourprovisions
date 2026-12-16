// A place lost while the app is open (Dan 2026-12-16, dev d88ab33: Test Dan deleted the event Test2 while DH had its
// Edit sheet open; DH's app fell back to Sacandaga_Dev and the open sheet re-targeted to it — Save would have renamed
// Sacandaga_Dev, Delete would have deleted it — and the notice read "No longer a member of Madbury_Dev").
// Pure, so it is tested here and App / the households context only wire it.

// The Edit place / Edit event sheet is bound to the id it opened for, never to the active household. It is lost —
// close it, discard the draft — when that id is gone from my places (deleted, or access lost), or the loaded place or
// the lens is no longer it. An empty places list says nothing (before the first read; the last place lost is caught by
// the switch to the new one).
export function editTargetLost(targetId, { myHouseholds, loadedId, activeId } = {}) {
  if (!targetId) return true;
  const list = myHouseholds || [];
  if (list.length > 0 && !list.some((h) => h.id === targetId)) return true;
  if (loadedId && loadedId !== targetId) return true;
  if (activeId && activeId !== targetId) return true;
  return false;
}

// Save and Delete check the target is the one opened (belt and braces): the sheet's target, the loaded place and the
// lens all the same id.
export function editTargetIsOpen(targetId, loadedId, activeId) {
  return !!targetId && targetId === loadedId && targetId === activeId;
}

// The notice for a place that left my places without my doing it. A deleted event: "<event> was deleted by <First>."
// ("<event> was deleted." when the deleter is unknown, or is me on another device). Anything else — removed from a
// place, access lost — keeps "No longer a member of <place>.".
export function lossNotice({ name, kind, deleted, deleterFirst } = {}) {
  const label = (name || "").trim();
  if (kind === "event" && deleted) {
    const who = (deleterFirst || "").trim();
    return { kind: "deleted", lead: label || "That event", tail: who ? ` was deleted by ${who}.` : " was deleted.", who: who || null };
  }
  return { kind: "removed", lead: "No longer a member of ", name: label || "that place", tail: "." };
}
