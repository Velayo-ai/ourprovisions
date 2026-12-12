Reported: 2026-12-12 16:00 ET · dev 81c38e7 · main 3edb12f · re: Promote the wagon swipe fix to prod: STOPPED at step 1, the full set isn't green · prompt 96b75cd

## Stopped at step 1: the full set on 81c38e7 isn't green in one run (run 1 and its one labelled rerun)

Nothing moved: no tree-identity commit, no push, main is still 3edb12f, and prod is unchanged.

**Found first:** main can't be fast-forwarded to 81c38e7. 3edb12f (the Events tree-identity commit) isn't in dev's history; `merge-base --is-ancestor` fails, and `origin/main..81c38e7` is 286 commits. The src diff is as the prompt expects: only AskRun.js and AskRun.test.js. Dan ruled: once green, a tree-identity commit `git commit-tree 81c38e7^{tree} -p 3edb12f`, the checks shown, then a push on his go.

**The set:** three local builds of 81c38e7, one server per build (stopped by pid, port checked free), the house lock held, 4 workers. No stale servers before either run.

| run | events (13 walks) | one add (42) | flag-off (30) | Jest |
|---|---|---|---|---|
| run 1 (19:18 → 20:06 UTC) | 12/13: header-top phone | **42/42** | 20/30 | 1619 × 6 modes, all PASS |
| rerun 1 (20:07 → 21:00 UTC) | 10/13: wagon phone, wagon desktop, header-top desktop | 39/42: others, sheet-frame desktop, meal-confirm-timing | **30/30** | 1619 × 6 modes, all PASS |

**Run 1's failures:**
- Flag-off: all ten fell between 19:54 and 20:01 UTC.
  - Five reset waits timed out at 30 s (Clerk never loaded).
  - Undo-loop and sheet-frame ended on `fetch failed`; sheet-frame lost "Manage place".
  - Checkoff-jump: "a row to check in the middle of the screen" was missing, in both views.
- Events: header-top phone failed its own precondition ("both pages scroll … else the step proves nothing"). After the switch home, the home list had under 300 px of room within 600 ms.

**Rerun 1's failures:**
- Events, wagon phone + desktop, 20:15:45 / 20:15:52, on two workers at once: the Shopper **tub tap** (not the swipe) didn't reach Great picks: `{"top":true,"cards":0}`. The walk then errored, before its swipe checks. header-top desktop ended on `fetch failed` at 20:15:58 on a third worker.
- One add:
  - sheet-frame desktop: reset timed out (20:31:16).
  - others: "Harness removed 2", expected 3 (20:34:48).
  - meal-confirm-timing: the slow-network toast took 1593 ms against a 600 ms limit (20:43:25).

**My read: the test machine's network, not the fix. Inferred, not proved.**
- The failures cluster in short windows across different workers and walks.
- They are reset or Clerk waits, `fetch failed`, and server round trips.
- Each failing walk passed on the same build in the other run: events' wagon both views in run 1; flag-off 30/30 in the rerun; one-add 42/42 in run 1.
- The fix only changes `onWagonLost` (a lost capture after a real drag). The tub tap that failed is a click with no drag, so the fix can't reach it.
- Today's earlier runs of this exact fix passed: wagon on both builds, both views, and the dev preview (touch, ALL PASS).

**Not done:** a second rerun. The prompt allows one labelled rerun, and results can't be combined across runs.

**Options for Dan:**
- (a) Tonight's 02:30 nightly on dev 81c38e7 as the one-run full set. It's on the Windows desktop, the same dev head and tree, and it also proves the stale-server fix. Incubate mode counts a green nightly on the same dev head for the full set; whether it counts for a promotion is Dan's call.
- (b) Another full set on this Mac later, when the network is steady.
- (c) A smaller set for a one-file client fix: Dan's call, against the 12-12 rule.

Rollback, unchanged: Instant Rollback to dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8.
