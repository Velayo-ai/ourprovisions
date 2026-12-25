// WHAT A TRIP CAME TO, IN WORDS (SPEC_trip_total §3, P8–P12; Dan 2026-12-25). Pure: no React, no network, no storage.
// The one place that judges a real total against its goal: the shopper's words (All done, the List, Home) and the
// family's "Shopped today, under budget." both come from tripKind, so they can never disagree.
//
//   none       no total
//   nogoal     no goal, or a combined trip (one receipt can't be split)     Good to know.
//   quick      30 % of the goal or less                                      Quick trip.
//   life       more than 10 % over                                           Life happens.
//   good       over, by up to and including 10 %                             Good trip.
//   great      at the goal, or under it                                      Great trip.
//   magnificent  more than 10 % under, at least half the goal, and it holds up
//
// Judged to the cent. The figures follow lib/budgetLine's rounding (B3), so they always add up on screen.
import { figures } from "./budgetLine";

export const EARLIER_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export const centsOf = (n) => (n === null || n === undefined || n === "" || !Number.isFinite(Number(n)) ? null : Math.round(Number(n) * 100));
const positive = (c) => (Number.isFinite(c) && c > 0 ? c : null);

// The kind, before "it holds up" (which needs the earlier trips): tripWords raises great to magnificent.
export function tripKind({ paidC = null, goalC = null, combined = false } = {}) {
  const paid = positive(paidC), goal = positive(goalC);
  if (paid === null) return "none";
  if (goal === null || combined) return "nogoal";
  if (paid * 10 <= goal * 3) return "quick";
  if (paid * 10 > goal * 11) return "life";
  if (paid > goal) return "good";
  return "great";
}

// The family's words (Home): at or under the goal, and not a quick or a combined trip. Never a figure.
export const atOrUnderGoal = (t) => tripKind(t) === "great";

// RECORDS OF ONE SHOPPING TRIP: a home and its event lists closed in one Wrap up. They share a session; with none, the
// same person and the same wrap-up time. rows: { id, sessionId, wrappedBy, wrappedAt, … } → arrays, newest trip first.
export function groupTrips(rows) {
  const out = [];
  const at = (r) => Date.parse(r.wrappedAt) || 0;
  [...(rows || [])].sort((a, b) => at(b) - at(a)).forEach((r) => {
    const g = out.find((x) => x.some((y) => (r.sessionId && y.sessionId ? r.sessionId === y.sessionId
      : !!r.wrappedBy && r.wrappedBy === y.wrappedBy && at(r) === at(y))));
    if (g) g.push(r); else out.push([r]);
  });
  return out;
}

// The place's trips before this one, newest first, as "it holds up" reads them: { paidC, goalC, counts }.
//   counts   a real total and a goal, at least half the goal, not a combined trip
// rows: this place's and its events' records ({ householdId, paidC, goalC, testing, … }); before: this trip's time (ISO).
export function earlierTrips(rows, { place, before, skipCycle = null } = {}) {
  const t = Date.parse(before);
  return groupTrips((rows || []).filter((r) => r && !r.testing))
    .map((g) => ({ g, own: g.find((r) => r.householdId === place) }))
    .filter(({ own }) => own && own.cycleId !== skipCycle && Date.parse(own.wrappedAt) < t && t - Date.parse(own.wrappedAt) <= EARLIER_DAYS * DAY)
    .map(({ g, own }) => {
      const paidC = positive(own.paidC), goalC = positive(own.goalC);
      return { paidC, goalC, counts: g.length === 1 && paidC !== null && goalC !== null && paidC * 2 >= goalC };
    });
}

// Other weeks aren't absorbing the saving: at least two earlier trips count, and this one with the newest three of them
// is at or under their goals together. → { ok, makesUp }.
//   makesUp  the trip just before this one ran over, and this one brings the total back to or under the goals. "Just
//            before" passes over a quick trip or a top-up, never over a trip whose total nobody entered.
export function holdsUp({ paidC, goalC, earlier = [] } = {}) {
  const three = (earlier || []).filter((e) => e.counts).slice(0, 3);
  if (three.length < 2) return { ok: false, makesUp: false };
  const paid = three.reduce((s, e) => s + e.paidC, 0), goals = three.reduce((s, e) => s + e.goalC, 0);
  const ok = paid + paidC <= goals + goalC;
  const last = (earlier || []).find((e) => e.counts || e.paidC === null);
  return { ok, makesUp: ok && paid > goals && !!last && last.counts && last.paidC > last.goalC };
}

