Reported: 2026-12-14 11:14 ET · dev 2eef866 · main 6ba6f55 · re: Home polish design review answers (card order, the countdown card's three states, focus rings) · prompt dc1e776

# Home polish, design review answers: ON DEV (fbb5a1d + 2eef866)

Two commits on top of 50d7aa0. Main is untouched (6ba6f55).

- fbb5a1d: the countdown card's three states, and the order by "never started".
- 2eef866: one focus ring, app-wide.

Screenshots at 390 px (A, B before, B during, C): https://claude.ai/artifact/BXo9QWYgDtCd1ruVQYuFNg (a private page; Dan can share it).

## (1) Card order

The event card goes above the Shopping list card from 2 days out, or when the event's list was never started. A shopped list doesn't move up. The order is still frozen while Home is on screen.

- The rule is `homeEventCardFirst(ev, state)` in src/lib/events.js, still marked an experiment.
- An unknown state (still reading) is not "never started". After 4 s with no answer, the card is placed below.

## (2) The card's three states

The state and copy are in src/lib/events.js (`eventCardState`, `eventCardCopy`, `shoppedWhen`).

| State | When | Status line | Button |
|---|---|---|---|
| A, live | live rows (count > 0) | "{n} thing(s) to get" | Open list |
| B, never started, before the event | no live rows, no closed trip | "Ready to start the list?" | Start the list |
| B, never started, while it runs (Today, Day N of M) | no live rows, no closed trip | "Anything you still need?" | Add to the list |
| C, shopped | no live rows, a provision_cycles row with closed_at | "All set · shopped {when}" | Add to the list |

- **{when}:** "today", "yesterday", a weekday within 6 days ("Thursday"), else "Mon D" ("Dec 12").
- **The read:** the app reads the latest `closed_at` for each card event (`deleted_at` is null) when Home opens, and again when a card's list empties while Home is on screen.
  - It is cleared on leaving Home, so the next visit never decides its order on a stale read.
  - A list with live rows is A without waiting for this read.
  - Until the read lands, the card shows no status line and the button reads "Open list".
- **"Add to the list":** opens the event's list, as "Open list" does. It doesn't open the add sheet; say if it should.
- **RLS:** a member of the host can read the event's trips, with no change needed.
  - provision_cycles SELECT is `is_member_of(household_id)`.
  - Since 094, `is_member_of` admits a live member of a live event's host (checked on dev; grants unchanged: authenticated DELETE, INSERT, SELECT, UPDATE).

## (3) Focus rings

- The per-class brown and gold rings (#A0724A, #c8973a; 18 rules, about 35 classes) now read `var(--op-ring)`.
- `:root { --op-ring: #0A776D }` is turquoise.
- On light grounds turquoise is 4.43 to 5.33:1 (sand 4.43, highlight 4.67, page 4.96, sheet 5.33).

Dark grounds:

| Ground | Turquoise | Ring used |
|---|---|---|
| Header #2C1A0E (also the error toast, pick toast, landscape error, budget banner) | 3.07:1 | turquoise (at or above 3:1) |
| Bottom nav (Helm), rgba(44,26,14,.94) on the page ≈ #38271B | 2.63:1 | light sand #E8D5B7, 9.93:1 |
| Dark toast, rgba(44,26,14,.92) ≈ #3C2B20 | 2.48:1 | light sand #E8D5B7, 9.39:1 |
| Light-toned toasts (headsup #F1E7D8, confirm #FFFDF8) | 4.43 / 5.33:1 | turquoise |
| Photo viewer #120D09 | 3.56:1 | unchanged: it already had its own sand rings (13.46:1) |

- **Not changed:** the gold `border-color` on a focused text field (.modal-input, .modal-input-prefix). It's a field border, not a ring.
- **Also not changed:** the Ask wagon's ring was already #0A776D.
- **Borderline:** the header's 3.07:1 meets 3:1 but only just. Say if the header should take sand too.

## Tests (Incubate mode; Events build, local main.dcf70b66.js of 2eef866; both views as asked)

- Jest, events off: PASS, 98 suites, 1687/1687.
- Jest, events on: PASS, 1687/1687.
- The truth tables (src/lib/events.test.js):
  - states: A (3 rows, 1 row, before the trip read), B before (5 days, tomorrow), B during (Today, Day 3 of 3, a one-day event on its day), C today, C yesterday, C a weekday (2 and 6 days ago), C older (7 days, last year), C while it runs, and both unknowns;
  - order: live, new, shopped and unknown at 5 days out; live, shopped and unknown at 2 days out; Tomorrow; Day 2 of 3.
- src/EventCountdownCard.test.js:
  - The card's three states.
  - Home's order for: shopped 5 days out → list first; shopped 1 day out → event first; an empty list whose trip read is still out waits, then is placed once.
  - The ring source: no brown or gold ring left; sand on the Helm and the dark toast.
- household-events-walk: 117/117 on phone, 117/117 on desktop.
  - E26 updated (it asserted the old empty-list rule).
  - B: the walk soft-deletes the event's closed trips (Wrap up from All closed one earlier in the walk), then checks B during (Today → "Anything you still need?" / Add to the list, event first) and B before.
  - C: it inserts a trip closed yesterday, then checks "All set · shopped yesterday" / Add to the list, list first.
- Other walks (mapped by the ring CSS and lib/events):
  - events-walk 52/52, phone and desktop;
  - checkoff-jump 15/15, phone and desktop;
  - list-scroll 18/18, phone;
  - header-top: desktop 19/19; phone 17/18, then 18/18 on the one labelled rerun. The failed check was the walk's own precondition (the page was already scrolled to its bottom before the step), not a ring or card check.
- Not run: the walks mapped to the One add build (home-card and others); the prompt asked for the Home walks on the Events build. The nightly covers them.
- walkmap.json: the E26 line rule adds eventCardCopy, eventCardState, cardShopped and shoppedAt.

## Deploy

- Pushed 50d7aa0..2eef866 (only fbb5a1d and 2eef866 in the range).
- dev.ourprovisions.velayo.ai serves main.e043defa.js. It contains "All set \\xb7 shopped" (the bundle escapes the dot), "Anything you still need?" (1), "Add to the list" (2), --op-ring (23) and 2eef866 (2).

## Owed

- Dan's phone check: the four states, the order, and the rings (a keyboard on desktop, or Full Keyboard Access on iOS).
- Open questions:
  - Should "Add to the list" open the add sheet?
  - Should the header take the sand ring at 3.07:1?

Stopped at dev. Nothing promoted.
