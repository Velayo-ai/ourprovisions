Reported: 2026-12-06 22:47 ET · dev b9a172d · main 5bbb4da · re: four fixes from Dan's walk · prompt 9ce3884

# Four fixes from Dan's walk: report

All four parts are done, pushed to dev (08c3881..b9a172d), and green on the preview. 095 is applied on dev. Prod and `main` are untouched.

## Part 1: bottom sheets sit above the keyboard (all users, no flag) · 360d7f7
- **What changed:** a new `useKeyboardLift` hook, mounted once in the app. When a text field inside a fixed sheet has focus and the keyboard is up (visualViewport at least 80 px shorter than the window), the hook moves that sheet:
  - A full-screen scrim (`.modal-overlay`, or an inline `fixed; inset: 0` scrim) is fitted to the visible area: `top = vv.offsetTop`, `height = vv.height`. Updates come from vv `resize`/`scroll`, batched once per frame.
  - A sheet anchored to the bottom is raised by the keyboard's height.
  - The field scrolls into view, and the root gets `--op-vv-h`. SheetPanel's height cap is now `min(--op-frame-h, --op-vv-h) − 24px`, so a tall sheet shrinks instead of hiding under the keyboard.
  - On blur, the sheet's own inline geometry goes back exactly as it was.
  - The hook leaves alone: the Ask picker, which already follows visualViewport, and the app frame.
  - Desktop is unchanged (the keyboard never shrinks the visual viewport there). It reuses the visualViewport pattern of the Ask picker; I didn't reuse `--op-frame-h`.
- **Sheets covered:** every fixed sheet with a text field. The hook works by detecting the sheet, so there is no per-sheet code:
  - Profile ("Account and preferences", the name field)
  - Places: "+ Create new place"
  - Edit place / Edit event
  - New event
  - New meal / Edit meal
  - New item, Edit item
  - View and organize (category name)
  - Set budget goal
  - The no-shop sheet
  - Manage household
  - Invite aboard has no text field (it's a share button), so there is nothing to lift.
- **Checks:**
  - Jest: 4 new hook tests; SheetPanel 10/10.
  - sheet-frame phone has a new keyboard pass (an emulated 380 px keyboard). For each sheet it focuses the first field, then asserts the field sits wholly inside the visible viewport and on top, and that the lift drops afterwards. It covers New meal, Edit meal, Edit place, Profile and Places create. Result: 31/31.
  - Without the lift, the Profile name field and the Edit place name field sat under the keyboard. The walk logs this as `wouldHide`.
  - sheet-frame desktop: 42/42, unchanged.
- **What standalone (home-screen) needs that the harness can't emulate:**
  - iOS's pan of the layout viewport (`offsetTop > 0`).
  - The standalone app's own layout viewport.
  - The height of the form / autofill bar.

  The hook reads `offsetTop` and listens to vv `scroll` for exactly these cases. There is no standalone-only code path. Your phone is the check.
- **Cherry-pick to main:** `360d7f7`, then `9021d56` (Part 4). Both apply cleanly onto main 5bbb4da (tried in a throwaway worktree, not pushed). Neither needs a migration, and neither touches Events code.

## Part 2: event check-offs work offline (flag on) · 43dfcd6
- **What changed:** an event row's check or uncheck that can't reach the server now waits in an event queue instead of rolling back.
  - The queue is kept under the host, beside the home queue (`op_event_checks:<clerk>:<host>`).
  - Each entry carries its tap time, its own household_id, and the host's session at the tap.
  - **Replay:** in tap order, on the row's own household_id. The write has the same conditions as a home check (088: never onto a row already at that status, only if its check hasn't changed since the tap). Event checks replay after the home checks of the same stretch and before a queued Wrap up. The list_item_events row goes on the session captured at the tap; if no trip was open then, it goes on the trip the flush opens (R3).
  - **Calm rules unchanged:** the row keeps its intent, the small dot shows, and the change count includes event rows.
- **Wrap up from All while offline (or with checks waiting)** behaves as a home's offline Wrap up does:
  - The host's Wrap up is queued, and the events' close rides along with it.
  - The events' bought rows leave the screen at once.
  - On replay, the host's trip closes first. Then each event's list archives its bought rows and carries what is pending on the server at that moment.
  - If one event's close fails, it is logged and not retried. That matches an online Wrap up from All.
