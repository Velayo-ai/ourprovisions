Reported: 2026-12-12 11:39 ET · dev 7d252d8 · main 3edb12f · re: step 5 move 1 — Instant Rollback to Events off, with an event in the data · prompt bffaf4a

## Step 5, move 1: rolled back to Events off

- **Instant Rollback** to dpl_AUscJqyVET9Lie1MduHvZGrX3CeP (3edb12f, step 3's deployment), on Dan's go.
- **Served:** main.5dd146c2.js. op-events is unset, op-ask / op-one-add / op-where-bar are on, Supabase is prod.
- **The event on prod:** "Velayo Event" (Dec 24–26), hosted by "Velayo Test", 0 direct members, 3 list rows.
  - Only Dan sees it (role via_host, as owner of Velayo Test). No family account is in Velayo Test, so no one else's place list changes.

**What a signed-in member sees** on this build. I reproduced prod's shape on dev, on the same Events-off build of 3edb12f: an event hosted by Harness B, no direct members, 3 rows, seen via_host. The event was deleted afterwards.
- **Errors:** none from the app or Supabase, at home or in the event.
  - The only console errors were the RUM agent's telemetry posts (403 from localhost); that's local-only.
- **Home and List at the home place:** unchanged, nothing about the event.
- **Place switcher:** the event is listed under YOUR PLACES as an ordinary place.
  - It shows the name only: no dates, no "event" label, no Events section.
  - Nothing looks broken; it just looks like a second place.
- **Opening it:** the switcher opens it like any place.
  - Header: its name.
  - Home: "3 things to get".
  - List: its 3 items in 2 aisles, readable and editable.
- **Odd but harmless, inside the event:**
  - The members section is empty. Dan sees it through the host, not as a member.
  - "Edit" (rename), "Invite aboard" and "Leave place" are offered.
  - Leave: leave_household finds no membership row and changes nothing, but the app says "You left the place" and moves to Harness B. The event comes back on the next refresh.
  - Invite aboard would add someone as a direct member of the event, which this build shows as a plain place. Not tried.
- **Prod Home** at Velayo Test or the family's places: no event card. The countdown card is Events-only.

Waiting for Dan's go to move forward to dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8 (Events on, main.17321f52.js).
