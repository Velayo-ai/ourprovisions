Reported: 2026-12-06 11:20 ET · dev 6e1f636 · main 5bbb4da · re: 092 prod + Events slice 1 on dev · prompt c6fa2ac

# 092 is on prod; Events slice 1 is on dev (093 applied, client pushed, flag on for Preview + Development)

## Part 1: 092 on prod (the full step-by-step is in relay c48589a)

1. **Read-only on prod**, system id 7606130613603586966: 0 cross-household custom rows in `list_items`, `meal_ingredients` and `household_staples`.
2. **Bodies:** `insert_list_item` bedbc0a3… and `get_list_items_for_household` a504014b…, as written against. Prod has no ledger table, and 092's ledger insert is dev-only (commented out).
3. **Dan's go, then apply:**
   - The CLI relinked to prod; the system id confirmed through the CLI.
   - A parse check first (rolled back): exit 0.
   - **Applied 2026-12-06 13:41 UTC**, exit 0.
4. **Read back by object:**
   - md5s **43cb8b68… / 2cea2b96…**, equal to dev's.
   - ACLs: authenticated=EXECUTE, plus the owner.
   - Contributors SELECT is now membership-based (it was `true`); INSERT is `is_member_of`; `list_items` INSERT and UPDATE carry the catalog-ownership WITH CHECK. 4 + 4 policies.
   - No fixture rows remain.
5. **CLI relinked to dev**, system id 7642734024280108049. The step-6 reads used `--remote=<prod ref>` per query, so the link never moved back to prod.
6. **As Dan on prod** (SQL as his user, begin…rollback):
   - Madbury's list is empty right now (0 live rows of 366), so RPC 0 = RLS 0.
   - Golf Weekend: **9 = 9**, including all 6 custom items; "Added by" returns for 4 items.
   - **Other households' contributor rows visible: 0.**

## Part 2: Events slice 1 on dev

### The events walk (`tools/harness/walks/events-walk.js`; 192b6b9 + 5379b3a, harness-only)

Flag-on only (it refuses any page without `op-events:on`). Creator = the worker's pool user. Guest = a **fresh** `+clerk_test` account per run, in an isolated browser context. Always from a reset, under the house lock.

Mapped in `walkmap.json`:
- build `events` (full: phone + desktop; smoke: phone)
- group EVENTS
- `src/lib/events.js` → this walk

`tier.js --build events` runs Jest with Preview's flags, Events off | on.

Its 28 checks:
- **Places:** "Your places" first, the house under it, then "Your events" with + New event. Your events in date order, each with its dates. "Ended (1) ›" folds the ended event away and unfolds it ("Ended <day>").
- **Create:** + New event opens the sheet. The household option is disabled and reads "Coming soon"; "Just the people I invite" is chosen. `create_event` returns the id. "Create and invite" lands in the event with Places open and Invite aboard ready.
- **Header:** the name, and the dates ("Jan 5–7").
- **Invite:**
  - The share text: "… invited you to plan <name> · <dates>."
  - The title: "<name> · <dates>".
  - The link's `until` = ends_on + 2.
  - The server's `expires_at` = (ends_on + 3) 00:00 UTC (E18).
- **Guest:**
  - The link is held and cleared from the address bar.
  - It signs up fresh and lands straight in the event.
  - It has **one** membership (the event, kind event) and no place of its own.
  - It reads **0** rows of the creator's home: list, catalog, meals, staples, contributors, the household row, and `get_list_items_for_household`. The creator's own counts for each are non-zero, so the zeros mean something.
- **Ended** (via `update_event_dates` into the past):
  - Before ending, the live event shows its controls (the positive check).
  - Then the header reads "Ended <day>", `data-op-event-ended` is "1", and none of the add / check / quantity / plan controls show, on the List or on Plan.
- **Header back home** carries no dates.
- **Spans:** `household.kind` = event inside the event, home at home.
- **Clean-up**, always, even after a failure: `remove_member` (the guest), `delete_household` (both events), and the fresh Clerk user deleted. Read back: the creator's places are its home alone, and the guest has 0 memberships.

**Departure: the testing token.** Dev Clerk's bot protection (a Turnstile CAPTCHA) never resolves headless (`captcha_invalid`, then a hang). Dan chose a Clerk testing token:
- Per run, the walk mints one from `CLERK_DEV_SECRET_KEY` (`.env.test.local`; `sk_test_` only, never printed).
- The guest's Frontend API calls carry `__clerk_testing_token`, and its client is marked `captchaBypass`, as `@clerk/testing` does. The sign-up is bounded at 60 s.

