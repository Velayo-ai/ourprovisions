// Run: CI=true npx react-scripts test --watchAll=false src/lib/familyNews
import { newestTripUnderGoal, FAMILY_NEWS_SELECT, familyNewsLine, newsRowFromRead, pickFamilyNews, readCleared, writeCleared, startOfToday } from "./familyNews";

const NOW = new Date(2026, 11, 23, 18, 0, 0);   // local 6 pm
const at = (h, m = 0, dayShift = 0) => new Date(2026, 11, 23 + dayShift, h, m, 0).toISOString();
const NAMES = { dan: "Dan", amy: "Amy", me: "Cody" };
const firstOf = (id) => NAMES[id] || "";
const row = (over = {}) => ({ id: "t1", householdId: "h1", sessionId: "s1", wrappedBy: "dan", wrappedAt: at(10), store: "Market Basket", closed: true, testing: false, ...over });
const pick = (rows, over = {}) => pickFamilyNews({ rows, me: "me", firstOf, cleared: new Set(), places: ["h1", "e1"], now: NOW, ...over });

describe("family news — the words", () => {
  test("with a store, without one; no name, no line", () => {
    expect(familyNewsLine("Dan", "Market Basket")).toBe("Dan went shopping at Market Basket.");
    expect(familyNewsLine("Dan", null)).toBe("Dan went shopping.");
    expect(familyNewsLine("", "Market Basket")).toBeNull();
  });
});

