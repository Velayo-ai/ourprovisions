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
export function formatEventDates(startsOn, endsOn) {
  const a = parseDay(startsOn), b = parseDay(endsOn);
  if (!a || !b) return "";
  if (a.y !== b.y) return `${MONTHS[a.m - 1]} ${a.d}, ${a.y} – ${MONTHS[b.m - 1]} ${b.d}, ${b.y}`;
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
export function householdFromRow(row, eventsOn = EVENTS_ENABLED) {
  const base = { id: row.household_id, name: row.name, role: row.role };
  if (!eventsOn) return base;
  return {
    ...base,
    kind: row.kind === "event" ? "event" : "home",
    startsOn: row.starts_on || null,
    endsOn: row.ends_on || null,
    hostHouseholdId: row.host_household_id || null,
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
