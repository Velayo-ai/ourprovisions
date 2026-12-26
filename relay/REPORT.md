Reported: 2026-12-26 15:59 ET · dev b55f8dd · main ab03767 · re: Dan's go and the money round to prod · prompt 77756c8

# The money round is live on prod

**Rollback target: `dpl_H6hLUdpymtkjKyMqGq1TFBwtPhwN`** (main f864c15, main.234346a7.js), by Vercel Instant Rollback. Leave 105 and 107 in place; the old app ignores them.

**No gate, by Dan's decision, for this release only:** no nightly, no same-day gate, no extra walks (B1 skipped). His advance yes covered 105, 107, the privacy words and main. What had passed before: the full test at a7c6e85, then each later change's own walks.

## Live
- main `ab03767b2e3902ff19c80da2c18be42d87f24759` on f864c15, one commit, fast-forward; its tree equals b55f8dd (empty diff). Pushed 15:57:34 ET, serving by 15:58:40.
- `dpl_9xNQ7nxT7Wghn5n7WHYryXMk6hBo`, READY, `main.d3e92795.js`.
- Bundle: op-ask, op-one-add, op-events, op-where-bar and op-calm-home are "on", once each; REACT_APP_VERCEL_ 0 times.
- Signed-out load: no errors, no failed requests; Privacy, Terms and Support answer 200.

## A1, read only
- Migrations in the diff: 105 and 107 only (104 isn't on dev's branch). No new environment setting.
- f864c15 never names the new columns or functions. It has no select *; its two bare .select() calls are on provision_cycles and shopping_sessions.
- Newest prod backup: 2026-12-26 06:56 ET, completed.
- **Leftover prices: 2, in one home, neither on a live list. Nothing changed.** Counted as ours when a built-in item's saved price equals our catalog price exactly. That home has 63 saved prices: 52 on its own items (we have no price for those), 9 different from ours, 2 the same. Not certain: a person could have typed the same figure.

## 105 and 107 on prod
| | 105 (15:53 ET) | 107 (15:55 ET) |
|---|---|---|
| New function, prod = dev = file | set_trip_paid 48fa372f… | set_household_category_price ca3f9c44… |
| Existing functions | record_trip 0c876fef… unchanged | create, rename, delete unchanged |
| Table grants | authenticated=SELECT | authenticated=SELECT |
| Function grants | authenticated only | authenticated only |
| Rows using it | totals 0 | priced 0 |

Each had a rolled-back dry run first. A non-member call is refused (42501), rolled back. No user was created or impersonated. No database errors after either.

## Privacy page, live before the app (velayo-web main 3747b2d)
- Before: "…what it came to, from the prices on your list, with the budget you had set."
- After: "…what it came to, from the prices on your list **or the total you enter**, with the budget you had set."
- Only those words changed. The page still says "Last updated December 24, 2026". The README note (readme-build-retry) went with it.

## Still open
- **First 15 minutes:** being watched now; this report is updated when it ends.
- **Dan's phone check on prod:** the estimate under "Our list" and no price on any row; a new goal on a second phone within about 20 seconds; a real shop's total.
- **The record retry is paused,** committed on a local branch (179250e), not pushed and not in this release.
- **Tonight's 02:30 nightly** runs on b55f8dd as planned; anything it finds is reported in the morning.
- **For the next SESSION END:** the skipped gate as a one-off decision; 106 after calm Plan.
