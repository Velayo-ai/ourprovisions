Reported: 2026-12-26 07:48 ET · dev a7c6e85 · main f864c15 · re: Dan's yes to both: the small prod release, then the goal fix to dev

## 1. f864c15 is on prod

- Deployment `dpl_H6hLUdpymtkjKyMqGq1TFBwtPhwN`, bundle `main.234346a7.js`, READY and serving ourprovisions.velayo.ai.
- **Rollback:** Vercel Instant Rollback to `dpl_59D3tzYWMNFVE2qnEMvqg8FRysaS` (main `a15a8b7`).
- Scope checked first: the release's first commit is file for file dev `f0a38f7` (no reads while the app is hidden, one refresh on return; the event pill leaves after the event's last day; the rest is tests and docs). `f864c15` adds only the fix for wrapping up from an event's own pill. No migration, new database call, edge function or package change.
- Live checks: the bundle carries the new code and the prod database address, and none of the money round's database calls. The signed-out page opens on phone and desktop sizes with no errors. No signed-in check was made on prod.

## 2. a7c6e85 is on dev

- Bundle `main.7778c398.js`. The six commits are the goal fix (`4aa3996`) and the updated walks.
- **The 20-second goal read is an extra request; it doesn't ride on another.** It fetches one field of one row. Measured on live dev, Home on screen: 3 a minute out of 152 (2%). With the app hidden: 0 requests of any kind.
- Live dev, one run of four walks, phone view: `estimates-pair` 13/13 (two phones, a goal set on one shows on the other), `budget-goal` 36/36, `estimates` 39/39, `trip-total-people` 10/10. The automatic after-push step had nothing left to run, because every mapped walk ran on local builds before the push. (Corrected: this line first said the walks were running.)

105, 106 and 107 were not applied to prod.
