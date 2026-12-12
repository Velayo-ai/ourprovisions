import { stepLine, shownQty, closePlan, removeAllPlan, shownTotal, removedToast } from "./itemDetails";

const home = { listItemId: "h1", qty: 1, eventHouseholdId: null };
const ev = { listItemId: "e1", qty: 2, eventHouseholdId: "ev", eventName: "Christmas Eve" };
const lines = [home, ev];

describe("the item details: a line's picker and the pending zero", () => {
  test("a step above 1 saves at once, nothing marked", () => {
    expect(stepLine({}, ev, -1)).toEqual({ zero: {}, send: -1 });
    expect(stepLine({}, ev, 1)).toEqual({ zero: {}, send: 1 });
  });
  test("− at 1 marks the line 0 and sends nothing (nothing is deleted while the sheet is open)", () => {
    const r = stepLine({}, home, -1);
    expect(r).toEqual({ zero: { h1: true }, send: 0 });
    expect(shownQty(r.zero, home)).toBe(0);
  });
  test("0, then raised again before close: unmarked, nothing sent, and no delete on close", () => {
    const z = stepLine({}, home, -1).zero;
    const up = stepLine(z, home, 1);
    expect(up).toEqual({ zero: {}, send: 0 });
    expect(shownQty(up.zero, home)).toBe(1);
    expect(closePlan(lines, up.zero)).toEqual([]);
  });
  test("− at 0 does nothing", () => {
    expect(stepLine({ h1: true }, home, -1)).toEqual({ zero: { h1: true }, send: 0 });
  });
  test("0 on one list: only that list's row goes on close", () => {
    let z = stepLine({}, ev, -1).zero; expect(z).toEqual({});                  // 2 → 1 is a save
    z = stepLine(z, { ...ev, qty: 1 }, -1).zero;                              // 1 → 0 marks it
    expect(closePlan(lines, z).map((l) => l.listItemId)).toEqual(["e1"]);
    expect(shownTotal(lines, z)).toBe(1);
    expect(removedToast("Apples", closePlan(lines, z), lines, "Madbury")).toBe("Apples removed from Christmas Eve");
  });
  test("0 on both: both rows go on close, and the toast says the item is removed", () => {
    const z = { h1: true, e1: true };
    expect(closePlan(lines, z)).toEqual(lines);
    expect(shownTotal(lines, z)).toBe(0);
    expect(removedToast("Apples", closePlan(lines, z), lines, "Madbury")).toBe("Apples removed");
  });
  test("Remove: every line, whatever the pickers show", () => {
    expect(removeAllPlan(lines)).toEqual(lines);
    expect(removedToast("Apples", removeAllPlan(lines), lines)).toBe("Apples removed");
  });
  test("the home line zeroed alone names the home list; nothing zeroed, no toast", () => {
    expect(removedToast("Apples", [home], lines, "Madbury")).toBe("Apples removed from Madbury");
    expect(removedToast("Apples", [], lines)).toBe(null);
  });
  test("a single event row (one line): its 0 or Remove takes the item off, \"Apple removed\"", () => {
    const one = [{ listItemId: "s1", qty: 1, eventHouseholdId: "ev", eventName: "Christmas Eve" }];
    const z = stepLine({}, one[0], -1).zero;
    expect(removedToast("Apple", closePlan(one, z), one)).toBe("Apple removed");
  });
});
