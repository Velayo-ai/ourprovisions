import { EMPTY_TOTALS, cleanTotals, readTotals, writeTotals, totalPlaces, openFor, keepOpen, draftOpen, wrapTotals, unwrapTotals, landTotals, adoptTrip, enterTotal,
  clearQuestion, nextTrip, unsent, sendTotal, settleTotal, daysSince, lastOwnTrip, asksOnHome, speaksToday, tripRowFromRead } from "./tripTotal";
import { tripWords, groupTrips } from "./tripScore";
import { discardForeign, clearCheckStorage, queueKey } from "./checkQueue";
import { finishWrap, closedCycles } from "./wrapReplay";

const memStore = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const T0 = "2026-12-26T15:00:00.000Z", TAP = "2026-12-26T15:05:00.000Z", LATER = "2026-12-26T15:06:00.000Z";
const words = tripWords({ paidC: 18500, goalC: 20000 });
const trip = { place: "home", goalC: 20000, plannedC: 19000, combined: false, store: "Market Basket" };
const wrapped = (over = {}) => ({ ...wrapTotals(keepOpen(EMPTY_TOTALS, { cents: 18500, words, cycleId: "c1", at: T0 }), trip, { at: TAP, cycle: { id: "c1" } }), ...over });

describe("the saved entry", () => {
  test("one per person and place; survives a round trip; an empty one leaves storage", () => {
    const s = memStore();
    writeTotals("me", "home", wrapped(), s);
    writeTotals("me", "cabin", keepOpen(EMPTY_TOTALS, { cents: 500, at: T0 }), s);
    writeTotals("you", "home", keepOpen(EMPTY_TOTALS, { cents: 900, at: T0 }), s);
    expect(readTotals("me", "home", s)).toEqual(wrapped());
    expect(totalPlaces("me", s).sort()).toEqual(["cabin", "home"]);
    writeTotals("me", "cabin", EMPTY_TOTALS, s);
    expect(totalPlaces("me", s)).toEqual(["home"]);
  });
  test("a place switch keeps every place of this person's and drops anyone else's; sign-out clears them all", () => {
    const s = memStore();
    writeTotals("me", "home", wrapped(), s); writeTotals("me", "cabin", wrapped(), s); writeTotals("you", "home", wrapped(), s);
    s.setItem(queueKey("me", "home"), "{}");
    discardForeign("me", "cabin", s);
    expect(totalPlaces("me", s).sort()).toEqual(["cabin", "home"]);
    expect(totalPlaces("you", s)).toEqual([]);
    clearCheckStorage(s);
    expect(s.length).toBe(0);
  });
  test("broken or foreign data reads as nothing", () => {
    expect(cleanTotals("x")).toBe(EMPTY_TOTALS);
    expect(cleanTotals({ open: { cents: -3, at: T0 }, trips: [{ at: "?" }, null] })).toBe(EMPTY_TOTALS);
    const s = memStore(); s.setItem("op_trip_total:me:home", "{oops"); expect(readTotals("me", "home", s)).toBe(EMPTY_TOTALS);
  });
  test("storage that throws says so", () => expect(writeTotals("me", "home", wrapped(), { setItem() { throw new Error("full"); } })).toBe(false));
});

describe("before the Wrap up", () => {
  test("kept, corrected, cleared; a draft is held beside the kept one", () => {
    let t = keepOpen(EMPTY_TOTALS, { cents: 18500, words, cycleId: "c1", at: T0 });
    t = draftOpen(t, { cents: 1800, cycleId: "c1", at: LATER });
    expect(t.open).toMatchObject({ cents: 18500, draft: 1800, at: T0 });
    expect(keepOpen(t, { cents: null, at: LATER }).open).toBeNull();
    expect(draftOpen(EMPTY_TOTALS, { cents: 100, cycleId: "c1", at: T0 }).open).toMatchObject({ cents: null, draft: 100 });
  });
  test("it belongs to the open trip: another cycle, or one started since, isn't it; an unknown cycle keeps it", () => {
    const t = keepOpen(EMPTY_TOTALS, { cents: 18500, cycleId: "c1", at: T0 });
    expect(openFor(t, { id: "c1" })).toBe(t.open);
    expect(openFor(t, { id: "c2" })).toBeNull();
    expect(openFor(t, null)).toBe(t.open);
    const u = keepOpen(EMPTY_TOTALS, { cents: 18500, at: T0 });
    expect(openFor(u, { id: "c9", started_at: "2026-12-26T14:00:00Z" })).toBe(u.open);
    expect(openFor(u, { id: "c9", started_at: LATER })).toBeNull();
  });
});

