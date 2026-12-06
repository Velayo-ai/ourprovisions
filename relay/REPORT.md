Reported: 2026-12-06 16:34 ET · dev a6b9af0 · main 5bbb4da · re: joining an event: one calm state, You're aboard (Dan, direct)

# Joining an event: one calm "Joining <event>…", then "You're aboard <event>." (dev a6b9af0)

## What showed before (preview 4124a48, sampled every 250 ms from opening the invite)
Existing user, the pair A2 (already in Harness A):
- 0.3 s: signed-out door (Clerk loading)
- 0.5–0.8 s: Home's greeting
- 1.0–1.8 s: header **HARNESS A** (their old place) with the greeting
- 2.0 s: HARNESS A plus "🎉 You joined … Your list is now shared."
- 2.3 s onward: the event, with the same banner

Existing user, an account made for the run (desktop):
- the same, plus Home's **Our list / On deck** cards under "EVIE'S PLACE" at 1.8 s
- at 2.0 s, a mixed header "EVIE'S PLACE Jan 5–8 · 1 aboard": the old name with the event's dates

This is Dan's "card with an explanation, then the event".

Fresh account:
- the sign-in door, then Home's greeting (1.3–1.8 s), then the event
- **no join banner at all**

## Fix (8ef41f0, flag on; homes and flag off unchanged)
- An event invite held at load (its hold carries `until`, which only event invites have) starts a join state.
- While it lasts, the whole screen is one calm line, `JoiningEvent`:
  - "Joining the event…" until bootstrap answers with the name, then "Joining <event name>…".
  - The app shell stays mounted but hidden (`display: none`), so the join, switch and load effects keep running.
- Clerk still loading counts as joining; signed out does not, so a fresh invitee still sees the sign-in door.
- It ends when both the lens and the loaded household are the event. The banner is then set explicitly, which is why the fresh path now gets one.
- It also ends at once if bootstrap answers without a join (today's failure notice shows), and after a 20 s bound.
- Banner in an event: "You're aboard <name>." with no emoji. A home keeps "🎉 You joined …".
- **Name gap:** the event name isn't known until bootstrap answers (about 0.3–0.8 s; the link doesn't carry it), so the line reads "Joining the event…" for that stretch.

## After (deployed preview a6b9af0)
Existing user (the pair A2):
- 0.3–0.8 s: "Joining the event…"
- 1.0–4.0 s: "Joining <event>…"
- 4.3 s: the event, with "You're aboard <event>."

Existing user (made account): the same; the event at 3.8 s.

Fresh account:
- sign-in door 0–1.0 s
- "Joining the event…" 1.3–1.5 s
- "Joining <event>…" to 3.0–3.3 s
- then the event, with "You're aboard".

No other place's header, Home card, greeting, welcome sheet or landscape tip at any signed-in sample before landing.

## events-walk: 46 checks (a6b9af0)
- New steps:
  - The fresh path is sampled from the sign-up.
  - An existing user with a home redeems a fresh invite (invites are single-use). That's the worker's pair (A2) where there is one, otherwise an account made for the run that first names "Evie's Place".
  - A screenshot every sample (out/ev-join-<path>-NNN.jpg) and a timeline in the log.
- Checks on both paths:
  - No other place's content and no first-run surface at any signed-in sample.
  - The banner is exactly "You're aboard <event>.".
  - The existing user ends in the event; their places before are kept, and the event is the one place added.
  - Clean-up: the existing user is removed from the event; the made account's place and Clerk user are deleted.
- walkmap: events-walk logs now tee to out/tier.

## Tests
- Jest: 1539/1539 in all four modes. New: `heldInviteIsEvent` (event, home, none, stale, flag off), the words, the render, and source pins.
- Close mode at a6b9af0, local builds: flag-off full set 25/25; events-walk phone 46/46, desktop 46/46.
- Push (Dan approved): fast-forward 4124a48..a6b9af0. The preview serves a6b9af0 (main.dc4d025c.js).
- events-walk on the preview: phone 46/46, desktop 46/46, 8/8 resets PASS. House lock free.

## Noted, not changed
- Dev has a live event "Christmas Eve 2026" (20:49 UTC, 2 members), not the walk's; left alone.
- The mixed header (an old place's name with the event's dates) is hidden now during a join. It could still flash on an ordinary switch from a home to an event, because the header name and the dates come from two sources. Not in scope.

No prod, no main, no SESSION END.
