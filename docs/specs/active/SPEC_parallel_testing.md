# SPEC — Parallel testing: tiers, test houses, parallel agents, CI

**Scope:** Velayo OS (the Claude Code workflow and the OurProvisions harness)
**Status:** Decided 2026-11-29 (design chat); revised 2026-12-01 (milestone policy, quick/close modes, nightly run, house lock). Build in Claude Code, in the order below.
**DB changes:** None to the schema. Phase 2 adds test users and households on **dev only**.

## Why
The harness is now trustworthy (resets before every walk, no pass/fail line = FAIL, Ask walks in phone and desktop views, real touch events, looped checks), and that made it the bottleneck: one prompt runs 25+ walks serially against one test house, often over an hour, plus manual re-runs after network blips. Keep every guarantee; stop paying for them serially on every push.

## Principles
- **No compromise on coverage (Dan, 2026-11-29): high quality, no defects. Engineer a faster approach, never a thinner one.**
- **Target state: the full set, both views, on every push, in ≤ 20 minutes**, through parallel houses (Phase 2) and CI (Phase 4). Tiers (Phase 1) are an interim measure for in-progress pushes on experiment branches only, and retire once the full set fits the target.
- **Anything that reaches dev or prod has passed the full set, both views.** Tiers never gate a merge or a promotion.
- **Full set at milestones, not on every push (2026-12-01).** Re-running the full set on intermediate commits nobody promotes buys no coverage. The milestone is the end of every build prompt; see "Run policy" below.
- Every walk starts from a reset of **its own** house. A walk with no pass/fail line is a FAIL.
- Dev only. Nothing in this spec touches prod.

## Phase 1 — Tiers (interim, experiment branches only; no infrastructure)
1. **Smoke set** (target ≤ 10 min): `one-add`, `picker-frame`, `toasts`, `wagon · phone`, `results-titles`, plus `idle-tap` when connectivity code changed.
2. **Mapped walks:** a file → walks map (`tools/harness/walkmap.json`) chooses the walks a diff touches. Starting map (Cody completes and keeps it current):
   - `src/components/ItemSearchView*`, feeder code in `App.js` → feeder-rail, rail-swipe, rail-desktop, return-add, search-rank, view-filter, picker-frame
   - Plan / meals / board code, `lib/boardState.js` → meal-auto-add, week-card, new-meal, meal-sections, home-card
   - `lib/shopCheck.js`, check-off / undo code → shop-burst (both views), the looped Undo check, toasts
   - `AskRun.js`, ask code, `lib/askQueue.js` → wagon, ask-offline (both views)
   - `ConnectivityContext.js`, `lib/offlineMode.js` → idle-tap, ask-offline, cold-shop
   - `lib/othersChanges.js`, list polling in `useProvisions.js` → others
   - Notice / toast code → toasts
   - Any migration → the full set
   - A file not in the map → the full set (fail safe), and the map gets updated in the same round.
3. **Per push on an experiment branch** = smoke + mapped. **Full set** = every push to dev, every promotion, before any "go" is asked for, and on request ("full set"). Superseded in detail by "Run policy" below.
4. **One automatic retry for infrastructure failures only:** `net::ERR_*`, navigation timeout, browser disconnect, before the walk's first check. Reported as "PASS on retry (infra: …)". A failed check is never retried automatically.
5. The report lists which tier ran and why each mapped walk was chosen.

## Phase 2 — Several test houses (this week; the big speed-up)
1. **Four houses on dev:** test users `harness-a…d` in Clerk's **dev** instance (credentials in Bitwarden only, never in the repo), each the owner of its own household `Harness A…D` with the standing asks (Test, Wagon, Kid, Five) and the seed the walks expect. `others.js` gets a **pair** (two members of one house) instead of rewritten reads.
2. **`OP_HOUSE`** selects the house; `local/reset-state.js` resets only that house and refuses to touch any household not in the harness list (by id).
3. **Runner:** `runwalk.sh` gains a pool: N workers (default 4), each with its own Chrome profile and port, its own house, pulling walks from a queue. Results merge into one table, per walk: house, view, time, result.
4. **Isolation checks:** a walk asserts at start that its house id matches `OP_HOUSE`; the final read-back covers all four houses.
5. The legacy single test house stays until Phase 2 passes twice, then retires.

