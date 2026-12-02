Reported: 2026-12-02 10:04 ET · dev ad53f45 · main 138f93c · re: Dan — Norton blocked the nightly's cmd.exe; then meal-auto-add's 2 failed checks and the 5.2 s "Added" toast

# The nightly no longer starts cmd.exe · meal-auto-add: the app is slow to confirm a meal (app fix, not yet built)

**Heads:**

| Branch | Before | After |
|---|---|---|
| exp/one-add | e19aac6 | 7458cd8 |
| dev | ca36ad6 | ad53f45 |
| main | 138f93c | 138f93c (untouched) |

- Both new commits are harness only.
- No app code changed and nothing touched prod.
- The `meal-confirm-timing` probe below is in the working tree, not committed. It will be the proving run for the app fix.

## 1. Norton and the nightly task

**What Norton blocked.** Norton logged an IDP.Generic "command line detection" on cmd.exe at **02:35:19 ET**. That was 33 s into the 02:34 run's `npm ci`. It was not the task's launch: the task already started Git Bash directly. npm runs every package's install script as `cmd.exe /d /s /c …`. The likely line is core-js's `node -e "try{require('./postinstall')}catch(e){}"`, a known antivirus false positive. Norton's readable logs don't record the command line, so pinning it on that line rests on the timing.

**The fix** (7458cd8 on exp, ad53f45 on dev):
- **The task:** Git Bash with the script path as its argument: `bash.exe --login "/c/users/mr_dh/op-nightly/tools/harness/nightly/nightly.sh"`. No cmd.exe wrapper, no nested `bash -lc`, no hidden window.
- **Registration:** `register-task.ps1` is for one-time setup only. It runs under the CurrentUser RemoteSigned policy with no `-ExecutionPolicy Bypass`.
- **No cmd.exe in the run:**
  - `npm ci --ignore-scripts`. The only install scripts are banners and a telemetry notice; Jest is 1494/1494 without them.
  - The house lock (Supabase CLI), the flag-off build and tier.js's Jest call start node with the package's own entry point, never `npx` or `shell: true`.
  - The ET stamp comes from node, not `powershell -Command`.
  - `npm_config_script_shell` points at bash, so any script npm does run never uses cmd.
- **One PowerShell left:** `chrome.js stop` runs a visible `powershell -NoProfile -Command` with no bypass. Norton allowed it through both full runs.

**Proof** (re-registered, then one manual trigger at 08:39 ET, before the 2:30 schedule):
- The run repeated the exact `npm ci` that was flagged.
- **Norton:** no new detection during the run. Its most recent is still 02:35 ET.
- **My process watcher stopped recording a few seconds after it started,** so it proves nothing about the run. That leaves Norton's log as the only check made during the run.
- **Results:**

  | Target | Result |
  |---|---|
  | exp preview 7458cd8 | 35/36 |
  | dev ad53f45 flag-off | 25/25 |

  - meal-auto-add is the one FAIL (section 2).
  - The house lock was released, and the report is on the relay (60b9dbb, NIGHTLY.md).
- **If Norton flags it again:** exclude only `C:\Users\mr_dh\op-nightly`, or `C:\Program Files\Git\bin\bash.exe` running that script. Never exclude cmd.exe.

## 2. meal-auto-add

**The 2 failed checks** (exp preview 7458cd8, nightly 08:39 ET, w1 · Harness A, walk alone ≈ 0.8 s):

| Check | Walk time (UTC) | What it saw | Waited |
|---|---|---|---|
| plan → list unchanged; "1 meal added"; the feeder card "This week" with the ✓ | 13:43:19 | `st: "What sounds good?"`, card `{sub: null, tick: false}`. The meal was made but not yet on This Week | 3.0 s after the sheet closed (+0.3 s) |
| Done: no toast — the meal's card glows on This Week | 13:43:20 | `g1: []`, no glow, because the meal wasn't on This Week yet | +0.9 s |

- Every later check passed (29/31), including "one meal waiting … Add to list" 2.4 s later. So the meal did land, only late.

**The server's view** of the same moment. Dev edge logs, Harness A's session; times are when each request reached Supabase (UTC):

| Server time | Request (Save → ✓) | Server ms |
|---|---|---|
| 13:43:13.318 | POST meals | 25 |
| 13:43:13.455 | POST meal_ingredients | 32 |
| 13:43:16.532 | loadMeals reads (meals, placements, photos) | 14 |
| 13:43:16.972 | GET meal_placements top sort_order | 25 |
| 13:43:19.169 | POST meal_placements (the ✓) | 16 |

**Last night's SLOW note:** run exp-5624b4e, L249, "Add to list" on meal E. The toast took 5.2 s against a 0.48 s baseline.

