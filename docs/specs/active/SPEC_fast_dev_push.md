# SPEC_fast_dev_push.md — Fast to dev, careful to prod: what runs when

**Status:** Written 2026-12-20 (design chat) from the direction Dan agreed on 2026-12-15 (DECISIONS row "fast to dev, careful to prod") plus the lessons of 12-19/12-20. **Not built.** Debt round 1, item 0.
**Scope:** Velayo OS. CLAUDE.md run policy, `tools/harness/tier.js`, `walkmap.json`. No app code, no DB, nothing on prod.
**Relates to:** SPEC_parallel_testing (execution speed: houses, workers, CI). This spec is **cadence**: what runs before a push, what runs after, what gates prod. SPEC_harness_setup_retry (one retry before a walk's first check).
**Replaces:** Incubate mode's per-prompt text in CLAUDE.md ("Run policy — Incubate mode"). Scale mode stays parked for the App Store launch.

---

## Why

- **12-20:** one evening went to a single promotion of finished, walked work.
  - The gate (~100 walks × 3 builds × 2 views, then the live dev site) took 45–60 minutes a run.
  - It restarted twice when dev moved.
  - One live-site miss forced a full rerun.
  - The two migrations, minutes of work, waited behind it.
- **12-19/12-20:** the harness passed three keyboard fixes (48/48) that failed on Dan's iPhone. Its fake keyboard can't speak for iOS. For look and feel, Dan's phone was the only real test, every time.
- **12-15:** waiting 30+ minutes to see a fix on dev was already the slowest step.

## Principles

1. **Dev is the test kitchen. Prod is careful.** A mistake on dev is cheap and fixed forward. A mistake on prod reaches families.
2. **Test each thing where the test is truthful:**
   - **Logic** in Jest.
   - **Paths that must never break** in a small fixed smoke set.
   - **Look and feel** on Dan's phone.
   - **Data** in SQL proofs and read-backs.
   - **"Did we break something else?"** in the full set, overnight.
3. **The full set is a nightly job and a promotion input,** not a per-push toll.
4. **A test we don't trust costs more than no test.** Flaky walks are quarantined and fixed, not rerun forever.
5. **Coverage isn't thinned, it's moved.** Everything still runs before prod. SPEC_parallel_testing's "faster, never thinner" holds at the prod gate.

## The layers

| Layer | Runs | Time | Decides |
|---|---|---|---|
| **Jest** | every change, all four modes | ~2 min | logic, rules, copy, wiring, the "fails on the old code" checks |
| **Smoke set** (fixed, below) | before every dev push | ≤ 10 min | the paths that must never break |
| **Closest walks** | before a dev push: the 1–3 walks walkmap maps most directly | ≤ 5 min | the change itself |
| **Dan's phone** | after a dev push, for anything seen or touched | Dan's walk | layout, keyboard, AutoFill, gestures, copy, feel |
| **The rest of the mapped walks** | **after** the push, in the background, against dev | — | a red is fixed forward on dev; it doesn't block |
| **Full set** | nightly 02:30, unattended, plus on request ("full test") | overnight | regressions anywhere |
| **SQL proofs + read-backs** | every migration, on dev and again on prod | minutes | data, grants, RLS, function bodies |

## The smoke set (proposed; Dan to confirm or edit)

Chosen to cover every path where a break would hurt a family, one walk each:
- `one-add`: add from search
- `shop-burst`: check-off and the Undo loop (one view)
- `toasts`: Undo placement and visibility
- `others`: a change on one session shows on the other (sync)
- `cold-shop` **or** `ask-offline`: the offline queue survives reconnect (whichever is faster)
- `categories-persist` (short form): create, reload, still there
- `meal-auto-add` (short form): a planned meal gets its This Week card
- `wagon · phone`: an Ask pick lands on the list
- `picker-frame`: the add picker opens and fits
- `idle-tap`: only when connectivity code changed

Target ≤ 10 minutes on one machine. If a walk can't fit, it gets a short form (its first checks only) for smoke and keeps its full form for the nightly. **A walk in smoke must not be in quarantine.** If it's flaky, fix it or swap it.

## Pushing to dev

- **Auto-push to dev without asking** (agreed 12-15) when:
  - Jest is fully green, **and**
  - the smoke set and the closest walks are green, or each red is a named setup miss or sits in an untouched area.
  - The report opens with **"Pushed to dev without asking"** and lists what ran.
- **Still ask before pushing dev** for:
  - migrations, data changes, RLS, grants;
  - auth;
  - the sync, polling and offline queues (the `policy.incubateEscalate` list);
  - anything bound for main or prod.
- **Escalate by kind of change, not by file name.** A plain UI or copy change in a shared file (the sheet component, App.js layout) is a UI change: smoke + closest + Dan's phone. tier.js reads the hunks, as the Events-round logic already does.
- **Either chat may recommend the slow path** up front, with a one-line reason: a new feature, a change across areas, fragile code, or a risk the walks don't cover. Dan decides.
- **After the push:** the remaining mapped walks run in the background against dev (`tier.js --post-push`). The report follows when they finish. Reds are fixed forward.

## Look and feel is Dan's call

- For layout, keyboard, AutoFill, gestures, motion and copy, **a harness PASS is not evidence.** Reports say "needs Dan's phone" rather than claiming a pass.
- The harness still checks what it can check honestly: an element exists, fixed text, no names in aria-labels, the order of things.
- Harness walks that fake the iOS keyboard keep the honest fake from 12-20 (visualViewport shrinks, offsetTop pans), and their results are labelled "simulated".

## Migrations

- **Their test is SQL:**
  - proofs in rolled-back savepoints on dev;
  - read-backs (CR-stripped md5 of every function, grants exact, ACLs, RLS on);
  - backfill counts.
  - Plus the walks that use the new tables.
- **On prod:**
  - the same read-backs;
  - user-free checks in a rolled-back savepoint;
  - the backfill counts.
  - **Never create or impersonate users on prod.** Identical function bodies (md5) + dev's proofs = proven.
- **A prod migration that is harmless to the current prod app may go ahead of the app promotion,** on Dan's yes. The prompt says why it's harmless (e.g. "5271d0d doesn't read these tables").

## Promoting to prod

- **A green nightly on the exact dev head counts as the gate.** Morning promotion = Stage 2 (migrations) + Stage 3 (main by tree identity) + Stage 4 (deployed checks): minutes.
- **A gate run happens only for a same-day promotion** (a head the nightly hasn't seen). Then: the full set on local builds, plus **one** pass of the live dev site in **one** view.
- **Freeze:** once a promotion is called, what's on dev is what ships. New work waits for the next promotion. If dev moves, the promotion waits for the next nightly instead of re-gating.
- **Cadence:** promote small and often, as soon as the nightly is green and Dan has walked the visible changes, ideally daily or every other day.
- **Pre-approval:** Dan may pre-approve Stages 2–3 for one promotion in his own message ("if green, go through"). A real failure always stops it: any local failure, a migration proof, a read-back mismatch, or a named watch item.

## Flaky walks: quarantine

- A walk that fails for machine reasons (network, TLS, timing, setup) **twice in 7 days** is quarantined:
  - it's listed in `walkmap.json` `quarantine: [{walk, since, reason}]`;
  - it's excluded from smoke and from the gate's pass/fail;
  - it **still runs nightly** and reports, marked "(quarantined)".
- Each quarantined walk is a debt item: fix the walk or the harness, then release it after **3 clean nightlies**.
- A walk catching a real bug is never quarantined. That's a finding.
- The report always lists what's in quarantine, so nothing disappears silently.

## Shrinking the matrix (separate specs, named here so the gain is counted)

- **Retire the one-add flag** (SPEC_retire_one_add_flag): one build mode fewer, about a third of every full set, with no coverage lost.
- **Decide whether Events still needs its own build** (if Events is on everywhere, fold it into the main build).
- **The live dev site pass:** one view, gate only.

## Changes to make (Claude Code)

1. **CLAUDE.md:** replace "Run policy — Incubate mode" with this spec's run policy (short form, pointing here). Keep "Always, in either mode" (read-backs, grants, no destructive change without a backup, ask before main/prod, Instant Rollback, the relay report).
2. **walkmap.json:**
   - `smoke` = the list above (once Dan confirms);
   - `quarantine: []`;
   - `policy.mode: "fast-dev"`.
3. **tier.js:**
   - `--pre-push` (Jest + smoke + closest) and `--post-push` (the rest of the mapped walks, in the background, reporting to the relay);
   - escalation by hunk kind, not file;
   - the quarantine list honoured;
   - the "simulated" label on keyboard-fake walks.
4. **The nightly:** a `GATE-ELIGIBLE <sha>` line in `relay/NIGHTLY.md` when the full set is green on a dev head, which the promotion prompt cites.
5. **The promotion prompt template:** start from the latest GATE-ELIGIBLE sha. If dev's head differs, ask: wait for tonight's nightly, or run a same-day gate.

## Done when

- A UI-only change goes from "take prompt" to "Pushed to dev without asking" in ≤ 15 minutes, with the post-push walks reporting later.
- A migration prompt still asks before the dev push.
- The morning after a green nightly, a promotion runs Stages 2–4 in ≤ 15 minutes.
- A walk forced to fail for machine reasons twice is listed in quarantine and excluded from smoke and the gate, but still runs nightly.

## Open (Dan)

- **The smoke set list:** confirm or edit.
- **Whether `exp/one-add` comes out of the nightly now** (it's abandoned and reported 37 failures on 12-18).
- **Execution speed is separate** (SPEC_parallel_testing Phase 4: CI on GitHub Actions, more houses). It's the next lever after this spec.
