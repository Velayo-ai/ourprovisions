import { goalAmount, readGoal, withReadGoal } from "./budgetGoal";
const fs = require("fs");
const path = require("path");

test.each([
  [150, "150"],
  [0.86, "0.86"],
  [150.5, "150.50"],
  [399, "399"],
  [3.99, "3.99"],
  [0.1 + 0.2, "0.30"],
  [149.999, "150"],
  ["0.86", "0.86"],
])("goalAmount(%p) is %p", (goal, shown) => {
  expect(goalAmount(goal)).toBe(shown);
});

test("not a number reads empty", () => {
  expect(goalAmount(NaN)).toBe("");
  expect(goalAmount(undefined)).toBe("");
});

// Every place App.js shows the goal goes through goalAmount, by way of lib/budgetLine: the List's budget line and the
// Budget sheet (SPEC_budget_line, 2026-12-21: the banner's goal chip and the empty list's "Budget: $X" went with the
// banner; Home's "of / over $X" strip left the same day from Dan's budget walk, back with calm Home, B8).
test("App.js never shows the goal with toFixed(0)", () => {
  const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  expect(APP).not.toMatch(/budgetNum\.toFixed\(0\)/);
  expect(APP).not.toMatch(/goal ✎/);
  expect(APP).not.toMatch(/`Budget: \$/);
  expect(APP).not.toMatch(/HomeBudgetLine|home-budget/);
});

describe("a goal changed on another phone (SPEC_calm_list L7)", () => {
  const home = { id: "a", name: "Home", budget_goal: 200 };
  const db = (answer) => ({ from: (table) => ({ select: (cols) => ({ eq: (k, id) => ({ maybeSingle: () => answer({ table, cols, k, id }) }) }) }) });
  test("changed, set for the first time, and removed", () => {
    expect(withReadGoal(home, "a", { ok: true, goal: 150 })).toEqual({ ...home, budget_goal: 150 });
    expect(withReadGoal({ ...home, budget_goal: null }, "a", { ok: true, goal: 150 }).budget_goal).toBe(150);
    expect(withReadGoal(home, "a", { ok: true, goal: null }).budget_goal).toBe(null);
  });
  test("the same goal, a failed read, or another place open by now: the same object, so nothing redraws", () => {
    expect(withReadGoal(home, "a", { ok: true, goal: "200.00" })).toBe(home);
    expect(withReadGoal(home, "a", { ok: false })).toBe(home);
    expect(withReadGoal(home, "b", { ok: true, goal: 150 })).toBe(home);
    expect(withReadGoal(null, "a", { ok: true, goal: 150 })).toBe(null);
  });
  test("one row, one column; an error, no row or no signal says nothing", async () => {
    let asked = null;
    expect(await readGoal(db(async (q) => { asked = q; return { data: { budget_goal: 150 }, error: null }; }), "a")).toEqual({ ok: true, goal: 150 });
    expect(asked).toEqual({ table: "households", cols: "budget_goal", k: "id", id: "a" });
    expect(await readGoal(db(async () => ({ data: { budget_goal: null }, error: null })), "a")).toEqual({ ok: true, goal: null });
    expect(await readGoal(db(async () => ({ data: null, error: { message: "x" } })), "a")).toEqual({ ok: false });
    expect(await readGoal(db(async () => ({ data: null, error: null })), "a")).toEqual({ ok: false });
    expect(await readGoal(db(async () => { throw new Error("offline"); }), "a")).toEqual({ ok: false });
  });
  test("this phone's own save wins over a read that met it", () => {
    const hook = fs.readFileSync(path.join(__dirname, "../hooks/useProvisions.js"), "utf8").replace(/\r\n/g, "\n");
    expect(hook).toContain("if (!db || !id || goalWritesRef.current.open > 0) return;");
    expect(hook).toContain("if (goalWritesRef.current.started !== before) return;");
  });
});
