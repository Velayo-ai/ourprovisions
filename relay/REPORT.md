Reported: 2026-12-06 20:10 ET · dev 08c3881 · main 5bbb4da · re: Events slice 2 · prompt 46f03fb

# Events slice 2 (household events): built on dev, flag on; pushed to dev (08c3881), the preview walked

## Part A: migration 094 (applied on dev with your go)
- `migrations/094_events_slice2.sql` + `094_proofs.sql` (1708d6b). The diffs, the fixtures (35/35) and the departures were in the Part A report (relay); summary:
  - `is_member_of` host branch; the two inline policies (`list_items_select`, the catalog UPDATE policy) → `is_member_of`; `get_my_households` + live hosted events as `via_host` (still 7 columns); member profiles + `via_host`, `place_name` (E17: first name only, no email / clerk id, to guests); `get_household_user_ids`; `create_event` with a host (no member rows); `set_event_host` (new); invite no-op for host members (`bootstrap_new_user`, `join_household`); `idx_households_host_event`; `get_list_items_for_households(uuid[])` (new, ≤ 10 ids, each `is_member_of`).
  - The one-trip shape needed no function change (the host's session; Wrap up once per list from the client).
- Applied through the CLI; read back by object: md5 per function matches the file, both policy expressions, ACLs exactly (new functions: postgres + authenticated), the index, the ledger row. Proofs 35/35 again after the apply.
- **The slice 1 set, flag off, against dev with 094 applied: 25/25 PASS** (8 resets PASS) on d66bc89's flag-off build. `is_member_of` changed under every policy; today's app is unchanged.

## Part B: client (flag on; flag off = today's app)
1. **Create, "Who's it for?" (E20):** two options, both enabled. "The <place> household + anyone I invite" (a place picker inside it when you have more than one home, defaulting to the open place; "Everyone in <place> is aboard automatically") is chosen by default when you have a home, as in the mockup; "Just the people I invite" ("<place> isn't included"). `create_event` gets `p_host_household_id` for the first.
2. **Edit event, "Hosted by" (E19):** No one, or one of your homes (a guest sees the current host by name, and can choose No one). A change waits on a confirmation with the effect in words, e.g. "Everyone in Harness A will be aboard … ." / "Harness A's members will leave … unless they were invited as guests.", then `set_event_host` on its own (not with Save). Someone aboard only through the host who detaches lands back on the host (a deliberate loss, no "No longer a member").
3. **Places (E14):**
   - the host place, while its household event is selected: a gold outline on a lighter sand, the anchor and "HOSTING" (mockup screen 3), lighter than *selected*; tapping it opens the host.
   - members in two groups: "From <host> · aboard automatically" (no remove) and "Guests" (removable; "None yet." when empty).
   - Invite aboard on a household event: "Add a guest to <event> only".
   - event rows read "<dates> · at <host>".
4. **The combined view (E5):** on a home's List while it hosts a live household event (starts − 14 days to ended): pills **All · Home · <event>**, Home by default (today's list exactly).
   - One poll: the list tick calls `get_list_items_for_households([home, …events])` instead of the single-id read; the home's rows go through today's pipeline unchanged; the events' rows go to their own state and never enter the home's quantities / checked / catalog.
   - In All, event rows carry a small teal tag with the event's name; keyed apart from a same-named home row.
   - A check-off on an event row writes that row (household_id = the event) and logs `list_item_events` with the event's household and open cycle and the **host's** session (the trip is one session).
   - Wrap up from All (or the event pill) runs the host's Wrap up, then `archive_trip_items` + `close_cycle` on each shown event (its pending rows carried).
   - Event rows don't join the Wrap up's carry-forward picker (they are always carried), and a swipe on an event row says "Remove it from <event>'s list" (a view, never a merge).
5. **Staples (E16):** they follow the selected place by construction: Staples (landscape and ★) come from the loaded place's catalog, which the All / Home / event filter never changes; event rows never enter the home's catalog.
6. **The event header:** name, dates, "· at <host>", "n aboard" counting host members + guests (host members are merged into the members list as `via_host` rows).
- A household event's creator has no member row, so "creator" (Delete event) is `households.created_by` there.
- **Found by the walk and fixed (68bead5):** when an event is detached (or you leave its host) before the 30 s households poll knows, the combined read is refused (403), and the app took that as an auth refusal and held *every* poll, including the households poll that would have cleared it: a deadlock. Now a refused combined read reads the home alone that tick and leaves those events out until the households list changes; a real auth failure still fails the single read and holds as before.

