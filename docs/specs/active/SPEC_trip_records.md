# SPEC — Trip records: remember a finished trip

*Design chat, 2026-12-22 (Dan). Status: approved to spec; the migration needs Dan's go before it touches dev. Destination: `docs/specs/active/`.*

## Why

Two things Dan wants need the same missing fact, that a trip was really finished:

1. **Family news on Home:** "Dan went shopping at Market Basket."
2. **Trip savings, later:** "Three trips in a row, all in budget."

Today a wrap-up and an 8-hour expiry both only set `shopping_sessions.ended_at`, so they look the same (Claude Code's Step 0, relay `d5039f1b`). Nothing keeps what a trip came to, and list rows are reused, so past trips can't be rebuilt. History starts on the day this ships, which is the reason to do it before the savings feature is designed.

## Decisions

| # | Decision | Why |
|---|---|---|
| T1 | **A new table, one row per finished list.** Not new columns on `shopping_sessions`. | A trip can be wrapped up with no open session, one trip can close a home list and an event's list, and clients can update their own session rows directly. |
| T2 | **The database works out the numbers;** the phone sends only which trip and when. | A total from the phone could be stale or wrong. |
| T3 | **Only through one function.** Clients can read rows, never insert, change or delete them. | A record people can edit isn't a record. |
| T4 | **It never gets in the way of wrapping up.** | "You can always get the job done." |
| T5 | **Nothing in the cart, no record.** | Closing an untouched list isn't a trip. |
| T6 | **A record counts only once its cycle has closed.** | If the wrap-up fails after the record is written, nobody hears about a trip that didn't finish. |
| T7 | **No location, no item names.** | Not needed for either feature. |
| T8 | **Recorded whether or not someone shows prices & budget.** That setting is per person and only decides what's shown. | Two people in one house can choose differently. |

## 1. The table: `trip_records` (next free migration number; 102 when this was written)

| Column | Notes |
|---|---|
| `id` | uuid, primary key |
| `household_id` | the list that was finished: a home or an event. Not null, `on delete cascade` |
| `cycle_id` | the cycle being closed. **Unique**, so a retry updates the same row |
| `session_id` | the shopper's session, if there was one. The home row and any event rows from one trip share it |
| `wrapped_by` | users.id. **Nullable**, so account deletion can clear it |
| `wrapped_at` | the moment of the tap, not the reconnect |
| `store_name` | copied from the session's `store_name_raw`. Null if none |
| `cart_items` | rows in the cart, more than 0 |
| `priced_items` | how many of those had a price |
| `cart_total` | quantity × price over the priced rows, numeric(10,2) |
| `goal` | that place's **own** `budget_goal` at that moment, home or event; null when it has none. An event never takes the home's goal. *(Changed 2026-12-23: the List already measures an event against its own goal, and this can't be recovered later.)* |
| `created_at` | |

- Index on `(household_id, wrapped_at desc)`.
- **RLS on.** Select: `is_member_of(household_id)`. No insert, update or delete policy.
- **Grants:** `authenticated` gets SELECT only; nothing for `anon` or PUBLIC. Follow 068's explicit pattern and its verify list.

## 2. The function: `record_trip(p_cycle_id uuid, p_session_id uuid, p_wrapped_at timestamptz) returns uuid`

Security definer, pinned search path, execute for `authenticated` only (the 051 pattern).

1. Read the cycle's household. Not a member → `42501`. If the cycle is already closed, return the existing row's id or null, and write nothing.
2. The session, when given, must be the caller's own, and belong to this household or to the home that hosts this event. Otherwise treat it as null; don't fail.
3. `p_wrapped_at`: never later than now, never before the session (or the cycle) started.
4. Count the household's live rows that are in the cart now. None → return null, write nothing.
5. Work out `priced_items` and `cart_total` with **the same price rule the List uses** (Step 0 below).
6. Insert, or on the same `cycle_id` update. `wrapped_by` is the caller.

## 3. The client

- **Call it just before `archive_trip_items`,** because archiving empties the cart. Three places: `wrapUpTrip`, `replayQueuedWrap` (with the queued `tapAt`) and `closeEventList` (each event's own cycle).
- `wrapUpTrip` clears `activeSessionRef` first today, so hold on to its id.
- **Best effort:** wait at most 3 seconds, then carry on. Any failure is a `console.warn`: no toast, no retry. If the call lands after the archive, the cart is empty and it writes nothing.
- A replay must not run without it when it's the call that failed: the record is lost, the wrap-up still finishes.
- No visible change in this part.

## 4. The first use: family news (on `exp/calm-home`)

Part B of the round 3 prompt, with its source now settled. One quiet line between the date and "Shopping list".

- **Source:** the newest `trip_records` row with `wrapped_at` today on this phone, for the open place or an event it hosts, whose cycle has closed. Skip the viewer's own, rows with no `wrapped_by`, and any session answered "testing". Rows sharing a `session_id` are one trip.
- **Words:** "{First name} went shopping at {store}." With no store: "{First name} went shopping."
- **Select only** `id, household_id, session_id, wrapped_by, wrapped_at, store_name`. Never the money columns.
- **In an event,** only that event's own rows show.
- **When it goes:** at the end of the day, or when a person swipes it away on their own phone (`SwipeToRemove`, labelled "Clear", remembered per record on the device, no Undo). A newer trip replaces it.
- **Look:** Newsreader 18 px, normal ink, up to two lines, no label, no arrow, not in handwriting. 20 px under the date, 24 px above "Shopping list".
- Read on the slow poll. Masked in replay; nothing added to `CHROME_ALLOW_LIST`.

**As built (2026-12-23, on dev behind the calm Home flag; Dan: "build it on dev, behind the calm flag", not on exp/calm-home).**
- `lib/familyNews` (pure): `FAMILY_NEWS_SELECT` is the six columns plus two embeds the rules need, `provision_cycles!inner(closed_at)` (the cycle has closed, T6) and `shopping_sessions(reality_answer)` (testing); no money column. `pickFamilyNews` skips the viewer's own, no `wrapped_by`, testing, not closed, not today on this phone, another place, and a wrapper with no first name to show (an event guest's trip seen from the host home); the newest left wins. Once this phone has cleared that newest trip, nothing shows until a newer one (an older trip of the same day never takes its place). Rows sharing a `session_id` are one trip: one line, the store from any of them, cleared together.
- The read (App.js): while calm Home shows, for the open place (an event: `[event]`; a home: `[home, …hosted live events]`), `wrapped_at` from local midnight, newest 20; then every 20 s (`FAMILY_NEWS_POLL_MS`, the catalog poll's pace) while Home stays. A failed read is a `console.warn` and keeps the last line.
- Names: the place's member list (`householdMembers`, host members included in an event), first word of `full_name`.
- Cleared: `op_news_cleared` in localStorage, the trip's record ids, newest 100 kept. `SwipeToRemove` with "Clear", no Undo, no keyboard path (as the spec's swipe).
- Look: `.calm-news`, Newsreader 18 with the headlines' growth (k .45, so it stays under them at XXL), `#2B211B`, two lines at most; 20 px under the date, 24 px above "Shopping list" (the first section's 28 becomes 24). `.op-name` on the line.
- The swipe band (Dan 2026-12-23, SPEC_home_calm Amendment 6): 44 px for one line, edge to edge, square, sand `#F1E7D8`, "Clear" in `#6F5A45`; its height comes out of the 20 / 24 margins, so the line doesn't move.
- Verify: Jest (`familyNews.test.js`, `HomeCalm.test.js`); calm-front-door's D step: after this user's Wrap up, the pair's open Home turns to "{First} went shopping[ at {store}]." between the date and Shopping list without a reload, this user's Home shows none, the pair swipes it away and it stays gone after a reload. calm-home clears the house's records from today on its phone first, so its date → list gap is measured without a news line.

## Out of scope

The savings feature and its wording, any backfill, receipts, live "is at the store", news between households.

## What else it touches

- **Account deletion (`SPEC_account_deletion`):** clear `wrapped_by` with the person's other ties; purge `trip_records` with a solo place. Add both to A4/A5, and note that its migration number moves.
- **Privacy policy:** section 02, "How a trip goes", lists when a trip starts and ends, the order, and the store. Add "and what it came to, from the prices on your list". Publish before or with the prod release.
- **Estimated prices (`IDEA_price_estimates`):** when those ship, a record needs to say how many of its prices were estimates.

## Step 0: read before building, and report anything that contradicts this

1. The List's exact price rule. **Answered 2026-12-23:** the row's own price, else the catalog item's `price_hint`, else none. The List's event rows skip the hint today; they change to use it, so one item shows one price everywhere.
2. How "in the cart" is stored at the moment of a wrap-up, including rows checked by another member.
3. Whether the shopper's session is always on the home when they shop from All or from an event's pill.

## Verify

**Database (rolled-back proofs):**

| Case | Expect |
|---|---|
| 4 in the cart, 3 priced, a goal | 4 / 3 / the total / the goal |
| Nothing in the cart | no row |
| Called twice for one cycle | one row, updated |
| The cycle is already closed | no write |
| Someone else's session id | row written, `session_id` and `store_name` null |
| An event with no goal of its own, hosted by a home with one | goal null |
| An event with its own goal | that goal |
| Not a member | `42501` |
| Direct insert, update or delete by a member | refused |
| Select by a non-member | no rows |
| `anon` | no access to the table or the function |

**Client:** Jest that all three paths call it before the archive, that a failure or a timeout still finishes the wrap-up, and that an offline wrap-up sends the tap time.

**Walk:** wrap up online, offline then reconnect, and from All with an event shopped. Compare the record's total with the List's figure just before. Let a session expire: no record.

**Two people in one house:** A wraps up at a named store. B sees the line; A doesn't. B clears it, and it stays gone after a reload.

## Order

1. Migration on dev, **after Dan sees it and says go**.
2. The client part of section 3, to dev.
3. Section 4, on `exp/calm-home`, once dev is merged into it.
4. Prod: the migration first, then the client. Sections 1 to 3 don't wait for calm Home.
