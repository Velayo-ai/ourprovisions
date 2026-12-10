Reported: 2026-12-09 23:07 ET · dev a9b2b96 · main 79a8701 · re: events round policy · prompt 07be480

# The Events round: on dev (a9b2b96)

The guard held: the last relay report (16238a7) carries `prompt c52f7c3`.

## Commit (dev 0e8788e → a9b2b96, pushed on Dan's yes; main and prod untouched)
- **a9b2b96:** CLAUDE.md, `tools/harness/tier.js`, `tools/harness/walkmap.json`. Harness and docs only, so Jest only: **1595/1595**.

## The new CLAUDE.md lines, verbatim
In Run policy, close mode's bullet now reads "Also always required: on any push to dev (an Events round excepted, below), on any promotion …". The new bullet, after Quick:

```
- **"Events round"** (dev work gated by EVENTS_ENABLED or in Events-only files, nothing bound for main;
  `tier.js --events-round`; Dan 2026-12-09): per prompt, Jest (events off and on), the mapped walks and the full
  Events build set, both views; then push dev on my yes, run the event walks on the preview, and report with
  "Events round: flag-off / one-add sets pending". Those two full sets run once per round: before my phone walk of
  the round or at the end of the day (a green nightly on the same dev head counts). A round closes when I walk it or
  type "full test". It escalates to close mode, and the report says why, on `policy.shared` code, an app change
  outside the Events flag (tier.js reads each hunk), a file not in `walkmap.json`, or anything bound for main or prod.
```

Quick, the house lock and "Pre-walk with the harness" are unchanged.

## How tier.js decides
`node tier.js --events-round --base <rev> --head <rev>` (or `--branch dev`). It runs the events build only; any other `--build` is refused. Each changed file, in order:
1. **Tests:** Jest.
2. **Harness or docs:** Jest.
3. **`policy.shared`:** escalate.
4. **Outside `src/`:** a build or config file, or a file the policy doesn't name. Escalate.
5. **An Events-only file** (`policy.eventsRound.files`: `lib/events`, `lib/mergedRows`, `lib/itemDetails`): taken as gated whole.
6. **Any other `src/` file is read hunk by hunk.** A hunk is Events-gated when `policy.eventsRound.gate` matches its changed lines, or the 6 lines around them.
   - The gate matches EVENTS_ENABLED and the Events names: `openEvent`, `hostedEvents`, `eventRows`, `adjustEventQty`, `EventDateField`, "Events (…)" comments, E-numbers, `combinedPick`, `hostId`, `row-details`, and so on.
   - First, `notGate` strips names that only look like Events: `addEventListener`, `pointerEvents`, `recordListEvent` / `list_item_events`, Ask's `emitAskEvent`, and DOM event types.
   - A hunk with no match escalates as "an app change outside the Events flag", with its file and line.
7. **Unmapped:** a file walkmap.json doesn't map also escalates. Mapped walks join the plan. A mapped walk that isn't on the events build is noted as running with the round's flag-off / one-add sets.
8. **Not dev:** a `--branch` other than dev escalates.

What it prints:
- **No escalation:** the mode line `EVENTS ROUND — Jest (events off and on) + mapped walks + the Events build set, both views`, then "Events round: flag-off / one-add sets pending — once per round …".
- **Escalated:** `FULL SET (Events round escalated to close mode)`, then "Escalated because: …", then a reminder to run the flag-off and one-add full sets too.

**Close and Quick modes plan exactly as before.** The only visible change: an escalation's reason line now reads "Escalated because:" instead of "Why:".

## Dry run against a0c8b45 (no walks run)
```
**Tier: FULL SET (Events round escalated to close mode)** · build events · target remote (https://dev.ourprovisions.velayo.ai) · 692647f..a0c8b45 · 4 workers · Jest
Escalated because: src/hooks/useProvisions.js — shared code (policy.shared)
Close mode: also the full sets of --build flag-off and --build one-add (tier.js --full …), both views.
Covers 1 commit (692647f..a0c8b45): a0c8b45
Changed files (4): src/App.js, src/hooks/useProvisions.js, src/lib/mergedRows.js, src/lib/mergedRows.test.js
Notes: src/App.js: 18 hunk(s) — 17 Events by their code, 0 by their context, 1 imports only; src/lib/mergedRows.js: an Events-only file; src/lib/mergedRows.test.js: tests (Jest)
```
- **What would run:** Jest (events off and on) and the 9 Events-build walks: events-walk, household-events-walk, header-top and checkoff-jump in both views, plus list-scroll on phone.
- **Then, because it escalated:** the one-add (42) and flag-off (30) full sets.
- **App.js on its own would not have escalated:** all 17 of its non-import hunks are Events code. useProvisions.js alone escalates it.

