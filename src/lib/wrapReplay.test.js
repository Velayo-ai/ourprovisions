// Finishing a Wrap up on the server (SPEC_one_wrap_up + Amendment 1, U4–U13), on a small in-memory server that can lose
// an answer after doing the work.
// Run: CI=true npx react-scripts test --watchAll=false src/lib/wrapReplay
import { closeList, finishWrap, tapsOf, closedCycles, replayPlace, logPlaceEvent, atMost, isGone, isTransient } from "./wrapReplay";
import { readWrap, writeWrap, readQueue, writeQueue, waitingPlaces, makeQueuedWrap, makeEventsWrap, takeWaitingEvents, wrapOver } from "./checkQueue";
import { readHeldAdds, writeHeldAdds } from "./heldAdds";

const T = (s) => `2026-12-24T10:00:${String(s).padStart(2, "0")}.000Z`;
const LOST = new TypeError("Failed to fetch");
const mem = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

// tables: arrays of rows. calls: every write, in order. fail[name] = a list of answers to spoil: { error, done } — done
// means the work happens and only the answer is wrong.
function server(tables, fail = {}) {
  const t = { provision_cycles: [], list_items: [], shopping_sessions: [], list_item_events: [], ...tables };
  const calls = []; let n = 0;
  const spoil = (name, run) => { const f = (fail[name] || []).shift(); if (f && !f.done) return { data: null, error: f.error }; const r = run(); return f ? { data: null, error: f.error } : r; };
  const from = (table) => {
    let op = "select", payload = null, one = false; const tests = []; let order = null, max = null;
    const q = {
      select: () => q, insert: (p) => { op = "insert"; payload = p; return q; }, update: (p) => { op = "update"; payload = p; return q; },
      eq: (k, v) => { tests.push((r) => r[k] === v); return q; }, neq: (k, v) => { tests.push((r) => r[k] !== v); return q; },
      is: (k, v) => { tests.push((r) => (r[k] ?? null) === v); return q; }, in: (k, v) => { tests.push((r) => v.includes(r[k])); return q; },
      ...Object.fromEntries([["gte", (a, b) => a >= b], ["lte", (a, b) => a <= b], ["gt", (a, b) => a > b]].map(([name, f]) => [name, (k, v) => { tests.push((r) => f(Date.parse(r[k]), Date.parse(v))); return q; }])),
      lt: (k, v) => { tests.push((r) => Date.parse(r[k]) < Date.parse(v)); return q; },
      order: (k, o) => { order = [k, o?.ascending === false ? -1 : 1]; return q; }, limit: (m) => { max = m; return q; },
      single: () => { one = true; return q; }, maybeSingle: () => { one = true; return q; },
      then: (ok, bad) => Promise.resolve(spoil(`${op}:${table}`, () => {
        if (op === "insert") { const row = { id: `${table}-${++n}`, ...payload }; t[table].push(row); calls.push([op, table, row]); return { data: one ? row : [row], error: null }; }
        let rows = t[table].filter((r) => tests.every((f) => f(r)));
        if (op === "update") { rows.forEach((r) => Object.assign(r, payload)); calls.push([op, table, rows.map((r) => r.id), payload]); }
        if (order) rows = [...rows].sort((a, b) => (Date.parse(a[order[0]]) - Date.parse(b[order[0]])) * order[1]);
        if (max) rows = rows.slice(0, max);
        return { data: one ? (rows[0] ? { ...rows[0] } : null) : rows.map((r) => ({ ...r })), error: null };
      })).then(ok, bad),
    };
    return q;
  };
  const rpcs = {
    record_trip: ({ p_cycle_id }) => ({ count: t.list_items.filter((r) => r.household_id === t.provision_cycles.find((c) => c.id === p_cycle_id)?.household_id && r.status === "bought" && !r.deleted_at).length }),
    archive_trip_items: ({ p_household_id, p_keep_item_ids }) => { t.list_items.filter((r) => r.household_id === p_household_id && !p_keep_item_ids.includes(r.id)).forEach((r) => { r.deleted_at = "x"; }); return null; },
    close_cycle: ({ p_cycle_id, p_roll_item_ids }) => {
      const c = t.provision_cycles.find((x) => x.id === p_cycle_id); c.closed_at = "x";
      if (!p_roll_item_ids.length) return null;
      const next = { id: `cycle-${++n}`, household_id: c.household_id, closed_at: null, started_at: T(50) }; t.provision_cycles.push(next); return next.id;
    },
    adjust_list_item_quantity: ({ p_household_id, p_catalog_item_id, p_delta }) => { const row = { id: `row-${++n}`, household_id: p_household_id, catalog_item_id: p_catalog_item_id, quantity: p_delta, status: "pending", status_changed_at: T(40) }; t.list_items.push(row); return row; },
  };
  const rpc = async (name, args) => { calls.push(["rpc", name, args]); return spoil(name, () => ({ data: rpcs[name](args), error: null })); };
  return { from, rpc, t, calls, times: (name) => calls.filter((c) => c[1] === name).length };
}
const cyc = (id, hh = "H", closed = null) => ({ id, household_id: hh, closed_at: closed, started_at: T(1) });
const item = (id, status, more = {}) => ({ id, household_id: "H", catalog_item_id: `c-${id}`, quantity: 1, status, status_changed_at: T(2), ...more });
const trip = { sessionId: "S", tapAt: T(20) };
const wrapOf = (more = {}) => ({ tapAt: T(20), dropIds: [], hideIds: ["a"], sessionId: "S", ...more });
// Runs closeList until it stops throwing, as the flush does; the saved progress goes from one try to the next.
async function untilDone(db, args, tries = 6) {
  let progress = {}, out = null, n = 0;
  while (n < tries && !out) { n++; try { out = await closeList(db, { householdId: "H", me: "me", trip, finished: ["a"], ...args, progress, save: (p) => { progress = p; } }); } catch (e) { if (!isTransient(e)) throw e; } }
  return { out, n };
}
let warn;
beforeEach(() => { warn = jest.spyOn(console, "warn").mockImplementation(() => {}); });
afterEach(() => { warn.mockRestore(); });

