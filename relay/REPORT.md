Reported: 2026-12-10 12:31 ET · dev 0d40299 · main 79a8701 · re: E25 revised + header + countdown + staples hint · prompt 81d72ec

# E25 revised, the event header trimmed, the details' lines, Remove on swipe only, the E26 countdown card, and the staples hint. On dev (0d40299)

Items 1–4 are Events flag only. Item 5 (the staples hint) changes One add for all users, so this ran in **close mode**: the full set, both views, all three builds.

## Commits (dev a9b2b96 → 0d40299, pushed on Dan's yes; main and prod untouched)

| sha | what |
|---|---|
| b532853 | The app: E25 revised, the details' lines, Remove on swipe only, the header, the E26 card (`lib/events` + Jest), the staples hint (`lib/oneAdd` + Jest). No migration |
| 3e3357f | Harness: household-events-walk proves items 1–4; events-walk reads the new header |
| 0d40299 | Harness: landscape-tip reads the tips' new wording ("your staples") |

- **Preview:** dpl_C4vL2pD1sLhR3tDYGZ3xwnP7YbLV. dev.ourprovisions.velayo.ai serves `main.e52ff1f8.js`. Before the push it served `main.00336648.js` (a9b2b96).
- **Markers in the new bundle:** "Drag an item left to star", "Swipe an item to star", "Nothing on its list yet", `op-event-card`, "add your staples". None of these is in a9b2b96's source. The old hint ("Star what you always buy") is gone.

## What it does

