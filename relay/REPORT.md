Reported: 2026-11-30 00:45 ET · dev c6e7f54 · main 42f89b4 · re: SPEC_parallel_testing — build Phase 1; propose Phase 2's setup

**Phase 1 is built and proven.** An ordinary exp/one-add push ran smoke + mapped: 9 walks in **5.7 min**, all PASS, against a target of ≤ 20 min. Promotions keep the full set, both views.

**Still parked:** the prod hotfix (138f93c, relay bd49e92) is waiting for Dan's "go"; nothing of it is pushed. Phase 2 below is a plan only: no accounts or households were created.

## Phase 1: what was built (e62385c, on exp/one-add)

**tools/harness/walkmap.json** (the starting map from the spec, completed):
- **Every walk:** its command, builds (one-add / flag-off), views (phone / desktop with their env), Chrome (usual / desktop) and timeout, plus a note where it matters (e.g. see-walk stale, top-band nondeterministic).
- **Smoke:**
  - one-add: one-add, picker-frame, toasts, wagon · phone, results-titles, plus idle-tap when connectivity code changed (by file, or by App.js / useProvisions.js lines).
  - **flag-off (main / hotfixes): one-list-walk, picker-frame, wagon · phone, shop-burst · phone, cold-shop. This is my proposal; the spec names the one-add smoke only.**
- **Full sets:** one-add 32 walk-views, flag-off 25 (both views).
- **File rules covering all 100 non-test src files, plus migrations, edge functions, public/, package files and the harness:**
  - FEEDER, MEALS, CHECK, ASK, CONNECT, SHEETS, LANDSCAPE as in the spec's starting map;
  - categories, photos and gifts, quantity, trips / Wrap up, the version notice, List telemetry / welcome;
  - global code (index, nav, rum, featureFlags, the Supabase clients, household switching, invites) → the full set;
  - tests and docs → no walks.
- **App.js and useProvisions.js are matched per hunk.**
  - The changed lines decide; their context counts only when the changed lines name no area.
  - An import-only hunk counts as covered by the hunks that use those imports.
  - A hunk no rule matches → the full set.
- **A changed walk runs itself.** A harness core change (runwalk, lib, chrome, reset, tier, the map) runs the retry probe; the smoke run exercises the rest.
- **Fail safe:** a file no rule covers → the full set, and the map gets the rule in the same round.

**tools/harness/tier.js:**
- `node tier.js --base <before> --head <after> [--run] [--out report.md] [--base-url <preview>] [--build one-add|flag-off] [--target remote|local]`
- `--full` runs every walk of the build, both views: for a promotion, or when Dan asks for the full set.
- `--run` runs each walk through runwalk.sh from its own reset, with desktop views in the desktop Chrome, then writes the report table.

**runwalk.sh: ONE automatic retry, infra only.**
- **When:** an attempt fails before its first check (no "HH:MM:SS PASS|FAIL" line) with net::ERR_*, a navigation timeout, a browser or session disconnect, or no Chrome on the port.
- **How:** it runs again from a fresh Chrome and reset, labelled "PASS on retry (infra: …)" or "FAIL on retry too".
- **Never retried:** a walk that printed any check.
- **local/retry-probe.js proves it** (spec Verify 3), with no browser:
  - an injected net::ERR_CONNECTION_RESET before a check → PASS on retry, labelled;
  - an injected failed check (even with net::ERR text in it) → FAIL, not retried.

**Dry runs on today's commits:**

| Commit | Selected |
|---|---|
| 27b76d9, the Undo fix | smoke + shop-burst both views + the Undo loop both views |
| bc0c7fd, the wagon | smoke + wagon both views + ask-offline both views |
| 310b12c, removals by person | smoke + others + Ask + cold-shop |
| bc4134d, migration 090 | the full set |
| 42f89b4..138f93c, the hotfix, flag-off | flag-off smoke + sheet-frame both views + the check walks + landscape + Ask |

## The proof: one ordinary exp/one-add push

**The push:** exp/one-add c6e7f54 → dd8fef3; dev c6e7f54 and main 42f89b4 unchanged (ls-remote before and after). Preview main.451584fd.js, build tag dd8fef3. It carried:
- e62385c: the Phase 1 tooling;
- dd8fef3: an ordinary app change, the Home heading CSS now keys on `[data-op-one-add$=":on"]`. That makes the bundle marker reliable again: 0 in a flag-off build, 1 in a flag-on build. Jest passes 1479/1479 with one add off and on.

**What tier.js chose, and why:**

| # | Walk | View | Chrome | Why chosen |
|---|---|---|---|---|
| 1 | one-add | — | usual | smoke; also App.js:11495 → the one-add flag gate |
| 2 | picker-frame | phone | usual | smoke |
| 3 | picker-frame | desktop | desktop | smoke |
| 4 | toasts | — | usual | smoke |
| 5 | wagon | phone | usual | smoke |
| 6 | results-titles | — | usual | smoke |
| 7 | home-card | — | usual | App.js:11495 → Home cards |
| 8 | retry-probe · net and · check | — | usual | harness core changed (runwalk.sh, tier.js, walkmap.json); retry-probe.js itself changed |