describe("closeList: one trip, the one it named (U7, U9)", () => {
  test("record, then archive, then close, on the open cycle; what's pending is carried", async () => {
    const db = server({ provision_cycles: [cyc("c1")], list_items: [item("a", "bought"), item("b", "pending")] });
    const { out } = await untilDone(db, {});
    expect(db.calls.map((c) => c[1])).toEqual(["record_trip", "archive_trip_items", "close_cycle"]);
    expect(db.calls[0][2]).toEqual({ p_cycle_id: "c1", p_session_id: "S", p_wrapped_at: T(20) });
    expect(db.calls[2][2]).toEqual({ p_cycle_id: "c1", p_roll_item_ids: ["b"] });
    expect(out.newCycleId).toMatch(/^cycle-/);
  });
  test.each([["nothing carried", []], ["one carried", [item("b", "pending")]]])("the close's answer is lost, %s: closed once, recorded once, the next trip untouched", async (_, more) => {
    const db = server({ provision_cycles: [cyc("c1")], list_items: [item("a", "bought"), ...more] }, { close_cycle: [{ error: LOST, done: true }] });
    await untilDone(db, {});
    expect(db.times("close_cycle")).toBe(1);
    expect(db.times("record_trip")).toBe(1);
    expect(db.t.provision_cycles.filter((c) => c.closed_at)).toHaveLength(1);
  });
  test("the close AND its read-back are lost: the retry sees the named cycle closed and stops, though an item is bought on the next trip", async () => {
    const db = server({ provision_cycles: [cyc("c1")], list_items: [item("a", "bought"), item("b", "pending")] }, { close_cycle: [{ error: LOST, done: true }], "select:provision_cycles": [null, { error: LOST }] });
    let progress = {}; const save = (p) => { progress = p; };
    const args = { householdId: "H", me: "me", trip, finished: ["a"], save };
    await expect(closeList(db, { ...args, progress })).rejects.toBe(LOST);
    db.t.list_items.find((r) => r.id === "b").status = "bought";
    await closeList(db, { ...args, progress });
    expect(db.times("close_cycle")).toBe(1);
    expect(db.times("archive_trip_items")).toBe(1);
    expect(db.t.list_items.find((r) => r.id === "b").deleted_at).toBeUndefined();
  });
  test("the archive's answer is lost: recorded once, with the full count, then closed", async () => {
    const db = server({ provision_cycles: [cyc("c1")], list_items: [item("a", "bought"), item("b", "pending")] }, { archive_trip_items: [{ error: LOST, done: true }] });
    await untilDone(db, {});
    expect(db.times("record_trip")).toBe(1);
    expect(db.times("archive_trip_items")).toBe(1);
    expect(db.t.provision_cycles[0].closed_at).toBe("x");
  });
  test("the close really fails: the message's error comes up, the trip still open", async () => {
    const no = { code: "42501", message: "not a member" };
    const db = server({ provision_cycles: [cyc("c1")], list_items: [item("a", "bought")] }, { close_cycle: [{ error: no }] });
    await expect(untilDone(db, {})).rejects.toBe(no);
  });
  test("a partner already wrapped up and nothing is checked off: no cycle is opened just to close it", async () => {
    const db = server({ provision_cycles: [cyc("c1", "H", "x")], list_items: [item("b", "pending")] });
    await untilDone(db, {});
    expect(db.calls).toEqual([]);
  });
  test("not carried, but a partner added one more: it stays (U13); not carried and unchanged: it goes", async () => {
    const db = server({ provision_cycles: [cyc("c1")], list_items: [item("a", "bought"), item("b", "pending", { quantity: 2 }), item("d", "pending")] });
    await untilDone(db, { drop: ["b", "d"], dropQty: { b: 1, d: 1 } });
    expect(db.t.list_items.filter((r) => !r.deleted_at).map((r) => r.id)).toEqual(["b"]);
  });
});

