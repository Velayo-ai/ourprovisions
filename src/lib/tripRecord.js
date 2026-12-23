// Trip records (SPEC_trip_records §3, migration 102): just before a Wrap up archives the cart, the phone asks the
// database to remember the trip — which cycle, whose session, when the tap was. The database works out the numbers
// (record_trip; T2). Best effort (T4): at most TRIP_RECORD_WAIT_MS, then the Wrap up carries on; any failure is one
// console.warn — no toast, no retry. A call that lands after the archive finds an empty cart and writes nothing.
export const TRIP_RECORD_WAIT_MS = 3000;

// recordTrip(db, { cycleId, sessionId, tapAt }) → the record's id, or null (nothing in the cart, a failure, a timeout).
// Never throws, never takes longer than the wait.
export async function recordTrip(db, { cycleId, sessionId = null, tapAt = null } = {}, { waitMs = TRIP_RECORD_WAIT_MS } = {}) {
  if (!db || !cycleId) return null;
  let timer = null;
  try {
    const call = Promise.resolve(db.rpc("record_trip", {
      p_cycle_id: cycleId,
      p_session_id: sessionId || null,
      p_wrapped_at: tapAt || new Date().toISOString(),
    }));
    const late = new Promise((resolve) => { timer = setTimeout(() => resolve({ timedOut: true }), waitMs); });
    const res = await Promise.race([call, late]);
    if (res?.timedOut) { console.warn("record_trip: no answer in time; the Wrap up goes on"); return null; }
    if (res?.error) { console.warn("record_trip:", res.error.message || res.error); return null; }
    return res?.data || null;
  } catch (err) {
    console.warn("record_trip:", err?.message || err);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
