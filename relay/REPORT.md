Reported: 2026-12-24 10:44 ET · dev 93a44b2 · main e5a98c8 · re: the same-day gate on 93a44b2, and why the nightly skipped calm · prompt c383083

# The gate is green on all four builds and the live pass, after one rerun. 102 is on prod. Stage 3 waits for Dan's yes.

## The gate (first run 2026-12-23 23:32 to 2026-12-24 01:05 ET; one labelled rerun 01:05 to 01:19)

| Run | First run | Failed walks | Rerun, same build |
|---|---|---|---|
| Calm, local | 8/8 | none | not needed |
| Events, local | 20/20 | none | not needed |
| One add, local | 50/51 | meal-confirm-timing 12/13 | 13/13 |
| Flag-off, local | 28/30 | sheet-frame desktop 61/62; checkoff-jump phone 0/15 | 64/64; 15/15 |
| Live dev, calm set (phone) | 8/8 | none | not needed |
| Live dev, Events set (phone) | 9/11 | header-top 24/27; categories-persist 42/44 | 27/27; 44/44 |

Jest: 2070/2070 in each mode of all four builds. Only the five failed walks were rerun, not whole sets.
household-events-walk is quarantined: it passed 119/119 each time and is not part of the green (the counts above include it).
The calm set is phone only as mapped. Calm Home has had no desktop walk in this gate.

### The calm walks
| Walk | Local | Live dev |
|---|---|---|
| calm-home | 79/79 | 79/79 |
| calm-front-door | 26/26 | 25/25 |
| home-card | 6/6 | 9/9 |
| week-card | 6/6 | 6/6 |
| landscape-tip, phone | 12/12 | 12/12 |
| budget-goal | 38/38 | 38/38 |
| meal-auto-add | 33/33 | 33/33 |
| events-walk, phone | 54/54 | 54/54 |

### The live Events set
event-delete 12/12, list-scroll 18/18 (simulated keyboard), checkoff-jump 15/15, wagon all pass, swipe-undo 60/60, toast-place 19/19 (simulated keyboard), trip-records 12/12.
ask-offline 31/31 on its infra retry (net::ERR_SSL_PROTOCOL_ERROR at the reset, before its first check). header-top and categories-persist: see the reds.

### The reds and their cause
No cause is proven; this is what the evidence supports. All five passed on the rerun. The three local ones also passed in the 02:30 nightly on this commit.
- meal-confirm-timing: "Add to list" to its toast took 952 ms on the simulated slow network; the limit is 600 ms. A timing miss.
- sheet-frame desktop: the "New ask" sheet did not open, one check. Cause not found.
- checkoff-jump phone: no row to tap in any of 15 trials, so the jump was never tested. 15/15 in its other five runs in the first gate run. Why the List had no row was not found.
- header-top live: the switch to the event had not finished after the walk's 2.5 s wait; the next step shows it had. Slow, not lost.
- categories-persist live: a new category was missing right after a reload. Likely one failed read: the app keeps what it has and reads again on its 20 s poll. A connection error hit another walk on the same site about ten minutes earlier. That read is on prod already and is unchanged in this promotion.

## The nightly, 02:30 ET, same commit
GATE-ELIGIBLE 93a44b2: Events 20/20, One add 51/51, flag-off 30/30.
Its two reds are header-top (phone 23/27, desktop 24/28) on the old exp/calm-home preview a8f025b, not in this promotion. Not looked into.
It lists household-events-walk as a release candidate (3 clean nightlies). Still quarantined.

## Why the nightly had no calm section
It ran the previous checkout's script. nightly.sh copies itself and runs that copy, and only then checks out origin/dev, so a change to it takes effect one run late. The clone was on bab382d, whose nightly.sh has no calm build (it came with 30731bf). It moved to 93a44b2 at 02:30:05, after the copy was made.
The clone now holds the version with calm, so the next run should include it, as long as dev's head is due. GATE-ELIGIBLE still asks for three builds, not four.

To fix after the promotion (nothing changed yet):
1. After the checkout, if nightly.sh differs from the running copy, start again from the new one.
2. GATE-ELIGIBLE needs calm green too, and the report's wording says four builds.

## Stages
- Stage 0, privacy: live. velayo-web b52c237, dates December 24, 2026.
- Stage 1, read-only checks: pass.
- Stage 2, migration 102: APPLIED ON PROD on Dan's yes, about 10:42 ET 2026-12-24. Rehearsed with a rollback first; prod read back unchanged after it.
  - Read-back on 7606130613603586966: record_trip body 0c876fef0e2118c8f8cfa1e3b6e39bf8 (= file = dev), definer, search_path "", EXECUTE to authenticated only.
  - trip_records: authenticated SELECT only, anon nothing, RLS on, one select policy (is_member_of(household_id)), 0 rows. Columns, constraints and indexes equal dev's.
  - Prod has no migration ledger; the read-back is the proof.
- Stage 3, push to main: ready, NOT pushed. 29d553b, one commit on e5a98c8, tree = 93a44b2. Rollback: Instant Rollback to dpl_BM8z5tgNthj18BsiDWvTrJHzVHqM.
- Stage 4, calm Home on: not started.

Dan's answers: no separate notice about the privacy change; phone walk on dev passed, all four steps; calm Home goes on in Stage 4.
