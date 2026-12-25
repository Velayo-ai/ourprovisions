Reported: 2026-12-25 15:25 ET · dev 1105636 · main a15a8b7 · re: Dan's go on the trip total's push, and the event pill bug (after prompt 46a5f93) · prompt 46a5f93

**The trip total is on dev. The event pill bug is confirmed and fixed, and waits for Dan's yes to push.**

## The trip total on dev
`f0a38f7..1105636`, `main.841ad556.js`. The nightly clone is on `1105636`. On the live dev site: household-events 119/119 in both views; trip-total people 9/9, enter 31/31, faults 20/20 (keyboard steps simulated). The fourth set, after, was 24/26: the two reds are the new, stricter event pill checks meeting the old code. Dan's phone walk is owed.

## The event pill bug
**Confirmed on the live dev site with the old code** (`f0a38f7`, before the push). With Rice to get and Milk in the cart on the home's list, wrapping up from the event's pill emptied the home's list, closed the home's trip and made a record for it.

**The fix.** From an event's own pill, Wrap up closes that event's trip only. Nothing on the home's list changes, whether still to get or already in the cart, and the home's trip stays open. All and Home's pill work as before. With no signal, a home Wrap up tapped before the event's has gone through now takes the event's with it; the first tap alone would otherwise have blocked it.

**One effect:** the person's shopping session still ends at the event's Wrap up. If the home's cart had things in it, the home's own Wrap up later has no store name unless they check off something more.

**Where it is**
- For prod: branch `fix/event-pill-wrap`, one commit, `b3bd129`, on today's main (`a15a8b7`). No migration, and nothing from the trip total.
- For dev: `0760f2e` is the same fix; `3bda02d` makes the trip total follow it (the total goes to the event, whatever is in the home's cart); `12df431` corrects a walk. Not pushed.

**Checks**
- The new walk, one-wrap-up set pill: 4 passed and 7 failed on the old code; 13/13 with the fix, twice on prod's code and once on dev's head. (The old code stopped partway through one case.)
- Prod's code with the fix, local build: Jest 2,125 of 2,125 with calm on and with Ask off; the four existing wrap-up sets all pass.
- Dev's head, local build: Jest 2,259 in all five runs; 24 of 25 walks. The red, budget-goal, took the "$" in the empty last-trip box on Home for a figure; walk corrected, 37/37.

**For the prod release:** it would go from the fix branch, not from a dev head the nightly has passed, so it needs Dan's exception to that rule. Suggested gate: the full set on this branch's own builds.

106 stays a draft on `triptotal/106-draft`. The short record is agreed.

## Question for Dan
Push the event pill fix to dev?
