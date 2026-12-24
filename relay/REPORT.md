Reported: 2026-12-24 14:52 ET · dev 0fde44b · main 29d553b · re: one wrap-up on dev, the walks after the push, and two harness fixes · prompt f9d10cf

# One wrap-up is on dev; two harness fixes pushed

Nothing to prod. The build report (cases, before and after, differences from the spec) is relay commit 3e1b055.

## One wrap-up: 7f5eb37, pushed on Dan's yes
Walks against dev after the push (it served main.f1cbd7c8.js): 8 of 8 PASS.

| walk | result |
|---|---|
| shop-burst, phone | PASS |
| shop-burst, desktop | PASS |
| undo-loop, phone | PASS |
| household-events-walk, phone (quarantined, still runs) | 119/119 |
| one-wrap-up taps / retries / places / adds | 14/14 · 9/9 · 11/11 · 15/15 |

shop-burst (phone) had also run before the push: it is in the smoke set, reported as "smoke 13/13" without its name. Desktop ran for the first time on this change now.

## Harness fixes (Dan asked; pushed to dev without asking, verdict PUSH: Jest only, 2101/2101 in all five modes)
- **a705854, calm-home waits for the count.** Its eight list-line checks wait up to 12 s for the expected line, then check it still holds after the next list read. With the list's answer held 9 s on purpose: one read says 13, the new reader gets 14, and asked for a wrong count it still reports the real one, so the check fails. Two full runs: 79/79 and 79/79.
- **0fde44b, tier.js maps the walks of a file that makes the verdict ASK.** For 35e0301..7f5eb37 it now plans 21 mapped walks before the push; it planned 1. ASK pushes will take longer for it. Unchanged: walks that exist only on another build (sync-order, undo-loop, return-add: one-add) are listed in the plan, not run; the nightly covers them. A migration or edge function still runs the smoke set.

The nightly clone is on this dev head for tonight.

## Next
Dan's three-step phone walk on dev:
1. Check off the last item and tap Wrap up at once: the list clears straight away and nothing comes back.
2. Do it again, then switch place at once. Go back: the trip is closed.
3. Do it again and add one of the same items back: it stays.