describe("from an event's own pill: the home's list is left alone (Dan 2026-12-25)", () => {
  const both = () => server({ provision_cycles: [cyc("c1"), cyc("e1", "E")], shopping_sessions: [{ id: "S", household_id: "H", user_id: "me", started_at: T(3), ended_at: null }],
    list_items: [item("a", "bought"), item("b", "pending"), item("x", "bought", { household_id: "E" }), item("y", "pending", { household_id: "E" })] });
  const evWrap = (more = {}) => ({ ...makeEventsWrap({ tapAt: T(20), sessionId: "S" }), eventIds: ["E"], eventHideIds: ["x"], ...more });
  test("the event's trip closes; the home's rows, bought or not, and its trip don't change", async () => {
    const db = both();
    const out = await finishWrap(db, { householdId: "H", me: "me", wrap: evWrap(), save: () => {} });
    expect(out.newCycleId).toBeUndefined();
    expect(db.t.provision_cycles.find((c) => c.id === "c1").closed_at).toBeNull();
    expect(db.t.provision_cycles.find((c) => c.id === "e1").closed_at).toBe("x");
    expect(db.t.list_items.filter((r) => !r.deleted_at).map((r) => r.id)).toEqual(["a", "b", "y"]);
    expect(db.t.shopping_sessions[0].ended_at).toBe(T(20));
  });
  test("closing the app and coming back keeps it an event's Wrap up, and it covers no home row", async () => {
    const store = mem(), db = both();
    writeWrap("clerk", "H", evWrap(), store);
    const back = readWrap("clerk", "H", store);
    expect(back).toMatchObject({ eventsOnly: true, dropIds: [], hideIds: [], eventIds: ["E"] });
    expect(wrapOver("clerk", "H", back, store)).toMatchObject({ hideIds: [] });
    await finishWrap(db, { householdId: "H", me: "me", wrap: back, save: () => {} });
    expect(db.t.list_items.filter((r) => r.household_id === "H" && r.deleted_at)).toEqual([]);
  });
  test("the home's own Wrap up while the event's still waits: both close, once each, at the later tap", async () => {
    const db = both(), rows = [{ id: "a", quantity: 1, catalogItemId: "c-a" }, { id: "b", quantity: 1, catalogItemId: "c-b" }];
    const wrap = takeWaitingEvents(makeQueuedWrap({ tapAt: T(30), rows, checked: { a: true }, rollIds: ["b"] }), evWrap());
    expect(wrap).toMatchObject({ tapAt: T(30), eventIds: ["E"], eventHideIds: ["x"], sessionId: "S" });
    expect(wrap.eventsOnly).toBeUndefined();
    await finishWrap(db, { householdId: "H", me: "me", wrap, save: () => {} });
    expect(db.times("close_cycle")).toBe(2);
    // what each trip came to finds its own: the event's by its own tap, the home's by the later one
    const store = mem(); writeWrap("clerk", "H", wrap, store);
    expect(tapsOf(readWrap("clerk", "H", store))).toEqual([T(20), T(30)]);
    expect(closedCycles(wrap)).toEqual({ H: "c1", E: "e1" });
    expect(db.calls.filter((c) => c[1] === "record_trip").map((c) => c[2].p_wrapped_at)).toEqual([T(30), T(30)]);
  });
  test("an event already closed isn't taken along; one half done keeps its place", () => {
    const wrap = takeWaitingEvents(makeEventsWrap({ tapAt: T(30) }), evWrap({ eventIds: ["E", "F"], progress: { E: { cycleId: "e1", done: true }, F: { cycleId: "f1", archiving: true } } }));
    expect(wrap.eventIds).toEqual(["F"]);
    expect(wrap.progress).toEqual({ F: { cycleId: "f1", archiving: true } });
    expect(takeWaitingEvents(wrap, null)).toBe(wrap);
  });
});

