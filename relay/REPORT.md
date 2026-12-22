Reported: 2026-12-22 08:39 ET · dev bab382d · main 0597c8a · re: Calm Home round 2 (SPEC_home_calm Amendment 1) + Dan's Helm addition · prompt 08f41ad

# Calm Home round 2: preview ready on exp/calm-home 03dbe06. Stopped for Dan's phone.

**First (the 12-22 nightly):** reported separately on the relay (6cd3a63).
- The failures were the nightly clone's setup: it was missing the Clerk test key.
- I added the key. The rerun on bab382d passes 4/4 with every check run.
- household-events-walk stays in quarantine. Nothing in the app was touched.

**Preview:** https://ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app
- dpl_EuH8jENe…, READY, main.156a458c.js.
- `op-calm-home:on` ×1 and `op-one-add:on` ×1 are in the bundle.
- Dev's live main.8404f96c.js has `op-calm-home:on` ×0.
- Nothing went to dev or main. No migration, no RPC.

**Screenshots at 390, default text and XXL:** https://claude.ai/artifact/3DKMKGVsPFVU374L6kHJWL
- Eight states, as the prompt lists. The header photo is a stand-in the walk uploads and removes.
- Round 1's page is unchanged.

**Commits on exp/calm-home** (a03b244 → 03dbe06):
- 526932b: SPEC_home_calm Amendment 1, plus the D12 note in SPEC_nav_helm.
- 4eccb7a: the app and its Jest.
- c94339c, 03dbe06: the calm-home walk.

## What changed
- **A. The list's headline** (`lib/homeCalm` `calmListHeadline`, 22 px Newsreader, two lines then an ellipsis). The count sits quietly under it in Lato 15, left out for 1–3 items. The event's count is quiet too.
  - On the preview: "For Holiday dinner, Lemon Chicken and the house." · "For Lemon Chicken and the house." · "Potatoes, Tomatoes, Garlic and 11 more." · "Apples and Carrots."
  - "Newest added" is each home row's newest add time, from the contributor read the list poll already makes (no new query).
  - An event's rows carry no add time, so in the 1–3 case they come after home rows.
  - Masked in replay; nothing was added to CHROME_ALLOW_LIST.
- **B. Spacing**, measured on the preview's state between line boxes: 28 / 4 / 6 / 6 / 12 / 20 / 21 / 6 / 20 / 21 / 4 / 6 / 12. Every gap is within 1 px of the table.
  - Text actions keep 44 px tap areas, and none overlap (checked).
  - **Target met:** at 390×844 with a photo and default text, the dinner and "Ingredients are on the list" end **41 px above the nav**.
- **C. "Change of plan? →"** replaces the swap and "Eating out instead?". It sits beside the night's own action and opens in place; a second tap closes it.
  - A meal next: its own row, "Tacos" over "Next in your week". It runs the swap.
  - The three buttons follow; there's no "Or hold the night" label here.
  - Eating out next: it shows once, as its own button with "Next in your week". A tap swaps it forward; no second Eating out is made (read back).
  - Eating out tonight: the link shows, Eating out is left out of the buttons, the × stays, and the meal row swaps back.
