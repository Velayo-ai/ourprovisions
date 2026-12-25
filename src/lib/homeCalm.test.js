// Calm Home's figures (SPEC_home_calm, prompt cd20625).
import { allViewFigures, calmEventDateLine, calmEventShare, calmLineShowsCount, calmListLine, calmOpenNames, calmShoppedLine } from "./homeCalm";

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

describe("Coming up's share of the list's number (Dan 2026-12-23)", () => {
  test("calmLineShowsCount: a number unless 1 to 3 open with their names; nothing open, no number", () => {
    expect(calmLineShowsCount(17, [])).toBe(true);
    expect(calmLineShowsCount(4, ["a", "b", "c", "d"])).toBe(true);
    expect(calmLineShowsCount(3, ["a", "b", "c"])).toBe(false);
    expect(calmLineShowsCount(1, ["a"])).toBe(false);
    expect(calmLineShowsCount(2, ["a"])).toBe(true);   // names not all known: the count
    expect(calmLineShowsCount(0, [])).toBe(false);
    expect(calmListLine({ open: 3, names: ["Apples", "bread", "milk"] })).toBe("Apples, bread and milk.");
    expect(calmListLine({ open: 17, names: [] })).toBe("17 things to get.");
  });
  test("counted: \"{n} of those {total}\", all of them \"All {n} are for this\"", () => {
    expect(calmEventShare({ counted: true, eventOpen: 3, listCount: 17 })).toBe("3 of those 17");
    expect(calmEventShare({ counted: true, eventOpen: 1, listCount: 17 })).toBe("1 of those 17");
    expect(calmEventShare({ counted: true, eventOpen: 17, listCount: 17 })).toBe("All 17 are for this");
  });
  test("today's words (null): not counted, names on the line, nothing open, or a count that doesn't fit", () => {
    expect(calmEventShare({ counted: false, eventOpen: 3, listCount: 17 })).toBeNull();
    expect(calmEventShare({ counted: true, eventOpen: 3, listCount: null })).toBeNull();
    expect(calmEventShare({ counted: true, eventOpen: 0, listCount: 17 })).toBeNull();
    expect(calmEventShare({ counted: true, eventOpen: 18, listCount: 17 })).toBeNull();
    expect(calmEventShare()).toBeNull();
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
  test("a catalog item that comes first keeps only its first letter capital", () => {
    expect(calmOpenNames({ homeRows: [row("Bell Peppers")] })).toEqual(["Bell peppers"]);
    expect(calmOpenNames({ homeRows: [row("Olive Oil"), row("Half-and-Half")] })).toEqual(["Half-and-half", "olive oil"]);
    expect(calmListLine({ open: 1, names: calmOpenNames({ homeRows: [row("Bell Peppers")] }) })).toMatch(/^Bell peppers\b/);
  });
  test("words in all capitals, or mixing capitals and digits, are left alone wherever they fall", () => {
    expect(calmOpenNames({ homeRows: [row("BBQ Sauce")] })).toEqual(["BBQ sauce"]);
    expect(calmOpenNames({ homeRows: [row("7UP Zero"), row("BBQ Sauce"), row("Bell Peppers")] })).toEqual(["Bell peppers", "BBQ sauce", "7UP zero"]);
    expect(calmOpenNames({ homeRows: [row("V8 Juice"), row("Baker's Yeast"), row("M&M's")] })).toEqual(["M&M's", "baker's yeast", "V8 juice"]);
  });
  test("an item someone typed keeps its casing wherever it falls", () => {
    const typed = new Set(["iPhone cable", "Grandma's Jam"]);
    const isTyped = (n) => typed.has(n);
    expect(calmOpenNames({ homeRows: [row("Grandma's Jam"), row("Apples")], isTyped })).toEqual(["Apples", "Grandma's Jam"]);
    expect(calmOpenNames({ homeRows: [row("Apples"), row("iPhone cable")], isTyped })).toEqual(["iPhone cable", "apples"]);
    expect(calmOpenNames({ homeRows: [row("Sour Gummy Bears"), row("Aunt Jo's BBQ Rub")], isTyped: () => true })).toEqual(["Aunt Jo's BBQ Rub", "Sour Gummy Bears"]);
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

// SPEC_home_calm Amendment 3 (Dan 2026-12-23): Home is the front door.
describe("Amendment 3 A — where the app opens", () => {
  const { addressNamesDoor, calmLanding, calmReturnsHome, isOwnHashState, OWN_HASH_STATE, CALM_RETURN_HOME_MS } = require("./homeCalm");
  test("rule 1: a link, bookmark or typed hash names its door; the app's own leftover hash doesn't, but a manual reload may stay", () => {
    expect(addressNamesDoor({ hashView: "plan", ownHash: false, navType: "navigate" })).toBe(true);    // a link / bookmark
    expect(addressNamesDoor({ hashView: "list", ownHash: true, navType: "navigate" })).toBe(false);    // reopened tab
    expect(addressNamesDoor({ hashView: "list", ownHash: true, navType: "back_forward" })).toBe(false); // restored tab
    expect(addressNamesDoor({ hashView: "list", ownHash: true, navType: "reload" })).toBe(true);       // manual reload
    expect(addressNamesDoor({ hashView: null, ownHash: false })).toBe(false);
    expect(isOwnHashState(OWN_HASH_STATE)).toBe(true);
    expect(isOwnHashState(null)).toBe(false);
    expect(isOwnHashState({ other: 1 })).toBe(false);
  });
  const base = { link: false, listReady: true, sessionKnown: true, ownTrip: false, unbought: 17, splashGone: false };
  test("rule 2: this person's trip under way → List", () => {
    expect(calmLanding({ ...base, ownTrip: true })).toBe("list");
  });
  test("rule 3: any other new open → Home, whatever is on the list", () => {
    expect(calmLanding(base)).toBe("home");
    expect(calmLanding({ ...base, unbought: 0 })).toBe("home");
  });
  test("another member's trip, or items they checked, don't count (ownTrip is this person's own session only)", () => {
    expect(calmLanding({ ...base, ownTrip: false, unbought: 3 })).toBe("home");
  });
  test("the session read arriving late: wait while the splash is up; once it's gone, Home and stay", () => {
    expect(calmLanding({ ...base, sessionKnown: false })).toBeNull();
    expect(calmLanding({ ...base, sessionKnown: false, splashGone: true })).toBe("home");
    expect(calmLanding({ ...base, listReady: false, sessionKnown: false })).toBeNull();
    expect(calmLanding({ ...base, listReady: false, sessionKnown: false, splashGone: true })).toBe("home");
  });
  test("an invite or shared recipe link lands as today (D4a)", () => {
    expect(calmLanding({ ...base, link: true, unbought: 2 })).toBe("list");
    expect(calmLanding({ ...base, link: true, unbought: 0 })).toBe("home");
    expect(calmLanding({ ...base, link: true, listReady: false })).toBeNull();
    expect(calmLanding({ ...base, link: true, listReady: false, splashGone: true })).toBe("home");
  });
  const MIN = 60 * 1000;
  test("coming back: 59 minutes stays, 60 and 61 go Home", () => {
    expect(CALM_RETURN_HOME_MS).toBe(60 * MIN);
    expect(calmReturnsHome({ away: 59 * MIN })).toBe(false);
    expect(calmReturnsHome({ away: 60 * MIN })).toBe(true);
    expect(calmReturnsHome({ away: 61 * MIN })).toBe(true);
  });
  test("coming back: nothing moves during a trip, under a sheet / modal / picker, in a recipe edit, or with typed text", () => {
    const away = 61 * MIN;
    expect(calmReturnsHome({ away, ownTrip: true })).toBe(false);
    expect(calmReturnsHome({ away, overlayOpen: true })).toBe(false);
    expect(calmReturnsHome({ away, editingRecipe: true })).toBe(false);
    expect(calmReturnsHome({ away, unsavedText: true })).toBe(false);
  });
});

describe("Amendment 3 C — the wordmark setting on calm Home", () => {
  const { wordmarkLook } = require("./homeCalm");
  const px = (l) => parseFloat(l.fontSize);
  test("calm: Large is today's Small in size and band (28 px, the 16 px band) at full opacity; Small 20 px; Hidden none", () => {
    expect(wordmarkLook("large", { calm: true })).toEqual({ ...wordmarkLook("small", { calm: false }), opacity: 1 });
    expect(wordmarkLook("small", { calm: true })).toEqual({ fontSize: "20px", opacity: 1, padding: "16px 16px", weight: 700 });
    expect(wordmarkLook("hidden", { calm: true })).toBeNull();
    expect(px(wordmarkLook("small", { calm: true }))).toBeLessThan(px(wordmarkLook("large", { calm: true })));
    expect(px(wordmarkLook("large", { calm: true }))).toBeLessThan(30);   // the greeting stays the largest line
  });
  test("calm: full opacity with or without a header photo, banner and preview; flag off keeps Small's 0.8 (Dan 2026-12-23)", () => {
    for (const setting of ["large", "small"]) {
      expect(wordmarkLook(setting, { calm: true }).opacity).toBe(1);
      expect(wordmarkLook(setting, { calm: true, preview: true }).opacity).toBe(1);
    }
    expect(wordmarkLook("small").opacity).toBe(0.8);
    expect(wordmarkLook("small", { preview: true }).opacity).toBe(0.8);
    expect(wordmarkLook("hidden", { calm: true })).toBeNull();
  });
  test("flag off: 42 / 28 / hidden, unchanged", () => {
    expect(wordmarkLook("large")).toEqual({ fontSize: "42px", opacity: 1, padding: "20px 16px", weight: 700 });
    expect(wordmarkLook("small")).toEqual({ fontSize: "28px", opacity: 0.8, padding: "16px 16px", weight: 700 });
    expect(wordmarkLook("hidden")).toBeNull();
  });
  test("the settings preview keeps the order: Small visibly smaller than Large, both ways", () => {
    for (const calm of [true, false]) {
      expect(px(wordmarkLook("small", { calm, preview: true }))).toBeLessThan(px(wordmarkLook("large", { calm, preview: true })));
      expect(wordmarkLook("hidden", { calm, preview: true })).toBeNull();
    }
    expect(wordmarkLook("large", { preview: true })).toEqual({ fontSize: "26px", opacity: 1 });
    expect(wordmarkLook("small", { preview: true })).toEqual({ fontSize: "18px", opacity: 0.8 });
  });
});

describe("Amendment 3 D — listCardState", () => {
  const { listCardState, SHOPPED_WINDOW_DAYS } = require("./events");
  const now = new Date("2026-12-23T12:00:00");
  const ago = (ms) => new Date(now.getTime() - ms).toISOString();
  const DAY = 24 * 60 * 60 * 1000;
  test("the four states", () => {
    expect(listCardState(17, 5, undefined, now)).toBe("live");
    expect(listCardState(4, 0, undefined, now)).toBe("cart");
    expect(listCardState(0, 0, ago(DAY), now)).toBe("shopped");
    expect(listCardState(0, 0, null, now)).toBe("build");
    expect(listCardState(0, 0, ago(9 * DAY), now)).toBe("build");
  });
  test("the 7-day edge: exactly 7 days is shopped, a minute more is build", () => {
    expect(SHOPPED_WINDOW_DAYS).toBe(7);
    expect(listCardState(0, 0, ago(7 * DAY), now)).toBe("shopped");
    expect(listCardState(0, 0, ago(7 * DAY + 60 * 1000), now)).toBe("build");
  });
  test("not known yet: no count, or an empty list whose trip read hasn't landed", () => {
    expect(listCardState(undefined, 0, null, now)).toBeNull();
    expect(listCardState(0, 0, undefined, now)).toBeNull();
  });
});

describe("calmShoppedLine (Coming up, shopped; Dan 2026-12-23)", () => {
  const now = new Date(2026, 11, 19, 15);
  test("the Shopping list section's words, every day word", () => {
    expect(calmShoppedLine(new Date(2026, 11, 19, 9), now)).toBe("All set. Shopped today.");
    expect(calmShoppedLine(new Date(2026, 11, 18, 23), now)).toBe("All set. Shopped yesterday.");
    expect(calmShoppedLine(new Date(2026, 11, 17, 9), now)).toBe("All set. Shopped Thursday.");
    expect(calmShoppedLine(new Date(2026, 11, 12, 9), now)).toBe("All set. Shopped Dec 12.");
  });
  test("no date (or a bad one): just \"All set.\"", () => {
    expect(calmShoppedLine(null, now)).toBe("All set.");
    expect(calmShoppedLine("not a date", now)).toBe("All set.");
  });
});
