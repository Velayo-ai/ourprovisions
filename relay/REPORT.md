Reported: 2026-12-21 20:11 ET · dev 0515d21 · main 0597c8a · re: Dan, "Bring feat/budget-line (54c8633) to dev now" · prompt e22ce5d

**Pushed to dev without asking (verdict PUSH). The budget line is live on dev at 0515d21 (main.19cec8de.js), ready for Dan's walk tonight.**

- Dan lifted the prompt's hold (dev only after the promotion). dev was still 8ee7e85 with nothing unpushed, so this was a fast-forward: 8ee7e85..0515d21, 11 commits (the 10 from feat/budget-line plus one below).
- First pre-push, on 54c8633: PUSH, 14/14 walks. But tier.js named three hunks unmapped. They were SwipeToRemove's new gesture lines (swiped, swallowClick, panelColor): the swipe rule matches only lines that say "SwipeToRemove". So row swipes' own walk, swipe-undo, had never run on this change. 0515d21 (harness only) maps those lines to swipe-undo + budget-goal.
- Second pre-push, on 0515d21: Jest 1950/1950 in all four modes. **14/14 walks PASS, verdict PUSH**: smoke 11/11 (budget-goal 35/35, others 20/20, toasts 14/14, one-add 35/35); closest: swipe-undo 60/60, sheet-keyboard 89/89 (simulated keyboard), checkoff-jump phone 15/15.
- Live: Vercel dpl_7Pp2Emu9J2D… READY for 0515d21 on dev. dev.ourprovisions.velayo.ai serves main.19cec8de.js, which carries "Getting to know your prices", "Prices & budget hidden", .bs-save and .all-done-money.
- Post-push: 11 walks against dev, in the background (toast-place, sheet-frame ×2, vf / meal / item heads, list-scroll, header-top ×2, checkoff-jump desktop, shop-burst desktop). It waited for dev to serve 0515d21 before starting. Its results get added to this file.
- **The promotion changes:** tonight's 02:30 nightly runs on dev's head, now 0515d21. If it's green, GATE-ELIGIBLE names a sha that includes the budget line. To promote 8ee7e85 without it, the gate would have to be a same-day gate on 8ee7e85, or the budget line would have to be left out of main. That's Dan's call at promotion time.
- Look and feel is Dan's phone: the line, the sheet, the half swipe and the Undo toast, All done's money line, and the XXL wrap at 320.

