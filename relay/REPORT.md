Reported: 2026-12-23 04:37 ET · dev 3b73f95 · main e5a98c8 · re: Dan's "three things" (amendment at 56283a2d; trip records to dev if green; calm Home on exp for a walk) · prompt 17adf35

# Prompt 17adf35, parts 1 and 2

## Part 1: trip records are on dev

**Pushed to dev on Dan's yes** (bab382d..d144266, 7 commits). Both of his conditions were met.
- **A fresh full pre-push on the exact head, d144266, was green.**
  - Jest passed in all 4 modes, 1969/1969 each.
  - All 12 walks passed in 4.8 min, including others at 20/20.
  - The verdict was ASK BEFORE PUSH because of the migration and data hunks. Dan's yes covers that.
- **102 is applied and read back on dev.** I read it again just before the push:
  - The database is dev's (7642734024280108049).
  - The ledger has 20261223071026 102_trip_records.
  - record_trip's md5 is 0c876fef…, the same as the file.
  - trip_records grants are authenticated = SELECT only.
- The earlier red (others 1/2) was the pair's sign-in retry signing in on the dev site rather than localhost. That's fixed in d144266.

**After the push:**
- The post-push run had nothing left to run, because every mapped walk ran before the push.
- **The trip-records walk on dev: 12/12 (3b73f95).**
  - Its first run failed 10/12. Both failures were on the online trip and were the walk's mistake. The walk expected All done's "About $12.47" with Bananas unpriced, and B11 only shows that line when every item is priced. The record itself was right: 3 in the cart, 2 priced, 12.47, goal 120.50, my session, the store's name.
  - The labelled rerun, with a 5 s wait, failed the same way. It found no money line at all, which pointed at the walk, not the app.
  - With the corrected walk: 12/12.
- trip-records was mapped by a rule but sat in no full set, so the nightly would never have run it. It's now in full.events.
- Setup miss, not a red: the closing reset of idle workers 2–4 said SIGNED OUT on the dev site (their browsers are signed in on localhost). Next time this runs alone it'll use `--workers 1`.

**Not on prod.** 102 and the client stay on dev. Prod needs 102 applied before the client promotion, on Dan's yes.

**Phone check, dev:** wrap up a trip as usual. Nothing on screen changes. The record is only for the family news line, which comes later.

## Part 2: calm Home, Amendment 3, on exp/calm-home for Dan's walk

Re-read at 56283a2d. The amendment hasn't changed since; the newer 63edf57 touches only the account deletion and welcome specs. Built on exp/calm-home: 4fe35bc (app), 30731bf (harness), 5201e2f and 00a171c (fixes), eec4f7d (walkmap).
- **A. Where it opens.**
  - A new open lands on Home, unless this person's own trip is under way; then it opens on the List.
  - A link (invite, gift, ?ref) keeps its own landing.
  - The app's own #/ hashes are marked, so a restored tab or Back doesn't count as a door. A manual reload stays where it is.
  - After 60 minutes away it goes back to Home. That doesn't happen during an own trip, with a sheet open, while a recipe is being edited, or with typed text in a field.
- **B. The list line opens the List.**
- **C. The wordmark setting works under calm.** Large 28 px, Small 20, Hidden removes it. Flag off is unchanged (42 / 28).
- **D. "All set."**
  - After a trip, with nothing left on the list, the card shows "All set." and "Shopped today." (or the day), with an outline + Add items button.
  - This shows for 7 days, then the card goes back to building the list.
- **The "Before calm Home reaches dev" list is done:**
  - a calm build in tier.js and the nightly;
  - Jest with calm off and on;
  - walkmap full.calm and smoke.calm;
  - two new walks, calm-home and calm-front-door (the latter with two people).
- **Tests:**
  - Jest 2030/2030, calm off and on.
  - The calm set on a local calm build: all 7 walks green. calm-home 70/70, calm-front-door 21/21, home-card 6/6, week-card 6/6, landscape-tip 12/12, budget-goal 38/38, meal-auto-add 33/33.
- **Preview:** https://ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app/ (eec4f7d, READY).
- **Gallery updated:** "Calm Home at 390, Amendment 3". It adds All set, the wordmark at Large and at Small, and refreshed shots.

**Dan's phone walk on the preview:**
1. Close the app with items on the list and open it again: Home.
2. Start a trip, close the app, open it again: the List.
3. On Home, tap the list line: the List opens.
4. Settings › wordmark: Large, Small, Hidden. Each changes the header straight away.
5. Wrap up a trip, then go Home: "All set." and "Shopped today."
6. Leave it on another app for over an hour (or overnight), then come back: Home.

**Not merged to dev, as Dan asked.** On his yes: the flag goes on for dev and Preview and stays off for Production, and I confirm production has no calm Home. Then the family news line (SPEC_trip_records §4).

**Still open from the nightly:** undo-loop, checkoff-jump on desktop and meal-confirm-timing on the old exp preview look like machine or SSL problems. I haven't looked into them yet.

## Next: part 3, account deletion

The spec is filed (27bd85a). The code reading is under way and the migration (103) is being drafted. Nothing touches a database. Separate report.
