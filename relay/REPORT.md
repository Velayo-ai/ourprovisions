Reported: 2026-12-07 01:33 ET · dev 7c2bd2c · main 5bbb4da · re: the scroll-lock fix: where it is and its close-mode state (not the final report) · prompt ed35698

# The scroll-lock fix: where it is, and close mode

Nothing is pushed. The fix is local only; origin/dev is the SESSION END docs commit 7c2bd2c, and main is untouched.

## Where it is

| Commit | Where | What |
|---|---|---|
| **27d2889** | local `dev`, directly after 7c2bd2c (`dev` is 1 commit ahead of origin/dev) | the scroll-lock fix: the one to push |
| 15d6e96 | local branch `backup/pre-reorder-15d6e96` only | the same fix before the reorder; kept as a backup |

- Same change: the patch-ids are identical (`a797d46f…`), and 27d2889's tree is byte-identical to the backup branch's tip.
- Why it moved: so the docs could reach origin/dev without the untested fix, the docs commit went directly on origin/dev (7c2bd2c, pushed alone, Dan's choice) and the fix was replayed on top. That changed its sha from 15d6e96 to 27d2889.

## Close mode: not finished

| Part | On | Result |
|---|---|---|
| Jest, Ask off and Ask on | 15d6e96 | 1567/1567 each |
| Flag-off full set, both views (local build) | 15d6e96 (same tree as 27d2889) | **25/26 walks PASS** |
| list-scroll (in that full set) | 15d6e96 | **9/10**; see below |
| Events build: events-walk, household-events-walk, list-scroll, both views | — | **not run** |
| Dev preview check and the event walks there | — | not run (needs the push) |

The flag-off full set included sheet-frame (phone 42/42, desktop 42/42), offline-walk 60/60, ask-offline 31/31 in each view, rotation 105/105 and verify-walk 48/48.

- **The list-scroll miss is a walk gap, not an app fault.** The flag-off List has no "View & filter" button, so the "View & filter: opens" step found nothing to open. Every scroll and lock check passed: the + Add picker with and without the keyboard, Places, + Create new place, Edit place and Account (those last three closed with the field focused). Fix: open that sheet from Browse on a flag-off build, as sheet-frame does.
- The events-build list-scroll ran 18/18 on a build of the same app code (labelled p1fix2), before the commit. That isn't close mode on the exact commit.

## Still to do before the push

1. Fix list-scroll's flag-off View & filter opener. This is harness-only, so Jest only.
2. Close mode on dev's new head: the flag-off full set and the events walks (events-walk, household-events-walk, list-scroll), both views.
3. Dan's OK, then push dev. Then check the preview serves the head and run both event walks there.
4. The final report for prompt ed35698, with this header: `re: scroll fix + E22 + member list · prompt ed35698`. It covers:
   - Part 1: the cause, the fix, before and after
   - the 096 read-backs
   - Parts 2–3 and their walks
   - the cherry-pick list for main
   - Dan's phone checks

## The cherry-pick list for main

It's in a throwaway worktree, built from 15d6e96, so it's the same patch as 27d2889:

| Commit | On main |
|---|---|
| 360d7f7 | clean |
| 15d6e96 | conflict in `walkmap.json` only, resolved without the events build |
| 9021d56 | clean |
| 4a42cdb | ported without `events.js`; on prod it falls back to the contributor refresh alone, since 097 is dev-only |

Jest hasn't run on that worktree yet.
