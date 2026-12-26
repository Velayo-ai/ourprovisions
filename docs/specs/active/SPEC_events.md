# SPEC_events.md — Events: household and standalone

*Design chat, 2026-12-04 → 12-05 (Dan). Status: **slice 1 on dev (093, 2026-12-06; migrations renumbered: security 092, Events 093); rev 9 (12-07) adds E19–E24 from Dan's walks; rev 10 (12-09) adds E25, E23's matching rule and E26**. Mockups: https://claude.ai/artifact/2bxQH2E4vU5kuLQwwTXrGn. Destination: `docs/specs/active/`.*
*Flag: `REACT_APP_FEATURE_EVENTS` (only the exact string `"on"` is on). Next migration: 092.*

---

## 1. Why

Two real occasions this year showed the gap:

- **Thanksgiving at the Holmes house.** The regular household hosts. Every member stays aboard, and one or two guests join for the occasion. The household still does its weekly shopping alongside the event shopping.
- **Cassy's bachelorette weekend.** A group of friends plan meals and shop together for a getaway. Cassy's own household is **not** part of it.

Both need their own list, meals and shopping, a date window, and an easy start that carries in items people already have, so nothing is typed twice.

Events are also a **front door**: for many people, an event invite will be their first time in OurProvisions. One bachelorette invite can bring five new people aboard.

---

## 2. Principles (rulings)

