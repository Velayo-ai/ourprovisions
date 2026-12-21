Reported: 2026-12-20 21:00 ET · dev d2b5fc7 (local b0424fc, 1 unpushed) · main 5271d0d · re: The Category sheet becomes a compact card at the top · prompt af624e2

- **Before anything:** `git log origin/dev..dev` was empty (dev = d2b5fc7).
- **Promotion paused:** the promotion (200c777) was paused at Stage 1. Its gate ran before this prompt was taken; it is reported in relay 4ead279 and waits on Dan. It was not run further, and nothing was written to prod.
- **Test plan:** per Dan's 21:00 instruction: Jest in all four modes, plus sheet-keyboard, categories-persist and vf-head, one view. No full set.

## 1. The card: one commit, b0424fc

- **Placement:**
  - The card is anchored to the top of the visible area: the safe-area inset (`--op-inset-top`) + 12 px, centred, with the 20 px side margins of other sheets.
  - It is a `.modal` with `margin: 0 auto auto`, `height: auto` and `min-height: 0`. Its height is its content (about 220 px for New category, 180 px for Rename), never the viewport's.
- **Backdrop:**
  - The app's own scrim, `.modal-overlay` (rgba(44,26,14,0.55)), at z 2000. It covers the whole frame, keyboard area included; the helm, wrapbar and toast rules that key off `.modal-overlay` apply as before.
  - It carries `data-op-own-keyboard`, so useKeyboardLift no longer fits it to the visible area. That fitting is what left the band.
  - The screen underneath (View & filter, New item, the meal sheet) stays visible under the dim.
  - A tap on the backdrop does what ✕ does. A press that starts in the field and ends on the dim doesn't count.
- **Keyboard:**
  - The card follows `visualViewport` itself. Its top stays put (it adds `offsetTop`, which is 0 unless iOS pans).
  - Its max-height is the visible area less the top offset and 12 px, so on a very short screen the middle (field, help, line) scrolls and the button row stays on screen.
- **Contents, top to bottom:**
  - The title ("New category" / "Rename category", `.modal h2`) with the ✕ (SheetClose) on the right.
  - The field, unchanged: "e.g. Boat Stores", autocomplete and autocorrect off, autocapitalize words, focused on open; Rename filled in and selected.
  - The help line, New category only: "A shelf of your own, for things that don't fit the usual aisles." It is linked to the field by aria-describedby.
  - The message line, only when there is one.
  - Cancel and Create / Save in one row, right-aligned: New item's `.modal-cancel` / `.modal-confirm`.
- **Motion:** a 180 ms fade on the backdrop and a fade plus 10 px drop-in on the card. None under prefers-reduced-motion.
- **Accessibility:**
  - role="dialog", aria-modal, aria-labelledby the title; no aria-label, so no category name in one.
  - The focus goes to the field on open, and back to the trigger on close (the card does this, as SheetClose does).
- **Unchanged:**
  - Where it opens from: View & filter's + New category and its rows, New item's + New category, the meal sheet's grid.
  - What Create and Save do, the returns (the row in view, or the category picked) and the errors.
  - App.js is untouched.
- **One reading to confirm:** "disabled until the name is valid or changed". Create and Save stay disabled while the field is empty, and for Rename while the name is unchanged, as before. A built-in or existing name still enables the button, and tapping it shows the line ("Dairy" → the built-in line, "{Name} already exists."). That way the line says why. I can disable on those too if you'd rather.

## 2. Tests

- **Jest:** 1872/1872 in 111 suites, in all four modes (none, ASK, ASK+ONE_ADD, ASK+ONE_ADD+EVENTS).
  - CategorySheet.test.js now has 15 tests (was 11). New tests:
    - the card is not the full-height sheet (no `.ask-editor`, no 100dvh / inset 0 / filler, anchored top, capped);
    - the backdrop is `.modal-overlay` (fixed, inset 0) with data-op-own-keyboard, so `sheetOverlayOf(field)` is null;
    - a backdrop tap closes it, a tap on the card or a drag from the field doesn't, and nothing is saved;
    - Cancel saves nothing;
    - the focus returns to the opener;
    - the help line (New only) and the Cancel / Create row.
- **Walks on a local CI=true one-add build of the working tree** (then committed as b0424fc), phone view:

| Walk | Result |
|---|---|
| sheet-keyboard | 87/87 PASS |
| categories-persist | 42/42 PASS |
| vf-head | 17/17 PASS |
| House resets | all PASS |

- **sheet-keyboard covers the card** at 390×844 (380 px keyboard) and 375×667 (300 px keyboard), for New category and Rename. With the honest fake keyboard it checks:
  - the card's top under the safe area, unmoved when the keyboard rises, its height its content;
  - no pan;
  - the ✕, title, field, Create / Save and Cancel all above the keyboard;
  - the backdrop over the whole screen, never fitted;
  - `elementFromPoint` halfway between the card's bottom and the keyboard is the backdrop itself (no page in a band);
  - Cancel and a real touch on the backdrop each close it with nothing saved, and the aisle keeps its name.
- **The first run caught a walk problem, not an app one** (80/86). The walk's earlier New meal round leaves the Meals feeder open (z 2100): New meal's ✕ hands back to it, and a hash change doesn't close it. The feeder then covered the card's backdrop.
  - In the app each feeder suspends while the sheet it opened is up, so the card never sits under one there.
  - The walk now reloads before the Category rounds and checks that no feeder is open. The failing check now names the layer on top.
- **tier.js on d2b5fc7..b0424fc:** INCUBATE, no escalation (no data, auth or sync path). It reads the CSS as layout, so it would also run both views plus toast-place and view-filter. Not run, per Dan.
- **CI=true build:** compiled clean.

## 3. Owed

- **Not pushed:** dev is still d2b5fc7 on origin; b0424fc waits for Dan's yes.
- **Dan's phone walk is the real test:**
  - New category and Rename from View & filter, New item's door, the meal sheet;
  - the card at the top, the keyboard below it, no band;
  - a backdrop tap and Cancel;
  - an SE-size check if one is handy.
- **The promotion (200c777)** waits after this, still at Stage 1, for Dan's ruling on the gate.
