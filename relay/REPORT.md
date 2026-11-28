Reported: 2026-11-28 17:49 ET · dev 1c9e548 · main e93b265 · re: Home — card headings one step below the greeting, Playfair regular; the empty LIST card's subtitle · prompt: none (pasted directly in Claude Code)

# Done on exp/one-add (d356962): the greeting is Home's largest text, both card headings sit one step below it in Playfair regular, and the empty LIST card has its subtitle. The preview rebuilt and the full harness set passes on it. dev and main are unchanged.

## The change (flag on; flag off unchanged)
- **Sizes:**
  - **Greeting:** 22.4 → 28 ("Good evening, Cody"), keeping its rate on the text-size setting.
  - **Card headings:** stay at 24 and drop from bold to Playfair regular. That covers "Let's build our list.", "What sounds good?", the with-items states like "N things to get", and a meal's name on ON DECK.
  - **Before:** the headings (24 bold) were bigger than the greeting.
- **Flag off:** both rules apply only under the flag-on marker (`.app-root[data-op-one-add="op-one-add:on"]`), so flag-off Home is untouched.
- **The empty LIST card's subtitle:** "Everyone in the house can add to it.", in the meal card's subtitle style (`.deck-status`: Lato 14.7, the same colour and line height). It shows only on the empty card.
- **The landscape tip:** when it shows, it takes the subtitle's place. The tip stays where it was, beside "+ Add items" ("+ Add items · or turn your phone sideways for our staples"), because its "or …" wording reads as a continuation of the button. Moved under the heading it would read oddly.
- **Larger text sizes:** with the text-size setting up, the greeting still outgrows the headings (28 at rate 0.4 against 24 at rate 0.5). The headings would only catch up at a text scale of 6.

## Harness
- **`home-card` (16/16):**
  - Empty: the subtitle's text, in the meal card's subtitle style (or absent while the tip shows).
  - Empty and with items: the greeting (28px) is bigger than every card heading (24px, weight 400, Playfair) and than every other visible text on Home.
  - With items: no subtitle.
- **`landscape-tip` (13/13):** the subtitle is absent while the tip shows, and back once the tip stops (after 3 shows).
- **Screenshot:** `qa/one-add/home-headings.png` (local, untracked).

## Tests
- **Jest:** 1420/1420 with the flag off, and 1420/1420 with it on.
- **Push:** exp/one-add only, 9d1d2a9 → d356962 (one commit).
  - **git ls-remote before:** dev 1c9e548, main e93b265.
  - **After:** dev 1c9e548, main e93b265, both unchanged.
- **Preview:** `dpl_CwywBAervyYDSvUYid9g9N82qDAp`, READY, built from d356962.
  - Bundle `main.36ef0b74.js`.
  - The app on the alias shows the build tag "dev · d356962".

**Full harness set on the preview:**

| Check | Result |
|---|---|
| home-card | 16/16 |
| landscape-tip | 13/13 |
| rail-swipe | 10/10 |
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 24/24 |
| feeder-rail | 17/17 |
| done-count | 7/7 |
| week-card | 4/4 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| picker-frame | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |

- **Test house read back afterwards:** 0 live list rows, 0 live meals, 0 open placements, 0 custom catalog items, 0 open shopping sessions.

## Next
The View & filter sheets prompt arrived after this push had gone out. As asked, it follows as its own push and relay report.
