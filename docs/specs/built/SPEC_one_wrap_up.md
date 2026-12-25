# SPEC — One wrap-up: the trip ends when you tap

*Design chat, 2026-12-24 (Dan). Status: approved, not built; **amended the same day after Step 0 (relay `cfe8dbb`), see Amendment 1**. Destination: `docs/specs/active/`. Code read at main `29d553b` (= dev `93a44b2`).*
*Touches the sync queue: careful mode. No migration. The dev push asks Dan.*

## Why

On prod today a wrap-up on a slow connection took about 4.9 s. Only the button's words changed, so Dan tapped again. Then two finished items came back unticked for a moment, and went (relay `9124e20`). The trip itself was saved and closed correctly, once.

Two faults, both older than today's release:

1. **Finished items come back.** `wrapUpTrip` calls `setChecked({})` and `setQuantities({})`, then waits for `loadListItems`. The rows are still there, now unticked. It happened in 3 of 3 runs on dev; on a fast connection it's a flicker.
2. **A last-second check-off can be left out.** A check still being sent isn't in the queue, so the wrap-up overtakes it: the record counted 1 item of 2, and the other was archived as not bought.

The offline wrap-up has neither flicker nor wait. So there should be one way to wrap up, and it's that one.

## Decisions

| # | Decision | Why |
|---|---|---|
| U1 | **Every wrap-up goes through `queueWrapUp`,** online or not. The old online path goes, with the two lines that clear the ticks. | One path to keep right. |
| U2 | **The trip ends at the tap** (Dan, 2026-12-24). The finished items leave and "Trip wrapped" shows at once, before the server confirms. | The person is done. The rest is our work, not theirs. |
| U3 | **If the server refuses, the list comes back** with "Could not wrap up trip", as the queued path does today. No signal is not a refusal: it waits and retries. | Honest, and rare. |
| U4 | **The wrap-up waits for every check tapped before it,** including one still being sent. If that send fails, the check joins the queue with its own tap time and goes first. | Fixes the wrong count. |
| U5 | **Changing places never loses a wrap-up.** | See Risk 1. |
| U6 | **Anything added after the tap belongs to the next trip,** and is never hidden or swept away with the finished one. | See Risk 2. |

## Risk 1: changing places (U5)

`switchHousehold` calls `clearCheckStorage()`, which removes every queue key, the queued wrap-up included; `loadCheckQueue` → `discardForeign` does the same for other places. That's rare while only offline wrap-ups are queued. After U1, anyone who wraps up and switches place within a few seconds would lose it: the trip stays open for everyone, with no record.

**Required:** a waiting wrap-up, and the checks tapped before it, survive a switch and a reload, and still finish **on their own place**.

**Suggested:** store the household id with the wrap-up and its checks, and let the flush replay against that id instead of `householdRef.current`. This keeps the reason for amendment A9: a queue never follows the person to a different household. Everything else A9 clears is still cleared.

- Replaying for a place that isn't open must not touch the open place's list, session, cycle or toasts. `replayQueuedWrap` sets `activeSession` and `activeCycle` and reloads the list today.
- A refusal for a place that isn't open says which place: "Could not wrap up the trip at {place}".
- A person removed from that place meanwhile (`42501`): drop it quietly.
- **Sign-out:** try to finish first, for at most 3 s, then clear as today.

## Risk 2: adding straight after the tap (U6)

Until the replay lands, the finished rows are still on the server and named in the wrap-up's `hideIds` (and `dropIds` for ones not carried). Someone who wraps up and adds milk again at once is adding to one of those rows. It could stay hidden, or be archived with the finished trip.

**Required:** the added item shows at once, with the quantity just added, and is still there after the replay and a reload.

**Suggested:** treat it like a check tapped after the wrap-up. An add that lands on a row in `hideIds` or `dropIds` waits until the wrap-up has landed, then goes. Adds of anything else go straight away, as now. Cover every door: Add, a meal, an Ask, and an event's list.

## Step 0: read first, and report anything that contradicts this

1. Every caller of `wrapUpTrip`, and everything that relied on it resolving only after the server closed the trip: `runWrapUp`, the trip summary, `setWrappingUp`, the version-check banner, calm Home's "All set.".
2. `runWrapUp` calls `wrapUpEvents` after `wrapUpTrip` resolves; it adds the events to the waiting wrap-up in place. Confirm the flush can never start before they're added.
3. What `adjust_list_item_quantity` and `add_meal_to_list` do to a row that is `bought` and not yet archived.
4. What the connection indicator shows while an online wrap-up is on its way. It should show nothing in the first few seconds of a normal one.
5. Whether a retry after `close_cycle` succeeded but its answer was lost can close a trip twice, or open an empty cycle and close that.

If Risk 1 needs more than the suggestion, stop and report before building.

## Verify

**Every run:** exactly one record and one close, `wrapped_at` is the tap, and the count and total match the List just before.

