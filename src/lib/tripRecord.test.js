// Trip records, the client side (SPEC_trip_records §3, Verify "Client"): every Wrap up path asks record_trip before the
// archive; a failure or a timeout still finishes the Wrap up; an offline Wrap up sends the tap time.
// Run: CI=true npx react-scripts test --watchAll=false src/lib/tripRecord
import fs from "fs";
import path from "path";
import { recordTrip, TRIP_RECORD_WAIT_MS } from "./tripRecord";
import { makeQueuedWrap, readWrap, writeWrap } from "./checkQueue";

const HOOK = fs.readFileSync(path.join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");
// The body of one function in the hook: from its declaration to the next top-level declaration after it.
const body = (decl) => {
  const i = HOOK.indexOf(decl);
  if (i < 0) throw new Error(`not found: ${decl}`);
  const rest = HOOK.slice(i + decl.length);
  const end = rest.search(/\n {2}(?:const|async function|function) [A-Za-z]/);
  return decl + (end < 0 ? rest : rest.slice(0, end));
};
const before = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b); return i >= 0 && j >= 0 && i < j; };

const dbWith = (rpc) => ({ rpc: jest.fn(rpc) });

describe("recordTrip: best effort", () => {
  let warn;
  beforeEach(() => { warn = jest.spyOn(console, "warn").mockImplementation(() => {}); });
  afterEach(() => { warn.mockRestore(); jest.useRealTimers(); });

  test("asks record_trip with the cycle, the session and the tap; the record's id back", async () => {
    const db = dbWith(async () => ({ data: "rec-1", error: null }));
    await expect(recordTrip(db, { cycleId: "c1", sessionId: "s1", tapAt: "2026-12-23T10:00:00.000Z" })).resolves.toBe("rec-1");
    expect(db.rpc).toHaveBeenCalledWith("record_trip", { p_cycle_id: "c1", p_session_id: "s1", p_wrapped_at: "2026-12-23T10:00:00.000Z" });
    expect(warn).not.toHaveBeenCalled();
  });
  test("no session: null is sent; no tap: now", async () => {
    const db = dbWith(async () => ({ data: null, error: null }));
    const t0 = Date.now();
    await recordTrip(db, { cycleId: "c1" });
    const args = db.rpc.mock.calls[0][1];
    expect(args.p_session_id).toBeNull();
    expect(Date.parse(args.p_wrapped_at)).toBeGreaterThanOrEqual(t0 - 5);
  });
  test("nothing in the cart (null from the database): null, no warning", async () => {
    const db = dbWith(async () => ({ data: null, error: null }));
    await expect(recordTrip(db, { cycleId: "c1" })).resolves.toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });
  test("an error answer: null and one console.warn", async () => {
    const db = dbWith(async () => ({ data: null, error: { message: "boom" } }));
    await expect(recordTrip(db, { cycleId: "c1" })).resolves.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });
  test("a throw (offline, a missing function): null and one console.warn, never a throw", async () => {
    const db = dbWith(async () => { throw new Error("Failed to fetch"); });
    await expect(recordTrip(db, { cycleId: "c1" })).resolves.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });
  test("no answer: gives up after the wait (3 s) with null", async () => {
    jest.useFakeTimers();
    const db = dbWith(() => new Promise(() => {}));
    const p = recordTrip(db, { cycleId: "c1" });
    jest.advanceTimersByTime(TRIP_RECORD_WAIT_MS);
    await expect(p).resolves.toBeNull();
    expect(TRIP_RECORD_WAIT_MS).toBe(3000);
    expect(warn).toHaveBeenCalledTimes(1);
  });
  test("no cycle or no client: nothing asked", async () => {
    const db = dbWith(async () => ({ data: "x", error: null }));
    await expect(recordTrip(db, {})).resolves.toBeNull();
    await expect(recordTrip(null, { cycleId: "c1" })).resolves.toBeNull();
    expect(db.rpc).not.toHaveBeenCalled();
  });
});

