// One add (SPEC_results_feeder_standard, 2026-11-27): an EXPERIMENT on the exp/one-add preview, behind
// REACT_APP_FEATURE_ONE_ADD (src/lib/featureFlags.js). Plan and List start at results and feed them
// through one + Add; Browse moves inside Add and leaves the Helm. Every rule the experiment adds that
// can be pure lives here, each with its flag as an argument so the tests read both builds; App wires
// the bound versions. With the flag off every helper returns today's answer.
import { ONE_ADD_ENABLED } from "./featureFlags";
import { STAPLES_EMPTY_LINE } from "./landscapeStaples";

// R1: Browse is not a door. Its view ("input") and its routes (#/browse, a hand-back from an Ask run)
// land on List with the picker closed: no dead route. null (no door in the hash) stays null.
export const routeViewWith = (on, v) => (on && v === "input" ? "list" : v);
export const routeView = (v) => routeViewWith(ONE_ADD_ENABLED, v);

// R1: the Helm's doors, HOME · PLAN · LIST with the flag on. NAV_DOORS itself is untouched (the RUM
// routes, hashForView and the fleet grammar still read it).
export const helmDoorsWith = (on, doors) => (on ? doors.filter((d) => d.key !== "browse") : doors);
export const helmDoors = (doors) => helmDoorsWith(ONE_ADD_ENABLED, doors);

// R1: Our list's status line, under the title. DRAFT COPY, flagged for Dan: "4 items · 2 aisles"; once
// something is in the cart, "3 to get · 1 in the cart". Counts only, never a name.
export function listStatusLine({ open, cart, aisles }) {
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  if (cart > 0) return open > 0 ? `${open} to get · ${cart} in the cart` : n(cart, "item in the cart", "items in the cart");
  return `${n(open, "item", "items")} · ${n(aisles, "aisle", "aisles")}`;
}

// R3: ONE Ask pill (supersedes askRail.js's two pills + "+N more" in this build). 0 asks → no pill;
// 1 → "Ask {name}", one tap starts it; 2+ → "Ask…", one tap opens the chooser of every ask. Never a
// split pill. `asks` arrive in orderAsks order (the frozen rail order).
export function askPill(asks) {
  const list = (asks || []).filter(Boolean);
  if (list.length === 0) return { kind: "none" };
  if (list.length === 1) return { kind: "one", ask: list[0] };
  return { kind: "many", asks: list };
}

// R3: the staples hint while the household has no staples, on the first 3 feeder visits on this device (like the
// landscape hint). The count is this device's; storage that can't be read shows nothing rather than nagging forever.
// Prompt 81d72ec (Dan 2026-12-09): it names the screen's real way to star — a phone swipes a row (its ★ Staple); a
// computer drags a row left with the mouse (the same SwipeToRemove, the only star there is). staplesHintFor picks.
export const STAPLES_HINT_KEY = "op_one_add_staples_hint";
export const STAPLES_HINT_VISITS = 3;
export const STAPLES_HINT = "Swipe an item to star what you always buy. We'll keep them up front.";
export const STAPLES_HINT_DESK = "Drag an item left to star what you always buy. We'll keep them up front.";
export const staplesHintFor = (coarse) => (coarse ? STAPLES_HINT : STAPLES_HINT_DESK);
// The Add view with ★ Staples on and nothing in it (Dan 2026-12-19): why it's empty, and the way out (Staples off).
// Fixed text, no names: the one shared line (landscapeStaples.js's STAPLES_EMPTY_LINE, also the sideways Staples
// screen's). The intersection with one aisle keeps its own line ("No Dairy staples yet. …").
export const STAPLES_EMPTY_NOTE = { text: STAPLES_EMPTY_LINE, link: "Show everything" };
export function staplesHintVisit(storage) {
  try {
    const seen = parseInt(storage.getItem(STAPLES_HINT_KEY) || "0", 10) || 0;
    if (seen >= STAPLES_HINT_VISITS) return false;
    storage.setItem(STAPLES_HINT_KEY, String(seen + 1));
    return true;
  } catch {
    return false;
  }
}

