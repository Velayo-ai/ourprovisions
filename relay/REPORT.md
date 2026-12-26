Reported: 2026-12-26 00:26 ET · dev 0cbef55 · main a15a8b7 · re: look-and-feel batch, SPEC_trip_total P19 (spec 09c45a3)

**P19 is pushed to dev (0cbef55), without asking, under the look-and-feel rules.** Build green; 65 tests green (trip total and calm Home). No walks. Low priority, one at a time; the overnight release tests were not touched. The filed spec copy is replaced with 09c45a3's.

- Home's opened amount is its question's size at every text size (18 px at normal, 24 at the largest), never under 16.
- The line sits close under the number: 1 px at rest, 1.5 px turquoise while typing, as wide as "$" and five digits. It starts at the question's left edge. It still grows to the right for a long amount like 1234.56, as before.
- The tap area measures 44 px (checked in a still page in Chrome).
- All done and the Wrap up sheet are unchanged.

Item 2 was already done: d23006d, with the list of fields under 16 px in relay commit 4ce20d2 (none changed). Most are 15.2 px (.modal-input: New item, Edit item, New place, asks, the meal sheet, the delete-category list; also Edit place / Edit event); 15 px: Galley, meal library search, Browse search, Store, the no-shop note, Welcome's Place; 14 px: the invite code and the give-a-meal note. The page's maximum-scale=1 normally stops iOS zooming, so they may not zoom today.
