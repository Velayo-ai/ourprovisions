// src/lib/checkQueue.js — the offline check-off queue and the cached list, on this device only
// (SPEC_offline_checkoff.md 2026-11-08 + amendment 2026-11-23, slice 1).
//
// THE QUEUE holds checks and unchecks that couldn't reach the server: { [listItemId]: { want, tapAt } }.
//   want  — true = bought (checked), false = pending (unchecked): the row's final intent.
//   tapAt — ISO time of the tap on this phone. Sent as status_changed_at; the write applies only if the
//           row's check hasn't changed on the server since (088). Never a send time.
// Several taps on one row collapse to the last one; a final intent that equals the row's last-synced
// state is no change at all and leaves the queue (an offline check, then its Undo, sends nothing).
//
// THE CACHE is the household's last-loaded list — what the Shop renders from (listRows, contributors) and
// the household's id / name — so a reload on weak signal (the shell loads, the API doesn't) shows it.
//
// THE QUEUED WRAP UP (SPEC_offline_calm C6) is a Wrap up tapped while offline (or while checks still wait):
// { tapAt, dropIds, hideIds }. It replays on the same flush, AFTER every check tapped before it.
//   dropIds — rows this phone showed unchecked that the person chose NOT to carry forward: the only pending
//             rows the replay may archive. Anything else pending on the server by then (a partner's add, a
//             check that lost a conflict) is carried forward, never archived.
//   hideIds — every row this phone had at the tap except the ones carried: the trip it just finished,
//             kept off screen until the replay lands, so the list looks wrapped up.
//
// THE ASK QUEUE (SPEC_ask_offline D2) lives in lib/askQueue under its own prefix, ASK_PREFIX below, so the
// keying, discard and clear rules here cover it too.
//
// KEYING. All four live under `<prefix><clerkId>:<householdId>`. A key for any other person or place is
// discarded on load, never sent or shown (a shared phone must never show the previous user's list or send
// their queue). Sign-out clears every key; a household switch clears all but a place where a Wrap up still waits
// (waitingPlaces, SPEC_one_wrap_up U5).
//
// Every storage call is wrapped: private mode, a full disk or blocked storage leaves the queue in memory
// for this session, which is what today's code did with nothing at all.
export const QUEUE_PREFIX = "op_check_queue:";
export const CACHE_PREFIX = "op_list_cache:";
export const WRAP_PREFIX = "op_wrap_queue:";
export const ASK_PREFIX = "op_ask_queue:";
export const EVENT_PREFIX = "op_event_checks:";
export const REMOVE_PREFIX = "op_list_removals:";
export const HELD_PREFIX = "op_held_adds:";   // adds that wait for a Wrap up to land (lib/heldAdds)
export const TOTAL_PREFIX = "op_trip_total:";  // what a trip came to (lib/tripTotal): kept for every place of this person's, gone at sign-out
const CACHE_VERSION = 1;

export const queueKey = (clerkId, householdId) => `${QUEUE_PREFIX}${clerkId}:${householdId}`;
export const cacheKey = (clerkId, householdId) => `${CACHE_PREFIX}${clerkId}:${householdId}`;
export const wrapKey = (clerkId, householdId) => `${WRAP_PREFIX}${clerkId}:${householdId}`;
export const askKey = (clerkId, householdId) => `${ASK_PREFIX}${clerkId}:${householdId}`;
// The event rows checked in the HOST's combined view (Events slice 2, E5) wait under the host: they are shown, and
// replayed, only while the host is the open place.
export const eventQueueKey = (clerkId, hostId) => `${EVENT_PREFIX}${clerkId}:${hostId}`;
// E23 / E25 (the item details on the host's list): a row removed while it can't reach the server waits here, under
// the host, keyed by the row's id — { hh: its own household_id, cid, qty, at } — and replays once on that household.
export const heldKey = (clerkId, householdId) => `${HELD_PREFIX}${clerkId}:${householdId}`;
export const totalKey = (clerkId, householdId) => `${TOTAL_PREFIX}${clerkId}:${householdId}`;
export const removeQueueKey = (clerkId, hostId) => `${REMOVE_PREFIX}${clerkId}:${hostId}`;

export const defaultStorage = () => {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch (e) { return null; }
};