const LINE1 = { nogoal: "Good to know.", quick: "Quick trip.", life: "Life happens.", good: "Good trip.", great: "Great trip.", magnificent: "Magnificent." };

// The words for a kept total, or null with none.
//   earlier   earlierTrips(…), or null when they couldn't be read ("Great trip.", never "Magnificent.")
//   plannedC  the cart's total by the List's prices, or null unless EVERY item in the cart had a price
//   our       the earned-Our rule
// → { kind, line1, line2, guess, amount, leads, sentence }
//   leads     line 1 takes the place of "All done."; false: it goes under it
//   amount    "$185", for the List afterwards ("$185. Great trip.")
//   sentence  the whole result, once, for a screen reader
export function tripWords({ paidC = null, goalC = null, combined = false, earlier = null, plannedC = null, our = false } = {}) {
  const paid = positive(paidC);
  let kind = tripKind({ paidC, goalC, combined });
  if (kind === "none") return null;
  const scored = kind !== "nogoal";
  const f = figures(paid, scored ? goalC : null);
  const goalWord = `${our ? "our" : "your"} goal`;
  let line2 = null;
  if (kind === "life") line2 = `$${f.diff} over ${goalWord}. Let's work on it together.`;
  else if (kind === "good") line2 = `$${f.diff} over ${goalWord}. That's close.`;
  else if (kind === "great") {
    line2 = paid === goalC ? `Right on ${goalWord}.` : `$${f.diff} under ${goalWord}.`;
    if (paid * 10 < goalC * 9 && paid * 2 >= goalC) {
      const h = holdsUp({ paidC: paid, goalC, earlier: earlier || [] });
      if (h.ok) kind = "magnificent";
      if (h.makesUp) line2 += " That makes up for last time.";
    }
  }
  // The estimate, once, last and quietly (P10): the list's guess, never a difference.
  const planned = positive(plannedC);
  const guess = planned !== null && !combined && kind !== "quick" && kind !== "life"
    ? `${our ? "Our" : "Your"} list guessed about $${figures(planned, null).total}.` : null;
  const line1 = LINE1[kind];
  return {
    kind, line1, line2, guess, amount: `$${f.total}`,
    leads: kind === "good" || kind === "great" || kind === "magnificent",
    sentence: [line1, line2, guess].filter(Boolean).join(" "),
  };
}

// The question (P11). scored: there is a goal to measure against, and the trip isn't combined. On Home it names the last
// trip, or the store when it's known.
export function tripQuestion({ scored = false, our = false } = {}) {
  return scored ? `How did ${our ? "we" : "you"} do?` : "What did it come to?";
}
export function lastTripQuestion({ scored = false, our = false, store = null } = {}) {
  if (scored) return `How did ${our ? "we" : "you"} do ${store ? `at ${store}` : "on the last trip"}?`;
  return `What did ${store || "the last trip"} come to?`;
}

// THE FIELD'S TEXT: digits and one separator, at most 5 whole digits and 2 decimals, so nothing the database refuses
// (0 < total < 100,000) can be typed. A decimal comma reads as a point. Empty or zero is no total.
export function cleanAmount(text) {
  const s = String(text || "").replace(/,(?=\d{3}(\D|$))/g, "").replace(/,/g, ".").replace(/[^\d.]/g, "");
  const i = s.indexOf(".");
  const whole = (i < 0 ? s : s.slice(0, i)).replace(/^0+(?=\d)/, "").slice(0, 5);
  return i < 0 ? whole : `${whole}.${s.slice(i + 1).replace(/\./g, "").slice(0, 2)}`;
}
export function amountCents(text) {
  const n = parseFloat(cleanAmount(text));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
export const amountText = (cents) => (positive(cents) === null ? "" : cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2));
