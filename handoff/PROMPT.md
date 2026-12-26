# PROMPT: the money round to prod

Written 2026-12-26 15:50 ET by the design chat. Two parts: **Part A can run today. Part B waits for the gate.**
Prod main `f864c15ff192396f1919ea5477f5ca188b04fea1`. Rollback target: `dpl_H6hLUdpymtkjKyMqGq1TFBwtPhwN` (the live deployment now).
Dev `b55f8ddb93bdbdc912086502a846ca2bca3dad50` (app code `aed5598`).

**This prompt approves nothing on prod.** Each migration, the privacy page and the push to main need Dan's own yes, one at a time, unless his own message gives it in advance.

## Settled
- Dan's phone walk of dev passed on 2026-12-26: row heights, "Added by Dan", adding from an event's pill, an event item added back by someone else, the estimate staying off after reopening, the goal.
- **106 does not ship** (Dan): it's built after calm Plan. 104 isn't needed here and stays off prod.

## What ships
Trip total, calm List, category estimates (on by default for everyone), a trip ends with its list, a goal reaching the other phones, an event on the host's list only while its list has items (E22), pills as filters only (E24), who added it (E25), and the two check-off fixes that prod also needs (`2796b85`, `8e7577c`).

---

## Part A: prod gets ready (today)
Dev and the nightly clone stay on `b55f8dd`. Nothing here touches either.

**A1. Read only.**
- The diff `main..b55f8dd`: app files, migrations, settings. The only migrations should be 104 (not shipping), 105 and 107. Any new environment setting: stop and say which.
- Confirm that prod's app `f864c15` never reads or writes `trip_records.paid_total`, `paid_at` or `household_categories.typical_price`, and that no `select *` or insert of its own is changed by them. That is what makes it safe to apply both ahead of the app.
- Confirm that a recent automatic backup of prod exists, and give its time.
- **Leftover prices:** count the prices saved as a family's that are really ours, from the old Edit item bug. Say how you tell them apart and how sure that is. Numbers per household only, no names. Change nothing.

**A2. Migration 105, on Dan's yes.** As the file says: the preflight narrowed to prod's id 7606130613603586966, through the CLI with `--remote`, then its read-back. Function body = dev's and the file's; `record_trip` unchanged; grants exact; totals 0. No ledger on prod.

**A3. Migration 107, on Dan's yes,** the same way. The three existing category functions unchanged; priced 0.

After each: the live app still loads signed out, and no new database errors in the logs. Checks that write go in a rolled-back savepoint. **Never create or impersonate a user on prod.** A mismatch stops everything; give Dan the rollback file and wait.

**A4. The privacy page (velayo-web).** Where it lists trip totals, add "or the total you enter". Merge `readme-build-retry` with it. Show Dan the sentence before and after and a preview; publish on his yes. It should be live before the app is.

**Report on the relay and stop.**

---

## Part B: the app (after the gate)

**B1. The gate.** The latest GATE-ELIGIBLE line in `relay/NIGHTLY.md` names `b55f8dd` (02:30, 2026-12-27) with all four builds green, and nothing in quarantine. If it isn't green: name each failed check, expected against actual, and whether it's the app, the test or the machine. Then stop and ask Dan. No reruns before that report.

**B2. Before the push.** 105 and 107 are on prod with clean read-backs, and the privacy page is live. If either is missing, stop.

**B3. main by tree identity, on Dan's yes.** main = a commit of `b55f8dd^{tree}` on `f864c15`, fast-forward. Show the empty diff against `b55f8dd` first.

**B4. Deployed checks.**
- Production READY on the new main. The bundle has `op-ask:on`, `op-one-add:on`, `op-events:on`, `op-where-bar:on` and `op-calm-home:on` once each, and no `REACT_APP_VERCEL_` text.
- A signed-out headless load is clean, with the three help links answering 200.
- For the first 15 minutes: errors from `set_trip_paid`, `record_trip`, `close_cycle` and `household_categories` reads, and the database's connections and Disk IO.
- **Rollback:** Instant Rollback to the target above. Safe: `f864c15` ignores what 105 and 107 add, so leave both in place.

**B5. Report, then wait for Dan's phone check on prod:**
1. Close and reopen the app. The list shows "Estimate $…" under "Our list", and no price on any row.
2. Set a goal. A second phone shows it within about 20 seconds.
3. On his next real shop: wrap up, type the total, and see the result. Home and the family's phones read right.

Then wait for his "pass".
