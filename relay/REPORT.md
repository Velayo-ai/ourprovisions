Reported: 2026-12-26 00:17 ET · dev b62a9fb · main a15a8b7 · re: look-and-feel, SPEC_calm_list L4 and SPEC_category_estimates G2 (spec b6ec0e4)

**No price on any row of Our list; pushed to dev (b62a9fb), without asking, under the look-and-feel rules.** Build green; 1,308 tests green (the changed files and every test that reads them). No walks. Both filed spec copies are replaced with b6ec0e4's.

- Only Aisles still drew a price, for home, event and merged rows. A-Z and In cart had none already.
- Every price still counts in the estimate at the top. The x3 stays. Edit item is unchanged.
- Removed: the row cost's function, style and tests, and the "may a row show it" flag in the price rule.
- No saved price was changed, and the cleanup is skipped.

Owed at "settled": the budget-goal walk still looks for a row price.
