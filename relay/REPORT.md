Reported: 2026-12-05 01:45 ET · dev 8848b10 · main 5bbb4da · re: Events Step 0 — read-only checks for SPEC_events.md rev 4 (0ca89e2) · prompt 5c8ac2d

# Events Step 0: read-only checks for SPEC_events.md rev 4

Dev database only (`zxwtxjjmssykhqrghouf`, confirmed by project URL). The only writes: none. Code read from `origin/dev` 8848b10. No code edits, no commits to dev or main, nothing created on either database. The measurements ran as SELECTs inside rolled-back transactions.

## Verdict per check

| # | Check | Slice 1 (standalone) | Slice 2 (household) |
|---|---|---|---|
| 1 | Bypasses of `is_member_of` | **Contained** | **Needs design** (member list, switcher, presence) |
| 2 | "Every user has a home household" | **Contained** (already works) | Contained |
| 3 | Policy cost | **Contained** | Contained |
| 4 | Combined trip | n/a | **Contained**: no schema change |
| 5 | Catalog | **Contained**: copy, never reference | Contained |
| 6 | Invites | **Contained**: no schema change | Needs design (host member taps an event invite) |
| 7 | Ended writes | **Contained**: client-only in v1 | same |
| 8 | `kind` audit | **Contained**, but the spec overstates it (see Contradictions) | same |
| 9 | Set-based membership | Not needed for slice 1 | Optional, later |
| — | **households table writes** | **Blocker until 092 closes it** (small) | same |

---

## 1. Bypasses of `is_member_of` — Contained (slice 1) / Needs design (slice 2)

Live dev counts: **52 public policies + 8 storage policies + 39 functions** call `is_member_of`, so **99 call sites**, not "77". All of them inherit the host branch for free.

These check membership some other way:

| object | how it checks | what the host rule needs | size |
|---|---|---|---|
| policy `list_items.list_items_select` | inline `household_id IN (select hm.household_id from household_members …)` | → `is_member_of(household_id)` | 1 line |
| policy `catalog_items."household members can delete their custom items"` (UPDATE) | same inline subquery, USING + CHECK | → `is_member_of(household_id)` | 1 line |
| policy `list_item_contributors.contributors_insert_own` | inline join `list_items` ⋈ `household_members` | → `exists(list_items li where … is_member_of(li.household_id))` | 1 line |
| policy `list_item_contributors.contributors_visible_to_household` (SELECT) | **`true`**: anyone signed in reads every contributor row (an existing leak) | → `exists(list_items li where … is_member_of(li.household_id))`; needed for E3 | 1 line |
| fn `get_my_households()` | direct `household_members` rows only | slice 1: also return `kind, starts_on, ends_on, host_household_id` for the switcher (a return-type change: drop and recreate). Slice 2: union the live events of the households I belong to | small / medium |
| fn `get_household_member_profiles(id)` | direct rows only, **returns email** | slice 2: union host members marked `via_host`. **Design question:** guests would then receive host members' emails. Return names only to guests, or drop email for events | medium (design) |
| fn `get_household_user_ids(id)` | direct rows only | slice 2: same union | small |
| fn `get_current_household_id()` | latest direct membership | no callers in `src/` (grep of every `.rpc(` call); leave it | 0 |
| fn `bootstrap_new_user` step 2 / `join_household` 082 no-op branch | "already a member?" = direct row | slice 2: also treat host members as members, so a host member's tap doesn't add a guest row and burn the code | 2 lines each |
| fn `leave_household`, `remove_member` | direct row after the `is_member_of` guard | fine: inherited members have no row, so leave returns `{left:false}` (leave the host to lose the event, per E2) and host members can't be removed here (E14) | 0 |
| fn `delete_household` | `created_by = caller` | fine: only the event's creator deletes it | 0 |
| client `ActiveHouseholdContext.js:330` `checkPresence` (every 30 s) | trusts `get_my_households` | **slice 2:** a host member viewing an inherited event isn't in that list → the "No longer a member of…" removal path. Fixed by the `get_my_households` union | follows from the above |
| views `trip_reality`, `aisle_order_sessions` | no membership check (not exposed to clients) | none | 0 |

**Slice 1 needs only:** the `get_my_households` columns, plus the `list_item_contributors` SELECT fix (so a guest can't read other households' contributor rows; small, but E3 is a ruling).

## 2. "Every user has a home household" — Contained (already works)

