Reported: 2026-12-24 11:12 ET · dev 93a44b2 · main 29d553b · re: Wrap up on prod: slow, then two finished items came back · prompt c383083

# One trip, one record, one close. The items came back because the app clears the ticks before it reloads the list.

Stage 3 is live. Stage 4 is on hold until Dan says yes. Nothing is built for this yet.

## 1. Prod, select only: Test Households_test
Times are UTC on 2026-12-24.

| What | Time | Clock |
|---|---|---|
| Last check-off tapped (status_changed_at) | 15:54:38.344 | TD's phone |
| Wrap up tapped (trip_records.wrapped_at) | 15:54:44.178 | TD's phone |
| Session ended_at | 15:54:44.178 | TD's phone |
| That check-off logged (list_item_events.created_at) | 15:54:47.477 | server |
| Record written (trip_records.created_at) | 15:54:48.252 | server |
| Both items archived (deleted_at) | 15:54:48.742 | server |
| Cycle closed_at | 15:54:49.043 | server |

- One record (226e1aea: 2 items, 2 priced, total 6, no store), one close (cycle ddfa9aca), no new cycle. Nothing was pending, so none is expected. The second tap did nothing on the server.
- Tap to close: about 4.9 s. About 4.1 s of it came before the record was written, and the only request in that stretch ends the shopping session. From record to archive 0.49 s, archive to close 0.30 s.
- The check-off was slow as well: about 9 s from tap to log. So the phone's connection looks slow or stalled at that moment. That is an inference: phone and server clocks can differ, and prod's request log was not reachable (the read-only connector would not connect).
- The new trip record is not the main delay. It adds one round trip, at most 0.49 s here, and is capped at 3 s.
- Another member's session in that house (dd0987b0, from 15:49:58) is still open. Wrap up ends only the tapper's own session.

## 2. In the code
**It took the online path.** wrapUpTrip queues only when the phone is offline or a check-off is already in the queue. A check-off enters the queue only after its send FAILS. One still being sent is not counted. TD's check-off was logged with the server's time; a queued one is logged with its tap time. So it was never queued.

**The step that brings items back** (src/hooks/useProvisions.js, wrapUpTrip): after close_cycle it calls setChecked({}) and setQuantities({}), then awaits loadListItems. The finished rows are still in listRows, now with no tick, so they show as items to buy until the reload answers.
- These lines date from 2026-06-06 (c3e5a581) and are the same in the previous prod, e5a98c8. Stage 3 did not cause this, and rolling back would not fix it.
- replayQueuedWrap does not do this. The queued path takes the finished rows off the screen at the tap and hides them from every read until the server has closed the trip.

**Feedback:** the button changes to "Wrapping up…" and is disabled at once, but keeps its colour, and nothing else on the screen moves. That fits "nothing seemed to happen". The second tap landed on a disabled button.

## 3. Reproduced on dev, 3 of 3
Dev site, 93a44b2, phone view, two items, Wrap up tapped as soon as All done showed, second tap 2.6 s later. Seconds after the first tap:

| Connection | Items back, unticked | Gone again, "Trip wrapped" | Visible for | Records |
|---|---|---|---|---|
| Normal | 0.44 s | 0.49 s | 0.05 s | 1 |
| Slow (1.5 s added per request) | 6.18 s | 7.70 s | 1.52 s | 1 |
| Last check-off held 9 s, others +0.6 s | 2.53 s | 3.15 s | 0.62 s | 1, but it counted 1 item of 2 |

- It happens on every online Wrap up in these runs. On a fast connection it is a flicker.
- **A second fault, from the third run:** when Wrap up overtakes a check-off still being sent, the trip record is wrong (1 item, not 2), and the item is archived as not bought. TD's record is right: that check-off landed first.

## 4. Proposed fix: the smallest one, not built
Send every Wrap up through the queued path that offline already uses.
1. wrapUpTrip always calls queueWrapUp. At the tap the finished items leave the screen and "Trip wrapped" shows. The server work follows in the background, and it survives a closed app.
2. The flush waits for any check-off still being sent before it replays the Wrap up. Without this, step 1 would keep the wrong-count fault.
3. The old online path goes, and with it the two lines that clear the ticks.

What changes for people:
- "Trip wrapped" shows before the server confirms. With no signal it waits and retries, as offline does today.
- If the server refuses the Wrap up, the list comes back with "Could not wrap up trip". That is the one case where finished items return, because the trip did not close.

Tests to add: a walk on normal, slow and held connections (no finished item ever reappears, one record, the right count, a second tap changes nothing); the same with items rolled forward and with an event's list; Jest for the wait.
No migration. It touches the sync queue, so the dev push asks Dan first.

Smaller alternative: keep the online path, hide the finished rows at the tap and remove the two clearing lines. That fixes the reappearing, but not the wrong count, and leaves two Wrap up paths to keep in step.

## Stage 3, live since about 10:45 ET
main 29d553b (tree = dev 93a44b2), dpl_4t3rC2SJHYiY4K9iW4Un5DT2oKrU READY, main.77f454aa.js. Ask, One add, Events, Where bar on; calm Home off; record_trip in the bundle; signed-out load clean at 390 and 1280 px. Rollback: dpl_BM8z5tgNthj18BsiDWvTrJHzVHqM.
The first prod trip record is the one above.
The bundle also carries the block of public build settings (35 entries, no secret keys), because calm Home's flag is not set for Production. Setting it in Stage 4 should remove the block; to be checked.
Dan: calm Home looks right at desktop size on dev.

Left behind by the test: three trip records on dev, one each in Harness B, C and D. Prod: selects only.