| Server time | Request ("Add to list" → toast) | Server ms |
|---|---|---|
| 05:56:30.051 | rpc add_meal_to_list | 58 |
| 05:56:30.139 / .191 | provision_cycles, get_list_items | 18 / 18 |
| 05:56:32.223 | list_item_contributors | 16 — 2.0 s after the one before |
| 05:56:34.004 | meal_ingredients (telemetry only) | 25 — 1.8 s after |
| 05:56:34.009 | list_item_meals (provenance) | 29 → toast ≈ 05:56:35.2 |

**Why both delays are harness load:**
- **The server was fast.** In both windows it answered every request in 8–91 ms. The delay was between requests, which the browser sends.
- **The browser was stalled.** In the same windows, the page's own 2-second polls fired 0.7–2.4 s late (13:43: the poll due ~15.8 went at 16.5, the one due ~16.7 at 19.1). Those polls don't depend on the meal at all, so the stall was the whole browser.
- **Alone, the same build and server are fast.** Run alone on the exp preview, the probe (below) measured Save → ✓ at 0.83 s and "Add to list" → toast at 0.75 s.
- **A slow CPU doesn't reproduce it.** At 4× CPU throttling there were no long tasks on the main thread, and the confirmation was 0.47 s.
- **Not yet pinned:** which machine resource stalls under 4 workers. It's either the desktop's CPU across 4–6 Chromes, or the network path (requests leave through an AWS address, likely Norton's VPN).

**But the app is slow to confirm a meal under a real condition: a slow network.** By your rule that's an app fix, not a walk fix, so I haven't widened the wait.

The probe `local/meal-confirm-timing.js` ran alone on the exp preview, as Harness A from a reset, 4/4. It timed each step from the tap and logged every request the page sent.

| Condition | Save → ✓ | "Add to list" → toast | Main-thread long tasks |
|---|---|---|---|
| none | 0.83 s | 0.75 s | 0 |
| slow network (+400 ms per round trip) | **2.27 s** | **2.12 s** | 0 |
| slow phone (CPU ÷4) | 0.47 s | 0.66 s | 0 |
| both | **2.81 s** | **2.73 s** | 0 |

**Why it's slow:** the confirmation waits on round trips made one after another, and none of the reloads is needed to confirm.
- **Save → ✓: 5 round trips.**
  1. insert the meal;
  2. insert its ingredients;
  3. `loadMeals` (a full reload);
  4. `appendPlacement` reads the top sort_order;
  5. the placement upsert.

  Only then does the ✓ show.
- **"Add to list" → toast: 6–7 round trips.**
  1. the RPC;
  2. `loadActiveCycle`;
  3. `loadListItems` (plus contributors);
  4. a telemetry-only `meal_ingredients` read;
  5. `refreshProvenance`.

  Only then is the toast shown. Yet the toast needs only the RPC's count and the on-hand items already in memory.
- **What that means on a phone:** each trip adds one full round trip. At +400 ms that's 2–3 s. On a weak in-store signal (~1 s round trips) it would be about 5–7 s with no confirmation. That's an estimate from the trip count, not measured.

**Proposed app fix (not built; your go):**
1. **Plan on save.** Show the ✓, "This week" and "N meals added" as soon as the meal's id comes back. Write the placement after that, with sort_order taken from the placements already in memory (max + 1, as the board does), which removes the extra read. Let `loadMeals` follow in the background instead of being waited on. If the placement write fails, take the ✓ back and show the error pill.
2. **"Add to list".** Show the toast as soon as `add_meal_to_list` answers. Run the cycle and list reloads, the telemetry read and provenance afterwards, in parallel and without waiting on them.
3. **The bulk card's add** (`handleLockInAll`, App.js ~8370) waits on `lockInAll` and then `refreshProvenance` before its toast. It gets the same change: the toast on the adds' answer, the reloads after.
4. **Expected:** about 1 round trip to the toast and 2 to the ✓, i.e. ~0.45 s and ~0.9 s at +400 ms, instead of 2.1 s and 2.3 s. The probe becomes the proving walk, with a ceiling on each confirmation at +400 ms.
5. **meal-auto-add's waits stay as they are.** With the fix, the ✓ lands in about two round trips, far inside the 3 s it already allows.

## Open
- **Your go on the meal-confirm app fix** (exp first, close mode).
- **A retired house still polling:** the dev logs show a Cody Test House session on the exp preview at 13:42:31 UTC, an iPhone user agent from the same AWS address. Cody is retired, so some harness Chrome profile may still be open and polling. I'll find it and close it in the next round unless you'd rather leave it.
- The next scheduled nightly is Thu 2026-12-03 02:30.
