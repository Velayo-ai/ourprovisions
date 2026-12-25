// Calm Home's figures (SPEC_home_calm, prompt cd20625). Pure: no React, no network.
import { mergeGroups, mergedChecked } from "./mergedRows";
import { shoppedWhen } from "./events";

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

// THE LIST'S LINE (SPEC_home_calm Amendment 2 A, prompt ad59504; replaces Amendment 1 A and, for Home, SPEC_budget_line
// B8). Dan: Home speaks about money in words; the figures live on the List. One sentence; first match wins:
//   prices & budget off, or no goal                       "17 things to get."
//   more than 10 % over the goal                         "17 things to get, over budget."
//   over by up to and including 10 %                     "17 things to get, slightly over budget."
//   every item priced, total at or under the goal        "17 things to get, all in budget."
//   anything else (some items unpriced, not over)        "17 things to get."
// The count is what's still to get (open); the budget words judge the whole list (cost / priced / items: the All-view
// figures, as the List's line). 1 to 3 open: the names in place of the count, the same endings ("Apples and carrots, all
// in budget."). Never a dollar figure. Pure.
//   open        open items (allViewFigures().open);   names  the open items' names, newest first (calmOpenNames)
//   cost, priced, items   the whole list (allViewFigures().cost / .priced / .total);   goal  budget_goal or null
//   showPrices  this device's Show prices & budget
export function calmListLine({ open = 0, names = [], cost = 0, priced = 0, items = 0, goal = null, showPrices = false } = {}) {
  if (!(open > 0)) return null;
  const head = calmLineShowsCount(open, names) ? `${open} thing${open === 1 ? "" : "s"} to get` : listJoin(names);
  const g = Number(goal);
  let ending = "";
  if (showPrices && goal != null && g > 0) {
    const totalC = Math.round((Number(cost) || 0) * 100), goalC = Math.round(g * 100);
    if (totalC * 10 > goalC * 11) ending = ", over budget";                 // more than 10 % over
    else if (totalC > goalC) ending = ", slightly over budget";             // over, up to and including 10 %
    else if (items > 0 && priced >= items) ending = ", all in budget";       // every item priced, at or under
  }
  return sentence(`${head}${ending}.`);
}
// Whether the list's line leads with the number ("17 things to get") rather than the 1 to 3 names. No line, no number.
export function calmLineShowsCount(open, names = []) {
  return open > 0 && !(open <= 3 && (names || []).length === open);
}
// COMING UP's line, when the list's line already counts the event's items (Dan 2026-12-23). The Shopping list line is the
// All view, which takes in every live event this place hosts; so for a hosted event whose open items are in that number,
// Coming up says how many of them are its own: "3 of those 17", or "All 17 are for this" when they are every one. Null —
// keep today's "{n} things to get" — when the event isn't counted there (not hosted here: a standalone event, or another
// place's), when the line shows names instead of a number, or when the event has nothing open.
//   eventOpen  the event's open rows (quantity > 0, not bought);  listCount  the number the list's line shows, or null
//   counted    the event is one of the hosted events the All view takes in
export function calmEventShare({ eventOpen = 0, listCount = null, counted = false } = {}) {
  if (!counted || !(listCount > 0) || !(eventOpen > 0) || eventOpen > listCount) return null;
  return eventOpen === listCount ? `All ${eventOpen} are for this` : `${eventOpen} of those ${listCount}`;
}
// The open items' names for the 1-to-3 line, newest added first (a home row's newest add; an event's rows carry none and
// follow), a shared item once (as allViewFigures). A catalog item's ordinary words go lower case, but for the first name's
// first word ("Bell peppers", "BBQ sauce": calmCatalogName); an item someone typed keeps its casing (isTyped(name) → true for a household's own item).
const WORD = /[\p{L}\p{N}]+(?:['\u2019][\p{L}\p{N}]+)*/gu;
const ORDINARY = /^\p{Lu}\p{Ll}+(?:['\u2019]\p{Ll}+)*$/u;
// A catalog name inside the sentence (Dan 2026-12-24): only ordinary words, one capital then small letters, go lower
// case; "BBQ", "7UP" and "McIntosh" stay as they are. first: the name opens the sentence, so its first word is kept.
export function calmCatalogName(name, first = false) {
  return (name || "").replace(WORD, (w, at) => ((first && at === 0) || !ORDINARY.test(w) ? w : w.toLowerCase()));
}
export function calmOpenNames({ homeRows = [], eventRows = [], hostedIds = [], checkedHome = {}, isTyped = () => false } = {}) {
  const hosted = new Set(hostedIds);
  const home = (homeRows || []).filter((r) => (r.quantity || 0) > 0)
    .map((r) => ({ list: "home", id: r.id, catalogItemId: r.catalogItemId, name: r.name, addedAt: r.addedAt || null, done: !!checkedHome[r.id], ev: false }));
  const evs = hosted.size ? (eventRows || []).filter((r) => (r.quantity || 0) > 0 && hosted.has(r.householdId))
    .map((r) => ({ list: r.householdId, id: r.id, catalogItemId: r.catalogItemId, name: r.name, addedAt: null, done: r.status === "bought", ev: true })) : [];
  const all = [...home, ...evs];
  const byId = new Map(all.map((r) => [r.id, r]));
  const groups = evs.length ? mergeGroups(all).filter((g) => g.parts.length >= 2) : [];
  const inGroup = new Set(groups.flatMap((g) => g.parts.map((p) => p.id)));
  const units = [
    ...all.filter((r) => !inGroup.has(r.id)).map((r) => [r]),
    ...groups.map((g) => g.parts.map((p) => byId.get(p.id)).filter(Boolean)),
  ].filter((parts) => parts.length && !mergedChecked(parts, (id) => byId.get(id)?.done))
    .map((parts) => { const own = parts.find((p) => !p.ev) || parts[0]; return { name: own.name || "", addedAt: own.ev ? null : own.addedAt }; });
  const at = (u) => (u.addedAt ? Date.parse(u.addedAt) || 0 : 0);
  return [...units].sort((a, b) => at(b) - at(a))
    .map((u, i) => (isTyped(u.name) ? u.name : calmCatalogName(u.name, i === 0)));
}
// "A", "A and B", "A, B and C" (no Oxford comma).
function listJoin(xs) {
  if (xs.length <= 1) return xs[0] || "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
// The sentence's first letter capitalised — unless it starts with an item someone typed ("iPhone cable"), kept as typed.
function sentence(s) { return s && /^[a-z]/.test(s) && !/^[a-z]+[A-Z]/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

// "IN 5 DAYS · THURSDAY, DEC 24" (C6.3): the countdown and the event's first day, in Lato caps. The countdown is
// lib/events eventCountdown's ("In 5 days", "Tomorrow", "Today", "Day 2 of 3"); the date its start, weekday spelled
// out, month short. A multi-day event already under way shows the countdown alone ("DAY 2 OF 3").
export function calmEventDateLine(countdown, startsOn) {
  const head = (countdown || "").toUpperCase();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startsOn || "");
  if (!m || /^Day /.test(countdown || "")) return head;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  // Amendment 2 C1: "DEC 27" never breaks across lines (a no-break space), at any text size.
  const when = d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }).toUpperCase().replace(/([A-Z]{3}) (\d{1,2})$/, "$1\u00a0$2");
  return head ? `${head} · ${when}` : when;
}

// Calm Home's empty On deck line (C6a, literal).
export const CALM_PLAN_SUB = "Choose a meal and what it needs goes on the list.";

// ── Amendment 3 A: Home is the front door (Dan 2026-12-23; calm Home only) ──
// The app's own hash carries this mark in history.state (App.js writes it with every hash it sets). A link, a bookmark
// or a typed address arrives with no state; a reload or a restored tab keeps the mark. So a hash at load is a link only
// when it is not the app's own — or when the load is a manual reload, which may stay where it was.
export const OWN_HASH_STATE = Object.freeze({ opOwnHash: 1 });
export function isOwnHashState(state) { return !!(state && typeof state === "object" && state.opOwnHash === 1); }
// Rule 1: does the address at load name a door? hashView: the door the hash names (nav viewForHash), or null.
// navType: the load's PerformanceNavigationTiming type ("navigate", "reload", "back_forward", "prerender").
export function addressNamesDoor({ hashView, ownHash = false, navType = "navigate" } = {}) {
  if (!hashView) return false;
  if (ownHash && navType !== "reload") return false;   // a leftover hash isn't a link
  return true;
}
// Rules 2 and 3, once per load, when the address named no door. → "list" | "home" | null (not decided yet: wait).
//   link        this load came through an invite, referral or shared recipe link (lib/preRum entryWasLink): as today,
//               SPEC_auth_state_ui_gating D4a — the List when anything is left to buy
//   listReady   the place's list has arrived (householdReady); sessionKnown: the session read has answered
//   ownTrip     THIS person's own open, unexpired session (another member's trip doesn't count)
//   splashGone  the splash and the loading overlay are gone: whatever isn't known by then lands on Home and stays
export function calmLanding({ link = false, listReady = false, sessionKnown = false, ownTrip = false, unbought = 0, splashGone = false } = {}) {
  if (link) {
    if (listReady) return unbought > 0 ? "list" : "home";
    return splashGone ? "home" : null;
  }
  if (listReady && sessionKnown) return ownTrip ? "list" : "home";
  return splashGone ? "home" : null;
}
// Coming back after a while: hidden 60 minutes or more, then shown → Home, at the top. Not while a trip is under way,
// a sheet, modal or the picker is open, a recipe is being edited, or a field holds unsaved text: then nothing moves.
// Under 60 minutes the 5-minute rule (App.js RESUME_TOP_AFTER_MS) stands as it was.
export const CALM_RETURN_HOME_MS = 60 * 60 * 1000;
export function calmReturnsHome({ away = 0, ownTrip = false, overlayOpen = false, editingRecipe = false, unsavedText = false } = {}) {
  return away >= CALM_RETURN_HOME_MS && !ownTrip && !overlayOpen && !editingRecipe && !unsavedText;
}

// ── Amendment 3 C: the wordmark setting on calm Home ──
// Flag off, as today: Large 42 px, Small 28 px at 0.8 with the tighter band, Hidden none. Calm Home: Large 28 px with
// the 16 px band, Small 20 px in the same look, Hidden none — so Small is always the smaller one — and both at full
// opacity, over a photo or not (Dan 2026-12-23, twice: first with no photo, then with one too; sizes unchanged). The
// settings sheet's preview keeps the same order (preview: true).
export function wordmarkLook(setting, { calm = false, preview = false } = {}) {
  if (setting === "hidden") return null;
  const small = setting === "small";
  const calmOpacity = 1;
  if (preview) {
    if (calm) return { fontSize: small ? "13px" : "18px", opacity: calmOpacity };
    return { fontSize: small ? "18px" : "26px", opacity: small ? 0.8 : 1 };
  }
  if (calm) return { fontSize: small ? "20px" : "28px", opacity: calmOpacity, padding: "16px 16px", weight: 700 };
  return small ? { fontSize: "28px", opacity: 0.8, padding: "16px 16px", weight: 700 } : { fontSize: "42px", opacity: 1, padding: "20px 16px", weight: 700 };
}

// Coming up, an event list that was shopped (Dan 2026-12-23): "All set. Shopped today." — the Shopping list section's
// "All set." + "Shopped {when}." on one line, every day word as shoppedWhen gives it (yesterday, Thursday, Dec 12).
export function calmShoppedLine(at, now = new Date()) {
  const when = at ? shoppedWhen(at, now) : null;
  return when ? `All set. Shopped ${when}.` : "All set.";
}
