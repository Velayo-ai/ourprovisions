Reported: 2026-12-18 02:06 ET · dev 12ebb69 · main 5271d0d · re: refuse a built-in's raw name or on-screen label as a custom category (migration 101)

# Migration 101: built-in labels refused, applied on dev, NOT PUSHED

Three local commits sit on origin/dev 0d0c996. Main (5271d0d) and prod are untouched. The prod copy of 101 is written but not applied.

## What changed
- **09dd210, migration 101.**
  - is_standard_category now also matches "bakery & bread", trimmed and ignoring case. Bakery is the only built-in whose on-screen label differs from its raw name (CATEGORY_LABEL). Other was already refused.
  - Create, rename, the trigger and the check constraint all follow from that.
  - delete_household_category now maps a label move target to the raw name: "Bakery & Bread" lands the items in "Bakery". Without this, the wider check would have set the moved items' category to null.
  - The check constraint is dropped and added again, so every saved row is validated. The preflight stops if a saved name is a label.
  - Files: the prod copy (preflight on prod's system id only, not applied), 101_rollback.sql (100's bodies, copied from the file) and 101_proofs.sql.
- **b9a5af0, client.** isBuiltInCategoryName (raw names, labels and Other) refuses a built-in name in create and rename before any call. The name never flashes into the list, and the line shows off grid too. The line is the existing "That's one of the built-in categories."; the server's refusal maps to the same line.
- **12ebb69, harness.** categories-persist gains row 9b: "bakery & BREAD" is refused, with the line, no new row, and nothing saved on the server.

## Database (dev)
- **Step 0 (read-only):** no saved row or item named "Bakery & Bread" on dev or prod. Households' own names such as "Breads" and "Bread & Desserts" stay custom.
- **Parse check:** rolled back, with 100's bodies read back afterwards.
- **Proofs:** 101_proofs with the body spliced in, 34/34. Against 100 alone, 22/34, so the proofs bite.
- **Applied:** 2026-12-18 05:57 UTC, house lock held. Ledger 20261218055733 101_builtin_category_labels.
- **Read-back:** is_standard_category is granted to nobody, md5 0ff5a20f…. delete_household_category is authenticated=EXECUTE only, SECURITY DEFINER, search_path "", md5 0652e978…. Both match the file. The constraint is validated, the table grants are still authenticated=SELECT, and no saved name is a built-in.
- **After the apply:** 101_proofs 34/34, and 100_proofs still 53/53.

## Tests
- **Jest**, four modes: 1772/1772 each. Five new checks: the label in any case, own names allowed, the client's set pinned exactly to 101's SQL list, the wiring order (the check comes before canReach and before the RPC), and the server line.
- **ESLint** clean on the changed files. All three builds passed with CI=true.
- **Full set**, local builds at 12ebb69, both views, house lock held:
  - **events:** 17/17 PASS, categories-persist 28/28 including 9b.
  - **one-add:** 48/49 first time. meal-confirm-timing failed one step: on the +400 ms slow network, the bulk card's toast took 8139 ms against 600 ms. Its labelled rerun passed 13/13. It passed in the last round, and 101 doesn't touch the meal path.
  - **flag-off:** 30/30 PASS.
  - The final resets all PASS.

## Open
- **MealSheet's own new-category field** files the new item under whatever is typed, with no check. Typed "Bakery & Bread" (or "dairy" in lower case), the item's category is that text. The server won't save it as a household category, but the client list would show it as a separate own aisle, because only "🍞 Bakery & Bread" is mapped back to Bakery. This was there before 101. A fix would map a typed built-in name or label to its raw name. Not done.
- **Prod:** 100's prod copy, then 101's, both on Dan's yes. The next migration is 102.

## Push
`git log origin/dev..dev`: 09dd210, b9a5af0, 12ebb69. Waiting for Dan's yes to push dev.
