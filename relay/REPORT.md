Reported: 2026-12-14 00:48 ET · dev cae9fa8 · main 6ba6f55 · re: Home polish — deck buttons, focus ring, countdown copy, card order (+ the design-review addendum) · prompt dc1e776

# Home polish on dev (prompt dc1e776 + addendum)

Dev `cae9fa8` is pushed (`6164a2b..cae9fa8`: `39cd002`, `8e1918a`, `cae9fa8`). The dev preview is READY: `dpl_9yFmopWL366raPtsizyUj5GqYbjW`, serving `main.50f253e2.js` on dev.ourprovisions.velayo.ai. The bundle carries op-event-status, the #0A776D ring, "Start the list" and the tag cae9fa8; "Open its list" is gone. No promotion. Stopped for Dan's phone check.

**Screenshots:** https://claude.ai/artifact/FijbhJh54FznvGQekAiJVF (Dan's private page; he shares it). It has before and after at 390 px: 5 days out with an empty list, the same with 3 things, 1 day out. Also the same three at the largest text size, and the .deck-primary audit at the largest size.

## Built
- **.deck-primary**:
  - 36 px to the eye, with a 44 px tap area from a ::before (the .lib-settype pattern);
  - 1 px outline, Lato 700, 18 px sides;
  - a label wider than the card wraps and grows the button (max-width 100%, white-space normal; nowrap is gone).
- **Focus ring**:
  - app-wide for buttons, on :focus-visible only, none after a click or a tap;
  - turquoise **#0A776D** (--people-strong), not #0D9488, which is 3.06:1 on the sand card;
  - about 20 buttons with their own class ring (brown #A0724A etc.) keep it. Ask if they should all go turquoise.
- **EventCountdownCard** lines, in order:
  - eyebrow, then the event's name;
  - "Saturday, December 19" on its own line;
  - "Ready to start the list?" or "<n> thing(s) to get" on its own line;
  - "Start the list" / "Open list". No "at <host>".
- **Card order: an experiment** (lib/events `homeEventCardFirst`, commented so):
  - the event card goes above the list card from 2 days out, or when **the event's** list is empty (the reading taken: "the list" = the event's list; the three screenshot cases fit it);
  - it is decided when Home is shown (app open or the Home tab) and frozen while Home stays on screen. A poll, a list change or midnight never reorders; the next open does. Another place's event card is decided afresh;
  - until the event's count is known the card waits (at most 4 s), so it appears once instead of jumping.
- **useProvisions `eventRowsReadFor`**: the event ids the last applied read covered, so "not read yet" is never taken for "empty".
- **Spacing**: 36 → 29 px above the greeting; deck cards 18/16 → 15/13 px vertical padding.

## Tests (local builds of cae9fa8, Incubate, both views)
- **Jest**: 1646/1646 in all six modes. The new tests render Home: the order and its freeze, a count that arrives late, a count that never comes.
- **Events build**:
  - household-events-walk 113/113 phone, 113/113 desktop;
  - events-walk 52/52 desktop. On phone it was 51/52 on the first run: "Create and invite … Places open with Invite aboard ready" read before the invite row showed (Create event flow, not Home). One labelled rerun: 52/52 phone and desktop;
  - swipe-undo 60/60; checkoff-jump 15/15 ×2; header-top 18/18 and 19/19; list-scroll 18/18.
- **One-add build**: home-card 16/16; others 20/20, sync-order 9/9, cold-shop 4/4, shop-burst pass (the sync walks, for the useProvisions change).
- **Walk updated**: only household-events-walk E26 asserted old copy ("<day> · at <host> · <n> on its list", "Open its list"). It now checks the two lines, the button and the order per case. Two checks are new:
  - a poll brings 1 thing while Home stays open: the copy follows, the cards don't move;
  - the next open: the list card first.
- **walkmap.json**: a line rule maps the countdown card to household-events-walk.
- **Not run per prompt**: the wider One-add / flag-off lists tier.js names for the shared CSS (the nightly covers them).

## .deck-primary: every place (src/App.js)
1526 "✓ Cooked" (done, disabled) · 1550 "+ Add a meal" (add) · 1572 "Add ingredients" · 1575 "Cooked it" (teal) · 1577 "Add to list" · 1639 "+ Add items" (hl-add) · 1640 "Open list" (list card) · 1664 "Start the list" / "Open list" (event card).

Audited at the default and the largest text size (XXL 1.75), on a 390 px phone and at 200 % zoom on a 1280×800 desktop (640×400 CSS px):

| Check | Phone | Phone XXL | Desktop 200 % | Desktop 200 % XXL |
|---|---|---|---|---|
| Label inside the button, button inside its card | pass | pass | pass | pass |
| Wrapped label grows the button (forced 170 px card) | 2 lines, 48 px | 3 lines, 95 px | 2 lines, 48 px | 3 lines, 95 px |
| Tap area | 44 px | 49 px | 44 px | 49 px |
| Tap area overlaps another control | none | none | none | none |
| Tap 2 px outside the edge lands on the button | pass | pass | pass | pass |
| Tab reaches every enabled button, ring shown | pass | pass | pass | pass |
| Mouse click: no ring | pass | pass | pass | pass |

- **Ring contrast**: 4.43:1 on the sand card, 4.67:1 on the highlighted card, 4.96:1 on the page. The 2 px offset puts it on the card, never on a filled button.
- **Neighbours**: Switch sits 18 px beside a button; the tap area adds 4 px above and below only, inside the 10 px row gap.
- **"✓ Cooked"** is disabled, so it is not a tab stop.
- **At XXL every real label still fits on one line.** The wrap was forced with a synthetic 170 px card. There a single word longer than the line breaks mid-word ("ingredie|nts") rather than clipping.
- **Caveats**:
  - the meal states (Add to list, Add ingredients, Cooked it, ✓ Cooked, the held night's ×) were drawn in the app's own markup and CSS, not from seeded meals;
  - "+N more" (two events) wasn't exercised;
  - iOS Dynamic Type doesn't reach the app's px text. The app's XXL (1.75×) is above iOS's largest standard size (~1.35×), so XXL was used.