const ownKeys = (store) => {
  const out = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && (k.startsWith(QUEUE_PREFIX) || k.startsWith(CACHE_PREFIX) || k.startsWith(WRAP_PREFIX) || k.startsWith(ASK_PREFIX) || k.startsWith(EVENT_PREFIX) || k.startsWith(REMOVE_PREFIX) || k.startsWith(HELD_PREFIX) || k.startsWith(TOTAL_PREFIX))) out.push(k);
    }
  } catch (e) { /* storage unavailable */ }
  return out;
};

// A WRAP UP SURVIVES A SWITCH (SPEC_one_wrap_up U5, U14): the places, of this person's, where a Wrap up or an add held
// for one still waits. Their queues stay on the phone, and replay on their own place only (lib/wrapReplay).
export function waitingPlaces(clerkId, store = defaultStorage()) {
  if (!store || !clerkId) return [];
  const out = new Set();
  [WRAP_PREFIX, HELD_PREFIX].forEach((pre) => ownKeys(store).forEach((k) => { if (k.startsWith(`${pre}${clerkId}:`)) out.add(k.slice(pre.length + clerkId.length + 1)); }));
  return [...out];
}
// What a waiting place keeps: its Wrap up and everything queued around it. Its cached list goes, as before.
const waitingKeys = (clerkId, store) => waitingPlaces(clerkId, store).flatMap((hh) => [wrapKey(clerkId, hh), queueKey(clerkId, hh), askKey(clerkId, hh), eventQueueKey(clerkId, hh), heldKey(clerkId, hh)]);

// A trip's total (lib/tripTotal) belongs to the person, not to the place that is open: it stays through a switch.
const isOwnTotal = (clerkId, k) => !!clerkId && k.startsWith(`${TOTAL_PREFIX}${clerkId}:`);

// Removes every queue and cache key that isn't this person's at this place, or a waiting place's of theirs. Returns the
// keys removed.
export function discardForeign(clerkId, householdId, store = defaultStorage()) {
  if (!store) return [];
  const keep = new Set([...waitingKeys(clerkId, store), heldKey(clerkId, householdId), queueKey(clerkId, householdId), cacheKey(clerkId, householdId), wrapKey(clerkId, householdId), askKey(clerkId, householdId), eventQueueKey(clerkId, householdId), removeQueueKey(clerkId, householdId)]);
  const gone = ownKeys(store).filter((k) => !keep.has(k) && !isOwnTotal(clerkId, k));
  gone.forEach((k) => { try { store.removeItem(k); } catch (e) { /* storage unavailable */ } });
  return gone;
}

// Sign-out: every queue and cache key, whoever's. A household switch (A9) passes the person's clerk id: a Wrap up still
// waiting, and what was queued around it, stays (U5); everything else goes.
export function clearCheckStorage(store = defaultStorage(), { keepWaitingFor = null } = {}) {
  if (!store) return;
  const keep = new Set(keepWaitingFor ? waitingKeys(keepWaitingFor, store) : []);
  ownKeys(store).filter((k) => !keep.has(k) && !(keepWaitingFor && isOwnTotal(keepWaitingFor, k))).forEach((k) => { try { store.removeItem(k); } catch (e) { /* storage unavailable */ } });
}

const validEntry = (e) => !!e && typeof e.want === "boolean" && typeof e.tapAt === "string" && !Number.isNaN(Date.parse(e.tapAt));
// An entry as stored: want, tapAt, and the row's catalog item id when it was known at the tap (cid) — the
// confirmed check is logged against it, whether or not the list has loaded by the time it lands.
const cleanEntry = (e) => (typeof e.cid === "string" && e.cid ? { want: e.want, tapAt: e.tapAt, cid: e.cid } : { want: e.want, tapAt: e.tapAt });

