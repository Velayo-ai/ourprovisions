Reported: 2026-12-07 02:20 ET · dev 9510aa0 · main 5bbb4da · re: scroll fix + E22 + member list · prompt ed35698

# Scroll fix + E22 + the member list: done on dev

The scroll-lock fix is on origin/dev and the dev preview, and it passes close mode and the preview walks.

- **origin/dev = 9510aa0:** 27d2889 (the fix) + 9510aa0 (a list-scroll walk fix).
- **One local commit, not pushed:** bb0a05a, a tests-only lint fix (below). It's waiting for Dan's OK.
- Prod and main are untouched.

## Part 1: the List stopped scrolling (urgent)

**The cause** was page scroll locks that didn't count each other. It wasn't the keyboard lift (360d7f7), which already skips the + Add picker: the picker is `.ask-search`, its own keyboard layer.

1. On a place you haven't visited (a new event), the first adds with + Add make the list non-empty, which opens the new-member welcome card over the open picker.
2. Each lock saved the inline overflow when it opened and put it back when it closed. The welcome's lock saved the picker's "hidden".
3. Done released the picker first. The place switch then closed the welcome, which put the stale "hidden" back.
4. Body and the list column stayed `overflow: hidden` until the app was reopened.

Events make new places common, which is why it showed on dev and not on prod.

