// src/hooks/useProvisions.js
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { classifyFetchFailure } from "../lib/importErrors";
import { isMalformedGalleyDraft, measureSteps } from "../lib/galleyDraft";
import { createSupabaseClient } from "../lib/supabaseClient";
import { classifyFetchError, classifyAuthFailure } from "../lib/classifyFetchError";
import { reportAuthRejected, reportToken, isPollingOpen, requestPresenceCheck, isMembershipRefusal } from "../lib/authHealth";
import { scheduleHoldRetry } from "../lib/holdRetry";
import { makeListPoll, readsOpen, subscribeRefresh, setTokenRenewal } from "../lib/pollPace";
import { createRowWriteChain, mergePolledById } from "../lib/checkWrites";
import { readQueue, writeQueue, putEntry, settleEntry, earliestCheckTap, discardForeign, readListCache, writeListCache, listCacheSignature, cachedHouseholdFor, OFFLINE_SKIP, isOfflineSkip, makeQueuedWrap, makeEventsWrap, takeWaitingEvents, readWrap, writeWrap, hideForWrap, splitAtTaps, wrapOver, waitingPlaces, readEventQueue, writeEventQueue, putEventEntry, readRemoveQueue, writeRemoveQueue } from "../lib/checkQueue";
import { readAskQueue, writeAskQueue, makeAskLanding, isSynthKey, rekeySynth, synthKeysOf, askSendIsTransient, heldByLanding, planFlushStep, shownListState, ASK_LAND_TIMEOUT_MS } from "../lib/askQueue";
import { activeKeyFor } from "../lib/rememberedHousehold";
import { createQtyQueue, adoptQtyResult, seedRowKey, isListEntry, guessChange, adoptCheckedResult } from "../lib/qtyWrites";
import { applyRemovalHolds } from "../lib/removeHolds";
import { makeHolds, holdValue, settleHold, releaseHold, readMark, freshRead, applyHoldsToMap } from "../lib/pendingHolds";
import { noteLanded, retireLanded, eventStatus, syncedStatus } from "../lib/landedChecks";
import { currentAdder, eventAdder, eventRowsPrint } from "../lib/othersChanges";
import { rollbackQty } from "../lib/qtyRollback";
import { inviteFailureNotice } from "../lib/inviteFailure";
import { readHeld, clearHeld, heldStore, INVITE_KEY, REF_KEY, INVITE_MAX_AGE_MS, REF_MAX_AGE_MS } from "../lib/preRum";
import { inviteConsumedAttributes, inviteWorkflowName } from "../lib/inviteLink";
import { updateItemCategory, applyItemCategory } from "../lib/itemCategory";
import { readGoal, withReadGoal } from "../lib/budgetGoal";
import { createSavedCategoriesStore, createCategoryRpc, renameCategoryRpc, deleteCategoryRpc, setCategoryPriceRpc, readCategories } from "../lib/householdCategories";
import { useConnectivity } from "../contexts/ConnectivityContext";
import { normalizeHouseholdPhoto, renderMealPhoto, mealPhotoPaths } from "../lib/image";
import { trace } from "@opentelemetry/api";
import { emitAskEvent } from "../lib/askTelemetry";
import { fetchLiveMealLinks, linksToRelease, releaseMealLinks, takeMealOffList, droppedIngredientIds } from "../lib/mealLinks";
import { cooksFromRows, resolveCookId } from "../lib/cooks";
import { setKindFailure } from "../lib/mealPhotos";
import { giveFailure, giftObjectPath, giftExt, GIFT_RENDITIONS } from "../lib/giveMeal";
import { arrivalFailure, giftSourcePaths, acceptCopyPaths } from "../lib/giftArrival";
import { landAskPicksArgs, askCompletedAttributes } from "../lib/askPicks";
import { createAskArgs, editAskArgs, shapeAsks } from "../lib/askCreate";
import { asksAfterCatalogDelete } from "../lib/askRun";
import { ASK_ENABLED, ONE_ADD_ENABLED, EVENTS_ENABLED } from "../lib/featureFlags";
import { mergeHostMembers, hostedLiveEvents } from "../lib/events";
import { placeNames, openPlaceRenamed } from "../lib/placeNames";
import { unknownContributors, catchUpDue, contributorName, memberCountDisagrees } from "../lib/memberCatchUp";
import { ensureTripSession, sortOpenTrips, earlierTrip, OPEN_TRIP_SELECT } from "../lib/tripSession";
import { readPlacements } from "../lib/placementsRead";
import { assertNotTruncated, ROW_CAP } from "../lib/readCap";
import { useTripTotals } from "./useTripTotals";
import { finishWrap, closedCycles, tapsOf, replayPlace, logPlaceEvent, atMost, isTransient, isGone, HISTORY_WAIT_MS } from "../lib/wrapReplay";
import { readHeldAdds, writeHeldAdds, holdsAdd, putHeldAdd, cleanHeld, mealItems, heldName, sendHeld, restampAfter } from "../lib/heldAdds";

// RUM custom events ride the provider SplunkOtelWeb.init() registers in src/rum.js
// (same module-level pattern as ActiveHouseholdContext). @splunk/otel-web 3.0.0
// exposes no addRUMEvent — its public API is init / setGlobalAttributes /
// getSessionId / provider — so a custom event is a zero-length span on the OTel
// tracer. With no RUM token the API's no-op provider stands in and this costs nothing.
const tracer = trace.getTracer("ourprovisions-app");

// Replanning starts over (src/lib/mealLinks.js): a meal leaving This Week lets go of
// its list_item_meals links. Best-effort: a failed release is a RUM warning, never an
// error toast, and the fallback is the behaviour before 2026-10-19 (the link stays).
function warnLinkRelease(e, { householdId, mealId, path, links }) {
  console.warn(`[rum] meal_links_release_failed (${path}):`, e?.message || e);
  try {
    // ids only — the meal and household are uuids; never a name, never the message text.
    tracer.startSpan("meal_links_release_failed", {
      attributes: { household_id: householdId, meal_id: mealId, path, links, error_code: e?.code || "unknown" },
    }).end();
  } catch (_e) { /* telemetry never throws into the cook or the remove */ }
}
export async function releaseLinksOrWarn(db, { householdId, mealId, listItemIds, path }) {
  try {
    return await releaseMealLinks(db, { mealId, listItemIds });
  } catch (e) {
    warnLinkRelease(e, { householdId, mealId, path, links: (listItemIds || []).length });
    return null;
  }
}

// A catalog item the meal builder has staged but NOT yet written. The id is a
// client-only placeholder, deterministic on the normalised name so that staging
// the same unmatched name twice resolves to the same row (and bumps it, exactly
// as re-tapping an existing item does) instead of forking a second placeholder.
// materializePendingIngredients swaps these for real ids at Save; nothing with
// a pending id may ever reach meal_ingredients.
const normCatalogName = (str) => (str || "").trim().toLowerCase().replace(/\s+/g, " ");
// Offline check-off slice 1 item 5: how long the app waits for the real list before showing the cached one.
// Under the splash's 5 s failsafe, so a reload on weak signal dissolves into the cached list.
const CACHE_RESTORE_AFTER_MS = 2500;
const PENDING_CATALOG_PREFIX = "pending:";
// Meal occasions (061, Meal Library v1; "drink" added by 069, SPEC_meal_occasion_drink):
// the eight values meals.occasion may hold, in the CHECK constraint's vocabulary.
// The column is an ORDERED list — occasion[0] is the word on the library card; the
// rail matches any element. normalizeOccasion is the one client-side gate before a
// write: unknown values dropped, duplicates removed (the CHECK cannot test
// uniqueness), order kept.
export const MEAL_OCCASIONS = ["breakfast", "lunch", "dinner", "snack", "side", "appetizer", "dessert", "drink"];
export const normalizeOccasion = (list) => {
  const out = [];
  (Array.isArray(list) ? list : []).forEach((o) => {
    const v = String(o || "").trim().toLowerCase();
    if (MEAL_OCCASIONS.includes(v) && !out.includes(v)) out.push(v);
  });
  return out;
};

export const isPendingCatalogId = (id) =>
  typeof id === "string" && id.startsWith(PENDING_CATALOG_PREFIX);

export function useProvisions({ getToken, userId, clerkId, email, fullName, activeHouseholdId, myHouseholds, sessionId, sessionLive }) {
  // INVARIANT (2026-09-12): client state for list rows is keyed by list_item.id.
  // The name is a label, never an identity — two live rows can share one
  // ("Milk" custom beside "Milk" catalog; a reused cycle row). `quantities` and
  // `checked` are maps of list_item.id → value. The one exception is a row that
  // does not exist yet: while an add is in flight the optimistic quantity sits
  // under `pre:<catalog_item_id>` and the reader falls back to it until the
  // poll delivers the real row.
  const [quantities, setQuantities] = useState({});
  const quantitiesLiveRef = useRef(quantities);   // the rendered numbers, for a tap's guess (a − to 0 takes the row off)
  quantitiesLiveRef.current = quantities;
  const [checked, setChecked] = useState({});
  // Live mirrors for code memoized once (the queued Wrap up, SPEC_offline_calm C6).
  const checkedLiveRef = useRef(checked);
  checkedLiveRef.current = checked;
  // The checked state the person SEES (with the Ask overlay, D3, laid over it): a tap's intent starts here.
  // Set where the hook returns.
  const shownCheckedRef = useRef(checked);
  const listRowsRef = useRef([]);
  const preKey = (catalogItemId) => `pre:${catalogItemId}`;
  const liveRowIdFor = (catalogItemId) =>
    listRowsRef.current.find(r => r.catalogItemId === catalogItemId)?.id || null;
  const [prices, setPrices] = useState({});
  const [addedByMap, setAddedByMap] = useState({});
  const [contributorsMap, setContributorsMap] = useState({});
  const contributorsLiveRef = useRef(contributorsMap);
  contributorsLiveRef.current = contributorsMap;
  const [categoryAvgPrices, setCategoryAvgPrices] = useState({});
  const [household, setHousehold] = useState(null);
  const [householdMembers, setHouseholdMembers] = useState([]);
  // Stable per-user referral code (migration 042, spec D9). Returned by bootstrap so the
  // Share-the-app verb needs no lookup and no RPC at send time (D10). Null until bootstrap
  // resolves, and null forever against an un-migrated database — the verb hides itself
  // rather than composing a naked URL, which D8 forbids outright.
  const [referralCode, setReferralCode] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});
  // The household's saved categories (migration 100, SPEC_household_categories H2): names only, read with the catalog
  // and on its poll. What this phone shows is the server's list merged with its own writes in flight, and a read that
  // started before a write of ours is dropped (lib/householdCategories createSavedCategoriesStore), so a poll never
  // undoes a fresh create.
  const [savedCategories, setSavedCategories] = useState([]);
  // Their typical prices (migration 107): { [categoryKey]: dollars }, only the ones set. null: this database can't keep them
  // (or nothing is read yet), so the app doesn't ask.
  const [categoryPrices, setCategoryPrices] = useState(null);
  const categoriesPricedRef = useRef(null);   // whether it can: null until a read says
  const catsRef = useRef(null);
  if (!catsRef.current) catsRef.current = createSavedCategoriesStore();
  const [listRows, setListRows] = useState([]); // raw surviving RPC rows — source of truth for the SHOP list
  // Events slice 2, E5 (flag on): the rows of the live household events the open home hosts, read on the same poll
  // (get_list_items_for_households). Each keeps its own household_id; they never enter listRows, quantities or
  // checked, so Home is exactly today's list. [] with the flag off, on an event, or when the home hosts nothing live.
  const [eventRows, setEventRows] = useState([]);
  const eventRowsRef = useRef([]);
  // Home polish (prompt dc1e776): the event ids the last applied read covered ("a,b"), so Home can tell an event whose
  // list is empty from one not read yet (both have no rows). Set in the same batch as eventRows; "" until then.
  const [eventRowsReadFor, setEventRowsReadFor] = useState("");
  const eventLedgerRef = useRef(null);   // who added what on the events' rows, as last read (lib/othersChanges eventAdder)
  const eventCheckPendingRef = useRef(new Map());   // list item id → the status a check-off is writing (or queued)
  const landedChecksRef = useRef(new Map());   // what a check-off landed as, until a read that began after it (lib/landedChecks)
  // E23: list item id → { q, after } — the quantity a split stepper wrote on an event row, shown over the polls until a
  // read started after its answer lands (after: the read sequence at the answer; null while it is in flight).
  const eventQtyPendingRef = useRef(new Map());
  const eventServerStatusRef = useRef(new Map());   // list item id → its status as the last poll read it (the queue's synced state)
  const [hiddenCatalogItems, setHiddenCatalogItems] = useState([]);
  const [loading, setLoading] = useState(true);
  // householdReady — true once THIS household's list has been read successfully
  // at least once. `loading` cannot carry that meaning: it clears on the anon
  // catalog pass, and it clears at the end of loadForHousehold even when the
  // first list tick returned a transient error or a suspect-empty response and
  // set no rows (seen on prod 2026-09-12: a slow cold load landed on Browse
  // with 18 items on the list). The splash gate and the landing decision wait
  // on this, not on loading. Reset on every household load.
  const [householdReady, setHouseholdReady] = useState(false);
  // A5 (Amendment 2026-09-27): "not loaded" must never draw as "empty". These
  // hold the id of the household whose members / catalog have been read at
  // least once; the derived membersLoaded / catalogLoaded compare against the
  // ACTIVE household, so a switch reads as not-loaded until the new place's
  // rows are in. Reset with the rest of the household world on sign-out.
  const [membersLoadedFor, setMembersLoadedFor] = useState(null);
  const membersLoadedForRef = useRef(null);
  membersLoadedForRef.current = membersLoadedFor;
  // The household whose meal_cooks reduce (`cooks`) has been read at least once.
  // A meal with no entry in `cooks` is "never cooked" ONLY once this says so —
  // before that it is "unknown", and the recipe view shows no tags (2026-10-18).
  const [cooksLoadedFor, setCooksLoadedFor] = useState(null);
  const [catalogLoadedFor, setCatalogLoadedFor] = useState(null);
  // The household whose asks have been read at least once: an Ask resume (A26) must tell "this
  // place has no such ask" from "the asks aren't in yet" (SPEC_ask_slice3).
  const [asksLoadedFor, setAsksLoadedFor] = useState(null);
  const [error, setError] = useState(null);
  // Which subsystem owns the message currently in `error`. See failWith/clearErrorFrom.
  const errorSourceRef = useRef(null);
  const { offline, reportTransientFailure, reportSuccess } = useConnectivity();
  const offlineRef = useRef(offline);
  offlineRef.current = offline;
  // The known gap (SPEC_offline_calm): an add, a quantity change, a removal or a price that couldn't reach
  // the server still rolls back for now. It says so once, plainly, in the offline sheet — never a toast.
  // Cleared when the app is back online (App.js).
  const [needsSignal, setNeedsSignal] = useState(null);
  const clearNeedsSignal = useCallback(() => setNeedsSignal(null), []);
  const quietTransient = useCallback((kind) => { reportTransientFailure(); setNeedsSignal(kind); }, [reportTransientFailure]);
  // §Polling discipline — every POLLED read runs its failure through this first.
  // An auth failure never retries and never toasts: 'missing' (the wrapper
  // refused on a null token) skips the tick — authHealth is already counting
  // toward session_lost; 'rejected' (401/403 with a token attached) ends the
  // session outright via reportAuthRejected, and the sign-out reset stops every
  // interval. Returns true when the caller must return silently. Reads only —
  // an RLS-denied WRITE is a 403 too, and that is a bug to toast, not a loss.
  // A 42501 (the membership refusal) is a removal signal, never a hold: checkPresence runs now (lib/authHealth).
  const stopOnAuthFailure = (error, status) => {
    if (isMembershipRefusal(error)) { requestPresenceCheck("refusal"); return true; }
    const cls = classifyAuthFailure(error, status);
    if (cls === 'rejected') { reportAuthRejected(status); return true; }
    if (cls === 'missing') return true;
    return false;
  };
  const supabaseRef = useRef(null);
  const householdRef = useRef(null);   // mirrors household for use inside callbacks
  const catalogRef = useRef({});       // mirrors catalogMap for use inside callbacks
  const hiddenIdsRef = useRef(new Set());
  const deletedIdsRef = useRef(new Set());
  const refreshCatalogRef = useRef(() => {});
  const refreshGoalRef = useRef(() => {});
  const goalWritesRef = useRef({ started: 0, open: 0 });   // this phone's own goal saves: a read that met one is dropped
  const refreshAsksRef = useRef(() => {});   // refreshAsks (Ask shelf sync A1), for the catalog tick
  // Part 3 (passive-viewer provenance sync). The 2s poll is the only thing
  // that knows the shared list moved, but mealProvenance lives in App.js —
  // this ref is that hook→App channel, the same shape refreshCatalogRef
  // already uses for the catalog poll. App assigns it; the poll calls it.
  const onListChangedRef = useRef(() => {});
  // SPEC_one_list first_item_added: App's hook into every manual add this person makes (Browse, the picker,
  // landscape, a meal's new rows) — the same moments item_added_to_list fires. App assigns it.
  const onItemAddedRef = useRef(() => {});
  // Fingerprint of the list the poll last saw. "" until the first load, so
  // the initial fetch never counts as a change — arriving on a surface
  // already triggers its own provenance refresh, and double-firing would
  // just be a duplicate query.
  const listFingerprintRef = useRef("");
  const hiddenCatalogItemsRef = useRef([]);
  const internalUserIdRef = useRef(null);
  const householdMembersRef = useRef([]);
  const clerkIdRef = useRef(null);
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  // Back from hidden or untouched, lib/pollPace renews the token before the first read. A failure is left to the read's own
  // wrapper, which reports it; a success also ends a streak of misses made while hidden.
  useEffect(() => setTokenRenewal(async () => {
    if (getTokenRef.current && (await getTokenRef.current({ template: "supabase" }))) reportToken(true);
  }), []);
  // The place whose Wrap up is being finished on the server right now (its cycle poll waits), or null.
  const wrappingUpRef = useRef(null);
  // Quantity display keys (row id or pre:<catalog id>) with a change in flight or queued, and
  // each key's newest send / settle stamp. The 2s poll keeps the local number for a key that is
  // busy or was stamped after the poll was requested (lib/checkWrites mergePolledById), so a
  // stale snapshot can't put an old quantity back (SPEC_qty_increment §6.3; fe03670's gap).
  const qtyBusyRef = useRef(new Set());
  const qtySeqRef = useRef(0);
  const qtyTouchRef = useRef({});
  const touchQty = (key) => { if (key) qtyTouchRef.current[key] = ++qtySeqRef.current; };
  // A row's status as the server last said it in an adjust answer, newer than the poll's listRows
  // until a poll requested after that answer arrives ({ status, seq }). The instant guess reads it
  // (SPEC_qty_followup_086 F2): once a fresh need has landed, the next tap is a bump, not another one.
  const qtyStatusRef = useRef(new Map());
  // REMOVALS VS. THE POLL (2026-12-01, the removed item that came back for ~20 s on a phone in a moving car).
  // A row taken off the list stays off until a list read SENT AFTER the removal settled says otherwise —
  // the same rule as checks and quantities: a pending local change is never overwritten by an older
  // snapshot. A poll in flight when the swipe happened (or sent while a slow delete was still travelling)
  // carries the row; it used to put it straight back until a later read caught up.
  // catalog_item_id → { hhId, busy, seq }; seq shares qtySeqRef (the reads capture it as qtySeqAtStart).
  const removeHoldRef = useRef(new Map());
  const holdRemoval = (hhId, cid, taken = []) => { const h = { hhId, busy: true, seq: ++qtySeqRef.current, taken }; removeHoldRef.current.set(cid, h); return h; };
  const settleRemoval = (h) => { h.busy = false; h.seq = ++qtySeqRef.current; };
  const releaseRemoval = (cid, h) => { if (removeHoldRef.current.get(cid) === h) removeHoldRef.current.delete(cid); };
  // Take a catalog item's rows off the rendered list at once (ref and state together); returns the rows taken.
  const dropRowsOf = (cid) => {
    const taken = listRowsRef.current.filter((r) => r.catalogItemId === cid);
    if (taken.length) {
      listRowsRef.current = listRowsRef.current.filter((r) => r.catalogItemId !== cid);
      setListRows((rows) => rows.filter((r) => r.catalogItemId !== cid));
      // With no row the reader falls back to pre:<catalog id>, and a number left there by an earlier burst is older than
      // this removal — it flashed in qty-burst (a − to 0 read 4 3 2 1 5 0, 2026-12-02). It goes with the rows.
      const pk = preKey(cid);
      setQuantities((prev) => { if (!(pk in prev)) return prev; const n = { ...prev }; delete n[pk]; return n; });
    }
    return taken;
  };
  // A removal the server refused (or one made offline, the known gap): its rows come back as they were.
  const restoreRows = (taken) => {
    if (!taken.length) return;
    const back = (rows) => [...rows, ...taken.filter((t) => !rows.some((r) => r.id === t.id))];
    listRowsRef.current = back(listRowsRef.current);
    setListRows(back);
  };
  // Same guard for optimistic check state: while a toggle write is in flight,
  // the 2s poll must not overwrite the optimistic value with the stale server
  // status (Bug 3: toggle bounces / takes ~3 taps to stick). Keyed by name,
  // matching `checked`.
  const pendingCheckRef = useRef(new Set());
  // Each check write stamps its row when it starts and when it settles; the poll compares against the
  // stamp it saw when it was requested (lib/checkWrites mergePolledChecked, 2026-11-14).
  const checkSeqRef = useRef(0);
  const checkTouchRef = useRef({});
  const touchCheck = (id) => { checkTouchRef.current[id] = ++checkSeqRef.current; };
  // Per-row check writes, one at a time, newest intent wins (lib/checkWrites; 2026-11-08 Undo on tap).
  const checkChainRef = useRef(null);
  if (!checkChainRef.current) checkChainRef.current = createRowWriteChain();
  // OFFLINE CHECK-OFF (SPEC_offline_checkoff 2026-11-08 + amendment 2026-11-23, slice 1; lib/checkQueue).
  // A check or uncheck that can't reach the server (navigator.onLine false, or the request never got an
  // answer) waits here instead of rolling back: { listItemId: { want, tapAt } }, persisted per person and
  // place. The row stays in pendingCheckRef the whole time, so no poll can put it back
  // (mergePolledById); it leaves only when its write settles. queuedChecks is what the Shop draws a small
  // "not shared yet" dot from (SPEC_offline_calm C1); it is published as each change settles, so the dots
  // clear one by one, silently (C4).
  const checkQueueRef = useRef({ clerkId: null, householdId: null, entries: {} });
  // Event rows checked in the host's combined view (E5) that couldn't reach the server: the same queue, kept under
  // the host, each entry carrying its own list (hh) and the host's trip at the tap (sess). Published with the home
  // entries, so the calm rules (the dot, the note, the change count) are the same rules.
  const eventQueueRef = useRef({ clerkId: null, householdId: null, entries: {} });
  // E23 / E25 (prompt c52f7c3): rows removed from the item details on the host's list that couldn't reach the server,
  // under the host, each with its own household_id (lib/checkQueue readRemoveQueue). An event row taken off waits in
  // eventRemovedRef (off every read until a read started after its removal landed); a home row in removeHoldRef.
  const removeQueueRef = useRef({ clerkId: null, householdId: null, entries: {} });
  const eventRemovedRef = useRef(new Map());   // event list_items id → { row, after: read seq once settled | null }
  const eventRevivedRef = useRef(new Map());   // an Undo's revived event row → { row, after }: on screen until a later read
  const [queuedChecks, setQueuedChecks] = useState({});
  const flushingChecksRef = useRef(false);
  // ASK LANDINGS THAT WAIT ON THIS PHONE (SPEC_ask_offline D1–D5, 089; lib/askQueue). An Ask send that can't
  // reach the server goes here and the run carries on as if it had landed (O1); the flush replays each one
  // with its run id and tap time, in tap order with the checks and the Wrap up (D4). askQueue is the
  // published copy the overlay (D3) is drawn from.
  const askQueueRef = useRef({ clerkId: null, householdId: null, list: [] });
  const [askQueue, setAskQueue] = useState([]);
  // Every list read takes a number when it starts; the highest one applied is appliedReadNo. A replayed
  // landing leaves the overlay only once a read that started after it has been applied (D3: no blink).
  const listReadSeqRef = useRef(0);
  const appliedReadRef = useRef(0);
  const [appliedReadNo, setAppliedReadNo] = useState(0);
  // THE QUEUED WRAP UP (SPEC_offline_calm C6; lib/checkQueue makeQueuedWrap): a Wrap up tapped offline, or
  // while checks still wait, finishes the trip on this phone at once and on the server when signal returns,
  // after the checks tapped before it. { householdId, clerkId, wrap: { tapAt, dropIds, hideIds } } | null.
  const wrapQueueRef = useRef(null);
  const [queuedWrap, setQueuedWrap] = useState(false);
  const currentWrap = (householdId) => (wrapQueueRef.current && wrapQueueRef.current.householdId === householdId ? wrapQueueRef.current.wrap : null);
  const setWrapQueue = (entry) => {
    const prev = wrapQueueRef.current;
    wrapQueueRef.current = entry;
    if (entry) writeWrap(entry.clerkId, entry.householdId, entry.wrap);
    else if (prev) writeWrap(prev.clerkId, prev.householdId, null);
    setQueuedWrap(!!entry);
  };
  // ONE WRAP-UP (SPEC_one_wrap_up). wrapOverHere: the Wrap up over a place, its own or a home's that still has this
  // event's list to close. wrappedAt: place id → the tap of the Wrap up made on this phone, for calm Home's "All set."
  // before the server has the trip (U12).
  const wrapOverHere = (householdId) => wrapOver(clerkIdLiveRef.current, householdId, currentWrap(householdId));
  const [wrappedAt, setWrappedAt] = useState({});
  const noteWrapped = (ids, tapAt) => setWrappedAt((prev) => { const n = { ...prev }; ids.forEach((id) => { if (tapAt) n[id] = tapAt; else delete n[id]; }); return n; });
  // What a trip came to (SPEC_trip_total; hooks/useTripTotals): kept on this phone, sent once its Wrap up has landed.
  const tripTotals = useTripTotals({ clerkId, placeId: household?.id || null, dbRef: supabaseRef, meRef: internalUserIdRef });
  const wrapAt = (householdId) => currentWrap(householdId) || readWrap(clerkIdLiveRef.current, householdId);
  const wrapPlaces = (householdId, wrap) => [...(wrap.eventsOnly ? [] : [householdId]), ...(wrap.eventIds || [])];
  const saveWrapOf = (householdId, wrap) => writeWrap(clerkIdLiveRef.current, householdId, wrap);
  const clearWrapOf = (householdId) => { if (wrapQueueRef.current?.householdId === householdId) setWrapQueue(null); else saveWrapOf(householdId, null); };
  // What a Wrap up waits for (U4, U11). Checks still being sent: list-item id → { hhId, want, tapAt, cid } (home) and
  // the event rows' own; the tap of each row's last check; and the history entries being written.
  const checksInFlightRef = useRef(new Map());
  const eventChecksInFlightRef = useRef(new Map());
  const lastCheckTapRef = useRef(new Map());   // list-item id → { hhId, tapAt }
  const checkedHereRef = useRef(new Set());    // the rows this phone has checked off since it opened (P13)
  const historyRef = useRef(new Set());        // { hhId, at, p }
  // The finished rows of the Wrap up that last landed: a list read sent before it landed may still carry them.
  const landedHideRef = useRef(null);          // { hhId, ids: Set, after: the last read sent by then }
  const finishedIn = (householdId, readNo) => { const h = landedHideRef.current; return h && h.hhId === householdId && readNo <= h.after ? h.ids : null; };
  const flushSoon = () => { setTimeout(() => flushQueuedChecksRef.current && flushQueuedChecksRef.current(), 0); };
  const mealsLatestRef = useRef([]);           // the last meals read: a held meal's items (lib/heldAdds)
  const publishQueuedChecks = () => setQueuedChecks({ ...checkQueueRef.current.entries, ...eventQueueRef.current.entries });
  const persistEventQueue = () => { const q = eventQueueRef.current; writeEventQueue(q.clerkId, q.householdId, q.entries); };
  const persistCheckQueue = () => { const q = checkQueueRef.current; writeQueue(q.clerkId, q.householdId, q.entries); };
  const publishAskQueue = () => setAskQueue([...askQueueRef.current.list]);
  // The adds held for a Wrap up (kind: "add" | "meal") sit in the same list, stored under their own key.
  const persistAskQueue = () => { const a = askQueueRef.current; writeAskQueue(a.clerkId, a.householdId, a.list.filter((e) => !e.kind)); writeHeldAdds(a.clerkId, a.householdId, a.list.filter((e) => e.kind)); };
  // The row's status as the server last said it (the poll's rows; after a cold restore, the cache's). A row
  // a queued Ask landing covers (or an overlay-only row) is pending once that landing replays, so that is
  // its synced state: a check of it, then its Undo, cancels out (D4).
  const syncedWantOf = (id) => {
    if (heldByLanding(id, listRowsRef.current, askQueueRef.current.list)) return false;
    const row = listRowsRef.current.find((r) => r.id === id);
    return syncedStatus(id, landedChecksRef.current, row ? row.status === "bought" : null);
  };
  // The cached list (slice 1 item 5): the last loaded list, rewritten when it moves; restored when the app
  // has been up CACHE_RESTORE_AFTER_MS without its list (a reload on weak signal: the shell loaded, the
  // API didn't). restoredFromCacheRef = the household shown from the cache until a real list arrives;
  // the first real answer after a restore is trusted even when empty (the suspect-empty guard would
  // otherwise hold the cached rows for ever).
  const listCacheSigRef = useRef("");
  const restoredFromCacheRef = useRef(null);
  // The household whose list is in listRowsRef (loaded, or restored from the cache). The flush waits for
  // it, so a confirmed check is never logged against a list that hasn't arrived yet.
  const listReadyForRef = useRef(null);
  const clerkIdLiveRef = useRef(clerkId);
  clerkIdLiveRef.current = clerkId;
  // In-flight guard for the 2s list poll. On a slow (3G) connection a single
  // loadListItems cycle (get_list_items RPC → contributors query → setStates) can
  // outlast the 2s interval; without this the setInterval keeps firing and the
  // cycles overlap and pile up (the "never settles / count climbs" symptom). If a
  // cycle is still running, the next tick is skipped and the poll effectively
  // backs off to the cycle duration.
  const loadingListRef = useRef(false);
  const [activeCycle, setActiveCycle] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const activeCycleRef = useRef(null);
  const activeSessionRef = useRef(null);
  // In-store capture (SPEC_shop_lens_instore_capture.md, migration 046).
  // partnerSession — another member's currently-open session, which feeds the
  //   store prompt's FIRST chip (D10: ask, don't guess; sessions are per person).
  // storeSuggestions — the household's distinct store_name_raw values, most
  //   recent first, for the remaining chips.
  // checkedByMap — listItemId → internal user id of the last `checked` event,
  //   read from list_item_events (D8: history lives in events; the never-written
  //   list_items.checked_by column is dead). Drives the tray's initials.
  // eventSeqRef — per-session client counter written as `sequence`. Tiebreaker
  //   only; created_at (server now()) is the ordering truth.
  // sessionStartingRef — in-flight startSession promise, so two quick taps on
  //   the first check of a trip cannot open two sessions during the GPS wait.
  const [partnerSession, setPartnerSession] = useState(null);
  // sessionsReadFor — the household whose open-session read has ANSWERED (ok or not), so calm Home's landing
  //   (SPEC_home_calm Amendment 3 A rule 2) can tell "no trip of mine" from "not read yet".
  const [sessionsReadFor, setSessionsReadFor] = useState(null);
  const [storeSuggestions, setStoreSuggestions] = useState([]);
  const [checkedByMap, setCheckedByMap] = useState({});
  // Plan board placements (047, amended by 050 — SPEC_meal_planning_v1_board_queue.md):
  // meal_id → { sortOrder, readyAt, cookedAt, skippedAt } for the active
  // household. THE BOARD IS A QUEUE OF OPEN PLACEMENTS: a meal is on it iff
  // cookedAt and skippedAt are both null, in sortOrder, position 0 up next.
  // Membership comes from here, never from the list; the list only supplies
  // each card's STATE (what is still to buy). Loaded and polled by App.js ONLY
  // while Plan is visible, the same scoping as the meals poll, so an idle
  // client queries nothing new. placementsRef mirrors the state for use inside
  // callbacks; reorderPendingRef holds the poll off while a reorder write is
  // in flight so a stale read cannot snap the optimistic order back (the
  // 5→4→5 flicker family, one surface over).
  const [placements, setPlacements] = useState({});
  const placementsRef = useRef({});
  // A placement shown before its write landed (a plan's ✓ / "This week", an add's "Everything's in") is held
  // against older reads (lib/pendingHolds — A1's rule). placementsLoadedForRef: the household whose placements
  // have been read once — only then can the next sort_order come from memory instead of a read.
  const placementHoldsRef = useRef(makeHolds());
  const placementsLoadedForRef = useRef(null);
  // Cook log (058, SPEC_replan_cook_history.md): meal_id → { lastCookedAt, count }
  // for the active household, reduced client-side from meal_cooks (SELECT only —
  // rows arrive through the cook_meal RPC, never from here). Loaded with the
  // household (Effect 2) and after every markCooked; loadPlacements re-reads it
  // when any cookedAt changed, because a partner's cook changes a placement and
  // the 2s Plan poll is therefore already the change signal — no new poll.
  // Read by madeBefore (D5) and App.js's Leftovers sheet (D4).
  const [cooks, setCooks] = useState({});
  // The cook THIS device just logged, by meal (Photos slice 2, S3): meal_id → the new
  // meal_cooks.id, or null when cook_meal closed nothing (a partner's tap) or the lookup did not
  // find exactly one row. Read by the board's afterglow (rating + a cook-attached photo), which
  // shows no controls without an id. Device-local, like the afterglow; reset on household switch.
  const [cookIdsByMeal, setCookIdsByMeal] = useState({});
  const reorderPendingRef = useRef(0);
  const eventSeqRef = useRef(0);
  const sessionStartingRef = useRef(null);
  const boughtFingerprintRef = useRef("");
  const checkedByRetryRef = useRef(0);
  // THE MEMBER LIST CATCHES UP (lib/memberCatchUp, Dan's walk 2026-12-06): per open place, when the last catch-up ran,
  // the contributor first names get_contributor_names gave (097), and the ids it had no name for.
  const catchUpRef = useRef({ for: null, lastAt: 0, names: new Map(), unnamed: new Set(), running: false });
  const catchUpFor = (householdId) => {
    if (catchUpRef.current.for !== householdId) catchUpRef.current = { for: householdId, lastAt: 0, names: new Map(), unnamed: new Set(), running: false };
    return catchUpRef.current;
  };
  const refreshMembersRef = useRef(null);
  const memberCountSeenRef = useRef({ for: null, count: null });
  const myHouseholdsRef = useRef(myHouseholds || []);
  // E5: events the combined read was refused for (detached, or this person left the host), left out of the read until
  // the households list next changes (checkPresence brings the change; a refusal here must never hold the polls).
  const hostedRefusedRef = useRef({ list: null, ids: new Set() });
  if (hostedRefusedRef.current.list !== (myHouseholds || null)) hostedRefusedRef.current = { list: myHouseholds || null, ids: new Set() };
  myHouseholdsRef.current = myHouseholds || [];
  const bootstrapHouseholdIdRef = useRef(null);
  const bootstrappedRef = useRef(false);
  const [bootstrapped, setBootstrapped] = useState(false);
  // Amendment 2026-09-27 (A2/A3): a transient first request is a HOLD, never
  // terminal. Each counter bumps to re-run its effect after the backoff (or at
  // once on `online` / visible); each ref counts consecutive transient failures
  // for the current identity (Effect 1) or household (Effect 2) so the delay
  // grows 1→2→4→8→16→30s and resets on success or on a change of subject.
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0);
  const bootstrapHoldRef = useRef({ key: null, failures: 0 });
  const [householdAttempt, setHouseholdAttempt] = useState(0);
  const householdHoldRef = useRef({ key: null, failures: 0 });
  const justJoinedViaInviteRef = useRef(false);
  const realtimeChannelRef = useRef(null);

  // Staple state is per-household row-presence in household_staples (migration
  // 016) — the single source of truth for BOTH global and custom items. Returns
  // the set of catalog_item_ids this household has stapled, so catalog reads can
  // stamp is_staple per item without trusting the dormant catalog_items column.
  async function fetchStapleSet(db, householdId) {
    const { data } = await db
      .from("household_staples")
      .select("catalog_item_id")
      .eq("household_id", householdId);
    assertNotTruncated(data, ROW_CAP, "household_staples");   // bounded by the catalog (ff32fda audit)
    return new Set((data || []).map((r) => r.catalog_item_id));
  }

  // The household's saved categories (migration 100), read with the catalog (boot and the 20 s poll). Best-effort: a
  // failed read (offline, or a database without 100) keeps what this phone already shows, and the list still has the
  // standard set and every category found on an item. A read that a write of ours overtook is dropped.
  function showSavedCategories() {
    setSavedCategories(catsRef.current.shown());
    setCategoryPrices(categoriesPricedRef.current ? catsRef.current.prices() : null);
  }
  async function fetchSavedCategories(db, householdId) {
    const startedAt = catsRef.current.readStarted();
    const { rows, priced, error } = await readCategories(db, householdId, categoriesPricedRef.current !== false);
    if (error || householdRef.current?.id !== householdId) return;
    categoriesPricedRef.current = priced;
    if (catsRef.current.applyRead(rows, startedAt)) showSavedCategories();
    else setCategoryPrices(priced ? catsRef.current.prices() : null);   // the same object: nothing is drawn again
  }

  // Tray attribution — who last checked each bought row, read back from the
  // event log, never from list_items.checked_by (D8). Best-effort by design:
  // against a database where 046 is not applied the select errors, is logged,
  // and the tray simply shows no initials. Latest event per row wins; only a
  // `checked` counts (an `unchecked` that follows it clears the attribution).
  // A partner's event lands a beat AFTER their status update (their client
  // writes the event once the primary write commits), so the poll can see the
  // row bought before its event exists — bounded retries cover that gap
  // without turning this into a query on every 2s tick.
  async function refreshCheckedBy(db, householdId, boughtIds) {
    if (boughtIds.length === 0) { setCheckedByMap({}); return; }
    const { data, error: evErr } = await db
      .from("list_item_events")
      .select("list_item_id, user_id, event_type, created_at, sequence")
      .eq("household_id", householdId)
      .in("list_item_id", boughtIds)
      .in("event_type", ["checked", "unchecked"])
      .order("created_at", { ascending: false })
      .order("sequence", { ascending: false })
      .limit(500);
    if (evErr) { console.warn("refreshCheckedBy:", evErr.message); return; }
    assertNotTruncated(data, 500, "list_item_events.checked_by");   // its own limit: the newest 500 (ff32fda audit)
    const map = {};
    const seen = new Set();
    (data || []).forEach(e => {
      if (seen.has(e.list_item_id)) return;
      seen.add(e.list_item_id);
      if (e.event_type === "checked") map[e.list_item_id] = e.user_id;
    });
    setCheckedByMap(map);
    // Retry a few ticks while a bought row has no event yet; then let it rest
    // until the bought set changes again.
    const missing = boughtIds.some(id => !map[id]);
    checkedByRetryRef.current = missing ? Math.max(0, checkedByRetryRef.current - 1) : 0;
  }

  // Trigger 1's catch-up: the members again (a joiner is "N aboard" and named), then, for anyone still unknown, their
  // first names from get_contributor_names (a contributor who left). Once per CATCH_UP_GAP_MS per place; before 097 the
  // name lookup fails and the refresh alone stands. The next poll draws the names.
  async function catchUpMembers(householdId, unknownIds) {
    const cu = catchUpFor(householdId);
    if (cu.running || !catchUpDue(cu.lastAt)) return;
    cu.running = true;
    cu.lastAt = Date.now();
    try {
      if (refreshMembersRef.current) await refreshMembersRef.current();
      if (householdRef.current?.id !== householdId || catchUpRef.current !== cu) return;
      const still = unknownIds.filter((id) => !(householdMembersRef.current || []).some((m) => m.user_id === id));
      if (!still.length) return;
      const db = supabaseRef.current;
      if (!db) return;
      const { data, error } = await db.rpc("get_contributor_names", { p_household_id: householdId });
      if (error || !Array.isArray(data) || catchUpRef.current !== cu) return;
      data.forEach((r) => { if (r && r.user_id && r.first_name) cu.names.set(r.user_id, r.first_name); });
      still.forEach((id) => { if (!cu.names.has(id)) cu.unnamed.add(id); });
    } catch (e) {
      console.warn("member catch-up (non-fatal):", e?.message || e);
    } finally {
      cu.running = false;
    }
  }

  async function loadListItems(db, householdId) {
    // Not paused while a Wrap up is being finished: its rows are held off screen (hideForWrap), and what's added
    // meanwhile has to show (SPEC_one_wrap_up U6).
    if (loadingListRef.current) return;   // skip this tick — a cycle is still in flight
    loadingListRef.current = true;
    try {
      await loadListItemsInner(db, householdId);
    } finally {
      loadingListRef.current = false;
    }
  }

  // The queue for this person at this place: anything stored for another person or place is discarded
  // (never sent), the queued intents are laid over `checked`, and their rows held from the poll until
  // their writes settle. Called after loadForHousehold's reset and before its first poll, and by the
  // cold restore. Re-reading storage on a retry of the same place is idempotent.
  function loadCheckQueue(clerk, householdId) {
    if (!clerk || !householdId) return;
    discardForeign(clerk, householdId);
    const entries = readQueue(clerk, householdId);
    checkQueueRef.current = { clerkId: clerk, householdId, entries };
    const wrap = readWrap(clerk, householdId);
    wrapQueueRef.current = wrap ? { clerkId: clerk, householdId, wrap } : null;
    setQueuedWrap(!!wrap);
    if (wrap) noteWrapped(wrapPlaces(householdId, wrap), wrap.tapAt);
    askQueueRef.current = { clerkId: clerk, householdId, list: [...(ASK_ENABLED ? readAskQueue(clerk, householdId) : []), ...readHeldAdds(clerk, householdId)] };
    publishAskQueue();
    const evEntries = EVENTS_ENABLED ? readEventQueue(clerk, householdId) : {};
    eventQueueRef.current = { clerkId: clerk, householdId, entries: evEntries };
    eventCheckPendingRef.current = new Map(Object.entries(evEntries).map(([id, e]) => [id, e.want ? "bought" : "pending"]));
    // Queued removals stay off screen: a home row under a busy hold, an event row in eventRemovedRef.
    const rmEntries = EVENTS_ENABLED ? readRemoveQueue(clerk, householdId) : {};
    removeQueueRef.current = { clerkId: clerk, householdId, entries: rmEntries };
    eventRemovedRef.current = new Map();
    Object.entries(rmEntries).forEach(([id, e]) => {
      if (e.hh === householdId) holdRemoval(householdId, e.cid);
      else eventRemovedRef.current.set(id, { row: null, after: null });
    });
    const ids = Object.keys(entries);
    if (ids.length > 0) {
      ids.forEach((id) => { pendingCheckRef.current.add(id); touchCheck(id); });
      setChecked((prev) => { const next = { ...prev }; ids.forEach((id) => { next[id] = entries[id].want; }); return next; });
    }
    publishQueuedChecks();
  }

  // Slice 1 item 5: show the household's last-loaded list when the app has been up a while without it.
  // Seeds exactly what the Shop renders from (listRows, quantities, checked, contributors) plus the
  // household's id / name, then the queue on top. Never touches bootstrap, the households list or the
  // catalog: those load for real once the API answers, and the first real list replaces this one.
  function restoreListFromCache(clerk, householdId) {
    const cached = readListCache(clerk, householdId);
    if (!cached) return false;
    const cache = { ...cached, rows: hideForWrap(cached.rows, readWrap(clerk, householdId)) };
    listRowsRef.current = cache.rows;
    listReadyForRef.current = householdId;
    setListRows(cache.rows);
    const qty = {};
    const chk = {};
    cache.rows.forEach((r) => { qty[r.id] = r.quantity; chk[r.id] = r.status === "bought"; });
    setQuantities(qty);
    setChecked(chk);
    setContributorsMap(cache.contributors || {});
    listCacheSigRef.current = listCacheSignature(householdId, cache.rows, cache.contributors);
    if (!householdRef.current || householdRef.current.id !== householdId) {
      householdRef.current = { ...cache.household, photoUrl: null };
      setHousehold(householdRef.current);
    }
    restoredFromCacheRef.current = householdId;
    loadCheckQueue(clerk, householdId);
    setHouseholdReady(true);
    setLoading(false);
    return true;
  }

  async function loadListItemsInner(db, householdId) {
    // Where the check writes stood when this snapshot was requested: a row written after this keeps its
    // local value when the answer lands (mergePolledChecked).
    const checkSeqAtStart = checkSeqRef.current;
    const qtySeqAtStart = qtySeqRef.current;
    const readNo = ++listReadSeqRef.current;   // D3: a landing retires from the overlay on a read started after it
    // As it stood when this read was sent: an answer that left before a queued Wrap up landed still hides
    // the trip it finished (the server's archive may not be in it).
    const wrapAtStart = wrapOverHere(householdId);
    // E5: one poll, not two. When the home hosts live household events, the plural RPC reads the home and those
    // events together; the home's rows go on exactly as today's single-id answer, the events' rows to eventRows.
    const refused = hostedRefusedRef.current.ids;
    const hostedIds = EVENTS_ENABLED ? hostedLiveEvents(myHouseholdsRef.current, householdId).map((e) => e.id).filter((id) => !refused.has(id)).slice(0, 9) : [];
    let polled, listErr, listStatus, polledEvents = null;
    let plural = hostedIds.length > 0 ? await db.rpc("get_list_items_for_households", { p_household_ids: [householdId, ...hostedIds] }) : null;
    // A refusal names an event this person can no longer reach (the households list is behind): read the home alone
    // this tick, as today, and leave those events out until the list changes. A real auth failure fails the single read
    // below too, and holds there as it always has.
    if (plural && plural.error && (plural.error.code === "42501" || plural.status === 403)) {
      hostedIds.forEach((id) => refused.add(id));
      plural = null;
    }
    if (plural) {
      const res = plural;
      listErr = res.error; listStatus = res.status;
      if (res.data) {
        polled = res.data.filter((r) => r.household_id === householdId).map(({ household_id, ...rest }) => rest);
        polledEvents = res.data.filter((r) => r.household_id !== householdId);
      } else polled = res.data;
    } else {
      const res = await db.rpc("get_list_items_for_household", { p_household_id: householdId });
      polled = res.data; listErr = res.error; listStatus = res.status;
    }
    if (plural && plural.data) assertNotTruncated(plural.data, ROW_CAP, "get_list_items_for_households");   // bounded by the catalog
    else if (!listErr) assertNotTruncated(polled, ROW_CAP, "get_list_items_for_household");

    if (listErr) {
      if (stopOnAuthFailure(listErr, listStatus)) return;
      if (classifyFetchError(listErr) === 'transient') { reportTransientFailure(); } else { failWith("list", `Could not load list: ${listErr.message}`); }
      return;
    }

    // Suspect-empty guard: a dropped connection can resolve this RPC with no
    // error but zero rows. If we currently hold state, treat it as a transient
    // empty response and bail before any setters run — don't clobber quantities,
    // checks, rows, or contributors to empty. A real clear-list calls the
    // setters directly, not through this poll.
    // A list shown from the cache (restoredFromCacheRef) is not "held state": the first real answer for
    // that household is the truth, even an empty one (the list may have been cleared meanwhile).
    if ((!polled || polled.length === 0) && restoredFromCacheRef.current !== householdId) {
      let hadItems = false;
      setQuantities((prev) => { hadItems = Object.keys(prev).length > 0; return prev; });
      if (hadItems) { reportTransientFailure(); return; }
    }
    // A Wrap up waiting to replay (C6): the trip it finished stays off screen until it lands, so the list
    // looks wrapped up on this phone. A partner's new row still shows (it is carried, never archived).
    let items = hideForWrap(polled || [], wrapOverHere(householdId) || wrapAtStart);
    // A removal still pending, or settled after this read was sent, keeps its rows off (removeHoldRef). A read
    // sent after it settled is the server's word from then on: the hold retires.
    items = applyRemovalHolds(items, removeHoldRef.current, householdId, qtySeqAtStart);

    // The read succeeded (an empty list here is a real empty list, not a dropped
    // connection — the guard above already returned in that case), so retire any
    // stale "Could not load list" left behind by an earlier failed tick.
    clearErrorFrom("list");
    // The household's core answered (C5 clears the offline light on it; C9's tab beacon waits on it).
    reportSuccess();

    // Names/categories/staple flags now arrive inline from the list RPC join.
    const catalogNameMap = {};
    items.forEach(it => { catalogNameMap[it.catalog_item_id] = it.name; });

    // Merge full catalog entries (with category + is_staple) so items added by
    // other users render in their correct category section.
    items.forEach(it => {
      if (hiddenIdsRef.current.has(it.catalog_item_id) || deletedIdsRef.current.has(it.catalog_item_id)) return; // never re-add a hidden or just-deleted item
      catalogRef.current[it.name] = {
        ...catalogRef.current[it.name],
        id: it.catalog_item_id, name: it.name,
        category: it.category, is_staple: it.is_staple,
      };
    });
    setCatalogMap(prev => {
      let changed = false;
      const next = { ...prev };
      items.forEach(it => {
        const existing = next[it.name];
        if (hiddenIdsRef.current.has(it.catalog_item_id) || deletedIdsRef.current.has(it.catalog_item_id)) return; // never re-add a hidden or just-deleted item
        if (!existing || existing.category !== it.category || existing.is_staple !== it.is_staple) {
          next[it.name] = {
            ...existing,
            id: it.catalog_item_id, name: it.name,
            category: it.category, is_staple: it.is_staple,
          };
          changed = true;
        }
      });
      return changed ? next : prev;
    });

    // Cheap change signal for the provenance refresh: live row ids paired
    // with their quantities. Every way a meal link can appear or disappear —
    // an add, a removal, a quantity move — changes this string, while a quiet
    // tick leaves it byte-identical. That's what keeps an IDLE client from
    // re-querying provenance every 2 seconds, which is the whole reason the
    // original code carried a "no poll" note.
    const fingerprint = items.map(i => `${i.id}:${i.quantity}`).join(",");
    const listChanged = listFingerprintRef.current !== "" && listFingerprintRef.current !== fingerprint;
    listFingerprintRef.current = fingerprint;

    const listItemIds = items.map(i => i.id);

    // The events' rows go in the same request (who added each one now: othersChanges eventAdder), never one of their own on
    // every poll: with nothing on the home's list there's none to join, so it is sent only when the events' rows changed.
    const eventIds = (polledEvents || []).filter((r) => (r.quantity || 0) > 0).map((r) => r.id);
    const eventPrint = eventRowsPrint(householdId, polledEvents);
    let contributorRows = [];
    if (listItemIds.length > 0 || (eventIds.length > 0 && eventLedgerRef.current?.print !== eventPrint)) {
      const { data: contribs } = await db
        .from("list_item_contributors")
        .select("list_item_id, user_id, quantity_added, added_at")
        .in("list_item_id", [...listItemIds, ...eventIds]);
      const onEvent = new Set(eventIds);
      contributorRows = (contribs || []).filter((c) => !onEvent.has(c.list_item_id));
      if (contribs) eventLedgerRef.current = { print: eventPrint, ids: onEvent, rows: contribs.filter((c) => onEvent.has(c.list_item_id)) };
    }

    // Trigger 1: a contributor nobody here knows (someone joined since the switch, or left) → catch up, throttled.
    const cu = catchUpFor(householdId);
    const unknownIds = unknownContributors(contributorRows, householdMembersRef.current, cu.names, cu.unnamed);
    if (unknownIds.length) catchUpMembers(householdId, unknownIds);

    const newQty = {};
    const newChecked = {};
    const newPrices = {};
    const newAddedBy = {};
    const newContributors = {};
    let newListRows = [];

    items.forEach((item) => {
      const name = catalogNameMap[item.catalog_item_id];
      if (!name) return;
      newListRows.push({
        id: item.id,
        catalogItemId: item.catalog_item_id,
        name,
        category: item.category,
        isStaple: item.is_staple,
        quantity: item.quantity,
        status: item.status,
        pricePerUnit: item.price_per_unit != null ? parseFloat(item.price_per_unit) : null,
        // Whoever added it NOW: the newest contribution, not added_by (frozen at the row's first creation — a revived
        // row still named its first adder; lib/othersChanges currentAdder).
        addedBy: currentAdder(contributorRows.filter((c) => c.list_item_id === item.id), item.added_by),
        // When it was last added (the newest contribution's added_at, from the read above; no new query): calm Home's
        // list headline names items newest first (SPEC_home_calm Amendment 1 A). Null when no contribution is read.
        addedAt: contributorRows.reduce((t, c) => (c.list_item_id === item.id && c.added_at && (!t || c.added_at > t) ? c.added_at : t), null),
        // 077: who picked this need through an Ask (free text, never a user). Null before 077
        // is applied — the RPC simply doesn't return the field.
        pickedByLabels: Array.isArray(item.picked_by_labels) ? item.picked_by_labels : null,
      });
      newQty[item.id] = item.quantity;
      newChecked[item.id] = item.status === "bought";
      if (item.price_per_unit != null) newPrices[name] = parseFloat(item.price_per_unit);
      if (item.added_by != null) newAddedBy[name] = item.added_by;

      const itemContribs = contributorRows
        .filter(c => c.list_item_id === item.id)
        .sort((a, b) => new Date(a.added_at) - new Date(b.added_at))
        .map(c => {
          const profile = householdMembersRef.current?.find(m => m.user_id === c.user_id);
          return {
            userId: c.user_id,
            fullName: contributorName(c.user_id, profile, cu.names),
            clerkId: profile?.users?.clerk_id || null,
            quantityAdded: c.quantity_added,
          };
        });

      if (itemContribs.length > 0) newContributors[name] = itemContribs;
    });

    const mergedPrices = {};
    Object.values(catalogRef.current).forEach(item => {
      if (item.price_hint != null) mergedPrices[item.name] = parseFloat(item.price_hint);
    });
    Object.assign(mergedPrices, newPrices);
    // Again, now: a removal made while this read awaited the contributors (after the filter above) is held too — it
    // otherwise came back for one read (sync-order on dev 2fa3089: gone at 28 ms, back 50 ms later).
    newListRows = applyRemovalHolds(newListRows, removeHoldRef.current, householdId, qtySeqAtStart, (r) => r.catalogItemId);
    // And a Wrap up tapped during that wait: its finished rows came back for one read (SPEC_one_wrap_up).
    const landedIds = finishedIn(householdId, readNo);
    newListRows = hideForWrap(newListRows, wrapOverHere(householdId) || wrapAtStart).filter((r) => !landedIds?.has(r.id));
    listRowsRef.current = newListRows;
    listReadyForRef.current = householdId;
    retireLanded(landedChecksRef.current, readNo);
    if (EVENTS_ENABLED && householdRef.current?.id === householdId) {
      const pending = eventCheckPendingRef.current;
      // A queued Wrap up from All keeps the event rows it finished off screen until it lands (as hideForWrap does).
      const evHide = new Set([...(currentWrap(householdId)?.eventHideIds || []), ...(landedIds || [])]);
      eventServerStatusRef.current = new Map((polledEvents || []).map((r) => [r.id, r.status]));
      const evRows = (polledEvents || []).filter((r) => (r.quantity || 0) > 0 && !evHide.has(r.id) && !eventRemovedRef.current.has(r.id)).map((r) => ({
        id: r.id, householdId: r.household_id, catalogItemId: r.catalog_item_id, name: r.name, category: r.category,
        isStaple: r.is_staple, quantity: r.quantity, pricePerUnit: r.price_per_unit != null ? parseFloat(r.price_per_unit) : null,
        status: eventStatus(r, pending, landedChecksRef.current), addedBy: eventAdder(eventLedgerRef.current, r),
      })).map((r) => (eventQtyPendingRef.current.has(r.id) ? { ...r, quantity: eventQtyPendingRef.current.get(r.id).q } : r));
      eventQtyPendingRef.current.forEach((v, id) => { if (v.after != null && readNo > v.after) eventQtyPendingRef.current.delete(id); });
      eventRemovedRef.current.forEach((v, id) => { if (v.after != null && readNo > v.after) eventRemovedRef.current.delete(id); });
      eventRevivedRef.current.forEach((v, id) => {
        if (v.after != null && readNo > v.after) { eventRevivedRef.current.delete(id); return; }
        if (!evRows.some((r) => r.id === id)) evRows.push(v.row);
      });
      if (evRows.length || eventRowsRef.current.length) { eventRowsRef.current = evRows; setEventRows(evRows); }
      setEventRowsReadFor(polledEvents ? hostedIds.join(",") : "");
    }
    // In the same batch as setListRows below, so a landing leaves the overlay on the render its row arrives.
    if (readNo > appliedReadRef.current) { appliedReadRef.current = readNo; setAppliedReadNo(readNo); }
    // A poll requested after an adjust answer carries at least what it said: the answer's status retires.
    qtyStatusRef.current.forEach((v, id) => { if (v.seq <= qtySeqAtStart) qtyStatusRef.current.delete(id); });
    setListRows(newListRows);
    // The household's list has ARRIVED — and only here, in the same synchronous
    // block as setListRows so the two batch into one render. Setting the flag
    // earlier in this function (before the awaited contributors fetch) rendered
    // ready = true with listRows still [] and spent the once-only landing effect
    // on Browse (dev, 2026-09-12). Guarded on the household so a late tick from
    // a previous household (during a switch) can't declare the new one ready.
    const readyFor = householdRef.current?.id;
    console.debug("[householdReady] set attempt", { householdId, current: readyFor, rows: newListRows.length, willSet: readyFor === householdId });
    if (readyFor === householdId) setHouseholdReady(true);
    // Bought-set fingerprint for the tray attribution (status is NOT in the
    // provenance fingerprint above — a check changes no quantity).
    const boughtIds = items.filter(i => i.status === "bought").map(i => i.id).sort();
    const boughtFingerprint = boughtIds.join(",");
    if (boughtFingerprint !== boughtFingerprintRef.current) {
      boughtFingerprintRef.current = boughtFingerprint;
      checkedByRetryRef.current = 5;
      refreshCheckedBy(db, householdId, boughtIds);
    } else if (checkedByRetryRef.current > 0) {
      refreshCheckedBy(db, householdId, boughtIds);
    }
    // Preserve optimistic values for items with an in-flight write; commit the
    // rest from the server. Prevents the poll from clobbering a not-yet-
    // committed local edit.
    // A row this read shows for an item with a quantity burst still going (qty-burst's 4 → 0 → 1 → 5 under
    // load, 2026-12-01): its id joins the burst now, and it shows the burst's number, never the snapshot's
    // (or a 0 left on that id by an earlier removal). The burst's answer adopts the server's number at the end.
    const burstSeeds = [];
    newListRows.forEach((row) => {
      const ctx = qtyCtxRef.current.get(`${householdId}:${row.catalogItemId}`);
      if (!ctx || ctx.keys.has(row.id)) return;
      ctx.keys.add(row.id);
      qtyBusyRef.current.add(row.id);
      burstSeeds.push([row.id, ctx.optKey]);
    });
    setQuantities((prev) => {
      const m = mergePolledById(prev, newQty, qtyBusyRef.current, qtyTouchRef.current, qtySeqAtStart);
      if (!burstSeeds.length) return m;
      const n = { ...m };
      burstSeeds.forEach(([rowId, optKey]) => { if (optKey && optKey !== rowId && optKey in prev) n[rowId] = prev[optKey]; });
      return n;
    });
    setChecked((prev) => mergePolledById(prev, newChecked, pendingCheckRef.current, checkTouchRef.current, checkSeqAtStart));
    setPrices(mergedPrices);
    setAddedByMap(newAddedBy);
    setContributorsMap(newContributors);
    // A real list arrived: the cache's stand-in (if any) is retired, and the cache follows this list
    // whenever it moves (ids, quantities, statuses, contributors), keyed to this person and place.
    if (restoredFromCacheRef.current === householdId) restoredFromCacheRef.current = null;
    if (householdRef.current?.id === householdId && clerkIdLiveRef.current) {
      const sig = listCacheSignature(householdId, newListRows, newContributors);
      if (sig !== listCacheSigRef.current) {
        listCacheSigRef.current = sig;
        writeListCache(clerkIdLiveRef.current, householdId, { household: householdRef.current, rows: newListRows, contributors: newContributors });
      }
    }

    // Only now, and only if something actually moved. Fired after the setters
    // so provenance is read against the list the user is about to see.
    if (listChanged) onListChangedRef.current();
  }

  async function loadActiveCycle(db, householdId) {
    const { data, error: cycleErr } = await db
      .from("provision_cycles")
      .select("id, cycle_type, label, started_at, seeded_from")
      .eq("household_id", householdId)
      .is("closed_at", null)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (cycleErr) { console.error("loadActiveCycle error:", cycleErr.message); return null; }
    setActiveCycle(data || null);
    activeCycleRef.current = data || null;
    return data || null;
  }

  // Poll-tick refresh of the open cycle (2026-09-12). Two devices on one
  // household: the first action on device A opens the cycle; device B still
  // holds cycle_id = null until something re-reads it, and every event B
  // writes meanwhile is unattributed. Reads one indexed row per tick and only
  // touches state when the id actually changed. Skipped while wrap-up is
  // transitioning the cycle itself.
  const cyclePollBusyRef = useRef(false);
  async function pollActiveCycle(db, householdId) {
    if (wrappingUpRef.current === householdId || cyclePollBusyRef.current) return;
    cyclePollBusyRef.current = true;
    try {
      const { data, error: cycleErr, status: cycleStatus } = await db
        .from("provision_cycles")
        .select("id, cycle_type, label, started_at, seeded_from")
        .eq("household_id", householdId)
        .is("closed_at", null)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cycleErr) { stopOnAuthFailure(cycleErr, cycleStatus); return; }
      const next = data || null;
      if ((next?.id || null) !== (activeCycleRef.current?.id || null)) {
        activeCycleRef.current = next;
        setActiveCycle(next);
        // Someone else's Wrap up closed the list my trip was on: my trip is over too (lib/tripSession sortOpenTrips).
        if (activeSessionRef.current && activeSessionRef.current.cycle_id !== next?.id) await loadSessions(db, householdId, { withStores: false });
      }
    } finally {
      cyclePollBusyRef.current = false;
    }
  }

  // The ONE open-cycle path. `uq_open_cycle_per_household` is correct: when two
  // devices race, exactly one insert wins. The loser gets 23505 — that is not
  // an error to show, it is the answer: select the household's open cycle,
  // adopt its id, and carry on with the action. Any other failure returns null
  // and the caller decides whether it is worth a toast.
  const ensureOpenCycle = useCallback(async (type = "planned") => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return null;
    if (activeCycleRef.current) return activeCycleRef.current;
    const { data: newCycle, error: cycleErr } = await db
      .from("provision_cycles")
      .insert({
        household_id: hh.id,
        cycle_type: type,
        created_by: internalUserIdRef.current,
      })
      .select()
      .single();
    if (!cycleErr && newCycle) {
      activeCycleRef.current = newCycle;
      setActiveCycle(newCycle);
      return newCycle;
    }
    if (cycleErr?.code === "23505") {
      const adopted = await loadActiveCycle(db, hh.id);
      if (adopted) return adopted;
    }
    console.warn("ensureOpenCycle:", cycleErr?.message || "no cycle returned");
    return null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Effect 1 — session setup (keyed on user identity).
  // Creates the Supabase client once and runs bootstrap_new_user.
  // Does NOT fetch any household-scoped data — that belongs to Effect 2.
  useEffect(() => {
    // D4 / D1 (SPEC_auth_state_ui_gating.md): no session → no data. The anon
    // storefront preview that used to live here (seed catalog + category averages
    // over apikey-only REST, for a signed-out Browse) was retired 2026-09-24 with
    // Browse's signed-out rendering. After this the app makes ZERO anon queries
    // through THIS client; Home carries the signed-out surface. The one exception
    // (Phase A, 2026-10-29) is src/lib/supabaseAnon.js — a separate apikey-only client
    // used by the signed-out gift card alone, for exactly two calls the server grants
    // to anon on purpose (preview_meal_gift_public, a gift-photos signed URL). A test
    // greps src/ so nothing else can import it.
    if (!getTokenRef.current || !userId || !clerkId) {
      setLoading(false);
      return;
    }

    // A2: the hold counter belongs to THIS identity+session. A different person
    // (or the same person's next session) starts at zero.
    const holdKey = `${userId}|${clerkId}|${sessionId || ""}`;
    if (bootstrapHoldRef.current.key !== holdKey) bootstrapHoldRef.current = { key: holdKey, failures: 0 };
    let cancelled = false;
    let cancelHold = null;

    async function setupSession() {
      // The overlay ("Loading your provisions…") shows for the first attempt
      // only. A retry runs quietly behind the pill — flashing a full-screen
      // overlay every backoff step would be its own failure.
      if (bootstrapHoldRef.current.failures === 0) { setLoading(true); setError(null); }

      try {
        // Create Supabase client once — guard prevents stacking GoTrueClient instances on switch
        if (!supabaseRef.current) {
          supabaseRef.current = createSupabaseClient(getTokenRef.current, "op-provisions");
        }
        const db = supabaseRef.current;

        // Check for pending invite before bootstrapping. The code is read from the key
        // src/lib/preRum.js held at app entry — never from the URL, which preRum has
        // already cleaned before Splunk started (S29 / S33; Amendment 2026-10-26 R3).
        // The hold is localStorage (SPEC_durable_invite_hold A1): it survives Clerk's
        // sign-up in ANY tab of this browser, not only the one the link opened. A hold
        // older than its species' max age reads as nothing and is cleared (A2).
        const store = heldStore();
        const pendingInviteCode = readHeld(INVITE_KEY, INVITE_MAX_AGE_MS, store);

        // Same bridge for the referral code (spec D7). It attributes but never enrolls,
        // so it takes no part in any branch below — it is handed to the server, written
        // once at signup, and forgotten.
        const pendingRefCode = readHeld(REF_KEY, REF_MAX_AGE_MS, store);

        // Use bootstrap_new_user RPC (SECURITY DEFINER — bypasses RLS).
        // Pass invite code so joining happens in one atomic transaction.
        // Identity is NOT passed: the function derives the Clerk id from
        // auth.jwt()->>'sub' server-side (migration 036, Authorization Part 2).
        // Sending p_clerk_id here would not just be redundant, it would fail —
        // no overload accepts it after 037.
        //
        // p_ref_code is passed ONLY when a code is actually present (migration 042).
        // That conditional is load-bearing, not tidiness: PostgREST resolves the overload
        // from the argument names supplied, so omitting the key keeps every ordinary
        // sign-in on the exact 3-named-arg call that works against an un-migrated
        // database. Without it, deploying this bundle before 042 lands would PGRST202
        // every session setup — a full auth-path outage. With it, only a ?ref= arrival
        // depends on the migration, which is the documented regression guard.
        const bootstrapArgs = {
          p_email: email,
          p_invite_code: pendingInviteCode || null,
          p_full_name: fullName || null,
        };
        if (pendingRefCode) bootstrapArgs.p_ref_code = pendingRefCode;

        const { data: bootstrapData, error: bootstrapErr, status: bootstrapStatus } = await db
          .rpc("bootstrap_new_user", bootstrapArgs);

        if (bootstrapErr) {
          // A2 (Amendment 2026-09-27): bootstrap is never terminal on a
          // transient failure. Until tonight this threw on ANY error and the
          // effect never re-ran (its deps are identity and session), so one
          // "TypeError: Load failed" on a cold iPhone radio left the person
          // signed in with no household until a cold start — no catalog, no
          // list, an empty Members zone, "Provisions". Now:
          //   transient (the request never got an answer) or 'missing' (the
          //   wrapper refused on a null token — Clerk must be asked again) →
          //   report to the pill, no toast, retry with backoff (1/2/4/8/16s,
          //   then 30s) and at once on `online` / visible.
          //   anything the server actually said ('real', or 401/403 with a
          //   token) → today's toast, as before.
          const authCls = classifyAuthFailure(bootstrapErr, bootstrapStatus);
          const holdable = authCls === 'missing' || (authCls === null && classifyFetchError(bootstrapErr) === 'transient');
          if (holdable) {
            if (cancelled) return;
            bootstrapHoldRef.current.failures += 1;
            console.warn(`bootstrap hold (${bootstrapHoldRef.current.failures}):`, bootstrapErr.message);
            reportTransientFailure();
            setLoading(false);
            cancelHold = scheduleHoldRetry(bootstrapHoldRef.current.failures, () => setBootstrapAttempt((a) => a + 1));
            return;
          }
          throw new Error(`Bootstrap failed: ${bootstrapErr.message}`);
        }
        bootstrapHoldRef.current.failures = 0;

        // Code has been attempted — clear the persisted copy so it can't re-trigger
        // on a future visit, regardless of whether the join actually succeeded.
        // Consumed on the first attempt (A3): cleared once the RPC has answered, joined
        // or not. The same-load intents below (invite_failed, just_joined_*,
        // just_signed_up) stay in sessionStorage on purpose: they are this tab's.
        clearHeld(INVITE_KEY, store);
        clearHeld(REF_KEY, store);
        // The failed-invite flag (set below) is bounded to THIS bootstrap: cleared here
        // first, so a stale one can never reach a later sign-up in the same tab.
        sessionStorage.removeItem("invite_failed");

        internalUserIdRef.current = bootstrapData.user_id;
        clerkIdRef.current = clerkId;

        // Flag for the join banner. (The URL carries no code to clear — preRum removed
        // it before Splunk started; the held key is cleared above.)
        let inviteJoined = bootstrapData.joined_via_invite === true;
        if (bootstrapData.joined_via_invite) {
          sessionStorage.setItem("just_joined_household", bootstrapData.household_name || "the place");
          sessionStorage.setItem("just_joined_household_id", bootstrapData.household_id);
        } else if (pendingInviteCode) {
          // A code was supplied but bootstrap did not join via it. bootstrap resolves
          // every VALID invite (new and existing users alike), so a false here means the
          // invite did not resolve — surface WHY rather than loading silently. This
          // regressed when the pre-flight lookup was removed: the pre-030 client showed
          // "Invite not found or already used." on this path; without this it is silent.
          // join_household is the single source of the three distinct messages
          // ("Invite not found." / "…already used." / "…expired."). The held key is
          // already cleared above, so a reload cannot re-fire the attempt.
          // NOTE: this is a LIVE join_household(text) call — it REQUIRES migration 030 on
          // the target database (dev has it; prod must get 030 before/with this client).
          const { data: joinResult, error: joinErr } = await db.rpc("join_household", {
            p_invite_code: pendingInviteCode,
          });
          if (joinErr) {
            // One message per failed invite (src/lib/inviteFailure.js): a brand-new user
            // gets the welcome sheet's fixed line (the sheet reads and burns this flag on
            // open — R3 ruling (a), 2026-10-26; never the code itself) and no toast; an
            // existing member, who never sees the sheet, keeps the toast.
            const notice = inviteFailureNotice(bootstrapData.created_household);
            if (notice.toast) setError(joinErr.message);
            if (notice.welcomeLine) sessionStorage.setItem("invite_failed", "1");
          } else if (joinResult?.household_id) {
            // Edge: join_household completed a join bootstrap didn't (e.g. the existing-
            // member no-op short-circuit). Route it through the same banner/switch flags.
            sessionStorage.setItem("just_joined_household", joinResult.household_name || "the place");
            sessionStorage.setItem("just_joined_household_id", joinResult.household_id);
            inviteJoined = true;
          }
        }
        // A6: where an invite went, so a lost code shows up in Splunk, not only in SQL.
        // Booleans and a fixed outcome word — never the code. Telemetry never throws
        // into, or blocks, bootstrap.
        try {
          const inviteAttrs = inviteConsumedAttributes(!!pendingInviteCode, inviteJoined);
          const inviteWorkflow = inviteWorkflowName(inviteAttrs.outcome);
          if (inviteWorkflow) inviteAttrs["workflow.name"] = inviteWorkflow;
          tracer.startSpan("invite_consumed", { attributes: inviteAttrs }).end();
        } catch (e) {
          console.warn("[rum] invite_consumed event failed:", e);
        }

        // Referral code for the Share-the-app verb (D9). Absent against an un-migrated
        // database — see the referralCode declaration for why that degrades safely.
        setReferralCode(bootstrapData.referral_code || null);

        // The create-vs-join seam (spec §3). `created_household` is true ONLY when
        // bootstrap minted a fresh solo place, so this is the one moment the welcome
        // sheet may fire. Deliberately NOT inferred from the household name: an existing
        // user who never renamed their place looks identical by name, and firing the
        // sheet at them is verification item 10's explicit failure.
        //
        // Reading a key an un-migrated database does not return yields undefined, so the
        // flag is never set and the sheet stays dormant. That is the intended degradation
        // — dormant, never wrong.
        if (bootstrapData.created_household === true) {
          sessionStorage.setItem("just_signed_up", "1");
        }

        // Stash bootstrap's chosen household as the fallback for Effect 2
        bootstrapHouseholdIdRef.current = bootstrapData.household_id;
        justJoinedViaInviteRef.current = bootstrapData.joined_via_invite === true; // no longer read in resolver — safe to clean up

        // Signal Effect 2 that session setup is complete
        bootstrappedRef.current = true;
        setBootstrapped(true);

      } catch (err) {
        console.error("Bootstrap error:", err.message);
        setError(err.message);
        setLoading(false);  // clear loading only on failure; Effect 2 owns the success signal
      }
    }

    setupSession();
    return () => {
      cancelled = true;
      if (cancelHold) cancelHold();
    };
    // fullName intentionally excluded: it is a cosmetic attribute that feeds
    // bootstrap_new_user (no-op for existing users) only. Including it caused a
    // name edit (which writes Clerk → changes fullName) to re-fire session
    // bootstrap and wedge the loading state. Bootstrap re-runs on identity
    // change — and, since the sign-out reset (below), on SESSION change: the
    // same person signing back in after a loss has the same Clerk id, and
    // without sessionId here nothing would re-bootstrap. bootstrapAttempt is
    // the A2 retry: bumped by the hold scheduler, nothing else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, clerkId, email, sessionId, bootstrapAttempt]);

  // ── Sign-out reset (SPEC_auth_state_ui_gating.md §Sign-out reset, D3) ──
  // The missing half of sign-out. Until 2026-09-24 nothing here reset when the
  // session went away: supabaseRef, householdRef and `household` survived, the
  // meal poll kept ticking on household?.id, and the fetch wrapper sent
  // apikey-only requests — PostgREST saw anon, 401 every 2s, for four minutes.
  // Now every transition OUT of a live session (Clerk signed out, deliberate or
  // not; or the token gone LOST_STREAK ticks running) clears the household
  // world in one place. Effect 2's cleanup has already stopped its intervals
  // by the time this runs (userId went undefined), and App.js's meal poll dies
  // with household?.id. The catalog map goes too (D4a retired Browse's
  // signed-out preview, so nothing renders it without a session; Effect 2
  // rebuilds it on the next household load). The remembered active place (A6: per user,
  // `activeHouseholdId:<clerkId>`) stays, validated on the next sign-in.
  const wasLiveRef = useRef(false);
  useEffect(() => {
    if (sessionLive) { wasLiveRef.current = true; return; }
    if (!wasLiveRef.current) return;
    wasLiveRef.current = false;
    // The offline queue and the cached list in MEMORY go with the session (a deliberate Sign out also
    // clears them from storage — App.js; any other end leaves storage keyed to this person, discarded on
    // load by anyone else).
    checkQueueRef.current = { clerkId: null, householdId: null, entries: {} };
    eventQueueRef.current = { clerkId: null, householdId: null, entries: {} };
    eventCheckPendingRef.current = new Map();
    landedChecksRef.current = new Map();
    removeQueueRef.current = { clerkId: null, householdId: null, entries: {} };
    eventRemovedRef.current = new Map();
    setQueuedChecks({});
    wrapQueueRef.current = null;
    setQueuedWrap(false);
    askQueueRef.current = { clerkId: null, householdId: null, list: [] };
    setAskQueue([]);
    setNeedsSignal(null);
    restoredFromCacheRef.current = null;
    listCacheSigRef.current = "";
    supabaseRef.current = null;
    householdRef.current = null;
    setHousehold(null);
    setHouseholdMembers([]);
    if (EVENTS_ENABLED) { eventRowsRef.current = []; setEventRows([]); setEventRowsReadFor(""); }
    householdMembersRef.current = [];
    setMembersLoadedFor(null);
    setCatalogLoadedFor(null);
    setAsksLoadedFor(null);
    bootstrappedRef.current = false;
    setBootstrapped(false);
    bootstrapHouseholdIdRef.current = null;
    bootstrapHoldRef.current = { key: null, failures: 0 };
    householdHoldRef.current = { key: null, failures: 0 };
    internalUserIdRef.current = null;
    setReferralCode(null);
    setHouseholdReady(false);
    listFingerprintRef.current = "";
    listRowsRef.current = [];
    setListRows([]);
    setQuantities({});
    setChecked({});
    setAddedByMap({});
    setContributorsMap({});
    setHiddenCatalogItems([]);
    hiddenCatalogItemsRef.current = [];
    hiddenIdsRef.current = new Set();
    setCatalogMap({});
    catalogRef.current = {};
    catsRef.current.reset();
    setSavedCategories([]);
    setCategoryPrices(null);
    setPrices({});
    setCategoryAvgPrices({});
    setActiveCycle(null);
    activeCycleRef.current = null;
    setActiveSession(null);
    activeSessionRef.current = null;
    setPartnerSession(null);
    setStoreSuggestions([]);
    setCheckedByMap({});
    boughtFingerprintRef.current = "";
    setPlacements({});
    placementsRef.current = {};
    placementHoldsRef.current = makeHolds();
    placementsLoadedForRef.current = null;
    setCooks({});
    setCookIdsByMeal({});
    setCooksLoadedFor(null);
    errorSourceRef.current = null;
    setError(null);
    setLoading(false);
  }, [sessionLive]);

  // Effect 1b — Reconcile users.full_name from Clerk on each session.
  // WHY its own effect: bootstrap runs once and is a no-op for existing users, and
  // deliberately excludes fullName from its deps (feeding it there wedged loading).
  // So the name that arrives from Clerk *after* first bootstrap never persists.
  // This effect closes that gap: idempotent, own dep on fullName, only writes on a
  // real change. Does NOT go through bootstrap_new_user — it stays a targeted
  // name write. (This previously also avoided that function's 4-overload
  // ambiguity; migrations 036/037 collapse it to a single 3-arg signature, so
  // that particular hazard is gone — but the separation still stands on its
  // own merits, per the dependency reasoning above.)
  const lastSyncedNameRef = useRef(null);
  useEffect(() => {
    const db = supabaseRef.current;
    const name = (fullName || "").trim();
    if (!db) return;
    if (!bootstrappedRef.current || !internalUserIdRef.current) return; // need our user id
    if (!name) return;                        // Clerk has no name yet — nothing to write
    if (lastSyncedNameRef.current === name) return; // already reconciled this value

    (async () => {
      try {
        // Only write if stored value actually differs (avoid needless writes/realtime churn)
        const { data: existing } = await db
          .from("users")
          .select("full_name")
          .eq("id", internalUserIdRef.current)
          .maybeSingle();
        if (existing && existing.full_name === name) {
          lastSyncedNameRef.current = name;
          return;
        }
        const { error } = await db
          .from("users")
          .update({ full_name: name })
          .eq("id", internalUserIdRef.current);
        if (error) throw error;
        lastSyncedNameRef.current = name;
      } catch (err) {
        console.error("full_name reconcile error:", err.message);
        // Non-fatal: attribution degrades to email prefix, never blocks the app.
      }
    })();
  }, [fullName, bootstrapped]); // fires when Clerk name arrives or changes, post-bootstrap

  // Effect 2 — household-scoped loads (keyed on the resolved active household).
  // Reruns whenever activeHouseholdId changes (household switch). Never re-creates
  // the Supabase client — reads the one Effect 1 placed on supabaseRef.
  useEffect(() => {
    const db = supabaseRef.current;
    if (!db || !bootstrapped) return;               // wait for Effect 1
    if (!userId || !clerkId) return;                 // not signed in
    if (!sessionLive) return;                        // §Polling discipline: pollers run in `ready` only

    // ── Resolve which household to load ──
    const fallbackId = bootstrapHouseholdIdRef.current;

    let targetId;
    if (activeHouseholdId) {
      // Trust the context-validated active household in all cases. On auto-switch
      // joins, App.js has already called switchHousehold(joinedId), so this equals
      // the joined household. On silent joins, this stays on the prior household —
      // which is exactly what "silent" means: the view must not move. The old
      // justJoinedViaInvite forced-fallback overrode this and loaded the joined
      // household's data even for silent joins, causing a highlight/data split.
      targetId = activeHouseholdId;
    } else {
      // No active context yet (fresh device, pre-restore): bootstrap fallback.
      targetId = fallbackId;
    }
    if (!targetId) return;

    // A3: the household-fetch hold counter belongs to THIS household.
    if (householdHoldRef.current.key !== targetId) householdHoldRef.current = { key: targetId, failures: 0 };

    let pollInterval;
    let catalogPollInterval;
    let onlineTick;
    let stopRefresh;
    let cancelHold = null;
    let cancelled = false;

    async function loadForHousehold(householdId) {
      // A list already on screen from the cache (restoreListFromCache) for THIS place stays up through the
      // load — no overlay, no blank list — and the first real list replaces it (slice 1 item 5).
      const keepRestored = restoredFromCacheRef.current === householdId;
      // Overlay on the first attempt only; a retry runs behind the pill (A3).
      if (householdHoldRef.current.failures === 0 && !keepRestored) setLoading(true);
      if (!keepRestored) setHouseholdReady(false);

      // Reset per-household state so the previous household's rows don't flash
      listFingerprintRef.current = "";
      if (!keepRestored) {
        restoredFromCacheRef.current = null;
        listReadyForRef.current = null;
        setListRows([]);
        setQuantities({});
        setChecked({});
        setContributorsMap({});
      }
      setAddedByMap({});
      // The queue for this person here, laid over the reset state BEFORE the first poll (below), because
      // mergePolledById keeps only ids already in `checked` (amendment item 5).
      loadCheckQueue(clerkIdLiveRef.current, householdId);
      setActiveCycle(null);
      activeCycleRef.current = null;
      setActiveSession(null);
      activeSessionRef.current = null;
      setPartnerSession(null);
      setStoreSuggestions([]);
      setCheckedByMap({});
      boughtFingerprintRef.current = "";
      setPlacements({});
      placementsRef.current = {};
      placementHoldsRef.current = makeHolds();
      placementsLoadedForRef.current = null;
      setCooks({});
      setCookIdsByMeal({});
      setCooksLoadedFor(null);

      try {
        // Fetch the household record. Banner columns (migration 024) are read
        // best-effort: if 024 hasn't been applied to this environment yet, the
        // extended select errors on the missing column, and we fall back to the
        // base columns so the app degrades to today's espresso header instead of
        // hard-erroring. Once 024 is applied, the extended select succeeds.
        const BANNER_COLS = "photo_path, photo_position_x, photo_position_y, photo_zoom, banner_wordmark, created_by, created_at";
        let hhData = null, hhErr = null, hhStatus = null;
        {
          const ext = await db
            .from("households")
            .select(`id, name, budget_goal, ${BANNER_COLS}`)
            .eq("id", householdId)
            .single();
          if (ext.error) {
            // Retry with base columns — distinguishes "migration not applied" (retry
            // succeeds) from a genuine fetch failure (retry also errors).
            const base = await db
              .from("households")
              .select("id, name, budget_goal")
              .eq("id", householdId)
              .single();
            hhData = base.data; hhErr = base.error; hhStatus = base.status;
          } else {
            hhData = ext.data; hhErr = ext.error; hhStatus = ext.status;
          }
        }
        if (hhErr) {
          // A3 (Amendment 2026-09-27): this early return was the second terminal
          // exit — no polls, no `online` listener, nothing to re-run it. A
          // transient failure (or the wrapper's refusal on a null token) now
          // holds and retries exactly as bootstrap does; a real error toasts.
          if (cancelled) return;
          const authCls = classifyAuthFailure(hhErr, hhStatus);
          const holdable = authCls === 'missing' || (authCls === null && classifyFetchError(hhErr) === 'transient');
          if (holdable) {
            householdHoldRef.current.failures += 1;
            console.warn(`household fetch hold (${householdHoldRef.current.failures}):`, hhErr.message);
            reportTransientFailure();
            setLoading(false);
            cancelHold = scheduleHoldRetry(householdHoldRef.current.failures, () => setHouseholdAttempt((a) => a + 1));
            return;
          }
          setError(`Could not fetch place: ${hhErr.message}`);
          setLoading(false); return;
        }
        householdHoldRef.current.failures = 0;
        if (cancelled) return;
        const hh = hhData;
        // Private bucket → resolve photo_path to a signed URL for the header.
        // Best-effort: a resolve failure just leaves the espresso header.
        if (hh.photo_path) {
          try {
            const { data: signed } = await db.storage
              .from("household-photos")
              .createSignedUrl(hh.photo_path, 60 * 60);
            if (cancelled) return;
            hh.photoUrl = signed?.signedUrl || null;
          } catch (_e) { hh.photoUrl = null; }
        }
        setHousehold(hh);
        householdRef.current = hh;

        // Members
        const { data: members } = await db
          .from("household_members")
          .select("id, user_id, role")
          .eq("household_id", hh.id)
          .is("deleted_at", null);
        if (cancelled) return;

        const { data: profiles } = await db
          .rpc("get_household_member_profiles", { p_household_id: hh.id });
        if (cancelled) return;

        // Events slice 2 (flag on): + a household event's host members (via_host rows of their own, E14 / E17).
        const membersWithProfiles = EVENTS_ENABLED ? mergeHostMembers(members, profiles) : (members || []).map(m => ({
          ...m,
          users: profiles?.find(p => p.user_id === m.user_id) || null
        }));
        setHouseholdMembers(membersWithProfiles);
        householdMembersRef.current = membersWithProfiles;
        setMembersLoadedFor(hh.id);

        // Cook log (058) — with the household. The Plan poll re-reads it when a
        // placement's cooked_at changes (loadPlacements); nothing else polls it.
        await loadCooks(db, hh);
        if (cancelled) return;

        // Open shopping sessions — mine adopted (or expired), partner's noted.
        await loadSessions(db, hh.id);
        if (cancelled) return;

        // Hidden items (per-user; reload on switch to pick up any hides from the other household view)
        const { data: hiddenRows } = await db
          .from("user_hidden_items")
          .select("catalog_item_id, catalog_items(id, name, category, is_global, price_hint, created_by)")
          .eq("clerk_id", clerkIdRef.current);
        if (cancelled) return;
        assertNotTruncated(hiddenRows, ROW_CAP, "user_hidden_items");   // bounded by the catalog (ff32fda audit)

        const hiddenIds = new Set((hiddenRows || []).map(h => h.catalog_item_id));
        hiddenIdsRef.current = hiddenIds;
        const hiddenCatalogList = (hiddenRows || []).map(h => h.catalog_items).filter(Boolean);
        hiddenCatalogItemsRef.current = hiddenCatalogList;
        setHiddenCatalogItems(hiddenCatalogList);

        // Global catalog — the shared seed set (~50 rows) that ALWAYS exists.
        // On a cold start the first read can return empty (or transiently error)
        // before the session/RLS is warm; proceeding then would strand
        // catalogMap={} with loading already false, so Browse renders a blank
        // void until something forces a refetch — the "empty until you tap a
        // filter" cold-start bug (a filter can't add rows; the data was simply
        // missing). An empty global catalog is never legitimate, so retry with a
        // short backoff before giving up.
        let catalog = null;
        let catalogErr = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          ({ data: catalog, error: catalogErr } = await db
            .from("catalog_items")
            .select("id, name, category, unit, is_global, price_hint, is_staple")
            .eq("is_global", true)
            .is("deleted_at", null));
          if (cancelled) return;
          if (!catalogErr && catalog && catalog.length > 0) break;
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          if (cancelled) return;
        }
        if (catalogErr) { setError(`Could not load catalog: ${catalogErr.message}`); setLoading(false); return; }
        assertNotTruncated(catalog, ROW_CAP, "catalog_items.global");   // the seed list (ff32fda audit)

        // Custom catalog (household-scoped)
        const { data: customItems, error: customErr } = await db
          .from("catalog_items")
          .select("id, name, category, unit, is_global, price_hint, is_staple, created_by")
          .eq("household_id", hh.id)
          .eq("is_global", false)
          .is("deleted_at", null);
        if (customErr) { setError(`Could not load custom items: ${customErr.message}`); setLoading(false); return; }
        if (cancelled) return;
        assertNotTruncated(customItems, ROW_CAP, "catalog_items.custom");   // grows with every typed item (ff32fda audit)

        // Per-household staples (row-presence). is_staple is stamped from this
        // set, NOT the shared catalog_items column (migration 016).
        const stapleSet = await fetchStapleSet(db, hh.id);
        if (cancelled) return;

        const cMap = {};
        (catalog || []).forEach((item) => {
          if (!hiddenIds.has(item.id)) cMap[item.name] = { ...item, is_staple: stapleSet.has(item.id), created_by: null };
        });
        (customItems || []).forEach((item) => {
          if (!hiddenIds.has(item.id)) cMap[item.name] = { ...item, is_staple: stapleSet.has(item.id), created_by: item.created_by ?? "custom" };
        });
        setCatalogMap(cMap);
        catalogRef.current = cMap;
        await fetchSavedCategories(db, hh.id);
        if (cancelled) return;
        setCatalogLoadedFor(hh.id);
        const hintPrices = {};
        Object.values(cMap).forEach(item => {
          if (item.price_hint != null) hintPrices[item.name] = parseFloat(item.price_hint);
        });
        setPrices(hintPrices);

        // Category avg prices
        const { data: avgRows, error: avgErr } = await db
          .from("category_avg_prices")
          .select("category, avg_price");
        if (!avgErr && avgRows) {
          if (cancelled) return;
          const avgMap = {};
          avgRows.forEach(row => { avgMap[row.category] = parseFloat(row.avg_price); });
          setCategoryAvgPrices(avgMap);
        }

        if (cancelled) return;
        await loadListItems(db, hh.id);
        if (cancelled) return;
        await loadActiveCycle(db, hh.id);
        if (cancelled) return;

        // Amendment 2026-09-24 (offline is not auth loss): every tick passes
        // isPollingOpen — closed while navigator.onLine is false or for the
        // hold after a 401/403 — so nothing is sent into the void, and the
        // `online` event runs one immediate tick instead of waiting out the
        // interval. A missing token does not close the gate: the tick has to
        // reach the wrapper for Clerk to be asked again.
        // Queued checks go out on every open tick (iOS rarely delivers `online` to a resumed PWA). The
        // order against the poll doesn't matter: a queued row is held from the poll until it settles.
        // The flush runs whatever the pace; the reads stop while hidden and slow down while untouched (lib/pollPace).
        const listPoll = makeListPoll({ flush: () => flushQueuedChecksRef.current(), readList: () => loadListItems(db, hh.id), readCycle: () => pollActiveCycle(db, hh.id) });
        const listTick = listPoll.tick;
        const catalogTick = () => { if (!readsOpen()) return; refreshCatalogRef.current(); refreshAsksRef.current(); refreshGoalRef.current(); };
        stopRefresh = subscribeRefresh(() => Promise.all([listPoll.refresh(), refreshCatalogRef.current(), refreshAsksRef.current(), refreshGoalRef.current()]));
        pollInterval = setInterval(listTick, 2000);
        catalogPollInterval = setInterval(catalogTick, 20000);
        onlineTick = () => { listTick(); catalogTick(); };
        window.addEventListener("online", onlineTick);

        reportSuccess();
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          console.error("loadForHousehold error:", err.message);
          setError(err.message);
          setLoading(false);
        }
      }
    }

    loadForHousehold(targetId);

    return () => {
      cancelled = true;
      if (cancelHold) cancelHold();
      if (pollInterval) clearInterval(pollInterval);
      if (catalogPollInterval) clearInterval(catalogPollInterval);
      if (onlineTick) window.removeEventListener("online", onlineTick);
      if (stopRefresh) stopRefresh();
      if (realtimeChannelRef.current) {
        try { supabaseRef.current?.removeChannel(realtimeChannelRef.current); } catch (e) {}
        realtimeChannelRef.current = null;
      }
    };
    // householdAttempt is the A3 retry: bumped by the hold scheduler, nothing else.
  }, [activeHouseholdId, userId, clerkId, bootstrapped, sessionLive, householdAttempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─────────────────────────────────────────────────────────────
  // QUANTITY CHANGES ARE DELTAS (SPEC_qty_increment §6; 085 adjust_list_item_quantity).
  // The phone sends +n / −n; the server applies it to the CURRENT value under the household
  // lock, so a concurrent Ask pick or another phone's tap is never overwritten (blocker 4).
  // There is no "set to N" path any more — updateQty is gone so nothing can quietly write a
  // total. adjustQty(name, delta, category, price) resolves or creates the catalog item exactly
  // as updateQty did, moves the shown number by delta at once, and queues the delta
  // (lib/qtyWrites: one request in flight per item, taps meanwhile summed). removeItem(name)
  // is the explicit remove ("off the list", not "one fewer"): remove_list_item, unchanged.
  // ─────────────────────────────────────────────────────────────
  // Per queued item: the household it belongs to, its catalog item, the display keys it has
  // touched (the row id and/or pre:<catalog id>), and a price for the first add (new-item form).
  const qtyCtxRef = useRef(new Map());
  const emitItemAdded = (ctx) => {
    // One emitter for every manual entry onto the list (Q10: the RPC's inserted / revived, never
    // a bump). source: 'browse' covers Browse's Add, search quick-add, the new-item form and
    // landscape; 'picker' is the List's quick picker (SPEC_one_list Telemetry), with the door it was
    // opened on ('list' | 'browse' | 'guide'). Count-only: an id and a category, never a name.
    // Telemetry never throws into, or blocks, the add.
    try {
      tracer.startSpan("item_added_to_list", {
        attributes: {
          catalog_item_id: ctx.cid,
          category: ctx.categoryName || ctx.catalogItem.category || null,
          is_custom: !ctx.catalogItem.is_global,
          household_id: ctx.hhId,
          source: ctx.source || "browse",
          ...(ctx.door ? { door: ctx.door } : {}),
          "workflow.name": "item_added_to_list",   // rum.workflow.count (SPEC_one_list_dashboard)
        },
      }).end();
      onItemAddedRef.current();
    } catch (e) {
      console.warn("[rum] item_added_to_list event failed:", e);
    }
  };
  const qtyQueueRef = useRef(null);
  if (!qtyQueueRef.current) {
    qtyQueueRef.current = createQtyQueue({
      send: async (key, delta) => {
        const ctx = qtyCtxRef.current.get(key);
        const price = delta > 0 && ctx.price > 0 ? ctx.price : null;
        ctx.price = null;   // the price rides the first add only
        const { data, error: adjErr } = await supabaseRef.current.rpc("adjust_list_item_quantity", {
          p_household_id: ctx.hhId,
          p_catalog_item_id: ctx.cid,
          p_delta: delta,
          p_price_per_unit: price,
        });
        if (adjErr) throw adjErr;
        return data;
      },
      // Stamped when a request is sent and when it settles (§6.3): a poll requested before
      // either can't put the old number back (lib/checkWrites mergePolledById).
      onSend: (key) => {
        const ctx = qtyCtxRef.current.get(key);
        ctx.keys.forEach((k) => { qtyBusyRef.current.add(k); touchQty(k); });
      },
      onDone: (key, { ok, result, error: err, drained }) => {
        const ctx = qtyCtxRef.current.get(key);
        if (!ctx) return;
        const here = householdRef.current?.id === ctx.hhId;   // a switch mid-burst: leave the new place alone
        const rowId = ok ? result?.list_item_id : null;
        if (rowId && !ctx.keys.has(rowId)) {
          // The row's id, revealed mid-burst: busy from now, seeded with the number on screen, so
          // the poll merge has a key to keep (lib/qtyWrites seedRowKey).
          ctx.keys.add(rowId);
          qtyBusyRef.current.add(rowId);
          if (here && result.outcome !== "removed" && result.outcome !== "absent") {
            setQuantities((prev) => seedRowKey(prev, { rowId, optKey: ctx.optKey }));
          }
        }
        ctx.keys.forEach(touchQty);
        if (rowId) qtyStatusRef.current.set(rowId, { status: result.outcome === "removed" ? null : result.status, seq: qtySeqRef.current });
        // The checks this burst's guess took off (a fresh need): released once nothing is left to send.
        const releaseChecks = () => ctx.uncheckedIds.forEach((id) => {
          if (!checkChainRef.current.pending(id)) pendingCheckRef.current.delete(id);
          touchCheck(id);
        });
        if (ok) {
          if (isListEntry(result)) emitItemAdded(ctx);
          if (!drained) return;   // a later answer will report; adopt only the last
          // Stepped down to nothing: the row is off the list, and no read older than this answer puts it back. Not
          // removed after all (someone added meanwhile): a − hold ends, and the rows it took off come back.
          if (here) {
            const h = removeHoldRef.current.get(ctx.cid);
            if (result?.outcome === "removed") { if (h && h.busy) settleRemoval(h); else settleRemoval(holdRemoval(ctx.hhId, ctx.cid)); dropRowsOf(ctx.cid); }
            else if (h && h.busy) { releaseRemoval(ctx.cid, h); restoreRows(h.taken || []); }
          } else { const h = removeHoldRef.current.get(ctx.cid); if (h && h.busy) settleRemoval(h); }   // switched away: the next read there decides
          if (here) {
            setQuantities((prev) => adoptQtyResult(prev, { result, optKey: ctx.optKey, preKey: preKey(ctx.cid) }));
            // The status, too (F2): a wrong guess is corrected here. A row with a check write of its own
            // in flight is the check path's to settle.
            if (rowId && !checkChainRef.current.pending(rowId)) {
              setChecked((prev) => adoptCheckedResult(prev, result));
              touchCheck(rowId);
            }
          }
          releaseChecks();
          reportSuccess();
        } else {
          console.error("adjustQty error:", err?.message, err);
          // A − to 0 that didn't take: its rows come back with the number (rollback below).
          if (here) { const h = removeHoldRef.current.get(ctx.cid); if (h && h.busy) { releaseRemoval(ctx.cid, h); restoreRows(h.taken || []); } }
          // The change didn't take, whatever the cause: back to the server's last value
          // (lib/qtyRollback). Nothing retries a delta (Q9) — the next poll shows it if it
          // actually committed. Transient: the pill, no toast.
          if (here) setQuantities((prev) => [...ctx.keys].reduce((p, k) => rollbackQty(p, k, listRowsRef.current), prev));
          // A row the guess took out of the cart goes back to what the server last said.
          if (here && ctx.uncheckedIds.size) {
            setChecked((prev) => {
              const n = { ...prev };
              ctx.uncheckedIds.forEach((id) => {
                const row = listRowsRef.current.find((r) => r.id === id);
                if (row && !checkChainRef.current.pending(id)) n[id] = row.status === "bought";
              });
              return n;
            });
          }
          releaseChecks();
          if (classifyFetchError(err) === 'transient') { quietTransient(ctx.isAdd ? "add" : "qty"); if (ctx.onTransient) ctx.onTransient(); }
          else { setError(`Could not update quantity: ${err?.message}`); if (ctx.onError) ctx.onError(); }
        }
        ctx.keys.forEach((k) => qtyBusyRef.current.delete(k));
        qtyCtxRef.current.delete(key);
      },
    });
  }

  // An add of an item in a trip whose Wrap up hasn't landed (SPEC_one_wrap_up U6, U14; lib/heldAdds): shown now, sent once
  // the Wrap up has landed. true when it was held here. Off grid nothing is held: adding needs signal, as ever.
  const hiddenByName = (name) => { const norm = (x) => (x || "").trim().toLowerCase().replace(/\s+/g, " "); return hiddenCatalogItemsRef.current.find((it) => norm(it.name) === norm(name)); };
  const heldHere = (hhId) => (askQueueRef.current.householdId === hhId ? askQueueRef.current.list : []);
  function changeHeld(hh, item, delta, more = {}) {
    if (askQueueRef.current.householdId !== hh.id) return;
    const a = askQueueRef.current;
    const out = putHeldAdd(a.list, { item, delta, tapAt: new Date().toISOString(), runId: crypto.randomUUID(), ...more });
    a.list = out.list;
    persistAskQueue();
    publishAskQueue();
    // A + after a check is a new need, and an entry that is gone takes its check with it.
    const q = checkQueueRef.current;
    const e = a.list.find((x) => x.kind === "add" && x.ids[0] === item.id);
    const stale = [...(out.dropped ? synthKeysOf(q.entries, out.dropped) : []), ...(delta > 0 && e ? synthKeysOf(q.entries, e.runId) : [])];
    if (stale.length) {
      q.entries = Object.fromEntries(Object.entries(q.entries).filter(([k]) => !stale.includes(k)));
      stale.forEach((k) => pendingCheckRef.current.delete(k));
      persistCheckQueue();
      publishQueuedChecks();
    }
  }
  function holdAdd(hh, itemName, delta, price, opts) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
    const ci = catalogRef.current[itemName] || hiddenByName(itemName);
    if (!ci || !holdsAdd(wrapOverHere(hh.id), heldHere(hh.id), ci.id)) return false;
    changeHeld(hh, { id: ci.id, name: ci.name || itemName, category: ci.category || null }, delta, { price, source: opts.source || null, door: opts.door || null });
    return true;
  }
  // A held meal taken off (all of its adds, or just the last one) is simply not sent. true when one was held.
  function dropHeldMeal(hh, mealId, lastOnly = false) {
    const mine = heldHere(hh.id).filter((e) => e.kind === "meal" && e.mealId === mealId && !e.sent);
    (lastOnly ? mine.slice(-1) : mine).forEach((e) => dropAskLanding(e, null));
    return mine.length > 0;
  }
  // Taken off the list while it still waits: it is simply not sent. true when it was held.
  function dropHeld(hh, cid) {
    const items = heldHere(hh.id).filter((e) => e.kind && !e.sent).flatMap((e) => e.items).filter((it) => it.id === cid);
    const qty = items.reduce((n, it) => n + it.qty, 0);
    if (qty <= 0) return false;
    changeHeld(hh, items[0], -qty);
    return true;
  }

  // opts (SPEC_one_list, the quick picker): { source, door } for item_added_to_list; onTransient(), called
  // when the change fails for want of signal, so the surface that made it can answer at the tap (R14:
  // "Adding items needs signal for now."); onError(), called on a real error (setError still runs).
  const adjustQty = useCallback(async (itemName, delta, categoryName, price, opts = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db || !Number.isInteger(delta) || delta === 0) return null;
    if (holdAdd(hh, itemName, delta, price, opts)) return { listItemId: null, catalogItemId: (catalogRef.current[itemName] || hiddenByName(itemName)).id, held: true };

    // Optimistic key: the live row's id when one exists, else pre:<catalog id> until the insert
    // lands. A brand-new NAME has no catalog id yet, so it gets no optimistic value — nothing
    // renders it before catalogMap updates.
    let optKey = null;
    let renewRowId = null;   // a fresh need guessed for this live row (F2)
    const show = (ci) => {
      // Putting it back on is a newer change than taking it off: a removal's hold on it ends here (and rows a − still on
      // its way took off come back at once).
      if (delta > 0) {
        const h = removeHoldRef.current.get(ci.id);
        if (h) { removeHoldRef.current.delete(ci.id); if (h.busy && h.taken?.length) restoreRows(h.taken); }
      }
      // A − that takes a live row to 0 is a removal: off the List at once, held from older reads until it settles (the
      // List draws the server's rows, so it used to wait for the answer — 6.5 s on a slow signal in sync-order.js).
      const live = liveRowIdFor(ci.id);
      if (delta < 0 && live) {
        const srv0 = listRowsRef.current.find((r) => r.id === live);
        const shown0 = quantitiesLiveRef.current[live] != null ? quantitiesLiveRef.current[live] : srv0?.quantity;
        if (srv0 && srv0.status !== "bought" && (Number(shown0) || 0) + delta <= 0) holdRemoval(hh.id, ci.id, dropRowsOf(ci.id));
      }
      optKey = live || preKey(ci.id);
      qtyBusyRef.current.add(optKey);
      const ctx0 = qtyCtxRef.current.get(`${hh.id}:${ci.id}`);
      // The guess follows the server's rules (lib/qtyWrites guessChange, SPEC_qty_followup_086 F2): a +
      // on a row the SERVER has as not pending is a fresh need at delta, shown unchecked at once.
      const srv = listRowsRef.current.find((r) => r.catalogItemId === ci.id);
      const serverStatus = srv ? (qtyStatusRef.current.has(srv.id) ? qtyStatusRef.current.get(srv.id).status : srv.status) : null;
      const renewing = !!(ctx0 && ctx0.renewing);
      // Every display key this item already has in a burst (pre:<catalog id> and its row id) moves
      // together, so neither falls behind when the reader switches from one to the other.
      const keys = [optKey, ...[...(ctx0?.keys || [])].filter((k) => k !== optKey)];
      setQuantities((prev) => keys.reduce((p, k) => {
        if (k !== optKey && !(k in p)) return p;
        return { ...p, [k]: guessChange({ shown: p[k], delta, serverStatus, renewing }).qty };
      }, prev));
      if (srv && guessChange({ shown: 0, delta, serverStatus, renewing }).uncheck) {
        // Out of the cart at once, through the check path's own guard: pending while the change is
        // queued and stamped, so a poll requested before it can't put the row back (mergePolledById).
        renewRowId = srv.id;
        pendingCheckRef.current.add(srv.id);
        touchCheck(srv.id);
        setChecked((prev) => (prev[srv.id] === false ? prev : { ...prev, [srv.id]: false }));
      }
    };

    let catalogItem = catalogRef.current[itemName];
    try {
      if (catalogItem) show(catalogItem);
      else {
        if (delta < 0) return null;   // nothing to take one off
        // Resolver hardening (F1b Layer 2): a HIDDEN item is evicted from catalogRef, so it looks
        // "new" here. Before inserting a fork, resolve an exact-normalized name match against the
        // hidden set to the EXISTING catalog row.
        const norm = (s) => (s || "").trim().toLowerCase().replace(/\s+/g, " ");
        const hiddenMatch = hiddenCatalogItemsRef.current.find(it => norm(it.name) === norm(itemName));
        if (hiddenMatch) {
          catalogItem = hiddenMatch;
          catalogRef.current = { ...catalogRef.current, [itemName]: hiddenMatch };
        } else {
          const category = categoryName || "Household";
          const { data: insertedId, error: insertErr } = await db
            .rpc("insert_custom_catalog_item", {
              p_name: itemName,
              p_category: category,
              p_household_id: hh.id,
              p_created_by: internalUserIdRef.current,
            });
          if (insertErr) throw insertErr;
          catalogItem = { id: insertedId, name: itemName, category: category, is_global: false, household_id: hh.id };
          catalogRef.current = { ...catalogRef.current, [itemName]: catalogItem };
          setCatalogMap((prev) => ({ ...prev, [itemName]: catalogItem }));
        }
        show(catalogItem);
      }
      // No live row and no open cycle: open one here so activeCycle state stays current (the RPC
      // also opens one if needed; this adopts on a lost race).
      if (delta > 0 && !liveRowIdFor(catalogItem.id) && !activeCycleRef.current) await ensureOpenCycle("planned");
    } catch (err) {
      console.error("adjustQty error (before the change was sent):", err.message, err);
      if (optKey) {
        if (!qtyQueueRef.current.busy(`${hh.id}:${catalogItem?.id}`)) qtyBusyRef.current.delete(optKey);
        setQuantities((prev) => rollbackQty(prev, optKey, listRowsRef.current));
      }
      if (classifyFetchError(err) === 'transient') { quietTransient(delta > 0 && !(catalogItem && liveRowIdFor(catalogItem.id)) ? "add" : "qty"); if (opts.onTransient) opts.onTransient(); }
      else { setError(`Could not update quantity: ${err.message}`); if (opts.onError) opts.onError(); }
      return null;
    }

    const key = `${hh.id}:${catalogItem.id}`;
    let ctx = qtyCtxRef.current.get(key);
    if (!ctx) {
      // isAdd: this burst puts the item on the list (no live row yet) — what the offline sheet names if it fails.
      ctx = { hhId: hh.id, cid: catalogItem.id, catalogItem, categoryName, keys: new Set(), price: null, tapAt: Date.now(), optKey, renewing: false, uncheckedIds: new Set(), isAdd: delta > 0 && !liveRowIdFor(catalogItem.id) };
      qtyCtxRef.current.set(key, ctx);
    }
    // The latest tap's surface names the burst (a burst is one item's taps while one request is out).
    if (opts.source) { ctx.source = opts.source; ctx.door = opts.door || null; }
    if (opts.onTransient) ctx.onTransient = opts.onTransient;
    if (opts.onError) ctx.onError = opts.onError;
    if (renewRowId) { ctx.renewing = true; ctx.uncheckedIds.add(renewRowId); }
    ctx.keys.add(optKey);
    ctx.optKey = optKey;
    if (delta > 0 && price != null && price > 0) ctx.price = price;

    const res = await qtyQueueRef.current.tap(key, delta);
    const r = res.ok ? res.result : null;
    // Resolved ids of the row this change touched — an in-store add records its `added_in_store`
    // event from them after the change commits (D12). Null for a removal, a no-op or a failure.
    if (!r || !r.list_item_id || r.outcome === "removed" || r.outcome === "absent") return null;
    return { listItemId: r.list_item_id, catalogItemId: catalogItem.id };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);  // empty deps — uses refs, never stale

  const removeItem = useCallback(async (itemName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return;
    const catalogItem = catalogRef.current[itemName];
    if (!catalogItem) return;
    if (dropHeld(hh, catalogItem.id)) return;
    const optKey = liveRowIdFor(catalogItem.id) || preKey(catalogItem.id);
    qtyBusyRef.current.add(optKey);
    touchQty(optKey);
    setQuantities((prev) => (optKey in prev ? { ...prev, [optKey]: 0 } : prev));
    // Off the List too, held from older reads (removeHoldRef), as the List's own swipe-remove.
    const hold = holdRemoval(hh.id, catalogItem.id);
    const taken = dropRowsOf(catalogItem.id);
    try {
      // Atomic remove: soft-delete the row AND clear its contributor badges in one transaction
      // (remove_list_item, 009 / 077).
      const { error: delErr } = await db.rpc("remove_list_item", {
        p_household_id: hh.id,
        p_catalog_item_id: catalogItem.id,
      });
      if (delErr) throw delErr;
      // 0, not deleted: the poll merge keeps a key that exists, so a snapshot requested before the
      // removal can't put the old number back; the next poll drops the row (lib/qtyWrites adoptQtyResult).
      setQuantities((prev) => adoptQtyResult(prev, { result: { outcome: "removed", list_item_id: null }, optKey, preKey: preKey(catalogItem.id) }));
      settleRemoval(hold);
      reportSuccess();
    } catch (err) {
      console.error("removeItem error:", err.message, err);
      releaseRemoval(catalogItem.id, hold);
      restoreRows(taken);
      setQuantities((prev) => rollbackQty(prev, optKey, listRowsRef.current));
      if (classifyFetchError(err) === 'transient') quietTransient("remove");
      else setError(`Could not update quantity: ${err.message}`);
    } finally {
      touchQty(optKey);
      if (!qtyQueueRef.current.busy(`${hh.id}:${catalogItem.id}`)) qtyBusyRef.current.delete(optKey);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);  // empty deps — uses refs, never stale

  // ─────────────────────────────────────────────────────────────
  // landAskPicks: an Ask's "That's it!" (A16) — every held pick lands in ONE server write
  // (077 land_ask_picks). The request carries ids only; the server reads the label from the
  // ask (A22). Exactly one ask_completed span, the count only (A24). Picks emit no
  // item_added_to_list. Resolves to { landed, skippedIds }; throws on failure so the Ask screen
  // keeps the wagon held and can offer the confirm again.
  // 087 (B7): a pick whose item is gone is skipped and the rest land, so `landed` can be fewer than
  // the picks. Then ONE read of those catalog rows, with the server's rule (live, and a seed or this
  // place's own), names which were skipped (B9.3). skippedIds is null when that read fails: the run
  // still knows how many, just not which.
  // ─────────────────────────────────────────────────────────────
  // SPEC_ask_offline (089): every send carries a run id (the caller's, so a retry from the same run reuses
  // it), and a send that can't reach the server waits on this phone instead of failing (D1): known off grid
  // → no request at all; thought online but the call never got an answer (a transient error, a missing
  // token while off grid — 2a — or the 8 s limit — 2c) → queued with the same run id. Either way it resolves
  // { landed: ids.length, skippedIds: [], queued: true }, so the run goes on to Great picks exactly as online
  // (O1). Only a real error still throws.
  const landAskPicks = useCallback(async (askId, catalogItemIds, screenStyle = null, runId = null) => {
    if (!ASK_ENABLED) return null;   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return null;
    const run = runId || crypto.randomUUID();
    const tapAt = new Date().toISOString();
    // A pick from a trip whose Wrap up hasn't landed waits for it too (SPEC_one_wrap_up U6), as an off-grid send does.
    const over = wrapOverHere(hh.id);
    if ((typeof navigator !== "undefined" && navigator.onLine === false) || offlineRef.current || (over && catalogItemIds.some((cid) => holdsAdd(over, heldHere(hh.id), cid)))) {
      return queueAskLanding(hh, askId, catalogItemIds, screenStyle, run, tapAt);
    }
    const { data: landed, error: landErr, timedOut } = await callLandAskPicks(db, hh.id, askId, catalogItemIds, run, null);
    if (landErr || timedOut) {
      if (askSendIsTransient(landErr, { timedOut, offline: offlineRef.current })) {
        if (!isOfflineSkip(landErr)) reportTransientFailure();
        return queueAskLanding(hh, askId, catalogItemIds, screenStyle, run, tapAt);
      }
      throw landErr;
    }
    let skippedIds = [];
    if (typeof landed === "number" && landed < catalogItemIds.length) {
      const { data: rows, error: readErr } = await db
        .from("catalog_items")
        .select("id, is_global, household_id, deleted_at")
        .in("id", catalogItemIds);
      if (readErr) skippedIds = null;
      else {
        const live = new Set((rows || []).filter((r) => !r.deleted_at && (r.is_global || r.household_id === hh.id)).map((r) => r.id));
        skippedIds = catalogItemIds.filter((id) => !live.has(id));
      }
    }
    try {
      tracer.startSpan("ask_completed", { attributes: askCompletedAttributes(landed, screenStyle) }).end();
    } catch (e) {
      console.warn("[rum] ask_completed event failed:", e);
    }
    await loadListItems(db, hh.id);
    return { landed, skippedIds };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);  // empty deps — uses refs, never stale

  // land_ask_picks with the 8 s limit (2c). Our own controller and flag: AbortSignal.timeout() rejects with a
  // TimeoutError, which classifyFetchError doesn't know; abort() gives the AbortError it does. Resolves
  // { data, error, timedOut }; never throws.
  async function callLandAskPicks(db, householdId, askId, ids, runId, tappedAt) {
    if (!ASK_ENABLED) return { data: null, error: { code: "ask_off", message: "Ask is off" }, timedOut: false };   // never a request
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timedOut = false;
    const timer = ctl ? setTimeout(() => { timedOut = true; ctl.abort(); }, ASK_LAND_TIMEOUT_MS) : null;
    try {
      let req = db.rpc("land_ask_picks", landAskPicksArgs(householdId, askId, ids, runId, tappedAt));
      if (ctl) req = req.abortSignal(ctl.signal);
      const { data, error } = await req;
      return { data, error, timedOut };
    } catch (e) {
      return { data: null, error: e, timedOut };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // A send that waits (D2). The label and the picks' names are kept for this phone's overlay only (never
  // sent; A22). Resolves as a landing would, so the run carries on (O1).
  function queueAskLanding(hh, askId, ids, screenStyle, runId, tapAt) {
    const clerk = clerkIdLiveRef.current;
    if (askQueueRef.current.householdId !== hh.id) {
      askQueueRef.current = { clerkId: clerk, householdId: hh.id, list: [...readAskQueue(clerk, hh.id), ...readHeldAdds(clerk, hh.id)] };
    }
    const ask = asksLatestRef.current.find((a) => a.id === askId) || null;
    const items = (ask?.shelf || []).filter((s) => s.item).map((s) => ({ id: s.id, name: s.item.name, category: s.item.category }));
    const entry = makeAskLanding({ runId, askId, ids, tapAt, label: ask?.label ?? null, style: screenStyle, items });
    if (!entry) throw new Error("ask landing: not a landing");   // 0 or 49 picks, a duplicate: the run's own rules forbid it
    const a = askQueueRef.current;
    a.list = [...a.list.filter((e) => e.runId !== runId), entry];
    persistAskQueue();
    publishAskQueue();
    emitAskEvent("ask_land_queued", ids.length, screenStyle);
    return { landed: ids.length, skippedIds: [], queued: true };
  }

  // ─────────────────────────────────────────────────────────────
  // ASKS (078 create_ask; SPEC_ask_slice2 C2). fetchAsks reads the household's live asks and their
  // shelves by household id ONLY — never filtered by label: the span scrub keeps a Supabase REST
  // query in http.url, so a label in a filter would reach a span. Each shelf row embeds its catalog
  // item (S4-9): the tiles are decided from the shelf, never from Browse's list, so a tile this
  // person hid is still a tile, and a deleted one is seen as deleted (catalog_items_select lets a
  // member read their own deleted rows; liveTiles filters). createAsk is one RPC (the ask and
  // its shelf in one transaction) with a caller-supplied id, so a retry returns the same ask.
  // Failures resolve to { ok: false, code } and log the code alone: create_ask's messages name the
  // label (rules + copy in src/lib/askCreate.js).
  // ─────────────────────────────────────────────────────────────
  const [asks, setAsks] = useState([]);
  const asksLatestRef = useRef([]);
  asksLatestRef.current = asks;
  // Reads can overlap now that a background refresh runs (SPEC_ask_shelf_sync A1): a 20 s tick that
  // started before this device's save must not land after the save's own read and put the old shelf
  // back. Each read takes a number; one that a later read has already beaten is dropped.
  const asksReadSeqRef = useRef(0);
  const asksAppliedSeqRef = useRef(0);
  const asksReadFailingRef = useRef(false);   // the last applied-or-failed read failed: the event is sent
  const fetchAsks = useCallback(async () => {
    if (!ASK_ENABLED) return null;   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    const hhId = hh.id;
    const seq = ++asksReadSeqRef.current;
    const { data, error: err } = await db
      .from("asks")
      .select("id, household_id, label, shelf_noun, screen_style, pick_target, created_at, ask_shelf_items(catalog_item_id, position, catalog_items(name, category, is_global, household_id, deleted_at))")
      .eq("household_id", hhId)
      .is("deleted_at", null);
    if (householdRef.current?.id !== hhId) return null;   // switched mid-read: not this place's asks
    if (seq < asksAppliedSeqRef.current) return null;      // a later read already landed
    if (err) {
      console.warn("[ask] asks read failed (non-fatal):", err.code);
      // Once per run of failures (Dan 2026-11-21): the 20 s tick would otherwise send one every tick.
      if (!asksReadFailingRef.current) emitAskEvent("ask_admin_failed", "read", err);
      asksReadFailingRef.current = true;
      return null;
    }
    asksReadFailingRef.current = false;   // a success re-arms the event
    asksAppliedSeqRef.current = seq;
    const shaped = shapeAsks(data);
    // An unchanged read keeps the old array, so a 20 s tick that finds nothing new re-renders nothing.
    setAsks((prev) => (JSON.stringify(prev) === JSON.stringify(shaped) ? prev : shaped));
    setAsksLoadedFor(hhId);
    return shaped;
  }, []);

  // A household switch clears the last place's asks before the new read lands.
  useEffect(() => {
    setAsks([]);
    if (household?.id) fetchAsks();
  }, [household?.id, fetchAsks]);

  const createAsk = useCallback(async (askId, draft) => {
    if (!ASK_ENABLED) return { ok: false, code: null };   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return { ok: false, code: null };
    const { data, error: err } = await db.rpc("create_ask", createAskArgs(askId, hh.id, draft));
    if (err) {
      console.warn("[ask] create_ask failed:", err.code);
      emitAskEvent("ask_admin_failed", "create", err);
      // 23505: another member made this ask since our read. Re-read, so the sheet's own
      // duplicate check sees it and names it with the existing spelling.
      if (err.code === "23505") await fetchAsks();
      return { ok: false, code: err.code || null };
    }
    await fetchAsks();
    return { ok: true, id: data };
  }, [fetchAsks]);

  // Edit (087 edit_ask; SPEC_ask_shelf_sync B3): the editor's own changes only — draft.delta =
  // { add, remove, and each scalar the editor touched } — merged on the server under the ask lock, so a
  // save never undoes another member's (S4-3's "later form wins whole" is retired). The same codes as
  // create (23505 / 22023), plus P0409, the shelf changed under this editor (B5): the asks and the
  // catalog are re-read so the open sheet re-applies the edits to the fresh shelf and drops an add whose
  // item is gone. Any member edits any ask (A10). update_ask stays on the server for older clients.
  const updateAsk = useCallback(async (askId, draft) => {
    if (!ASK_ENABLED) return { ok: false, code: null };   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !askId) return { ok: false, code: null };
    const { error: err } = await db.rpc("edit_ask", editAskArgs(hh.id, askId, draft?.delta));
    if (err) {
      console.warn("[ask] edit_ask failed:", err.code);
      emitAskEvent("ask_admin_failed", "update", err);
      if (err.code === "23505") await fetchAsks();
      if (err.code === "P0409") await Promise.all([fetchAsks(), refreshCatalogRef.current()]);
      return { ok: false, code: err.code || null };
    }
    await fetchAsks();
    return { ok: true };
  }, [fetchAsks]);

  // Delete (S4-2; Step 0 #4): a plain soft delete — one column, already atomic, 077's column grant
  // and asks_update policy let any member. The label is free again at once (K2's index is partial
  // on live asks); rows already picked keep their "Picked by" (V10); the household's item photos
  // stay (A23). The read-back row proves the write reached a live ask of this place.
  const deleteAsk = useCallback(async (askId) => {
    if (!ASK_ENABLED) return { ok: false, code: null };   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !askId) return { ok: false, code: null };
    const now = new Date().toISOString();
    const { data, error: err } = await db
      .from("asks")
      .update({ deleted_at: now, updated_at: now })
      .eq("id", askId)
      .eq("household_id", hh.id)
      .is("deleted_at", null)
      .select("id");
    if (err || !data || data.length === 0) {
      console.warn("[ask] delete failed:", err ? err.code : "no live row");
      emitAskEvent("ask_admin_failed", "delete", err || { code: "no_live_row" });
      await fetchAsks();
      return { ok: false, code: err ? err.code || null : null };
    }
    await fetchAsks();
    return { ok: true };
  }, [fetchAsks]);

  // Who deleted an ask (087 asks.deleted_by, B8), for the open Edit sheet's "{First} removed this
  // ask.". asks_select lets a member read a deleted row of their place. Resolves to the deleter's user
  // id, or null (not recorded — deleted before 087 — or the read failed): the sheet then says "This ask
  // was removed.". The id is matched to a member's name by the caller; nothing here logs it.
  const fetchAskDeleter = useCallback(async (askId) => {
    if (!ASK_ENABLED) return null;   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !askId) return null;
    const { data, error: err } = await db
      .from("asks")
      .select("deleted_by")
      .eq("id", askId)
      .eq("household_id", hh.id)
      .maybeSingle();
    if (err) { console.warn("[ask] deleter read failed (non-fatal):", err.code); return null; }
    return data?.deleted_by || null;
  }, []);

  // Who took rows off the list (090 list_items.deleted_by, stamped by its trigger on every removal path), for the
  // one-add List: a live ghost names the remover, the arrival line says who removed what since this phone last
  // showed the List. get_list_removals(household, since) → removed rows still removed, newest first. Resolves to
  // [{ catalogItemId, name, category, deletedBy, deletedAt }] (deletedBy null: removed before 090 / no JWT user), or
  // null when the read failed — the caller then shows nothing. One add only: a flag-off build never calls it.
  const fetchListRemovals = useCallback(async (sinceMs) => {
    if (!ONE_ADD_ENABLED) return null;
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    const { data, error: err } = await db.rpc("get_list_removals", {
      p_household_id: hh.id,
      p_since: sinceMs ? new Date(sinceMs).toISOString() : null,
    });
    if (err) { console.warn("[list] removals read failed (non-fatal):", err.code); return null; }
    assertNotTruncated(data, 200, "get_list_removals");   // the RPC's own limit 200 (ff32fda audit)
    if (householdRef.current?.id !== hh.id) return null;   // switched places while it was in flight
    return (data || []).map((r) => ({ catalogItemId: r.catalog_item_id, name: r.name, category: r.category, deletedBy: r.deleted_by || null, deletedAt: r.deleted_at }));
  }, []);

  // ─────────────────────────────────────────────────────────────
  // SHELF PHOTOS (077 household_item_photos + the item-photos bucket; A23; SPEC_ask_slice2 C3b.2).
  // One live photo per (household, item), reused by every ask that shelves that item.
  // fetchItemPhotos reads this household's live rows by household id only. setItemPhoto renders
  // the two renditions (renderMealPhoto: WebP, JPEG on an older Safari, metadata stripped), uploads
  // both under {household}/{item}/{uuid}-thumb|view (mealPhotoPaths' shape, with the item in the
  // meal's place), THEN calls set_household_item_photo, which checks the paths and both objects
  // and retires the item's previous photo. Quiet on failure: { ok: false, reason: "decode" |
  // "upload" | "save" }; an upload whose RPC fails leaves orphan objects (the Slice 4 sweep).
  // ─────────────────────────────────────────────────────────────
  const [itemPhotos, setItemPhotos] = useState({});   // catalog_item_id → { id, thumbPath, viewPath }
  const photosReadSeqRef = useRef(0);      // the asks read's ordering guard, for the photos read
  const photosAppliedSeqRef = useRef(0);
  const fetchItemPhotos = useCallback(async () => {
    if (!ASK_ENABLED) return null;   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    const hhId = hh.id;
    const seq = ++photosReadSeqRef.current;
    const { data, error: err } = await db
      .from("household_item_photos")
      .select("id, catalog_item_id, thumb_path, view_path")
      .eq("household_id", hhId)
      .is("deleted_at", null);
    if (householdRef.current?.id !== hhId) return null;
    if (seq < photosAppliedSeqRef.current) return null;
    if (err) { console.warn("[item photo] read failed (non-fatal):", err.code); return null; }
    assertNotTruncated(data, ROW_CAP, "household_item_photos");   // bounded by the catalog (ff32fda audit)
    photosAppliedSeqRef.current = seq;
    const byItem = {};
    (data || []).forEach((r) => { byItem[r.catalog_item_id] = { id: r.id, thumbPath: r.thumb_path, viewPath: r.view_path }; });
    setItemPhotos((prev) => (JSON.stringify(prev) === JSON.stringify(byItem) ? prev : byItem));
    return byItem;
  }, []);

  useEffect(() => {
    setItemPhotos({});
    if (household?.id) fetchItemPhotos();
  }, [household?.id, fetchItemPhotos]);

  // ─────────────────────────────────────────────────────────────
  // EVERY PHONE CATCHES UP (SPEC_ask_shelf_sync Part A). Another member's shelf edit reaches this
  // device through refreshAsks: the asks and the item photos, read again together. It runs on the
  // catalog tick (20 s, at lib/pollPace's pace), on coming back to the foreground (its one refresh), and before the Edit
  // sheet or a run opens (App awaits it, briefly). One refresh at a time: a call while one is in
  // flight shares it. Polling, not realtime (A4): the Ask tables are not in supabase_realtime.
  // ─────────────────────────────────────────────────────────────
  const asksRefreshRef = useRef(null);
  const refreshAsks = useCallback(() => {
    if (!ASK_ENABLED) return Promise.resolve();
    if (asksRefreshRef.current) return asksRefreshRef.current;
    const p = Promise.all([fetchAsks(), fetchItemPhotos()])
      .catch(() => {})
      .finally(() => { if (asksRefreshRef.current === p) asksRefreshRef.current = null; });
    asksRefreshRef.current = p;
    return p;
  }, [fetchAsks, fetchItemPhotos]);
  refreshAsksRef.current = refreshAsks;

  const setItemPhoto = useCallback(async (catalogItemId, file) => {
    if (!ASK_ENABLED) return { ok: false, reason: "save" };   // Ask off (featureFlags): no request to an Ask table or RPC
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !catalogItemId || !file) return { ok: false, reason: "save" };
    let r;
    try {
      r = await renderMealPhoto(file);
    } catch (err) {
      console.warn("[item photo] could not decode:", file && file.type);
      return { ok: false, reason: "decode" };
    }
    const { thumbPath, viewPath } = mealPhotoPaths(hh.id, catalogItemId, crypto.randomUUID(), r.ext);
    const bucket = db.storage.from("item-photos");
    const opts = { contentType: r.type, upsert: false, cacheControl: "3600" };
    try {
      const [t, v] = await Promise.all([bucket.upload(thumbPath, r.thumb.blob, opts), bucket.upload(viewPath, r.view.blob, opts)]);
      if (t.error) throw t.error;
      if (v.error) throw v.error;
    } catch (err) {
      console.warn("[item photo] upload failed:", err && (err.statusCode || err.name));
      return { ok: false, reason: "upload" };
    }
    const { error: err } = await db.rpc("set_household_item_photo", {
      p_household_id: hh.id, p_catalog_item_id: catalogItemId, p_thumb_path: thumbPath, p_view_path: viewPath,
    });
    if (err) { console.warn("[item photo] set_household_item_photo failed:", err.code); return { ok: false, reason: "save" }; }
    await fetchItemPhotos();
    return { ok: true };
  }, [fetchItemPhotos]);

  const toggleChecked = useCallback(async (itemName, listItemId, opts = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return;

    // F2: write to the specific list_items row by its id (threaded from
    // listRows). Scoping by catalog_item_id flipped EVERY live row sharing
    // that catalog id (Bug 2: "check one, both check"). The id is unique, so
    // this can only ever touch the tapped row.
    // A race (the row left the list under the tap): one add reads the list again and says nothing.
    if (!listItemId) { if (ONE_ADD_ENABLED) { loadListItems(db, hh.id); return; } setError(`"${itemName}" is not on the list`); return; }

    // The tap's INTENT: the row's newest pending intent if a write is still
    // running, else the rendered state; opts.to ("bought" | "pending") names it
    // outright (Undo). Whether it is also a real transition is decided by the
    // server below, never here.
    const chain = checkChainRef.current;
    const before = chain.intent(listItemId, !!shownCheckedRef.current[listItemId]);
    const wantBought = opts.to ? opts.to === "bought" : !before;
    if (wantBought === before) return null;
    // F3: mark this row as having an in-flight write so the 2s poll won't
    // snap the optimistic value back to the stale server status before the
    // update commits (Bug 3: toggle bounces / needs ~3 taps to stick).
    pendingCheckRef.current.add(listItemId);
    touchCheck(listItemId);
    setChecked((prev) => ({ ...prev, [listItemId]: wantBought }));
    if (wantBought) { checkedHereRef.current.add(listItemId); tripTotals.nextTrip(hh.id); }

    const tapAt = opts.tapAt || new Date().toISOString();
    return runCheckWrite(listItemId, wantBought, tapAt, { itemName });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked]);

  // THE ONE CHECK WRITE — a tap (toggleChecked) and the offline flush both come through here, on the same
  // per-row chain, so there is no second write path (SPEC_offline_checkoff "extend, don't add").
  // One row's writes go one at a time (2026-11-08): a newer intent cancels one still waiting and is sent
  // once the write in flight answers — never beside it (2026-12-01: an aborted write could still land after
  // its Undo), so "check, then Undo before the check reached the server" ends unchecked, in order.
  // SPEC_checked_event_duplicate_emission: the write is conditional on the
  // row NOT already being at newStatus, and returns the row it changed. So
  // the resolved status is a server-confirmed before/after transition — a
  // re-tap that lands on an already-committed write (the closure or a
  // late poll still showing the row unchecked) matches zero rows and
  // resolves to nothing, instead of re-deriving "bought" from stale state
  // and emitting a second `checked` event. A genuine uncheck → recheck is
  // two real transitions and still resolves both times.
  // Offline check-off (SPEC_offline_checkoff amendment 2026-11-23, 088): every check write carries the
  // time of the tap and applies only if the row's CHECK hasn't changed since (status_changed_at < tap).
  // Online taps stamp it too, so a check queued earlier on another phone can't land over this one.
  // A qty / price / meal change never moves status_changed_at, so it never cancels a check (R1).
  // Resolves to: the committed status ("bought" | "pending") on a real transition; null on a no-op, a
  // lost conflict or a cancel; "queued" when it couldn't reach the server and waits in the queue; false
  // when the server refused it and the row was put back.
  const q0Waiting = (hhId) => householdRef.current?.id !== hhId && !!readWrap(clerkIdLiveRef.current, hhId);
  async function runCheckWrite(listItemId, wantBought, tapAt, { itemName = null, catalogItemId = null } = {}) {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return null;
    const chain = checkChainRef.current;
    const newStatus = wantBought ? "bought" : "pending";
    const flight = { hhId: hh.id, want: wantBought, tapAt, cid: catalogItemId || listRowsRef.current.find((r) => r.id === listItemId)?.catalogItemId || null };
    checksInFlightRef.current.set(listItemId, flight);
    lastCheckTapRef.current.set(listItemId, { hhId: hh.id, tapAt });
    const res = await chain.enqueue(listItemId, wantBought, async (signal) => {
      // Offline: don't send into the void (A4) — the tap waits in the queue instead. So does a check of a row
      // a queued Ask landing covers (it lands after the pick, D4), and an overlay-only row's synthetic key,
      // which never reaches the network.
      if (heldByLanding(listItemId, listRowsRef.current, askQueueRef.current.list, tapAt)) throw OFFLINE_SKIP;
      // A check tapped after a Wrap up that hasn't landed is the next trip's: it waits, or it would be archived with
      // the finished one (SPEC_one_wrap_up U6).
      const over = wrapOverHere(hh.id);
      if (over && Date.parse(tapAt) > Date.parse(over.tapAt)) throw OFFLINE_SKIP;
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw OFFLINE_SKIP;
      const { data: rows, error: updateErr } = await db
        .from("list_items")
        .update({ status: newStatus, status_changed_at: tapAt })
        .eq("id", listItemId)
        .eq("household_id", hh.id)
        .is("deleted_at", null)
        .neq("status", newStatus)
        .lt("status_changed_at", tapAt)
        .select("status")
        .abortSignal(signal);
      if (updateErr) throw updateErr;
      return rows;
    });
    if (checksInFlightRef.current.get(listItemId) === flight) checksInFlightRef.current.delete(listItemId);
    if (wrapQueueRef.current || q0Waiting(hh.id)) flushSoon();   // a Wrap up may have been waiting for this answer (U4)
    // Cancelled before it was sent: nothing was written.
    if (res.skipped) return null;
    const q = checkQueueRef.current;

    // It never reached the server (offline, or no answer — the class that used to roll back): queue it
    // (A4). The row keeps its intent on screen and stays held from the poll. A newer intent for the row
    // (res.latest false) decides the row instead. Only into the queue of the place being shown.
    if (res.error && !res.aborted && (isOfflineSkip(res.error) || classifyFetchError(res.error) === "transient") && q.householdId === hh.id) {
      if (res.latest) {
        const cid = catalogItemId || listRowsRef.current.find((r) => r.id === listItemId)?.catalogItemId || null;
        q.entries = putEntry(q.entries, listItemId, wantBought, tapAt, syncedWantOf(listItemId), cid);
        persistCheckQueue();
        if (q.entries[listItemId]) pendingCheckRef.current.add(listItemId);
        else if (!chain.pending(listItemId)) pendingCheckRef.current.delete(listItemId);   // the change cancelled itself out
        publishQueuedChecks();
      }
      touchCheck(listItemId);
      if (!isOfflineSkip(res.error)) reportTransientFailure();
      return "queued";
    }

    // Settled. Its queue entry (if any) is done — a newer tap still waiting keeps its own. The poll may
    // follow the server again once nothing newer is pending or queued for the row.
    if (!res.aborted) {
      const next = settleEntry(q.entries, listItemId, tapAt);
      if (next !== q.entries) { q.entries = next; persistCheckQueue(); publishQueuedChecks(); }
    }
    if (res.latest && !q.entries[listItemId]) pendingCheckRef.current.delete(listItemId);
    touchCheck(listItemId);   // settled: a poll requested before now can't put the row back

    if (res.error) {
      // Superseded while it ran (Undo): the newer write, sent after this one answered, settles the row.
      if (res.aborted || !res.latest) return null;
      const err = res.error;
      console.error("toggleChecked error:", err.message);
      // Put the row back, unless a newer intent is already on its way.
      if (res.latest) setChecked((prev) => ({ ...prev, [listItemId]: !wantBought }));
      if (isOfflineSkip(err) || classifyFetchError(err) === "transient") { reportTransientFailure(); } else { setError(`Could not update item: ${err.message}`); }
      // false = the write failed and the row was put back (the Shop drops its Undo toast).
      return false;
    }

    reportSuccess();
    const rows = res.value;
    noteLanded(landedChecksRef.current, listItemId, rows?.[0]?.status || newStatus, !!rows?.length, listReadSeqRef.current);
    if (!rows || rows.length === 0) {
      // No transition: the row was already at newStatus, a newer check change won (088), or the row is
      // gone. Reconcile the optimistic flip to the server's truth, silently (Decision 3), and resolve to
      // nothing, so no event is recorded. Read the truth rather than
      // assume it; if that read fails, the row already being at newStatus is
      // by far the likeliest reason for the zero-row update. Skipped when a
      // newer intent is pending or queued: its own write reconciles.
      if (res.latest) {
        let serverBought = newStatus === "bought";
        try {
          const { data: row } = await db
            .from("list_items")
            .select("status")
            .eq("id", listItemId)
            .is("deleted_at", null)
            .maybeSingle();
          if (row) serverBought = row.status === "bought";
        } catch (e) {
          console.warn("toggleChecked reconcile read failed:", e?.message || e);
        }
        if (!chain.pending(listItemId) && !checkQueueRef.current.entries[listItemId]) setChecked((prev) => ({ ...prev, [listItemId]: serverBought }));
      }
      return null;
    }
    const committedStatus = rows[0].status;
    // DXA event: a row checked off (bought), never the un-check. Same tracer
    // pattern as item_added_to_list; catalog_item_id may be null when the
    // name no longer resolves in catalogRef (hidden/evicted). Telemetry never
    // throws into, or blocks, the toggle.
    if (committedStatus === "bought") {
      try {
        tracer.startSpan("item_checked_off", {
          attributes: {
            list_item_id: listItemId,
            catalog_item_id: catalogItemId ?? ((itemName && catalogRef.current[itemName]?.id) || null),
            household_id: hh.id,
          },
        }).end();
      } catch (e) {
        console.warn("[rum] item_checked_off event failed:", e);
      }
    }
    // Resolves to the committed status so the Shop tab can write the matching
    // list_item_events row AFTER the primary write (D12) — and only when the
    // write actually transitioned the row. null on no-op or cancel; false on failure.
    return committedStatus;
  }

  // THE FLUSH (amendment item 4): every queued change goes out through runCheckWrite with its stored tap
  // time, on the 2 s tick, `visibilitychange` and `online`. Each send gets a fresh Clerk token (the fetch
  // wrapper asks at send time; no token offline → it stays queued). A row leaves `pendingCheckRef` only
  // when its write settles; its dot clears then (C4). Confirmed transitions are logged with their TAP
  // time, and a trip started offline starts at its first queued check (R3); dropped changes log nothing.
  // A queued Wrap up (C6) goes on the same flush: the checks tapped before it first, their events, then
  // the Wrap up itself; a check tapped after it waits for the Wrap up to land (the next trip's).
  // SPEC_ask_offline D4: queued Ask landings are boundaries on the same flush, like the Wrap up. Everything
  // replays in tap order: the checks tapped before the first boundary, then that boundary (a landing, or the
  // Wrap up), then on to the next (lib/askQueue planFlushStep). A landing replays with its run id and tap
  // time, then the list is read, then the checks held against it by catalog item are re-keyed to the real
  // rows and go out with their own tap times. A step that can't finish (no signal, a check still in flight)
  // stops the flush; the next one starts again where this left off.
  // A Wrap up left waiting on another place (U5) replays there after the open place's own flush, one runner at a time.
  const flushAgainRef = useRef(false);
  async function flushQueuedChecks() {
    if (flushingChecksRef.current) { flushAgainRef.current = true; return; }
    if (!supabaseRef.current || !internalUserIdRef.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    flushingChecksRef.current = true;
    flushAgainRef.current = false;
    try {
      await flushOpenPlace();
      await flushWaitingPlaces();
    } catch (err) {
      console.error("flush error:", err?.message || err);   // the queues are as they were; the next tick starts again
    } finally {
      flushingChecksRef.current = false;
      tripTotals.flush({ wrapAt });
      if (flushAgainRef.current) { flushAgainRef.current = false; flushSoon(); }
    }
  }

  async function flushOpenPlace() {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const q = checkQueueRef.current;
    if (!db || !hh || q.householdId !== hh.id) return;
    const over = wrapOverHere(hh.id);
    if (over && !over.own) return;   // a home's Wrap up still has this list to close: what waits here goes after it
    const landings = () => (askQueueRef.current.householdId === hh.id ? askQueueRef.current.list : []);
    const evQ = () => (eventQueueRef.current.householdId === hh.id ? eventQueueRef.current.entries : {});
    const rmQ = () => (removeQueueRef.current.householdId === hh.id ? removeQueueRef.current.entries : {});
    if (Object.keys(q.entries).length === 0 && Object.keys(evQ()).length === 0 && !currentWrap(hh.id) && landings().length === 0 && Object.keys(rmQ()).length === 0) return;
    // Not before bootstrap has named this person (a list restored from the cache can be up first): the
    // confirmed checks must be logged, and recordListEvent needs the internal user id.
    if (!internalUserIdRef.current) return;
    if (listReadyForRef.current !== hh.id) return;
    {
      // The details' queued removals (E23 / E25): independent of the trip; each replays once on its own list.
      if (Object.keys(rmQ()).length) await sendQueuedRemovals();
      // The trip the queued Wrap up closes starts at its first queued check; the next trip at its own (R3).
      const entries0 = checkQueueRef.current.entries;
      const wrap0 = currentWrap(hh.id);
      const [pre, post] = wrap0 ? splitAtTaps(entries0, [wrap0.tapAt]) : [Object.keys(entries0), []];
      const subset = (ids) => Object.fromEntries(ids.map((id) => [id, entries0[id]]));
      // The event rows' queued checks join the host's trip (E5), so they count toward when it started too.
      const ev0 = evQ();
      const [evPre, evPost] = wrap0 ? splitAtTaps(ev0, [wrap0.tapAt]) : [Object.keys(ev0), []];
      const evSubset = (ids) => Object.fromEntries(ids.map((id) => [id, ev0[id]]));
      const tripBefore = earliestCheckTap({ ...subset(pre), ...evSubset(evPre) });
      const tripAfter = earliestCheckTap({ ...subset(post), ...evSubset(evPost) });
      let wrapLanded = !wrap0;
      // Each pass replays one boundary or stops; the bound only guards against a loop that can't happen.
      for (let pass = 0; pass < 100; pass++) {
        const { send, boundary } = planFlushStep(checkQueueRef.current.entries, landings(), currentWrap(hh.id));
        // The trip after a queued Wrap up starts at its own first check; with no Wrap up queued there is one
        // trip, and it starts at the first queued check of all (R3). (wrapLanded starts true when there is
        // no Wrap up, and `post` is then empty: keying on wrapLanded alone opened that trip at the reconnect.)
        const tripStart = wrap0 && wrapLanded ? tripAfter : tripBefore;
        const sent = await sendQueuedChecks(send, tripStart);
        // The event checks of the same stretch: everything before a queued Wrap up goes before it (it ends the trip).
        const evSent = await sendQueuedEventChecks(boundary ? boundary.tapAt : null, tripStart);
        if (!boundary) return;
        // Every check before the boundary has to have landed (or been dropped) before it goes.
        if (!sent || !evSent || send.some((id) => checkQueueRef.current.entries[id])) return;
        if (boundary.kind === "wrap") {
          if (!(await replayQueuedWrap(boundary.wrap))) return;
          wrapLanded = true;
        } else if (!(await replayAskLanding(boundary.entry))) {
          return;
        }
      }
    }
  }

  // The places left with a Wrap up on its way: finished from this phone's storage (lib/wrapReplay replayPlace), without
  // touching what the open place shows.
  async function flushWaitingPlaces() {
    const db = supabaseRef.current;
    const clerk = clerkIdLiveRef.current;
    const nameOf = (id) => (myHouseholdsRef.current.find((h) => h.id === id)?.name || "your other place");
    for (const householdId of waitingPlaces(clerk)) {
      const parked = () => householdRef.current?.id !== householdId && checkQueueRef.current.householdId !== householdId && !!internalUserIdRef.current;
      if (!parked()) continue;
      const over = () => { const w = wrapOver(clerk, householdId); return !!w && !w.own; };
      let tapPlaces = [householdId];
      await replayPlace(db, {
        clerkId: clerk, householdId, me: internalUserIdRef.current, parked, covered: over,
        busy: (id) => checkChainRef.current.pending(id) || eventChecksInFlightRef.current.has(id),
        settled: async (wrap) => { tapPlaces = wrapPlaces(householdId, wrap); return readyToClose(householdId, wrap); },
        sendLanding: async (entry) => {
          if (entry.kind) return sendHeldOnce(db, householdId, entry, (sent) => writeHeldAdds(clerk, householdId, readHeldAdds(clerk, householdId).map((e) => (e.runId === sent.runId ? sent : e))));
          const { error, timedOut } = await callLandAskPicks(db, householdId, entry.askId, entry.ids, entry.runId, entry.tapAt);
          if (!error && !timedOut) return { ok: true };
          return askSendIsTransient(error, { timedOut, offline: offlineRef.current }) ? { transient: true } : { refused: error };
        },
        onLanded: (wrap, out) => tapsOf(wrap).forEach((at) => tripTotals.land(householdId, at, closedCycles(wrap), out.newCycleId)),
        onRefused: (err, wrap) => {
          tapsOf(wrap).forEach((at) => tripTotals.unwrap(householdId, at));
          noteWrapped(tapPlaces, null);
          console.error("wrap up refused (another place):", err?.message || err);
          if (!isGone(err)) setError(`Could not wrap up the trip at ${nameOf(householdId)}`);
        },
        onLandingFailed: (entry) => { if (entry.kind) setError(`Could not add ${heldName(entry)} at ${nameOf(householdId)}. Add it again there.`); },
      });
    }
  }

  // Before a trip closes: the history entries of its checks (at most HISTORY_WAIT_MS after each check landed, U11) and a
  // quantity change still on its way (at most 10 s after the tap). The checks themselves are waited for by the flush.
  async function readyToClose(householdId, wrap) {
    await new Promise((resolve) => setTimeout(resolve, 0));   // a check that just landed is about to write its entry
    const history = [...historyRef.current].filter((h) => h.hhId === householdId);
    await Promise.all(history.map((h) => atMost(h.p, h.at + HISTORY_WAIT_MS - Date.now())));
    const moving = [...qtyCtxRef.current.entries()].some(([key, ctx]) => ctx.hhId === householdId && ctx.tapAt <= Date.parse(wrap.tapAt) && qtyQueueRef.current.busy(key));
    if (moving && Date.now() - Date.parse(wrap.tapAt) < 10000) { setTimeout(flushSoon, 300); return false; }
    return true;
  }

  // THE ONE SEND of a held add or meal (U14). Marked sent first: the server can't recognise a repeat. When the answer is
  // lost, the list is read once: there → it landed; not there, or no answer again → refused, and the caller says so.
  async function sendHeldOnce(db, householdId, entry, saveSent) {
    let err = null;
    if (!entry.sent) {
      saveSent({ ...entry, sent: true });
      try {
        const res = await sendHeld(db, householdId, entry);
        if (!res.error) return { ok: true, data: res.data };
        err = res.error;
      } catch (e) { err = e; }
      if (!isTransient(err)) return { refused: err };
    }
    try {
      const { data, error } = await db.from("list_items").select("catalog_item_id").eq("household_id", householdId).in("catalog_item_id", entry.ids).eq("status", "pending").is("deleted_at", null);
      if (!error && entry.ids.every((cid) => (data || []).some((x) => x.catalog_item_id === cid))) return { ok: true, data: null };
    } catch (e) { /* no answer: said as a failure below */ }
    return { refused: err || new Error("no answer") };
  }

  // Sign-out (U5): finish what waits first, for at most ms. Resolves at once when nothing waits.
  const finishWrapUps = useCallback(async (ms = 3000) => {
    const until = Date.now() + ms;
    while ((waitingPlaces(clerkIdLiveRef.current).length || tripTotals.waiting()) && Date.now() < until) {
      flushQueuedChecksRef.current?.();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One queued Ask landing (D4, D5). Resolves true when the flush can move past it: it landed (the list read
  // after it is in, its held checks re-keyed), or the server refused it and it was dropped. False keeps it
  // queued (no signal) and stops the flush.
  async function replayAskLanding(entry) {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return false;
    if (entry.kind && !entry.landed) {
      const a = askQueueRef.current;
      const put = (e) => { a.list = a.list.map((x) => (x.runId === e.runId ? e : x)); persistAskQueue(); publishAskQueue(); };
      const before = entry.kind === "meal" ? placementsRef.current[entry.mealId] : null;
      const res = await sendHeldOnce(db, hh.id, entry, put);
      if (askQueueRef.current !== a) return false;   // switched meanwhile
      if (!res.ok) { dropAskLanding(entry, res.refused); setError(`Could not add ${heldName(entry)}. Add it again.`); return true; }
      reportSuccess();
      put({ ...entry, sent: true, landed: true, landedSeq: listReadSeqRef.current });
      if (entry.kind === "meal") await placeLandedMeals(db, hh, [{ mealId: entry.mealId, count: entry.items.length, before }]);
      else if (isListEntry(res.data)) {
        const it = entry.items[0];
        emitItemAdded({ cid: it.id, hhId: hh.id, categoryName: it.category, catalogItem: catalogRef.current[it.name] || {}, source: entry.source, door: entry.door });
      }
    } else if (!entry.landed) {
      const { data, error, timedOut } = await callLandAskPicks(db, hh.id, entry.askId, entry.ids, entry.runId, entry.tapAt);
      if (error || timedOut) {
        if (askSendIsTransient(error, { timedOut, offline: offlineRef.current })) {
          if (!isOfflineSkip(error)) reportTransientFailure();
          return false;
        }
        dropAskLanding(entry, error);
        return true;
      }
      reportSuccess();
      // D2: ask_completed once, now, with the server's count (a repeat of a run that already landed returns
      // its first count, 089).
      try {
        tracer.startSpan("ask_completed", { attributes: askCompletedAttributes(typeof data === "number" ? data : 0, entry.style) }).end();
      } catch (e) {
        console.warn("[rum] ask_completed event failed:", e);
      }
      const a = askQueueRef.current;
      a.list = a.list.map((e) => (e.runId === entry.runId ? { ...e, landed: true, landedSeq: listReadSeqRef.current } : e));
      persistAskQueue();
      publishAskQueue();
    }
    // The list read after the landing: the overlay retires on it (D3), and the new rows have their ids.
    if (!(await readListFresh(db, hh.id))) return false;
    const q = checkQueueRef.current;
    const idOfCid = (cid) => listRowsRef.current.find((r) => r.catalogItemId === cid)?.id || null;
    const { entries, moved, dropped } = rekeySynth(q.entries, entry.runId, idOfCid);
    if (moved.length || dropped.length) {
      q.entries = entries;
      if (entry.kind && moved.length) {
        const { data: stamps } = await db.from("list_items").select("id, status_changed_at").in("id", moved.map(([, to]) => to));
        q.entries = restampAfter(entries, Object.fromEntries((stamps || []).map((x) => [x.id, x.status_changed_at])));
      }
      persistCheckQueue();
      moved.forEach(([from, to]) => { pendingCheckRef.current.delete(from); pendingCheckRef.current.add(to); touchCheck(to); });
      dropped.forEach((k) => pendingCheckRef.current.delete(k));
      setChecked((prev) => {
        const next = { ...prev };
        moved.forEach(([from, to]) => { delete next[from]; next[to] = entries[to].want; });
        dropped.forEach((k) => { delete next[k]; });
        return next;
      });
      publishQueuedChecks();
    }
    const a = askQueueRef.current;
    a.list = a.list.filter((e) => e.runId !== entry.runId);
    persistAskQueue();
    publishAskQueue();
    return true;
  }

  // D5: the server refused a replay (42501 no longer a member, P0002 an ask deleted too long ago, and so on).
  // Drop it, and the checks held against its overlay rows with it, and say nothing (C3); the event has the
  // code only.
  function dropAskLanding(entry, err) {
    console.warn("[ask] queued landing dropped:", err?.code || "unknown");
    if (!entry.kind) emitAskEvent("ask_land_dropped", err);
    const a = askQueueRef.current;
    a.list = a.list.filter((e) => e.runId !== entry.runId);
    persistAskQueue();
    publishAskQueue();
    const q = checkQueueRef.current;
    const keys = synthKeysOf(q.entries, entry.runId);
    if (keys.length) {
      const next = { ...q.entries };
      keys.forEach((k) => { delete next[k]; pendingCheckRef.current.delete(k); });
      q.entries = next;
      persistCheckQueue();
      setChecked((prev) => { const n = { ...prev }; keys.forEach((k) => { delete n[k]; }); return n; });
      publishQueuedChecks();
    }
  }

  // A list read that STARTS now (one already in flight began too early to count). Resolves true once a read
  // started after this call has been applied.
  async function readListFresh(db, householdId) {
    const start = listReadSeqRef.current;
    for (let i = 0; i < 100 && loadingListRef.current; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    await loadListItems(db, householdId);
    return appliedReadRef.current > start;
  }

  // One batch of queued checks, then their events in tap order. A row with a write already in flight is
  // left to it (as slice 1); the batch then resolves false, so a queued Wrap up doesn't run ahead of it.
  async function sendQueuedChecks(ids, tripStartedAt) {
    const q = checkQueueRef.current;
    const chain = checkChainRef.current;
    const busy = ids.some((id) => chain.pending(id));
    const batch = ids.filter((id) => q.entries[id] && !isSynthKey(id) && !chain.pending(id)).map((id) => ({ id, ...q.entries[id] }));
    if (batch.length === 0) return !busy;
    const results = await Promise.all(batch.map(async (e) => {
      const row = listRowsRef.current.find((r) => r.id === e.id);
      const cid = e.cid || row?.catalogItemId || null;
      const status = await runCheckWrite(e.id, e.want, e.tapAt, { itemName: row?.name ?? null, catalogItemId: cid });
      return { ...e, status, catalogItemId: cid };
    }));
    const confirmed = results
      .filter((r) => (r.status === "bought" || r.status === "pending") && r.catalogItemId)
      .sort((a, b) => Date.parse(a.tapAt) - Date.parse(b.tapAt));
    for (const r of confirmed) {
      // Sequential, so the first one opens (or adopts) the trip and the rest join it.
      // Never longer than HISTORY_WAIT_MS: history must not hold up a trip (U11).
      await atMost(recordListEvent(r.status === "bought" ? "checked" : "unchecked", {
        listItemId: r.id, catalogItemId: r.catalogItemId, occurredAt: r.tapAt, tripStartedAt,
      }), HISTORY_WAIT_MS);
    }
    return !busy;
  }
  const flushQueuedChecksRef = useRef(null);
  flushQueuedChecksRef.current = flushQueuedChecks;
  // Coming back to the app is a flush moment too (a resumed iOS PWA often hears no `online`).
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible" && isPollingOpen()) flushQueuedChecksRef.current(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  // The cached list (slice 1 item 5): signed in, but no list after CACHE_RESTORE_AFTER_MS — the API isn't
  // answering (a reload on weak signal; bootstrap, the households read or the list itself is holding).
  // Show this person's last-loaded list for their remembered place, with the queue on top. The real
  // load carries on underneath and replaces it the moment it lands.
  useEffect(() => {
    if (!sessionLive || !clerkId || householdReady) return undefined;
    const t = setTimeout(() => {
      if (restoredFromCacheRef.current) return;
      // The place being loaded, else the one remembered on this phone (written on a switch), else the
      // place this person's cached list is for.
      let hhId = householdRef.current?.id || null;
      if (!hhId) { try { hhId = window.localStorage.getItem(activeKeyFor(clerkId)); } catch (e) { hhId = null; } }
      if (!hhId || !readListCache(clerkId, hhId)) hhId = cachedHouseholdFor(clerkId) || hhId;
      if (hhId) restoreListFromCache(clerkId, hhId);
    }, CACHE_RESTORE_AFTER_MS);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionLive, clerkId, householdReady]);

  const clearAll = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return;

    setQuantities({});
    setChecked({});

    try {
      const { error: clearErr } = await db
        .from("list_items")
        .update({ deleted_at: new Date().toISOString() })
        .eq("household_id", hh.id)
        .is("deleted_at", null);
      if (clearErr) throw clearErr;
    } catch (err) {
      console.error("clearAll error:", err.message);
      setError(`Could not clear list: ${err.message}`);
      await loadListItems(db, hh.id);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─────────────────────────────────────────────────────────────
  // PROVISION CYCLES & SESSIONS
  // ─────────────────────────────────────────────────────────────

  const openCycle = useCallback(async (type = "planned") => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return null;

    // Don't open a second cycle if one is already active
    if (activeCycleRef.current) return activeCycleRef.current;

    const cycle = await ensureOpenCycle(type);
    if (!cycle) { setError("Could not open cycle"); return null; }
    return cycle;
  }, [ensureOpenCycle]);

  // `silent` — the in-store event path (recordListEvent) starts the session as
  // a side effect of a check that already succeeded; a failure there is logged,
  // never toasted (D12: telemetry may not slow or interrupt shopping).
  const startSession = useCallback(async ({ silent = false, startedAt = null } = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return null;

    // Ensure there's an active cycle — create one if not
    let cycle = activeCycleRef.current;
    if (!cycle) cycle = await openCycle("planned");
    if (!cycle) return null;

    // Don't create a duplicate session for this user in this cycle
    if (activeSessionRef.current) return activeSessionRef.current;

    // Capture GPS silently (best effort — won't block if denied)
    let gpsLat = null;
    let gpsLng = null;
    if (navigator.geolocation) {
      try {
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 4000 })
        );
        gpsLat = pos.coords.latitude;
        gpsLng = pos.coords.longitude;
      } catch {
        // GPS denied or timed out — that's fine, continue without it
      }
    }

    const { data: newSession, error: sessionErr } = await db
      .from("shopping_sessions")
      .insert({
        household_id: hh.id,
        cycle_id: cycle.id,
        user_id: internalUserIdRef.current,
        gps_lat: gpsLat,
        gps_lng: gpsLng,
        // R3: backdated to the first queued offline tap; never into the future (a phone clock ahead).
        ...(startedAt && Date.parse(startedAt) < Date.now() ? { started_at: startedAt } : {}),
      })
      .select()
      .single();

    if (sessionErr) {
      if (silent) console.warn("startSession:", sessionErr.message);
      else setError(`Could not start session: ${sessionErr.message}`);
      return null;
    }
    setActiveSession(newSession);
    activeSessionRef.current = newSession;
    eventSeqRef.current = 0;
    return newSession;
  }, [openCycle]);

  // ── In-store session lifecycle (SPEC_shop_lens_instore_capture.md) ──
  // Sessions are PER PERSON (D10). Expiry is 8h without Wrap up, checked
  // client-side on Shop mount and on each in-store action (D11) — there is no
  // cron. Only the caller's own session is ever ended here: a partner's stale
  // row is theirs (and 032's sessions_update_own would reject the write anyway).
  const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
  const isStaleSession = (s) => !!s && (Date.now() - new Date(s.started_at).getTime()) > SESSION_MAX_AGE_MS;

  async function endSessionRow(db, sessionId, endedAt = null) {
    const { error: endErr } = await db
      .from("shopping_sessions")
      .update({ ended_at: endedAt || new Date().toISOString() })
      .eq("id", sessionId)
      .is("ended_at", null);
    if (endErr) console.warn("endSession:", endErr.message);
  }

  // Reads the household's OPEN sessions: mine (adopted as activeSession, or
  // ended if stale, or if its list was wrapped up by someone else) and the first non-stale partner's (its store becomes the
  // prompt's first chip). Also refreshes the store-name suggestions. This is the
  // first code path that ever READS shopping_sessions from a client — the 032
  // policies were verified by inspection only until this shipped.
  async function loadSessions(db, householdId, { withStores = true } = {}) {
    const me = internalUserIdRef.current;
    const { data: open, error: openErr } = await db
      .from("shopping_sessions")
      .select(OPEN_TRIP_SELECT)
      .eq("household_id", householdId)
      .is("ended_at", null)
      .order("started_at", { ascending: false });
    if (openErr) { console.warn("loadSessions:", openErr.message); setSessionsReadFor(householdId); return; }
    // A Wrap up on its way: that trip is over here, though its session is still open on the server until it lands.
    const w = currentWrap(householdId);
    const covered = (s) => !!w && (s.id === w.sessionId || Date.parse(s.started_at) <= Date.parse(w.tapAt));
    const { mine, partner, ends, moved } = sortOpenTrips(open, { me, isStale: isStaleSession, covered });
    for (const e of ends) await endSessionRow(db, e.session.id, e.endedAt);
    // This phone may still hold the closed list: the next trip starts on the one that is open now, and a trip that goes on
    // after its list was wrapped up goes on there.
    const closed = [...ends.filter((e) => e.endedAt).map((e) => e.session), ...(moved ? [mine] : [])];
    if (householdRef.current?.id === householdId && closed.some((s) => s.cycle_id === activeCycleRef.current?.id)) await loadActiveCycle(db, householdId);
    if (moved && householdRef.current?.id === householdId && activeCycleRef.current && activeCycleRef.current.id !== mine.cycle_id) {
      const { error: moveErr } = await db.from("shopping_sessions").update({ cycle_id: activeCycleRef.current.id }).eq("id", mine.id).is("ended_at", null);
      if (moveErr) console.warn("loadSessions move:", moveErr.message);
      else mine.cycle_id = activeCycleRef.current.id;
    }
    setActiveSession(mine && covered(mine) ? null : mine);
    activeSessionRef.current = mine;
    setPartnerSession(partner);
    setSessionsReadFor(householdId);
    if (!withStores) return;

    const { data: named, error: namedErr } = await db
      .from("shopping_sessions")
      .select("store_name_raw, started_at")
      .eq("household_id", householdId)
      .not("store_name_raw", "is", null)
      .order("started_at", { ascending: false })
      .limit(50);
    if (namedErr) { console.warn("loadSessions stores:", namedErr.message); return; }
    const seen = new Set();
    const names = [];
    (named || []).forEach(r => {
      const n = (r.store_name_raw || "").trim();
      if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); names.push(n); }
    });
    setStoreSuggestions(names);
  }

  const refreshSessions = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !internalUserIdRef.current) return;
    await loadSessions(db, hh.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The session for the current in-store action. Re-reads the household's
  // OPEN sessions on every action (one indexed select per tap): the D11 expiry
  // check then runs against started_at as the database holds it, not a cached
  // copy; a session this person opened on another device is adopted rather
  // than duplicated; and the partner's CURRENT store lands in the prompt.
  // loadSessions ends a stale own session itself, so what remains is either a
  // fresh session or none. Serialized through sessionStartingRef so two quick
  // taps cannot open two sessions during the GPS wait.
  // `startedAt` (R3, offline check-off): a trip whose first checks were queued offline starts at the first
  // queued tap, not at the reconnect. Only used when a NEW session is opened here.
  // `adoptOnly` (SPEC_one_list R5): return this person's open session or null, NEVER start one. An add
  // passes it, so an add at home can't open a trip even when this phone's activeSession is stale (wrapped
  // up on another phone, or past the 8 h expiry). The logic lives in lib/tripSession (tested there).
  // `tapAt`: when a check was tapped, so one tapped before someone else's Wrap up is logged on the trip it was part of
  // (earlierTrip), and doesn't open a new one when this phone is back online.
  const ensureSession = useCallback(async ({ silent = false, startedAt = null, adoptOnly = false, tapAt = null } = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    return ensureTripSession({
      starting: sessionStartingRef,
      reload: () => loadSessions(db, hh.id, { withStores: false }),
      current: () => activeSessionRef.current,
      earlier: () => earlierTrip(db, { householdId: hh.id, me: internalUserIdRef.current, tapAt, startAt: startedAt }),
      start: (startAt) => startSession({ silent, startedAt: startAt || startedAt }),
      adoptOnly,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startSession]);

  // Writes store_name_raw on the caller's OWN open session (032:
  // sessions_update_own). Reads the row back rather than trusting the 2xx —
  // a write no policy admits matches zero rows and raises no error (041).
  //
  // 054 (SPEC_store_identity.md): the store is IDENTIFIED through resolve_store,
  // the only write path to stores / known_stores. It returns the household's
  // known_stores.id, which becomes shopping_sessions.store_id (session → link →
  // store, D2). The session's own captured GPS rides along; with none, the
  // resolver matches this household's history only. Identify, never describe:
  // no new UI, the prompt's copy and chips are untouched. Resolution never
  // blocks the shopper — on any failure the raw name is still written and the
  // trip is simply unanchored (053's Anchored leg reads no_store).
  const setSessionStore = useCallback(async (name) => {
    const db = supabaseRef.current;
    const cur = activeSessionRef.current;
    const clean = (name || "").trim();
    if (!db || !cur || !clean) return false;
    let storeId = null;
    try {
      const { data: resolved, error: resolveErr } = await db.rpc("resolve_store", {
        p_household_id: cur.household_id,
        p_name_raw: clean,
        p_lat: cur.gps_lat ?? null,
        p_lng: cur.gps_lng ?? null,
      });
      if (resolveErr) console.warn("resolve_store:", resolveErr.message);
      else storeId = resolved || null;
    } catch (e) {
      console.warn("resolve_store:", e?.message || e);
    }
    const patch = storeId ? { store_name_raw: clean, store_id: storeId } : { store_name_raw: clean };
    const { data, error: storeErr } = await db
      .from("shopping_sessions")
      .update(patch)
      .eq("id", cur.id)
      .select("id, household_id, cycle_id, user_id, store_id, store_name_raw, started_at, ended_at, gps_lat, gps_lng")
      .maybeSingle();
    if (storeErr || !data) {
      console.warn("setSessionStore:", storeErr?.message || "no row updated");
      return false;
    }
    setActiveSession(data);
    activeSessionRef.current = data;
    setStoreSuggestions(prev => [clean, ...prev.filter(n => n.toLowerCase() !== clean.toLowerCase())]);
    return true;
  }, []);

  // Best-effort event write (D12). Called AFTER the primary write has
  // committed; never awaited by the tap; never toasts. Starts the session on
  // the first in-store action of a trip (silently — a session failure must not
  // surface as a check failure). Against a database without 046 the insert
  // errors and is logged, nothing more.
  // occurredAt / tripStartedAt (offline check-off): a queued check is logged when the server confirms it,
  // with its TAP time as created_at, and a trip it opens starts at the first queued tap (R3).
  // adoptOnly (SPEC_one_list R5, the added_in_store path): join this person's open session, never start
  // one; with none open, NO event is written. Resolves to the session the event was written under, or
  // null (none adopted, no row written, or a failure) — the caller's "was this during a trip?".
  // A Wrap up waits for these (U11, historyRef). A check made before a Wrap up that is still on its way is logged at its
  // tap, on a trip that started no later; one whose place has been left is logged on its own place (U5).
  const writeListEvent = useCallback(async (eventType, { listItemId = null, catalogItemId, occurredAt = null, tripStartedAt = null, adoptOnly = false } = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !catalogItemId || !internalUserIdRef.current) return null;
    const tap = listItemId && !adoptOnly && !occurredAt ? lastCheckTapRef.current.get(listItemId) : null;
    if (tap && tap.hhId !== hh.id) {
      await logPlaceEvent(db, { householdId: tap.hhId, me: internalUserIdRef.current, listItemId, catalogItemId, status: eventType === "checked" ? "bought" : "pending", tapAt: tap.tapAt, sessionId: readWrap(clerkIdLiveRef.current, tap.hhId)?.sessionId || null });
      return null;
    }
    const wrap = currentWrap(hh.id);
    if (wrap && adoptOnly) return null;   // an add after the tap is not "during the trip"
    if (wrap && tap && Date.parse(tap.tapAt) <= Date.parse(wrap.tapAt)) { occurredAt = tap.tapAt; tripStartedAt = tripStartedAt || tap.tapAt; }
    try {
      const session = await ensureSession({ silent: true, startedAt: tripStartedAt, adoptOnly, tapAt: occurredAt || tap?.tapAt || null });
      if (adoptOnly && !session) return null;
      eventSeqRef.current += 1;
      const { error: evErr } = await db
        .from("list_item_events")
        .insert({
          household_id: hh.id,
          list_item_id: listItemId,
          catalog_item_id: catalogItemId,
          user_id: internalUserIdRef.current,
          session_id: session?.id || null,
          cycle_id: activeCycleRef.current?.id || session?.cycle_id || null,
          event_type: eventType,
          sequence: eventSeqRef.current,
          ...(occurredAt ? { created_at: occurredAt } : {}),
        });
      if (evErr) { console.warn(`list_item_events ${eventType}:`, evErr.message); return null; }
      return session || null;
    } catch (err) {
      console.warn(`list_item_events ${eventType}:`, err?.message || err);
      return null;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ensureSession]);
  const trackHistory = (hhId, p) => {
    const h = { hhId, at: Date.now(), p };
    historyRef.current.add(h);
    const done = () => { historyRef.current.delete(h); };
    p.then(done, done);
    return p;
  };
  const recordListEvent = useCallback((eventType, args = {}) => {
    const hhId = lastCheckTapRef.current.get(args.listItemId)?.hhId || householdRef.current?.id || null;
    return trackHistory(hhId, writeListEvent(eventType, args));
  }, [writeListEvent]);

  // E5: an event row checked in the host's combined view lands on its OWN list (household_id = the event, the
  // event's open cycle) and joins the host's trip (the host's session_id: Part A #10, one trip, plain FKs).
  // OFFLINE (2026-12-06, Dan's walk): a check that can't reach the server waits in the event queue, exactly as a home
  // row's does (the calm rules unchanged: the row keeps its intent, a small dot, no rollback), with its tap time and
  // the host's trip as it stood at the tap; the flush replays it in tap order on the row's own household_id.
  // Resolves to the committed status, null on no change, "queued" when it waits on this phone, false when refused.
  async function sendEventCheck(listItemId, hhId, to, tapAt) {
    const db = supabaseRef.current;
    if (!db) return { queued: true };
    if (typeof navigator !== "undefined" && navigator.onLine === false) return { queued: true };
    try {
      // Conditional like a home check (088): only onto a row not already there, and only if its check hasn't
      // changed since the tap (a check from another phone after this tap wins).
      const { data: rows, error } = await db
        .from("list_items")
        .update({ status: to, status_changed_at: tapAt })
        .eq("id", listItemId)
        .eq("household_id", hhId)
        .is("deleted_at", null)
        .neq("status", to)
        .lt("status_changed_at", tapAt)
        .select("status");
      if (error) throw error;
      return { status: rows && rows.length ? rows[0].status : null };
    } catch (err) {
      if (isOfflineSkip(err) || classifyFetchError(err) === "transient") return { queued: true, transient: !isOfflineSkip(err) };
      return { refused: err };
    }
  }

  // The event row's list_item_events row: on the event's own list and open cycle, on the host's trip — the session
  // captured at the tap when there was one, else the host's trip now (opened at the first queued tap, R3).
  async function logEventCheck({ listItemId, hhId, catalogItemId, status, sessionId = null, occurredAt = null, tripStartedAt = null }) {
    const db = supabaseRef.current;
    if (!db || !internalUserIdRef.current) return;
    try {
      const sid = sessionId || (await ensureSession({ silent: true, startedAt: tripStartedAt, tapAt: occurredAt }))?.id || null;
      const { data: cyc } = await db
        .from("provision_cycles").select("id").eq("household_id", hhId).is("closed_at", null)
        .order("started_at", { ascending: false }).limit(1);
      eventSeqRef.current += 1;
      const { error: evErr } = await db.from("list_item_events").insert({
        household_id: hhId, list_item_id: listItemId, catalog_item_id: catalogItemId,
        user_id: internalUserIdRef.current, session_id: sid, cycle_id: cyc?.[0]?.id || null,
        event_type: status === "bought" ? "checked" : "unchecked", sequence: eventSeqRef.current,
        ...(occurredAt ? { created_at: occurredAt } : {}),
      });
      if (evErr) console.warn("list_item_events (event row):", evErr.message);
    } catch (err) {
      console.warn("list_item_events (event row):", err?.message || err);
    }
  }

  const toggleEventChecked = useCallback(async (listItemId, toWanted) => {
    const db = supabaseRef.current;
    const row = eventRowsRef.current.find((r) => r.id === listItemId);
    if (!db || !row || !internalUserIdRef.current) return false;
    const to = toWanted || (row.status === "bought" ? "pending" : "bought");
    if (row.status === to) return null;
    const tapAt = new Date().toISOString();
    const sess = activeSessionRef.current?.id || null;   // the host's trip at the tap
    const flip = (status) => {
      eventRowsRef.current = eventRowsRef.current.map((r) => (r.id === listItemId ? { ...r, status } : r));
      setEventRows(eventRowsRef.current);
    };
    eventCheckPendingRef.current.set(listItemId, to);
    flip(to);
    if (to === "bought") checkedHereRef.current.add(listItemId);
    if (to === "bought" && householdRef.current) tripTotals.nextTrip(householdRef.current.id);
    const q = eventQueueRef.current;
    // A row with a change already waiting queues behind it (one row's changes land in order, never beside it).
    // After a Wrap up that hasn't landed it waits too: it is the next trip's.
    const waits = !!q.entries[listItemId] || !!(householdRef.current && currentWrap(householdRef.current.id));
    const flight = { hh: row.householdId, want: to === "bought", tapAt, cid: row.catalogItemId, sess };
    if (!waits) eventChecksInFlightRef.current.set(listItemId, flight);
    const res = waits ? { queued: true } : await sendEventCheck(listItemId, row.householdId, to, tapAt);
    if (eventChecksInFlightRef.current.get(listItemId) === flight) eventChecksInFlightRef.current.delete(listItemId);
    if (!waits && waitingPlaces(clerkIdLiveRef.current).length) flushSoon();
    if (!res.queued && eventQueueRef.current === q && q.entries[listItemId]) {   // a Wrap up had taken it into the queue
      q.entries = settleEntry(q.entries, listItemId, tapAt);
      persistEventQueue(); publishQueuedChecks();
    }
    if (res.queued && q.householdId && q.householdId === householdRef.current?.id) {
      const synced = syncedStatus(listItemId, landedChecksRef.current, eventServerStatusRef.current.has(listItemId) ? eventServerStatusRef.current.get(listItemId) === "bought" : null);
      q.entries = putEventEntry(q.entries, listItemId, to === "bought", tapAt, synced, { hh: row.householdId, cid: row.catalogItemId, sess });
      persistEventQueue();
      if (!q.entries[listItemId]) eventCheckPendingRef.current.delete(listItemId);   // the change cancelled itself out
      publishQueuedChecks();
      if (res.transient) reportTransientFailure();
      return "queued";
    }
    if (!res.queued && !res.refused) noteLanded(landedChecksRef.current, listItemId, res.status || to, !!res.status, listReadSeqRef.current);
    // A newer tap on this row, on its way or waiting, keeps its own hold.
    const newer = eventChecksInFlightRef.current.has(listItemId) || !!q.entries[listItemId];
    if (!newer) eventCheckPendingRef.current.delete(listItemId);
    if (res.queued || res.refused) {
      console.warn("toggleEventChecked failed:", res.refused?.message || "no signal");
      if (!newer) flip(row.status);
      return false;
    }
    reportSuccess();
    if (!res.status) return null;
    await trackHistory(q.householdId, logEventCheck({ listItemId, hhId: row.householdId, catalogItemId: row.catalogItemId, status: res.status, sessionId: sess || currentWrap(q.householdId)?.sessionId || null, tripStartedAt: tapAt, occurredAt: tapAt }));
    return res.status;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ensureSession]);

  // E23: a split stepper on a merged row in the host's All changes only its own list's row — here an event's, by its
  // delta on its own household_id (adjust_list_item_quantity, 085: the server applies the delta to the current value,
  // so a guest's change meanwhile is never overwritten). Never below 1 (taking an item off a list is that list's own
  // remove). The number moves at once; a failed write puts it back.
  const adjustEventQty = useCallback(async (listItemId, delta) => {
    const db = supabaseRef.current;
    const row = eventRowsRef.current.find((r) => r.id === listItemId);
    if (!db || !row || !delta) return false;
    const next = Math.max(1, (row.quantity || 0) + delta);
    const step = next - (row.quantity || 0);
    if (!step) return null;
    const set = (fn) => {
      eventRowsRef.current = eventRowsRef.current.map((r) => (r.id === listItemId ? { ...r, quantity: fn(r.quantity || 0) } : r));
      setEventRows(eventRowsRef.current);
    };
    set((q) => q + step);
    eventQtyPendingRef.current.set(listItemId, { q: next, after: null });
    const { error: adjErr } = await db.rpc("adjust_list_item_quantity", {
      p_household_id: row.householdId, p_catalog_item_id: row.catalogItemId, p_delta: step, p_price_per_unit: null,
    });
    const cur = eventRowsRef.current.find((r) => r.id === listItemId);
    if (adjErr) {
      console.warn("adjustEventQty failed:", adjErr.message);
      set((q) => q - step);
      eventQtyPendingRef.current.delete(listItemId);
      return false;
    }
    eventQtyPendingRef.current.set(listItemId, { q: cur ? cur.quantity : next, after: listReadSeqRef.current });
    reportSuccess();
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // E23 / E25 (prompt c52f7c3): the item details on the host's list remove rows — a line taken to 0 (on close) or
  // Remove (every line). Each row goes through its own list's remove — the soft delete removeFromList makes on the
  // home list and on an event's own list, here by the row's id on its own household_id (a no-op when it is already
  // gone; its contributors kept, so an Undo puts back who added it). Off the screen at once; a removal
  // that can't reach the server waits in the removal queue and replays once (flushQueuedChecks). Resolves to one
  // record per row, for undoListRemoval.
  const persistRemoveQueue = () => { const q = removeQueueRef.current; writeRemoveQueue(q.clerkId, q.householdId, q.entries); };
  async function sendRemoval(id, hhId) {
    const db = supabaseRef.current;
    if (!db) return { queued: true };
    if (typeof navigator !== "undefined" && navigator.onLine === false) return { queued: true };
    try {
      const { error: rmErr } = await db.from("list_items").update({ deleted_at: new Date().toISOString() })
        .eq("id", id).eq("household_id", hhId).is("deleted_at", null);
      if (rmErr) throw rmErr;
      return { ok: true };
    } catch (err) {
      if (isOfflineSkip(err) || classifyFetchError(err) === "transient") return { queued: true, transient: !isOfflineSkip(err) };
      return { refused: err };
    }
  }
  // A removal that landed: a home row's hold settles (a read started after it decides), an event row's likewise.
  const settleListRemoval = (r) => {
    if (r.home) {
      settleRemoval(r.hold);
      const ids = r.taken.map((t) => t.id);
      if (ids.length) {
        const without = (prev) => { if (!ids.some((id) => id in prev)) return prev; const n = { ...prev }; ids.forEach((id) => delete n[id]); return n; };
        setQuantities(without);
        setChecked(without);
      }
    } else {
      const e = eventRemovedRef.current.get(r.id);
      if (e) e.after = listReadSeqRef.current;
    }
  };
  // A removal taken back before it reached the server (or refused): the row returns as it was.
  const restoreListRemoval = (r) => {
    if (r.home) { releaseRemoval(r.cid, r.hold); restoreRows(r.taken); return; }
    eventRemovedRef.current.delete(r.id);
    if (r.row && !eventRowsRef.current.some((x) => x.id === r.id)) {
      eventRowsRef.current = [...eventRowsRef.current, r.row];
      setEventRows(eventRowsRef.current);
    }
  };
  const removeListRows = useCallback(async (parts) => {
    const hh = householdRef.current;
    if (!hh || !parts || !parts.length) return [];
    const at = new Date().toISOString();
    const recs = parts.map((p) => {
      const hhId = p.householdId || hh.id;
      const home = hhId === hh.id;
      const r = { id: p.listItemId, hhId, cid: p.catalogItemId, qty: Math.max(1, p.qty || 1), home, hold: null, taken: [], row: null, state: "sending" };
      // p.qty is what an Undo puts back (the sheet passes a zeroed line's number from when it opened).
      if (home) {
        r.hold = holdRemoval(hh.id, p.catalogItemId);
        r.taken = dropRowsOf(p.catalogItemId);
        r.hold.taken = r.taken;
      } else {
        r.row = eventRowsRef.current.find((x) => x.id === p.listItemId) || null;
        eventRevivedRef.current.delete(p.listItemId);
        eventRemovedRef.current.set(p.listItemId, { row: r.row, after: null });
        eventRowsRef.current = eventRowsRef.current.filter((x) => x.id !== p.listItemId);
      }
      return r;
    });
    setEventRows(eventRowsRef.current);
    recs.forEach((r) => {
      r.done = (async () => {
        const res = await sendRemoval(r.id, r.hhId);
        if (res.ok) { settleListRemoval(r); r.state = "sent"; reportSuccess(); return; }
        const q = removeQueueRef.current;
        if (res.queued && q.householdId === hh.id) {
          // Waits on this phone, off screen (a busy hold / eventRemovedRef), and replays once on its own list.
          q.entries = { ...q.entries, [r.id]: { hh: r.hhId, cid: r.cid, qty: r.qty, at } };
          persistRemoveQueue();
          r.state = "queued";
          if (res.transient) reportTransientFailure();
          return;
        }
        console.warn("removeListRows refused:", res.refused?.message || "no queue");
        restoreListRemoval(r);
        r.state = "refused";
        if (res.refused) setError(`Could not remove item: ${res.refused.message}`);
      })();
    });
    return recs;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Undo on the removal toast: each row back with its quantity and who added it. One still waiting on this phone is
  // simply taken out of the queue (nothing reached the server); one that landed is un-deleted — the same row, by its
  // id on its own household_id, at its quantity — only while it is still removed (re-added meanwhile, it is left).
  const undoListRemoval = useCallback(async (recs) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !recs || !recs.length) return false;
    let revived = false, ok = true, reload = false;
    for (const r of recs) {
      await r.done;
      if (r.state === "refused" || r.state === "undone") continue;
      const q = removeQueueRef.current;
      if (r.state === "queued" && q.entries[r.id]) {
        const n = { ...q.entries }; delete n[r.id]; q.entries = n;
        persistRemoveQueue();
        restoreListRemoval(r);
        r.state = "undone";
        continue;
      }
      if (!db) { ok = false; continue; }
      // 098 (SPEC_swipe_remove_undo A1): an Undo is not a revive. The server puts the row back exactly as it was —
      // its quantity, "Picked by", its meal links and its check stamp — only for the caller's own remove, within
      // 10 minutes. False: already back, someone else's remove, or too late; the list is read again.
      const { data: back, error: upErr } = await db.rpc("undo_list_removal", {
        p_list_item_id: r.id, p_household_id: r.hhId, p_quantity: r.qty,
      });
      if (upErr || back !== true) {
        console.warn("undoListRemoval:", upErr ? upErr.message : "not put back");
        ok = false;
        if (!upErr) { reload = true; if (r.home) releaseRemoval(r.cid, r.hold); else eventRemovedRef.current.delete(r.id); }
        continue;
      }
      r.state = "undone";
      revived = true;
      if (r.home) releaseRemoval(r.cid, r.hold);
      else {
        eventRemovedRef.current.delete(r.id);
        if (r.row) {
          const back = { ...r.row, quantity: r.qty };
          eventRevivedRef.current.set(r.id, { row: back, after: listReadSeqRef.current });
          eventRowsRef.current = [...eventRowsRef.current.filter((x) => x.id !== r.id), back];
          setEventRows(eventRowsRef.current);
        }
      }
    }
    if ((revived || reload) && db) loadListItems(db, hh.id);
    if (!ok) setError("Could not put it back. Check your connection.");
    return ok;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // THE REMOVAL FLUSH: each queued removal, oldest first, once, on its own household_id. Like a queued check, only
  // onto a row nobody changed after the removal (its updated_at); gone already, it simply settles. False when one
  // couldn't reach the server (it stays queued; the next flush starts there).
  async function sendQueuedRemovals() {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const q = removeQueueRef.current;
    if (!db || !hh || q.householdId !== hh.id) return true;
    const ids = Object.keys(q.entries).sort((a, b) => Date.parse(q.entries[a].at) - Date.parse(q.entries[b].at));
    for (const id of ids) {
      const e = removeQueueRef.current.entries[id];
      if (!e) continue;
      let res;
      try {
        const { data: cur, error: readErr } = await db.from("list_items").select("updated_at,deleted_at").eq("id", id).maybeSingle();
        if (readErr) throw readErr;
        if (!cur || cur.deleted_at) res = { ok: true };
        else if (Date.parse(cur.updated_at) > Date.parse(e.at)) res = { stale: true };
        else res = await sendRemoval(id, e.hh);
      } catch (err) {
        res = (isOfflineSkip(err) || classifyFetchError(err) === "transient") ? { queued: true, transient: !isOfflineSkip(err) } : { refused: err };
      }
      if (res.queued) { if (res.transient) reportTransientFailure(); return false; }
      const cur = removeQueueRef.current;
      const n = { ...cur.entries }; delete n[id]; cur.entries = n;
      persistRemoveQueue();
      if (e.hh === hh.id) { const h = removeHoldRef.current.get(e.cid); if (h && h.busy) settleRemoval(h); }
      else { const ev = eventRemovedRef.current.get(id); if (ev) ev.after = listReadSeqRef.current; }
      if (res.stale) console.warn("[removals] queued removal dropped: the row changed after it");
      else if (res.refused) console.warn("[removals] queued removal dropped:", res.refused?.code || "unknown");
      else reportSuccess();
    }
    return true;
  }

  // THE EVENT FLUSH: the queued event checks tapped at or before `beforeTap` (all of them when null), oldest tap
  // first, each on its own household_id with its tap time; its event on the trip captured at the tap. Runs inside
  // flushQueuedChecks, after the home checks of the same stretch and before a queued Wrap up (which ends the trip).
  // Resolves false when one couldn't reach the server (it stays queued; the next flush starts there).
  async function sendQueuedEventChecks(beforeTap, tripStartedAt) {
    const hh = householdRef.current;
    const q = eventQueueRef.current;
    if (!hh || q.householdId !== hh.id) return true;
    const at = beforeTap ? Date.parse(beforeTap) : Infinity;
    const ids = Object.keys(q.entries)
      .filter((id) => Date.parse(q.entries[id].tapAt) <= at)
      .sort((a, b) => Date.parse(q.entries[a].tapAt) - Date.parse(q.entries[b].tapAt));
    for (const id of ids) {
      const e = eventQueueRef.current.entries[id];
      if (!e) continue;
      if (eventChecksInFlightRef.current.has(id)) return false;   // still being sent: a Wrap up waits for it (U4)
      const to = e.want ? "bought" : "pending";
      const res = await sendEventCheck(id, e.hh, to, e.tapAt);
      if (res.queued) { if (res.transient) reportTransientFailure(); return false; }
      const cur = eventQueueRef.current;
      cur.entries = settleEntry(cur.entries, id, e.tapAt);
      persistEventQueue();
      if (!res.refused) noteLanded(landedChecksRef.current, id, res.status || to, !!res.status, listReadSeqRef.current);
      if (!cur.entries[id]) eventCheckPendingRef.current.delete(id);   // a read that began after this shows the server's row
      publishQueuedChecks();
      if (res.refused) { console.warn("[events] queued check dropped:", res.refused?.code || "unknown"); continue; }
      reportSuccess();
      if (res.status) await atMost(logEventCheck({ listItemId: id, hhId: e.hh, catalogItemId: e.cid || null, status: res.status, sessionId: e.sess || null, occurredAt: e.tapAt, tripStartedAt }), HISTORY_WAIT_MS);
    }
    return true;
  }

  // E5: Wrap up from All closes each list's own cycle. After the host's Wrap up, every event in the view archives its
  // bought rows and carries its pending ones (archive_trip_items / close_cycle on the event, as the host's do).
  // OFFLINE (2026-12-06): when the host's Wrap up was queued (offline, or checks still waiting — C6), the events'
  // close rides it: their bought rows leave the screen now, and the replay closes each event's list right after the
  // host's, once the checks tapped before the Wrap up have landed — what a home's offline Wrap up does.
  // Trip records: the event's own cycle is read first, so its record (best effort, the host's session and tap) is made
  // before the archive empties its cart.
  // ONE WRAP-UP: the host's Wrap up is always on its way when this is called (runWrapUp calls it in the same breath, before
  // the flush can start), so the events only ever join it; lib/wrapReplay closes each list after the home's (U10).
  const wrapUpEvents = useCallback(async (eventIds) => {
    const hh = householdRef.current;
    const wrap = hh ? currentWrap(hh.id) : null;
    if (!wrap || !eventIds || eventIds.length === 0) return true;
    const finished = eventRowsRef.current.filter((r) => eventIds.includes(r.householdId) && r.status === "bought");
    eventRowsRef.current = eventRowsRef.current.filter((r) => !eventIds.includes(r.householdId) || r.status !== "bought");
    setEventRows(eventRowsRef.current);
    // In place, so a flush already holding this Wrap up replays the events with it.
    wrap.eventIds = [...new Set([...(wrap.eventIds || []), ...eventIds])];
    wrap.eventHideIds = [...new Set([...(wrap.eventHideIds || []), ...finished.map((r) => r.id)])];
    wrap.eventHideCids = { ...(wrap.eventHideCids || {}) };
    eventIds.forEach((id) => { wrap.eventHideCids[id] = finished.filter((r) => r.householdId === id).map((r) => r.catalogItemId); });
    saveWrapOf(hh.id, wrap);
    noteWrapped(eventIds, wrap.tapAt);
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Queue a Wrap up (C6). The roll-forward set is named by the rows on screen (ids, not names: the replay
  // can't ask the server which rows were pending at the tap). Resolves true: the trip is over here.
  // eventsOnly: from an event's own pill; the home's list isn't on that screen, so it is left alone (Dan 2026-12-25).
  // trip: what lib/tripTotal keeps of it ({ place, goalC, plannedC, combined, store }), or null with nothing in the cart.
  function queueWrapUp(rollItemNames, eventsOnly = false, trip = null) {
    const hh = householdRef.current;
    const clerk = clerkIdLiveRef.current;
    const waiting = currentWrap(hh.id);
    if (waiting && !waiting.eventsOnly) return true;   // already queued; a second tap changes nothing
    const rows = listRowsRef.current;
    const names = new Set(rollItemNames);
    // Refs, not state: wrapUpTrip is memoized once, so state read here would be the first render's.
    const shown = checkedLiveRef.current;
    const contributors = contributorsLiveRef.current;
    const rollIds = rows.filter((r) => names.has(r.name) && !shown[r.id]).map((r) => r.id);
    const tap = { tapAt: new Date().toISOString(), sessionId: activeSessionRef.current?.id || null };
    const wrap = takeWaitingEvents(eventsOnly ? makeEventsWrap(tap) : makeQueuedWrap({ ...tap, rows, checked: shown, rollIds, quantities: quantitiesLiveRef.current }), waiting);
    setWrapQueue({ clerkId: clerk, householdId: hh.id, wrap });
    if (!eventsOnly) noteWrapped([hh.id], wrap.tapAt);
    tripTotals.wrap(hh.id, trip, { at: wrap.tapAt, cycle: activeCycleRef.current });
    // U4: a check still being sent joins the queue now, with its own tap, so the Wrap up waits for it even if the app is
    // closed meanwhile. Its answer takes it out again; sent twice, the second changes nothing (088).
    const cq = checkQueueRef.current;
    checksInFlightRef.current.forEach((c, id) => { if (c.hhId === hh.id && !cq.entries[id] && !isSynthKey(id)) cq.entries = { ...cq.entries, [id]: { want: c.want, tapAt: c.tapAt, ...(c.cid ? { cid: c.cid } : {}) } }; });
    persistCheckQueue();
    const eq = eventQueueRef.current;
    eventChecksInFlightRef.current.forEach((c, id) => { if (eq.householdId === hh.id && !eq.entries[id]) eq.entries = putEventEntry(eq.entries, id, c.want, c.tapAt, null, { hh: c.hh, cid: c.cid, sess: c.sess }); });
    persistEventQueue();
    setActiveSession(null);
    // Online: go now rather than at the next tick.
    flushSoon();
    if (eventsOnly) return true;   // the home's list stays as it is; wrapUpEvents takes the event's finished rows off
    // The finished trip leaves the screen now (and the cached list, so a reload agrees).
    const kept = hideForWrap(rows, wrap);
    listRowsRef.current = kept;
    setListRows(kept);
    setChecked(Object.fromEntries(kept.map((r) => [r.id, false])));
    setQuantities(Object.fromEntries(kept.map((r) => [r.id, r.quantity])));
    if (clerk) {
      listCacheSigRef.current = listCacheSignature(hh.id, kept, contributors);
      writeListCache(clerk, hh.id, { household: householdRef.current, rows: kept, contributors });
    }
    return true;
  }

  // THE REPLAY (C6; SPEC_one_wrap_up): the server's half, in lib/wrapReplay finishWrap — the session ends at the TAP, the
  // record, the archive and the close, on the one cycle it named. What's carried is every row pending on the server NOW
  // except the ones the person chose not to carry: a partner's add must never be archived by a Wrap up that never saw it.
  // Resolves true once the trip has closed. No signal keeps it queued for the next flush (U3); a refusal drops it with
  // "Could not wrap up trip", and the next read brings the list back as the server has it.
  async function replayQueuedWrap(wrap) {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || currentWrap(hh.id) !== wrap) return false;
    if (!(await readyToClose(hh.id, wrap))) return false;
    if (currentWrap(hh.id) !== wrap) return false;   // switched away meanwhile: it finishes from storage (U5)
    const here = () => householdRef.current?.id === hh.id;
    // Another Wrap up was tapped while this one (an event's) was finishing: storage is the newer one's now.
    const replaced = () => { const w = currentWrap(hh.id); return !!w && w !== wrap; };
    wrappingUpRef.current = hh.id;
    let closed = false;
    try {
      const out = await finishWrap(db, { householdId: hh.id, me: internalUserIdRef.current, wrap, save: (w) => { if (!replaced()) saveWrapOf(hh.id, w); } });
      closed = true;
      landedHideRef.current = { hhId: hh.id, ids: new Set([...(wrap.hideIds || []), ...(wrap.eventHideIds || [])]), after: listReadSeqRef.current };
      tapsOf(wrap).forEach((at) => tripTotals.land(hh.id, at, closedCycles(wrap), out.newCycleId));
      if (!replaced()) clearWrapOf(hh.id);
      out.refused.filter((x) => !isGone(x.err)).forEach((x) => {
        noteWrapped([x.householdId], null);
        setError(`Could not wrap up the trip at ${myHouseholdsRef.current.find((h) => h.id === x.householdId)?.name || "your event"}`);
      });
      if (here()) {
        const s = activeSessionRef.current;
        if (s && (s.id === wrap.sessionId || Date.parse(s.started_at) <= Date.parse(wrap.tapAt))) { setActiveSession(null); activeSessionRef.current = null; }
        if (out.newCycleId === null) { setActiveCycle(null); activeCycleRef.current = null; }
        else await loadActiveCycle(db, hh.id);
      }
      reportSuccess();
    } catch (err) {
      if (!closed) {
        console.error("wrapUpTrip error:", err?.message || err);
        if (isTransient(err)) { reportTransientFailure(); }
        else {
          tapsOf(wrap).forEach((at) => tripTotals.unwrap(hh.id, at));
          if (!replaced()) clearWrapOf(hh.id);
          noteWrapped(wrapPlaces(hh.id, wrap), null);
          if (here()) setError(`Could not wrap up trip: ${err?.message || err}`);
          else if (!isGone(err)) setError(`Could not wrap up the trip at ${hh.name}`);
        }
      }
    } finally {
      wrappingUpRef.current = null;
    }
    // The server's list from here (a poll already in flight still hides the finished trip: loadListItemsInner
    // reads the queued Wrap up as it stood when that poll was sent).
    if (here() && (closed || !currentWrap(hh.id))) await loadListItems(db, hh.id);
    return closed;
  }

  // THE ONE WRAP UP (SPEC_one_wrap_up U1, U2): the trip ends at the tap, online or not. The finished rows leave the
  // screen and the caller says "Trip wrapped" now; the server's half follows on the flush, after every check tapped
  // before it. Resolves true: the trip is over here.
  const wrapUpTrip = useCallback(async (rollItemNames = [], eventsOnly = false, trip = null) => {
    if (!householdRef.current || !supabaseRef.current) return false;
    return queueWrapUp(rollItemNames, eventsOnly, trip);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Whether this phone checked any of these rows off (P13: who is asked what the trip came to).
  const checkedHere = useCallback((ids) => ids.some((id) => checkedHereRef.current.has(id) || checkQueueRef.current.entries[id]?.want || eventQueueRef.current.entries[id]?.want), []);

  // ── Trip reality (SPEC_trip_qualification_v2 D8) ──
  // The client DISPLAYS a verdict; it never decides one. get_trip_reality is the
  // only read path (it also stamps the ask as shown, once, and says so with
  // first_ask); answer_trip_reality is the only write path. Both are best-effort
  // from the summary: a failure shows the plain summary (state 1), never a
  // toast — the same posture as recordListEvent (D12).
  const fetchTripReality = useCallback(async (sessionId) => {
    const db = supabaseRef.current;
    if (!db || !sessionId) return null;
    try {
      const { data, error } = await db.rpc("get_trip_reality", { p_session_id: sessionId });
      if (error) { console.warn("get_trip_reality:", error.message); return null; }
      return data || null;
    } catch (err) {
      console.warn("get_trip_reality:", err?.message || err);
      return null;
    }
  }, []);

  const answerTripReality = useCallback(async (sessionId, answer) => {
    const db = supabaseRef.current;
    if (!db || !sessionId) return null;
    try {
      const { data, error } = await db.rpc("answer_trip_reality", { p_session_id: sessionId, p_answer: answer });
      if (error) { console.warn("answer_trip_reality:", error.message); return null; }
      return data || null;
    } catch (err) {
      console.warn("answer_trip_reality:", err?.message || err);
      return null;
    }
  }, []);

  const updateBudgetGoal = useCallback(async (amount) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return;

    goalWritesRef.current.started += 1;
    goalWritesRef.current.open += 1;
    try {
      const { error: budgetErr } = await db
        .from("households")
        .update({ budget_goal: amount })
        .eq("id", hh.id);
      if (budgetErr) throw budgetErr;
      const updated = { ...hh, budget_goal: amount };
      setHousehold(updated);
      householdRef.current = updated;
    } catch (err) {
      console.error("updateBudgetGoal error:", err.message);
      setError(`Could not update budget: ${err.message}`);
    } finally {
      goalWritesRef.current.open -= 1;
    }
  }, []);

  // The goal is the place's, so a change made on another phone shows here too (SPEC_calm_list L7): read with the catalog,
  // every 20 s and on return to the app. Until 2026-12-26 it was read only when the place loaded.
  refreshGoalRef.current = async () => {
    const db = supabaseRef.current, id = householdRef.current?.id, before = goalWritesRef.current.started;
    if (!db || !id || goalWritesRef.current.open > 0) return;
    const read = await readGoal(db, id);
    if (goalWritesRef.current.started !== before) return;
    const next = withReadGoal(householdRef.current, id, read);
    if (next === householdRef.current) return;
    householdRef.current = next;
    setHousehold(next);
  };

  // ─────────────────────────────────────────────────────────────
  // updatePrice: updates price_per_unit WITHOUT touching quantity.
  // Checks for an existing row first — if found, uses .update()
  // to patch only the price field. If no row exists yet, inserts
  // with quantity 0 as a price-only placeholder.
  // ─────────────────────────────────────────────────────────────
  const updatePrice = useCallback(async (itemName, price) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return;

    // Optimistic UI update
    setPrices((prev) => ({ ...prev, [itemName]: price }));

    try {
      const catalogItem = catalogRef.current[itemName];
      if (!catalogItem) return;

      // Check if a row already exists for this item
      const { data: existing } = await db
        .from("list_items")
        .select("id, quantity")
        .eq("household_id", hh.id)
        .eq("catalog_item_id", catalogItem.id)
        .is("deleted_at", null)
        .maybeSingle();

      if (existing) {
        // Row exists — update price only, leave quantity untouched
        const { error: priceErr } = await db
          .from("list_items")
          .update({ price_per_unit: price })
          .eq("id", existing.id);
        if (priceErr) throw priceErr;
      } else {
        // No row yet (or soft-deleted) — upsert as price-only placeholder
        const { error: priceErr } = await db
          .from("list_items")
          .upsert(
            {
              household_id: hh.id,
              catalog_item_id: catalogItem.id,
              price_per_unit: price,
              quantity: 0,
              status: "pending",
              added_by: internalUserIdRef.current,
              deleted_at: null,
            },
            { onConflict: "household_id,catalog_item_id" }
          );
        if (priceErr) throw priceErr;
      }
    } catch (err) {
      console.error("updatePrice error:", err.message);
      if (classifyFetchError(err) === 'transient') quietTransient("price");
      else setError(`Could not update price: ${err.message}`);
    }
  }, [quietTransient]);

  // The family's price for an item that isn't on the list (Edit item, SPEC_category_estimates G8): its row stays after a
  // Wrap up or a removal, price and all, and comes back with it. A read only. { ok, found, price }: found false = no row.
  const readFamilyPrice = useCallback(async (itemName) => {
    const db = supabaseRef.current, hh = householdRef.current, item = catalogRef.current[itemName];
    if (!db || !hh || !item) return { ok: false };
    try {
      const { data, error: readErr } = await db.from("list_items").select("price_per_unit")
        .eq("household_id", hh.id).eq("catalog_item_id", item.id).maybeSingle();
      if (readErr) return { ok: false };
      return { ok: true, found: !!data, price: data && data.price_per_unit != null ? parseFloat(data.price_per_unit) : null };
    } catch (e) { return { ok: false }; }
  }, []);

  // ── Scoped error ownership ─────────────────────────────────────────────────
  // `error` is ONE state behind ONE toast, shared by every subsystem. That makes a
  // blunt "clear on my success" actively dangerous here: the list poll runs every
  // 2s and the catalog poll every 20s, so an unscoped clear would wipe a user's
  // "Could not create meal" toast within two seconds of it appearing — the toast
  // would become unreadable rather than merely stale.
  //
  // So a message records who set it, and a clear only fires when the clearer still
  // owns what is showing. A poller heals its OWN stale toast — the actual bug, where
  // a background retry succeeds silently and the message has no path to clear — while
  // leaving everyone else's message alone.
  //
  // Setting an error through plain setError is still fine for one-shot user actions:
  // those are read and dismissed by the person who triggered them. Use failWith when
  // the same code path can also SUCCEED later and should tidy up after itself.
  const failWith = useCallback((source, message) => {
    errorSourceRef.current = source;
    setError(message);
  }, []);

  const clearErrorFrom = useCallback((source) => {
    if (errorSourceRef.current !== source) return;   // someone else owns the toast
    errorSourceRef.current = null;
    setError(null);
  }, []);

  const dismissError = useCallback(() => {
    errorSourceRef.current = null;
    setError(null);
  }, []);

  // ─────────────────────────────────────────────────────────────
  // createInvite: generates a 6-char code, writes to
  // household_invites, returns the full invite URL.
  // ─────────────────────────────────────────────────────────────
  const createInvite = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return null;

    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    try {
      const { error: inviteErr } = await db
        .from("household_invites")
        .insert({
          household_id: hh.id,
          created_by: internalUserIdRef.current,
          code,
          expires_at: expiresAt,
        });
      if (inviteErr) throw inviteErr;
      // DXA event: an invite minted (the depth / second-invite signal). Same
      // tracer pattern as item_added_to_list; household id only — never the
      // code. Telemetry never throws into, or blocks, the invite.
      try {
        tracer.startSpan("household_invite_created", {
          attributes: { household_id: hh.id },
        }).end();
      } catch (e) {
        console.warn("[rum] household_invite_created event failed:", e);
      }
      return `${window.location.origin}?invite=${code}`;
    } catch (err) {
      console.error("createInvite error:", err.message);
      setError(`Could not create invite: ${err.message}`);
      return null;
    }
  }, []);

  // ─────────────────────────────────────────────────────────────
  // acceptInvite: looks up a code, joins the household,
  // reloads app state. Returns household name on success.
  // ─────────────────────────────────────────────────────────────
  const acceptInvite = useCallback(async (code) => {
    const db = supabaseRef.current;
    if (!db || !internalUserIdRef.current) return false;

    try {
      // Migration 030 — the pre-flight lookup, the three JS validations and
      // the client-direct accepted_at stamp all moved INTO the RPC.
      //
      // The lookup could not merely be simplified, it had to go: invites_select
      // is now members-only, so a not-yet-member can no longer resolve a code to
      // a household at all. The RPC's return value replaces it — household_id
      // for the households fetch below, household_name for the success toast.
      //
      // The stamp moved server-side because leaving it here meant an attacker
      // calling the RPC directly and never issuing the UPDATE held a
      // permanently reusable invite. Read, validate, join and stamp are now one
      // transaction.
      //
      // Server raises three distinct messages: "Invite not found." /
      // "This invite has already been used." / "This invite has expired."
      // toUpperCase() is kept as belt-and-braces; the server normalizes with
      // upper(trim(...)) regardless.
      const { data: joinResult, error: joinErr } = await db.rpc("join_household", {
        p_invite_code: code.toUpperCase(),
      });
      if (joinErr) throw new Error(joinErr.message);
      if (!joinResult?.household_id) throw new Error("Invite not found.");

      const { data: hhData } = await db
        .from("households")
        .select("id, name, budget_goal")
        .eq("id", joinResult.household_id)
        .single();

      if (hhData) {
        setHousehold(hhData);
        householdRef.current = hhData;

        // Load catalog (global + household custom items)
        const { data: catalog } = await db
          .from("catalog_items")
          .select("id, name, category, is_staple")
          .eq("is_global", true)
          .is("deleted_at", null);

        const { data: customItems } = await db
          .from("catalog_items")
          .select("id, name, category, is_staple")
          .eq("household_id", hhData.id)
          .eq("is_global", false)
          .is("deleted_at", null);
        assertNotTruncated(catalog, ROW_CAP, "catalog_items.global");
        assertNotTruncated(customItems, ROW_CAP, "catalog_items.custom");

        const cMap = {};
        [...(catalog || []), ...(customItems || [])].forEach((item) => {
          cMap[item.name] = item;
        });
        setCatalogMap(cMap);
        catalogRef.current = cMap;

        await loadListItems(db, hhData.id);

        // Subscribe to realtime for the new household
        db.channel(`list_items:${hhData.id}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "list_items", filter: `household_id=eq.${hhData.id}` },
            () => loadListItems(db, hhData.id)
          )
          .subscribe();
      }

      return joinResult.household_name || hhData?.name || "the place";
    } catch (err) {
      console.error("acceptInvite error:", err.message);
      setError(err.message);
      return false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // removeFromList: list-layer action. Soft-deletes a single list_item from the
  // shared list (catalog row untouched — item remains re-addable). This is the
  // SHOP swipe-to-remove action, distinct from hideItem (catalog, per-user) and
  // deleteItem (catalog, household-wide).
  const removeFromList = useCallback(async (itemName, catalogItemId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!hh || !db) return;

    const resolvedId = catalogItemId ?? catalogRef.current[itemName]?.id;
    if (!resolvedId) { if (ONE_ADD_ENABLED) { loadListItems(db, hh.id); return; } setError(`"${itemName}" not in catalog`); return; }
    if (dropHeld(hh, resolvedId)) return;

    // Off the list at once, and held off it from every read older than the removal (removeHoldRef).
    const hold = holdRemoval(hh.id, resolvedId);
    const taken = dropRowsOf(resolvedId);
    const takenIds = taken.map((r) => r.id);

    try {
      const { error: rmErr } = await db
        .from("list_items")
        .update({ deleted_at: new Date().toISOString() })
        .eq("household_id", hh.id)
        .eq("catalog_item_id", resolvedId)
        .is("deleted_at", null);
      if (rmErr) throw rmErr;
      settleRemoval(hold);
      // Its row ids leave the local maps too, so a list emptied this way reads as empty (the suspect-empty guard).
      if (takenIds.length) {
        const without = (prev) => { if (!takenIds.some((id) => id in prev)) return prev; const n = { ...prev }; takenIds.forEach((id) => delete n[id]); return n; };
        setQuantities(without);
        setChecked(without);
      }
      reportSuccess();
    } catch (err) {
      console.error("removeFromList error:", err.message);
      const transient = classifyFetchError(err) === 'transient';
      const offlineNow = offlineRef.current || (typeof navigator !== "undefined" && navigator.onLine === false);
      if (transient && !offlineNow) {
        // Sent, but no answer (a weak signal): it may well have landed. The row stays off until a read sent
        // after now says whether it did — the server's word, never this older snapshot or a guess.
        settleRemoval(hold);
        quietTransient("remove");
      } else {
        // Refused, or offline (the known gap: a removal needs signal for now): the row comes back as it was.
        releaseRemoval(resolvedId, hold);
        restoreRows(taken);
        if (transient) quietTransient("remove");
        else setError(`Could not remove item: ${err.message}`);
      }
    }
  // loadListItems is a stable hook-scope function (uses refs), as in addMealToList.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quietTransient, reportSuccess]);

  // ─────────────────────────────────────────────────────────────
  // hideItem: per-user, view-only. Hides any catalog item (global
  // or custom) from THIS user's browse view. Never affects the
  // shared list or other users. Reversible via Restore.
  // ─────────────────────────────────────────────────────────────
  const hideItem = useCallback(async (itemName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return;

    const catalogItem = catalogRef.current[itemName];
    if (!catalogItem) return;

    // Optimistically remove from this user's browse view
    setQuantities((prev) => { const n = { ...prev }; const rid = liveRowIdFor(catalogItem.id); if (rid) delete n[rid]; delete n[preKey(catalogItem.id)]; return n; });
    setCatalogMap((prev) => { const n = { ...prev }; delete n[itemName]; return n; });
    const newRef = { ...catalogRef.current };
    delete newRef[itemName];
    catalogRef.current = newRef;

    try {
      const { error: hideErr } = await db
        .from("user_hidden_items")
        .insert({
          clerk_id: clerkIdRef.current,
          catalog_item_id: catalogItem.id,
        });
      if (hideErr && !hideErr.message.includes("duplicate")) throw hideErr;

      hiddenIdsRef.current = new Set([...hiddenIdsRef.current, catalogItem.id]);
      hiddenCatalogItemsRef.current = [...hiddenCatalogItemsRef.current, catalogItem];
      setHiddenCatalogItems(prev => [...prev, catalogItem]);
    } catch (err) {
      console.error("hideItem error:", err.message);
      setError(`Could not hide item: ${err.message}`);
      // Rollback
      catalogRef.current = { ...catalogRef.current, [itemName]: catalogItem };
      setCatalogMap((prev) => ({ ...prev, [itemName]: catalogItem }));
    }
  }, []);

  // ─────────────────────────────────────────────────────────────
  // deleteItem: HARD-deletes a CUSTOM (household-owned) catalog item
  // for the entire household via the delete_custom_catalog_item RPC.
  // The RPC removes the catalog row plus all references (list_items,
  // list_item_contributors, user_hidden_items, waste_events).
  // Global/seed items are NOT deletable — use hideItem for those.
  // ─────────────────────────────────────────────────────────────
  const deleteItem = useCallback(async (itemName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return;
    const catalogItem = catalogRef.current[itemName];
    if (!catalogItem) return;
    // Guard: deletion is custom-only. Seed/global items can only be hidden.
    if (catalogItem.is_global) {
      console.warn("deleteItem called on a global item — ignored. Use hideItem.");
      return;
    }

    // Snapshot for rollback, then optimistically remove from UI
    const prevCatalogRef = catalogRef.current;
    setQuantities((prev) => { const n = { ...prev }; const rid = liveRowIdFor(catalogItem.id); if (rid) delete n[rid]; delete n[preKey(catalogItem.id)]; return n; });
    setCatalogMap((prev) => { const n = { ...prev }; delete n[itemName]; return n; });
    const newRef = { ...catalogRef.current };
    delete newRef[itemName];
    catalogRef.current = newRef;

    // Guard the poll from re-adding this item during the RPC round-trip
    deletedIdsRef.current = new Set([...deletedIdsRef.current, catalogItem.id]);

    try {
      const { error: rpcErr } = await db.rpc("delete_custom_catalog_item", {
        p_household_id: hh.id,
        p_catalog_item_id: catalogItem.id,
      });
      if (rpcErr) throw rpcErr;
      // The item is off every ask shelf it was on (S4-9: a deleted item is not a live tile): mark it
      // locally so Browse's block, the Manage row and the run drop it now, then re-read the asks.
      setAsks((prev) => asksAfterCatalogDelete(prev, catalogItem.id, new Date().toISOString()));
      fetchAsks();
    } catch (err) {
      console.error("deleteItem error:", err.message);
      setError(`Could not delete item: ${err.message}`);
      // Rollback — un-mark deleted and restore local catalog state
      deletedIdsRef.current = new Set([...deletedIdsRef.current].filter(id => id !== catalogItem.id));
      catalogRef.current = prevCatalogRef;
      setCatalogMap((prev) => ({ ...prev, [itemName]: catalogItem }));
    }
  }, [fetchAsks]);

  const restoreHiddenByCategory = useCallback(async (rawCategoryName) => {
    const db = supabaseRef.current;
    if (!db) return;

    const toRestore = hiddenCatalogItemsRef.current.filter(item => (item.category || "") === rawCategoryName);
    if (toRestore.length === 0) return;

    const ids = toRestore.map(item => item.id);
    const { error: restoreErr } = await db
      .from("user_hidden_items")
      .delete()
      .eq("clerk_id", clerkIdRef.current)
      .in("catalog_item_id", ids);
    if (restoreErr) { setError(`Could not restore items: ${restoreErr.message}`); return; }

    // Remove from hiddenIdsRef
    const newHiddenIds = new Set(hiddenIdsRef.current);
    ids.forEach(id => newHiddenIds.delete(id));
    hiddenIdsRef.current = newHiddenIds;

    // Add restored items back to catalog
    const restoredMap = {};
    toRestore.forEach(item => { restoredMap[item.name] = item; });
    catalogRef.current = { ...catalogRef.current, ...restoredMap };
    setCatalogMap(prev => ({ ...prev, ...restoredMap }));

    // Remove from hiddenCatalogItems
    hiddenCatalogItemsRef.current = hiddenCatalogItemsRef.current.filter(item => !ids.includes(item.id));
    setHiddenCatalogItems(prev => prev.filter(item => !ids.includes(item.id)));
  }, []);

  // Un-hide a SINGLE catalog item (F1b). The un-hide-only primitive: it deletes the
  // user_hidden_items row, clears hiddenIdsRef, and restores the item to catalogRef.
  // It NEVER touches list_items — revealing a shared row leaves its quantity exactly
  // as the household set it. Single-item twin of restoreHiddenByCategory.
  const unhideItem = useCallback(async (catalogItemId) => {
    const db = supabaseRef.current;
    if (!db) return;

    const item = hiddenCatalogItemsRef.current.find(it => it.id === catalogItemId);
    if (!item) return;

    const { error: restoreErr } = await db
      .from("user_hidden_items")
      .delete()
      .eq("clerk_id", clerkIdRef.current)
      .eq("catalog_item_id", catalogItemId);
    if (restoreErr) { setError(`Could not reveal item: ${restoreErr.message}`); return; }

    const newHiddenIds = new Set(hiddenIdsRef.current);
    newHiddenIds.delete(catalogItemId);
    hiddenIdsRef.current = newHiddenIds;

    catalogRef.current = { ...catalogRef.current, [item.name]: item };
    setCatalogMap(prev => ({ ...prev, [item.name]: item }));

    hiddenCatalogItemsRef.current = hiddenCatalogItemsRef.current.filter(it => it.id !== catalogItemId);
    setHiddenCatalogItems(prev => prev.filter(it => it.id !== catalogItemId));
  }, []);

  const refreshCatalog = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return;

    // ── "JWT not yet valid" — bounded single retry ────────────────────────────
    // Clock skew between GoTrue's token `iat` and PostgREST's validation clock:
    // the token is genuinely fine, it is just a second or so early. It clears on
    // its own in ~1-2s, which is well inside one 20s poll tick.
    //
    // This is NOT only a cold-start problem. Clerk rotates the session token
    // periodically, so the skew window reopens MID-SESSION — which is exactly why
    // it surfaces on this poll rather than only at sign-in, and why the boot
    // effect's backoff (above) does not already cover it.
    //
    // The boot-time global-catalog read already retries-with-backoff for the same
    // underlying class ("session/RLS not yet warm"). This keeps the poll consistent
    // with that established pattern instead of solving one symptom two ways in one
    // file.
    //
    // ⚠️ SCOPED TO THIS ONE MESSAGE, DELIBERATELY. Do not widen it to every phrase
    // in `transientPhrases`: those are transport failures, and retrying a
    // genuinely-down connection on a 20s tick just hammers it. This phrase is the
    // one case where the server answered and the answer means "ask again shortly".
    //
    // One retry only. If it fails twice the skew is not the ordinary kind, and the
    // existing classifyFetchError path owns it from there — now reporting
    // 'transient', so it surfaces as the quiet pill rather than a raw JWT toast.
    const withJwtRetry = async (runQuery) => {
      let result = await runQuery();
      const msg = result.error?.message;
      if (typeof msg === "string" && msg.includes("JWT not yet valid")) {
        await new Promise((r) => setTimeout(r, 1500));
        if (!supabaseRef.current) return result;  // torn down mid-wait — don't re-issue
        result = await runQuery();
      }
      return result;
    };

    const { data: catalog, error: catalogErr, status: catalogStatus } = await withJwtRetry(() => db
      .from("catalog_items")
      .select("id, name, category, unit, is_global, price_hint, is_staple")
      .eq("is_global", true)
      .is("deleted_at", null));
    if (catalogErr) {
      if (stopOnAuthFailure(catalogErr, catalogStatus)) return;
      if (classifyFetchError(catalogErr) === 'transient') { reportTransientFailure(); } else { failWith("catalog", `Could not refresh catalog: ${catalogErr.message}`); }
      return;
    }
    assertNotTruncated(catalog, ROW_CAP, "catalog_items.global");

    // Same retry on the custom-items read. It runs after the global one, so in the
    // ordinary skew case the wait above has already cleared the window and this
    // never fires — but a rotation landing between the two queries would otherwise
    // fail the poll on the second half, which looks identical to the user.
    const { data: customItems, error: customErr, status: customStatus } = await withJwtRetry(() => db
      .from("catalog_items")
      .select("id, name, category, unit, is_global, price_hint, is_staple")
      .eq("household_id", hh.id)
      .eq("is_global", false)
      .is("deleted_at", null));
    if (customErr) {
      if (stopOnAuthFailure(customErr, customStatus)) return;
      if (classifyFetchError(customErr) === 'transient') { reportTransientFailure(); } else { failWith("catalog", `Could not refresh catalog: ${customErr.message}`); }
      return;
    }
    assertNotTruncated(customItems, ROW_CAP, "catalog_items.custom");

    reportSuccess();
    // Both catalog reads came back clean. THIS is the fix for the observed bug:
    // the poll set "Could not refresh catalog: JWT expired", then quietly started
    // succeeding again, and the toast had no path to clear itself — it sat there
    // looking like a live failure while 200s streamed past in the Network tab.
    clearErrorFrom("catalog");

    // Per-household staples (row-presence, migration 016). Reading this here —
    // instead of the shared catalog_items.is_staple column — is what makes a
    // global-item staple PERSIST across the poll instead of reverting to grey.
    const stapleSet = await fetchStapleSet(db, hh.id);
    // The saved categories ride the same tick (H2: another member's new category shows within one poll).
    await fetchSavedCategories(db, hh.id);

    const next = {};
    (catalog || []).forEach((item) => {
      if (hiddenIdsRef.current.has(item.id) || deletedIdsRef.current.has(item.id)) return; // never show hidden or just-deleted
      next[item.name] = { ...item, is_staple: stapleSet.has(item.id), created_by: null };
    });
    (customItems || []).forEach((item) => {
      if (hiddenIdsRef.current.has(item.id) || deletedIdsRef.current.has(item.id)) return;
      next[item.name] = { ...item, is_staple: stapleSet.has(item.id), created_by: item.created_by ?? "custom" };
    });

    // Guarded merge: only commit if the catalog actually changed, so a
    // 20s poll doesn't clobber optimistic local edits or cause flicker.
    const prev = catalogRef.current;
    const prevKeys = Object.keys(prev);
    const nextKeys = Object.keys(next);
    let changed = prevKeys.length !== nextKeys.length;
    if (!changed) {
      for (const k of nextKeys) {
        const a = prev[k], b = next[k];
        if (!a || a.id !== b.id || a.category !== b.category || a.is_staple !== b.is_staple || a.price_hint !== b.price_hint) {
          changed = true;
          break;
        }
      }
    }
    if (changed) {
      catalogRef.current = next;
      setCatalogMap(next);
    }
  // fetchSavedCategories reads only refs and a state setter (stable), as fetchStapleSet does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportTransientFailure, reportSuccess, failWith, clearErrorFrom]);

  // Keep the ref pointing at the latest refreshCatalog so the boot-effect
  // catalog poll can call it without taking it as an effect dependency.
  refreshCatalogRef.current = refreshCatalog;

  // ── Saved categories: the three writes (migration 100's RPCs; SPEC_household_categories H3, H6) ──────────────────
  // Each answers { ok, value, error }. Create is optimistic: the name shows at once and goes again if the call fails
  // (App says why). Delete takes the name off at once, back if refused. Rename waits for the server (it re-labels
  // items), then re-reads the catalog. A poll read already in flight when a write starts or ends is dropped.
  const createHouseholdCategory = useCallback(async (name) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const trimmed = String(name ?? "").trim();
    if (!db || !hh || !trimmed) return { ok: false, value: null, error: null };
    const store = catsRef.current;
    store.beginAdd(trimmed);
    showSavedCategories();
    const r = await createCategoryRpc(db, hh.id, trimmed);
    if (householdRef.current?.id !== hh.id) return r;   // switched away mid-call: that household's store was reset
    store.endAdd(trimmed, r);
    showSavedCategories();
    return r;
  }, []);

  const renameHouseholdCategory = useCallback(async (oldName, newName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const trimmed = String(newName ?? "").trim();
    if (!db || !hh || !trimmed) return { ok: false, value: null, error: null };
    const r = await renameCategoryRpc(db, hh.id, oldName, trimmed);
    if (r.ok && householdRef.current?.id === hh.id) {
      catsRef.current.renamed(oldName, trimmed);
      showSavedCategories();
      await refreshCatalog();
    }
    return r;
  }, [refreshCatalog]);

  // What one item of an own category typically costs (migration 107); null clears it. Waits for the server, as a rename.
  const setHouseholdCategoryPrice = useCallback(async (name, price) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !name) return { ok: false, value: null, error: null };
    const r = await setCategoryPriceRpc(db, hh.id, name, price);
    if (r.ok && householdRef.current?.id === hh.id) { catsRef.current.priced(name, r.value); showSavedCategories(); }
    return r;
  }, []);

  const deleteHouseholdCategory = useCallback(async (name, moveTo) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !name) return { ok: false, value: null, error: null };
    const store = catsRef.current;
    store.beginRemove(name);
    showSavedCategories();
    const r = await deleteCategoryRpc(db, hh.id, name, moveTo);
    if (householdRef.current?.id !== hh.id) return r;
    store.endRemove(name, r);
    showSavedCategories();
    if (r.ok && r.value > 0) await refreshCatalog();   // the moved items, under their new aisle
    return r;
  }, [refreshCatalog]);

  // (assigned below, after refreshMembers) — the catch-up and the member-count trigger call it through the ref
  const refreshMembers = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return;
    try {
      const { data: members } = await db
        .from("household_members")
        .select("id, user_id, role")
        .eq("household_id", hh.id)
        .is("deleted_at", null);
      const { data: profiles } = await db
        .rpc("get_household_member_profiles", { p_household_id: hh.id });
      const membersWithProfiles = EVENTS_ENABLED ? mergeHostMembers(members, profiles) : (members || []).map(m => ({
        ...m,
        users: profiles?.find(p => p.user_id === m.user_id) || null
      }));
      setHouseholdMembers(membersWithProfiles);
      householdMembersRef.current = membersWithProfiles;
      setMembersLoadedFor(hh.id);
    } catch (err) {
      console.error("refreshMembers error:", err.message);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);  // refs-only, intentional empty deps
  refreshMembersRef.current = refreshMembers;
  // The same read names the open place: someone else's rename reaches the header with the Places list (lib/placeNames).
  useEffect(() => {
    const renamed = openPlaceRenamed(householdRef.current, myHouseholds);
    if (!renamed) return;
    householdRef.current = renamed;
    setHousehold(renamed);
  }, [myHouseholds]);
  // Trigger 2: the 30 s presence read (get_my_households) counts the open place's people differently from the members
  // held here → its members again, once per new count (memberCountDisagrees).
  useEffect(() => {
    const hh = householdRef.current;
    if (!hh || membersLoadedForRef.current !== hh.id) return;
    const row = (myHouseholds || []).find((h) => h.id === hh.id);
    const server = row && typeof row.memberCount === "number" ? row.memberCount : null;
    const chased = memberCountSeenRef.current.for === hh.id ? memberCountSeenRef.current.count : null;
    const held = (householdMembersRef.current || []).length;
    if (memberCountDisagrees(server, held, chased)) {
      memberCountSeenRef.current = { for: hh.id, count: server };
      refreshMembers();
    } else if (server === held) {
      memberCountSeenRef.current = { for: null, count: null };   // in step again: the next disagreement is chased
    }
  }, [myHouseholds, refreshMembers]);

  // Returns true once the row is renamed (2026-11-05: Edit item saves the category after the
  // name, under the new name, so it needs to know the rename landed).
  const renameItem = useCallback(async (oldName, newName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return false;
    const item = catalogRef.current[oldName];
    if (!item || item.created_by == null) return false; // only custom items
    const { error: renameErr } = await db
      .from("catalog_items")
      .update({ name: newName })
      .eq("id", item.id)
      .eq("household_id", hh.id);
    if (renameErr) { setError(`Could not rename item: ${renameErr.message}`); return false; }
    const updated = { ...item, name: newName };
    const newRef = { ...catalogRef.current };
    delete newRef[oldName];
    newRef[newName] = updated;
    catalogRef.current = newRef;
    setCatalogMap(prev => {
      const next = { ...prev };
      delete next[oldName];
      next[newName] = updated;
      return next;
    });
    return true;
  }, []);

  // setItemCategory (2026-11-05, Edit item → Category): one custom row's category, by id
  // (src/lib/itemCategory.js). catalogMap follows only on success; then one list read so Shop
  // shows the new aisle now — the 2s poll would get there too (the list RPC's category comes from
  // the catalog_items join; realtime watches list_items only, so it does not fire for this).
  // Returns { ok, error }; the caller shows the error and the item stays as it was.
  const setItemCategory = useCallback(async (itemName, category) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const item = catalogRef.current[itemName];
    const result = await updateItemCategory(db, hh?.id, item, category);
    if (!result.ok || item.category === category) return result;
    catalogRef.current = applyItemCategory(catalogRef.current, itemName, category);
    setCatalogMap(prev => applyItemCategory(prev, itemName, category));
    loadListItems(db, hh.id);
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);  // refs-only, intentional empty deps

  const toggleStaple = useCallback(async (itemName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return;
    const item = catalogRef.current[itemName];
    if (!item) return;
    const newVal = !item.is_staple;
    // Staple is per-household row-presence in household_staples (migration 016),
    // uniform for global AND custom items. The old catalog_items UPDATE silently
    // no-op'd on global rows (household_id=NULL failed the RLS USING clause).
    if (newVal) {
      const { error: insErr } = await db
        .from("household_staples")
        .insert({ household_id: hh.id, catalog_item_id: item.id });
      // 23505 = unique_violation (already stapled: double-tap / race) → success.
      if (insErr && insErr.code !== "23505") { setError(`Could not update staple: ${insErr.message}`); return; }
    } else {
      const { error: delErr } = await db
        .from("household_staples")
        .delete()
        .eq("household_id", hh.id)
        .eq("catalog_item_id", item.id);
      if (delErr) { setError(`Could not update staple: ${delErr.message}`); return; }
    }
    const updated = { ...item, is_staple: newVal };
    catalogRef.current = { ...catalogRef.current, [itemName]: updated };
    setCatalogMap(prev => ({ ...prev, [itemName]: updated }));
  }, []);

  const updateFullName = useCallback(async (newName, onClerkUpdate) => {
    const db = supabaseRef.current;
    if (!db || !internalUserIdRef.current) return false;
    const trimmed = newName.trim();
    if (!trimmed) return false;
    try {
      const { error: nameErr } = await db
        .from("users")
        .update({ full_name: trimmed })
        .eq("id", internalUserIdRef.current);
      if (nameErr) throw nameErr;
      if (onClerkUpdate) await onClerkUpdate(trimmed);
      return true;
    } catch (err) {
      console.error("updateFullName error:", err.message);
      setError(`Could not update name: ${err.message}`);
      return false;
    }
  }, []);

  const createHousehold = useCallback(async (name) => {
    const db = supabaseRef.current;
    if (!db || !clerkIdRef.current) return null;
    try {
      const { data, error: createErr } = await db
        .rpc("create_household", { p_name: name, p_clerk_id: clerkIdRef.current });
      if (createErr) throw createErr;
      return data?.household_id || null;
    } catch (err) {
      console.error("createHousehold error:", err.message);
      setError(`Could not create place: ${err.message}`);
      return null;
    }
  }, []);

  // ─────────────────────────────────────────────────────────────
  // OurBanner — photo upload + framing/name commit (migration 024)
  //
  // uploadHouseholdPhoto: EXIF-normalize + downscale, upload to
  //   {household_id}/header.jpg (upsert = replace overwrites), then
  //   return the stored object path. Does NOT persist the row — the
  //   caller commits path + framing + name together via
  //   updateHouseholdBanner (one Save, per spec D8).
  // ─────────────────────────────────────────────────────────────
  // expectId (Dan 2026-12-16): the place the Edit sheet opened for. The write goes to householdRef — the LOADED place —
  // so if the lens has moved since (the place was deleted, or access lost, under an open sheet), refuse rather than
  // write another place's photo.
  const uploadHouseholdPhoto = useCallback(async (file, expectId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !file) {
      console.error("[photo upload] aborted before start:", { hasDb: !!db, hasHousehold: !!hh, hasFile: !!file });
      return null;
    }
    if (expectId && hh.id !== expectId) { console.error("[photo upload] refused: the loaded place is not the one the sheet opened for"); return null; }
    // Stage 1 — EXIF-normalize + downscale (client-side canvas work). This is the
    // step most likely to throw on browser-support gaps, so it's isolated with its
    // own label; a throw here means the .upload() below is never reached (no
    // network request), which is exactly the silent-no-op signature.
    let blob;
    try {
      blob = await normalizeHouseholdPhoto(file);
    } catch (err) {
      console.error("[photo upload] normalize/EXIF step threw:", err);
      setError(`Could not process photo: ${err?.message || err}`);
      return null;
    }
    // Stage 2 — storage upload (the network request to household-photos).
    try {
      const path = `${hh.id}/header.jpg`;
      const { error: upErr } = await db.storage
        .from("household-photos")
        .upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (upErr) throw upErr;
      return path;
    } catch (err) {
      console.error("[photo upload] storage .upload() step threw:", err);
      setError(`Could not upload photo: ${err?.message || err}`);
      return null;
    }
  }, []);

  // updateHouseholdBanner: commit name + framing + wordmark (+ optional
  // photo_path change) in one update. Pass only the fields to change;
  // `photo_path: null` removes the photo. Re-resolves the signed URL and
  // updates household state so the header swaps without a reload.
  // expectId: as uploadHouseholdPhoto's — never rename or reframe a place other than the one the sheet opened for.
  const updateHouseholdBanner = useCallback(async (patch, expectId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return false;
    if (expectId && hh.id !== expectId) { console.error("[banner] refused: the loaded place is not the one the sheet opened for"); return false; }
    // Only send known banner/name columns.
    const allowed = ["name", "photo_path", "photo_position_x", "photo_position_y", "photo_zoom", "banner_wordmark"];
    const update = {};
    for (const k of allowed) if (k in patch) update[k] = patch[k];
    if (Object.keys(update).length === 0) return true;
    if (typeof update.name === "string") {
      const trimmed = update.name.trim();
      if (!trimmed) { delete update.name; } else { update.name = trimmed; }
    }
    try {
      const { error: updErr } = await db
        .from("households").update(update).eq("id", hh.id);
      if (updErr) throw updErr;
      if (update.name) placeNames.renamedHere(hh.id, update.name);
      // onto the place as it is now: a rename that arrived while this was saving stays
      const updated = { ...(householdRef.current?.id === hh.id ? householdRef.current : hh), ...update };
      // Re-resolve the signed URL when the photo path changed.
      if ("photo_path" in update) {
        if (update.photo_path) {
          try {
            const { data: signed } = await db.storage
              .from("household-photos")
              .createSignedUrl(update.photo_path, 60 * 60);
            updated.photoUrl = signed?.signedUrl || null;
          } catch (_e) { updated.photoUrl = null; }
        } else {
          updated.photoUrl = null;
        }
      }
      setHousehold(updated);
      householdRef.current = updated;
      return true;
    } catch (err) {
      console.error("updateHouseholdBanner error:", err.message);
      setError(`Could not save changes: ${err.message}`);
      return false;
    }
  }, []);

  // removeHouseholdPhoto: delete the stored object AND null out the row's
  // photo_path/framing. banner_wordmark is intentionally NOT reset — per spec
  // "Dormancy": the household's wordmark choice stays dormant and reapplies if
  // a photo is added again. Resetting it would silently discard their choice.
  const removeHouseholdPhoto = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return false;
    try {
      if (hh.photo_path) {
        // Best-effort object delete; the row update below is the source of truth.
        await db.storage.from("household-photos").remove([hh.photo_path]);
      }
      return await updateHouseholdBanner({
        photo_path: null, photo_position_x: 50, photo_position_y: 50, photo_zoom: 100,
      });
    } catch (err) {
      console.error("removeHouseholdPhoto error:", err.message);
      setError(`Could not remove photo: ${err.message}`);
      return false;
    }
  }, [updateHouseholdBanner]);

  // ─────────────────────────────────────────────────────────────
  // Meal photos v1 (065; SPEC_meal_photos_v1 + the 2026-10-13 / 10-20 amendments)
  //
  // addMealPhoto (= uploadMealPhoto, then saveMealPhoto): two canvas renditions (thumb ~480, view ~1080; EXIF dropped by
  //   the re-encode), BOTH objects uploaded to the private meal-photos bucket
  //   first (new uuid stem, upsert false, cacheControl 3600 — R7/R9), THEN the
  //   add_meal_photo RPC, which checks the paths and that both objects exist.
  //   Slice 1 never attaches a cook (R3): p_meal_cook_id is null. Returns
  //   { ok: true, id } or { ok: false, reason: "decode" | "upload" | "save" } —
  //   the caller says it quietly (a toast, never the error banner). An upload
  //   whose RPC fails leaves orphan objects for the later service-role sweep.
  // removeMealPhoto: the remove_meal_photo RPC (soft delete; any member, P3).
  // fetchMealPhotos: the household's LIVE photo rows, newest first
  //   (uploaded_at desc, id desc — the RPC's own cap order). null on failure, so
  //   the caller keeps what it had rather than blanking the cards.
  // ─────────────────────────────────────────────────────────────
  // SPLIT (SPEC_photo_menu DAN-1, 2026-10-25): uploadMealPhoto renders and stores the two
  // objects and returns { ok: true, upload } — nothing is on the meal yet, so a failure here
  // changes nothing the household sees; saveMealPhoto(upload, cookId) is the add_meal_photo RPC.
  // Replace runs its own steps between the two; addMealPhoto is still upload then save.
  const uploadMealPhoto = useCallback(async (mealId, file) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId || !file) return { ok: false, reason: "save" };
    let r;
    try {
      r = await renderMealPhoto(file);
    } catch (err) {
      console.warn("[meal photo] could not decode:", file && file.type, err && (err.message || err));
      return { ok: false, reason: "decode" };
    }
    const stem = crypto.randomUUID();
    const { thumbPath, viewPath } = mealPhotoPaths(hh.id, mealId, stem, r.ext);
    const bucket = db.storage.from("meal-photos");
    const opts = { contentType: r.type, upsert: false, cacheControl: "3600" };
    try {
      const [t, v] = await Promise.all([bucket.upload(thumbPath, r.thumb.blob, opts), bucket.upload(viewPath, r.view.blob, opts)]);
      if (t.error) throw t.error;
      if (v.error) throw v.error;
    } catch (err) {
      console.warn("[meal photo] upload failed:", err && (err.message || err));
      return { ok: false, reason: "upload" };
    }
    return { ok: true, upload: { mealId, thumbPath, viewPath, width: r.view.width, height: r.view.height } };
  }, []);

  // cookId (slice 2, D1/S4): the afterglow's cook — the photo is cook-attached and P1's per-cook
  // replace applies. Omitted (the recipe view) → null, R3.
  const saveMealPhoto = useCallback(async (upload, cookId = null) => {
    const db = supabaseRef.current;
    if (!db || !upload) return { ok: false, reason: "save" };
    const { data: id, error: err } = await db.rpc("add_meal_photo", {
      p_meal_id: upload.mealId, p_meal_cook_id: cookId || null, p_thumb_path: upload.thumbPath, p_view_path: upload.viewPath,
      p_width: upload.width, p_height: upload.height,
    });
    if (err) {
      console.warn("[meal photo] add_meal_photo failed:", err.code, err.message);
      return { ok: false, reason: "save" };
    }
    return { ok: true, id };
  }, []);

  const addMealPhoto = useCallback(async (mealId, file, cookId = null) => {
    const up = await uploadMealPhoto(mealId, file);
    if (!up.ok) return up;
    return saveMealPhoto(up.upload, cookId);
  }, [uploadMealPhoto, saveMealPhoto]);

  // THE FLIP (073 set_photo_kind; SPEC_meal_sharing_v2 S46, Dan 2026-10-30): a photo is born a
  // meal photo (kind = cook, add_meal_photo above) and its AUTHOR flips it — to showcase (the one
  // photo that can travel on their own public gift) or back to a meal photo. The server checks
  // the author (uploaded_by = the JWT's user; 42501 for anyone else), retires the author's other
  // live showcase on the meal when flipping to showcase, and REFUSES a flip to cook at 3 live cook
  // photos (22023 "meal photos are full") rather than age one out. meal_cook_id is left as-is.
  // Returns { ok: true } or { ok: false, reason, line } — the line is the RPC's message or a plain
  // mapping of its SQLSTATE (src/lib/mealPhotos.js setKindFailure); the caller shows it, never swallows it.
  // (072's add_showcase_photo stays in the database, unused by the client — S46.)
  const setPhotoKind = useCallback(async (photoId, kind) => {
    const db = supabaseRef.current;
    if (!db || !photoId || (kind !== "cook" && kind !== "showcase")) return { ok: false, ...setKindFailure(null) };
    const { error: err } = await db.rpc("set_photo_kind", { p_photo_id: photoId, p_kind: kind });
    if (err) {
      console.warn("[photo kind] set_photo_kind failed:", err.code, err.message);
      return { ok: false, ...setKindFailure(err) };
    }
    return { ok: true };
  }, []);

  // ─────────────────────────────────────────────────────────────
  // GIVE THIS MEAL (072 §5 give_meal / revoke_meal_gifts; SPEC_meal_sharing_phase_a_client Commit 2;
  // S34 / S41 / S44). The server builds the snapshot and picks the photo (S12: the giver's own latest
  // showcase, or none) and mints the 16-char code. The CLIENT then copies the two renditions into
  // gift-photos/{gift_id}/ — view first, then thumb, no upsert (C4) — before the share sheet ever
  // opens (S34), then asks the server to mark the gift (attach_gift_photo, 074 / S47). Bytes travel
  // in the format they were stored in (webp or jpeg), never re-encoded. The code is returned to the
  // caller for the share payload only; it is never written to state the DOM could carry.
  // ─────────────────────────────────────────────────────────────
  const giveMeal = useCallback(async (mealId, note) => {
    const db = supabaseRef.current;
    if (!db || !mealId) return { ok: false, ...giveFailure(null) };
    const { data, error: err } = await db.rpc("give_meal", { p_meal_id: mealId, p_note: note == null ? null : note });
    if (err) { console.warn("[give] give_meal failed:", err.code, err.message); return { ok: false, ...giveFailure(err) }; }
    const d = data || {};
    return { ok: true, code: d.code, giftId: d.gift_id, photoPath: d.photo_path || null, thumbPath: d.photo_thumb_path || null };
  }, []);

  // The photo copy (C4 / S47). Signs the two source paths in meal-photos (the giver is a member),
  // fetches the bytes, uploads them under the gift id as {gift_id}/(view|thumb).{ext} with the
  // source blob's own contentType — "webp" or "jpg" from the bytes' type, the two formats the bucket
  // admits (074); both renditions must share it — then attach_gift_photo(gift_id, ext): the SERVER
  // checks both objects exist in that one format and marks meal_gifts.photo_ext. Any failure — a
  // refused upload, a missing object, an unexpected type, a mismatched pair, a refused mark — is one
  // answer: { ok: false } (B5); no retry, no delete (the S37 sweep collects strays).
  const copyGiftPhoto = useCallback(async (giftId, viewPath, thumbPath) => {
    const db = supabaseRef.current;
    if (!db || !giftId || !viewPath || !thumbPath) return { ok: false };
    try {
      const { data: signed, error: sErr } = await db.storage.from("meal-photos").createSignedUrls([viewPath, thumbPath], 60);
      if (sErr) throw sErr;
      const urlFor = (path) => { const d = (signed || []).find((x) => x && x.path === path && !x.error); return d ? d.signedUrl : null; };
      const sources = { view: viewPath, thumb: thumbPath };
      const gift = db.storage.from("gift-photos");
      let ext = null;
      for (const rendition of GIFT_RENDITIONS) {
        const url = urlFor(sources[rendition]);
        if (!url) throw new Error(`no signed url for the ${rendition} rendition`);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${rendition} fetch ${res.status}`);
        const blob = await res.blob();
        const e = giftExt(blob.type);
        if (!e) throw new Error(`${rendition} rendition is ${blob.type || "untyped"}, not webp or jpeg`);
        if (ext && e !== ext) throw new Error(`${rendition} rendition is ${e}, view was ${ext}`);
        ext = e;
        const { error: upErr } = await gift.upload(giftObjectPath(giftId, rendition, ext), blob, { contentType: blob.type, upsert: false, cacheControl: "3600" });
        if (upErr) throw upErr;
      }
      const { error: aErr } = await db.rpc("attach_gift_photo", { p_gift_id: giftId, p_ext: ext });
      if (aErr) throw aErr;
      return { ok: true };
    } catch (e) {
      console.warn("[give] gift photo copy failed (B5):", e && (e.message || e));
      return { ok: false };
    }
  }, []);

  // Stop giving (10-07 V11): revokes every live gift of the meal. Returns the revoked count only.
  const revokeMealGifts = useCallback(async (mealId) => {
    const db = supabaseRef.current;
    if (!db || !mealId) return { ok: false };
    const { data, error: err } = await db.rpc("revoke_meal_gifts", { p_meal_id: mealId });
    if (err) { console.warn("[give] revoke_meal_gifts failed:", err.code, err.message); return { ok: false }; }
    return { ok: true, count: Number(data) || 0 };
  }, []);

  // The meal's LIVE gifts, for "Stop giving" (shown while any exists). RLS: members of the giving
  // household. Only ids and dates — the code is a bearer key and never comes back into the client.
  const fetchMealGifts = useCallback(async (mealId) => {
    const db = supabaseRef.current;
    if (!db || !mealId) return null;
    const { data, error: err } = await db.from("meal_gifts").select("id, created_at").eq("source_meal_id", mealId).is("revoked_at", null);
    if (err) { console.warn("[give] meal_gifts read failed (non-fatal):", err.message); return null; }
    return data || [];
  }, []);

  // ─────────────────────────────────────────────────────────────
  // THE SIGNED-IN ARRIVAL (072 preview_meal_gift / record_meal_gift_receipt / accept_gift_photo;
  // SPEC_meal_sharing_phase_a_client Commit 3; S24, S25, S36, S40). preview reads the gift for THIS
  // place (membership first; not_found P0002, revoked 55000). The receipt is written after the
  // person's normal save, idempotent, retried once silently (the 09-08 residual: a meal without a
  // receipt is still theirs). The photo copy downloads the gift's two renditions in the gift's own
  // format (photo_ext; the SELECT policy admits authenticated while the gift is live and marked),
  // uploads them byte for byte under the RECEIVER's own folder with the same extension (S47),
  // then accept_gift_photo records a showcase row whose uploaded_by is the GIVER (derived, never
  // passed — S23 / S36). Photo failure is quiet beyond one toast; the meal is already theirs.
  // ─────────────────────────────────────────────────────────────
  const previewMealGift = useCallback(async (code) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !code) return { ok: false, ...arrivalFailure(null) };
    const { data, error: err } = await db.rpc("preview_meal_gift", { p_code: code, p_household_id: hh.id });
    if (err) { console.warn("[gift] preview_meal_gift failed:", err.code, err.message); return { ok: false, ...arrivalFailure(err) }; }
    const d = data || {};
    // 074 / S47: photo_ext ("webp" | "jpg" | null) is the server's mark and the name to sign; has_photo
    // on the server is `photo_ext is not null`, so the client derives the flag from the same field.
    const photoExt = d.photo_ext === "webp" || d.photo_ext === "jpg" ? d.photo_ext : null;
    // C10 (Dan 2026-10-30): the arrival form shows the gift photo at the top, read-only — the view
    // rendition signed from gift-photos/{gift_id}/view.{photo_ext}, as the card signs it (S35: readable
    // while the gift is live and marked). A signing failure is no photo in the form; the copy on Add
    // (acceptGiftPhoto) signs again for itself. The URL lives in the sheet's props only, never in state.
    let photoUrl = null;
    if (photoExt && d.gift_id) {
      const { data: signed, error: sErr } = await db.storage.from("gift-photos").createSignedUrl(giftSourcePaths(d.gift_id, photoExt).view, 60 * 60);
      if (sErr) console.warn("[gift] gift photo sign failed (non-fatal):", sErr.message);
      else photoUrl = (signed && signed.signedUrl) || null;
    }
    // 075 / C11: is_giving_place = this place is the gift's own giving household (the server compares;
    // the household id never comes back). source_meal_id = that place's live source meal, only then.
    const isGivingPlace = d.is_giving_place === true;
    const sourceMealId = isGivingPlace && typeof d.source_meal_id === "string" ? d.source_meal_id : null;
    return { ok: true, giftId: d.gift_id, snapshot: d.snapshot || {}, note: d.note || null, alreadyAdded: d.already_added || null, hasPhoto: photoExt !== null, photoExt, photoUrl, isGivingPlace, sourceMealId };
  }, []);

  const recordMealGiftReceipt = useCallback(async (code, mealId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !code || !mealId) return { ok: false };
    for (let attempt = 0; attempt < 2; attempt += 1) {   // one silent retry (10-07 residual)
      const { error: err } = await db.rpc("record_meal_gift_receipt", { p_code: code, p_household_id: hh.id, p_meal_id: mealId });
      if (!err) return { ok: true };
      console.warn(`[gift] record_meal_gift_receipt failed (${attempt + 1}/2):`, err.code, err.message);
      if (err.code === "P0002" || err.code === "55000" || err.code === "42501") return { ok: false, code: err.code };   // the server said no; a retry cannot change it
    }
    return { ok: false };
  }, []);

  // Dimensions of the view rendition for the row (null in the row when unreadable — the RPC stores
  // only positive values).
  const measureBlob = async (blob) => {
    try {
      if (typeof createImageBitmap !== "function") return { width: 0, height: 0 };
      const bmp = await createImageBitmap(blob);
      const out = { width: bmp.width || 0, height: bmp.height || 0 };
      if (bmp.close) bmp.close();
      return out;
    } catch (e) { return { width: 0, height: 0 }; }
  };

  const acceptGiftPhoto = useCallback(async (giftId, mealId, photoExt) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !giftId || !mealId || !(photoExt === "webp" || photoExt === "jpg")) return { ok: false };
    try {
      // S47: the gift's format (preview_meal_gift.photo_ext) names the source objects and the copies.
      const src = giftSourcePaths(giftId, photoExt);
      const { data: signed, error: sErr } = await db.storage.from("gift-photos").createSignedUrls([src.view, src.thumb], 60);
      if (sErr) throw sErr;
      const urlFor = (path) => { const d = (signed || []).find((x) => x && x.path === path && !x.error); return d ? d.signedUrl : null; };
      const get = async (path) => {
        const url = urlFor(path);
        if (!url) throw new Error(`no signed url for ${path}`);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`fetch ${path} ${res.status}`);
        return res.blob();
      };
      const viewBlob = await get(src.view);
      const thumbBlob = await get(src.thumb);
      const { width, height } = await measureBlob(viewBlob);
      const { thumbPath, viewPath } = acceptCopyPaths(hh.id, mealId, crypto.randomUUID(), photoExt);
      const bucket = db.storage.from("meal-photos");
      const mime = photoExt === "jpg" ? "image/jpeg" : "image/webp";
      const opts = (b) => ({ contentType: b.type || mime, upsert: false, cacheControl: "3600" });
      const [t, v] = await Promise.all([bucket.upload(thumbPath, thumbBlob, opts(thumbBlob)), bucket.upload(viewPath, viewBlob, opts(viewBlob))]);
      if (t.error) throw t.error;
      if (v.error) throw v.error;
      // thumb first, then view — 065's order, the 10-29 ruling.
      const { error: rErr } = await db.rpc("accept_gift_photo", {
        p_gift_id: giftId, p_household_id: hh.id, p_thumb_path: thumbPath, p_view_path: viewPath, p_width: width, p_height: height,
      });
      if (rErr) throw rErr;
      return { ok: true };
    } catch (e) {
      console.warn("[gift] accept photo failed (quiet):", e && (e.code || ""), e && (e.message || e));
      return { ok: false };
    }
  }, []);

  const removeMealPhoto = useCallback(async (photoId) => {
    const db = supabaseRef.current;
    if (!db || !photoId) return false;
    const { error: err } = await db.rpc("remove_meal_photo", { p_photo_id: photoId });
    if (err) { console.warn("[meal photo] remove_meal_photo failed:", err.code, err.message); return false; }
    return true;
  }, []);

  const fetchMealPhotos = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    const { data, error: err } = await db
      .from("meal_photos")
      // meal_cooks(cooked_at) through meal_cook_id (S5): a cook-attached photo's caption reads
      // "Cooked {date}". Null for recipe-view photos (R3). RLS: meal_cooks SELECT is membership.
      // kind (072): 'cook' or 'showcase' — the client's cap and the S28 pick read it.
      // showcased_by / showcased_at / received_at (076, S48): Photo details' "Made showcase by", the
      // give sheet's B1 line, and the received mark (no "Make showcase"; never the meal's showcase).
      .select("id, meal_id, meal_cook_id, kind, thumb_path, view_path, uploaded_by, uploaded_at, width, height, showcased_by, showcased_at, received_at, meal_cooks(cooked_at)")
      .eq("household_id", hh.id)
      .is("deleted_at", null)
      .order("uploaded_at", { ascending: false })
      .order("id", { ascending: false });
    if (err) { console.warn("[meal photo] read failed (non-fatal):", err.message); return null; }
    assertNotTruncated(data, ROW_CAP, "meal_photos");   // grows with every cook photo; newest first, so a cut drops the oldest (ff32fda audit)
    return (data || []).map(({ meal_cooks: mc, ...r }) => ({ ...r, cooked_at: mc ? mc.cooked_at : null }));
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Cook ratings (066; slice 2, S1/S2) — per person, per cook.
  // rateCook: the rate_cook RPC writes ONLY the caller's own row (the caller is the JWT, there
  //   is no user parameter); rating and note both empty → the row is deleted (no vote is not a
  //   rating). Returns true / false; the caller says a failure quietly.
  // fetchCookRatings: every member's rows for the given cooks (RLS: membership). null on failure.
  // ─────────────────────────────────────────────────────────────
  const rateCook = useCallback(async (cookId, rating, note) => {
    const db = supabaseRef.current;
    if (!db || !cookId) return false;
    const { error: err } = await db.rpc("rate_cook", { p_cook_id: cookId, p_rating: rating == null ? null : rating, p_note: note == null ? null : note });
    if (err) { console.warn("[rating] rate_cook failed:", err.code, err.message); return false; }
    return true;
  }, []);

  const fetchCookRatings = useCallback(async (cookIds) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const ids = (cookIds || []).filter(Boolean);
    if (!db || !hh) return null;
    if (ids.length === 0) return [];
    const { data, error: err } = await db
      .from("meal_cook_ratings")
      .select("meal_cook_id, user_id, rating, note, updated_at")
      .eq("household_id", hh.id)
      .in("meal_cook_id", ids);
    if (err) { console.warn("[rating] read failed (non-fatal):", err.message); return null; }
    return data || [];
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Solo-start experience (SPEC_solo_start_experience.md)
  // ─────────────────────────────────────────────────────────────

  // joinHouseholdByCode: the welcome sheet's code entrance (D5).
  //
  // ONE JOIN IMPLEMENTATION, TWO ENTRANCES. This is deliberately NOT a second join
  // path — it calls the same server-validated join_household(text) (migration 030) that
  // the ?invite= arrival calls, and hands off to the same durable-intent flags the
  // bootstrap invite branch writes. The sheet is a new door onto the existing room.
  //
  // Returns a result object rather than throwing: an unrecognised code is a NORMAL
  // outcome on this surface (the user is typing a code they half-remember), and it must
  // render inline on the sheet rather than as a global error banner. join_household is
  // the single source of the three distinct messages ("Invite not found." /
  // "…already used." / "…expired.").
  const joinHouseholdByCode = useCallback(async (code) => {
    const db = supabaseRef.current;
    const trimmed = (code || "").trim();
    if (!db) return { ok: false, message: "Not connected. Try again." };
    if (!trimmed) return { ok: false, message: "Enter an invite code." };

    try {
      // toUpperCase is belt-and-braces; the server normalizes with upper(trim(...)).
      const { data: joinResult, error: joinErr } = await db.rpc("join_household", {
        p_invite_code: trimmed.toUpperCase(),
      });
      if (joinErr) return { ok: false, message: joinErr.message };
      if (!joinResult?.household_id) return { ok: false, message: "Invite not found." };

      // Same two durable flags the bootstrap invite branch writes. The switch itself is
      // owned by App's durable-intent effect (ADDENDUM_reopen) — which retries through a
      // slow membership propagation — so this must not try to switch the lens itself.
      sessionStorage.setItem("just_joined_household", joinResult.household_name || "the place");
      sessionStorage.setItem("just_joined_household_id", joinResult.household_id);

      return {
        ok: true,
        householdId: joinResult.household_id,
        householdName: joinResult.household_name || "the place",
      };
    } catch (err) {
      console.error("joinHouseholdByCode error:", err.message);
      return { ok: false, message: err.message };
    }
  }, []);

  // discardUnclaimedHousehold: the D11 cleanup (migration 042).
  //
  // "Naming is claiming." Soft-deletes the solo place bootstrap made seconds ago, but
  // ONLY while nobody has claimed it — the four-condition guard lives server-side, so
  // this call is a REQUEST, not a command, and a refusal is a normal answer.
  //
  // Never surfaces an error to the user and never blocks: it runs after a join that has
  // already succeeded, and failing the user's join because we could not tidy up would be
  // the tail wagging the dog. A missing function (un-migrated database) lands here too
  // and is equally silent — the orphan simply persists, which is untidy, not broken.
  //
  // ⚠️ CALLERS MUST WRAP THIS IN beginDeliberateLoss()/endDeliberateLoss(). It soft-
  // deletes the household that is very likely still ACTIVE, and the presence watchdog
  // would otherwise read that as an external removal and fire the "no longer a member of"
  // notice — the exact scary-but-wrong message this whole spec exists to design away.
  const discardUnclaimedHousehold = useCallback(async (householdId) => {
    const db = supabaseRef.current;
    if (!db || !householdId) return false;
    try {
      const { data, error: discardErr } = await db.rpc("discard_unclaimed_household", {
        p_household_id: householdId,
      });
      if (discardErr) {
        console.error("discardUnclaimedHousehold error:", discardErr.message);
        return false;
      }
      return data?.discarded === true;
    } catch (err) {
      console.error("discardUnclaimedHousehold error:", err.message);
      return false;
    }
  }, []);

  const renameHousehold = useCallback(async (newName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return false;
    const trimmed = (newName || "").trim();
    if (!trimmed) return false;
    try {
      const { error: renameErr } = await db
        .from("households").update({ name: trimmed }).eq("id", hh.id);
      if (renameErr) throw renameErr;
      placeNames.renamedHere(hh.id, trimmed);
      const updated = { ...hh, name: trimmed };
      setHousehold(updated);
      householdRef.current = updated;
      return true;
    } catch (err) {
      console.error("renameHousehold error:", err.message);
      setError(`Could not rename place: ${err.message}`);
      return false;
    }
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Meals (migration 025) — add-path data layer.
  //
  // fetchMeals:        live meals for the active household, each with its
  //                    live ingredient rows (joined to catalog_items for
  //                    name/category so the Browse lens can render them).
  // createMeal:        insert a meal + its ingredient rows. Returns the
  //                    new meal id (or null on failure).
  // addMealToList:     fold a meal's ingredients into the shared list via
  //                    the add_meal_to_list RPC (increment-or-resurrect +
  //                    provenance). Ensures an open planned cycle first,
  //                    for parity with the manual add path.
  // fetchMealProvenance: which meal(s) put each live list item on the list,
  //                    keyed by catalog_item_id → [{mealId, name}]. length
  //                    > 1 is the "Multiple meals" badge.
  // ─────────────────────────────────────────────────────────────
  const fetchMeals = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return [];
    const { data, error: err, status: mealsStatus } = await db
      .from("meals")
      // 055/056: kind + from_meal_ids ride along; 061: occasion (the library's
      // Good-for tags, ordered). This read returns EVERY kind — the
      // board's meal lookup must include no-shop rows (leftovers, out). The
      // library set is kind === 'meal' only, split from this array by the
      // caller (libraryMeals in App); miss that and Leftovers rows show up as
      // recipes. One read, not two, because both consumers poll on the same tick.
      .select("id, name, kind, from_meal_ids, occasion, attribution, base_servings, instructions, created_by, created_at, meal_ingredients(id, catalog_item_id, quantity_per_serving, on_hand, deleted_at, catalog_items(name, category))")
      .eq("household_id", hh.id)
      .is("deleted_at", null)
      // ff32fda: the embed's live-row filter. Soft-deleted ingredients stay on the server, and the lookup can use
      // the partial index on meal_ingredients (meal_id) WHERE deleted_at IS NULL (it could not without this).
      .is("meal_ingredients.deleted_at", null)
      .order("created_at", { ascending: false });
    if (err) {
      if (stopOnAuthFailure(err, mealsStatus)) return [];
      if (classifyFetchError(err) === 'transient') { reportTransientFailure(); } else { failWith("meals", `Could not load meals: ${err.message}`); }
      return [];
    }
    reportSuccess();
    clearErrorFrom("meals");
    assertNotTruncated(data, ROW_CAP, "meals");   // live meals only; nothing else bounds the library (ff32fda audit)
    // The embed filters soft-deleted ingredients on the server now (ff32fda); this stays as the belt to it.
    const meals = (data || []).map((m) => ({
      ...m,
      meal_ingredients: (m.meal_ingredients || []).filter((mi) => mi.deleted_at == null),
    }));
    mealsLatestRef.current = meals;
    return meals;
  }, [reportTransientFailure, reportSuccess, failWith, clearErrorFrom]);

  // `instructions` (migration 043) is optional and defaults to null. NOT AI-only: a
  // hand-made meal can carry steps too, and nothing in the schema records the author.
  // Empty string is coerced to null so "no steps" is one value, not two.
  // `occasion` (061) is the ordered Good-for list; normalised here so a bad value
  // never reaches the CHECK. Omitted → '{}' (untagged), the column default.
  // `attribution` (062) is the free-text "From" credit; empty saves NULL, never ''.
  // opts.onCreated(id) (2026-12-02, the confirmation fix): called the moment the meals row has landed, before its
  // ingredients are written — the caller closes the sheet and shows the meal then (held against older reads).
  // Returns the id once the ingredients have landed too; null on a failure (the error says which part).
  const createMeal = useCallback(async ({ name, baseServings = 1, instructions = null, ingredients = [], occasion = [], attribution = null }, opts = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    const trimmed = (name || "").trim();
    if (!trimmed) { if (!ONE_ADD_ENABLED) setError("A meal needs a name."); return null; }   // one add: inline, under the name
    let created = null;
    try {
      const { data: meal, error: mErr } = await db
        .from("meals")
        .insert({
          household_id: hh.id,
          name: trimmed,
          base_servings: baseServings,
          instructions: (instructions || "").trim() || null,
          occasion: normalizeOccasion(occasion),
          attribution: (attribution || "").trim() || null,
          created_by: internalUserIdRef.current,
        })
        .select("id")
        .single();
      if (mErr) throw mErr;
      created = meal.id;
      try { opts.onCreated?.(meal.id); } catch (e) { console.warn("onCreated:", e); }

      const rows = (ingredients || [])
        .filter((i) => i.catalog_item_id && Number(i.quantity_per_serving) > 0)
        .map((i) => ({
          meal_id: meal.id,
          catalog_item_id: i.catalog_item_id,
          quantity_per_serving: Number(i.quantity_per_serving),
          // 044. Note the filter above keeps quantity > 0: an on-hand row carries its
          // REAL recipe quantity, never 0, which is exactly what makes it addable later
          // without asking for the number again.
          on_hand: !!i.on_hand,
        }));
      if (rows.length > 0) {
        const { error: iErr } = await db.from("meal_ingredients").insert(rows);
        if (iErr) throw iErr;
      }
      reportSuccess();
      return meal.id;
    } catch (err) {
      console.error("createMeal error:", err.message);
      // The meal row landed but its ingredients didn't: say that (the sheet has closed; the meal is there to edit).
      setError(created ? `Saved "${trimmed}", but not its ingredients: ${err.message}` : `Could not create meal: ${err.message}`);
      return null;
    }
  }, [reportSuccess]);

  // updateMeal: rename/re-scale the meal row, then BLANKET-REPLACE its
  // ingredients — soft-delete every live meal_ingredients row and reinsert the
  // draft fresh. Safe because meal_ingredients.id is referenced by nothing:
  // list_item_meals keys on meal_id, not meal_ingredient_id, so no id-matching
  // or diffing is required. Plain writes, mirroring createMeal — deliberately
  // NOT an RPC (see SPEC_create_meal_ui.md): edit is household-owned,
  // RLS-protected, and carries no cross-cutting concern like the advisory lock
  // or cycle resolution that justify add_meal_to_list's SECURITY DEFINER shape.
  // The NARROW occasion write (Meal Library visual v2, Amendment A5; approved by
  // Dan 2026-10-16): the "Set meal type" picker sets `occasion` and nothing else.
  // Same table, same `meals_update` policy (025, is_member_of on using + with
  // check), same grants, same normaliser as Edit Meal — no RPC, no new grant.
  // Deliberately NOT routed through updateMeal, which takes the whole payload
  // and rewrites every meal_ingredients row on each save. Returns true / false;
  // the caller owns the optimistic update, the revert and the quiet toast, so
  // no setError here (that would raise the shared error toast on top of it).
  const setMealOccasion = useCallback(async (mealId, occasion) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId) return false;
    try {
      const { error } = await db
        .from("meals")
        .update({ occasion: normalizeOccasion(occasion) })
        .eq("id", mealId)
        .eq("household_id", hh.id); // belt-and-suspenders; RLS already scopes this
      if (error) throw error;
      reportSuccess();
      return true;
    } catch (err) {
      console.error("setMealOccasion error:", err.message);
      return false;
    }
  }, [reportSuccess]);

  const updateMeal = useCallback(async (mealId, { name, baseServings = 1, instructions = null, ingredients = [], occasion = [], attribution = null }) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId) return false;
    const trimmed = (name || "").trim();
    if (!trimmed) { if (!ONE_ADD_ENABLED) setError("A meal needs a name."); return false; }   // one add: inline, under the name
    try {
      const { error: mErr } = await db
        .from("meals")
        .update({ name: trimmed, base_servings: baseServings, instructions: (instructions || "").trim() || null, occasion: normalizeOccasion(occasion), attribution: (attribution || "").trim() || null })
        .eq("id", mealId)
        .eq("household_id", hh.id); // belt-and-suspenders; RLS already scopes this
      if (mErr) throw mErr;

      // What the meal needed BEFORE this edit — so the ingredients the edit drops can come
      // off the list below (2026-10-19, the meal-edit link gap).
      const { data: before, error: bErr } = await db
        .from("meal_ingredients")
        .select("catalog_item_id")
        .eq("meal_id", mealId)
        .is("deleted_at", null);
      if (bErr) throw bErr;

      const { error: dErr } = await db
        .from("meal_ingredients")
        .update({ deleted_at: new Date().toISOString() })
        .eq("meal_id", mealId)
        .is("deleted_at", null);
      if (dErr) throw dErr;

      const rows = (ingredients || [])
        .filter((i) => i.catalog_item_id && Number(i.quantity_per_serving) > 0)
        .map((i) => ({
          meal_id: mealId,
          catalog_item_id: i.catalog_item_id,
          quantity_per_serving: Number(i.quantity_per_serving),
          on_hand: !!i.on_hand,   // 044 — survives the delete-and-reinsert rewrite
        }));
      if (rows.length > 0) {
        const { error: iErr } = await db.from("meal_ingredients").insert(rows);
        if (iErr) throw iErr;
      }
      // An ingredient the meal no longer needs (Dan, 2026-10-19 — today's Remove rule, per
      // ingredient): pending comes off Shop (a shared item keeps the other meal's claim);
      // in-cart stays until wrap-up, unlinked. The SAME path as Remove, scoped to the
      // dropped catalog items. Ingredients ADDED in an edit are never put on Shop. The
      // recipe is saved either way: a failure here is a RUM warning, never the edit's error.
      const dropped = droppedIngredientIds(before, rows);
      if (dropped.length > 0) {
        try {
          await takeMealOffListAndRelease(db, hh, mealId, { catalogItemIds: dropped, path: "edit" });
          await loadListItems(db, hh.id);
        } catch (rErr) {
          warnLinkRelease(rErr, { householdId: hh.id, mealId, path: "edit", links: dropped.length });
        }
      }
      reportSuccess();
      return true;
    } catch (err) {
      console.error("updateMeal error:", err.message);
      setError(`Could not update meal: ${err.message}`);
      return false;
    }
  // loadListItems / takeMealOffListAndRelease are stable hook-scope functions (use refs),
  // the same pattern removeMealFromList and addMealToList document.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess]);

  // ─────────────────────────────────────────────────────────────
  // removeMealFromList: reverses a meal's footprint on the CURRENT list
  // without touching the recipe. "I planned Pizza, I want Tacos instead"
  // — Pizza survives on PLAN, just unplanned.
  //
  // This is deleteMeal's reconciliation block, extracted verbatim so the
  // two share ONE mechanism rather than a copy that can drift. deleteMeal
  // is now this plus a soft-delete of the meals row.
  //
  // Buildable only because 039 added quantity_contributed: before it,
  // removal could not tell "this item is here only because of Pizza" from
  // "here because of Pizza AND Taco Night". That was the standing
  // 2026-07-28 open question.
  //
  // Guarantees, all inherited unchanged:
  //  - SHARED ingredients survive to the extent another meal needs them.
  //    Each item is decremented by exactly THIS meal's recorded share, so
  //    the other meal's contribution is never read and never written.
  //  - BOUGHT items are NEVER touched — only status='pending' rows are
  //    candidates. The sacred-list guarantee. Their LINK to this meal is
  //    released, though (2026-10-19, replanning starts over): the row stays in
  //    the cart as a plain item, and a later placement of this meal starts
  //    clean (src/lib/mealLinks.js).
  //  - The meal's list_item_meals link is dropped per removed item.
  //    remove_list_item SOFT-deletes, so the FK's cascade does not fire
  //    and the link must go explicitly or a later resurrect revives it.
  //
  // ⚠️ INHERITED EDGE CASE, not introduced here: if someone manually
  // stepped an ingredient BELOW this meal's contribution, the subtraction
  // goes non-positive and the item is removed outright — which can
  // under-serve another meal that still needed it. Accepted tradeoff,
  // already shipped and dev-verified via deleteMeal.
  // ─────────────────────────────────────────────────────────────
  // The one path off the list (src/lib/mealLinks.js takeMealOffList), plus the in-cart
  // link release; the caller reloads the list. A plain function so updateMeal — defined above —
  // shares it with removeMealFromList: an edit that drops ingredients takes them off the
  // list the same way a Remove does, scoped to those catalog items.
  async function takeMealOffListAndRelease(db, hh, mealId, { catalogItemIds = null, path = "remove" } = {}) {
    const links = await takeMealOffList(db, { householdId: hh.id, mealId, catalogItemIds });
    // In-cart rows: only this meal's link goes; the row, its quantity and its
    // status are untouched. A failure warns and leaves today's behaviour.
    await releaseLinksOrWarn(db, {
      householdId: hh.id, mealId, path,
      listItemIds: linksToRelease(links, { onlyBought: true }),
    });
  }

  const removeMealFromList = useCallback(async (mealId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId) return false;
    dropHeldMeal(hh, mealId);
    try {
      await takeMealOffListAndRelease(db, hh, mealId, { path: "remove" });

      await loadListItems(db, hh.id);
      reportSuccess();
      return true;
    } catch (err) {
      console.error("removeMealFromList error:", err.message);
      setError(`Could not remove meal from list: ${err.message}`);
      return false;
    }
  // loadListItems is a stable hook-scope function (uses refs); matches the
  // ref-based pattern used by addMealToList et al.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess]);

  // ─────────────────────────────────────────────────────────────
  // decrementMealBatch: undo exactly ONE add. The mirror of tapping Add
  // again, which is why "+" is addMealToList unchanged.
  //
  // ⚠️ THE WHOLE BODY IS AN RPC CALL, AND THAT IS THE POINT (041).
  // The first version of this function amended the ledger from the
  // client:
  //     db.from("list_item_meals").update({ add_count, quantity_contributed })
  // list_item_meals has SELECT/INSERT/DELETE policies only — NO UPDATE
  // policy, deliberately (025_meals.sql:13, "a provenance linkage row is
  // delete-and-reinserted, never updated"). The UPDATE therefore matched
  // zero rows and raised NO error, because RLS filters silently. Since
  // list_items.quantity DID update, the shopping list moved correctly
  // while the card's count froze — and 1→0 still looked fine because
  // that path DELETEs, which a policy does cover. Half-working, no error,
  // shipped to dev in e9c1bf8.
  //
  // The per-ingredient loop, the meal_ingredients read and the ledger
  // writes now all live server-side in decrement_meal_from_list, running
  // SECURITY DEFINER exactly as add_meal_to_list's writes to this same
  // table already do. Do NOT reintroduce a client-side write here — the
  // fix is the trust boundary, not the syntax.
  // ─────────────────────────────────────────────────────────────
  const decrementMealBatch = useCallback(async (mealId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId) return false;
    if (dropHeldMeal(hh, mealId, true)) return true;
    try {
      const { error } = await db.rpc("decrement_meal_from_list", { p_meal_id: mealId });
      if (error) throw error;
      await loadListItems(db, hh.id);
      reportSuccess();
      return true;
    } catch (err) {
      console.error("decrementMealBatch error:", err.message);
      setError(`Could not adjust meal: ${err.message}`);
      return false;
    }
  // loadListItems is a stable hook-scope function (uses refs); matches the
  // ref-based pattern used by addMealToList et al.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess]);

  // ─────────────────────────────────────────────────────────────
  // deleteMeal: removes the RECIPE itself. SOFT-delete
  // (`meals.deleted_at`) — decided 2026-08-20: it matches the schema's
  // deleted_at contract and preserves the record of which meal put an
  // item on the list, which a hard delete destroys.
  //
  // Now a thin wrapper. The SEQUENCE remains load-bearing: reverse the
  // meal's list footprint FIRST, then stamp deleted_at — so deleting a
  // recipe can never strand active items whose provenance points at
  // nothing. Every guarantee lives in removeMealFromList above; this
  // adds exactly one write.
  //
  // Bails if the reconciliation failed rather than soft-deleting anyway:
  // a deleted recipe whose items were never reversed is the stranded
  // state the sequence exists to prevent.
  // ─────────────────────────────────────────────────────────────
  const deleteMeal = useCallback(async (mealId) => {
    const removed = await removeMealFromList(mealId);
    if (!removed) return false;
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return false;
    try {
      const { error: mErr } = await db
        .from("meals")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", mealId)
        .eq("household_id", hh.id) // belt-and-suspenders; RLS already scopes this
        .is("deleted_at", null);
      if (mErr) throw mErr;
      // A deleted meal must not stay the ghost head of the queue (050): close
      // its placement as skipped. Best-effort — the meal is gone regardless.
      try {
        const cur = placementsRef.current[mealId];
        if (cur && !cur.cookedAt && !cur.skippedAt) await closePlacement(db, hh, mealId, "skipped_at");
      } catch (pErr) { console.warn("deleteMeal placement close (non-fatal):", pErr.message); }
      return true;
    } catch (err) {
      console.error("deleteMeal error:", err.message);
      setError(`Could not delete meal: ${err.message}`);
      return false;
    }
  // closePlacement is a stable hook-scope function (uses refs).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [removeMealFromList]);

  // findCatalogMatch: the existing-row short-circuit shared by the resolver and
  // the Save-time materializer. Exact-normalised match against the live catalog,
  // then against the HIDDEN set — a hidden match resolves to the existing row
  // rather than forking a duplicate (mirrors updateQty's resolver hardening).
  const findCatalogMatch = useCallback((trimmed) => {
    const existing = catalogRef.current[trimmed]
      || Object.values(catalogRef.current).find((it) => normCatalogName(it.name) === normCatalogName(trimmed));
    if (existing) return existing;
    const hiddenMatch = hiddenCatalogItemsRef.current.find((it) => normCatalogName(it.name) === normCatalogName(trimmed));
    if (hiddenMatch) {
      catalogRef.current = { ...catalogRef.current, [hiddenMatch.name]: hiddenMatch };
      return hiddenMatch;
    }
    return null;
  }, []);

  // createCatalogItem: resolve a typed name to a catalog row — an existing one
  // if there is a match, otherwise a client-only PENDING placeholder. It no
  // longer writes anything. The meal builder stages the result into a draft that
  // lives entirely in local state until Save, and a catalog row minted the moment
  // a category pill was tapped outlived every Cancel as an orphan nobody had
  // claimed (SPEC_defer_catalog_write). The write moved to
  // materializePendingIngredients, which runs only when the meal is committed.
  // Still NOTHING ELSE: updateQty's insert path (the other caller of
  // insert_custom_catalog_item) also writes a list_items row, so it cannot be
  // reused here without putting every new meal ingredient onto the shopping list.
  const createCatalogItem = useCallback(async (name, categoryName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const trimmed = (name || "").trim();
    if (!db || !hh || !trimmed) return null;
    const match = findCatalogMatch(trimmed);
    if (match) return match;
    return {
      id: PENDING_CATALOG_PREFIX + normCatalogName(trimmed),
      name: trimmed,
      category: categoryName || "Household",
      is_global: false,
    };
  }, [findCatalogMatch]);

  // materializePendingIngredients: the deferred write. Walks a draft's staged
  // rows and, for each one still carrying a pending placeholder, mints the real
  // catalog row via insert_custom_catalog_item and substitutes its id. Returns the
  // resolved rows, or null if any insert failed — the caller must NOT commit the
  // meal on null, so the sheet stays open for a retry.
  //
  // Match-first, deliberately: a retry after a mid-loop failure finds the rows
  // the failed attempt already created and reuses them instead of minting
  // duplicates. That contains the spec's known residual risk (rows created by a
  // Save that then fails, orphaned only if the user cancels afterwards) rather
  // than solving it with a transactional RPC — accepted at build, per the spec.
  const materializePendingIngredients = useCallback(async (ingredients) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    const resolved = [];
    for (const ing of ingredients || []) {
      if (!isPendingCatalogId(ing.catalog_item_id)) { resolved.push(ing); continue; }
      const trimmed = (ing.name || "").trim();
      let item = findCatalogMatch(trimmed);
      if (!item) {
        const category = ing.category || "Household";
        try {
          const { data: insertedId, error: insertErr } = await db
            .rpc("insert_custom_catalog_item", {
              p_name: trimmed,
              p_category: category,
              p_household_id: hh.id,
              p_created_by: internalUserIdRef.current,
            });
          if (insertErr) throw insertErr;
          item = { id: insertedId, name: trimmed, category, is_global: false, household_id: hh.id };
          catalogRef.current = { ...catalogRef.current, [trimmed]: item };
          setCatalogMap((prev) => ({ ...prev, [trimmed]: item }));
          reportSuccess();
        } catch (err) {
          console.error("materializePendingIngredients error:", err.message);
          setError(`Could not add "${trimmed}": ${err.message}`);
          return null;
        }
      }
      resolved.push({ ...ing, catalog_item_id: item.id });
    }
    return resolved;
  }, [findCatalogMatch, reportSuccess]);

  // createCatalogItemNow: the Ask form's create (SPEC_ask_setup_polish F3). Writes the catalog row the
  // moment a category is tapped, so the new tile can take a photo at once (a photo needs a real
  // catalog_items id). This deliberately differs from the meal builder's deferred write
  // (SPEC_defer_catalog_write): there an orphan was a stray tap; here the person typed the name and
  // chose an aisle on purpose. Match-first (findCatalogMatch: a live or HIDDEN match returns that row,
  // never a duplicate; a hidden one stays out of Browse), else insert_custom_catalog_item (051:
  // membership enforced, dedups by name), exactly as materializePendingIngredients does. Writes NO
  // list_items row: a shelf is a set of choices, not the shopping list. Returns the row, or null on a
  // failure (the caller says so; no global error banner over the Ask screen).
  const createCatalogItemNow = useCallback(async (name, categoryName) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const trimmed = (name || "").trim();
    if (!db || !hh || !trimmed) return null;
    const match = findCatalogMatch(trimmed);
    if (match) return match;
    const category = categoryName || "Household";
    try {
      const { data: insertedId, error: insertErr } = await db
        .rpc("insert_custom_catalog_item", {
          p_name: trimmed,
          p_category: category,
          p_household_id: hh.id,
          p_created_by: internalUserIdRef.current,
        });
      if (insertErr) throw insertErr;
      if (!insertedId) throw new Error("no id returned");
      const item = { id: insertedId, name: trimmed, category, is_global: false, household_id: hh.id };
      catalogRef.current = { ...catalogRef.current, [trimmed]: item };
      setCatalogMap((prev) => ({ ...prev, [trimmed]: item }));
      reportSuccess();
      return item;
    } catch (err) {
      console.error("createCatalogItemNow error:", err.message);
      return null;
    }
  }, [findCatalogMatch, reportSuccess]);

  // requestMealSuggestion: ask the meal-suggestion Edge Function for ONE meal draft.
  // Returns { name, baseServings, instructions, ingredients:[{name, quantity, unit}] }
  // or null, surfacing failure through the same setError path as everything else here.
  //
  // The catalog context is assembled from what is ALREADY IN MEMORY (catalogRef) — no
  // extra round trip, and no service-role read on the function side. That is the whole
  // reason the function is stateless: it can only ever see what this client already had.
  //
  // Units are included and matter: the function pins a matched ingredient to its
  // existing catalog unit so the AI cannot introduce a competing one for an item the
  // household already has.
  //
  // Deliberately does NOT call reportSuccess/reportTransientFailure. Those track
  // Supabase health for the offline banner; the Anthropic API being slow or rate-limited
  // is not evidence the database is unreachable, and folding it in would make the
  // connection indicator lie.
  //
  // Returns one of (walk defect 16, 2026-10-12 — ONE error location on the card):
  //   { draft }    — ok
  //   { reason }   — "offline" | "session_expired" | "failed": a key into GALLEY_HINTS,
  //                  shown by the SHEET in the card's hint line, never a toast; the
  //                  request text is kept for the retry
  //   null         — the person pressed Never mind (AbortError, swallowed, no copy)
  // `signal` (optional AbortSignal) is how Never mind cancels a request in flight.
  // This hook sets no error for the Galley any more: the card owns its own copy.
  const requestMealSuggestion = useCallback(async (promptText, { signal } = {}) => {
    const text = (promptText || "").trim();
    if (!text) return null;
    const getToken = getTokenRef.current;
    if (!getToken) return { reason: "session_expired" };
    try {
      const token = await getToken({ template: "supabase" });
      // Clerk was asked and came back empty: the session is gone, not the network.
      // "Try again" was the wrong instruction — retrying a dead session never works,
      // and it read as a transient glitch to the one beta tester who hit it.
      if (!token) return { reason: "session_expired" };

      const catalog = Object.values(catalogRef.current || {})
        .filter((it) => it && it.name)
        .map((it) => ({ name: it.name, category: it.category || "", unit: it.unit || "each" }));

      const res = await fetch(
        `${process.env.REACT_APP_SUPABASE_URL}/functions/v1/meal-suggestion`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ requestText: text, catalog }),
          signal,
        },
      );

      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        console.warn(`[galley] meal-suggestion ${res.status}:`, payload?.error || "(no body)");
        return { reason: "failed" };
      }
      // The function already validates and normalises, but it is across a network
      // boundary — a shape check here is cheap and keeps a bad payload from reaching
      // the modal's setState. Fail loudly rather than half-populating the fields.
      if (!payload || typeof payload !== "object" || Array.isArray(payload)
          || typeof payload.name !== "string" || !Array.isArray(payload.ingredients)) {
        console.warn("[galley] the suggestion came back in an unexpected shape");
        return { reason: "failed" };
      }

      // Some drafts come back with the ESCAPE SEQUENCE "\n" as two literal characters
      // rather than a real newline, so the steps rendered as `4. Simmer.\n5. Serve.`
      // in the textarea (seen on the 2026-09-01 verification walk). The prompt asks for
      // "1. ...\n2. ..." and a model can reasonably read that as text to reproduce.
      // Normalising here — at the parse boundary, once — beats asking every consumer to
      // remember, and beats a prompt tweak that would only make it rarer, not impossible.
      const unescapeSteps = (v) => (typeof v === "string" ? v : "")
        .replace(/\\r\\n/g, "\n")
        .replace(/\\n/g, "\n")
        .replace(/\\t/g, " ")
        .trim();
      const instructions = unescapeSteps(payload.instructions);
      // THE DRAFT GUARD (Dan, 2026-10-12, walk B6: a draft landed with instructions
      // "x"; the 2026-09-02 log saw the same once). The function only checks that
      // instructions are non-empty. Fewer than 2 parsed steps AND fewer than 40
      // characters is malformed: fail loudly with the plain hint, never land it.
      // The warn carries counts only, never recipe text. Thresholds: src/lib/galleyDraft.js.
      if (isMalformedGalleyDraft(instructions)) {
        const m = measureSteps(instructions);
        console.warn(`[galley] malformed draft refused: name=${JSON.stringify(payload.name)} steps=${m.steps} chars=${m.chars} ingredients=${payload.ingredients.length}`);
        return { reason: "failed" };
      }
      return { draft: { ...payload, instructions } };
    } catch (err) {
      // Never mind. Swallowed on purpose — see the note above the function. Checked by
      // name rather than `signal?.aborted` so a request that was aborted after the
      // fetch settled (in res.json()) is still recognised as the user's own cancel.
      const kind = classifyFetchFailure(err);
      if (kind === "aborted") return null;
      // Plain copy only; the browser's own text ("Load failed", "Failed to fetch")
      // is for the console (2026-10-11, the same leak the import had).
      console.error("requestMealSuggestion error:", err?.message || err);
      return { reason: kind === "offline" ? "offline" : "failed" };
    }
  }, []);

  // requestRecipeImport: read a recipe out of screenshots or pasted text through the
  // recipe-import Edge Function (SPEC_recipe_import, chunk 2). Same identity and
  // transport as requestMealSuggestion; the draft comes back in the Galley's shape
  // plus attribution / servingsAssumed / asWritten / uncertain, so MealSheet lands
  // both through one function.
  //
  // `input` is the function's own contract: { kind: "text", text } or
  // { kind: "images", images: [{ media_type, data_base64 }] }. Nothing is logged
  // here and nothing is kept — the images go up, the draft comes back (spec D5).
  //
  // Returns one of:
  //   { draft }    — ok
  //   { reason }   — a key into IMPORT_HINTS, shown by the SHEET in the card's hint
  //                  line, never a toast (walk defect 16): "not_a_recipe" |
  //                  "unreadable" (the function declined), "timeout" (504: the 75 s
  //                  model cap), "unreachable" (502), "offline", "session_expired",
  //                  "failed" (anything else — the reason is on the console)
  //   null         — the person pressed Never mind (AbortError, swallowed)
  // Every one has a next move the person can make in the card (sharper screenshot,
  // fewer of them, try again) and the staged input is kept for it.
  const requestRecipeImport = useCallback(async (input, { signal } = {}) => {
    if (!input || (input.kind !== "text" && input.kind !== "images")) return { reason: "failed" };
    const getToken = getTokenRef.current;
    if (!getToken) return { reason: "session_expired" };
    try {
      const token = await getToken({ template: "supabase" });
      if (!token) return { reason: "session_expired" };

      const res = await fetch(
        `${process.env.REACT_APP_SUPABASE_URL}/functions/v1/recipe-import`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal,
        },
      );

      const payload = await res.json().catch(() => null);
      // The function's own clean failures (its Anthropic call is capped at 75 s with
      // no retries, so these are never the platform's bare 503/504).
      if (res.status === 504) return { reason: "timeout" };
      if (res.status === 502) return { reason: "unreachable" };
      if (!res.ok) {
        console.warn(`[galley] recipe-import ${res.status}:`, payload?.error || "(no body)");
        return { reason: "failed" };
      }
      if (payload && payload.ok === false) {
        if (payload.reason === "not_a_recipe" || payload.reason === "unreadable") return { reason: payload.reason };
        console.warn("[galley] the reader came back with an unexpected answer:", payload.reason);
        return { reason: "failed" };
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload)
          || typeof payload.name !== "string" || !Array.isArray(payload.ingredients)) {
        console.warn("[galley] the recipe came back in an unexpected shape");
        return { reason: "failed" };
      }
      // Same escape-sequence repair as the Galley path, at the same boundary. The
      // function already does this before numbering; a second pass is a no-op on a
      // clean string and a guard against a draft that slipped through.
      const unescapeSteps = (v) => (typeof v === "string" ? v : "")
        .replace(/\\r\\n/g, "\n")
        .replace(/\\n/g, "\n")
        .replace(/\\t/g, " ")
        .trim();
      return { draft: { ...payload, instructions: unescapeSteps(payload.instructions) } };
    } catch (err) {
      // Thrown around fetch — classified by name, never by message, and the
      // message goes to the console only (2026-10-11: "Could not read the recipe:
      // Load failed" reached a phone that had gone offline mid-read).
      const kind = classifyFetchFailure(err);
      if (kind === "aborted") return null;                 // Never mind — silent
      console.error("requestRecipeImport error:", err?.message || err);
      if (kind === "offline") return { reason: "offline" }; // the card's hint; staged input kept
      return { reason: "failed" };
    }
  }, []);

  // includeOnHandIds: CATALOG_ITEM_IDs of on-hand ingredients to add THIS TIME
  // only (045). Deliberately a call argument rather than a stored flag — the RPC
  // does not touch meal_ingredients.on_hand, so "include this time" never quietly
  // becomes "include from now on". (removeMealIngredients — the prompt's "Remove from
  // this meal" — was deleted 2026-10-19, SPEC_all_on_hand D4: the recipe changes in Edit.)

  // ─────────────────────────────────────────────────────────────
  // Plan board placements (migration 047). Three pieces:
  //
  // loadPlacements / refreshPlacements — the board's rows as a meal_id →
  //   placement map: open placements on live meals plus the last day's cooks
  //   (lib/placementsRead, ff32fda — never every row the household ever had;
  //   skipped and older cooked rows stay on the server). Only sets state when the map actually changed,
  //   so the 2s Plan poll does not re-render the board on every tick.
  //   refreshPlacements is the polled entry point and skips while a reorder
  //   write is in flight.
  // appendPlacement — the add-path write for a meal with no row or a CLOSED
  //   row: max+1 for the household, ready/cooked/skipped all cleared, upserted
  //   so a closed placement (cooked or skipped weeks ago) REOPENS at the end
  //   of the board rather than reviving its old slot. Non-fatal by design:
  //   the meal is on the list whether or not this row lands.
  // clearReady — an add on an OPEN card that is already Ready: the meal has
  //   a new need again, so readiness clears; the slot is kept (a stepper bump
  //   is a servings change, not a re-plan).
  // reorderBoard — renumber the board 0..n-1 in one upsert batch. Optimistic;
  //   on failure the rows are reloaded and the board snaps back.
  // markCooked / skipMeal — THE TWO EXITS. A card leaves the board by a tap,
  //   never by side effect: wrap-up, decrements and other meals' adds never
  //   close a placement. skipMeal on a to-buy card zeroes the meal's pending
  //   rows first (removeMealFromList, as built) and then closes.
  // planMeal — PLAN WITHOUT ADDING (SPEC_meal_planning_v1_board_planned.md):
  //   an open placement at max+1 and nothing else. Planning and shopping are
  //   separate acts; the board's object says a meal is planned in this period
  //   and never drives the list on its own. A meal already open is a no-op.
  // lockIn / lockInAll — the reverse: put a planned card's groceries on the
  //   list through the existing add path (an open row keeps its slot). lockInAll
  //   runs lockIn over the ids it is given, in that order, and reports the
  //   count for ONE toast — never one per meal. ("Add to Shop" in the UI since
  //   v2 — same act as adding an item, so the same word; the names stay.)
  //   Never call either on a no-shop meal: the caller filters kind === 'meal'.
  // planNoShop — v2 (SPEC_meal_planning_v2_pick_commit_cook.md, 055/057): a
  //   night that needs no groceries. Leftovers / Eating out / Something else
  //   ('other', 057) are their OWN meals rows with kind, no ingredients, placed
  //   in the same action. Kinds of plan, not states: the board's three states
  //   (Planned / To buy / Ready) belong to meals only. They never touch
  //   the list and never become Ready (052's link condition has nothing to
  //   match). × is their only exit: skipMeal also soft-deletes the meals row,
  //   so a no-shop card is one-shot and can never be re-added.
  // markCooked, since 058 — the cook_meal RPC, not a client update: it closes
  //   the open placement AND writes a meal_cooks row in one transaction (D2),
  //   with ONE timestamp for both. A null return means no open placement was
  //   closed (D3: a partner got there first, or a double tap) — the meal is
  //   cooked, just not by this tap: reload, no toast. Clearing cooked_at on the
  //   placement at re-plan (appendPlacement) is now CORRECT: the placement is
  //   the plan; the log keeps the history.
  // loadCooks — the household's meal_cooks reduced to meal_id → { lastCookedAt,
  //   count }; newest-first read, first row per meal is lastCookedAt.
  // madeBefore — the library's filter: meal ids with at least one cook in the
  //   log (D5). Re-planning no longer removes a meal from this set; the Plan
  //   welcome's copy ("Add a meal" vs "Add your first meal") follows for free.
  // upNext — the head of the open queue, for Home.
  //
  // Rows close, they don't die: there is no DELETE policy, so a client delete
  // would match zero rows and raise nothing (041) — don't write one.
  // ─────────────────────────────────────────────────────────────
  // plannedAt (063, 2026-10-18): when this placement was last (re)planned — stamped by
  // appendPlacement only; null on rows older than 063 (readers fall back to the meal's
  // last cook). Read by the recipe view's "bought for this meal" window.
  const rowToPlacement = (r) => ({ sortOrder: r.sort_order, readyAt: r.ready_at ?? null, cookedAt: r.cooked_at ?? null, skippedAt: r.skipped_at ?? null, plannedAt: r.planned_at ?? null });
  const samePlacement = (a, b) => !!a && !!b && a.sortOrder === b.sortOrder && a.readyAt === b.readyAt && a.cookedAt === b.cookedAt && a.skippedAt === b.skippedAt && a.plannedAt === b.plannedAt;
  const setPlacementsBoth = (next) => { placementsRef.current = next; setPlacements(next); };
  // §Polling discipline — placements backoff. The 2s meal tick keeps ticking
  // (it is App.js's interval); this ref tells the POLLED entry (refreshPlacements)
  // to sit out until `until`. Each non-auth failure doubles the wait,
  // 2s → 4s → 8s → 16s → 30s cap; the first success resets it. Backoff is for
  // network/5xx only — an auth failure never retries (stopOnAuthFailure).
  const PLACEMENTS_BACKOFF_BASE_MS = 2000;
  const PLACEMENTS_BACKOFF_CAP_MS = 30000;
  const placementsBackoffRef = useRef({ delayMs: PLACEMENTS_BACKOFF_BASE_MS, until: 0 });
  async function loadCooks(db, hh) {
    const { data, error: err, status: ckStatus } = await db
      .from("meal_cooks")
      .select("meal_id, cooked_at")
      .eq("household_id", hh.id)
      .order("cooked_at", { ascending: false })
      .limit(1000);   // a known bound (years of cooking); a summary view replaces it when it matters
    if (err) {
      if (!stopOnAuthFailure(err, ckStatus)) console.warn("loadCooks (non-fatal):", err.message);
      return;
    }
    assertNotTruncated(data, 1000, "meal_cooks");   // newest 1000: a cut drops the oldest cooks' counts (ff32fda audit)
    if (householdRef.current?.id !== hh.id) return;   // switched households mid-read
    setCooks(cooksFromRows(data));   // always rebuilt from the server's rows (src/lib/cooks.js)
    setCooksLoadedFor(hh.id);
  }

  async function loadPlacements(db, hh) {
    const mark = readMark(placementHoldsRef.current);   // A1: this read is older than any hold settled after now
    // The open read, paged (ff32fda): a reply of exactly 1000 rows is never taken as the whole board.
    const { data, error: err, status: plStatus, truncated } = await readPlacements(db, hh.id);
    if (err) {
      if (stopOnAuthFailure(err, plStatus)) return;
      const b = placementsBackoffRef.current;
      b.delayMs = Math.min(b.delayMs * 2, PLACEMENTS_BACKOFF_CAP_MS);
      b.until = Date.now() + b.delayMs;
      console.error("loadPlacements error:", err.message, `— next try in ${b.delayMs / 1000}s`);
      return;
    }
    placementsBackoffRef.current = { delayMs: PLACEMENTS_BACKOFF_BASE_MS, until: 0 };
    if (householdRef.current?.id !== hh.id) return;   // switched households mid-read
    if (!freshRead(placementHoldsRef.current, mark)) return;   // a read sent later is already on screen (A1)
    placementsLoadedForRef.current = hh.id;
    // Truncated (MAX_PAGES full pages; the read_truncated span has gone): what came back updates the map and
    // nothing is dropped for being absent, since absent may only mean cut.
    const read = truncated ? { ...placementsRef.current } : {};
    (data || []).forEach((r) => { read[r.meal_id] = rowToPlacement(r); });
    // A placement shown before its write landed stays until a read sent after the write settled (pendingHolds).
    const next = applyHoldsToMap(read, placementHoldsRef.current, mark);
    const prev = placementsRef.current;
    const prevKeys = Object.keys(prev);
    const same = prevKeys.length === Object.keys(next).length
      && prevKeys.every((k) => samePlacement(next[k], prev[k]));
    if (same) return;
    // 058: a changed cookedAt anywhere (a partner's cook, a re-plan clearing
    // one, this device's own cook confirmed) is the one signal that the log
    // moved — re-read it once, off the poll that already ran. Also fires on the
    // first load after a switch (prev empty), a cheap duplicate of Effect 2's read.
    const cookChanged = Object.keys(next).some((k) => next[k].cookedAt !== (prev[k]?.cookedAt ?? null))
      || prevKeys.some((k) => !next[k] && prev[k].cookedAt);
    setPlacementsBoth(next);
    if (cookChanged) await loadCooks(db, hh);
  }

  const refreshPlacements = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return;
    if (reorderPendingRef.current > 0) return;
    if (Date.now() < placementsBackoffRef.current.until) return;   // backing off after a failure
    await loadPlacements(db, hh);
  // loadPlacements is a stable hook-scope function (uses refs).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // THE CONFIRMATION FIX (2026-12-02): the ✓ / "This week" shows at the tap, not after two round trips. The next
  // sort_order comes from the placements already read (the open ones and the last day's cooks, ff32fda: max+1
  // over them still lands after every open card, and the server's max over all rows, below, is never lower); only before the first read of this household does it still ask the server. The placement is shown and
  // HELD (pendingHolds) before the upsert is sent, settled when it lands, and on a failure released with the old
  // entry put back — the caller's error says why. Nothing in the order changed: the same row is written.
  async function appendPlacement(db, hh, mealId) {
    let sortOrder;
    if (placementsLoadedForRef.current === hh.id) {
      sortOrder = Object.values(placementsRef.current).reduce((m, p) => Math.max(m, p.sortOrder ?? -1), -1) + 1;
    } else {
      const { data: top, error: mErr } = await db
        .from("meal_placements")
        .select("sort_order")
        .eq("household_id", hh.id)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (mErr) throw mErr;
      sortOrder = (top?.sort_order ?? -1) + 1;
    }
    // 063: planned_at is stamped HERE and only here — the one write that opens (or
    // reopens) a placement. Reorder, Ready, cook and skip never touch it.
    const plannedAt = new Date().toISOString();
    const had = placementsRef.current[mealId];
    const placement = { sortOrder, readyAt: null, cookedAt: null, skippedAt: null, plannedAt };
    const holds = placementHoldsRef.current;
    holdValue(holds, mealId, placement);
    setPlacementsBoth({ ...placementsRef.current, [mealId]: placement });
    let uErr = null;
    try {
      ({ error: uErr } = await db
        .from("meal_placements")
        .upsert({
          household_id: hh.id,
          meal_id: mealId,
          sort_order: sortOrder,
          ready_at: null,
          cooked_at: null,
          skipped_at: null,
          planned_at: plannedAt,
          updated_at: plannedAt,
          updated_by: internalUserIdRef.current,
        }, { onConflict: "household_id,meal_id" }));
    } catch (e) { uErr = e; }
    if (holds !== placementHoldsRef.current) { if (uErr) throw uErr; return; }   // switched households meanwhile
    if (uErr) {
      releaseHold(holds, mealId);
      const back = { ...placementsRef.current };
      if (had) back[mealId] = had; else delete back[mealId];
      setPlacementsBoth(back);
      throw uErr;
    }
    settleHold(holds, mealId);
  }

  async function clearReady(db, hh, mealId) {
    const { error: err } = await db
      .from("meal_placements")
      .update({ ready_at: null, updated_at: new Date().toISOString(), updated_by: internalUserIdRef.current })
      .eq("household_id", hh.id)
      .eq("meal_id", mealId);
    if (err) throw err;
    const cur = placementsRef.current[mealId];
    if (cur) setPlacementsBoth({ ...placementsRef.current, [mealId]: { ...cur, readyAt: null } });
  }

  // One-column close for the two exits. Optimistic: the card leaves on this
  // render; on failure the rows are reloaded and it comes back.
  async function closePlacement(db, hh, mealId, column) {
    const prev = placementsRef.current;
    const cur = prev[mealId];
    const stamp = new Date().toISOString();
    if (cur) setPlacementsBoth({ ...prev, [mealId]: { ...cur, [column === "cooked_at" ? "cookedAt" : "skippedAt"]: stamp } });
    const { error: err } = await db
      .from("meal_placements")
      .update({ [column]: stamp, updated_at: stamp, updated_by: internalUserIdRef.current })
      .eq("household_id", hh.id)
      .eq("meal_id", mealId);
    if (err) { await loadPlacements(db, hh); throw err; }
  }

  const markCooked = useCallback(async (mealId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId) return false;
    // Optimistic close (the card mutes at once; the ✓ Cooked afterglow is unchanged).
    const prev = placementsRef.current;
    const cur = prev[mealId];
    if (cur) setPlacementsBoth({ ...prev, [mealId]: { ...cur, cookedAt: new Date().toISOString() } });
    const { data: cookedAt, error: err } = await db.rpc("cook_meal", { p_household_id: hh.id, p_meal_id: mealId });
    if (err) {
      await loadPlacements(db, hh);
      console.error("markCooked error:", err.message);
      setError(`Could not mark cooked: ${err.message}`);
      return false;
    }
    // The placement is closed (by this tap, or a partner's a moment ago): the meal
    // lets go of every live link it holds — at R1 the whole cart — so a re-plan
    // starts over (src/lib/mealLinks.js). The rows stay where they are.
    let live = null;
    try {
      live = await fetchLiveMealLinks(db, { householdId: hh.id, mealId });
    } catch (e) {
      warnLinkRelease(e, { householdId: hh.id, mealId, path: "cook-read", links: 0 });
    }
    if (live) await releaseLinksOrWarn(db, { householdId: hh.id, mealId, path: "cook", listItemIds: linksToRelease(live) });
    if (cookedAt == null) {
      // D3: nothing was closed — a partner's tap or a double tap already cooked
      // it. The truth is on the server; read it back. No toast: the meal is cooked.
      // No cook of OURS to rate or photograph (S3: no id, no controls).
      setCookIdsByMeal((prev) => ({ ...prev, [mealId]: null }));
      await loadPlacements(db, hh);
      await loadCooks(db, hh);
      reportSuccess();
      return true;
    }
    // The server's timestamp replaces the optimistic one (it is also the log row's).
    const now = placementsRef.current;
    if (now[mealId]) setPlacementsBoth({ ...now, [mealId]: { ...now[mealId], cookedAt } });
    // S3: the new cook's id, found by the returned timestamp (src/lib/cooks.js).
    const found = await resolveCookId(db, { householdId: hh.id, mealId, cookedAt });
    setCookIdsByMeal((prev) => ({ ...prev, [mealId]: found.id }));
    // The count is RE-READ, never incremented (2026-10-19): the placements poll may already
    // have re-read the log mid-cook (cookChanged → loadCooks), and a +1 on top of that
    // counted one cook twice ("5 times" over 4 rows). The placement stays optimistic.
    await loadCooks(db, hh);
    reportSuccess();
    return true;
  // loadPlacements / loadCooks are stable hook-scope functions (use refs).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess]);

  // zeroList: the caller's knowledge that the card is to-buy (ready_at null).
  // Zeroing first, closing second: if the list write fails the card stays and
  // says so, rather than leaving a closed placement over live pending rows.
  const skipMeal = useCallback(async (mealId, { zeroList = true } = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId) return false;
    if (zeroList) { const ok = await removeMealFromList(mealId); if (!ok) return false; }
    try { await closePlacement(db, hh, mealId, "skipped_at"); }
    catch (err) { console.error("skipMeal error:", err.message); setError(`Could not skip meal: ${err.message}`); return false; }
    // 055: a no-shop card (kind leftovers | out) is one-shot — its meals row
    // goes with the placement so nothing can re-add it. The kind check is IN
    // the predicate, so this write matches zero rows for a real recipe and
    // needs no lookup. Best-effort: the card is gone either way (boardMeals
    // reads from `meals`, which excludes deleted rows, and the placement is
    // closed); a stranded no-shop row is inert and never reaches the library
    // (kind filter).
    try {
      const { error: dErr } = await db
        .from("meals")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", mealId)
        .eq("household_id", hh.id)
        .neq("kind", "meal")
        .is("deleted_at", null);
      if (dErr) throw dErr;
    } catch (dErr) { console.warn("skipMeal no-shop soft-delete (non-fatal):", dErr.message); }
    reportSuccess();
    return true;
  // closePlacement is a stable hook-scope function (uses refs).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess, removeMealFromList]);

  const planMeal = useCallback(async (mealId) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !mealId) return false;
    const cur = placementsRef.current[mealId];
    if (cur && !cur.cookedAt && !cur.skippedAt) return true;   // already on the board
    try { await appendPlacement(db, hh, mealId); reportSuccess(); return true; }
    catch (err) { console.error("planMeal error:", err.message); setError(`Could not plan meal: ${err.message}`); return false; }
  // appendPlacement is a stable hook-scope function (uses refs).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess]);

  // planNoShop(kind, name?, fromMealIds?) → meal id | null. Insert the meals
  // row, then place it at max+1 — one client action. The name defaults to the
  // card's label so the board and Home always have something to say.
  // fromMealIds (056): 0..n source meals for leftovers; stored null when empty
  // so the column has one "none", never [].
  const planNoShop = useCallback(async (kind, name = null, fromMealIds = null) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return null;
    if (kind !== "leftovers" && kind !== "out" && kind !== "other") { console.error("planNoShop: bad kind", kind); return null; }
    const label = (name || "").trim() || (kind === "leftovers" ? "Leftovers" : kind === "out" ? "Eating out" : "Something else");
    try {
      const { data: meal, error: mErr } = await db
        .from("meals")
        .insert({
          household_id: hh.id,
          name: label,
          kind,
          from_meal_ids: kind === "leftovers" && Array.isArray(fromMealIds) && fromMealIds.length > 0 ? fromMealIds : null,
          base_servings: 1,
          created_by: internalUserIdRef.current,
        })
        .select("id")
        .single();
      if (mErr) throw mErr;
      await appendPlacement(db, hh, meal.id);
      reportSuccess();
      return meal.id;
    } catch (err) {
      console.error("planNoShop error:", err.message);
      setError(`Could not add ${label} to the board: ${err.message}`);
      return null;
    }
  // appendPlacement is a stable hook-scope function (uses refs).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess]);

  // Made before (D5) — see the block comment above. The cook log, not the
  // placement's cooked_at, so a re-plan cannot empty it.
  const madeBefore = useMemo(() => new Set(Object.keys(cooks)), [cooks]);

  // The head of the open queue — what Home shows as "Up next" (never
  // "Tonight": that is earned in Days v2 when planned_for = today).
  const upNext = useMemo(() => {
    let head = null;
    Object.entries(placements).forEach(([mealId, p]) => {
      if (p.cookedAt || p.skippedAt) return;
      if (!head || p.sortOrder < head.sortOrder) head = { mealId, sortOrder: p.sortOrder, readyAt: p.readyAt };
    });
    return head;
  }, [placements]);

  const reorderBoard = useCallback(async (orderedMealIds) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh || !orderedMealIds?.length) return false;
    const prev = placementsRef.current;
    const next = { ...prev };
    orderedMealIds.forEach((id, i) => { next[id] = { ...(prev[id] || { readyAt: null, cookedAt: null, skippedAt: null }), sortOrder: i }; });
    // Optimistic: the board re-sorts on this render. A meal that had no row
    // (legacy data, a race) is in orderedMealIds too, so it gets one here.
    // Only sort_order is written: the upsert's conflict update touches the
    // columns in the payload and leaves the queue timestamps alone.
    setPlacementsBoth(next);
    reorderPendingRef.current += 1;
    let ok = false;
    try {
      const now = new Date().toISOString();
      const rows = orderedMealIds.map((id, i) => ({
        household_id: hh.id,
        meal_id: id,
        sort_order: i,
        updated_at: now,
        updated_by: internalUserIdRef.current,
      }));
      const { error: err } = await db
        .from("meal_placements")
        .upsert(rows, { onConflict: "household_id,meal_id" });
      if (err) throw err;
      reportSuccess();
      ok = true;
    } catch (err) {
      console.error("reorderBoard error:", err.message);
    }
    reorderPendingRef.current -= 1;
    if (!ok) await loadPlacements(db, hh);
    return ok;
  // loadPlacements is a stable hook-scope function (uses refs).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportSuccess]);

  // The placement decision on add (050): no row or a CLOSED row → reopen at the
  // end of the board (appendPlacement); an OPEN row → keep its slot — a stepper
  // bump is a servings change, not a re-plan — and if it was Ready, clear
  // that, because the meal has a new need again.
  // opts.onTransient / opts.onError (the picker's pattern): told when the add did NOT happen, so a caller can tell
  // "nothing to add" (0) from "not sent" — both return 0.
  // A meal that has landed on the list gets its board slot (one add, or a held one when it lands). landed: { mealId,
  // count, before: the placement as it was when the add answered }.
  async function placeLandedMeals(db, hh, landed) {
    // The placement is written in the SAME action as the add so the card has a slot the moment it appears (047).
    // Non-fatal: log, never toast. The decision reads the placement as it was when the add answered (e.before).
    let reread = false;
    for (const e of landed) {
      try {
        const cur = e.before;
        const open = !!cur && !cur.cookedAt && !cur.skippedAt;
        if (!open) await appendPlacement(db, hh, e.mealId);
        else if (cur.readyAt) await clearReady(db, hh, e.mealId);
        // 064: re-read so the ready stamp shows on every surface at once.
        if (!e.count) reread = true;
      } catch (pErr) { console.warn("placement on add (non-fatal):", pErr.message); }
    }
    if (reread) await loadPlacements(db, hh);
  }

  // addMealsToList(entries, opts) → counts, one per entry (0 when it didn't land). entries: [{ mealId, servings,
  // includeOnHandIds }]. THE CONFIRMATION FIX (2026-12-02): the adds are sent at ONCE — add_meal_to_list takes the
  // household's advisory lock before it resolves the cycle (064), so the server runs them one at a time and a
  // second never opens a second cycle — and opts.onAdded(counts) is called the moment they have answered: the add
  // has landed, so the caller confirms it then (the toast), not after the reloads below (the placement, the cycle,
  // the list, telemetry — 4–6 more round trips, 2+ s on a slow signal). Everything after onAdded is what one add did
  // before, in the same order; a failure there is no longer reported as "Could not add" — the add had landed.
  // opts.onTransient / opts.onError (the picker's pattern): told when an add did NOT happen, so a caller can tell
  // "nothing to add" (0) from "not sent" — both count 0.
  const addMealsToList = useCallback(async (entries, opts = {}) => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    const all = (entries || []).filter((e) => e && e.mealId);
    if (!db || !hh || !all.length) return (entries || []).map(() => 0);
    // A meal with an item in a trip whose Wrap up hasn't landed waits as a whole (SPEC_one_wrap_up U14).
    const over = typeof navigator !== "undefined" && navigator.onLine === false ? null : wrapOverHere(hh.id);
    const heldCounts = new Map();
    if (over && askQueueRef.current.householdId === hh.id) {
      const a = askQueueRef.current;
      all.forEach((e) => {
        const meal = mealsLatestRef.current.find((m) => m.id === e.mealId);
        const items = mealItems(meal?.meal_ingredients, e.servings ?? 1, e.includeOnHandIds);
        if (!items.some((it) => holdsAdd(over, a.list, it.id))) return;
        const held = cleanHeld({ kind: "meal", runId: crypto.randomUUID(), tapAt: new Date().toISOString(), mealId: e.mealId, name: meal.name, servings: e.servings ?? 1, include: e.includeOnHandIds || [], items });
        if (!held) return;
        a.list = [...a.list, held];
        heldCounts.set(e, items.length);
      });
      if (heldCounts.size) { persistAskQueue(); publishAskQueue(); }
    }
    const list = all.filter((e) => !heldCounts.has(e));
    if (!list.length) { const n = all.map((e) => heldCounts.get(e)); try { opts.onAdded?.(n); } catch (e) { console.warn("onAdded:", e); } return n; }
    // DXA: which catalog ids were LIVE before the adds — read from server state so the per-ingredient emission
    // below can tell a fresh row (new or revived tombstone) from a bump of a row already on the list.
    const liveBefore = new Set(listRowsRef.current.map((r) => r.catalogItemId));
    // The RPC resolves the open cycle SERVER-SIDE (opening one if none) — do NOT auto-open here. A client
    // auto-open is redundant and was itself a double-open-cycle contributor. Pass activeCycleRef only as a hint;
    // the RPC ignores it unless it names a genuinely-open cycle.
    const results = await Promise.all(list.map(async (e) => {
      try {
        const { data, error: err } = await db.rpc("add_meal_to_list", {
          p_meal_id: e.mealId,
          p_servings: e.servings ?? 1,
          p_cycle_id: activeCycleRef.current?.id || null,
          p_include_on_hand_ids: e.includeOnHandIds || [],
        });
        if (err) throw err;
        return { ok: true, count: data || 0 };
      } catch (err) {
        return { ok: false, err };
      }
    }));
    results.forEach((r) => {
      if (r.ok) return;
      console.error("addMealToList error:", r.err.message);
      if (classifyFetchError(r.err) === 'transient') { reportTransientFailure(); opts.onTransient?.(); } else { setError(`Could not add meal to list: ${r.err.message}`); opts.onError?.(); }
    });
    const landed = [];
    list.forEach((e, i) => { if (results[i].ok) landed.push({ ...e, count: results[i].count, before: placementsRef.current[e.mealId] }); });
    const counts = all.map((e) => { if (heldCounts.has(e)) return heldCounts.get(e); const i = list.indexOf(e); return results[i].ok ? results[i].count : 0; });
    if (!landed.length) return counts;
    reportSuccess();
    // 064 (SPEC_all_on_hand): a count of 0 is the all-on-hand add — the RPC stamped the OPEN placement ready. Shown
    // now ("Everything's in"), held like the ✓ (settled: the RPC has answered) until a read sent after it.
    const stamp = new Date().toISOString();
    landed.forEach((e) => {
      const cur = e.before;
      if (e.count || !cur || cur.cookedAt || cur.skippedAt || cur.readyAt) return;
      const p = { ...cur, readyAt: stamp };
      holdValue(placementHoldsRef.current, e.mealId, p);
      settleHold(placementHoldsRef.current, e.mealId);
      setPlacementsBoth({ ...placementsRef.current, [e.mealId]: p });
    });
    try { opts.onAdded?.(counts); } catch (e) { console.warn("onAdded:", e); }
    try {
      await placeLandedMeals(db, hh, landed);
      // Re-sync the active cycle (the RPC may have opened one) + refresh the
      // list so quantities and provenance reflect immediately.
      await loadActiveCycle(db, hh.id);
      await loadListItems(db, hh.id);
      reportSuccess();
    } catch (err) {
      console.warn("addMealToList (after the add landed):", err.message);
      if (classifyFetchError(err) === 'transient') reportTransientFailure();
    }
    // DXA event, source: 'meal' — one item_added_to_list per ingredient row the adds put ON the list fresh (new
    // or revived), never for one they merely bumped, attributed to the FIRST meal (in the order given) that needs
    // it: the same events the adds made one at a time (the second meal saw the first's row as live). The RPC
    // returns only a count, so the ingredient lists are read here, telemetry-only, with the same on_hand predicate
    // the RPC applies (044): on_hand rows count only when included this time. Own try/catch, console.warn only —
    // never blocks or throws into the add.
    try {
      const liveNow = new Set(listRowsRef.current.map((r) => r.catalogItemId));
      const emitted = new Set();
      const reads = await Promise.all(landed.map((e) => db
        .from("meal_ingredients")
        .select("catalog_item_id, on_hand, catalog_items(category, is_global)")
        .eq("meal_id", e.mealId)
        .is("deleted_at", null)));
      landed.forEach((e, i) => {
        const { data: ings, error: iErr } = reads[i];
        if (iErr) throw iErr;
        const includeSet = new Set(e.includeOnHandIds || []);
        for (const ing of ings || []) {
          const cid = ing.catalog_item_id;
          if (ing.on_hand && !includeSet.has(cid)) continue;   // skipped by the RPC
          if (liveBefore.has(cid) || !liveNow.has(cid) || emitted.has(cid)) continue; // bump, not landed, or the earlier meal's
          emitted.add(cid);
          tracer.startSpan("item_added_to_list", {
            attributes: {
              catalog_item_id: cid,
              category: ing.catalog_items?.category ?? null,
              is_custom: ing.catalog_items ? !ing.catalog_items.is_global : null,
              household_id: hh.id,
              source: "meal",
              meal_id: e.mealId,
              "workflow.name": "item_added_to_list",   // rum.workflow.count (SPEC_one_list_dashboard)
            },
          }).end();
          onItemAddedRef.current();
        }
      });
    } catch (e) {
      console.warn("[rum] item_added_to_list (meal) event failed:", e);
    }
    return counts;
  // loadListItems is a stable hook-scope function (uses refs); matches the
  // ref-based pattern used by updateQty et al.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportTransientFailure, reportSuccess]);

  // One meal: addMealsToList with one entry. opts.onAdded(count) — the moment the add has landed (the toast).
  const addMealToList = useCallback(async (mealId, servings = 1, includeOnHandIds = [], opts = {}) => {
    if (!mealId) return 0;
    const [count] = await addMealsToList([{ mealId, servings, includeOnHandIds }], {
      onTransient: opts.onTransient,
      onError: opts.onError,
      onAdded: opts.onAdded ? (cs) => opts.onAdded(cs[0]) : undefined,
    });
    return count || 0;
  }, [addMealsToList]);

  // lockIn is the add path; the placement decision inside addMealToList keeps
  // an open card's slot. Exposed by name so the board's button and the
  // library's Add read as the same act.
  const lockIn = useCallback(async (mealId) => addMealToList(mealId, 1), [addMealToList]);

  // Add all. { added, readyOnHand, items }: added = meals that put rows on the list; readyOnHand = meals with every
  // ingredient on hand, which 064 stamped ready instead (the placement shown at once by addMealsToList); items = the
  // ingredients the adds processed (add_meal_to_list's counts), for "Added N". The adds go together (addMealsToList);
  // opts.onAdded(tally) is called the moment they have answered — the bulk card's toast.
  const lockInAll = useCallback(async (mealIds, opts = {}) => {
    const ids = mealIds || [];
    const tally = (counts) => {
      let added = 0, readyOnHand = 0, items = 0;
      ids.forEach((id, i) => {
        const count = counts[i] || 0;
        items += count;
        if (count > 0) added += 1;
        else if (placementsRef.current[id]?.readyAt) readyOnHand += 1;
      });
      return { added, readyOnHand, items };
    };
    const counts = await addMealsToList(ids.map((id) => ({ mealId: id, servings: 1 })), opts.onAdded ? { onAdded: (cs) => opts.onAdded(tally(cs), cs) } : {});
    return tally(counts);
  }, [addMealsToList]);

  const fetchMealProvenance = useCallback(async () => {
    const db = supabaseRef.current;
    const hh = householdRef.current;
    if (!db || !hh) return {};
    // Joined through list_items so we can key by catalog_item_id (the list
    // renders by item, not by list_item row id). !inner drops rows whose
    // list_item is gone; RLS gates via list_item membership.
    const { data, error: err } = await db
      .from("list_item_meals")
      .select("meal_id, add_count, list_items!inner(catalog_item_id, household_id, deleted_at, status), meals!inner(name, deleted_at, created_by)")
      .eq("list_items.household_id", hh.id)
      .is("list_items.deleted_at", null)
      // A soft-deleted meal must never surface a phantom "from [meal]" badge
      // on Shop (same defect family as the 2026-07-30 phantom-meal bug).
      .is("meals.deleted_at", null);
    if (err) { console.error("fetchMealProvenance error:", err.message); return {}; }
    const map = {};
    (data || []).forEach((row) => {
      const ci = row.list_items?.catalog_item_id;
      if (!ci) return;
      if (!map[ci]) map[ci] = [];
      // created_by is the meal's AUTHOR, which is the only per-meal person
      // this schema records — list_item_meals has no user column, so "who
      // tapped Add" is genuinely not stored anywhere. The provenance line
      // attributes the meal, not the add.
      // status rides along for the board: a meal with no pending row left is
      // "Ready to cook" and offers no remove (there is nothing left to zero).
      map[ci].push({ mealId: row.meal_id, name: row.meals?.name, createdBy: row.meals?.created_by ?? null, addCount: row.add_count, status: row.list_items?.status ?? null });
    });
    // A meal held for a Wrap up (SPEC_one_wrap_up U14) is on the list here already.
    heldHere(hh.id).filter((e) => e.kind === "meal" && !e.landed).forEach((e) => e.items.forEach((it) => {
      map[it.id] = [...(map[it.id] || []), { mealId: e.mealId, name: e.name, createdBy: null, addCount: 1, status: "pending" }];
    }));
    return map;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // THE OVERLAY (SPEC_ask_offline D3; lib/askQueue shownListState): Paige's list shows each queued Ask landing
  // now, the way land_ask_picks will apply it, each touched row with the "not shared yet" dot. The one place
  // it applies: what the hook hands out. Everything inside the hook (listRowsRef, the cache and its
  // signature, the queued Wrap up) keeps the server's rows. A landing leaves it on the read after its replay.
  const shown = useMemo(
    () => shownListState({ listRows, quantities, checked, queuedChecks, askQueue, appliedReadNo, me: internalUserIdRef.current }),
    [listRows, quantities, checked, queuedChecks, askQueue, appliedReadNo]);
  // What a tap's intent starts from (toggleChecked): the checked state as drawn.
  shownCheckedRef.current = shown.checked;

  return {
    quantities: shown.quantities, checked: shown.checked, prices, categoryAvgPrices, addedByMap, contributorsMap, household, householdMembers, catalogMap, setCatalogMap, listRows: shown.listRows, updateFullName,
    hiddenCatalogItems, loading, householdReady, bootstrapped, error, dismissError,
    // A5: per active household — false until that place's rows have been read once.
    membersLoaded: !!household?.id && membersLoadedFor === household.id,
    cooksLoaded: !!household?.id && cooksLoadedFor === household.id,
    catalogLoaded: !!household?.id && catalogLoadedFor === household.id,
    asksLoaded: !!household?.id && asksLoadedFor === household.id,
    adjustQty, removeItem, updatePrice, toggleChecked, clearAll, updateBudgetGoal, readFamilyPrice,
    queuedChecks: shown.queuedChecks, queuedWrap, needsSignal, clearNeedsSignal,
    landAskPicks, asks, fetchAsks, refreshAsks, createAsk, updateAsk, deleteAsk, fetchAskDeleter, fetchListRemovals, itemPhotos, setItemPhoto,
    hideItem, deleteItem, removeFromList, createInvite, acceptInvite, restoreHiddenByCategory, unhideItem, toggleStaple, renameItem, setItemCategory, refreshCatalog,
    savedCategories, createHouseholdCategory, renameHouseholdCategory, deleteHouseholdCategory, categoryPrices, setHouseholdCategoryPrice,
    createHousehold, renameHousehold, refreshMembers,
    referralCode, joinHouseholdByCode, discardUnclaimedHousehold,
    fetchMeals, createMeal, updateMeal, setMealOccasion, deleteMeal, requestMealSuggestion, requestRecipeImport, removeMealFromList, decrementMealBatch, createCatalogItem, materializePendingIngredients, createCatalogItemNow, addMealToList, fetchMealProvenance, onListChangedRef, onItemAddedRef,
    placements, refreshPlacements, reorderBoard, markCooked, cookIdsByMeal, skipMeal, upNext, planMeal, lockIn, lockInAll, planNoShop, madeBefore, cooks,
    uploadHouseholdPhoto, updateHouseholdBanner, removeHouseholdPhoto,
    addMealPhoto, uploadMealPhoto, saveMealPhoto, setPhotoKind, removeMealPhoto, fetchMealPhotos, rateCook, fetchCookRatings,
    giveMeal, copyGiftPhoto, revokeMealGifts, fetchMealGifts, previewMealGift, recordMealGiftReceipt, acceptGiftPhoto,
    activeCycle, activeSession, openCycle, startSession, wrapUpTrip, sessionsReadFor,
    wrappedAt, finishWrapUps, partnerSession, storeSuggestions, checkedByMap, refreshSessions, ensureSession, setSessionStore, recordListEvent,
    eventRows, eventRowsReadFor, toggleEventChecked, wrapUpEvents, adjustEventQty, removeListRows, undoListRemoval,
    fetchTripReality, answerTripReality, tripTotals, checkedHere,
    supabase: supabaseRef.current,
    _supabase: supabaseRef,
    _household: householdRef,
    _clerkId: clerkIdRef,
    _internalUserId: internalUserIdRef,
    // v2 toasts read the live row count AFTER an add ("14 items on the list");
    // loadListItems sets this ref synchronously, where the `listRows` state
    // the caller closed over is a render behind.
    _listRows: listRowsRef,
  };
}

