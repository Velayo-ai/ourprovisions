Reported: 2026-12-13 15:09 ET · dev 74e0741 · main 6ba6f55 · re: Promote swipe-Undo (756d034 + A1) to prod — main and the deployed-build checks · prompt b8818b0

# Swipe-Undo is on prod: waiting for Dan's iPhone check

Steps 1–3 (walk fixes, the full set green in one run, 098 on prod with its preflight and read-backs) are in relay 397d2df.

## The check before main
- `git diff --stat 6a8f1ee 74e0741` = `migrations/098_undo_list_removal.sql | 9 +++++++++`, one file.
- All 9 lines are header comments (the prod addendum).
- So main's app is exactly the tree the full set tested.

## 4. Main (on Dan's go)
- **Before:** dev 6a8f1ee · main 8387958.
- `git push origin dev`: 6a8f1ee..74e0741.
- `git push origin 6ba6f55:main`: 8387958..6ba6f55, a fast-forward (an ancestor check first; no force).
- **After:** dev 74e0741 · main 6ba6f55. `git diff origin/dev origin/main` is empty.
- 6ba6f55 = `commit-tree 74e0741^{tree} -p 8387958`. Its src changes from 8387958 are exactly the five app files changed in 9bae067..74e0741.

## 5. The deployed-build checks
| check | result |
|---|---|
| new Production deployment | **dpl_BqoqWjDQSdMKLWYaJK5KBVguv2Z9**, READY, main 6ba6f557 |
| bundle on ourprovisions.velayo.ai | **main.2ce22fc2.js**, carrying the 6ba6f557 sha |
| contains `undo_list_removal` | yes (1) |
| contains "off the list" (the toast) | yes (4) |
| flags, new bundle | op-ask:on · op-one-add:on · op-events:on · op-where-bar:on |
| flags, previous bundle (main.5b7f6c4d.js) | op-ask:on · op-one-add:on · op-events:on · op-where-bar:on, so unchanged |
| Instant Rollback target | **dpl_B453C6beobRtNVDHHjJ5mhNL4xMu** (main 8387958, READY, rollback candidate) |

- A code rollback is safe with 098 present: the old client never calls it.
- Don't roll back 098 unless Dan asks.

## For Dan's iPhone check on prod (hard-refresh first)
1. Bananas keeps "Picked by" after a swipe and Undo.
2. A meal ingredient keeps its "for …" line after a swipe and Undo.
3. A merged event row: the details sheet's Remove, then Undo, restores both.

## Open items (NEXT at SESSION END, per Dan)
- (a) add_meal_to_list keeps old contributors.
- (b) Browse's press-and-hold remove should move onto the same path (Undo, queue).
- (c) The hook's removeFromList is now dead code.
- (d) An Undo of a sent-but-unanswered remove loses to the late original.
- Reinstall the npm Supabase CLI so its code signature is valid. The Homebrew CLI 3.5.0 works and was the route for 098 on prod.
- Harness B and C are signed out at the preview origin (they need node signin.js).

**Stopped for Dan's iPhone check on prod.**
