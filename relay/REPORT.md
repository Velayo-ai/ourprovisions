Reported: 2026-12-26 14:40 ET · dev aed5598 · main f864c15 · re: check-off fixes live, household-events-walk released, two changes on Our list, tonight's gate

**Pushed to dev without asking** (222eed0, aed5598; verdict PUSH). The check-off fixes 2796b85 and 8e7577c went out earlier on Dan's yes. Nothing on prod.

- **Check-off fixes:** on live dev 8e7577c, event-check-hold 15/15, household-events-walk 119/119 in both views. Dan's phone: all three pass.
- **Quarantine:** household-events-walk released, its four machine failures marked cleared. The list is empty.
- **event-check-hold** is in the pre-push smoke set, so it runs before every push that changes app code. A code change in lib/landedChecks.js now asks before a push.
- **Our list, row height (222eed0):** event and merged rows get the home row's two-line height in Aisles, the name centred: equal at three text sizes. A-Z was already even, unchanged.
- **Our list, "Added by":** the full name was not on purpose (the line predates L6). Home rows now say the first name, or "Dan H" when two members share one (the meal photos' rule). An event item's line stays first name only: the app gets only first names there.
- **Tests:** Jest 2,380 in all modes; pre-push 16 of 16 walks; household-events-walk 119/119 in both views on this build; event-adder 25/25 with the new row checks.
- **Tonight:** the nightly clone is on aed5598. App changes are on hold until the 2:30 run finishes, unless Dan asks. The gate answer comes in the morning. For the money round: 105, then 107 on prod before the app, each on Dan's yes.
