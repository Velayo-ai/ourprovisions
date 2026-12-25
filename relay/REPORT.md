Reported: 2026-12-25 00:42 ET · dev d66d568 · main b1f1844 · re: the List's event pill after the last day, with Dan's two changes · prompt dbd0a4e

# The event pill change is built and checked, and held on this computer

Not on dev. It's one commit, `4d0fd0c`, on the local branch `exp/event-pill-grace` (from d66d568, not pushed). Dev and the nightly clone are still on `d66d568`; prod wasn't touched. Dan: it goes in the release after tomorrow's.

## Step 0: `has_items` is right, no migration needed
Read through `get_my_households` on the dev database, for an event in its grace days:

| the event's own list | has_items |
|---|---|
| empty | false |
| an item to buy | true |
| the item in the cart, not wrapped up | true |
| the item removed | false |
| the item wrapped up | false |

## What changed
- `inCombinedWindow` (`src/lib/events.js`): once today is past the last day, Automatically and Always show the event only while its list has items to buy or in the cart. Up to and including the last day, after the grace, and Never are as before. The event itself, its invites and `isEventEnded` don't change.
- A picked pill that goes away: the List already went back to the home's items, so no code change. It's now tested.
- E22 in `SPEC_events.md` is updated.

## Tests
- **Existing test changed:** "E5: the combined window opens 14 days before the start and closes when the event has ended". It expected an empty event to show on a grace day; now it's hidden when empty and shown with items.
- New Jest tests: the Dec 24 event for Automatically, Always and Never, Dec 24 to 27.
- **Dan's added test**, in the new walk `event-pill-grace` (13/13): in the grace days the event's last item is checked off, 33 seconds pass with a real presence read, the pill is still there, and Wrap up on All closes the event's trip (one close, one record with the item). The pill goes at the next read.
- Jest 2127/2127 in every mode. Pre-push: 14/14 walks, no reruns, verdict PUSH (not acted on).
- Also run, because this rule decides which trips Wrap up on All closes: three of the four one-wrap-up sets, adds 15/15, places 11/11, taps 14/14. The retries set wasn't run.
- All on a local build with calm Home on. Not run on the live dev site, since it isn't pushed.
- Everything finished by 00:41 and the house lock is free for the 02:30 nightly.

## Next
1. After the nightly, when Dan says: push it to dev, then the walks after the push.
2. Until tomorrow's release is out, keep it off dev, or release from the d66d568 sha.
3. Dan's phone walk once it's on dev: with nothing left on Christmas Eve's list, the List shows no Christmas Eve pill.
