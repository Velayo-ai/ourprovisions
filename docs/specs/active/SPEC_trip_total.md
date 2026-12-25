# SPEC — Trip total: a proper ending, and what it really came to

*Design chat, 2026-12-24 (Dan). Status: written for Dan's read, not built. **Revised the same evening:** the total goes on All done, as a box, before the wrap-up. Destination: `docs/specs/active/`. Code read at dev `0fde44b`.*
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
| P1e | **Good, great, magnificent** (Dan). Up to 10% over the goal is good, at or under it is great, more than 10% under is magnificent, **if other weeks aren't absorbing it**. More than 10% over: "Life happens. Let's work on it together." | A family aims for close, not perfect. The 10% is the same line Home uses for "slightly over budget". |
| P2 | **Only the person who shopped is asked** (Dan, 2026-12-24): the record's `wrapped_by`. Only they can enter or correct it. | They have the receipt. The others would get a question they can't answer. |
| P3 | **Asked only when Show prices & budget is on** for that person. | Budgeting is off by default. |
| P4 | **Only the real total is celebrated.** The list's total is an estimate and is always "about". | Honest praise. |
| P5 | **Over the goal is said kindly, to the shopper only.** | Aware, not stressed (Dan, 2026-12-22). |
| P6 | **Figures live on the List. Home uses words.** | `SPEC_home_calm` Amendment 2. |
| P7 | **A receipt fills in the same number later.** No scan button until scanning works. | A dead button teaches people to ignore that spot. |

## 1. Where the box is

**On All done.** Between the count and the button:

> **All done.**
> 14 items · about $190
> What did it come to?  $ ______
> **Wrap up trip →**

- Shown to the person whose trip it is, with prices on (P2, P3). Anyone else sees All done as it is today.
- **The keyboard never opens by itself.** The box waits; focusing it on arrival would cover "Wrap up trip".
- "What did it come to?" is its real label and stays visible once a number is in. With a store known: "What did Market Basket come to?"
- The underline is at least 3:1 against the page, turquoise when focused, and the whole line is a 44 px tap area. At large text sizes the amount drops under the question.
- "About $190 · $10 under our goal" (`SPEC_budget_line` B11) stays until a total is entered, then section 3's words take its place. Say it once.

**Leaving with things still on the list.** All done never shows, so the same box goes on the Wrap up sheet where people choose what to carry forward.

**On the shopper's own Home,** when no total was entered: the same line, "What did your last trip come to?" or, with a store, "What did Market Basket come to?". It sits in the Shopping list section, whatever state that's in.
- It goes away when it's answered, when it's cleared by a swipe (on this phone, as family news), when that person checks off the first item of their next trip, or at the end of the following day. It never comes back for that trip.

**The List after a wrap-up,** when it's empty: in place of the start-a-list guide, while Home would say "All set." (`listCardState` = Shopped):

> **All set.**
> Shopped today.
> Add items →

- If a total was entered, section 3's words show between the two, for the shopper only, until the end of the day.
- A family that has never shopped, or last shopped over 7 days ago, still gets the guide.

## 2. Entering it

- Tap the box: the number pad opens, as in the budget goal's field. No Save button.
- **What's typed is kept when they tap away, tap Done, or tap Wrap up trip.** Wrap up with the pad open takes **one** tap, saves the number and ends the trip. The iPhone's number pad has no return key, so nothing may depend on one.
- **Nothing is judged while typing.** "$1", "$18", "$185" would each look far under the goal. The words appear only once it's kept.
- Empty or zero counts as no total. To correct it, tap the number and type again; clearing it removes the total.
- **Before the wrap-up it lives on the phone,** tied to the open trip, and survives a restart and a place switch. It is sent after the wrap-up lands, because the record doesn't exist until then. Checking another item or adding one keeps it.
- With no signal it waits behind its wrap-up.

## 3. What it says back

Compared with the goal **saved on the record**, not today's goal. First match wins. The example goal is $200.

