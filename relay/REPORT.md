Reported: 2026-11-28 15:50 ET · dev 1c9e548 · main e93b265 · re: Part A search ranking + search layout + placeholders + test-house cleanup on exp/one-add; Part B frame fix to dev · prompt: none (pasted directly in Claude Code)

# Both parts are done and green. exp/one-add is at dfa0d8e: the preview rebuilt and the full harness set passes on it. dev is at 1c9e548 (7921254 alone): the deployment is READY and picker-frame passes 12/12 on dev.ourprovisions.velayo.ai. main is untouched (e93b265).

**Headline:** the 320-wide placeholder fit took a layout change (see Placeholders). Neither placeholder fit at 320 before it.

## Part A: exp/one-add (flag on; flag off unchanged)
- **`15d6be4` search ranking, kept as built.** A name matches when the typed text starts one of its words. Ranked: exact, then the name starts with it, then a later word does; A–Z within each. Meal types still match (word start, after the names).
- **`b9181bb` search layout, both feeders.**
  - **List:** the matches come first; the "+ Add '{query}'" row comes after them, or alone when there are none. The row is one line: teal +, the name, and at the right end a small collapsed aisle pill ("Produce ▾", label only).
  - **The pill** opens the aisles in a small sheet over the feeder, with the current aisle ticked. There is no inline grid anymore.
  - **Under 3 characters:** no pill. The add takes the guess (always Other at that length; a pick made earlier is ignored).
  - **Return:** adds an exact match, otherwise creates. (Unchanged.)
  - **Meals:** the matches come first, then the one-line "Create '{query}' as a new meal" row. There is no create row when the typed text is a meal's exact name.
  - **Both feeders:** the rail, with its filter chips, is hidden while the query is non-empty, and returns when the field is cleared.
  - **One choice I made:** while typing, the Meals search covers the whole library, ignoring a type chip or filter you can no longer see. The List search already worked this way.
- **`0a46ceb` placeholders:** List "Type anything to add", Meals "Type a meal to add".
  - **At 320 they didn't fit.** The field had about 115px for text: the two 46px tools and 12px gaps take the rest. "Type anything to add" needs about 154px at 17px.
  - **Below 360 wide, the feeders' field changes:** 8px gaps, tighter side padding, and the placeholder at 14px (127px). The typed text stays at 17px, so iOS doesn't zoom on focus.
  - **Chrome's clear button:** Chrome also kept room for the field's built-in clear "x" while the field was empty. It's now hidden until there's text.
  - **Screenshots of both at 320:** `qa/one-add/ph-list-320.png` and `ph-meals-320.png` (local, untracked).
- **`30d1be0` harness:**
  - `return-add`: updated for the new row position. It also checks the rail hiding, the collapsed pill and its sheet, no pill under 3, and the placeholder fit.
  - `search-rank`: adds the Meals layout checks and the placeholder fit.
  - `lib.placeholderFit`: measures the text's real width against the field's content box.
- **`dfa0d8e` cleanup tool:** `local/cleanup-flagoff.js`.
- **Test-house cleanup:** six leftover "Flagoff Zucchini …" items (80196, 27774, 23917, 79212, 13131, 60039) were deleted with the app's own delete (`delete_custom_catalog_item`, the call Browse's Delete makes), as the test account. Read back: 0 rows. `flagoff-extra.js` leaves one more on every run; the new script clears them.

**Tests**
- **Jest:** 1418/1418 with the flag off, and 1418/1418 with it on (ASK + ONE_ADD).
- **Push:** exp/one-add only, 24a6f7f → dfa0d8e (the five commits above, the range checked first).
  - **git ls-remote before:** dev 36d197b, main e93b265.
  - **After:** dev 36d197b, main e93b265, both unchanged.
- **Preview:** `dpl_7wxxhw5yF8xM2MdEakftsHafKoVA`, READY, built from dfa0d8e.
  - Bundle `main.77987f40.js` (was `main.dd06d72a.js`).
  - The app on the alias shows the build tag "dev · dfa0d8e".

**Full harness set on the preview:**

| Check | Result |
|---|---|
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 24/24 |
| feeder-rail | 17/17 |
| home-card | 10/10 |
| done-count | 7/7 |
| week-card | 4/4 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| landscape-tip | 11/11 |
| rail-rule | 12/12 |
| picker-frame | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |

- **Test house read back afterwards:** 0 live list rows, 0 live meals, 0 open placements, 0 custom catalog items, 0 open shopping sessions.

## Part B: frame fix to dev
- **The cherry-pick:** 7921254 onto dev on its own, as `1c9e548`. Its diff matches 7921254's (only the line offsets differ): `ItemSearchView.js` CSS plus `local/picker-frame.js`. Nothing else from exp/one-add.
- **Checks before the push:**
  - Jest on dev: 1360/1360 with Ask off, and 1360/1360 with Ask on.
  - `CI=true` build: compiled successfully.
- **Push:** dev only, 36d197b → 1c9e548 (the range was exactly that one commit).
  - **main before and after:** e93b265, unchanged.
- **Deployment:** `dpl_DZRPcjj6DDWZC8hR6widUNscb7yi`, READY, built from 1c9e548.
  - dev.ourprovisions.velayo.ai serves its bundle, `main.3ec0d614.js`.
  - The build tag reads "dev · 1c9e548".
- **picker-frame on dev.ourprovisions.velayo.ai: 12/12.**
  - **Desktop 1280×800:** the layer takes the frame's box (425,24 430×752, radius 22), still a body child.
  - **Phone portrait 390×844:** full screen, no radius, as before.
  - **Sideways 844×390:** the frame is live behind it, but the layer is full screen with no radius, as before.

## Not done, by instruction
- **main is untouched.** Prod gets the frame fix at the next promotion.
- **No SESSION END.**
