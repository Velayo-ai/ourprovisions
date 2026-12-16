# SPEC — Harness: a setup miss is not a test failure

**Status:** Approved in design (design chat 2026-12-14, Dan). Not built. **Debt round 1, item 1.**
**Scope:** Velayo OS (tools/harness only). No app code, no DB change, nothing on prod.
**Don't start until the `02c3a88` promotion rerun has reported.** `runwalk` starts a fresh `node` for each walk, so an edit to `tools/harness` mid-run changes the walks still to come.

---

## Why

In two days, three first-run misses cost full reruns of the set, about an hour each. None of them was an app failure:

| When | Walk | Where it failed |
|---|---|---|
| 12-13/14 | wagon · H1 · phone | a setup wait |
| 12-14 | the add picker · desktop | a 15 s wait |
| 12-14 22:xx | shop-burst · desktop · Harness D | **the reset**: 30 s waiting for the page (`reset-state.js` waits for `Clerk.loaded`) |

**The gap is narrow.** `runwalk.sh` already has **one infra retry** (SPEC_parallel_testing Phase 1.4): an attempt that fails *before the walk's first check* runs once more from a fresh Chrome and reset. But it only retries when the error text matches `INFRA_RE` (net::ERR_*, a navigation timeout, a disconnect…). A wait that runs out (`Waiting failed: 30000ms exceeded`, `waitForFunction`, `waitForSelector`) doesn't match. So tonight's reset miss became a walk FAIL, and the whole set ran again.

The cause is a loaded machine: 4 workers and 8+ Chromes on one desktop. The README records browser stalls of 6 s while the server answered in under 100 ms.

## The rule (Dan, 2026-12-14)

**An attempt that fails before the walk's first check, for any reason, gets the existing one retry.** That covers the reset failing, sign-in failing, and a walk's own setup timing out before it prints its first `HH:MM:SS PASS|FAIL` line.

- Nothing was tested yet, so retrying isn't a rerun. It changes nothing about **"green in one run"** for promotions.
- **Unchanged:**
  - Once a walk prints any check, it is never retried.
  - A failed check is never retried.
  - A failure on the retry is the walk's FAIL.
  - Still one retry, never two.
- The result says so plainly, as today: `PASS on retry (setup: <first error>)` or `FAIL on retry too (setup first: <first error>)`. The RESULT line and tier.js's table carry it, and so does every relay report. A retried walk is visible, never silent.
- **A reported tripwire:** if a single run has **more than 3 setup retries**, tier.js prints `SETUP UNSTABLE (n retries)`. It's still green if every walk passed, but the report has to call it out. Lots of retries means the machine is sick, and we want to see that, not hide it.

## The changes

1. **runwalk.sh: widen the retry gate from "infra regex" to "no check line yet".**
   - Today: `checked == 0 && infra != ""`. After: `checked == 0`, for any failure, including `FAIL (reset)`.
   - Keep `INFRA_RE` to *label* the cause: `infra: …` when it matches, `setup: …` otherwise.
   - A walk with no summary line *and* no check line also counts as a setup miss.
2. **Wait on readiness, not the clock, in setup.**
   - In `reset-state.js` and `signin.js`, and in the setup prefix of the walks behind the three misses (wagon H1, the add picker, shop-burst):
     - replace a single flat 15 s or 30 s wait with a wait for the thing the step actually needs: `Clerk.loaded`, then the header naming the expected house, then the list loaded;
     - use a ceiling of **60 s for setup waits only**.
   - **Check waits (after the first check) keep `lib.FUNC_MS` = 15 s.** A slow app must still fail a check.
3. **Time every setup step.** Print `SETUP <step> <ms>` lines (chrome start, sign-in, reset, page ready) and carry them into the RESULT line's notes, the way `SLOW` notes are carried. A setup step over 2× its baseline prints `SLOW setup …`, never a FAIL. Add the setup baselines to `timings-baseline.json`.
4. **Classify first, then fix.** Before changing any wait, Claude Code reads the logs of the three misses and confirms each failed before its first check. If one failed *after* a check, it isn't a setup miss: name it and report it, don't retry it.

## Verification

- **A failing reset, forced** (for example, `OP_FORCE_SETUP_FAIL=reset` on attempt 1 only, env-guarded, harness-only): the walk retries and passes, and the RESULT shows `PASS on retry (setup: …)`.
- **The same flag on both attempts:** the walk FAILs, with `FAIL on retry too`.
- **A forced failure *after* the first check** (`OP_FORCE_SETUP_FAIL=after-check`): no retry, a FAIL.
- **Four forced setup retries in one tier run:** `SETUP UNSTABLE (4 retries)` is printed and appears in the summary.
- **The full set, one build (flag-off), 4 workers:** green; setup timings in the RESULT lines; no check wait lengthened (diff `lib.FUNC_MS` and the check waits: unchanged).
- **Remove the force flags' effect from normal runs:** with the env unset, the code path is inert (test it).
- **README:** the "ONE INFRA RETRY" paragraph becomes "ONE RETRY BEFORE THE FIRST CHECK", with this spec named.

## Out of scope

- More test houses or machines, and CI (SPEC_parallel_testing Phase 4).
- The Windows nightly's red Events build. That's its own debt item, though these setup timings should help diagnose it.
- Any change to the promotion rule itself.
