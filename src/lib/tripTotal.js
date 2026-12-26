// THE TOTAL THE SHOPPER ENTERED, on this phone (SPEC_trip_total §1, §2, §5, P13, P14; migration 105). Pure functions over
// one saved entry per person and place, plus the send. The Wrap up's own queue (lib/checkQueue readWrap) is deleted when
// the Wrap up lands; this isn't, so a total outlives it: across a restart and a place switch, cleared at sign-out only.
//
//   { open, trips }
//   open    the total typed on All done (or the Wrap up sheet) BEFORE the trip ends: { cents, draft, at, cycleId, words }
//             draft    what's in the field but not kept yet (undefined: nothing); read as kept after a restart
//             cycleId  the open trip it was typed for: a total typed for a trip somebody else has since closed is not
//                      this trip's (openFor)
//   trips   the trips wrapped up on this phone, newest first: { at, place, cycleId, goalC, plannedC, combined, store,
//             paidC, words, landed, send, noRecord, cleared, over, home }
//             at        the Wrap up's tap, the trip's key;  place  whose record holds the total: the home, or the event
//                       when only it had something in the cart (§5);  cycleId  that place's trip, named by the replay
//             words     lib/tripScore tripWords, frozen when the total was kept, so nothing on screen changes later
//             send      a total (or its clearing) the server hasn't got yet;  noRecord  it answered that there is none
//             cleared   the question swiped away on Home;  over  this person has started their next trip
//             home      answered on Home (line 1 shows there)
import { TOTAL_PREFIX, totalKey, defaultStorage } from "./checkQueue";
import { centsOf } from "./tripScore";

export const EMPTY_TOTALS = Object.freeze({ open: null, trips: Object.freeze([]) });
const KEEP_TRIPS = 3;
const isCents = (c) => Number.isInteger(c) && c > 0;
const orNull = (c) => (isCents(c) ? c : null);
const str = (s) => (typeof s === "string" && s ? s : null);
const time = (s) => typeof s === "string" && !Number.isNaN(Date.parse(s));
const cleanWords = (w) => (w && typeof w === "object" && typeof w.line1 === "string" && typeof w.amount === "string" ? w : null);

export function cleanTotals(raw) {
  if (!raw || typeof raw !== "object") return EMPTY_TOTALS;
  const o = raw.open;
  const open = o && time(o.at) && (isCents(o.cents) || o.draft !== undefined)
    ? { cents: orNull(o.cents), at: o.at, cycleId: str(o.cycleId), words: cleanWords(o.words), ...(o.draft !== undefined ? { draft: orNull(o.draft) } : {}) } : null;
  const trips = (Array.isArray(raw.trips) ? raw.trips : []).filter((t) => t && time(t.at) && str(t.place)).map((t) => ({
    at: t.at, place: t.place, cycleId: str(t.cycleId), goalC: orNull(t.goalC), plannedC: orNull(t.plannedC), combined: t.combined === true, store: str(t.store),
    paidC: orNull(t.paidC), words: cleanWords(t.words), landed: t.landed === true, send: t.send === true, noRecord: t.noRecord === true,
    cleared: t.cleared === true, over: t.over === true, home: t.home === true,
  }));
  return open || trips.length ? { open, trips } : EMPTY_TOTALS;
}
export function readTotals(clerkId, place, store = defaultStorage()) {
  if (!store || !clerkId || !place) return EMPTY_TOTALS;
  try { return cleanTotals(JSON.parse(store.getItem(totalKey(clerkId, place)) || "null")); } catch (e) { return EMPTY_TOTALS; }
}
export function writeTotals(clerkId, place, totals, store = defaultStorage()) {
  if (!store || !clerkId || !place) return false;
  try {
    if (!totals.open && !totals.trips.length) store.removeItem(totalKey(clerkId, place));
    else store.setItem(totalKey(clerkId, place), JSON.stringify(totals));
    return true;
  } catch (e) { return false; /* storage unavailable: it lives in memory for this session */ }
}
// Every place this person has an entry for on this phone.
export function totalPlaces(clerkId, store = defaultStorage()) {
  const out = [], pre = `${TOTAL_PREFIX}${clerkId}:`;
  if (!store || !clerkId) return out;
  try { for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k && k.startsWith(pre)) out.push(k.slice(pre.length)); } } catch (e) { /* storage unavailable */ }
  return out;
}

