// src/contexts/ActiveHouseholdContext.js
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { trace } from "@opentelemetry/api";
import { createSupabaseClient } from "../lib/supabaseClient";
import { setHousehold } from "../rum";
import { isPollingOpen, subscribePresenceRequests } from "../lib/authHealth";
import { classifyFetchError, classifyAuthFailure } from "../lib/classifyFetchError";
import { scheduleHoldRetry } from "../lib/holdRetry";
import { readsOpen, subscribeRefresh } from "../lib/pollPace";
// A6 (Amendment 2026-09-27): the remembered active place is PER USER
// (`activeHouseholdId:<clerkId>`), legacy per-browser key adopted once — see
// src/lib/rememberedHousehold.js.
import { pickActiveHousehold, rememberHousehold } from "../lib/rememberedHousehold";
import { clearCheckStorage } from "../lib/checkQueue";
// Events slice 1: one row shape for all three get_my_households reads (flag off: today's { id, name, role }).
import { householdFromRow } from "../lib/events";
import { EVENTS_ENABLED } from "../lib/featureFlags";
// Every read is numbered as it starts, so a late one can't bring back a name changed since (lib/placeNames).
import { placeNames } from "../lib/placeNames";
import { eventItems, withEventItems } from "../lib/eventItems";

const ActiveHouseholdContext = createContext(null);

// Resolves to the provider SplunkOtelWeb.init() registers in src/rum.js. Module-level is
// safe: getTracer returns a proxy that binds to the real provider once registered, so
// import order does not matter. With no RUM token (local dev) the API's no-op provider
// stands in and these spans cost nothing.
const tracer = trace.getTracer("ourprovisions-app");

