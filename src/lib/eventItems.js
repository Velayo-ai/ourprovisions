// AN EVENT THIS PHONE JUST PUT SOMETHING ON (E22, Dan 2026-12-26). "Automatically" shows an event on its host's list only while
// the event's own list has something on it, and that comes from get_my_households, read every 30 s. So a first item added
// inside the event would wait up to 30 s to show at home. The phone that sees an item on the open event's list says so
// here, and the households list carries it at once.
//
// A read that began before the item, or in the seconds after it (the add may still be on its way), can't take it back. Any
// later read is the server's word: someone may have removed the item meanwhile. Only "has something" is held; an
// event whose list empties leaves at the next read.

export const ADD_LANDS_MS = 10000;

export function createEventItems(now = Date.now) {
  const seen = new Map();   // event id → when this phone saw something on its list
  return {
    startRead: () => now(),
    saw: (id, live) => { if (live) seen.set(id, now()); else seen.delete(id); },
    settle: (readAt, households) => (households || []).map((h) => {
      if (!seen.has(h.id)) return h;
      if (readAt < seen.get(h.id) + ADD_LANDS_MS) return h.hasItems ? h : { ...h, hasItems: true };
      seen.delete(h.id);
      return h;
    }),
  };
}

// The app's one record (ActiveHouseholdContext's reads and its noteEventItems).
export const eventItems = createEventItems();

// The households with this event marked, or the same list when nothing changes.
export function withEventItems(households, id) {
  return (households || []).some((h) => h.id === id && !h.hasItems)
    ? households.map((h) => (h.id === id ? { ...h, hasItems: true } : h)) : households;
}
