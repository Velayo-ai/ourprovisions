import { newVisit, countAdd, visitResult } from "./addVisit";
const fs = require("fs"), path = require("path");
const on = () => "on";

test("nothing added: nothing to show, the pill stays", () => {
  expect(visitResult(newVisit(), [], on)).toEqual({ ids: [], added: false });
});
test("an item added this visit", () => {
  expect(visitResult(newVisit(), ["a"], on)).toEqual({ ids: ["a"], added: true });
});
test("Done before a slow add has answered: it counts; once answered it no longer counts as out", async () => {
  const v = newVisit(); let answer;
  const run = countAdd(v, () => new Promise((r) => { answer = r; }));
  expect(visitResult(v, [], on).added).toBe(true);
  answer("ok"); expect(await run).toBe("ok");
  expect(visitResult(v, [], on).added).toBe(false);
});
test("an add that throws isn't left counted", async () => {
  const v = newVisit();
  await expect(countAdd(v, async () => { throw new Error("x"); })).rejects.toThrow("x");
  expect(v.out).toBe(0);
});
test("an item in the cart added again counts, unless it was taken off again", () => {
  const v = newVisit(); v.again.add("a");
  expect(visitResult(v, [], on)).toEqual({ ids: ["a"], added: true });
  expect(visitResult(v, [], () => "off")).toEqual({ ids: [], added: false });
});
test("App: only an event's pill moves, to All, and only when something was added; no signal is checked before counting", () => {
  const app = fs.readFileSync(path.join(__dirname, "../App.js"), "utf8");
  const closed = app.slice(app.indexOf("const onPickerClosed ="), app.indexOf("const doorAdd ="));
  expect(closed).toContain('if (onEventPill && result.added) {');
  expect(closed.match(/setListFilter\("all"\)/g)).toHaveLength(1);
  const adds = app.slice(app.indexOf("const pickerAdd ="), app.indexOf("const pickerTapListed ="));
  expect(adds.match(/countAdd\(/g)).toHaveLength(3);
  adds.split("countAdd(").slice(0, -1).forEach((s) => expect(s).toContain("pickerOffGrid()"));
});
