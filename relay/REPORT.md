Reported: 2026-12-12 08:54 ET · dev 8cfdb32 · main 79a8701 · re: Promote Events to prod, step 1 (the full set on the exact commit) · prompt bffaf4a

## Step 1: the full set on 3edb12f, not green yet. No prod step taken.

**The exact commit:** `3edb12f` (local branch `promote/events`, not pushed) = `git commit-tree` of dev `8cfdb32`'s tree on main `79a8701`. A fast-forward isn't possible (main is 115 commits off dev's line through the cherry-picks). Tree byte-identical to dev `8cfdb32`, so `b5f289e` rides with it. Diff vs main: 18 `src/` files (+2665 / −135), migrations 092–097 files (prod already has 092), harness, docs.

**The rerun (one run, three local builds on this Mac, both views, 2026-12-11 23:52 → 12-12 00:38 ET):**

| build | Jest | walks |
|---|---|---|
| Events | 1618/1618 events off and on | **8/9**: events-walk phone 50/52 FAIL; events-walk desktop 52/52, household-events-walk 110/110 both views, list-scroll, header-top, checkoff-jump PASS |
| One add | 1618/1618 one add off and on | **42/42** |
| Flag-off | 1618/1618 Ask off and on | **30/30** |

events-walk phone's two failed checks:
1. clean-up: Harness B still owns "EV mxjwitcn Weekend" (created 04:15 UTC by the FIRST run's crashed walk, not this run; this run's four events were deleted).
2. switching home ↔ event: 124 header samples, **0 mixed**, but only "event → home" seen (needs two switches each way): the switches didn't register in the 2.5 s windows.

**Why the first run (23:14 ET) doesn't count:** the runner script (scratchpad, not the repo) left each build's server running, so the flag-off walks ran on the one-add build; this Mac's harness had no Playwright/WebKit (checkoff-jump failed in every build); the events walks lost their pages ("detached Frame") at 04:15:15 UTC on three workers at once, the second w4's checkoff-jump crashed.

**The 12-12 02:30 nightly (60f29fb) fails the two events walks too, both views, in < 0.5 min, on the Windows desktop with Playwright present.** So it isn't this Mac. Under investigation before any prod step: why they fail before their checks (dates ruled out: the walks date their events from today; the real dev events, Christmas Eve's re-date included, aren't in any Harness house), and the nightly's one-add 20/42 (it ran on :3005, so :3000 was taken: the same stale-server pattern as nightly.sh:114).

Also: DEV_SETUP gains the Playwright + WebKit note (`8bc9daa`, dev, local, not pushed).

Next: the cause and fix for the events walks and the server fix (harness-only commits on dev), then the full set on 3edb12f again, all three builds green in one run. No step 2 until then.