- **Server:** `bootstrap_new_user` step 2 (the invite) runs **before** step 3 (existing membership) and step 4 (create "My Household"). An event-first newcomer with a valid code joins the event and returns `created_household: false`. **No solo household is made; E9 holds today.** Step 4 runs only for someone with no membership at all.
- **Welcome sheet** (`App.js:8955–9000`) needs three things together: `just_signed_up` (set only when `created_household === true`, `useProvisions.js:986`), no `just_joined_household_id`, and the name "My Household". It stays shut for an invited newcomer.
- **Loss path** (`ActiveHouseholdContext.js:284–310`): if the user loses their place and an event remains, they switch to the event. If nothing remains, the client calls `create_household('My Household')`. Acceptable: once an event-only user's last event is deleted, they get a solo place, as anyone would today.
- **What breaks for an event-only user:** nothing found. One edge: a **failed** event invite (expired or used) falls through to step 4 and makes "My Household", which is today's behaviour. The 7-day invite expiry (`useProvisions.js:3085`) and the 7-day hold (`preRum.js:39`) can bite event invites sent early; consider a longer expiry for event invites.
- **Catalog seeding:** none per household. Seeds are global (`is_global = true`), readable by everyone signed in. **The referral bridge** (`?ref=`) only stamps `users.referred_by` and never creates a place.

## 3. Policy cost — Contained

- **The 2 s list poll as it runs today** (`useProvisions.js:1404`, `listTick`): three reads.
  1. `rpc get_list_items_for_household`: SECURITY DEFINER, **one** `is_member_of` call (a constant argument).
  2. `list_item_contributors … in (ids)`: the policy is `true`, so **zero** calls.
  3. `provision_cycles … closed_at is null limit 1`: EXPLAIN ANALYZE as a real member: index scan `idx_cycles_household_open`, `Filter: is_member_of(household_id)` on the 1 matching row. **2.5 ms** cold, mostly the first call's plan setup.

  So each tick makes about 2 membership checks, whatever the list size.
- **The host branch, measured** (owner context, as the SECURITY DEFINER body runs, forced per row over 1,000 rows):
  - Today's single branch: **0.46 ms / 1000**.
  - Two branches, worst case (branch 1 misses, the host branch hits): **7.9 ms / 1000 ≈ 8 µs per check**.
  - The host column doesn't exist yet, so the stand-in is a primary-key lookup on `households` plus the same `household_members` index. **On the poll: about 16 µs a tick.** Negligible.
- **The per-row hotspot is not the list poll.** It's the catalog read (load + 20 s): `catalog_items` seq scan, `Filter: is_global OR is_member_of(household_id)`, **12.0 ms for 240 rows** (83 filtered out) as a real member. The host branch adds cost only on custom rows. Fine at dev size; worth watching on prod.
- **Index:** `households(host_household_id) where kind = 'event'` is **not** used by `is_member_of` (the event is found by primary key). It's needed by the slice-2 readers that go host → events: the `get_my_households` union, the combined-view RPC, and `my_household_ids()`. Add it in slice 2.

## 4. Combined trip — Contained (slice 2), no schema change

- `shopping_sessions` has `household_id` and `cycle_id`. `list_item_events` has its own `household_id`, `cycle_id` and `session_id`. **`session_id` is a plain foreign key with no check that the household matches**, and the insert policy is `is_member_of(household_id) and user_id = caller`. `list_items.session_id` is the same.
- **Smallest shape:** the session lives in the host (the open place). Event check-offs write `list_items` / `list_item_events` with `household_id = event` and `cycle_id = the event's cycle`, and `session_id` = the host session.
- `aisle_order_sessions` and `trip_reality` join events to sessions by `session_id` only. **So event check-offs on a host trip already teach the host's store order (E15: shared), with no change.**
- **Wrap up / `close_cycle`:** `archive_trip_items(p_household_id, …)` and `close_cycle(p_cycle_id, …)` are per household. A Wrap up started from All calls each one once per list in the trip: the host and each live event. Do it in a client loop or a thin wrapper RPC.
- Side effect: the event cycle's `sessions_count` counts sessions by `cycle_id`, so it reads 0. That's cosmetic. Guests can't read the host session (`sessions_select` is `is_member_of(session.household_id)`), which is correct.

## 5. Catalog — Contained: copy, never reference

Referencing the source's custom rows fails three ways:
- **Deletion:** `list_items.catalog_item_id` is `NO ACTION`, so the host could no longer delete their own custom item while an event row points at it.
- **Visibility:** a guest's browse, search and edit run through `catalog_items_select` (`is_global OR is_member_of(household_id)`), so they can't see the host's row.
- **Edits:** they would mutate the host's catalog.