describe("finishWrap: the events after the home (U10)", () => {
  const two = () => ({ provision_cycles: [cyc("c1"), cyc("e1", "E")], shopping_sessions: [{ id: "S", household_id: "H", user_id: "me", started_at: T(1) }], list_items: [item("a", "bought"), item("x", "bought", { household_id: "E" }), item("y", "pending", { household_id: "E" })] });
  test("the trip ends at the tap; each list closes once, its own rows only", async () => {
    const db = server(two()); const save = jest.fn();
    await finishWrap(db, { householdId: "H", me: "me", wrap: wrapOf({ eventIds: ["E"], eventHideIds: ["x"] }), save });
    expect(db.t.shopping_sessions[0].ended_at).toBe(T(20));
    expect(db.calls.filter((c) => c[1] === "close_cycle").map((c) => c[2].p_cycle_id)).toEqual(["c1", "e1"]);
    expect(db.t.list_items.find((r) => r.id === "y").deleted_at).toBeUndefined();
  });
  test("the event's close has no signal: retried, and the home is not closed twice", async () => {
    const db = server(two(), { close_cycle: [undefined, { error: LOST }] }); const wrap = wrapOf({ eventIds: ["E"], eventHideIds: ["x"] });
    await expect(finishWrap(db, { householdId: "H", me: "me", wrap, save: () => {} })).rejects.toBe(LOST);
    await finishWrap(db, { householdId: "H", me: "me", wrap, save: () => {} });
    expect(db.calls.filter((c) => c[1] === "close_cycle").map((c) => c[2].p_cycle_id)).toEqual(["c1", "e1", "e1"]);
  });
  test("one event refuses: only that event is dropped, and it's named", async () => {
    const no = { code: "42501", message: "not a member" };
    const db = server(two(), { close_cycle: [undefined, { error: no }] });
    const out = await finishWrap(db, { householdId: "H", me: "me", wrap: wrapOf({ eventIds: ["E"] }), save: () => {} });
    expect(out.refused).toEqual([{ householdId: "E", err: no }]);
  });
});

describe("replayPlace: a place that isn't open (U4, U5)", () => {
  const C = "clerk";
  const run = (db, store, more = {}) => replayPlace(db, {
    clerkId: C, householdId: "H", me: "me", store, parked: () => true, busy: () => false, settled: async () => true, covered: () => false,
    sendLanding: async () => ({ ok: true }), onRefused: jest.fn(), ...more,
  });
  const start = () => {
    const store = mem();
    writeWrap(C, "H", wrapOf({ hideIds: ["a", "b"] }), store);
    writeQueue(C, "H", { b: { want: true, tapAt: T(10) } }, store);
    return { store, db: server({ provision_cycles: [cyc("c1"), cyc("o1", "OPEN")], shopping_sessions: [{ id: "S", household_id: "H", user_id: "me", started_at: T(1) }], list_items: [item("a", "bought"), item("b", "pending"), item("z", "bought", { household_id: "OPEN" })] }) };
  };
  test("a check still in flight: it waits, and nothing is written; once it settles, the check goes first, then the trip", async () => {
    const { store, db } = start();
    expect(await run(db, store, { busy: (id) => id === "b" })).toBe("wait");
    expect(db.calls).toEqual([]);
    expect(await run(db, store)).toBe("done");
    expect(db.calls.map((c) => c[1])).toEqual(["list_items", "list_item_events", "shopping_sessions", "record_trip", "archive_trip_items", "close_cycle"]);
    expect(waitingPlaces(C, store)).toEqual([]);
  });
  test("a failed send stays queued with its own tap time, and the trip isn't closed", async () => {
    const { store, db } = start(); const bad = server(db.t, { "update:list_items": [{ error: LOST }] });
    expect(await run(bad, store)).toBe("wait");
    expect(readQueue(C, "H", store).b.tapAt).toBe(T(10));
    expect(readWrap(C, "H", store)).not.toBeNull();
    expect(bad.times("close_cycle")).toBe(0);
  });
  test("every write names this place, never the open one", async () => {
    const { store, db } = start();
    await run(db, store);
    expect(db.calls.filter((c) => c[0] === "rpc" && c[2].p_household_id).every((c) => c[2].p_household_id === "H")).toBe(true);
    expect(db.t.provision_cycles.find((c) => c.id === "o1").closed_at).toBeNull();
    expect(db.t.list_items.find((r) => r.id === "z").deleted_at).toBeUndefined();
  });
  test("a check tapped after the Wrap up goes after it: it is on the next trip", async () => {
    const { store, db } = start();
    db.t.list_items.push(item("n", "pending"));
    writeQueue(C, "H", { b: { want: true, tapAt: T(10) }, n: { want: true, tapAt: T(30) } }, store);
    await run(db, store);
    const n = db.t.list_items.find((r) => r.id === "n");
    expect(n.status).toBe("bought");
    expect(n.deleted_at).toBeUndefined();
  });
  test("a held add goes once, after the trip has closed, and its check moves to the real row", async () => {
    const { store, db } = start();
    writeHeldAdds(C, "H", [{ kind: "add", runId: "r1", tapAt: T(25), items: [{ id: "c-a", name: "Milk", category: null, qty: 2 }] }], store);
    const sendLanding = async (e) => { const { data } = await db.rpc("adjust_list_item_quantity", { p_household_id: "H", p_catalog_item_id: e.ids[0], p_delta: e.items[0].qty }); return { ok: true, data }; };
    expect(await run(db, store, { sendLanding })).toBe("done");
    expect(db.calls.map((c) => c[1]).indexOf("adjust_list_item_quantity")).toBeGreaterThan(db.calls.map((c) => c[1]).indexOf("close_cycle"));
    expect(db.t.list_items.filter((r) => r.catalog_item_id === "c-a" && !r.deleted_at)).toHaveLength(1);
    expect(readHeldAdds(C, "H", store)).toEqual([]);
  });
  test("refused: dropped, and said once; opened again meanwhile: left for the open place's own flush", async () => {
    const a = start(); const no = { code: "42501", message: "not a member" }; const onRefused = jest.fn();
    expect(await run(server(a.db.t, { archive_trip_items: [{ error: no }] }), a.store, { onRefused })).toBe("refused");
    expect(onRefused).toHaveBeenCalledTimes(1);
    expect(readWrap(C, "H", a.store)).toBeNull();
    const b = start();
    expect(await run(b.db, b.store, { parked: () => false })).toBe("opened");
    expect(b.db.calls).toEqual([]);
  });
});

