Reported: 2026-12-15 11:26 ET · dev b2369da · main 67d8019 · re: Dan 2026-12-15 — New meal and New item: same pinned-head fix, a walk each that fails on the old build · prompt badb8ef

**On dev, check it.** dev 1c10209 → b2369da (81b188e, 41a79dc, 26cb4bf, b2369da) on Dan's go; dpl_8MJRuQhS3TGE5nMc5SR1VKzJNSCf, main.2441bebe.js served on dev (markers: op-pinned-head, sheet-head, "sheet-body more-asks", no self-scrolling 0.88 sheet left; flags one-add/events on). Nothing to main.

**Fixed the same way (pinned head: ✕ + title in .sheet-head with full padding, .sheet-body the one scroller, opens at its top):**
- **New meal** (and Edit meal, the same sheet) — the h2 moves above the sr-only verb spans; the Galley's scrollIntoView now moves the body.
- **New item.**
- **More asks / the "Ask…" chooser** — the third sheet built the same way (found on the check; only scrolls with many asks): MoreAsksSheet renders .sheet-head + .sheet-body. Jest only, no walk (the test house would need many asks).
- Not affected: the 440 px sheets and the places sheet (no ✕ inside a scroller); Wrap up doesn't scroll itself on a phone.

**Walks (new: meal-head, item-head — local/sheet-head.js, phone, touch swipes to the body's end; mapped one-add, full one-add set, SHEETS group with vf-head):**
| walk | 1c10209 (old) | 26cb4bf (fix) |
|---|---|---|
| meal-head (390×560) | FAIL 6/10 — ✕ 42 → −670 px, title 62 → −650, ✕ not on top, tap doesn't close | PASS 10/10 |
| item-head (390×440) | FAIL 7/10 — ✕ 34 → −30 px, title 54 → −10, ✕ not on top | PASS 10/10 |
item-head first ran at 390×560, where New item (≈450 px) doesn't overflow, so it failed on "nothing to scroll" instead of the bug; b2369da runs it at 440 (about what's left over a phone keyboard), rerun on both builds above.

**Checks before the push:** Jest 1722/1722 × 3 modes (plain, ONE_ADD, EVENTS+ONE_ADD+ASK) on 26cb4bf; harness Jest 1722/1722 on b2369da. tier.js incubate plan 1c10209..26cb4bf, local builds, house lock: One add 15/15 (meal-auto-add, week-card, new-meal, meal-sections, home-card, polish ×2, meal-confirm-timing, sheet-frame phone + desktop, picker-frame ×2, vf-head, meal-head, item-head); Events 11/11 (list-scroll, header-top ×2, checkoff-jump ×2, wagon ×2, ask-offline ×2, events-walk, household-events-walk). No retries.

**Dan's phone:** New meal (scroll down with the Galley and fields: ✕/title stay; the Galley keyboard flow), New item (with the keyboard up), Ask… with several asks; View & filter and the aisle icons from the earlier push.
