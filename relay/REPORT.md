Reported: 2026-12-12 09:46 ET · dev 8cfdb32 (local 7d252d8, 4 harness/docs commits unpushed) · main 79a8701 · re: Promote Events to prod, step 1 rerun after the harness fixes · prompt bffaf4a

## Step 1: the full set on 3edb12f is GREEN, all three builds in one run. No prod step taken.

**The exact commit:** `3edb12f` (local branch `promote/events`, not pushed) = dev `8cfdb32`'s tree on main `79a8701` (commit-tree; no fast-forward past the 12-09 cherry-picks). The app tree (src, public, package files, migrations, supabase) is identical to 3edb12f; the harness ran at dev `7d252d8`.

**One run, three local builds on this Mac, both views, 2026-12-12 09:00 → 09:46 ET, no retries, every final house reset PASS:**

| build | Jest | walks |
|---|---|---|
| Events | 1618/1618 events off and on | **9/9**: events-walk 52/52 both views, household-events-walk 110/110 both views, list-scroll 18/18, header-top 18/18 + 19/19, checkoff-jump 15/15 both views |
| One add | 1618/1618 one add off and on | **42/42** |
| Flag-off | 1618/1618 Ask off and on | **30/30** |

**Why the events walks failed before their checks (the 12-12 nightly, 60f29fb):**
- Not dates: the walks date their events from today; the real dev events (Christmas Eve's re-date included) aren't in any Harness house.
- Not reproducible on the Mac: alone on the 3edb12f events build, events-walk desktop 52/52, household-events-walk 110/110 both views.
- Likely (inferred; the Windows walk logs aren't readable from here): leftover build servers on the Windows desktop. 12-12 was its first night with the events build. :3000 was taken (the 12-11 flag-off server, left by the old kill), so it used :3005; with an older leftover there too, the events server died on the taken port and the walks loaded a non-events build. Both walks open with a "not an events build" check: 0/1 in < 0.5 min. The one-add 20/42 (.item-picker.open waits) is the same pattern. Tonight's nightly is the proof.
- Confirmed, separate: a crashed run's event ("EV mxjwitcn Weekend") stayed in Harness B, and every later events-walk there failed its clean-up check.

**Harness fixes, harness-only commits on dev (local, not pushed; the app tree unchanged):**
- `240edd7` one server per build: serve.js writes its own pid once listening and exits on a taken port; nightly.sh walks a build only on a server it started and stops that exact pid. (Before this, the fix was only in the scratchpad runner.)
- `7cb0f55` the nightly sweeps leftover build servers first (node processes serving out/nightly/build-* only). Tested on macOS; the Windows branch is untested until the nightly runs it.
- `7d252d8` both events walks delete their own leftover events (owned, with an events walk's tag) before they start; it swept Harness B's and passed.
- `8bc9daa` DEV_SETUP: Playwright + WebKit, and reinstall the harness deps after its package.json changes.

The Windows nightly gets these only once dev is pushed (Dan's call).

Next: step 2, 093 on prod (project parpauldmbetptkmdwbd), on Dan's go, with a backup path first.
