Reported: 2026-12-24 12:09 ET · dev 49a692d · main 29d553b · re: f9d10cf Part 1, the nightly · prompt f9d10cf

**Pushed to dev without asking** (verdict PUSH: harness and comments, no app behaviour change).

**What changed (`49a692d`, on its own)**
- After the checkout, `nightly.sh` compares itself with the copy it just fetched. If they differ, it starts again from the new one, once.
- GATE-ELIGIBLE now needs calm green too. That makes four builds, and the report says four.

**Tonight:** the clone's old copy already had the calm build, but not the restart or the four-build gate. I moved the clone to `49a692d` by hand, and its script now matches dev's. The 02:30 task runs that copy, so tonight's gate needs all four builds.

**What ran**
- Jest in 4 modes: 2070 of 2070 in each.
- The smoke set: 11 of 11 walks, on a local build of `49a692d`.
- The restart, in a throwaway clone: no restart when the script was unchanged, exactly one when it was newer. The first real restart will be on the next night the script changes.
- Not run: a post-push walk set. No walks map to this change; tonight's nightly covers it.

**What still assumed calm Home is off on prod**
- Fixed: the calm comments in `featureFlags.js`, `PROMOTION_TEMPLATE.md` (now four builds and all five markers), and a comment in `tier.js`.
- `walkmap.json`: no note says prod is off. **But the pre-push walks still run on the "events" build, with calm off, so they don't test the Home that prod shows.** Only the nightly and the same-day gate do. Switching pre-push to the calm build is one setting. Dan's call.
- The nightly's calm set is 8 walks in phone view only. Desktop calm isn't covered.
- `ROADMAP.md` (NOW) and `ARCHITECTURE.md` ("dev's three builds") are out of date. Those wait for SESSION END.
- Also stale, not calm: the `featureFlags.js` comments saying One add, Events and Where bar are off in Production. I left them alone.
- `featureFlags.js` isn't mapped in `walkmap.json`, so tier.js asks for it to be mapped. Not done yet.

Next: Step 0 of the one wrap-up, reported separately before any building.
