Reported: 2026-11-30 12:17 ET · dev 034489b · main 138f93c · re: Phase 2 push + harness onto dev; wagon timing split; full set on every push; flag-off pool ×2; landscape-tip guard (pasted in Claude Code)

**Done.**
- **Harness on dev:** the harness is on exp/one-add and on dev as harness-only commits; main was never touched.
- **The new rules:** timing is split ("did it work" from "was it fast") and the full set now runs on every code push.
- **Flag-off pool:** ran twice on prod's build. Neither run was clean, so **Cody Test House stays** (not retired).
- **Exp full set:** 32/33.
- **Findings, both OPEN:**
  - others' arrival marks are missing, now reproducible;
  - qty-burst's count went backwards once under load.

## 1. Pushes (heads by `git ls-remote`, before → after; main never moved)

| Step | dev | exp/one-add | main |
|---|---|---|---|
| Phase 2 to exp | c6e7f54 | dd8fef3 → **5a0af49** | 138f93c |
| Phases 1–2 onto dev (cherry-picks e62385c, 5a0af49; dd8fef3, the app change, left off) | c6e7f54 → **93edfcf** | 5a0af49 | 138f93c |
| This round's harness commit (88d90c9 on exp, cherry-picked as d0299cd) | → **d0299cd** | → **88d90c9** | 138f93c |
| landscape-tip fix (ef372f2 on exp, cherry-picked as 034489b) | → **034489b** | → **ef372f2** | 138f93c |

- **dev vs exp:** every dev commit in the range is under tools/harness/. dev's harness is now identical to exp's; the only difference between the branches is dd8fef3's app change.
- **Deploys:** dev 034489b deployed READY. **Vercel made no deployment for exp ef372f2** (list_deployments by sha: none), so the preview still serves 88d90c9's build, main.d290e5ff.js. The app source of 88d90c9 and ef372f2 is identical (the diff is harness-only).

## 2. Wagon finale: "did it work" split from "was it fast"

- **Did it work:** wagon waits up to **15 s** for `.ask-finale` before failing (it was 6 s).
- **Was it fast:** the finale time is recorded on every run and compared with a baseline measured with the walk alone.
  - Wagon alone, 3 runs per view: phone 0.3 / 0.4 / 0.7 s (baseline **0.4 s**); desktop 0.3 / 0.3 / 0.3 s (baseline **0.3 s**).
  - So run 4's miss at 6 s under 4 workers was more than 10× slow. It is now reported as SLOW.
- **The rule (lib.js):** over 2× the baseline **and** at least 0.5 s over it prints `SLOW …`. It's a note in the walk's summary and in the report's speed column, never a FAIL.
  - The 0.5 s floor is my addition, so that 40 → 90 ms jitter on near-zero waits isn't flagged.
  - A wait with no baseline is listed as "not judged".
- **Baselines:** in `tools/harness/timings-baseline.json`, per target and build ("remote one-add", "local flag-off"). `node tier.js --baseline [--repeat N]` re-measures them, one walk at a time, each on a house that fits it.

**Every other wait under 15 s now gets the same split.** Each is lifted to 15 s, timed, and baselined alone. Observation windows (watching that something does NOT appear) and fixed pacing sleeps are unchanged.

