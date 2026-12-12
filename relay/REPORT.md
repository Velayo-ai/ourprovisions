Reported: 2026-12-12 13:14 ET · dev 7d252d8 · main 3edb12f · re: Promote Events to prod — the test data's deletion read back, and a correction to step 6 · prompt bffaf4a

## Prod test data deleted: read back

| place | kind | deleted_at (UTC) |
|---|---|---|
| Velayo Event | event | 2026-12-12 18:12:36 |
| Velayo Test | home | 2026-12-12 18:12:51 |

**Live events on prod: 0.**

The event's list rows: 8 rows exist, all soft-deleted now.

| item | qty | added (UTC) | deleted (UTC) |
|---|---|---|---|
| Apples | 1 | 16:28:09 | 18:12:36 (with the event) |
| Avocados | 1 | 16:28:09 | 18:12:36 (with the event) |
| Bananas | 1 | 16:28:10 | 18:12:36 (with the event) |
| Broccoli | 1 | 18:01:32 | **18:02:13 (removed from the list, before the event's deletion)** |
| Lettuce | 1 | 18:02:49 | 18:12:36 (with the event) |
| Onions | 1 | 18:02:49 | 18:12:36 (with the event) |
| Potatoes | 1 | 18:02:49 | 18:12:36 (with the event) |
| Lemons | 6 | 18:02:50 | 18:12:36 (with the event) |

## Correction to step 6 (relay 85cb591)

Step 6 said the event came back with **8** list rows. That was wrong: it came back with **7** live rows, which matches Dan's phone.

- The 3 original rows (Apples, Avocados, Bananas) were unchanged.
- 4 live rows had been added during the rollback window: Lettuce, Onions, Potatoes, Lemons ×6.
- Broccoli was added at 18:01:32 and removed at 18:02:13, before the move forward. It was never a live row at the check.

The error was mine: my count didn't filter out removed rows (list_items.deleted_at). The forward move's conclusion stands: the event, its dates, its host and its live rows all came back intact.
