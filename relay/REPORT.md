Reported: 2026-12-26 00:38 ET · dev 9c02a24 · main a15a8b7 · re: G11 and G12, the estimate on from the start (SPEC_category_estimates, cd39df4)

**On dev, `9c02a24`.** Nothing on prod, nothing in the database.

- **On from the start (G11).** A new phone starts on. A phone with a saved choice turns on once with this build; a marker on the phone records it, and after that the person's choice is kept. (`src/lib/showEstimate.js`)
- **The words (G12).** Preferences: "Show estimate & goal", "About what your list will cost". The goal sheet: "Hide estimate & goal". Its message: "Estimate & goal hidden. Turn them back on in Preferences."
- The filed spec is replaced with the one at `cd39df4`.

**Checked:** the build, and 1,123 tests in every file that reads the app's code, including a new phone, a phone saved as off, and one turned off again after this build. No walks: the full test (prompt 987f5ce) covers it, and the walks that expect prices to start off will turn them off themselves.
