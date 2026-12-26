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

// CALM LIST (SPEC_calm_list, Dan 2026-12-25): the same figures in one quiet line of words, on the List under "Our list"
// and on the add sheet under its title. First match wins:
//   nothing on the list         the List null; the add sheet "$200 goal" / "Set a goal"
//   no item has a price         the List "3 items · $200 goal" / "3 items · Set a goal"; the add sheet as above
//   over the goal               "Estimate $213 · $13 over goal", however many rows are priced
//   some row has no price       "Estimate $15 so far" (never "remaining": the missing one could be the $40 roast)
//   every row priced, a goal    "Estimate $15 · $185 remaining" (exactly on it: "$0 remaining")
//   every row priced, no goal   "Estimate $15 · Set a goal"
// offerGoal false (an event's own pill): the home's goal doesn't apply, so no goal and never "Set a goal".
// null: the caller's own words stand (the counts line on the List, "What do we need?" on the add sheet).
export function moneyWords({ total = 0, priced = 0, items = 0, goal = null, offerGoal = true, sheet = false } = {}) {
  const n = Math.max(0, Math.floor(Number(items) || 0));
  const totalC = n === 0 ? 0 : toCents(total);
  const goalC = offerGoal ? goalCentsOf(goal) : null;
  // On the total, not on "priced": a merged row with one of its two prices counts as unpriced, but its money is known.
  if (totalC <= 0) {
    if (!offerGoal || (n === 0 && !sheet)) return null;
    const goalWords = goalC === null ? "Set a goal" : `$${goalAmount(goalC / 100)} goal`;
    return sheet ? goalWords : `${n} ${itemsWord(n)} · ${goalWords}`;
  }
  const f = figures(totalC, goalC);
  const about = `Estimate $${f.total}`;
  if (goalC !== null && totalC > goalC) return `${about} · $${f.diff} over goal`;
  if ((Number(priced) || 0) < n) return `${about} so far`;
  if (goalC === totalC) return `Estimate $${goalAmount(goalC / 100)} · $0 remaining`;
  if (goalC !== null) return `${about} · $${f.diff} remaining`;
  return offerGoal ? `${about} · Set a goal` : about;
}

// A row's cost on the List (SPEC_calm_list L4): "$15", cents only when there are any ("$4.99"). null with no price.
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
