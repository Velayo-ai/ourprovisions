import { goalProgress, splitSetGoal, countPriced, isPriced, figures, cartSplit, moneyWords, liveRows } from "./budgetLine";

describe("moneyWords: SPEC_category_estimates section 3, the List and the add sheet", () => {
  test.each([
    ["nothing on the list, a goal", { items: 0, goal: 200 }, null, "$200 goal"],
    ["nothing on the list, no goal", { items: 0 }, null, "Set a goal"],
    ["nothing on the list, an event's pill", { items: 0, goal: 200, offerGoal: false }, null, null],
    ["under", { total: 60, guessed: 3, items: 13, goal: 200 }, "Estimate $60 · $140 remaining"],
    ["on it", { total: 200, guessed: 3, items: 13, goal: 200 }, "Estimate $200 · $0 remaining"],
    ["over", { total: 213, guessed: 3, items: 13, goal: 200 }, "Estimate $213 · $13 over goal"],
    ["no goal", { total: 60, guessed: 3, items: 13 }, "Estimate $60 · Set a goal"],
    ["an event's list", { total: 60, guessed: 3, items: 13, goal: 50, offerGoal: false }, "Estimate $60"],
    ["the first item, all guess, under $10", { total: 3, guessed: 1, items: 1, goal: 200 }, "Estimate $3 · $197 remaining"],
    ["all known, a goal", { total: 15, items: 3, goal: 200 }, "Estimate $15 · $185 remaining"],
    ["all known, under $10: cents, as before", { total: 4.5, items: 1, goal: 200 }, "Estimate $4.50 · $195.50 remaining"],
    ["exactly on a goal with cents", { total: 150.5, items: 3, goal: 150.5 }, "Estimate $150.50 · $0 remaining"],
  ])("%s", (_, input, list, sheet = list) => {
    expect(moneyWords(input)).toBe(list);
    expect(moneyWords({ ...input, sheet: true })).toBe(sheet);
  });

  test("a guess in it: whole dollars, and over or under is judged on the figure as said", () => {
    const at = (total, goal = 200) => moneyWords({ total, guessed: 1, items: 9, goal });
    expect(at(7.49)).toBe("Estimate $7 · $193 remaining");
    expect(at(199.6)).toBe("Estimate $200 · $0 remaining");
    expect(at(200.4)).toBe("Estimate $200 · $0 remaining");
    expect(at(200.5)).toBe("Estimate $201 · $1 over goal");
    expect(at(150.2, 150.5)).toBe("Estimate $150 · $0.50 remaining");   // the goal's own cents
    expect(at(151, 150.5)).toBe("Estimate $151 · $0.50 over goal");
  });
  test("all known: the cent edges of over, as before", () => {
    const at = (total) => moneyWords({ total, items: 1, goal: 200 });
    expect(at(199.99)).toBe("Estimate $199.99 · $0.01 remaining");
    expect(at(200.004)).toBe("Estimate $200 · $0 remaining");
    expect(at(200.01)).toBe("Estimate $200.01 · $0.01 over goal");
    expect(at(201)).toBe("Estimate $201 · $1 over goal");
    expect(moneyWords({ total: 0.1 + 0.2 + 199.7, items: 3, goal: 200 })).toBe("Estimate $200 · $0 remaining");
  });
  test("never '.00' (G9): the estimate, remaining, over goal, and the sheet's split", () => {
    expect(moneyWords({ total: 5, items: 1, goal: 200 })).toBe("Estimate $5 · $195 remaining");
    expect(moneyWords({ total: 5, items: 1 })).toBe("Estimate $5 · Set a goal");
    expect(moneyWords({ total: 4.99, items: 1, goal: 4 })).toBe("Estimate $4.99 · $0.99 over goal");
    for (let c = 1; c <= 21000; c += 7) for (const goal of [null, 5, 150, 150.5, 200]) for (const guessed of [0, 1]) {
      expect(moneyWords({ total: c / 100, items: 2, guessed, goal })).not.toMatch(/\.00/);
    }
    expect(cartSplit({ total: 5, checked: 2, whole: false })).toEqual({ cart: "2", still: "3" });
  });
  test("never 'so far', never a count of items (G3)", () => {
    for (const guessed of [0, 1, 13]) for (const goal of [null, 200]) expect(moneyWords({ total: 60, guessed, items: 13, goal })).not.toMatch(/so far|item/);
  });
});

test("no price on any row of Our list, whoever set it (SPEC_calm_list L4): the rows' markup never reads one", () => {
  const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
  expect(APP).not.toMatch(/li-subtotal|rowCost/);
  const at = APP.indexOf('{shopLens === "aisles" ? ('), rows = APP.slice(at, APP.indexOf("li-qty", APP.indexOf("li-qty", at) + 1) + 200);
  expect(at).toBeGreaterThan(-1);
  expect(rows).toContain("×{item.qty}");
  expect(rows).not.toMatch(/item\.(subtotal|price|guessed)|showPrices/);
});

