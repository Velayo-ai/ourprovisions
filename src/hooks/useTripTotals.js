import { useCallback, useMemo, useRef, useState } from "react";
import { readTotals, writeTotals, totalPlaces, openFor, keepOpen, draftOpen, wrapTotals, unwrapTotals, landTotals, adoptTrip, enterTotal, clearQuestion, nextTrip,
  unsent, sendTotal, settleTotal, EMPTY_TOTALS, TRIP_ROWS_SELECT, tripRowFromRead } from "../lib/tripTotal";
import { EARLIER_DAYS } from "../lib/tripScore";

// The trip totals of this person on this phone (SPEC_trip_total; the rules are lib/tripTotal's, the words lib/tripScore's).
// Storage is the one copy: every change reads it, changes it and writes it back, so a place that isn't open and one that
// is go the same way. A phone that can't store keeps them in memory for the session.
//
// The send never sits inside the check flush: useProvisions calls flush() after it and doesn't wait, so a total that hangs
// can't hold up a check, a Wrap up or a place switch.
const SEND_TIMEOUT_MS = 10000;
const RETRY_MS = [2000, 4000, 8000, 15000, 30000, 60000];

export function useTripTotals({ clerkId, placeId, dbRef, meRef }) {
  const clerkRef = useRef(clerkId);
  clerkRef.current = clerkId;
  const memRef = useRef(new Map());
  const [version, setVersion] = useState(0);
  const read = useCallback((place) => memRef.current.get(`${clerkRef.current}:${place}`) || readTotals(clerkRef.current, place), []);
  const change = useCallback((place, f) => {
    const clerk = clerkRef.current;
    if (!clerk || !place) return EMPTY_TOTALS;
    const before = read(place), after = f(before);
    if (after === before) return before;
    if (writeTotals(clerk, place, after)) memRef.current.delete(`${clerk}:${place}`);
    else memRef.current.set(`${clerk}:${place}`, after);
    setVersion((v) => v + 1);
    return after;
  }, [read]);
  // version: a change to any place reads this one again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const totals = useMemo(() => (clerkId && placeId ? read(placeId) : EMPTY_TOTALS), [clerkId, placeId, version, read]);

  // ── the send ──
  const sendingRef = useRef(false);
  const retryRef = useRef({ n: 0, at: 0 });
  // wrapAt(place): the Wrap up still waiting there. A trip whose Wrap up is gone without having named it is finished with.
  const flush = useCallback(async ({ now = false, wrapAt = () => null } = {}) => {
    const clerk = clerkRef.current, db = dbRef.current;
    if (!clerk || !db || !meRef.current || sendingRef.current) return;
    const places = [...new Set([...totalPlaces(clerk), ...[...memRef.current.keys()].filter((k) => k.startsWith(`${clerk}:`)).map((k) => k.slice(clerk.length + 1))])];
    for (const place of places) read(place).trips.filter((t) => !t.landed && !wrapAt(place)).forEach((t) => change(place, (x) => landTotals(x, t.at)));
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (!now && Date.now() < retryRef.current.at) return;
    sendingRef.current = true;
    try {
      for (const place of places) {
        for (const t of unsent(read(place))) {
          if (clerkRef.current !== clerk) return;
          const outcome = await sendTotal(db, t, SEND_TIMEOUT_MS);
          if (clerkRef.current !== clerk) return;   // signed out meanwhile: nothing is written back for them
          if (outcome === "retry") { const r = retryRef.current; retryRef.current = { n: r.n + 1, at: Date.now() + RETRY_MS[Math.min(r.n, RETRY_MS.length - 1)] }; return; }
          retryRef.current = { n: 0, at: 0 };
          change(place, (x) => settleTotal(x, t.at, t.paidC, outcome));
        }
      }
    } finally { sendingRef.current = false; }
  }, [change, read, dbRef, meRef]);
  const waiting = useCallback(() => totalPlaces(clerkRef.current).some((p) => unsent(read(p)).length > 0), [read]);

  // The read behind "it holds up", Home's question on another phone, and combined trips: the last 30 days here and at the
  // events this home hosts. Read once per view, never polled. null: no answer.
  const readTrips = useCallback(async (places) => {
    const db = dbRef.current;
    if (!db || !places.length) return null;
    try {
      const { data, error } = await db.from("trip_records").select(TRIP_ROWS_SELECT).in("household_id", places)
        .gte("wrapped_at", new Date(Date.now() - EARLIER_DAYS * 86400000).toISOString()).order("wrapped_at", { ascending: false }).limit(200);
      if (error) { console.warn("trip totals read:", error.message); return null; }
      return (data || []).map(tripRowFromRead);
    } catch (e) { return null; }
  }, [dbRef]);

  return useMemo(() => ({
    totals, flush, waiting, readTrips,
    openFor: (cycle) => openFor(totals, cycle),
    keep: (place, o) => change(place, (t) => keepOpen(t, { ...o, at: new Date().toISOString() })),
    draft: (place, o) => change(place, (t) => draftOpen(t, { ...o, at: new Date().toISOString() })),
    wrap: (place, trip, o) => change(place, (t) => (trip ? wrapTotals(t, trip, o) : { ...t, open: null })),
    unwrap: (place, at) => change(place, (t) => unwrapTotals(t, at)),
    land: (place, at, cycles, nextCycle) => change(place, (t) => landTotals(t, at, cycles, nextCycle)),
    enter: (place, trip, o) => { change(place, (t) => enterTotal(adoptTrip(t, trip), trip.at, o)); retryRef.current = { n: 0, at: 0 }; },
    clearQuestion: (place, trip) => change(place, (t) => clearQuestion(adoptTrip(t, trip), trip.at)),
    nextTrip: (place) => change(place, nextTrip),
  }), [totals, flush, waiting, readTrips, change]);
}
