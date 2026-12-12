Reported: 2026-12-12 10:54 ET · dev 7d252d8 · main 3edb12f · re: Promote Events to prod, step 3: the code to prod with Events OFF · prompt bffaf4a

## Step 3 done: main 3edb12f is live on prod with Events OFF. Step 4 not started.

**Before the push:**
- 3edb12f's one parent is 79a8701 = origin/main: a fast-forward of one commit, no force (79a8701..3edb12f).
- Production variable names (no values), unchanged before and after: REACT_APP_FEATURE_ASK, REACT_APP_FEATURE_ONE_ADD, REACT_APP_FEATURE_WHERE_BAR, REACT_APP_DEPLOY_ENV, REACT_APP_RUM_TOKEN, REACT_APP_CLERK_PUBLISHABLE_KEY, REACT_APP_SUPABASE_URL, REACT_APP_SUPABASE_ANON_KEY. REACT_APP_FEATURE_EVENTS: only its Preview + Development entry (q0kr8r2c…), so unset for Production. No variable changed.
- Step 3's own rollback: dpl_49ZYMyR848sia8xAPZx4oDNwj9Wz (main 79a8701, bundle main.bc1548b8.js), Instant Rollback candidate.

**The deployment: dpl_AUscJqyVET9Lie1MduHvZGrX3CeP** (3edb12f, READY, production), served on ourprovisions.velayo.ai from 15:53:36 UTC as **main.5dd146c2.js**. This is the rollback for step 4.

**Deployed-build checks:**
- Bundle env: no REACT_APP_FEATURE_EVENTS key at all (Events off); ASK, ONE_ADD, WHERE_BAR "on" as before; the Supabase URL is prod's (parpauldmbetptkmdwbd).
- Markers: op-events:on 0; op-ask:on, op-one-add:on, op-where-bar:on 1 each. The Events code ships inert (its strings are in the bundle; its flag is constant off).
- Signed-out smoke, fresh headless Chrome on the domain: HTTP 200, main.5dd146c2.js, .app-root carries data-op-ask / data-op-one-add / data-op-where-bar and NO data-op-events, 0 Events elements, the sign-in screen ("HOME PLAN LIST … SIGN IN SIGN UP"), 0 page or console errors.

**Not done, and why: the flag-off walks against prod.** The harness signs in only as dev's test accounts and is built never to touch prod (README); prod has no test households. Same as the 11-24 promotion: prod is covered by the bundle read-back plus Dan's walk. The flag-off and one-add full sets passed on this exact tree locally (30/30, 42/42). Step 4's "event walks against prod with test households only" has the same gap: it needs a prod test household (Dan's decision how).

Next: step 4, the Production Events flag on (its own Vercel entry) and a redeploy, on Dan's go.