## Post-push walks — dev 0515d21 · 2026-12-21 20:12 ET · 11 PASS, 0 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (11), against dev, both views** · build events · target remote · 8ee7e85..0515d21 · 4 workers
Why: after the push: fixed forward on dev, never blocking
Simulated keyboard (not evidence for look and feel — Dan's phone): toast-place, sheet-frame:phone, sheet-frame:desktop, list-scroll:phone
Mapped on other builds (the nightly covers them): --build one-add: sync-order, undo-loop:phone, undo-loop:desktop
Covers 11 commits (8ee7e85..0515d21): 0515d21, 54c8633, 3fdb040, 651c23f, 5e9aa65, e1a1bbd, c42e3d1, 4dde139, eda71f8, 262883e, c5431af
Changed files (10): docs/specs/active/SPEC_budget_line.md, docs/specs/active/SPEC_home_calm.md, src/App.js, src/aisleIcons.test.js, src/components/BudgetLine.js, src/lib/budgetGoal.test.js, src/lib/budgetLine.js, src/lib/budgetLine.test.js, tools/harness/local/budget-goal.js, tools/harness/walkmap.json
Notes: docs/specs/active/SPEC_budget_line.md: docs (Jest); docs/specs/active/SPEC_home_calm.md: docs (Jest); src/App.js:90 imports only; src/App.js: 20 hunk(s) by line rules; src/aisleIcons.test.js: tests (Jest); src/lib/budgetGoal.test.js: tests (Jest); src/lib/budgetLine.test.js: tests (Jest); tools/harness/local/budget-goal.js: harness (Jest); tools/harness/walkmap.json: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | toast-place | — | usual | src/App.js:10096 → toasts / notices / errors<br>src/App.js:15216 → toasts / notices / errors |
| 2 | sheet-frame | phone | usual | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → Wrap up / trips<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 3 | sheet-frame | desktop | desktop | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → Wrap up / trips<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 4 | vf-head | — | usual | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 5 | meal-head | — | usual | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 6 | item-head | — | usual | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 7 | list-scroll | phone | usual | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 8 | header-top | phone | usual | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 9 | header-top | desktop | desktop | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 10 | checkoff-jump | desktop | desktop | src/App.js:10096 → sheets / modals / the desktop frame<br>src/App.js:11420 → check-off / undo / the In cart tray<br>src/App.js:11469 → check-off / undo / the In cart tray<br>src/App.js:11469 → sheets / modals / the desktop frame<br>src/App.js:12671 → sheets / modals / the desktop frame<br>src/App.js:15216 → sheets / modals / the desktop frame<br>src/App.js:15959 → sheets / modals / the desktop frame |
| 11 | shop-burst | desktop | desktop | src/App.js:11420 → check-off / undo / the In cart tray<br>src/App.js:11469 → check-off / undo / the In cart tray |

- dev serves 0515d21 (static/js/main.19cec8de.js)

**Ran 11 walks in 6.0 min on 4 workers (their summed walk time 19.1 min) — 11 PASS, 0 FAIL.** The whole run: 6.8 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| toast-place | w3 · Harness C | usual | PASS | [simulated keyboard] 19/19 ALL PASS |  | ok | 0.6 min |
| sheet-frame · phone | w1 · Harness A | usual | PASS | [simulated keyboard] 55/55 ALL PASS |  | ok | 3 min |
| sheet-frame · desktop | w2 · Harness B | desktop | PASS | [simulated keyboard] 64/64 ALL PASS |  | ok | 4 min |
| vf-head | w2 · Harness B | usual | PASS | 17/17 ALL PASS |  | ok | 0.5 min |
| meal-head | w2 · Harness B | usual | PASS | 10/10 ALL PASS |  | ok | 0.4 min |
| item-head | w3 · Harness C | usual | PASS | 10/10 ALL PASS |  | ok | 0.4 min |
| list-scroll · phone | w4 · Harness D | usual | PASS | [simulated keyboard] 18/18 ALL PASS |  |  | 2.2 min |
| header-top · phone | w4 · Harness D | usual | PASS | 23/23 ALL PASS |  |  | 1.7 min |
| header-top · desktop | w1 · Harness A | desktop | PASS | 24/24 ALL PASS |  |  | 1.7 min |
| checkoff-jump · desktop | w3 · Harness C | desktop | PASS | 15/15 ALL PASS |  |  | 3.8 min |
| shop-burst · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 0.9 min |

Waits with no baseline for remote events (not judged for speed; `--baseline`): toast-place:phone .item-picker.open, toast-place:phone [role=dialog][aria-label="View and filter"], toast-place:phone [role=dialog].op-cat-sheet input[aria-label="Category"], sheet-frame:phone .meals-feeder.open, sheet-frame:phone .rv-edit, sheet-frame:phone .item-picker.open, sheet-frame:desktop .meals-feeder.open, sheet-frame:desktop .rv-edit, sheet-frame:desktop .item-picker.open, vf-head:phone .item-picker.open, meal-head:phone .meals-feeder.open, item-head:phone .item-picker.open, shop-burst:desktop .item-picker.open, shop-burst:desktop L77 server has the top-up

**Final read-back (a reset per house):**

- w1 · 01:11:35 reset: PASS  Harness A bed555d7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w2 · 01:11:45 reset: PASS  Harness B c5efe7a7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w3 · 01:11:54 reset: PASS  Harness C 8a80f811… at dev.ourprovisions.velayo.ai — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w4 · 01:12:05 reset: PASS  Harness D 83258dab… at dev.ourprovisions.velayo.ai — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
