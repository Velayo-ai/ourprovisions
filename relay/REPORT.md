Reported: 2026-11-29 21:02 ET · dev 9e1bde4 · main 42f89b4 · re: Experiment → dev with deleted_by, Part 2 (Dan's "go", Wrap up isn't a removal first)

**One add is on dev: dev 9e1bde4, main.279cc91c.js, op-one-add:on on dev.ourprovisions.velayo.ai. main and prod are untouched (42f89b4 / main.62a9028f.js). The full set on deployed dev passed except one-list-walk, which tests the flag-off List one add replaces (details below). The shop-burst Undo-all miss stays OPEN and still blocks one add's prod promotion.**

## First: Wrap up isn't a removal (091, a75d356, dev only)

**The column:** list_items.deleted_via, 'remove' or 'wrap_up'. Null while a row is live; rows removed before 091 aren't backfilled.

**How a row gets 'wrap_up':** archive_trip_items' two archiving updates write deleted_via = 'wrap_up'. Its signature, definer status, search_path and ACL are unchanged. The stamp trigger keeps 'wrap_up' only from a writer that isn't a client role (authenticated / anon); anything else becomes 'remove'. A revive clears both columns. deleted_by is still stamped on the rows a Wrap up drops.

**The read:** get_list_removals adds `deleted_via is distinct from 'wrap_up'`. So the arrival line and the live ghost never name a Wrap up. No client change was needed.

**Found by the fixture before any apply:**
- **A real bug: the stamp function was SECURITY DEFINER.** Inside a definer function current_user is always the owner, so a client PATCH could have claimed 'wrap_up'. It is now SECURITY INVOKER; get_current_user_id stays definer, and authenticated can execute it.
- **My first fixture kept too few rows**, so later checks ran against rows the Wrap up had already archived. Fixed.
- **My first mechanism** was a transaction-local setting raised by archive_trip_items. It was replaced before any apply by the row's own write. I first blamed that design for a failing check, but the failure was the fixture error above. The header now says so.

**Apply on dev:** through the CLI linked to zxwtxjjmssykhqrghouf. A parse check first, then a canary wanting 6 checks failed with "091 fixture: 5 checks passed, want 6", then the real run.

**Read back by object:**

| Object | Result |
|---|---|
| deleted_via column | text, nullable |
| deleted_via check constraint | present |
| trigger | on |
| list_items_stamp_deleted_by | cc6224af… · invoker · no ACL |
| archive_trip_items | 97590587… · authenticated=EXECUTE (unchanged) |
| get_list_removals | 33190616… · authenticated=EXECUTE |
| The three bodies | equal the file's |
| list_items ACL, RLS and 4 policies | unchanged |
| remove / adjust / get_list_items bodies | unchanged |

**Ledger:** 20261130010625 091_list_items_deleted_via.

**091_rollback.sql** puts back 090's three bodies verbatim (md5-checked) and drops the column.

**Prod order:** 090, then 091, before the one-add client. Nothing is on prod.

**others.js (9e1bde4), 20/20** on the exp preview and 20/20 on deployed dev. The new Wrap-up checks:
- "Paige" wraps up dropping Tomatoes while the observer watches: Tomatoes leaves with no ghost.
- The server stamps it deleted_via 'wrap_up' with deleted_by set.
- "Paige" wraps up dropping Rice while the observer is away: no line on return.
- get_list_removals has neither item.
- Tomatoes and Rice are in the Paige rewrite, so if the server had returned them, the observer would have named Paige.

## 6. Merge exp/one-add into dev: a fast-forward, no squash

**Push:** dev only, b442419 → 9e1bde4, 81 commits. main read 42f89b4 before and after.

**Jest on that tree:** 1479/1479 with one add off and 1479/1479 with it on (Ask on).

**exp/one-add on the remote stays at 310b12c.** It lacks 091 and the Wrap-up harness commit, which went straight to dev.

## 7. The flag, for dev only

**The new variable:** REACT_APP_FEATURE_ONE_ADD=on, Preview target, git branch dev, id SBk4YEdnKXbWhI5d. I created it before the dev push so that build picked it up.

**Production has no ONE_ADD variable** (checked in the full env listing). The exp/one-add Preview variable (x08tEfcVPK2VH3Yc) is kept for now; it can go.

## 8. Builds

**Dev:** dpl_GgcxKmpVrmJvA6W7V5HwPLwwxDBz is READY at 9e1bde4. dev.ourprovisions.velayo.ai serves main.279cc91c.js.

| Marker | Dev | Prod (main.62a9028f.js) |
|---|---|---|
| op-one-add:on | 3 | 0 |
| op-ask:on | 1 | 1 |
| get_list_removals | 1 | 0 |
| build tag 9e1bde4 | present | — |

**Prod is unchanged:** main.62a9028f.js, last-modified 22:46:57 UTC.

**Marker caveat, to fix before one add's prod promotion.** Two of the three "op-one-add:on" hits are CSS attribute selectors in App.js (`.app-root[data-op-one-add="op-one-add:on"]`, from d356962). They ship in every build, flag on or off. featureFlags.js still says the literal can only appear in a flag-on bundle. A flag-off dev build shows 2, so a "no op-one-add:on on prod" check would falsely fail once this code reaches main. The check has to count 3, not "any".

## 9. Full set on deployed dev, every walk from a reset; every shop-burst run teed to a full log

| Walk | Result |
|---|---|
| rail-desktop | 12/12 |
| rail-swipe | 10/10 |
| view-filter | 18/18 |
| home-card | 16/16 |
| landscape-tip | 13/13 |
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 31/31 |
| feeder-rail | 17/17 |
| done-count | 7/7 |
| week-card | 6/6 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |
| toasts | 14/14 |
| others | 20/20 |
| wagon · phone | PASS |
| wagon · desktop | PASS |
| ask-offline · phone | 31/31 |
| ask-offline · desktop | 31/31 |
| shop-burst · phone | PASS |
| shop-burst · desktop | PASS |
| Undo-all loop ×10 · phone | PASS, 0 misses |
| Undo-all loop ×10 · desktop | PASS, 0 misses |
| idle-tap | 5/5 |
| picker-frame | 12/12 |
| cold-shop | 4/4 |

**one-list-walk: FAIL on deployed dev, with no pass/fail line.** It checks the flag-off List that one add replaces: the Helm with Browse, the quick picker, the empty-List guide and the welcome. The one-add walks above cover the replacements.

- **The flag-off build is unchanged:** a local flag-off build of dev's tree (9e1bde4, main.f42826e0.js) passes one-list-walk 77/80. The 3 misses are the RUM span checks, which need the deployed build's token; that's the walk's known local result.
- **To decide:** one-list-walk needs a flag-off target from now on (prod's tree locally, or a branch preview), or splitting along the flag.

**Test house:** the final reset reads back PASS on dev.

**Still OPEN:** the shop-burst Undo-all miss, 1 in this round's first preview set, unreproduced since. It blocks one add's prod promotion. Every shop-burst run now tees its full log.

**Heads (git ls-remote):**
- before: dev b442419, main 42f89b4;
- after: dev 9e1bde4, main 42f89b4, exp/one-add 310b12c.

**Stopped here for Part 2.** Next: Dan's desktop Edit Ask footer bug, reported mid-run.
