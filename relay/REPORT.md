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

## Post-push walks — dev 9a26986 · 2026-12-23 09:48 ET · 14 PASS, 2 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (16), against dev, both views** · build events · target remote · f50643a..9a26986 · 4 workers
Why: after the push: fixed forward on dev, never blocking
Quarantined (walkmap quarantine): household-events-walk:phone (post-push, still runs), household-events-walk:desktop (post-push, still runs)
Simulated keyboard (not evidence for look and feel — Dan's phone): sheet-keyboard, list-scroll:phone
Mapped on other builds (the nightly covers them): --build one-add: feeder-rail, rail-swipe, aisle-sheet, rail-desktop, return-add, search-rank, view-filter, home-card, week-card, new-meal, meal-sections, polish:phone, polish:desktop, meal-confirm-timing, landscape-tip:phone, landscape-tip:desktop · --build calm: calm-home, calm-front-door · --build flag-off: app-wide, empty-state, rotation, top-band, verify-walk
Covers 24 commits (f50643a..9a26986): 9a26986, cf09beb, 80fcd23, 48f2bc2, eec4f7d, 00a171c, 5201e2f, 30731bf, 4fe35bc, b8a7a48, 9cca402, 1b538b6, b41db5a, 729be6f, 070a2c4, d585174, 03dbe06, c94339c, 4eccb7a, 526932b, a03b244, e490af5, 046844d, eea9fbe
Changed files (25): docs/specs/active/SPEC_home_calm.md, docs/specs/built/SPEC_nav_helm.md, src/App.js, src/HomeCalm.test.js, src/hooks/useProvisions.js, src/index.js, src/lib/events.js, src/lib/featureFlags.js, src/lib/homeCalm.js, src/lib/homeCalm.test.js, src/lib/lettering.js, src/lib/lettering.test.js, src/lib/oneAdd.test.js, src/lib/preRum.js, tools/harness/local/budget-goal.js, tools/harness/local/calm-front-door.js, tools/harness/local/calm-home.js, tools/harness/local/home-card.js, tools/harness/local/landscape-tip.js, tools/harness/local/meal-auto-add.js, tools/harness/local/rest.js, tools/harness/local/week-card.js, tools/harness/nightly/nightly.sh, tools/harness/tier.js, tools/harness/walkmap.json
Notes: docs/specs/active/SPEC_home_calm.md: docs (Jest); docs/specs/built/SPEC_nav_helm.md: docs (Jest); src/App.js:32 imports only; src/App.js:6881 imports only; src/App.js: 31 hunk(s) by line rules; src/HomeCalm.test.js: tests (Jest); src/hooks/useProvisions.js: 5 hunk(s) by line rules; src/lib/homeCalm.test.js: tests (Jest); src/lib/lettering.test.js: tests (Jest); src/lib/oneAdd.test.js: tests (Jest); tools/harness/local/budget-goal.js: harness (Jest); tools/harness/local/calm-front-door.js: harness (Jest); tools/harness/local/calm-home.js: harness (Jest); tools/harness/local/home-card.js: harness (Jest); tools/harness/local/landscape-tip.js: harness (Jest); tools/harness/local/meal-auto-add.js: harness (Jest); tools/harness/local/rest.js: harness (Jest); tools/harness/local/week-card.js: harness (Jest); tools/harness/nightly/nightly.sh: harness (Jest); tools/harness/tier.js: harness (Jest); tools/harness/walkmap.json: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | household-events-walk | phone | usual | src/App.js:79 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:1483 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:1501 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:1880 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:12945 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:15089 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/lib/events.js — Events (slices 1 and 2) |
| 2 | household-events-walk | desktop | desktop | src/App.js:79 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:1483 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:1501 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:1880 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:12945 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/App.js:15089 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14)<br>src/lib/events.js — Events (slices 1 and 2) |
| 3 | meal-head | — | usual | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 4 | item-head | — | usual | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 5 | sheet-keyboard | — | usual | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 6 | list-scroll | phone | usual | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 7 | header-top | phone | usual | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 8 | header-top | desktop | desktop | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 9 | checkoff-jump | phone | usual | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 10 | checkoff-jump | desktop | desktop | src/App.js:79 → sheets / modals / the desktop frame<br>src/App.js:8972 → sheets / modals / the desktop frame<br>src/App.js:9310 → sheets / modals / the desktop frame |
| 11 | meal-auto-add | — | usual | src/App.js:1694 → Plan / meals / board<br>src/App.js:1728 → Plan / meals / board<br>src/App.js:1790 → Plan / meals / board<br>src/App.js:2300 → Plan / meals / board<br>src/App.js:8972 → Plan / meals / board<br>src/App.js:11640 → Plan / meals / board<br>src/App.js:12945 → Plan / meals / board |
| 12 | wagon | desktop | desktop | src/App.js:11879 → Ask |
| 13 | ask-offline | phone | usual | src/App.js:11879 → Ask |
| 14 | ask-offline | desktop | desktop | src/App.js:11879 → Ask |
| 15 | events-walk | phone | usual | src/lib/events.js — Events (slices 1 and 2) |
| 16 | events-walk | desktop | desktop | src/lib/events.js — Events (slices 1 and 2) |

