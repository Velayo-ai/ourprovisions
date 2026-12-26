# design_handoff.md — promotion chat, 2026-12-26, last of the day (14:45 ET)

**Carries unmerged handoff `d93a60e`** (the money chat), which itself carries `c5c1393`. **Mark all three consumed.** The two earlier entries come first, word for word, then this chat's. **The plan for next time is the last "Next session" block, this chat's.** Where an earlier entry differs from this chat's, this chat's is newer.

**After merging:** move the nightly clone to the docs commit, then leave dev alone until the 02:30 run finishes.

## SESSION_LOG

### [2026-12-25] — [Cross] — The money side of 1.0 designed, built and checked on Dan's iPhone: trip total, a calm List, an estimate from the first item, on by default for everyone (dev `9c02a24`)
**Goal:** Get the trip total onto dev, then settle how money looks and reads in 1.0.
**Completed:**
- **Settled what 1.0, 2.0 and 3.0 cover, and the promise** (`PLAN_releases_1_2_3` in the Project). 1.0: a goal per trip, an estimate from typical prices that a family can correct, the trip's actual typed by hand. 2.0: accurate estimates and actuals from receipts and other sources, with an annual food budget. 3.0: takeout. Dan's promise: we tell you about what your shopping will cost before you shop, and we keep getting more accurate.
- **Designed the trip total and tuned it on Dan's phone** (`SPEC_trip_total`, P1 to P19): one question, then the answer in its place; the actual is judged against the goal only; "All set." is a one-time ending; Home asks with a link, not an open box. Dan gave the go for 105 on dev.
- **Designed the calm List** (`SPEC_calm_list`, L1 to L17): one quiet line of money under "Our list" and on the add sheet, "Estimate $60 · $140 remaining". No price on any row, no "On the list", no "added here" tag. "Set a goal" is teal, and the sheet is "Our goal".
- **Designed typical prices by category** (`SPEC_category_estimates`, G1 to G12; Dan's idea), so every item counts with nothing typed. Families can set a price for an item, or for a category they made. Reviewed 107; Dan gave the go for dev. **The estimate is now on by default for everyone.**
- **Found through Dan's testing:** wrapping up from an event's pill emptied the home's list (also in prod's code; fixed on dev, `0760f2e`); someone else's wrap-up left your trip open (fixed on dev, `1b258eb`); Edit item could save our price as the family's (fixed on dev, `4a79ffd`).
- **Proved the hidden-app polling on Dan's iPhone:** two minutes away, airplane mode, and through a film. Set `CLERK_SECRET_KEY` on dev. Saved Vercel's recovery codes, turned on Clerk two-step sign-in, and organised Bitwarden.
- **Dan called the round settled** at `0cbef55` (screens checked on his iPhone); `9c02a24` (G11, G12) followed. The one full test is prompt `987f5ce`.
**Unfinished:**
- **The full test's result.** Until it is green, none of this is ready for prod.
- **The small prod release** (dev to `f0a38f7` plus the event pill fix; no trip total, no migration): its overnight tests began at 00:15. Dan decides after the report. Until it ships, on prod tap **All** before wrapping up when an event's pill is picked.
- **The stuck scroll** on the add sheet (`0c62ed1`, 23:07): cleared by reopening the app; cause unknown; in the test prompt.
- **G11 not yet seen on Dan's phone:** turn the estimate off, close the app, reopen; it should stay off.
- **106 is a draft, applied nowhere** (records and closes a trip in one step; keeps the estimate too).
- **Leftover prices:** some saved "family" prices are ours, stored by the old Edit item bug. Count them on prod before the promotion. Clear nothing without Dan's yes.
- **Nothing tells a family the estimate was off,** because the finish shows actual against goal only. A quiet line may come later.
- **Not answered yet:** whether to leave out the goal invitation for new families (suggested, now that the estimate is on and "Set a goal" is teal); whether 1.0 launches free with billing in 1.1 (suggested); packaging the web app or rebuilding in Expo; dropping "3 nights." from the top line of calm Plan.
- **The start of a trip moves around too much** (Dan, 2026-12-26 00:47). On the first check-off the List changes in several places at once: the row closes up, the store card pushes the whole list down from above and later shrinks to one line, and the In cart row, the Wrap up bar and the Undo message appear below. Read from the code at `9c02a24`; not yet watched on his phone. Dan, 00:55: it may only bother him because he tests quickly, and the store question should stay prominent, because if it's too subtle nobody will use it. **Direction chosen at 01:00, after two sketches:** the store card floats down from the top over the list, so the list never moves, and "Shopping at Market Basket" stays at the top. The first check-off still starts the trip. Spec to write after the full test (`IDEA_smooth_trip_start` in the Project).
- **Next week, from the outage:** an alert that reaches Dan's phone, database monitoring, dev's compute size, what the app says when it can't reach the database.
**Next session:**
SESSION START
Goal: Read the two overnight reports, decide on the small prod release, then get the money round (trip total, calm List, category estimates) ready for prod, starting with 106 on dev.
State: Prod is main `a15a8b7` (rollback `dpl_Gk4NqKtwSFC3yStan9NnktaX1kW2`). Dev is `9c02a24`, with 104, 105 and 107 applied on dev only. 106 is a draft. The full test (prompt `987f5ce`; read it with `git show 987f5ce:handoff/PROMPT.md`, since this handoff replaced the branch) runs after the overnight release tests. Red walks in the 02:30 nightly are expected if they still read the old wording.
Done when: Dan has said yes or no to the small prod release; the full test's report says ready, or its failures have a plan; and 106 is reviewed and, on Dan's go, proven on dev.
Order after that (Dan, 2026-12-26 00:44; replaces the order of 2026-12-25): **the money round to prod → calm Plan to prod → account deletion, the new welcome and sign-in, and "Report this", together to prod → that is the 1.0 candidate → the iPhone app is built from it.**
**Files updated:** Project only: `PLAN_releases_1_2_3`, `GLOSSARY_money`, `IDEA_budget_periods`, `NOTE_prod_outage_2026-12-25`, `SPEC_trip_total`, `SPEC_calm_list`, `SPEC_category_estimates`. The three specs are already filed on dev and match.
**DB changes:** On dev only, applied by Claude Code on Dan's go: 105 (`trip_records.paid_total`, `paid_at`, `set_trip_paid`) and 107 (`household_categories.typical_price`, `set_household_category_price`). Nothing on prod.