- **Checks:**
  - Jest: 4 new queue tests.
  - household-events-walk now does its All check-offs offline, one house row and one event row:
    - While offline: both rows held checked, one entry in each queue, both still pending on the server, a dot on each.
    - Back online: both bought on their own household_id, both list_item_events rows on the house's one session, no flip back, dots cleared.

## Part 3: inside an event, everyone is first name only · migration 095 · 40314f7
- **What changed:** `get_household_member_profiles` returns a member whole (email, clerk id, full name) only when the caller and that member are both live members of the same `kind = 'home'` household. Everyone else comes back as first name only, with no email and no clerk id (plus place, for host members). The caller's own row is always whole, because the client finds "me" by clerk id.
  - Homes are unchanged.
  - Same signature, so `create or replace`; the ACL is untouched.
  - No other function or policy hands out another person's email: `users` is select-own only, and `bootstrap_new_user` only writes the caller's own.
- **Fixtures** (`migrations/095_proofs.sql`, real dev JWT sessions, one transaction ending in a RAISE so it rolls back): **15/15**. Against today's function (the control): 6/15.
  - Cassy's case: three guests (B, C, D) in a standalone event, sharing no home. No email anywhere but the caller's own, for each of the three.
  - A household event: host members A and A2 see each other whole; guest C sees "Harness" + place.
  - Two guests who share a home (A, A2 in B's standalone event): they see each other whole, and B sees them first name only.
  - Homes whole; a non-member refused with 42501.
- **Applied on dev** through the CLI after your yes (system id 7642734024280108049). Read-backs:
  - `md5(replace(prosrc, E'\r',''))` = `069fd19abb212b0213446d49d5dacff3`, matching the file.
  - `proacl` = `{postgres=X/postgres,authenticated=X/postgres}`, exactly.
  - SECURITY DEFINER, `search_path=public, extensions`.
  - The fixtures run against the applied function: 15/15.
- **Walk:** household-events-walk has the fresh guest join a standalone event with A and A2 aboard. The answer has no email and no clerk id for either of them, and no member email appears in the DOM or in any of the 55 responses. Control: A and A2 still see each other whole.
- **Wording:** I read "no email anywhere" as no other member's email. The caller's own row keeps its own email.

## Part 4: removal from the open place switches promptly (all users, no flag) · 9021d56 (+ walk b9a172d)
- **What changed:** every polled read now treats a 42501 refusal as a removal signal, not as an auth failure. The read asks ActiveHouseholdContext to run the presence check at once (at most every 5 s), which does today's "No longer a member of…" switch. A real auth failure (401/403 without 42501) still holds and refreshes as before.
  - **Before:** the list tick refused every 2 s and re-armed the hold, and the hold skipped checkPresence, the one path that resolves a removal.
- **Checks:**
  - Jest: 2 new authHealth tests.
  - household-events-walk: A2 has the house open when A removes it.
    - With the fix: A2 switches **1.4 s** later with "No longer a member of Harness A", loses the household event, and its list reads answer 200 again.
    - Control on the build before the fix: no switch in 45 s, with five 403s.
- **No token-expiry walk exists**, so there was nothing to re-run there.

## Close mode on b9a172d (local builds of the exact commit)
- Jest 1556/1556.
- Flag-off full set, both views: **25/25 PASS**. This includes offline-walk 60/60, ask-offline 31/31 ×2, sheet-frame 31/31 + 42/42, verify-walk 48/48 and one-list-walk 80/80.
- Events build: events-walk 48/48 ×2, household-events-walk 50/50 ×2.
- **Preview** (dev.ourprovisions.velayo.ai serves b9a172d, main.bc8ac550.js): events-walk 48/48 on phone and desktop; household-events-walk 50/50 on phone and desktop.

## Your phone checks
1. **Profile name editing**: open Profile → tap your name.
   - In the home-screen app.
   - In Safari.
   - In Chrome, including the autofill bar.

   The field should sit above the keyboard, and the sheet should drop back when you dismiss it.
2. **One event sheet's name field** (Edit event, or New event): it should sit above the keyboard.
3. **An offline check-off in All**:
   - Airplane mode on, then check one home row and one event row: both stay checked and show a small dot.
   - Back online: the dots clear and nothing flips back.
4. **A guest's members list** in a standalone event with other guests: first names only, no emails.

I've stopped here. Cherry-picking Parts 1 and 4 to main, and SESSION END, are yours to start.