- dev serves 9a26986 (static/js/main.a8203b6f.js)

**Ran 16 walks in 28.8 min on 4 workers (their summed walk time 58.0 min) — 14 PASS, 2 FAIL.** The whole run: 29.7 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| household-events-walk · phone | w1 · Harness A | usual | FAIL (quarantined) | 103/118 FAIL |  |  | 10.7 min |
| household-events-walk · desktop | w1 · Harness A | desktop | FAIL (quarantined) | 103/118 FAIL |  |  | 11.3 min |
| meal-head | w4 · Harness D | usual | PASS | 10/10 ALL PASS |  | ok | 0.4 min |
| item-head | w4 · Harness D | usual | PASS | 10/10 ALL PASS |  | ok | 0.5 min |
| sheet-keyboard | w3 · Harness C | usual | PASS | [simulated keyboard] 89/89 ALL PASS |  | ok | 1.2 min |
| list-scroll · phone | w4 · Harness D | usual | PASS | [simulated keyboard] 18/18 ALL PASS |  |  | 2.2 min |
| header-top · phone | w3 · Harness C | usual | PASS | 23/23 ALL PASS |  |  | 1.7 min |
| header-top · desktop | w2 · Harness B | desktop | PASS | 24/24 ALL PASS |  |  | 1.7 min |
| checkoff-jump · phone | w4 · Harness D | usual | PASS | 15/15 ALL PASS |  |  | 4.6 min |
| checkoff-jump · desktop | w3 · Harness C | desktop | PASS | 15/15 ALL PASS |  |  | 4.5 min |
| meal-auto-add | w2 · Harness B | usual | PASS | 33/33 ALL PASS |  | ok | 4.9 min |
| wagon · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 1.4 min |
| ask-offline · phone | w3 · Harness C | usual | PASS | 31/31 PASS |  | ok | 4.4 min |
| ask-offline · desktop | w4 · Harness D | desktop | PASS | 31/31 PASS |  | ok | 4.3 min |
| events-walk · phone | w2 · Harness B | usual | FAIL | 49/52 FAIL |  |  | 2.3 min |
| events-walk · desktop | w2 · Harness B | desktop | FAIL | 50/52 FAIL |  |  | 2.2 min |

Waits with no baseline for remote events (not judged for speed; `--baseline`): meal-head:phone .meals-feeder.open, item-head:phone .item-picker.open, sheet-keyboard:phone .item-picker.open, sheet-keyboard:phone .meals-feeder.open, meal-auto-add:phone .meals-feeder.open, meal-auto-add:phone .item-picker.open, meal-auto-add:phone .item-picker .item-search-field input, meal-auto-add:phone L326 toast ^Added, meal-auto-add:phone L345 toast ^Added, meal-auto-add:phone L367 toast ^We already have, meal-auto-add:phone .rv-edit, wagon:desktop .item-picker.open, wagon:desktop .ask-finale, ask-offline:phone .item-picker.open, ask-offline:phone L201, ask-offline:phone L377, ask-offline:desktop .item-picker.open, ask-offline:desktop L201, ask-offline:desktop L377

**Final read-back (a reset per house):**

- w1 · 14:42:05 reset: FAIL  net::ERR_SSL_PROTOCOL_ERROR at https://dev.ourprovisions.velayo.ai/#/home
- w2 · 14:45:07 reset: FAIL  net::ERR_SSL_PROTOCOL_ERROR at https://dev.ourprovisions.velayo.ai/#/home
- w3 · 14:48:16 reset: PASS  Harness C 8a80f811… at dev.ourprovisions.velayo.ai — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w4 · 14:48:26 reset: PASS  Harness D 83258dab… at dev.ourprovisions.velayo.ai — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38

In quarantine (walkmap.json): household-events-walk since 2026-12-22