### [2026-12-26] — [OurProvisions] — The small release live on prod (main `f864c15`); the money round tested and ready on dev; event pills only when an event has items
**Goal:** Read the overnight reports, decide on the small release, and clear what stands between the money round and prod.
**Completed:**
- **Sent the small release to prod** on Dan's yes: main `f864c15`, `dpl_H6hLUdpymtkjKyMqGq1TFBwtPhwN`. It stops the app asking for updates while hidden, and fixes wrapping up from an event's pill emptying the home's list. On Dan's phone, reopening and coming back after a minute both passed. Wrapping up from an event's pill wasn't reported from his phone; the walks cover it.
- **Read the full test of the money round** (prompt `987f5ce`): ready at `a7c6e85`. It found one real bug, a goal changed on one phone not reaching the other; Dan approved the fix and it's on dev.
- **Decided that an event shows on the home's list only while its own list has items** (Dan: "there is no need for the noise in the view"). The two-weeks-before rule is gone. On dev, `58c694c`.
- **Chose the direction for a smooth start to a trip:** the store card floats from the top, over the list.
**Unfinished:**
- **The money round isn't on prod.** Dev has moved since the full test, to `8e7577c`, so it needs a green nightly on that head or a same-day gate.
- **106: decide whether it goes first.** The build doesn't need it. Without it, a dropped connection at the wrong moment can close a trip with no record, and the total that was typed is lost.
- **Two check-off bugs that prod also has,** fixed on dev and going out with the money round: a checked event item that shows unchecked for a moment (`2796b85`), and an uncheck with no signal that was lost (`8e7577c`).
- **Dan's phone checks on dev:** the estimate stays off after reopening (never confirmed), a new goal reaching the other phone, the empty event showing no pill, and adding from an event's pill.
- **Leftover prices** saved as the family's: count them on prod first; clear nothing without Dan's yes.
- **The stuck scroll:** Claude Code couldn't reproduce it; nothing changed.
- **The store card's spec** isn't written (`IDEA_smooth_trip_start` in the Project).
- **Still unanswered by Dan:** the goal invitation for new families (suggested: leave it out); 1.0 free with billing in 1.1 (suggested); package or rebuild the iPhone app; "3 nights." in calm Plan.
- `household-events-walk` stays in quarantine.
**Next session:**
SESSION START
Goal: Get the money round to prod.
State: Prod is main `f864c15` (rollback `dpl_59D3tzYWMNFVE2qnEMvqg8FRysaS`), migrations through 103. Dev is `8e7577c` plus this docs commit, with 104, 105 and 107 applied on dev only; 106 is a draft. The full test passed at `a7c6e85`; the event and check-off changes since then passed their own walks.
Done when: Dan has decided on 106; his phone checks on dev pass; dev's head is GATE-ELIGIBLE or has a same-day gate; 105 and 107 (and 106, if chosen) are on prod with their read-backs; the privacy page says "or the total you enter"; and the app is live and checked on Dan's phone.
Order after that (Dan, 2026-12-26): calm Plan to prod → account deletion, the new welcome and sign-in, and "Report this", together to prod → the 1.0 candidate → the iPhone app.
**Files updated:** Project only: `PLAN_releases_1_2_3`, `IDEA_smooth_trip_start` (new).
**DB changes:** None.