By contrast, b17d041 (Wrap up from All closes only the shopped lists) plans as an Events round:
```
**Tier: EVENTS ROUND — Jest (events off and on) + mapped walks + the Events build set, both views** · build events · target remote · efd1319..b17d041 · 4 workers · Jest
Why: every app change is Events-gated (1 src file)
Events round: flag-off / one-add sets pending — once per round: before Dan's phone walk of the round or at the end of the day (a green nightly on the same dev head counts).
```

**Checked against 23 recent commits:**
- **Events rounds (5):** the Events commits that change only App.js: b5f289e, b17d041, 8df2420, 286b697, 33441b0.
- **Escalated, every all-users fix (13):** 3bbb712, 42ac4bb, cc78f57, efd1319, a09d861, 18ac23c, 27d2889, 4a42cdb, 360d7f7, 9021d56, 1c9e548, bc0c7fd, and fd449d8's + Add stepper hunk (App.js:1037). Each points at its hunks.
- **Escalated, Events commits on shared code or migrations (5):** a0c8b45, fd449d8, 43dfcd6, 7e3d760 and 7d58a6d (096).
- **Jest only (1):** the harness-only 692647f.
- **The gate was tuned on this set.** Two false escalations on Events code were fixed: `[data-row-details]` CSS, and 7e3d760's `hostId` / `hosting` / "(E14)". No all-users commit gets through.
- **The gate is a heuristic.** A miss in the safe direction escalates. A miss in the other direction (an all-users hunk near Events names) is caught by the round's closing flag-off / one-add run, before anything reaches main.

## The proposed narrowing (not applied; your call)
"A `useProvisions.js` change that only adds a function called solely from Events-gated code is treated as Events-only."
- **It would not have saved a0c8b45.** Its useProvisions.js change also edited the event poll's read: the hunk at line 759 lays a pending quantity over the polled event rows. That is a poll change, which `policy.shared` exists to catch.
- **Across the 10 Events commits above,** none of the four that touch useProvisions.js only adds a function: they also change the poll, the queues, or `checkQueue.js`.
- **If you want it anyway,** I'd build it narrowly: every useProvisions.js hunk is an added `const X = useCallback(…)` block (plus its export line), and X is called only in Events-gated App.js hunks. Anything else still escalates.
- **My read: low payoff as Events work stands.** Worth it only if a run of "add one Events RPC wrapper" prompts comes up.

## Time: a typical Events round prompt vs today
Measured on c52f7c3 (close mode on local builds, 4 workers):

| step | today (close mode) | Events round |
|---|---|---|
| Jest, two modes per build | ~5 min × 3 builds | ~5 min (events off and on) |
| local builds | 3 (~3 min each) | 1 (~3 min) |
| Events set (9 walks) | 13.5 min | 13.5 min |
| one-add set (42) | 19.5 min | — (once per round) |
| flag-off set (30) | 14.5 min | — (once per round) |
| labelled reruns | often (meal-confirm-timing and other load-sensitive ceilings are in one-add) | rarer |
| preview event walks | ~12 min | ~12 min |
| **test wall time per prompt** | **~75–90 min** | **~30–35 min** |

- **Saving:** roughly 45–55 min per Events round prompt.
- **Cost:** the flag-off and one-add sets (~40 min with builds) are paid once per round instead of every prompt.
- **For a round of three prompts:** about 3 × 33 + 40 ≈ 2.3 h, against 3 × 85 ≈ 4.3 h today.
- **Coding and preview waits are unchanged,** so an end-to-end prompt like 712506b (~7 h, two parts plus a promotion) shrinks less. A small Events-only change should land in about an hour instead of two.
- **Today's history:** 5 of the 10 Events commits above would have run as Events rounds. The other 5 touched shared code or migrations and would still escalate.

Report and stop; no SESSION END.