describe("liveRows: the add sheet's rows move with each tap", () => {
  const row = { id: "r1", catalogItemId: "c1", name: "Eggs", quantity: 1 };
  const catalog = [{ id: "c1", name: "Eggs" }, { id: "c2", name: "Steak" }];
  const read = (q, rows = [row]) => liveRows(rows, q, catalog).map((r) => [r.name, r.quantity]);
  test("the number on screen wins over the server's", () => expect(read({ r1: 3 })).toEqual([["Eggs", 3]]));
  test("no number on screen yet: the server's", () => expect(read({})).toEqual([["Eggs", 1]]));
  test("a first + still on its way counts", () => expect(read({ r1: 1, "pre:c2": 2 })).toEqual([["Eggs", 1], ["Steak", 2]]));
  test("never twice, once its row is here", () => expect(read({ r1: 1, "pre:c1": 1 })).toEqual([["Eggs", 1]]));
  test("a − to nothing leaves at once", () => expect(read({ r1: 0, "pre:c2": 0 })).toEqual([]));
  test("nothing yet", () => expect(liveRows(null, null, null)).toEqual([]));
});

describe("goalProgress: the goal sheet's top (L15, L16)", () => {
  test.each([
    ["under", { total: 60.2, guessed: 9, items: 13, goal: 200 }, "Estimate $60 · $140 remaining", false, 30],
    ["over: a full bar", { total: 213, items: 13, goal: 200 }, "Estimate $213 · $13 over goal", true, 100],
    ["over by cents, all known", { total: 150.3, items: 13, goal: 150 }, "Estimate $150.30 · $0.30 over goal", true, 100],
    ["the same with a guess in it: on the goal", { total: 150.3, guessed: 1, items: 13, goal: 150 }, "Estimate $150 · $0 remaining", false, 100],
    ["float noise doesn't tip it over", { total: 0.1 + 0.2 + 149.7, items: 3, goal: 150 }, "Estimate $150 · $0 remaining", false, 100],
  ])("%s", (_, input, words, over, pct) => {
    expect(goalProgress(input)).toMatchObject({ words, over, pct });
    expect(goalProgress(input).words).toBe(moneyWords(input));   // the List's own words, always
  });
  test("nothing with no goal, nothing on the list, or on an event's own pill", () => {
    for (const x of [{ total: 10, items: 2 }, { items: 0, goal: 150 }, { total: 60, items: 3, goal: 50, offerGoal: false }]) expect(goalProgress(x)).toBeNull();
  });
});

test("splitSetGoal: only 'Set a goal' is the teal part (L14)", () => {
  expect(splitSetGoal("Estimate $10 · Set a goal")).toEqual({ before: "Estimate $10 · ", link: "Set a goal" });
  expect(splitSetGoal("Set a goal")).toEqual({ before: "", link: "Set a goal" });
  expect(splitSetGoal("Estimate $60 · $140 remaining")).toEqual({ before: "Estimate $60 · $140 remaining", link: "" });
});

test("B3: the on-screen figures always add up", () => {
  expect(figures(11240, 15000)).toEqual({ whole: true, total: "112", diff: "38" });
  expect(figures(11250, 15000)).toEqual({ whole: true, total: "113", diff: "37" });
  for (let c = 1000; c <= 30000; c += 137) for (const goalC of [15000, 15050, 9900]) {
    const f = figures(c, goalC), t = Number(f.total), g = goalC / 100;
    expect(Math.round(Math.abs(g - t) * 100)).toBe(Math.round(Number(f.diff) * 100));
  }
});

describe("priced rows", () => {
  test("price > 0", () => {
    expect(isPriced({ price: 1.5 })).toBe(true);
    expect(isPriced({ price: 0 })).toBe(false);
    expect(isPriced({})).toBe(false);
  });
  test("a merged row is priced only when every part is", () => {
    expect(isPriced({ merged: true, price: 2, parts: [{ price: 2 }, { price: 0 }] })).toBe(false);
    expect(isPriced({ merged: true, price: 2, parts: [{ price: 2 }, { price: 3 }] })).toBe(true);
  });
  test("countPriced counts rows", () => {
    expect(countPriced([{ price: 1 }, { price: 0 }, { merged: true, parts: [{ price: 1 }, { price: 1 }] }])).toBe(2);
    expect(countPriced(null)).toBe(0);
  });
});

describe("the sheet", () => {
  test("In the cart + Still to get sum to the total, in the total's format", () => {
    expect(cartSplit({ total: 112.4, checked: 30.6, whole: true })).toEqual({ cart: "31", still: "81" });
    expect(cartSplit({ total: 4.5, checked: 1.25, whole: false })).toEqual({ cart: "1.25", still: "3.25" });
    for (let c = 0; c <= 11240; c += 97) {
      const s = cartSplit({ total: 112.4, checked: c / 100, whole: true });
      expect(Number(s.cart) + Number(s.still)).toBe(112);
    }
  });
  test("nothing left to get: 0", () => {
    expect(cartSplit({ total: 30.6, checked: 30.6, whole: false })).toEqual({ cart: "30.60", still: "0" });
    expect(cartSplit({ total: 112.4, checked: 112.4, whole: true })).toEqual({ cart: "112", still: "0" });
  });
});