// R2: Done → a toast "N added", only when something was added this visit.
export const addedToastText = (n) => (n > 0 ? `${n} added` : null);
// THE FEEDERS' PROGRESS (Done stays plain): the subtitle reads the arrival line ("What do we need?" / "What sounds
// good?") until something is added this visit, then "N item(s) added" / "N meal(s) added" in teal after a small
// outlined check-circle; undos count down, back to the arrival line at 0.
export const progressText = (n, noun) => (n > 0 ? `${n} ${noun}${n === 1 ? "" : "s"} added` : null);
// PLAN, THEN ADD (Dan, 2026-11-28): planning a meal (any door) only puts it on This Week; its ingredients go on the
// list from the card's "Add to list", or all at once from This Week's bulk card. The add-on-plan path stays in the
// code behind this one constant (handlePlanMeal), off.
export const AUTO_ADD_INGREDIENTS = false;
// The Meals feeder's toast on close: "N meals added to this week" (singular at 1); no item count — planning adds none.
export function mealsAddedToast(n) {
  if (!(n > 0)) return null;
  return `${n} meal${n === 1 ? "" : "s"} added to this week`;
}
// The arrival glow after Done (either feeder): how long the CSS fade runs (.op-arrive, 1.2 s).
export const ARRIVE_MS = 1200;
// This Week's bulk card: shown while 2+ meals on This Week have ingredients and none of them on the list.
export const BULK_ADD_MIN = 2;
export const BULK_ADD_TITLE = "Add ingredients to our list";
export const bulkAddSub = (n) => `${n} meal${n === 1 ? "" : "s"} ready to shop for`;
// Home's meal card (nothing on deck) and the empty List's "Plan a meal" row.
export const PLAN_SUB = "Build or choose a meal, then add what it needs to the list.";
// A planned meal with no ingredients: this line and "Add ingredients" (the recipe editor), never "Add to list".
export const NO_INGREDIENTS_LINE = "No ingredients yet";
// SKIPPED ON-HAND ITEMS ARE NEVER SILENT. After "Add to list" (one meal, or the bulk card), with a Review action (the
// on-hand sheet, "Buy it" per item): "Added N · M we already have"; nothing added → "We already have all M".
// (Nothing skipped: "Added N" — the card's mark already shows it.)
export const addedSkippedToast = (n, m) => (m > 0 ? (n > 0 ? `Added ${n} · ${m} we already have` : `We already have all ${m}`) : `Added ${n}`);
// The card's quiet line under its mark, until reviewed or dismissed (per placement, this device).
export const skippedLine = (m) => `${m} we already have`;
// The ingredients an add skips: live meal_ingredients marked on hand (add_meal_to_list's own predicate with no
// include list), one per catalog item, the larger quantity when two meals share one.
export function skippedOnHand(meals) {
  const by = new Map();
  for (const meal of meals || []) {
    for (const mi of meal?.meal_ingredients || []) {
      if (!mi.on_hand) continue;
      const q = Number(mi.quantity_per_serving) || 1;
      const cur = by.get(mi.catalog_item_id);
      if (!cur) by.set(mi.catalog_item_id, { catalog_item_id: mi.catalog_item_id, name: mi.catalog_items?.name || "Unknown item", category: mi.catalog_items?.category || null, quantity_per_serving: q });
      else cur.quantity_per_serving = Math.max(cur.quantity_per_serving, q);
    }
  }
  return [...by.values()];
}
// Reviewed / dismissed, per placement: { [mealId]: plannedAt }. A re-plan (a new planned_at) shows the line again.
export const ONHAND_SEEN_KEY = "op_one_add_onhand_seen";
export function onHandSeenRead(storage) {
  try { const v = JSON.parse(storage?.getItem(ONHAND_SEEN_KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
export function onHandSeenWrite(storage, seen) {
  try { storage?.setItem(ONHAND_SEEN_KEY, JSON.stringify(seen)); return true; } catch { return false; }
}
// THE DRAG HINT ("Drag meals into the order you want them.") shows until the household's first reorder, then never.
// Two signs, either one: this device saw a reorder in this household (stored per household id), or the board's order
// disagrees with the order the meals were planned in (appendPlacement gives every plan max+1 with planned_at now, so
// only a reorder can put an earlier-planned meal after a later one) — a reorder made on another phone.
export const REORDERED_KEY = "op_one_add_reordered";
export function reorderedRead(storage, householdId) {
  try { const v = JSON.parse(storage?.getItem(REORDERED_KEY) || "[]"); return Array.isArray(v) && v.includes(householdId); } catch { return false; }
}
export function reorderedWrite(storage, householdId) {
  try {
    const v = JSON.parse(storage?.getItem(REORDERED_KEY) || "[]");
    const list = Array.isArray(v) ? v : [];
    if (!list.includes(householdId)) storage?.setItem(REORDERED_KEY, JSON.stringify([...list, householdId]));
    return true;
  } catch { return false; }
}
// placements: { [mealId]: { sortOrder, plannedAt, cookedAt, skippedAt } } → true when the open ones, in board order,
// are not in planned order.
export function boardOrderMoved(placements) {
  const open = Object.values(placements || {}).filter((p) => p && !p.cookedAt && !p.skippedAt && !Number.isNaN(Date.parse(p?.plannedAt)))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const t = (p) => Date.parse(p.plannedAt);
  for (let i = 1; i < open.length; i++) if (t(open[i]) < t(open[i - 1])) return true;
  return false;
}

// THE FEEDERS' SEARCH (both feeders): a name matches when the typed text starts one of its words ("Oa" → Oat,
// Oatmeal raisin cookies; "cook" → Oatmeal raisin cookies); a match inside a word ("Dish soap" for "Oa") doesn't
// show. Ranked: an exact name first, then names that start with the text, then names where a later word does;
// A–Z within each. Words split on anything but a letter or a digit (an apostrophe stays in its word: "Dan's").
// The text may run across words ("raisin co"). wordRank → 0 exact, 1 starts, 2 a later word, null no match.
const searchNorm = (s) => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export function wordRank(name, query) {
  const q = searchNorm(query);
  if (!q) return null;
  const n = searchNorm(name);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  return n.includes(` ${q}`) ? 2 : null;
}
// The matching items, ranked; `rankOf(item)` may widen the match (a meal's type words, ranked after the names).
export function rankedMatches(items, query, { nameOf = (it) => it.name, rankOf = null } = {}) {
  const rank = rankOf || ((it) => wordRank(nameOf(it), query));
  return (items || [])
    .map((it) => ({ it, r: rank(it) }))
    .filter((x) => x.r !== null && x.r !== undefined)
    .sort((a, b) => a.r - b.r || String(nameOf(a.it)).localeCompare(String(nameOf(b.it))))
    .map((x) => x.it);
}

// The List feeder's search create (Dan's household test): a typed name with no exact match is added from a
// "+ Add '{query}'" row whose aisle is GUESSED from the household's own catalog and shown as a pill that can
// be changed before adding. The guess: the aisle of the catalog item sharing the most words with the typed
// name (words of 3+ letters, a plural folded to its singular on both sides — "apples" / "Gala apple"); then
// the item whose whole name the typed name covers ("cherry tomatoes": "Tomatoes" in Produce beats "Canned
// Tomatoes" in Pantry); then the aisle with more such items. No shared word → the fallback ("Other").
// items: [{ name, rawCategory }]; skip: aisles never to guess (the staples pseudo-aisle).
const guessWords = (s) => String(s || "").toLowerCase().split(/[^a-z0-9]+/)
  .filter((w) => w.length >= 3)
  .map((w) => (w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.endsWith("oes") ? w.slice(0, -2) : w.endsWith("ss") ? w : w.endsWith("s") ? w.slice(0, -1) : w));
// The create row's aisle pill shows from this many typed characters; below it, no pill and no guess shown.
export const AISLE_PILL_MIN = 3;
export function guessAisle(query, items, { fallback = "Other", skip = [] } = {}) {
  const q = new Set(guessWords(query));
  if (!q.size) return fallback;
  const best = {};
  for (const it of items || []) {
    if (!it || !it.rawCategory || skip.includes(it.rawCategory)) continue;
    const words = guessWords(it.name);
    const hit = words.filter((w) => q.has(w)).length;
    if (!hit) continue;
    const cov = hit / words.length;
    const b = best[it.rawCategory] || { hit: 0, cov: 0, n: 0 };
    const better = hit > b.hit || (hit === b.hit && cov > b.cov);
    best[it.rawCategory] = { hit: better ? hit : b.hit, cov: better ? cov : b.cov, n: b.n + 1 };
  }
  const ranked = Object.entries(best).sort((a, b) => b[1].hit - a[1].hit || b[1].cov - a[1].cov || b[1].n - a[1].n);
  return ranked.length ? ranked[0][0] : fallback;
}

// THE RAIL RULE (both feeders): a category chip is single-select — a tap on another switches to it, a tap on
// the selected one clears it. Staples toggles on its own and combines with the category (the intersection);
// Ask is an action, never selected. Several categories at once come only from View & filter, so a tap on one of
// several selected clears just that one.
export function railCategoryTap(selected, raw) {
  if (selected.has(raw)) { const next = new Set(selected); next.delete(raw); return next; }
  return new Set([raw]);
}

// THE LANDSCAPE TIP (Dan's household test): on the empty List — and in Home's list card while the list is empty —
// a phone whose household has 8+ staples, with no Ask run going, is told it can turn sideways for the staples.
// One record per device, shared by both places: it stops for good after the first landscape use or 3 shows.
// Storage that can't be read or written shows nothing (never nags forever).
export const LANDSCAPE_TIP_KEY = "op_one_add_landscape_tip";
export const LANDSCAPE_TIP_SHOWS = 3;
export const LANDSCAPE_TIP_MIN_STAPLES = 8;
export const LANDSCAPE_TIP = "Tip: turn your phone sideways to add your staples.";
export const HOME_LIST_EMPTY_SUB = "Everyone in the house can add to it.";
// Events slice 1: the same line when the open place is an event (an event has people aboard, not a house).
export const HOME_LIST_EMPTY_SUB_EVENT = "Everyone aboard can add to it.";
export const LANDSCAPE_TIP_HOME = "or turn your phone sideways for your staples";
export function landscapeTipRead(storage) {
  try {
    const v = JSON.parse(storage.getItem(LANDSCAPE_TIP_KEY) || "{}") || {};
    return { shows: Number(v.shows) || 0, used: !!v.used, ok: true };
  } catch {
    return { shows: 0, used: false, ok: false };
  }
}
const landscapeTipWrite = (storage, v) => { try { storage.setItem(LANDSCAPE_TIP_KEY, JSON.stringify({ shows: v.shows, used: v.used })); return true; } catch { return false; } };
export const landscapeTipDue = (state) => !!state && state.ok && !state.used && state.shows < LANDSCAPE_TIP_SHOWS;
export function landscapeTipShown(storage) { const v = landscapeTipRead(storage); return v.ok && landscapeTipWrite(storage, { ...v, shows: v.shows + 1 }); }
export function landscapeTipUsed(storage) { const v = landscapeTipRead(storage); return v.ok && landscapeTipWrite(storage, { ...v, used: true }); }
// Who sees it at all: a phone (coarse pointer, short screen side ≤ 500 — landscape staples' own measure), 8+
// staples, no Ask run.
export const landscapeTipEligible = ({ phone, staples, askRun }) => !!phone && staples >= LANDSCAPE_TIP_MIN_STAPLES && !askRun;
