Reported: 2026-12-25 06:35 ET · dev d66d568 · main b1f1844 · re: Dan's yes to fix 1 and the same-day gate on d66d568

# The same-day gate on d66d568 is green, after one labelled rerun of ask-offline

Nothing has gone to prod. Dev and the nightly clone are still on d66d568. The event pill (4d0fd0c) is off dev and SESSION END is held.

## Fix 1: done
"List scroll walk" (f9f6c6c6) is deleted on the dev database, through the app's own delete call as Harness D, which created it. Before deleting: no live items, no members, no photo; one trip record from the test wrap-up, which stays. A read-back before the gate and another after it show no live event in any test house.

## The gate

| Set | Result |
|---|---|
| calm, local | 15/15 |
| events, local, phone and desktop | 20/21, then ask-offline (phone) passed its labelled rerun |
| live dev, calm, phone | 15/15 |
| live dev, events, phone | 10/11, then ask-offline passed its labelled rerun |
| one add, local | 51/51, from the 02:30 nightly |
| flag-off, local | 30/30, from the 02:30 nightly |

- Jest: 2121/2121 in every mode run.
- The walks that failed in the nightly all pass: events-walk 54/54 (phone and desktop, both builds, live), trip-records 12/12 local and live, calm-home 79/79 local and live.
- Quarantined, not counted: household-events-walk, 119/119 local phone and desktop, and live phone.
- Live dev: three walks restarted after a dropped connection on the test machine (ERR_SSL_PROTOCOL_ERROR) and passed. The live ask-offline rerun had the same drop before the walk began.

## The ask-offline failure was my recorder, not the app
- **The check:** while the phone is off grid, 7 sends should wait on it and none should go out. All 7 waited, but 5 requests were seen. It failed the same way locally and live.
- **The cause:** I had added a small recorder for this gate, to see what calm-home saw if it failed. It kept connecting to the phone-view test browsers and dropping off, which cancelled the simulated loss of signal.
- **The proof,** side by side on the same local build: without the recorder 31/31; with it, the same failure with the same 5 requests. Live without it: 31/31.
- trip-records and help-links also go off grid, so I ran both again on live dev without the recorder: 12/12 and 9/9.
- The recorder is stopped. It was never in the repo.

## calm-home: what the recorder saw
- calm-home passed both times, so last night's miss wasn't caught in the act.
- Across 107 page loads, Home's list section usually appeared within about 3 seconds. The slowest took 4.5 s, and a few database reads took 2 to 3 s. That supports "measured too early", with a fixed 3.5 s wait. It doesn't prove it.
- Fix 3 (wait for the sections, log the time) stays planned for after the release.

## Next
1. The prod release from d66d568 waits for Dan's yes. There is no GATE-ELIGIBLE line for it: this same-day gate stands in for it, for this release only.
2. After the release, on dev: fixes 2 and 3, exp/calm-home out of the nightly, then the event pill.
3. SESSION END after the release, when Dan types it.
