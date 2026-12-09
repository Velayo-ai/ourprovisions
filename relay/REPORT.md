Reported: 2026-12-09 07:37 ET · dev 8775335 · main da5c329 · re: check-off jump · prompt f4aa7ff

# A check-off keeps the List still: on dev (8775335). Reproduced in WebKit and Chrome, fixed, proved on prod's bundle and the fix

## Commits (dev c18d683 → 8775335, pushed on Dan's yes; main da5c329 untouched)

| sha | what |
|---|---|
| 3bbb712 | The fix (all users): the toast nudge only for a tray head the toast covers; `lib/keepPlace` for the store card |
| 1fca329 | Harness: the checkoff-jump walk (Playwright WebKit iPhone 15, and the desktop view in Chrome), walkmap; Playwright added |
| 8775335 | Harness: `others` pins the pair's active place to the walk's house (see Close mode) |

- **Preview:** dpl_G66zyLcbJaFG6mMgsmXsD3kw4Fhr.
- **Served bundle:** dev.ourprovisions.velayo.ai serves `main.6d38d04d.js`. It carries `8775335`, `op-one-add:on`, `op-events:on`, `op-where-bar:on`, and the new guard (minified `n.top>=r.bottom`).
- **Prod:** not touched. This fix joins the next prod set together with cc78f57 (land at the top).

## §1 Reproduced (the da5c329 prod bundle, built locally with prod's flags)

**Setup:**
- Playwright WebKit with the iPhone 15 profile (393×659), and Chrome.
- About 42 rows on the List, scrolled to the middle.
- `scrollY`, the row's top and the row above's top sampled every 50 ms for 5 s, with the poll landing and with it held back.

| engine | mode | jump on a check-off (px) |
|---|---|---|
| WebKit | poll | 1,359 · 1,326 |
| WebKit | no poll (poll responses held back) | 1,292 · 1,259 · 1,225 |
| Chrome | both | about 1,065 – 1,166 |

- The jump is a smooth glide to the bottom of the page, beginning within about 250 ms of the tap.
- It carries the checked row off the top of the screen mid-hold. That is the "row vanished" Dan saw.
- It happens on every check-off once the In cart tray exists. It never happens on the trip's first check-off, when no tray exists yet. That is why the earlier header-top walk, which only checks one off, passed.

## §2 Suspects, with numbers

- **(a) Polls / refresh: OUT.** The same jump with the poll held back: 1,225–1,292 px with no poll versus 1,326–1,359 with one.
- **(b) The held row dropped early: OUT.** The row held about 3.26 s, struck through, in every trial, before and after the fix. It only looked gone because it had scrolled off the top.
- **(c) A layout shift above the List: IN, but the smaller cause.** The trip's first check-off brings "Where are you shopping?" (`.store-prompt`, 160 px) in above the List.
  - A browser without scroll anchoring pushes everything down by 160 px.
  - Playwright's WebKit and Chrome both anchor, so I forced `overflow-anchor:none` to measure it: 160 px of row drift on da5c329.
  - Whether Dan's iOS Safari anchors this case wasn't measurable here, so the fix covers it either way.
- **(d) The scroll lock / landTop(): OUT.** Neither runs on a check-off. With the fix, the drift is 0 with both untouched.
- **The main cause (not on the list):** one add's toast clearance. The effect that stops the Undo toast from covering the In cart tray's head scrolled by `head.bottom + 8 − toast.top`. It ran even when the head was off screen below the toast, so the List scrolled about 1,100–1,360 px down to the tray.

## §3 The fix (3bbb712, all users, no landTop)

- **Toast clearance:** it now nudges only a head the toast actually covers (`if (headR.top >= toastR.bottom) return;`). A head below the screen is left alone.
- **Store card:** `keepPlaceAbove()` runs in a layout effect, before paint, when the card mounts.
  - If the card landed above the viewport and the browser didn't anchor, it scrolls the window (or the desktop column) by the exact push.
  - It measures the next sibling's top with and without the card, which covers collapsed margins (the first version overcounted by 6 px).
  - It does nothing if the browser already moved.