describe("the Wrap up", () => {
  test("the total goes with the trip and waits for the landing; the landing names its record's trip", () => {
    const t = wrapped();
    expect(t.open).toBeNull();
    expect(t.trips[0]).toMatchObject({ at: TAP, paidC: 18500, send: true, landed: false, cycleId: null });
    expect(unsent(t)).toEqual([]);
    expect(unsent(landTotals(t, TAP, { home: "c1" }))).toMatchObject([{ cycleId: "c1", paidC: 18500 }]);
  });
  test("an event's list alone: the total goes on the event's record", () => {
    const t = wrapTotals(keepOpen(EMPTY_TOTALS, { cents: 500, at: T0 }), { ...trip, place: "ev" }, { at: TAP });
    expect(landTotals(t, TAP, { home: "c1", ev: "e1" }).trips[0].cycleId).toBe("e1");
  });
  test("a landing that closed nothing there drops the send, never the words", () => {
    const t = landTotals(wrapped(), TAP, {});
    expect(t.trips[0]).toMatchObject({ send: false, noRecord: true, paidC: 18500, words });
  });
  test("refused: the trip goes on with its total still in", () => {
    const t = unwrapTotals(wrapped(), TAP);
    expect(t.trips).toEqual([]);
    expect(t.open).toMatchObject({ cents: 18500 });
  });
  test("a total typed for another trip never goes with this one", () => {
    const t = wrapTotals(keepOpen(EMPTY_TOTALS, { cents: 18500, cycleId: "old", at: T0 }), trip, { at: TAP, cycle: { id: "c1" } });
    expect(t.trips[0]).toMatchObject({ paidC: null, send: false });
  });
  test("one typed for the next trip while the first Wrap up waits moves to the trip that opens", () => {
    const t = keepOpen(wrapped(), { cents: 700, cycleId: "c1", at: LATER });
    expect(openFor(landTotals(t, TAP, { home: "c1" }, "c2"), { id: "c2", started_at: LATER })).toMatchObject({ cents: 700 });
  });
  test("keeps the newest three, and any older one still to send", () => {
    let t = landTotals(wrapped(), TAP, { home: "c1" });
    for (let i = 1; i <= 4; i++) t = wrapTotals(t, trip, { at: `2026-12-27T1${i}:00:00.000Z` });
    expect(t.trips.map((x) => x.at)).toEqual(["2026-12-27T14:00:00.000Z", "2026-12-27T13:00:00.000Z", "2026-12-27T12:00:00.000Z", TAP]);
  });
  test("closedCycles reads what finishWrap saved: the home's trip and each event's", async () => {
    expect(typeof finishWrap).toBe("function");
    expect(closedCycles({ progress: { home: { cycleId: "c1", done: true }, ev: { cycleId: "e1" }, x: { done: true } } })).toEqual({ home: "c1", ev: "e1" });
    expect(closedCycles(null)).toEqual({});
  });
});

describe("the send", () => {
  const db = (answer) => { const calls = []; return { calls, rpc: async (n, a) => { calls.push([n, a]); if (answer instanceof Error) throw answer; return answer; } }; };
  test("dollars out; null clears", async () => {
    const d = db({ data: true, error: null });
    expect(await sendTotal(d, { cycleId: "c1", paidC: 18507 })).toBe("kept");
    await sendTotal(d, { cycleId: "c1", paidC: null });
    expect(d.calls).toEqual([["set_trip_paid", { p_cycle_id: "c1", p_paid: 185.07 }], ["set_trip_paid", { p_cycle_id: "c1", p_paid: null }]]);
  });
  test.each([
    ["false: no record, and there won't be one (P14)", { data: false, error: null }, "none"],
    ["not this person's record", { data: null, error: { code: "42501" } }, "refused"],
    ["a figure it won't take", { data: null, error: { code: "22023" } }, "refused"],
    ["a server error", { data: null, error: { code: "57014" } }, "retry"],
    ["the function isn't there yet", { data: null, error: { code: "PGRST202" } }, "retry"],
    ["an empty answer", { data: null, error: null }, "retry"],
    ["no answer", new TypeError("Failed to fetch"), "retry"],
  ])("%s", async (_, answer, want) => expect(await sendTotal(db(answer), { cycleId: "c1", paidC: 100 })).toBe(want));
  test("a call that hangs is given up on, and tried again", async () => {
    const d = { rpc: () => ({ abortSignal: (sig) => new Promise((_, no) => sig.addEventListener("abort", () => no(new Error("aborted")))) }) };
    expect(await sendTotal(d, { cycleId: "c1", paidC: 100 }, 20)).toBe("retry");
  });
  test("settled: kept; dropped with the words left; a newer figure typed meanwhile still goes; retry changes nothing", () => {
    const t = landTotals(wrapped(), TAP, { home: "c1" });
    expect(unsent(settleTotal(t, TAP, 18500, "kept"))).toEqual([]);
    expect(settleTotal(t, TAP, 18500, "none").trips[0]).toMatchObject({ send: false, noRecord: true, words });
    expect(settleTotal(t, TAP, 18500, "retry")).toBe(t);
    const newer = enterTotal(t, TAP, { cents: 19000, words });
    expect(unsent(settleTotal(newer, TAP, 18500, "kept"))).toMatchObject([{ paidC: 19000 }]);
  });
});