test("atMost: the answer, or null after the wait, or null on a failure", async () => {
  await expect(atMost(Promise.resolve(1), 50)).resolves.toBe(1);
  await expect(atMost(new Promise(() => {}), 5)).resolves.toBeNull();
  await expect(atMost(Promise.reject(new Error("x")), 50)).resolves.toBeNull();
});
test("isGone: no longer a member, or the place is gone", () => {
  expect(isGone({ code: "42501" })).toBe(true);
  expect(isGone({ code: "23505", message: "duplicate" })).toBe(false);
});

describe("a check at a place that isn't open, after someone else wrapped up there (2026-12-25)", () => {
  const log = (db, tapAt = T(30)) => logPlaceEvent(db, { householdId: "H", me: "me", listItemId: "a", catalogItemId: "c-a", status: "bought", tapAt });
  test("the old trip ends when its list closed, and the check starts a new one on the open list", async () => {
    const db = server({ provision_cycles: [cyc("c1", "H", T(10)), cyc("c2")], shopping_sessions: [{ id: "S", household_id: "H", user_id: "me", cycle_id: "c1", started_at: T(3), ended_at: null, cycle: { closed_at: T(10) } }] });
    await log(db);
    expect(db.t.shopping_sessions[0].ended_at).toBe(T(10));
    expect(db.t.shopping_sessions[1]).toMatchObject({ cycle_id: "c2", user_id: "me", started_at: T(30) });
    expect(db.t.list_item_events[0].session_id).toBe(db.t.shopping_sessions[1].id);
  });
  test("a check made offline before that Wrap up goes on the old trip; no new one", async () => {
    const db = server({ provision_cycles: [cyc("c1", "H", T(10)), cyc("c2")], shopping_sessions: [{ id: "S", household_id: "H", user_id: "me", cycle_id: "c1", started_at: T(3), ended_at: null, cycle: { closed_at: T(10) } }] });
    await log(db, T(8));
    expect(db.t.shopping_sessions).toHaveLength(1);
    expect(db.t.list_item_events[0].session_id).toBe("S");
  });
  test("its list still open: joined, as before", async () => {
    const db = server({ provision_cycles: [cyc("c1")], shopping_sessions: [{ id: "S", household_id: "H", user_id: "me", cycle_id: "c1", started_at: T(3), ended_at: null, cycle: { closed_at: null } }] });
    await log(db);
    expect(db.t.shopping_sessions).toHaveLength(1);
    expect(db.t.list_item_events[0].session_id).toBe("S");
  });
});