// ── before the Wrap up ──
// Whether the typed total belongs to the trip that is open now. cycle: { id, started_at }, or null when it isn't known
// (offline from a cached list, or still loading): it stays.
export function openFor(totals, cycle = null) {
  const o = totals.open;
  if (!o || !cycle?.id) return o;
  if (o.cycleId) return o.cycleId === cycle.id ? o : null;
  return cycle.started_at && Date.parse(cycle.started_at) > Date.parse(o.at) ? null : o;
}
// Kept: { cents (null clears it), words }.
export function keepOpen(totals, { cents, words = null, cycleId = null, at }) {
  return { ...totals, open: isCents(cents) ? { cents, at, cycleId, words } : null };
}
export function draftOpen(totals, { cents, cycleId = null, at }) {
  const o = totals.open || { cents: null, at, cycleId, words: null };
  return { ...totals, open: { ...o, draft: orNull(cents) } };
}

// ── the Wrap up ──
// trip: { place, goalC, plannedC, combined, store, words? }. The typed total goes with it.
export function wrapTotals(totals, trip, { at, cycle = null }) {
  const o = openFor(totals, cycle);
  const done = { at, place: trip.place, cycleId: null, goalC: orNull(trip.goalC), plannedC: orNull(trip.plannedC), combined: !!trip.combined, store: str(trip.store),
    paidC: o ? o.cents : null, words: o && o.cents ? trip.words || o.words : null, landed: false, send: !!(o && o.cents), noRecord: false, cleared: false, over: false, home: false };
  const older = totals.trips.filter((t) => t.at !== at);
  return { open: null, trips: [done, ...older.filter((t, i) => i < KEEP_TRIPS - 1 || t.send)] };
}
// The Wrap up was refused: the trip goes on, with its total still in the field.
export function unwrapTotals(totals, at) {
  const t = totals.trips.find((x) => x.at === at);
  if (!t) return totals;
  return { open: totals.open || (t.paidC ? { cents: t.paidC, at, cycleId: null, words: t.words } : null), trips: totals.trips.filter((x) => x !== t) };
}
// It landed: cycleIds is { place id → the trip it closed } (the replay's progress). No trip there: nothing to send.
//   A total already typed for the NEXT trip (its Wrap up was still waiting then) moves to the trip that just opened.
export function landTotals(totals, at, cycleIds = {}, nextCycle = null) {
  const o = totals.open;
  const moved = nextCycle && o && Date.parse(o.at) > Date.parse(at) ? { ...totals, open: { ...o, cycleId: nextCycle } } : totals;
  return patch(moved, at, (t) => { const cycleId = cycleIds[t.place] || t.cycleId; return { cycleId, landed: true, ...(cycleId ? {} : { send: false, noRecord: true }) }; });
}

// ── after it ──
const patch = (totals, at, f) => (totals.trips.some((t) => t.at === at) ? { ...totals, trips: totals.trips.map((t) => (t.at === at ? { ...t, ...f(t) } : t)) } : totals);
// A trip this phone knows only from its record (another phone, or the entry was cleared): it takes a place in the entry.
export function adoptTrip(totals, trip) {
  if (totals.trips.some((t) => t.at === trip.at)) return totals;
  const [t] = cleanTotals({ trips: [{ ...trip, landed: true }] }).trips;
  return t ? { ...totals, trips: [t, ...totals.trips].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).filter((x, i) => i < KEEP_TRIPS || x.send) } : totals;
}
export function enterTotal(totals, at, { cents, words = null, home = false }) {
  return patch(totals, at, (t) => ({ paidC: orNull(cents), words: isCents(cents) ? words : null, home: home || (t.home && isCents(cents)), cleared: t.cleared || !isCents(cents),
    send: orNull(cents) !== t.paidC || t.send }));
}
export const clearQuestion = (totals, at) => patch(totals, at, () => ({ cleared: true }));
// This person checked off the first item of their next trip.
export function nextTrip(totals) {
  return totals.trips[0] && !totals.trips[0].over ? patch(totals, totals.trips[0].at, () => ({ over: true })) : totals;
}

