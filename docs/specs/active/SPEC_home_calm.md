# SPEC_home_calm.md — Home, the calm direction: one restyle, three voices, a Lettering setting

**Status:** Designed 2026-12-19 in the design chat. An experiment, not a ruling. Not built.
**Scope:** OurProvisions · Home tab (restyle only) · Settings › Preferences (one new row) · fonts
**Mockup of record:** Claude Design canvas "OurProvisions home — calm direction" — https://claude.ai/artifact/UfFz7bnjgsyZwbywFk4BXn
(artboards *Home — refined*, *Home — new household*, *Label font options*, *Preferences — Display*; the home artboard's Tweaks switch the label font, the functional font and the photo).
**Builds on:** `SPEC_home_v1_essentials.md` (D1 the four essentials, D7 the budget gate), `SPEC_galley_home_hero.md` (first-run state), `SPEC_wordmark_earned_our.md` (the earned *Our*), `SPEC_global_text_size` (the device-local knob this mirrors), `SPEC_events` (the event row).
**Does not change:** any data, any RPC, any migration, any arithmetic. Every number Home shows is one it shows today.

---

## Why

Dan's evening session, 2026-12-19, started from a "whiteboard" home concept and ended with a design language. Compared side by side with dev `5b4f1ba` (same household, same data), today's Home is right in content and wrong in feel:

- Each section sits in a tinted rounded **card**; the screen reads as assembled boxes, not a place.
- Actions are **brown outline pills** ("Open list"), so colour says nothing about what is tappable.
- "Eating out instead" is plain dark text: neither an action nor a status.
- The heavy wordmark is the loudest thing on screen, louder than the greeting.
- Content runs to the nav bar with no breathing room.

The calm version keeps every element and its data and changes how they sit.

> **Design directions recorded tonight (for DECISIONS, to validate with families, not settled rules):**
> - *Technology should give people a break from technology.*
> - *Intelligence should be felt through its usefulness, not announced through its presence.*
> - *Enough personality to feel human, enough restraint to let the family's personality show.*

---

## Decisions (Dan, 2026-12-19)

**C1. Three voices, three typefaces. Each has one job.**

| Voice | Typeface | Used for |
|---|---|---|
| The things in your life | **Newsreader** (Google Fonts, OFL) | greeting, counts ("17 things to get"), meal names, event names |
| The app's working voice | **Lato** (already loaded) | dates, actions, nav, household name, status lines, the budget line |
| The household's voice | **the Lettering setting** (C4), default **Kalam** | section labels ("Shopping list", "Coming up", "On deck tonight") and attributions ("Test's pick") |

- **Numbers and dates are never in the household voice.** A total or a deadline in script reads like a guess.
- **The wordmark keeps its own face** (today's Playfair Display italic) and the earned-*Our* rule. It is the only Playfair left on Home. Playfair elsewhere in the app is untouched by this spec.
- Newsreader replaces Playfair on Home content only. App-wide adoption is a later decision, after Dan has lived with it on his phone.
- Tokens (a comment carries the story; names stay plain so a new developer can read them):
  ```css
  --op-font-content:   'Newsreader', Georgia, serif;
  --op-font-functional:'Lato', sans-serif;   /* "Raymond": Lato, after NorthPark Center */
  --op-font-household: <from the Lettering setting>; /* "Patsy": the household's hand */
  ```
  ARCHITECTURE.md gains a short Typography section with the Raymond & Patsy note.

**C2. Turquoise means good. The arrow means "tap me".**
- Turquoise `#0E7470` is for actions **and** positive status (e.g. the filled tick on "Ingredients are on the list").
- **Every text action ends in an arrow (→). No status ever does.** The arrow, not the colour, is the tap cue; actions are also upright Lato bold, statuses Lato regular.
- Contrast: `#0E7470` on the cream ground passes 4.5:1.
- An empty section's single primary action may be a **filled turquoise button** (e.g. "+ Add items"). That is the only filled button on Home. The gold "+ Add a meal" becomes turquoise (outline, so it doesn't compete with "Add items").

**C3. No containers. Rhythm instead.**
- The cards go: no tint, no border, no radius around sections. Sections are separated by a 1 px `#E3D9CC` rule with generous space.
- **No checkboxes on counts.** "17 things to get" is text.
- **The empty space above the nav stays empty.** Nothing new is added to fill it.

**C4. Lettering is a display preference, like Text size.**
- Settings › Preferences gets a **Display** group: *Text size* (existing) and **Lettering** (new). *Show prices & budget* moves under a **Shopping** heading. (Artboard *Preferences — Display*.)
- Options, each button written in its own hand: **Ballpoint** (Kalam, default) · **Print** (Patrick Hand) · **Journal** (Dancing Script) · **Plain** (Newsreader italic).
- **Device-local, exactly like Text size:** `localStorage` key `op_lettering` (`ballpoint|print|journal|plain`), unset = `ballpoint`; applied as `--op-font-household` on `documentElement` before first paint so there is no flash. No database change.
- Plain is the accessibility answer: anyone who finds script hard to read picks it. Nobody else's choice affects theirs.
- **Load only the chosen face** (one Google Fonts request for the selected family; Plain needs none).
- Label sizes are tuned per face so they look the same size (from the canvas: Kalam 23 px, Patrick Hand 26, Dancing Script 27, Plain 22; attribution lines ~78 % of that). They follow the Text size knob with the same `ts(px, k)` helper as other headings.

**C5. The header.**
- With a household photo: photo banner, dimmed for legibility; avatar left; `⚓ HOUSEHOLD NAME` (Lato bold, tracked caps) centred at the top; the wordmark centred at the bottom, **lighter and smaller than today** (≈30 px) so the greeting stays the largest line.
- No photo: today's solid dark brown header with the wordmark (Dan's lean, 2026-12-19). The cream no-photo variant on the canvas is an alternative, not the decision.
- The wordmark text follows the earned-*Our* rule unchanged ("Provisions" solo, "OurProvisions" earned).