| Case | Expect |
|---|---|
| Normal, slow (1.5 s a request), and the last check held 9 s | No finished item reappears in any frame; "Trip wrapped" within 0.3 s of the tap; the held check is counted |
| Tap twice, fast and slow | The second tap changes nothing |
| Some items carried forward | Those stay on screen throughout; the rest never come back |
| From All, with an event shopped | Both lists close and share a session; an event with nothing checked is untouched |
| Wrap up, switch place at once, stay there | The first place closes on the server; the open place's list doesn't move |
| Wrap up, then close the app before it lands; reopen | It finishes |
| Wrap up, then sign out at once | It finishes, or is cleared after 3 s |
| Wrap up, then add one of the finished items at once | It shows, and it's still there after the replay and a reload |
| Wrap up, then add something new, and check it off | Both belong to the next trip |
| The server refuses | The list returns as the server has it, with the message |
| Offline, then back | As today |
| Two people: A wraps up on a slow connection while B adds an item | B's item is never archived |

- **Jest:** the wait in U4 (settles, fails and queues), the household id on the replay, the clear on a switch.
- **"No finished item reappears"** is checked by watching the list on every frame, not by a look at the end.
- Existing walks: trip-records, ask-offline, sync-order, shop-burst, undo-loop, checkoff-jump, events-walk, others, and the calm set.

**Dan's phone, on dev:** check off the last item and tap Wrap up at once. The list clears straight away and nothing comes back. Do it again, then switch place at once; go back, and the trip is closed. Do it again and add one of the same items back.

## Rollback

Client only: revert the commit, or Instant Rollback after a promotion. A wrap-up waiting on a phone at that moment uses the same storage key, so check that the previous build can still read it.

## Out of scope

Ending other people's open sessions at a wrap-up; the partner whose check lands between the tap and the replay (as today, offline); any change to the "Trip wrapped" wording.

---

# Amendment 1 — after Step 0 (2026-12-24, relay `cfe8dbb`)

Step 0 stopped the build: if `close_cycle` succeeds but its answer is lost, the retry closes whichever trip is open by then. Shown on dev in three of three cases; in the worst, it closed, recorded and cleared a trip nobody had wrapped up. Prod has the same fault for queued wrap-ups. Dan approves the app-only fix as part of this build.

| # | Decision | Why |
|---|---|---|
| U7 | **A wrap-up closes one trip, the one it named.** It saves the cycle's id before its first write. A retry looks at that cycle only: closed means finished. It never opens a cycle just to close it. | A retry must not end someone's next trip. |
| U8 | **The cycle is named at the first replay attempt, not at the tap.** It's the open one at that moment, as `replayQueuedWrap` reads it today. | Offline, a partner may wrap up in between. If the tap's cycle were named, it would look finished, and the items this person checked off would stay on the list. |
| U9 | **An error from `close_cycle` is checked before it's shown:** read the cycle again, and show "Could not wrap up trip" only if it's still open. | The answer can be wrong while the work is done. |
| U10 | **Each event's list follows U7 to U9 too,** and the wrap-up stays queued until every list is closed. A refusal for one event (`42501`, or the event is gone) drops that event only. | A failed event close is only logged today. |
| U11 | **U4 also waits for the check's history entry** (`recordListEvent`), but not without limit: at most 5 s after the check itself lands. | Late, it opens a new shopping session after the trip. But history must never hold up a trip. |
| U12 | **Calm Home's "All set." uses the waiting wrap-up's tap time.** | Otherwise a slow one shows "Let's build our list." or an older day. |
| U13 | **An item not carried is kept if someone changed it after the tap.** Save its quantity at the tap; if the server's differs at the replay, carry it. | A partner's add is never thrown away. |
| U14 | **Held adds are saved on the phone and sent once.** A meal waits as a whole if any of its items is in the finished trip. If the send fails, the add comes off the list **with a message**, never silently. | The server can't recognise a repeat. |

**Extra cases to verify**

| Case | Expect |
|---|---|
| `close_cycle` works, its answer is dropped: everything bought / one carried / one carried, then bought before the retry | One close, one record; the next trip untouched |
| `archive_trip_items` works, its answer is dropped | One close, one record with the full count |
| Offline wrap-up; a partner wraps up first; then the signal returns | This person's checked items leave the list; nothing the partner has added since is lost |
| From All: the event's close fails once | It's retried and closes; the home list isn't closed twice |
| Not carried; a partner adds one more before the replay | It stays, with the partner's quantity |
| The history entry hangs | The trip still closes |
| Calm Home during a 5 s wrap-up | "All set. / Shopped today." from the first frame |

**Known gap, accepted for now:** a request the phone gave up on can still reach the server late, and a late `archive_trip_items` could clear something just checked off for the next trip.

**Next, its own spec, before the App Store launch:** one database function that finishes a trip in a single step: the record, the archive of the named rows only, and the close, once per cycle. It closes this gap, stops a partner's items being swept up, and turns several requests into one.
