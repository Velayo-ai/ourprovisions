# SPEC — Trip total: a proper ending, and what it really came to

*Design chat, 2026-12-24 (Dan). Status: written for Dan's read, not built. **Revised the same evening:** the total goes on All done, as a box, before the wrap-up. Destination: `docs/specs/active/`. Code read at dev `0fde44b`.*
*Updated 2026-12-25 (Dan): version 1 keeps the goal per shopping trip (P8). Two fixes for quick trips (P9): Home's family words and All done's estimate line. The database section is unchanged.*
*Updated again 2026-12-25 (Dan): a quick trip is 30% of the goal or less and says so (P9); the shopper sees the actual against the goal only, never against the estimate (P10).*
*And again 2026-12-25 (Dan): All done asks one question, then reveals (P11, P12). This replaces every earlier layout of All done.*
*And after Step 0 (relay `e4911b3`), Dan agreed: who is asked (P13), a total with no record is dropped (P14), the phone keeps its trip ids (section 5). Migration 105 is drafted from section 4.*
*Starts after `SPEC_one_wrap_up` is on prod. One small migration, which needs Dan's go before it touches dev.*

## Why

One tap now ends a trip, and Dan likes having fewer steps. Two things are missing:

1. **The ending feels like nothing happened.** Four items bought, one tap, and the List goes straight to "start a new list". It took Dan by surprise.
2. **The real total has nowhere to go.** Dan's example: a goal of $200, a list that adds up to $190, and $185 at the register. "That should be captured and celebrated." `trip_records` already keeps the goal and the list's total at the tap. It has no place for the $185.

## Decisions

