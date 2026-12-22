Reported: 2026-12-22 01:16 ET · dev bab382d · main 0597c8a · re: calm Home, part 3 — the preview is ready · prompt cd20625

# Calm Home: preview ready on exp/calm-home (a03b244). Nothing went to dev or main. Stopped for Dan's phone.

**Preview:** https://ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app (signed in, any harness or family account on dev's database)
**Screenshots at 390:** https://claude.ai/artifact/Vy5VvGsDT8kBjqyKmRKvbg (private to Dan; six frames with captions)

## Shas
- exp/calm-home, branched from dev 16a6bfd (part 1); part 2 is on dev at 2054d16, which 16a6bfd includes:
  - eea9fbe: the work (flag, Lettering, All-view figures, calm sections, Preferences, header)
  - 046844d: HomeCalm tests
  - e490af5: the Lettering chooser shows each choice in its own hand; the calm-home walk
  - a03b244: walk tidy
- Preview builds: dpl_HcDH4MmT… (046844d, READY, main.aa51b417.js); dpl_J9fLkMzG… (a03b244, READY, main.dd4591ad.js: `op-calm-home:on` ×1, `op-one-add:on` ×1, the Lettering preview sheet ×1).
- dev bab382d and main 0597c8a are untouched by part 3.

## Flags (C8)
- New Vercel Preview entries scoped to the git branch exp/calm-home only:
  - `REACT_APP_FEATURE_CALM_HOME=on` (BQEAmHyJ…)
  - `REACT_APP_FEATURE_ONE_ADD=on` (xwSSol2Q…). Dev's one add entry is scoped to the dev branch, so without this entry the calm preview would have had one add off.
- Ask, Events and the where bar reach every preview already.
- Delete both entries with the branch if calm is dropped.
- Code check on the deployed builds:
  - The preview's main.aa51b417.js contains `op-calm-home:on` ×1 and `op-one-add:on` ×1.
  - Dev's live main.8404f96c.js contains `op-calm-home` ×0.

## Tests
- **Jest:** 1984/1984, both with calm on (plus Events, one add and Ask) and with calm off.
- **The pre-push gate on 046844d, calm off** (`tier.js --pre-push --base origin/dev`):
  - Jest 1983/1983 in all four modes.
  - 14/14 walks PASS on the local Events build, among them one-add 35/35, others 20/20, budget-goal 35/35, household-events-walk 119/119 in both views, and meal-auto-add 36/36.
  - So with the flag off, nothing the harness covers changed. The run's PUSH verdict is about dev and isn't acted on: part 3 waits for Dan's phone.
- **New walk `tools/harness/local/calm-home.js`** on a local calm-on build (the preview's flags), Harness B, under the house lock, reset before and after: **22/22 PASS**.
  - New household: "Let's build our list." with exactly one filled button. "Invite your household" shows (solo house). No "Coming up". "On deck tonight": "Choose a meal and what it needs goes on the list." + "+ Add a meal".
  - Prices off (the device default): the count shows and the budget line doesn't.
  - A meal and an event:
    - Order: Shopping list → Coming up → On deck tonight.
    - The count is the All view: home 8 + the hosted event's 3 = 11.
    - "~$45 of $150 · $105 to spare", the same figure as the List's line on the All pill, "~" included.
    - "IN 5 DAYS · SUNDAY, DEC 27" in Lato caps.
    - "Ingredients are on the list".
    - No "'s pick" line.
  - **The prompt's test passes:** pick the event's pill on the List, go Home, and Home's numbers don't change (11 and ~$45 before and after).
  - Q3: "Eating out instead? →" opens Leftovers / Eating out / Something else, and closes them again.
  - Over budget: "~$45 of $25 · $20 over".
  - Neither: no "Coming up" heading at all; On deck's empty state; the list keeps "8 things to get · ~$35 of $150 · $115 to spare".
  - Preferences:
    - Display → Text size → Lettering, then Shopping → Show prices.
    - Four choices, each in its own hand, one on.
    - Print applies at once and is kept (`op_lettering`). Ballpoint was put back.
- **Fixed during the walk:** the Journal choice fell back to a system face, because only the chosen face loads (V2). The chooser now loads one small Google Fonts sheet of the three hand faces, cut to the four labels' letters (`text=`). Choosing still loads one face's full file and nothing else.

## Answers to the open questions
- **Q1:** the date is in Lato caps ("TUESDAY, DECEMBER 22"; the event's line "IN 5 DAYS · SUNDAY, DEC 27").
- **Q2:** no "{member}'s pick". meal_placements holds only `updated_by` (the last writer), not who put the meal on deck, so the line is left out.
- **Q3:** with a meal planned, one "Eating out instead? →" under it opens today's hold-a-night choices in place.
- **Q4:** open, as asked.
- **Q5:** "Invite your household →" shows, because today's invite share opens directly from Home. It shows only while the house is solo and Home isn't on an event.
- **Gratitude Part A** (`listCardState`) isn't built, so calm restyles the list states that exist:
  - Live ("N things to get")
  - In the cart ("All N in the cart")
  - Build ("Let's build our list.")
  - Shopped doesn't exist yet. It comes with Part A.

## For Dan to judge
- The list's count and the budget are the All view: the home list plus every hosted event's items, the same item counted once. The event section repeats its own "3 things to get". Both follow the prompt (Home doesn't follow the pill).

## Dan's phone walk (the spec's Verification step 2, on the preview)
1. No section has a card around it; thin rules separate them; nothing new sits above the nav bar.
2. Every turquoise text action ends in →. "Ingredients are on the list" has no arrow.
3. Numbers and dates stay in Newsreader or Lato under all four Lettering choices. Only the labels ("Shopping list", "Coming up", "On deck tonight") change hand.
4. Lettering: each choice applies at once and survives a reload. It's per device: a second phone stays as it was.
5. Text size XL and XXL: labels and content scale, nothing clips, and the content still stops above the nav.
6. Budget line:
   - Prices off: no line.
   - Prices on with a goal: the List's All figure, "~" included.
   - Over the goal: "$Z over" in the over colour.
7. Coming up: with no upcoming event the section is gone, heading and all.
8. A fresh household:
   - One filled button on the screen.
   - The three hold-the-night buttons do what today's tiles do.
   - "Invite your household →" opens the share sheet.
9. The list states you can reach (Live, In the cart, Build) look calm. Shopped waits for Part A.
10. With a planned meal, "Eating out instead? →" opens the choices, and tapping one holds the night as today.
11. "1 you already have · Review →" opens the same review as today, and × dismisses it as today.
12. Header: a solo house reads "Provisions" and a shared house "OurProvisions". Both are legible with and without a photo.

## Owed before any of this goes to dev
- tier.js has no calm build yet, so calm-home.js runs by hand on a calm-on local build.
- Map calm-home.js and the calm files (src/lib/homeCalm.js, src/lib/lettering.js) in walkmap.json.
- Add a `calm` build to the harness in the round that brings calm to dev.

Stopped here. Nothing goes to dev until Dan has judged it on his phone.
