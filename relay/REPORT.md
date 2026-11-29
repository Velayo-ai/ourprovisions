Reported: 2026-11-29 02:44 ET · dev 6343ed0 · main e93b265 · re: Part A (the Ask wagon stuck on desktop) + Part B 5–7 + Part C 8–10 + "changes by others, simpler" · prompt: none (asked directly in Claude Code)

# ⚠ PROD HAS THE SAME BUG. The wagon's drag sticks on desktop with a mouse. It fails before the frame fix too: AskRun.js is byte-identical on prod (e93b265), on 36d197b (dev before the frame fix) and on 1c9e548 (after it). Fixed on dev first (bc0c7fd), then on exp/one-add. Prod is untouched, and it gets the fix at the next promotion.

## Part A: the Ask wagon on desktop
### Bisect (local builds, the dev database, a desktop mouse view 1280×800 and a touch phone view)

| Walk | 36d197b · phone | 36d197b · desktop | 1c9e548 · phone | 1c9e548 · desktop |
|---|---|---|---|---|
| wagon-walk (as it was) | ALL PASS | ALL PASS | ALL PASS | ALL PASS |
| wagon-walk + the new "release off the wagon" check | — | — | **FAIL** (stuck) | **FAIL** (stuck) |
| a hand repro of the same drag | — | **stuck** | — | **stuck** |
| ask-offline-walk | 31/31 | 31/31 | 31/31 | 31/31 |
| shop-burst | **FAIL** 3 of 5 runs, pass 2 | ALL PASS | ALL PASS (3/3) | ALL PASS |

- **The first bisect pass of ask-offline printed nothing** (my filter hid its "31/31 PASS"). Under your rule those four runs count as FAILs; the re-runs above are the results.
- **shop-burst, 36d197b, phone fails intermittently:**
  - the check is "Undo all puts all 6 back and the group goes"; it got unchecked 1 → 6 instead of 1 → 7;
  - 3 of 5 runs failed on that build in that view; 1c9e548 passed 3 of 3 in the same view;
  - the only difference between those builds is CSS scoped to desktop, so this is a pre-existing flake in Undo all, not the frame fix and not the wagon. Reported as FAIL, not fixed this round.
- **The frame fix (1c9e548) did not cause the wagon bug:** the hand repro sticks the same way on 36d197b.

### The cause
- A full wagon follows a drag. A finger's pointer stays with the element it pressed (implicit capture); a mouse's doesn't.
- A quick mouse drag that slipped off the wagon stopped getting its moves and its release. The wagon stayed part-way, "dragging" at translateX(30px), for good.
- Getting out was possible but hidden:
  - a click on the tub's That's it! still sent it;
  - so did holding Done for 1 s;
  - but Done reads "Done", and a click only shows the "Hold to send" hint.

### The fix (dev bc0c7fd, cherry-picked to exp/one-add as 640b49c)
- Past the 8 px tap threshold, the wagon captures the pointer, so every move and the release come back to it. A plain click on That's it! still lands on the tub.
- A lost capture ends the drag as a release.
- A window-level release also ends a running drag, as a net under it.
- **Checks:**
  - **Jest:** the source is pinned in AskRun.test.js.
  - **wagon-walk:** a mouse drag released off the wagon must spring back. It FAILS on the original 1c9e548 in both views and PASSES with the fix in both. The rest of the walk passes too.

### The harness, from now on
- wagon-walk, ask-offline-walk and shop-burst take `OP_VIEW=desktop`: 1280×800, no touch, hover with a fine pointer, and a desktop Chrome user agent. Every full set runs all three in both views.
- `runwalk.sh` turns a walk with no pass/fail line into a FAIL, with its last output (your standing rule).

### Dev: pushed 1c9e548 → 6343ed0 (bc0c7fd the fix + 6343ed0 the harness's desktop mode)
- **git ls-remote:** dev 1c9e548 → 6343ed0; main e93b265 before and after.
- **Jest:** 1361/1361, with Ask off and with it on.
- **Deployment:** dpl_iDnEr2eupvUQAsPTmrgsFdgiphU4, READY, main.6ec74a7e.js, alias dev.ourprovisions.velayo.ai.

**The full set on dev:**

