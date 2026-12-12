# SPEC — Results & Feeders: one add, one standard ("one add")

**Scope:** Cross (OurProvisions first; the app-neutral pattern is `SPEC_harbour_feeder_pattern.md`)
**Status:** Designed 2026-11-27, walked and revised through 2026-11-29 (design chat + Dan, Helen, Elly on the preview). Built on `exp/one-add` behind `REACT_APP_FEATURE_ONE_ADD`. **Promotion to dev in progress** (with migration 090 `deleted_by`). Not on prod.
**Revision note:** this file replaces the 2026-11-27 draft. Every rule below was decided in testing; the "why" lines record the walk that decided it.

## The idea
Plan and List both **start at results** and are **fed through one + Add**. Browse stops being a destination. Hypothesis: a unified pattern beats a crowded screen. Confirmed on the first walk (Helen and Elly, unprompted, found it "very helpful").
This amends `SPEC_one_list.md` principle 2 ("choosing slowly is Browse's job, and only Browse's"): choosing slowly now lives in the feeder.

## Navigation
- **Three tabs: HOME · PLAN · LIST.** Dan preferred three on the first walk; a fourth tab must earn its place (Provisions 2.0 is the candidate). `#/browse` lands on List.
- **Packaging stays open:** each results surface stands alone (List never needs Plan); gate the door, not the data; one entitlement check per surface.

## R1 — Results pattern (This Week, Our list)
- Title in Playfair **regular**, no rule; status line under it ("4 items · 2 aisles", "3 to get · 1 in the cart"; "4 meals · 1 meal to add to the list"); + Add top right; the Helm + appears once + Add scrolls off.
- **Home** shows both results: the LIST card ("Let's build our list." / "Everyone in the house can add to it." / + Add items; with items "N things to get" / Open list) and ON DECK ("What sounds good?" / "Build or choose a meal, then add what it needs to the list." / + Add a meal). Card headings Playfair regular, one step below the greeting. **Only one card is ever highlighted:** the empty LIST card, in teal. Labels LIST and ON DECK stay (LIST matches the tab; ON DECK = the next meal).
- Empty List: Add items ("Search, or pick from our aisles and staples.") and Plan a meal (the plan subtitle).
- Landscape tip ("turn your phone sideways to add our staples") on the empty List and inside Home's empty list card: phones only, 8+ staples, no Ask run; 3 shows per device or gone after first landscape use.

