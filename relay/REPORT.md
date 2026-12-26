Reported: 2026-12-26 05:06 ET · dev 9c02a24 · main a15a8b7 · re: "settled", the one full test of the look-and-feel round · prompt 987f5ce

**READY, at `a7c6e85`, which is not on dev yet.** Dev is `9c02a24`. The six commits between them are one app fix (the goal, below; it touches syncing, so it waits for Dan's yes) and updated walks. Without that fix, dev is not ready.

The app code under test was the same throughout (`0ccc372` = `a7c6e85` outside `tools/harness`). Three walks were corrected between runs.

## What was tested

| Test | Result |
|---|---|
| Calm Home build (what prod runs) | 26 walks: 25 passed, 1 passed on its one rerun |
| Events build | 25 walks, all passed |
| One add build | 51 walks: 49 passed, 2 passed on their one rerun |
| Flag-off build | 30 walks, all passed |
| Jest: Ask off, Ask on, one add on, events on, calm on | 2,356 tests passed in each |

Local builds against the dev database. Phone and desktop where a walk has both; most calm and money walks are phone only. `household-events-walk` is still quarantined; it passed 119/119 in both views.

The three reruns were walks still expecting old screens, not app bugs. The specs decided each:
- `home-card`: "How was the last trip?" sits beside "Add items" (P18).
- `vf-head`, `sheet-keyboard`: the category sheet has a price field, and its title is "Edit category" (G6, G10). The price field is now also checked to stay above the keyboard.

New walks for section 2: `estimates` (39 checks), `estimates-pair` (13, two phones), `feeder-stuck` (6), plus a "right trip" case in the trip total walk. All of section 2 is covered, including prices off, the grey price never being saved, and a partner's wrap-up online, offline and late.

The 02:30 nightly tested dev `9c02a24` with the old walks and was red, as expected. Every walk that was red there passes here.

## Real bugs

1. **A goal changed on one phone didn't reach the other** until that phone reloaded the place. Prod has the same gap. Fixed in `4aa3996`: the goal is now read every 20 seconds with the catalog, and on return to the app. If this phone is saving a goal at that moment, its own save wins. Tested in Jest and with two phones. **Not pushed.**

No screen was changed.

## The stuck scroll: not reproduced, nothing changed

- Opening and closing the add sheet, goal sheet, Edit item, New item and New category in four orders left no page lock behind, and the sheet scrolled every time. This was Chrome, not iOS.
- Reading the code found no touch listener left behind.
- One small thing in `ItemSearchView.js`: at the very top, if a swipe's first move is slightly down, the app cancels it. On an iPhone that could lose that one swipe. It doesn't explain a sheet that stays stuck until the app is reopened.
- A guess, not proven: iOS still counting an old touch, which would make the app ignore every drag. If it happens again, note what was open just before, and whether closing only the sheet clears it.

## Only a phone can check

- G11: turn the estimate off, close the app, reopen. It should stay off.
- A goal set on one iPhone showing on the other within about 20 seconds (after the push).
- The add sheet's scroll from the very top, with real fingers.
- The number pad opening in the same tap as "How was the last trip?", and the price field above the real keyboard. The walks use a stand-in keyboard.

## Not sure about

- A price that the old Edit item bug saved as the family's can't be told from a real one. No saved prices were changed.
- When the open place is itself an event, the money line can still say "Set a goal".
- One `one-wrap-up-adds` case failed once on 2026-12-25, cause unknown. It passed here.
- This is not a GATE-ELIGIBLE sha: there was no pass on the deployed site. A promotion needs a green nightly on the pushed head, or a same-day gate.

## Database steps on prod before this app build, in order

1. **105** (the trip total). Required.
2. **107** (a category's typical price). Required.
3. **106: this build doesn't need it.** No app code calls it. It's still a draft, applied nowhere. The latest handoff (`c5c1393`) plans it before the promotion; that is Dan's choice, not a requirement of this build.

105 and 107 are on dev only.

Nothing was promoted, 106 was not applied, no other build was started. Stopped here.