### [2026-12-26] — [OurProvisions] — Checked today's event and check-off work on Dan's phone; pills are filters only; two check-off bugs fixed on dev (`aed5598`)
**Goal:** Walk the event changes on Dan's phone and settle what they turned up, so the money round can go to prod.
**Completed:**
- **Walked the event pill on Dan's phone** (dev `58c694c`): no pill with an empty list, it shows when an item is added, and it leaves within 30 seconds of the last item going. Undo passed too.
- **Decided that pills are filters only** (E24). An add always saves to the home's list; if something was added with an event's pill picked, the List goes to All. An earlier idea, adding to the event from its pill, was dropped the same morning.
- **Traced "Added by someone" on an event item** to a name kept from the row's first creation. Event rows now follow the newest contribution, with no line when the name isn't known (`f6e46b8`).
- **Traced the Butter flip** from the code: an event item's check-off was let go before the next list read. Fixed with a second bug found on the way, an uncheck lost when the signal drops (`2796b85`, `8e7577c`). **Dan's phone: all three check-off steps pass.**
- **Released `calm-home` and `household-events-walk` from quarantine** (Dan). Nothing is in quarantine, so every walk counts in tonight's gate.
- **Asked for two fixes on Our list:** rows of equal height, and first names in "Added by" (`222eed0`).
- **Read the code of all of today's changes** and found no problems.
**Unfinished:**
- **Dan's phone, on `aed5598`:** equal row heights in Aisles, and "Added by Dan" on a home row.
- **Dan's phone, not confirmed:** an event item removed by one person and added back by another names the right person on both phones; adding from an event's pill goes to All, and adding nothing leaves the pill.
- **The 02:30 nightly on `aed5598`** decides whether the money round has its gate.
- **If the money round slips past a day or two,** send the two check-off fixes to prod on their own first. Prod has both bugs, and the second can lose a tap.
- **Known gap, accepted:** with an empty home list, an event item taken off and added back between two reads keeps the old name until that list next changes.
**Next session:**
SESSION START
Goal: Get the money round to prod.
State: Prod is main `f864c15` (rollback `dpl_59D3tzYWMNFVE2qnEMvqg8FRysaS`), migrations through 103, on Micro. Dev's app code is `aed5598`, plus this docs commit. 104, 105 and 107 are on dev only; 106 is a draft. Quarantine is empty.
First: read the relay for the 02:30 nightly. Is dev's head GATE-ELIGIBLE? If a walk failed, name it and why.
Done when: Dan has decided on 106; his phone checks on dev pass; the gate is green on dev's head; 105, then 107 (and 106, if chosen) are on prod with their read-backs, each on Dan's yes; the privacy page says "or the total you enter"; and the app is live and checked on Dan's phone.
Order after that (Dan, 2026-12-26): calm Plan to prod → account deletion, the new welcome and sign-in, and "Report this", together to prod → the 1.0 candidate → the iPhone app.
**Files updated:** Project: `NOTE_prod_outage_2026-12-25`.
**DB changes:** None.