| Walk | Result |
|---|---|
| wagon-walk · phone | ALL PASS |
| ask-offline-walk · phone | 31/31 |
| shop-burst · phone | ALL PASS |
| wagon-walk · desktop | ALL PASS |
| ask-offline-walk · desktop | 31/31 |
| shop-burst · desktop | **FAIL** (no pass/fail line: "fewer than 6 unchecked rows — can't burst"), then ALL PASS on a re-run |
| picker-frame | 12/12 |
| one-list-walk | **FAIL**, twice |

- **What I got wrong on the way:** one earlier ask-offline phone run on dev (27/31) was broken by a script I had mistakenly pointed at the same Chrome. It was re-run in the set above.
- **one-list-walk on dev:**
  - V9 "the first add replaces the guide with the list" (guide 3, rows []), then V11 (the welcome) and a crash on `.list-welcome-ok`.
  - The same walk on local builds of the same code reaches 77/80 on both 36d197b and 1c9e548. V9 and V11 pass there; the 3 misses are the RUM span checks, which a local build can't send.
  - So it fails only on the deployed dev origin, and today's dev change (AskRun + harness) doesn't touch it. A probe found the deployed dev landing on Home for `#/shop` on a cold load, which may be it. **Not resolved this round.**
- **Your walk on dev:** you reported dev works.

## Part B on exp/one-add (flag on): built earlier this round
- **5, desktop rails (b398bb8):**
  - the Meals rail gets the List rail's scroll track;
  - click-and-drag scrolls a rail (mouse only, 5 px threshold) and a plain click still selects;
  - a drag selects no chip text (user-select: none);
  - a vertical wheel moves the rail sideways while it can, and the page scrolls otherwise;
  - touch is unchanged.
  - The harness check is `local/rail-desktop.js`; `rail-swipe` (touch) was re-run.
- **6 + 7, the check-off toast (a3a205e):**
  - the Heads-up tone: sand #F1E7D8, a teal ✓, dark text, the brown action;
  - the dark ⚠ stays for real failures;
  - it sits above the Wrap up bar, reserves room at the List's end while it shows, and moves the List so it never covers the In cart tray's head.
  - The harness check is `local/toasts.js`: the toast's background is the Heads-up colour, a forced failure is still the Problem colour, and the toast's box doesn't overlap the tray.

## Part C on exp/one-add (flag on; 8f4362f)
- **8:** no "+ New item" in the List sheet's Manage section; creating lives in the picker.
- **9:** both sheets' footer is one "Done" with no filter on, and "Clear" + "Show N items" / "Show N meals" with one.
- **10:** "Other" is built in: never listed under Your categories, so never deletable.
- **Does any household store "Other" as a category?** Categories are just `catalog_items.category` values. On **dev**, two households have custom items filed in "Other":
  - Madbury_Dev: 8 live;
  - Learning Fixture (053): 4 live;
  - no seed item uses it.
  - **Prod is not checked:** the read-only prod connection would not connect this session.
