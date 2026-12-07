Reported: 2026-12-07 00:41 ET · dev 20a995b · main 5bbb4da · re: E22 + member list catches up · prompt d02c541

# E22 + the member list catches up: report

Both parts are done, pushed to dev (b9a172d..20a995b), and green on the preview. 096 and 097 are applied on dev. 097 is a second migration the prompt didn't name; Dan approved it, and why it's needed is under Part 2. Prod and `main` are untouched.

## Part 1: E22, "Show on <host>'s list" (Events flag on) · 7d58a6d
**096 (applied on dev after Dan's yes; system id 7642734024280108049). Read-backs:**
- Column `households.combined_view`: text, NOT NULL, default `'auto'`. Check `households_combined_view_valid`: `combined_view = ANY ('auto','always','never')`. All 288 rows read `auto`.
- `households_lock_event_columns`: + combined_view. md5 `8ab09ffae6fc85cb6536ad9078ca95ce` (= the file). ACL `{postgres=X/postgres}`, as before. Trigger `trg_households_lock_event_columns` attached, BEFORE UPDATE, enabled.
- `set_event_combined_view(p_event, p_value)`: SECURITY DEFINER. md5 `bb5e40bb65f6a91bc9404635b6f5f71b` (= the file). ACL `{postgres=X/postgres,authenticated=X/postgres}`, exactly: revoked from public, anon, authenticated and service_role first.
  - The event must be a live event with a host.
  - The caller must be a live member of the **host** home; guests and non-members get 42501.
  - A bad value, a home or a standalone event gets 22023.
- `get_my_households`: + `combined_view` and `has_items` (the event's list has a live row), so the client can apply `auto` without reading the event's list. md5 `8b07d234…` at 096. 097 has since replaced it (below). ACL `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`, as it stood.
- **Fixtures** (`migrations/096_proofs.sql`, real JWTs, rolled back): 19/19 with 096 inline before the apply, 19/19 after.

**Client:**
- **The rule:** `auto` = the event's list has live items, or today ≥ `starts_on − 14 days`. `always` = shown. `never` = hidden. Every mode ends when the event ends, and each event follows its own setting.
- **Edit event:** "Show on <host>'s list", shown only to host members of a household event. Three choices: **Automatically** ("When it has items, or 2 weeks before it starts"), **Always**, **Never**. Each tap saves through the RPC.
- **Found while walking it:** the pill rail never rendered on an empty home list. With the filter on Home, an empty home list showed the "add items" guide in place of the rail, so an event with items was invisible. The rail now shows on the empty list too. That's slice 2's gap, and Christmas Eve would have hit it on a cleared Madbury list.

**Walk** (`household-events-walk`):
- auto with items, 30 days out → pills shown
- auto, empty, 30 days out → none
- auto, empty, 10 days out → shown
- Edit event shows the three choices to host member A, and the tap on Always saves
- always, empty, 30 days out → shown
- never with items → none
- the guest: the RPC refused, and no control in Edit event

## Part 2: the member list catches up (today's app, no flag) · 4a42cdb + 097 9d477e4 + walk 20a995b
**Triggers (no new poll):**
1. A list poll returns a contributor that neither the members nor the name lookup accounts for. The members refresh, at most once per 10 s per place.
2. The existing 30 s presence read (`get_my_households`, + `member_count` in 097) disagrees with the members this phone holds. The members refresh once per new count.
   - The first version compared one presence read with the previous one. The walk caught that a join and a leave inside one 30 s window looked like no change.
- **A contributor who has left** is still "Added by <first name>", through `get_contributor_names`. It returns first name only and is open to members of the place only; a guest never gets more than 095 shows. "Added by someone who left" appears only when no name exists (a closed account).
- **Tick cost when nobody joins:** unchanged. The walk counts 10 s of a quiet open event: list polls only, with 0 member reads and 0 name-lookup reads. The presence read was already there; 097 adds one column to it.

**Why 097 exists:**
- `users` is select-own, and the member RPCs return members only, so a departed contributor's name had no source.
- Nothing carried a head count without a new request.

**097 (applied on dev after Dan's yes). Read-backs:**
- `get_contributor_names`: md5 `44334771207b66574a6414251888a9b1`, ACL `{postgres=X/postgres,authenticated=X/postgres}`.
- `get_my_households`: md5 `cdfd20e8fc150c969ca1729125123404`, ACL `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`.
- Both are SECURITY DEFINER and equal to the file.
- **Fixtures** (`migrations/097_proofs.sql`): 15/15 before and after the apply. They cover:
  - names after leaving, first name only
  - a non-member and the leaver refused
  - a guest gets first names only
  - `member_count` for homes, a standalone event (1 → 2 → 1) and a household event (host + guests)
  - the ACLs

**Without 097 the client degrades:** the contributor refresh alone. That is why the client commit is separate from the migration.

**Walk:**
- A2 joins an event A has open and adds Dish soap. A reads "2 aboard" and "Added by Harness…" in **3.5 s** (trigger 1), with no switch or reload.
- A2 leaves. A reads "1 aboard" in **14 s** (trigger 2), and the row still says "Added by Harness" (first name from `get_contributor_names`, never "someone who left").
- The same join-and-add on a home: A's row names A2, and Places lists A2. A home's header has no "N aboard" line, so the walk checks the row and Places instead.
- 095's rules hold: a guest gets first names only from both RPCs (fixtures).

## Close mode on 20a995b (local builds of the exact commit)
- Jest 1561/1561.
- Flag-off full set, both views: **25/25**.
- events-walk 48/48 ×2, household-events-walk 62/62 ×2.
- **Preview** (serves 20a995b, main.f68d63bc.js): events-walk 48/48 on phone and desktop; household-events-walk 62/62 on phone and desktop.

## Cherry-pick list for `main` (today's-app commits only)
1. `360d7f7`: sheets above the keyboard. Applies cleanly.
2. `9021d56`: the removal switch. Applies cleanly.
3. `4a42cdb`: the member-list catch-up, **with a small port**:
   - One import line conflicts in `useProvisions.js`. Keep main's `featureFlags` import and add the `memberCatchUp` import.
   - Drop its `src/lib/events.js` / `events.test.js` hunks. Events isn't on main, and those hunks only feed trigger 2.

Checked in a throwaway worktree (not pushed): main 5bbb4da + these three lints clean and passes Jest 1513/1513.

On prod, trigger 1 works with no migration. Trigger 2 and the names of people who left need a prod-shaped `member_count` / `get_contributor_names`; prod's `get_my_households` is the pre-093 shape, so 097 as written is dev-only. That's Dan's call. No other dependencies.

## Dan's phone checks
1. **Christmas Eve 2026** on Madbury_Dev's list: in Edit event, set **Always** (pills show), **Never** (they go), then **Automatically** (they show while its list has items).
2. **Golf Weekend Spring 2027**: with it open on your phone, a second phone joins and adds an item. Within a few seconds your header should read "2 aboard" and the row should say "Added by <their first name>", with no switch.

Stopped here, per the prompt. SESSION END and any promotion are Dan's to start.
