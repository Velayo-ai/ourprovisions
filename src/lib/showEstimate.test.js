import fs from "fs";
import path from "path";
import { readShowEstimate, writeShowEstimate, SHOW_KEY, ON_ONCE_KEY } from "./showEstimate";

const APP = fs.readFileSync(path.join(__dirname, "../App.js"), "utf8").replace(/\r\n/g, "\n");
const phone = (saved = {}) => { const m = { ...saved }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
// One open of the app: it reads the setting, then saves what it read (App's effect).
const open = (s) => { const on = readShowEstimate(s); writeShowEstimate(on, s); return on; };

describe("Show estimate & goal: on from the start (G11)", () => {
  test("a new phone starts on, and stays on", () => {
    const s = phone();
    expect(open(s)).toBe(true);
    expect(s.m).toEqual({ [SHOW_KEY]: "true", [ON_ONCE_KEY]: "1" });
    expect(open(s)).toBe(true);
  });
  test("a phone an older build saved as off turns on, once", () => {
    const s = phone({ [SHOW_KEY]: "false" });
    expect(open(s)).toBe(true);
    expect(open(s)).toBe(true);
  });
  test("turned off after this build: it stays off at every open, and on again when they say so", () => {
    const s = phone({ [SHOW_KEY]: "false" });
    open(s);
    writeShowEstimate(false, s);
    expect(open(s)).toBe(false);
    expect(open(s)).toBe(false);
    writeShowEstimate(true, s);
    expect(open(s)).toBe(true);
  });
  test("a phone already on stays on", () => { expect(open(phone({ [SHOW_KEY]: "true" }))).toBe(true); });
  test("reading alone changes nothing", () => { const s = phone({ [SHOW_KEY]: "false" }); readShowEstimate(s); expect(s.m).toEqual({ [SHOW_KEY]: "false" }); });
  test("no storage: on, and nothing throws", () => {
    const s = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(open(s)).toBe(true);
  });
});

describe("in the app", () => {
  test("the setting is read and saved only here", () => {
    expect(APP).toContain("useState(() => readShowEstimate())");
    expect(APP).toContain("useEffect(() => { writeShowEstimate(showPrices); }, [showPrices]);");
    expect(APP).not.toMatch(/localStorage\.\w+\(['"]op_showPrices/);
  });
  test("the words (G12)", () => {
    expect(APP).toContain(">Show estimate &amp; goal</div>");
    expect(APP).toContain(">About what your list will cost</div>");
    expect(APP).toContain("onClick={hidePrices}>Hide estimate &amp; goal</button>");
    expect(APP).toContain('showToast("Estimate & goal hidden. Turn them back on in Preferences."');
    expect(APP).not.toMatch(/prices &(amp;)? budget/i);
    expect(APP).not.toContain("Display item prices and estimated total");
  });
});
