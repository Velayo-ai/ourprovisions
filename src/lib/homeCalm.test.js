// Calm Home's figures (SPEC_home_calm, prompt cd20625).
import { allViewFigures, calmEventDateLine, calmListLine, calmOpenNames } from "./homeCalm";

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

describe("calmEventDateLine (C6.3)", () => {
  test("countdown and the first day, in caps", () => {
    expect(calmEventDateLine("In 5 days", "2026-12-24")).toBe("IN 5 DAYS · THURSDAY, DEC\u00a024");
    expect(calmEventDateLine("Tomorrow", "2026-12-24")).toBe("TOMORROW · THURSDAY, DEC\u00a024");
  });
  test("under way: the countdown alone", () => {
    expect(calmEventDateLine("Day 2 of 3", "2026-12-24")).toBe("DAY 2 OF 3");
  });
  test("Amendment 2 C1: the month and day never part (a no-break space)", () => {
    expect(calmEventDateLine("In 5 days", "2026-12-27")).toMatch(/DEC\u00a027$/);
    expect(calmEventDateLine("In 5 days", "2026-12-27")).not.toMatch(/DEC 27/);
  });
  test("no countdown: the date alone; no date: the countdown alone", () => {
    expect(calmEventDateLine(null, "2026-12-24")).toBe("THURSDAY, DEC\u00a024");
    expect(calmEventDateLine("Today", null)).toBe("TODAY");
  });
});

// Amendment 2 A (prompt ad59504): the list says one thing — the count (or 1 to 3 names) and the budget in words.
describe("calmListLine — money in words, every row", () => {
  // 17 open, a $100 goal; the whole list is 20 items (3 in the cart), all priced unless said.
  const L = (over = {}) => calmListLine({ open: 17, names: [], cost: 80, priced: 20, items: 20, goal: 100, showPrices: true, ...over });
  test("prices & budget off: no budget words, even while over", () => {
    expect(L({ showPrices: false })).toBe("17 things to get.");
    expect(L({ showPrices: false, cost: 500 })).toBe("17 things to get.");
  });
  test("no goal (null, 0, empty): no budget words", () => {
    expect(L({ goal: null })).toBe("17 things to get.");
    expect(L({ goal: 0 })).toBe("17 things to get.");
    expect(L({ goal: "" })).toBe("17 things to get.");
  });
  test("more than 10 % over: over budget", () => {
    expect(L({ cost: 110.01 })).toBe("17 things to get, over budget.");
    expect(L({ cost: 250 })).toBe("17 things to get, over budget.");
  });
  test("exactly 10 % over, and anything over up to it: slightly over budget", () => {
    expect(L({ cost: 110 })).toBe("17 things to get, slightly over budget.");
    expect(L({ cost: 100.01 })).toBe("17 things to get, slightly over budget.");
    expect(L({ cost: 0.1 + 0.2 + 109.7 })).toBe("17 things to get, slightly over budget.");   // float noise doesn't tip it
  });
  test("over is judged on the known prices, however many are priced", () => {
    expect(L({ cost: 113, priced: 5 })).toBe("17 things to get, over budget.");
    expect(L({ cost: 104, priced: 5 })).toBe("17 things to get, slightly over budget.");
  });
  test("every item priced, at or under the goal: all in budget", () => {
    expect(L()).toBe("17 things to get, all in budget.");
    expect(L({ cost: 100 })).toBe("17 things to get, all in budget.");
  });
  test("a goal with some items unpriced, not over: no budget words", () => {
    expect(L({ priced: 19 })).toBe("17 things to get.");
    expect(L({ priced: 0, cost: 0 })).toBe("17 things to get.");
  });
  test("the count is what's still to get; the words judge the whole list", () => {
    expect(L({ open: 1, names: [] })).toBe("1 thing to get, all in budget.");
    expect(L({ open: 4, names: [] })).toBe("4 things to get, all in budget.");
  });
  test("1, 2 and 3 items: the names in place of the count, the same endings", () => {
    expect(L({ open: 1, names: ["Apples"] })).toBe("Apples, all in budget.");
    expect(L({ open: 2, names: ["Apples", "carrots"] })).toBe("Apples and carrots, all in budget.");
    expect(L({ open: 3, names: ["Apples", "carrots", "milk"], cost: 105 })).toBe("Apples, carrots and milk, slightly over budget.");
    expect(L({ open: 2, names: ["Apples", "carrots"], showPrices: false })).toBe("Apples and carrots.");
    expect(L({ open: 2, names: ["Apples", "carrots"], priced: 19 })).toBe("Apples and carrots.");
  });
  test("an item someone typed keeps its casing, first word included", () => {
    expect(L({ open: 2, names: ["iPhone cable", "milk"] })).toBe("iPhone cable and milk, all in budget.");
  });
  test("never a dollar figure", () => {
    for (const cost of [0, 50, 100, 104, 110, 111, 999]) for (const priced of [0, 10, 20])
      expect(L({ cost, priced })).not.toMatch(/\$|\d+\.\d|%/);
  });
  test("nothing open: null (\"All 17 in the cart\" keeps its words)", () => {
    expect(calmListLine({ open: 0 })).toBeNull();
    expect(calmListLine()).toBeNull();
  });
});

describe("calmOpenNames — 1 to 3 names, newest first", () => {
  let t = 0;
  const at = () => new Date(Date.UTC(2026, 11, 22, 8, 0, t++)).toISOString();   // each call newer than the last
  const row = (name, over = {}) => ({ id: `h-${name}`, catalogItemId: `c-${name}`, name, quantity: 1, addedAt: at(), ...over });
  const evRow = (ev, name, over = {}) => ({ id: `e-${ev}-${name}`, householdId: ev, catalogItemId: `c-${name}`, name, quantity: 1, status: "active", ...over });
  test("newest first; catalog names lower case after the first word", () => {
    expect(calmOpenNames({ homeRows: [row("Carrots"), row("Apples")] })).toEqual(["Apples", "carrots"]);
    expect(calmOpenNames({ homeRows: [row("Milk"), row("Carrots"), row("Apples")] })).toEqual(["Apples", "carrots", "milk"]);
  });
  test("an item someone typed keeps its casing wherever it falls", () => {
    const typed = new Set(["iPhone cable", "Grandma's Jam"]);
    const isTyped = (n) => typed.has(n);
    expect(calmOpenNames({ homeRows: [row("Grandma's Jam"), row("Apples")], isTyped })).toEqual(["Apples", "Grandma's Jam"]);
    expect(calmOpenNames({ homeRows: [row("Apples"), row("iPhone cable")], isTyped })).toEqual(["iPhone cable", "apples"]);
  });
  test("checked and zero rows are left out", () => {
    const r = [row("Milk"), row("Eggs"), row("Salt", { quantity: 0 })];
    expect(calmOpenNames({ homeRows: r, checkedHome: { "h-Milk": true } })).toEqual(["Eggs"]);
  });
  test("a hosted event's rows count, a shared item once; other households' don't", () => {
    const home = [row("Milk")];
    const ev = [evRow("ev1", "Milk"), evRow("ev1", "Ham"), evRow("other", "Jam")];
    expect(calmOpenNames({ homeRows: home, eventRows: ev, hostedIds: ["ev1"] })).toEqual(["Milk", "ham"]);
    expect(calmOpenNames({ homeRows: home, eventRows: ev.map((r) => (r.name === "Ham" ? { ...r, status: "bought" } : r)), hostedIds: ["ev1"] })).toEqual(["Milk"]);
  });
});
