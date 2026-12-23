Reported: 2026-12-23 09:21 ET · dev 9a26986 · main e5a98c8 · re: Dan: calm Home passed his walk; three changes on exp/calm-home, then merge to dev (flag on for dev, off for production), only if green

Pushed to dev without asking (verdict PUSH). Calm Home is on dev; Production is unchanged.

## The three changes: exp/calm-home 48f2bc2, then a8f025b (walk fix)

1. **"All set." ends in a text action.** "+ Add items" (the outline) is now "Add items →", in the `calm-link` style that "Open list →" uses.
   - On deck tonight is untouched.
   - A new household keeps its filled "+ Add items".
   - The list that isn't known yet after its 4 s hold keeps the outline.
2. **The wordmark with no header photo is at full opacity.**
   - `wordmarkLook(…, { photo })`: on calm, no photo gives 1 and a photo gives 0.8.
   - The banner and the settings preview both follow it.
   - With the flag off, nothing changes.
3. **Every label → headline gap is now Shopping list's,** measured to where the headline's text starts: 6 px + 0.125 em.
   - Each headline adds its half-leading difference to its margin: calm-title 6 px + 0.025 em, deck-title 6 px + 0.05 em.
   - So the gap holds at every text size.

**Spec:** SPEC_home_calm gains Amendment 4 and its Verify section. Table D and the spacing row are updated in place.

**Walks updated:**
- calm-front-door: All set → "Add items →", reading the `::after` text.
- calm-home: the no-photo wordmark at opacity 1, an ink-gap check at Default, XL and XXL (each within 0.5 px of Shopping list's), and the spacing table at 6 / 6.6 / 7.1.
- home-card: All set expects the text action.

## Green before the merge

**The calm set on the merged head cf09beb** (local calm build main.a31372b9.js, which has `op-calm-home:on`):
- Jest: 2048 with calm off and 2048 with calm on.
- Walks:

| walk | result |
|---|---|
| calm-home | 76/76 |
| budget-goal | 38/38 |
| meal-auto-add | 33/33 |
| landscape-tip | 12/12 |
| week-card | 6/6 |
| calm-front-door | 20/21 at first; after the walk fix, 21/21 |
| home-card | 5/6 at first; after the walk fix, 9/9 |

- **The two reds were the walks, not the app.** home-card still expected the outline. calm-front-door expected `" →"`, but the CSS has a no-break space before the arrow. The app gave exactly the new design both times. Both walks were fixed and rerun on the same build.

**Dev pre-push on 9a26986** (local events build, calm off):
- Jest: 2048 in each of 4 modes.
- Walks: 14/14 (smoke + closest). VERDICT: PUSH.

## The flag

- **New Vercel entry:** REACT_APP_FEATURE_CALM_HOME=on, Preview, git branch `dev` (id 5423qe3H1kJg7CIG).
- **Existing entries:** the exp/calm-home entry (BQEAmHyJ…) stays. There is no Production entry.
- **Dev deployment** dpl_FAatwsnmkFn6eLkkFTDmcWqfHnqB: the bundle main.a8203b6f.js has `op-calm-home:on` and 9a26986's sha.

## Production has no calm Home

- **Live prod** (main e5a98c8, main.4118c012.js): 0 `op-calm-home`, 0 `calm-label`. Calm code isn't on main at all.
- **A local build of 9a26986 with Production's flags** (Ask, One add, Events and Where bar on; calm unset), main.9692b11a.js: 0 `op-calm-home:on`. As a control, `op-ask:on`, `op-one-add:on` and `op-events:on` each appear once.
- **When calm reaches main:** it stays off until a Production entry exists. That's Dan's go.

## Other notes

- **Merge conflict:** only walkmap.json. full.events keeps trip-records, and full.calm is added.
- **featureFlags.js:** the comment now says on for dev, and a prod bundle must not carry the marker.
- **Post-push:** 16 mapped walks against dev, with calm on there; they append below.

**Owed:** Dan's phone look at calm Home on dev.
