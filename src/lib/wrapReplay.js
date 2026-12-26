// src/lib/wrapReplay.js — finishing a Wrap up on the server (SPEC_one_wrap_up + Amendment 1, 2026-12-24).
//
// The trip ends on the phone at the tap (useProvisions queueWrapUp). This is the rest: what the server is asked, in
// order, by household id and never by "the place that's open", so it can finish while the person looks at another place.
//
// ONE WRAP UP CLOSES ONE TRIP, THE ONE IT NAMED (U7). The cycle's id is saved before the first write, and a retry looks
// at that cycle only: closed means finished. The cycle is named at the first replay, not at the tap (U8): offline, a
// partner may have wrapped up in between, and what this person checked off is then on the cycle open now.
import { classifyFetchError } from "./classifyFetchError";
import { isAuthTokenMissing } from "./supabaseClient";
import { isOfflineSkip, wrapKeepIds, readWrap, writeWrap, readQueue, writeQueue, settleEntry, readEventQueue, writeEventQueue } from "./checkQueue";
import { readAskQueue, writeAskQueue, planFlushStep, rekeySynth, synthKeysOf } from "./askQueue";
import { readHeldAdds, writeHeldAdds, restampAfter } from "./heldAdds";
import { recordTrip } from "./tripRecord";
import { OPEN_TRIP_SELECT, tripClosedAt, earlierTrip } from "./tripSession";

export const HISTORY_WAIT_MS = 5000;   // U11: a check's history entry is waited for, never longer than this
const must = ({ data, error }) => { if (error) throw error; return data; };

// No signal is not a refusal (U3): it waits and retries.
export const isTransient = (err) => isOfflineSkip(err) || isAuthTokenMissing(err) || classifyFetchError(err) === "transient";
// Not (or no longer) allowed there, or the place is gone: nothing left to finish.
export const isGone = (err) => err?.code === "42501" || err?.code === "P0002" || /not a member|not found/i.test(err?.message || "");

// p, or null after ms. Never throws.
export async function atMost(p, ms) {
  let timer = null;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve(null), Math.max(0, ms)); });
  try { return await Promise.race([Promise.resolve(p).catch(() => null), late]); } finally { clearTimeout(timer); }
}

const readCycle = async (db, id) => must(await db.from("provision_cycles").select("id, closed_at").eq("id", id).maybeSingle());
const readOpenCycle = async (db, householdId) => must(await db.from("provision_cycles").select("id").eq("household_id", householdId)
  .is("closed_at", null).order("started_at", { ascending: false }).limit(1).maybeSingle());

