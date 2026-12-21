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
