Reported: 2026-12-25 23:58 ET · dev d8425fd · main a15a8b7 · re: look-and-feel, SPEC_category_estimates G10 (spec e889ebe)

**G10 is pushed to dev (d8425fd), without asking, under the look-and-feel rules.** Build green; 675 tests related to the changed files green. No walks. The filed spec copy is replaced with e889ebe's. G7 to G9 passed on Dan's phone.

- New category and Edit category: the price is an ordinary bordered field, same text size and height as the name's, about a third of the card wide, "$" at its start, "4" in grey.
- "About how much is one item?" is a small Lato label, the size of the line under the name.
- The name field was 15.2 px at the normal text size, which makes iOS zoom. With the price field shown, both are now 16 px or more.
- Saving is unchanged.
- Looked at in a still picture of the card at 350 px, normal and largest text: "9999.99" fits.