| Wait (was) | Walks | Baseline alone |
|---|---|---|
| `.ask-finale` (6 s) | wagon | 0.4 s phone / 0.3 s desktop (flag-off build: 0.3 / 0.3) |
| `.meals-feeder.open` (10 s) | feeder-rail, idle-tap, meal-auto-add, meal-sections, new-meal, rail-desktop, rail-rule, rail-swipe, search-rank, sheet-frame ×2, view-filter, week-card | 0.0 s in every walk (already open when awaited) |
| `.rv-edit` (10 s) | idle-tap, meal-auto-add, new-meal, search-rank, sheet-frame ×2, week-card | 0.0 s |
| `.item-picker.open` (10 s; oneadd-nav, home-card, picker-frame) | every one-add walk that opens Add; picker-frame ×2 | 0.0 s |
| `.item-picker .item-search-field input` (10 s) | meal-auto-add | 0.0 s |
| `.helm.compact .helm-plus` (5 s) | one-list-walk | 0.0 s |
| `.ask-run` hidden (5 s) | version-walk | not reached (the walk's known stale "no Ask Test pill" step) |
| meal-auto-add toasts (6 s) | "Added" ×2, "We already have" | 0.5 s, 1.1 s, 0.6 s |
| others.js poll waits (8 s): ghost, gone, tray, seen, arrival line, "removed 3" | others | 0.0 – 0.3 s |
| ask-offline poll waits (9 s): finale / failed | ask-offline ×2 | 0.6 s each |
| offline-walk poll waits (3, 4, 5, 6, 10 s) | offline-walk | 0.0 – 0.3 s; the beacon wait 1.7 s |
| one-list-walk poll waits (6 / 8 / 12 s) | one-list-walk | 0.0 – 0.6 s; the picker-rows wait 1.2 s |
| version-walk notice shows / hides (2, 4, 6 s) | version-walk | 0.0 – 0.3 s |
| new-tab `waitForTarget` (10 s) | idle-tap, others | lifted to 15 s, not timed (it's the harness opening a tab, not the app) |

- **The checks are the same:** the run-4 split had no other effect.
- **No SLOW flags yet:** in this round's pooled runs, nothing exceeded 2×.
- **Not judged yet:** shop-burst / undo-loop's `.item-picker.open` has no baseline yet.

## 3. The full set on every push (walkmap.json `policy`, tier.js, README)

- **Code pushes:** a push changing `src/`, `migrations/`, `supabase/`, `public/`, the package files, the Vercel config or `tools/harness/` runs **Jest (the build's flag off and on) + the full set, both views, on 4 workers**.
- **Docs and tests only:** **Jest only**.
- **Anything else:** a file the policy doesn't name runs the full set (fail safe).
- **Checked on real commits:**
  - 258f646, docs only → JEST ONLY;
  - d5bb1ff, a .test.js only → JEST ONLY;
  - dd8fef3..5a0af49 (harness) and c6e7f54..dd8fef3 (App.js) → FULL SET.
- **Close pushes → one run of the newest head:** `tier.js --branch <b>` tests origin/<b>'s head from the last head tested for that branch, build and target (`out/tier/tested.json`), and the report's "Covers" line lists every sha in the range. `--settle <s>` waits until the branch stops moving.
- **Manual tier:** smoke + mapped stays as `--tier` only. Phase 2's new harness files are mapped, so `--tier` no longer escalates on them.
- **Nightly (proposed, not set up):**
  - **What:** a Windows Task Scheduler task on this PC at 02:30 ET:
    - `tier.js --full --branch exp/one-add --base-url <preview>`;
    - then `--branch dev --build flag-off`.
  - **Where the result goes:** the report is committed to `origin/relay` as `relay/NIGHTLY.md`.
  - **When it skips:** a branch whose head was already tested.
  - **Limits:** it runs only while the PC is awake and signed in.
  - **Your call to switch on.**

## 4. Flag-off full set on the pool, twice: prod's build (138f93c, built locally Ask on / one add off, `op-frame-h` ×14, main.10c3ae7e.js), 4 workers, every walk from its own house's reset

| | Run 1 | Run 2 |
|---|---|---|
| Time | 11.6 min | 10.8 min |
| Result | 18/25 | 19/25 |
| Final read-back, Harness A–D | all PASS (a local reset each) | all PASS |

**Not clean in either run → Cody Test House is NOT retired** (houses.json unchanged).

The failures, set against the Cody Test House runs of the hotfix (relay bd49e92):

| Walk | Run 1 | Run 2 | On Cody (hotfix run) | Why |
|---|---|---|---|---|
| one-list-walk | 77/80 | 77/80 | 77/80 | the 3 RUM span checks need a deployed build's RUM token, which a local build lacks |
| version-walk | 15/18 | 15/18 | 15/18 | two V3 tag checks read "dev · local" on a local build; no Ask Test pill (stale walk) |
| app-wide | 23/24 | 23/24 | 23/24 | can't start an Ask run (stale walk) |
| see-walk | no line | no line | same | stale walk (`null.click` after filling) |
| verify-walk | 47/48 | 47/48 | 47/48 | the same set-up precondition |
| top-band | 7/19 | 8/19 | 7–8/19 | header-pixel hashes after rotation (nondeterministic) |
| **qty-burst** | **FAIL 1 of 20** | 20/20 | 20/20 | **new; see below** |

- **The pool covers prod's build:** everything else passed in both runs, from each house's own reset:
  - picker-frame, sheet-frame, wagon, ask-offline, shop-burst and the Undo loop, in both views;
  - cold-shop, idle-tap, offline-walk 60/60;
  - qty-race (0 losses in 80 rounds), empty-state, rotation 105/105.
- **The six repeat failures are not about the houses:** they fail the same way on Cody. They are local-build limits (no RUM token, no build sha) and walks that have gone stale. Clearing them means:
  - building the local tree the way Vercel does (the RUM token is an encrypted Vercel value I didn't decrypt unasked);
  - updating the stale walks (see-walk, version-walk, app-wide, verify-walk, top-band).
- **Finding, OPEN: qty-burst under load, run 1.** Burst 10 up, on Harness D:
  - the count shown went **down** mid-burst (4 → 0 → 1 → 5) before settling;
  - the server ended right at 5;
  - SPEC_qty_increment V5 says the screen never backtracks.
  - **Context:** alone on Harness D it passed 20/20, and it passed 20/20 in run 2 and on Cody. So it only shows under load. I didn't retry it away: a failed check stays failed.
  - (runwalk misread qty-burst's "FAIL: 1 of 20" summary as "no pass/fail line"; it's fixed. It was a FAIL either way.)

## 5. landscape-tip: the desktop media guard

- **The split:** landscape-tip now has two views.
  - **Phone:** the phone steps, in the usual Chrome.
  - **Desktop:** the desktop step only, in the desktop Chrome. It checks the media first, through lib.applyView, then reads `matchMedia` itself: hover, fine pointer, no coarse pointer, 1280 wide.
- **Proved in the wrong Chrome:** the desktop view in the phone Chrome → **FAIL outright**: "OP_VIEW=desktop, but this Chrome reports no hover / fine pointer". It used to pass unverified.
- **In the desktop Chrome:** 3/3 PASS.
- **A side effect of the split, found and fixed (ef372f2):** the phone view's "no staples → no tip" step failed 11/12. The cause was the walk, not the app.
  - `goto #/shop` from `#/home` is a hash-only navigation, so the still-running app, with 38 real staples, showed the tip and counted it before the reload with faked-empty staples.
  - The desktop step used to sit between the two steps.
  - The step now starts from a fresh page. Result: 12/12 alone, twice, and PASS in the full set.

## 6. Jest

| Tree | Mode | Result |
|---|---|---|
| exp/one-add (5a0af49, then 88d90c9 and ef372f2 through tier.js) | one add off | 89 suites, 1479 tests, PASS |
| exp/one-add | one add on | 89 suites, 1479 tests, PASS |
| dev 93edfcf | Ask off | 89 / 1479, PASS |
| dev 93edfcf | Ask on | 89 / 1479, PASS |

## 7. The full set on the exp/one-add preview (4 workers, every walk from its own house's reset, by the new policy: `--branch exp/one-add`)

| Head | Covers | Result | Time | Final read-back A–D |
|---|---|---|---|---|
| 88d90c9 | 88d90c9 | 31/33 (others; landscape-tip · phone, the harness bug above) | 13.8 min | all PASS |
| **ef372f2** | ef372f2 | **32/33**: others only | 13.9 min | all PASS |

- **Same app, newer harness:** ef372f2's run tested 88d90c9's build, main.d290e5ff.js (one add on), because Vercel didn't build ef372f2 (§1). The app source is identical.
- **No SLOW flags.**
- **Finding, OPEN: others, "another member's add arrives with the glow, 'Added by Harness' and 'New'".** It failed in 3 runs in a row today: baseline alone; full set 88d90c9; full set ef372f2.
  - **What the walk sees:** the recorder samples every 50 ms from before the add. The row appears 3.8–5.1 s after the add, with **no glow and no "Added by" in any sample**.
  - **Not this round's harness change:** the pre-change walk (5a0af49's others.js) fails the same way alone, and that walk passed 20/20 in every Phase 2 pool run.
  - **Next:** the row seems to arrive by a path that doesn't mark arrivals, perhaps a refetch instead of the live event. Not investigated this round; it needs a look.

## Status

- **OPEN:**
  - the shop-burst "Undo all" miss (blocks one add's prod promotion);
  - others' arrival marks missing (above);
  - qty-burst's count went backwards under load (above);
  - the stale flag-off walks (see-walk, version-walk, app-wide, verify-walk, top-band);
  - one-list-walk's RUM checks need a deployed flag-off build.
- **Closed:**
  - the prod hotfix: confirmed by Dan on desktop (Save visible and working);
  - wagon's finale wait: 15 s plus SLOW now;
  - landscape-tip's desktop steps: they have the guard now.
- **Kept:** Cody Test House (the flag-off pool wasn't clean).

**Stopped.**
