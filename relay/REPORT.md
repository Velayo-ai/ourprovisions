Reported: 2026-12-13 00:23 ET · dev 9bae067 · main 67585c7 · re: Places sheet: a place tap (and + Create new place) switches and keeps the sheet open, like an event's (pasted prompt)

## Places sheet stays open on a place tap or a create: on dev, waiting for Dan's phone check

**Change** (9bae067, src/App.js, 2 lines). I grepped for the current lines first.
- PlaceRow's onSwitch is now `switchHousehold(hh.id)` only; the `setShowHouseholdModal(false)` is dropped.
- "+ Create new place" Create: after `refreshHouseholds()` and `switchHousehold(newId)`, the sheet stays open. Only the close is dropped; the create field is still reset, and the toast is unchanged.
- The X, the backdrop and Escape still close the sheet. Leave and Delete still close it, as before.
- This applies to every build: the sheet is the same with Events off.

**Tests** (incubate, Events build, phone view, local build of 9bae067):

| | result |
|---|---|
| Jest, Events off / on | 1619/1619 · 1619/1619 |
| list-scroll (mapped) | 18/18 PASS |
| header-top (mapped) | 18/18 PASS |
| checkoff-jump (mapped) | 15/15 PASS |
| events-walk (added: switches places in the sheet) | 52/52 PASS |
| household-events-walk (added: switches places in the sheet) | 110/110 PASS |

- **No walk needed changing.** The walks that tap a place go straight on and none of them checks that the sheet closed, so all of them still passed.
- **Harness item:** at both closing resets, Harness D (w4) showed as signed out on localhost. It ran no walk today, so these results don't depend on it. It needs `node signin.js` for Harness D before tonight's nightly run.

**Push** (Dan's yes): dev 81c38e7 → **9bae067**, a fast-forward; main 67585c7 untouched. The preview dev.ourprovisions.velayo.ai serves **main.018ac945.js**, which embeds 9bae067 (op-events, op-ask and op-one-add on).

**Stopped for Dan's phone check** on the dev preview, after a reload:
- Places → tap a household: the header switches, the sheet stays open, and its Members and Invite show below.
- Invite from there, without reopening the sheet.
- Optional: + Create new place lands on the new place with the sheet open, and the X closes it.