- The row keeps its full hold under the toast and then moves into In cart. The only movement left is the rows below closing the gap.
- **Jest:** 1570/1570 on all six flag mixes. New tests: `keepPlace.test.js` (6); the `oneAdd.test.js` source pin now includes the new guard.

**Measured on the fix:**
- WebKit 20/20 trials, 0 px.
- The first check-off without anchoring: 0 px of row drift in WebKit (anchoring on and off) and in Chrome.

## §4 The proof: the checkoff-jump walk

Each trial checks off a row in the middle of the List. A trial passes only if:
- the checked row stays within 8 px on screen through its whole hold (all 5 s in undo mode);
- the row above stays within 8 px for 5 s;
- the hold lasts at least 2.8 s;
- in undo mode, the row comes back unchecked.

Modes: poll, no poll, and Undo at 1 s. The first trial is the trip's first check-off, with anchoring off.

| bundle | WebKit phone | Chrome desktop (the column) |
|---|---|---|
| da5c329 (prod) | **0/6 FAIL** | **0/6 FAIL** |
| fix | 6/6 PASS | 6/6 PASS |
| fix, Undo mode | 3/3 | 3/3 |
| **dev preview 8775335** | **15/15 PASS** | **15/15 PASS** |

- Mapped in walkmap.json: every full set, the SHEETS group and the CHECK group, all three builds, both views (phone = WebKit, desktop = Chrome).
- **Once per machine:** `node node_modules/playwright/cli.js install webkit` (in the README).
- **The nightly clone was missing Playwright, now fixed (local to this machine, nothing pushed).**
  - What was wrong: `tools/harness/package-lock.json` is gitignored, so the nightly's "lockfiles changed → npm ci" step can never see a new harness dependency, and tonight's full set would have failed checkoff-jump with a missing module.
  - What I did: installed playwright@1.65.2 in `op-nightly/tools/harness` (`--ignore-scripts`, the nightly's convention) and confirmed WebKit launches from there.
  - **Follow-up:** while that lock stays ignored, every new harness dependency needs the same hand install. Tracking the lock would close the gap. That's Dan's call.

## Close mode (1fca329; local builds; both views; the house lock held)

| build | walks | Jest |
|---|---|---|
| flag-off | 30/30 PASS | 1570/1570 (Ask off and on) |
| events | 9/9 PASS | 1570/1570 (events off and on) |
| one-add | 41/42 at first; **42/42 with the labelled `others` rerun** | 1570/1570 (one add off and on) |

- checkoff-jump passed 15/15 in both views on every build.
- **`others`, labelled rerun, a harness fault and not the fix:** it failed 9/20 on one add (twice, the second time a pair sign-in rerun).
  - The cause: harness user A2 is a member of Harness A and has also owned "My Household" since 2026-12-07. household-events-walk removes and re-adds A2, so A2's app kept My Household as its active place, and A2's edits never reached Harness A.
  - Fix 8775335: `openPair` sets the pair's remembered place to the walk's house and reloads when it differs. The rerun on the same 1fca329 one-add bundle passed 20/20, and its log shows the reset fired.
  - Jest after the change: 1570/1570.

## Migration 092: a correction

- **092 has been on prod since 2026-12-06** (the security fix).
- The c18d683 report's "prod is at 091, next 092" was **wrong**.
- **The next prod set must not re-apply 092.** Prod lacks only **093–097**.
- **How this was checked:** prod's read-only role can't see the migrations ledger (`list_migrations` returns []), so I checked by objects on prod:
  - the list_item_contributors SELECT policy is household-scoped (092 present);
  - create_event / can_host_event / set_event_combined_view / get_contributor_names are absent;
  - get_household_member_profiles is the old version without `via_host` (094 absent).

## For Dan's phone (only what needs real iOS)

On dev, in a shop, scroll part way down a long List and check items off one after another:
- the List should stay still;
- each row should stay struck through under the Undo toast for its hold, then move into In cart, with the rows below closing the gap.

Check the first item of a fresh trip too, when "Where are you shopping?" appears: the List shouldn't jump.

Stopped here: nothing to main or prod, no SESSION END.
