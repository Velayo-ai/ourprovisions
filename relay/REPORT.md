Reported: 2026-12-09 00:38 ET · dev c18d683 · main da5c329 · re: header stays in view · prompt 6c07180

# The header stays in view: on dev (c18d683). Close mode green; the event walks pass on the preview

## Commits (dev 82ce5ba → c18d683, pushed on Dan's yes; main da5c329 untouched)

| sha | what |
|---|---|
| b5f289e | Events: an event's own words in toasts and confirms (§3b) |
| cc78f57 | Land at the top, plus the counted-lock fix (§1, §2) |
| 42ac4bb | The "where am I" bar, behind REACT_APP_FEATURE_WHERE_BAR (§3) |
| c18d683 | Harness: the new header-top walk, the events-walk delete-toast check, walkmap |

- **Preview:** dpl_7PoMroC4EKb2fvtQ9z9P5nuUfuiK is READY.
- **Served bundle:** dev.ourprovisions.velayo.ai serves `main.1e2c7081.js`. Its markers: `c18d683`, `op-where-bar:on`, `op-events:on`, `op-one-add:on`, "Event deleted".
- **Prod:** not touched.

## §1: what resets, and where

`landTop()` resets both scroll roots to 0: the window (a phone upright) and the `.phone-scroll` column (desktop, or a phone sideways).

It runs before paint on:
- **A tab switch:** Home / Plan / List, and Browse when one add is off.
- **A place or event switch:** any change of the active household.
- **App open:** the first render. `history.scrollRestoration` is now `manual`, so a reload never brings back an old offset.
- **Resume from the background, after 5 minutes or more away.** ⚠ **A departure from the prompt, for Dan to rule on.** A quick glance away (reading a text mid-shop) keeps your place in the List. Five minutes or more lands at the top. It never fires while a sheet holds the page lock. This is one constant, `RESUME_TOP_AFTER_MS`: 0 makes every resume land at the top.

It never runs on:
- a sheet or the picker closing;
- the List's re-poll;
- a check-off.

The walk measures each of these (see Walks).

## §2: what the lock check found

27d2889's counted lock (useScrollLock) only saves and restores a position for the desktop column. On a phone upright, the body is held without a position, so the lock can't scroll the phone's page.

Two real paths could scroll a new view back to the old offset:
1. **A lock held across a switch** (the picker or an Ask screen open while the place changes). Its last release put the old view's column offset back onto the new view.
   - Fix: `forgetHeldScroll()`. A navigation drops every held position, so the release then restores overflow only.
   - Jest: 3 new tests (the release after a reset stays at 0; a lock taken after the reset keeps its own position; a no-op when nothing is held).
2. **The picker's delayed close restore** (a frame plus 400 ms after it closes) could land after a quick switch.
   - Fix: it carries a navigation sequence number and is skipped once a switch has happened.

Places and Edit don't use the counted lock, so they can't restore anything.

## §3b: event wording (Events on; homes unchanged)

| Path | Was | Now |
|---|---|---|
| Delete | "Place deleted" / "Could not delete place" | **"Event deleted"** / "Could not delete event" (the noun is read before the delete, because the event leaves the list right after) |
| Leave | "Leave this place?" / "You left the place" / "Could not leave place" | "Leave this **event**?" / "You left the **event**" / "Could not leave **event**" |
| Remove a member | "Remove X from this place?" | "Remove X from this **event**?" |
| Empty name | "Place needs a name" (toast with one add off, the inline line with it on) | "**Event** needs a name" |

Already right, so unchanged:
- "Couldn't save the dates. Try again."
- "Couldn't change the host. Try again."
- the host-change line, which names the event;
- "Saved" (one add off; with it on, the sheet closing is the confirmation).

The rename save has no toast of its own.

**events-walk** now deletes the second event through the sheet (Delete event → Yes, delete event). It checks that the toast says "Event deleted", never "Place deleted", and that the row is gone: 52/52.

## §3: the "where am I" bar (a trial for Dan to keep or drop)

**Toggle: `REACT_APP_FEATURE_WHERE_BAR`.** Only the exact string `"on"` turns it on. The bundle marker is `op-where-bar:on|off`, on `.app-root[data-op-where-bar]`.

| Environment | Setting |
|---|---|
| Development + Preview | `on`: Vercel entry `lqGfxm8CwfFoxtyT`, created 2026-12-09, a new entry with no existing entry edited |
| Production | unset, so off |

