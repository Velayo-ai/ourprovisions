Reported: 2026-12-07 21:47 ET · dev 82ce5ba · main 5bbb4da · re: prod fix set + close-✕ + Wrap up rule · prompt 508c0f0

# Prod fix set on a branch for the desktop's close mode; the close-✕ and the Wrap up rule are on dev

## Part A: the prod fix set (pushed as a branch, not main; no go asked)

- **Promotion branch:** `promote/fixset-2026-12-07` at **da5c329**, **pushed to origin as a branch** at Dan's ask, so the desktop can run close mode on it tomorrow with its own harness. main is untouched at 5bbb4da. Nothing is in production. It is origin/main 5bbb4da plus the nine commits. These are the same commits as the 12:12 throwaway worktree, in the same order, with the same two conflict resolutions.
- **No migrations** are in the set: none of the nine commits touches a `.sql` file. 097 stays dev-only. 4a42cdb's count trigger is inert on prod, so the contributor refresh alone applies.
- **Jest:** 1513/1513 with Ask off, with Ask on, and with Ask and one add on.
- **Close mode on da5c329,** on a local build with prod's flags (Ask on, one add on, Events off), using main's own harness:
  - 36/38 walks passed, including **list-scroll 10/10** and **sheet-frame 42/42 phone + 42/42 desktop**.
  - **meal-confirm-timing:** its first run crashed when worker 1's Chrome dropped its session. Alone, it passes 13/13.
  - **others:** 9/20, and the same 9/20 on **main as it stands (5bbb4da) with main's own harness**. So it isn't from the set. Every failed check is the second member's change never arriving, which points at the second-member Chrome setup on this Mac.
  - Final resets: 4/4 on the rerun. On the first run, worker 1's reset timed out with its Chrome.
- **Run from this Mac:** main's harness predates the Mac support that is on dev. So houselock.js, chrome.js and lib.js were copied from dev into the run's worktree, uncommitted. They are not in the promotion.
- **Not done (by Dan's change of plan):**
  - Tonight's nightly wasn't read; I stopped my watch for it.
  - The deployed-build checks weren't run.
  - The prod go wasn't asked, and the rollback target wasn't recorded.
  - These fall to the desktop's run and a later go: "Push the fix set to main (prod)?". Before the push: note the current Production deployment id for Instant Rollback, then push main, then confirm the new bundle and smoke-check prod read-only.
- **The desktop's run:** it can use main's own harness there (Windows), with no copied files. The 9/20 in `others` is worth watching there: if it passes on the desktop, it is this Mac's second-member setup.

## Part B: the close-✕ standard (efd1319, on dev)

The ✕ (SheetClose, top-right, 44 px, aria-label "Close") was added to the four places without one:
- **Places** (the household manager)
- **the Velayo app menu**
- **Delete Ask** confirmation
- **Delete category** confirmation

Not changed, flagged for a design call:
- **Edit place / Edit event:** Cancel · title · Save, with Save holding the top-right.
- **The + Add picker:** its Done pill is the close.
- **Choose an aisle:** a ✕ would take focus and drop the keyboard mid-add.
- **The Ask run:** hold-to-close by design.
- **The photo viewer:** has its own × top-right.
- **The host-change confirm:** inline in Edit event, not a modal.

Every other sheet already had SheetClose.

**sheet-frame:** Places now checks for its ✕. Every sheet with a ✕ is closed with it and checked for no leftover scroll lock. It joins the **next** prod set.

## Part C: Wrap up closes only the lists shopped on this trip (b17d041, on dev; Dan: yes)

- From All, an event's list closes only if it had a check-off on the trip. Otherwise it is left exactly as it was.
- Home and an event's pill are unchanged.
- The offline Wrap up follows the same rule. A check made offline is already "bought" on the phone, so the queued Wrap up carries only the shopped events.
- **household-events-walk:**
  - The both-lists trip closes both lists, as before.
  - The new home-only trip closes the house's trip and leaves the event's cycle open and its item unchecked and in place. On the old behaviour this check would fail.
  - 82ce5ba fixes the step: the sheet's confirm button reads "Close & clear", not "Wrap up".

## Close mode on dev 82ce5ba, and the preview

| Run | Result |
|---|---|
| Jest, Ask off and Ask on | 1561/1561 each |
| Flag-off full set, both views (on b17d041) | 26/26 |
| events-walk, phone and desktop | 51/51 each |
| household-events-walk, phone and desktop | 68/68 each |
| list-scroll, events build | 18/18 |

The app code is the same from b17d041 to 82ce5ba; 82ce5ba changes only household-events-walk.

Pushed with Dan's OK (9cab7c7..82ce5ba). The preview serves 82ce5ba (`main.3dec5a56.js`), and the same five event walks passed there.

## Dan's phone checks

**Dev preview (82ce5ba):**
- The ✕ on Places, the app menu, and the Delete Ask / Delete category confirmations.
- A weekly shop on All that checks only home items, then Wrap up: the event's list is left exactly as it was, unchecked and in place.
- Check both a home item and an event item, then Wrap up: both lists close.

**Prod**, once the set is promoted: no welcome card; sheets ride above the keyboard; the List scrolls after + Add and after place switches; the Account footer is centred.

**Clean-up:**
- Throwaway worktrees in the scratchpad: `cp-main`, `promote` (it holds the three copied harness files, uncommitted) and `main-base`.
- The local branch `backup/pre-reorder-15d6e96`.
- They can go whenever.

Report and stop.
