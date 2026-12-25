// The harness's run policy as data (tools/harness/walkmap.json; SPEC_fast_dev_push, 2026-12-21, prompt 0ef24fa). Static
// checks only: tier.js plans from this file, so a smoke walk that doesn't exist, isn't on its build or sits in quarantine
// would quietly shrink the smoke set.
const fs = require("fs");
const path = require("path");
const MAP = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "tools", "harness", "walkmap.json"), "utf8"));

const idOf = (ref) => ref.split(":")[0];

test("fast-dev is the mode; the pre-push build has a smoke set", () => {
  expect(MAP.policy.mode).toBe("fast-dev");
  expect(MAP.policy.fastDev.closest).toBeGreaterThanOrEqual(1);
  expect(MAP.policy.fastDev.closest).toBeLessThanOrEqual(3);
  expect(Array.isArray(MAP.smoke[MAP.policy.incubate.build])).toBe(true);
});

test("Dan's smoke list (2026-12-21) is the pre-push smoke set, with budget-goal", () => {
  const ids = MAP.smoke[MAP.policy.incubate.build].map(idOf);
  for (const id of ["one-add", "shop-burst", "toasts", "others", "categories-persist-short", "meal-auto-add-short", "wagon", "picker-frame", "budget-goal"]) expect(ids).toContain(id);
  expect(ids.filter((id) => id === "cold-shop" || id === "ask-offline")).toHaveLength(1);
  expect(MAP.smoke[MAP.policy.incubate.build]).toContain("shop-burst:phone");
  expect(MAP.smoke[MAP.policy.incubate.build]).toContain("wagon:phone");
  expect(ids).not.toContain("idle-tap");   // only through smokeIf
  expect(MAP.smokeIf.some((s) => s.walks.includes("idle-tap"))).toBe(true);
});

test.each(Object.entries(MAP.smoke).filter(([, list]) => Array.isArray(list)))("smoke.%s: every walk exists, runs on that build, and isn't quarantined", (b, list) => {
  for (const ref of list) {
    const [id, view] = ref.split(":");
    const w = MAP.walks[id];
    expect(w).toBeDefined();
    expect(w.builds).toContain(b);
    if (view) expect(Object.keys(w.views || {})).toContain(view);
    expect((MAP.quarantine || []).some((q) => q.walk === id || q.walk === ref)).toBe(false);
  }
});

test("quarantine is a list of {walk, since, reason} naming real walks", () => {
  expect(Array.isArray(MAP.quarantine)).toBe(true);
  for (const q of MAP.quarantine) {
    expect(MAP.walks[idOf(q.walk)]).toBeDefined();
    expect(q.since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof q.reason).toBe("string");
  }
});

test("a short form shares its walk's file, sets OP_SHORT and never needs the pair", () => {
  const shorts = Object.entries(MAP.walks).filter(([, w]) => w.shortOf);
  expect(shorts.map(([id]) => id).sort()).toEqual(["categories-persist-short", "meal-auto-add-short"]);
  for (const [, w] of shorts) {
    expect(w.cmd).toBe(MAP.walks[w.shortOf].cmd);
    expect(w.env.OP_SHORT).toBe("1");
    expect(w.needsPair).toBeFalsy();
  }
});

test("migrations and edge functions always ask; the queue files ask on a code change", () => {
  expect(MAP.policy.incubateEscalate.always).toEqual(["migrations/**", "supabase/**"]);
  expect(MAP.policy.incubateEscalate.files).toContain("src/lib/checkQueue.js");
  expect(MAP.policy.incubateEscalate.files).not.toContain("migrations/**");
});

test("exp/one-add and exp/calm-home are out of the nightly; the keyboard-fake walks are labelled simulated", () => {
  expect(MAP.policy.fastDev.nightlySkipExp).toEqual(["exp/one-add", "exp/calm-home"]);
  for (const id of ["sheet-keyboard", "sheet-frame", "toast-place", "list-scroll", "aisle-sheet"]) expect(MAP.walks[id].simulated).toBe("keyboard");
});