## ROADMAP_DECISIONS

| date | decision + rationale |
|---|---|
| 2026-12-25 | **1.0 has a goal per shopping trip; budgets by week, month or year are 2.0.** `trip_records.goal` always means a trip's goal; a later period gets its own column. |
| 2026-12-25 | **Receipt scanning moves from 1.0 to 2.0,** with automated actuals and the annual food budget. Takeout is 3.0. This replaces the pre-launch sequence of 2026-12-13. |
| 2026-12-25 | **Estimates while you set up, the actual against the goal when you finish.** One score, never both. Actual against estimate measures us, not the family. |
| 2026-12-25 | **The test for any words about money:** they make people aware, "not intimidated, frustrated, depressed or confused" (Dan). |
| 2026-12-25 | **Every line has to help someone decide or do something** (Dan: "why does this matter"). Item counts, minutes and "All 2 items have a price" went for this reason. |
| 2026-12-25 | **A quick trip is 30% of the goal or less** and isn't scored. |
| 2026-12-25 | **An item with no price takes its category's typical price:** Produce $3, Meat & Seafood $8, Dairy $4, Pantry $4, Bakery $4, Beverages $5, Household $7, Other and a family's own $4 unless they set one. Our price is never saved as the family's. |
| 2026-12-26 | **No price on any row of Our list,** whoever set it. One price among blank rows makes people ask why that one. Prices live in Edit item. Replaces the quiet row cost of 2026-12-25. |
| 2026-12-26 | **The estimate is on by default for everyone,** turned on once for phones that saved "off", because the app wrote "off" at first open whether or not anyone chose it. After that the person's choice stands. |
| 2026-12-26 | **The promise, and Family in the Loop:** paper can't estimate; a spreadsheet can, but only for the person who keeps it; here the whole family sees the same number and can change the list together. Say "estimate" in 1.0, never "accurate". |
| 2026-12-26 | **The way to the 1.0 candidate:** the money round to prod, then calm Plan to prod, then account deletion, sign-in and "Report this" to prod. The iPhone app is built from that candidate. The family gets the estimate first, and real trips test it. |
| 2026-12-26 | **The store question floats from the top, over the list,** and the store's name stays at the top. It stays easy to see (Dan: if it's too subtle, nobody will use it), without moving the list. No start button: the first check-off still starts the trip. |
| 2026-12-26 | **An event shows on its host's list only while its own list has an item** (E22, Automatically). Home's event card is already the reminder. Always and Never don't change. |
| 2026-12-26 | **Pills are filters only; adding always saves to the home's list** (E24, decided by Dan with Claude Code). |
| 2026-12-25 | **A look-and-feel round [Velayo OS]:** until Dan says "settled", changes to wording, layout, styling or motion get a build check and the tests for the changed files, then go to dev; no walks, no full Jest. Then one full test. Anything touching saving, syncing, the offline queues, sign-in or the database is still checked properly and asks first. |
| 2026-12-25 | **Full tests for a prod release run overnight** unless the release is urgent, so they don't hold up a design day [Velayo OS]. |
| 2026-12-25 | **The design chat gives the build number to test first, and one message to paste at a time** [Velayo OS]. |

Roadmap moves:
- DONE 2026-12-26: polls stop while the app is hidden; the event pill fixes in `f864c15`.
- NOW: the money round to prod (Dan's decision on 106, his phone checks, a gate on dev's head, 105 and 107 first, then the app).
- NEXT, in order: calm Plan, to prod; then account deletion, the new welcome and sign-in, and "Report this", to prod as a group. Those make the 1.0 candidate the iPhone app is built from.
- Suggested, waiting for Dan: decide how the iPhone app is made (package or rebuild) before the sign-in is built, because sign-in works differently inside an app.
- Mark as built on dev, not DONE until prod: trip total, calm List, category estimates, the trip fix, the goal reaching other phones, E22 items only, the two check-off fixes.
- Move to 2.0: receipt scanning, estimates that learn real prices, budgets by period. To 3.0: takeout.
- Suggested, waiting for Dan: move recipe quantities, store ordering and the savings widget out of 1.0; launch 1.0 free.
- NEXT, a small spec: the store card floats from the top and the list never moves.
- LATER: a quiet line when the estimate was well off; the few items that cost most, in the goal sheet (2.0).
- For whoever keeps the brand's Ive Test: ticket D-02 ("Budget banner — capable, not monitored") can close when this reaches prod.