describe("which trip Home and the List speak about", () => {
  const now = new Date(TAP);
  const day = (n, h = 12) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, h);
  const skipped = () => landTotals(wrapTotals(EMPTY_TOTALS, trip, { at: TAP }), TAP, { home: "c1" });
  const row = (o) => ({ id: "r", householdId: "home", cycleId: "c1", sessionId: null, wrappedBy: "me", wrappedAt: TAP, store: null, goalC: 20000, paidC: null, plannedC: null, testing: false, ...o });

  test("asked until the end of the following day", () => {
    const t = skipped().trips[0];
    expect(asksOnHome(t, now)).toBe(true);
    expect(asksOnHome(t, day(1, 23))).toBe(true);
    expect(asksOnHome(t, day(2, 0))).toBe(false);
  });
  test("each way it goes away: answered, cleared, the next trip, a testing session, no record; it never comes back", () => {
    const s = skipped();
    const gone = [enterTotal(s, TAP, { cents: 18500, words, home: true }), clearQuestion(s, TAP), nextTrip(s)];
    gone.forEach((t) => expect(asksOnHome(t.trips[0], now)).toBe(false));
    expect(asksOnHome({ ...s.trips[0], testing: true }, now)).toBe(false);
    expect(asksOnHome({ ...s.trips[0], noRecord: true }, now)).toBe(false);
    const answeredThenCleared = enterTotal(gone[0], TAP, { cents: null });
    expect(asksOnHome(answeredThenCleared.trips[0], now)).toBe(false);
    expect(unsent(answeredThenCleared)).toMatchObject([{ paidC: null }]);
  });
  test("the words stay until the end of the day or the next trip", () => {
    const t = wrapped();
    expect(speaksToday(t.trips[0], now)).toBe(true);
    expect(speaksToday(t.trips[0], day(1, 0))).toBe(false);
    expect(speaksToday(nextTrip(t).trips[0], now)).toBe(false);
    expect(nextTrip(nextTrip(t))).toEqual(nextTrip(t));
  });
  test("another phone's trip: from its record, own only; a newer record beats an older entry", () => {
    const g = groupTrips([row({ cycleId: "c2", wrappedAt: LATER, wrappedBy: "you" }), row({})]);
    expect(lastOwnTrip({ totals: EMPTY_TOTALS, groups: g, me: "me", place: "home" })).toMatchObject({ at: TAP, cycleId: "c1", goalC: 20000, recordOnly: true });
    expect(lastOwnTrip({ totals: EMPTY_TOTALS, groups: g, me: "nobody", place: "home" })).toBeNull();
    expect(lastOwnTrip({ totals: skipped(), groups: groupTrips([row({ cycleId: "c3", wrappedAt: LATER })]), me: "me", place: "home" })).toMatchObject({ cycleId: "c3" });
  });
  test("this phone's trip with no record in a later read isn't asked about; a read from before it says nothing", () => {
    const args = { totals: skipped(), groups: [], me: "me", place: "home" };
    expect(asksOnHome(lastOwnTrip({ ...args, readAt: Date.parse(LATER) }), now)).toBe(false);
    expect(asksOnHome(lastOwnTrip({ ...args, readAt: Date.parse(T0) }), now)).toBe(true);
    expect(asksOnHome(lastOwnTrip({ ...args, groups: null }), now)).toBe(true);
  });
  test("a home and its event in one record group is a combined trip", () => {
    const g = groupTrips([row({}), row({ householdId: "ev", cycleId: "e1" })]);
    expect(lastOwnTrip({ totals: EMPTY_TOTALS, groups: g, me: "me", place: "home" })).toMatchObject({ combined: true, place: "home" });
  });
  test("adopted, answered, and sent to its record", () => {
    const t = lastOwnTrip({ totals: EMPTY_TOTALS, groups: groupTrips([row({})]), me: "me", place: "home" });
    expect(unsent(enterTotal(adoptTrip(EMPTY_TOTALS, t), t.at, { cents: 18500, words, home: true }))).toMatchObject([{ cycleId: "c1", paidC: 18500 }]);
  });
  test("daysSince counts calendar days", () => { expect(daysSince(day(0, 23), day(1, 0))).toBe(1); expect(daysSince("x")).toBe(Infinity); });
  test("a row's planned total only when every item had a price", () => {
    const r = { id: "r", household_id: "h", cycle_id: "c", wrapped_at: TAP, cart_items: 3, priced_items: 3, cart_total: "190.00", goal: "200.00", paid_total: null, shopping_sessions: { reality_answer: "testing" } };
    expect(tripRowFromRead(r)).toMatchObject({ plannedC: 19000, goalC: 20000, paidC: null, testing: true });
    expect(tripRowFromRead({ ...r, priced_items: 2 }).plannedC).toBeNull();
  });
});
