// Run: CI=true npx react-scripts test --watchAll=false src/lib/placementsRead
// This Week's placements read (prompt ff32fda): the server sends open placements on live meals plus the last day's
// cooks, paged so a reply of exactly 1000 rows is never the whole board, and no other read of the table returns
// more than one row.
jest.mock("@opentelemetry/api", () => ({ trace: { getTracer: () => ({ startSpan: () => ({ end: () => {} }) }) } }));
const fs = require("fs");
const path = require("path");
const { placementsQuery, readPlacements, PLACEMENT_COLUMNS, RECENT_COOK_MS } = require("./placementsRead");

// A recording builder: every call is kept, in order; .range() resolves with the page `pages` says.
function fakeDb(pageFor = () => []) {
  const queries = [];
  const db = {
    from(table) {
      const calls = [["from", table]];
      queries.push(calls);
      const b = {};
      for (const m of ["select", "eq", "is", "or", "order"]) b[m] = (...a) => { calls.push([m, ...a]); return b; };
      b.range = (from, to) => { calls.push(["range", from, to]); return Promise.resolve({ data: pageFor(from, to), error: null, status: 200 }); };
      return b;
    },
  };
  return { db, queries };
}
const NOW = Date.parse("2026-12-20T15:00:00.000Z");

test("the filter: open or cooked in the last day, never skipped, on a live meal, in meal_id order", () => {
  const { db, queries } = fakeDb();
  placementsQuery(db, "hh-1", NOW);
  expect(queries[0]).toEqual([
    ["from", "meal_placements"],
    ["select", PLACEMENT_COLUMNS],
    ["eq", "household_id", "hh-1"],
    ["is", "skipped_at", null],
    ["or", "cooked_at.is.null,cooked_at.gte.2026-12-19T15:00:00.000Z"],
    ["is", "meals.deleted_at", null],
    ["order", "meal_id", { ascending: true }],
  ]);
  expect(PLACEMENT_COLUMNS).toMatch(/\bmeals!inner\(\)/);   // the live-meal filter is a join on the server
  for (const c of ["meal_id", "sort_order", "ready_at", "cooked_at", "skipped_at", "planned_at"]) expect(PLACEMENT_COLUMNS).toContain(c);
  expect(RECENT_COOK_MS).toBe(24 * 60 * 60 * 1000);
});

const row = (i) => ({ meal_id: `m${String(i).padStart(5, "0")}`, sort_order: i, ready_at: null, cooked_at: null, skipped_at: null, planned_at: null });

test("a reply of exactly 1000 rows is not the board: the next page is read and every row arrives", async () => {
  const total = 1000;
  const { db, queries } = fakeDb((a, b) => Array.from({ length: Math.max(0, Math.min(b, total - 1) - a + 1) }, (_, k) => row(a + k)));
  const res = await readPlacements(db, "hh-1", NOW);
  expect(queries.map((q) => q[q.length - 1])).toEqual([["range", 0, 999], ["range", 1000, 1999]]);
  expect(res.data).toHaveLength(1000);
  expect(res.truncated).toBe(false);
});

test("1127 rows (Harness A, 2026-12-19) come back whole, not cut at 1000", async () => {
  const total = 1127;
  const { db } = fakeDb((a, b) => Array.from({ length: Math.max(0, Math.min(b, total - 1) - a + 1) }, (_, k) => row(a + k)));
  const res = await readPlacements(db, "hh-1", NOW);
  expect(res.data).toHaveLength(1127);
  expect(new Set(res.data.map((r) => r.meal_id)).size).toBe(1127);
});

// Everywhere the read is used: the hook's loadPlacements is its one caller, takes a truncated read as a merge (never
// drops a card for being absent), and no other read of meal_placements in the app can return more than one row.
const SRC = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const hook = SRC("hooks/useProvisions.js");
const app = SRC("App.js");

test("loadPlacements reads through readPlacements and never treats a cut read as the whole board", () => {
  const body = hook.slice(hook.indexOf("async function loadPlacements("), hook.indexOf("const refreshPlacements = useCallback"));
  expect(body).toMatch(/await readPlacements\(db, hh\.id\)/);
  expect(body).toMatch(/const read = truncated \? \{ \.\.\.placementsRef\.current \} : \{\};/);
});

test("every other meal_placements read returns at most one row", () => {
  const chains = [];
  for (const [name, src] of [["useProvisions", hook], ["App", app]]) {
    const re = /\.from\("meal_placements"\)([\s\S]*?);/g;
    let m;
    while ((m = re.exec(src))) if (/\.select\(/.test(m[1]) && !/\.(upsert|update|insert|delete)\(/.test(m[1])) chains.push([name, m[1].replace(/\s+/g, " ")]);
  }
  expect(chains.length).toBeGreaterThanOrEqual(2);
  for (const [, c] of chains) expect(c).toMatch(/\.maybeSingle\(\)/);
  expect(hook.match(/\breadPlacements\(/g)).toHaveLength(1);
});
