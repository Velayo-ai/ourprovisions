Reported: 2026-12-09 18:15 ET · dev 37b2f55 · main 79a8701 · re: E23 + E25 · prompt 712506b, part 2

# E23 merged rows + E25 who added it: on dev (37b2f55), Events flag only

## Commits (dev 8775335 → 37b2f55, pushed on Dan's yes; main and prod untouched)

| sha | what |
|---|---|
| 692647f | Harness: two walks see the bar (from Part 1; already on main as 79a8701) |
| a0c8b45 | The app: E23 + E25 (`lib/mergedRows` + Jest, App.js, `adjustEventQty` in useProvisions). No migration |
| 37b2f55 | Harness: household-events-walk proves E23 + E25 with three sessions; walkmap |

- **Preview:** dpl_DAvgMzHSRD5kbzVrCnnpbmfZBtY4, READY. dev.ourprovisions.velayo.ai serves `main.4d6a8125.js`.
- **Markers:** `37b2f55`, `op-events:on`, `op-one-add:on`, `op-ask:on`, `op-where-bar:on`, and the new code (`op-split-plus`, `data-row-details`, `get_contributor_names`).
- **Flag off is today's app.** The merging, the details sheet, the names read and the first-name rule all sit behind EVENTS_ENABLED.
  - The merged groups exist only when there are event rows in All.
  - `openEvent` is null with the flag off.
  - Proved by the flag-off and one-add full sets (below).

## What it does
- **Matching (E23), exact only.** Two rows merge on the same `catalog_item_id`, or on names equal after lower-casing and trimming/collapsing spaces. Apple ≠ Apples.
  - The rule is a pure function, `lib/mergedRows.mergeGroups`, with 13 Jest tests: same id; an event's copy of a custom item; case and spaces; Apple/Apples; three lists; two events with no home row; a duplicate on one list; a chain; a stable id; the lists line; checked only when every part is.
- **The merged row** shows the name, ×total, the teal event flag(s), and the second line "Madbury + Christmas Eve".
  - Its id is synthetic (`m:<part ids>`), used only by the hold, the Undo and `checked`.
  - It never reaches the server: each part stays its own row on its own household_id.
- **Check / uncheck.** One tap writes each part on its own path: the home part through the home check, an event part through the event check. Uncheck (from In cart) unchecks both. The row shows checked only when every part is, so it's never half-checked.
- **Details.** A tap (or Enter) on a merged row opens "Item details":
  - one line per list ("Madbury ×1", "Christmas Eve ×2"), each with its own −/+;
  - each stepper changes only its own row. Home goes through `adjustQty`; an event part goes through the new `adjustEventQty` → `adjust_list_item_quantity` on the event's household_id (optimistic, reverted on error);
  - the merged row shows the new total at once.
  - **No quick +/− on the row itself.** A swipe on a merged row opens its details instead of removing.
- **E25, who added it:**
  - On the host's list, an event row's second line names the event instead of "Added by".
  - The details say "Added by <first name> · <event>" ("you" for your own). A merged row shows each list's adder: the home part keeps its "Added by …" line.
  - First names come from `get_contributor_names` (097), read once per event per set of adders.
  - **On the event's own list, every adder is a first name**, for host members and guests alike. Before this, a host member saw full names there ("Harness A2").
  - **The event pill's teal tag is gone.** On the pill every row is the event's.
- **Unchanged:** Home, the event pill's rows (other than the tag), and wrap up from All (it rolls forward by name, as today).

## Offline: the proposed shape, proved
- **A merged check is two queue entries:**
  - one in the home check queue (`op_check_queue:<house>`), keyed by the home row's id;
  - one in the event queue (`op_event_checks:<event>`), keyed by the event row's id.
- Each replays on its own, with the same idempotent paths as a single row's check. The synthetic id is never queued.
- **The walk, offline:** one tap on the merged row puts exactly one entry in each queue, and neither row is on the server.
- **Back online:** both rows land bought, each on its own household_id, with exactly one `checked` event per row in `list_item_events` (no double replay).

## Proved
- **Jest:** 1583/1583, events off and on.
- **Close mode** (local builds of 37b2f55, the bar on as on dev Preview, both views, 4 workers): **events 9/9** walks, **one add 42/42**, **flag off 30/30**. No reruns.