describe("family news — the read", () => {
  test("reads the goal and the real total for one yes or no, and never keeps or says a figure (SPEC_trip_total, Dan 2026-12-25)", () => {
    for (const col of ["cart_total", "cart_items", "priced_items"]) expect(FAMILY_NEWS_SELECT).not.toContain(col);
    const row = (goal, paid_total) => newsRowFromRead({ id: "x", household_id: "h", wrapped_by: "u", wrapped_at: "2026-12-26T15:00:00Z", goal, paid_total, provision_cycles: { closed_at: "x" } });
    expect([["200.00", "185.00"], ["200.00", "200.00"], ["200.00", "200.01"], ["200.00", "60.00"], ["200.00", "60.01"], [null, "185.00"], ["200.00", null]].map(([g, p]) => row(g, p).underGoal))
      .toEqual([true, true, false, false, true, false, false]);
    expect(JSON.stringify(row("200.00", "185.00"))).not.toMatch(/185|200\.|paid|goal"/);
    expect(familyNewsLine("Dan", "Market Basket")).not.toMatch(/\$|\d/);
    expect(FAMILY_NEWS_SELECT).toMatch(/^id, household_id, session_id, wrapped_by, wrapped_at, store_name, /);
    expect(FAMILY_NEWS_SELECT).toContain("provision_cycles!inner(closed_at)");
    expect(FAMILY_NEWS_SELECT).toContain("shopping_sessions(reality_answer)");
  });
  test("a row as read → the pick's fields (embeds as object or array; a blank store is none)", () => {
    const r = newsRowFromRead({ id: "t1", household_id: "h1", session_id: "s1", wrapped_by: "u", wrapped_at: at(9), store_name: "  ",
      provision_cycles: { closed_at: at(9) }, shopping_sessions: [{ reality_answer: "testing" }] });
    expect(r).toEqual({ id: "t1", householdId: "h1", sessionId: "s1", wrappedBy: "u", wrappedAt: at(9), store: null, closed: true, testing: true, underGoal: false });
    expect(newsRowFromRead({ id: "t2", provision_cycles: null, shopping_sessions: null }).closed).toBe(false);
  });
  test("the lower bound is local midnight today", () => {
    expect(new Date(startOfToday(NOW)).getTime()).toBe(new Date(2026, 11, 23, 0, 0, 0).getTime());
  });
});

describe("family news — which trip", () => {
  test("the newest of today's, someone else's", () => {
    expect(pick([row(), row({ id: "t2", sessionId: "s2", wrappedBy: "amy", wrappedAt: at(15), store: null })])).toEqual({ id: "t2", ids: ["t2"], text: "Amy went shopping." });
  });
  test("skipped: my own, no wrapped_by, testing, not closed, yesterday, another place, no name", () => {
    expect(pick([row({ wrappedBy: "me" })])).toBeNull();
    expect(pick([row({ wrappedBy: null })])).toBeNull();
    expect(pick([row({ testing: true })])).toBeNull();
    expect(pick([row({ closed: false })])).toBeNull();
    expect(pick([row({ wrappedAt: at(23, 30, -1) })])).toBeNull();
    expect(pick([row({ householdId: "h9" })])).toBeNull();
    expect(pick([row({ wrappedBy: "stranger" })])).toBeNull();
    // a skipped newer trip lets the older one through
    expect(pick([row(), row({ id: "t2", sessionId: "s2", wrappedBy: "me", wrappedAt: at(16) })]).text).toBe("Dan went shopping at Market Basket.");
  });
  test("rows sharing a session are one trip: one line, cleared together; the store from any of them", () => {
    const home = row({ id: "t1", householdId: "h1", store: null, wrappedAt: at(10, 1) });
    const ev = row({ id: "t2", householdId: "e1", store: "Costco", wrappedAt: at(10) });
    expect(pick([home, ev])).toEqual({ id: "t1", ids: ["t1", "t2"], text: "Dan went shopping at Costco." });
    expect(pick([home, ev], { cleared: new Set(["t2"]) })).toBeNull();
  });
  test("cleared on this phone stays gone, an older trip of today doesn't take its place; a newer trip replaces it", () => {
    expect(pick([row()], { cleared: new Set(["t1"]) })).toBeNull();
    expect(pick([row({ wrappedAt: at(9) }), row({ id: "t2", sessionId: "s2", wrappedBy: "amy", wrappedAt: at(12) })], { cleared: new Set(["t2"]) })).toBeNull();
    expect(pick([row(), row({ id: "t3", sessionId: "s3", wrappedBy: "amy", wrappedAt: at(17) })], { cleared: new Set(["t1"]) }).text).toBe("Amy went shopping at Market Basket.");
  });
  test("an event's Home reads only that event's rows", () => {
    expect(pick([row({ householdId: "h1" })], { places: ["e1"] })).toBeNull();
    expect(pick([row({ householdId: "e1" })], { places: ["e1"] }).text).toBe("Dan went shopping at Market Basket.");
  });
});

describe("family news — cleared, kept per phone", () => {
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
  test("written, read back, the newest 100 kept; junk reads as none", () => {
    const s = store();
    let c = readCleared(s);
    expect(c.size).toBe(0);
    c = writeCleared(s, c, ["t1", "t2"]);
    expect([...readCleared(s)]).toEqual(["t1", "t2"]);
    for (let i = 0; i < 120; i++) c = writeCleared(s, c, [`x${i}`]);
    expect(readCleared(s).size).toBe(100);
    expect(readCleared(s).has("x119")).toBe(true);
    s.setItem("op_news_cleared", "{oops");
    expect(readCleared(s).size).toBe(0);
  });
});

describe("Home's \"Shopped today, under budget.\"", () => {
  const now = new Date(2026, 11, 26, 18);
  const r = (o) => ({ id: "a", householdId: "home", sessionId: null, wrappedBy: "u", wrappedAt: new Date(2026, 11, 26, 15).toISOString(), closed: true, testing: false, underGoal: true, ...o });
  const at = (h, d = 26) => new Date(2026, 11, d, h).toISOString();
  test.each([
    ["the newest trip came in under", [r()], true],
    ["it ran over, or was quick, or has no total", [r({ underGoal: false })], false],
    ["an earlier one of today was under, the newest wasn't", [r({ underGoal: false, wrappedAt: at(17) }), r({ id: "b" })], false],
    ["yesterday's", [r({ wrappedAt: at(15, 25) })], false],
    ["a combined trip", [r({ sessionId: "s" }), r({ id: "b", householdId: "ev", sessionId: "s", underGoal: false })], false],
    ["combined with no session: the same person, the same moment", [r(), r({ id: "b", householdId: "ev" })], false],
    ["an event's list alone", [r({ householdId: "ev" })], false],
    ["still closing, or a testing trip", [r({ closed: false }), r({ id: "b", testing: true })], false],
    ["nothing", [], false],
  ])("%s", (_, rows, want) => expect(newestTripUnderGoal(rows, "home", now)).toBe(want));
});