- **Handling it without a migration:** leave the rows as they are. "Other" is matched case- and space-insensitively and treated as the built-in fallback aisle in the app: it's not listed under Your categories, so it has no rename or delete; its items show in the Other aisle; a guess with no match lands there. A household that "creates" a category called Other just gets the built-in one.
- **Harness:** `local/view-filter.js`, 18/18 locally:
  - the footers (no filter → Done; a filter → Clear + Show N; Clear → Done) on both sheets;
  - no "+ New item";
  - "Other" not listed with an item in it (a real custom item made through the List feeder, then deleted the app's way and read back).

## Changes by others, simpler (exp/one-add, flag on; 5027446)
- **The "Since you were here" line is gone.**
- **Adds by others since this phone last showed the List arrive in place:**
  - the arrival glow, "Added by {name}" and a small "New" tag, shown the first time only, then the tag clears (4 s);
  - only rows still on the list count;
  - a live add while watching gets the same glow and "New".
- **Removals by others:** no line for now. The live ghost while watching stays as built.
- **At the promotion, with the deleted_by migration:** one dismissible line, "{name} removed {item}" (several: "{name} removed 3 · see"), only for removals by another person. A member's own removals on any device never appear (by deleted_by = me, not by device).
- **A gap I found and fixed:** on a phone's first-ever look at a List there's no snapshot to compare against, yet the in-place glow still waited out the 3 s arrival window, so an add landing in it was shown by neither path. With no snapshot there's now no window.
- **local/others.js:**
  - live: the glow, "Added by Paige" and "New";
  - back from Home: Eggs (added while away) arrives with the glow, "Added by Paige" and "New"; no summary line, no toast, nothing for Bananas (removed while away); the tag clears, and it isn't New on the next visit;
  - the ghost, "✓ Paige" in the tray, and the observer's own removal leaves no ghost.
  - Locally: 11/11 in 4 of 5 runs; the miss was that first-look gap, fixed.

## exp/one-add: pushed 300bd04 → a3a205e → 640b49c → 5027446 → 369974e (harness only; dpl_GiBMiwUcEP6GU4qcbtugCYzZ3KVn READY)
- **git ls-remote** before and after each push: main e93b265. dev moved only by its own push (1c9e548 → 6343ed0).
- **Jest:** 1473/1473 with the flag off, and 1473/1473 with it on.
- **Preview:** dpl_CU5dLfcBWNuTEpMcyKLrf4qKjECe, READY, built from 5027446, main.25fdcbef.js.

**The full set on the preview:**

| Walk | First run | Re-run |
|---|---|---|
| rail-desktop | 12/12 | |
| rail-swipe (touch) | 10/10 | |
| view-filter (Part C) | 18/18 | |
| home-card | 16/16 | |
| landscape-tip | 13/13 | |
| search-rank | 17/17 | |
| return-add | 20/20 | |
| meal-auto-add | 31/31 | |
| feeder-rail | 17/17 | |
| done-count | 7/7 | |
| week-card | 6/6 | |
| new-meal | 14/14 | |
| meal-sections | 15/15 | |
| rail-rule | 12/12 | |
| picker-frame | 12/12 | |
| results-titles | **FAIL** 8/9 | 9/9 |
| one-add | **FAIL** (crashed, no summary) | 35/35 |
| toasts | 14/14 | |
| others | 11/11 | 11/11 |
| wagon-walk · phone | ALL PASS | |
| ask-offline-walk · phone | **FAIL** 30/31 | 31/31 |
| shop-burst · phone | **FAIL** (5 failed) | ALL PASS |
| wagon-walk · desktop | ALL PASS | |
| ask-offline-walk · desktop | **FAIL** 30/31 | 31/31 |
| shop-burst · desktop | **FAIL** (5 failed) | ALL PASS |
| idle-tap (the failing case, fixed checks) | 5/5 | |

**Why the first-run FAILs happened** (all the harness or the test house, not the app):
- **results-titles:** "same top spacing" put Our list at 166 px against 6. An earlier walk had left a shopping trip open, so "Where are you shopping?" sat above the List. With the trip closed it passes 9/9; the same thing explains last round's one-off miss.
- **one-add:** V6 expected "Clear / Show N items" with no filter on. Part C made that "Done", and the walk crashed reading a second button that isn't there. Updated.
- **ask-offline:** V1 couldn't find "Picked by". The others walk had switched the List to A–Z, which shows no provenance, and the lens is remembered per browser profile (`op_shop_lens`). others now puts it back on Aisles, and local/reset-state.js resets it.
- **shop-burst:** it expected the old three separate check-off toasts. On this build (flag on) the second check folds them into one ("✓ N checked · Undo all"). It now knows that build.
- **Harness commit:** these fixes went out as 369974e (harness only), pushed after 5027446.

## The branch "still doesn't slide off"
- On the preview built from 640b49c (main.7e24152d.js; READY at 06:08 UTC, about 1:08 am ET), desktop Chrome with a real mouse sent the wagon: Pair, Shopper, pick 2:
  - a drag released off the wagon no longer sticks;
  - a 120 px drag rolls it off (translateX(130vw)) at +0.4 s, and Great picks shows at +3.4 s.
- AskRun.js is identical on dev and exp/one-add.
- If the branch still fails for you, the build tag under the menu bar should read "dev · 5027446" (or 640b49c). If it shows an older one, it's an old bundle: hard-reload.

## Test house
- **Read back afterwards:** 0 live list rows, 0 live meals, 0 open placements, 0 custom catalog items, 0 open shopping sessions.
- **The test asks:** my repro's asks "Pair" and "Twin" were deleted (asks.deleted_at, as the app's own delete). The walks' standing asks remain: Test, Wagon, Kid and Five.
- **Still serving locally,** for the bisect builds: the local servers on 3101 (36d197b), 3102 (1c9e548) and 3103 (1c9e548 + the fix), plus the dev worktree under the scratchpad.
