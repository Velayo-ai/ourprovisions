Reported: 2026-12-15 10:45 ET · dev 1c10209 · main 67d8019 · re: Dan 2026-12-15 — nightly status + the check-off comparison (checkoff-jump phone, 6cb3f51 / 67d8019 / 1c10209)

**The 02:30 nightly did not run on dev 37f0d1c — no result for any build.** The laptop was asleep at 02:30; the task "OurProvisions nightly harness" has Wake to run OFF and Start when available OFF, so Windows skipped it (last run still 12-14 02:30, next 12-16 02:30). It will skip whenever the machine sleeps at 02:30; turning those two settings on is Dan's call.
**The comparison job bjo7cqq81 (exit 4)** was not killed: exit 4 is its own "nightly not finished by 07:30 — run nothing" stop. The machine woke after 07:30, saw no 12-15 nightly, ran nothing. Its last log line didn't reach the file (not explained).

**Check-off comparison (rerun today 09:45–10:45 ET, alone on the machine, house lock held throughout).** checkoff-jump · phone, One add build (Ask + one add on), local builds, 1 worker, alternating 6cb3f51 → 67d8019 → 1c10209, ×5. A miss = FAIL, or a PASS that needed runwalk's infra retry.

| build | bundle | runs | misses | miss rate |
|---|---|---|---|---|
| 6cb3f51 (prod before 67d8019) | main.fd372f5b.js | 5 | 0 | 0/5 |
| 67d8019 (prod now = dev 02c3a88's tree) | main.cd6eacb0.js | 5 | 0 | 0/5 |
| 1c10209 (dev now) | main.0a46229f.js | 5 | 0 | 0/5 |

Every run 15/15 ALL PASS on the first try, 3.8 min each, no SLOW notes. So alone on the machine none of the three misses; the miss in the 02c3a88 promotion's rerun (webkit undo #2, row drifted 67 px) came under a 4-worker full set — a load-timing flake, not a change between the builds. 1c10209's app = 6c004dd's (test-only diff after it).
Note: the first attempt at 09:18 hung for 27 min before its first walk (a script bug: `$(serve …)` waited on the background server's pipe); stopped, the stale lease cleared, rerun from 09:45. No walk ran in the hung attempt.

Next on the same lock: the mapped walks for the 37f0d1c..1c10209 push (own report), then New meal / New item / More asks pinned heads (dev 26cb4bf, local).
