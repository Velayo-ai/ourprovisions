Reported: 2026-12-25 05:07 ET · dev d66d568 · main b1f1844 · re: Dan's message of 2026-12-25 (the nightly on d66d568 isn't green: diagnose first, change nothing)

# The nightly's failures: no app bug found. One leftover test event caused most of them, and calm-home is a separate timing miss

Nothing was changed: no code, no push, no clean-up. The rerun reset test houses B and C as every walk does. Dev and the nightly clone are on d66d568, the event pill (4d0fd0c) is off dev, and SESSION END is held.

## The failed checks

| Walk (house) | Check | Expected | Actual |
|---|---|---|---|
| events-walk, events build, phone and desktop (D) | Home's List card on an empty home | "Everyone in the house can add to it." | "All 2 in the cart" |
| events-walk, events build ×2 and calm phone (D) | Clean-up: the creator's places are its home alone | Harness D | Harness D and "List scroll walk" |
| trip-records, events build (D) | All done's figure on All | 21.45 | no figure (four rows shown, as expected) |
| trip-records (D) | Home 7.48 + event 13.97 = All done's figure | 21.45 | both trips right, no figure to compare |
| calm-home, calm build (B) | At the largest text size, the event's month and day on one line | the event's date line | no event section on the page |
| calm-home (B) | Home scrolls far enough to test the Helm | scrollable | 0 px to scroll |

## events-walk and trip-records: leftover test data, caused by Claude Code
- At 23:39:54 on 12-24 list-scroll, in my pre-push run on 51c00d9, created the event "List scroll walk" in Harness D. I stopped that run at 23:40:30 to add the item-names change, before the walk's clean-up. The event stayed, with Apples and Bananas on its list, unpriced. The reset before each walk clears the house's own list but not events it hosts.
- **"All 2 in the cart":** those two items were in the cart, and Home counts a hosted event's items.
- **No All done figure:** it shows only when every item is priced, and these two weren't.
- **Why the calm run failed only one check:** trip-records' Wrap up on All closed that event's trip at 04:06 ET (the database shows it). By the calm run the items were gone, but the event was still there.
- **Not the Edit event change (d66d568):** events-walk passed 54/54 at 00:32 ET on 4d0fd0c, which is d66d568 plus the event pill, in Harness B.

## calm-home: most likely the walk measured too early; not fully proven
- The walk reloads Home, waits a fixed 3.5 seconds, then measures. Both failures came from the same reload, with the date drawn but the event section missing.
- It's the second time in a day: on 61b2617 (live dev, 12-24) four checks at the XL size read an empty page, and the rerun passed.
- What I can't rule out: a load that is now and then very slow, or gets stuck. Home still had nothing to scroll about 2 seconds after the first miss. The fix below would tell the two apart.

## Did they pass before?

| Walk | 0fde44b | 61b2617 | d66d568 before the nightly |
|---|---|---|---|
| events-walk | 54/54, phone and desktop | not run | not run on that exact commit; 54/54 on 4d0fd0c |
| trip-records | 12/12 | not run | not run |
| calm-home | passed in the gate | 79/79 local; live 75/79, then 79/79 | 79/79 on live dev; 79/79 local on 8489156 (same app code) |

Not running events-walk and trip-records on 61b2617 or d66d568 before the push is why this first showed in the nightly.

## One labelled rerun, on the nightly's own d66d568 builds

| Walk | House | Result |
|---|---|---|
| events-walk, events build, phone | B | 54/54 |
| events-walk, events build, desktop | C | 54/54 |
| events-walk, calm build, phone | C | 54/54 |
| trip-records, events build | B | 12/12 |
| calm-home, calm build | B (as last night) | 79/79 |

The first four moved from D to clean houses on purpose. In D the clean-up check would fail again until the event is deleted.

## Smallest fixes, all waiting for Dan
1. **Delete the leftover event** "List scroll walk" (f9f6c6c6) in Harness D, on the dev database. It's the only live event in any test house. Its list is empty now.
2. **Stop it recurring:** the reset before each walk also deletes any event hosted by that test house. Test files only.
3. **calm-home:** replace the fixed 3.5 s wait with a wait for Home's sections, up to 15 s, and log how long it took. A Home that never fills in still fails. Test files only.
4. No app change.

## Getting d66d568 to green
flag-off (30/30) and one add (51/51) are already green on d66d568 from last night. Events and calm are not. After fix 1, either:
- **Today (recommended):** a same-day gate: the full events and calm sets again on local builds (about 35 minutes last night), plus one pass of live dev in one view.
- **Tonight:** wait for the 02:30 nightly.

Fixes 2 and 3 can go to dev after the release, so its commit stays d66d568.

## Not urgent: drop exp/calm-home from the nightly
Yes, I propose it: add it to `nightlySkipExp` in `walkmap.json`, as was done for exp/one-add, and leave the branch alone. Calm Home is on prod and the nightly already tests it on dev. The preview took 25 minutes last night. Its 4 failures:
- header-top, phone and desktop: the header anchors in their final form are on dev, not on that old branch. The same walks pass on dev.
- landscape-tip phone and polish desktop: both ran in Harness D, so the leftover event is the likely cause. I didn't rerun them.