| events build walk | result |
|---|---|
| household-events-walk (both views) | 84/84 |
| events-walk (both views) | 52/52 |
| header-top | 23/23 phone, 24/24 desktop |
| checkoff-jump (both views) | 15/15 |
| list-scroll | 18/18 |

- **On the preview (37b2f55):** household-events-walk 84/84 and events-walk 52/52, both views.
- **household-events-walk's new E23 + E25 section** (three sessions: A at the house, A2 a host member, Gwen a fresh guest):
  - one merged Apples ×3 across another catalog row in another case;
  - Apple kept apart, and the same catalog item merged;
  - Home and the pill unchanged, the pill with no tag;
  - the check and uncheck on both household_ids;
  - the split steppers;
  - "Added by Gwen · <event>";
  - the event's own list read by A and by the guest ("Added by Gwen", "Added by Harness", never "Harness A2", "you" for your own);
  - the offline pair.

**Labelled reruns while building, before the commits (household-events-walk on the events build):**
1. **79/84.** Three causes:
   - **App: the steppers.** After a + on a merged row's house part, the − stayed disabled until the next poll, because the part read the server number. It now reads the live number, as Browse's steppers do (`qtyFor`).
   - **App: full names.** The event's own list showed full names to host members. It now shows first names.
   - **Walk: the guest had no name.** The fresh guest had no name at all (dev Clerk doesn't require one), so "Added by someone". The walk now names it "Gwen Guest" at sign-up, as a person signs up with a name. The app's own Clerk name sync wrote it to `users.full_name`.
2. **83/84, twice. Walk.** A row's text runs into its "NEW" badge ("Added by GwenNEW"), so the walk's word-boundary match failed. It now matches a name up to a non-lowercase letter, and also proves the full name never shows.
3. **84/84** in both views. The same result in close mode and on the preview.

## Decisions I made (say if any should change)
1. **The steppers never go below 1.** Taking an item off one list is that list's own remove, from its own pill. That way a stray tap in the details can't drop a list's row.
2. **On the event's own list, your own rows say "Added by you"**, as the home list does today.
3. **A two-adder row on the event's list reads "Added by Gwen & you"** (the existing joiner).
4. **A nameless adder reads "Added by someone".** Real accounts have a name. The walk's guest had none until the walk gave it one.
5. **No migration.** Everything rides on 097 (`get_contributor_names`) and the existing `adjust_list_item_quantity`, whose membership guard already lets a host member write the event's rows.

## Dan's phone walk (dev.ourprovisions.velayo.ai, hard refresh first; Madbury_Dev + Christmas Eve, a second phone as the guest)
1. **Set-up.** Madbury_Dev puts Apples ×1 on its own list. The guest phone, on Christmas Eve, adds "apples" ×2 (any case) and "Apple" ×1.
2. **Madbury_Dev, List → All:**
   - one row "Apples ×3", teal "Christmas Eve" flag, "Madbury_Dev + Christmas Eve" under it;
   - "Apple" is its own row, with "Christmas Eve" as its second line (no "Added by").
3. **Tap the Apples check once.** It holds, then goes to In cart.
   - The guest phone's Christmas Eve list shows apples checked too.
   - Uncheck it in In cart: it comes back as the one row ×3 on both phones.
4. **Tap the Apples row (not the check). The details:**
   - "Madbury_Dev ×1" with "Added by you", and "Christmas Eve ×2" with "Added by <guest's first name> · Christmas Eve", each with −/+;
   - + on Christmas Eve: the merged row reads ×4, and the guest sees ×3;
   - + then − on Madbury_Dev: back to 1, with the guest's list untouched.
5. **Tap "Apple".** "Added by <guest> · Christmas Eve", with no steppers.
6. **Home pill:** only Madbury_Dev's rows, no flags. **Christmas Eve pill:** its own rows, with no teal tag on any.
7. **Open Christmas Eve itself** (Places). Every row reads "Added by <first name>":
   - the guest's rows by their first name;
   - yours as "you", or "<guest> & you" where both added.
   - **On the guest phone:** Madbury_Dev members by first name only, and its own rows "Added by you".
8. **Optional, offline.** Airplane mode on Madbury_Dev, check the merged Apples, airplane mode off. Both lists land checked once.

Report and stop. No SESSION END.
