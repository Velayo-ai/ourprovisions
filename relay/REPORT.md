Reported: 2026-12-02 11:43 ET · dev 2ff51bd · main 138f93c · re: Dan — go on the meal confirmation fix (items 1–3), with A1's rule and meal-confirm-timing as a proving walk; close mode; the VPN

# Meal confirmation fix: a meal is confirmed on the first answer · close mode green

**Heads:**

| Branch | Before | After |
|---|---|---|
| exp/one-add | 7458cd8 | 20005be |
| dev | ad53f45 | 2ff51bd |
| main | 138f93c | 138f93c (untouched) |

- **Nothing went to prod**, and there's no migration.
- **dev is still exp minus dd8fef3** (the exp-only marker CSS); checked by tree diff.

**Commits (exp → dev):**
1. **93f55f1 → beac1e3** · App: the confirmation fix and A1's hold.
2. **0d7af5c → a13f728** · Harness: the proving walk, and the `unloaded` tier.
3. **20005be → 2ff51bd** · Harness: the walk keeps its log.

## What changed

**1. Save → ✓ / "This week".**
- `createMeal` calls `onCreated` the moment the meals row lands. The sheet closes and the meal shows, planned, then: **one** round trip after Save, not five.
- The ingredients insert and the placement upsert then go out together.
- The placement's sort_order comes from the placements already read (max + 1, the same max the old read found). The server is read only before this household's placements have loaded.

**2. "Add to list" → toast.**
- `addMealsToList` fires `onAdded` when `add_meal_to_list` answers. The toast and the card's "On the list" show then.
- The reloads follow, in their old order: placement, cycle, list, telemetry, provenance.
- If a reload fails after the add has landed, it no longer says "Could not add".

**3. The bulk card ("Add all").**
- The adds go out **at once**. That is safe because `add_meal_to_list` takes the household's advisory lock **before** it resolves the cycle (064, line 109): the server runs them one at a time and never opens a second cycle.
- The toast shows when they have all answered.
- Telemetry still sends one `item_added_to_list` per fresh row, credited to the first meal that needs it, as adding one at a time did.

**Condition 1 — A1's rule** (`lib/pendingHolds.js`, 10 Jest tests):
- **What's held:** the meal shown before its ingredients land, its placement (✓), and an add's "On the list".
- **How long:** until a read **sent after** the write settled.
- **Stale reads:** a read older than one already applied is **dropped whole**. The walk's first run caught this case. A fresh read after the upsert retired the hold, then a poll sent *before* the write answered late and took the ✓ away. Without holds the read mark never moves, so the polls behave exactly as before.
- **A failed write** releases the hold, puts back what was there, and the error says so.

## Condition 2 — meal-confirm-timing, the proving walk (committed, in the full set)

**What it does:**
- **Timing:** measured in the page, from the tap to the first change on screen that shows the result. The walk's own polling isn't in the number.
- **Runs alone:** it is flagged `unloaded`, so tier.js runs it after the pool, with every pool Chrome stopped.
- **The A1 case:** CDP Fetch holds the ingredients insert and the placement upsert for 3 s. Meals and placements reads sent in that window reach the server at once, but their answers are delivered only **after** the writes have answered. The walk then checks three things:
  - the ✓, the card and its ingredients never drop;
  - the stale answers really did land late;
  - after the next fresh read, the server agrees.
- **A failed plan:** the upsert fails, the ✓ goes within 1 s with "Could not plan meal", and it stays gone through a poll.

