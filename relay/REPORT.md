Reported: 2026-12-19 22:19 ET · dev 5b4f1ba (local b0b66e9, 4 unpushed) · main 5271d0d · re: one toast placement for the whole app + New category polish · prompt 105e71c

**Built and tested; not pushed.** The four commits are local on dev, waiting for your yes. Main and prod are untouched.

⚠ **Bakery's icon (item 3 of 1dbe75c) is not built.** 1dbe75c is a revised version of eebfbef. I took eebfbef before the revision added that item, so it was never built. 105e71c's context assumes it's done.

**Commits (local):**
- 9f6f4f7: one toast placement (the one host).
- 1373079: New category polish.
- a868e92: harness (the toast-place walk, categories-persist row 9, walkmap).
- b0b66e9: tests (ListPicker and ItemSearchView read the picker's line from the host).

**1. Every toast, and where it showed before:**

| toast | where | placement before |
|---|---|---|
| showToast's toast (.op-toast), about 50 callers: the swipe-remove "… off the list · Undo" (List), "Category deleted · Undo" (View & filter), meal added / removed, photo and invite lines, "Trip wrapped", "Event deleted" … | any screen | the shared stack: 92 px over the bottom, or 150 with the Wrap Up bar. **Top of the screen (10 px) whenever a sheet was open.** Stack z 2000 in the app tree: under the item picker and Meals feeder (z 2100), level with the Ask screens. |
| ⚠ problem pill (.op-problem, Dismiss) | any | the same stack |
| offline note | any | the same stack |
| "A new version is ready." | any | the same stack |
| Shop's "✓ {item} checked · Undo" / "✓ n checked · Undo all" | List | the same stack |
| the item picker's own line (.pick-toast: "added again · it was in your cart", needs signal, an error) | Add to our list / the feeder | its own box inside the picker, 16 px above the picker's bottom |

- **Not toasts, left alone:**
  - Landscape Staples' own hint and error line: its own full-screen view at z 3000, which covers the host.
  - Inline field errors and banners.
  - AskRun's failed line.
  - The joining screen.

**After:**
- **One host:** ToastHost, the bottom status stack, portalled to `<body>` at z 2500. It sits over the picker, the Ask screens and every sheet.
- **The picker's line** renders in the host's slot (ToastPortal). Nothing else positions a toast.
- **One placement, in CSS:**
  - 92 px over the bottom plus the home-bar inset; 150 px while the Wrap Up bar shows, but not under a sheet.
  - 12 px above the keyboard while it's up. The host reads the visual viewport (useKeyboardLift's keyboardBox) into --op-kb-inset.
  - In the desktop frame: 24 px higher, and no wider than 90% of the frame.
- **Removed:** the top-anchor rule for an open sheet.
- **Unchanged:** every toast's text, timing, Undo action and role.
- **Why 92 px over a sheet:** 92 px clears a sheet's pinned footer (Cancel / Save), which was the reason the old rule moved toasts to the top. With the keyboard up, a toast 12 px above the keyboard can sit over a lifted sheet's footer. A plain toast lets taps through; an Undo toast covers its own width for its 4–6 s.

**2. New category:**
- Create checks before any call:
  - A built-in's name gets the red line, as now.
  - A name the household already has, ignoring case and spaces, gets a calm line under the field: "Boat Stores already exists." It shows the stored name and creates nothing.
- Either way the field stays open with what was typed, and the line clears as soon as the field changes. Before this change, Create closed the field and wiped the name first.
- The rename field's red line also clears as it changes.
- The name is visible text only (.op-name), never in an aria-label.
- "Ignoring spaces" covers spaces around the name and runs of spaces inside it, so "boat  stores" matches. That's a little stricter than the database index, which keeps inner spaces.

**3. Tests:**
- **Jest:** all four modes, 105/105 suites, 1800/1800.
  - New: ToastHost.test.js (7). Four of its tests fail on the old App.js.
  - New: 6 in householdCategories.test.js. The three App wiring tests fail on the old App.js.
  - Updated pins: LandscapeStaples, oneAdd ×2, ItemSearchView, ListPicker. The ListPicker harness now renders the host; the V13 privacy check passes on the host.
- **tier.js:** incubate, no escalation, but layout, so both views. 03b5662..1373079 maps 42 walks on one-add and 11 on events.
  - **one-add:** 42 of 42 ran, 41 PASS. meal-confirm-timing failed on Harness A, 10/13. Its labelled rerun on Harness B passed 13/13. That's the Harness A timing problem from the earlier report.
  - **events:** 11 of 11 ran, 11 PASS.
- **toast-place (new walk):** 19/19 on 1373079, and 12/19 on the old build a69536b, where the toast showed at top 10 px over the sheet. It checks:
  - (a) the List's swipe-remove;
  - (c) View & filter's "Category deleted";
  - (b) the keyboard up over that sheet.

  Each time the toast is in the host and wholly visible. The Undo is what a finger at its centre hits, and a real tap undoes the action (read back). The gap is 92 px in (a) and (c), and 12 px above the keyboard in (b).
- **categories-persist:** 31/31 off A (no pair), and PASS in both tier runs. Its new row 9 checks:
  - the field stays open after "dairy";
  - the red line clears on a keystroke;
  - a case-and-spaces variant shows "{CAT} already exists.", with no second row and no name in any aria-label.
- **Desktop, measured:** the host is a `<body>` child, centred on the frame, its bottom 24 + 92 px above the window bottom and 18 px clear of the Helm. 387 px max width, z 2500.

**Not covered by the harness:** the real iOS keyboard. The walk uses the stand-in visual viewport, so your phone walk covers that.

**Next:** ask before pushing dev (4 commits).
