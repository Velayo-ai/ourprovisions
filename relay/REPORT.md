Reported: 2026-12-26 14:48 ET · dev b55f8dd · main f864c15 · re: Dan's SESSION END, 2026-12-26 (design handoff 0614459)

# SESSION END done: handoff merged, dev still until the nightly ends

- **Merged:** 0614459, carrying d93a60e and c5c1393. All three are marked consumed in SESSION_LOG. The docs commit b55f8dd is on dev.
- **Log:** one new top entry combines the promotion chat's with Claude Code's work. The two earlier entries are kept word for word below it.
- **Roadmap:** NOW is the money round to prod. f864c15 is in DONE. The new order, the 2.0 and 3.0 moves and 19 decisions are in (the two "Pills are filters only" rows became one). The old NOW block is in docs/archive/.
- **Architecture:** the handoff's block is in. The 14-day window is replaced by E22 as amended, noting that prod still has the old rule.
- **SPEC_events:** E24 (pills are filters only, the move to All) and E25 (newest adder, no line when unknown) are updated.
- **Checks:** Jest 2,380 passed. The post-push walks on live dev aed5598 passed: calm-home 79/79, swipe-undo 60/60, ask-offline 31/31 (phone), checkoff-jump 15/15 (phone).
- **Tonight:** the nightly clone is on b55f8dd; the run is set for 02:30 on 2026-12-27. Nothing goes to dev until it ends.
