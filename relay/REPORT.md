Reported: 2026-12-16 09:35 ET · dev 5866476 · main 5271d0d · re: Empty-aisle icon: the real emoji at 40% instead of the solid silhouette (Dan, pasted; no spec, Jest only)

**Empty-aisle icon fix: on dev 5866476. Prod (5271d0d) is unchanged.**

- In Add to our list, an empty aisle's header now draws its real emoji (categoryGlyph, e.g. 📦) at opacity 0.4.
  - The name stays #8A5F3A.
  - The text-shadow silhouette, which read as a brown hexagon on Dan's phone, is gone.
  - AisleHead takes the aisle's glyph and puts it in its own span (`.pick-aisle-glyph`), for empty aisles only.
  - Aisles with items, and the meal headings, are unchanged.
- **Jest:** 1745/1745 in all three modes (flag-off, one-add, events). The aisleIcons check now pins the 40% emoji and refuses the silhouette.
- **ESLint:** nothing new. The one warning, on line 52 of aisleIcons.test.js, predates this change.
- **Pushed dev** 0be51dc → 5866476, one commit, after the range check.
- **Dev preview bundle:** main.3db4e0f8.js. pick-aisle-glyph ×2; silhouette ×0.
- **No walks**, as asked. The phone check is Dan's. Prod gets this at the next promotion.
