Reported: 2026-12-06 13:46 ET · dev 4124a48 · main 5bbb4da · re: Events slice 1 fixes from Dan's iPhone walk · prompt 7e4e0a1

# Slice 1 fixes: Starts / Ends side by side on dev (4124a48)

Dan's scope: items 3 and 4 were already on dev (c546730 Edit event, a60d397 the "aboard" List card; relay 0ff6785), so this round did item 1, checked item 2 on Create, and added the walk checks (item 5).

## 1. Date fields side by side (212c01d, on Create event and Edit event)
- A shared `EVENT_DATES_CSS`, rendered as a `<style>` inside each sheet only (a flag-off DOM never carries it):
  - `.op-date-pair`: a grid of `minmax(0, 1fr) minmax(0, 1fr)`, column-gap 12px. The cells are labels with `min-width: 0`.
  - Each date input: `display: block; width: 100%; max-width: 100%; min-width: 0; appearance: none` (plus `-webkit-`), `text-align: left`, and a min-height, so an empty iOS date input keeps its height.
  - `::-webkit-date-and-time-value { text-align: left; margin: 0 }`, which iOS needs to left-align the value.
- Edit event's pair is the same class. The two sheets keep their own field looks.

**Before / after, Create sheet, measured in Chrome (local builds 3c7d5e6 and 4124a48).** All values in px. Content box = the sheet's inside edges. S = Starts, E = Ends.

| viewport · text size | content box | before (flex) | after (grid) |
|---|---|---|---|
| 390 · default / XXL | 44–346 | S 44–190, E 200–346, gap 10 | S 44–189, E 201–346, gap 12 |
| 320 · default / XXL | 44–276 | S 44–155, E 165–276, gap 10 | S 44–154, E 166–276, gap 12 |

- Computed style, before: `display: flex` row, `appearance: auto`, `text-align: start`. After: grid, `appearance: none`, `text-align: left`.
- **Chrome can't show the bug.** It honours `min-width: 0` on date inputs, so even the old build fits there. iOS Safari's date input keeps an intrinsic min-width until `appearance: none`, which is what pushed Ends past the edge on Dan's iPhone. The fix targets that. **Only Dan's iPhone can confirm it.**

## 2. Date behaviour on Create (E21): already correct, no change
- Setting Starts sets Ends when Ends is empty or earlier. Ends has `min={startsOn}`. The same rule holds on Edit event.
- Now pinned in Jest and checked in the walk.

## 5. events-walk: 40 checks (4124a48)
- New:
  - Create: no sideways overflow. Both inputs sit inside the content box, side by side, with a gap of 8px or more, equal widths, left-aligned. Checked at today's text size and at XXL (1.75).
  - Edit event: the same check.
  - Create: Ends follows Starts when empty or earlier, stays put when later, and its min is Starts.
- Already there (0ff6785): Edit event shows the dates, saves new ones (read back), and the header updates. The Home card reads "aboard" in an event.

## Tests
- Jest: 1533/1533 in all four modes (3 new pins).
- Close mode at 4124a48, local builds:
  - flag-off full set: 25/25, first run, all resets PASS.
  - events-walk: phone 40/40, desktop 40/40.
- Push (Dan approved): fast-forward 3c7d5e6..4124a48, two commits. The preview serves 4124a48 (main.6d3ec02a.js, op-events:on, op-date-pair present).
- events-walk on the deployed preview: phone 40/40, desktop 40/40, 8/8 resets PASS.

## For Dan's iPhone
- Create event and Edit event: Starts and Ends fit side by side, with a gap, at default size and at XXL.
- Dates are left-aligned. An empty date field keeps its height.

No prod, no main, no SESSION END. House lock free.
