// The words about the list's money (SPEC_calm_list, with the table in SPEC_category_estimates section 3) and the goal
// sheet's bar (SPEC_calm_list L15 to L17). Pure: the caller hands in the estimate, how many of its rows took a typical
// price (lib/estimate), how many rows there are and the goal, and gets back every figure already formatted. No markup:
// components/BudgetLine draws it.
//
// The figures add up on screen (B3). With any typical price in it the estimate is in whole dollars, always. Otherwise:
// whole dollars when the goal is whole (or not set), the total is $10 or more and the difference $1 or more; else cents.
// No figure here ends in ".00" (G9; the trip total's own words, lib/tripScore, are not the estimate's).
// The total is rounded first and the difference taken from the rounded total. The goal itself is always goalAmount's.
// "Over" is judged on the figure as said: to the dollar with a typical price in it, else to the cent.
import { goalAmount } from "./budgetGoal";
import { estimateTotal } from "./estimate";

const toCents = (n) => Math.round((Number(n) || 0) * 100);
const goalCentsOf = (goal) => {
  const n = Number(goal);
  return goal != null && goal !== "" && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

// "Priced" = a price above 0. A merged row (E23) is priced only when every one of its parts is.
export function isPriced(row) {
  if (!row) return false;
  if (row.merged && Array.isArray(row.parts)) return row.parts.length > 0 && row.parts.every((p) => (Number(p.price) || 0) > 0);
  return (Number(row.price) || 0) > 0;
}

export function countPriced(rows) {
  return (rows || []).reduce((n, r) => n + (isPriced(r) ? 1 : 0), 0);
}

// The shared format decision (B3), for a total of known prices: { whole, total, diff } for a total and a goal (goal may be null). `total` and
// `diff` are plain numbers-as-text, no "$"; diff is null with no goal.
export function figures(totalC, goalC) {
  const goalWhole = goalC === null || goalC % 100 === 0;
  const exactDiff = goalC === null ? null : Math.abs(goalC - totalC);
  const whole = goalWhole && totalC >= 1000 && (exactDiff === null || exactDiff >= 100);
  if (whole) {
    const t = Math.round(totalC / 100);
    return { whole, total: String(t), diff: goalC === null ? null : String(Math.abs(goalC / 100 - t)) };
  }
  return { whole, total: (totalC / 100).toFixed(2), diff: exactDiff === null ? null : (exactDiff / 100).toFixed(2) };
}

// The same three with typical prices in the total: whole dollars (totalC is already rounded), and what the goal leaves.
const trimmed = (f) => ({ ...f, total: noZeros(f.total), diff: noZeros(f.diff) });
const estimateFigures = (totalC, goalC, guessed) => (guessed > 0
  ? { whole: true, total: String(totalC / 100), diff: goalC === null ? null : goalAmount(Math.abs(goalC - totalC) / 100) }
  : trimmed(figures(totalC, goalC)));

// As the estimate says a figure (SPEC_category_estimates G9): "5", never "5.00"; "4.99" keeps its cents.
const noZeros = (text) => (text === null ? null : goalAmount(text));

const count = (v) => Math.max(0, Math.floor(Number(v) || 0));

// goalProgress({ total, guessed, items, goal, offerGoal }) → what the goal sheet draws above its field with a goal set
// (L16): { words, over, pct, whole }. words = the List's own (moneyWords); pct = the bar's fill, 0–100; whole = the format
// cartSplit follows. null with no goal, nothing on the list, or on an event's own pill (B5): the sheet starts at its field.
export function goalProgress({ total = 0, guessed = 0, items = 0, goal = null, offerGoal = true } = {}) {
  const goalC = offerGoal ? goalCentsOf(goal) : null;
  if (goalC === null || count(items) === 0) return null;
  const totalC = toCents(estimateTotal(total, guessed));
  return {
    words: moneyWords({ total, guessed, items, goal }), over: totalC > goalC,
    pct: Math.min(100, (totalC / goalC) * 100), whole: estimateFigures(totalC, goalC, guessed).whole,
  };
}

// The goal sheet's one hint (L17), only when a typical price is in the estimate.
export const GUESS_LINE = "Some prices are our best guess. To set your own, swipe an item while you're adding.";

// "Set a goal" is the one thing on the line to do, so it alone is teal (L14): the words, split for drawing.
export const SET_GOAL = "Set a goal";
export function splitSetGoal(text) {
  const t = text || "";
  return t.endsWith(SET_GOAL) ? { before: t.slice(0, -SET_GOAL.length), link: SET_GOAL } : { before: t, link: "" };
}

// The sheet's "In the cart" / "Still to get" (B6.4): the same prices and format as the line's total, and they sum to it
// on screen — in whole dollars the cart is rounded and the rest taken from the rounded total.
export function cartSplit({ total = 0, checked = 0, whole = false } = {}) {
  const totalC = toCents(total);
  const cartC = Math.min(totalC, Math.max(0, toCents(checked)));
  if (whole) {
    const t = Math.round(totalC / 100), c = Math.min(t, Math.round(cartC / 100));
    return { cart: String(c), still: String(t - c) };
  }
  return { cart: goalAmount(cartC / 100), still: goalAmount((totalC - cartC) / 100) };
}

// CALM LIST (SPEC_calm_list, Dan 2026-12-25; every item counts, SPEC_category_estimates section 3): one quiet line of
// words, on the List under "Our list" and on the add sheet under its title.
//   nothing on the list      the List null; the add sheet "$200 goal" / "Set a goal"
//   over the goal            "Estimate $213 · $13 over goal"
//   a goal, at or under it   "Estimate $60 · $140 remaining" (exactly on it: "$0 remaining")
//   no goal                  "Estimate $60 · Set a goal"
// offerGoal false (an event's own pill): the home's goal doesn't apply, so "Estimate $60" alone.
// null: the caller's own words stand (the counts line on the List, "What do we need?" on the add sheet).
export function moneyWords({ total = 0, guessed = 0, items = 0, goal = null, offerGoal = true, sheet = false } = {}) {
  const goalC = offerGoal ? goalCentsOf(goal) : null;
  if (count(items) === 0) {
    if (!offerGoal || !sheet) return null;
    return goalC === null ? SET_GOAL : `$${goalAmount(goalC / 100)} goal`;
  }
  const totalC = toCents(estimateTotal(total, guessed));
  const f = estimateFigures(totalC, goalC, guessed);
  const about = `Estimate $${f.total}`;
  if (goalC === null) return offerGoal ? `${about} · ${SET_GOAL}` : about;
  if (goalC === totalC) return `Estimate $${goalAmount(goalC / 100)} · $0 remaining`;
  return `${about} · $${f.diff} ${totalC > goalC ? "over goal" : "remaining"}`;
}

// A row's cost on the List (SPEC_calm_list L4; only a price the family set, SPEC_category_estimates G2): "$15", cents only when there are any ("$4.99"). null with no price.
export function rowCost(subtotal) {
  const c = toCents(subtotal);
  return c > 0 ? `$${goalAmount(c / 100)}` : null;
}

// The add sheet's line moves with every tap, before the server answers (SPEC_calm_list section 3): the list's rows at
// the quantities this phone is showing, plus the items whose first + is still on its way (the "pre:<catalog id>" keys).
// They are read as lib/listPicker itemStatus reads them, so the line and a row's stepper never disagree.
//   catalog  [{ id, name }];  returns rows shaped like listRows, quantity above 0 only
export function liveRows(listRows, quantities, catalog) {
  const q = quantities || {};
  const rows = (listRows || []).map((r) => (r.id in q ? { ...r, quantity: q[r.id] } : r));
  const have = new Set(rows.map((r) => r.catalogItemId));
  const coming = (catalog || []).filter((c) => c && !have.has(c.id) && q[`pre:${c.id}`] > 0)
    .map((c) => ({ id: `pre:${c.id}`, catalogItemId: c.id, name: c.name, quantity: q[`pre:${c.id}`] }));
  return [...rows, ...coming].filter((r) => (r.quantity || 0) > 0);
}