// One list: name its cycle, record it, archive it, close it. progress = { cycleId, archiving, done } as saved.
// finished = the rows checked off at the tap; drop / dropQty = the ones the person chose not to carry (U13).
// Resolves { newCycleId } (null: nothing carried; undefined: closed, but the answer was lost). Throws what went wrong.
export async function closeList(db, { householdId, me, trip, progress = {}, save, finished = [], drop = [], dropQty = null }) {
  let at = { ...progress };
  const keepAt = (p) => { at = { ...at, ...p }; save(at); };
  if (at.done) return { newCycleId: undefined };
  if (at.cycleId) {
    const c = await readCycle(db, at.cycleId);
    if (!c || c.closed_at) { keepAt({ done: true }); return { newCycleId: undefined }; }
  }
  const live = must(await db.from("list_items").select("id, quantity, status").eq("household_id", householdId).is("deleted_at", null)) || [];
  if (!at.cycleId) {
    let open = await readOpenCycle(db, householdId);
    if (!open) {
      // Never open a cycle just to close it. One is opened only when there are checked-off rows with no trip to be on.
      if (!live.some((r) => r.status === "bought")) { keepAt({ done: true }); return { newCycleId: null }; }
      const made = await db.from("provision_cycles").insert({ household_id: householdId, cycle_type: "planned", created_by: me }).select("id").single();
      if (made.error && made.error.code !== "23505") throw made.error;
      open = made.data || await readOpenCycle(db, householdId);
      if (!open) throw new Error("no open trip to wrap up");
    }
    keepAt({ cycleId: open.id });
  }
  const pending = live.filter((r) => r.status === "pending");
  const keep = wrapKeepIds(pending, drop, dropQty);
  // An archive whose answer was lost: none of the finished rows is on the list any more. Not again — what is checked
  // there now belongs to the next trip, and the record keeps its first count.
  const mine = new Set(finished), kept = new Set(keep);
  const archived = !!at.archiving && !live.some((r) => (r.status === "bought" ? mine.has(r.id) : !kept.has(r.id)));
  if (!archived) {
    await recordTrip(db, { cycleId: at.cycleId, ...trip });   // best effort: a failure loses the record, never the Wrap up
    keepAt({ archiving: true });
    must(await db.rpc("archive_trip_items", { p_household_id: householdId, p_keep_item_ids: keep }));
  }
  const { data: newCycleId, error: closeErr } = await db.rpc("close_cycle", { p_cycle_id: at.cycleId, p_roll_item_ids: keep });
  if (closeErr) {
    // U9: the answer can be wrong while the work is done.
    let c;
    try { c = await readCycle(db, at.cycleId); } catch (e) { throw isTransient(closeErr) ? closeErr : e; }
    if (c && !c.closed_at) throw closeErr;
    keepAt({ done: true });
    return { newCycleId: undefined };
  }
  keepAt({ done: true });
  return { newCycleId: newCycleId || null };
}

// The trips a landed Wrap up closed: { place id → cycle id }.
export const closedCycles = (wrap) => Object.fromEntries(Object.entries(wrap?.progress || {}).filter(([, p]) => p?.cycleId).map(([id, p]) => [id, p.cycleId]));

// The taps it stands for: its own, and those of the events' Wrap ups it took along (takeWaitingEvents).
export const tapsOf = (wrap) => [...(wrap?.earlierTaps || []), wrap.tapAt];

// The whole Wrap up: the session ends at the tap, the home's list closes, then each event's own (U10). wrap.progress
// is changed in place and saved at every step. A transient failure throws and the Wrap up stays queued; a refused event
// is dropped alone, and named in `refused`.
export async function finishWrap(db, { householdId, me, wrap, save }) {
  const step = (id) => (p) => { wrap.progress = { ...(wrap.progress || {}), [id]: p }; save(wrap); };
  const open = must(await db.from("shopping_sessions").select("id, started_at").eq("household_id", householdId).eq("user_id", me)
    .is("ended_at", null).order("started_at", { ascending: false })) || [];
  const mine = open.filter((s) => s.id === wrap.sessionId || Date.parse(s.started_at) <= Date.parse(wrap.tapAt));
  if (mine.length && !mine.some((s) => s.id === wrap.sessionId)) { wrap.sessionId = mine[0].id; save(wrap); }
  for (const s of mine) {
    const endAt = Date.parse(wrap.tapAt) > Date.parse(s.started_at) ? wrap.tapAt : s.started_at;
    must(await db.from("shopping_sessions").update({ ended_at: endAt }).eq("id", s.id));
  }
  const trip = { sessionId: wrap.sessionId || null, tapAt: wrap.tapAt };
  const drop = new Set(wrap.dropIds || []);
  // From an event's own pill: the home's list and its trip are left as they are.
  const home = wrap.eventsOnly ? { newCycleId: undefined } : await closeList(db, {
    householdId, me, trip, progress: wrap.progress?.[householdId], save: step(householdId),
    finished: (wrap.hideIds || []).filter((id) => !drop.has(id)), drop: wrap.dropIds, dropQty: wrap.dropQty,
  });
  const refused = [];
  for (const evId of wrap.eventIds || []) {
    try {
      await closeList(db, { householdId: evId, me, trip, progress: wrap.progress?.[evId], save: step(evId), finished: wrap.eventHideIds || [] });
    } catch (err) {
      if (isTransient(err)) throw err;
      step(evId)({ ...(wrap.progress?.[evId] || {}), done: true });
      refused.push({ householdId: evId, err });
    }
  }
  return { newCycleId: home.newCycleId, refused };
}

