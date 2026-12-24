// Adds that wait for a Wrap up (SPEC_one_wrap_up U6, U14), and what a household switch keeps (U5).
// Run: CI=true npx react-scripts test --watchAll=false src/lib/heldAdds
import { cleanHeld, holdsAdd, putHeldAdd, mealItems, readHeldAdds, writeHeldAdds, restampAfter } from "./heldAdds";
import { applyAskOverlay, planFlushStep, synthKey } from "./askQueue";
import { clearCheckStorage, discardForeign, waitingPlaces, wrapOver, makeQueuedWrap, readWrap, writeWrap, writeQueue, readQueue, WRAP_PREFIX, wrapKey } from "./checkQueue";

const T = (s) => `2026-12-24T10:00:${String(s).padStart(2, "0")}.000Z`;
const mem = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const milk = { id: "c1", name: "Milk", category: "Dairy" };
const over = { tapAt: T(20), cids: new Set(["c1"]), hideIds: ["a"], own: true };
const meal = cleanHeld({ kind: "meal", runId: "m1", tapAt: T(25), mealId: "meal", name: "Tacos", servings: 2, items: [{ ...milk, qty: 1 }, { id: "c2", name: "Beef", qty: 2 }] });

describe("what waits", () => {
  test("an item of the finished trip, or one already waiting; anything else goes straight away", () => {
    expect(holdsAdd(null, [], "c1")).toBe(false);
    expect(holdsAdd(over, [], "c1")).toBe(true);
    expect(holdsAdd(over, [], "c2")).toBe(false);
    expect(holdsAdd(over, [meal], "c2")).toBe(true);
  });
  test("taps add up in one entry; back to nothing, it goes", () => {
    let r = putHeldAdd([], { item: milk, delta: 1, tapAt: T(21), runId: "r1" });
    r = putHeldAdd(r.list, { item: milk, delta: 2, tapAt: T(22), runId: "r2" });
    expect(r.list).toHaveLength(1);
    expect(r.list[0]).toMatchObject({ runId: "r1", items: [{ qty: 3 }] });
    expect(putHeldAdd(r.list, { item: milk, delta: -3, tapAt: T(23), runId: "r3" })).toEqual({ list: [], dropped: "r1" });
  });
  test("one already sent is never changed: the next tap is its own entry", () => {
    const sent = cleanHeld({ kind: "add", runId: "r1", tapAt: T(21), items: [{ ...milk, qty: 1 }], sent: true });
    expect(putHeldAdd([sent], { item: milk, delta: 1, tapAt: T(22), runId: "r2" }).list.map((e) => e.runId)).toEqual(["r1", "r2"]);
  });
  test("a meal's items: on hand left out unless included; the server's rounding", () => {
    const ing = [{ catalog_item_id: "c1", quantity_per_serving: 0.5, on_hand: true, catalog_items: milk }, { catalog_item_id: "c2", quantity_per_serving: 0.1, on_hand: false, catalog_items: { name: "Beef" } }];
    expect(mealItems(ing, 4, []).map((i) => [i.id, i.qty])).toEqual([["c2", 1]]);
    expect(mealItems(ing, 4, ["c1"]).map((i) => [i.id, i.qty])).toEqual([["c1", 2], ["c2", 1]]);
  });
  test("saved on the phone and read back the same; a broken entry is dropped", () => {
    const s = mem();
    writeHeldAdds("k", "H", [meal], s);
    expect(readHeldAdds("k", "H", s)).toEqual([meal]);
    s.setItem("op_held_adds:k:H", JSON.stringify([{ kind: "add" }, meal]));
    expect(readHeldAdds("k", "H", s)).toEqual([meal]);
  });
});

describe("on screen and in the flush", () => {
  test("drawn with its own quantity, on a row of its own; stepped to nothing, not drawn", () => {
    const drawn = applyAskOverlay({ rows: [], quantities: {}, checked: {}, checkEntries: {}, landings: [meal] });
    expect(drawn.rows.map((r) => [r.name, drawn.quantities[r.id]])).toEqual([["Milk", 1], ["Beef", 2]]);
    const less = putHeldAdd([meal], { item: milk, delta: -1, tapAt: T(26), runId: "r1" }).list;
    expect(applyAskOverlay({ rows: [], quantities: {}, checked: {}, checkEntries: {}, landings: less }).rows.map((r) => r.name)).toEqual(["Beef"]);
  });
  test("the Wrap up goes first, then the held add, then a check of it", () => {
    const wrap = { tapAt: T(20), dropIds: [], hideIds: ["a"] };
    const entries = { [synthKey("m1", "c1")]: { want: true, tapAt: T(30) } };
    expect(planFlushStep(entries, [meal], wrap).boundary.kind).toBe("wrap");
    const next = planFlushStep(entries, [meal], null);
    expect(next.boundary.entry.runId).toBe("m1");
    expect(next.send).toEqual([]);
  });
  test("a check made before the add landed moves to just after the new row's stamp", () => {
    expect(restampAfter({ row: { want: true, tapAt: T(30) } }, { row: T(40) }).row.tapAt).toBe("2026-12-24T10:00:40.001Z");
    expect(restampAfter({ row: { want: true, tapAt: T(50) } }, { row: T(40) }).row.tapAt).toBe(T(50));
  });
});

describe("a switch keeps a waiting place; sign-out clears it all", () => {
  const start = () => {
    const s = mem();
    writeWrap("k", "H", { tapAt: T(20), dropIds: [], hideIds: ["a"], eventIds: ["E"], eventHideIds: ["x"], eventHideCids: { E: ["c9"] } }, s);
    writeQueue("k", "H", { a: { want: true, tapAt: T(10) } }, s);
    writeQueue("k", "Q", { q: { want: true, tapAt: T(10) } }, s);
    return s;
  };
  test("switch: the Wrap up and its checks stay, another place's queue goes as before", () => {
    const s = start();
    clearCheckStorage(s, { keepWaitingFor: "k" });
    expect(readWrap("k", "H", s)).not.toBeNull();
    expect(Object.keys(readQueue("k", "H", s))).toEqual(["a"]);
    expect(readQueue("k", "Q", s)).toEqual({});
    discardForeign("k", "OTHER", s);
    expect(waitingPlaces("k", s)).toEqual(["H"]);
  });
  test("another person on the phone, or sign-out: nothing stays", () => {
    const a = start(); discardForeign("someone", "H", a); expect(a.length).toBe(0);
    const b = start(); clearCheckStorage(b); expect(b.length).toBe(0);
  });
  test("an event opened as its own place is under the home's Wrap up until its list has closed", () => {
    const s = start();
    expect(wrapOver("k", "E", null, s)).toMatchObject({ tapAt: T(20), hideIds: ["x"], own: false });
    writeWrap("k", "H", { ...readWrap("k", "H", s), progress: { E: { done: true } } }, s);
    expect(wrapOver("k", "E", null, s)).toBeNull();
  });
  test("rollback: the build before this one finds the Wrap up under the same key, in the shape it reads", () => {
    const s = mem();
    writeWrap("k", "H", makeQueuedWrap({ tapAt: T(20), rows: [{ id: "a", catalogItemId: "c1" }, { id: "b", quantity: 2 }], checked: { a: true }, rollIds: [], quantities: { b: 3 } }), s);
    expect(wrapKey("k", "H")).toBe(`${WRAP_PREFIX}k:H`);
    expect(JSON.parse(s.getItem(wrapKey("k", "H")))).toMatchObject({ tapAt: T(20), dropIds: ["b"], hideIds: ["a", "b"], dropQty: { b: 3 }, hideCids: ["c1"] });
  });
});
