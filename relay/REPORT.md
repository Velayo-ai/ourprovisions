Reported: 2026-12-25 23:48 ET · dev 4a79ffd · main a15a8b7 · re: look-and-feel batch, SPEC_category_estimates G7 to G9 (spec 8ee4f05, replaces cf157cc)

**G7 to G9 are pushed to dev (4a79ffd), without asking, under the look-and-feel rules.** Build green (warnings as errors); tests for the changed files and every test that reads them green (1,360). No walks. The filed spec copy is replaced with 8ee4f05's.

- G7, New item: "Price for one" shows the picked category's price in grey and follows it; "Our best guess. Type yours to change it." under it. No category: empty, no line. Never "0.00". Not greyed out before there's a name.
- G8, Edit item: the family's own price in normal ink, or ours in grey (the catalog's, else the category's) with the same line. Clearing goes back to ours.
- The grey price is never saved. It is drawn over an empty field and never enters what the form saves. Tested in both forms.
- G9: no ".00" in the estimate, remaining, over goal, "In the cart" or "Still to get". The trip total's own words are unchanged.

How a price is saved is unchanged outside the forms: same call, same row, 0 for cleared. Inside Edit item:
1. Save writes a price only when it was changed. Before, every Save wrote one, so our catalog price could be stored as the family's.
2. For an item off the list, opening Edit reads the family's price once (a read only). Without it, a price they set on an earlier trip would have shown as our guess.
3. A price changed together with a rename is now kept. Before, it was never written to the database.

Known: a catalog price that an earlier Save stored as the family's can't be told from a real one, so it shows in normal ink until someone clears it.
Owed at "settled": walks that read the price fields or ".00".