**From the promotion chat (2026-12-26):**

| date | decision + rationale |
|---|---|
| 2026-12-26 | **Pills are filters only** (Dan; the same decision as in the table above). After an add made with an event's pill picked, the List goes to All so the new item is seen. With nothing added, the pill stays. |
| 2026-12-26 | **"Added by" is never "someone".** The newest adder's first name, "you" in an item's details, "Dan H" when two members share a first name on a home row, or no line at all. A wrong or empty name is worse than none. |
| 2026-12-25 | **The app's reading pace has three speeds** (Dan): in use, as often as before; untouched for 30 minutes, the list only, once a minute; hidden, not at all. Anything the person did is always sent. Live on prod in `f864c15`. It slows and doesn't stop, so a list left showing in a kitchen stays right. |

Corrections to the moves above:
- `household-events-walk` is no longer in quarantine (released 2026-12-26).
- The empty event showing no pill has passed on Dan's phone.
- Dev's head is `aed5598`, not `8e7577c`.

## ARCHITECTURE

- **Money words** (add to ARCHITECTURE.md; the full table is `GLOSSARY_money` in the Project). Goal: the most we want to spend on one trip (`households.budget_goal`, kept per trip in `trip_records.goal`). Estimate: what we expect to pay. Actual: what the register said (`trip_records.paid_total`). Result: actual against goal, for the family. Accuracy: actual against estimate, for Velayo only. Budget: a week, month or year, 2.0.
- **An item's price for the estimate** comes from one function (`src/lib/estimate.js`): the family's own price, then the catalog's `price_hint`, then the category's typical price. It also says which one it was. The List's line, the add sheet, the goal sheet and calm Home all use it.
- **What `trip_records.cart_total` and `priced_items` mean hasn't changed:** a typical price doesn't count as priced there.
- **105, dev only:** `trip_records.paid_total` and `paid_at`; `set_trip_paid(p_cycle_id, p_paid)`, only for the record's `wrapped_by`.
- **107, dev only:** `household_categories.typical_price`; `set_household_category_price(p_household_id, p_name, p_price)`, members only.
- **The trip goal is read every 20 seconds** with the catalog, and on return to the app: one small extra request, none while hidden. A goal this phone is saving wins.
- **The events section still describes the 14-day window.** Replace it with E22 as amended.
- **Order for prod:** 105 before any build with the trip total; 107 before any build that reads `typical_price`; 106, if it's ready, before the app part that calls it.
- **A trip ends with its list:** a wrap-up ends everyone's trip on that list if it began before the tap, never later ones or ones on another list. Done in the app; 106's draft follows the same rule.
- **The estimate setting stays on each phone,** with a one-time marker for the switch to on (`src/lib/showEstimate.js`).

From the promotion chat:

- **A tap stays on screen until a list read that began after its answer** (`src/lib/landedChecks.js`). Letting go at the answer lets an older read, still on its way, undo it on screen. Use this rule for any new optimistic change. What just landed, not the last read, decides whether a tap made with no signal is "nothing changed".
- **`list_items.added_by` is the row's first creator, kept when the row is reused.** Never show it as who added the item now; use the newest row in `list_item_contributors` (`currentAdder`, `eventAdder` in `lib/othersChanges.js`).
- **Adding from an event's pill:** `lib/addVisit.js` decides whether anything was added in that visit, including an add still on its way.
- **Specs for you to update:** E24 in `SPEC_events` (pills are filters only, the move to All) and E25 (the newest adder; no line when unknown).

## DROPPED_FILES

None. No new specs in this chat, and the earlier ones are all in `docs/specs/active/` on dev. There's no prompt waiting.