### 093 on dev (Dan's go)

- A parse check first (rolled back), then **applied 2026-12-06 14:06 UTC** through the CLI (dev, 7642734024280108049).
- Read back by object:
  - `get_my_households` **b522dd39…** (7 columns).
  - `can_host_event` f9f5f433…, `create_event` b4eb4dcd…, `update_event_dates` 1a364688…: each EXECUTE to authenticated plus the owner only.
  - `get_my_households`: authenticated + service_role, **as before**. 093 keeps service_role here on purpose (lines 36 and 268); nothing server-side calls it.
  - The trigger functions: owner only. `households_lock_event_columns` BEFORE (invoker); `household_invites_event_expiry` BEFORE (definer).
  - The three checks.
  - `households`: authenticated DELETE, SELECT, UPDATE (**no INSERT**); anon nothing. Policies `households_select` + `households_update`; **`households_insert` is gone.**
  - fixture_rows 0.
- **Ledger** 20261206140634 `093_events_slice1`. The file header records the apply (6e1f636, comment only).

### Flag off after 093 (proof that today's app still reads `get_my_households`)

- Local flag-off build of 192b6b9: **25/25**. Jest on 192b6b9: Ask off and on, both 92 suites / 1525 tests.
- Repeated on the exact head (below): 25/25.

### Vercel

`REACT_APP_FEATURE_EVENTS=on` is its **own** entry, **id `q0kr8r2cm0z1jWpe`**, targets Preview + Development (all branches; the same targets as Ask's g47gI8SKGQMJlQ6c). Production is unset.

### Close mode on the exact head 6e1f636 (6f30b8f + 50a0ce8 + 3663f0e + 192b6b9 + 5379b3a + 6e1f636)

- **Flag off, full set, both views, local build: 25/25** in 10.7 min.
  - Two SLOW notes on ask-offline L377 (3.2 s and 1.7 s against a 0.6 s baseline). SLOW is a note, not a FAIL.
  - Jest Ask off and on: 92 / 1525.
  - Houses read back clean.
- **Events build: events-walk · phone 28/28, events-walk · desktop 28/28.** Jest Events off and on: 92 / 1525. Houses clean.
- Every flag-off walk passed: one-list-walk 80/80, picker-frame 8/8 · 4/4, cold-shop 4/4, idle-tap 5/5, wagon ×2, ask-offline 31/31 ×2, shop-burst ×2, undo-loop ×2, offline-walk 60/60, see-walk, qty-burst 20 bursts, qty-race 0 losses / 80, version-walk 20/20, app-wide 27/27, empty-state 7/7, rotation 105/105, top-band 19/19, verify-walk 48/48, sheet-frame 21/21 · 42/42.

### Push (Dan approved)

- `git push origin dev`, fast-forward **8a33f4a..6e1f636**.
- The dev preview builds and serves 6e1f636 (`main.71814242.js`), with **`op-events:on` = 1**.
- **events-walk against the deployed preview: 28/28** (Harness C).
  - The first try failed before the walk started: the house-lock CLI query errored once (transient; `houselock status` answered right after). The retry passed.
- Dev afterwards: 0 live events, 0 live event memberships. 16 soft-deleted test events remain, plus 4 `users` rows from the fresh guests (their Clerk users are deleted and they have no membership).

## Phone walk for Dan (only what needs eyes or real iOS; the harness covers the rest)

1. **New event on iOS:**
   - The date pickers: setting Starts fills Ends, and Ends can't go before Starts.
   - The keyboard over the name field.
   - The sheet's layout at your text size.
2. **Invite aboard from the event:** the real share sheet (Messages preview card, title, text with the code line).
3. **A second phone, signed out:** open the link and sign up for real. The CAPTCHA and email code are the real thing there. You should land straight in the event, with no place of your own.
4. **The event header at your text size:** name, the dates line, "· n aboard", nothing clipped next to the avatar and the dots.
5. **The ended view:** make an event on dev and tell me; I'll move its dates into the past. Then check that "Ended …" reads well, that no add, check, quantity or plan control shows anywhere you'd look, and that the list is still readable.
6. **Switching Madbury ↔ the event:** the list, Plan and Staples follow; Places shows the event under Your events.

## Departures from the spec / prompt

- **Testing token for the fresh guest** (above), with Dan's choice. Real sign-up on a phone stays in the phone walk.
- Part 1 step 6 read Golf Weekend, because Madbury's list is empty.
- The Vercel entry targets every Preview branch, not only dev, matching the prompt ("Preview + Development only") and Ask's entry.

Stopped: no prod for Events, no `main`, no SESSION END.