| # | Decision | Why |
|---|---|---|
| P1 | **An empty amount box on All done, above "Wrap up trip"** (Dan). Tap it and type; no link to open first. It's optional: wrapping up is still one tap, with or without it. | The shopper is at the register, on this screen, holding the receipt. |
| P1a | **Entering a total doesn't end the trip. "Wrap up trip" does.** | One clear finish (Dan). |
| P1b | **Skipped, the same box waits on the shopper's own Home** until the end of the following day. | Many people will do it in the car or at home. |
| P1c | **It never looks like a form** (Dan). The end of a trip is where the app stops being a tool. The amount sits on a simple underline, in the page's own type: no bordered box, no required mark, no error text. | A place to put the total if you want to, not a field to fill in. |
| P1d | **Entering a total always gets a kind word,** under the goal or over it (Dan). | The habit is what helps a family, not one good trip. |
| P1e | **Good, great, magnificent** (Dan). Up to 10% over the goal is good, at or under it is great, more than 10% under is magnificent, **if it's at least half the goal and other weeks aren't absorbing it**. More than 10% over: "Life happens. Let's work on it together." | A family aims for close, not perfect. The 10% is the same line Home uses for "slightly over budget". |
| P2 | **Only the person who shopped is asked** (Dan, 2026-12-24): the record's `wrapped_by`. Only they can enter or correct it. | They have the receipt. The others would get a question they can't answer. |
| P3 | **Asked only when Show prices & budget is on** for that person. | Budgeting is off by default. |
| P4 | **Only the real total is celebrated.** The list's total is an estimate and is always "about". | Honest praise. |
| P5 | **Over the goal is said kindly, to the shopper only.** | Aware, not stressed (Dan, 2026-12-22). |
| P6 | **Figures live on the List. Home uses words.** | `SPEC_home_calm` Amendment 2. |
| P7 | **A receipt fills in the same number later.** No scan button until scanning works. | A dead button teaches people to ignore that spot. |
| P8 | **The goal is for one shopping trip** (Dan, 2026-12-25), as the Budget sheet already says. Weekly, monthly and yearly budgets come later (`IDEA_budget_periods`). `trip_records.goal` always means a per-trip goal; a later period gets its own column, never a new meaning for this one. | Start with what the app does today. |
| P9 | **A quick trip is 30% of the goal or less** (Dan), judged to the cent; exactly 30% is quick. It says "Quick trip." and isn't measured against the goal anywhere: one shared rule for the shopper's words and Home. **Between 30% and half** it can be great, never magnificent, and doesn't count as an earlier trip in "it holds up". | A $24 milk run isn't "under budget", and saying why it isn't scored stops people guessing. An $80 trip could be a lean shop or a top-up; it mustn't hide two trips that ran over. |
| P10 | **Estimates while you set up, the actual against the goal when you finish** (Dan, on his phone, 2026-12-25). The estimate doesn't appear on All done, on the sheet's result, or on "All set." "Our list guessed about $190." is gone. | One score. A guess of $25 beside $100 fell flat, and nobody can act on it. How accurate our estimates are is for 2.0 ("our estimates were 90% accurate"). |
| P11 | **Invite, then reveal** (Dan). Before a total: one question, no figures. After: the result, then the detail. | Entering the total should feel like fun, not accounting. |
| P12 | **All done says only what earns its place** (Dan asked about the item count). The item count, the minutes, "Everything on your list is in the cart." and "We're learning how you shop this store." all go, for everyone. So does "9 items in the cart" under "Our list" while All done shows: the In cart row below still has the count. | The shopper just put every item in the cart. None of these can be acted on. |
| P13 | **Who is asked on All done:** anyone with an open session of their own on this trip, **or** who checked off something now in the cart (Dan, after Step 0). Whoever taps Wrap up owns the record; anyone else's typed total is refused (`42501`) and dropped quietly. | With no signal, after 8 hours, or if starting it failed, the shopper has no open session and would never be asked. |
| P14 | **A total whose trip has no record is dropped,** once the wrap-up has landed and `set_trip_paid` still answers false (Dan, after Step 0). A failed or unanswered call isn't "false": that one is retried. What the shopper already sees stays on screen (P15). | `record_trip` gets 3 seconds and no retry, so the record can be missing for good. Finishing a trip in one database step fixes the cause and comes next, before this goes to prod. |
| P15 | **"All set." on the empty List is a one-time ending** (Dan, on dev, 2026-12-25): only for the shopper, only with a total entered, and only until they leave the List. After that, and for everyone else, the start-a-list guide. | It ends the trip for someone who took part. Seen again later, it stands in the way of starting the next list. |
| P16 | **The answer takes the question's place** (Dan, on his phone, 2026-12-25). | "Great trip." followed by "How did we do?" read backwards. |
| P17 | **All done hides Aisles / A–Z.** "+ Add" and "Shopping at" stay. | Nothing is left to sort. |
| P18 | **Home shows a link, not a box** (Dan, on his phone, 2026-12-25; replaces the open box of P1b). One teal link in the Shopping list section's own row of actions, after "Open list →": **"How was the last trip? →"**, the same words with or without a goal or a store. **A tap opens today's question and amount line in its place,** with the number pad up in that same tap. Closed with nothing typed, it's the link again. A total shows line 1, as now. When it asks, who it asks and when it goes away don't change; swiping it away still works on the open question, and the link simply goes at the end of the following day. All done and the Wrap up sheet keep the open line: there, it's the moment to answer. | Home is for a glance. An empty form reads as a chore left undone, and it was the loudest thing on the page. |
| P19 | **On Home the amount is the size of its question** (Dan, on his phone, 2026-12-26), 18 px at the normal text size, not 24. The line under it is closer to the number, 1 px at rest and 1.5 px turquoise while typing, and no wider than "$" and five digits. The tap area stays 44 px and the text never goes under 16 px, or iOS zooms. All done and the Wrap up sheet keep the large amount. | On Home it's a small thing left over from yesterday, not the main event. Nothing there should be larger than "All set." |

## 1. Where the box is

**On All done,** the whole screen:

> **All done.**
> How did we do?
> $ ______
> **Wrap up trip →**

- With no goal, or on a combined trip (section 5), the question is "What did it come to?", because there's nothing to measure against. "we" or "you" follows the earned-*Our* rule ("How did you do?").
- The field's accessible name says what to type: "Trip total, in dollars".
- Prices off, or not this person's trip: "All done." and the button, nothing else.
- Shown to whoever P13 names, with prices on (P3). Anyone else sees "All done." and the button.
- **The keyboard never opens by itself.** The box waits; focusing it on arrival would cover "Wrap up trip".
- The question stays visible once a number is in.
- **The "$" sits at the start of the underline and never moves** (Dan, on his phone, 2026-12-25; this replaces centring it). The digits follow it from the left, as you'd write them on a line. The underline itself is centred on the page and only as wide as "$" and five digits need, so a three-digit total doesn't look lopsided. Cents still fit: the line may grow to the right for them, never the "$" to the left. The Wrap up sheet, the List and Home use the same field.
- Money's "$" beside a Playfair number is set in Lato: Playfair's has hairlines that break into coloured lines on some screens.
- The underline is at least 3:1 against the page, turquoise when focused, and the whole line is a 44 px tap area. At large text sizes the amount drops under the question.
- **B11's money line ("About $190 · $10 under our goal") goes from All done.** The estimate stays on the List, where there's still time to act. Remove `allDoneLine` if nothing else uses it.

**Leaving with things still on the list.** All done never shows, so the same box goes on the Wrap up sheet where people choose what to carry forward.

