Reported: 2026-12-12 11:19 ET · dev 7d252d8 · main 3edb12f · re: swipe-right on the Ask carts — regression or older? · prompt bffaf4a

## Swipe right on the Ask wagon: older than today, not a regression

**Answer: older.** Swiping the wagon right fails with a real touch on both builds, the same way: 79a8701 (prod before today) and 3edb12f (prod now). On prod since 2026-11-29 (main 42f89b4). Today's promotion didn't change it: AskRun.js is identical in 79a8701 and 3edb12f.

**The probe.** I used the wagon walk with its two mouse drags (40px, 120px) replaced by a real touch drag. Playwright WebKit can only tap, so a WebKit touch *drag* isn't possible in the harness. I used Chrome's touch pipeline (CDP Input.dispatchTouchEvent) instead: it produces real touch pointer events, like a phone.
- Both builds used prod's flags (Ask, One add, Where bar on; Events off) and the dev database, on Harness B.
- 3edb12f: `FAIL H6 … {"mid":"","back":{"t":"","shelf":true,"picks":1}}`. The wagon never moves; 120px mid `{"t":"","dragging":false}`.
- 79a8701: the same FAIL, the same mid.
- Two earlier 79a8701 runs failed at the reset. My build was missing the dev env (no Supabase URL), so those runs weren't valid. I rebuilt with the dev env and reran.

**The cause** (from the event log on the wagon):
- The touch drag gives `pointerdown, pointermove, lostpointercapture, pointermove ×7, pointerup`.
- A finger's pointer is captured by the element it pressed: the SVG inside the wagon.
- Once the drag passes 8px (TAP_PX), the wagon calls setPointerCapture on itself (added 11-29 for desktop mice, 640b49c). That moves the capture from the SVG to the wagon.
- The SVG's lostpointercapture bubbles up to the wagon's onLostPointerCapture. That handler treats it as a release: onWagonUp, so the drag ends and the wagon springs back. Every move after that is ignored.
- A mouse has no capture to lose, which is why the mouse drags in the wagon walk pass. That's also why the walk never caught it.

**Fix (after Events, as Dan set out):** in onWagonLost, ignore a lostpointercapture that isn't the wagon's own (`e.target !== e.currentTarget`). Then:
1. The wagon walk does a real touch swipe on dev.
2. Dan checks it on his phone.
3. It gets its own small promotion.

Not a blocker: hold Done → finish → hold returns to the list.

The probe was a temporary file; it's removed from the repo, and a copy is kept for the fix. The 79a8701 worktree is removed.
