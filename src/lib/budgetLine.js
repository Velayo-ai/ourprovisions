// The List's one budget line (SPEC_budget_line B2 / B3 / B11, design chat 2026-12-21, prompt e22ce5d). Pure: the
// caller hands in the List's own total, how many of its rows have a price, how many rows there are and the goal, and
// gets back the state and every figure already formatted. No "$" attributes, no markup: components/BudgetLine draws it.
//
// The states, first match wins (B2):
//   none         no items
//   over         a goal, and the total passes it, however many rows are priced (the known prices alone are over)
//   starting     fewer than half the rows priced: "Getting to know your prices"
//   learning     some row unpriced: "~$86 so far · 9 of 13 priced" (never "to spare", and no bar)
//   established  every row priced, a goal: "~$112 of $150 · $38 to spare", the bar total ÷ goal
//   nogoal       every row priced, no goal: "~$112 for 13 items · Set a goal →"
//
// The figures add up on screen (B3): whole dollars when the goal is whole (or not set), the total is $10 or more and
// the difference $1 or more; the total is rounded first and the difference taken from the rounded total. Otherwise
// all of them in cents. The goal itself is always goalAmount's. "Over" is judged on the amounts before rounding (to
// the cent, so float noise in a sum of qty × price never tips it).
import { goalAmount } from "./budgetGoal";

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

// The shared format decision (B3): { whole, total, diff } for a total and a goal (goal may be null). `total` and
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

const itemsWord = (n) => (n === 1 ? "item" : "items");

// budgetLine({ total, priced, items, goal, offerGoal }) → the line's state and words.
//   offerGoal (default true): false on an event's own pill (B5), where the home's goal doesn't apply: no
//   "Set a goal →" and no "$150 goal".
// Returns { state, whole, total, goal, diff, pct, bar, priced, items, left, right }:
//   left  = { amount: "~$112", after: "of $150" } or { text: "Getting to know your prices" }
//   right = { text, tone: "spare" | "over" | "neutral" | "link" } or null
//   bar   = true when the bar is drawn (over, established); pct its fill, 0–100
export function budgetLine({ total = 0, priced = 0, items = 0, goal = null, offerGoal = true } = {}) {
  const n = Math.max(0, Math.floor(Number(items) || 0));
  const p = Math.min(n, Math.max(0, Math.floor(Number(priced) || 0)));
  if (n === 0) return { state: "none", whole: true, total: null, goal: null, diff: null, pct: null, bar: false, priced: 0, items: 0, left: null, right: null };
  const totalC = toCents(total);
  const goalC = offerGoal ? goalCentsOf(goal) : null;
  const f = figures(totalC, goalC);
  const goalText = goalC === null ? null : goalAmount(goalC / 100);
  const base = { whole: f.whole, total: f.total, goal: goalText, diff: f.diff, priced: p, items: n };
  const amount = `~$${f.total}`;
  const setGoal = offerGoal ? { text: "Set a goal →", tone: "link" } : null;

  if (goalC !== null && totalC > goalC) {
    return { ...base, state: "over", pct: 100, bar: true,
      left: { amount, after: `of $${goalText}` }, right: { text: `$${f.diff} over`, tone: "over" } };
  }
  if (p * 2 < n) {
    return { ...base, state: "starting", pct: null, bar: false,
      left: { text: "Getting to know your prices" },
      right: goalC !== null ? { text: `$${goalText} goal`, tone: "neutral" } : setGoal };
  }
  if (p < n) {
    return { ...base, state: "learning", pct: null, bar: false,
      left: { amount, after: "so far" }, right: { text: `${p} of ${n} priced`, tone: "neutral" } };
  }
  if (goalC !== null) {
    return { ...base, state: "established", pct: Math.min(100, (totalC / goalC) * 100), bar: true,
      left: { amount, after: `of $${goalText}` }, right: { text: `$${f.diff} to spare`, tone: "spare" } };
  }
  return { ...base, state: "nogoal", pct: null, bar: false,
    left: { amount, after: `for ${n} ${itemsWord(n)}` }, right: setGoal };
}

// The Budget sheet's coverage line (B6.3): "All 13 items have a price" / "9 of 13 items have a price".
export function coverageLine(priced, items) {
  const n = Math.max(0, Math.floor(Number(items) || 0));
  const p = Math.min(n, Math.max(0, Math.floor(Number(priced) || 0)));
  if (n === 0) return "";
  if (n === 1) return p ? "The 1 item has a price" : "The 1 item has no price yet";
  if (p === n) return `All ${n} items have a price`;
  if (p === 0) return `None of the ${n} items have a price yet`;
  return `${p} of ${n} items ${p === 1 ? "has" : "have"} a price`;
}

// The sheet's "In the cart" / "Still to get" (B6.4): the same format as the line's total, and they sum to it on
// screen — in whole dollars the cart is rounded and the rest taken from the rounded total. `left` is how many rows
// are still to get: when some are left and none of them carries a price (their amount is 0), `still` is null and the
// sheet says "No prices yet" (Dan's budget walk, 2026-12-21); "0.00" stays for nothing left to get.
export function cartSplit({ total = 0, checked = 0, whole = false, left = 0 } = {}) {
  const totalC = toCents(total);
  const cartC = Math.min(totalC, Math.max(0, toCents(checked)));
  const unpriced = (Number(left) || 0) > 0 && totalC - cartC === 0;
  if (whole) {
    const t = Math.round(totalC / 100), c = Math.min(t, Math.round(cartC / 100));
    return { cart: String(c), still: unpriced ? null : String(t - c) };
  }
  return { cart: (cartC / 100).toFixed(2), still: unpriced ? null : ((totalC - cartC) / 100).toFixed(2) };
}

// The All done card's money line (B11). null when any row is unpriced, prices are off, or the list is empty.
// Under the goal: { amount: "112", under: "38" }; over, exactly on it, no goal, or an event's own pill (goal null):
// { amount: "163", under: null }. The card writes "About $112 · $38 under our goal".
export function allDoneLine({ total = 0, priced = 0, items = 0, goal = null, prices = true } = {}) {
  const n = Math.max(0, Math.floor(Number(items) || 0));
  if (!prices || n === 0 || (Number(priced) || 0) < n) return null;
  const totalC = toCents(total);
  const goalC = goalCentsOf(goal);
  const f = figures(totalC, goalC);
  return { amount: f.total, under: goalC !== null && totalC < goalC ? f.diff : null };
}
