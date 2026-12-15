Reported: 2026-12-15 09:01 ET · dev 1c10209 · main 67d8019 · re: Two small fixes on dev — one aisle icon everywhere, View & filter's header · prompt badb8ef

**On dev, check it.** dev 37f0d1c → 1c10209 (9a659dd, 54ff3ac, 8387e02, 6c004dd, 1c10209); dpl_GBNPVcQw9cvcAPeFT593AVcUrHe1, main.2bea3f92.js (served on dev.ourprovisions.velayo.ai; markers: Other glyph 🛒, no 🏷, op-pinned-head / sheet-head / sheet-body, flags ask/one-add/events/where-bar on). Nothing to main.

**Icons — categoryGlyph is the one source.** Other 🛒 (OTHER_AISLE_ICON), any aisle not in CATEGORY_GLYPH 📦; aisleTitle builds from categoryGlyph; CUSTOM_AISLE_ICON (🏷️) gone from src. Routed: List headers, Browse headers, rail, picker, View & filter AISLES chips, aisle sheet, Ask create card (NewShelfSheet), meal ingredient lines (already on it); newly routed: New item's "… items unhidden" / "Unhide N hidden …" lines, Edit item's category picker and read-only label (these showed a custom aisle with no icon). 📦 fallback comment rewritten ("the one source of an aisle's icon").

**View & filter ✕.** In headless Chrome it opens whole (✕ and title inside, body at the top); it broke only on a scroll — the sheet itself was the scroller and the header scrolled with it (✕ 28 → −544 px, no longer tappable). Now a pinned head (✕ + title, full padding, 44 px tap area) over a scrolling body that opens at the top. iOS's open state is for Dan's phone.

**Checks before the push.** Jest 1718/1718 in plain, ONE_ADD=on, EVENTS+ONE_ADD+ASK=on. New walk vf-head (phone, One add build): 12/12 on the fix; 7/12 on 37f0d1c (Other showed 📦; ✕/title scrolled out; ✕ not on top; tap on ✕ didn't close).

**Same structure, not fixed yet:** New meal and New item (the sheet scrolls itself with ✕ inside). Next, with a walk each that fails on the old build. Background mapped walks for this push and the check-off comparison follow, with their own report.

**Dan's phone:** aisle sheet + List header + View & filter AISLES (Other 🛒, own aisle 📦); View & filter ✕ whole on open and while scrolling.
