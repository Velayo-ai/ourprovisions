// THE SESSION FOR AN ACTION (SPEC_shop_lens_instore_capture D10/D11; SPEC_one_list R5, 2026-11-26).
//
// The one place a client opens or joins a shopping session. useProvisions' ensureSession is a thin
// wrapper that hands it the hook's refs. A check, an uncheck or the offline check flush may START a
// trip: a check-off is what a trip is. An add never may (R5): it passes adoptOnly and gets this
// person's open session or null, never a new one.
//
// Why a re-read rather than this phone's activeSession: the copy here can be stale. The trip may have
// been wrapped up on another phone, or passed the 8 h expiry, since the last read. reload() is
// loadSessions, which reads the household's open sessions, ends a stale own one and sets the current
// one (or null), so current() after it is the database's answer.
//
// starting: the hook's sessionStartingRef ({ current: Promise | null }). Only a call that may start
// holds it, so two quick taps can't open two sessions during the GPS wait. An adoptOnly call never
// holds it: it can't make a concurrent check wait on a read that will never start the trip. It does
// JOIN a start already in flight, so an add right after the first check-off lands in that trip.
// earlier: asked only when a check is about to start a trip, resolves lib's earlierTrip: { join } the trip of mine that was
// still going when the check was tapped (it was made offline, or its history was still being written, as someone wrapped
// up), or { startAt } when the new trip should start later than asked. start(startAt) then opens it.
export async function ensureTripSession({ starting, reload, current, start, adoptOnly = false, earlier = async () => ({}) }) {
  if (starting.current) return starting.current;
  if (adoptOnly) {
    await reload();
    return current() || null;
  }
  starting.current = (async () => {
    await reload();
    const cur = current();
    if (cur) return cur;
    const { join = null, startAt = null } = await earlier();
    return join || start(startAt);
  })();
  try {
    return await starting.current;
  } finally {
    starting.current = null;
  }
}

// A TRIP ENDS WITH ITS LIST (2026-12-25, Dan's phone: "added here" on a list nobody was shopping). A Wrap up closes the
// list for everyone, but it can end only the trip of the person who taps it (032: a session is its owner's to write). So
// anyone else who had checked something off stayed "on a trip" until they wrapped up themselves or 8 h passed, and what
// they added at home was tagged and logged as added in the store. Each person's app now reads its trip's own list
// (cycle_id) with the trip. Dan's rule: a trip is over when it is on the list that was wrapped up AND started before that
// Wrap up. One on another list, or started afterwards, stays open.
// "That Wrap up" is the TAP (the trip record's wrapped_at): made offline, it reaches the server later, and closed_at is
// when it arrived. closed_at is used only when there is no record (nothing was in the cart).
export const OPEN_TRIP_SELECT = "id, household_id, cycle_id, user_id, store_id, store_name_raw, started_at, ended_at, gps_lat, gps_lng, "
  + "cycle:provision_cycles!shopping_sessions_cycle_id_fkey(closed_at, record:trip_records!trip_records_cycle_id_fkey(wrapped_at))";
export function tripClosedAt(session) {
  const c = session?.cycle;
  if (!c?.closed_at) return null;
  const record = Array.isArray(c.record) ? c.record[0] : c.record;
  const at = record?.wrapped_at || c.closed_at;
  return Date.parse(session.started_at) <= Date.parse(at) ? at : null;
}

// The place's open trips, newest first, sorted into: mine, a partner's (its store is offered), and my own to end.
//   covered(s)  a Wrap up of mine still on its way ends that one itself (finishWrap), so it is left as it is
//   ends        [{ session, endedAt }]  endedAt null: now (the 8 h expiry)
//   moved       mine started after its list was wrapped up (or on a phone still holding that list): it goes on, on the
//               list that is open now, so the next Wrap up finds it
export function sortOpenTrips(rows, { me, isStale, covered = () => false }) {
  let mine = null, partner = null;
  const ends = [];
  for (const s of rows || []) {
    const closedAt = tripClosedAt(s);
    if (s.user_id !== me) { if (!partner && !closedAt && !isStale(s)) partner = s; continue; }
    if (closedAt && !covered(s)) ends.push({ session: s, endedAt: closedAt });
    else if (isStale(s)) ends.push({ session: s, endedAt: null });
    else if (!mine) mine = s;
  }
  return { mine, partner, ends, moved: !!mine && !!mine.cycle?.closed_at && !covered(mine) };
}

// Before a check starts a trip: was one of mine still going when it was tapped? It may have ended since (someone else
// wrapped up while this phone was offline). tapAt: the check's tap. startAt: when the trip would start (the first queued
// check of all, R3); if that one was on the ended trip, the new trip starts at this check instead.
const TRIP_MAX_MS = 8 * 60 * 60 * 1000;   // the expiry (D11): a longer one had expired
export async function earlierTrip(db, { householdId, me, tapAt, startAt = null }) {
  if (!tapAt) return { startAt };
  const from = startAt && Date.parse(startAt) < Date.parse(tapAt) ? startAt : tapAt;
  const { data, error } = await db.from("shopping_sessions").select("id, household_id, cycle_id, user_id, started_at, ended_at")
    .eq("household_id", householdId).eq("user_id", me).gte("ended_at", from).lte("started_at", tapAt)
    .gt("started_at", new Date(Date.parse(tapAt) - TRIP_MAX_MS).toISOString())
    .order("ended_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return { startAt };
  return Date.parse(tapAt) <= Date.parse(data.ended_at) ? { join: data, startAt } : { startAt: tapAt };
}
