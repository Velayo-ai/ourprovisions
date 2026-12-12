Reported: 2026-12-12 14:10 ET · dev 81c38e7 · main 3edb12f · re: Fix the Ask cart's swipe right (9df83c2) + its close-out (80ba927) · prompt 80ba927 (follows 9df83c2)

## The wagon swipes on a real finger again: on dev, waiting for Dan's iPhone check

**Three dev commits, pushed on Dan's yes** (81f23e4..81c38e7):
- `69685cc` harness: the wagon walk swipes with a real finger on the phone view.
  - `lib.touch` / `lib.touchDrag` use Chrome's own touch input (CDP Input.dispatchTouchEvent).
  - Phone view: Explorer 40 px springs back, Explorer 120 px sends, and a new Shopper 120 px swipe of the full wagon sends.
  - Desktop keeps its mouse drags and the released-off-the-wagon check.
  - A swipe that doesn't send is its FAIL; the walk then holds Done so every other check still runs.
  - The wagon walk's builds gain "events".
- `55309f1` the fix (AskRun.js): `onWagonLost` returns when `e.target !== e.currentTarget`.
  - Cause: a finger is implicitly captured by the wagon's inner SVG. Past TAP_PX the wagon takes the capture (640b49c, 11-29), and the SVG's lostpointercapture bubbles to the wagon's onLostPointerCapture, which ended the drag as a release.
  - The comment says why; the window pointerup / pointercancel net is unchanged; a Jest check pins it.
- `81c38e7` harness: the Events build's full set gains wagon and ask-offline, both views, and ask-offline's builds gain "events". Reason: prod is the Events build.

**The walk sees the bug.** Phone view on a local build of 3edb12f (current main, prod's flags): exactly the three touch checks FAIL, and every other check passes.
```
FAIL  H6 (touch): the wagon follows a real finger; a 40px touch drag springs back …  — {"mid":"","back":{"t":"","shelf":true,"picks":1}}
FAIL  H6 (touch): a 120px touch swipe sends it — it rolls off (wheels spinning), then Great pick  — {"t":"","rolling":false}
FAIL  H6 (touch, Shopper): a 120px touch swipe of the full wagon sends it …  — {"full":{"full":true,"picks":4},"rolling":{"t":"","rolling":false}}
```

**On the fix:**

| check | result |
|---|---|
| Jest (one add off / one add on / events on) | 1619/1619 each (1618 + the new check) |
| one-add build (local) | wagon phone ALL PASS, wagon desktop ALL PASS; ask-offline 31/31 phone, 31/31 desktop |
| events build (local) | wagon phone ALL PASS, wagon desktop ALL PASS |
| **dev preview** (main.2b51d42e.js, built from 81c38e7; fix in the bundle; op-ask / op-one-add / op-events / op-where-bar on) | **wagon phone, real touch: ALL PASS**, first run, no rerun |

**The Events full set** (`node tier.js --full --build events`) is now 13 walks:
```
| 10 | wagon | phone | usual | the full set |
| 11 | wagon | desktop | desktop | the full set |
| 12 | ask-offline | phone | usual | the full set |
| 13 | ask-offline | desktop | desktop | the full set |
```
Rows 1–9 are unchanged: events-walk ×2, household-events-walk ×2, list-scroll, header-top ×2, checkoff-jump ×2. Ask-offline on the events build hasn't run yet: its first run is tonight's nightly or the promotion's full set.

**Stopped.** Next is Dan's iPhone check on dev, both carts (Explorer and Shopper):
- a short swipe springs back;
- a full swipe sends;
- Hold Done still sends.

The promotion to main is a separate prompt: the full set green in one run on the exact commit, and Dan's go before push main. Prod's rollback is still an Instant Rollback to dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8.
