// Run: CI=true npx react-scripts test --watchAll=false src/lib/tripSession
//
// SPEC_one_list R5: an add never starts a trip. ensureTripSession is the one opener; adoptOnly (the
// added_in_store path) returns this person's open session or null and never calls start().
import { ensureTripSession, sortOpenTrips, tripClosedAt, earlierTrip } from "./tripSession";

// A fake of the hook's pieces: `db` is what loadSessions would find (this person's open, fresh session,
// or null); `phone` is this phone's activeSessionRef, which reload() overwrites with the db's answer.
function rig({ db = null, phone = null } = {}) {
  const state = { db, phone, starts: 0, reloads: 0 };
  const starting = { current: null };
  let releaseStart = null;
  const deps = {
    starting,
    reload: async () => { state.reloads += 1; state.phone = state.db; },
    current: () => state.phone,
    start: () => {
      state.starts += 1;
      return new Promise((resolve) => {
        releaseStart = () => { const s = { id: `new-${state.starts}` }; state.db = s; state.phone = s; resolve(s); };
      });
    },
  };
  return { state, deps, starting, release: () => releaseStart && releaseStart() };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("adoptOnly: an add joins a trip, never starts one", () => {
  test("no open session anywhere → null, nothing started", async () => {
    const { state, deps } = rig();
    await expect(ensureTripSession({ ...deps, adoptOnly: true })).resolves.toBeNull();
    expect(state.starts).toBe(0);
    expect(state.reloads).toBe(1);
  });

  test("STALE activeSession (wrapped up on another phone): the re-read finds none → null, nothing started", async () => {
    // This phone still holds the session; the database has none open (or loadSessions ended it at 8 h).
    const { state, deps } = rig({ db: null, phone: { id: "s-old" } });
    await expect(ensureTripSession({ ...deps, adoptOnly: true })).resolves.toBeNull();
    expect(state.starts).toBe(0);
    expect(state.phone).toBeNull();   // the stale copy is corrected by the read
  });

  test("the same stale case WITHOUT adoptOnly (a check) does start a trip — the hole R5 closes for adds", async () => {
    const { state, deps, release } = rig({ db: null, phone: { id: "s-old" } });
    const p = ensureTripSession(deps);
    await flush();
    release();
    await expect(p).resolves.toEqual({ id: "new-1" });
    expect(state.starts).toBe(1);
  });

  test("an open session → adopted and returned, nothing started", async () => {
    const open = { id: "s-1" };
    const { state, deps } = rig({ db: open, phone: null });   // opened on another of this person's phones
    await expect(ensureTripSession({ ...deps, adoptOnly: true })).resolves.toBe(open);
    expect(state.starts).toBe(0);
  });

  test("an add right after the first check-off joins the start in flight", async () => {
    const { state, deps, starting, release } = rig();
    const check = ensureTripSession(deps);   // the first check-off: no session yet, starts one
    await flush();
    expect(starting.current).not.toBeNull();
    const add = ensureTripSession({ ...deps, adoptOnly: true });
    release();
    const [a, b] = await Promise.all([check, add]);
    expect(a).toEqual({ id: "new-1" });
    expect(b).toBe(a);
    expect(state.starts).toBe(1);
  });

  test("an adoptOnly read never holds the lock, so a check during it still starts the trip", async () => {
    const { state, deps, starting, release } = rig();
    let releaseRead = null;
    const slowReload = () => new Promise((resolve) => { releaseRead = () => { state.phone = state.db; resolve(); }; });
    const add = ensureTripSession({ ...deps, reload: slowReload, adoptOnly: true });
    expect(starting.current).toBeNull();
    const check = ensureTripSession(deps);
    await flush();
    release();
    await expect(check).resolves.toEqual({ id: "new-1" });
    releaseRead();
    await add;
    expect(state.starts).toBe(1);
  });
});

describe("without adoptOnly (a check, an uncheck, the offline flush): unchanged", () => {
  test("two quick taps open one session", async () => {
    const { state, deps, release } = rig();
    const a = ensureTripSession(deps);
    const b = ensureTripSession(deps);
    await flush();
    release();
    const [sa, sb] = await Promise.all([a, b]);
    expect(sa).toBe(sb);
    expect(state.starts).toBe(1);
  });

  test("an open session is adopted, not duplicated", async () => {
    const open = { id: "s-1" };
    const { state, deps } = rig({ db: open });
    await expect(ensureTripSession(deps)).resolves.toBe(open);
    expect(state.starts).toBe(0);
  });

  test("the lock is released after the start", async () => {
    const { deps, starting, release } = rig();
    const p = ensureTripSession(deps);
    await flush();
    release();
    await p;
    expect(starting.current).toBeNull();
  });
});

// The callers, on the source (they live inside ProvisionsApp / useProvisions, which need Clerk + Supabase).
describe("the callers (source)", () => {
  const fs = require("fs");
  const path = require("path");
  const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  const HOOK = fs.readFileSync(path.join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");
  const noteAddedHere = APP.slice(APP.indexOf("const noteAddedHere"), APP.indexOf("// The picker's adds (SPEC_one_list"));

  test("noteAddedHere has no door gate, tags only during this person's trip, and logs through adoptOnly", () => {
    expect(noteAddedHere).not.toMatch(/view\s*[!=]==/);
    expect(noteAddedHere).toMatch(/if \(!res \|\| !activeSession\) return;/);
    expect(noteAddedHere).toMatch(/recordListEvent\("added_in_store", \{ \.\.\.res, adoptOnly: true \}\)/);
  });

  test("recordListEvent hands adoptOnly to ensureSession and writes nothing when none was adopted", () => {
    const rec = HOOK.slice(HOOK.indexOf("const writeListEvent"), HOOK.indexOf("}, [ensureSession]);"));
    expect(rec).toMatch(/ensureSession\(\{ silent: true, startedAt: tripStartedAt, adoptOnly, tapAt: occurredAt \|\| tap\?\.tapAt \|\| null \}\)/);
    expect(rec).toMatch(/if \(adoptOnly && !session\) return null;/);
  });

  test("ensureSession goes through ensureTripSession, and only it calls startSession", () => {
    expect(HOOK).toMatch(/return ensureTripSession\(\{/);
    expect((HOOK.match(/startSession\(\{/g) || []).length).toBe(1);   // the one call, inside ensureSession's start()
  });
});

describe("a trip ends with its list, whoever wraps up (2026-12-25)", () => {
  const trip = (id, user, start, closed = null, tap = null) => ({ id, user_id: user, cycle_id: `c-${id}`, started_at: start, cycle: { closed_at: closed, record: tap ? { wrapped_at: tap } : null } });
  const AT = (h, m = 0) => `2026-12-25T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+00:00`;
  const sort = (rows, more = {}) => sortOpenTrips(rows, { me: "me", isStale: () => false, ...more });

  test("Dan's case: my trip from 6:46, the list wrapped up by a partner at 7:06 → over, ended at 7:06", () => {
    const r = sort([trip("s1", "me", AT(18, 46), AT(19, 6))]);
    expect(r.mine).toBeNull();
    expect(r.ends).toEqual([expect.objectContaining({ endedAt: AT(19, 6) })]);
  });
  test("its list still open: mine, nothing ended", () => {
    const s = trip("s1", "me", AT(18, 46));
    expect(sort([s])).toEqual({ mine: s, partner: null, ends: [], moved: false });
  });
  test("a trip started after that Wrap up stays open, and moves to the list that is open now", () => {
    const s = trip("s1", "me", AT(19, 7), AT(19, 6));
    expect(sort([s])).toEqual({ mine: s, partner: null, ends: [], moved: true });
  });
  test("the Wrap up was tapped offline at 7:06 and arrived at 7:30: a 7:15 trip stays open, a 7:00 one ended at 7:06", () => {
    const later = trip("s2", "me", AT(19, 15), AT(19, 30), AT(19, 6)), before = trip("s1", "me", AT(19), AT(19, 30), AT(19, 6));
    const r = sort([later, before]);
    expect(r.mine).toBe(later);
    expect(r.ends).toEqual([{ session: before, endedAt: AT(19, 6) }]);
    expect(tripClosedAt({ ...before, cycle: { closed_at: AT(19, 30), record: [{ wrapped_at: AT(19, 6) }] } })).toBe(AT(19, 6));
  });
  test("no list, or one that couldn't be read: as before", () => {
    expect(tripClosedAt({ started_at: AT(1), cycle: null })).toBeNull();
    expect(tripClosedAt({ started_at: AT(1) })).toBeNull();
  });
  test("my own Wrap up on its way: left for it to end", () => {
    const s = trip("s1", "me", AT(18, 46), AT(19, 6));
    expect(sort([s], { covered: () => true })).toEqual({ mine: s, partner: null, ends: [], moved: false });
  });
  test("a partner's: never ended by me, and its store isn't offered once its list is wrapped up", () => {
    const over = trip("p1", "her", AT(18), AT(19)), live = trip("p2", "him", AT(17));
    expect(sort([over, live])).toEqual({ mine: null, partner: live, ends: [], moved: false });
  });
  test("the 8 h expiry stays: ended now", () => {
    const s = trip("s1", "me", AT(1));
    expect(sort([s], { isStale: () => true }).ends).toEqual([{ session: s, endedAt: null }]);
  });
  test("an old trip and a new one: the new one is mine, the old one ends", () => {
    const old = trip("s1", "me", AT(18), AT(19)), now = trip("s2", "me", AT(20));
    const r = sort([now, old]);
    expect(r.mine).toBe(now);
    expect(r.ends.map((e) => e.session.id)).toEqual(["s1"]);
  });

  // A phone that was offline when the list was wrapped up: its trip ran 6:46 to 7:06, and it is back at 7:30.
  describe("back online after someone else's Wrap up", () => {
    const ended = { id: "s1", household_id: "H", user_id: "me", started_at: AT(18, 46), ended_at: AT(19, 6) };
    const db = (rows) => ({ from: () => {
      const tests = [], q = {};
      const cmp = (f) => (k, v) => { tests.push((r) => f(Date.parse(r[k]), Date.parse(v))); return q; };
      Object.assign(q, { select: () => q, order: () => q, limit: () => q, eq: (k, v) => { tests.push((r) => r[k] === v); return q; },
        gte: cmp((a, b) => a >= b), lte: cmp((a, b) => a <= b), gt: cmp((a, b) => a > b),
        maybeSingle: async () => ({ data: rows.filter((r) => tests.every((t) => t(r)))[0] || null, error: null }) });
      return q;
    } });
    const ask = (tapAt, startAt, rows = [ended]) => earlierTrip(db(rows), { householdId: "H", me: "me", tapAt, startAt });
    test("a check from 7:00 goes on the trip it was part of", async () => {
      expect((await ask(AT(19), AT(19))).join).toBe(ended);
    });
    test("a check from 7:20 starts a new trip then, not at the first queued check", async () => {
      expect(await ask(AT(19, 20), AT(19))).toEqual({ startAt: AT(19, 20) });
    });
    test("only checks from after it: the new trip starts at the first of them", async () => {
      expect(await ask(AT(19, 25), AT(19, 20))).toEqual({ startAt: AT(19, 20) });
    });
    test("a partner's trip, or one that had expired, is never joined", async () => {
      expect(await ask(AT(19), AT(19), [{ ...ended, user_id: "her" }])).toEqual({ startAt: AT(19) });
      expect(await ask(AT(19), AT(19), [{ ...ended, started_at: AT(9) }])).toEqual({ startAt: AT(19) });
    });
    test("no tap named: nothing asked, as before", async () => {
      expect(await earlierTrip(null, { householdId: "H", me: "me", tapAt: null, startAt: AT(19) })).toEqual({ startAt: AT(19) });
    });
  });

  test("a check tapped before that Wrap up stays on the trip it was part of; one after it starts a new trip", async () => {
    const { state, deps, release } = rig({ db: null, phone: { id: "s-old" } });
    await expect(ensureTripSession({ ...deps, earlier: async () => ({ join: { id: "s-old" } }) })).resolves.toEqual({ id: "s-old" });
    expect(state.starts).toBe(0);
    const p = ensureTripSession({ ...deps, earlier: async () => ({ startAt: "later" }) });
    await flush(); release();
    await expect(p).resolves.toEqual({ id: "new-1" });
  });
  test("an add never joins it, whenever it was made", async () => {
    const { deps } = rig({ db: null, phone: { id: "s-old" } });
    await expect(ensureTripSession({ ...deps, adoptOnly: true, earlier: async () => ({ join: { id: "s-old" } }) })).resolves.toBeNull();
  });
});
