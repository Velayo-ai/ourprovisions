Reported: 2026-12-23 14:30 ET · dev 1b7ee9d · main e5a98c8 · re: two calm Home touch-ups (the news swipe band; "All set. Shopped today.") + the 104 fixes

**Pushed to dev without asking** (verdict PUSH): 567db76..1b7ee9d, deployment dpl_46heHo9EGzNNpM1K1gNTc9LoJaQi.
- **a328e20 calm-front-door:** the pair opens the walk's house before its checks. On the dev site the pair had its own place open. Rerun on dev: 24/24.
- **1b7ee9d calm Home touch-ups:**
  - **The family news swipe band:**
    - 44 px for one line, edge to edge, square corners.
    - The On deck card's sand #F1E7D8, one step under the page.
    - "Clear" in the budget line's brown #6F5A45, 5.32:1 on that sand.
    - The whole band is the swipe area.
    - The extra height comes out of the 20 px above and the 24 px below, so the line and everything under it stay put.
    - Lists keep their own swipe panels. SwipeToRemove gains panelStyle and labelStyle; nothing else uses them.
  - **Coming up, shopped:** "All set. Shopped today." (and yesterday, a weekday, "Dec 12") in place of "All set · shopped today". Calm only; the flag-off card is unchanged.
  - Spec: SPEC_home_calm Amendment 6, plus a note in trip_records.

**What ran**
- Calm set on a local calm build of 1b7ee9d:
  - Jest 2070, calm off and on;
  - calm-front-door 26/26, with the new band check: 44 px, left 0 to the screen's right edge, square, the sand and brown at ≥ 4.5:1, the text still 20 px under the date and 24 over Shopping list, and a swipe started 3 px inside the band's top edge clears it;
  - calm-home 79/79, events-walk 54/54, home-card 6/6.
- Pre-push: Jest 2070 ×4; 12/12, including swipe-undo 60/60 (lists' swipes unchanged).
- Post-push on dev (household-events-walk), relay 4d61bab:
  - Desktop 119/119, including "All set. Shopped yesterday.".
  - Phone first stopped on its first load with ERR_SSL_PROTOCOL_ERROR. That's the test machine, recorded as a machine fail; the walk has been quarantined since 12-22.
  - Labelled rerun: 119/119.

**The 104 fixes.** No prompt named any. I took SPEC_account_deletion 63edf57 (people can join by phone, with no email).
- 104 itself needed no change:
  - With no email, the beta_signups delete matches nothing.
  - The empty marker writes its own address.
  - Phone numbers are Clerk's alone, so the Edge Function frees them.
- Added proof section 10. Inside the rolled-back run it makes users.email nullable, as the sign-in spec's Migration B will. Then it deletes N, a phone-only account with a solo place:
  - the place purges;
  - the same empty marker;
  - no beta signup touched;
  - no trace by name or Clerk id;
  - two more people with no email can join afterwards.
- **51/51 on dev, rolled back.** The read-back shows dev unchanged: email still required, no fixtures, no 104 functions.
- Pushed to origin/acctdel/104-draft at 5ecc7aa. **Not applied.**
- If "the 104 fixes" meant something else (a review of the draft, say), put it in PROMPT.md.

**Your phone walk adds (dev, calm on):**
1. With a news line on Home, swipe it slowly. A sand band, full width and square, shows "Clear" in brown at the right. Start the swipe near the band's top edge: it still moves. The line doesn't jump when it appears or goes.
2. An event whose list was shopped reads "All set. Shopped today." under Coming up.

**Waiting on you:** the owner plan for the two old homes (relay 2aa6f49); your phone walks.
