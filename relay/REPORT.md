Reported: 2026-12-14 21:34 ET · dev 02c3a88 · main 6cb3f51 · re: Home On Deck swap label ("{second meal} instead" / "Swap meals")

**Home's On Deck swap button names the meal it brings in. It is on dev (4f60daf + 02c3a88); prod is untouched (main 6cb3f51).**

- **Label:** "{second meal's title} instead", for example "Lemon Chicken instead". A held night reads "Leftovers instead".
  - The title uses display casing, and is cut with an ellipsis on the main button's line. "instead" is never cut.
- **No room:** when not even the first 4 letters fit beside the other buttons, the label is "Swap meals", which may wrap under them.
  - The fit is measured against the button row, and again on every resize.
- **aria-label:** "Swap {first} and {second} on the plan".
- **Prod click text:** .deck-switch stays on the prod allow-list. The meal title (.deck-switch-title) is masked again by a rule placed after the allow-list, so click text reads "instead" or "Swap meals".
  - The tracking agent builds click text from text nodes, never aria-label.
  - Prod session replays still record attributes, so the aria-label carries meal names there. That matches the existing .lib-settype button.

**Checks (Incubate mode, phone view as Dan asked, local builds, house lock held and released):**

| Build | Check | Result |
|---|---|---|
| Events (main.f42fafb7.js) | household-events-walk | 119/119 |
| | events-walk | 52/52 |
| | ask-offline | 31/31 |
| | wagon | all pass |
| One add (main.611748bb.js) | meal-auto-add | 36/36 (5 new) |
| | polish | 17/17 |
| | home-card | 16/16 |
| | meal-sections | 15/15 |
| | new-meal | 14/14 |
| | meal-confirm-timing | 13/13 |
| | week-card | 6/6 |
| Jest on 02c3a88 | default, One add on, Events + One add + Ask on | 1700/1700 each |

- **meal-auto-add's 5 new checks (meal C now has a long name):**
  - Long title beside "Add to list": cut, with an ellipsis, on one line.
  - Row forced to 150 px: "Swap meals", aria-label unchanged.
  - Room again: the named form returns.
  - Long title alone on its row: still cut.
  - After the swap: the short title is shown in full.
- **Jest:** new src/DeckSwitch.test.js (the fit driven by stubbed widths, the CSS, the mask rule's order); oneAdd's On Deck test reads the new label.
- **The first run's one Jest failure:** rum.test pinned prod's click-text rule order, and the new mask rule changed it. The test is updated in 02c3a88; that commit is test-only, so the walks didn't rerun.
- **Desktop not run:** the tier plan asked for both views (a layout change). Dan asked for phone; desktop is offered.

**Deploy:**
- Pushed dev 0d0aaa4 → 02c3a88; the pre-push range showed only 4f60daf and 02c3a88.
- Vercel dpl_9okKLPodtTEZMQV1qi7tdBtNsZvA is READY. dev.ourprovisions.velayo.ai serves main.a1f049a5.js.
- What the served bundle contains:
  - "Swap meals" ×1, "on the plan" ×1, .deck-switch-measure CSS ×1.
  - The mask rule `.deck-switch-title` ×1, 02c3a88 ×2; "Change meal" ×0.

**For Dan:**
- A cut title can leave up to one letter's width of blank before "instead", where the browser places "…". Left as is.
- Phone check owed: the label on your own meals. Also still owed: the 687ec8b first-tap keyboard and the prod Home polish check.
