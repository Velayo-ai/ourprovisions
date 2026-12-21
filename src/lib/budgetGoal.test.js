import { goalAmount } from "./budgetGoal";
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

// Every place App.js shows the goal goes through goalAmount: the goal chip, "Budget: $X", Home's "of / over $X".
test("App.js never shows the goal with toFixed(0)", () => {
  const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  expect(APP).not.toMatch(/budgetNum\.toFixed\(0\)/);
  expect(APP).toMatch(/\$\{goalAmount\(budgetNum\)\} goal ✎/);
  expect(APP).toMatch(/`Budget: \$\$\{goalAmount\(budgetNum\)\} ✎`/);
  expect(APP).toMatch(/over \$\$\{goalAmount\(budgetNum\)\}`/);
  expect(APP).toMatch(/of \$\$\{goalAmount\(budgetNum\)\}`/);
});