**C6. The sections, top to bottom.** (Copy is literal unless in {braces}.)

1. **Greeting:** "Good {afternoon}, {first name}" (Newsreader 34). Date under it in Lato bold tracked caps: "SATURDAY, DECEMBER 19".
2. **Shopping list** (label) → "{n} things to get" (Newsreader) → the **budget line** (below) → "Open list →".
3. **Coming up** (label; renders only when there is an upcoming event; **hidden entirely otherwise**) → "{event name}" (Newsreader) → "IN {n} DAYS · {WEEKDAY}, {MON} {D}" (Lato caps) → "{n} things to get" → "Open event list →".
4. **On deck tonight** (label) → "{meal name}" → "{member}'s pick" in the household voice, **when the data says who put it on deck** → status "✓ Ingredients are on the list" (turquoise, no arrow) → **"{n} you already have · Review →"** (carried over from dev; the dismiss × stays) → "Eating out instead? →" (or today's hold-a-night choices; see Q3).

**C6a. The new household (empty) state.** Artboard *Home — new household*. Same rules, no containers:
- Header: no photo yet → the solid dark header; the wordmark reads "Provisions" (earned-*Our* unchanged).
- **Shopping list** → "Let's build our list." (Newsreader 28) → "Everyone in the house can add to it." (Lato) → **"+ Add items"**, the one filled turquoise button on the screen (Dan: "draws you in to want to touch it, and that's what we want") → beside it **"Invite your household →"** (see Q5).
- **On deck tonight** → "What sounds good?" → "Choose a meal and what it needs goes on the list." → **"+ Add a meal"** as a turquoise *outline* button (was gold) → "Or hold the night" (Lato) → **Leftovers · Eating out · Something else** as three equal outline buttons, each with its icon in turquoise and its label in dark Lato bold, no card behind them (Dan, 2026-12-19: a row of three arrow links read like exits; rejected). Buttons carry no arrow; their shape is the tap cue. The canvas's "One link" alternative ("Not cooking tonight? →" opening a sheet) was considered and not chosen.
- **Coming up** is absent (no event).
- The list section follows `SPEC_gratitude_moments` Part A's four `listCardState` states (Live / In the cart / Shopped / Build) **unchanged in logic**; this spec only restyles them. Build is the state drawn here; its "highlight" becomes the filled button, not a tinted card. Shopped ("All set." · "Shopped {when}") gets the same layout with the filled button dropped to an outline.
- The Galley first-run hero (`SPEC_galley_home_hero`, not built) is not drawn in the calm style; if it ships first, it takes these rules.

**C7. The budget line keeps D7 exactly.**
> **Amended by `SPEC_budget_line` B8 (2026-12-21):** calm Home's line uses `lib/budgetLine` (established / over / learning; nothing while starting or with no goal), one Lato line, no bar, not tappable. B8 replaces the restyle bullet below; the gate (first bullet) is unchanged.
- It renders only when Shop would show it: `showPrices` on, `budget_goal` set, list non-empty. **The Show prices & budget toggle governs it.**
- Restyled as one quiet Lato line (no bar): `{~}$X of $Y`; over budget: "$Z over $Y" in the existing over colour. No new arithmetic.
- **"$12 under your usual trip" (on the canvas) is NOT in this build.** It needs a trustworthy baseline (completed trips with totals) that doesn't exist yet. It is a future spec; until then the canvas line is illustrative only.

**C8. How it ships: an experiment behind a build flag.**
- `CALM_HOME_ENABLED` from `REACT_APP_FEATURE_CALM_HOME`, same pattern and marker rule as `ONE_ADD_ENABLED`: ON only when exactly `"on"`, set **only as a Preview variable scoped to `exp/calm-home`**. Never Production, never `dev`. Off, Home is today's Home.
- Marker: `"op-calm-home:" + (value || "off")`; a dev or prod bundle must not contain `op-calm-home:on`.
- The **Lettering** row and fonts ship with the flag too (off = no row, no new font requests).
- When Dan has judged it: one branch wins, the other code is deleted. No permanent two-skin Home.

---

## Out of scope

- The "under your usual" baseline and any new money arithmetic (C7).
- Newsreader beyond Home; Playfair retirement.
- The Galley first-run hero in the calm style (C6a, last bullet).
- Clarendon and Univers (identified on the Nasher Sculpture Center site, 2026-12-19): commercial licences; reserved, not used.
- Any per-household runtime flag for family testing (see Q4).

## Open questions (for Dan)

- **Q1.** Date line: Lato caps (canvas) vs today's sentence case. Canvas wins unless Dan says otherwise.
- **Q2.** Does a `{member}'s pick` attribution exist in the data today (who put the meal on deck)? If not, omit the line; don't add a column for it in this experiment.
- **Q3.** On deck *with a meal planned*: the single "Eating out instead? →" (canvas) or the same three outline buttons as the empty state (C6a)? The empty state is decided; this one isn't.
- **Q4.** Testing with families needs Home calm on prod for chosen households, which a build flag can't do. Decide after Dan's own phone walk whether that's worth a runtime flag.

- **Q5.** "Invite your household →" on the new-household screen: does an invite flow exist that this can open directly? If not, leave the link out of this build rather than add one.

---

## Verification

Step 0 (read before building): Home's render in `App.js` (the `.deck-*`, `.home-line-text`, `.home-budget` classes and the 09-28 allow-list rule), the text-size knob (`op_list_text_size`, `--op-text-scale`, `ts()`), `featureFlags.js`, the preferences sheet. Report anything that contradicts this spec before writing code.

1. **Flag off** (dev build): Home is pixel-for-pixel today's; no Lettering row; no Newsreader / Kalam requests in the network panel; bundle lacks `op-calm-home:on`.
2. **Flag on** (`exp/calm-home` preview), Dan's iPhone:
   - No section has a card container; rules separate sections; nothing added above the nav.
   - Every turquoise text action ends in →; the "on the list" status has no arrow.
   - All numbers and dates render in Newsreader or Lato, never the Lettering face, under all four Lettering choices.
   - Each Lettering choice applies immediately, survives reload, is per device (a second phone is unaffected), and only that face's font file loads.
   - Text size XL / XXL: labels and content scale; nothing clips; the content still stops above the nav.
   - Budget line: prices off → absent; prices on + budget set + list non-empty → exactly Shop's Trip Total figure including `~`; over → "$Z over $Y".
   - Coming up: no upcoming event → section absent (no empty heading).
   - New household (fresh test household): matches *Home — new household*; exactly one filled button on the screen; the three hold-the-night buttons do what today's tiles do.
   - The four list states (Live / In the cart / Shopped / Build) each render in the calm layout with Part A's logic.
   - "1 you already have · Review →" opens the same review as today; × dismisses as today.
   - Wordmark: solo household reads "Provisions", shared reads "OurProvisions"; photo and no-photo headers both legible.
3. Tests: Lettering storage default/round-trip; flag marker test like `oneAdd.test.js`; Home render with flag off is unchanged (snapshot of today's structure).

---

## Amendment 1 — Round 2, from Dan's first walk (2026-12-22; prompt `08f41ad`)

Dan likes the direction; this is refinement. Built on `exp/calm-home` only: no migration, no RPC, nothing on dev or main.

**A. The shopping list says what the shop is for (amends C6.2).** "17 things to get" was loud and not human. The headline becomes a sentence a person would say; the count goes quiet beneath it.
- **Headline:** Newsreader, 22 px on the same text-size curve (was 28). It counts open items in the All view, a shared item counted once. First match wins:

  | Open items | Headline |
  |---|---|
  | 1 to 3 | Name them: "Just milk." · "Milk and eggs." · "Milk, eggs and bread." |
  | 4+, some for a hosted event or a planned meal | What it's for: "For {event}, {meal} and the house." |
  | 4+, none of those | "Milk, eggs, bread and 14 more." |

- **Sources, in this order:** hosted live events with open items (soonest first), then planned, uncooked meals with open items (board order), then "the house" for the rest. A source with nothing open is left out, the house included. An item that serves two sources counts for the first. A meal's items are the home list's meal links (`list_item_meals`, the provenance the List already reads).
- **At most two names, then "the house".** Two or more meals beside an event: "For Christmas Eve, 3 meals and the house." Two meals and no event: both named. Three or more and no event: "For 3 meals and the house." Two or more events: the soonest named, then "{n} more events" ("1 more event"), then the house; the meals fold into the house.
- **Names:** newest added first; casing as typed; the sentence's first letter capitalised. In this line only, a trailing year is dropped from an event's name ("Christmas Eve 2026" → "Christmas Eve"). Two lines, then an ellipsis.
  - *As built:* "newest added" is each home row's newest `list_item_contributors.added_at`, from the read the list poll already makes (no new query). An event's rows carry no added time, so they follow the home rows. Seed items are stored capitalised ("Milk"), so "casing as typed" reads "Milk and Eggs." where the examples above show lower case: Dan to judge on the phone.
- **The sentence never says anything the data doesn't:** a pure helper, `lib/homeCalm` `calmListHeadline`, with Jest for every row and rule.
- **Privacy:** it holds item, meal and event names. It is masked in replay like other household text; nothing is added to `CHROME_ALLOW_LIST`.
- **Under it:** "{n} things to get" in the quiet `calm-sub` style (Lato 15), left out for 1 to 3 items; then the budget line, unchanged. "All 17 in the cart" and "Let's build our list." keep their words, at 22 px.
- **Coming up:** the event's "9 things to get" takes the same quiet Lato style; the event's name is that section's headline.

**B. Spacing (amends C3).** The gaps inside a section were nearly as big as those between sections, and tonight's dinner was hidden behind the nav. Rule: things that belong together sit close; the space goes between sections. Measured as seen, between line boxes:

| Between | About |
|---|---|
| Date → first label | 28 px |
| Label → headline | 4 px (Amendment 4: now Shopping list's, 6 px + 0.125 em to the text, for every section) |
| Headline → the lines under it, and between those lines | 6 px |
| Last line → its action | 12 px |
| Action → rule, and rule → next label | 20 px each |

- Links keep a 44 px tap height. The extra height comes out of the visual gap (padding cancelled by a negative margin). A text action's tap area reaches 6 px above its text and the rest below; "Review →", which sits over the actions row, reaches up instead, so no two tap areas overlap. Links that wrap onto a second row are 26 px apart for the same reason.
- **Target:** at 390×844 with the header photo, default text size, and a list with a budget, an event and a planned meal, the dinner's name and "Ingredients are on the list" show above the nav. If they don't fit, the report says how far off; the text is not shrunk.

**C. One link when plans change (settles Q3).** With a next night planned, two links showed: the swap ("Eating out instead →") and "Eating out instead? →". Dan approved one link in place of both: **"Change of plan? →"**. It sits beside the night's own action ("Cooked it →", or the ×). It opens the choices in place and closes them on a second tap:
1. **The next night,** when it is a meal: its own row, "{next night}" over "Next in your week". It runs today's swap (`onSwitch`) and names what it brings in (DECISIONS 2026-12-14).
2. **Leftovers · Eating out · Something else,** today's three buttons.
- If the next night is itself one of those three, it shows once, as its button, with "Next in your week" under the label. A tap swaps that night forward; it never adds a second one.
- On a no-shop night (e.g. Eating out tonight), the link shows only when there is a next night, and tonight's own kind is left out. The × stays.
- No "Or hold the night" label here; it stays in the empty state.

**D. Three small ones.**
1. **Wordmark, photo or not:** 30 px, and "Provisions" in italic 500 (was 700), so the greeting is the largest line. The household's wordmark setting (small, hidden) still wins. (C5 was unclear here.)
2. **New household:** "Everyone in the house can add to it." stays under "Let's build our list.", with or without the landscape tip.
3. **The staples hint** ("turn your phone sideways"): no leading "·"; it sits on its own line under the buttons, 16 px below them.

**E. The helm (amends `SPEC_nav_helm` D12; Dan 2026-12-22).** On calm Home the helm compacts like the other doors: once the greeting and date have scrolled out of view, and full again when they're back. It uses the same hook (`useScrollCompact`) and the same 8 px band, with a marker under the date as Home's control row. There is no + on Home yet. If calm Home doesn't scroll, the helm stays full. Flag off, Home is unchanged.

**F. Verification (round 2).** Flag off, Home is today's: the round-1 proof again. `tools/harness/local/calm-home.js` is extended for A, B's target, C (including a next night of Eating out) and E. Screenshots at 390, and at 390 with the largest text size:
- event + meal + budget;
- meal only;
- 2 items;
- 14 items with no meal or event;
- "Change of plan?" open, once with a meal next and once with Eating out next;
- new household;
- no photo.

## Amendment 2 — Round 3: money in words, and the first family news (2026-12-22; prompt `ad59504`)

> Dan: nudge and inspire, don't nag, and don't put dollars and cents in front of people at the front door. "$13 over budget" is stress; "slightly over budget" is aware and in control. **Home speaks about money in words. The figures live on the List.**

**A. The shopping list says one thing (replaces Amendment 1 A, and `SPEC_budget_line` B8 for Home).** One line under "Shopping list": Newsreader 22 px in the normal text colour, 6 px under the label, then "Open list →". It replaces the headline's "For {event}…" and "…and N more." sentences, the quiet count and the budget line. Their code and tests are removed (`calmListHeadline`, `calmBudgetLine`).

Checked in this order; the first match wins. The figures are the All view's (`lib/homeCalm` `allViewFigures`), and "over" is judged to the cent, as `lib/budgetLine` judges it:

| When | The line |
|---|---|
| Show prices & budget is off, or there's no goal | "17 things to get." |
| More than 10% over the goal | "17 things to get, over budget." |
| Over the goal by up to and including 10% | "17 things to get, slightly over budget." |
| Every item priced, total at or under the goal | "17 things to get, all in budget." |
| Anything else (some items unpriced, not over) | "17 things to get." |

- **No dollar figure and no over colour anywhere on Home.**
- "17" counts what's still to get. The budget words judge the whole list, as the List's own line does.
- **1 to 3 items:** their names replace the count, with the same endings: "Apples and carrots, all in budget." Newest added first. A catalog name goes lower case after the first word; an item someone typed (a household's own catalog row) keeps its casing.
- The names are household text, masked in replay; nothing is added to `CHROME_ALLOW_LIST`.
- "All 17 in the cart" and "Let's build our list." keep their words. The List and its budget line don't change.
- One pure helper, `lib/homeCalm` `calmListLine`, with `calmOpenNames` for the 1-to-3 names; Jest covers every row, including exactly 10% over, prices off while over, a goal with some items unpriced, and 1, 2 and 3 items.

**B. The first family news ("Dan went shopping at Market Basket.") — NOT BUILT: it needs a database change.** The design: one quiet line between the date and "Shopping list", shown to the rest of the household when a member's trip ended in a wrap-up today. Step 0 found:
- **Reading is allowed.** `shopping_sessions` RLS (`sessions_select_household`: `is_member_of(household_id) AND deleted_at IS NULL`), `provision_cycles` (`is_member_of`) and `stores` (`deleted_at IS NULL`) already let a member read the other members' ended trips and the store name; `authenticated` holds SELECT on all three.
- **A wrap-up can't be told from an expired or abandoned session.** Both only set `ended_at`: the expiry path (`endSessionRow`) and the wrap-up path write the same thing, and `close_cycle` records neither the user nor the session.
  - Guessing from timing (`ended_at` near the cycle's `closed_at`) fails for an offline wrap-up (`ended_at` is the tap time) and for a second shopper's wrap-up, which closes the next cycle.
  - On dev in the last 30 days, 1,163 of 3,096 ended sessions ended within 60 s of a cycle close.
- **"Nothing in the cart" can't be told** without the item counts, which B must not read.
- The testing mark exists: `reality_answer = 'testing'`.
- **What it needs:** a wrap-up marker on `shopping_sessions`, set by the wrap-up path only. For example, `ended_reason` ('wrap' | 'expired' | 'abandoned') or `wrapped_at`, plus a had-cart flag, with a write RPC or column grant to match. That makes it a migration and a write path, Dan's call.
- **Side finding (not changed):** `authenticated` holds UPDATE on `shopping_sessions.reality_answer` (and other columns), contrary to migration 059's comment "Clients hold no UPDATE on these columns". `sessions_update_own` limits it to the user's own rows.

**C. Two small ones.**
1. At the largest text size, "DEC 27" stays on one line: a no-break space between the month and the day (`calmEventDateLine`).
2. The round 1 and 2 checks still hold, 44 px tap areas included. With no news line (B not built), the report gives how far dinner's "Ingredients are on the list" sits above the nav at 390×844, and an estimate with the news line. Nothing is shrunk.

**D. Verification (round 3).**
- Jest for every row of A, with calm on and off.
- Flag off, Home is today's.
- `tools/harness/local/calm-home.js` checks A's line in every state:
  - prices off;
  - all in budget;
  - slightly over;
  - over;
  - a goal with one item unpriced;
  - meal only;
  - 14 items;
  - 2 items.
- It also checks that no "$" or over colour appears on Home, that the List keeps its figure, C1 at XXL, and the round 2 spacing with A's 6 px.
- Screenshots at 390 and at XXL: all in budget, slightly over, prices off, 2 items, and the rest of round 2's set.
- The two-person walk and the news-line screenshots wait for B.

**E. Round 3 addition — type sizes (Dan 2026-12-22).** Headings start smaller and grow less with Text size; small text keeps its full growth.

| Line | Was | Now |
|---|---|---|
| Greeting | 34 px, growth 0.4 | 30 px, growth 0.2 |
| Every section headline: the list line, the event's name, the dinner's name, "What sounds good?", "Let's build our list." | 22 to 26 px, growth 0.5 | 22 px, growth 0.45 (first built at 0.35; Dan raised it the same day for a clearer step at XXL) |
| Hand labels | Ballpoint 23 · Print 26 · Journal 27 · Plain 22, growth 0.5 | Ballpoint 20 · Print 22.6 · Journal 23.5 · Plain 19.1 (the same 23 : 26 : 27 : 22 proportion), growth 0.35 |
| Wordmark on calm Home ("large") | 30 px | 26 px, so the greeting stays the largest line |

- Lato text and the news line don't change.
- **The rule:** at the largest setting, each headline is still bigger than the small text under it. At XXL (1.75) a headline is 22 × 1.3375 = 29.4 px; under it, Lato body is 15 × 1.75 = 26.25 px and an action is 16 × 1.6 = 25.6 px. The greeting is 30 × 1.15 = 34.5 px.
- **Measured** (calm-home walk, 390 wide): cap height of "H" at XXL, headline 21.1 px against Lato 18.9 px (20.0 at growth 0.35); at Default 15.8 against 11.8.
- The Preferences Lettering chooser draws each choice at 92 % of its label size, so it shrinks with the labels (Ballpoint 21 → 18 px).
- The household's "small" wordmark (28 px) is unchanged, so on calm Home it is now larger than "large" (26 px). The greeting still out-sizes both.
- **Verification:** Jest pins the four rules and the XXL arithmetic at every step. The walk measures `new` and `both` at Default, XL and XXL: every headline and label at its size, the greeting the largest line on Home, each headline over the largest Lato line or action under it. Screenshots at all three sizes: calm-new-household(-xl|-xxl) and calm-all-in-budget(-xl|-xxl).

---

## Amendment 3: Home is the front door (2026-12-23)

*Design chat, Dan 2026-12-23. Status: approved. Append to `docs/specs/active/SPEC_home_calm.md`. All of it is behind `REACT_APP_FEATURE_CALM_HOME`; with the flag off, nothing changes.*

### A. Where the app opens

**Why:** Dan: "every new open of the app should land here." Today's rule (`SPEC_auth_state_ui_gating` D4a) opens the List when anything is left to buy, because the old Home didn't say so. Calm Home's main line does.

First match wins:

| # | When | Lands on |
|---|---|---|
| 1 | The address names a door or a link (invite, shared recipe, a hash) | that door, as today |
| 2 | **This person** has a trip under way (their own open, unexpired session) | List |
| 3 | Any other new open | **Home**, whatever is on the list |

- Decided once per load, as today. If the session read hasn't answered by the time the splash is ready, land on Home and stay. Never move someone after a screen has shown.
- Another member's trip doesn't count, and neither do items they checked off.
- **A leftover hash isn't a link.** The app writes its own hash as you move around, so a reopened tab could come back to `#/list`. Step 0: report which cases bring a stale hash back (iPhone Home Screen app, Safari tab restored, manual reload). A manual reload may stay where it was; a new open must reach Home.

**Coming back after a while.** Phones keep the app in memory, so the next morning isn't a new load.
- Hidden for **60 minutes or more**, then shown: go to Home, at the top.
- **Not** when: a trip is under way, a sheet, modal or the picker is open, a recipe is being edited, or any field holds unsaved text. Then nothing moves.
- Under 60 minutes: as today, including the 5-minute rule that returns to the top.

### B. The list line is tappable

The line under "Shopping list" ("17 things to get, all in budget.") opens the List, the same as "Open list →", which stays. No change in how it looks, and no arrow. 44 px tap area. One control for screen readers, not two that say the same thing. In the empty state nothing changes.

### C. Settled

- **The lines between sections stay** (Dan: "subtle and provide a break from the text").
- **The shopping list comes first.** Nothing pushes it down the page or speaks louder than it. The one-line family news may sit above it; if that ever gets in the way, the news moves.
- **Home doesn't get longer.** Anything new replaces something or goes away by itself.
- **The wordmark setting works on calm Home** (Dan's bug, 2026-12-23: Large and Small looked swapped). When calm made Large 26 px, Small kept today's 28 px. On calm Home: **Large looks exactly as Small does on the preview today (28 px, its opacity and band padding; Dan likes that size), Small 20 px, Hidden stays hidden.** This replaces the 26 px of Amendment 2 E. The greeting (30 px) is still the largest line. The preview inside the settings sheet must show the same order: Small visibly smaller than Large. With the flag off, 42 / 28 / hidden, unchanged.

### D. Being done: "All set."

**Principle (Dan, 2026-12-23): give people permission to be done.** Empty space on Home is part of the experience; don't fill it.

**Why:** after the last item is wrapped up, Home says "Let's build our list." over the only filled button on the page. The family just finished, and Home hands them more work. `SPEC_gratitude_moments` Part A already settled the answer; it was never built. This builds Part A, on calm Home only. Part B (the moments) stays out.

`listCardState(total, open, shoppedAt, now)`, pure, beside `eventCardState`:

| State | When | Reads |
|---|---|---|
| Live | open > 0 | as now |
| In the cart | total > 0, open = 0 | as now |
| **Shopped** | total = 0 and this place's latest closed cycle is 7 days old or less | **"All set."** (the headline size) then **"Shopped {when}."** (Lato, normal text colour), then **"Add items →"**, a text action styled like "Open list →" (Amendment 4; was the turquoise outline button) |
| Build | total = 0, never shopped or more than 7 days ago | "Let's build our list.", as now |

- `{when}` comes from `shoppedWhen` in lib/events.
- Shopped shows no filled button, no invite link and no landscape tip.
- **Not known yet:** never flash "Let's build our list." and take it back. Hold the section's text up to 4 s, then show Build with the outline button. The splash may cover it, but doesn't wait for it.
- It follows the 2 s poll: a wrap-up on another phone turns this one to "All set." without a reload, and the first add turns it back to "1 thing to get" or its name.
- An event opened as its own place works the same way.

### Verify

- Jest, `listCardState`: all four states, the 7-day edge, not known yet. Walk with two people: A wraps up everything, both see "All set."; B adds one item, both leave it. A new household still sees "Let's build our list."

- Jest: every row of the table; another member's trip; the session read arriving late; 59 and 61 minutes; each "not when" case; flag off keeps D4a exactly.
- Jest and the calm-home walk: Small is smaller than Large, Hidden shows none, on a place with a photo; flag off keeps 42 / 28.
- Walk: new open with items left → Home; the same during a trip → List; an invite link and a shared recipe link still land right; the list line opens the List.
- Dan's phone: close the app and reopen it; start a trip, close it and reopen it; leave it overnight.

## Amendment 4: after Dan's walk (2026-12-23)

Dan walked Amendment 3 on the exp/calm-home preview and passed it, with three changes. Then calm Home merges to dev: the flag on for dev, off for Production.

1. **"All set." ends in a text action.** In the Shopped state, "+ Add items" (the outline button) becomes **"Add items →"**, styled exactly like "Open list →" (Lato bold turquoise, the arrow from CSS, a 44 px tap height). Everything under On deck tonight stays as it is. A new household keeps its filled "+ Add items" (Build). The list not known yet after its 4 s hold keeps the outline.
2. **The wordmark at full opacity with no header photo.** On calm Home with no header photo, the wordmark is at full opacity (sizes and band unchanged: Large 28, Small 20, Hidden none). Over a photo it keeps today's 0.8 fade. The settings preview follows the same rule. With the flag off, nothing changes.
3. **Every label → headline gap is Shopping list's.** The space between each handwritten label ("Shopping list", "Coming up", "On deck tonight") and its headline matches Shopping list's, measured to where the headline's text starts: 6 px plus the list line's half-leading (0.125 em). Each headline keeps its own line height and adds the difference to its margin: a 1.2 headline 6 px + 0.025 em, the 1.15 meal title 6 px + 0.05 em, so the gap holds at every text size. This replaces Amendment 1 B's "label → headline 4".

### Verify (Amendment 4)

- Jest: the Shopped state's one button is the text action ("Add items", class calm-link), no outline or fill; `wordmarkLook` with no photo returns opacity 1 on calm (banner and preview), 0.8 over a photo, flag off unchanged; the margins add up to the list's 0.125 em.
- calm-front-door walk: after the Wrap up, "All set." · "Shopped today." · "Add items →" (calm-link, its ::after " →").
- calm-home walk: the no-photo wordmark at opacity 1 (over a photo still 0.8); at Default, XL and XXL, every label → headline gap to the text within 0.5 px of Shopping list's; the spacing table's line-box gaps 6 / 6.6 / 7.1; a new household still has one filled "+ Add items".

### Before calm Home reaches dev

Make the home-card, week-card, landscape-tip and budget-goal walks work with calm on and off; add the calm build to tier.js; map calm-home.js, homeCalm.js and lettering.js in walkmap.json.

## Fix on dev: an ended event (2026-12-23)

An ended event is read-only (Events E11: `.app-root[data-op-event-ended]` hides every add, check, quantity and plan control). Calm Home's list section wasn't on that list, so an ended event's Home still offered "Add items →" (All set.) and "+ Add items" (Let's build our list.). Now every calm add control carries `calm-add`, and a row that holds nothing else carries `calm-add-row`; the ended-event rule hides both. "Open list →" stays, so the list can still be read. "+ Add a meal" (On deck tonight) sits in `.deck-actions`, which the rule already hides.

- Jest (HomeCalm.test.js): the rule hides `.calm-add` and `.calm-add-row`; in an event, All set.'s and Let's build's rows are add-only, the live state has only "Open list"; a home's row with its invite is not add-only.
- events-walk (now also in the calm set): in the ended event, Home shows no add action, calm keeps "Open list →"; with the list emptied, still no add action.

## Amendment 5: two touch-ups on dev (Dan, 2026-12-23)

1. **The wordmark at full opacity over a photo too.** Calm Home's wordmark is at full opacity whether or not the place has a header photo, at the same sizes (Large 28, Small 20, Hidden none, the 16 px band). This replaces Amendment 4 item 2's "over a photo it keeps the 0.8 fade". The settings preview follows. Flag off is unchanged (Small 0.8). `wordmarkLook` no longer takes `photo`.
2. **Coming up says its share of the list's number.** The Shopping list line is the All view, which counts every live event the place hosts. So when Coming up's event is one of those, the list's line shows a number (not item names), and the event has open items, Coming up's line says how many of that number are the event's: **"{n} of those {total}"**, or **"All {n} are for this"** when they're every one. Otherwise it keeps today's "{n} things to get": a standalone event or another place's (not counted), a list line showing 1 to 3 names, or an event with nothing open. Pure helpers `calmLineShowsCount` and `calmEventShare` (lib/homeCalm); n is the event's open rows (quantity > 0, not bought). Lato 15, the quiet line, as today.

### Verify (Amendment 5)

- Jest: `wordmarkLook` on calm is opacity 1 for banner and preview, flag off keeps Small 0.8; `calmEventShare` for counted / not counted / names / nothing open / all; `calmLineShowsCount`; CalmEventSection shows the share in place of the count and today's words without one.
- calm-home walk: over a photo, Large 28 and Small 20 at opacity 1; "both" reads "3 of those 11"; at the end, a hosted event's 3 with the home's 2 → "3 of those 5"; the home's 2 removed (the line names the 3) → "3 things to get"; a 4th on the event → "All 4 are for this". Screenshots calm-share and calm-share-all.

## Family news, built (2026-12-23)

Amendment 2 B's line is built on dev behind this flag, from `trip_records` (migration 102): SPEC_trip_records §4 and its "As built" note. With a news line, the first section sits 24 px under it (else 28 under the date).

## Amendment 6: two touch-ups on dev (Dan, 2026-12-23)

1. **The family news swipe band.** Its panel is 44 px tall for one line and runs to both screen edges, square corners, in the On deck card's sand `#F1E7D8` (one step darker than the page `#FAF4EC`), with "Clear" in the budget line's quiet brown `#6F5A45` (5.32:1 on that sand; the label sits 22 px in, on the text column). The whole band is the swipe area. The extra height comes out of the margins: `--news-pad` = (44 − one line) / 2 (10.3 px at the default size, 0 once a line is 44 px or more) is added above and below the line and taken off the 20 px above and the 24 px below, so the line and everything under it don't move. The wrap reaches 22 px past each side (container 16 + Home 6) and the line takes them back as padding. Lists keep their own swipe panels: `SwipeToRemove` gains `panelStyle` / `labelStyle`, unused elsewhere.
2. **Coming up, shopped: "All set. Shopped today."** The Shopping list section's words on one line, in place of the card's "All set · shopped today"; the same for every day word (yesterday, a weekday, "Dec 12"). `calmShoppedLine` (lib/homeCalm). Calm Home only: the flag-off card keeps "All set · shopped …".

### Verify (Amendment 6)

- Jest: `calmShoppedLine` for each day word and no date; CalmEventSection shopped reads "All set. Shopped today." / "yesterday."; the news panel's sand, brown and square corners, and the band's CSS.
- calm-front-door (news): the band is 44 px for one line, from the screen's left edge to its right, square, `rgb(241, 231, 216)` with `rgb(111, 90, 69)` at ≥ 4.5:1; the line's text 20 px under the date and 24 px over "Shopping list" (±1); the swipe starts 3 px inside the band's top edge and clears it.
- household-events-walk (calm build): the shopped card reads "All set. Shopped yesterday.".
