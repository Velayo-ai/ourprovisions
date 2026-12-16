Reported: 2026-12-16 18:16 ET · dev eaa1429 · main 5271d0d · re: New item / New meal capped above the keyboard + autocomplete=off (Dan, in chat)

**Pushed dev 5866476 → eaa1429** (3 commits; main untouched at 5271d0d, prod).
- b5b1160: New item and New meal (also Edit meal) cap at the visible area above the keyboard (KB_SHEET_MAX = min(88% of the frame, --op-vv-h − 40px)), as View & filter. The scrim no longer scrolls; the ✕ and title stay at the top and only the body scrolls. Keyboard down: the 88% cap as before. The item name is autocomplete="off".
- ec9b61a: new harness walk sheet-keyboard (phone 390×844, a stand-in 380 px keyboard, 5 own aisles), mapped in @SHEETS and one-add's full set.
- eaa1429: New meal's name field is autocomplete="off" too; Jest and the walk check it.

**Checks**
- Before the fix (deployed dev 5866476): sheet-keyboard 19/27 (New item 542 px in a 464 px visible area, the scrim scrolled 118 px; New meal 743 px, scrolled 319 px; no autocomplete).
- ec9b61a, local builds: Jest 1748/1748 ×4 modes; 21 mapped walks PASS (events: list-scroll, header-top, checkoff-jump; one-add: sheet-frame, picker-frame, vf-head, meal-head, item-head, sheet-keyboard 27/27, meal-auto-add, week-card, new-meal, meal-sections, home-card, polish, meal-confirm-timing).
- eaa1429, one-add build: Jest 1749/1749, one add off and on; meal walks all PASS: meal-auto-add 36/36, week-card 6/6, new-meal 14/14, meal-sections 15/15, home-card 16/16, polish 17/17, meal-confirm-timing 13/13, meal-head 10/10, sheet-keyboard 28/28.
- Dev preview main.a82105d4.js: op-vv-h ×4, the new cap ×1, autoComplete "off" on the meal name and the item name.

**Open:** Dan's phone check (keyboard up on New item with 4+ own aisles, and New meal). If iPhone still offers AutoFill Contact, the next step is the "Item Name" label, which iOS also reads.