What it does:
- It shows only once the header has scrolled wholly away. An IntersectionObserver watches the header band, which also covers the column's clipping on desktop.
- It's a 32 px bar fixed at the top: an anchor plus the place name, and "· at <host>" on a household event.
- A tap scrolls smoothly back to the top, and the bar goes.
- No shadow: a hairline under it instead. It sits at z-index 940, below every scrim and the status-bar band.
- In the installed app it pads by the safe-area inset, the same rule as the header.
- Browse's sticky search moves down under it while it shows (`--op-where-bar-h`).
- Off, nothing observes and nothing renders.

## Walks

**New: `header-top` (local/header-top.js).**
- **Coverage:** both views, all three builds. It is mapped in every full set and in the SHEETS group (useScrollLock's rule).
- **Lands with the header in view after:**
  - a reload;
  - List → Home → Plan → List;
  - List ↔ Browse (one add off);
  - a 6-minute resume (Date.now simulated);
  - on the events build, home → event → home → event → home through Places, with ~30 rows on both Lists.
- **Stays scrolled after:**
  - a check-off plus a 3 s poll;
  - + Add opened and Done;
  - Places opened and closed;
  - a 10 s trip to the background.
- **Toggle on:** at the top there's no bar. Scrolled down, the bar names the place ("at Harness X" on the event), is 32 px with no shadow, and sits inside the column on desktop. A tap brings the header back and removes the bar.
- **Toggle off:** the bar never shows.

**Proof that it catches the old behaviour.** I ran it on 82ce5ba bundles, built without this change:
- **flag-off:** 10/13 FAIL. List → Browse kept the 1733 px offset (the header was off the top), Browse → List the same, and the long resume kept 900 px.
- **events:** 17/18 FAIL (the resume).

⚠ **Not a false pass, but worth knowing:** in headless Chrome the place switches already landed at the top on the old build. The List empties while the new place loads, the page gets short, and the browser clamps the offset to 0. In the reset houses, Home and Plan also fit the screen. So the List ↔ Browse and resume steps are the ones that tell old from new. The place-switch steps stay as guards. The phone check below covers the real iOS place switch.

**Close mode on c18d683** (local bundles at the exact head):

| Run | Result |
|---|---|
| Jest | 1564/1564 on Ask off, Ask on, Events off, Events on |
| Flag-off full set, both views, toggle off | 28 walks: 24 PASS, 4 FAIL in one 90-second dev network blip (04:49:55–04:51:26) |
| Labelled rerun of those 4 | rotation 105/105, undo-loop desktop, sheet-frame desktop 64/64, header-top desktop 14/14: all PASS |
| Events build (Ask + one add + Events + the toggle), both views | events-walk 52/52 ×2, household-events-walk 68/68 ×2, list-scroll 18/18, header-top 23/23 + 24/24: 7/7 |

- **The blip:** `fetch failed` and navigation timeouts on three workers, and the rotation reset's Clerk wait. qty-burst and top-band also passed on runwalk's own one infra retry.
- **The flag-off header-top:** 13/13 on the phone; the desktop's first attempt was in the blip (it is the rerun above).

**On the preview:** events-walk 52/52 (phone and desktop) and household-events-walk 68/68 (phone and desktop): 4/4.

**Final read-back:** all four houses clean on dev. Harness C and D's phone profiles had no dev Clerk session, so I signed them in and read them back (both PASS). The house lock is free.

## Can §1 and §2 join the next prod set?

**Yes.** cc78f57 is client-only, for all users, with no migration, and the flag-off full set (prod's code path) is green.
- **b5f289e can ride along:** on prod (Events off) every line reads "place", as today.
- **42ac4bb is inert on prod while Production leaves the toggle unset.** It can go along, or be left out with a cherry-pick. Dan's call after the trial.
- **What else is on dev now:** the next prod set is whatever is on dev at the time. That includes Events (flag off on prod) and its dev-only migration 097 (prod is at 091, next 092). Choosing that set is a separate step.

## Dan's phone checks (dev, the home-screen app; hard-refresh or reopen first)

1. **Switch tabs and places.** Scroll the List down, tap Home, Plan, then List. Then Places → an event → back home. Each time, the header (the place's name) shows at the top.
2. **Scroll the List in a shop and check things off.** It stays where you are: no jump to the top after a check, after + Add → Done, or after a quick glance at another app. Leave it 5+ minutes and come back: it opens at the top (or tell me to drop the 5-minute grace).
3. **The slim bar.** Scroll the List until the header goes; a 32 px bar names the place ("· at <host>" on a household event). Tap it to go back to the top. Check the status bar and notch area in the installed app. **Keep it or drop it?**
4. **Delete an event:** the toast says "Event deleted".

Stopped here: no SESSION END, nothing to main.
