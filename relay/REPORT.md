Reported: 2026-12-22 13:36 ET · dev bab382d · main e5a98c8 · re: Dan's round 3 addition, type sizes on calm Home (exp/calm-home 1b538b6)

**Calm Home type sizes: built on exp/calm-home (b41db5a app, 1b538b6 walk), pushed.**
- Preview: dpl_GYLAhZvB3VZQrWTmSaBhgMnd7MTa, READY, main.0bbfd2c0.js.
- Screenshots: artifact "Calm Home at 390, round 3 type sizes", updated.

**The changes:**
- Greeting: 30 px, growth 0.2 (was 34, 0.4).
- Every headline (the list line, the event, the dinner, "What sounds good?", "Let's build our list."): 22 px, growth 0.35 (was 22–26, 0.5).
- Hand labels: Ballpoint 20, Print 22.6, Journal 23.5, Plain 19.1 (the same proportion), growth 0.35.
- Calm wordmark: 26 px.
- Lato text: unchanged.

**Measured sizes (px):**

| Line | Default | XL | XXL |
|---|---|---|---|
| Greeting | 30 | 32.7 | 34.5 |
| Headline | 22 | 25.47 | 27.78 |
| Label | 20 | 23.15 | 25.25 |
| Largest Lato line or action under a headline | 16 | 21.76 | 26.25 |

- The greeting is the largest line on Home at every size; the wordmark is 26.

**Cap height, ink of "H" (px):**

| Size | Headline | Lato under it |
|---|---|---|
| Default | 15.8 | 11.8 |
| XL | 18.3 | 16.0 |
| XXL | 20.0 | 18.9 |

- At XXL the rule holds by font size and by ink, but only by about 1 px of cap height. By eye, "Ingredients are on the list" and "3 things to get" read about as large as the headlines. Dan's call: keep it, or raise the headline growth (0.45 gives 29.4 px, cap ≈ 21.2).

**Checks:**
- Jest: 2006/2006 with calm on (with Events, one add, Ask) and 2006/2006 with calm off. ESLint clean.
- calm-home walk on a local calm build: 68/68. The type checks run at Default, XL and XXL in new and both.
- One walk fix: this Home is now too short at 844 to scroll the date off, even at XXL with "Change of plan?" open (253 px of scroll, 298 needed). The Helm's compaction is now tested at 390×667, where it passes: full, then compact at y 299, then full again. The Helm code didn't change.

**Side effects:**
- The Preferences Lettering chooser follows the labels (Ballpoint 21 → 18 px).
- The household's "small" wordmark (28 px) is now larger than calm's "large" (26 px).
