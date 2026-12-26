import { budgetLine, countPriced, isPriced, coverageLine, cartSplit, moneyWords, rowCost, liveRows } from "./budgetLine";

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
  test("never 'so far', never a count of items (G3)", () => {
    for (const guessed of [0, 1, 13]) for (const goal of [null, 200]) expect(moneyWords({ total: 60, guessed, items: 13, goal })).not.toMatch(/so far|item/);
  });
});

test("rowCost: whole dollars bare, cents only when there are any, nothing with no price", () => {
  expect([15, 4.99, 4.5, 0.1 + 0.2, 15.000001].map(rowCost)).toEqual(["$15", "$4.99", "$4.50", "$0.30", "$15"]);
  expect([0, null, undefined, NaN].map(rowCost)).toEqual([null, null, null, null]);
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

// The line as a person reads it: "<left> · <right>".
const read = (l) => {
  if (!l.left) return "";
  const left = l.left.text || `${l.left.amount} ${l.left.after}`;
  return l.right ? `${left} · ${l.right.text}` : left;
};

describe("budgetLine — the states", () => {
  test.each([
    ["none", { items: 0, goal: 150 }, "none", ""],
    ["over", { total: 163, items: 13, goal: 150 }, "over", "~$163 of $150 · $13 over"],
    ["established", { total: 112.4, items: 13, goal: 150 }, "established", "~$112 of $150 · $38 to spare"],
    ["established, some guessed: 'to spare' as for a fully priced list", { total: 60.2, guessed: 9, items: 13, goal: 200 }, "established", "~$60 of $200 · $140 to spare"],
    ["over by cents, all known", { total: 150.3, items: 13, goal: 150 }, "over", "~$150.30 of $150 · $0.30 over"],
    ["the same with a guess in it: on the goal", { total: 150.3, guessed: 1, items: 13, goal: 150 }, "established", "~$150 of $150 · $0 to spare"],
    ["on it", { total: 150, items: 13, goal: 150 }, "established", "~$150.00 of $150 · $0.00 to spare"],
    ["a small goal", { total: 0.45, items: 1, goal: 0.86 }, "established", "~$0.45 of $0.86 · $0.41 to spare"],
    ["no goal", { total: 112, items: 13, goal: null }, "nogoal", "~$112 for 13 items · Set a goal →"],
    ["no goal, one guessed item", { total: 3, guessed: 1, items: 1 }, "nogoal", "~$3 for 1 item · Set a goal →"],
  ])("%s", (_, input, state, line) => {
    const l = budgetLine(input);
    expect(l.state).toBe(state);
    expect(read(l)).toBe(line);
  });
  test("float noise in a sum of qty × price doesn't tip it over", () => {
    expect(budgetLine({ total: 0.1 + 0.2 + 149.7, items: 3, goal: 150 }).state).toBe("established");
  });
  test("the bar: total ÷ goal, over full, none with no goal", () => {
    expect(budgetLine({ total: 112, items: 13, goal: 150 }).pct).toBeCloseTo(74.67, 1);
    expect(budgetLine({ total: 163, items: 13, goal: 150 })).toMatchObject({ bar: true, pct: 100 });
    expect(budgetLine({ total: 112, items: 13 }).bar).toBe(false);
  });
});

describe("budgetLine — B3, the figures add up", () => {
  test("whole: round the total, then the difference from the rounded total (150 − 112 = 38)", () => {
    const l = budgetLine({ total: 112.4, items: 1, goal: 150 });
    expect([l.total, l.goal, l.diff]).toEqual(["112", "150", "38"]);
    const up = budgetLine({ total: 112.5, items: 1, goal: 150 });
    expect([up.total, up.diff]).toEqual(["113", "37"]);
  });
  test("cents for all three when the goal has cents", () => {
    const l = budgetLine({ total: 100, items: 1, goal: 150.5 });
    expect(read(l)).toBe("~$100.00 of $150.50 · $50.50 to spare");
  });
  test("cents under $10 ($4.50 list)", () => {
    expect(read(budgetLine({ total: 4.5, items: 1, goal: 150 }))).toBe("~$4.50 of $150 · $145.50 to spare");
    expect(read(budgetLine({ total: 4.5, items: 1 }))).toBe("~$4.50 for 1 item · Set a goal →");
  });
  test("cents when the difference is under $1 ($0.30 over, $0.60 to spare)", () => {
    expect(read(budgetLine({ total: 149.4, items: 1, goal: 150 }))).toBe("~$149.40 of $150 · $0.60 to spare");
  });
  test("the on-screen figures always add up", () => {
    for (let c = 1000; c <= 30000; c += 137) {
      const total = c / 100;
      for (const goal of [150, 150.5, 99]) {
        const l = budgetLine({ total, items: 3, goal });
        const t = Number(l.total), g = Number(l.goal), d = Number(l.diff);
        expect(Math.round((l.state === "over" ? t - g : g - t) * 100)).toBe(Math.round(d * 100));
      }
    }
  });
});

describe("budgetLine — events (B5)", () => {
  test("an event's own pill: no goal, no 'Set a goal →'", () => {
    expect(read(budgetLine({ total: 112, items: 13, goal: 150, offerGoal: false }))).toBe("~$112 for 13 items");
    expect(budgetLine({ total: 300, items: 13, goal: 150, offerGoal: false }).state).toBe("nogoal");
  });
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
  test("the sentence: any guess says so once, and how to fix it", () => {
    for (const g of [1, 13]) expect(coverageLine(g, 13)).toBe("Some prices are our best guess. To set your own, swipe an item while you're adding.");
    expect(coverageLine(0, 13)).toBe("All 13 items have a price");
    expect(coverageLine(0, 1)).toBe("The 1 item has a price");
    expect(coverageLine(0, 0)).toBe("");
  });

  test("In the cart + Still to get sum to the total, in the total's format", () => {
    expect(cartSplit({ total: 112.4, checked: 30.6, whole: true })).toEqual({ cart: "31", still: "81" });
    expect(cartSplit({ total: 4.5, checked: 1.25, whole: false })).toEqual({ cart: "1.25", still: "3.25" });
    for (let c = 0; c <= 11240; c += 97) {
      const s = cartSplit({ total: 112.4, checked: c / 100, whole: true });
      expect(Number(s.cart) + Number(s.still)).toBe(112);
    }
  });
  test("nothing left to get: 0.00 / 0", () => {
    expect(cartSplit({ total: 30.6, checked: 30.6, whole: false })).toEqual({ cart: "30.60", still: "0.00" });
    expect(cartSplit({ total: 112.4, checked: 112.4, whole: true })).toEqual({ cart: "112", still: "0" });
  });
});
