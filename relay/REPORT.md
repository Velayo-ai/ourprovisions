Reported: 2026-12-22 09:55 ET · dev bab382d · main 0597c8a · re: PROMPT — Calm Home, round 3: money in words, and the first family news (2026-12-22) · prompt ad59504

# Calm Home round 3: A and C built on exp/calm-home; B reported, not built (it needs a database change)

**Where:** exp/calm-home only (03dbe06 → 729be6f). Nothing went to dev or main. No migration, no RPC.
- d585174: SPEC_home_calm Amendment 2. Dan's principle is at its top, then A and C, then B with the Step 0 findings.
- 070a2c4: the app. A (money in words) and C1 ("DEC 27").
- 729be6f: the calm-home walk for round 3.

**Preview:** dpl_k4hk2DTyrbwoPbpotNUzc6sT9h6T (ourprovisions-i036zygj0-dan-valeyos-projects.vercel.app), branch exp/calm-home. Its status is in the note at the end.

## A. The shopping list says one thing (built)
- There is one line under "Shopping list": Newsreader 22 px in the normal text colour, 6 px under the label, then "Open list →".
- Removed: round 2's headline ("For {event}…", "…and N more."), the quiet count line, and the budget line on Home. Also removed: their code (`calmListHeadline`, `eventName`, `calmBudgetLine`), their CSS and their tests.
- `lib/homeCalm` `calmListLine` checks in the prompt's order, and the first match wins. It uses the All-view figures and judges "over" to the cent, as `lib/budgetLine` does:
  - Prices off, or no goal: "17 things to get."
  - More than 10% over: "…, over budget."
  - Over by up to and including 10%: "…, slightly over budget."
  - Every item priced, at or under the goal: "…, all in budget."
  - Anything else: "17 things to get."
- There is no "$" and no over colour anywhere on Home. The List and its budget line are unchanged; the walk confirms the List still shows "~$45 of $150".
- **1 to 3 items:** `calmOpenNames` names them newest first, with the same endings ("Apples and carrots, all in budget.").
  - A catalog name goes lower case after the first word.
  - An item someone typed keeps its casing. "Typed" means a household's own catalog row, `is_global = false` in catalogMap.
  - The names are masked in replay. Nothing was added to CHROME_ALLOW_LIST.
- "All 17 in the cart" and "Let's build our list." keep their words.

## B. The first family news (NOT built: it needs a database change)
Step 0 answered the prompt's two questions:
1. **Reading: yes, today's RLS allows it.**
   - `shopping_sessions` `sessions_select_household` = `is_member_of(household_id) AND deleted_at IS NULL`.
   - `provision_cycles_select` = `is_member_of(household_id)`.
   - `stores_select` = `deleted_at IS NULL`.
   - `authenticated` holds SELECT on all three.
2. **Telling a wrap-up from an expired or abandoned session: no.**
   - Both paths only set `ended_at`. The expiry path is `endSessionRow`; the wrap-up path writes the same column.
   - `close_cycle` records neither the user nor the session.
   - Matching `ended_at` to the cycle's `closed_at` fails in two cases: an offline wrap-up (`ended_at` is the tap time) and a second shopper's wrap-up (it closes the next cycle).
   - On dev in the last 30 days, 1,163 of 3,096 ended sessions ended within 60 s of a cycle close.
   - "Nothing in the cart" can't be told without counts, which B must not read.
   - The testing mark exists: `reality_answer = 'testing'`.

What B needs: a wrap-up marker on `shopping_sessions`, set only by the wrap-up path. For example `ended_reason` ('wrap' | 'expired' | 'abandoned') or `wrapped_at`, plus a had-cart flag. That is a migration and a write path, so it's your call. Once it exists, the line itself is small: one component, read on the existing slow poll.

Side finding (nothing changed): `authenticated` holds column UPDATE on `shopping_sessions.reality_answer` and other columns. Migration 059's comment says "Clients hold no UPDATE on these columns". `sessions_update_own` limits this to the user's own rows.

## C. Two small ones (built)
1. At the largest text size, "DEC 27" stays together on one line (a no-break space in `calmEventDateLine`). The walk measures it at XXL: the event's date wraps to two lines, but the month and day share one line box.
2. The round 1 and 2 checks still hold.
   - Every text action keeps a 44 px tap height, and no two tap areas overlap.
   - The spacing table passes, with A's 6 px: 28/6/12/20/21/6/20/21/4/6/12.
   - **Clearance at 390×844** (photo, an event, a meal, prices on): dinner's "Ingredients are on the list" sits **119 px above the nav**, with no news line because B isn't built.
   - Estimate with the news line: about 39 px more height for one line (20 + about 23 + 24, minus today's 28), so about **80 px clear**. Two lines would leave about 57 px clear.

## Tests
- **Jest:** 2005/2005 with calm on (plus Events, one add, Ask), and 2005/2005 with calm off. ESLint is clean.
  - Every row of A is covered, including exactly 10% over, 10% plus one cent, prices off while over, a goal with some items unpriced, no goal (null, 0, empty), and 1, 2 and 3 items.
  - Also covered: a typed name's casing, and no "$" for any cost and priced mix.
- **Flag off, Home is today's:** the flag-off Jest proofs pass (no calm prop gives today's cards, eyebrows and no labels; all calm code sits behind the flag).
- **calm-home walk** on a local calm build of 729be6f's app (house B, under the house lock): **44/44**.
  - Prices off: "11 things to get."
  - All in budget: "11 things to get, all in budget."
  - Slightly over ($42 goal): "11 things to get, slightly over budget."
  - Over ($25): "11 things to get, over budget."
  - A goal with one item unpriced: "11 things to get."
  - Meal only: "8 things to get, all in budget."
  - 14 items: "14 things to get, all in budget."
  - 2 items: "Apples and carrots, all in budget."
  - In every state: no "$" and no over colour on Home; the List keeps its figure; the event pill doesn't change Home.
  - **The helm:** round 3 made Home shorter. At XXL the date still can't leave the screen, so the helm rightly stays full (the spec's rule, checked). With "Change of plan?" open, Home is tall enough, and the helm compacts and comes back.
- **Not run:** the two-person walk and the news-line screenshots, because B isn't built.

**Screenshots** at 390 and XXL: all in budget, slightly over, prices off, 2 items, plus the rest of round 2's set. They are in the artifact "Calm Home at 390, round 3": https://claude.ai/artifact/3DKMKGVsPFVU374L6kHJWL

## Phone walk (exp/calm-home preview, a few minutes)
1. Home with a goal and every item priced: one line, "N things to get, all in budget.", with no figure under it. Does it read calm?
2. On the List, lower the goal a little below the total, then back on Home: "slightly over budget", same ink.
3. Profile → Show prices off: the line drops its budget words.
4. Leave 2 items: "Apples and carrots, all in budget." Check that the casing reads right.
5. Largest text size, with an event coming: "DEC 27" stays together.

**Still owed before calm reaches dev:**
- A calm build in tier.js.
- Calm-aware home-card, week-card, landscape-tip and budget-goal walks.
- Map calm-home.js, src/lib/homeCalm.js and src/lib/lettering.js in walkmap.json.

**Preview note:** dpl_k4hk2DTyrbwoPbpotNUzc6sT9h6T is READY (index serves main.9574c655.js). The branch-scoped Preview variables are unchanged since round 2 (CALM_HOME BQEAmHyJ…, ONE_ADD xwSSol2Q…). This round I didn't count the bundle's `op-calm-home:on` marker. The walk ran on a local build of the same tree.
