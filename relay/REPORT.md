Reported: 2026-11-29 23:06 ET · dev c6e7f54 · main 42f89b4 · re: Bug (desktop): the Edit Ask sheet's footer is cut off at the bottom of the phone frame

**ON PROD, SAVE IS EFFECTIVELY UNREACHABLE ON A DESKTOP.**
- **Where:** in the Edit Ask sheet, at 1280×800 and 1280×700, in prod's tree (b442419, flag off).
- **How much shows:** only 3 px of the 35 px "Save ask" button: it sits at y 773–808 and the frame ends at 776 (673–708 against 676 at 700 tall).
- **New ask:** the same at 1280×700 (666–701 against 676).
- **Workaround on prod:** keyboard only. Tab reaches the button and Enter presses it.
- **Status:** fixed on dev and exp/one-add (01839c5). NOT on prod. Prod needs its own promotion of 01839c5, which is CSS-only and has no migration; that's Dan's call.

## Cause: not the frame fix

- **The bug:** .ask-editor is `position: fixed; inset: 0; height: 100dvh`. It came in with the full-screen New/Edit Ask screen (3cce838, 2026-11-14) and has been on prod since Ask launched (11-16).
- **Why it clips:** on a desktop the fixed, transformed .phone-frame (a1c9b25, 2026-09-20) is the containing block, and it is 48 px shorter than the window (top and bottom 24 px). So the editor ran 48 px past the frame's bottom, and the frame's overflow clipped the sticky footer at the scroller's bottom.
- **Not 1c9e548:** the frame fix only moved the item search layer.

## Audit: every sheet in the desktop frame, before the fix

local/sheet-frame.js checks that Close and the footer are wholly inside the frame and every clipping ancestor, and on top.

**Prod's tree (b442419, flag off):** 57/60. Three FAILs:
- Edit ask at 800;
- Edit ask at 700;
- New ask at 700.

**Passed on prod's tree:**
- View & organize;
- New meal and Edit meal;
- the recipe view and Give (gift);
- the place panel (Invite aboard / Share the app);
- Edit place;
- Account;
- Wrap up.

**Dev 9e1bde4 (one add) also failed View & filter** at 800 and 700:
- the sheet ran to 804 against a frame ending at 776;
- its footer `.lib-sheet-btns` (Done / Show N) isn't sticky, so Done sat at y 1014.

**Not opened by the harness:** on-hand review ("Already on hand") and the meals View & filter. Both are .modal sheets covered by the generic rule below.

## The fix (01839c5, dev first, then exp/one-add)

**One variable.** `--op-frame-h` is the frame's height, calc(100dvh − 48px). It is set ONLY on a desktop: past COLUMN_MIN_WIDTH with `(hover: hover) and (pointer: fine)`, the same test as the item-search frame rule. Every viewport-sized cap now reads `var(--op-frame-h, <its old unit>)`:
- the Ask editor (100dvh);
- SheetPanel (calc(100dvh − 24px));
- View & filter / organize (calc(100dvh − 40px − inset));
- the meal sheet, New item and More asks (88vh);
- the place panel (85vh);
- the welcome and Edit place (94vh);
- the new member welcome;
- the no-shop checklist (40vh).

A phone never gets the variable, so it computes exactly what it did. A sideways phone is past COLUMN_MIN_WIDTH but has no hover, so it is untouched too.

