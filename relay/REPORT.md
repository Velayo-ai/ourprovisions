Reported: 2026-12-10 19:30 ET · dev d1b6926 · main 79a8701 · re: E23 details sheet Remove → the standard remove style (Dan, direct)

**E23 Remove: standard style, on dev d1b6926** (the app change is 78c92a5, the walk check d1b6926). Events flag only; nothing has gone to main or prod.

- The item details sheet's Remove button, which appears only when a swipe opens the sheet, now uses the app's standard `.modal-remove` style: red text, a light-red outline and no fill. It stays full width with the 16 px gap above it, and replaces the filled #A3392B. It keeps `op-details-remove` as the walk's selector.
- **Jest:** 1618/1618 with Events off and on.
- **household-events-walk:** 110/110 in both views on a local Events build and again on the dev preview (dpl_AyaBey2X…, main.983c3f64.js). The new class is in the served bundle and absent from 0d40299's source.
  - Both swipe checks still pass: the merged row's sheet and the lone event row's sheet each show Remove.
  - A new check reads the button's styling: the class, a transparent fill, red text (#e05c5c), a light-red outline (#e8d5d5) and the full width.
- Tests run: the ones Dan named. "Incubate mode" isn't defined in CLAUDE.md or walkmap.json, so the close-mode full set was not run.

**Dan's phone check:** swipe a merged row on the host's list. The sheet's Remove should read as the outlined red button used elsewhere in the app, full width.
