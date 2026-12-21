// Run: CI=true npx react-scripts test --watchAll=false src/lib/readCap
// No read may silently drop rows (prompt ff32fda): the guard's span carries the read's name and the limit only, and
// a page of exactly ROW_CAP rows is never taken as the last one.
const spans = [];
jest.mock("@opentelemetry/api", () => ({
  trace: { getTracer: () => ({ startSpan: (name, opts) => { spans.push({ name, attributes: (opts && opts.attributes) || {} }); return { end: () => {} }; } }) },
}));
const { ROW_CAP, MAX_PAGES, hitsCap, assertNotTruncated, readAllPages } = require("./readCap");

const rows = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `r${from + i}` }));
let warn;
beforeEach(() => { spans.length = 0; warn = jest.spyOn(console, "warn").mockImplementation(() => {}); });
afterEach(() => warn.mockRestore());

// A fake builder over `total` rows: each makeQuery() returns a fresh builder whose .range(a, b) resolves like
// PostgREST under max-rows = ROW_CAP (never more than ROW_CAP rows, whatever range was asked for).
function source(total, { cap = ROW_CAP, failAt = null } = {}) {
  const calls = [];
  const makeQuery = () => ({
    range: (a, b) => {
      calls.push([a, b]);
      if (failAt !== null && calls.length - 1 === failAt) return Promise.resolve({ data: null, error: { message: "boom" }, status: 500 });
      const n = Math.max(0, Math.min(b - a + 1, cap, total - a));
      return Promise.resolve({ data: rows(n, a), error: null, status: n < total ? 206 : 200 });
    },
  });
  return { makeQuery, calls };
}

test("the cap is the project's max-rows, 1000", () => {
  expect(ROW_CAP).toBe(1000);
});

test("hitsCap: a reply that fills its limit may be cut; fewer rows cannot be", () => {
  expect(hitsCap(rows(999))).toBe(false);
  expect(hitsCap(rows(1000))).toBe(true);
  expect(hitsCap(rows(500), 500)).toBe(true);
  expect(hitsCap(rows(499), 500)).toBe(false);
  expect(hitsCap(null)).toBe(false);
});

test("assertNotTruncated: one read_truncated span with the read and the limit only, no household data", () => {
  expect(assertNotTruncated(rows(999), ROW_CAP, "meal_placements")).toBe(false);
  expect(spans).toHaveLength(0);
  expect(assertNotTruncated(rows(1000), ROW_CAP, "meal_placements")).toBe(true);
  expect(spans).toEqual([{ name: "read_truncated", attributes: { "workflow.name": "read_truncated", read: "meal_placements", limit: 1000, error: true } }]);
  expect(warn).toHaveBeenCalledTimes(1);
});

test("assertNotTruncated never throws when telemetry does", () => {
  jest.isolateModules(() => {
    jest.doMock("@opentelemetry/api", () => ({ trace: { getTracer: () => ({ startSpan: () => { throw new Error("no exporter"); } }) } }));
    const { assertNotTruncated: guard } = require("./readCap");
    expect(guard(rows(1000), 1000, "x")).toBe(true);
  });
});

test.each([0, 1, 999])("readAllPages: %i rows come back in one page", async (n) => {
  const s = source(n);
  const res = await readAllPages(s.makeQuery, { read: "t" });
  expect(res.data).toHaveLength(n);
  expect(res.truncated).toBe(false);
  expect(s.calls).toEqual([[0, 999]]);
});

test("readAllPages: a reply of exactly 1000 rows is never taken as complete: the next page is read", async () => {
  const s = source(1000);
  const res = await readAllPages(s.makeQuery, { read: "t" });
  expect(s.calls).toEqual([[0, 999], [1000, 1999]]);
  expect(res.data).toHaveLength(1000);
  expect(res.truncated).toBe(false);
  expect(spans).toHaveLength(0);
});

test("readAllPages: 1127 rows (Harness A's placements, 2026-12-19) all arrive", async () => {
  const s = source(1127);
  const res = await readAllPages(s.makeQuery, { read: "t" });
  expect(res.data.map((r) => r.id)).toEqual(rows(1127).map((r) => r.id));
  expect(s.calls).toEqual([[0, 999], [1000, 1999]]);
});

test("readAllPages: past MAX_PAGES full pages it stops, says truncated, and sends the span", async () => {
  const s = source(ROW_CAP * MAX_PAGES + 5);
  const res = await readAllPages(s.makeQuery, { read: "big" });
  expect(s.calls).toHaveLength(MAX_PAGES);
  expect(res.truncated).toBe(true);
  expect(spans.map((x) => [x.name, x.attributes.read, x.attributes.limit])).toEqual([["read_truncated", "big", ROW_CAP * MAX_PAGES]]);
});

test("readAllPages: an error on any page is the read's error, with no partial rows", async () => {
  const s = source(2500, { failAt: 1 });
  const res = await readAllPages(s.makeQuery, { read: "t" });
  expect(res).toEqual({ data: null, error: { message: "boom" }, status: 500, truncated: false });
});
