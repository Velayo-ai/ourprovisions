Reported: 2026-12-25 22:57 ET · dev f8c65e0 · main a15a8b7 · re: 107 on dev and the category price field · prompt 1a72368

**107 is on dev only, the read-back matches the file, and the field is pushed to dev (f8c65e0).** Nothing on prod; 106 applied nowhere.

Read-back (dev, ledger 20261226035012 `107_category_typical_price`):
- database 7642734024280108049 (dev)
- column `typical_price` numeric(10,2), nullable; check > 0 and < 10000
- table grants: authenticated = SELECT only; policies: household_categories_select only
- set-price function: authenticated = EXECUTE, SECURITY DEFINER, search_path empty, body md5 ca3f9c44b089c02071f471764447eab0 (= file)
- create / delete / rename functions unchanged (same md5 before and after); 0 categories priced
- proofs 46/46 before (rolled back) and 46/46 after

Built (SPEC_category_estimates section 5): "About how much is one item?" on New category and Edit category, only when prices are on. The household's figure replaces the $4 guess in the estimate.
Decisions: with prices off the sheet still says "Rename category"; New category opened while naming an item in a meal has no price field ($4, per spec); Undo of a delete restores the price; on a database without 107 the app reads names only and hides the field.
Checks: build, lint, tests for the changed files green. No walks (look-and-feel rules).

**Promotion order: 107 must be on prod before any app build that reads typical_price.** 105 likewise before the trip total.
