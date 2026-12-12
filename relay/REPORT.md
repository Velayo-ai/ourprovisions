Reported: 2026-12-12 17:16 ET · dev 81c38e7 · main 67585c7 · re: Full set on dev 81c38e7 after the wagon promotion (Dan's phone check passed) · prompt 96b75cd

## Full set on dev 81c38e7: green apart from one walk whose setup went short; it passed its one labelled rerun

**Dan's iPhone check on prod passed** (main 67585c7, main.12530a19.js).

**The run:** this Mac, one run, runner `postpromo-wagon`, 16:22–17:10 ET. Three local builds of the app tree 81c38e7, each on its own server.

| build | walks | Jest (both modes) |
|---|---|---|
| Events | **13/13 PASS**: wagon, including the touch swipe (phone and desktop), and ask-offline (phone and desktop) | 1619/1619 · 1619/1619 |
| One add | **41/42**: checkoff-jump · phone FAIL 6/15 | 1619/1619 · 1619/1619 |
| Flag-off | **30/30 PASS** | 1619/1619 · 1619/1619 |

**checkoff-jump · phone (One add, Harness B): the cause is the walk's setup, not the app.**
- The walk fills the List through the picker (up to 42 taps, Done, reload), then needs about 38 rows. This time it logged **"10 rows on the List"**; every passing run logs 38.
- With 10 rows the page was 1096 px tall on a 659 px screen. The walk depends on a long page, so:
  - poll #1's row drifted 160 px as the page shrank (page offset 0);
  - nopoll #3–#5 ran out of a row above;
  - undo #1–#5 found no row in the middle of the screen.
- poll #2–#5 and nopoll #1–#2 passed on the same short list, with the row steady (0 px).
- The walk doesn't check that its setup succeeded. It went on with 10 rows instead of stopping with a setup error.
- Why only 10 of the picker adds were on the List after the reload is **not established**. The later resets cleared Harness B's rows, so the dev data can't show it. The two likely causes: the picker hadn't rendered all its rows, or adds were still unsaved when the walk reloaded 2.5 s after Done.
- Not the wagon fix: AskRun.js doesn't touch the List's check-off or the picker. This walk passed 15/15 in both earlier runs on this same tree.
- **One labelled rerun** (`postpromo-wagon-rerun1`, same One add build, its own server): **checkoff-jump phone 15/15 PASS, desktop 15/15 PASS**, both with 38 rows.

**Open item (harness only, not done):**
- checkoff-jump should fail fast as a setup error when the List has fewer than 30 rows, and name the count.
- Then, if it repeats, look at whether its picker-to-reload wait drops adds that haven't saved yet.

Prod is untouched: no rollback, no prod writes. The Instant Rollback stays dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8.
