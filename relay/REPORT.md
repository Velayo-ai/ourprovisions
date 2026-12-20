Reported: 2026-12-19 21:22 ET · dev 5b4f1ba · main 5271d0d · re: rerun meal-auto-add / categories-persist off Harness A, check A, then push or not · prompt eebfbef (follow-up)

**Verdict: it's Harness A, not the change.** The new build is green on other houses. Harness A fails meal-auto-add even on the old build. Per your rule I pushed dev (03b5662..5b4f1ba) and started prompt 105e71c (stopping before its push).

| # | walk | build | house | result |
|---|---|---|---|---|
| 1 | meal-auto-add | new a69536b (main.f63f2b1d.js) | B | PASS 36/36 |
| 2 | meal-auto-add | old b76b3a2 (main.cead63c3.js) | B | PASS 36/36 |
| 3 | meal-auto-add | new | B | PASS 36/36 |
| 4 | meal-auto-add | old | B | PASS 36/36 |
| 5 | meal-auto-add | new | B | no run: the reset before the walk timed out ("Waiting failed: 30000ms"); the walk never started |
| 5r | meal-auto-add | new, labelled rerun of #5 | B | PASS 36/36 |
| 6 | meal-auto-add | old | B | PASS 36/36 |
| 7 | categories-persist | new, events build (main.3a48730b.js) | C | PASS 26/26 |
| 8 | categories-persist | new, events build | C | PASS 26/26 |
| 9 | reset | Harness A | A | PASS: no open trips, list rows, meals, open placements, custom items, hidden items or saved categories; 38 staples kept |
| 10 | meal-auto-add | old b76b3a2 | A | **FAIL 32/36**: the third meal's card hadn't arrived when Done was checked (2 of 3 glowing, no toast); its two follow-on checks failed with it; tidy found "open 1" placement |

- **The walks:**
  - Each walk ran alone, one at a time, from a fresh reset, holding the house lock, against local builds on :3000.
  - The runs avoided A by naming the worker directly. tier.js always puts worker 1 (Harness A) first.
  - categories-persist needs a two-member house and only A has one. Off A it skips the second session's checks in rows 2 and 8, so 26 checks run. Row 6, the earlier failure (empty category delete + Undo), is single-session and passed both times.
- **Harness A's state, read from dev after its reset:**
  - Live state is clean: 0 live meals, 0 open or ready placements, 0 saved categories, 0 custom items, 0 live list rows. That matches B and C.
  - History is several times larger:

    | | A | B | C |
    |---|---|---|---|
    | deleted meals | 1,246 | 437 | 305 |
    | placements, all closed | 1,098 | 268 | 141 |
    | trips | 788 | 456 | 479 |
    | list events | 10,672 | 14,229 | 8,981 |
    | invites | 152 | 0 | 0 |
    | meal-ready events | 45 | 20 | 0 |

  - **Suspect, not proven:** A's larger meal and placement history slows This Week's load enough that the third card lands after the walk's wait. No live stale row was found.
  - Run 10's tidy leaves A with one open placement; the next reset clears it.
- **Mapped App.js:173 (5b4f1ba):** walkmap.json gets a line rule for App.js's household and built-in category lines (typedCategory, CATEGORY_LABEL, the built-in check and its copy). Those hunks now map to categories-persist, aisle-sheet and new-meal.
  - The plan for 03b5662..a69536b no longer falls back to the smoke set. one-add goes from 30 to 27 walks (toasts, wagon and results-titles drop) and events from 7 to 4 (events-walk, household-events-walk and event-delete drop).
  - No walk was added: categories-persist and aisle-sheet were already in the one-add plan through other rules.
  - Jest 104/104 suites, 1787/1787.
- **Pushed:** dev 03b5662..5b4f1ba (2e393a5, c7d64a7, a69536b, 5b4f1ba) on your yes. Vercel dpl_4brycjErd3K8jnaGJEfLnQzS9RTs was building at report time. Main and prod are untouched.
- **⚠ Bakery's icon is not built.** Prompt 1dbe75c is a revised version of eebfbef that added a third fix: Bakery's Aisles chip shows 📦 instead of 🍞. I had already taken eebfbef, so that fix isn't on dev. 105e71c's context assumes it's done. Its gate, an empty origin/dev..dev, is met. I'm running 105e71c and leaving the Bakery fix for your word.
- **Follow-ups:**
  - Trim Harness A's history, or reseed the house, so it stops failing timing walks.
  - Let tier.js schedule a walk away from a named house.