export function readQueue(clerkId, householdId, store = defaultStorage()) {
  if (!store || !clerkId || !householdId) return {};
  try {
    const raw = store.getItem(queueKey(clerkId, householdId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const out = {};
    Object.keys(parsed || {}).forEach((id) => { if (validEntry(parsed[id])) out[id] = cleanEntry(parsed[id]); });
    return out;
  } catch (e) { return {}; }
}

// AN EVENT ROW'S CHECK, QUEUED (Events slice 2 E5 offline, 2026-12-06): as a home entry, plus the row's own list
// (hh = the event's household_id, the write's key) and the host's trip as it stood at the tap (sess, when one was
// open), so the replay logs it on the trip it was tapped in.
const cleanEventEntry = (e) => ({ ...cleanEntry(e), hh: e.hh, ...(typeof e.sess === "string" && e.sess ? { sess: e.sess } : {}) });
export function readEventQueue(clerkId, hostId, store = defaultStorage()) {
  if (!store || !clerkId || !hostId) return {};
  try {
    const parsed = JSON.parse(store.getItem(eventQueueKey(clerkId, hostId)) || "{}");
    const out = {};
    Object.keys(parsed || {}).forEach((id) => { const e = parsed[id]; if (validEntry(e) && typeof e.hh === "string" && e.hh) out[id] = cleanEventEntry(e); });
    return out;
  } catch (e) { return {}; }
}
export function writeEventQueue(clerkId, hostId, entries, store = defaultStorage()) {
  if (!store || !clerkId || !hostId) return;
  try {
    if (Object.keys(entries).length === 0) store.removeItem(eventQueueKey(clerkId, hostId));
    else store.setItem(eventQueueKey(clerkId, hostId), JSON.stringify(entries));
  } catch (e) { /* storage unavailable: the queue lives in memory for this session */ }
}
const validRemoval = (e) => !!e && typeof e.hh === "string" && !!e.hh && typeof e.cid === "string" && !!e.cid
  && typeof e.at === "string" && !Number.isNaN(Date.parse(e.at)) && Number.isInteger(e.qty) && e.qty > 0;
export function readRemoveQueue(clerkId, hostId, store = defaultStorage()) {
  if (!store || !clerkId || !hostId) return {};
  try {
    const parsed = JSON.parse(store.getItem(removeQueueKey(clerkId, hostId)) || "{}");
    const out = {};
    Object.keys(parsed || {}).forEach((id) => { const e = parsed[id]; if (validRemoval(e)) out[id] = { hh: e.hh, cid: e.cid, qty: e.qty, at: e.at }; });
    return out;
  } catch (e) { return {}; }
}
export function writeRemoveQueue(clerkId, hostId, entries, store = defaultStorage()) {
  if (!store || !clerkId || !hostId) return;
  try {
    if (Object.keys(entries).length === 0) store.removeItem(removeQueueKey(clerkId, hostId));
    else store.setItem(removeQueueKey(clerkId, hostId), JSON.stringify(entries));
  } catch (e) { /* storage unavailable: the queue lives in memory for this session */ }
}
// putEntry for an event row: a tap back to the synced state cancels out; otherwise the newest intent, keeping the
// session the row's first queued tap saw (the trip it belongs to) unless this tap names one.
export function putEventEntry(entries, id, want, tapAt, syncedWant, { hh, cid = null, sess = null } = {}) {
  const next = { ...entries };
  if (syncedWant !== null && syncedWant !== undefined && want === syncedWant) delete next[id];
  else next[id] = cleanEventEntry({ want, tapAt, hh: hh || entries[id]?.hh, cid: cid || entries[id]?.cid || null, sess: sess || entries[id]?.sess || null });
  return next;
}

export function writeQueue(clerkId, householdId, entries, store = defaultStorage()) {
  if (!store || !clerkId || !householdId) return;
  try {
    if (Object.keys(entries).length === 0) store.removeItem(queueKey(clerkId, householdId));
    else store.setItem(queueKey(clerkId, householdId), JSON.stringify(entries));
  } catch (e) { /* storage unavailable: the queue lives in memory for this session */ }
}

// A tap's final intent for a row. syncedWant = the row's status as the server last said it (true =
// bought), or null when unknown. cid = the row's catalog item id, kept from an earlier entry when this
// tap doesn't know it. Returns the new entries; the input is never mutated.
export function putEntry(entries, id, want, tapAt, syncedWant, cid = null) {
  const next = { ...entries };
  if (syncedWant !== null && syncedWant !== undefined && want === syncedWant) delete next[id];
  else next[id] = cleanEntry({ want, tapAt, cid: cid || entries[id]?.cid || null });
  return next;
}

// The household this person's cached list is for (the newest, if several survived) — the restore's
// fallback when no place has been remembered on this phone (the remembered key is written on a switch).
export function cachedHouseholdFor(clerkId, store = defaultStorage()) {
  if (!store || !clerkId) return null;
  const prefix = `${CACHE_PREFIX}${clerkId}:`;
  let best = null;
  ownKeys(store).filter((k) => k.startsWith(prefix)).forEach((k) => {
    let at = 0;
    try { at = Date.parse(JSON.parse(store.getItem(k)).savedAt) || 0; } catch (e) { at = 0; }
    if (!best || at > best.at) best = { id: k.slice(prefix.length), at };
  });
  return best ? best.id : null;
}

// A write for this row settled (sent, or found already there): its entry leaves the queue — unless a
// newer tap replaced it meanwhile (the entry's tapAt is later than the one that settled).
export function settleEntry(entries, id, tapAt) {
  const e = entries[id];
  if (!e) return entries;
  if (tapAt && Date.parse(e.tapAt) > Date.parse(tapAt)) return entries;
  const next = { ...entries };
  delete next[id];
  return next;
}

// The earliest queued tap that checks something — the trip's true start (R3). null when none.
export function earliestCheckTap(entries) {
  let best = null;
  Object.values(entries).forEach((e) => {
    if (!e.want) return;
    if (best === null || Date.parse(e.tapAt) < Date.parse(best)) best = e.tapAt;
  });
  return best;
}

// The cache. rows = listRows (useProvisions), contributors = contributorsMap, household = { id, name,
// budget_goal }. The saved row status is the server's; the queue overlays its own intents on load.
export function writeListCache(clerkId, householdId, { household, rows, contributors }, store = defaultStorage()) {
  if (!store || !clerkId || !householdId || !household || household.id !== householdId) return;
  try {
    store.setItem(cacheKey(clerkId, householdId), JSON.stringify({
      v: CACHE_VERSION,
      savedAt: new Date().toISOString(),
      household: { id: household.id, name: household.name ?? null, budget_goal: household.budget_goal ?? null },
      rows: Array.isArray(rows) ? rows : [],
      contributors: contributors || {},
    }));
  } catch (e) { /* storage unavailable or full: no cache, as before */ }
}

export function readListCache(clerkId, householdId, store = defaultStorage()) {
  if (!store || !clerkId || !householdId) return null;
  try {
    const raw = store.getItem(cacheKey(clerkId, householdId));
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (!c || c.v !== CACHE_VERSION || !c.household || c.household.id !== householdId || !Array.isArray(c.rows)) return null;
    return c;
  } catch (e) { return null; }
}

// The cheap "did the list move" signature the cache is rewritten on (ids, quantities, statuses, and who
// added what). A quiet 2 s poll leaves it byte-identical and writes nothing.
export function listCacheSignature(householdId, rows, contributors) {
  const r = (rows || []).map((x) => `${x.id}:${x.quantity}:${x.status}`).join(",");
  const c = Object.keys(contributors || {}).sort().map((k) => `${k}=${(contributors[k] || []).map((p) => `${p.userId}:${p.quantityAdded}`).join("+")}`).join(";");
  return `${householdId}|${r}|${c}`;
}

// A queued write that failed because the device is offline or the request never got an answer. Same class
// that today rolls a check back (classifyFetchError 'transient'), plus the send skipped while
// navigator.onLine is false.
export const OFFLINE_SKIP = Object.freeze({ name: "OfflineSkip", message: "OfflineSkip: navigator.onLine is false — not sent" });
export const isOfflineSkip = (err) => !!err && (err === OFFLINE_SKIP || err.name === "OfflineSkip");

// ── The queued Wrap up (C6) ──
const idList = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x) : []);

