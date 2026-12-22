// Calm Home's figures (SPEC_home_calm, prompt cd20625).
import { allViewFigures, calmBudgetLine, calmEventDateLine } from "./homeCalm";
import { budgetLine } from "./budgetLine";

const HOME = [
  { id: "h1", catalogItemId: "c-milk", name: "Milk", quantity: 1, price: 4 },
  { id: "h2", catalogItemId: "c-eggs", name: "Eggs", quantity: 2, price: 3 },
  { id: "h3", catalogItemId: "c-salt", name: "Salt", quantity: 0, price: 1 },        // a zero row is not on the list
];
const EVENT = [
  { id: "e1", householdId: "ev1", catalogItemId: "c-milk", name: "Milk", quantity: 2, price: 4, status: "active" },   // merges with h1
  { id: "e2", householdId: "ev1", catalogItemId: "c-ham", name: "Ham", quantity: 1, price: 0, status: "bought" },
  { id: "x1", householdId: "other", catalogItemId: "c-jam", name: "Jam", quantity: 1, price: 2, status: "active" },  // not hosted here
];

describe("allViewFigures — the List's All view, whichever pill is picked", () => {
  test("home rows only: counts, cost and priced", () => {
    expect(allViewFigures({ homeRows: HOME, checkedHome: { h2: true } }))
      .toEqual({ total: 2, open: 1, checked: 1, cost: 10, priced: 2 });
  });
  test("with a hosted event: the same item is one row, other households are left out", () => {
    const f = allViewFigures({ homeRows: HOME, eventRows: EVENT, hostedIds: ["ev1"], checkedHome: {} });
    // Milk (merged h1 + e1), Eggs, Ham → 3 rows; Ham is bought; Ham has no price.
    expect(f).toEqual({ total: 3, open: 2, checked: 1, cost: 4 + 6 + 8, priced: 2 });
  });
  test("a merged row is checked only when every part is", () => {
    const half = allViewFigures({ homeRows: HOME, eventRows: EVENT, hostedIds: ["ev1"], checkedHome: { h1: true } });
    expect(half.checked).toBe(1);   // Ham only
    const both = allViewFigures({ homeRows: HOME, eventRows: EVENT.map((r) => (r.id === "e1" ? { ...r, status: "bought" } : r)), hostedIds: ["ev1"], checkedHome: { h1: true } });
    expect(both.checked).toBe(2);
  });
  test("an event's pill on the List doesn't move Home: the figures take no filter at all", () => {
    // Home is fed the same rows whatever the List shows; the pill only narrows what the List draws.
    const args = { homeRows: HOME, eventRows: EVENT, hostedIds: ["ev1"], checkedHome: {} };
    expect(allViewFigures.length).toBeLessThanOrEqual(1);
    expect(allViewFigures(args)).toEqual(allViewFigures({ ...args }));
  });
  test("nothing at all", () => {
    expect(allViewFigures()).toEqual({ total: 0, open: 0, checked: 0, cost: 0, priced: 0 });
  });
});

describe("calmBudgetLine (SPEC_budget_line B8)", () => {
  const at = (total, priced, items, goal) => calmBudgetLine(budgetLine({ total, priced, items, goal }));
  test("established: the amount, of the goal, to spare", () => {
    expect(at(112, 13, 13, 150)).toEqual({ amount: "~$112", after: "of $150", right: { text: "$38 to spare", tone: "spare" } });
  });
  test("over: the amount, of the goal, over", () => {
    expect(at(163, 13, 13, 150)).toEqual({ amount: "~$163", after: "of $150", right: { text: "$13 over", tone: "over" } });
  });
  test("learning: the amount so far, nothing after", () => {
    expect(at(86, 9, 13, 150)).toEqual({ amount: "~$86", after: "so far", right: null });
  });
  test("starting, no goal, or no items: nothing", () => {
    expect(at(20, 2, 13, 150)).toBeNull();
    expect(at(112, 13, 13, null)).toBeNull();
    expect(at(0, 0, 0, 150)).toBeNull();
    expect(calmBudgetLine(null)).toBeNull();
  });
});

describe("calmEventDateLine (C6.3)", () => {
  test("countdown and the first day, in caps", () => {
    expect(calmEventDateLine("In 5 days", "2026-12-24")).toBe("IN 5 DAYS · THURSDAY, DEC 24");
    expect(calmEventDateLine("Tomorrow", "2026-12-24")).toBe("TOMORROW · THURSDAY, DEC 24");
  });
  test("under way: the countdown alone", () => {
    expect(calmEventDateLine("Day 2 of 3", "2026-12-24")).toBe("DAY 2 OF 3");
  });
  test("no countdown: the date alone; no date: the countdown alone", () => {
    expect(calmEventDateLine(null, "2026-12-24")).toBe("THURSDAY, DEC 24");
    expect(calmEventDateLine("Today", null)).toBe("TODAY");
  });
});