## R2 — Feeder pattern (Add to our list, Add to this week)
- Both on the same full-screen layer (`ItemSearchView`): title bar (Playfair regular, dark Done pill, thin rule), fixed top (search, grid/list · filter, rail), only content scrolls; keyboard on the first tap; inside the frame on desktop.
- **Subtitle reports progress; Done stays plain:** arrival "What do we need?" / "What sounds good?" → teal check-circle "N items added" / "N meals added"; undos count down. No catalog counts. ("Done · N" tested and rejected: a new user can't read the number.)
- **Sections:** items by aisle, meals by type (Dinner, Lunch, Dessert, Drinks, … "No type yet" last), each header with "+ New {aisle} item" / "+ New {type} meal" (falls back to "+ New item"/"+ New meal" when it would wrap). Meal-type and aisle headers carry icons; photo-less meal cards show their type icon, untyped a plain tile.
- "✨ Ask the Galley" is the first card in the Meals feeder.
- **One add control** (outlined + circle), **one "it's on there" mark** (teal subtitle "On the list" / "This week"); the control on the right is the stepper for items, ✓ for meals, never both.

## R3 — The rail
`[ ★ Staples ] [ ✋ Ask… ] | [ categories… ]` on both feeders (Meals: Staples once starred meals exist; Ask on meals later).
- **Staples first** (shortcut), **Ask** second (shortcut), divider, then categories (filters). Chips are text-only except ★ and ✋ (icons on chips were noise; icons stay on section headers).
- **One Ask pill:** 0 asks → none; 1 → "Ask {name}"; 2+ → "Ask…" opening a chooser (+ New ask). Never a split pill. Supersedes the 2026-11-07 two-pill rule. Two uses of "Ask" (people / the Galley) accepted; watch with users.
- **Selection:** ★ Staples toggles and combines with **one** category as an intersection ("Staples + Produce" = produce staples only); categories single-select; empty intersection reads "No {category} staples yet. Star one to keep it up front." + "Show all {category}". Several categories only via View & filter.
- Rails scroll by finger (touch guard lets horizontal pans through) and by mouse (drag, wheel), with no text selection.
- **Staples is one concept for items and meals:** learned from a completion signal (bought / cooked) at roughly monthly rhythm; people win (a star stays, a removal is never undone by the machine). Learned staples remain NEXT.

## R4 — View & filter (one sheet per feeder)
ORGANIZE (by category/type · A–Z; no list/grid choice, the toolbar has it) → FILTER → MANAGE (categories, asks; creating items/meals lives in the feeder) → footer: **Done** when nothing is filtered, **Clear + Show N** when something is. "Other" is built in: not listed, not deletable (no migration; 2 prod households / 7 items use it).

## R5 — Search
- Placeholders "Type anything to add" / "Type a meal to add" (fit at 320px). "Search our provisions…" was rejected: "search" read as find-only (Helen's test).
- Word-start matching, ranked: exact, starts with, later word starts with; mid-word matches never show. Meal types match after names.
- While typing: the rail hides, **matches first**, then one compact row "+ Add '{query}'" with a collapsed aisle pill (guessed from the household's catalog; no guess under 3 characters); return adds an exact match, else creates. Meals: "Create '{query}' as a new meal".

## R6 — Plan, then add (decided after Dan's walk, 2026-11-28)
- **Planning only plans.** Automatic ingredient add was built, tried and rejected ("it didn't feel right"); the code stays behind `AUTO_ADD_INGREDIENTS = false`.
- Each card not on the list: "Add to list". **2+ meals waiting:** a bulk card at the top of This Week, "Add ingredients to our list · N meals ready to shop for". A meal with no ingredients: "No ingredients yet" + "Add ingredients" (never "Add to list"), not counted as waiting.
- **Skipped on-hand items are never silent:** "Added N · M we already have · Review" / "We already have all M · Review"; the card keeps a quiet "M we already have · Review" line until reviewed or dismissed. Items bought through Review belong to the person, not the meal (un-planning leaves them).
- Un-planning removes only the meal's own unchecked share; checked, shared and person-added items stay.
- This Week cards: no "Planned" badge, no "Not on the list yet"; the button when something's left to do, the teal mark when done; "Cooked it" stays visible beside "Everything's in" (it feeds meal staples). The drag hint shows until the household's first reorder.

## R7 — Show the result, not a message (toasts)
A toast appears only when (a) the result isn't visible, (b) it offers an action (Undo, Review, Open), or (c) it's a heads-up that changes understanding.
- Feeder adds: no toast; **arrival glow** on the results screen after Done.
- Copy / Save: in place ("Copied ✓", the sheet closes).
- **Three tones:** Heads-up = sand (actions: Undo, Review, See); Confirmation = light with ✓ (only when the result is off screen); **Problem = dark ⚠ with Dismiss, real failures only**.
- **Check-off:** one sand toast, "✓ {item} checked · Undo", collapsing to "✓ N checked · Undo all"; never stacked; never covers the In cart tray. Tapping a checked circle unchecks a single item.
- Races are silent (quiet re-read); validation is inline.
- **Changes by others, in place:** others' adds since your last look arrive with the glow, "Added by {name}" and a brief "New" tag; others' removals live: a fading ghost. With migration 090: ghost "{name} removed this" and one dismissible line "{name} removed {item}" for removals **by another person** (by `deleted_by`, never by device). The "Since you were here: added N" summary was tried and removed (it repeated what rows show and described history, not the list).

## Data
- **Migration 090 (dev first, in the promotion):** `list_items.deleted_by uuid null references users(id)`, set by every soft-delete path, cleared on revival, returned by the list reads; no backfill.
- No other schema change. Starred meals and Ask on meals would each need one (later).

## Verify (the promotion)
Full harness set on deployed dev, every walk from a reset (`local/reset-state.js`), including wagon, ask-offline and shop-burst in phone **and** desktop views, idle-tap, the looped Undo check, `others.js` (named ghost; own removals on a second device show nothing). A walk with no pass/fail line is a FAIL. Then Dan, Helen and Elly use it daily on dev; prod waits for One List's two-week read.

## Open
- Aisle guess for words not in the household's catalog (a starter word list per aisle).
- "Added by you" on every row: show only other people's names (and "From {meal}").
- "Where are you shopping?" appears whenever a trip is open; decide when it should show.
- Starred meals (needs a column); Ask on meals.
- Per-phone memory for reviewed lines and the drag hint (household-wide later if it bothers anyone).