// This person's open trip at a place, or a new one started at the tap. null when the place has no open cycle. A trip whose
// list someone else wrapped up is over: it is ended at that moment, and joined only by a check tapped before it (lib/tripSession).
async function placeSession(db, { householdId, me, startedAt }) {
  const open = must(await db.from("shopping_sessions").select(OPEN_TRIP_SELECT).eq("household_id", householdId).eq("user_id", me).is("ended_at", null)
    .order("started_at", { ascending: false })) || [];
  const live = open.find((s) => !tripClosedAt(s));
  if (live) return live.id;
  for (const s of open) must(await db.from("shopping_sessions").update({ ended_at: tripClosedAt(s) }).eq("id", s.id).is("ended_at", null));
  const { join } = await earlierTrip(db, { householdId, me, tapAt: startedAt });
  if (join) return join.id;
  const cycle = await readOpenCycle(db, householdId);
  if (!cycle) return null;
  return must(await db.from("shopping_sessions").insert({ household_id: householdId, cycle_id: cycle.id, user_id: me, started_at: startedAt }).select("id").single())?.id || null;
}
// A check's history entry, for a place that isn't open. Best effort, as recordListEvent.
export async function logPlaceEvent(db, { householdId, tripPlaceId = householdId, me, listItemId, catalogItemId, status, tapAt, sessionId = null }) {
  if (!catalogItemId || !me) return;
  try {
    const sid = sessionId || await placeSession(db, { householdId: tripPlaceId, me, startedAt: tapAt });
    const cycle = await readOpenCycle(db, householdId);
    must(await db.from("list_item_events").insert({
      household_id: householdId, list_item_id: listItemId, catalog_item_id: catalogItemId, user_id: me, session_id: sid, cycle_id: cycle?.id || null,
      event_type: status === "bought" ? "checked" : "unchecked", sequence: 1, created_at: tapAt,
    }));
  } catch (err) { console.warn("list_item_events (another place):", err?.message || err); }
}