**On the shopper's own Home,** when no total was entered: a link, "How was the last trip? →" (P18). A tap opens the same invitation, "How did we do on the last trip?" or, with a store, "How did we do at Market Basket?". With no goal: "What did the last trip come to?" or "What did Market Basket come to?". It sits in the Shopping list section, whatever state that's in.
- It goes away when it's answered, when it's cleared by a swipe (on this phone, as family news), when that person checks off the first item of their next trip, or at the end of the following day. It never comes back for that trip.

**The List after a wrap-up,** when it's empty (P15):

- **Straight after wrapping up with a total,** section 3's words sit between "All set." and "Add items", in place of the guide.

> **All set.**
> Shopped today.
> $185. Great trip.
> Add items →

- **It stays until they leave the List:** another tab, another place, or the app closed and opened again. Coming back shows the guide. Going to another app for a moment and coming back doesn't count as leaving.
- The total can be corrected there while it shows (tap the amount). Not afterwards, in 1.0.
- **Anyone else gets the guide straight away,** as before this spec: a skipped total, prices off, the rest of the household. Nothing blank first.
- A total answered from Home shows its result on Home only.
- Home doesn't change: it still says "All set." and still asks a shopper who skipped.

## 2. Entering it

- Tap the box: the number pad opens, as in the budget goal's field. No Save button.
- **What's typed is kept when they tap away, tap Done, or tap Wrap up trip.** Wrap up with the pad open takes **one** tap, saves the number and ends the trip. The iPhone's number pad has no return key, so nothing may depend on one.
- **Nothing is judged while typing.** "$1", "$18", "$185" would each look far under the goal. The words appear only once it's kept.
- Empty or zero counts as no total. To correct it, tap the number and type again; clearing it removes the total.
- **Before the wrap-up it lives on the phone,** tied to the open trip, and survives a restart and a place switch. It is sent after the wrap-up lands, because the record doesn't exist until then. It has its own saved entry per person and place, separate from the wrap-up queue (which is deleted when the wrap-up lands), and is cleared at sign-out. Checking another item or adding one keeps it.
- With no signal it waits behind its wrap-up.

## 3. What it says back

Before the wrap-up, compared with the place's goal as the phone has it. Once there's a record, with the goal **saved on the record**, not today's goal. First match wins. The example goal is $200.

