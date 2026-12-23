Reported: 2026-12-23 13:01 ET · dev 71f24d0 · main e5a98c8 · re: Dan's four-step list — step 4 (family news, SPEC_trip_records §4)

## Step 4: family news built and green — ASK BEFORE PUSH (a new poll), waiting for Dan's yes

Local dev 3506bc9 + 822f672 + 807534b on 71f24d0 (origin/dev). Not pushed.

**What it does (calm Home only):** one quiet line between the date and Shopping list — "Dan went shopping at Market Basket."
("Dan went shopping." with no store) — the newest trip someone else in the place wrapped up today: trip_records (102),
its cycle closed, not answered "testing", not the viewer's own, with a wrapper whose first name the place knows. An event's
Home reads only its own rows; a home its own and its hosted live events'. Rows sharing a session are one trip.
- **Read:** `trip_records` select = id, household_id, session_id, wrapped_by, wrapped_at, store_name + embeds
  provision_cycles!inner(closed_at), shopping_sessions(reality_answer). **No money column** (Jest pins it). From local
  midnight, newest 20, when Home shows and **every 20 s while it stays** (the catalog poll's pace) — the ASK trigger.
  A failed read is a console.warn and keeps the last line.
- **Clear:** SwipeToRemove "Clear", no Undo, kept per record on the phone (localStorage op_news_cleared, newest 100).
  A cleared newest trip leaves nothing until a newer trip; an older trip of the same day doesn't take its place
  (calm-front-door caught that on the first run: earlier runs' trips came back after the swipe; fixed in 822f672).
- **Look:** Newsreader 18 (the headlines' growth, so it stays under them at XXL), #2B211B, 2 lines max, no label or
  arrow; 20 px under the date, 24 px above Shopping list; .op-name (masked in replay), nothing added to CHROME_ALLOW_LIST.

**Checks:**
- Jest: lib/familyNews (10: words, select, each skip, one trip per session, cleared, events) + Home render (order, no
  label/arrow, CSS) + App source. 2065 × 4 modes, calm off/on.
- Calm set on a local calm build of 822f672: Jest calm off/on 2065; walks 8/8 after one labelled rerun —
  **calm-front-door 24/24**: after this user's Wrap up, the pair's open Home says "Harness went shopping." between the date
  and the list, Newsreader 18, without a reload; this user's Home never shows their own trip; the pair swipes it away,
  gone, still gone after a reload. calm-home 79/79 (it clears today's records on its phone first, for its date → list
  gap). budget-goal went red once on a walk race (read the calm line before its budget words loaded) — fixed to wait up
  to 8 s (807534b), rerun 38/38. events-walk 54/54, landscape-tip 12/12, week-card 6/6, home-card 9/9, meal-auto-add 33/33.
- Pre-push (events build): Jest 4 modes 2065 each; smoke 11/11; **VERDICT ASK BEFORE PUSH** (the setInterval line).
- Specs: SPEC_trip_records §4 "As built"; SPEC_home_calm "Family news, built". walkmap maps src/lib/familyNews.js.
- Not done: a real store name (the harness trip had none: the "at {store}" form is Jest-only); Dan's phone look.
