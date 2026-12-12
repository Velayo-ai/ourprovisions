# SPEC — Events E27: the event list keeps what happened outside it

*Design chat, 2026-12-11 (Dan, from his two-phone dev walk). Status: **ruled, not built.** Folds into `docs/specs/active/SPEC_events.md` as **E27 (rev 11)**. Destination: `docs/specs/active/`. Build after Events reaches prod (recommended; Dan to confirm order).*

## The problem
Event items show on the host household's list (E5 combined view, E23 merged rows, E25 tags). Someone in the host household can buy or remove an event item **from the household's context**: Home, or All, where it may be a merged row. The item then leaves the event's list without the event ever seeing it happen. A guest who added "cranberry sauce" can't tell bought from deleted from lost, so they add it again or bring a second one.

## The rule (E27)
**Events only. Household lists are unchanged. Everything else behaves exactly as today.**

| Where the action happened | Action | Event's list shows |
|---|---|---|
| Event context (the event opened as the place) | buy / check | Today's behaviour: In cart → wrap-up |
| Event context | remove | Today's behaviour: gone (Undo as today) |
| Household context (host's Home or All, incl. a merged row) | buy / check | **Stays, crossed off:** "Got · <first name> · <day>" |
| Household context | remove (incl. the details sheet's Remove, which takes it off every list) | **Stays, struck through:** "Removed · <first name>", with **Restore** (puts it back on the event's list only) |

- **Undo** of the household-context action clears the mark (the row returns to open).
- Marked rows sit in a **"Got / Removed" group at the bottom** of the event's list. They don't count as open items (the E26 card's "<n> on its list" counts open items only).
- Every event member sees the marks, guests included. Names follow E17 (first names only).
- Marks **clear when the event ends** (ended = client-only, as today).
- Offline: the context is recorded **when the action is taken**, not at replay. A queued household-context check or remove makes the mark once it syncs.

## Not in scope
- Home lists.
- Notifications or pushes about these actions.
- Any change to the event-context flow, trips, or wrap-up for the household's own items.

## Step 0 (report on the relay before building)
1. **Where does the context come from?** Can `list_item_events` (event type, actor, household) already tell "checked/removed from the host's context" apart from "from the event's context"? If not, name the smallest addition (e.g. a `via_household_id` on the event row, or a context field on the RPCs).
2. **Does wrap-up erase what the event needs?** When the host's trip checks an event row (merged or lone) and wraps up, what happens to the event's `list_items` row and its contributors (`archive_trip_items`; note that since 080 contributors survive only for ROLLED items)? The event's view must still show a "Got" row after the host's wrap-up.
3. **Smallest shape:** derive the marks from history (a read), or keep a tombstone on the row (columns plus a migration)? Prefer the one that keeps the poll at one call (`get_list_items_for_households`).
4. **RLS:** a guest can read the actor's first name for a mark (E17), and nothing more.
5. **Restore:** which RPC re-adds the item to the event's list only, and does it keep the original "added by"?

## Verification (Incubate mode: this touches data paths and the offline queue, so the **full set** runs)
- Jest: the truth table above, Undo, Restore, the end-of-event clear, and the count on the E26 card.
- Walks (both views): the host buys a merged row in All → the guest's event list shows "Got · <name>"; the host removes from the details sheet → the guest sees "Removed · <name>", Restores it, and it reappears on the event's list only; the same actions inside the event context → today's behaviour; offline household-context check → the mark after reconnect; host wrap-up → the "Got" row survives.
- Dan's phone walk with two phones.