// THE REPLAY FOR A PLACE THAT ISN'T OPEN (U5): the same steps in the same tap order (planFlushStep), read from and
// written to this phone's storage only. It touches nothing the open place shows.
//   parked()          still not the open place; once it is, the open place's own flush takes over
//   busy(id)          a check write of that row is still in flight
//   settled(wrap)     what the Wrap up waits for besides the checks (history entries, quantity changes), bounded
//   covered()         another Wrap up still has this list to close
//   sendLanding(e)    { ok } | { transient } | { refused } for a queued Ask or a held add
//   onLanded(wrap, { newCycleId })  the Wrap up landed, just before it leaves storage (closedCycles names its trips)
//   onRefused(err, wrap)  the Wrap up was refused
// Resolves "done" | "wait" | "opened" | "refused".
export async function replayPlace(db, { clerkId, householdId, me, store, parked, busy, settled, covered, sendLanding, onRefused, onLanded = () => {}, onLandingFailed = () => {} }) {
  const readLandings = () => [...readAskQueue(clerkId, householdId, store), ...readHeldAdds(clerkId, householdId, store)];
  const writeLandings = (list) => { writeAskQueue(clerkId, householdId, list.filter((e) => !e.kind), store); writeHeldAdds(clerkId, householdId, list.filter((e) => e.kind), store); };
  // A check sent as a tap is sent: only if the row's check hasn't changed since (088). → status | null, or throws.
  const sendCheck = async (hh, id, e) => {
    const to = e.want ? "bought" : "pending";
    const rows = must(await db.from("list_items").update({ status: to, status_changed_at: e.tapAt }).eq("id", id).eq("household_id", hh)
      .is("deleted_at", null).neq("status", to).lt("status_changed_at", e.tapAt).select("status, catalog_item_id"));
    return rows && rows.length ? rows[0] : null;
  };
  const byTap = (q, ids) => [...ids].sort((a, b) => Date.parse(q[a].tapAt) - Date.parse(q[b].tapAt));
  for (let pass = 0; pass < 100; pass++) {
    if (!parked()) return "opened";
    if (covered()) return "wait";
    const wrap = readWrap(clerkId, householdId, store);
    const { send, boundary } = planFlushStep(readQueue(clerkId, householdId, store), readLandings(), wrap);
    if (send.some(busy)) return "wait";
    const queues = [
      { read: () => readQueue(clerkId, householdId, store), write: (q) => writeQueue(clerkId, householdId, q, store), ids: send },
      { read: () => readEventQueue(clerkId, householdId, store), write: (q) => writeEventQueue(clerkId, householdId, q, store),
        ids: Object.entries(readEventQueue(clerkId, householdId, store)).filter(([, e]) => !boundary || Date.parse(e.tapAt) <= Date.parse(boundary.tapAt)).map(([id]) => id) },
    ];
    for (const Q of queues) {
      if (Q.ids.some(busy)) return "wait";
      for (const id of byTap(Q.read(), Q.ids)) {
        const e = Q.read()[id];
        if (!e) continue;
        let row = null;
        try { row = await sendCheck(e.hh || householdId, id, e); }
        catch (err) { if (isTransient(err)) return "wait"; console.warn("queued check dropped (another place):", err?.code || err?.message); }
        if (!parked()) return "opened";   // its queue is on screen again: that flush settles the entry
        Q.write(settleEntry(Q.read(), id, e.tapAt));
        const before = wrap && Date.parse(e.tapAt) <= Date.parse(wrap.tapAt);
        if (row) await atMost(logPlaceEvent(db, { householdId: e.hh || householdId, tripPlaceId: householdId, me, listItemId: id, catalogItemId: e.cid || row.catalog_item_id, status: row.status, tapAt: e.tapAt, sessionId: e.sess || (before ? wrap.sessionId : null) }), HISTORY_WAIT_MS);
      }
    }
    if (!parked()) return "opened";
    if (!boundary) {
      [writeWrap, writeAskQueue, writeHeldAdds].forEach((w) => w(clerkId, householdId, null, store));
      writeQueue(clerkId, householdId, {}, store); writeEventQueue(clerkId, householdId, {}, store);
      return "done";
    }
    if (boundary.kind === "wrap") {
      if (!(await settled(boundary.wrap))) return "wait";
      if (!parked()) return "opened";
      let out;
      try {
        out = await finishWrap(db, { householdId, me, wrap: boundary.wrap, save: (w) => writeWrap(clerkId, householdId, w, store) });
      } catch (err) {
        if (isTransient(err)) return "wait";
        writeWrap(clerkId, householdId, null, store);
        onRefused(err, boundary.wrap);
        return "refused";
      }
      onLanded(boundary.wrap, out);
      writeWrap(clerkId, householdId, null, store);
      continue;
    }
    const entry = boundary.entry;
    const res = await sendLanding(entry);
    if (res.transient) return "wait";
    let entries = readQueue(clerkId, householdId, store);
    if (res.ok) {
      let rows;
      try { rows = must(await db.from("list_items").select("id, catalog_item_id, status_changed_at").eq("household_id", householdId).in("catalog_item_id", entry.ids).is("deleted_at", null)) || []; }
      catch (err) { rows = []; }
      const re = rekeySynth(entries, entry.runId, (cid) => rows.find((r) => r.catalog_item_id === cid)?.id || null);
      entries = entry.kind ? restampAfter(re.entries, Object.fromEntries(rows.filter((r) => re.moved.some(([, to]) => to === r.id)).map((r) => [r.id, r.status_changed_at]))) : re.entries;
    } else {
      entries = { ...entries }; synthKeysOf(entries, entry.runId).forEach((k) => { delete entries[k]; });
      onLandingFailed(entry, res.refused);
    }
    writeQueue(clerkId, householdId, entries, store);
    writeLandings(readLandings().filter((e) => e.runId !== entry.runId));
  }
  return "wait";
}
