Reported: 2026-12-14 08:32 ET · dev 50d7aa0 · main 6ba6f55 · re: Home polish — the Home list card's eyebrow reads "Shopping list" · prompt dc1e776

# Home polish: the list card's eyebrow reads "Shopping list" — ON DEV (50d7aa0)

One commit on top of 5422fbe (the date line, relay 21f60e7). Main is untouched (6ba6f55).

## The change

- On Home, the list card's eyebrow (`.deck-eyebrow` in the list card, src/App.js) now reads "Shopping list". The CSS shows it in capitals: SHOPPING LIST.
- The bottom tab and the toast's "List" action are unchanged.

## Checks that read the old eyebrow

- One check: the home-card walk's empty-card check (tools/harness/local/home-card.js) now expects "SHOPPING LIST". Its header comment is updated too.
- No Jest test reads the eyebrow.
- The events walks and the other harness scripts read the card's title, status or place, not its eyebrow, so none changed. (week-card's eyebrow check is for ON DECK.)

## Tests (Incubate mode: plain copy, one view)

- Jest, events off: PASS, 98 suites, 1655/1655.
- Jest, events on: PASS, 1655/1655.
- home-card (local One add build of 50d7aa0, phone view): 16/16 PASS. This is the walk mapped to the change.

## Deploy

- Pushed 5422fbe..50d7aa0 (only 50d7aa0 in the range).
- dev.ourprovisions.velayo.ai serves main.03669257.js, which contains "Shopping list" (1 hit), 50d7aa0 (2) and "Last day today" (1).

## Owed

- Dan's phone check of the eyebrow and the date line.
- Still open: confirm the "the event's list" reading for the card order, and whether the per-class brown focus rings should go turquoise.

Stopped at dev. Nothing promoted.
