Reported: 2026-11-29 14:31 ET · dev b442419 · main e93b265 · re: idle fix to dev (1) + Undo all misses one (2) + #/shop cold load / one-list-walk on dev (3) + every walk from a reset (4) + prod "Other" (5), then 2–4 onto exp/one-add · prompt: none (pasted in Claude Code)

# Results in brief
- **1 — idle fix: on dev.** The picker's four gates now look again instead of trusting the held OFF GRID sign. Prod (e93b265) still has the old gate, so its picker can refuse a tap made with signal.
- **2 — Undo all: found and fixed on dev and exp/one-add. Prod has the same bug.** An Undo that lands in the 200 ms after a row's 3 s hold was ignored, so that row stayed checked. Timed into that window it missed 8 times in 10 before the fix and 0 in 10 after. The new looped check passes 10/10 on dev and on exp, in both views.
- **3 — #/shop cold load: not reproduced; no app change.** On deployed dev every cold load lands on the List (12/12), and one-list-walk passes 80/80 four times, from a reset and without one. I did find the harness browser signed out of dev during this round, with no walk signing it out. Signed out, every door shows the Home welcome (by design), and every add fails. That matches all three earlier symptoms, but I can't prove it was the cause then. The reset now says so outright and signs in again.
- **4 — every walk now starts from a reset:** local/reset-state.js run through runwalk.sh. Running from resets exposed two harness bugs, both fixed and pushed:
  - after a reset, the next walk's Chrome connect hung for 700 s;
  - five walks only worked because the step before them had left an app tab open.
  - shop-burst still leaves an open trip; the reset clears it.
- **5 — prod "Other": still not connected.** The read-only prod Supabase server timed out on every retry (6 tries). How to fix it is below.
- **Heads:**
  - dev 6343ed0 → bd92504 → (your docs 73706dd, 258f646) → 511ad1d → b442419;
  - exp/one-add 369974e → 8593052 → c8b3c12 → 9cfced7 → 47d4801;
  - everything after bd92504 / 8593052 is harness only;
  - main e93b265 throughout.

