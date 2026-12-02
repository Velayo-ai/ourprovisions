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
