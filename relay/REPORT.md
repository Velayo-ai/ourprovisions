Reported: 2026-12-26 13:26 ET · dev 95e8a22 · main f864c15 · re: the Butter flip (an event row shown unchecked after a check-off)

**Not pushed. Two commits wait for Dan's yes: 2796b85 (the flip) and 8e7577c (a lost uncheck, found on the way).** No migration.

## Cause: the lead is proven
1. **Butter was on the event's list.** The home's rows don't have the flip: a settled check marks the row (touchCheck), and a read that began before the mark can't overwrite it; queued home checks go through the same function. A home row was tapped beside the event row in every round and never flipped.
2. **Made to fail on purpose** by keeping a list read's contributors request waiting, so it held the old status, until the check had landed. Normal signal: checked, unchecked for about 1.3 s, checked. After no signal: unchecked, still so when the watch ended.
3. eventCheckPendingRef was dropped at the answer in both toggleEventChecked and sendQueuedEventChecks, with no "after" marker.

## Fix 1 (2796b85)
What a check landed as is kept until a list read that began after the answer (lib/landedChecks), then the server's word stands from that read's first showing.
- Someone else's uncheck shows with the first read that began after the landing: proven.
- A refused check goes back at once, with an old read still out: proven. Refused after waiting for signal: under 0.2 s.
- Also fixed: on then quickly off, both still being sent, brought the check mark back for about 4 s, because the first answer dropped the second tap's hold.

## Fix 2 (8e7577c), separate: a lost uncheck, home and event rows
Checked with signal, signal lost, unchecked before the next list read. The tap was compared with the last read ("to buy"), so it was dropped as nothing changed: the item stayed checked on the server and came back checked on screen. Now it is compared with what just landed.

## Prod has all of it
The same walk on main f864c15's code (local build, dev database) fails the same 5 checks.

## Tests (local builds)
- New walk event-check-hold: 15/15 with both fixes; 4 of its checks failed on dev's code before them (the quick on-then-off round was added after fix 1, and fails on prod's code).
- Jest 2,380 in all modes; pre-push 15 of 15 walks; all six one-wrap-up walks, trip-total faults and people, events-walk, trip-records, ask-offline, checkoff-jump, sync-order, shop-burst, cold-shop, swipe-undo; household-events-walk 119/119 in both views.
- One rerun: on the one-add build, checkoff-jump (phone) and swipe-undo timed out at page load in the same minute, before any app check. Both passed on the rerun.
- household-events-walk is still in quarantine. The flip needs a list read to be slow at the right moment, so its passes alone don't prove the fix; event-check-hold does.
- tier.js read this change as plain UI and said PUSH. It is check-off syncing, so it is Dan's call either way.
