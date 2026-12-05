# SPEC_events.md — Events: household and standalone

*Design chat, 2026-12-04 → 12-05 (Dan). Status: **design approved, not built**. Mockups: https://claude.ai/artifact/2bxQH2E4vU5kuLQwwTXrGn. Destination: `docs/specs/active/`.*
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
| E15 | **Events are not households in analytics, learning or billing.** Event items never feed the host's demand learning (**Staples are never affected (Dan, 12-05)**, purchase frequency, "what we eat"), household metrics (household count, invite figures), per-household pricing, or demo-trip detection. **Store-location learning is shared (Dan, 12-05):** every check-off on a host trip, event items included, teaches the host household where things are in that store; layout is a fact about the store. Events get their own measures: newcomer conversion (event invitee → own household), Bring back rate, guests per event, share of shopping done by guests. |
| E16 | **Each list keeps its own Staples, never combined (Dan, 12-05).** An event has Staples of its own, learned from what the event buys and carried forward by Bring back (Thanksgiving 2027 starts with Thanksgiving 2026's staples). Madbury's Staples learn only from Madbury's items. Bringing Madbury Staples into an event at creation is a one-time copy. **Staples follow what's selected in Places (Dan, 12-05):** Madbury selected → turning the phone (Landscape = Staples) and ★ Staples show Madbury's Staples, the All / Home / event filter on Madbury's list included; Thanksgiving selected → Thanksgiving's Staples. |
| E13 | **Experienced users:** events sit in the switcher next to their households, with dates. A Home mention while one is coming up ("Thanksgiving in 6 days") is a later slice. |

---

## 3. Data model (proposed; Step 0 confirms)

`households` gains:

| column | type | meaning |
|---|---|---|
| `kind` | `text not null default 'home'`, check in (`'home'`,`'event'`) | every existing row stays `home` |
| `host_household_id` | `uuid null` → `households(id)` | set = household event; null = standalone. Check: only when `kind = 'event'`; a host must be `kind = 'home'` (no events hosting events) |
| `starts_on`, `ends_on` | `date null` | required when `kind = 'event'`; `ends_on >= starts_on` |
| `brought_back_from` | `uuid null` → `households(id)` | lineage for Bring back (one hop, informational) |

**Ended** is derived, not stored: `kind = 'event' and ends_on < current_date - 2` (a 2-day grace for leftovers and the last receipt). Step 0 may propose a stored `ended_at` instead if a derived check is awkward in RLS.

**Membership: one change in one place.** `is_member_of(p_household_id)` gates RLS in 77 places (003, 051 and later). It becomes:

> true if the caller is a non-deleted member of `p_household_id`, **or** `p_household_id` is a non-deleted event whose `host_household_id` the caller is a non-deleted member of.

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

### Read-only when ended (E11)

v1: the client hides add / edit / check / plan controls on an ended event and shows "Ended Jun 14 · Bring back". Step 0 recommends whether the server should also refuse writes to ended events in v1 (one guard in the write RPCs vs. many policies), or defer.

---

## 4. Experience

**Create event**: from the household switcher: **+ New event**.
1. Name, dates.
2. **Who's it for?** — "The Madbury household + anyone I invite" (household event; one option per household you belong to) or "Just the people I invite" (standalone).
3. "Bring in" (optional, skippable): a past event · Staples · items from a list · meals. Simple checklists, defaults off.
4. Lands in the new event; the share sheet offers the invite (E8).

**The combined view (E5)**: on a host household's list while a household event is live (`starts_on - 14 days` to ended; Step 0 may tune): rail pill `All · Home · <event name>`; default = Home (today's app). In All, event rows carry a small event tag. **One poll, not two:** the list RPC takes an array of households (the open place + its live household events) and returns all rows in one call, each with its `household_id`; only the open place and its live events are polled, never the whole switcher. A trip started in All is **one shopping trip** covering both lists (Step 0: how `shopping_sessions` and `list_item_events` record items from two households in one trip; propose the smallest shape).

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

## 6. Step 0: Claude Code, read-only on dev, report on the relay before any build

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

1. **Standalone events.** Migration 092 (columns + `create_event` without carry-in + `can_host_event`), switcher **+ New event**, event header and sheet, invite with occasion text, event-first newcomer landing (E9), ended = read-only. Proves the front door.
2. **Household events.** `is_member_of` host branch (+ every bypass from Step 0 #1), host members shown in the Event sheet, guests, the combined view on the host's list (E5) and the one-trip shape.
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
