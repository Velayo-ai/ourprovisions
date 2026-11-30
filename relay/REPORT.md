Reported: 2026-11-30 00:49 ET · dev c6e7f54 · main 138f93c · re: Hotfix to prod — the desktop sheet fix (01839c5), Part 2 (Dan's "go")

**The desktop sheet fix is live on prod: main 138f93c, main.b175ca8b.js.** On a desktop, the Edit Ask (and New ask) Save is now inside the phone frame. Nothing was written to prod's database.

**Push:** main only; a fast-forward of one commit, 42f89b4 → 138f93c (5 files, +32 / −14, the diff reviewed in Part 1).

| Branch | Before | After |
|---|---|---|
| dev | c6e7f54 | c6e7f54 (unchanged) |
| exp/one-add | dd8fef3 | dd8fef3 (unchanged) |
| main | 42f89b4 | 138f93c |

**Production deployment:** dpl_64ttPsk3WnUgb81dE1nvbd1aGCmN (ourprovisions-3unzvmyqy-dan-valeyos-projects.vercel.app), sha 138f93c, READY. ourprovisions.velayo.ai serves main.b175ca8b.js (it was main.62a9028f.js).

**Bundle markers, old → new:**

| Marker | Old | New |
|---|---|---|
| `--op-frame-h` | 0 | 14 |
| `--op-frame-h: calc(100dvh - 48px)` | 0 | 1 |
| `.ask-editor` `height: var(--op-frame-h, 100dvh)` | 0 | 1 |
| op-ask:on (Ask still on) | 1 | 1 |
| op-one-add:on (one add still off) | 0 | 0 |
| dev build tag (dev-only) | 0 | 0 |
| idle fix (/auth/v1/health) | 1 | 1 |
| Undo fix ("takeBack") | 2 | 2 |

**Signed-out smoke:** a fresh headless profile, read-only, nothing written.
- https://ourprovisions.velayo.ai/#/shop returned 200 and loaded /static/js/main.b175ca8b.js with status 200.
- The hash stayed #/shop, Clerk loaded, signed out, no page errors.
- It showed the designed signed-out welcome (Sign in / Sign up).
- prod-smoke: PASS.

**Rollback target (Instant Rollback, never a redeploy):** dpl_EsjL79W4avnHfgLDhR1Dg8dKivhs, main 42f89b4, main.62a9028f.js.

**History note, for the next promotion.** main = dev's history minus the one-add work, plus this cherry-pick (138f93c = 42f89b4 + 01839c5).
- 138f93c is not in dev's history: main and dev differ by design (tree-identity promotions).
- dev already holds the same change as 01839c5. origin/main, origin/dev and origin/exp/one-add each have the same 18 `op-frame-h` lines in src and the frame-sized .ask-editor.
- So the next tree-identity promotion from dev still contains this fix.
- The range check for that promotion should confirm `op-frame-h` is in dev's tree, so a later dev revert can't silently drop it from prod.

**Owed:** Dan's signed-in prod check on a desktop: Edit an Ask, and Save is visible and clickable at the bottom of the frame.

**Still open (unchanged):**
- the shop-burst Undo-all miss (blocks one add's prod promotion);
- the others.js arrival flake;
- landscape-tip's unverified desktop steps;
- Phase 2 of parallel testing, waiting for Dan's OK (relay c9aedbe).

**Stopped.**
