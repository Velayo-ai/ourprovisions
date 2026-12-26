// SPEC_trip_total §3 (Dan 2026-12-25): the shopper's words and the family's, from one rule.
// Run: CI=true npx react-scripts test --watchAll=false src/lib/tripScore
import { tripKind, atOrUnderGoal, groupTrips, earlierTrips, holdsUp, tripWords, tripQuestion, lastTripQuestion, cleanAmount, amountCents, amountText, centsOf } from "./tripScore";

const G = 20000;
const w = (paid, over = {}) => tripWords({ paidC: Math.round(paid * 100), goalC: G, our: true, ...over });
const say = (paid, over) => { const x = w(paid, over); return [x.line1, x.line2]; };
const e = (...paid) => paid.map((p) => ({ paidC: p === null ? null : p * 100, goalC: G, counts: p !== null && p * 2 >= 200 }));

describe("section 3's table (goal $200)", () => {
  test.each([
    [24, "Quick trip.", null],
    [231, "Life happens.", "$31 over our goal. Let's work on it together."],
    [208, "Good trip.", "$8 over our goal. That's close."],
    [185, "Great trip.", "$15 under our goal."],
    [200, "Great trip.", "Right on our goal."],
    [80, "Great trip.", "$120 under our goal."],
    [172, "Great trip.", "$28 under our goal."],
  ])("$%s", (paid, one, two) => expect(say(paid)).toEqual([one, two]));
  test("no goal: Good to know., nothing about a goal", () => {
    [null, 0].forEach((goalC) => expect(say(185, { goalC })).toEqual(["Good to know.", null]));
  });
  test("a combined trip: Good to know., whatever the goal", () => {
    const x = w(240, { combined: true });
    expect([x.line1, x.line2, x.parts, x.amount]).toEqual(["Good to know.", null, [], "$240"]);
  });
  test("no total: nothing", () => { [null, 0, undefined].forEach((paidC) => expect(tripWords({ paidC, goalC: G })).toBeNull()); });
  test("your goal until Our is earned", () => {
    expect(say(208, { our: false })[1]).toBe("$8 over your goal. That's close.");
  });
});

describe("every edge, to the cent: the shopper's words and the family's", () => {
  test.each([
    [59.99, "quick", false], [60.00, "quick", false], [60.01, "great", true],
    [99.99, "great", true], [100.00, "great", true],
    [179.99, "great", true], [180.00, "great", true], [200.00, "great", true],
    [200.01, "good", false], [220.00, "good", false], [220.01, "life", false],
  ])("$%s is %s; under budget for the family: %s", (paid, kind, family) => {
    const t = { paidC: Math.round(paid * 100), goalC: G };
    expect(tripKind(t)).toBe(kind);
    expect(atOrUnderGoal(t)).toBe(family);
  });
  test("magnificent needs more than 10 % under and at least half the goal", () => {
    const earlier = e(195, 190);
    expect(w(180.00, { earlier }).kind).toBe("great");
    expect(w(179.99, { earlier }).kind).toBe("magnificent");
    expect(w(100.00, { earlier }).kind).toBe("magnificent");
    expect(w(99.99, { earlier }).kind).toBe("great");
  });
  test("a goal in cents, and a difference under a dollar, read in cents", () => {
    expect(say(100, { goalC: 10050 })[1]).toBe("$0.50 under our goal.");
    expect(say(199.70)[1]).toBe("$0.30 under our goal.");
    expect(say(150.25, { goalC: 15550 })[1]).toBe("$5.25 under our goal.");
  });
  test("the figures add up: the paid amount is rounded first", () => {
    const x = w(185.40);
    expect([x.amount, x.line2]).toEqual(["$185", "$15 under our goal."]);
  });
  test("the family is never told on a combined trip, with no goal or with no total", () => {
    expect(atOrUnderGoal({ paidC: 18500, goalC: G, combined: true })).toBe(false);
    expect(atOrUnderGoal({ paidC: 18500, goalC: null })).toBe(false);
    expect(atOrUnderGoal({ paidC: null, goalC: G })).toBe(false);
  });
});

describe("it holds up", () => {
  test("two earlier trips at 195 and 190 → Magnificent.", () => expect(say(172, { earlier: e(195, 190) })).toEqual(["Magnificent.", "$28 under our goal."]));
  test("240 and 215: 627 against 600 → Great trip.", () => expect(say(172, { earlier: e(240, 215) })).toEqual(["Great trip.", "$28 under our goal."]));
  test("215 just before, 195 before it → makes up for last time", () => expect(say(172, { earlier: e(215, 195) })).toEqual(["Magnificent.", "$28 under our goal. That makes up for last time."]));
  test("the one over wasn't the last one: no makes-up line", () => expect(say(172, { earlier: e(195, 215) })[1]).toBe("$28 under our goal."));
  test("the earlier trips were already under their goals together: nothing to make up", () => expect(say(172, { earlier: e(205, 150) })).toEqual(["Magnificent.", "$28 under our goal."]));
  test("a trip in between that nobody entered: last time isn't known", () => expect(say(172, { earlier: e(null, 215, 195) })[1]).toBe("$28 under our goal."));
  test("none, one, or not read → Great trip.", () => { [[], e(190), null].forEach((earlier) => expect(w(172, { earlier }).kind).toBe("great")); });
  test("80 doesn't count, and 652 is over 600", () => expect(w(172, { earlier: e(80, 240, 240) }).kind).toBe("great"));
  test("the newest three only", () => {
    expect(holdsUp({ paidC: 17200, goalC: G, earlier: e(200, 200, 200, 900) }).ok).toBe(true);
    expect(w(80, { earlier: e(195, 190) }).line1).toBe("Great trip.");
  });
});