| When | Example | Line 1 | Line 2 |
|---|---|---|---|
| No goal | $185 | **Good to know.** | (nothing) |
| A quick trip: 30% of the goal or less | $24 | **Quick trip.** | (nothing: a trip for milk isn't a saving) |
| More than 10% over | $231 | **Life happens.** | $31 over our goal. Let's work on it together. |
| Over, by up to and including 10% | $208 | **Good trip.** | $8 over our goal. That's close. |
| At the goal, or under by up to and including 10% | $185 | **Great trip.** | $15 under our goal. (Exactly on it: "Right on our goal.") |
| Over 30% of the goal but under half | $80 | **Great trip.** | $120 under our goal. |
| More than 10% under, at least half the goal, and it holds up | $172 | **Magnificent.** | $28 under our goal. |
| More than 10% under, but it doesn't hold up, or we can't tell | $172 | **Great trip.** | $28 under our goal. |

**"It holds up"** means other weeks aren't absorbing the saving. All of these:
- at least two earlier trips in the last 30 days have a real total and a goal (trips under half their goal, and combined trips, don't count);
- this trip and those earlier ones (the newest three at most), added together, are at or under their goals added together.

When an earlier trip ran over and this one brings the total back to or under the goals, line 2 says so: **"$28 under our goal. That makes up for last time."** Only when the trip just before this one was the one over.

- Read once from `trip_records`, which members can already select. No answer, or no signal: "Great trip." It never changes afterwards while it's on screen.
- "Over" and the 10% are judged to the cent, as `lib/homeCalm` `calmListLine` does.

- **The reveal** (P11, P16), once the total is kept: the teal arc draws itself and line 1 replaces "All done."; the question fades out and line 2's first sentence takes its place. **The motion is as Dan approved it, 2026-12-25.**
  - **Where it goes, top to bottom:** the arc, the heading, the question *or* line 2's first sentence, the amount, then a second sentence when there is one ("That's close.", "Let's work on it together.", "That makes up for last time."), then "Wrap up trip". Room for one line under the amount is held from the start. With no line 2 ("Quick trip.", "Good to know.") the question's place stays empty.
  - A correction: while the field has focus again, the question comes back in its place; the new result replaces it.
  - **On the Wrap up sheet,** which has no "All done.": line 1 takes the question's place, and all of line 2 goes under the amount.
  - The arc: drawn left to right by its stroke, 0.9 s, ease-out. Same arc, same teal.
  - Line 1, line 2's first sentence and the second sentence: each fades in while rising 8 px, 0.5 s, ease-out, starting at 0, 0.45 and 0.9 s. The question is gone before line 2 arrives. The whole reveal ends at 1.4 s.
  - Space for the lines is held from the start, so the amount and "Wrap up trip" never move. Wrap up works throughout.
  - **When the number pad closes, the page goes back** to where it was before it opened, in one smooth move and never under a tap on Wrap up. On Dan's phone it stayed scrolled up, with the header under the clock.
  - With Reduce Motion on, everything appears at once. Screen readers hear the result once, as one sentence.
  - It plays once per kept total; coming back to the screen shows it still. A corrected total plays it again.
  - If Wrap up is tapped with the pad open, the trip ends in that one tap and the reveal plays on the List instead.
- "our" or "your" follows the earned-*Our* rule. Figures follow the budget line's rounding (`lib/budgetLine` B3), so they always add up.
- **On All done, line 1 always takes the place of "All done.",** whichever it is, as in the approved mockup (corrected 2026-12-25: this spec had some going under it). The box already shows the number. On the List afterwards the number leads: "$185. Great trip."
- No confetti, streaks or sound.
- It shows on All done as soon as the number is kept, then on the empty List until they leave it (P15). On Home, after answering there, it's line 1 alone, with no figure.

**For the rest of the household:** Home's "Shopped today." becomes **"Shopped today, under budget."** once a total is in, at or under the goal, for anyone with prices on. Over the goal, or after a quick trip (P9), Home just says "Shopped today." Family news doesn't change.

## 4. The database (migration 105, drafted on `triptotal/105-draft` `2dc52bf`)

- `trip_records` gains `paid_total numeric(10,2)` (null, or more than 0 and under 100,000) and `paid_at timestamptz`.
- `set_trip_paid(p_cycle_id uuid, p_paid numeric) returns boolean`: security definer, pinned search path, execute for `authenticated` only (102's pattern).
  - Not a member, or not the record's `wrapped_by`: `42501`.
  - No record for that cycle yet: returns false and writes nothing. The phone tries again after the wrap-up lands.
  - Null clears both columns.
- Clients still have SELECT only on the table. `record_trip` is unchanged; a retry of it must leave `paid_total` alone.

## 5. A trip that covers an event too

One receipt can cover the home list and an event's list, and those are two records sharing a session.

- **The phone that wraps up keeps the ids of every trip it finished, with the total.** Another phone matches records by session, or else by the same person and the same wrap-up time.
- The total is saved once, on the home's record, or on the event's when it's the only one.
- **No goal comparison** on a combined trip: each place has its own goal, and one receipt can't be split. The shopper sees "$240. Good to know."
- Home's "under budget" isn't shown for a combined trip.

## Step 0: answered (relay `e4911b3`, 2026-12-25)

1. **Finding every record with no session:** the phone keeps the trip ids (section 5).
2. **Carrying a total behind its wrap-up:** its own saved entry (section 2), and P14.
3. **The last trip without a new poll:** Home's one-time read can cover the List too. "Shopped today, under budget." rides on the family-news read, so that file's rule and test that it never reads money change: it may read whether a trip was at or under its goal, and never show a figure. It also needs the event records, to leave out combined trips.
4. **A "testing" session:** nobody can answer "testing" today. No question on Home for one.
5. **One tap with the number pad open:** Dan's iPhone decides. Wrap up reads the field itself, and nothing on All done moves during the tap.
6. **Two people shopping:** P13.

## Verify

**Database (rolled-back proofs):** the shopper sets, changes and clears; another member and a non-member get `42501`; no record yet returns false; zero, negative and 100,000 are refused; `record_trip` run again keeps the total; direct update refused; `anon` has nothing.

**Jest:** every row of section 3 and both edges of each 10% (180.00 / 179.99, 220.00 / 220.01) of the quick trip line (60.00 / 60.01) and of the half (100.00 / 99.99), for the shopper's words and Home's family words, with and without all items priced (the words must be the same), a cents goal, exactly on the goal, no goal, a combined trip; nothing judged while typing; each way the Home box goes away; the end of the following day.

**Walks**

| Case | Expect |
|---|---|
| Type 185, then tap Wrap up once with the pad still open | One tap: the total is kept and the trip ends |
| Type 185, then check off or add another item | The total is still there |
| Type 185, close the app before wrapping up, reopen | Still there |
| Arrive at All done | No keyboard; Wrap up trip is visible |
| Goal 200, list 190, enter 185 | "Great trip." · "$15 under our goal.", where the question was. The $190 is nowhere |
| Enter 208 | "Good trip." · "$8 over our goal." · under the amount, "That's close." |
| Tap out of the amount | The page is back where it started; the header is clear of the clock |
| Never answer | Nothing blocks; the box is on the shopper's Home, and gone after the following day |
| Two people: A shops | Only A is asked. After A enters 185, B's Home says "Shopped today, under budget.", with no figure |
| A enters 208 | A sees "Good trip." and "$8 over our goal. That's close." B's Home says "Shopped today." |
| A enters 231 | A sees "Life happens." and "$31 over our goal. Let's work on it together." B's Home says "Shopped today." |
| Goal 200, enter 172, two earlier trips at 195 and 190 | "Magnificent." |
| Goal 200, enter 172, earlier trips at 240 and 215 | "Great trip.": the three come to 627 against 600 |
| Goal 200, enter 172, the trip before was 215, the one before that 195 | "Magnificent." with "That makes up for last time." |
| Goal 200, enter 172, no earlier totals | "Great trip." |
| Goal 200, enter 24 | "Quick trip.", nothing about the goal |
| Goal 200, enter 80, two earlier trips at 195 and 190 | "Great trip." · "$120 under our goal.", not "Magnificent." |
| Goal 200, enter 172, earlier trips at 80, 240 and 240 | "Great trip.": the 80 doesn't count, and the other three come to 652 against 600 |
| No item has a price, goal 200, enter 185 | "Great trip." · "$15 under our goal." |
| Arrive at All done, any list | "All done.", the question, the button. No count, minutes, estimate or goal |
| Prices off | "All done." and the button only |
| Wrap up tapped with the pad open | The trip ends in one tap; the reveal plays on the List |
| Reduce Motion on | The whole result at once |
| Goal 200, A enters 24 | B's Home says "Shopped today.", not "under budget" |
| Prices off, wrap up | The List shows the guide; no money and no question anywhere |
| Skip the total, wrap up | The List shows the guide at once. Home asks |
| Then answer it from Home | Home shows the result's first line. The List still shows the guide |
| Enter 185, wrap up, go to Plan, come back to the List | The guide |
| The same, but answer a text and come back | "All set." with the result is still there |
| Enter 185, wrap up, close the app, reopen it | The guide |
| A enters a total; B opens the empty List | B sees the guide |
| Two items carried forward | They stay; the box is on the Wrap up sheet |
| No signal: wrap up, enter a total, close the app, reopen, signal back | One record, with the total |
| Enter a total, then switch place at once | It lands on the right trip |
| No signal and no open session; you checked the items off | You're asked |
| Two people checked items off; both type a total; A wraps up | A's total is kept. B's is dropped, with no error shown |
| The record never saved (`record_trip` timed out); a total was typed | The result stays on screen until they leave the List; the total is dropped, with no endless retry |
| `set_trip_paid` fails on a bad connection | Retried until it answers |
| Largest text size | Nothing clips; the box and Wrap up trip both stay above the keyboard |

**Dan's phone, on dev:** set a goal of $200, shop a list worth $190, type 185 on All done, wrap up. Then do one, skip the box, and fill it in from Home.

## What else it touches

- **Privacy policy:** where it says a trip's cost comes from the prices on your list, add "or the total you enter". Publish it before or with the prod release.
- **Account deletion (104):** nothing new. The total stays with the household's record once `wrapped_by` is cleared.
- **`IDEA_trip_savings`:** can use real totals, so "saved" becomes true for trips that have one.
- **`IDEA_receipt_entry`:** its Home reminder becomes this box. When scanning works, a camera button sits beside the box and fills `paid_total`. (Its older idea that adding a receipt also wraps up the trip is dropped: P1a.)

## Our own homework: the estimate

The record keeps both the list's total and the actual, so how close our estimates come can be measured without asking anyone anything. Use only trips where every item had a price. It's a figure for Velayo, not for the shopper. In 2.0, when the app makes the estimates, it may say so in its own voice, away from the trip's result: "We guessed $190. We'll get closer."

## Out of scope

Receipt scanning; the savings look-back; asking other members; matching items to a receipt (the record keeps no item names, so the receipt spec has to solve that first).

## Order

1. `SPEC_one_wrap_up` on prod: done.
2. 105 on dev: Dan's go, 2026-12-25.
3. The app part on dev, then Dan's phone.
4. Finish a trip in one database step, on dev.
5. Prod: the migrations first, then the app.

## Rollback

The app part: revert the commit. The two columns can stay; older builds ignore them.
