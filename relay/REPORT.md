Reported: 2026-12-14 08:21 ET · dev 5422fbe · main 6ba6f55 · re: Home polish — the countdown card's date line while the event runs (Dan's phone check of cae9fa8) · prompt dc1e776

# Home polish: the countdown card's date line while the event runs — ON DEV (5422fbe)

One commit on top of cae9fa8. Only the card's date line changed. Main is untouched (6ba6f55).

## The date line

| When | The card shows |
|---|---|
| Before the event (5 days out, tomorrow) | Its first day, as before ("Thursday, December 24") |
| A multi-day event, from its first day until the day before its last (Day 1 and Day 2 of 3) | "Through Saturday, December 26" (its last day) |
| The last day of a multi-day event (Day 3 of 3) | "Last day today" |
| A one-day event, on its day | Its date |
| The day after the event ends | No card |

- `eventCardDateLine(ev, today)` in src/lib/events.js, beside `eventCountdown`. EventCountdownCard's `.op-event-date` line calls it.
- The status line ("Ready to start the list?" / "{n} thing(s) to get"), the eyebrow, the button and the card order are unchanged.

## Tests (Incubate mode; not a layout change, so one view)

- Jest, events off: PASS, 98 suites, 1655/1655.
- Jest, events on: PASS, 1655/1655.
- The truth table (src/lib/events.test.js, test.each) covers 5 days out, tomorrow, Day 1/2/3 of 3, a one-day event on its day, the day after a 3-day event, and the day after a one-day event. Each case also checks that `eventCountdown` is null exactly when the date line is null, so the line and the card disappear on the same day.
- src/EventCountdownCard.test.js:
  - Adds the running-event card cases.
  - Its fixtures are now relative to today: a fixed Dec 24 event would have started failing on Dec 24.
- household-events-walk (Events build, local, phone view): 115/115 PASS.
  - E26 now checks the date line in every case.
  - Two cases added: Day 3 of 3 → "Last day today", and a one-day event on its day → its date.
- The walk asserted the old date-line copy, so it was updated (tools/harness/walks/household-events-walk.js, E26 `dateWant`). No other walk reads the line.

## Deploy

- Pushed cae9fa8..5422fbe (only 5422fbe in the range).
- Vercel dev deployment: dpl_5s6r8xE45HQLHtoFjHjMxCJDVrtG.
- READY. dev.ourprovisions.velayo.ai serves main.f7837fa7.js, which contains "Last day today" (1 hit), "Through " (2) and 5422fbe (2).

## Owed

- Dan's phone check of the date line, during a running multi-day event.
- Still open from the Home polish round:
  - Confirm the "the event's list" reading for the card order.
  - Should the per-class brown focus rings go turquoise?

Stopped at dev. Nothing promoted.
