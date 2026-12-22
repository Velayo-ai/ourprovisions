Reported: 2026-12-22 13:22 ET · dev bab382d · main e5a98c8 · re: Dan "Yes on prod push" (promotion of dev bab382d after the same-day gate)

**Dev bab382d is LIVE ON PROD.**

- **Main:** e5a98c8, a commit of bab382d's tree on 0597c8a, pushed fast-forward. `git diff 0597c8a e5a98c8` is byte-identical to `git diff b0424fc bab382d`: 16 src files, no migrations.
- **Deployment:** dpl_BM8z5tgNthj18BsiDWvTrJHzVHqM, READY, aliased to ourprovisions.velayo.ai.
- **Bundle:** main.4118c012.js.
  - It carries bab382d's copy ("No prices yet" ×1, "Shopping budget" ×3) and the commit sha.
  - Markers: op-one-add:on and op-events:on, as on prod before (Events has been on in prod since 12-12). No op-calm-home:on.
- **Signed-out headless load, 390 wide:** HOME / PLAN / LIST, then the sign-in / sign-up screen. No console errors, no page errors.
- **Rollback:** Vercel Instant Rollback to dpl_HBPf7UbUzXmoNjBkJUWirhvXr5P7 (main 0597c8a, main.d46eb103.js). Never a redeploy of the old commit.
- **Owed:** Dan's phone check on prod: the List budget line, the Budget sheet, the number pads, New place.
