# SPEC — Every item counts: a typical price for each category

*Design chat, 2026-12-25 (Dan's idea). Status: approved for 1.0; the figures in section 1 approved by Dan, 2026-12-25. Destination: `docs/specs/active/`. Code read at dev `ee36509`. The app part needs no migration; section 4 changes the 106 draft only, and section 5 needs a small migration of its own (draft first).*
*Builds on `SPEC_calm_list` (L1 to L13), whose words table this simplifies.*

## Why

Dan: "What if we set a default price per category and users can override per item, so that every item impacts the estimate. Then we can keep price off add items and not have to worry about items without prices."

The estimate only worked for people who typed prices, and few will. Now it works from the first item, for everyone with prices on.

## Decisions

| # | Decision | Why |
|---|---|---|
| G1 | **Every item has a price for the estimate:** the family's own if there is one, else the catalog's, else its category's typical price. | Every tap moves the line. |
| G2 | **No price is shown on an item's row,** ours or the family's (Dan, 2026-12-26; before, a family's own price showed). Prices are seen and changed in Edit item, and count in the estimate. | One price among blank rows made people ask why that one. "$3" beside bananas would look like a fact. |
| G3 | **"so far" and "3 items · $200 goal" go.** With anything on the list there's always an estimate. | Nothing is ever missing a price. |
| G4 | **One short table in the code,** whole dollars, the same for every household, for the built-in categories. | Easy to read, check and change. |
| G5 | **The app never says how rough it is on the line.** The Budget sheet does, once, and says how to fix it. | "Estimate" is already the honest word. |
| G6 | **A family can set the typical price of its own categories** (Dan). Built-in categories keep the table's. | "Boat Stores" isn't $4 an item. |
| G7 | **New item's price shows the category's price** (Dan, 2026-12-25). The field shows our price in grey, "8.00" for Meat & Seafood, and it changes as they pick another category. Under it: **"Our best guess. Type yours to change it."** The first digit typed replaces it, in the normal ink. With no category picked yet: empty, no line under it, never "0.00". The label is "Price for one", and the field isn't greyed out before there's a name. | They see what will be counted, and leaving it alone is a fine answer. |
| G8 | **Edit item is where a price is changed** (swipe an item on the add sheet, tap Edit), and works the same way: the family's own price in normal ink, or ours in grey (the catalog's or the category's, whichever counts now) with the same line under it. Clearing the field goes back to ours. The change is for the whole family and lasts for later trips. **The grey price is never saved as the family's:** saved untouched, the item keeps following our price. | One rule for both forms. If our guess were saved as theirs, it would look like a price they set, and wouldn't move when a category's price does. |
| G9 | **The estimate never shows ".00"**: "Estimate $5", not "Estimate $5.00". Cents show only when there are any and the total takes no typical price ("$4.99"). The same for remaining and over goal. | It's an estimate; ".00" looks exact. |
| G10 | **On New category and Edit category the price is an ordinary field, quieter than the name** (Dan, on his phone, 2026-12-25; replaces the large underlined amount). "About how much is one item?" is a small label in Lato, the size of the line under the name. Below it, the same bordered field as the name's, with the same text size and height, about a third of the card's width, "$" at its start and "4" in grey. 16 px or more, or iOS zooms. The large underlined amount belongs to the end of a trip only (All done, the Wrap up sheet, Home's opened question). | The name is what they came to type; the price is optional. A big number there looks like the main question. |
| G11 | **The estimate is on from the start, for everyone** (Dan, 2026-12-26). A phone with no saved choice starts on. A phone that has one starts on **once** with this build, and after that the person's choice is kept and never changed by us: today's code writes "off" on every phone at first open, so "never touched it" and "turned it off" look the same. A one-time marker on the phone records that this was done. Nothing in the database. | It was off because people had to type every price. Now every item counts from the first tap, and it's the reason the app beats paper. |
| G12 | **The switch says what it does now.** Preferences: "Show estimate & goal", with "About what your list will cost" under it. The goal sheet's link: "Hide estimate & goal". Its message: "Estimate & goal hidden. Turn them back on in Preferences." | No row shows a price any more, and "budget" is kept for 2.0 (GLOSSARY_money). |

## 1. The table (approved by Dan, 2026-12-25)

| Category | Typical price | Where it comes from |
|---|---|---|
| Produce | $3 | industry average $2.80 an item |
| Meat & Seafood | $8 | meat $7.45, seafood $10.54; most items are meat |
| Dairy | $4 | $3.86 |
| Pantry | $4 | dry grocery $3.91 |
| Bakery | $4 | $3.97 |
| Beverages | $5 | our judgement |
| Household | $7 | our judgement |
| Other, and a family's own category until it sets one (G6) | $4 | all food and drink: $4.37 |

Averages: Circana, US, 2025, as published in AFFI's "Power of Frozen 2026", page 3. **The published chart's labels come out scrambled when its text is read** (it appears to say produce $7.45 and bakery $10.54). The pairing above is the design chat's reading, supported by a second Circana report (dairy $3.82, deli $6.25). Review the table once a year.

## 2. Which price an item uses

First match wins, for the estimate:
1. The price the family set for it.
2. A price on the catalog item (`price_hint`).
3. Its category's typical price: the family's own figure for its own category (G6), else the table's. Any spelling of a built-in counts (use the app's one category resolver); anything else is "Other".

- None of the three is shown on Our list's rows (G2). Which one it was still decides the ink in Edit item: the family's in normal ink, ours in grey (G8).
- Quantity × price, as today. A price of 0 set by the family counts as free, if the app can tell it from "none"; otherwise as none.
- One function gives the price and says which of the three it was. The line, the add sheet, the Budget sheet and Home's calm line all use it. **Browse's $3.00 fallback** is a different, known problem: leave it.

## 3. The words

| When | Our list and the add sheet |
|---|---|
| Nothing on the list | Our list: no line. Add sheet: "$200 goal ›" or "Set a goal ›" |
| Under or at the goal | "Estimate $60 · $140 remaining ›" |
| Over | "Estimate $213 · $13 over goal ›" |
| No goal | "Estimate $60 · Set a goal ›" |
| An event's list | "Estimate $60" |

- With any typical price in the total, the estimate is in **whole dollars**.
- **The Budget sheet:** "9 of 13 items have a price" becomes, when any typical price is used, **"Some prices are our best guess. To set your own, swipe an item while you're adding."** In the cart and Still to get use the same prices, so they add up to the line. "to spare" shows as it does for a fully priced list.
- **Home's calm line** about the budget uses the same estimate, in its own words.
- Prices off: nothing changes.
- All done and "All set." still show no estimate (`SPEC_trip_total` P10).

## 4. What gets saved (106, still a draft)

So 2.0 can say how accurate we were, a finished trip needs the estimate people saw, not only the items that had a price.
- `trip_records` gains `estimate numeric(10,2)` and `guessed_items integer` (how many used a typical price), both nullable.
- `finish_trip` takes them from the phone, with the same checks as the total: null or 0 to 100,000; guessed items between 0 and the cart's. A bad value is saved as null and never stops the wrap-up. It's the estimate for what's in the cart, at the tap.
- `cart_total` and `priced_items` keep today's meaning.
- **Change the draft and its proofs only. Apply nothing.**

## 5. A family's own category (G6)

- **Where:** the sheet that creates a category, and the same field when editing one. Under the name, optional: **"About how much is one item?"** `$ ___`, with "$4" as the faint placeholder. An ordinary field, as G10 says.
- **Creating never waits for it.** Left empty, the category uses $4 and nobody is reminded.
- Shown only with prices on. With prices off the sheet is as today, and a figure already set is kept.
- **Shared by the household,** like the category: anyone who can rename it can change it. It's a guess for any item in it that has no price; it never changes an item's own price.
- A category made by typing a new name on an item gets none, so $4. Renaming keeps the figure. Deleting drops it, and the items follow the category they move to.
- **Database, draft only** (next free number, separate from 106): `household_categories.typical_price numeric(10,2)`, null or more than 0 and under 10,000; one function, `set_household_category_price(p_household_id, p_name, p_price)`, in 100's pattern (members only, definer, pinned search path, `authenticated` only), null clears it. The three existing functions don't change. Members already read the table.
- **Offline:** the same as renaming a category today.
- Until this migration is on dev, the app part works without it: own categories use $4 and the field isn't shown.

## Step 0: answer first, and stop only if the answer to 1 is no

1. **Does a price the family set last to the next trip?** Someone who sets Salmon to $14 must not have to do it again. Say where it's kept after a wrap-up.
2. Which shared catalog items have a `price_hint` on prod, and are they sensible? Counts and a list, read only.
3. Everything else that reads "has no price" as a state: walks, analytics, `record_trip`, trip savings.

## Verify

**Jest:** each step of section 2, every built-in spelling, a family's own category, quantity, mixed lists, the rounding, each row of section 3, an event, prices off.

**Database (rolled-back proofs), when Dan says go:** a member sets, changes and clears; a non-member and `anon` are refused; zero, negative and 10,000 refused; a built-in's name refused; rename keeps it; delete drops it.

**Dan's phone:** a new list with no prices typed: every + moves the line. Swipe Salmon, Edit, $14, save: the line moves and no row shows a price. Wrap up, add Salmon again: Edit still says $14.

## Out of scope

A price for each catalog item, prices by region or store, learning from receipts (2.0). Changing Browse.

## Rollback

Revert the commit.
