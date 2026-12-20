Reported: 2026-12-20 11:21 ET · dev b340ada (local 4bb3cee, 1 unpushed) · main 5271d0d · re: real-iPhone keyboard fix — part 1 (look) + part 2 (readout) · prompt 7e108cb

Before anything: `git log origin/dev..dev` was empty (dev = b340ada). Prompt 0f3ecc3 (the promotion) has not been taken or run.

## 1. How it's wired

- **The hook:** `useKeyboardLift` (src/hooks/useKeyboardLift.js), mounted ONCE, app-wide, in ProvisionsApp (App.js, next to the page's useScrollLock). It is not inside New item or New meal.
  - `useKeyboardInset` (the older hook) is no longer called anywhere.
- **Events it listens to:** document focusin and focusout, plus visualViewport resize and scroll, each followed by one requestAnimationFrame. It does not listen to window resize.
- **What it decides** (`keyboardBox`): the keyboard is "up" when `innerHeight − vv.height ≥ 80`.
  - It finds the field's nearest position:fixed ancestor. A `.modal-overlay` gets "fit" mode: the scrim's inline `top = vv.offsetTop` and `height = vv.height`.
  - It sets `--op-vv-h = vv.height` on <html>.
  - It calls `scrollIntoView({block: "nearest"})` on the field.
  - It undoes all of that when the field blurs or the keyboard drops.
- **Does View & filter read a live variable?** Yes, in the code. VF_SHEET_MAX reads `var(--op-vv-h, 9999px)`, the same variable KB_SHEET_MAX (New item) reads.
  - Both sheets sit in a `.modal-overlay`, so both get "fit".
  - On paper both are wired the same. The differences are around them:

| | New item | View & filter |
|---|---|---|
| scrim | default `.modal-overlay` (padding 20, overflow-y auto, z 100) | inline `paddingTop: 20px + inset-top`, `overflowY: hidden`, `zIndex: 1000` |
| sheet position | centred | `.op-anchor-top` (margin 0 auto auto) |
| page lock | none | `useScrollLock(browseFilterOpen)`: body overflow hidden, plus the scroll column |
| the field | near the top of the sheet | far down the body (Manage), under where the keyboard will be |
| cap | KB_SHEET_MAX: `min(frame·0.88, vv-h − 40)` | VF_SHEET_MAX: `min(frame − 40 − inset-top, vv-h − 40 − inset-top)` |

- **What your 11:02 screenshot suggests** (an inference from pixels, not proof; the readout will settle it):
  - The cream status strip at the top is NOT dimmed. View & filter's scrim is z 1000 and normally dims it.
  - The sheet's top sits about 60 pt lower than its usual 20 px + inset-top.
  - The sheet body is at scrollTop 0 (Organize showing), even though the focused field is far below.
  - That fits two things:
    - the hook applied "fit" with `vv.offsetTop` ≈ 60 that iOS reported but did not show as a pan (so the scrim moved down and its bottom went behind the keyboard by the same amount);
    - the sheet not being shrunk enough, so "nearest" saw the field as already inside the body and never scrolled it.
  - The likely trigger: the field sits where the keyboard lands. Unlike New item's name field, iOS then scrolls or pans to reveal it, while the page is locked.

## The harness fake against real iOS

- **What matches:** sheet-keyboard's stand-in shrinks `visualViewport.height` only, leaves `innerHeight` alone, and fires vv resize.
- **What doesn't match iOS:**
  1. **offsetTop is pinned at 0.** iOS pans the visual viewport and scrolls the page to reveal a focused field, so offsetTop and pageTop move. The fake never does either.
  2. **Nothing physically covers the bottom 380 px.** The walk measures the sheet against VIS, but it can't see iOS's own focus scrolling, because headless Chrome doesn't do it.
  3. **The keyboard rises the instant `__opKb` is called, after focus.** On iOS it animates, and its height steps (the AutoFill bar arrives late).
- **Conclusion:** the walk could only prove the hook reacts to a vv resize. It can't catch an offsetTop or page-scroll problem. Its 48/48 isn't evidence for iOS. Part 5 changes it.

## 2. The readout: commit 4bb3cee (local, unpushed)

- **What's in it:** `src/components/KbDebug.js`, mounted in App as `{KB_DEBUG_ON && <KbDebug />}`. It's the same build-time gate as the Build tag, so it's out of the prod bundle.
- **How to turn it on:**
  - `?kbdebug=1` in the address (Safari). `?kbdebug=0` turns it off.
  - Or a 1-second hold on any sheet's title ("View & filter", "New item"). The Home Screen app has no address bar.
  - It stays on until turned off (localStorage `op_kb_debug`). Home Screen apps and Safari keep separate storage, so turn it on in each.
- **What it shows, live, in a black box at the top of the visible area:**
  - vv height, offsetTop, pageTop and scale;
  - innerHeight, scrollY and the html element's clientHeight;
  - browser or home-screen;
  - keyboardBox (up, top, height, inset);
  - `--op-vv-h` and inset-top;
  - the focused field and its rect;
  - the scrim's lift mode, inline top and height, and rect;
  - the sheet's computed max-height and rect, and its body's scroll;
  - the last 6 events (focus, vv resize and scroll, window resize and scroll), each with vv h@top and scrollY.
- **Two lines:**
  - **RED** = where the visual viewport says the visible area ends (offsetTop + height). If it sits behind the keyboard, iOS's numbers are off.
  - **BLUE dashed** = the open sheet's bottom.
- **What it doesn't do:** it only reads. Its listeners are passive, and everything it draws is pointer-events none.
- **Tests:**
  - Jest: 1858/1858 in all four modes, including 3 new tests (the gate, the URL switch, the hold switch).
  - The sheet walks on a local one-add build of 4bb3cee: **8/8 PASS**: vf-head 12, meal-head 10, item-head 10, sheet-keyboard 48, picker-frame 8 + 4, sheet-frame 47 + 64. All four houses read back clean.
  - The readout was checked in the built app in headless Chrome: it renders, the red line is at the bottom, and it's gone once turned off.
  - tier.js escalated to the full set because the readout's on/off switch is a localStorage write, a trigger it keeps for the offline queues. This is a debug toggle, not a data path, so I ran the mapped sheet walks only. The fix commit (part 3) changes shared sheet code and will get the full set.

**Screenshots wanted** (after the push, on dev, keyboard up in each):
1. View & filter → "+ New category", in the Home Screen app.
2. New item → the name field, in the Home Screen app.
3. The same two in Safari (`dev.ourprovisions.velayo.ai/?kbdebug=1`), if you have a minute.

## Next (not started; waiting on the readout for part 3)

- **Part 4, AutoFill:** remove "name" from every non-person field's label, aria and placeholder, and add autocorrect off where it makes sense.
  - Two visible labels change, both in the wording you gave:
    - New item's label "Item Name" → **"Item"**, with the "e.g. Kombucha" placeholder kept;
    - New category's placeholder "e.g. Frozen Foods" → **"e.g. Boat Stores"**.
  - I'll list any other visible labels for your ok before changing them.
- **Part 5:** a harness keyboard that pans offsetTop and scrolls the page as iOS does. sheet-keyboard should then FAIL on b340ada for View & filter and pass after the fix.
- **Part 3:** the fix, in one mechanism for every sheet, once the readout shows the cause.