| When | Example | Line 1 | Line 2 |
|---|---|---|---|
| No goal | $185 | **Good to know.** | (the "less than planned" rule, or nothing) |
| A quick trip: the total is under half the goal | $24 | **Good to know.** | (nothing: a trip for milk isn't a saving) |
| More than 10% over | $231 | **Life happens.** | $31 over our goal. Let's work on it together. |
| Over, by up to and including 10% | $208 | **Good trip.** | $8 over our goal. That's close. |
| At the goal, or under by up to and including 10% | $185 | **Great trip.** | $15 under our goal. (Exactly on it: "Right on our goal.") |
| More than 10% under, and it holds up | $172 | **Magnificent.** | $28 under our goal. |
| More than 10% under, but it doesn't hold up, or we can't tell | $172 | **Great trip.** | $28 under our goal. |

**"It holds up"** means other weeks aren't absorbing the saving. All of these:
- at least two earlier trips in the last 30 days have a real total and a goal (quick trips and combined trips don't count);
- this trip and those earlier ones (the newest three at most), added together, are at or under their goals added together.

When an earlier trip ran over and this one brings the total back to or under the goals, line 2 says so: **"$28 under our goal. That makes up for last time."** Only when the trip just before this one was the one over.

- Read once from `trip_records`, which members can already select. No answer, or no signal: "Great trip." It never changes afterwards while it's on screen.
- "Over" and the 10% are judged to the cent, as `lib/homeCalm` `calmListLine` does.

- **"and $5 less than planned"** is added when every item had a price and the real total is lower than the list's: "$15 under our goal, and $5 less than planned." With no goal: "$5 less than planned."
- More than planned is never mentioned. The list has no tax on it, so that would often be unfair.
- "our" or "your" follows the earned-*Our* rule. Figures follow the budget line's rounding (`lib/budgetLine` B3), so they always add up.
- **On All done the box already shows the number,** so line 1 stands alone. "Good trip.", "Great trip." and "Magnificent." take the place of "All done." "Life happens." and "Good to know." go under it. On the List afterwards the number leads: "$185. Great trip."
- No confetti, streaks or sound.
- It shows on All done as soon as the number is kept, then on the empty List until the end of the day or the shopper's next trip. On Home, after answering there, it's line 1 alone, with no figure.

**For the rest of the household:** Home's "Shopped today." becomes **"Shopped today, under budget."** once a total is in, at or under the goal, for anyone with prices on. Over the goal, Home just says "Shopped today." Family news doesn't change.

## 4. The database (next free number; 104 is account deletion, so probably 105)

- `trip_records` gains `paid_total numeric(10,2)` (null, or more than 0 and under 100,000) and `paid_at timestamptz`.
- `set_trip_paid(p_cycle_id uuid, p_paid numeric) returns boolean`: security definer, pinned search path, execute for `authenticated` only (102's pattern).
  - Not a member, or not the record's `wrapped_by`: `42501`.
  - No record for that cycle yet: returns false and writes nothing. The phone tries again after the wrap-up lands.
  - Null clears both columns.
- Clients still have SELECT only on the table. `record_trip` is unchanged; a retry of it must leave `paid_total` alone.

## 5. A trip that covers an event too

One receipt can cover the home list and an event's list, and those are two records sharing a session.

- The total is saved once, on the home's record, or on the event's when it's the only one.
- "Planned" is the sum of both lists.
- **No goal comparison** on a combined trip: each place has its own goal, and one receipt can't be split. The shopper sees "$240. Good to know." and, if it's true, "$12 less than planned."
- Home's "under budget" isn't shown for a combined trip.

## Step 0: read first, and report anything that contradicts this

1. How a phone finds every record from one wrap-up when there was no open session, so section 5 has nothing to join on.
2. Whether the queue from `SPEC_one_wrap_up` can carry a total behind its wrap-up, across a place switch and a restart.
3. Whether the List can read the last trip without a new poll (Home already reads `closed_at` and family news).
4. What a "testing" session does here. Suggested: no box on Home.
5. Whether one tap on Wrap up works with the number pad open on an iPhone, or the first tap only closes the pad.
6. Who sees the box when two people shop together. Suggested: anyone with an open session of their own on this trip; the one who taps Wrap up keeps theirs.

## Verify

**Database (rolled-back proofs):** the shopper sets, changes and clears; another member and a non-member get `42501`; no record yet returns false; zero, negative and 100,000 are refused; `record_trip` run again keeps the total; direct update refused; `anon` has nothing.

**Jest:** every row of section 3 and both edges of each 10% (180.00 / 179.99, 220.00 / 220.01) and of the half (100.00 / 99.99), with and without all items priced, a cents goal, exactly on the goal, no goal, a combined trip; nothing judged while typing; each way the Home box goes away; the end of the following day.

**Walks**

| Case | Expect |
|---|---|
| Type 185, then tap Wrap up once with the pad still open | One tap: the total is kept and the trip ends |
| Type 185, then check off or add another item | The total is still there |
| Type 185, close the app before wrapping up, reopen | Still there |
| Arrive at All done | No keyboard; Wrap up trip is visible |
| Goal 200, list 190, enter 185 | "Great trip." · "$15 under our goal, and $5 less than planned." |
| Never answer | Nothing blocks; the box is on the shopper's Home, and gone after the following day |
| Two people: A shops | Only A is asked. After A enters 185, B's Home says "Shopped today, under budget.", with no figure |
| A enters 208 | A sees "Good trip." and "$8 over our goal. That's close." B's Home says "Shopped today." |
| A enters 231 | A sees "Life happens." and "$31 over our goal. Let's work on it together." B's Home says "Shopped today." |
| Goal 200, enter 172, two earlier trips at 195 and 190 | "Magnificent." |
| Goal 200, enter 172, earlier trips at 240 and 215 | "Great trip.": the three come to 627 against 600 |
| Goal 200, enter 172, the trip before was 215, the one before that 195 | "Magnificent." with "That makes up for last time." |
| Goal 200, enter 172, no earlier totals | "Great trip." |
| Goal 200, enter 24 | "Good to know.", nothing about the goal |
| Prices off | "All set." with no money and no question |
| Two items carried forward | They stay; the box is on the Wrap up sheet |
| No signal: wrap up, enter a total, close the app, reopen, signal back | One record, with the total |
| Enter a total, then switch place at once | It lands on the right trip |
| Largest text size | Nothing clips; the box and Wrap up trip both stay above the keyboard |

**Dan's phone, on dev:** set a goal of $200, shop a list worth $190, type 185 on All done, wrap up. Then do one, skip the box, and fill it in from Home.

## What else it touches

- **Privacy policy:** where it says a trip's cost comes from the prices on your list, add "or the total you enter". Publish it before or with the prod release.
- **Account deletion (104):** nothing new. The total stays with the household's record once `wrapped_by` is cleared.
- **`IDEA_trip_savings`:** can use real totals, so "saved" becomes true for trips that have one.
- **`IDEA_receipt_entry`:** its Home reminder becomes this box. When scanning works, a camera button sits beside the box and fills `paid_total`. (Its older idea that adding a receipt also wraps up the trip is dropped: P1a.)

## Out of scope

Receipt scanning; the savings look-back; asking other members; matching items to a receipt (the record keeps no item names, so the receipt spec has to solve that first).

## Order

1. `SPEC_one_wrap_up` on prod.
2. The migration on dev, after Dan sees it and says go.
3. The app part on dev, then Dan's phone.
4. Prod: the migration first, then the app.

## Rollback

The app part: revert the commit. The two columns can stay; older builds ignore them.
