Reported: 2026-12-20 16:36 ET · dev 4bb3cee (local d2b5fc7, 3 unpushed) · main 5271d0d · re: New category and Rename get their own sheet, like New ask · prompt 11922e9

Preconditions:
- I was not partway through 7e108cb's part 3. The one local AutoFill commit from that round, 862a130, was dropped on your "Undo it, redo in part 2". It is kept only on a local branch, keep/862a130, and was never pushed.
- `git log origin/dev..dev` was then empty (dev = 4bb3cee).
- The ?kbdebug readout (4bb3cee) stays as a dev-only tool, out of the prod bundle.
- Prompt 0f3ecc3 (the promotion) was not taken or run.

Three local commits, none pushed:
- **e12382c**: the Category sheet (part 1).
- **c70f7ae**: AutoFill (part 2).
- **d2b5fc7**: a focus fix for the Category sheet, caught by the walks (see "Found and fixed").

Main and prod (5271d0d) are untouched.

## 1. The Category sheet (e12382c + d2b5fc7)

- **Component:** `src/components/CategorySheet.js`. It uses the New ask shell:
  - AskScreen's `.ask-editor` and `ASK_EDITOR_CSS` (now exported from AskScreen).
  - The same keyboard handling: `useKeyboardLift` fits it as it fits New ask (inline top = offsetTop, height = vv.height).
  - It is portalled into `.phone-frame` (body if there is none), so on desktop it stays inside the frame.
- **New category:**
  - Title "New category".
  - One field at the top, with no visible label. Its aria-label is "Category", the placeholder is "e.g. Boat Stores", and it allows 40 characters.
  - autocomplete and autocorrect are off, autocapitalize is "words" and spellcheck is off. The field is focused when the sheet opens.
  - Create sits directly under the field.
- **The line under the field:** the built-in line, "{Name} already exists.", the needs-signal notice and any server refusal all show there. It clears as you type.
  - New copy: "Renaming categories needs signal for now." Creating keeps its existing line.
- **Create:**
  - Calls create_household_category and closes the sheet.
  - Returns to View & filter with the new row scrolled into view ("0 items · + Add item").
- **Rename:**
  - Tapping your own category opens the same sheet, titled "Rename category". The field is filled in and its text selected; the button is Save.
  - Save calls rename_household_category, then returns to View & filter with the row in view.
  - Built-in rows are not renameable, as before.
- **Where it opens:**
  1. View & filter, "+ New category".
  2. View & filter, tapping your own category row (Rename).
  3. New item's category grid, "+ New category". It opens over New item. Create returns to New item with the category picked and the typed item name kept.
  4. The meal sheet's category grid. It replaces that sheet's inline new-category box and keeps its create-and-stage step.
  - I found no other inline new-category box.
- **Removed:**
  - View & filter's inline New category field and its inline rename field.
  - VF_SHEET_MAX. View & filter's cap is back to what it was before 51c77a8: `calc(var(--op-frame-h, 100dvh) - 40px - var(--op-inset-top, 0px))`.
  - The other sheets' caps from 51c77a8 (KB_SHEET_MAX and the rest) are unchanged.
  - The `.cat-exists-line` CSS is gone; that line now lives in the sheet.

## 2. AutoFill (c70f7ae)

No non-person text field now has "name" in its id, name, placeholder, aria or visible label.

Visible wording changes:

| Where | Before | After |
|---|---|---|
| New item, label | Item Name | Item (placeholder "e.g. Kombucha" kept) |
| Edit item, label | Item Name | Item |
| New meal / Edit meal, label | Meal Name | Meal |
| New event, label | Name | Event |
| Edit place / Edit event, label | Place name / Event name | Place / Event |
| Welcome, label | Place name | Place |
| Places, new place placeholder | Place name | e.g. Lake house |
| Store prompt, label + placeholder + aria | Store name | Store (now also autocomplete off) |
| New ask, "Who's picking?" placeholder | A first name | e.g. Easton (label kept, autocomplete off) |

- Autocorrect is now off on the item fields, the store field and the ask's who-is-picking field.
- Profile's own name still allows autofill. It is the one field that asks for a person's own name.

## 3. Report only: the sheets capped in 51c77a8