**The fix** (27d2889, all users, no flag):
- `useScrollLock` keeps one count per element. The first lock saves the inline overflow (and the column's scrollTop), and only the last release restores it, in any order and on any unmount path.
- The live count is on `<html data-op-scroll-locks>`, which the walks read.
- The load splash's own body lock goes through the counter.
- `useKeyboardLift` drops a lifted sheet that unmounted with its field focused, since no focusout comes then.
- `--op-vv-h` is removed whenever the keyboard closes or the field blurs.

**Before and after:**

| Check | 20a995b (before) | Fix |
|---|---|---|
| New walk `list-scroll` (phone, events build) | 15/18 | 18/18 |
| Event → + Add → Done → back home | List moves 0px; body + column left "hidden" | List moves ~300px; 0 locks |

The two other "before" failures happen only because the old build doesn't publish the lock count.

`list-scroll` uses a real touch drag (CDP `synthesizeScrollGesture`) after each step:
- the + Add picker: no keyboard; search focused with the keyboard up; keyboard down first; type + return
- Places
- + Create new place and Edit place, each closed with its field focused and the keyboard up
- Account, closed with the name field focused
- View & filter (on a flag-off build, Browse's Filters)
- home ↔ event switches, including + Add during an event's load

After each step it checks: the List moves, the lock count is 0, body and column have no inline overflow, and no lift styles remain.

`sheet-frame` (phone) now also closes every sheet, focused with the keyboard up where it has a field, and checks nothing is left locked. Jest adds six overlap tests: out of order, in order, unmount, splash + sheet, idempotent release, and scrollTop from the first lock.

## Close mode on 9510aa0 (dev's head)

| Run | Result |
|---|---|
| Jest, Ask off and Ask on | 1567/1567 each |
| Flag-off full set, both views (26 walks) | 26/26 PASS, 11.4 min; sheet-frame 42/42 per view, list-scroll 10/10 |
| events-walk, phone and desktop | 48/48 each |
| household-events-walk, phone and desktop | 62/62 each |
| list-scroll (events build) | 18/18 |

That covers the flag-off full set plus the events set (5/5).

The first close-mode run, on 15d6e96, read list-scroll 9/10 on flag-off. That was the walk's opener: a flag-off List has no View & filter. 9510aa0 opens Browse's Filters instead.

The fix's sha changed from 15d6e96 to 27d2889 when the SESSION END docs (7c2bd2c) were pushed alone underneath it. It's the same patch (patch-id `a797d46f…`), and 15d6e96 is kept on the local branch `backup/pre-reorder-15d6e96`.

## Pushed, and checked on the preview

- **Pushed:** 7c2bd2c..9510aa0 to dev, on Dan's OK.
- **Preview:** dev.ourprovisions.velayo.ai serves 9510aa0 (`main.f1da36ad.js`) about 60 s after the push.
- **Walks on the preview (events build, remote):** 5/5.
  - events-walk 48/48, phone and desktop
  - household-events-walk 62/62, phone and desktop
  - list-scroll 18/18

## Parts 2 and 3: done under prompt d02c541

Both were already done and reported under d02c541; they're unchanged here.

- **E22 (096) — dev 7d58a6d:** `households.combined_view` is auto / always / never (default auto) and locked like the other event columns. `set_event_combined_view` is for host members only; a guest gets 42501.
  - **096 read-backs on dev**, applied through the CLI: the lock function md5 `8ab09ffa…` and the setter md5 `bb5e40bb…` match the file, the ACLs match exactly, and the fixtures pass 19/19.
- **The member list catches up — dev 4a42cdb (all users, no flag):** the open place's members refresh when a list poll names a contributor this phone doesn't know (once per 10 s per place), and when the presence read's `member_count` disagrees with the members held (once per new count).
  - **097 — dev 9d477e4:** `get_contributor_names` md5 `44334771…` and `get_my_households` md5 `cdfd20e8…` match the files, the ACLs match exactly, and the fixtures pass 15/15.
- **Walks:** household-events-walk (dev 20a995b) covers the six E22 cases and the member catch-up: a join and add shows "2 aboard" plus "Added by…" in 3.5 s, and a leave shows "1 aboard" with "Added by" kept. It ran 62/62 in both views locally and on the preview, above.

## The cherry-pick list for main

Tried in a throwaway worktree on origin/main 5bbb4da:

| Commit | On main |
|---|---|
| 360d7f7 (keyboard lift) | clean |
| 15d6e96 = 27d2889 (scroll locks) | `walkmap.json` conflict only, resolved without the events build (list-scroll on one-add + flag-off) |
| 9021d56 (removal → switched promptly) | clean |
| 4a42cdb (member catch-up), ported | without `events.js` / `events.test.js` (not on main) and with main's featureFlags import line; household-events-walk taken off its walkmap rule |

The resulting tree passes Jest 1519/1519 (93 suites). It has not had close mode on main yet.

On prod, `member_count` isn't in `get_my_households` (097 is dev-only), so the count trigger is inert there and the contributor refresh alone stands. Promote all four together, never 360d7f7 without the scroll-lock fix. The 9510aa0 walk fix and bb0a05a can ride along (harness and tests only).

## Waiting for Dan

- **bb0a05a (local, not pushed):** tests only. 27d2889's new overlap tests had 10 lint errors (testing-library/render-result-naming-convention), now fixed by destructuring `renderHook`'s result; Jest 10/10. Test files aren't in the build, so the deploy wasn't affected. Push on Dan's OK.
- **Harness slip (no effect on results):** while the preview walks ran, a stray `git checkout` of mine put this folder on 7c2bd2c, detached, for a few minutes. The working tree was clean, so nothing was lost, and it's back on `dev` 9510aa0. The preview results stand: events-walk and household-events-walk are identical on both trees, and list-scroll doesn't exist on 7c2bd2c, so its 18/18 ran the current file.

## Dan's phone checks (dev preview, home-screen app)

1. **Add with + Add, then scroll the List.** Also do it on an event you haven't visited: add its first items, tap Done, switch home, and scroll.
2. **Switch places and events in Places, then scroll** (with + Add or Places opened just before).
3. **Profile name editing:** the field sits above the keyboard in the home-screen app, Safari and Chrome.
4. **Christmas Eve 2026 → Edit event → "Show on <host>'s list":** Always (the pill shows at once), Automatically (items, or 2 weeks before), Never (the pill goes).
5. **A second phone joins Golf Weekend while yours is open:** "2 aboard" and their "Added by <first name>" catch up without a reload, and stay after they leave.

Report and stop.