### §1 E25 revised: what the host's list shows (All)
- **A merged row** (an item on both the home list and a live event's list) shows:
  - its name;
  - the teal event tag;
  - "Added by <the home row's adders>", the same line a home row shows.
  - The "Madbury + Christmas Eve" line is gone.
- **A lone event row** shows its name and the tag, with no second line.
- **Unchanged:**
  - the Home pill;
  - the event pill (no tag; its rows have no second line now that the list line is gone);
  - the event's own list ("Added by <first name>").

### §2 The details' lines
- An event's line reads **"Added by Gwen"** (or "Added by you"). The line's heading already names the event, so " · Christmas Eve 2026" is gone.
- The home line still reads "Added by <names>".

### §2b Remove on swipe only
- **A tap** opens the details with no Remove button. A line taken to 0 still removes that row on close.
- **A swipe** opens the same sheet, with Remove as its main action, filled red (#A3392B, white text).
  - On desktop, the row's existing mouse drag (SwipeToRemove's left drag) does the same.
- The walk proves both, on a merged row and on a lone event row: a tap shows no Remove, and a swipe or drag does.

### §3 The event header, on the event's own list
- **One line:** "Dec 31 – Jan 2 · at Madbury_Dev".
  - Years show only when a date isn't in this year or the next: "Dec 30, 2029 – Jan 2, 2030 · at …".
  - A standalone event has no "at …".
  - Invites keep their years; only the header drops them.
- **"· 3 aboard" is gone from the header.** The members sheet's heading carries it now: "<event> · 3 aboard".
- **Overflow:** the line ends in a single "…" on the right, inside the two anchors.
- Proved at 375 px on the phone and in the desktop column. A far-year range overflowed and ended in one "…" on the right, never under the anchors.

### §4 E26: the countdown card on a place's Home
- **When it shows:** one card for each event the place hosts, from 14 days before it starts until it ends.
  - It shows whatever "Show on <host>'s list" is set to; the walk proves "Never".
  - Standalone events never show.
- **What it holds:**
  - the countdown as the eyebrow;
  - the event's name as the title;
  - "Thu Dec 24 · at Harness A · 1 on its list";
  - an "Open its list" button. A tap anywhere on the card opens the event's list.
- **Countdown wording:**

  | Days to go | Card |
  |---|---|
  | 15 or more | none |
  | 14 | "In 2 weeks" |
  | 2–13 | "In N days" |
  | 1 | "Tomorrow" |
  | 0 (its first day) | "Today" |
  | during the event | "Day k of n" |
  | after the end | none |

- **More than one event:** the nearest shows, with "+N more" opening Places.
- **Day math** uses the device's local date. Jest covers 15, 14, 13, 10 and 6 days out, tomorrow, today, day 2 and day 3 of 3, the day after the end, and a one-day event, as well as the weekday format, the host filter, standalone events, Never, and the flag off.
- **Counts:** for an event the poll already reads, the count comes from those rows. For one it doesn't read (Never), the count is read once each time Home opens (`get_list_items_for_households`).

### §5 The staples hint (One add, all users)
- **Phone (touch screen):** "★ Swipe an item to star what you always buy. We'll keep them up front."
- **Desktop (mouse):** "★ Drag an item left to star what you always buy. We'll keep them up front."
  - On desktop the only way to star is a row's drag: dragging a row left shows ⭐ Staple. So the line names the drag.
  - Which line shows is picked by `(pointer: coarse)`.
- **The landscape tip:** "Tip: turn your phone sideways to add your staples."
  - Home's empty-list line changed the same way: "or turn your phone sideways for your staples".

## Decisions I made (say if any should change)
1. The event pill's rows have no second line. The old line was the event's name, which the pill already says.
2. The card says "Nothing on its list yet" when the event's list is empty.
3. The card's date is the event's **start** day, also during the event (e.g. "Day 2 of 3 · Wed Dec 9").
4. The card sits at the top of Home, under the date and above the list card and the on-deck card.
5. Home's empty-list line also changed "our" → "your".
6. Remove in the swipe sheet is filled red as the main action.
7. "+N more" isn't walked; Jest covers the order and the count.

## Tests
- **Jest:** 1618/1618 with events off and with events on, run on the committed tree (tier's own Jest step, close mode).
- **Close mode on 3e3357f, local builds, both views:**

  | Build | Result |
  |---|---|
  | Events | 9/9 walks |
  | Flag-off | 30/30 |
  | One-add | 37/42 on the first run; all 5 then passed on a labelled rerun (below) |

  - Events walks: household-events-walk 109/109 and events-walk 52/52, each in both views, plus header-top, checkoff-jump and list-scroll.
- **The one-add set's first-run failures, and the rerun (labelled rerun 1, same build):**
  - **landscape-tip (phone): my miss.** The walk still expected "our staples", the wording this prompt changed. I fixed the walk in 0d40299. Rerun: 12/12, and 3/3 on desktop.
  - **checkoff-jump (phone and desktop)** failed "undo #3", with the page moving 112–128 px during the hold. **header-top (desktop)** failed its precondition, "the List has room to scroll" (the seeded list didn't scroll). **sync-order** failed its late-Undo case.
  - All four passed on the rerun (15/15 in both views, 14/14, 9/9), and in all three earlier close runs.
  - With Events off, these walks run the same code as a9b2b96 except the two hint strings: row rendering is identical, and the card is behind `EVENTS_ENABLED`.
  - The network was steady during that first run, so I can't name a cause. Treat them as first-run failures to watch, not as explained.
- **Desktop household-events-walk, first local run (103/109): not an app bug.**
  - Remove made both soft deletes at the tap (the client stamp is 04:52:08.068).
  - Then every request from that desktop browser, background refreshes included, stopped for 20.5 s (04:52:04.995 → 04:52:25.564 in Supabase's edge logs). Everything then arrived at once, after the walk's 10 s wait.
  - The walk had also read the toast late, after its 6 s window.
  - The fix is order only: the walk now reads the toast first, then waits for the server, and logs the time if a removal is ever slow. No check was loosened.
  - It has since passed 109/109 in both views, four runs in a row (one local, the close set, two on the preview).
- **On the preview (0d40299), the event walks in both views:**
  - events-walk: 52/52 phone and 52/52 desktop.
  - household-events-walk: 109/109 phone and 109/109 desktop, **in the same run**. This is the both-views run owed from c52f7c3.
  - The phone run passed after tier's automatic infra retry (`net::ERR_SSL_PROTOCOL_ERROR` on the first try; the same network errors as on c52f7c3). Desktop passed first time.

## Dan's phone check
1. **The host's list, All:**
   - A merged row reads the name, the teal tag, and "Added by …" under it, with no "Madbury + Christmas Eve".
   - A lone event row reads the tag and no second line.
2. **Tap a merged row:**
   - The details show "Added by <first name>" on the event's line, with no " · Christmas Eve 2026", and **no Remove**.
   - Swipe the same row: the same sheet opens with the red **Remove**.
3. **The event's own list:**
   - The header is one line, "Dec 24 – 26 · at Madbury_Dev" (your event's dates), with no "aboard" and no year.
   - Check that it sits clear of the anchors; a longer name or dates should end in one "…" on the right.
   - Open the members sheet: the heading reads "<event> · N aboard".
4. **Home (Madbury_Dev), with an event 14 days out or less:**
   - The card sits at the top: the countdown ("In 2 weeks", "In N days", "Tomorrow" or "Today"), the name, "Thu Dec 24 · at Madbury_Dev · N on its list".
   - A tap opens the event's list.
5. **+ Add, in a place with no staples:**
   - The hint reads "★ Swipe an item to star what you always buy. We'll keep them up front."
   - On desktop it reads "Drag an item left…".
   - The landscape tip reads "…add your staples."

Pending: none of this is on main or prod.
