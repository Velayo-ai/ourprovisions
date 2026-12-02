import { applyRemovalHolds } from "./removeHolds";

const rows = [{ id: "r1", catalog_item_id: "c1" }, { id: "r2", catalog_item_id: "c2" }];

test("no holds: the read's rows, as they came", () => {
  expect(applyRemovalHolds(rows, new Map(), "h", 5)).toBe(rows);
});

test("THE GHOST: a removal in flight keeps its row off every read, however old", () => {
  const holds = new Map([["c2", { hhId: "h", busy: true, seq: 3 }]]);
  expect(applyRemovalHolds(rows, holds, "h", 1)).toEqual([rows[0]]);
  expect(applyRemovalHolds(rows, holds, "h", 9)).toEqual([rows[0]]);   // sent later, but the delete is still out
  expect(holds.size).toBe(1);
});

test("settled at 6: a read sent at 4 (before it landed) still carries the row — it stays off", () => {
  const holds = new Map([["c2", { hhId: "h", busy: false, seq: 6 }]]);
  expect(applyRemovalHolds(rows, holds, "h", 4)).toEqual([rows[0]]);
  expect(holds.size).toBe(1);
});

test("a read sent after it settled is the server's word: the hold retires, and a row put back by someone shows", () => {
  const holds = new Map([["c2", { hhId: "h", busy: false, seq: 6 }]]);
  expect(applyRemovalHolds(rows, holds, "h", 6)).toBe(rows);
  expect(holds.size).toBe(0);
});

test("another household's hold neither hides nor retires here", () => {
  const holds = new Map([["c2", { hhId: "other", busy: false, seq: 1 }]]);
  expect(applyRemovalHolds(rows, holds, "h", 9)).toBe(rows);
  expect(holds.size).toBe(1);
});

test("the rendered rows' shape works too (catalogItemId)", () => {
  const shown = [{ id: "r1", catalogItemId: "c1" }];
  const holds = new Map([["c1", { hhId: "h", busy: true, seq: 1 }]]);
  expect(applyRemovalHolds(shown, holds, "h", 0, (r) => r.catalogItemId)).toEqual([]);
});

// 2026-12-02 (qty-burst under load: a − to 0 read 4 3 2 1 5 0): when a removal takes an item's rows off the List, its
// pre:<catalog id> placeholder goes too — with no row the reader falls back to it, and a number left there is older.
test("the hook's dropRowsOf clears the item's pre: placeholder with its rows", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../hooks/useProvisions.js"), "utf8");
  const body = src.slice(src.indexOf("const dropRowsOf = (cid) => {"), src.indexOf("const restoreRows = (taken) => {"));
  expect(body).toMatch(/const pk = preKey\(cid\);/);
  expect(body).toMatch(/delete n\[pk\]/);
});

// 2026-12-02 (sync-order on dev 2fa3089): a removal made while a read awaited its second query was put back by that
// read — the holds are applied again right before the rows are set.
test("the hook applies the holds again right before it sets the rows", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../hooks/useProvisions.js"), "utf8");
  const at = src.indexOf("listRowsRef.current = newListRows;");
  expect(src.slice(at - 400, at)).toMatch(/newListRows = applyRemovalHolds\(newListRows, removeHoldRef\.current, householdId, qtySeqAtStart, \(r\) => r\.catalogItemId\);/);
});
