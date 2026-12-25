Reported: 2026-12-25 10:21 ET · dev d66d568 · main a15a8b7 · re: Dan's pasted request, "Find the cause of the outage", 2026-12-25

# Prod outage, 2026-12-25, 7:02 to about 10:14 ET

**Likely cause:** the old, smallest server ran out of room to work (disk budget, memory, or both) around the daily backup. The logs can't show which one, or what tipped it over.
**Not the cause:** the release. Failures began 2 h 35 min before the push.
Read-only on prod. Nothing was changed.

## How sure
| Claim | Confidence | Why |
|---|---|---|
| Not the release a15a8b7 | Certain | First failures 7:02:55 ET, push 9:36:53 ET |
| The whole server was starved, not one slow query | High | At 7:05 even a read of Postgres's own settings took 14 s, and a monitoring query took 17 s. Every kind of request failed at once |
| It was the Disk IO budget | Medium | Fits the Dec 24 warning. The logs hold no disk, memory or swap figures |
| The backup tipped it over | Low to medium | Timing only: it began about 6:48, and failures began 14 min later |
| Our app queries used up the disk | Unlikely | See part 2 |

## 1. Timeline (ET)
- Up to 6:59: about 220 requests per 15 min, all 200. Batches took 1 to 2 s.
- 6:48:42: forced checkpoint, the usual start of a backup. Requests stayed normal for another 13 min.
- 7:01:55: last good batch, 1.7 to 2.0 s.
- **7:02:55: first failures.** Nine requests sent together, all 504 after 153 to 160 s: catalog_items, asks, meals, household_item_photos, get_my_households, provision_cycles, get_list_items_for_households, trip_records, meal_placements.
- Just before it, the API log shows only the same once-a-minute batch as all night. No new query, no burst, no Postgres error.
- 7:04 to 9:35: about 75 % of requests failed. Postgres logged only statement timeouts and cancels.
- 9:45 on: worse, with 503s, then 520 to 525 around the 10:10 restart. Postgres started again at 10:13:39.

Correction: I told Dan the logs went back only an hour and that failures were already happening at 8:58. They go back further, and the start was 7:02:55.

## 2. pg_stat_statements
**The restart did not clear it.** It counts from 2026-04-20: 2,983 statements, 4.0 million calls.

- **Disk reads:** almost none from the app. All statements together read 2,428 blocks (19 MB). The top readers are the Data API reloading its schema. The whole database is 19 MB and stays in memory.
- **Writes:** small. About 0.1 GB of write-ahead log in total. Top: list_items updates, list_item_events inserts, then the add functions.
- **Temporary files:** 439 GB over the database's life, in 186,307 files. pg_stat_statements accounts for only 6 GB of it, nearly all from an admin query that lists database functions, not from the app.
  - It's still growing: one 3.4 MB file in a clean 67 s window, so roughly one a minute or 4 to 5 GB a day.
  - The caller isn't recorded. My best guess is Supabase's own once-a-minute monitoring, which reads pg_stat_statements. That's a guess. The rate looks too small to use up a disk budget alone.
- **Most calls:**

| Calls | Mean | What | App poll |
|---|---|---|---|
| 1,347,911 | 0.5 ms | request setup | every signed-in request |
| 305,968 + 77,761 | 8 / 14.5 ms | functions taking one household id | most likely the 2 s list poll (older get_list_items) |
| 263,583 | 0.4 ms | list_item_contributors | 2 s list poll |
| 229,028 | 2.6 ms | provision_cycles | 2 s cycle poll |
| 160,869 + 140,536 | about 6 ms | Realtime change reader | none: Supabase's own. Realtime has 0 subscriptions now |
| 50,460 | 2.5 ms | household_staples | 20 s catalog poll |
| 45,480 | 30.9 ms | meals | 2 s Home / Plan poll |
| 44,878 | 22.6 ms | get_my_households | 30 s presence check |

## 3. Unusual traffic since Dec 23
**One thing: a Chrome window on a Windows PC, open on prod since Dec 24, 10:47 ET.**
- It never stopped, and was still polling at 10:18 today.
- It sent 15,228 of prod's roughly 18,600 requests since 7 PM ET on Dec 24, about 82 %. At its peak it sent 3,764 in the hour from noon on Dec 24.
- Overnight it sent one batch a minute, which is how Chrome treats a hidden tab. The app doesn't stop its polls when the tab is hidden.
- It moved from one network to another about 4:05 PM on Dec 24, so it's probably a laptop. It's now on the same network as this PC.
- While it ran, the database health probe rose from about 500 ms to 600 to 800 ms. That's extra load, not proof it caused the outage. The requests are cheap.

Everything else was normal: iPhones, the Splunk probe every 5 min, the daily photo sweep. **No harness browser reached prod's database.** My own calls were all after 9:48 today, during the outage.

## 4. Prod now
Healthy, on the 5 to 7 minutes of data there was.

| Check | Result |
|---|---|
| Errors since 10:14 | 0 in the Postgres log, and 0 failed of 1,254 API requests |
| Speed | median 21 ms, 95 % within 60 ms (was 1 to 2 s per batch before the outage) |
| Connections | 16 of 60, none waiting |
| Cache hit rate | over 99.99 % since April (disk reads didn't rise while I watched) |

## Smallest fix
1. **Stay on Micro.** Already done, and the main protection.
2. **Stop the polls while the tab or app is hidden**, with one immediate refresh on return. A small app change on dev. It touches sync, so it asks before the push.
3. **Today, no code:** close or reload that Chrome window.

Also worth having: an alert on the Splunk probe, since prod was down almost 3 hours before anyone saw it, and a signed-in-speed or health check before each promotion.

## What only the dashboard can settle
The Disk IO, memory and swap charts for Dec 24 10:00 to Dec 25 10:14. Disk budget reaching zero near 7:00 would confirm the cause. If it didn't, look at memory and swap.

Nothing built. After-release work waits for Dan.
