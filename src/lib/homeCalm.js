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

// THE LIST'S HEADLINE (SPEC_home_calm Amendment 1 A, amending C6.2; prompt 08f41ad): a sentence a person would say
// about what the shop is for. Open items in the All view, a shared item counted once (as allViewFigures). First match:
//   1–3 open             name them: "Just milk." · "Milk and eggs." · "Milk, eggs and bread." (newest added first)
//   4+, some for a hosted event or a planned meal   what it's for: "For {event}, {meal} and the house."
//   4+, none of those    "Milk, eggs, bread and 14 more."
// Sources, in order: hosted live events with open items (soonest first), planned uncooked meals with open items (board
// order), then "the house". An item serving two sources counts for the first. At most two names, then the house:
//   1 event + 2+ meals "For Christmas Eve, 3 meals and the house."   no event: 2 meals named, 3+ "For 3 meals and the house."
//   2+ events          "For Christmas Eve, 1 more event and the house." (the meals fold into the house)
// A source with nothing open is left out (the house too). Names keep their casing as typed; the sentence's first
// letter is capitalised; an event's trailing year is dropped here only ("Christmas Eve 2026" → "Christmas Eve").
//   homeRows    { id, catalogItemId, name, quantity, addedAt }   (addedAt: the newest add, ISO; may be null)
//   eventRows   { id, householdId, catalogItemId, name, quantity, status }
//   events      the hosted live events: { id, name, startsOn }
//   meals       the board's planned, uncooked meals in board order: { id, name } (no held nights)
//   provenance  catalogItemId → [{ mealId }]   (the home list's meal links)
//   checkedHome { list_item id → true }
// → the sentence, or null when nothing is open. Pure; it never says anything the rows don't.
export function calmListHeadline({ homeRows = [], eventRows = [], events = [], meals = [], provenance = {}, checkedHome = {} } = {}) {
  const evOrder = [...(events || [])].sort((a, b) => String(a.startsOn || "9999").localeCompare(String(b.startsOn || "9999")));
  const evById = new Map(evOrder.map((e, i) => [e.id, { ...e, rank: i }]));
  const mealRank = new Map((meals || []).map((m, i) => [m.id, i]));
  const home = (homeRows || []).filter((r) => (r.quantity || 0) > 0)
    .map((r) => ({ list: "home", id: r.id, catalogItemId: r.catalogItemId, name: r.name, qty: r.quantity, addedAt: r.addedAt || null, done: !!checkedHome[r.id], ev: null }));
  const evs = evById.size ? (eventRows || []).filter((r) => (r.quantity || 0) > 0 && evById.has(r.householdId))
    .map((r) => ({ list: r.householdId, id: r.id, catalogItemId: r.catalogItemId, name: r.name, qty: r.quantity, addedAt: null, done: r.status === "bought", ev: r.householdId })) : [];
  const all = [...home, ...evs];
  const byId = new Map(all.map((r) => [r.id, r]));
  const groups = evs.length ? mergeGroups(all).filter((g) => g.parts.length >= 2) : [];
  const inGroup = new Set(groups.flatMap((g) => g.parts.map((p) => p.id)));
  const units = [
    ...all.filter((r) => !inGroup.has(r.id)).map((r) => ({ parts: [r], done: r.done })),
    ...groups.map((g) => {
      const parts = g.parts.map((p) => byId.get(p.id)).filter(Boolean);
      return { parts, done: mergedChecked(parts, (id) => byId.get(id)?.done) };
    }),
  ].filter((u) => u.parts.length && !u.done);
  if (!units.length) return null;
  // Each open unit's one source: the soonest event among its parts, else its first planned meal (board order), else the house.
  units.forEach((u) => {
    const evRanks = u.parts.filter((p) => p.ev).map((p) => evById.get(p.ev).rank);
    const mRanks = u.parts.filter((p) => !p.ev)
      .flatMap((p) => (provenance?.[p.catalogItemId] || []).map((pr) => mealRank.get(pr.mealId)))
      .filter((r) => r !== undefined);
    u.source = evRanks.length ? { kind: "event", rank: Math.min(...evRanks) }
      : mRanks.length ? { kind: "meal", rank: Math.min(...mRanks) } : { kind: "house" };
    const own = u.parts.find((p) => !p.ev);
    u.name = (own || u.parts[0]).name || "";
    u.addedAt = own ? own.addedAt : null;
  });
  // Newest added first; a row with no added time (an event's) after those with one, in the list's own order.
  const at = (u) => (u.addedAt ? Date.parse(u.addedAt) || 0 : 0);
  const newest = [...units].sort((a, b) => at(b) - at(a));
  const names = newest.map((u) => u.name);
  const n = units.length;
  if (n === 1) return sentence(`Just ${names[0]}.`);
  if (n <= 3) return sentence(`${listJoin(names)}.`);
  const evHit = [...new Set(units.filter((u) => u.source.kind === "event").map((u) => u.source.rank))].sort((a, b) => a - b).map((r) => evOrder[r]);
  const mealHit = [...new Set(units.filter((u) => u.source.kind === "meal").map((u) => u.source.rank))].sort((a, b) => a - b).map((r) => meals[r]);
  const houseN = units.filter((u) => u.source.kind === "house").length;
  if (!evHit.length && !mealHit.length) return sentence(`${names.slice(0, 3).join(", ")} and ${n - 3} more.`);
  let named;
  let house = houseN > 0;
  if (evHit.length >= 2) {
    named = [eventName(evHit[0].name), `${evHit.length - 1} more event${evHit.length - 1 === 1 ? "" : "s"}`];
    if (mealHit.length) house = true;   // the meals fold into the house
  } else if (evHit.length === 1) {
    named = [eventName(evHit[0].name), ...(mealHit.length >= 2 ? [`${mealHit.length} meals`] : mealHit.map((m) => m.name))];
  } else {
    named = mealHit.length >= 3 ? [`${mealHit.length} meals`] : mealHit.map((m) => m.name);
  }
  return sentence(`For ${listJoin(house ? [...named, "the house"] : named)}.`);
}
// "A", "A and B", "A, B and C" (no Oxford comma, as the spec's examples).
function listJoin(xs) {
  if (xs.length <= 1) return xs[0] || "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
function sentence(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
// In this line only: "Christmas Eve 2026" → "Christmas Eve" (a trailing four-digit year, never the whole name).
export function eventName(name) {
  const s = String(name || "").trim();
  const cut = s.replace(/\s+(19|20)\d{2}$/, "").trim();
  return cut || s;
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