## Run policy — quick and close modes (2026-12-01; supersedes "full set on every push")
| When | What runs |
|---|---|
| Each change while building | Jest + the mapped walks for what it touched |
| **End of every build prompt, before reporting (close mode, the default)** | **Full set, both views** |
| Prompt marked **"Quick"** (design iteration on exp/* only: copy, spacing, colour, layout) | Jest + mapped walks, then report. The report says "Quick — full set pending" |
| Close of a quick round, any push to dev, any promotion (on the exact commit) | Full set, both views, plus deployed-build checks for promotions |
| Nightly 2:30 | Full set (see Nightly) |
| On request ("full test") | Full set |

- **Auto-escalation:** a "Quick" prompt that touches shared code (sync / polling, `useProvisions.js`, connectivity, auth, the DB layer, migrations, `lib/shopCheck.js`, `lib/othersChanges.js`) or any file not in `walkmap.json` runs close mode anyway, and says why. Quick can never skip the gate by accident.
- Docs-only or harness-only changes: Jest only (unchanged).
- Bundle related asks into one prompt so one full set covers them.

## Nightly run (interim until Phase 4 CI)
- **One machine only: Dan's Windows desktop**, via Windows Task Scheduler at 2:30 am. No Claude session involved. The Surface and the Mac never schedule it (two runners would reset the same houses at once and fail each other).
- **Its own clone** on the desktop, separate from any working copy Dan edits; it fetches origin each night.
- **Runs:** (1) the exp/* preview full set, both views; (2) dev's code built locally with the one-add flag **off** on localhost:3000 (deployed dev has the flag on). Skip a branch whose head hasn't changed since the last green nightly, but run at least weekly regardless.
- **Dev DB only, never prod.** Credentials from the gitignored `.env.test.local` on that machine only.
- **Reports** to `relay/NIGHTLY.md` (orphan relay branch): heads tested, per-walk table, SLOW notes, and a **"Last run"** line with the timestamp. A missing or stale "Last run" means the desktop was off; that's visible, not silent.

## House lock (any machine, any runner)
- Before resetting, a runner **claims the houses** (a lock row or lease on dev, with machine name, runner, start time and expiry). A second runner on any machine waits briefly, then refuses with a clear message naming who holds the lock. Stale leases expire (e.g. 90 min) so a crashed run can't block forever.
- Applies to the nightly run, Cody's runs and manual runs alike.

## Phase 3 — Parallel agents in Claude Code (alongside, any time)
- Build and test in separate git worktrees: one agent builds the next item while another runs the harness on the last push. The relay report waits for both.
- Never two agents pushing the same branch; the build agent owns pushes, the test agent only reads and reports.

## Phase 4 — CI (when the walks stop changing daily)
- GitHub Actions on pushes to `dev` and `exp/*`: Jest (both flag states, in parallel), then the harness against the Vercel preview, as a matrix across the four houses; smoke + mapped per push, full set nightly and on promotion branches.
- Secrets: the four dev test users' credentials as Actions secrets, dev only. No prod credentials in CI, ever.
- Results posted to the relay (a CI section), so "read the relay" covers it.

## Verify (done when)
1. Phase 1: an experiment-branch push's report shows smoke + mapped walks with their reasons; any push to dev and any promotion still runs the full set, both views.
2. Phase 2: the full set, both views, on 4 workers finishes in about a quarter of today's time, every walk from its own house's reset, final read-back clean on all four houses; a deliberate wrong `OP_HOUSE` refuses to reset. If it fits ≤ 20 minutes, the full set becomes the default for every push and Phase 1's tiers retire.
3. An injected network failure before the first check passes on retry and is labelled infra; an injected check failure is not retried.

## Open
- Exact smoke membership after a week of use (move any walk that catches real bugs often into smoke).
- ~~Whether the nightly full set runs via CI or a scheduled Claude Code session~~ Decided 2026-12-01: Task Scheduler on the desktop until Phase 4. **Phase 4 CI moves up**: the boat is the office, so testing shouldn't depend on a desktop staying on.
