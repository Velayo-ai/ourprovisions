// Events slice 1 (SPEC_events rev 5 §7.1: standalone events), behind EVENTS_ENABLED. Pure helpers only:
// no React, no network, so a test can hold every rule. An event is a household with a date window (E1);
// get_my_households (093) returns kind, starts_on, ends_on and host_household_id after its three old columns.
import { EVENTS_ENABLED } from "./featureFlags";

// "Ended" is derived, never stored (§3): kind = 'event' and ends_on < current_date - 2. Two days of grace
// for leftovers and the last receipt; the same instant 093 expires an event's invites ((ends_on + 3) 00:00 UTC).
export const EVENT_GRACE_DAYS = 2;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// 'YYYY-MM-DD' → { y, m, d } (m 1–12), or null. A date column is a calendar day, never an instant: it is
// never put through Date parsing, so no time zone can move Jun 13 to Jun 12.
export function parseDay(s) {
  const m = typeof s === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(s) : null;
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

// A day as a serial number (days since 1970-01-01), for comparisons and adding days.
function serial({ y, m, d }) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
function fromSerial(n) { const t = new Date(n * 86400000); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
export function dayString({ y, m, d }) { return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }
export function addDays(s, n) { const p = parseDay(s); return p ? dayString(fromSerial(serial(p) + n)) : null; }

// Today as this phone's calendar day ('YYYY-MM-DD').
export function localToday(now = new Date()) {
  return dayString({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
}

// "Jun 11–13" · "Jun 30 – Jul 2" · "Jun 11" · "Dec 30, 2026 – Jan 2, 2027" (E8 / E14). Empty when unknown.
// With { today } (the event header, prompt 81d72ec): the years show only when a date isn't in this year or the next,
// so "Dec 31 – Jan 2" fits one line; an invite (no today) keeps them.
export function formatEventDates(startsOn, endsOn, { today = null } = {}) {
  const a = parseDay(startsOn), b = parseDay(endsOn);
  if (!a || !b) return "";
  const t = today ? parseDay(today) : null;
  const near = (p) => !!t && (p.y === t.y || p.y === t.y + 1);
  if (a.y !== b.y && !(near(a) && near(b))) return `${MONTHS[a.m - 1]} ${a.d}, ${a.y} – ${MONTHS[b.m - 1]} ${b.d}, ${b.y}`;
  if (a.y !== b.y) return `${MONTHS[a.m - 1]} ${a.d} – ${MONTHS[b.m - 1]} ${b.d}`;
  if (t && !near(a)) return a.m === b.m && a.d === b.d ? `${MONTHS[a.m - 1]} ${a.d}, ${a.y}`
    : a.m === b.m ? `${MONTHS[a.m - 1]} ${a.d}–${b.d}, ${a.y}` : `${MONTHS[a.m - 1]} ${a.d} – ${MONTHS[b.m - 1]} ${b.d}, ${a.y}`;
  if (a.m !== b.m) return `${MONTHS[a.m - 1]} ${a.d} – ${MONTHS[b.m - 1]} ${b.d}`;
  if (a.d === b.d) return `${MONTHS[a.m - 1]} ${a.d}`;
  return `${MONTHS[a.m - 1]} ${a.d}–${b.d}`;
}

// "Jun 13" for one day.
export function formatDay(s) {
  const p = parseDay(s);
  return p ? `${MONTHS[p.m - 1]} ${p.d}` : "";
}

export function isEvent(h) {
  return !!h && h.kind === "event";
}

// E11: an event has ended once today is past ends_on + the grace. A household, or an event with no end, never has.
export function isEventEnded(h, today = localToday()) {
  if (!isEvent(h)) return false;
  const end = parseDay(h.endsOn), t = parseDay(today);
  if (!end || !t) return false;
  return serial(t) > serial(end) + EVENT_GRACE_DAYS;
}

// "Ended Jun 13" (E11).
export function endedLabel(h) {
  return `Ended ${formatDay(h && h.endsOn)}`;
}

// One get_my_households row → the context's household. Flag off: exactly today's { id, name, role }, so nothing
// downstream sees a new key. Flag on: + kind, startsOn, endsOn, hostHouseholdId (kind defaults to 'home' for a
// server that predates 093).
const COMBINED_VIEWS = ["auto", "always", "never"];
export function householdFromRow(row, eventsOn = EVENTS_ENABLED) {
  // 097: the people aboard (the 30 s presence read carries it; null before 097) — flag on or off (the member catch-up)
  const base = { id: row.household_id, name: row.name, role: row.role, memberCount: typeof row.member_count === "number" ? row.member_count : null };
  if (!eventsOn) return base;
  return {
    ...base,
    kind: row.kind === "event" ? "event" : "home",
    startsOn: row.starts_on || null,
    endsOn: row.ends_on || null,
    hostHouseholdId: row.host_household_id || null,
    combinedView: COMBINED_VIEWS.includes(row.combined_view) ? row.combined_view : "auto",   // 096 (E22)
    hasItems: !!row.has_items,   // 096: the event's list has a live row, to buy or in the cart (not removed, not wrapped up)
  };
}

// E14: the Places sheet. Places first, in today's order (oldest joined first); then events in date order (soonest
// first, then by name); ended events folded apart, most recently ended first.
export function splitPlaces(households, today = localToday()) {
  const list = households || [];
  const places = list.filter((h) => !isEvent(h));
  const events = list.filter((h) => isEvent(h) && !isEventEnded(h, today));
  const ended = list.filter((h) => isEventEnded(h, today));
  const byStart = (x, y) => (x.startsOn || "").localeCompare(y.startsOn || "") || (x.name || "").localeCompare(y.name || "");
  const byEndDesc = (x, y) => (y.endsOn || "").localeCompare(x.endsOn || "") || (x.name || "").localeCompare(y.name || "");
  return { places, events: events.slice().sort(byStart), ended: ended.slice().sort(byEndDesc) };
}

// The active household's entry in the context list, when events are on and it is an event; else null.
// Joining an event (Dan's walk 2026-12-06): one calm line while the invite is redeemed, and the banner on arrival.
// The name is bootstrap's (just_joined_household); until it answers there is none yet.
export function joiningEventLine(name) {
  return name ? `Joining ${name}…` : "Joining the event…";
}
export const aboardBanner = (name) => `You're aboard ${name}.`;

export function activeEvent(households, activeHouseholdId, eventsOn = EVENTS_ENABLED) {
  if (!eventsOn) return null;
  const h = (households || []).find((x) => x.id === activeHouseholdId);
  return isEvent(h) ? h : null;
}

// E8: an invite names the occasion, not the app. "Cassy invited you to plan Cassy's Bachelorette · Jun 11–13."
// The code line is the same as today's (SPEC_durable_invite_hold A5); the link itself rides the share's url.
export function eventInviteShareText(inviterFirstName, event, url) {
  let code = null;
  try { code = new URL(url).searchParams.get("invite"); } catch (e) { code = null; }
  const dates = formatEventDates(event.startsOn, event.endsOn);
  const occasion = dates ? `${event.name} · ${dates}` : event.name;
  const who = (inviterFirstName || "").trim();
  const base = who ? `${who} invited you to plan ${occasion}.` : `You're invited to plan ${occasion}.`;
  return code ? `${base} Code ${code} if the link doesn't open the app.` : base;
}

// The share sheet's title for an event invite.
export function eventInviteShareTitle(event) {
  const dates = formatEventDates(event.startsOn, event.endsOn);
  return dates ? `${event.name} · ${dates}` : event.name;
}

// E18: the invite link carries the event's last valid day (ends_on + the grace) as `until`, so the durable hold
// (preRum) keeps a code tapped a month ahead as long as the server will honour it. Not a secret, and the server's
// expires_at (093) stays the authority.
export function withInviteUntil(url, event) {
  const until = event && addDays(event.endsOn, EVENT_GRACE_DAYS);
  if (!until) return url;
  try {
    const u = new URL(url);
    u.searchParams.set("until", until);
    return u.toString();
  } catch (e) {
    return url;
  }
}

// E11 (client-only in v1): a write handler that does nothing while the open event has ended. Flag off it is the
// handler itself — the same function — so today's app cannot change.
// `fallback` is what a refused call resolves to, shaped like the handler's own "nothing happened" (false, 0, …).
export function endedGuard(fn, endedRef, fallback = undefined, eventsOn = EVENTS_ENABLED) {
  if (!eventsOn || typeof fn !== "function") return fn;
  return (...args) => (endedRef.current ? Promise.resolve(fallback) : fn(...args));
}

// The Create event sheet's checks, client side (create_event repeats them). Returns null or a short line.
export function createEventProblem(name, startsOn, endsOn) {
  if (!String(name || "").trim()) return "Give it a name.";
  if (!parseDay(startsOn) || !parseDay(endsOn)) return "Pick when it starts and ends.";
  if (endsOn < startsOn) return "It ends on or after the day it starts.";
  return null;
}

// ── Slice 2: household events (SPEC_events rev 6: E5, E14, E16, E17, E19, E20) ──

// A household event hangs off a home: hostHouseholdId names it. A standalone event has none.
export function isHouseholdEvent(h) {
  return isEvent(h) && !!h.hostHouseholdId;
}

// E20: the place picker inside "[Place ▾] household + anyone I invite" defaults to the place open now when that is a
// home, else the first home. null when there is no home to host.
export function defaultHostId(homes, activeHouseholdId) {
  const list = homes || [];
  if (list.some((h) => h.id === activeHouseholdId)) return activeHouseholdId;
  return list.length ? list[0].id : null;
}

// E19: the confirmation before Hosted by changes. Attaching names who comes aboard; detaching names who leaves.
// Moving from one home to another says both. null when nothing changes.
export function hostChangeLine(eventName, fromName, toName) {
  const ev = eventName || "the event";
  if ((fromName || null) === (toName || null)) return null;
  const join = toName ? `Everyone in ${toName} will be aboard ${ev}.` : null;
  const leave = fromName ? `${fromName}'s members will leave ${ev} unless they were invited as guests.` : null;
  return [join, leave].filter(Boolean).join(" ");
}

// E5: a household event shows in its host's combined view from 14 days before it starts until it has ended.
// E22 (096): the window is the event's own setting, shared by the host household. auto = the event's list has live
// items, or from starts_on − 14 days; always = from creation; never = not shown. Every one ends when the event ends.
// Past its last day (Dan 2026-12-25) auto and always show it only while its list has something on it: the grace is for
// leftovers and the last receipt. An item in the cart counts until it is wrapped up, because Wrap up on All closes only
// the events shown here.
export const COMBINED_LEAD_DAYS = 14;
export function inCombinedWindow(ev, today = localToday()) {
  if (!isHouseholdEvent(ev) || isEventEnded(ev, today)) return false;
  const mode = ev.combinedView || "auto";
  if (mode === "never") return false;
  const start = parseDay(ev.startsOn), end = parseDay(ev.endsOn), t = parseDay(today);
  if (end && t && serial(t) > serial(end)) return !!ev.hasItems;
  if (mode === "always" || ev.hasItems) return true;
  if (!start || !t) return false;
  return serial(t) >= serial(start) - COMBINED_LEAD_DAYS;
}
// E22: Edit event's "Show on <host>'s list" choices, in order.
export const COMBINED_CHOICES = [
  { value: "auto", label: "Automatically", line: "When it has items, or 2 weeks before it starts" },
  { value: "always", label: "Always", line: null },
  { value: "never", label: "Never", line: null },
];
// Host members only (E22): the person is a member of the event's host home itself, not a guest.
export function canSetCombinedView(ev, households) {
  if (!isHouseholdEvent(ev)) return false;
  return (households || []).some((h) => h.id === ev.hostHouseholdId && h.kind !== "event");
}

// The live household events a home hosts (E5), soonest first. Empty for an event, or with the flag off.
export function hostedLiveEvents(households, hostId, today = localToday(), eventsOn = EVENTS_ENABLED) {
  if (!eventsOn || !hostId) return [];
  return (households || [])
    .filter((h) => h.hostHouseholdId === hostId && inCombinedWindow(h, today))
    .sort((x, y) => (x.startsOn || "").localeCompare(y.startsOn || "") || (x.name || "").localeCompare(y.name || ""));
}

// E14: the members of a household event in two groups: "From <host> · aboard automatically" (via_host, never removable
// here) and "Guests" (the event's own member rows). A home, or a standalone event, is one group, as today.
export function memberGroups(members) {
  const list = members || [];
  return { fromHost: list.filter((m) => m.viaHost), guests: list.filter((m) => !m.viaHost) };
}

// E17 + the members list: the event's own member rows, then the host members get_household_member_profiles marks
// via_host (094), as rows of their own (no household_members row exists for them on the event).
export function mergeHostMembers(members, profiles) {
  const own = (members || []).map((m) => ({ ...m, users: (profiles || []).find((p) => p.user_id === m.user_id && !p.via_host) || null }));
  const host = (profiles || [])
    .filter((p) => p.via_host && !own.some((m) => m.user_id === p.user_id))
    .map((p) => ({ id: `host-${p.user_id}`, user_id: p.user_id, role: "via_host", viaHost: true, placeName: p.place_name || null, users: p }));
  return own.concat(host);
}

// "at <host>" (§4 Event header, E14 row): the host's name from my own places when I'm a host member, else from the
// via_host profiles (a guest reaches the host's name only through them, E17). null for a standalone event.
export function hostNameFor(ev, households, members) {
  if (!isHouseholdEvent(ev)) return null;
  const mine = (households || []).find((h) => h.id === ev.hostHouseholdId);
  if (mine) return mine.name;
  const via = (members || []).find((m) => m.viaHost && m.placeName);
  return via ? via.placeName : null;
}

// E26 (SPEC_events rev 10; prompt 81d72ec): the countdown card on a place's Home. One card per event THAT PLACE hosts,
// from starts_on − 14 days until the event ends; standalone events never show. Whatever "Show on <host>'s list" says
// (Home is a reminder, not the list). Day math in this phone's calendar day (localToday), never an instant.
export const COUNTDOWN_LEAD_DAYS = 14;
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "In 2 weeks" (14 days out) · "In 10 days" · "Tomorrow" · "Today" (its first day) · "Day 2 of 3"; null outside the
// card's window (more than 14 days out, or after its last day). A one-day event reads "Today" on its day.
export function eventCountdown(ev, today = localToday()) {
  const s = parseDay(ev && ev.startsOn), t = parseDay(today);
  if (!s || !t) return null;
  const e = parseDay(ev.endsOn) || s;
  const until = serial(s) - serial(t);
  if (until > COUNTDOWN_LEAD_DAYS || serial(t) > serial(e)) return null;
  if (until === COUNTDOWN_LEAD_DAYS) return "In 2 weeks";
  if (until > 1) return `In ${until} days`;
  if (until === 1) return "Tomorrow";
  if (until === 0) return "Today";
  return `Day ${1 - until} of ${serial(e) - serial(s) + 1}`;
}

// "Thursday, December 24" — the event's first day, with its weekday (Home polish, prompt dc1e776: the Home date line's form).
export function formatCardDay(s) {
  const p = parseDay(s);
  return p ? `${WEEKDAYS_LONG[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()]}, ${MONTHS_LONG[p.m - 1]} ${p.d}` : "";
}

// The card's date line (Dan's phone check of cae9fa8, 2026-12-14: on Day 2 of 3 the start date read as past). Before the
// event: its first day ("Saturday, December 19"). A multi-day event from its first day until the day before its last:
// "Through <its last day>"; on its last day: "Last day today". A one-day event on its day keeps its date. null outside
// the card's window (after its last day; the card is gone then).
export function eventCardDateLine(ev, today = localToday()) {
  const s = parseDay(ev && ev.startsOn), t = parseDay(today);
  if (!s || !t) return null;
  const e = parseDay(ev.endsOn) || s;
  const now = serial(t), first = serial(s), last = serial(e);
  if (now > last) return null;
  if (now < first || first === last) return formatCardDay(ev.startsOn);
  return now < last ? `Through ${formatCardDay(ev.endsOn)}` : "Last day today";
}

// Days from today to the event's first day (negative once it has started); null without a date.
export function daysUntilEvent(ev, today = localToday()) {
  const s = parseDay(ev && ev.startsOn), t = parseDay(today);
  return s && t ? serial(s) - serial(t) : null;
}

// Home's order — AN EXPERIMENT, not a fixed rule (Dan 2026-12-13; DECISIONS 2026-12-13, "Home is a reflection of your
// life"): the countdown card goes above the list card from 2 days out, or when the event's list was never started
// (state "new", eventCardState; design review 2026-12-14: a shopped list, "shopped", doesn't move up); otherwise the
// list card comes first. An unknown state (still reading) is not "new". Home asks once per visit and freezes the
// answer (App.js Home): change the rule here and nowhere else.
export const EVENT_CARD_FIRST_DAYS = 2;
export function homeEventCardFirst(ev, state, today = localToday()) {
  const until = daysUntilEvent(ev, today);
  return (until !== null && until <= EVENT_CARD_FIRST_DAYS) || state === "new";
}

// The events a place's Home shows a card for, nearest first (then by name). [] with the flag off or no place.
export function countdownEvents(households, hostId, today = localToday(), eventsOn = EVENTS_ENABLED) {
  if (!eventsOn || !hostId) return [];
  return (households || [])
    .filter((h) => isHouseholdEvent(h) && h.hostHouseholdId === hostId && eventCountdown(h, today))
    .sort((x, y) => (x.startsOn || "").localeCompare(y.startsOn || "") || (x.name || "").localeCompare(y.name || ""));
}

// The card's state (design review 2026-12-14): "live" — its list has live rows (count > 0); "new" — never started: no
// live rows and no closed trip for the event's household; "shopped" — no live rows and a closed trip (a
// provision_cycles row with closed_at). `count` is the live rows (undefined while reading); `shoppedAt` the latest
// closed_at (null: none; undefined while reading). null while unknown. A list with rows is "live" without the trip read.
export function eventCardState(count, shoppedAt) {
  if (typeof count !== "number") return null;
  if (count > 0) return "live";
  if (shoppedAt === undefined) return null;
  return shoppedAt ? "shopped" : "new";
}

// The later of the last closed trip as read (undefined: not read yet) and a Wrap up tapped on this phone (or none).
export function laterTrip(readAt, tappedAt) {
  if (!tappedAt) return readAt;
  if (!readAt) return tappedAt;
  return Date.parse(tappedAt) > Date.parse(readAt) ? tappedAt : readAt;
}

// CALM HOME's own list section (SPEC_home_calm Amendment 3 D; SPEC_gratitude_moments Part A, calm Home only): beside
// eventCardState, for the place's own list. total / open: the All view's live rows and the open ones (lib/homeCalm
// allViewFigures); shoppedAt: the place's latest closed trip (provision_cycles.closed_at), null never, undefined reading.
//   "live"     open > 0                                   as now
//   "cart"     total > 0, open = 0                        as now ("All {n} in the cart")
//   "shopped"  total = 0, the latest trip ≤ 7 days old    "All set." · "Shopped {when}." · + Add items (outline)
//   "build"    total = 0, never shopped or > 7 days ago   "Let's build our list.", as now
//   null       not known yet (the count, or for an empty list the trip read)
export const SHOPPED_WINDOW_DAYS = 7;
export function listCardState(total, open, shoppedAt, now = new Date()) {
  if (typeof total !== "number") return null;
  if (open > 0) return "live";
  if (total > 0) return "cart";
  if (shoppedAt === undefined) return null;
  if (!shoppedAt) return "build";
  const at = (shoppedAt instanceof Date ? shoppedAt : new Date(shoppedAt)).getTime();
  if (Number.isNaN(at)) return "build";
  return now.getTime() - at <= SHOPPED_WINDOW_DAYS * 24 * 60 * 60 * 1000 ? "shopped" : "build";
}

// "today" · "yesterday" · "Monday" (2 to 6 days ago) · "Dec 3" (older): by the device's calendar day. A time ahead
// of the device's clock reads "today".
export function shoppedWhen(at, now = new Date()) {
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  const day = (x) => serial({ y: x.getFullYear(), m: x.getMonth() + 1, d: x.getDate() });
  const ago = day(now) - day(d);
  if (ago <= 0) return "today";
  if (ago === 1) return "yesterday";
  if (ago <= 6) return WEEKDAYS_LONG[d.getDay()];
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// The card's status line and button, by state:
//   live     "<n> thing(s) to get"            · Open list
//   new      "Ready to start the list?"       · Start the list    (before the event)
//            "Anything you still need?"       · Add to the list   (while it runs: Today, Day N of M)
//   shopped  "All set · shopped <when>"       · Add to the list
//   unknown  no status line                   · Open list
// action: what the button does. "add" (Add to the list) opens the add picker on the event's list (Dan 2026-12-14);
// "open" (Open list, Start the list) opens the event's list. Start the list lands on the empty list, whose own
// empty state is the start.
export function eventCardCopy(ev, count, shoppedAt, now = new Date()) {
  const state = eventCardState(count, shoppedAt);
  if (state === "live") return { state, status: `${count} thing${count === 1 ? "" : "s"} to get`, button: "Open list", action: "open" };
  if (state === "shopped") return { state, status: `All set · shopped ${shoppedWhen(shoppedAt, now)}`, button: "Add to the list", action: "add" };
  if (state === "new") {
    const until = daysUntilEvent(ev, localToday(now));
    return until !== null && until <= 0
      ? { state, status: "Anything you still need?", button: "Add to the list", action: "add" }
      : { state, status: "Ready to start the list?", button: "Start the list", action: "open" };
  }
  return { state: null, status: null, button: "Open list", action: "open" };
}

// Edit event / Edit place: who created it, under "Anyone aboard can change…" (Dan 2026-12-15). From the place's
// households.created_by and created_at, the creator's first name from the same member lookup the rest of the app
// uses. Mine: "You created this {event|place} · {Mon D}". Someone else's: "Created by {First} · {Mon D}. Only
// {First} can delete it." (the name masked with .op-name where it renders). No creator or date read → nothing.
export function creatorLine({ isEvent, createdBy, createdAt, myUserId, firstOf }) {
  if (!createdBy || !createdAt) return null;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const noun = isEvent ? "event" : "place";
  if (myUserId && createdBy === myUserId) return { mine: true, noun, date };
  const first = (firstOf ? firstOf(createdBy) : "") || "";
  return first ? { mine: false, noun, date, first } : null;
}
