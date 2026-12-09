Reported: 2026-12-09 13:29 ET · dev 8775335 · main 79a8701 · re: prod set · prompt 712506b, part 1

# Prod set LIVE ON PROD: main 79a8701 (check-off still, land at the top, the "where am I" bar ON)

## What shipped (main da5c329 → 79a8701, fast-forward, cherry-picks with -x; dev never merged; no migration)

| main | from dev | what |
|---|---|---|
| dd2b0fa | cc78f57 | Land at the top (all users) |
| b2c5692 | 42ac4bb | The "where am I" bar (behind REACT_APP_FEATURE_WHERE_BAR), **adapted: no Events code** (below) |
| 719dc74 | 3bbb712 | A check-off keeps the List still (all users) |
| 1093973 | c18d683 | Harness: header-top walk (events-walk.js not brought; walkmap entries brought with the walk) |
| 8b74402 | 1fca329 | Harness: checkoff-jump walk (Playwright; README: the WebKit install note only) |
| 0e759ad | 8775335 | Harness: others pins the pair's active place |
| 79a8701 | 692647f | Harness: two walks see the bar (new, see Close mode; on dev locally, rides the next dev push) |

- **Left out: b5f289e.** It conflicts on openEvent / the event dates, which is Events code. That matches the prompt's "only if it applies with no Events code".
- **Same as dev:** cc78f57, 3bbb712 and 8775335 have the same patch-id as on dev.
- **The where-bar adaptation:** 42ac4bb differs from dev only in its Events parts:
  - **Dropped:** the `headerHostName` span, the `.op-where-host` CSS, and the host part of the aria-label. Prod has no events, so the bar never says "at <host>".
  - **Kept:** featureFlags gets the WHERE_BAR block only, and the app root gets `data-op-where-bar` only.
  - The commit message records this.
- **Additions:** the set adds 0 `.rpc(` / `.from(` calls and no migration.

## The 092 correction
- The c18d683 report said "prod is at 091". **That was wrong.** Prod has been at 092 since 2026-12-06 (the security fix).
- Prod has none of 093–097, and nothing in this set needs them.
- The read-only MCP's `list_migrations` comes back empty for prod, because prod's migrations were applied in the SQL editor. The 092 fact therefore rests on the 12-06 record.

## Vercel (on Dan's yes)
- **New Production entry** `REACT_APP_FEATURE_WHERE_BAR` = on, id **SVg93O8q2YUOG2pV**, target production only. It was created before the push.
- **Read-back** (names, targets and comments only, never decrypted):
  - WHERE_BAR: SVg93O8q… (production) and lqGfxm8C… (preview + development). lqGfxm8C… was not edited.
  - ONE_ADD production SU0wdhYn… and ASK production DUS4ySH8…: unchanged.
  - EVENTS: preview + development only (q0kr8r2c…). No Production entry.

## Deployed build
- **Deployment:** dpl_49ZYMyR848sia8xAPZx4oDNwj9Wz, READY, target production. Aliased to ourprovisions.velayo.ai, ourprovisions.vercel.app and the git-main alias.
- **Served bundle** `main.bc1548b8.js`, marker counts:

| marker | count |
|---|---|
| `79a8701` | 1 |
| `op-where-bar:on` | 1 |
| `op-where-bar:off` | 0 |
| `op-one-add:on` | 1 |
| `op-ask:on` | 1 |
| the check-off guard (minified `n.top>=r.bottom`) | 1 |
| `op-where-host` | 0 |
| **`op-events`** | **0** |

- **Why `op-events` is 0, not `op-events:off`:** main has no Events code at all, so the `data-op-events` attribute doesn't exist on prod. The marker the prompt asked for can't appear. Its absence is the stronger proof: there is no Events code to switch on.
- **Signed-out smoke:** a fresh headless profile that never signed in, one page load. No prod credentials and no harness account.
  - 200; the bundle main.bc1548b8.js; the sign-in screen.
  - 0 console, page or request errors.
  - 21 RUM spans, environment `production`, version `79a8701`.
  - The profile was deleted afterwards.

## Close mode (before the push)
- **What ran:**
  - local builds of 0e759ad with prod's flags and the bar ON: one add on (main.c5552f34.js) and flag off (main.85289f0e.js);
  - both views, the set's own harness;
  - Jest 1522/1522 for both flags (and 1522/1522 on 79a8701).

| build | first run | after labelled reruns / the 692647f fix |
|---|---|---|
| one add on | 39/42 | 42/42 |
| flag off | 28/30 | 30/30 |

- **checkoff-jump:** 15/15 in both views, on both builds.
- **header-top phone:** 13/13 (one add) and 15/15 (flag off).

**The five failures, labelled reruns, and their causes:**

1. **meal-auto-add 28/31 and others 1/2.** These were worktree faults, not app faults. The worktree's fresh pair profile failed sign-in (null `Clerk.user.id`). **Rerun** from the dev clone's harness (the walk files are identical): meal-auto-add 31/31, others 20/20.
2. **header-top desktop 13/14 and 15/16. A walk bug.**
   - Its media check ran on a blank tab. The desktop Chrome applies pointer and hover only after a navigation.
   - It failed the same way on a no-bar build.
   - **Fixed in 692647f** (navigate first, as `lib.applyView` does). Now 14/14 (one add) and 16/16 (flag off).
3. **offline-walk 58/60, then 57/60 on the rerun. The bar covered the tap.**
   - It failed only with the bar on: 60/60 on a no-bar build.
   - A click scrolled to the header's light landed on the bar, fixed over the top 32 px, before its observer hid the bar.
   - A person taps what they see, so this is a harness reach-through, not an app fault.
   - **Fixed in 692647f** (scroll to the top, wait for the bar to go, then tap). Now 60/60 twice.

## Rollback
- **Everything:** Vercel Instant Rollback to **dpl_AnFSRk7TWV9axgSefBFaU8tRbDHW** (main da5c329, `main.807b7e53.js`). Never a redeploy of an old commit.
- **Only the bar:** set Production entry SVg93O8q… to off (or delete it), then redeploy current main. The check-off fix and land-at-top stay.

## Dan's prod phone check (ourprovisions.velayo.ai, hard refresh first)
1. With things already in the cart, check items off mid-List. The List holds still: the row stays put through its hold and nothing slides down to the tray.
2. Switch tabs (Home / Plan / List) and switch place. Each lands with the header in view. A quick glance away keeps your place.
3. Scroll the List until the header is gone. The slim bar appears with the place's name. A tap on it brings the header back.

Part 2 (E23 + E25 on dev) is under way; its report follows separately.