**On a desktop only, two more rules:**
- every `.modal` is its own scroller capped to the frame (minus the overlay's 20 px either side), so the sticky `.modal-actions` is always on screen while the body scrolls;
- one add's `.lib-sheet-btns` is pinned the same way.

**Jest:** 1479/1479 with one add off and on. The fix commit includes the two updated source checks (SheetPanel, askRail).

**Phones unchanged: proven.** All 19 phone measurements (every sheet's Close and footer positions) are identical before and after the fix.

## Harness

**local/sheet-frame.js (8914849).** It opens each sheet on a fresh load:
- in desktop 1280×800, desktop 1280×700 and phone 390×844;
- on either build: one add uses the Meals feeder; flag off uses Plan's library and Browse's Add.

The desktop rule is that the footer is visible without scrolling. On a phone (unchanged), scrolling to the footer may bring it in. A sheet the walk can't open is a FAIL with the reason.

**Found on the way, and fixed in the harness:** headless Chrome 158.0.8127.37 now ignores CDP's hover/pointer media emulation.
- **When:** it still worked at 02:25 and stopped by about 02:44 UTC, most likely a Chrome update between runs.
- **Effect:** every "desktop" page read as pointer-less and hover-less, so the app's desktop rules never applied in a harness run.
- **The fix (846d6dc, c6e7f54):**
  - chrome.js takes OP_CHROME_FLAGS;
  - desktop views run in a second harness Chrome, `OP_PORT=9336 OP_PROFILE=profile-desk OP_CHROME_FLAGS="--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2"` (README);
  - lib.applyView (every OP_VIEW=desktop walk), sheet-frame.js and picker-frame.js check the media first and FAIL outright in the wrong Chrome;
  - applyView loads a data: page first, because a blank tab from newPage only picks up the launch flags once it navigates.
- **Earlier results stand:** OP_VIEW=desktop results from before ~02:30 UTC today ran with working emulation.

**Results after the fix:**
- local flag-off build of the fixed tree: desktop 42/42, phone 21/21;
- local one-add build: everything passes (60/60 with the place panel's harness lookup fixed);
- deployed dev (846d6dc, main.b90074e7.js, op-frame-h ×14): sheet-frame desktop 42/42 and phone 21/21;
- exp preview (main.e7de7870.js): carries the same op-frame-h rules.

## Full set on deployed dev (846d6dc app), every walk from a reset; desktop views in the desktop Chrome; every shop-burst run teed

**Phone views (the usual Chrome):**

| Walk | Result |
|---|---|
| rail-swipe | 10/10 |
| view-filter | 18/18 |
| home-card | 16/16 |
| landscape-tip | 13/13 |
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 31/31 |
| done-count | 7/7 |
| week-card | 6/6 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |
| toasts | 14/14 |
| wagon | PASS |
| ask-offline | 31/31 |
| shop-burst | PASS |
| Undo-all loop ×10 | PASS, 0 misses |
| idle-tap | 5/5 |
| cold-shop | 4/4 |
| picker-frame (phone cases) | 8/8 |
| sheet-frame (phone) | 21/21 |

**Desktop views (the desktop Chrome):**

| Walk | Result |
|---|---|
| rail-desktop | 12/12 |
| picker-frame (desktop) | 4/4 |
| sheet-frame (desktop) | 42/42 |
| wagon | PASS (re-run, after the applyView fix) |
| ask-offline | 31/31 (re-run) |
| shop-burst | PASS (re-run) |
| Undo-all loop ×10 | PASS, 0 misses (re-run) |

**FAILs, each explained:**
- **The four OP_VIEW=desktop walks' first runs** died at the new media check, before the data:-page fix. All passed on re-run (above).
- **feeder-rail: 15/17 in the usual Chrome.** Its two desktop steps ran without desktop media. It passed 17/17 in the desktop Chrome.
- **others: 19/20 on dev, twice.** The failing check is the first live arrival: Bananas arrives without "Added by Paige".
  - Local runs: the pre-fix 9e1bde4 build passed 20/20; the fixed c6e7f54 build passed once and failed once in the same way.
  - The same check also failed on 310b12c (00:17), before any sheet change.
  - Today's tally: about 4 failures in 9 runs, across code versions. The other 19 checks pass every time.
  - **OPEN: an intermittent harness flake in others.js, predating this fix,** most likely its request rewrite missing that read. Not caused by the sheet fix (sizing CSS only).
- **landscape-tip passed, but its desktop steps are unverified.** It mixes phone and desktop steps without checking media, so its desktop steps aren't verified since the Chrome change, even though it reports a pass. It needs the same guard (follow-up).
- **one-list-walk was not run:** it tests the flag-off List, which deployed dev no longer shows (see relay bd7aa3e).

**Final reset:** PASS on dev.

**Commits:**
- 01839c5: the fix, on its own;
- 8914849: sheet-frame.js;
- 846d6dc: the desktop Chrome;
- c6e7f54: applyView's blank tab.

**Heads (git ls-remote):**

| Point | dev | exp/one-add | main |
|---|---|---|---|
| Before | 9e1bde4 | 310b12c | 42f89b4 |
| After the fix push | 846d6dc | 846d6dc | 42f89b4 |
| Final | c6e7f54 | c6e7f54 | 42f89b4 |

main was untouched throughout. Prod stays main.62a9028f.js. The c6e7f54 deployments (dev dpl_Ac3ug5HU…, exp dpl_EduqyCMB…) change harness files only and were building at the time of this report.

**Still OPEN:**
- the shop-burst Undo-all miss (blocks one add's prod promotion);
- the others.js arrival flake;
- landscape-tip's unverified desktop steps;
- prod's Edit Ask Save (needs a promotion of 01839c5).

**Stopped.**
