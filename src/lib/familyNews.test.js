// Run: CI=true npx react-scripts test --watchAll=false src/lib/familyNews
import { FAMILY_NEWS_SELECT, familyNewsLine, newsRowFromRead, pickFamilyNews, readCleared, writeCleared, startOfToday } from "./familyNews";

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
  test("never selects a money column; the cycle and the testing mark ride along", () => {
    for (const col of ["cart_total", "cart_items", "priced_items", "goal"]) expect(FAMILY_NEWS_SELECT).not.toContain(col);
    expect(FAMILY_NEWS_SELECT).toMatch(/^id, household_id, session_id, wrapped_by, wrapped_at, store_name, /);
    expect(FAMILY_NEWS_SELECT).toContain("provision_cycles!inner(closed_at)");
    expect(FAMILY_NEWS_SELECT).toContain("shopping_sessions(reality_answer)");
  });
  test("a row as read → the pick's fields (embeds as object or array; a blank store is none)", () => {
    const r = newsRowFromRead({ id: "t1", household_id: "h1", session_id: "s1", wrapped_by: "u", wrapped_at: at(9), store_name: "  ",
      provision_cycles: { closed_at: at(9) }, shopping_sessions: [{ reality_answer: "testing" }] });
    expect(r).toEqual({ id: "t1", householdId: "h1", sessionId: "s1", wrappedBy: "u", wrappedAt: at(9), store: null, closed: true, testing: true });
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