// rows = the list this phone shows at the tap (listRows: { id, name }), checked = its checked map,
// rollIds = the unchecked rows the person chose to carry forward.
// dropQty = the quantity this phone showed at the tap for each row not carried: if the server's differs at the replay,
// someone changed it since, and it is carried after all (U13). hideCids = the finished rows' catalog ids: an add of one
// of them waits until the Wrap up has landed (U6 / U14).
export function makeQueuedWrap({ tapAt, rows, checked, rollIds, sessionId = null, quantities = null }) {
  const roll = new Set(idList(rollIds));
  const ids = (rows || []).map((r) => r.id).filter(Boolean);
  const wrap = {
    tapAt,
    dropIds: ids.filter((id) => !checked?.[id] && !roll.has(id)),
    hideIds: ids.filter((id) => !roll.has(id)),
  };
  // Trip records (SPEC_trip_records §3): the shopper's session at the tap, so the replay's record names it even when
  // the session has expired by the reconnect.
  if (typeof sessionId === "string" && sessionId) wrap.sessionId = sessionId;
  const byId = new Map((rows || []).map((r) => [r.id, r]));
  const dropQty = {};
  wrap.dropIds.forEach((id) => { const q = quantities?.[id] ?? byId.get(id)?.quantity; if (Number.isFinite(q)) dropQty[id] = q; });
  if (Object.keys(dropQty).length) wrap.dropQty = dropQty;
  const hideCids = [...new Set(wrap.hideIds.map((id) => byId.get(id)?.catalogItemId).filter(Boolean))];
  if (hideCids.length) wrap.hideCids = hideCids;
  return wrap;
}

