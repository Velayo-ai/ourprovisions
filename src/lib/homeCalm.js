// Calm Home's figures (SPEC_home_calm, prompt cd20625). Pure: no React, no network.
import { mergeGroups, mergedChecked } from "./mergedRows";

// Home's numbers never follow the List's pill (prompt cd20625): they are always the List's All view — the home list
// plus every live event the place hosts, the same item on both drawn ONCE (lib/mergedRows, as the List's E23 rows),
// whichever pill was last tapped on the List.
//   homeRows   the place's own list rows (listRows): { id, catalogItemId, name, quantity, price }
//   eventRows  the hosted events' rows (eventRows): { id, householdId, catalogItemId, name, quantity, status, price }
//   hostedIds  the live events this place hosts (hostedLiveEvents ids); rows of any other household are not counted
//   checkedHome { list_item id → true } for the home rows
// → { total, open, checked, cost, priced } — total / open / checked as the list card counts them, cost the sum of
// qty × price, priced how many rows have a price above 0 (a merged row only when every part does, as lib/budgetLine).
export function allViewFigures({ homeRows = [], eventRows = [], hostedIds = [], checkedHome = {} } = {}) {
  const hosted = new Set(hostedIds);
  const home = (homeRows || []).filter((r) => (r.quantity || 0) > 0)
    .map((r) => ({ list: "home", id: r.id, catalogItemId: r.catalogItemId, name: r.name, qty: r.quantity || 0, price: Number(r.price) || 0, done: !!checkedHome[r.id] }));
  const evs = hosted.size ? (eventRows || []).filter((r) => hosted.has(r.householdId))
    .map((r) => ({ list: r.householdId, id: r.id, catalogItemId: r.catalogItemId, name: r.name, qty: r.quantity || 0, price: Number(r.price) || 0, done: r.status === "bought" })) : [];
  const all = [...home, ...evs];
  const byId = new Map(all.map((r) => [r.id, r]));
  const groups = evs.length ? mergeGroups(all).filter((g) => g.parts.length >= 2) : [];
  const inGroup = new Set(groups.flatMap((g) => g.parts.map((p) => p.id)));
  const units = [
    ...all.filter((r) => !inGroup.has(r.id)).map((r) => ({ done: r.done, priced: r.price > 0, cost: r.qty * r.price })),
    ...groups.map((g) => {
      const parts = g.parts.map((p) => byId.get(p.id)).filter(Boolean);
      return {
        done: mergedChecked(parts, (id) => byId.get(id)?.done),
        priced: parts.length > 0 && parts.every((p) => p.price > 0),
        cost: parts.reduce((s, p) => s + p.qty * p.price, 0),
      };
    }),
  ];
  const total = units.length;
  const checked = units.filter((u) => u.done).length;
  return {
    total, open: total - checked, checked,
    cost: units.reduce((s, u) => s + u.cost, 0),
    priced: units.filter((u) => u.priced).length,
  };
}

// Calm Home's budget line (SPEC_budget_line B8, amending SPEC_home_calm C7): one Lato line, from lib/budgetLine's
// answer, a status (no arrow, not tappable).
//   established  "~$112 of $150 · $38 to spare"  (the right part turquoise)
//   over         "~$163 of $150 · $13 over"      (the right part #A3452C)
//   learning     "~$86 so far"
//   starting, no goal, no items: nothing (null).
// → { amount, after, right: { text, tone } | null } or null.
export function calmBudgetLine(line) {
  if (!line || !line.left || !line.left.amount) return null;
  if (line.state === "established" || line.state === "over") return { amount: line.left.amount, after: line.left.after, right: line.right };
  if (line.state === "learning") return { amount: line.left.amount, after: "so far", right: null };
  return null;
}

// "IN 5 DAYS · THURSDAY, DEC 24" (C6.3): the countdown and the event's first day, in Lato caps. The countdown is
// lib/events eventCountdown's ("In 5 days", "Tomorrow", "Today", "Day 2 of 3"); the date its start, weekday spelled
// out, month short. A multi-day event already under way shows the countdown alone ("DAY 2 OF 3").
export function calmEventDateLine(countdown, startsOn) {
  const head = (countdown || "").toUpperCase();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startsOn || "");
  if (!m || /^Day /.test(countdown || "")) return head;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const when = d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }).toUpperCase();
  return head ? `${head} · ${when}` : when;
}

// Calm Home's empty On deck line (C6a, literal).
export const CALM_PLAN_SUB = "Choose a meal and what it needs goes on the list.";