// ── the send ──
export const unsent = (totals) => totals.trips.filter((t) => t.landed && t.send && t.cycleId);
// One set_trip_paid. → "kept" | "none" (no record for that trip) | "refused" | "retry".
//   A false is final here: the Wrap up has landed, so the record can only be missing for good (P14). 42501: a partner
//   wrapped it up, or this person left; 22023: a figure the database won't take. Anything else isn't an answer.
export async function sendTotal(db, { cycleId, paidC }, timeoutMs = 0) {
  const ctl = timeoutMs && typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  try {
    let call = db.rpc("set_trip_paid", { p_cycle_id: cycleId, p_paid: isCents(paidC) ? paidC / 100 : null });
    if (ctl && call.abortSignal) call = call.abortSignal(ctl.signal);
    const { data, error } = await call;
    if (!error) return data === true ? "kept" : data === false ? "none" : "retry";
    return error.code === "42501" || error.code === "22023" ? "refused" : "retry";
  } catch (e) { return "retry"; }
  finally { if (timer) clearTimeout(timer); }
}
// What the entry says after an answer. sent: the amount that went (a newer one typed meanwhile still has to go).
export function settleTotal(totals, at, sent, outcome) {
  if (outcome === "retry") return totals;
  return patch(totals, at, (t) => ({ ...(t.paidC === sent ? { send: false } : {}), ...(outcome === "kept" ? {} : { send: false, noRecord: true }) }));
}

// ── which trip Home and the List speak about ──
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
// Whole calendar days since, on this phone: 0 today, 1 yesterday.
export function daysSince(at, now = new Date()) {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? Infinity : Math.round((dayStart(now) - dayStart(d)) / 86400000);
}
export const TRIP_ROWS_SELECT =
  "id, household_id, cycle_id, session_id, wrapped_by, wrapped_at, store_name, cart_items, priced_items, cart_total, goal, paid_total, provision_cycles!inner(closed_at), shopping_sessions(reality_answer)";
export function tripRowFromRead(r) {
  const s = Array.isArray(r.shopping_sessions) ? r.shopping_sessions[0] : r.shopping_sessions;
  return { id: r.id, householdId: r.household_id, cycleId: r.cycle_id, sessionId: r.session_id || null, wrappedBy: r.wrapped_by || null, wrappedAt: r.wrapped_at,
    store: (r.store_name || "").trim() || null, goalC: orNull(centsOf(r.goal)), paidC: orNull(centsOf(r.paid_total)),
    plannedC: r.priced_items === r.cart_items ? orNull(centsOf(r.cart_total)) : null, testing: s?.reality_answer === "testing" };
}
// This person's newest trip at the place: this phone's entry, or their own record when it is newer than anything here
// (wrapped up on another phone). groups: lib/tripScore groupTrips of the read, or null when it hasn't been read.
// A phone's trip the read shows no record for is marked noRecord: it is never asked about.
export function lastOwnTrip({ totals, groups = null, me = null, place, readAt = 0 }) {
  const mine = totals.trips[0] || null;
  const g = (groups || []).find((x) => me && x.some((r) => r.wrappedBy === me));
  const rec = g ? g.find((r) => r.householdId === place) || g[0] : null;
  if (mine) {
    const seen = !mine.landed || !groups || !(readAt > Date.parse(mine.at)) || groups.some((x) => x.some((r) => r.cycleId === mine.cycleId));
    const newer = rec && rec.cycleId !== mine.cycleId && Date.parse(rec.wrappedAt) > Date.parse(mine.at);
    if (!newer) return seen ? mine : { ...mine, noRecord: true };
  }
  if (!rec) return null;
  return { at: rec.wrappedAt, place: rec.householdId, cycleId: rec.cycleId, goalC: rec.goalC, plannedC: rec.plannedC, combined: g.length > 1, store: rec.store,
    paidC: rec.paidC, words: null, landed: true, send: false, noRecord: false, cleared: false, over: false, home: false, testing: g.some((r) => r.testing), recordOnly: true };
}
// Home asks (P1b): no total yet, until the end of the following day, never again once cleared or once the next trip starts.
export function asksOnHome(trip, now = new Date()) {
  return !!trip && !trip.paidC && !trip.noRecord && !trip.cleared && !trip.over && !trip.testing && daysSince(trip.at, now) <= 1;
}
// The words stay until the end of the day, or the shopper's next trip.
export function speaksToday(trip, now = new Date()) {
  return !!trip && !!trip.paidC && !trip.over && daysSince(trip.at, now) <= 0;
}
