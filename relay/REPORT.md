Reported: 2026-12-14 23:49 ET · dev 02c3a88 · main 6cb3f51 · re: Promote tonight's three Home changes (dev 02c3a88) to prod · prompt db8826f

**Stopped before main. The full set on 02c3a88 did not come back green in one run: run 1 had 1 failure, and the one labelled rerun had 2 different ones. None is in the code being shipped, but the prompt allows only one rerun, so the decision is Dan's. Nothing is pushed: main is still 6cb3f51 and dev is still 02c3a88.**

**Step 1 — what ships (6cb3f51 → 02c3a88, docs and tools left out):** 8 files in src, +249 −25: App.js, lib/events.js, rum.js and their tests (DeckSwitch, EventCountdownCard, events, oneAdd, rum). Nothing in supabase/ or migrations/. rum.js isn't in the prompt's list, but it belongs to the swap change: it adds the prod click-text mask for `.deck-switch-title`, which Step 4 checks.

**Step 2 — the full set on 02c3a88.** Both runs: every build fresh on its own server, both views, 4 workers, the house lock held throughout ("promotion-02c3a88"). Jest passed 1700/1700 in every mode of every build, in both runs.

| build · bundle | run 1 (21:49–22:50) | rerun 1, labelled "machine" (22:50–23:48) |
|---|---|---|
| events · main.79ba1809.js | 14/14 PASS | 14/14 PASS |
| one-add · main.cd6eacb0.js | 43/43 PASS | 41/43: **sheet-frame · desktop 61/62**, **checkoff-jump · phone 14/15** |
| flag-off · main.b68a21bd.js | 29/30: **shop-burst · desktop** | 30/30 PASS |
| final house read-back (A–D) | PASS ×4 | PASS ×4 |

Each run rebuilt the same three bundles (identical hashes), so both runs tested the same code.

**The three failures:**
1. Run 1 · flag-off · shop-burst · desktop (house D): the walk never started. Clearing the house before it timed out after 30 s waiting for the page. The same walk passed in the phone view, and D's next desktop walk passed. Called it the machine, so I ran the one labelled rerun, and this walk passed in it.
2. Rerun · one-add · sheet-frame · desktop (house C), 04:19:25Z: "Give (gift): opens — fetch failed". That is a network request failing on this machine, not something on screen. The other 61 checks passed, and the walk passed 64/64 and 47/47 in run 1.
3. Rerun · one-add · checkoff-jump · phone (house B), 04:19:40Z: in the webkit "undo #2" check, the page scrolled 160 px during the 3 s hold and the row moved 67 px (the limit is 8). The other 14 checks passed, and the walk passed 15/15 in both views in run 1, on the same bundle. This walk covers the List's check-off scroll. None of tonight's three changes touches the List; they are all on Home.

Failures 2 and 3 started 15 s apart at about 04:19Z, two walks running side by side. They look like the same slowdown on the machine, but I can't prove that from the logs, and the timing in #3 is exactly what that walk is there to catch.

**Step 3 — ready, not pushed.**
- Main commit 67d8019 = the tree of 02c3a88, with parent 6cb3f51. `git diff 02c3a88 67d8019` is empty, and it is a fast-forward.
- The rollback target, recorded now: dpl_DXEg3rqsMbzap3QqaDsr6j2aSVWo (main 6cb3f51, READY, rollback candidate).

**What Dan decides:**
(a) Promote now, judging all three as the machine.
(b) Have me run checkoff-jump on its own (phone, a few times on the one-add build) before deciding. That would be outside the prompt's single-run rule.
(c) Hold until the nightly run on 02c3a88 comes back green.

Steps 4–5 (the checks on the deployed build, and the final report) haven't started.
