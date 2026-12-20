Reported: 2026-12-20 09:38 ET · dev b9fdd47 (local b340ada, 3 unpushed) · main 5271d0d · re: Two fixes — the empty Staples line and View & filter with the keyboard up

## First: ff32fda is on dev

- Pushed dev 5da5836..b9fdd47 (the five ff32fda commits) on Dan's yes. Vercel dpl_8z3porsL… READY; dev.ourprovisions.velayo.ai serves main.2d6379fc.js, which carries b9fdd47 and the new reads.
- The full set's preview pass on the deployed dev site (the events build: Ask, one add and Events on): **18/18 PASS**, both views, first try. All four houses reset clean after.

## 1. Empty Staples: one line for both views (84e9d9a)

- "No staples yet. In Add to our list, swipe left on anything you always buy and tap Staple." is one constant (STAPLES_EMPTY_LINE in lib/landscapeStaples.js). The upright Add view's note and the sideways screen's third line both use it.
- The upright view keeps "Show everything". The sideways screen keeps "Your everyday essentials" and its "one turn of your phone away" line.
- Other copy saying "Browse": the sideways line was the only one naming the Add view. The empty List's "Browse the aisles" / "Browse our staples" rows exist only with one add off, where Browse is still the door's real name, so they stay.

## 2. Sheets with the keyboard up (51c77a8, walkmap b340ada)

- **View & filter:** the sheet now caps itself to the visible area above the keyboard, so the New category field and the rename field stay on screen with their buttons (Create / Cancel, Save / Cancel). It has its own cap rather than the New item one: KB_SHEET_MAX would have made it 88% tall with no keyboard and ignored its top inset. With no keyboard its height is exactly as before. Both fields are autocomplete="off".
- **Every other sheet with a text field was checked:**
  - Didn't shrink for the keyboard, now fixed: New event, No-shop, Budget and Edit item take KB_SHEET_MAX and scroll inside themselves. Places, Welcome and Edit place keep their old caps with no keyboard and shrink to the visible area with it.
  - Already fine: New item and New meal (12-16), the SheetPanel sheets (Profile, the photo sheets with the cook note and the gift note) and the new Ask shelf, which handles its own keyboard.
  - autocomplete="off" now on every text field in those sheets, plus New item's price, three of the meal sheet's fields and the cook note.
  - Left alone: the Profile name field (it really is the person's name, so autofill fits) and multi-line text boxes (iPhone doesn't offer contact autofill there).
- **The sheet-keyboard walk** now covers View & filter's New category and a rename. For each: autocomplete off; keyboard up (scrim fitted, sheet inside the visible area, scrim not scrolling, head whole, the field and both buttons visible above the keyboard); keyboard down (height back to what it was); Cancel saves nothing. 48 checks, 20 of them new.
- b340ada maps the sheet field lines in walkmap.json to sheet-keyboard. Without it, six of the changed lines fell back to the smoke set.

## Tests

- **Jest:** 1,855/1,855 in all four modes (no flags, Ask, one add, Events).
- **Mapped walks:** 24 planned, all PASS on local builds of b340ada, first try:
  - events (main.9213ca22.js): list-scroll, header-top ×2 views, checkoff-jump ×2 views. 5/5.
  - one-add (main.f2485542.js): sheet-frame ×2, picker-frame ×2, vf-head, meal-head, item-head, sheet-keyboard 48/48, landscape-tip ×2, feeder-rail, rail-swipe, aisle-sheet, rail-desktop, return-add, search-rank, view-filter. 17/17.
  - flag-off (main.b9ed9ea3.js): app-wide, empty-state (the sideways line), rotation, top-band, verify-walk. 5/5.
- **Plus rail-rule** (the upright empty-Staples line) on one-add: 16/16. The plan left it out although the line changed, so I ran it separately.
- No escalation: no data, auth or sync change.

## For the phone walk

On a phone, the eyes-only checks:
- View & filter → "+ New category" with the keyboard up: the field, Create and Cancel sit above the keyboard. Same for tapping one of your own categories to rename it.
- No "AutoFill Contact" bar on those fields.
- The empty Staples line, upright and sideways.

Not pushed: dev b9fdd47..b340ada (84e9d9a, 51c77a8, b340ada) waits on Dan's yes. Main and prod untouched.
