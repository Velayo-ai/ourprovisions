Reported: 2026-12-26 09:44 ET · dev 58c694c · main f864c15 · re: E22 amended, Automatically shows an event only while its own list has items

Prod checks 1 and 2 for `f864c15` passed on Dan's phone.

**On dev: `58c694c`, bundle `main.c153e983.js`.** It goes to prod with the money round.

- `inCombinedWindow`: Automatically shows an event only while its own list has a live item, to buy or in the cart. The 2-week rule is gone. Always, Never and the rule after the last day are unchanged. The choice's line reads "When it has items". E22 in SPEC_events and the tests are updated.
- **Home's card and count:** work for an event that isn't on the List. Home reads that event's count itself, as it did for "Never".
- **The pill at once:** it did wait for the 30-second read, so this was added (`src/lib/eventItems.js`). When this phone sees an item on the open event's list, it marks the event as having items, and a places read that began before the add, or within 10 seconds of it, can't undo that. No extra request. In the walk, with the places read held back, the pill was there within a second.
- **Wrap up on All** still closes the event's trip and the home's.
- Other phones see the pill at their next places read, up to 30 seconds. An emptied event also leaves at that read.

Only which lists are shown and read changed. No migration, no change to saving.

## Tests

- Jest: 2,362 passed in all four modes and with calm on.
- Mapped and smoke walks green on local builds, including `household-events-walk` 119/119 in both views, `others` 20/20 and `event-pill-grace` 22/22 (six new-rule steps and more). `event-pill-grace` is also 22/22 on live dev.
- **Not green: `calm-home`, 79 of 80 on the local build.** One page load took over 15 seconds, with no event in the house at that point. On live dev it stopped at 24 of 25 on a TLS error. The connection on the test machine dropped several times this morning (about 08:43, 08:54 to 09:00, 09:09, 09:35), and several walks needed their one rerun.
- tier.js put `calm-home` in quarantine by the two-machine-failures rule. It still runs nightly but no longer counts in a verdict, so it wouldn't hold up the money round's gate. Dan may want it released sooner.

## For Dan: found from their screenshot at 08:48

With an event's pill picked, "Add items" adds to the **home's** list, so nothing appears on screen. An "Always" event with an empty list still shows this, and so can an event just wrapped up, for up to 30 seconds. Not changed: it decides where items are saved. Should it add to the event's list?

ARCHITECTURE.md still describes the 14-day rule in its events section; that's for SESSION END.
