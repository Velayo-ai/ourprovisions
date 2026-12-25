# SPEC — Plan, the calm direction

*Design chat, 2026-12-24 (Dan). Status: approved, not built. Destination: `docs/specs/active/`. Code read at dev `0fde44b`.*
*Starts after `SPEC_one_wrap_up` is on prod and `SPEC_trip_total` is built. App only: no migration, no new RPC.*

**Mockup of record:** Claude Design canvas "OurProvisions Plan — calm direction", third row, "Second direction": https://claude.ai/artifact/LkDVZNeYenvYNRphAvSpTd (artboards *Meals to shop for*, *Tap Cooked it*, *Just cooked*, *After rating or skipping*, *Nothing planned*). The two rows above it are earlier tries; don't build from them.
**Builds on:** `SPEC_home_calm` and its amendments (type, colour, arrows, spacing), `SPEC_results_feeder_standard` R6 (plan, then add).

## Why

Home is calm now, and moving to Plan is a jolt: heavy tiles, white cards, dashed boxes, and "it's on the list" said up to four times. Plan's text also starts about 6 px further left than Home's, so the page jumps sideways.

**The design rule this follows (Dan, 2026-12-24):** *the closer you are to doing, the more the app is a tool; the further you step back, the more it fades away.* Home fades, List is a tool, Plan sits between: calm to read, with its controls close by. And: *as the user accomplishes more, the interface should ask less of them.*

## Decisions

