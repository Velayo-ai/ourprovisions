import { makeHolds, holdValue, settleHold, releaseHold, readMark, isHeld, freshRead, applyHoldsToMap, applyHoldsToList, applyHoldsToProvenance } from "./pendingHolds";

describe("pendingHolds — an optimistic value is never overwritten by an older snapshot", () => {
  const P = { sortOrder: 3, readyAt: null, cookedAt: null, skippedAt: null, plannedAt: "t" };

  test("in flight: the held value wins over any read", () => {
    const h = makeHolds();
    const before = readMark(h);           // a poll sent before the tap
    holdValue(h, "m1", P);
    expect(applyHoldsToMap({}, h, before)).toEqual({ m1: P });
    expect(applyHoldsToMap({}, h, readMark(h))).toEqual({ m1: P });   // sent after the tap, still in flight
    expect(isHeld(h, "m1")).toBe(true);
  });

  test("THE RACE: a read sent before the write settled, answered after it, does not take the ✓ away", () => {
    const h = makeHolds();
    holdValue(h, "m1", P);
    const mark = readMark(h);              // the poll leaves while the upsert is in flight
    settleHold(h, "m1");                   // the upsert lands
    expect(applyHoldsToMap({}, h, mark)).toEqual({ m1: P });   // the poll answers with no row: ignored
    expect(isHeld(h, "m1")).toBe(true);
  });

  test("a read sent after the settle retires the hold — the server's word stands, whatever it says", () => {
    const h = makeHolds();
    holdValue(h, "m1", P);
    settleHold(h, "m1");
    const mark = readMark(h);
    const server = { m1: { ...P, sortOrder: 7 } };
    expect(applyHoldsToMap(server, h, mark)).toBe(server);
    expect(isHeld(h, "m1")).toBe(false);
    expect(applyHoldsToMap({}, h, mark)).toEqual({});   // even a partner's un-plan, after: not ours to hold
  });

  test("THE LATE STALE READ (the walk's first run): a fresh read retired the hold, then an older read answers — dropped", () => {
    const h = makeHolds();
    holdValue(h, "m1", P);
    const oldMark = readMark(h);           // a poll leaves while the upsert is in flight …
    settleHold(h, "m1");
    const newMark = readMark(h);           // … the fresh read after the upsert landed …
    expect(freshRead(h, newMark)).toBe(true);
    expect(applyHoldsToMap({ m1: P }, h, newMark)).toEqual({ m1: P });
    expect(isHeld(h, "m1")).toBe(false);   // … retires the hold (the server has the row)
    expect(freshRead(h, oldMark)).toBe(false);   // the poll's late answer (no row) is older than the screen: dropped
  });

  test("with no holds every read is fresh (marks never move) — the polls behave as before", () => {
    const h = makeHolds();
    const a = readMark(h), b = readMark(h);
    expect(freshRead(h, b)).toBe(true);
    expect(freshRead(h, a)).toBe(true);
  });

  test("a failed write releases: the next read decides", () => {
    const h = makeHolds();
    holdValue(h, "m1", P);
    const mark = readMark(h);
    releaseHold(h, "m1");
    expect(applyHoldsToMap({}, h, mark)).toEqual({});
  });

  test("other keys are the read's", () => {
    const h = makeHolds();
    holdValue(h, "m1", P);
    const snap = { m2: { ...P, sortOrder: 1 } };
    expect(applyHoldsToMap(snap, h, readMark(h))).toEqual({ m2: snap.m2, m1: P });
    expect(applyHoldsToMap(snap, makeHolds(), 0)).toBe(snap);   // no holds: the same object (no re-render)
  });

  test("lists (meals): the held meal replaces the read's copy, or leads when the read doesn't have it", () => {
    const h = makeHolds();
    const fresh = { id: "new", name: "Tacos", meal_ingredients: [{ catalog_item_id: "c1" }] };
    holdValue(h, "new", fresh);
    const mark = readMark(h);
    const old = [{ id: "a" }, { id: "b" }];
    expect(applyHoldsToList(old, h, mark).map((m) => m.id)).toEqual(["new", "a", "b"]);
    // the read caught the meal row but not its ingredients yet (the insert landed, the ingredients hadn't)
    const half = [{ id: "new", name: "Tacos", meal_ingredients: [] }, { id: "a" }];
    expect(applyHoldsToList(half, h, mark)[0]).toBe(fresh);
    settleHold(h, "new");
    const after = [{ id: "new", name: "Tacos", meal_ingredients: [{ catalog_item_id: "c1", id: "real" }] }];
    expect(applyHoldsToList(after, h, readMark(h))).toBe(after);
  });

  test("provenance, held per meal: an older read can't take its 'On the list' away, other meals' entries stay", () => {
    const h = makeHolds();
    const mine = { c1: { mealId: "m1", name: "Tacos", addCount: 1, status: "pending" } };
    holdValue(h, "m1", mine);
    settleHold(h, "m1");   // the add's RPC answered: the write has landed
    const older = { c9: [{ mealId: "m2", name: "Soup", status: "pending" }] };
    expect(applyHoldsToProvenance(older, h, 0)).toEqual({ c9: older.c9, c1: [mine.c1] });
    // a shared ingredient: both meals' entries
    const shared = { c1: [{ mealId: "m2", name: "Soup" }] };
    expect(applyHoldsToProvenance(shared, h, 0).c1.map((e) => e.mealId)).toEqual(["m2", "m1"]);
    // the read's own stale copy of m1 (an old add_count) is replaced, not doubled
    const dup = { c1: [{ mealId: "m1", addCount: 0 }] };
    expect(applyHoldsToProvenance(dup, h, 0).c1).toEqual([mine.c1]);
    const fresh = { c1: [{ mealId: "m1", addCount: 1, status: "pending" }] };
    expect(applyHoldsToProvenance(fresh, h, readMark(h))).toBe(fresh);
  });
});
