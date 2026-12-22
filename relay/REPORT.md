Reported: 2026-12-22 10:45 ET · dev bab382d · main 0597c8a · re: Dan "Dont wait": same-day gate for dev bab382d

# Same-day gate: dev bab382d is GREEN. It counts as GATE-ELIGIBLE for this promotion only.

- **Events, built locally from bab382d** (nightly clone, both views, 4 workers): **19 PASS, 0 FAIL**. Jest passes with Events off (1953/1953) and on (1953/1953).
  - household-events-walk (quarantined) passed 119/119 in both views.
  - Last night's red was a setup miss: the clone was missing CLERK_DEV_SECRET_KEY, now added.
- **One add and flag-off:** green on this same head in the 02:30 nightly. Not rerun.
- **Live dev site** (dev.ourprovisions.velayo.ai, serving main.8404f96c.js = bab382d), the Events set in both views: **19 PASS, 0 FAIL**.
- Started 15:00Z, done 15:45Z.

**Prod now:** main 0597c8a (its tree = dev b0424fc), dpl_HBPf7UbUzXmoNjBkJUWirhvXr5P7.
**Rollback:** Vercel Instant Rollback to dpl_HBPf7UbUzXmoNjBkJUWirhvXr5P7. Never a redeploy of an old commit.

## What ships (b0424fc → bab382d; app files: 16, +1067 / −375)
**Fixes from Dan's phone (12-20/21):**
- Money fields bring up the number pad (decimal). The price fields are cents entry.
- The budget goal shows its cents.
- New place opens in the compact top card.
- Every sheet's backdrop covers the whole screen with the keyboard up.
- After New category closes over New item, the Item field scrolls back into view.

**The budget line (SPEC_budget_line, prompt e22ce5d):**
- The List: one quiet budget line under the header. The banner, the empty strip and the Trip Total go.
- The Budget sheet ("Shopping budget"): coverage, the cart split, and the goal field, which takes focus. It says "No prices yet" when nothing is priced.
- List rows: one quiet price, with the subtotal beside the ×3. Money is no longer gold.
- Swipe the line left to hide prices & budget, with Undo.
- All done: one money line.

**Home:** the budget bar, its text and its divider leave today's Home (Dan's budget walk). Calm Home is NOT in this: it lives only on exp/calm-home.

**Not app code:** tier.js fast-dev, the walkmap (household-events-walk quarantined), the nightly, CLAUDE.md, docs.

**No migrations.** Prod's ledger already has 100 + 101; dev adds none. No new env flags. The Ask, Events, One add and WHERE_BAR entries are unchanged.

## Stages (each asks Dan)
1. Read-only: the diff above (done).
2. Migrations: none.
3. main = a commit of bab382d^{tree} on 0597c8a, pushed fast-forward. Run `git diff origin/main..<new>` before the push.
4. Deployed checks: production READY on the new main, the bundle carries bab382d's markers, a signed-out headless load. Then the relay report.

Waiting for Dan's go on Stage 3 (push main).
