Reported: 2026-12-02 03:25 ET · dev ca36ad6 · main 138f93c · re: Prompt "Clear the one-add prod blockers, polish batch, nightly run" (local handoff/PROMPT.md, 2026-12-01 21:38; plus Dan's mid-round asks: every tap counts, wrap-up in two motions) · prompt local:43fa69b

# One add's prod blockers, the polish batch, the run policy, the nightly run — close mode

**Heads** (`git ls-remote`):

| | before | after |
|---|---|---|
| exp/one-add | ef372f2 | e19aac6 |
| dev | 034489b | ca36ad6 |
| main | 138f93c | 138f93c (unmoved) |
| relay | d3d73cb | this commit |

- dev = exp minus dd8fef3 (the exp-only bundle-marker commit), as before.
- Harness-first order: the harness and docs went to dev first (294b143), and the app fixes went once exp was green.
- Nothing went to main or prod: no prod migration, no Vercel env change.
- The only DB write was on **dev**: `harness.house_lock` (Part D).

## Status: one add's prod blockers

- **The shop-burst "Undo all" miss is FIXED** (A1, below). shop-burst and undo-loop pass in both views in every full set this round.
- The prod hotfix stays as confirmed by you on desktop.
- The promotion itself is the next prompt, on your "go".

## Close mode — the full set, both views, on the final app code

**Jest:**
- exp 7832f3d: one add off and one add on, **1494/1494 each**.
- dev 4de3e6d: Ask off, Ask on, and Ask + one add on, **1494/1494 each**.
- Everything after those two heads is harness-only (Jest only by the policy):
  - exp 7832f3d..e19aac6;
  - dev 4de3e6d..ca36ad6.

**The one-add full set** (36 walks, both views, 4 workers):

| Build | Result | Time | Notes |
|---|---|---|---|
| exp preview 7832f3d | **36/36 PASS** | 13.3 min | no retry, no SLOW |
| dev preview 4de3e6d | **36/36 PASS** | 13.8 min | no retry |
| nightly, the exp preview | **36/36 PASS** | 14.8 min | the preview was still on 7832f3d's app build (harness-only pushes since) |

- The final read-back was clean on all four houses each time.

| walk | exp 7832f3d | dev 4de3e6d |
|---|---|---|
| rail-desktop | 12/12 | 12/12 |
| rail-swipe | 10/10 | 10/10 |
| view-filter | 18/18 | 18/18 |
| home-card | 16/16 | 16/16 |
| landscape-tip · phone | 12/12 | 12/12 |
| landscape-tip · desktop | 3/3 | 3/3 |
| search-rank | 17/17 | 17/17 |
| return-add | 20/20 | 20/20 |
| meal-auto-add | 31/31 | 31/31 |
| feeder-rail | 17/17 | 17/17 |
| done-count | 7/7 | 7/7 |
| week-card | 6/6 | 6/6 |
| new-meal | 14/14 | 14/14 |
| meal-sections | 15/15 | 15/15 |
| rail-rule | 12/12 | 12/12 |
| results-titles | 9/9 | 9/9 |
| one-add | 35/35 | 35/35 |
| toasts | 14/14 | 14/14 |
| others | 20/20 | 20/20 |
| wagon · phone | ALL | ALL |
| ask-offline · phone | 31/31 | 31/31 |
| sync-order | 9/9 | 9/9 |
| shop-burst · phone | ALL | ALL |
| undo-loop · phone | ALL | ALL |
| idle-tap | 5/5 | 5/5 |
| cold-shop | 4/4 | 4/4 |
| picker-frame · phone | 8/8 | 8/8 |
| sheet-frame · phone | 21/21 | 21/21 |
| wagon · desktop | ALL | ALL |
| ask-offline · desktop | 31/31 | 31/31 |
| shop-burst · desktop | ALL | ALL |
| undo-loop · desktop | ALL | ALL |
| picker-frame · desktop | 4/4 | 4/4 |
| sheet-frame · desktop | 42/42 | 42/42 |
| polish · phone | 17/17 | 17/17 |
| polish · desktop | 17/17 | 17/17 |

**The earlier full sets this round, and what they caught.** Each failure was fixed and re-run. None was retried away.

| Build | Result | What failed | Fix |
|---|---|---|---|
| exp 9943eeb | 34/36 | done-count, meal-sections | stale walk waits / B4 assertions |
| dev 0d44ff1 | 35/36 | toasts | Done's glow missed a late row (app fix) |
| exp 693690b | 34/36 | polish | the walk counted the meals feeder's hidden dialog |
| dev 19d6ffa | 36/36 | — | — |
| exp 5624b4e | 35/36 | toasts | the feeder's rows were still loading |
| dev 2fa3089 | 35/36 | sync-order | a removal made mid-read came back for one read (app fix, 7179d7d) |
| exp 7832f3d | 36/36 | — | — |
| dev 4de3e6d | 36/36 | — | — |

- Preview SSL blips on a reset were retried once each, labelled infra.
- **SLOW notes:** notes only, never a FAIL.
  - meal-auto-add's "Added" toast: 5.2 s (baseline 0.5 s), once under load.
  - one-list-walk: L321 0.6 s (baseline 0.1 s).

## Part A — blockers

### A1 — sync ordering: one root, one rule

The rule: **a pending local change is never overwritten by a server snapshot, or a request, older than it.**

**1. A removed item came back for ~20 s (your phone in a car).**
- *Root cause:* the List's swipe-remove took the row off the screen only, and didn't guard it from the poll. Every list read sent before the slow delete landed carried the row and put it back. On a weak signal that lasts as long as the delete takes. Wrap up appeared the moment the last read caught up.
- *Fix:* the removal holds the row off (`lib/removeHolds`) until a read **sent after** the removal settled says otherwise. The same rule covers:
  - the feeder's or Browse's − to 0;
  - landscape's remove.
- *Edge cases:*
  - **A lost answer on a weak signal:** the next read decides; the app never guesses.
  - **The server refused, or the phone is offline** (the known gap): the row comes back, as before.
- *Two more holes the walks found, now closed:*
  - With no row, the reader fell back to a stale `pre:` number (0632324).
  - A removal made while a read was mid-flight was put back by that read (7179d7d).

**2. The shop-burst "Undo all" miss.**
- *Root cause:* a newer tap **aborted** the check in flight and sent the Undo beside it. An aborted fetch can still reach the server *after* the Undo, so the late check landed on top: bought on the server, unchecked on screen.
- *Fix:* a row's writes are serialized, never aborted (`lib/checkWrites`). The screen still shows the newest intent at once.

**3. qty-burst counting backwards (4→0→1→5).**
- *Root cause:* a row id first revealed mid-burst (by a read, or by the first answer) showed the snapshot's number, or a 0 left on that id by an earlier removal.
- *Fix:* the id joins the burst and shows the burst's number.

**4. Dropped taps (your ask).**
- *Root cause:* the feeder's `once()` guard dropped any tap on a row whose last change was still out. Five quick taps on a slow signal landed as 2.
- *Fix:* every tap now goes to `adjustQty`, which shows it at once and sends the summed delta (one request out per item). There was no real reason to throttle.

**The walk that proves it: `sync-order`** (new; slow network, 300 ms each way at 750 kbps).

| Part | What it does | What must hold |
|---|---|---|
| car | Add 6, check 4, remove 2 (one swipe, one feeder −), each delete held 6 s on the wire | A removed item leaves within 1.5 s and never comes back (sampled every 50 ms); All done shows only with nothing unchecked; the server agrees |
| late | A check, its Undo while the check is still on the wire, then the check's request replayed late | The server keeps the Undo |
| revive | Step an item to 0, then 5 quick taps on + | 1→2→3→4→5, never down, 5 on screen and on the server |

- **Before (the old exp build):** car and late both failed.
  - *car:* the swiped row was gone at 0.75 s and back at 2.7 s. The row stepped to 0 stayed 6.9 s.
  - *late:* the server ended **bought**.
  - *revive:* only 2 of the 5 taps landed.
- **Now:** 9/9 in every full set.
- qty-burst passes 20/20 under 4-worker load, and qty-race shows 0 losses in 80 rounds.

### A2 — another member's add arrived unmarked (3/3)

- *Root cause:* `list_items.added_by` is set once, when the row is first created, and never moves. A re-add **revives** the soft-deleted row, so another member's add of an item this person once added reads as "mine": no glow, no "Added by". On dev, Harness A's Bananas row has `added_by` = Harness A, and A2 revives it on every run.
- *Fix:* the row's adder is the newest `list_item_contributors` entry (the ledger is cleared on removal and written on each add). `added_by` is used only when the ledger is empty.
- *Proof:* others 20/20, with the real pair (A2 in its own Chrome).

### A3 — stale flag-off walks

All five are updated to the current UI:
- **see-walk, app-wide:** the Ask pill opens the run itself; the wagon sends the picks; Give it back is a hold; the tab is LIST.
- **version-walk:** finds an ask under "+N more", and ignores harness-made console errors.
- **verify-walk:** skips the people/more chips.
- **top-band:** compares 8×8 block averages instead of PNG bytes, which failed 12/12 on identical-looking bands.

A local flag-off build can now pass one-list-walk's RUM checks and the build tag check. The recipe is in the README (a dummy RUM token; the RUM endpoint refuses its spans). One-list-walk is 80/80.

**The flag-off pool** (prod's flags, dev's code built locally, 4 workers):

| Run | Result | Notes |
|---|---|---|
| run 1 | 24/25 | app-wide read the List 0.8 s after a sideways add; the List takes it on its next read (~2 s). The walk now waits (up to 15 s, timed): 27/27 |
| run 2 | **25/25** | |
| the nightly's run (dev 89f1405, same app code) | **25/25** | |

- The read-back was clean on all four houses each time.
- **Cody Test House is retired:** kept on dev, untouched, and recorded in houses.json as retired. reset-state now refuses it ("reset: REFUSED … is retired").
- **Earlier flag-off runs this round:**
  - *On 19d6ffa:* 24/25. qty-burst flashed a stale 5 mid-burst (fixed, 0632324).
  - *On 2fa3089:* 24/25. shop-burst's set-up reloaded with adds still on the wire (walk fix).
  - *One void run:* I stopped its runner mid-run.

| walk | flag-off run 1 | flag-off run 2 | nightly (dev 89f1405) |
|---|---|---|---|
| one-list-walk | 80/80 | 80/80 | pass |
| picker-frame · phone | 8/8 | 8/8 | pass |
| cold-shop | 4/4 | 4/4 | pass |
| idle-tap | 5/5 | 5/5 | pass |
| wagon · phone | ALL | ALL | pass |
| ask-offline · phone | 31/31 | 31/31 | pass |
| shop-burst · phone | ALL | ALL | pass |
| undo-loop · phone | ALL | ALL | pass |
| offline-walk | 60/60 | 60/60 | pass |
| see-walk | ALL | ALL | pass |
| qty-burst | ALL: 20 bursts | ALL: 20 bursts | pass |
| qty-race | ALL: 0 losses in 80 rounds | ALL: 0 losses in 80 rounds | pass |
| version-walk | 20/20 | 20/20 | pass |
| app-wide | FAIL DONE 26/27 passed — FAILED: Shop: "Apples" added sideways is on the Shop list after r | 27/27 | pass |
| empty-state | 7/7 | 7/7 | pass |
| rotation | 105/105 | 105/105 | pass |
| top-band | 19/19 | 19/19 | pass |
| verify-walk | 48/48 | 48/48 | pass |
| sheet-frame · phone | 21/21 | 21/21 | pass |
| picker-frame · desktop | 4/4 | 4/4 | pass |
| wagon · desktop | ALL | ALL | pass |
| ask-offline · desktop | 31/31 | 31/31 | pass |
| shop-burst · desktop | ALL | ALL | pass |
| undo-loop · desktop | ALL | ALL | pass |
| sheet-frame · desktop | 42/42 | 42/42 | pass |

## Part B — polish

- **B1, the splash ghost.** The wordmark waited 1.5 s into the dissolve and ghosted over Home. Now it fades first (0.3 s), the ground fades after it, the splash unmounts at 1.4 s, and taps pass through throughout.
  - *Walk:* the wordmark is never drawn over Home, the splash is never the top element over Home's card, and it is gone within 2 s.
- **B2 → your two-motion wrap-up.**
  - *What changed:* All done (unchanged) → "Wrap up trip" resets the List in place, with a light, self-dismissing "Trip wrapped" toast. No card, no Done, no modal.
  - *Removed:* B2's freeze code (it had held the trip on screen under the card).
  - *Store card:* "Where are you shopping?" hides while the list is All done.
  - *Scope:* this is one-add only, so the flag-off build keeps the card until promotion.
  - **Note:** the trip-reality question ("Quick trip, or just testing?") lived in that card, so with one add it is no longer asked. Unanswered counts as real (D6).
  - *Walk:* no store question while All done; Wrap up shows no modal; the empty List appears in place; a confirm-tone toast that dismisses itself.
- **B3, aisle icons.** Every aisle header has an icon: Other 🛒, custom 🏷️ ("🏷️ Asian Mexican"). This applies on the List, in Browse and in the feeder; the chips are unchanged.
  - *Walk:* every header on the List and in the feeder.
- **B4, meal cards.** Every grid card's image area is 4:3, photo or not. "No photo yet" is the line cloche everywhere (grid, list, the meal's page), sized to its area, never the 🍽️ emoji.
  - *Walk:* equal image heights with a photo card in the set; no emoji; the cloche on the meal's page.

