Reported: 2026-12-20 16:48 ET · dev d2b5fc7 · main 5271d0d · re: push of the Category sheet + AutoFill round · prompt 11922e9

- On Dan's "yes push dev": the pre-push range was exactly e12382c, c70f7ae and d2b5fc7, and origin/dev had nothing new. Pushed 4bb3cee..d2b5fc7.
- Vercel deployment dpl_BKAksKRjwF8HKCcFGBveLdvSGipf is READY.
- dev.ourprovisions.velayo.ai now serves main.bfc92115.js (it was main.60bfbd07.js).
- Checks on the served bundle:
  - Found: "e.g. Boat Stores", op-cat-sheet, "Rename category", "Renaming categories needs signal for now.", "e.g. Easton", "e.g. Lake house" and the sha d2b5fc7.
  - "Item Name" is gone.
- No preview reruns: in Incubate mode they run only when a mapped walk failed, and the full set passed locally (one-add's one timing failure passed its rerun).
- Main and prod (5271d0d) are untouched.
- Owed: Dan's phone walk of New category and Rename (from View & filter and from New item), and of AutoFill on the item, store and ask fields.