| # | Ruling |
|---|---|
| E1 | **An Event is a household with a date window.** It has its own list, meal plan and trips, and appears in the household switcher. No separate "events area" to learn. |
| E2 | **Two kinds, one model.** A *household* event has a host household: every host member is automatically aboard (now and later; leave the host, lose the event). A *standalone* event has no host: only invited people are aboard. |
| E3 | **Guests belong to the event only.** A household-event guest never sees the host household's list, Library, Staples or anything else. |
| E4 | **The event's list holds only event items.** It never shows host-household items. |
| E5 | **Household events give the host a combined view.** On the *host household's* list, the rail gains a pill per live household event: **All · Home · Thanksgiving**. All = both lists together, for the trip where you buy the weekly groceries and the turkey. Each item still belongs to its own list; checking it off checks it off there. A view, never a merge — *the shared list is sacred* holds. Host members only. |
| E6 | **Carry-in at creation (copy, never link).** Sources: a past event (Bring back), the host household's Staples, items from a list you belong to, meals from your Library. The event owns its copies; nothing stays linked either way. |
| E7 | **Guests join with a free account by default; Ask works as-is.** Account = their own phone, live list, add and check off, the Family in the loop clip. Ask (no account, a picture shelf on a member's phone) works inside an event with no extra build, because an event is a household. |
| E8 | **An invite names the occasion, not the app.** "Cassy invited you to plan the bachelorette weekend · Jun 12–14" / "Dan invited you to Thanksgiving at the Holmes house". |
| E9 | **An event-first newcomer lands straight in the event.** No "set up your household" first. The header always shows the event's name and dates. **No solo household is created for them up front.** |
| E10 | **After the event, the newcomer can start their own household**: independent of the event and its people. One quiet offer: "Keep OurProvisions for your own home". *Assumed (Dan didn't rule, 12-04):* they may optionally copy items or meals they liked; nothing links back. Skipping is fine: the event stays as a keepsake. |
| E11 | **When an event ends it goes read-only** and stays as a record. **Bring back** starts a new event from it (E6). |
| E12 | **Host pays; invited is always free (fleet rule).** The only price check is on **Create event**, never on accepting an invite, adding, shopping or Ask. Inviting someone must never feel like asking friends and family to buy something. *v1: creating is free for everyone* (assumed, Dan didn't rule); the check exists and returns "allowed". Price ($1.99 one-off vs. some free events per paid household) stays open. |
| E14 | **Places sheet: places first, events below.** "Your places" (households), then "Your events" in date order with dates, **+ New event** under them, ended events folded into "Ended (n) ›". Selecting an event shows its members below. For a household event the host place is marked **Hosting** (gold outline, anchor): a second, lighter state than *selected*, because tapping the host opens the host's list. Members come in two groups: *From Madbury · aboard automatically* (no remove; remove them from Madbury) and *Guests* (removable). Invite aboard on an event invites to that event only. A standalone event marks no place. |
| E15 | **Events are not households in metrics or billing.** Today that means: demo-trip detection (`trip_reality`) gets an explicit event lane (event trips are real; decide in or out once); a `household.kind` tag on every RUM span so Splunk dashboards split events out; every household count (the R2 invite pivot included) filters `kind = 'home'`; and per-household pricing, when it exists, never counts an event. **Store-location learning is shared (Dan, 12-05):** `aisle_order_sessions` joins by session, so event items checked on a host trip already teach the host its store, with no change. (Step 0: purchase-frequency learning and per-household pricing don't exist yet; whatever is built later follows this rule.) Events get their own measures: newcomer conversion (event invitee → own household), Bring back rate, guests per event, share of shopping done by guests. |
| E16 | **★ Staples belong to the list they're set on, never combined (Dan, 12-05).** `household_staples` rows are keyed by household, so an event has its own ★ Staples and Madbury's are never touched by event items. Bring back copies the event's Staples into the new event; bringing Madbury Staples into an event at creation is a one-time copy. (Staples are manual ★ toggles today; there is no learner.) **Staples follow what's selected in Places (Dan, 12-05):** Madbury selected → turning the phone (Landscape = Staples) and ★ Staples show Madbury's Staples, whichever of All / Home / event the list is filtered to; Thanksgiving selected → Thanksgiving's Staples. |
| E17 | **Guests see host members by first name and place only (Dan, 12-05).** In a household event a guest sees "Elly · Madbury", never an email, the same rule as crews. Host members see the full list. |
| E18 | **Event invites last until the event ends (Dan, 12-05),** not the usual 7 days: an invite sent a month ahead must still work. Expiry = the end of the grace after `ends_on`; the durable invite hold follows the same expiry. |
| E19 | **Attaching a host to an existing event (slice 2; Dan, 12-06).** Edit event gains "Hosted by". Only someone who is a member of both the event and the place can attach it. A confirmation shows before it takes effect ("Everyone in Madbury will be aboard Thanksgiving 2027"), because attaching gives every host member access and shows guests the host members (first name + place, E17). Detaching removes inherited members at once; anyone also invited as a guest stays. An RPC `set_event_host(p_event, p_host)` guarded on both memberships, with `p_host` null to detach; the host must be `kind = 'home'`. First use: Dan's Thanksgiving 2027 on dev, created standalone in slice 1. |
| E20 | **"Who's it for?" is two options, not one per place (Dan, 12-06).** "**[Madbury ▾]** household + anyone I invite" (a place picker inside the option, defaulting to the place open now) and "Just the people I invite". Slice 1 listed every place as its own disabled option, which grows long. |
| E21 | **Dates: two native pickers now, a range calendar later (Dan, 12-06).** Slice 1 keeps the iOS date inputs, fixed to fit side by side; setting Starts sets Ends to the same day when Ends is empty or earlier, and Ends has `min` = Starts. A custom range calendar (tap first day, tap last day, "Dec 24–26 · 3 days", double tap for one day) is a follow-up if two pickers still feel clunky after a week; it's reusable for meal planning and trips. |
| E22 | **The combined view is a per-event setting (Dan, 12-06).** Edit event on a household event shows "Show on <host>'s list" to host members only: **Automatically** (default: only while the event's own list has a live item, to buy or in the cart until it's wrapped up; the choice's line reads "When it has items"), **Always** (from creation until ended), **Never**. Shared by the host household, not per person. Guests never see it. `households.combined_view` (`auto`/`always`/`never`, default `auto`), locked like the other event columns, set through `set_event_combined_view` guarded on membership of the host. Supersedes E5's fixed 14-day window (found on Dan's walk: Christmas Eve on Dec 24 showed no pills on Dec 6 though its list had items). **After the last day (Dan, 2026-12-25):** in the 2 grace days, Automatically and Always show the event only while its own list has something on it; with nothing left it leaves the host's list the day after `ends_on`. Items in the cart count until they are wrapped up, because Wrap up on All closes only the events shown there. After the grace it never shows. The event itself stays open through the grace, as before. **Items only (Dan, 2026-12-26):** Automatically no longer shows an empty event from 2 weeks before it starts; before, on or after the day, something on its list is what shows it. Always and Never don't change. Home's countdown card (E26) doesn't depend on this. The first item someone adds inside the event shows it at the home at once on their phone; other phones follow at the next places read (30 s), and an event whose list empties leaves at that read. |
| E23 | **In All, the same item on both lists is one row, with the event's share flagged (Dan, 12-06).** E.g. "Apples ×6" with a teal "Test Event 2" flag (home 4 + event 2). One tap checks both, and each list records its own check-off on its own `household_id` (a view, never a merge: the data stays two rows). Home and the event pill keep their own rows. **Matching rule (Dan, 12-09): exact only.** Two rows merge when they share a catalog item, or when their names are equal ignoring case and surrounding/repeated spaces (an event's copy of a host custom item is a separate catalog row with the same name, so it must still merge). "Apple" and "Apples" never merge: both rows show. Near-duplicate names are a separate idea (a warning on add), never a merge. **Uncheck (Dan, 12-09):** a merged row acts as one item both ways; unchecking it unchecks both lists' rows and it returns as the one merged row (e.g. Apples ×3), never half-checked. **Quantity (Dan, 12-09):** opening a merged row shows the split, one stepper per list ("Madbury ×1", "Christmas Eve ×2"); each stepper changes only its own list's row, and the merged row shows the new total. "Added by" on a merged row: E25. **Built on dev 2026-12-09 (a0c8b45); Dan confirmed, then revised the same evening:** the details use the same quantity picker as + Add, one per list, with no separate quantity label on the left. A list's picker can go to 0, which marks that list's row for removal; nothing is deleted until the details close (so a 0 can be raised again). Zero on every list removes the item from all of them on close. A **Remove** button removes it from every list in one tap. Each removal gets the usual Undo toast. (This supersedes "steppers stop at 1".) A swipe on a merged row opens its details; "Added by you" for your own rows and "Gwen & you" for two adders on the event's list; a nameless adder reads "someone". **Offline:** a merged check is two queue entries (the home check queue and the event queue), each replayed once. Found on Dan's walk (Sacandaga_Dev + Test Event). |
| E24 | **The host's list opens on All (Dan, 12-07; supersedes E5's "Home by default").** When the pills show, the list opens on All; the event's teal tags orient the user. A pill tapped holds while the user stays on the list; the next open is All again (not persisted). Home and the event pill stay one tap away. **Pills are filters only (Dan, 2026-12-26):** a pill changes what is shown, never where an add goes. Add items always saves to the home's list, whichever pill is picked; to add to the event, open the event. If something was added while an event's pill was picked, the List goes to All when the add sheet closes, with the new item on screen. With nothing added, the pill stays. |
| E25 | **Who added it (Dan, 12-09, revised the same evening).** The host's list works as normal; event items show among its rows to support the event. **On the host's list:** the teal event tag says which list; the second line stays "Added by <home adders>", as on any home row. A merged row: the tag + the home part's "Added by" (e.g. "Added by you"). A lone event row: the tag and no second line. **Who added the event's share is one tap away:** the row's details show each list's line with its own "Added by <first name>" (e.g. to call Helen and ask green or red). **On the event's own list:** every row shows "Added by <first name>" (first names only, 095); no tag. (Supersedes the first version's "Madbury + Christmas Eve" second line.) **Whose name (Dan, 2026-12-26):** the newest adder, by the newest contribution, not the row's first creator: an item taken off and added back by someone else names them. A home row uses the first name, or "Dan H" when two members share one; an item's details say "you" for your own. When the name isn't known there is no "Added by" line, never "someone" (supersedes E23's "a nameless adder reads 'someone'"). |
| E26 | **A countdown card on the host's Home (Dan, 12-09; E13's second half).** On a place's Home, one card per event **that place hosts**, from `starts_on − 14 days` until it ends. Standalone events never show on a place's Home. The card: the event's name, "at <host>", the countdown ("In 2 weeks", "In 6 days", "Tomorrow", "Today", "Day 2 of 3"), the date, "<n> on its list", and a tap that opens the event. Nearest first; more than one shows the nearest card plus "+N more" (rare inside 14 days). **Confirmed (Dan, 12-09):** the card shows whatever the event's "Show on <host>'s list" setting is (Home is a reminder, not the list); it goes when the event ends. An event that's personal is made standalone rather than attached to a house ("if it's really personal then don't associate it with the house"). |
| E13 | **Experienced users:** events sit in the switcher next to their households, with dates. A Home mention while one is coming up ("Thanksgiving in 6 days") is a later slice. |

---

## 3. Data model (proposed; Step 0 confirms)

`households` gains:

| column | type | meaning |
|---|---|---|
| `kind` | `text not null default 'home'`, check in (`'home'`,`'event'`) | every existing row stays `home` |
| `host_household_id` | `uuid null` → `households(id)` | set = household event; null = standalone. Check: only when `kind = 'event'`. A host must be `kind = 'home'` (no events hosting events): a cross-row rule, enforced in `create_event` with the columns locked, not a CHECK |
| `starts_on`, `ends_on` | `date null` | required when `kind = 'event'`; `ends_on >= starts_on` |
| `brought_back_from` | `uuid null` → `households(id)` | lineage for Bring back (one hop, informational) |

**Ended** is derived, not stored: `kind = 'event' and ends_on < current_date - 2` (a 2-day grace for leftovers and the last receipt). Step 0 may propose a stored `ended_at` instead if a derived check is awkward in RLS.

**Membership: one change in one place.** `is_member_of(p_household_id)` is called from 99 places on dev (52 policies, 8 storage policies, 39 functions; Step 0, 12-05). Four places check membership another way and are fixed in slice 2 (§7). It becomes:

> true if the caller is a non-deleted member of `p_household_id`, **or** `p_household_id` is a non-deleted event whose `host_household_id` the caller is a non-deleted member of.

**Efficiency (Step 0 measured).** The host branch costs ~8 µs per check and the 2 s poll makes ~2 checks a tick, so no per-row change is needed for v1. *Later, its own slice, measured on prod-sized data:* `my_household_ids()` (SECURITY DEFINER, STABLE, `uuid[]`: my memberships plus events hosted by them) with policies reading `household_id = any((select my_household_ids()))`, evaluated once per statement; its gain is on per-row reads like the catalog (12 ms / 240 rows on dev), not the poll. The SQL is in the Step 0 report.

Host members are **not** copied into `household_members`: inheritance is live, so a member who joins or leaves the host joins or leaves its events with no sync. Guests are ordinary `household_members` rows on the event.

### Truth table: `is_member_of(E)` for event E

| caller | E standalone | E, household event hosted by H |
|---|---|---|
| member of E (guest or invitee) | ✅ | ✅ |
| member of H, not of E | — | ✅ |
| left H (`deleted_at` set) | — | ❌ |
| member of E, not of H | ✅ | ✅ (sees E only; H stays ❌) |
| member of neither | ❌ | ❌ |
| E soft-deleted | ❌ | ❌ |

And the reverse never holds: membership of E grants **nothing** on H.

### New RPC

`create_event(p_name text, p_starts_on date, p_ends_on date, p_host_household_id uuid default null, p_carry jsonb default '{}')`: SECURITY DEFINER, one transaction:
1. Entitlement check (E12): a single function `can_host_event(p_host_household_id)`, `true` in v1.
2. If a household event: `is_member_of(p_host_household_id)` or raise. If standalone: the caller becomes the event's first member.
3. Insert the `households` row (`kind = 'event'`).
4. Copy carry-in sources (E6), each authorised by `is_member_of` on its source: `{ "from_event": uuid, "staples_of": uuid, "items": [list_item ids], "meals": [meal ids] }`. Copied list items are fresh rows on the event's open cycle, contributor = the creator. Meals copy like a gift arrival (no lineage link back in v1).
5. Return the event id.

Bring back = `create_event` with `from_event` + new dates, and `brought_back_from` set.

Grants: revoke from `public`, `anon`, `authenticated`, grant execute to `authenticated`; read back exactly (CLAUDE.md rule).

### Security in 092 (Step 0 blocker; required)

- **Drop `households_insert`** (`WITH CHECK (true)` today). Households are created only by SECURITY DEFINER functions (`create_household`, `bootstrap_new_user`, `create_event`).
- **Lock `kind`, `host_household_id`, `starts_on`, `ends_on`, `brought_back_from` against direct UPDATE** (column-level grants or a BEFORE UPDATE trigger). Otherwise a guest could change an event's dates or flip `kind`, and anyone could insert a fake event "hosted" by a victim's household. Changing an event's dates goes through an RPC with an `is_member_of` guard.
- **`list_item_contributors` SELECT → membership** (today `true`: any signed-in user reads every household's contributor rows). Needed for E3; also a fix for today's app.
- **`insert_list_item` + `get_list_items_for_household`: catalog ownership** (`ci.is_global or ci.household_id = p_household_id`). Today a member who knows a custom item's uuid can put another household's custom item on their list and read its name.
- The last two are gaps in today's app: Dan may ship them ahead of Events as a small fix.

### Read-only when ended (E11)

v1: the client hides add / edit / check / plan controls on an ended event and shows "Ended Jun 14 · Bring back". **Step 0: client-only in v1.** A real guard means ~20 write RPCs and ~25 policies. Optional: one cheap guard in `insert_list_item` (Ask landings, old tabs).

---

## 4. Experience

**Create event**: from the household switcher: **+ New event**.
1. Name, dates.
2. **Who's it for?** — "The Madbury household + anyone I invite" (household event; one option per household you belong to) or "Just the people I invite" (standalone).
3. "Bring in" (optional, skippable): a past event · Staples · items from a list · meals. Simple checklists, defaults off.
4. Lands in the new event; the share sheet offers the invite (E8).

**The combined view (E5)**: on a host household's list while a household event shows there (E22: with items on its own list, unless set to Always or Never): rail pill `All · Home · <event name>`; default = Home (today's app). In All, event rows carry a small event tag. **One poll, not two:** a new RPC `get_list_items_for_households(uuid[])` (each id checked with `is_member_of`; today's single-id RPC stays) takes (the open place + its live household events) and returns all rows in one call, each with its `household_id`; only the open place and its live events are polled, never the whole switcher. A trip started in All is **one shopping trip** covering both lists (Step 0: how `shopping_sessions` and `list_item_events` record items from two households in one trip; propose the smallest shape).

**Event header**: name + dates + kind ("at the Holmes house" for a household event). The ⚓ Household sheet becomes the Event sheet: members (host members listed as "from the Holmes house", not removable here), guests, Invite aboard, dates, Bring back (ended only).

**Newcomer (E9–E10)**: invite → sign-up → the event. The Logbook treats an event as a household: Family in the loop plays for event invitees (SPEC_logbook unlock rules count events). After the event ends: one card, "Keep OurProvisions for your own home" → the existing solo-start path (042), with optional picks of items/meals. Dismissable; never repeated more than once per event.

---

## 5. Out of scope (v1)

- The full household → "context" generalisation (ROADMAP LATER): events hang off `households`; that door stays open, not walked through.
- Headcount-driven servings for event meals (the 08-18 "occasion owns the headcount" idea): later, with recipe quantities.
- Per-event budgets; price comparison across the two lists; splitting costs between guests.
- Events hosting events; a guest's own household seeing the event.
- Payment. The check exists (E12) and always allows.
- The Home "coming up" mention (E13 second half).

---

## 6. Step 0: DONE 2026-12-05 (relay `b65b71d`, prompt `5c8ac2d`)

Summary: slice 1 contained; 092 must close the households writes; slice 2 contained with E17 ruled; the combined trip needs no schema change; copy custom catalog items, never reference; ended = client-only. The original checks follow.

1. **Bypass of `is_member_of`.** List every RLS policy, view and SECURITY DEFINER function that checks membership **without** `is_member_of` (inline `household_members` subqueries, `get_my_households`, `get_current_household_id`, list/catalog/meal RPCs). Each must learn the host rule or call `is_member_of`. Name them and size the change.
2. **"Every user has a home household."** Where does the client or server assume a user's households include a `home` (bootstrap, landing, solo-start, the switcher, Places, the referral bridge, catalog seeding)? What breaks for a user whose only household is an event (E9)?
3. **Performance.** `is_member_of` runs per row in policies. Does adding the host branch change plans on the list poll (every 2 s)? Propose an index (`households(host_household_id) where kind = 'event'`) and measure.
4. **Combined trip.** How do `shopping_sessions` / `list_item_events` / `close_cycle` / Wrap up behave if one trip checks items belonging to two households? Smallest shape that records one trip (e.g. the session in the host, event rows referencing it).
5. **Catalog.** Custom catalog items are household-owned. When items are carried into an event, does the event need copies of custom catalog rows, or can it reference the source household's? (Guests must not gain access to the host's catalog.)
6. **Invites.** Can `household_invites` + the durable invite hold carry an event invite unchanged, with the occasion text (E8)?
7. **Ended writes.** Recommend client-only vs. a server guard for E11 in v1.
8. **`kind` audit (E15).** List every read keyed by household that feeds learning (staples, purchase frequency, trip qualification / demo detection), metrics (household counts, invite and activation queries, the Splunk tags), and anything that will price per household. Each needs `kind = 'home'` or an explicit event lane. Store-location learning (aisle order per household × store) deliberately keeps event items on host trips.
9. **Set-based membership.** Count the policies that would move to `any(my_household_ids())`, and measure the list poll before and after on dev.

Stop and report if 1 or 2 finds more than a contained change.

---

## 7. Slices (each walked on dev before the next; flag off = today's app)

1. **Standalone events.** Migration 092: the columns and checks; the security items above (drop `households_insert`, lock the event columns, contributors SELECT, catalog ownership); `create_event` without carry-in + `can_host_event` (grants read back exactly); `get_my_households` returning `kind, starts_on, ends_on, host_household_id` (drop and recreate). Client: switcher / Places rows (E14), **+ New event**, the event header and sheet, `inviteShareText` with the occasion (E8) and event-invite expiry (E18), event-first newcomer landing (E9: already works server-side), ended = read-only in the client, a `household.kind` RUM tag. No `is_member_of` change: standalone guests are ordinary members. Proves the front door.
2. **Household events.** `is_member_of` host branch; the three inline policies (`list_items_select`, the catalog UPDATE policy, `contributors_insert_own`) → `is_member_of`; `get_my_households` unions live events of my households (fixes `checkPresence`); `get_household_member_profiles` / `get_household_user_ids` union host members marked `via_host`, first name and place only to guests (E17); `bootstrap_new_user` / `join_household` treat a host member's event-invite tap as a no-op; index `households(host_household_id) where kind = 'event'`; `get_list_items_for_households(uuid[])` and the combined view (E5); the one-trip shape (session in the host; event rows carry the host `session_id`; Wrap up from All closes each list's cycle); host members and guests in the Event sheet.
3. **Carry-in and Bring back.** `p_carry` sources (E6), Bring back on an ended event.
4. **After the event.** "Keep OurProvisions for your own home" with optional picks (E10); Logbook unlock counts events.

---

## 8. Verification

- Jest: `is_member_of` truth table (§3) as SQL tests on dev; the rail's All/Home/Event filter; the ended-state gating.
- Harness (two sessions, dev): a host member sees the household event with no invite; a guest sees the event and gets **zero rows** from the host household (list, catalog, meals, staples: read back by query); a member removed from the host loses the event on the next poll; standalone event members of Cassy's household never see it; a combined-view check-off lands on the right `household_id`.
- Grants read back exactly for 092.
- Dan's phone walk: create Thanksgiving (household event, bring in Staples), invite a guest; create a standalone weekend, invite from a fresh account and land straight in the event; shop All on the host list.

---

## 9. First test cases

- **Thanksgiving 2026 (Holmes house, household event).** Dan to jot down: meals, headcount, ran out / too much, who brought what. It becomes the first event rebuilt from real history, then the Bring back demo for 2027.
- **Cassy's bachelorette weekend (standalone).** The newcomer path: several friends, none on OurProvisions before.