## Part C: the walks
**`household-events-walk`** (a new walk, not an events-walk extension: it needs the pair A2, so it runs on worker 1, walkmap `needsPair`; events-walk runs on any worker). Flag on, from resets, under the lock. **45/45, both views.**
- Create hosted by the pool house (create_event carries the host; no member rows); **A2 sees it with no invite** (server `via_host`, and in its own Places).
- Places: Hosting on the house (gold outline), "From Harness A · aboard automatically" (A, A2, no remove), Guests none, "Add a guest to … only"; header "at Harness A · 2 aboard".
- **Guest** (fresh account via the invite): host members as first name + place only, the guest under Guests; the profiles answer has no email / clerk id for host members; **no host email in the DOM or in any of the ~42 Supabase responses the page received**; header "at Harness A · 3 aboard"; **0 house rows** (list, catalog, meals, staples, household, members; the plural RPC refuses).
- **Combined:** pills, Home by default; Home = the house's row, All = both (event rows tagged), event pill = the event's; one poll (only `get_list_items_for_households` over 4.5 s); check-offs in All land on their own `household_id`; both check events carry **one session, the house's**; all checked → All done → Wrap up: **the house's cycle and the event's cycle closed**, the event's bought rows archived.
- **Staples:** the house's custom staple at the house (in All), not the event's; the event's in the event, not the house's.
- **E19:** standalone event, A2 not aboard → Hosted by shows No one → choose the house → the confirmation's exact words → `set_event_host(event, house)` → A2 aboard via the host, and in A2's app on its next poll (no reload) → Hosted by reads the house → No one → the detach words → `set_event_host(event, null)` → A2 gone (server) and **gone from A2's app on the next poll**. A2, also invited as a guest, stays through attach + detach.
- **A host member removed from the house** loses the household event (server, and A2's app on its next poll; A2 rests on a place it keeps, see below).
- Clean-up, always: both events deleted, A2 out of them and back in the house (by invite), the guest's Clerk user deleted; read back.
- **events-walk** (slice 1): its Create checks follow E20 (two options, both enabled, the household one default; the walk picks "Just the people I invite"). **48/48, both views.**

**Close mode on 08c3881 (local builds):** Jest 1546/1546 (Ask off and on); the flag-off full set **25/25 PASS**; events-walk + household-events-walk, both views, events build: **4/4 PASS** (events-walk 48/48 ×2, household-events-walk 45/45 ×2).
**Pushed** d66bc89..08c3881 (6 commits: 094 + proofs 1708d6b, the client 7e3d760, the poll fix 68bead5, the walks). The preview served 08c3881 after ~75 s; there, **events-walk 48/48 and household-events-walk 45/45** (phone), from resets.

## Departures from the spec / the prompt
- **Removed from the place you have open (today's behaviour, not slice 2's):** the list read is refused (403) and the auth hold re-arms every 2 s tick, so the 30 s presence check rarely gets through and the "No longer a member" switch can take minutes. Homes behave the same today. The walk checks "loses the event on the next poll" with A2 resting on a place it keeps. The fix belongs in the shared auth / presence code (a 42501 on the list read is a removal, not a token problem); not done here. Want it as a follow-up?
- **E17, the event's own members:** a guest still sees the event's *own* members' emails, as in slice 1 (Part A report); only host members are reduced.
- **Event rows in All:** no "Added by" line and no per-row price from the home's history (they have their own household's contributors, not read in the combined poll); the tag says whose list it is.
- **Check-off of an event row is online-only** (no offline queue: if it can't reach the server the row flips back). Home rows keep the full offline queue.
- **Staples needed no code:** they already follow the loaded place (the walk proves it).
- **The Wrap up carry-forward picker lists home rows only;** event rows' pending items are always carried.
- **The create default:** the household option is pre-chosen when you have a home (the mockup's state), not "Just the people I invite" as in slice 1.

## Dan's phone walk (eyes / real iOS)
1. On Madbury_Dev: Places → + New event → "The Madbury_Dev household + anyone I invite" is chosen (picker if you have more than one home) → Create and invite → you land in the event; the header reads "… · at Madbury_Dev · n aboard".
2. Places with the event selected: Madbury_Dev marked **Hosting** (gold outline, anchor, lighter than the selected event); members "From Madbury_Dev · aboard automatically" (no remove), "Guests".
3. A second family member's phone: the event is in their Places with no invite.
4. Invite a guest ("Add a guest to … only") → on the guest's phone: the family shows as first names + "From Madbury_Dev", no emails.
5. On Madbury_Dev's List: All · Home · <event>; put a few items on the event's list; in **All**, shop both in one trip (event rows tagged), All done → Wrap up; check both lists come back empty except what you carried.
6. Edit Thanksgiving 2027 → Hosted by → Madbury_Dev → read the confirmation → Confirm; the family is aboard.

Look for: the Hosting state against the selected event; the pills and the tag at your text size; the Hosted by confirmation on a small screen.

No prod, no `main`, no SESSION END. Stopping here.
