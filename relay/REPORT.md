Reported: 2026-11-29 17:48 ET · dev b442419 · main 42f89b4 · re: Fixes-only promotion dev → prod, Part 2 (Dan's "go")

**Four fixes are live on prod: main 42f89b4, main.62a9028f.js. Client only; nothing was written to prod's database.** The signed-in prod walk is yours.

**7. Promotion commit**
- 42f89b4 is a commit-tree of dev^{tree} with parent origin/main (e93b265).
- Its tree is 4507b656…, the same as dev b442419's. `git diff 42f89b4 b442419` is empty.
- What main gains in the app: 10 src files, +197/−16. These are the frame, wagon, idle and Undo fixes.
- I pushed main only.
  - Before: dev b442419, main e93b265.
  - After: dev b442419, main 42f89b4.
  - Fast-forward; dev didn't move.

**8. Vercel production**
- dpl_EsjL79W4avnHfgLDhR1Dg8dKivhs (ourprovisions-6szvoeujo-dan-valeyos-projects.vercel.app), sha 42f89b4.
- Its state is READY with no alias error. It's aliased to ourprovisions.velayo.ai.
- asset-manifest on the domain: main.62a9028f.js (was main.ab743abc.js). The CSS (main.d190ab8a.css) and chunk 453 are unchanged.

Bundle markers, counting matches in the new bundle against the old one (main.ab743abc.js, fetched from its own deployment URL):

| Fix | Marker | Old | New |
|---|---|---|---|
| Idle | `/auth/v1/health` (the probe) | 0 | 1 |
| Idle | `mode:"no-cors"` | 0 | 1 |
| Idle | `canReach` | 0 | 2 |
| Wagon | `onLostPointerCapture` | 0 | 1 |
| Wagon | `setPointerCapture` | 6 | 8 |
| Undo | `"takeBack"`, motionTap's minified body (`"mark"!==e.phase&&"pending"!==t?"ignore":"takeBack"`) | 0 | 2 |
| Frame | `top: 24px !important; bottom: 24px !important` | 0 | 1 |
| Frame | `(hover: hover) and (pointer: fine)` | 1 | 2 |
| Ask still on | `op-ask:on` | 1 | 1 |
| Ask still on | `op-ask:off` | 0 | 0 |
| Dev build tag absent | `dev ·` | 0 | 0 |

**9. Signed-out smoke on prod.** It ran in a fresh headless Chrome profile at phone size. Nothing was tapped or typed, nothing was written, and the profile was deleted afterwards.
- https://ourprovisions.velayo.ai/#/shop returned 200 and loaded /static/js/main.62a9028f.js with status 200.
- The hash stayed #/shop, #root rendered, Clerk loaded, the session was signed out, and there were no page errors.
- The screen showed the signed-out welcome: "OurProvisions · Your household's living grocery list · SIGN IN · SIGN UP", with the nav HOME PLAN BROWSE LIST. That's the designed signed-out view (D4).
- prod-smoke: PASS.

**10. Rollback target (Instant Rollback, never a redeploy):** dpl_4w4EHbkyGryjpzcQF1T8JaW34V7j.
- That's ourprovisions-j3q6l5n3y-dan-valeyos-projects.vercel.app: main e93b265, main.ab743abc.js.
- Vercel marks it as a rollback candidate.

**Owed:**
- Dan's signed-in prod walk, covering:
  - the List picker after the phone sits idle (first tap adds);
  - Undo all after a burst of checks;
  - the Ask wagon drag on a desktop;
  - the + Add picker staying inside the desktop frame.
- The `catalog_items.price_hint` type drift (prod numeric(10,2) against dev plain numeric) is unchanged, and the call is Dan's.
- There's no SESSION END and no docs commit for this promotion yet.

**Stopped.**
