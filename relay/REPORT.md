Reported: 2026-12-06 17:13 ET · dev d66bc89 · main 5bbb4da · re: the header from one source (Dan, direct; the a6b9af0 note) · prompt 46f03fb taken, slice 2 not yet started

# The header's name, dates and "aboard" now come from one place (dev d66bc89)

## Cause
The header took its name from the loaded household (`household`) and its "aboard" count from the members loaded for that household. But it decided "this is an event", and read the dates, through `openEvent`, which follows the lens (`activeHouseholdId`). The lens moves first, so a switch showed a mix:
- the home's name and members with the event's dates ("HARNESS A Jan 5–8 · 2 aboard")
- the event's name with no dates

## Fix (82bb66c, flag on; flag off unchanged)
- New `headerEvent = activeEvent(myHouseholds, household.id)`, with `headerEnded` from it. All three parts now key on the loaded household's id.
- The rest of the app keeps `openEvent` (the ended guard, Edit event and so on) as it was.
- With the flag off, `activeEvent` is null, so the header is the same.

## Walk check (36c7083, d66bc89)
- events-walk switches home ↔ event twice, reading the header every ~80 ms (124 samples). Every sample must be wholly the home (its name, no dates) or wholly the event (its name, its dates, and "n aboard" matching the event's member count).
- It reloads first, so the event's member count is current.
- **Before** (preview a6b9af0): MIXED at every switch:
  - "EV … WEEKEND" with no dates
  - "HARNESS B Jan 5–8 · 1 aboard" / "HARNESS A Jan 5–8 · 2 aboard"
- **After:** event → home → event → home → event, with no mixed sample.

## Tests
- Jest: 1540/1540.
- Close mode at d66bc89, local builds: events-walk 47/47 on both views; flag-off full set 25/25, all resets PASS.
- Push (Dan approved): fast-forward a6b9af0..d66bc89. The preview serves d66bc89 (main.0bf7ffe0.js).
- events-walk on the preview: 47/47 on both views, 8/8 resets.

## Next
Prompt 46f03fb (Events slice 2) starts now from origin/dev d66bc89, with Part A: 094 written, fixtures rolled back on dev. I'll ask Dan before applying it.

No prod, no main, no SESSION END. House lock free.