describe("every Wrap up path records before it archives", () => {
  test("wrapUpTrip (online): the session id held before it's cleared, the record before archive_trip_items", () => {
    const f = body("const wrapUpTrip = useCallback(async");
    expect(before(f, "const tapAt = new Date().toISOString();", "recordTrip(")).toBe(true);
    expect(before(f, "const trip = { sessionId: activeSessionRef.current?.id || null, tapAt };", "activeSessionRef.current = null;")).toBe(true);
    expect(before(f, "await recordTrip(db, { cycleId: cycle.id, ...trip });", 'db.rpc("archive_trip_items"')).toBe(true);
    expect(f).toContain("lastTripRef.current = trip;");
  });
  test("replayQueuedWrap (offline, then signal): the TAP time and the session at the tap, before the archive", () => {
    const f = body("async function replayQueuedWrap(wrap)");
    expect(f).toContain("const trip = { sessionId: s?.id || wrap.sessionId || null, tapAt: wrap.tapAt };");
    expect(before(f, "await recordTrip(db, { cycleId: cycle.id, ...trip });", 'db.rpc("archive_trip_items"')).toBe(true);
    expect(f).toContain("await closeEventList(db, evId, (evPending || []).map((r) => r.id), trip);");
  });
  test("closeEventList (each event's own cycle): its cycle read and recorded before its archive", () => {
    const f = body("async function closeEventList(db, evId, keep, trip = null)");
    expect(before(f, 'from("provision_cycles")', "recordTrip(")).toBe(true);
    expect(before(f, "recordTrip(", 'db.rpc("archive_trip_items"')).toBe(true);
    expect(body("const wrapUpEvents = useCallback(async")).toContain("await closeEventList(db, evId, keep, lastTripRef.current);");
  });
  test("a failed or slow record never stops the Wrap up: recordTrip's answer is never checked, nothing returns on it", () => {
    for (const decl of ["const wrapUpTrip = useCallback(async", "async function replayQueuedWrap(wrap)", "async function closeEventList(db, evId, keep, trip = null)"]) {
      const f = body(decl);
      expect(f).not.toMatch(/=\s*await recordTrip\(/);
      expect(f).not.toMatch(/if \(!?\s*await recordTrip/);
    }
  });
});

describe("an offline Wrap up keeps its tap and its session", () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  test("makeQueuedWrap carries the session id; readWrap gives it back with the tap", () => {
    const store = mem();
    const w = makeQueuedWrap({ tapAt: "2026-12-23T09:30:00.000Z", rows: [{ id: "a" }], checked: { a: true }, rollIds: [], sessionId: "s-9" });
    writeWrap("clerk", "hh", w, store);
    expect(readWrap("clerk", "hh", store)).toEqual({ tapAt: "2026-12-23T09:30:00.000Z", dropIds: [], hideIds: ["a"], sessionId: "s-9" });
  });
  test("no session: the queued Wrap up is as before", () => {
    expect(makeQueuedWrap({ tapAt: "2026-12-23T09:30:00.000Z", rows: [], checked: {}, rollIds: [] })).toEqual({ tapAt: "2026-12-23T09:30:00.000Z", dropIds: [], hideIds: [] });
  });
  test("queueWrapUp hands the open session to the queued Wrap up", () => {
    expect(body("function queueWrapUp(rollItemNames)")).toContain("sessionId: activeSessionRef.current?.id || null");
  });
});

describe("one item, one price everywhere (Step 0, Dan 2026-12-23)", () => {
  const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  test("an event row on the host's list: its own price, else the catalog's price_hint, else this phone's — as record_trip counts", () => {
    expect(APP).toContain("const hint = catalogMap?.[row.name]?.price_hint;");
    expect(APP).toContain("const price = row.pricePerUnit != null ? row.pricePerUnit : (hint != null ? parseFloat(hint) : (localPrices[row.name] || 0));");
  });
  test("the migration's rule is the same: the row's own price, then price_hint, then 0", () => {
    const SQL = fs.readFileSync(path.join(__dirname, "..", "..", "migrations", "102_trip_records.sql"), "utf8");
    expect(SQL).toContain("coalesce(li.price_per_unit, ci.price_hint, 0) as price");
    expect(SQL).toContain("count(*) filter (where x.price > 0)::integer");
  });
});