**Its results** (+400 ms per round trip; the ceilings are Dan's):

| | Ceiling | exp 0d7af5c | dev a13f728 | Before the fix |
|---|---|---|---|---|
| Save → ✓ | ≤ 1000 ms | PASS (local build: 526) | **533 ms** | 2270 ms |
| "Add to list" → toast | ≤ 600 ms | PASS (local: 491) | **509 ms** | 2120 ms |
| Bulk (2 meals) → toast | ≤ 600 ms | PASS (local: 468) | **474 ms** | ~2 chains in turn |
| A1 race (1 stale meals + 1 stale placements answer, after the writes) | never drops | PASS | PASS (108 samples) | — |
| Failed plan | ✓ gone ≤ 1 s, error, stays gone | PASS | PASS (gone 64 ms after the failure) | — |

- **The exp run's timing lines weren't kept.** runwalk shows only FAIL lines and the summary, so the exp column records PASS without its numbers. 2ff51bd turns on `tee`, so they're kept from now on.
- **Measured only** (dev): with no throttling ✓ 96 / toast 111 / bulk 130 ms; CPU ÷4 174 / 125 / 228 ms; both 507 / 484 / 530 ms.

## Close mode

| Run | Jest | Walks | Notes |
|---|---|---|---|
| exp preview 0d7af5c | 1503/1503, one add off and on | **37/37** | one reset `ERR_SSL_PROTOCOL_ERROR` on the preview, retried once, labelled infra (picker-frame · phone) |
| dev preview a13f728 | 1503/1503, both | **37/37** | the same one infra retry (picker-frame · desktop) |
| flag-off pool, dev a13f728 built locally | — | **25/25** | |

- **Read-back:** clean on all four houses each time.
- **Why the flag-off pool:** the changes reach the flag-off build too (the sheet closes early, adds go together, the placement shows at once).
- **meal-auto-add** passed 31/31 both times. Its waits were not widened.

## The VPN

**It is on for every harness run.**
- The Norton VPN WireGuard adapter is up, and its `0.0.0.0/1` + `128.0.0.0/1` routes outrank the Wi-Fi default route.
- Requests to Supabase (104.18.38.10) and to the Vercel previews both leave through it. That is the AWS address the dev logs show.
- Norton blocks traffic that tries to bypass it, so I couldn't measure a no-VPN baseline. That would take turning the VPN off: **your call**.

**Its steady cost is small.** A TCP connect to Supabase's edge takes about 40 ms (median) and the first byte about 160 ms. That holds in every phase, loaded or idle, so the VPN adds the same small amount per round trip. The ceilings above were measured with it on, so they're conservative.

**Under load it has rare multi-second stalls, and the CPU isn't why.** I sampled once a second during both full sets:

| Window | TCP connect (median / p90 / max) | Over 1 s | CPU (median / p90) |
|---|---|---|---|
| exp: the pool, 4 workers | 40 / 67 / **7987 ms** | 3 | 23% / 42% |
| exp: meal-confirm alone | 39 / 75 / 207 ms | 0 | 14% / 23% |
| exp: idle after | 40 / 68 / 185 ms | 0 | 14% / 21% |
| dev: the pool | 42 / 140 / 645 ms | 0 | 25% / 46% |
| dev: meal-confirm alone | 41 / 81 / 513 ms | 0 | 17% / 24% |

- **The long stalls look like lost packets.** The long ones (1.0, 2.7, 5.7, 8.0 s) match Windows's TCP connection retries after about 1, 3 and 7 s. They came in the exp pool's first minutes, while four Chromes start and reset at once, with the CPU at 10–40%.
- **They're intermittent:** the dev run had none.
- **I can't separate the VPN tunnel from the Wi-Fi under it** without turning the VPN off.
- **Correction to my last report.** I said meal-auto-add's 6 s gap was "the browser stalled". The new data points to this network path dropping packets under burst load, not the browser. The page's polls reached the server late; the network explains that too, at low CPU. Either way it is harness load. The app fix removes most of the round trips the confirmation waited on, and the timing walk now runs alone.

## Open
- **The promotion** (090/091 to prod, the full set on the exact commit, the Production one-add flag) is the next prompt, on your go.
- **A VPN-off run** (one full set) would tell VPN from Wi-Fi. Your call; nothing depends on it.
- **The Cody Test House session seen polling** at 13:42 UTC is not chased yet.
- **The nightly** picks up these heads at 2:30 am.
