// Run: CI=true npx react-scripts test --watchAll=false src/readAudit
// The 1000-row audit (prompt ff32fda, 2026-12-20): every read the audit marked as able to fill its limit (the
// project's 1000-row cap, or its own .limit(n)) runs through lib/readCap's guard, by name and with that limit, and the
// meals read filters its ingredient embed to live rows on the server. The full table is in the report (relay).
const fs = require("fs");
const path = require("path");
const hook = fs.readFileSync(path.join(__dirname, "hooks/useProvisions.js"), "utf8");
const app = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");

const guarded = (src) => {
  const out = [];
  const re = /assertNotTruncated\(\s*[\w.]+\s*,\s*(ROW_CAP|\d+)\s*,\s*"([^"]+)"\s*\)/g;
  let m;
  while ((m = re.exec(src))) out.push([m[2], m[1] === "ROW_CAP" ? 1000 : Number(m[1])]);
  return out;
};

// [read name, limit, source]: the reads that grow with time or with the catalog.
const AUDITED = [
  ["household_staples", 1000, "hook"],
  ["list_item_events.checked_by", 500, "hook"],
  ["get_list_items_for_households", 1000, "hook"],
  ["get_list_items_for_household", 1000, "hook"],
  ["user_hidden_items", 1000, "hook"],
  ["catalog_items.global", 1000, "hook"],
  ["catalog_items.custom", 1000, "hook"],
  ["get_list_removals", 200, "hook"],
  ["household_item_photos", 1000, "hook"],
  ["meal_photos", 1000, "hook"],
  ["meal_cooks", 1000, "hook"],
  ["meals", 1000, "hook"],
  ["list_item_events.recipe", 500, "app"],
  ["provision_cycles.last_trip", 200, "app"],
];

test.each(AUDITED)("%s is guarded at its limit (%i)", (name, limit, where) => {
  const found = guarded(where === "hook" ? hook : app).filter(([n]) => n === name);
  expect(found.length).toBeGreaterThan(0);
  for (const [, l] of found) expect(l).toBe(limit);
});

test("each guard's own .limit(n) matches the read it guards", () => {
  // list_item_events reads carry .limit(500); loadCooks .limit(1000); the last-trip read .limit(200)
  expect(hook).toMatch(/\.limit\(500\);\s*\n\s*if \(evErr\)[^\n]*\n\s*assertNotTruncated\(data, 500, "list_item_events\.checked_by"\)/);
  expect(hook).toMatch(/\.limit\(1000\);[^\n]*\n[\s\S]{0,200}assertNotTruncated\(data, 1000, "meal_cooks"\)/);
  expect(app).toMatch(/\.limit\(200\)\s*\n\s*\.then\([\s\S]{0,160}assertNotTruncated\(data, 200, "provision_cycles\.last_trip"\)/);
});

test("the guard is imported once per file, and no guard names a read outside the audit", () => {
  expect(hook.match(/import \{ assertNotTruncated, ROW_CAP \} from "\.\.\/lib\/readCap";/g)).toHaveLength(1);
  expect(app.match(/import \{ assertNotTruncated \} from '\.\/lib\/readCap';/g)).toHaveLength(1);
  const names = new Set(AUDITED.map(([n]) => n));
  for (const [n] of [...guarded(hook), ...guarded(app)]) expect(names.has(n)).toBe(true);
});

test("the meals read filters its ingredient embed to live rows on the server", () => {
  const body = hook.slice(hook.indexOf("const fetchMeals = useCallback"), hook.indexOf("const fetchMeals = useCallback") + 2500);
  expect(body).toMatch(/\.is\("deleted_at", null\)\s*\n(\s*\/\/[^\n]*\n)*\s*\.is\("meal_ingredients\.deleted_at", null\)/);
});
