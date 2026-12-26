Reported: 2026-12-26 11:21 ET · dev 8be3669 · main f864c15 · re: "Added by someone" on event items; Add items from an event's pill

**Pushed to dev without asking** (verdict PUSH). Bundle `main.ccbfd43e.js`. Both go to prod with the money round. No migration, nothing on prod.

## 1. "Added by someone" on event items (f6e46b8)
- **Cause confirmed on Dan's row.** Bananas on Christmas Eve 2026: the row's `added_by` is the person who first added it on Dec 7. Its one contribution is someone else's, from today at 9:48 ET. The names lookup only covers current contributors, so the first adder had no name.
- **Now:** event rows follow the newest contribution, as the home's rows do. "Added by you", "Added by <first name>", or no line when it isn't known.
- **Other places that said "someone" as an adder, all fixed:** the merged row's event line on All, the "Added by" on a newly arrived row, the swipe toast ("added by someone else") and "someone who left". With no name, they leave the name out.
- **Not changed, not adders:** "Someone removed this", "Someone" as the checker in In cart, "Someone gave you this".
- **Reads:** no new read on every poll. The event rows ride in the contributions request the poll already sends. If the home's list is empty there is no such request, so one goes out only when the event's rows change.
- **Known gap:** with an empty home list, an item taken off and added back between two polls keeps the old name until that list next changes. The list read has no timestamp to show it.
- **No line for:** items picked through an Ask, which have no contributor.

## 2. Pills are filters only (49402a9)
- Add always saves to the home's list. Something added with an event's pill picked: the List goes to All as the sheet closes, the new row is scrolled into view and glows. Nothing added: the pill stays. All and Home don't move. The "Add items" link on an event's empty list does the same.
- **Also counts as added:** an add still on its way when Done is tapped, and an item in the cart that is added again. Changing the amount of an item already on the home's list doesn't count.
- **No signal:** adding is refused with a message, as before, so nothing is added and the pill stays.
- **At SESSION END:** add the rule to E24 in SPEC_events.

## Tests
- Jest: 2,375 pass in all modes. The first run had 2 failures, both tests that match the exact old source line; updated, the calls are the same.
- Local builds: 15 of 15 pre-push walks for each change; household-events-walk 119/119 in both views and event-pill-grace 22/22, for each change; others, return-add, sync-order after change 1.
- New walks: event-adder (two phones: A adds, removes, B adds back; A with another item on the event; the merged row; an empty home list) 16/16, event-add-view 15/15. Both pass on live dev too.
- Look and feel is Dan's phone: the move to All, and where the new row lands.

## Open
- calm-home is still in quarantine (two dropped connections); release it now, or after 3 clean nightlies?

## Post-push walks — dev 8be3669 · 2026-12-26 11:26 ET · 6 PASS, 0 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (6), against dev, one view (phone)** · build calm · target remote · 8b9b164..8be3669 · 4 workers
Why: after the push: fixed forward on dev, never blocking
Simulated keyboard (not evidence for look and feel — Dan's phone): sheet-frame:phone, sheet-keyboard, list-scroll:phone
Mapped on other builds (the nightly covers them): --build one-add: feeder-rail, rail-swipe, aisle-sheet, rail-desktop, return-add, search-rank, view-filter
Covers 3 commits (8b9b164..8be3669): 8be3669, f4d591b, 49402a9
Changed files (7): src/App.js, src/lib/addVisit.js, src/lib/addVisit.test.js, src/lib/oneAdd.test.js, src/lib/qtyCallers.test.js, tools/harness/walkmap.json, tools/harness/walks/event-add-view-walk.js
Notes: src/App.js:75 imports only; src/App.js: 5 hunk(s) by line rules; src/lib/addVisit.test.js: tests (Jest); src/lib/oneAdd.test.js: tests (Jest); src/lib/qtyCallers.test.js: tests (Jest); tools/harness/walkmap.json: harness (Jest); tools/harness/walks/event-add-view-walk.js: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | sheet-frame | phone | usual | src/App.js:10810 → sheets / modals / the desktop frame<br>src/App.js:10848 → sheets / modals / the desktop frame |
| 2 | sheet-keyboard | — | usual | src/App.js:10810 → sheets / modals / the desktop frame<br>src/App.js:10848 → sheets / modals / the desktop frame |
| 3 | list-scroll | phone | usual | src/App.js:10810 → sheets / modals / the desktop frame<br>src/App.js:10848 → sheets / modals / the desktop frame |
| 4 | header-top | phone | usual | src/App.js:10810 → sheets / modals / the desktop frame<br>src/App.js:10848 → sheets / modals / the desktop frame |
| 5 | checkoff-jump | phone | usual | src/App.js:10810 → sheets / modals / the desktop frame<br>src/App.js:10848 → sheets / modals / the desktop frame |
| 6 | event-add-view | — | usual | src/lib/addVisit.js — adding from an event's pill goes to All (E24, lib/addVisit) |

- dev serves 8be3669 (static/js/main.ccbfd43e.js)

**Ran 6 walks in 5.2 min on 4 workers (their summed walk time 12.9 min) — 6 PASS, 0 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| sheet-frame · phone | w1 · Harness A | usual | PASS | [simulated keyboard] 55/55 ALL PASS |  | ok | 2.9 min |
| sheet-keyboard | w3 · Harness C | usual | PASS | [simulated keyboard] 89/89 ALL PASS |  | ok | 1.1 min |
| list-scroll · phone | w3 · Harness C | usual | PASS | [simulated keyboard] 18/18 ALL PASS |  |  | 2.2 min |
| header-top · phone | w4 · Harness D | usual | PASS | 27/27 ALL PASS |  |  | 1.7 min |
| checkoff-jump · phone | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  |  | 4.1 min |
| event-add-view | w4 · Harness D | usual | PASS | 15/15 ALL PASS |  | ok | 1 min |

Waits with no baseline for remote calm (not judged for speed; `--baseline`): sheet-frame:phone .meals-feeder.open, sheet-frame:phone .rv-edit, sheet-frame:phone .item-picker.open, sheet-keyboard:phone .item-picker.open, sheet-keyboard:phone .meals-feeder.open, event-add-view:phone .item-picker.open

**Final read-back (a reset per house):**

- w1 · 16:25:24 reset: PASS  Harness A bed555d7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa
- w2 · 16:25:36 reset: PASS  Harness B c5efe7a7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa
- w3 · 16:25:46 reset: PASS  Harness C 8a80f811… at dev.ourprovisions.velayo.ai — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa
- w4 · 16:25:56 reset: PASS  Harness D 83258dab… at dev.ourprovisions.velayo.ai — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa

In quarantine (walkmap.json): household-events-walk since 2026-12-22, calm-home since 2026-12-26
