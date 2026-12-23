Reported: 2026-12-23 01:53 ET · dev bab382d · main e5a98c8 · re: part 1, calm Home type sizes, with Dan's headline growth 0.45 · prompt 2a13191

**Part 1 is done.** It was built yesterday (b41db5a, walk 1b538b6); today Dan raised the headline growth from 0.35 to 0.45 and nothing else changed.

- **Commits:** exp/calm-home 9cca402 (the change, its Jest pin, the walk's expected size) and b8a7a48 (the spec's measured line). Pushed.
- **Headline sizes:** Default 22 px, XL 26.5, XXL 29.4. The Lato line under a headline at XXL is 26.25, an action 25.6.
- **Cap height of "H" at XXL:** headline 21.1 px against Lato 18.9 (it was 20.0 at growth 0.35). At XL 19.0 against 16.0; at Default 15.8 against 11.8.
- **Unchanged:** the greeting (30, growth 0.2), the labels (Ballpoint 20, growth 0.35), the wordmark (26), Lato.
- **Tests:** Jest calm on, HomeCalm + lettering + homeCalm 53/53. The full suite passed 2006/2006 both ways at 0.35, and only the pinned headline value changed. calm-home walk on a local calm build (main.52daf8dd.js): 68/68.
- **Wrapping:** at XXL "11 things to get, all in budget." now takes two lines, within its two-line limit.
- **Screenshots:** the artifact "Calm Home at 390, round 3 type sizes" is updated: new household and all in budget at Default, XL and XXL; the rest at Default and XXL.

**Phone walk for Dan (exp/calm-home preview):**
1. Text size XXL: each headline reads larger than the grey line under it.
2. Default: the greeting is the largest line, above the 26 px wordmark.
3. XL: the list line, Holiday dinner and the dinner's name are one size.
