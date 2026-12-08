Reported: 2026-12-07 21:40 ET · dev 82ce5ba · main 5bbb4da · re: prod fix set + close-✕ + Wrap up rule · prompt 508c0f0 (interim: Part A waits for tonight's nightly)

# Interim: Parts B and C are on dev; Part A is ready and waiting on the 02:30 nightly

## Part A: the prod fix set (not pushed; no go asked yet)

- **Promotion branch:** `promote/fixset-2026-12-07` at **da5c329**, local only. It is origin/main 5bbb4da plus the nine commits. These are the same commits as the 12:12 throwaway worktree, in the same order, with the same two conflict resolutions.
- **No migrations** are in the set: none of the nine commits touches a `.sql` file. 097 stays dev-only. 4a42cdb's count trigger is inert on prod, so the contributor refresh alone applies.
- **Jest:** 1513/1513 with Ask off, with Ask on, and with Ask and one add on.
- **Close mode on da5c329,** on a local build with prod's flags (Ask on, one add on, Events off), using main's own harness:
  - 36/38 walks passed, including **list-scroll 10/10** and **sheet-frame 42/42 phone + 42/42 desktop**.
  - **meal-confirm-timing:** its first run crashed when worker 1's Chrome dropped its session. Alone, it passes 13/13.
  - **others:** 9/20, and the same 9/20 on **main as it stands (5bbb4da) with main's own harness**. So it isn't from the set. Every failed check is the second member's change never arriving, which points at the second-member Chrome setup on this Mac.
  - Final resets: 4/4 on the rerun. On the first run, worker 1's reset timed out with its Chrome.
- **Run from this Mac:** main's harness predates the Mac support that is on dev. So houselock.js, chrome.js and lib.js were copied from dev into the run's worktree, uncommitted. They are not in the promotion.
- **Next:** read tonight's 02:30 nightly. If list-scroll passes on the Windows desktop, I report Part A in full and ask Dan "Push the fix set to main (prod)?". If it fails, I stop.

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

The full report follows after Part A.