// A Wrap up from an event's own pill (Dan 2026-12-25): it closes that event's trip only. The home's list isn't on that screen,
// so nothing on it is dropped, finished or carried, and its trip stays open. The events join it as they join any other.
export const makeEventsWrap = ({ tapAt, sessionId = null }) => ({ tapAt, dropIds: [], hideIds: [], eventsOnly: true, ...(typeof sessionId === "string" && sessionId ? { sessionId } : {}) });

// The next Wrap up while an events-only one still waits (no signal): it takes those events with it, at its own tap, so the
// checks made in between count. An event already closed isn't closed again.
export function takeWaitingEvents(wrap, waiting) {
  if (!waiting) return wrap;
  const ids = (waiting.eventIds || []).filter((id) => !waiting.progress?.[id]?.done);
  const progress = Object.fromEntries(ids.filter((id) => waiting.progress?.[id]).map((id) => [id, waiting.progress[id]]));
  // earlierTaps: the taps it stands for besides its own, so what each of those trips came to still finds its record.
  return { ...wrap, earlierTaps: [...(waiting.earlierTaps || []), waiting.tapAt], ...(wrap.sessionId || !waiting.sessionId ? {} : { sessionId: waiting.sessionId }),
    ...(ids.length ? { eventIds: ids, eventHideIds: [...(waiting.eventHideIds || [])], eventHideCids: { ...(waiting.eventHideCids || {}) } } : {}),
    ...(Object.keys(progress).length ? { progress } : {}) };
}

export function readWrap(clerkId, householdId, store = defaultStorage()) {
  if (!store || !clerkId || !householdId) return null;
  try {
    const raw = store.getItem(wrapKey(clerkId, householdId));
    if (!raw) return null;
    const w = JSON.parse(raw);
    if (!w || typeof w.tapAt !== "string" || Number.isNaN(Date.parse(w.tapAt))) return null;
    const out = { tapAt: w.tapAt, dropIds: idList(w.dropIds), hideIds: idList(w.hideIds) };
    if (typeof w.sessionId === "string" && w.sessionId) out.sessionId = w.sessionId;
    if (w.eventsOnly === true) out.eventsOnly = true;
    if (Array.isArray(w.earlierTaps) && w.earlierTaps.length) out.earlierTaps = idList(w.earlierTaps);
    // A Wrap up from All also closes each shown event's own list (E5): their ids, and the event rows it took off screen.
    if (Array.isArray(w.eventIds) && w.eventIds.length) { out.eventIds = idList(w.eventIds); out.eventHideIds = idList(w.eventHideIds); }
    if (w.dropQty && typeof w.dropQty === "object") {
      const dq = Object.fromEntries(Object.entries(w.dropQty).filter(([, q]) => Number.isFinite(q)));
      if (Object.keys(dq).length) out.dropQty = dq;
    }
    if (Array.isArray(w.hideCids) && w.hideCids.length) out.hideCids = idList(w.hideCids);
    if (w.eventHideCids && typeof w.eventHideCids === "object") out.eventHideCids = Object.fromEntries(Object.entries(w.eventHideCids).map(([id, a]) => [id, idList(a)]));
    // How far the replay got, per list (the home and each event): { cycleId, archiving, done } (U7, U10).
    if (w.progress && typeof w.progress === "object") {
      out.progress = Object.fromEntries(Object.entries(w.progress).filter(([, x]) => x && typeof x === "object").map(([id, x]) => [id, {
        ...(typeof x.cycleId === "string" && x.cycleId ? { cycleId: x.cycleId } : {}), ...(x.archiving === true ? { archiving: true } : {}), ...(x.done === true ? { done: true } : {}) }]));
    }
    return out;
  } catch (e) { return null; }
}

