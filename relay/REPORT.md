Reported: 2026-12-12 13:05 ET · dev 7d252d8 · main 3edb12f · re: Promote Events to prod — step 6, the report · prompt bffaf4a

## Events is live on prod

**main 3edb12f**: dev 8cfdb32's tree on 79a8701, a one-commit fast-forward with no force. b5f289e rides with it. Production now serves deployment **dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8** with Events on. Dan's iPhone walk on prod closes it.

### Step 1: the full set on 3edb12f, green in one run (relay d3fe427)
| build | result |
|---|---|
| Events | Jest 1618/1618 (Events off and on); walks 9/9 |
| One add | walks 42/42 |
| Flag-off | walks 30/30 |

Both views, no retries.

### Step 2: 093 → 097 on prod parpauldmbetptkmdwbd
Each migration was applied on Dan's go: what it replaces was compared first, then read back by object.
- Every replaced object on prod matched dev's state before that migration, except as noted for 093.
- No migration grants EXECUTE to PUBLIC or anon.
- Backup floor for all five: the Supabase daily backup, 2026-12-12 11:51 UTC.

| migration | applied (UTC) | read-back (md5 without CR) | inert / effect for today's app | relay |
|---|---|---|---|---|
| 093 | 15:13:28 | households + kind, host_household_id, starts_on, ends_on, brought_back_from, with 3 checks; households INSERT revoked from authenticated; 2 triggers; can_host_event f9f5f433, create_event b4eb4dcd, update_event_dates 1a364688, get_my_households b522dd39 | 54 rows all home; a real member's get_my_households unchanged (5 homes) | 89c4816 |
| 094 | 15:26:04 | is_member_of 5e91bbd9 (host branch), get_my_households 21ec8c3a, get_household_member_profiles 4769cded, set_event_host e45783d7, get_list_items_for_households 0939491c, + 4 others; 2 policies now call is_member_of; event index | list visibility across all users: 0 gained; 5 rows lost, all to 3 closed accounts | da97046 |
| 095 | 15:29:31 | get_household_member_profiles 069fd19a | 37 callers, 89 rows: no housemate lost their email | 12503e8 |
| 096 | 15:33:13 | combined_view column (all 'auto'), get_my_households 8b07d234, households_lock_event_columns 8ab09ffa, set_event_combined_view bb5e40bb | today's household write passes 18/18; a combined_view write is refused 18/18 | b1bf965 |
| 097 | 15:43:25 | get_contributor_names 44334771, get_my_households cdfd20e8 (+ member_count) | not inert by design (Dan ruled apply): it switches on the 12-09 member catch-up. member_count is right for 37/37 rows | 979f50a |

**093 note:** prod's get_my_households before 093 was the same query formatted differently (f562729f). The prod copy of 093 accepts that hash in its preflight, and has no fixture block.

### Step 3: the code to prod, Events off (relay 8f463e2)
- **Deployment:** **dpl_AUscJqyVET9Lie1MduHvZGrX3CeP**, bundle **main.5dd146c2.js**, served from 15:53 UTC.
- **Flags:** Events unset; Ask, One add and Where bar on.
- **Smoke test:** 0 errors, no data-op-events.
- **Step 3's own rollback:** dpl_49ZYMyR848sia8xAPZx4oDNwj9Wz (79a8701, main.bc1548b8.js).

### Step 4: Production Events on (relay 3b9d511)
- **Flag:** a new Production-only entry, REACT_APP_FEATURE_EVENTS = on (ZfirT3V8vvqt9hMY), whose comment names the rollback. The Dev/Preview entry and the other flags are unchanged.
- **Deployment:** redeployed 3edb12f as **dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8**, bundle **main.17321f52.js**, with op-events:on, op-ask:on, op-one-add:on, op-where-bar:on, and prod Supabase.
- **Event walk on prod:** Dan's, on his iPhone, in the test household "Velayo Test" with its event "Velayo Event" (Dec 24–26, no invites). All good.

### Step 5: the rollback, proved (relay 7793af7)
1. **Back:** Instant Rollback to dpl_AUscJqy… on Dan's go.
   - Prod served main.5dd146c2.js with Events unset and the other three flags on.
   - With the event in the data, on the same build: no app or Supabase errors. The event shows to its host's members (only Dan on prod) as an ordinary place: the name only, no dates, its list readable.
   - Odd but harmless: the members section is empty; "Leave place" changes nothing but says "You left the place".
   - Dan ruled the behaviour acceptable.
2. **Forward:** promoted dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8 again on Dan's go.
   - Prod serves main.17321f52.js, byte-identical to step 4's, with op-events:on.
   - Velayo Event is intact: kind event, Dec 24–26, host Velayo Test, live.
   - Its 3 original rows (Apples, Avocados, Bananas, from 16:28 UTC) are unchanged. 5 more (Broccoli, Lettuce, Onions, Potatoes, Lemons ×6) were added from Dan's account at 18:01–18:02 UTC, during the rollback window: Dan's walk of the Events-off build.

Prod's rollback from here is the same Instant Rollback to dpl_AUscJqyVET9Lie1MduHvZGrX3CeP. Never redeploy an old commit.

### Open items
1. **Commit the 093 prod copy** (with the f562729f preflight line, without the fixture block) so the repo matches what ran on prod.
2. **097's header line** ("prod's get_my_households is the pre-093 shape") is out of date now that 093–096 are on prod. Correct it.
3. **pg_dump in DEV_SETUP:** this Mac has no pg_dump or Docker, so step 2's backup path couldn't include a fresh dump.
4. **A prod test household for the harness:** the harness can't sign in on prod. Steps 3 and 4's walks on prod were Dan's. Dan decides how.
5. **Ask cart swipe-right fix** (known issue, not a blocker; relay cb4d7d8).
   - Explorer and Shopper: a finger can't swipe the wagon right; hold Done → finish → hold works.
   - On prod since 11-29 (42f89b4).
   - Cause: once the drag passes 8px, the wagon takes the finger's pointer from the icon inside it. The icon's lostpointercapture bubbles up to the wagon's onLostPointerCapture, which ends the drag as a release.
   - Fix: ignore e.target !== e.currentTarget there.
   - Path: on dev, the wagon walk does a real touch swipe (CDP touch), then Dan's phone check, then its own small promotion.
6. **The swipe-remove Undo toast** (Dan's item).
7. **Hide event places in the Events-off build:** with the flag off, an event reads as an ordinary place in the switcher. Acceptable for a rollback window, but the flag-off build should hide kind = event places.

**Pending with Dan:** deleting the test event and place on prod. The deletion should read back as Velayo Event and Velayo Test with deleted_at set, and no live event on prod.
