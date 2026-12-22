Reported: 2026-12-21 20:11 ET · dev 0515d21 · main 0597c8a · re: Dan, "Bring feat/budget-line (54c8633) to dev now" · prompt e22ce5d

**Pushed to dev without asking (verdict PUSH). The budget line is live on dev at 0515d21 (main.19cec8de.js), ready for Dan's walk tonight.**

- Dan lifted the prompt's hold (dev only after the promotion). dev was still 8ee7e85 with nothing unpushed, so this was a fast-forward: 8ee7e85..0515d21, 11 commits (the 10 from feat/budget-line plus one below).
- First pre-push, on 54c8633: PUSH, 14/14 walks. But tier.js named three hunks unmapped. They were SwipeToRemove's new gesture lines (swiped, swallowClick, panelColor): the swipe rule matches only lines that say "SwipeToRemove". So row swipes' own walk, swipe-undo, had never run on this change. 0515d21 (harness only) maps those lines to swipe-undo + budget-goal.
- Second pre-push, on 0515d21: Jest 1950/1950 in all four modes. **14/14 walks PASS, verdict PUSH**: smoke 11/11 (budget-goal 35/35, others 20/20, toasts 14/14, one-add 35/35); closest: swipe-undo 60/60, sheet-keyboard 89/89 (simulated keyboard), checkoff-jump phone 15/15.
- Live: Vercel dpl_7Pp2Emu9J2D… READY for 0515d21 on dev. dev.ourprovisions.velayo.ai serves main.19cec8de.js, which carries "Getting to know your prices", "Prices & budget hidden", .bs-save and .all-done-money.
- Post-push: 11 walks against dev, in the background (toast-place, sheet-frame ×2, vf / meal / item heads, list-scroll, header-top ×2, checkoff-jump desktop, shop-burst desktop). It waited for dev to serve 0515d21 before starting. Its results get added to this file.
- **The promotion changes:** tonight's 02:30 nightly runs on dev's head, now 0515d21. If it's green, GATE-ELIGIBLE names a sha that includes the budget line. To promote 8ee7e85 without it, the gate would have to be a same-day gate on 8ee7e85, or the budget line would have to be left out of main. That's Dan's call at promotion time.
- Look and feel is Dan's phone: the line, the sheet, the half swipe and the Undo toast, All done's money line, and the XXL wrap at 320.