- **D1.** The wordmark is 30 px, with "Provisions" in italic 500, with or without a photo. The greeting (34) is the largest line. The household's small / hidden setting still wins.
- **D2.** "Everyone in the house can add to it." is back under "Let's build our list." It now stays when the staples tip shows.
- **D3.** The staples tip has no leading "·" and sits on its own line, 16 px under the buttons.
- **E. Helm (Dan's addition, amends SPEC_nav_helm D12).** On calm Home the helm compacts once the greeting and date have scrolled off, and goes full again when they're back.
  - It uses the same hook and the same 8 px band, with a marker under the date. There's no + on Home.
  - A Home that doesn't scroll stays full.
  - At default text, the event + meal Home overflows by only 65 px, so it never compacts. At XXL it does.
  - Flag off, Home is unchanged.

## Tests
- **Jest:** 2004/2004 with calm on (plus Events, one add and Ask), and 2004/2004 with calm off. Lint is clean.
  - New: calmListHeadline, one case for each table row and each rule.
  - New: Change of plan with a meal next, with Eating out next, Eating out tonight, nothing next, and the second tap closing it.
  - New: the D2/D3 markup and the helm marker.
- **Flag off:** today's Home is unchanged.
  - The HomeCalm structure tests pass.
  - With the flag off, Home gets no marker and the helm rule is `view !== "home"` as before.
  - The deck's actions row reads as it did.
- **calm-home.js on a local calm-on build of 4eccb7a (Harness B): 41/41 ALL PASS**, including the spacing table, B's target, every C path and E.

## E. The preview's 7 nightly FAILs on a03b244, rerun on the round-2 build (local, the one-add walk set)
The nightly's logs for these had been overwritten by the dev builds that ran after them, so I reran the seven.

**Expect the old Home on purpose.** These are owed before dev: a calm build in tier.js, and calm-aware branches in these walks.
- **home-card 3/8:** looks for today's list card (`.home-list-card`), "List" eyebrow, Playfair headings and "Build or choose a meal…".
- **week-card 4/6:** expects the label "ON DECK" and only "Add to list". Calm shows "On deck tonight" and adds "Change of plan? →".
- **landscape-tip, phone 10/12:** reads the tip and line inside `.home-list-card`. Calm shows both in its own section (see D2/D3).
- **budget-goal 33/35:** "Home shows no budget strip". Calm Home brings the budget line back by design (B8), and its figures were right ("~$4.50 of $0.86 · $3.64 over").

**Pass on the round-2 build:**
- idle-tap 5/5.
- sheet-frame desktop 64/64 (phone 55/55).
- checkoff-jump desktop 15/15 (phone 15/15).
- I can't name the exact failing check from the nightly, because its logs were overwritten. They were remote runs on the preview: checkoff-jump desktop is a known machine flake, and the other two passed here unchanged.
- Nothing broken was found, so nothing was fixed for E. Tonight's nightly runs them on 03dbe06.

**Also owed before dev** (from round 1):
- Map calm-home.js, `src/lib/homeCalm.js` and `src/lib/lettering.js` in walkmap.json.
- If calm is killed, delete the two scoped Vercel variables (BQEAmHyJ…, xwSSol2Q…).

## For Dan to judge
1. **Casing:** the rule says "casing as typed", but the examples are lower case. Seed items are stored capitalised, so it reads "Apples and Carrots." and "Potatoes, Tomatoes, Garlic and 11 more." Lowercasing seed names mid-sentence is a one-line change if you want "Apples and carrots."
2. **Place:** "Change of plan? →" sits on the same row as "Cooked it →" or the ×, which keeps tap areas from stacking. At XXL, "Something else" fills its button edge to edge.

## Dan's phone walk (preview, spec Verification step 2 + Amendment 1)
1. **Headline:** open the preview with a list, an event and a planned meal. Does the headline read like a person ("For {event}, {meal} and the house.")? Is the count quiet under it?
2. **Spacing:** groups sit close, with room between sections. With your header photo, are the dinner and "Ingredients are on the list" above the nav?
3. **Change of plan:** tap "Change of plan? →". Check the next meal's row and the three buttons. Tap it again to close. With Eating out next, tap it: it should swap, not add a second one.
4. **Eating out tonight:** on a night held as Eating out, the link shows (with a next night), Eating out isn't offered, and the × still removes the night.
5. **Item names:** take the list down to 1–3 items. Does naming them feel right, and the capitals (see judgement 1)?
6. **No photo:** the wordmark should be lighter than the greeting.
7. **New household** (a fresh test house): the line under "Let's build our list." is there. Turn the phone sideways for the staples tip.
8. **Helm:** at XL / XXL, scroll down. The helm goes compact once the date is off screen, and full again at the top. At default text a short Home stays full.
9. **Text size XXL:** nothing clips, and the content still stops above the nav.
10. **Round 1's checks still hold:** Lettering choices, prices off means no budget line, and the List's pill doesn't move Home.

Stopped: nothing goes to dev until Dan has judged it on his phone.
