Reported: 2026-11-28 17:16 ET · dev 1c9e548 · main e93b265 · re: bug — the feeder rail doesn't scroll sideways on iPhone (preview dfa0d8e, installed app) · prompt: none (asked directly in Claude Code)

# Fixed on exp/one-add (9d1d2a9): a finger now scrolls the rail sideways in both feeders, and the page behind still can't move. The preview rebuilt and the full harness set passes on it. dev and main are unchanged.

## The cause
The cause was the item search layer's touch guard ("no drag leaks out of the view", built for the Ask search). It cancelled every touchmove that didn't start inside the results list. Both feeders' rails sit above the list (in the view's tools row), so every finger drag on a rail was cancelled. The rail's own `touch-action: pan-x` was fine; the JavaScript guard was the blocker.

## The fix (`ItemSearchView.js`, the guard only)
- **On touchstart:** the guard notes whether the touch began in a sideways scroller inside the view (each feeder's `.cat-rail`). The search stops at the list, so the list's rule stays exactly as it was.
- **The drag's direction** is fixed by its first clear movement (over 3px). A mostly sideways drag on a rail is allowed while the rail can still move that way, and cancelled at its ends.
- **Before the direction is clear,** a touch on a rail isn't cancelled. iOS drops a whole gesture's scrolling if its first touchmove is cancelled. The rail's `touch-action: pan-x` already stops a vertical pan from starting there.
- **Everything else is as before:** vertical drags outside the list are cancelled, and the page behind never moves. The keyboard rule (focus inside the first tap) and the view-follows-the-visible-area rule are untouched.
- **Not behind the flag:** it's the shared layer's code. Its behaviour changes only when a touch starts in a sideways scroller inside the layer, and today only the feeders' rails are that. The flag-off picker and the Ask search have none, so their behaviour is unchanged.

## Harness: `local/rail-swipe.js` (new)
- **How it drives the rail:** real touch events (CDP `Input.dispatchTouchEvent`: touchStart, 12 touchMoves, touchEnd) in a 320-wide mobile viewport with hasTouch. No mouse wheel.
- **Per feeder:**
  - the rail overflows and starts at scrollLeft 0;
  - a leftward finger swipe grows scrollLeft, and a rightward one brings it back;
  - vertical swipes on the rail and on the title bar leave the page put (scrollY 0, the layer's top unchanged);
  - a finger swipe up in the list still scrolls the list.
- **The Meals half** fakes the meals reads (16 meals, all eight types) so its type rail shows and overflows. Writes are aborted.
- **It catches the bug:** against the unfixed preview (dfa0d8e) it scored 4/8, with scrollLeft stuck at 0 in both feeders. On the fix it scores 10/10, twice locally and once on the preview.
- **On the preview:** List rail 0 → 212 → 0 (max 500); Meals rail 0 → 180 → 0 (max 386); list swipe-up 0 → 325 in both.

## Tests
- **Jest:** 1418/1418 with the flag off, and 1418/1418 with it on (ASK + ONE_ADD).
- **Push:** exp/one-add only, dfa0d8e → 9d1d2a9 (one commit, the range checked first).
  - **git ls-remote before:** dev 1c9e548, main e93b265.
  - **After:** dev 1c9e548, main e93b265, both unchanged.
- **Preview:** `dpl_BZRzPa4TN6kZQs7VY3b7ShZ48H8Y`, READY, built from 9d1d2a9.
  - Bundle `main.8e270c36.js` (was `main.77987f40.js`).
  - The app on the alias shows the build tag "dev · 9d1d2a9".

**Full harness set on the preview:**

| Check | Result |
|---|---|
| rail-swipe | 10/10 |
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

## Owed
- **Your iPhone check of the rail swipe** in the installed app on the preview. Headless Chrome emulates touch; it isn't iOS Safari.
- **The fix is on exp/one-add only.** dev's flag-off build has no rail inside the layer, so dev doesn't need it until One add lands there.
