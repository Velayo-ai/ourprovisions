// Calm Home's figures (SPEC_home_calm, prompt cd20625).
import { allViewFigures, calmBudgetLine, calmEventDateLine, calmListHeadline, eventName } from "./homeCalm";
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

// Amendment 1 A (prompt 08f41ad): the list's headline, every row and every rule.
describe("calmListHeadline — what the shop is for", () => {
  let t = 0;
  const at = () => new Date(Date.UTC(2026, 11, 22, 8, 0, t++)).toISOString();   // each call newer than the last
  const row = (name, over = {}) => ({ id: `h-${name}`, catalogItemId: `c-${name}`, name, quantity: 1, addedAt: at(), ...over });
  const evRow = (ev, name, over = {}) => ({ id: `e-${ev}-${name}`, householdId: ev, catalogItemId: `c-${name}`, name, quantity: 1, status: "active", ...over });
  const house = (names) => names.map((n) => row(n));
  const XMAS = { id: "ev1", name: "Christmas Eve 2026", startsOn: "2026-12-24" };
  const NYE = { id: "ev2", name: "New Year's Eve", startsOn: "2026-12-31" };
  const BDAY = { id: "ev3", name: "Ana's birthday", startsOn: "2027-01-09" };
  const M1 = { id: "m1", name: "Lemon chicken" }, M2 = { id: "m2", name: "tacos" }, M3 = { id: "m3", name: "Dal" };
  const fromMeal = (rows, mealId) => Object.fromEntries(rows.map((r) => [r.catalogItemId, [{ mealId }]]));

  test("nothing open: null (the card's own words take over)", () => {
    expect(calmListHeadline({})).toBeNull();
    const r = house(["Milk"]);
    expect(calmListHeadline({ homeRows: r, checkedHome: { [r[0].id]: true } })).toBeNull();
  });
  test("1 to 3: name them, newest added first, the sentence's first letter capitalised, casing as typed", () => {
    expect(calmListHeadline({ homeRows: [row("milk")] })).toBe("Just milk.");
    expect(calmListHeadline({ homeRows: [row("eggs"), row("milk")] })).toBe("Milk and eggs.");
    expect(calmListHeadline({ homeRows: [row("bread"), row("eggs"), row("Milk")] })).toBe("Milk, eggs and bread.");
    expect(calmListHeadline({ homeRows: [row("iPhone cable")] })).toBe("Just iPhone cable.");
    expect(calmListHeadline({ homeRows: [row("iPhone cable"), row("Milk")] })).toBe("Milk and iPhone cable.");
  });
  test("1 to 3 wins over the sources: an item for an event is still named", () => {
    expect(calmListHeadline({ homeRows: [], eventRows: [evRow("ev1", "Ham")], events: [XMAS] })).toBe("Just Ham.");
  });
  test("checked items and zero rows don't count", () => {
    const r = house(["Milk", "Eggs", "Bread"]);
    expect(calmListHeadline({ homeRows: [...r, row("Salt", { quantity: 0 })], checkedHome: { [r[2].id]: true } })).toBe("Eggs and Milk.");
  });
  test("4+, none for an event or a meal: the newest three and the rest counted", () => {
    const names = ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11", "a12", "a13", "a14", "bread", "eggs", "milk"];
    expect(calmListHeadline({ homeRows: house(names) })).toBe("Milk, eggs, bread and 14 more.");
    expect(calmListHeadline({ homeRows: house(["d", "c", "b", "a"]) })).toBe("A, b, c and 1 more.");
  });
  test("4+, an event and a meal and the house", () => {
    const meal = house(["Chicken breast", "Lemons"]);
    const homeRows = [...house(["Milk", "Eggs"]), ...meal];
    const eventRows = [evRow("ev1", "Ham"), evRow("ev1", "Rolls")];
    expect(calmListHeadline({ homeRows, eventRows, events: [XMAS], meals: [M1], provenance: fromMeal(meal, "m1") }))
      .toBe("For Christmas Eve, Lemon chicken and the house.");
  });
  test("a source with nothing open is left out — the house too", () => {
    const meal = house(["Chicken breast", "Lemons"]);
    expect(calmListHeadline({ homeRows: meal, eventRows: [evRow("ev1", "Ham"), evRow("ev1", "Rolls")], events: [XMAS], meals: [M1], provenance: fromMeal(meal, "m1") }))
      .toBe("For Christmas Eve and Lemon chicken.");
    // the event's items all bought: the event drops out
    const homeRows = [...house(["Milk", "Eggs", "Bread"]), ...meal];
    expect(calmListHeadline({ homeRows, eventRows: [evRow("ev1", "Ham", { status: "bought" })], events: [XMAS], meals: [M1], provenance: fromMeal(meal, "m1") }))
      .toBe("For Lemon chicken and the house.");
  });
  test("an item for two sources counts for the first: a shared home + event item is the event's, a meal item on an event too", () => {
    const meal = [row("Lemons")];
    const homeRows = [...meal, ...house(["Milk", "Eggs", "Bread"])];
    // Lemons is on the home list for the meal AND on the event: one item, the event's — the meal has nothing else open
    const eventRows = [evRow("ev1", "Lemons")];
    expect(calmListHeadline({ homeRows, eventRows, events: [XMAS], meals: [M1], provenance: fromMeal(meal, "m1") }))
      .toBe("For Christmas Eve and the house.");
    // an item linked to two meals counts for the first in board order
    const both = [row("Garlic")];
    expect(calmListHeadline({ homeRows: [...both, ...house(["Milk", "Eggs", "Bread"])], meals: [M2, M1],
      provenance: { "c-Garlic": [{ mealId: "m1" }, { mealId: "m2" }] } })).toBe("For tacos and the house.".replace(/^f/, "F"));
  });
  test("meals with no event: one or two named (board order), three or more counted", () => {
    const a = [row("x1")], b = [row("x2")], c = [row("x3")];
    const homeRows = [...a, ...b, ...c, ...house(["Milk"])];
    const prov = { ...fromMeal(a, "m1"), ...fromMeal(b, "m2"), ...fromMeal(c, "m3") };
    expect(calmListHeadline({ homeRows, meals: [M2, M1], provenance: { ...fromMeal(a, "m1"), ...fromMeal(b, "m2") } })).toBe("For tacos, Lemon chicken and the house.");
    expect(calmListHeadline({ homeRows, meals: [M1, M2, M3], provenance: prov })).toBe("For 3 meals and the house.");
    expect(calmListHeadline({ homeRows: [...a, ...b, ...c, row("x4")], meals: [M1, M2, M3], provenance: { ...prov, ...fromMeal([{ catalogItemId: "c-x4" }], "m1") } }))
      .toBe("For 3 meals.");
  });
  test("one event beside two or more meals: the meals counted", () => {
    const a = [row("x1")], b = [row("x2")];
    const homeRows = [...a, ...b, row("Milk")];
    expect(calmListHeadline({ homeRows, eventRows: [evRow("ev1", "Ham")], events: [XMAS], meals: [M1, M2], provenance: { ...fromMeal(a, "m1"), ...fromMeal(b, "m2") } }))
      .toBe("For Christmas Eve, 2 meals and the house.");
  });
  test("two or more events: the soonest named, the rest counted, the meals fold into the house", () => {
    const a = [row("x1")];
    const eventRows = [evRow("ev2", "Champagne"), evRow("ev1", "Ham"), evRow("ev3", "Cake")];
    expect(calmListHeadline({ homeRows: [...a], eventRows, events: [BDAY, NYE, XMAS], meals: [M1], provenance: fromMeal(a, "m1") }))
      .toBe("For Christmas Eve, 2 more events and the house.");
    expect(calmListHeadline({ homeRows: [], eventRows: [...eventRows.slice(0, 2), evRow("ev1", "Rolls"), evRow("ev2", "Ice")], events: [NYE, XMAS] }))
      .toBe("For Christmas Eve and 1 more event.");
  });
  test("an event not hosted here is not counted", () => {
    expect(calmListHeadline({ homeRows: house(["a", "b", "c"]), eventRows: [evRow("other", "Jam")], events: [XMAS] })).toBe("C, b and a.");
  });
  test("eventName drops a trailing year only", () => {
    expect(eventName("Christmas Eve 2026")).toBe("Christmas Eve");
    expect(eventName("Christmas Eve")).toBe("Christmas Eve");
    expect(eventName("2026")).toBe("2026");
    expect(eventName("Class of 2026 reunion")).toBe("Class of 2026 reunion");
  });
});