The new walk, `polish`, covers all of these in both views: 17/17.

**One more app fix the walks forced.** Done's arrival glow missed a row that reached the List a moment after Done (toasts 2/3, done-count 1/2). Rows not yet on the List now glow when they arrive, within 8 s.

## Part C — run policy (adopted)

- **tier.js:**
  - **Close mode is the default:** the full set, both views. It runs at the end of a build prompt, on any push to dev, on any promotion, nightly, and on "full test".
  - **Quick is `--quick`:** Jest plus the mapped walks, reported as "Quick — full set pending".
  - **Escalation:** Quick escalates to close mode for `policy.shared` (sync / polling, useProvisions, connectivity, auth, the DB layer, migrations, shopCheck, othersChanges…), for unmapped files, and for any branch other than exp/*.
  - **Harness-only or docs-only changes:** Jest only.
- **Docs:** the CLAUDE.md test step is updated to match, and walkmap.json is current, including the new walks and files.

## Part D — the house lock and the nightly run

**The house lock.**
- **Where it lives:** `harness.house_lock` on dev, in its own schema. The read-back shows no grants to anon or authenticated.
- **How it's reached:** through the Supabase CLI linked to dev (`houselock.js`).
- **The lease:** machine, runner, start, and a 90-minute expiry.
- **Who takes it:** tier.js holds it for a whole run; a lone runwalk.sh takes its own.
- **Proven:** a second claimant waited, then refused with "HELD by test-a on DESKTOP-G2T4FIC …" (exit 3); release frees it.
- `clear-mine` frees a lease this machine holds after a killed run.

**The nightly run, on DESKTOP-G2T4FIC.**
- **Clone:** C:\Users\mr_dh\op-nightly, marked `.op-nightly-clone`. nightly.sh refuses any other tree.
- **Task:** Task Scheduler "OurProvisions nightly harness", daily at 2:30 am, as your user. You must be logged in; no password is stored.
- **What each night runs:**
  1. every exp/* preview's full one-add set (it says when the preview isn't on the branch head);
  2. dev built locally with one add off.
- **Skip rule:** a head that was green on its last nightly is skipped, but every target runs at least weekly.
- **Data:** dev DB only.
- **Report:** to `relay/NIGHTLY.md`, with the heads, the per-walk tables, SLOW notes and a "Last run" line. It is written by `relay-put.sh`, which replaces one file and keeps REPORT.md; the old mktree recipe would have dropped it.

**Commands** (also in the README):
- Register: `powershell -ExecutionPolicy Bypass -File tools\harness\nightly\register-task.ps1`
- Run now: `Start-ScheduledTask -TaskName "OurProvisions nightly harness"`
- Remove: `Unregister-ScheduledTask -TaskName "OurProvisions nightly harness" -Confirm:$false`

**Proven tonight.**
- **The scheduled 2:30 run fired on its own** (LastRunTime 2026-12-02 02:30:01). It hit two Windows problems:
  - node can't open `/c/…` paths;
  - the CLI prints a table outside an agent shell.

  I stopped that run.
- **Manual triggers** (`Start-ScheduledTask`) found three more:
  - an `npm ci` cut short by my stop;
  - the lock's JSON reader;
  - a "0\n0" count.

  All five are fixed and pushed.
- **The last manual trigger ran end to end, no Claude session involved:**

  | Step | Result |
  |---|---|
  | house lock | claimed as "nightly" |
  | exp preview | 36/36 |
  | dev flag-off build | built |
  | dev flag-off set | 25/25 |
  | report | `relay/NIGHTLY.md` → relay 683c2b7 ("Last run: 2026-12-02 02:54 ET"); REPORT.md kept beside it |

- **Next scheduled run:** Thursday 2026-12-03 02:30.

## Open items and notes

- **The flag-off build keeps the "Trip wrapped" card** until one add is promoted. With one add on, the trip-reality question ("Quick trip, or just testing?") is no longer asked, because it lived in the card. **Your call** whether it needs a new home.
- **Done's arrival glow:** a row that reaches the List within 8 s of Done now glows when it lands. A slower one doesn't glow, which is acceptable.
- **The feeder count:** the "N items added" count follows each add's answer, so on a very slow signal it lags the taps by the round trip.
- **dev = exp minus dd8fef3** (the exp-only bundle-marker CSS), as before. It goes with the promotion.
- **The promotion** (090/091 to prod, the full set on the exact commit, `REACT_APP_FEATURE_ONE_ADD` on for Production) is the **next prompt**, on your "go".
- **Machine state:**
  - The house lock is free.
  - Local servers are stopped.
  - The nightly clone is at dev ca36ad6.
  - Scratch builds remain under C:\Users\mr_dh\op-build-* (safe to delete).

Stopped. Nothing to main or prod.
