Reported: 2026-12-06 12:54 ET · dev 3c7d5e6 · main 5bbb4da · re: Edit event + Home's List card "aboard" copy (Dan, direct)

# Edit event and the "aboard" List card are on dev (3c7d5e6)

## What changed (flag on, events only. Homes and flag off are unchanged)
- **Home's List card** (a60d397): inside an event, the empty-list line reads "Everyone aboard can add to it." On a home it still reads "Everyone in the house can add to it.", or shows the landscape tip once a home has 8+ staples.
- **Edit event** (c546730): tapping Edit on an event opens a different sheet.
  - Title "Edit event". The photo and wordmark controls are unchanged.
  - The name field is labelled "Event name".
  - Starts / Ends date fields sit under the name and use the same pickers as Create event. Moving Starts pulls Ends along, and Ends can't be set before Starts.
  - Save runs Create event's validation, then calls `update_event_dates`, but only when the dates changed. The server moves an open invite's expiry along with the new end. If the call fails, the toast says "Couldn't save the dates. Try again."
  - Footnote: "Anyone aboard can change the photo, the name, the dates and the wordmark."
  - The delete button reads "Delete event", then "Yes, delete event". Its text: "Deletes <name> for everyone aboard. This can't be undone."
  - Left as it was: the name-error line still reads "Place needs a name". Changing it would also change a pinned test, and it was outside this request.

## events-walk: now 37 checks (777b047, fe85759, 3c7d5e6)
- The List card line on the home, and "aboard" inside the event.
- The Edit event sheet:
  - Its words: title, label, photo control, footnote, and the delete text with the event's name.
  - The seeded dates.
  - Setting Ends to +33 days and saving. The households row reads back the new ends_on, and the header shows the new dates.
  - The invite's expires_at moves to +36 days at 00:00Z.
- A home's Edit sheet is unchanged: "Edit place", "Place name", no dates, the place footnote.

## Tests
- Jest: 1530/1530 in all four flag modes (Ask off/on, Events off/on).
- Close mode at 3c7d5e6, local builds:
  - events set: events-walk phone 37/37, desktop 37/37.
  - flag-off full set, first run: 23/25. wagon·phone failed with "a tap on Give it back only says 'Hold to give back'", and sheet-frame·desktop with "meal card not found on Plan", both at 17:13. A rerun of just those two passed (wagon ALL PASS, sheet-frame 42/42).
  - flag-off full set, second run: **25/25**, all houses read back clean.
  - The two failures look like load flakes. Neither walk touches the changed code.
- Push (Dan approved): fast-forward 6e1f636..3c7d5e6, five commits. The preview serves 3c7d5e6 (main.7a183554.js, op-events:on, the new strings present).
- events-walk on the deployed preview: phone 37/37, desktop 37/37, all 8 closing resets PASS.
  - The first preview run passed too, but w4's closing reset found Harness D signed out on that origin. I signed it back in (signin.js) and reran clean.

## Left as is
- Dev has 2 live events I didn't create: "Golf Weekend Spring 2027" and "Thanksgiving 2027", made 16:49–16:50 UTC, one member each. They look like a hand walk, so I left them. The walk's own events are all cleaned up (34 soft-deleted in total).
- No prod, no main, no SESSION END. House lock free.

## Phone walk (eyes only)
- Edit event sheet layout with the keyboard up. The two date pickers on iOS.
- Ends can't go before Starts in the native picker.
- The header updates after Save without a reload.