**Copy:** insert an event-owned custom row (`is_global = false`, `household_id = event`). `uq_custom_catalog_norm` is per household, so names never collide. Global items need no copy.

**"A guest can never read the host's catalog":** holds by construction. The host branch grants H members access to E, never E members access to H. Two existing gaps should close with it:
- **(a)** `insert_list_item` (051) doesn't check that `p_catalog_item_id` is global or owned by `p_household_id`. With a uuid, any member can put another household's custom item on their list, and `get_list_items_for_household` (SECURITY DEFINER join, no ownership filter) returns its name. Add `ci.is_global or ci.household_id = p_household_id` to both.
- **(b)** the `contributors_visible_to_household` = `true` policy from #1.

Harness read-back (spec §8): a guest gets zero rows from `catalog_items where household_id = H`.

## 6. Invites — Contained (slice 1)

- `household_invites` is `(household_id, code, expires_at, accepted_*)`, with no household-type assumptions. `bootstrap_new_user`, `join_household` and the durable hold (`preRum.js`, `pending_invite_code`) all carry an event id unchanged.
- **Where the occasion text goes:** client-side only, in `inviteShareText(name, url)` (`src/lib/inviteLink.js:26`) and the share title (`App.js:9145`). There is no signed-out invite preview page, so the share text *is* the invitation. Add `(inviter, eventName, dates)` there, and the join banner (`just_joined_household`) shows the event name. **No column needed.**
- Slice 2 caveat from #1: a host member tapping an event invite must be a no-op.

## 7. Ended writes — Contained: client-only in v1

A server guard isn't "one guard". The client makes **~40 direct table writes across 15 tables** (`list_items` ×5 including the check-off, `shopping_sessions` ×5, `meals` ×6, `catalog_items` ×5, `meal_placements` ×4, `household_staples` ×2, `list_item_events`, `provision_cycles`, …). These go through RLS, not RPCs.

A real guard means a `household_writable(id)` check in **~20 write RPCs**:
- `insert_list_item`, `adjust_list_item_quantity`, `remove_list_item`
- `add_meal_to_list`, `decrement_meal_from_list`, `close_cycle`, `archive_trip_items`
- `insert_custom_catalog_item`, `delete_custom_catalog_item`
- `cook_meal`, `rate_cook`
- `create_ask`, `edit_ask`, `update_ask`, `land_ask_picks`
- `set_household_item_photo`, `add_meal_photo`, `give_meal`, `resolve_store`, `answer_trip_reality`

plus the INSERT/UPDATE policies on those 15 tables (~25 policies).

**Recommend client-only in v1, as the spec says.** If anything, add one cheap guard in `insert_list_item` (the Ask landing and old tabs). Keep "ended" derived from `ends_on`; no RLS needs it in v1.

## 8. `kind` audit (E15) — Contained, and smaller than the spec assumes

