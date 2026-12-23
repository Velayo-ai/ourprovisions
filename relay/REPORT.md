Reported: 2026-12-23 12:25 ET · dev 71f24d0 · main e5a98c8 · re: Dan's two calm Home touch-ups (wordmark opacity; Coming up's share)

## Pushed to dev without asking — calm Home touch-ups (Amendment 5)

1. **The wordmark at full opacity over a photo too**, same sizes (Large 28, Small 20, Hidden none, the 16 px band); the
   settings preview follows. `wordmarkLook` drops its `photo` option. Flag off unchanged (Small 0.8).
2. **Coming up says its share of the list's number.** When Coming up's event is one the All view counts (hosted here and
   in its combined window: auto/always, not "Never"), the list's line shows a number, and the event has open items:
   "**{n} of those {total}**", or "**All {n} are for this**" when they're every one. Otherwise today's "{n} things to get":
   a standalone or another place's event, a "Never" event, a line showing 1–3 names, nothing open. n = the event's open
   rows (quantity > 0, not bought). lib/homeCalm `calmLineShowsCount` + `calmEventShare`.

**Checks:**
- Jest: wordmarkLook (calm 1 with/without photo, banner + preview; flag off 0.8), calmEventShare (counted / not / names /
  nothing open / all / a count that doesn't fit), calmLineShowsCount, CalmEventSection with and without a share.
- Calm set on a local calm build (main.7b9b3c1a.js): Jest calm off/on 2053 each; **8/8 walks**: calm-home **79/79** (opacity
  1 over a photo, Large + Small; "both" reads "3 of those 11"; at the end a hosted event's 3 + the home's 2 → "3 of those
  5", the home's 2 removed (the line names the 3) → "3 things to get", a 4th on the event → "All 4 are for this";
  screenshots calm-share, calm-share-all), calm-front-door 21/21, events-walk:phone 54/54, budget-goal 38/38,
  landscape-tip 12/12, week-card 6/6, home-card 9/9, meal-auto-add 33/33.
- Pre-push (events build): Jest 4 modes 2053 each; smoke **11/11**; VERDICT PUSH. Pushed f49e3df..71f24d0.
- Post-push: household-events-walk:phone against dev (calm on), running. Heads-up: its E26 lines expect "{n} things to get"
  for a counted event; where the home's line shows a number they'll now read "n of those N". I'll make the walk
  calm-aware if it goes red (it's quarantined, so it blocks nothing).
- Spec: SPEC_home_calm Amendment 5 (replaces Amendment 4 item 2's fade over a photo).
