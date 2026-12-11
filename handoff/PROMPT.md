Prompt: Promote Events to prod: 093–097, then the code with Events off, then the Production flag on

**Guard:** your last relay report should be `6589953` (re: the nightly gap, dev `256fe81`) or later. If dev has moved since, say so before starting.

Dan walked Events on dev 2026-12-11 with two phones. All of these passed: the countdown card, merged rows, the details sheet (tap / swipe / Remove / Undo), the guest view, invite join, and "Show on <host>'s list" Never → Always → Automatically with a date change. **Ruled 12-11: Events are free for everyone during the preview;** licensing (tiers + event allowances) arrives with the mobile app launch. No pricing code ships now.

Incubate mode applies: **the full set runs before any promotion**, on the exact commit, plus the deployed-build checks.

## Order (stop and report if any step fails; ask Dan before every prod write)
1. **The exact commit.** Main = dev's tree, with `b5f289e` riding with it. Show Dan the main..dev log and the tree diff. Say how main gets there: a fast-forward isn't possible after the 12-09 cherry-picks. Run the **full set** (every build, both views) on that commit.
2. **093 → 097 on prod**, in order, through the CLI. Before each one, confirm the project ref is `parpauldmbetptkmdwbd`. Set up a backup path first.
   - Read back each migration **by object**: tables, columns, functions by `pg_get_functiondef`, and RLS policies.
   - **Grants must be exact:** no PUBLIC or anon execute that dev doesn't have.
   - Prod has no Events code yet, so the migrations must be inert for today's app. Say how you proved that.
3. **The code to prod with Events OFF.** Leave Production `REACT_APP_FEATURE_EVENTS` unset or off, and leave every other Production flag unchanged.
   - Deployed-build checks: the bundle, no Events UI, and the flag-off walks against prod.
   - Record this deployment id: **it's the rollback.**
4. **The Production flag on** (its own Vercel entry). Redeploy, and confirm the served bundle carries Events.
   - Run the event walks against prod with test households only, never Dan's family's real places.
5. **Prove the rollback.** Instant Rollback to step 3's deployment, confirm Events is gone and today's app works, then go forward again. Ask Dan before each of the two moves.
6. **Report** with:
   - main's sha
   - the deployment ids for steps 3 and 4, and their bundles
   - each migration's read-back
   - the rollback proof

   **Dan's iPhone walk on prod** closes it.
