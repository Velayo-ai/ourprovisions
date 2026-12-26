// FAMILY NEWS on calm Home (SPEC_trip_records §4; SPEC_home_calm Amendment 2 B). One quiet line between the date and
// "Shopping list": "Dan went shopping at Market Basket." Pure: no React, no network.
//
// Source: trip_records (migration 102) — the newest row wrapped today on this phone, for the open place (an event: only
// its own rows; a home: its own and the live events it hosts), whose cycle has closed (T6). Skipped: the viewer's own,
// rows with no wrapped_by (an account deleted), a session answered "testing", a wrapper with no name to show, and a trip
// this phone has cleared. Rows sharing a session_id are one trip (a home and its event lists closed in one wrap-up).
// The read selects id, household_id, session_id, wrapped_by, wrapped_at, store_name, with the cycle's closed_at and the
// session's reality_answer embedded for the two rules above; and goal and paid_total, for ONE yes or no (SPEC_trip_total §3,
// Dan 2026-12-25): whether the trip came in at or under its goal. newsRowFromRead turns them into that and drops them: no
// figure is kept, passed on or shown, and the line itself never speaks of money.
import { atOrUnderGoal, centsOf, groupTrips } from "./tripScore";

// The columns the read asks for (App.js).
export const FAMILY_NEWS_SELECT =
  "id, household_id, session_id, wrapped_by, wrapped_at, store_name, goal, paid_total, provision_cycles!inner(closed_at), shopping_sessions(reality_answer)";
export const FAMILY_NEWS_POLL_MS = 20000;   // the slow poll's pace (useProvisions' catalog poll), only while Home shows
export const FAMILY_NEWS_CLEARED_KEY = "op_news_cleared";
const CLEARED_KEEP = 100;

// Local midnight, today on this phone, as an ISO string (the read's lower bound; "at the end of the day" it goes).
export function startOfToday(now = new Date()) {
  const d = new Date(now.getTime());
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
const sameLocalDay = (iso, now) => {
  const d = new Date(iso);
  return !Number.isNaN(d.getTime()) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
};

// A row as the read returns it → the fields the pick needs.
export function newsRowFromRead(r) {
  const cyc = Array.isArray(r.provision_cycles) ? r.provision_cycles[0] : r.provision_cycles;
  const ses = Array.isArray(r.shopping_sessions) ? r.shopping_sessions[0] : r.shopping_sessions;
  return {
    id: r.id, householdId: r.household_id, sessionId: r.session_id || null, wrappedBy: r.wrapped_by || null,
    wrappedAt: r.wrapped_at, store: (r.store_name || "").trim() || null,
    closed: !!(cyc && cyc.closed_at), testing: !!(ses && ses.reality_answer === "testing"),
    underGoal: atOrUnderGoal({ paidC: centsOf(r.paid_total), goalC: centsOf(r.goal) }),
  };
}

// Home's "Shopped today, under budget.": the place's newest trip of today came in at or under its goal. Not a combined trip
// (a home and an event on one receipt), and not a trip of an event's alone.
export function newestTripUnderGoal(rows, place, now = new Date()) {
  const [g] = groupTrips((rows || []).filter((r) => r && r.closed && !r.testing && sameLocalDay(r.wrappedAt, now)));
  return !!g && g.length === 1 && g[0].householdId === place && g[0].underGoal === true;
}

// The words: "{First} went shopping at {store}." / "{First} went shopping."
export function familyNewsLine(first, store) {
  if (!first) return null;
  return store ? `${first} went shopping at ${store}.` : `${first} went shopping.`;
}

// The one line to show, or null. It is the NEWEST trip that passes the skips: once this phone has cleared it, nothing
// shows until a newer trip arrives (an older one of today never comes back in its place).
//   rows     newsRowFromRead rows;  me  this person's users.id;  firstOf(userId) → first name or ""
//   cleared  Set of record ids this phone has cleared;  places  the household ids this Home reads (rows of others drop)
// → { id, ids, text } — ids: every record of that trip (one session), cleared together.
export function pickFamilyNews({ rows = [], me = null, firstOf = () => "", cleared = new Set(), places = null, now = new Date() } = {}) {
  const inPlace = places ? new Set(places) : null;
  const ok = (rows || []).filter((r) => r && r.closed && !r.testing && r.wrappedBy && r.wrappedBy !== me
    && (!inPlace || inPlace.has(r.householdId)) && sameLocalDay(r.wrappedAt, now));
  const tripOf = (r) => (r.sessionId ? ok.filter((x) => x.sessionId === r.sessionId) : [r]);
  const sorted = [...ok].sort((a, b) => (Date.parse(b.wrappedAt) || 0) - (Date.parse(a.wrappedAt) || 0));
  for (const r of sorted) {
    const trip = tripOf(r);
    if (trip.some((x) => cleared.has(x.id))) return null;
    const text = familyNewsLine(firstOf(r.wrappedBy), r.store || trip.map((x) => x.store).find(Boolean) || null);
    if (!text) continue;
    return { id: r.id, ids: trip.map((x) => x.id), text };
  }
  return null;
}

// This phone's cleared records (localStorage), newest kept.
export function readCleared(storage) {
  try {
    const v = JSON.parse((storage && storage.getItem(FAMILY_NEWS_CLEARED_KEY)) || "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  } catch (e) { return new Set(); }
}
export function writeCleared(storage, cleared, ids) {
  const all = [...cleared].filter((x) => !ids.includes(x)).concat(ids).slice(-CLEARED_KEEP);
  try { if (storage) storage.setItem(FAMILY_NEWS_CLEARED_KEY, JSON.stringify(all)); } catch (e) { /* private mode: this visit only */ }
  return new Set(all);
}
