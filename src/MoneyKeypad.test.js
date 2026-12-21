// Money fields bring up the number pad with a "." key (2026-12-21, prompt 23093b7, Dan's phone): inputMode="decimal" on
// every price field (the Browse row's inline price, New item, Edit item) and on the budget. The parsing is unchanged:
// the price fields are still cents entry (digits only), the budget still parseFloat. Read from App.js's source.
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
  ["New item's price", "value={centsToDisplay(newItemPrice)}"],
  ["Edit item's price", "value={centsToDisplay(editModalPrice)}"],
  ["the budget", "value={budgetInput}"],
])("%s: inputMode decimal, never numeric or type=number", (_, needle) => {
  const tag = inputTagWith(needle);
  expect(tag).toMatch(/inputMode="decimal"/);
  expect(tag).not.toMatch(/inputMode="numeric"/);
  expect(tag).not.toMatch(/type="number"/);
});

test("no field is left on the numeric pad (no '.') or an <input type=number>", () => {
  expect(APP).not.toMatch(/inputMode="numeric"/);
  expect(APP).not.toMatch(/<input[^>]*\stype="number"/);
});

test("the parsing is unchanged: price fields keep only digits, the budget is parseFloat", () => {
  expect(inputTagWith("value={centsToDisplay(priceInput)}")).toMatch(/replace\(\/\[\^0-9\]\/g, ""\)/);
  expect(inputTagWith("value={centsToDisplay(newItemPrice)}")).toMatch(/replace\(\/\\D\/g, ""\)/);
  expect(inputTagWith("value={centsToDisplay(editModalPrice)}")).toMatch(/replace\(\/\[\^0-9\]\/g, ""\)/);
  expect(APP).toMatch(/const saveBudget = \(\) => \{\s*const val = parseFloat\(budgetInput\);/);
});
