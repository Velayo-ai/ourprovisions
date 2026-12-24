Reported: 2026-12-24 11:38 ET · dev 93a44b2 · main 29d553b · re: the promotion of dev 93a44b2, all stages · prompt c383083

# Calm Home and family news are live on prod. The promotion is complete; Dan's prod phone check is still to do.

## Stage 4, about 11:37 ET, on Dan's yes
- REACT_APP_FEATURE_CALM_HOME=on added for Production only: entry 5FT9myCtkdT8XAhM. Dev's own entry (5423qe3H…) untouched.
- The same commit, 29d553b, built again: dpl_87VtnsgycCqBjRdUcxzv6fis7dZN READY, main.700f3bd0.js.

| Check on the live bundle | Stage 3 | Stage 4 |
|---|---|---|
| op-calm-home:on | 0 | 1 |
| Ask, One add, Events, Where bar on | 1 each | 1 each |
| record_trip | 4 | 4 |
| The block of build settings | 2 copies | **gone** |
| Commit author name, commit message | 2 each | 0 |

One "REACT_APP_" string is left: a comment in the stylesheet, in the previous prod bundle (e5a98c8) too, not a setting.
Signed-out load clean at 390 and 1280 px: no errors, no failed requests, no sideways scroll. No signed-in check on prod by me.

## Roll back Stage 4
Instant Rollback to dpl_4t3rC2SJHYiY4K9iW4Un5DT2oKrU AND delete the Production entry 5FT9myCtkdT8XAhM. That bundle has the settings block (public values only).

## The whole promotion
| Stage | State | Rollback |
|---|---|---|
| 0 Privacy wording | live, velayo-web b52c237, dates December 24, 2026 | revert in velayo-web |
| 1 Read-only checks | pass | n/a |
| 2 Migration 102 | on prod, read back: record_trip 0c876fef0e2118c8f8cfa1e3b6e39bf8 = file = dev; authenticated SELECT only; anon nothing; RLS on | leave in place; older builds ignore it |
| 3 main 29d553b | dpl_4t3rC2SJHYiY4K9iW4Un5DT2oKrU, main.77f454aa.js | dpl_BM8z5tgNthj18BsiDWvTrJHzVHqM |
| 4 Calm Home on | dpl_87VtnsgycCqBjRdUcxzv6fis7dZN, main.700f3bd0.js | above |

Gate on 93a44b2: calm 8/8, Events 20/20, One add 51/51, flag-off 30/30, live dev 19/19, after one rerun of five walks. The 02:30 nightly passed Events, One add and flag-off on the same commit. household-events-walk is quarantined. The full gate report is relay b1d7ff4.

Dan's answers: no separate notice about the privacy change; phone walk on dev passed, all four steps; calm Home looks right at desktop size on dev; Stage 4 yes.

## Prod phone check, for Dan
1. Close and reopen: calm Home, with the right number of things to get.
2. "Open list →" shows the same list. Check one off, then undo it.
3. Scroll the List: two anchors, the name centred between them.
4. After the next real trip: someone else in the house sees "{Name} went shopping at {store}." Then Claude Code reads back that trip's record.

## Open
- **Wrap up: finished items flash back before the list clears.** Known, live on prod, older than this promotion. Fix proposed in relay 9124e20; NOT built, on Dan's word.
- Nightly: restart itself when its script changed, and make calm the fourth build GATE-ELIGIBLE needs. Not started.
- Not in this promotion: 104 and delete-account.
