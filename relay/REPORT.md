Reported: 2026-12-12 11:21 ET · dev 7d252d8 · main 3edb12f · re: step 4 — the Production Events flag on · prompt bffaf4a

## Step 4: Events on in Production

- **Flag:** a new Production-only entry, `REACT_APP_FEATURE_EVENTS` = on (id ZfirT3V8vvqt9hMY), with a comment that names the rollback. Dev/Preview keeps its own entry (q0kr8r2c…), untouched.
  - The other Production flags are unchanged: ASK (DUS4ySH8…), ONE_ADD (SU0wdhYn…), WHERE_BAR (SVg93O8q…).
- **Redeploy:** main 3edb12f, the same commit as step 3. Deployment **dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8**, READY at 16:21 UTC, serving ourprovisions.velayo.ai.
- **The served bundle is main.17321f52.js:**
  - op-events:on, op-ask:on, op-one-add:on, op-where-bar:on.
  - Supabase: parpauldmbetptkmdwbd (prod).
  - The Events UI is compiled in (event-card, event-countdown, event-dates, …).
  - The first fetch returned 404 while the alias switched over; the next fetch was served.
- **Step 4's rollback** is step 3's deployment: dpl_AUscJqyVET9Lie1MduHvZGrX3CeP (3edb12f, Events off, main.5dd146c2.js).
- **Event walks on prod:** not run by the harness.
  - The harness houses and the house lock exist only on dev, and the harness has no prod test households.
  - So the prod event walk is Dan's, in a test household only, never the family's real places.

**Next: step 5**, Instant Rollback to dpl_AUscJqyVET9Lie1MduHvZGrX3CeP, then forward again to dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8. Each move waits for Dan's yes.
