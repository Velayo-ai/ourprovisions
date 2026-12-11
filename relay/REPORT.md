Reported: 2026-12-11 01:03 ET · dev 256fe81 · main 79a8701 · re: close Incubate's nightly gap (Dan, direct)

# The nightly runs dev's Events and One-add builds too. On dev (256fe81)

Pushed to dev on Dan's yes (f634c64 → 256fe81). Main and prod are untouched. Harness only: Jest 1618/1618 with events off and 1618/1618 with events on, run on the committed tree.

## What the nightly does now
- **Order:** the exp/* previews as before, then dev built locally three times. Events runs first, because it's the build Incubate mode tests per prompt. Then One add, then flag-off as before.
- **Each dev build** runs its full set in both views plus Jest in its two modes. It gets its own section in `relay/NIGHTLY.md` and keeps the usual skip rule (keys `dev:events`, `dev:one-add`, `dev:flag-off`): a head that was already green is skipped, but every build runs at least weekly.
- **Green now needs Jest too:** a dev build counts as green only when its walks and its Jest both pass. Before, Jest results didn't affect it.
- **House lock:** the lease is 90 minutes and nothing renewed it, while a night with all three dev sets runs past 90 minutes. `houselock.js renew <token>` is new: only the holder can extend the lease, and a wrong token exits 4. The nightly renews every 20 minutes, and if a renewal fails, the report says so. If a night crashes, the houses are still freed within 90 minutes.
- **Lock test on dev:** a 2-minute lease renewed to 90 minutes, a wrong token was refused, and the release left the lock free.
- **Not yet run end to end:** the new nightly script only runs on Dan's desktop. On the Mac I could check its syntax and the lock commands, but not a full night.
- **One night's delay:** the nightly copies its own script before it pulls dev. The 2026-12-11 02:30 run still uses the old script (flag-off only). The first night with all three dev sets is 2026-12-12 02:30.

## Expected run time
Times come from the recent nightly reports and the `c52f7c3` measurements, all on 4 workers:

| Set | Build | Jest | Walks | Total |
|---|---|---|---|---|
| dev Events (9 walks) | ~3 | ~5 | ~13.5 | **~22 min** (new) |
| dev One add (42 walks) | ~3 | ~5 | ~19.5 | **~28 min** (new) |
| dev flag-off (30 walks) | ~3 | ~5 | 13–17.5 | **~21–26 min** (as before) |
| exp/one-add preview | — | — | 14–17.6 | **~15–18 min** (weekly, or when its head moves) |

Fetching, the lock and the report add about 2 minutes.

- **A night after dev moved:** about **70–75 min**, up from about 25–30. Starting at 02:30, it ends around 03:45 ET.
- **With the weekly exp run:** about **90 min**, or up to ~100 with walk retries. It ends by about 04:10 ET.
- **When dev hasn't moved and every set is green:** nothing runs, as before.

Report and stop. No SESSION END.
