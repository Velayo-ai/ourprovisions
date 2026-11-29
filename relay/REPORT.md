Reported: 2026-11-28 21:33 ET · dev 1c9e548 · main e93b265 · re: plan, then add (Dan's decision after his walk) + "skipped on-hand items are never silent" · prompt: none (asked directly in Claude Code)

# Done on exp/one-add. Plan, then add, with skipped on-hand items never silent, is built and green.

- **Commits:**
  - `74d3094` — the change.
  - `11bf834` — harness only: a set-up wait in meal-auto-add.
- **Checks:**
  - Jest 1432/1432 with the flag off and 1432/1432 with it on.
  - The full harness set passes on the preview.
- **Branches:** dev and main are unchanged. Flag off is unchanged.

## What changed (flag on)
- **Planning (any door) only puts the meal on This Week.**
  - The doors: the Meals feeder's +, the recipe view, and a meal saved from the feeder.
  - The auto-add code is kept, not deleted, behind one constant: `AUTO_ADD_INGREDIENTS = false` in src/lib/oneAdd.js.
  - The Meals feeder's toast on close: "N meals added to this week", with no item count.
- **Each card not on the list shows "Add to list"** (This Week and Home's ON DECK).
  - Tapping it adds straight away, with no question first, skipping on-hand items.
  - The toast reads "Added N", or "Added N · skipped M we have" with a Review action.
- **The bulk card at the top of This Week:**
  - It shows with 2+ meals waiting: "Add ingredients to our list" · "{N} meals ready to shop for" · a chevron.
  - One tap adds them all (on-hand skipped), the toast reads as above, and the card is gone.
  - With 0–1 waiting there is no card.
  - Meals with no ingredients are not counted.
  - The subtitle's own "add to the list →" link steps aside while the card exists.
- **Skipped on-hand items are never silent:**
  - **Review** (on the toast) opens the existing "Already on hand" sheet in review mode:
    - it lists the skipped items, each with "Buy it" (default "I have it");
    - its confirm reads "Add to list" when something is set to Buy it, else "Done".
  - **Bulk:** ONE combined review. The lead reads "2 meals have ingredients…", items are merged, and the larger quantity wins.
  - **The card's quiet line,** under its mark: "M we already have · Review ×". It shows until reviewed or dismissed.
    - **Reviewed** means the review sheet was closed in any way.
    - **Dismissed** means the ×.
    - It is kept per placement (planned_at) on this phone, so a re-plan shows it again.
    - It shows on This Week and Home's ON DECK.
- **Kept:**
  - Un-planning removes only that meal's own unchecked items.
  - "Everything's in" + Cooked it (all on hand → nothing added, ready stamp).
  - A meal with no ingredients reads "No ingredients yet" + "Add ingredients":
    - the button opens the recipe editor;
    - it never shows "Add to list";
    - it isn't counted as waiting.
    - This was new on cards: before, the line read "Nothing to shop for" with Cooked it.
- **Copy:** Home's meal card and the empty List's "Plan a meal" row read "Build or choose a meal, then add what it needs to the list."
- **Card height:** an "On the list" card had an actions row holding only ⋯ under the mark. The ⋯ now rides the mark's row, so there is no empty band; the card's bottom is the padding (8px).
- **The drag hint shows until the household's first reorder, then never.** There is no household column for this and no migration, so two signs count, either one:
  - this phone saw a reorder in this household (drag, or Home's Switch), remembered per household;
  - the board's order disagrees with the order the meals were planned in. Every plan gets sort max+1 with planned_at now, so only a reorder can cause that, and it catches a reorder made on another phone.

## The old manual "Add to list" (before this experiment; flag off still does this)
- **Single meal** (This Week, Home's deck, the recipe view): with any ingredient marked on hand, the tap opened the "Already on hand" sheet BEFORE adding.
  - Each on-hand item had "Buy it (qty)" / "I have it", defaulting to I have it, with the note "Buy it is just for this time".
  - The confirm read "Add to list", or "I have everything" when every ingredient was on hand and nothing was set to Buy it. That case stamps "Everything's in", with the toast "Everything's on hand — no trip needed."
  - A meal with no on-hand items added directly.
- **Bulk "add to the list →"** (the This Week subtitle) did NOT prompt. It skipped on-hand items silently; its toast counted only meals that were entirely on hand ("… M already on hand — ready to cook").
- **The auto-add round (flag on, until this commit)** also skipped silently when planning. ⋯ → Review ingredients was the only way back.

## Why Pizza didn't get ingredients
- **Which meal:** Madbury_Dev's Pizza, planned 19:23:12 ET.
- **The meals planned just after it got theirs:** Apple Pie, Dark and Stormy and Test Lemonade were planned 10 s later, and their rows landed about 0.1 s after each plan.
- **Cause:** all four of Pizza's live ingredients (Pizza Dough, Pizza Sauce, Mozzarella Cheese, Pepperoni Slices) have been marked "I have this" since an edit on 2026-10-20. add_meal_to_list skips on-hand items by design, so nothing was added, and nothing said so. That is exactly what this round fixes.
- **A second, smaller thing:**
  - With nothing to buy, the RPC should also have stamped the placement "Everything's in" and written a meal_ready_events row. Neither exists for this plan; the newest is from 10-20.
  - So the add call itself most likely never ran for Pizza. The likely path is the auto-add's offline branch (plan only), taken while the app was still coming back online: it was Dan's first tap after about 20 idle minutes.
  - I couldn't confirm this from the API logs because the Supabase MCP wouldn't connect this session. Whichever path it took, Pizza would have added nothing.
- **Under this build:** Pizza's "Add to list" says "Added 0 · skipped 4 we have · Review", the card shows "Everything's in" + Cooked it, and the quiet line reads "4 we already have · Review".
- **What I read:** read-only SQL on dev. No writes.

## Harness
- **`local/meal-auto-add.js`, rewritten (31/31 local and preview):**
  - **Plan:**
    - the list is unchanged;
    - "1 meal added" and the feeder card "This week";
    - the close toast "1 meal added to this week".
  - **Single:**
    - no bulk card;
    - "Add to list" → Apples on the list and "Added 1";
    - the mark, ⋯ on its row, no actions row, the card's bottom band 8px.
  - **Un-plan:** only its own items leave.
  - **Bulk:**
    - B + C + N planned with the list unchanged;
    - the card reads "2 meals ready to shop for" (N not counted);
    - N shows "No ingredients yet" + "Add ingredients", and the button opens the editor on N;
    - one tap → Apples 1, Bananas 2, Carrots 2 and "Added 4"; the card is gone;
    - un-plan C → only C's own leave.
  - **Drag hint:**
    - shown before any reorder;
    - gone after Home's Switch, after a reload, and with this phone's memory cleared.
  - **Skipped:**
    - "Added 1 · skipped 1 we have" + Review; the quiet line;
    - Review → the sheet (Lemons) → Buy it → on the list, and the line is gone;
    - bulk "Added 2 · skipped 2 we have";
    - × hides that card's line alone;
    - the toast's Review → ONE sheet (Butter + Sugar, "2 meals have") → Done → both lines gone, still gone after a reload.
  - **All in:** nothing added, "Everything's in" + Cooked it.
  - **Tidy and read-back:** everything tidied through the app and read back.
- **`week-card` updated (6/6):** plan → "Add to list" on This Week and ON DECK; tap → the mark on both.
- **`home-card` (16/16):** the new subtitle.
- **Jest:** the new helpers; bulk card wiring; the no-ingredients board and deck; ⋯ in the mark row; the quiet line; the review sheet ("have", Done); the seen and reordered stores; the plan-only branch and the auto-add code still present.
- **Screenshots:** `qa/one-add/week-bulk.png` and `week-notes.png` (local, untracked).

## Tests
- **Jest:** 1432/1432 with the flag off, and 1432/1432 with it on.
- **Push:** exp/one-add only, 255c4b2 → 74d3094 → 11bf834.
  - **git ls-remote before:** dev 1c9e548, main e93b265.
  - **After:** the same, both unchanged.
- **Preview `dpl_CD8ggpZUKDXmscWdJvx2ii6wwGjG`** (74d3094): READY, bundle `main.19b3dabe.js`, tag "dev · 74d3094".
  - **The 11bf834 push:** `dpl_C9Y9NwHdxPiwJKpqGyhUtbVUTFxK`, READY, `main.be011919.js`. Its source is the same; only the build tag differs.

**Full harness set on the 74d3094 preview:**

| Check | Result |
|---|---|
| view-filter | 10/10 |
| home-card | 16/16 |
| landscape-tip | 13/13 |
| rail-swipe | 10/10 |
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 31/31 |
| feeder-rail | 17/17 |
| done-count | 7/7 |
| week-card | 6/6 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| picker-frame | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |

- **meal-auto-add's first preview run was 28/31.** The set-up step "a person adds Carrots" didn't land on the remote, and two checks failed downstream of it. 11bf834 makes the step wait for the row (one retry); the re-run on the preview passed 31/31.
- **Test house read back afterwards:** 0 live list rows, 0 live meals, 0 open placements, 0 custom catalog items, 0 open shopping sessions.

## For Dan
- **All on hand:** the toast literally reads "Added 0 · skipped 4 we have". Say if you'd rather have other words there.
- **Reviewed, dismissed and the drag-hint memory are per phone.** The hint also retires on any phone once the board's order shows a reorder.
- **The recipe view** keeps its own state for a no-ingredient meal; it wasn't in scope.
- **Still owed:** the iPhone check of the rail swipe (9d1d2a9).
