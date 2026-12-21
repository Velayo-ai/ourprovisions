Reported: 2026-12-21 00:57 ET · dev 9e3913c · main 0597c8a · re: UI round after the 0597c8a promotion: decimal keypad, Create new place card, full-screen backdrops, ITEM scroll-back (dev only) · prompt 23093b7

# ON DEV: four phone findings (dev 9e3913c, main.1a122b21.js)
Pushed on Dan's instruction (green, or the only miss cleared by one labelled rerun). Prod untouched (0597c8a).

## Commits (one per item; then a walkmap commit and a tests-only commit)
1. **493e75c Decimal keypad.**
   - inputMode="decimal" on every price field (the Browse row's inline price, New item, Edit item) and on the budget.
   - The budget was `type="number"`, which iOS answers with its full keyboard on the numbers page. It's now `type="text" inputMode="decimal"`.
   - Parsing unchanged: saveBudget's parseFloat; min / step went with type=number.
   - **Heads-up:** the price fields are cents entry (digits shift in from the right, anything else is dropped). The "." is accepted and ignored: "4.99" → $4.99, but "4.5" → $0.45. Kept as the prompt says. Free decimal entry would be a separate change.
2. **2fc4a72 New place in the compact top card.**
   - The card's shell moves out of CategorySheet into components/FieldCard, shared by New / Rename category and New place.
   - Places' "+ Create new place" opens it: title "New place", aria-label "Place", placeholder "e.g. Lake house" (no "name"), Cancel and Create.
   - On Create it switches to the new place, and Places stays open on it, as before. A failed create shows "Couldn't create the place. Try again." in the card (the error banner is under its backdrop).
   - The Category card's classes and behaviour are unchanged.
3. **c1ab92d Whole-screen backdrops, fixed once in useKeyboardLift.**
   - While a sheet's layer is fitted to the visible area, its own colour moves to a full-screen `position:fixed ::before` (via --op-kb-backdrop); the layer itself goes transparent, so there's no seam.
   - Covers every fitted sheet: New item, New ask, New event, Places, Budget, Profile, Edit place. A tap there still counts as the backdrop.
4. **d77a7e6 ITEM back in view.** When a card opened from New item closes (Create, Cancel, ✕, backdrop), New item's own body scrolls the ITEM field (and its label) back into view, once on the next frame and once after the keyboard drops. It never scrolls the page.
- ec54c37: walkmap maps FieldCard.js and this round's two App.js hunks.
- 9e3913c: aisleIcons.test follows the round's intended source changes (no app code).

## Tests (Incubate: Jest + mapped walks, both views since this is layout; CI=true local builds of ec54c37; app code = 9e3913c)
- **Jest:** 1884/1884 in each of the 4 modes, after 9e3913c. The first run had 3 failures, all source-pinning asserts in aisleIcons.test that the changes made stale; fixed in that commit.
- **Events build (main.ec058c2d.js):** 7/7 — list-scroll, header-top ×2, checkoff-jump ×2, toast-place, categories-persist.
- **One-add build (main.d2a2dc44.js):** 17/19 first run. One labelled rerun of the two misses: 2/2.
  - sheet-frame desktop: "Edit meal: opens" — the Meals feeder didn't open within 15 s.
  - week-card: its cleanup found 1 live meal.
  - Neither is in code this round touched. I can't name the cause beyond timing.
  - Every house reset PASS (three runs).
- **New checks in the walks:**
  - sheet-keyboard: New item / New meal with the stand-in keyboard up — three points below the visible area hit the scrim, its colour is on a fixed ::before, the layer is transparent. 89/89.
  - sheet-frame: every fitted sheet's point below the visible area is its own layer; New ask gets a keyboard check; the New place field is accepted in its own card. Phone 55/55, desktop pass on rerun.
  - categories-persist step 10: ITEM in view after Create and after Cancel.
  - The harness keyboard is a simulation: none of this claims real keyboard or AutoFill behaviour.
- **Not walked:** New event and Budget with the keyboard up (no walk drives them). They get the same shared rule.
- **Dev bundle main.1a122b21.js** (dpl_8JJ9FPtE…, READY) carries 9e3913c, inputMode:"decimal" ×4, "op-place", "New place", the place error line, --op-kb-backdrop and the ::before rule.

## Dan's phone walk card (dev)
1. **Price "." key:** List → New item → type an item → Price. The keypad shows a "." key. Type 4.99 → it reads 4.99. (Also try Edit item's price.)
2. **Budget keypad:** with prices on and items on the list, tap the Estimated Total banner's "+ Set Budget" (or the goal ✎). A number pad with "." comes up, not the full keyboard. 150.50 → Save → the goal reads $151 (whole dollars on the banner).
3. **Create new place card:** Places → "+ Create new place". A short card at the top over the dimmed screen: "New place", the field focused, keyboard up, no AutoFill Contact bar. Cancel closes it. (Create makes a real place on dev.)
4. **No page band:** New item (tap the Item field) and New ask (tap its title field) with the keyboard up. The dim / sand reaches the keyboard's edge, with no strip of the page between. If you can, glance at New event, Places' Edit place and Budget too.
5. **ITEM back in view:** New item → scroll down to "+ New category" → tap it → Cancel. The Item field is in view again. Repeat with Create.
