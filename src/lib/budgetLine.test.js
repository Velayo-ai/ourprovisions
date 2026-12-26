import { budgetLine, countPriced, isPriced, coverageLine, cartSplit, moneyWords, rowCost, liveRows } from "./budgetLine";

describe("moneyWords: the table in SPEC_calm_list, the List and the add sheet", () => {
  test.each([
    ["nothing on the list, a goal", { items: 0, goal: 200 }, null, "$200 goal"],
    ["nothing on the list, no goal", { items: 0 }, null, "Set a goal"],
    ["nothing on the list, an event's pill", { items: 0, goal: 200, offerGoal: false }, null, null],
    ["nothing priced, a goal", { items: 3, goal: 200 }, "3 items · $200 goal", "$200 goal"],
    ["nothing priced, no goal", { items: 3 }, "3 items · Set a goal", "Set a goal"],
    ["one item, nothing priced", { items: 1, goal: 200 }, "1 item · $200 goal", "$200 goal"],
    ["one item, no goal", { items: 1 }, "1 item · Set a goal", "Set a goal"],
    ["over, priced in full", { total: 213, priced: 4, items: 4, goal: 200 }, "Estimate $213 · $13 over goal", "Estimate $213 · $13 over goal"],
    ["over, some not priced", { total: 213, priced: 2, items: 4, goal: 200 }, "Estimate $213 · $13 over goal", "Estimate $213 · $13 over goal"],
    ["some not priced", { total: 15, priced: 3, items: 4, goal: 200 }, "Estimate $15 so far", "Estimate $15 so far"],
    ["some not priced, no goal", { total: 15, priced: 3, items: 4 }, "Estimate $15 so far", "Estimate $15 so far"],
    ["one of many priced (it was 'Getting to know your prices')", { total: 15, priced: 1, items: 13, goal: 200 }, "Estimate $15 so far", "Estimate $15 so far"],
    ["all priced, a goal", { total: 15, priced: 3, items: 3, goal: 200 }, "Estimate $15 · $185 remaining", "Estimate $15 · $185 remaining"],
    ["exactly on the goal", { total: 200, priced: 3, items: 3, goal: 200 }, "Estimate $200 · $0 remaining", "Estimate $200 · $0 remaining"],
    ["exactly on a goal with cents", { total: 150.5, priced: 3, items: 3, goal: 150.5 }, "Estimate $150.50 · $0 remaining", "Estimate $150.50 · $0 remaining"],
    ["all priced, no goal", { total: 15, priced: 3, items: 3 }, "Estimate $15 · Set a goal", "Estimate $15 · Set a goal"],
    ["an event's pill, all priced", { total: 15, priced: 3, items: 3, goal: 10, offerGoal: false }, "Estimate $15", "Estimate $15"],
    ["an event's pill, some not", { total: 15, priced: 2, items: 3, goal: 10, offerGoal: false }, "Estimate $15 so far", "Estimate $15 so far"],
    ["an event's pill, nothing priced", { items: 3, goal: 200, offerGoal: false }, null, null],
  ])("%s", (_, input, list, sheet) => {
    expect(moneyWords(input)).toBe(list);
    expect(moneyWords({ ...input, sheet: true })).toBe(sheet);
  });

  test("the cent edges of over", () => {
    const at = (total) => moneyWords({ total, priced: 1, items: 1, goal: 200 });
    expect(at(199.99)).toBe("Estimate $199.99 · $0.01 remaining");
    expect(at(200.004)).toBe("Estimate $200 · $0 remaining");
    expect(at(200.01)).toBe("Estimate $200.01 · $0.01 over goal");
    expect(at(200.99)).toBe("Estimate $200.99 · $0.99 over goal");
    expect(at(201)).toBe("Estimate $201 · $1 over goal");
    expect(moneyWords({ total: 0.1 + 0.2 + 199.7, priced: 3, items: 3, goal: 200 })).toBe("Estimate $200 · $0 remaining");
  });

  test("never 'left' while an item has no price, whatever the total", () => {
    for (const total of [0, 5, 199, 200]) expect(moneyWords({ total, priced: 2, items: 3, goal: 200 })).not.toMatch(/left/);
  });

  test("a merged row with one of its two prices: its known money counts, so 'so far'", () => {
    expect(moneyWords({ total: 5, priced: 0, items: 1, goal: 200 })).toBe("Estimate $5.00 so far");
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

describe("budgetLine — the B2 table, one row per state", () => {
  test.each([
    ["none", { total: 0, priced: 0, items: 0, goal: 150 }, "none", ""],
    ["over", { total: 163, priced: 6, items: 13, goal: 150 }, "over", "~$163 of $150 · $13 over"],
    ["starting, a goal", { total: 20, priced: 2, items: 13, goal: 150 }, "starting", "Getting to know your prices · $150 goal"],
    ["starting, no goal", { total: 20, priced: 2, items: 13, goal: null }, "starting", "Getting to know your prices · Set a goal →"],
    ["learning", { total: 86, priced: 9, items: 13, goal: 150 }, "learning", "~$86 so far · 9 of 13 priced"],
    ["established", { total: 112, priced: 13, items: 13, goal: 150 }, "established", "~$112 of $150 · $38 to spare"],
    ["no goal", { total: 112, priced: 13, items: 13, goal: null }, "nogoal", "~$112 for 13 items · Set a goal →"],
  ])("%s", (_, input, state, line) => {
    const l = budgetLine(input);
    expect(l.state).toBe(state);
    expect(read(l)).toBe(line);
  });
});

describe("budgetLine — the Verify table (SPEC_budget_line)", () => {
  test.each([
    [112.0, 13, 13, 150, "established", "~$112 of $150 · $38 to spare"],
    [112.4, 13, 13, 150, "established", "~$112 of $150 · $38 to spare"],
    [86.0, 9, 13, 150, "learning", "~$86 so far · 9 of 13 priced"],
    [163.0, 6, 13, 150, "over", "~$163 of $150 · $13 over"],
    [150.3, 13, 13, 150, "over", "~$150.30 of $150 · $0.30 over"],
    [150.0, 13, 13, 150, "established", "~$150.00 of $150 · $0.00 to spare"],
    [0.45, 1, 1, 0.86, "established", "~$0.45 of $0.86 · $0.41 to spare"],
    [0, 0, 5, 150, "starting", "Getting to know your prices · $150 goal"],
    [112.0, 13, 13, null, "nogoal", "~$112 for 13 items · Set a goal →"],
  ])("total %p, %p of %p priced, goal %p → %s", (total, priced, items, goal, state, line) => {
    const l = budgetLine({ total, priced, items, goal });
    expect(l.state).toBe(state);
    expect(read(l)).toBe(line);
  });
});

describe("budgetLine — the rules", () => {
  test("learning never says 'to spare', whatever the goal", () => {
    for (const priced of [7, 9, 12]) expect(read(budgetLine({ total: 40, priced, items: 13, goal: 150 }))).not.toMatch(/spare/);
  });
  test("one unpriced item holds back 'to spare' (it could be the $40 roast)", () => {
    expect(budgetLine({ total: 112, priced: 12, items: 13, goal: 150 }).state).toBe("learning");
  });
  test("over beats starting and learning: the known prices alone pass the goal", () => {
    expect(budgetLine({ total: 160, priced: 1, items: 13, goal: 150 }).state).toBe("over");
    expect(budgetLine({ total: 160, priced: 9, items: 13, goal: 150 }).state).toBe("over");
  });
  test("exactly on the goal is not over", () => {
    expect(budgetLine({ total: 150, priced: 3, items: 3, goal: 150 }).state).toBe("established");
    // float noise in a sum of qty × price doesn't tip it
    expect(budgetLine({ total: 0.1 + 0.2 + 149.7, priced: 3, items: 3, goal: 150 }).state).toBe("established");
  });
  test("over is judged before rounding: $150.30 on a $150 goal is over, in cents", () => {
    const l = budgetLine({ total: 150.3, priced: 2, items: 2, goal: 150 });
    expect(l.state).toBe("over");
    expect(l.whole).toBe(false);
  });
  test("singular: 'for 1 item'", () => {
    expect(read(budgetLine({ total: 12, priced: 1, items: 1, goal: null }))).toBe("~$12 for 1 item · Set a goal →");
  });
  test("the ~ always shows on a total", () => {
    for (const input of [{ total: 112, priced: 13, items: 13, goal: 150 }, { total: 4.5, priced: 1, items: 1 }, { total: 163, priced: 6, items: 13, goal: 150 }]) {
      expect(budgetLine(input).left.amount.startsWith("~$")).toBe(true);
    }
  });
  test("no 'nearly there' tone: $9 to spare reads like $38", () => {
    expect(budgetLine({ total: 141, priced: 2, items: 2, goal: 150 }).right).toEqual({ text: "$9 to spare", tone: "spare" });
  });
  test("the bar: established total ÷ goal, over full, none while starting / learning / no goal", () => {
    expect(budgetLine({ total: 112, priced: 13, items: 13, goal: 150 })).toMatchObject({ bar: true });
    expect(budgetLine({ total: 112, priced: 13, items: 13, goal: 150 }).pct).toBeCloseTo(74.67, 1);
    expect(budgetLine({ total: 163, priced: 6, items: 13, goal: 150 })).toMatchObject({ bar: true, pct: 100 });
    for (const input of [{ total: 86, priced: 9, items: 13, goal: 150 }, { total: 20, priced: 2, items: 13, goal: 150 }, { total: 112, priced: 13, items: 13 }]) {
      expect(budgetLine(input).bar).toBe(false);
    }
  });
});

describe("budgetLine — B3, the figures add up", () => {
  test("whole: round the total, then the difference from the rounded total (150 − 112 = 38)", () => {
    const l = budgetLine({ total: 112.4, priced: 1, items: 1, goal: 150 });
    expect([l.total, l.goal, l.diff]).toEqual(["112", "150", "38"]);
    const up = budgetLine({ total: 112.5, priced: 1, items: 1, goal: 150 });
    expect([up.total, up.diff]).toEqual(["113", "37"]);
  });
  test("cents for all three when the goal has cents", () => {
    const l = budgetLine({ total: 100, priced: 1, items: 1, goal: 150.5 });
    expect(read(l)).toBe("~$100.00 of $150.50 · $50.50 to spare");
  });
  test("cents under $10 ($4.50 list)", () => {
    expect(read(budgetLine({ total: 4.5, priced: 1, items: 1, goal: 150 }))).toBe("~$4.50 of $150 · $145.50 to spare");
    expect(read(budgetLine({ total: 4.5, priced: 1, items: 1 }))).toBe("~$4.50 for 1 item · Set a goal →");
  });
  test("cents when the difference is under $1 ($0.30 over, $0.60 to spare)", () => {
    expect(read(budgetLine({ total: 149.4, priced: 1, items: 1, goal: 150 }))).toBe("~$149.40 of $150 · $0.60 to spare");
  });
  test("the on-screen figures always add up", () => {
    for (let c = 1000; c <= 30000; c += 137) {
      const total = c / 100;
      for (const goal of [150, 150.5, 99]) {
        const l = budgetLine({ total, priced: 3, items: 3, goal });
        const t = Number(l.total), g = Number(l.goal), d = Number(l.diff);
        expect(Math.round((l.state === "over" ? t - g : g - t) * 100)).toBe(Math.round(d * 100));
      }
    }
  });
});

describe("budgetLine — events (B5)", () => {
  test("an event's own pill: no goal, no 'Set a goal →'", () => {
    expect(read(budgetLine({ total: 112, priced: 13, items: 13, goal: 150, offerGoal: false }))).toBe("~$112 for 13 items");
    expect(read(budgetLine({ total: 0, priced: 0, items: 5, goal: 150, offerGoal: false }))).toBe("Getting to know your prices");
    expect(budgetLine({ total: 300, priced: 13, items: 13, goal: 150, offerGoal: false }).state).toBe("nogoal");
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
  test.each([
    [13, 13, "All 13 items have a price"],
    [9, 13, "9 of 13 items have a price"],
    [1, 13, "1 of 13 items has a price"],
    [0, 13, "None of the 13 items have a price yet"],
    [1, 1, "The 1 item has a price"],
    [0, 1, "The 1 item has no price yet"],
  ])("coverage %p of %p: %p", (p, n, line) => expect(coverageLine(p, n)).toBe(line));

  test("In the cart + Still to get sum to the total, in the total's format", () => {
    expect(cartSplit({ total: 112.4, checked: 30.6, whole: true })).toEqual({ cart: "31", still: "81" });
    expect(cartSplit({ total: 4.5, checked: 1.25, whole: false })).toEqual({ cart: "1.25", still: "3.25" });
    for (let c = 0; c <= 11240; c += 97) {
      const s = cartSplit({ total: 112.4, checked: c / 100, whole: true });
      expect(Number(s.cart) + Number(s.still)).toBe(112);
    }
  });
  // Dan's budget walk (2026-12-21): "Still to get" with items left but none priced said $0.00.
  test("items left, none priced: still is null (the sheet says No prices yet)", () => {
    expect(cartSplit({ total: 30.6, checked: 30.6, whole: false, left: 4 })).toEqual({ cart: "30.60", still: null });
    expect(cartSplit({ total: 112.4, checked: 112.4, whole: true, left: 1 })).toEqual({ cart: "112", still: null });
  });
  test("nothing left to get: still stays 0.00 / 0", () => {
    expect(cartSplit({ total: 30.6, checked: 30.6, whole: false, left: 0 })).toEqual({ cart: "30.60", still: "0.00" });
    expect(cartSplit({ total: 112.4, checked: 112.4, whole: true, left: 0 })).toEqual({ cart: "112", still: "0" });
  });
  test("some of the items left priced: their amount, as before", () => {
    expect(cartSplit({ total: 34.85, checked: 30.6, whole: false, left: 3 })).toEqual({ cart: "30.60", still: "4.25" });
    expect(cartSplit({ total: 112.4, checked: 30.6, whole: true, left: 5 })).toEqual({ cart: "31", still: "81" });
  });
});
