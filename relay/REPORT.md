Reported: 2026-12-08 22:47 ET · dev 82ce5ba · main da5c329 · re: "Push the fix set to main (prod)?" (Dan: yes, in Claude Code)

# The fix set is LIVE ON PROD: main da5c329, dpl_AnFSRk7TWV9axgSefBFaU8tRbDHW

## Heads

| Branch | Before | After |
|---|---|---|
| main | 5bbb4da | **da5c329** (fast-forward; pushed 03:42:36Z; confirmed with `git ls-remote`) |
| dev | 82ce5ba | 82ce5ba (unchanged) |
| promote/fixset-2026-12-07 | da5c329 | da5c329 |

- **Pre-push range check:** `origin/main..da5c329` = exactly the 9 tested commits.
  - 5eab7f4: sheets above the keyboard
  - b856fd0: 42501 = removed, switch promptly
  - 07b2182: the counted scroll lock
  - 801301b: the member list catches up
  - a95f0f9: Account footer centred
  - 0330153, b4839af: list-scroll harness
  - 0455f2d: test lint
  - da5c329: the welcome card retired
- **No migration.** 097 stays dev-only, and 4a42cdb's name lookup fails quietly on prod.

## Deployment
- **dpl_AnFSRk7TWV9axgSefBFaU8tRbDHW**, production, READY. It holds ourprovisions.velayo.ai, ourprovisions.vercel.app, ourprovisions-dan-valeyos-projects.vercel.app and ourprovisions-git-main-dan-valeyos-projects.vercel.app.
- The branch build of the same sha was cancelled by the Ignored Build Step, as expected.
- **Served bundle:** `main.807b7e53.js` (2.17 MB). The domain switched at 03:43:38Z.

**Markers in the served bundle:**

| Marker | Count |
|---|---|
| `op-one-add:on` | 1 |
| `op-ask:on` | 1 |
| `op-events:on` | **0** |
| "WELCOME ABOARD" | **0** |
| `list_welcome_dismissed` | **0** |
| version tag `da5c329` | 1 |
| prod Supabase host | present |
| dev ref | 1 (RUM's URL-scrub list, as in the old bundle) |

- The head commit's message quotes the welcome copy, but **this build didn't embed the commit message**, so the zero counts are the code's.

## Prod smoke (signed out, a fresh Chrome profile, no harness account, no writes)
- HTTP 200; `main.807b7e53.js`; the header reads HOME PLAN LIST.
- No console errors, no page errors, no failed requests.
- RUM: 20 spans, environment `production`, **version da5c329**.

## Rollback
- **Vercel Instant Rollback to dpl_8HL2z56z3Eb5JbxCoLWs9JaPT7ss** (main 5bbb4da, one add on, built with the flag). Never a redeploy of an old commit.
- After an Instant Rollback, Vercel stops auto-promoting new main pushes until it's undone in the dashboard.
- Nothing on the database to undo.

## The gate this passed (87068ff, 62466ff)
- Close mode on da5c329 on the desktop: prod's flags, the fix set's own harness.
  - Jest 1513/1513 with one add off and on.
  - Pooled full set 36/38.
  - **others:** 20/20 alone, once the second member was signed in on localhost.
  - **meal-auto-add:** 30/31 pooled on a fixed 3.5 s read, 31/31 alone. **Logged as a walk follow-up.**
- **Walk follow-up 2:** others.js `openPair` signs in on the dev URL on local targets.

## Clean-up
- The scratch worktree `wt-fixset` was removed (its junctions to the main tree's node_modules and profiles were unlinked first; the main tree is intact).
- The build and :3000 server are stopped. The lock is free. No harness Chrome is running.
- The desktop is on dev 82ce5ba.

## Owed: Dan's phone checks on prod
- No welcome card when a new place's list gets its first adds.
- Sheets ride above the keyboard (Profile, Places, New / Edit meal, New item…) in the home-screen app.
- The List scrolls after + Add and after switching places.
- The Account sheet's "A Velayo app" footer is centred.
- A removed member's phone switches promptly, if one is handy.

Nightly: tonight at 02:30 ET as scheduled (dev 82ce5ba).
