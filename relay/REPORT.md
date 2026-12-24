Reported: 2026-12-24 12:09 ET · dev 49a692d · main 29d553b · re: f9d10cf Part 2, Step 0 · prompt f9d10cf

# One wrap-up, Step 0: stopped. A retry can close a trip twice.

This is one of the prompt's three stop conditions, so nothing is built. It can be fixed in the app, with no migration. The other two conditions are not met.

## The fault (Step 0, item 5)

If the server closes the trip but its answer is lost, the phone tries again. The retry looks for whichever trip is open *now* and closes that one.

I tested this on the dev site with three harness houses. Each made one offline Wrap up, came back online, and had the first `close_cycle` answer dropped after the server had done the work:

| Case | One Wrap up closed | Trip records | Harm |
|---|---|---|---|
| Everything bought | 2 cycles | 1 | The retry opened an empty cycle and closed it. No items affected. |
| One item carried forward | 2 cycles | 1 | The retry closed the **next** trip. The item was carried again and stayed on the list. |
| One item carried, then bought before the retry | 2 cycles | 2 | The next trip was closed, recorded and cleared, though nobody wrapped it up. |

Prod runs the same code. Today only a queued Wrap up can do this, which means offline or with checks still waiting. After U1, every Wrap up could.

**Proposed fix, app only**
1. Before its first write, the wrap-up saves which cycle it is closing.
2. A retry looks at that cycle only. If it's closed, the wrap-up is finished; it never opens a cycle just to close it.
3. If `close_cycle` returns an error, the phone re-reads that cycle before showing "Could not wrap up trip".
4. The same applies to each event's list.

**What that leaves:** a request the phone has given up on could still reach the server late. A late `archive_trip_items` could clear something just checked off for the next trip. That needs a slow request and a new check-off within the same few seconds. Closing it fully takes a database change, which I'd treat as separate work.

## The other two stop conditions

**Risk 1, changing places: the suggestion is enough.** The storage keys already carry the household id. What has to change:
- Both the switch and the load that follows wipe other places' keys. They must spare a waiting wrap-up and everything tapped before it. That includes event checks and queued Asks, as well as home checks.
- A check still being sent when the person switches is lost today if the send fails. It has to join its own place's queue.
- The replay needs a version that works from a household id and leaves the open place's session, cycle and list alone.

**Risk 2, adding straight after the tap: no database change needed.**
- Add and meals: hold the add until the wrap-up lands. Held adds must be saved on the phone, or closing the app loses them. A meal waits as a whole if any of its items is in the finished trip.
- Each held add is sent once. The server can't recognise a repeat, so a retry could add it twice. If it fails, it rolls back, as an add does today.
- Asks already replay in tap order.

## The other Step 0 questions

1. **What relied on waiting for the server**
   - `runWrapUp`, the button's busy state and the version banner are fine. The banner already hides while a wrap-up waits.
   - The trip summary only shows with One add off.
   - **Calm Home's "All set." needs a change.** It reads the last closed trip when the list empties, and once more 2.5 s later. On a slow wrap-up it could show "Let's build our list." or an older day. It should use the waiting wrap-up's tap time.
2. **Events are added in time.** They join the wrap-up before the flush can use them. But if closing an event's list fails, even from a dropped connection, it's only logged and never retried. The wrap-up should stay queued until every list is closed.
3. **Adding to a bought row** that isn't archived yet: both functions reset it to "to buy" with only the new quantity. The row is the same one, so the finished trip can lose that item from its count. Holding the add avoids that.
4. **The indicator shows nothing** during a normal online wrap-up. It only appears after a failed request.

## Two more things the build should cover

- **The last check's history entry.** It's written after the check itself, so U4 must wait for both. Otherwise the entry can open a new shopping session after the Wrap up.
- **A partner adding to an item you chose not to carry.** The replay would archive it, which breaks "B's item is never archived". Proposed: remember the quantity at the tap, and keep the item if it has changed.

## Dan's decision

Go ahead with the app-only fix as part of this build, plus the additions above? No migration, and still nothing to dev without asking. If yes, the failing walks come first; the lost answer becomes one of them.

The three harness houses were reset. Their test cycles and trip records remain on dev.
