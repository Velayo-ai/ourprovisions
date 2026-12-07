Reported: 2026-12-07 12:12 ET · dev 9cab7c7 · main 5bbb4da · re: morning fixes 12-07 · prompt 68987b6

# Morning fixes 12-07: all six done, on dev and the preview

dev is at **9cab7c7**, pushed with Dan's OK, and the preview serves it (`main.a2170718.js`). Nothing went to prod or `main`.

Dan also asked separately for the Account sheet's "A Velayo app" line to be centred. That is **18ac23c**, with no other change.

## Each item

**1. bb0a05a pushed alone (Dan's OK).** origin/dev went to bb0a05a before anything else. It is tests-only.

**2. The nightly list-scroll failure: d8426b7 (harness only).**
- **What it was:** the Windows machine's headless Chrome doesn't scroll the page from a synthetic touch drag. It wasn't the + Add opener.
- **How I know:** the nightly reads 0/10, not 0/1. A stall at the opener would end the walk with one "ran to its end" FAIL (0/1). So all ten steps ran, and every check failed, including the first one: a fresh load with nothing opened.
- sheet-frame passed 42/42 in the phone view on the same machine that night, and it checks the same lock state: lock count, body and column overflow, lift, `--op-vv-h`. That leaves only the drag distance.
- The `.item-picker.open` entry in the nightly's "waits with no baseline" line is only a wait with no speed baseline, not where it stuck.
- **The fix:** when a touch drag moves nothing, the walk now tries the mouse wheel before judging, and each detail says which one moved. A wheel is stopped by the same lock: on a test page, 300 px unlocked and 0 px with the body locked. The lock checks are unchanged.
- **The opener** now also waits for the List, clicks again if needed, and on a miss logs what was on screen.
- **Checked on the Mac:** flag-off 10/10 with touch, and 10/10 with the wheel forced (`OP_LS_GESTURE=wheel`).
- **Caveat:** the nightly's logs stay on the desktop, so this is inferred from the counts above. **Tonight's nightly is the proof on the desktop.**

**3. Calendar icon in Starts / Ends (flag on): 33441b0.**
- A label-brown (`#8A5F3A`) stroke calendar icon sits on the right inside each field, on both Create event and Edit event.
- It is `aria-hidden` with `pointer-events: none`, so the whole field still opens the native picker.
- Each field reserves 40 px on the right for it. On desktop Chrome, the browser's own picker button sits invisibly under the icon.
- **events-walk** checks, at the default size and XXL: the icon is inside each field on the right, clear of the text box, with no overflow. Create is checked twice: once empty, once with dates in both fields.

**4. The Create button follows "Who's it for?" (flag on): 286b697.**
- **Household option:** "Create event", with "<place> is aboard. Guests join free." under it. It lands in the event with Places closed.
- **"Just the people I invite":** "Create and invite", with "Friends join free." under it. It lands with Invite aboard ready, as before.
- Both change live with the choice.
- **Walks:**
  - events-walk checks the button and line for each choice, and that invite-only lands on Invite aboard.
  - household-events-walk checks the button and line both ways and back, then creates with "Create event" and checks that neither Places nor Invite aboard opened.
  - Its landing check was fixed twice afterwards (fa448ec, 9cab7c7): the closed + Add and "Add to this week" sheets stay mounted, and the first version counted them.

**5. The list welcome card is removed (all users, flag on and off): a09d861.**
- **Removed:** the card and its styles, its trigger (`listWelcomeOpen` / `shouldShowWelcome`), its storage lib (`op_list_welcome_seen`, which the app now clears from the phone once on load), its span (`list_welcome_dismissed`), and its privacy allow-list entry (85 now).
- The counted scroll lock from 27d2889 is unchanged.
- **Dependencies:** nothing else depended on it. The landscape tip's eligibility doesn't read it, and there is no Logbook in the app yet.
- **Walks:**
  - one-list-walk V11: the card never shows after the first add or after a reload, the old key is cleared, and an empty list still shows the guide.
  - list-scroll: no card at any step, including the event's first adds, where it used to appear. The scroll and lock checks are kept.
  - cold-shop: the card never shows.
  - reset-state no longer seeds the key.
  - The walks' "Got it" dismissers now fail if the card ever shows.
- It changes today's app, so it joins the prod fix set below.

**6. The host's list opens on All (E24, flag on): 8df2420.**
- When the pills show, the list opens on All. A tapped pill holds through tab switches. A place switch back to the host, or reopening the app, starts on All again. Nothing is saved.
- Home shows today's rows exactly when chosen.
- **household-events-walk** checks: All by default with the tagged rows; Home and the event's pill; the event's pill holding across a Plan ↔ List switch; and All again after switching away and back.
- **One thing to know:** "Wrap up" from All closes the events' cycles as well as the home's. That was already how All works, but it is now the default view on a host.

## Close mode on the head

| Run | Result |
|---|---|
| Jest, Ask off and Ask on | 1561/1561 each |
| Flag-off full set, both views (on 8df2420) | 26/26, final resets 4/4 |
| events-walk, phone and desktop (on fa448ec) | 51/51 each |
| household-events-walk, phone and desktop (on 9cab7c7) | 67/67 each |
| list-scroll, events build (on fa448ec) | 18/18 |

The app code is the same from 8df2420 to 9cab7c7; the later commits change only household-events-walk.

My first events run used a build without one add, which the events build needs (`tier.js`). Two Home-card checks failed on that build. I rebuilt with one add on, and those checks passed.

**On the preview at 9cab7c7:** events-walk 51/51 in both views, household-events-walk 67/67 in both views, list-scroll 18/18. All 5 passed.

## The cherry-pick list for `main`

Tried in a throwaway worktree on origin/main 5bbb4da, in this order:

| Commit | On main |
|---|---|
| 360d7f7 (keyboard lift) | clean |
| 27d2889 (scroll locks) | `walkmap.json` conflict, resolved without the events build |
| 9021d56 (removal → switched promptly) | clean |
| 4a42cdb (member catch-up), ported | without `events.js`, as before |
| **18ac23c (Account footer centred)** | clean |
| d8426b7 (list-scroll nightly fix, harness) | clean |
| bb0a05a (tests lint) | clean |
| 9510aa0 (list-scroll flag-off opener, harness) | clean |
| **a09d861 (welcome card removed)** | after d8426b7 and 9510aa0; one `App.js` conflict: main has no CreateEventSheet next to the welcome's render line, so I kept neither |

The resulting tree passes Jest 1513/1513 (93 suites). It hasn't had close mode on main yet. Parts 3, 4 and 6 are flag-on only and stay off main.

## Dan's phone checks (dev preview)

1. **The calendar icon** on Create event and Edit event at your text size: it sits on the right, the date never runs under it, and tapping anywhere in the field opens the picker.
2. **Create event vs Create and invite:** with the household option, the button reads "Create event" and the line reads "<place> is aboard. Guests join free.", and it lands in the event with Places closed. Switch to "Just the people I invite": "Create and invite" and "Friends join free.", landing with Invite aboard ready.
3. **No welcome card** after the first adds, on a new event and on a new place.
4. **Madbury_Dev's list opens on All.** Tap an event's pill, switch to Plan and back (it holds), then switch places and back (it's All again).
5. **The Account sheet's "A Velayo app"** line is centred.
6. **Tonight's nightly:** list-scroll should pass on the desktop.

Report and stop.