Every read found that's keyed by household and feeds learning, metrics or pricing:
- **Demo-trip detection:** view `trip_reality`, per session, joined to `households` for `excluded_from_learning`. Needs an event lane: event sessions are real trips. Leave them in, or exclude by `kind`; decide once.
- **Store-location learning:** view `aisle_order_sessions`, by session. **Keeps event items on host trips with no change** (#4). A standalone event's trips teach whichever store they're in; the session's household is the event, and store order is keyed per store.
- **Staples:** `household_staples` is **row presence toggled by ★** (`useProvisions.js:3596–3610`, migration 016). **No learner exists.** "Each list keeps its own Staples" holds today because rows are keyed by `household_id`. The event has its own, and Madbury's are untouched.
- **Purchase frequency / "what we eat":** **no such reader exists** (grep `frequency|purchase_count|times_bought`: none).
- **Metrics:**
  - Splunk RUM stamps `household.id` on every span (`src/rum.js:380`). `item_added_to_list`, `item_checked_off` and `household_invite_created` also carry `household_id`, and `invite_consumed` is emitted at `useProvisions.js:967`. **Add `household.kind`** so dashboards can split events out.
  - The R2 invite pivot is a `household_members` fact (ROADMAP: "database, never RUM"). Any count must filter `kind = 'home'`.
  - No household-count query is checked into the repo (nothing under `tools/`, `scripts/` or `supabase/functions/`).
- **Pricing per household:** none exists. `category_avg_prices` is global-only.
- **Lever already there:** `households.excluded_from_learning` (053) and its RUM tag (`ActiveHouseholdContext.js:128`).

## 9. Set-based membership — not needed for slice 1

Policies that would move to `col = any(my_household_ids())`:
- **41** direct `is_member_of(col)` policies
- **11** `EXISTS(… is_member_of(parent.household_id))` (`ask_shelf_items` 4, `list_item_meals` 3, `meal_ingredients` 4)
- **8** storage policies
- **3** inline bypasses

That's **63 policies**. The 39 RPC guards take one id and keep `is_member_of`.

**Before/after on the list poll: no measurable gain.** The poll makes ~2 checks a tick (#3). The gain would be on per-row reads like the catalog (12 ms / 240 rows). A true before/after needs a function, so here is the SQL, **not run**:

```sql
create function public.my_household_ids() returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from (
    select hm.household_id id from household_members hm join users u on u.id = hm.user_id join households h on h.id = hm.household_id
     where u.clerk_id = auth.jwt()->>'sub' and hm.deleted_at is null and u.deleted_at is null and h.deleted_at is null
    union
    select e.id from households e join household_members hm on hm.household_id = e.host_household_id join users u on u.id = hm.user_id
     where e.kind = 'event' and e.deleted_at is null and u.clerk_id = auth.jwt()->>'sub' and hm.deleted_at is null and u.deleted_at is null) s $$;
-- then compare:  … where deleted_at is null and (is_global or household_id = any((select my_household_ids())))
```

Recommend a separate later slice, measured on prod-sized data.

---

## Also

**Next migration: 092.** Repo tops out at `091_list_items_deleted_via.sql`, and 091's column is live on dev.

**Blocker until 092 closes it (small): `households` table writes.**
- `households_insert` is `WITH CHECK (true)` for role `public`. The client never inserts directly; `create_household` and `bootstrap_new_user` are SECURITY DEFINER.
- `households_update` is `is_member_of(id)` on **every column**.

Once `kind`, `host_household_id`, `starts_on` and `ends_on` exist:
- any guest could PATCH an event's dates (un-end it) or flip `kind`;
- anyone could insert `kind = 'event', host_household_id = <a victim's household>`, which shows up in that household's switcher in slice 2.

**092 must** drop `households_insert`, and lock those columns from direct UPDATE (column-level grants or a BEFORE UPDATE trigger) so only `create_event` sets them.

**Spec vs. code:**
1. §3 "gates RLS in 77 places" → **99** (52 + 8 storage + 39 functions), plus 4 policies that bypass it (#1).
2. E16 "Staples learned from what the event buys" and "Bring back carries staples forward": Staples are **manual ★ toggles**; there is no learner. Either reword to "★ Staples belong to the list they're set on", or treat learning as new work. Carry-forward on Bring back is a copy of `household_staples` rows, which is easy.
3. E15 lists purchase-frequency and "what we eat" learning, and per-household pricing: **none exist yet**. The audit is 2 views + RUM tags + future count queries.
4. §3 check "a host must be `kind = 'home'`" is a cross-row rule. A CHECK constraint can't express it; enforce it in `create_event` with the columns locked (above).
5. E14 member list: `get_household_member_profiles` returns **email**. Unioning host members exposes host emails to guests. A design call for slice 2.
6. §4 "the list RPC takes an array": today's `get_list_items_for_household` is single-id. The array is a new RPC (`get_list_items_for_households(uuid[])`, each id checked with `is_member_of`), so the RPC used today doesn't change. Not a contradiction, just new work.

## Recommendation

**Slice 1 (standalone events) is a contained build. The spec doesn't need to change first**, but 092 must include:
- **(a)** the columns + checks;
- **(b)** `drop policy households_insert` and lock `kind / host_household_id / starts_on / ends_on / brought_back_from` against direct UPDATE;
- **(c)** `create_event` + `can_host_event` (grants read back exactly);
- **(d)** `get_my_households` returning `kind, starts_on, ends_on, host_household_id`;
- **(e)** `list_item_contributors` SELECT → membership (E3).

Optionally **(f)** the `insert_list_item` catalog-ownership check.

Client: the switcher and Places rows, the event header, `inviteShareText` with the occasion, client-only ended gating, and a `household.kind` RUM tag. No `is_member_of` change is needed for slice 1: standalone guests are ordinary members.

**Before slice 2, the spec should settle:**
- (i) what guests see of host members (emails);
- (ii) the wording of E16 / E15 (above).

The rest of slice 2 is contained:
- the host branch;
- the `get_my_households` union, which fixes `checkPresence`;
- the 3 inline policies;
- the member-list union;
- the bootstrap/join no-op for host members;
- the index;
- the one-trip shape with no schema change.

Stopped. Nothing built, nothing filed; the spec stays on `origin/handoff` for SESSION END.
