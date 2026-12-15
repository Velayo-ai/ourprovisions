Reported: 2026-12-15 00:31 ET · dev 37f0d1c · main 67d8019 · re: Fix the aisle sheet that won't scroll in Add to our list (prod bug, Dan's iPhone 00:05) · prompt 0a39b6c

**The aisle sheet scrolls by touch on dev 37f0d1c (deployment dpl_8f4TEKJZsTTKpq9xRSenuFN3cHuX, bundle main.851fdaf6.js). Prod is untouched (main 67d8019). Next: Dan checks it on his iPhone on dev.**

**Cause, confirmed:** ItemSearchView's no-leak touchmove guard prevented every drag that didn't start in the view's own list or a sideways rail. The aisle sheet's list is drawn in the view's overlay, so it is neither, and every vertical drag on it was cancelled, with the keyboard up or down. This predates 67d8019. A walk on the 02c3a88 build (the same tree as 67d8019) reproduces it: a finger swipe leaves the list at scrollTop 0, Other can't be reached, and the item is never added (10/16).

**Fix (bdf46e1):**
1. The guard treats a scroller marked `data-scroller="y"` as the list for a drag that starts in it. A drag is allowed while that scroller can still move that way. It is prevented at its ends, for a second finger, and outside every scroller, so the page behind never moves and nothing chains out. `.pick-aisle-sheet-list` carries the mark; its CSS adds `flex: 1 1 auto; min-height: 0; overscroll-behavior: contain`.
2. Sizing: no change needed. The sheet's backdrop is `position: absolute; inset: 0` in the view, and the view's top and height already follow visualViewport. So the sheet ends above the keyboard, and the walk measures it there. Focus stays in the field (keepFocus): after a tap on the pill and a tap on an aisle, the field still has the focus.
3. Other inner scrollers: no other vertical scroller sits inside an ItemSearchView. The feeder rail is sideways and already allowed. The sheets that scroll (View & filter, New meal, Wrap up and others) live outside the view, which is suspended while they're open. The Ask view and the Meals feeder have no overlay.

**Verify:**
- **Jest:** 1710/1710 in all four modes (events off/on, one add off/on).
  - New: src/components/ItemSearchView.test.js, 10 tests: marked mid-way both ways, its end, its top, a second finger, judged by its own scroll not the list's, outside every scroller, unmarked = blocked, the list's own rule unchanged. Source checks confirm the sheet's mark, that it sits in the view's overlay, and that Other is appended.
  - Run against the old guard, 4 of the 10 fail.
- **New walk `aisle-sheet` (phone, One add build):** real CDP touch swipes; the keyboard emulated as sheet-frame does (visualViewport −380 px). Mapped in FEEDER and the one-add full set.
  - Keyboard down (390×560, so the 7 aisles overflow): the pill opens the sheet, a swipe scrolls it, and a tap on the backdrop closes it.
  - Keyboard up: the view follows the visible area; the sheet ends above the keyboard; its list overflows with Other out of sight; swipes reach the end; Other is last and wholly visible; one more swipe moves nothing behind it; tapping Other closes the sheet with the pill reading Other and the field keeping the focus; + Add puts "Gala apples …" in Other, on the list; the page behind never moved from start to end.
  - Tidied and read back. Fix build 16/16; prod-equal build 10/16.
- **Tier plan (incubate, both views; layout hunks in App.js):** all green.

  | build · bundle | Jest | walks |
  |---|---|---|
  | events · main.a7b1c319.js | 1710/1710 ×2 | list-scroll phone 18/18 · header-top phone 18/18, desktop 19/19 · checkoff-jump phone 15/15, desktop 15/15 |
  | one-add · main.ae33676c.js | 1710/1710 ×2 | feeder-rail 17/17 · rail-swipe 10/10 · aisle-sheet 16/16 · rail-desktop 12/12 · return-add 20/20 · search-rank 17/17 · view-filter 18/18 · picker-frame phone 8/8, desktop 4/4 · sheet-frame phone 47/47, desktop 64/64 |

- **The check-off comparison:** queued, not yet run. After tonight's 02:30 nightly, alone on the machine, checkoff-jump (phone, One add build) runs 5× on each of 6cb3f51, 67d8019 (dev 02c3a88's build) and 37f0d1c, alternating. This covers last night's request and this prompt's. Its miss rates come in a separate relay report.

**Pushed:** dev 02c3a88 → 37f0d1c on Dan's yes. The commits are bdf46e1 (fix + Jest), bf3fc06 (walk + walkmap) and 37f0d1c (walk: the short phone, Other's label). The deployment is READY, and dev.ourprovisions.velayo.ai serves main.851fdaf6.js with `[data-scroller="y"]`, stamped 37f0d1c.

**For Dan on his iPhone, on dev:**
1. Open Add to our list, type a new name, and tap the aisle pill.
2. With the keyboard up, the sheet should end above it; scroll to Other and pick it.
3. Do it again with the keyboard down, and from the List tab's + Add items.
4. The page behind should never move.

Nothing goes to main or prod.