| Sheet | Where its text field sits | Should it follow the new rule? |
|---|---|---|
| Edit item | First thing in the sheet, near the top | No; fine as is |
| New event | Name field first, then the dates; near the top | No |
| No-shop | Right under the title and subline; near the top. The leftovers variant has checkboxes only | No |
| Budget | Title, subtitle, then the field; near the top | No |
| **Places** | "+ Create new place" sits below the list of places and events, so it is mid-to-low and moves lower as the list grows | **Yes, a candidate for its own sheet** |
| Welcome | Name field near the top; the invite-code field lower down, but in a short sheet | Probably no; worth a phone look at the invite code |
| **Edit place / Edit event** | The name field is below a live header preview (photo, zoom / replace / remove, wordmark); for an event, the dates are below it. Low in a long sheet | **Yes, a candidate** |

Also noted, not changed here: New item's name field probably has the same focus steal as the one fixed below (SheetClose focuses itself after autoFocus). If so, the keyboard does not rise when New item opens. It is a two-line fix if you want it.

## Found and fixed (d2b5fc7)

- **What the walks caught:** the first full one-add run, on c70f7ae, went 47/50.
  - vf-head, sheet-keyboard and categories-persist all failed the same way: New category opened with the ✕ focused and no keyboard lift.
- **Cause:** `SheetClose` focuses itself in a useEffect. A child's effects run before its parent's, so it ran after the field's autoFocus and took the focus.
- **Fix:** the sheet focuses its own field (and selects the text for Rename) in its own effect, which runs after the child's.
  - React runs a tap's effects in the same task, so iOS still treats the focus as user-initiated and raises the keyboard.
- **Proof:** the new Jest test (with a self-focusing ✕ standing in for SheetClose) fails on the old code (2 failed) and passes on the fix.
- **Not one commit:** the prompt asked for part 1 as one commit. The fix is a separate commit, d2b5fc7. I can squash it into e12382c before pushing if you prefer.

## 4. Tests

- **Jest:** 1868/1868 across 111 suites, in all four modes (none · ASK · ASK+ONE_ADD · ASK+ONE_ADD+EVENTS), at d2b5fc7.
  - New: `CategorySheet.test.js` (11 tests).
  - Updated: aisleIcons, askRail, deleteCategory, householdCategories and events, where they pinned the old inline fields or the old wording.
- **The fake keyboard is now honest:**
  - When a focused field would sit under the keyboard, sheet-keyboard's stand-in pans `visualViewport.offsetTop` (min(keyboard, field bottom − visible + 8)) and fires resize + scroll, as iOS does.
  - Each sheet round now checks "no pan": the field and button sit above the keyboard without iOS having to move anything.
- **Reworked walks:**
  - **sheet-keyboard:** View & filter has no text field. New category and Rename category each check: field focused, autocomplete / autocorrect off, keyboard up with no pan, the sheet fitted, ✕ / title / field / button visible, body not scrolled, full height when the keyboard goes down, and ✕ closes with nothing saved.
  - **categories-persist:** creates and renames through the sheet. New checks: the sheet closes with the row in view; "exists" keeps the sheet up; ✕ saves nothing; New item's door (picked, typed name kept); Rename is filled in, selected and saves.
  - **vf-head:** View & filter has no field. "+ New category" opens the sheet with ✕, title, field and Create in the top 45% of the screen.
  - **Followed the changes:** toast-place and flagoff-extra (category steps), list-scroll, sheet-frame and events-walk (wording).
  - walkmap.json maps CategorySheet.js to sheet-keyboard, categories-persist, vf-head, toast-place and view-filter.
- **Why the full set:** tier.js escalated because the round touches `src/lib/offlineMode.js` (a data-path file under `policy.incubateEscalate`). The Category sheet also changes shared sheet code (the AskScreen shell and the frame portal) used by View & filter, New item and the meal sheet.
- **Full set at d2b5fc7**, on local CI=true builds with every house reset holding the house lock (all 12 resets PASS):
  - events: 18/18 PASS
  - flag-off: 30/30 PASS
  - one-add: 49/50. The one FAIL was meal-confirm-timing 12/13, on timing only: "slow network (+400 ms RTT): 'Add to list' → the toast ≤ 600 ms — 890 ms".
    - That walk is unrelated to this change and passed in the c70f7ae run.
    - **Its one labelled rerun: 13/13 PASS.** I'm noting it as a test-machine timing smell.
- **CI=true builds compile clean:** events main.63dca899.js, one-add main.3c1e9a32.js, flag-off main.b73243b2.js.

## 5. Not done yet

- **Not pushed:** dev is still 4bb3cee on origin; e12382c, c70f7ae and d2b5fc7 wait for your yes.
- **Owed after the push:**
  - Your phone walk on a real iPhone: New category and Rename from View & filter, New item's door, AutoFill on the item / store / ask fields.
  - If anything looks off, the readout (`?kbdebug=1` or a 1 s hold on a sheet's title).