describe("the finish has no estimate (P10), and line 2 comes in its sentences (P16)", () => {
  test("whatever the list's prices came to, the words are the same", () => {
    [185, 208, 231, 172, 200, 80, 24].forEach((p) => expect(w(p, { plannedC: 19000 })).toEqual(w(p)));
    expect(JSON.stringify(w(185, { plannedC: 19000 }))).not.toMatch(/guess|190/);
  });
  test("the first sentence takes the question's place, a second goes under the amount", () => {
    expect(w(185).parts).toEqual(["$15 under our goal."]);
    expect(w(208).parts).toEqual(["$8 over our goal.", "That's close."]);
    expect(w(231).parts).toEqual(["$31 over our goal.", "Let's work on it together."]);
    expect(w(172, { earlier: e(215, 195) }).parts).toEqual(["$28 under our goal.", "That makes up for last time."]);
    expect(w(24).parts).toEqual([]);
  });
  test("one sentence for a screen reader", () => {
    expect(w(208).sentence).toBe("Good trip. $8 over our goal. That's close.");
    expect(w(24).sentence).toBe("Quick trip.");
  });
});

describe("records of one trip", () => {
  const r = (id, over = {}) => ({ id, householdId: "h", cycleId: `c-${id}`, sessionId: null, wrappedBy: "dan", wrappedAt: "2026-12-20T15:00:00Z", paidC: 19000, goalC: G, ...over });
  test("a session joins them; with none, the same person at the same time", () => {
    expect(groupTrips([r("a", { sessionId: "s" }), r("b", { householdId: "ev", sessionId: "s", wrappedAt: "2026-12-20T15:00:01Z" })])).toHaveLength(1);
    expect(groupTrips([r("a"), r("b", { householdId: "ev" })])).toHaveLength(1);
    expect(groupTrips([r("a"), r("b", { wrappedBy: "amy" })])).toHaveLength(2);
    expect(groupTrips([r("a", { wrappedBy: null }), r("b", { wrappedBy: null })])).toHaveLength(2);
  });
  test("the place's own earlier trips, within 30 days; combined, testing, later and this one left out or not counted", () => {
    const rows = [
      r("now", { wrappedAt: "2026-12-25T10:00:00Z" }),
      r("later", { wrappedAt: "2026-12-26T10:00:00Z" }),
      r("ok", { wrappedAt: "2026-12-22T10:00:00Z" }),
      r("test", { wrappedAt: "2026-12-21T10:00:00Z", testing: true }),
      r("both", { wrappedAt: "2026-12-20T10:00:00Z", sessionId: "s" }), r("ev", { householdId: "ev", wrappedAt: "2026-12-20T10:00:00Z", sessionId: "s" }),
      r("small", { wrappedAt: "2026-12-19T10:00:00Z", paidC: 9999 }),
      r("old", { wrappedAt: "2026-11-24T10:00:00Z" }),
    ];
    expect(earlierTrips(rows, { place: "h", before: "2026-12-25T10:00:00Z", skipCycle: "c-now" }).map((x) => x.counts)).toEqual([true, false, false]);
  });
});

describe("the question and the field", () => {
  test("the question", () => {
    expect(tripQuestion({ scored: true, our: true })).toBe("How did we do?");
    expect(tripQuestion({ scored: true })).toBe("How did you do?");
    expect(tripQuestion({})).toBe("What did it come to?");
    expect(lastTripQuestion({ scored: true, our: true })).toBe("How did we do on the last trip?");
    expect(lastTripQuestion({ scored: true, our: true, store: "Market Basket" })).toBe("How did we do at Market Basket?");
    expect(lastTripQuestion({})).toBe("What did the last trip come to?");
    expect(lastTripQuestion({ store: "Market Basket" })).toBe("What did Market Basket come to?");
  });
  test("the text: digits, one point, two decimals, under 100,000", () => {
    [["185", 18500], ["$185.40", 18540], ["185,40", 18540], ["1,185.40", 118540], ["185.456", 18545], ["", null], ["0", null], ["0.00", null], [".", null], [".5", 50], ["1234567", 1234500], ["abc", null], ["1.2.3", 123]]
      .forEach(([t, c]) => expect([t, amountCents(t)]).toEqual([t, c]));
    expect(cleanAmount("99999.999")).toBe("99999.99");
    expect([18500, 18540, null, 0].map(amountText)).toEqual(["185", "185.40", "", ""]);
    expect([centsOf("187.46"), centsOf(null), centsOf("x")]).toEqual([18746, null, null]);
  });
});