export function writeWrap(clerkId, householdId, wrap, store = defaultStorage()) {
  if (!store || !clerkId || !householdId) return;
  try {
    if (!wrap) store.removeItem(wrapKey(clerkId, householdId));
    else store.setItem(wrapKey(clerkId, householdId), JSON.stringify(wrap));
  } catch (e) { /* storage unavailable: the queued Wrap up lives in memory for this session */ }
}

// What the replay carries forward: every row pending on the server now, except the ones the person chose
// not to carry — unless someone changed that row's quantity since the tap (U13: a partner's add is never thrown away).
// These are both archive_trip_items' keep list and close_cycle's roll list. serverPending = ids, or { id, quantity }.
export function wrapKeepIds(serverPending, dropIds, dropQty = null) {
  const drop = new Set(idList(dropIds));
  return (Array.isArray(serverPending) ? serverPending : [])
    .map((r) => (typeof r === "string" ? { id: r } : r))
    .filter((r) => r && typeof r.id === "string" && r.id)
    .filter((r) => !drop.has(r.id) || (Number.isFinite(dropQty?.[r.id]) && Number.isFinite(r.quantity) && r.quantity !== dropQty[r.id]))
    .map((r) => r.id);
}

// THE WRAP UP OVER A PLACE: this place's own waiting one, or a home's Wrap up from All that still has this event's list
// to close (the event may be open as its own place meanwhile). → { tapAt, hideIds, cids: Set } | null.
export function wrapOver(clerkId, householdId, own = null, store = defaultStorage()) {
  if (own) return { tapAt: own.tapAt, hideIds: own.hideIds || [], cids: new Set(own.hideCids || []), own: true };
  for (const hh of waitingPlaces(clerkId, store)) {
    if (hh === householdId) continue;
    const w = readWrap(clerkId, hh, store);
    if (w && (w.eventIds || []).includes(householdId) && !w.progress?.[householdId]?.done) {
      return { tapAt: w.tapAt, hideIds: w.eventHideIds || [], cids: new Set(w.eventHideCids?.[householdId] || []), own: false };
    }
  }
  return null;
}

// The trip a queued Wrap up finished stays off screen until the replay lands.
export function hideForWrap(rows, wrap, idOf = (r) => r.id) {
  if (!wrap || !wrap.hideIds || wrap.hideIds.length === 0) return rows;
  const hide = new Set(wrap.hideIds);
  return (rows || []).filter((r) => !hide.has(idOf(r)));
}

// Order on the flush (SPEC_ask_offline D4): the queue's checks split at every boundary, a queued Ask landing
// or the queued Wrap up, by tap time. Segment i holds the checks tapped after boundary i-1 and at or before
// boundary i; the last segment, the checks after every boundary. The flush sends a segment, then replays
// its boundary, then moves on. taps = the boundaries' tap times (ISO), in any order. Returns taps.length + 1
// arrays of ids.
export function splitAtTaps(entries, taps) {
  const at = (taps || []).map((t) => Date.parse(t)).sort((a, b) => a - b);
  const segments = at.map(() => []).concat([[]]);
  Object.keys(entries || {}).forEach((id) => {
    const t = Date.parse(entries[id].tapAt);
    let i = 0;
    while (i < at.length && t > at[i]) i++;
    segments[i].push(id);
  });
  return segments;
}

// The Wrap up's own split (C6): checks tapped before it go first (they're part of the trip it closes); a check
// tapped after it belongs to the next trip and waits until the Wrap up has landed.
export function splitAroundWrap(entries, wrap) {
  if (!wrap) return { before: Object.keys(entries || {}), after: [] };
  const [before, after] = splitAtTaps(entries, [wrap.tapAt]);
  return { before, after };
}