// clerkId arrives already gated on the LIVE session (App.js passes undefined the
// moment the session is not live — Clerk signed out, or the token gone
// LOST_STREAK ticks running), and sessionId keys the two effects below so the
// same person signing back in re-resolves. See SPEC_auth_state_ui_gating.md.
export function ActiveHouseholdProvider({ getToken, clerkId, sessionId, onRemoval, children }) {
  const [myHouseholds, setMyHouseholds] = useState([]);
  const [activeHouseholdId, setActiveHouseholdId] = useState(null);
  const [loadingHouseholds, setLoadingHouseholds] = useState(true);
  // A7 (Amendment 2026-09-27): the initial get_my_households used to give up on
  // any error, leaving the lens null with loadingHouseholds false — which read
  // downstream as "this person has no place". A transient failure now HOLDS
  // (loadingHouseholds stays true) and retries on the A2 backoff, bumping
  // `householdsAttempt`; only a real error ends the load, and it sets
  // `householdsReadFailed` so the adopt effect in App.js knows the read
  // errored rather than returned.
  const [householdsAttempt, setHouseholdsAttempt] = useState(0);
  const householdsHoldRef = useRef({ key: null, failures: 0 });
  const [householdsReadFailed, setHouseholdsReadFailed] = useState(false);
  // A5b (Addendum 2026-09-27): the clerkId whose places list has been read
  // successfully at least once this session. Set ONLY on a successful read,
  // cleared by the sign-out reset — mirrors useProvisions' membersLoadedFor.
  // `householdsLoaded` (below) compares it to the current clerkId, so the
  // Places sheet never draws "Your places" as empty before it has loaded (V11:
  // "+ Create new place" alone, under a held read, invites a duplicate place).
  const [householdsLoadedFor, setHouseholdsLoadedFor] = useState(null);

  // Stable ref so the effect doesn't re-fire when getToken identity changes each render.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  // Mirrors clerkId for switchHousehold, which writes the per-user key (A6)
  // and must keep a stable identity (it sits in other callbacks' deps).
  const clerkIdRef = useRef(clerkId);
  clerkIdRef.current = clerkId;

  // Keep a ref in sync so switchHousehold can validate ids without capturing stale state.
  const myHouseholdsRef = useRef([]);

  // Mirrors activeHouseholdId each render; read by the presence-check interval (step 2).
  const activeHouseholdIdRef = useRef(null);
  activeHouseholdIdRef.current = activeHouseholdId;

  // Wall-clock stamp of when the lens last MOVED to a different household. Instrumentation
  // only — nothing branches on it. It answers the question the removal trace exists to
  // settle: was the household the poll just declared gone one the user had been sitting in
  // for an hour, or one they switched into three seconds ago? The latter is a race with
  // membership propagation, not a removal.
  const activeSinceRef = useRef(null);
  const prevActiveIdRef = useRef(null);
  if (prevActiveIdRef.current !== activeHouseholdId) {
    prevActiveIdRef.current = activeHouseholdId;
    activeSinceRef.current = activeHouseholdId ? Date.now() : null;
  }

  // In-flight guard — true while auto-provision is running (step 3).
  const provisioningRef = useRef(false);
  // True while resolveAfterHouseholdLoss is mid-flight — checkPresence defers to it
  // so the watchdog poll can't double-fire a removal the deliberate path is already handling.
  const resolvingRef = useRef(false);
  // Raised by the deliberate delete/leave handlers BEFORE their RPC, so the
  // watchdog poll defers across the whole action — RPC + resolution — not just
  // the resolver's lifetime. Cleared by the handler in finally.
  const deliberateLossRef = useRef(false);
  const beginDeliberateLoss = useCallback(() => { deliberateLossRef.current = true; }, []);
  const endDeliberateLoss = useCallback(() => { deliberateLossRef.current = false; }, []);

  // Kept current so checkPresence can fire the removal notice without a stale closure.
  const onRemovalRef = useRef(onRemoval);
  onRemovalRef.current = onRemoval;

  // Sticky ref — the last place the lens was positively resolvable on, { id, name, kind }; kept across
  // refreshHouseholds calls that drop the departed household. Keyed by id (Dan 2026-12-16): a loss is only ever
  // labelled from the entry of the place actually lost, never from whatever the lens rests on now.
  const activeHouseholdNameRef = useRef(null);
  const activeHouseholdResolved = myHouseholds.find((h) => h.id === activeHouseholdId);
  if (activeHouseholdResolved?.name) activeHouseholdNameRef.current = { id: activeHouseholdResolved.id, name: activeHouseholdResolved.name, kind: activeHouseholdResolved.kind };

  // Cached client — created once per session; createSupabaseClient closes over getToken as a
  // function so every request fetches a fresh token. Re-creating per call stacks GoTrueClients.
  const dbRef = useRef(null);
  const getDb = () => {
    if (!dbRef.current) dbRef.current = createSupabaseClient(getTokenRef.current, "op-household");
    return dbRef.current;
  };

  // D5 (SPEC_rum_dxa_exposure.md): the active household is a RUM segment
  // dimension. One effect at the resolution point covers every way the lens
  // moves — initial resolve, switchHousehold, loss recovery — and null stops
  // the stamp. The id only; the name is text and text is masked on prod.
  //
  // 053 / D8 (SPEC_learning_qualification.md): the two global learning-
  // exclusion flags ride the same stamp. The id is stamped immediately (and
  // both flag attributes retired) so no span carries a previous household's
  // flags; the flags follow once read. Two row reads the existing SELECT
  // policies already admit — households by membership, users by own clerk_id
  // — telemetry-only, in their own try/catch, never on the user's path. A
  // read that returns no row leaves its attribute retired rather than
  // asserting false. `get_my_households` is deliberately untouched.
  // Events E15 (flag on only): household.kind ('home' | 'event') rides every span with household.id, so Splunk
  // dashboards split events out. myHouseholdsRef holds the list the lens was picked from.
  const activeKind = EVENTS_ENABLED
    ? (myHouseholds.find((h) => h.id === activeHouseholdId)?.kind || undefined)
    : undefined;
  const activeKindRef = useRef(activeKind);
  activeKindRef.current = activeKind;
  useEffect(() => {
    if (EVENTS_ENABLED) setHousehold(activeHouseholdId, undefined, activeKind);
  }, [activeHouseholdId, activeKind]);

  useEffect(() => {
    setHousehold(activeHouseholdId, undefined, activeKindRef.current);
    if (!activeHouseholdId || !clerkId || !getTokenRef.current) return;

    let cancelled = false;
    (async () => {
      try {
        const db = getDb();
        const [householdRes, userRes] = await Promise.all([
          db.from("households").select("excluded_from_learning").eq("id", activeHouseholdId).maybeSingle(),
          db.from("users").select("excluded_from_learning").eq("clerk_id", clerkId).maybeSingle(),
        ]);
        if (cancelled) return;
        const h = householdRes?.data;
        const u = userRes?.data;
        setHousehold(activeHouseholdId, {
          household: h ? h.excluded_from_learning === true : undefined,
          user: u ? u.excluded_from_learning === true : undefined,
        }, activeKindRef.current);
      } catch (e) {
        // Telemetry never reaches the user.
      }
    })();

    return () => {
      cancelled = true;
    };
    // getDb is a stable closure over refs; listing it would only re-fire the read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeHouseholdId, clerkId]);

  useEffect(() => {
    if (!clerkId || !getTokenRef.current) {
      // §Sign-out reset (mirror). No live session: drop the client (its getToken
      // would only ever refuse now), the list and the lens. The watchdog effect
      // below returns early on !clerkId and its cleanup already cleared the
      // interval, so nothing can fire on a stale dbRef. On first mount this is
      // a no-op over already-empty state.
      dbRef.current = null;
      myHouseholdsRef.current = [];
      setMyHouseholds([]);
      setActiveHouseholdId(null);
      setLoadingHouseholds(false);
      setHouseholdsReadFailed(false);
      setHouseholdsLoadedFor(null);
      householdsHoldRef.current = { key: null, failures: 0 };
      return;
    }

    // The hold counter belongs to THIS identity+session (A7).
    const holdKey = `${clerkId}|${sessionId || ""}`;
    if (householdsHoldRef.current.key !== holdKey) householdsHoldRef.current = { key: holdKey, failures: 0 };
    // Loading is TRUE for the whole read, retries included. Before this it was
    // only ever set false (initial true, false in finally), so after a sign-out
    // → sign-in the next read ran with loadingHouseholds already false and the
    // adopt effect was free to persist bootstrap's pick mid-read.
    setLoadingHouseholds(true);

    let cancelled = false;
    let cancelHold = null;

    (async () => {
      let holding = false;
      try {
        const db = getDb();

        const readAt = placeNames.startRead(), itemsAt = eventItems.startRead();
        const { data, error, status } = await db.rpc("get_my_households");

        if (error) {
          if (cancelled) return;
          // A7: a transient failure (the request never got an answer) or the
          // wrapper's refusal on a null token is a HOLD — the list stays
          // loading and the read retries on the A2 backoff (at once on
          // `online` / visible). Only a real error ends the load.
          const authCls = classifyAuthFailure(error, status);
          const holdable = authCls === 'missing' || (authCls === null && classifyFetchError(error) === 'transient');
          if (holdable) {
            holding = true;
            householdsHoldRef.current.failures += 1;
            console.warn(`[ActiveHousehold] get_my_households hold (${householdsHoldRef.current.failures}):`, error.message);
            cancelHold = scheduleHoldRetry(householdsHoldRef.current.failures, () => setHouseholdsAttempt((a) => a + 1));
            return;
          }
          console.error("[ActiveHousehold] get_my_households failed:", error);
          setHouseholdsReadFailed(true);
          return;
        }
        householdsHoldRef.current.failures = 0;

        const households = eventItems.settle(itemsAt, placeNames.settle(readAt, (data || []).map((row) => householdFromRow(row))));

        if (cancelled) return;

        setHouseholdsReadFailed(false);
        setHouseholdsLoadedFor(clerkId);
        myHouseholdsRef.current = households;
        setMyHouseholds(households);

        // A6: this user's own remembered place if still a member (adopting the
        // legacy per-browser key once), else the first returned.
        setActiveHouseholdId(pickActiveHousehold(clerkId, households));
      } catch (err) {
        console.error("[ActiveHousehold] unexpected error:", err);
      } finally {
        if (!cancelled && !holding) setLoadingHouseholds(false);
      }
    })();

    return () => {
      cancelled = true;
      if (cancelHold) cancelHold();
    };
    // householdsAttempt is the A7 retry: bumped by the hold scheduler and by the
    // Places sheet's Retry (A5b), nothing else.
  }, [clerkId, sessionId, householdsAttempt]);

  // A5b: the Places sheet's Retry after a REAL read failure. Re-runs the initial
  // read above (not refreshHouseholds): that path is the one that resolves the
  // lens, clears householdsReadFailed and stamps householdsLoadedFor on success.
  const retryHouseholds = useCallback(() => {
    householdsHoldRef.current.failures = 0;
    setHouseholdsReadFailed(false);
    setHouseholdsAttempt((a) => a + 1);
  }, []);

  const switchHousehold = useCallback((id) => {
    if (!myHouseholdsRef.current.some((h) => h.id === id)) return;
    // Offline check-off (amendment A9): a switch to ANOTHER place clears the stored check queue and cached
    // list — a queue never follows the person to a different household. A Wrap up still on its way stays, with what was
    // queued around it, and finishes on its own place (SPEC_one_wrap_up U5).
    if (activeHouseholdIdRef.current && activeHouseholdIdRef.current !== id) clearCheckStorage(undefined, { keepWaitingFor: clerkIdRef.current });
    rememberHousehold(clerkIdRef.current, id);   // A6: per user; a storage failure never blocks a switch
    setActiveHouseholdId(id);
  }, []);

  const refreshHouseholds = useCallback(async () => {
    if (!clerkId || !getTokenRef.current) return;
    try {
      const db = getDb();
      const readAt = placeNames.startRead(), itemsAt = eventItems.startRead();
      const { data, error } = await db.rpc("get_my_households");
      if (error) {
        console.error("[ActiveHousehold] refreshHouseholds failed:", error);
        return;
      }
      const households = eventItems.settle(itemsAt, placeNames.settle(readAt, (data || []).map((row) => householdFromRow(row))));
      myHouseholdsRef.current = households;
      setMyHouseholds(households);
    } catch (err) {
      console.error("[ActiveHousehold] refreshHouseholds unexpected error:", err);
    }
  }, [clerkId]);

  // E22: the open event's own list, as this phone sees it (App). Its first item shows the event at home at once (lib/eventItems).
  const noteEventItems = useCallback((id, live) => {
    eventItems.saw(id, live);
    if (!live) return;
    myHouseholdsRef.current = withEventItems(myHouseholdsRef.current, id);
    setMyHouseholds((prev) => withEventItems(prev, id));
  }, []);

  // Single switch-or-provision path — shared by checkPresence and resolveAfterHouseholdLoss.
  // Fetches the authoritative current list (avoids stale-closure reads), then switches to a
  // survivor or auto-provisions a fresh household, with provisioningRef guarding against races.
  // notifyRemoval=false when the caller is the actor who voluntarily deleted (owner path);
  // true when the caller is checkPresence reacting to an external removal.
  // lost (Dan 2026-12-16): what the notice says — a name string (older callers) or { name, kind, deleted,
  // deleterFirst } (checkPresence, from the list it last saw the place in and get_place_loss, 099).
  const resolveAfterHouseholdLoss = useCallback(async (lostId, notifyRemoval, lost) => {
    if (provisioningRef.current) return;
    if (resolvingRef.current) return;      // re-entrancy guard
    resolvingRef.current = true;           // set synchronously, before any await
    try {
      await refreshHouseholds(); // populates myHouseholdsRef.current with the authoritative list
      const remaining = myHouseholdsRef.current.filter((h) => h.id !== lostId);
      // Name the household actually lost. The sticky ref only when it is that household (by id): it used to be read
      // whatever the lens rested on, so a loss resolved after the lens had moved named the wrong place.
      const sticky = activeHouseholdNameRef.current;
      const info = typeof lost === "object" && lost !== null ? lost
        : { name: lost ?? (sticky && sticky.id === lostId ? sticky.name : null), kind: sticky && sticky.id === lostId ? sticky.kind : undefined };
      // The lens already moved off the lost place to one I keep (another path got there first): notice, no switch.
      const lensElsewhere = activeHouseholdIdRef.current && activeHouseholdIdRef.current !== lostId
        && remaining.some((h) => h.id === activeHouseholdIdRef.current);
      if (remaining.length >= 1) {
        if (notifyRemoval) onRemovalRef.current?.(info, false);
        if (!lensElsewhere) switchHousehold(remaining[0].id);
      } else {
        if (notifyRemoval) onRemovalRef.current?.(info, true);
        provisioningRef.current = true;
        try {
          const db = getDb();
          const { data: created, error: createErr } = await db.rpc("create_household", {
            p_name: "My Household",
            p_clerk_id: clerkId,
          });
          if (createErr) throw createErr;
          await refreshHouseholds();
          if (created?.household_id) switchHousehold(created.household_id);
        } finally {
          provisioningRef.current = false;
        }
      }
    } finally {
      resolvingRef.current = false;        // self-clearing — no lingering flag
    }
  }, [clerkId, refreshHouseholds, switchHousehold]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!clerkId) return;

    const checkPresence = async (source = "poll") => {
      if (provisioningRef.current) return;
      if (resolvingRef.current) return;   // a deliberate loss-resolution owns this — don't double-fire
      if (deliberateLossRef.current) return;   // a deliberate delete/leave owns this window
      if (!getTokenRef.current) return;
      // §Polling discipline: offline or holding after a 401/403 → skip the tick.
      // (Session loss itself withdraws clerkId, and this interval is cleared
      // with it — Amendment 2026-09-24: offline is a hold, never a loss.)
      if (!isPollingOpen()) return;
      try {
        const db = getDb();
        // The place this check is about and its entry in the list we last saw it in, captured BEFORE any await
        // (Dan 2026-12-16): a refresh or the lens moving during the read must not change which place is lost or
        // what it is called.
        const watchedId = activeHouseholdIdRef.current;
        const lostEntry = myHouseholdsRef.current.find((h) => h.id === watchedId) || null;
        const readAt = placeNames.startRead(), itemsAt = eventItems.startRead();
        const { data, error } = await db.rpc("get_my_households");
        // Transient guard: only a failed fetch (error) or null data holds position.
        // A successful empty result (error=null, data=[]) is a legitimate removal signal —
        // the user was removed from their last household. Let it through.
        if (error || !data) return;
        const lostName = lostEntry?.name;
        const households = eventItems.settle(itemsAt, placeNames.settle(readAt, data.map((row) => householdFromRow(row))));
        myHouseholdsRef.current = households;
        setMyHouseholds(households);
        // A null lens is NOT a removal (prod, 2026-09-24). A brand-new user's first
        // get_my_households can return [] before bootstrap_new_user has minted their
        // place, so the lens settles on null; when the poll next saw a list that did
        // not "contain" null it took the removal path — probe (id=eq.null → 400),
        // span, "No longer a member of…" — at someone who had just named their first
        // place. Nothing was lost: adopt the first household silently and return.
        if (activeHouseholdIdRef.current == null) {
          // A6: prefer this user's remembered place over the oldest-first default.
          if (households.length > 0) switchHousehold(pickActiveHousehold(clerkId, households));
          return;
        }
        // The lens moved during the read: this check is stale; the next one judges the new place.
        if (activeHouseholdIdRef.current !== watchedId) return;
        if (households.some((h) => h.id === watchedId)) return;
        // Active household vanished from a healthy list — user was removed (or left).

        // ── RUM instrumentation (2026-08-25). INSTRUMENTATION ONLY — no behaviour
        // change, no fix. This is the ONLY code path that reaches the "No longer a
        // member of…" notice, and it is a 30s poll, so a recurrence needs a trace to
        // read rather than a reconstruction to argue about.
        //
        // The discriminator is `household.row_still_readable`. households' SELECT policy
        // is is_member_of(id), so if the row is STILL readable here, RLS says we are a
        // member while get_my_households said we are not — a contradiction that means
        // false positive. Unreadable means the removal is real. Best-effort and fully
        // guarded: telemetry must never be able to break the notice it observes.
        const lostId = watchedId;
        let deletedAt = null;
        let rowReadable = false;
        let createdAt = null;
        try {
          const { data: row } = await db
            .from("households")
            .select("id, deleted_at, created_at")
            .eq("id", lostId)
            .maybeSingle();
          if (row) {
            rowReadable = true;
            deletedAt = row.deleted_at;
            createdAt = row.created_at;
          }
        } catch (probeErr) { /* unreadable is itself the signal — record it as false */ }

        try {
          const span = tracer.startSpan("membership.removal-detected");
          span.setAttributes({
            "household.id": lostId ?? "unknown",
            "household.name": lostName ?? "unknown",
            "household.deleted_at": deletedAt ?? "unavailable",
            "user.clerk_id": clerkId ?? "unknown",
            "trigger.source": source,
            "household.age_seconds": activeSinceRef.current
              ? Math.round((Date.now() - activeSinceRef.current) / 1000)
              : -1,
            // Supporting detail — each one separates a real removal from a race:
            "poll.interval_ms": 30000,
            "household.row_still_readable": rowReadable,
            "household.created_at": createdAt ?? "unavailable",
            "households.returned_count": households.length,
            "resolution.path": households.length === 0 ? "provision" : "switch",
          });
          span.end();
        } catch (rumErr) { /* never let telemetry break the notice */ }

        // Why it left (099 get_place_loss): deleted — and by whom: only its creator can delete — or access lost. A
        // failed call (or no 099 on this database) reads as access lost: "No longer a member of …", as before.
        let why = null;
        try {
          const { data: loss } = await db.rpc("get_place_loss", { p_household_id: lostId });
          why = Array.isArray(loss) ? loss[0] || null : null;
        } catch (lossErr) { /* access lost */ }
        await resolveAfterHouseholdLoss(lostId, true, {
          name: lostName ?? null,
          kind: lostEntry?.kind || why?.kind || undefined,
          deleted: why?.deleted === true,
          deleterFirst: why?.deleted && !why.creator_is_me ? why.creator_first || null : null,
        });
      } catch (err) {
        // transient — hold position
      }
    };

    const intervalId = setInterval(() => { if (readsOpen()) checkPresence("poll"); }, 30000);
    const stopRefresh = subscribeRefresh(() => checkPresence("return"));
    // A polled read refused with 42501 (removed from the open place): check now, not at the next 30 s tick. The list
    // tick refuses every 2 s until the switch, so a check runs at most once per 5 s.
    let lastAsked = 0;
    const unsubscribe = subscribePresenceRequests((reason) => {
      const now = Date.now();
      if (now - lastAsked < 5000) return;
      lastAsked = now;
      checkPresence(reason);
    });
    return () => { clearInterval(intervalId); stopRefresh(); unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clerkId, sessionId]);

  return (
    <ActiveHouseholdContext.Provider
      value={{
        myHouseholds,
        activeHouseholdId,
        switchHousehold,
        refreshHouseholds,
        noteEventItems,
        resolveAfterHouseholdLoss,
        beginDeliberateLoss,
        endDeliberateLoss,
        loadingHouseholds,
        householdsReadFailed,
        // A5b: true once THIS user's places have been read successfully this session.
        householdsLoaded: !!clerkId && householdsLoadedFor === clerkId,
        retryHouseholds,
        hasMultiple: myHouseholds.length > 1,
      }}
    >
      {children}
    </ActiveHouseholdContext.Provider>
  );
}

export function useActiveHousehold() {
  const ctx = useContext(ActiveHouseholdContext);
  if (!ctx) throw new Error("useActiveHousehold must be used inside ActiveHouseholdProvider");
  return ctx;
}
