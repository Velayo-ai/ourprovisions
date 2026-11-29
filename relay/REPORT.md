Reported: 2026-11-29 17:27 ET · dev b442419 · main e93b265 · re: Fixes-only promotion dev → prod, Part 1 (read only; stopped for Dan's go)

**Part 1 is done and nothing was changed. Ready for your "go".** main and prod are untouched. Nothing from exp/one-add is included.

**Range, prod → dev head.** e93b265 is a tree-identity commit, so the range starts at the dev commit it copies. Its tree is 4f7eecaf…, which is exactly dev 01593b3's tree. That gives 11 commits from 01593b3 to b442419, all of them expected:

- **App fixes:**
  - 1c9e548: the frame fix (ItemSearchView desktop-frame CSS).
  - bc0c7fd: the wagon fix (AskRun pointer capture, with a test).
  - 5385071: the idle fix (canReach / canActNow, the picker's 4 gates, addMealToList opts).
  - 27b76d9: the Undo fix (shopCheck motionTap, with a test).
- **Harness only:** 6343ed0, c25b3b8, bd92504, 511ad1d, b442419. These only touch tools/harness/. 5385071 and 27b76d9 also carry harness files.
- **Docs:** 36d197b (the 11-27 SESSION END, already on prod's base side), plus Dan's 73706dd and 258f646 from the MacBook.
- **Nothing else.** No file outside src/, tools/harness/ or docs/. No changes to package.json, the lockfile, public/ or vercel.json.

**Prod's database needs nothing.**
- No migration or .sql file is in the range.
- No `.rpc(` or `.from(` line was added or removed in src.
- The changed code only calls the same RPCs and tables prod's client already calls.
- supabase-prod-readonly is connected, on ref parpauldmbetptkmdwbd (sysid 7606130613603586966). Dev was read through the linked CLI (zxwtxjjmssykhqrghouf, sysid 7642734024280108049).

**Object read-back, prod against dev.** For functions I compared the body md5 (CR stripped), SECURITY DEFINER, search_path and ACL. For tables I compared RLS on/forced, relacl, a policy md5 with the policy count, and a column md5.

- **Functions:** all 8 match: adjust_list_item_quantity, insert_custom_catalog_item, remove_list_item, add_meal_to_list, get_list_items_for_household, resolve_store, archive_trip_items, close_cycle. Every one is SECURITY DEFINER.
- **Tables:** RLS, ACL and policies match on all 7: list_items, list_item_events, provision_cycles, shopping_sessions, user_hidden_items, meal_ingredients, catalog_items. list_item_events stays `authenticated=ar`.
- **One pre-existing drift, not from this range:** `catalog_items.price_hint` is `numeric(10,2)` on prod and plain `numeric` on dev. Every other column matches. Nothing in the range touches price_hint, so it doesn't block this promotion. It's flagged for a later decision.
- **Prod's migration ledger can't be read with this role.** list_migrations returns [] and supabase_migrations isn't visible. Dev's ledger tops out at 089. The object read-back above is the evidence instead.

**Prod "Other" check, for the later experiment promotion.** Counts are live custom items (is_global = false, deleted_at null) with category exactly "Other", in live households.
- 2 of prod's 33 live households have any.
  - Household A: 4 items, 0 of them on the list now.
  - Household B: 3 items, 1 of them on the list now.
- No case or spelling variants of "Other" exist, and no such items sit outside a household. 7 items in all.

**Build.** I built dev b442419 (tree 4507b656…) in a clean worktree with CI=true npm run build. It compiled successfully with no warnings.

**Jest.** 1371/1371 with Ask off and 1371/1371 with Ask on (87 suites each).

**Instant Rollback target** is prod's current production deployment, confirmed with Vercel:
- dpl_4w4EHbkyGryjpzcQF1T8JaW34V7j (ourprovisions-j3q6l5n3y-dan-valeyos-projects.vercel.app);
- main e93b265, serving main.ab743abc.js on ourprovisions.velayo.ai;
- state READY, and Vercel marks it a rollback candidate.

**Heads (git ls-remote):** dev b442419, main e93b265.

**Stopped.** Part 2 waits for Dan's "go": the tree-identity promotion commit, push main only, the bundle markers, and a signed-out smoke test.
