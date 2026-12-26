// Money fields and their keypads. The price fields are cents entry (typing 450 reads $4.50, no "." to type), so they
// bring up the digit pad: inputMode="numeric" on every price field (the Browse row's inline price, New item, Edit item;
// prompt c75e58a, Dan 2026-12-21 — round 23093b7's decimal pad showed a "." that did nothing). The budget is a plain
// amount read with parseFloat, so it keeps the pad with a "." (inputMode="decimal", type="text"; prompt 23093b7).
// Known and accepted: "399" is $3.99 in a price, $399 in the budget. Read from App.js's source.
const fs = require("fs");
const path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");

// The opening tag of the <input> whose attributes include `needle`.
const inputTagWith = (needle) => {
  const at = APP.indexOf(needle);
  expect(at).toBeGreaterThan(-1);
  const start = APP.lastIndexOf("<input", at);
  const end = APP.indexOf("/>", at);
  return APP.slice(start, end);
};

test.each([
  ["the Browse row's inline price", "value={centsToDisplay(priceInput)}"],
])("%s: the digit pad (inputMode numeric), never decimal or type=number", (_, needle) => {
  const tag = inputTagWith(needle);
  expect(tag).toMatch(/inputMode="numeric"/);
  expect(tag).not.toMatch(/inputMode="decimal"/);
  expect(tag).not.toMatch(/type="number"/);
});

test("New item's and Edit item's price: the same pad, in their one component (SPEC_category_estimates G7, G8)", () => {
  const src = fs.readFileSync(path.join(__dirname, "components", "PriceForOne.js"), "utf8");
  expect(src.match(/<input\b/g)).toHaveLength(1);
  expect(src).toMatch(/<input[^>]*type="text" inputMode="numeric"/);
  expect(APP.match(/<PriceForOne\b/g)).toHaveLength(2);
});

test("the budget keeps the pad with a '.': type text, inputMode decimal", () => {
  const tag = inputTagWith("value={budgetInput}");
  expect(tag).toMatch(/type="text"/);
  expect(tag).toMatch(/inputMode="decimal"/);
  expect(tag).not.toMatch(/inputMode="numeric"/);
});

test("no <input type=number> anywhere", () => {
  expect(APP).not.toMatch(/<input[^>]*\stype="number"/);
});

test("the parsing is unchanged: the Browse row's price keeps only digits, the budget is parseFloat", () => {
  expect(inputTagWith("value={centsToDisplay(priceInput)}")).toMatch(/replace\(\/\[\^0-9\]\/g, ""\)/);
  expect(APP).toMatch(/const saveBudget = \(\) => \{\s*const val = parseFloat\(budgetInput\);/);
});