## 1. The idle fix on dev
- **Cherry-picked from exp/one-add 352cddd, as dev 5385071:** ConnectivityContext's `canReach()` and lib/offlineMode `canActNow`. The picker's add, undo, create and reveal now ask `await pickerOffGrid()`, which looks again (the browser's word, the last request's answer, else one small probe) instead of trusting the header's held sign.
- **Not brought over, because dev doesn't have them:** the one-add card's "Add to list" and the dormant auto-add branch. Dev's flag-off card "Add to list" never looked at the off-grid sign, so it had nothing to fix.
- **Harness:** `local/idle-tap.js` came over with its helpers (`oneadd-nav.js`, `local/rest.js`). It now runs on a flag-off build too: tab B taps the picker's + instead of a card. The same walk was committed to exp as c8b3c12.
- **Jest source check:** it counts the gates per build (4 on dev; 5 on exp, where the List feeder's stepper is one).
- **Prod:** e93b265 still has the old gate (`offline || navigator.onLine === false`), so prod's One List picker can refuse a tap made with signal for up to 10 s after the signal returns.
- **idle-tap on dev:** 5/5 (open-after case, fixed checks, OP_IDLE_MIN=0, a 2 s dead radio on resume). The set's first run used the exp tree's older copy of the walk, which only knows the flag-on build, and failed 1/2. The flag-aware walk passed 5/5 on re-run.

## 2. "Undo all" misses one item
- **Cause:** a check holds the row in its aisle for 3 s, then the row collapses for 200 ms. In that collapse `handleShopToggle` returned straight away (`else if (m) return;`, meant for taps on a moving row), and that included an Undo. Undo all had already dropped the row's toast entry, so the row stayed checked on screen and on the server. The walk's Undo all tap lands about 3.0–3.2 s after its first check, so the first row was the one that missed, now and then. That is the "unchecked 1 → 6".
- **Not a write or poll race:** the per-row write chain was fine; the uncheck was never sent.
- **Proof (looped check, Undo all timed from the first check by the page's own clock):**

| Build | Undo all inside the collapse (3050–3150 ms) | Undo all mid-hold (2500 ms) |
|---|---|---|
| dev 6343ed0 (before) | **8 of 8 missed** (Apples: checked on screen and on the server) | 0 of 2 |
| fixed local build | 0 of 8 | 0 of 2 |

- **Fix (dev 27b76d9, exp 693b506):**
  - `lib/shopCheck` now has `motionTap(motion, to)`. An Undo (to "pending", from a toast's Undo or from Undo all) takes the check back during the hold and during the collapse. A tap on a collapsing or returning row is still ignored.
  - `handleShopToggle` decides by `motionTap`.
  - Jest pins the rule, with a source check.
  - The same fix covers a single toast's Undo tapped in that window.
- **Prod e93b265: same code path.** It has the same `if (m && m.dir === "out" && m.phase === "mark") … else if (m) return;`, so prod's Undo and Undo all can miss a row the same way.
- **New harness check:** `OP_BURST_LOOP=10 node shop-burst.js` runs burst 1's taps (4 checks, a tap on the newest during its hold, 3 more) 10 times. It times Undo all into the collapse in 8 of the 10, and requires every row of the group unchecked on screen and on the server 6 s later; a miss logs that row's screen history and its writes. It is in the full set in both views.
- **Earlier flake explained:** the old shop-burst run that failed 3 of 5 on 36d197b is this bug. My no-reset replay against unfixed dev failed it again ("unchecked 1 → 6").

## 3. #/shop cold load on deployed dev
**Result:** not reproduced, so I made no app change.

**What I tried on deployed dev:**
- **`local/cold-shop.js` (new):** a new tab straight onto `#/shop`, sampled at +1, +3 and +6 s, in four variants: as it is; service worker and Cache Storage cleared; a bare-origin load first; the welcome key cleared. **12/12 landed on the List and stayed,** three of the runs right after a Chrome restart.
- **one-list-walk on deployed dev: 80/80, four times.** Once on its own, once after picker-frame, once after a full replay of the old set with no resets (wagon, ask-offline and shop-burst in both views, then picker-frame), and once in this round's full set from a reset.

**What I found:**
- During this round the harness browser became **signed out of dev** some time between 17:22 and 17:23 UTC. No walk signs out (I checked every walk for it), and six force-restarts of Chrome in a row kept the session.
- The new session Clerk gave on re-sign-in lasts 7 days (`expireAt` +7 d). So the old one may have reached its limit, but I can't see when it began, so the cause is unknown.
- **Signed out, the app does what it's designed to do:** every door shows the Home welcome (D4: the view is kept, and the welcome renders over it), and every write fails.

**Why I think this is the likely explanation:**
- The earlier dev failure had three symptoms: the first picker add not landing (V9: guide 3, rows 0), no welcome on V11, and my later probe of `#/shop` finding no guide (it was on Home).
- A signed-out or expiring session produces all three. A held off-grid refusal produces the first one too, and item 1 fixes that.
- "Passes locally" fits a run made later, from a signed-in profile.
- I can't prove which it was then.

**Changes and prod:**
- **Harness fix:** the reset checks the sign-in first and says "SIGNED OUT" outright instead of timing out, and runwalk.sh then signs in once and resets again. A walk can no longer run signed out unnoticed.
- **Prod:** nothing to fix. Signed-out → Home welcome is the same deliberate design on prod.

## 4. Every walk from a clean reset
- **local/reset-state.js** works on the test house only, each change the app's own write, and reads everything back. It prints `reset: PASS …` or `reset: FAIL …`. It:
  - ends the account's open trips (`ended_at`, as the app ends a stale one);
  - takes every list row off (`remove_list_item`);
  - deletes custom items (`delete_custom_catalog_item`) and reveals hidden ones;
  - deletes meals (`deleted_at`) and closes open placements (`skipped_at`);
  - deletes every ask except the standing four (Test, Wagon, Kid, Five);
  - removes every `op_*` key in local and session storage (lens, queues, list cache, one-add hints, the List snapshot), then marks this account's welcome for the house as seen;
  - leaves staples as they are (38).
- **runwalk.sh with `OP_RESET=remote|local`** gives each walk a fresh harness Chrome, then the reset. A dirty reset is that walk's FAIL and the walk doesn't run. A walk with no pass/fail line is still a FAIL. Every walk below ran this way.
- **Dry run:** `OP_RESET_DRY=1` reports what a walk left behind without changing anything.
- **Walks that left state for the next one:**
  - **shop-burst leaves an open shopping trip** (the dry run after the old set showed `trips: 1`). The next walk then gets "Where are you shopping?" above the List, which is what broke results-titles earlier. The reset ends it.
  - **op_ask_handover keys pile up** in localStorage (about 20 seen); the reset clears them.
  - **op_offline_note_at** is left by the offline walks; also cleared.
  - Fixed last round: others.js and the A–Z lens.
  - **Walks that depended on the step before them (fixed):** search-rank, return-add, meal-auto-add, week-card and new-meal read PostgREST before their first page load. They had always inherited an app tab from the step before (the old clear-list). From a reset's blank tab they waited for Clerk and died with no pass/fail line, so they're 5 FAILs in the exp set's first pass. `local/rest.js` now opens the app first when the tab isn't on it (dev b442419, exp 47d4801). All five pass on re-run from a reset.
  - **The reset itself hung the next walk (fixed):** navigating the app's tab to about:blank left the app's blob workers running, orphaned. The next walk's `puppeteer.connect()` hung on them until its 700 s timeout: each walk "passed" but took about 12 minutes. That only showed on the exp preview; the dev domain's set was unaffected. The reset now leaves on a fresh blank tab with the app's tab closed (dev 511ad1d, exp 9cfced7), and connect after a reset takes 55 ms. The first exp attempt with that bug was stopped and is not counted.
  - No walk now depends on another's state as far as this set shows: every walk below passed from a reset.

## 5. Prod "Other" check
- **Not connected:** `supabase-prod-readonly` timed out (CONNECT_TIMEOUT) on every retry this round, 6 tries over about two hours. `supabase-dev` timed out too. The endpoint itself answers straight away with 401 (it needs auth), so it's the client's sign-in to the server that isn't completing.
- **Fix:** in Claude Code, run `/mcp`, pick **supabase-prod-readonly**, choose **Authenticate** (or Reconnect) and finish the Supabase sign-in in the browser. Then start a new Claude Code session: a re-auth done in another session doesn't show the tools here. I'll run the counts-only query then.
- **No other route to prod:** I didn't reach prod any other way (no CLI link to prod).

## Jest
- **dev 27b76d9 (src as bd92504; later commits are harness only):** 1371/1371 with Ask off, 1371/1371 with Ask on. The first run, before the gate count was made per build, failed 1 (the 5-gate source check).
- **exp/one-add 693b506 (src as 47d4801):** 1478/1478 with the flag off, 1478/1478 with it on.

## Pushes and builds
| Push | Before | After | main |
|---|---|---|---|
| dev | 6343ed0 | bd92504 (5385071 idle fix · 27b76d9 Undo all · c25b3b8 cold-shop · bd92504 reset) | e93b265 → e93b265 |
| exp/one-add | 369974e | 8593052 (693b506 Undo all · 1fa51fd cold-shop · 8593052 reset) | e93b265 → e93b265 |
| exp/one-add | 8593052 | c8b3c12 (flag-aware idle-tap, harness only) | e93b265 → e93b265 |
| dev | 258f646 (your docs) | 511ad1d (reset closes the app tab, harness only) | e93b265 → e93b265 |
| exp/one-add | c8b3c12 | 9cfced7 (the same) | e93b265 → e93b265 |
| dev | 511ad1d | b442419 (rest.js opens the app, harness only) | e93b265 → e93b265 |
| exp/one-add | 9cfced7 | 47d4801 (the same) | e93b265 → e93b265 |

- **dev:**
  - dpl_9dqjjo2thAtRMVzrfwLwkr1t94rr READY. dev.ourprovisions.velayo.ai served `main.8a252481.js` (was `main.6ec74a7e.js`), build tag "dev · bd92504"; the dev set ran on that build.
  - At 511ad1d: `main.c08199e1.js`, "dev · 511ad1d". Same src; only the tag differs.
- **exp/one-add:**
  - dpl_m8gj5Vhn… (8593052) and dpl_FfDiMqZawTj399eCXvLcqaVZG1oA (c8b3c12) READY.
  - The exp set ran on 9cfced7: `main.c67a81aa.js`, "dev · 9cfced7", `data-op-one-add="op-one-add:on"`.
- **Not walked:** the last pushes (b442419, 47d4801) change only tools/harness; I didn't re-walk their builds.

## Full harness set — dev bd92504 (each walk from a reset)
| Walk | Result |
|---|---|
| wagon-walk · phone | ALL PASS |
| ask-offline-walk · phone | 31/31 |
| shop-burst · phone | ALL PASS |
| Undo-all loop ×10 · phone | ALL PASS (0 misses in 10) |
| wagon-walk · desktop | ALL PASS |
| ask-offline-walk · desktop | 31/31 |
| shop-burst · desktop | ALL PASS |
| Undo-all loop ×10 · desktop | ALL PASS (0 misses in 10) |
| idle-tap (open-after, fixed) | **FAIL** 1/2 first run (the exp tree's older walk, flag-on only: waited for `.meals-feeder.open`) → **5/5** with the flag-aware walk |
| picker-frame | 12/12 |
| cold-shop | 4/4 |
| one-list-walk (deployed dev) | **80/80** |

## Full harness set — exp/one-add 9cfced7 (each walk from a reset)
| Walk | Result |
|---|---|
| rail-desktop | 12/12 |
| rail-swipe | 10/10 |
| view-filter | 18/18 |
| home-card | 16/16 |
| landscape-tip | 13/13 |
| search-rank | **FAIL** (no pass/fail line: waited for Clerk on the blank tab) → 17/17 re-run |
| return-add | **FAIL** (the same) → **FAIL** again (its first page load timed out) → 20/20 |
| meal-auto-add | **FAIL** (the same) → 31/31 re-run |
| feeder-rail | 17/17 |
| done-count | 7/7 |
| week-card | **FAIL** (the same) → 6/6 re-run |
| new-meal | **FAIL** (the same) → 14/14 re-run |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |
| toasts | 14/14 |
| others | 11/11 |
| wagon-walk · phone | ALL PASS |
| ask-offline-walk · phone | 31/31 |
| shop-burst · phone | ALL PASS |
| Undo-all loop ×10 · phone | ALL PASS (0 misses in 10) |
| wagon-walk · desktop | ALL PASS |
| ask-offline-walk · desktop | 31/31 |
| shop-burst · desktop | ALL PASS |
| Undo-all loop ×10 · desktop | ALL PASS (0 misses in 10) |
| idle-tap (open-after, fixed) | 5/5 |
| picker-frame | 12/12 |
| cold-shop | 4/4 |

- **Re-runs:** each was from a reset, with rest.js opening the app. Cause of the five FAILs: see section 4.
- **Not run on exp:** one-list-walk is a flag-off walk (dev only).

## Test house
- **Read back at the end, from a reset on each origin** (dev and the exp preview: one house, but storage is per origin):
  - Cody Test House: 0 open trips, 0 list rows, 0 meals, 0 open placements, 0 custom items, 0 hidden;
  - asks: the standing Test, Wagon, Kid and Five;
  - 38 staples kept;
  - every op_* key cleared on both origins.
- **Harness sign-in:** the harness browser signed in again on dev at 17:25 UTC (the Clerk "new device" code), and on the preview origin.
- **Local servers stopped:** my bisect servers on 3000/3101/3102/3103 are down. The scratchpad worktrees wt-36d197b and wt-1c9e548 are still there; wt-1c9e548 is my dev worktree, now on dev b442419.

## Also
- **Pushes from your other machine:** dev moved while this ran: your docs commits 73706dd + 258f646 ("MacBook Pro joins the build fleet", a session end), and relay moved to ff40358. I fast-forwarded my dev worktree onto them before pushing 511ad1d; nothing of mine was rebased over yours.
- **Concurrent merge in the main repo:** during this round, something started a merge in the main repo's working tree (on exp/one-add: App.js, offlineMode.test.js and tools/harness/lib.js left unmerged; the conflict set matches merging dev into exp) and then aborted it (reflog: "reset: moving to HEAD"). I did neither. It made the first attempt at the exp set fail at every reset, because lib.js had conflict markers. I stopped that attempt and re-ran the set once the tree was clean again at c8b3c12. No commit was affected.
- **Bisect servers stopped:** stopping those walks also stopped the local bisect servers on 3000/3101/3102/3103.
- **Wrong sha in an exp commit message:** exp's commit message for 693b506 says "from dev 2617c55". That was dev's sha before I amended item 1; dev's commit is 27b76d9.