| # | Decision | Why |
|---|---|---|
| Q1 | **Rows on the page, not cards.** Thin rules between them. No white cards, shadows, tiles or dashed boxes. | Home's language. |
| Q2 | **The numbers and the drag grips stay.** | They say Plan is an order you can change. |
| Q3 | **The tile colours go on Plan. They stay in the Meals library** (Dan). | They follow the main ingredient type, which nobody could guess, and they'd drown out Q4, the difference that matters. The clay one fails contrast. |
| Q4 | **A meal you're cooking and a held night look different at a glance** (Dan). Held nights sit in a soft sand band, smaller, with their own icon. | What are we cooking, and when aren't we? |
| Q5 | **Say it once.** One sentence at the top says where the week stands. A row speaks only when it needs something. | Today it's said by the subtitle, the banner and every card. |
| Q6 | **"Drag meals into the order you want them." stays** (Dan), with today's rule for when it shows. | New people need telling. |
| Q7 | **Hold a night stays visible** in every week. | Eating out on purpose is a real choice (Dan's planned takeout, `IDEA_budget_coaching`). |
| Q8 | **A cooked meal shrinks to one line at the bottom for 7 days** (Dan). | It asks less as the week goes on. |
| Q9 | **The empty week stays centred, with the three nights fading out above** (Dan). | It shows the week opening up. |

## 1. The page

- Same text column as Home (22 px each side at the default size), same Newsreader, Lato and Lettering faces, same text-size rules, same turquoise, same arrow rule.
- **"This week"** at the greeting's size, 26 px under the top bar. **"+ Add"** on its right: turquoise outline, same action as today.
- Under it, one sentence, first match wins:

| When | The sentence | Then |
|---|---|---|
| 2 or more meals not on the list | "{n} nights. {m} meals to shop for." | **"Add both to the list →"**, or "Add all {m} to the list →" |
| 1 meal not on the list | "{n} nights. 1 meal to shop for." | (its own row has the action) |
| Every meal's shopping is done | "Everything's in. Ready to cook." | |
| Some in, the rest on the list | "{n} nights, all on the list." | **"Open list →"** |
| Only held nights | "{n} nights." | |

- {n} counts planned meals and held nights still to come, not cooked ones. "1 night".
- After a meal is cooked, "{n} nights to go." replaces "Everything's in. Ready to cook." and is followed by "Everything's in." when that's true.
- "Add both" is today's bulk card: same action, same review of what's already in the house. The bulk card and both banners go.
- **The drag hint** sits under that, above the first row.

## 2. A meal you're cooking

- Number in Newsreader 22, brown `#7A5C3E`. The first row carries the household label **"On deck tonight"**, the same words and lettering as Home; when tonight's meal has just been cooked, the next row says **"Up next"**. No other row has a label: "Up next / Then / Later" go.
- Name in Newsreader 22, the calm headline.
- **What the row says:**

| State (`boardCardState`) | Shows |
|---|---|
| Can be added | "Add to list →" |
| No ingredients yet | "No ingredients yet" and "Add ingredients →" |
| On the list | nothing |
| Everything's in, first row | **"Cooked it"**, the page's one filled button |
| Everything's in, any other row | nothing; Cooked it is in ⋯ |
| Items we already have | today's "{m} we already have · Review →", unchanged |

- **⋯** and the grip on the right. ⋯ keeps today's choices and gains **"Move earlier"** and **"Move later"**, for anyone who can't drag. Tapping the row opens the recipe; press and hold drags, both as today.

## 3. A held night

- One row in a sand band `#F3E9DB`, edge to edge. Number in Newsreader 17. Icon, then Lato 15: **"Eating out** at Oak House", **"Leftovers** from Taco Tuesday", or the name someone typed. It wraps; nothing is cut off.
- ⋯ replaces the ×, with "Remove", "Move earlier" and "Move later". Same grip.
- It can be the first row, with its label above.
- The band isn't the only cue: the icon and the words carry it too.

## 4. After "Cooked it"

1. The row stays where it is: ✓, the name, **"How was it?"** with the three stars, **"Add a photo →"** and **"Skip"** (which reads **"Done"** once there's a star or a photo). The note field opens as today.
2. On Skip or Done, or when the person leaves Plan, it becomes one quiet line **under the last night**: ✓, the name, and the stars if there are any. Lato 15, `#6B5B4D`. The nights renumber as today.
3. **It stays 7 days from `meal_cooks.cooked_at`,** newest first, at most five, then "{n} more →" opens the rest in place. Everyone in the household sees it.
4. A tap opens the recipe, where a rating or photo can still be added.

- Source: `meal_cooks`, which the app already reads (`loadCooks`). No new table.
- The stars on the line are the viewer's own. With none, no stars and no prompt.
- A meal cooked and then planned again shows in both places. That's right: one is history.

## 5. The empty week

Centred, as today:

> *(01 Up next, 02 Then, 03 Later: ghost rows with grips, fading out)*
> **Let's plan our week.**
> Choose a few meals you'd love to make.
> Grab and organize the week.
> We'll help with the shopping list.
> **+ Add a meal** *(the one filled button)*
> Or hold a night
> Leftovers · Eating out · Something else

- "our" once the household has earned it, else "your".
- The ghost rows are decoration: hidden from screen readers, no animation, so they don't look like loading.
- **Never shown and taken back:** wait for the board to load first.
- With cooked meals from the last 7 days and nothing planned, their lines sit at the bottom.

## 6. Hold a night

"Hold a night" in Lato 14, then today's three buttons in calm Home's style, under the last row in every week.

## How it ships

Behind its own switch, `REACT_APP_FEATURE_CALM_PLAN`, the same pattern as calm Home: on only when exactly `"on"`, marker `op-calm-plan:`. Dev preview first, then dev, then prod on Dan's word. When it's judged, one version is deleted. With it off, Plan is exactly today's.

## Out of scope

Meal photos on the rows (a later idea if Plan feels too plain); the Meals library; the List; saying what a night out came to; suggesting takeout.

## Step 0: read first, and report anything that contradicts this

1. What removes a cooked card today, and whether `loadCooks` holds enough to draw section 4 without a new read.
2. The exact rule for when the drag hint shows, and whether it can still be known once there are "Move" choices (either one should count as having reordered).
3. Whether a wrap-up, a swap on Home or a partner's change can move a row while someone is rating it.
4. Whether anything outside Plan uses `.board-*` or `mealTone` (the library does), so nothing else changes.
5. A held night has no way to finish: today it stays until someone removes it. Say what happens to one from last week. Not solved here.

## Verify

**Jest:** every row of both tables; singular and plural; the 7-day edge; more than five; a meal cooked and planned again; "our" and "your"; switch off is today's Plan exactly.

**Walks**

| Case | Expect |
|---|---|
| Two meals to shop for and a night out | The sentence, one "Add both to the list →", a sand band for the night out |
| Tap "Add both" | "3 nights, all on the list." and no ticks on the rows |
| Wrap up the shop | "Everything's in. Ready to cook." and one filled button |
| Cooked it, two stars, Done | One line at the bottom with two stars, still there after a reload |
| Cooked it, then leave Plan without answering | One line, no stars |
| Two people: A cooks | B sees the line, without A's stars |
| Drag, then Move earlier | Same order on both phones; the hint is gone |
| Home → Plan → List | The text's left edge and the title don't move sideways |
| New household | The empty week, and never a flash of it for a household with meals |
| Largest text size | Nothing cut off; every control 44 px; a long meal name wraps |
| Ended event | No add, hold, move or cook controls |

- Contrast: every text colour at least 4.5:1 on the page **and on the sand band**.
- `week-card` and the calm set pass with the switch on and off.

**Dan's phone, on dev:** plan three meals and a night out, drag one, add both, shop, cook one, rate it, and look again the next day.

## Rollback

Turn the switch off and rebuild, or revert. No data changes.