Notes: oneAdd.test.js is tests only (Jest); README.md is docs only.

**Results (each walk from its own reset): 9 walks in 5.7 min, 9 PASS, 0 FAIL.**

| Walk | Chrome | Result | Retry | Time |
|---|---|---|---|---|
| one-add | usual | DONE 35/35 | | 0.9 min |
| picker-frame · phone | usual | 8/8 | **PASS on retry (infra: net::ERR_SSL_PROTOCOL_ERROR)**, a real preview SSL blip before the first check | 0.5 min |
| picker-frame · desktop | desktop | 4/4 | | 1.0 min |
| toasts | usual | 14/14 | | 0.9 min |
| wagon · phone | usual | PASS | | 1.3 min |
| results-titles | usual | 9/9 | | 0.6 min |
| home-card | usual | 16/16 | | 0.5 min |
| retry-probe · net | usual | as expected: PASS on retry (infra: net::ERR_CONNECTION_RESET) | | 0 min |
| retry-probe · check | usual | as expected: FAIL, not retried | | 0 min |

**Final reset:** PASS.

**Not done in Phase 1:**
- CLAUDE.md's BUILD step 5 still says "run every step the harness can drive". Per push = smoke + mapped now; the docs change belongs to SESSION END or the design chat.
- featureFlags.js's comment still says a dev bundle must not carry the one-add marker, which hasn't been true since dev turned one add on. Not touched: featureFlags.js maps to the full set.

## Phase 2: proposed setup (for Dan's OK; nothing created)

**1. Test users (Clerk dev instance only).**
- **Accounts:** harness-a, harness-b, harness-c and harness-d, plus **harness-a2** as the second member of house A for others.js's real pair.
- **Emails:** `harness-a+clerk_test@<the domain the dev test account already uses>`. Clerk dev accepts code 424242 for +clerk_test addresses, which handles Device Trust's "Check your email" on a new profile.
- **Passwords:** in Bitwarden only. Locally they are read from the existing gitignored `tools/harness/.env.test.local` (the same pattern as today's test account), keyed `OP_USER_A…D`, `OP_USER_A2`. Never committed, printed, logged or put in a screenshot.
- **Who creates them:** Dan, in the Clerk dev dashboard, or I do it through the app's own sign-up on dev once Dan says so. I'd rather Dan create them and put the passwords in Bitwarden, so the credentials never pass through me.

**2. Four households on dev, made the app's own way.**
- **Created by:** each user signs up and creates "Harness A…D" through onboarding.
- **Seeded by a new local/seed-house.js:**
  - the standing asks Test, Wagon, Kid and Five, with the shelves the Ask walks use;
  - the same staples as today's Cody Test House (38).
- **How it seeds:** only the app's RPCs, as that house's owner. It's idempotent, reads back, and has no SQL and no schema change.
- **House A's pair:** harness-a2 joins through an invite link.
- **tools/harness/houses.json** holds the four household ids plus Cody Test House's. They are ids, not secrets, so the file is committed.

**3. OP_HOUSE and a reset that refuses to stray.**
- local/reset-state.js resets only the house OP_HOUSE names, and only if that house's id is in houses.json.
- Anything else is refused before any write, with a "refused" line (spec Verify 2: a deliberately wrong OP_HOUSE refuses).
- Every walk asserts at start that the signed-in account's active household id is OP_HOUSE's, through lib.assertHouse.

**4. The worker pool (tier.js --workers N, default 4).**
- **Per worker:** its own house, its own phone Chrome (ports 9341–9344, profile-w1…w4) and its own desktop Chrome (ports 9351–9354, profile-desk-w1…w4). Each profile is signed in once as its house's user.
- **At most 4 Chromes run at once:** runwalk starts one per walk.
- **Scheduling:** workers pull walks from one queue, longest first: meal-auto-add, the Undo loops, others, sheet-frame.
- **others.js** always runs on house A (the pair).
- **Report:** one table with house, view, time and result per walk.
- **Final read-back:** all four houses, plus Cody Test House.

**5. Expected time.** Today's one-add full set (32 walk-views) takes about 75 min serially. On 4 workers it should take about 20–25 min. Gating step: idle-tap uses a second Chrome of its own, so it gets a worker slot with ports set aside.

**6. Order once Dan says OK.**
- Dan creates the 5 Clerk dev users and puts them in Bitwarden.
- I then add houses.json, seed-house.js, OP_HOUSE in the reset and the walks, the assertHouse guard, and the tier.js pool.
- Prove it: the full set on 4 workers twice; the wrong-OP_HOUSE refusal; the final read-back on all houses.
- Then retire Cody Test House (spec Phase 2.5).

**7. Risks to watch.**
- Dev Supabase and Clerk rate limits with 4 sessions polling, and the Galley edge function; walks that call it should stay on one worker.
- Walks that read the global catalog are fine: it's shared and read-only to them.
- The others.js rewrite goes away once the pair exists, which is a simpler, truer walk.

**Heads (git ls-remote):** dev c6e7f54, exp/one-add dd8fef3, main 42f89b4.

**Stopped.** Waiting on:
- Dan's "go" for the hotfix;
- Dan's OK for Phase 2's setup.
