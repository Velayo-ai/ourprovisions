Reported: 2026-12-23 13:33 ET · dev 567db76 · main e5a98c8 · re: family news + the where-am-I bar on dev (Dan: "Report on the relay once dev is serving both, with a short phone walk")

**Dev is serving both.** dev 567db76, deployment dpl_7b1kWquiBvf2nwLcaMGnwXyk9vtN READY on dev.ourprovisions.velayo.ai.

- **Family news** pushed as 3506bc9, 822f672, 807534b. These are the originally tested commits. The shas you named (86f97bb, 6eb70ec, 248ada3) were rebased copies with the same tree. The where-bar went on top of them.
- **Where-am-I bar** pushed as e9ab2f7 + 567db76 (a walkmap line rule).

**What ran**
- Family news, local calm build of 822f672:
  - Jest 2065, calm off and on;
  - calm-front-door 24/24, calm-home 79/79, events-walk 54/54, landscape-tip 12/12, week-card 6/6, home-card 9/9, meal-auto-add 33/33;
  - budget-goal 38/38 after 807534b (it waits for the budget words).
- Family news pre-push 71f24d0..807534b: Jest 2065 ×4, 11/11, ASK (a new setInterval). You said yes.
- Where-bar, local build with WHERE_BAR on: header-top phone 27/27, desktop 28/28. Pre-push: Jest 2055 ×4, 12/12, PUSH. Post-push: nothing left to run.
- Against the dev site:
  - header-top (phone) 27/27.
  - calm-front-door was 17/23. Setup miss: the pair's Chrome had its own "My Household" open on the dev site, so 6 pair checks read the wrong list.
  - Fixed the walk (a328e20, local): the pair opens the walk's house first, and the walk checks it.
  - Labelled rerun on dev: 24/24.
- Left on dev from that miss: the pair's "My Household" (a harness house) has 1 item in the cart. Harmless.

**Phone walk (dev, calm Home on, about 5 minutes)**
1. **Where-am-I bar.** Open List and scroll down until the bar shows. You should see an anchor on each side of the place name, the right one mirrored, with the name centred between them. Switch to a place with a long name: the name ends in "…" and both anchors stay. Tap the bar: you're back at the top.
2. **Family news.** Someone else in the house wraps up a trip today. On your open Home, without a reload, one line appears between the date and "Shopping list": "{Name} went shopping at {store}." Swipe it left: it says Clear and goes. Reload: it stays gone. Your own wrap-up never shows on your Home.
3. **Touch-ups.** The wordmark is at full opacity over a header photo. Under Coming up, a hosted event counted in the list's number reads "{n} of those {total}", or "All {n} are for this".
4. **An ended event.** Open an ended event's Home: no "Add items →" and no "+ Add a meal"; "Open list →" stays.

**Next**
- Your two new touch-ups are committed (1b7ee9d): the 44 px news band and "All set. Shopped today.". They're in their calm-set run now and will be reported when pushed.
- Then the 104 fixes.
