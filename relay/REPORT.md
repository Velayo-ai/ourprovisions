Reported: 2026-12-24 21:06 ET · dev 0fde44b · main 29d553b · re: same-day gate on 0fde44b and Stage 1; the push to main awaits Dan · prompt dc30545

**The gate is green after one labelled rerun. Stage 1 found nothing that blocks. Nothing has gone to prod.**
Dan chose the same-day gate over the 02:30 nightly (his message with "take prompt", 2026-12-24), so there is no GATE-ELIGIBLE line for 0fde44b.

## Gate on 0fde44b
| set | result |
|---|---|
| calm, local | 12/12 |
| events, local | 20/20 (two are household-events-walk, quarantined) |
| one add, local | 49/51, then 2/2 on the labelled rerun |
| flag-off, local | 30/30 |
| live dev, calm | 12/12 |
| live dev, events, phone | 11/11 (one is household-events-walk, quarantined) |

- Jest: 2101/2101 in every mode of the four builds.
- one-wrap-up, all four sets, local and live: PASS (local: taps 14/14, retries 9/9, places 11/11, adds 15/15).
- Quarantined, not part of the green: household-events-walk, 119/119 local phone and desktop, PASS on live phone.

### The two one-add failures
- **meal-confirm-timing 11/13:** two speed checks. The add request left at once and the dev server took 982 ms to answer (about 450-500 ms for the walk's other slow-network adds); the confirmation tick came at 1015 ms against a 1000 ms limit. Rerun: 456 ms and 70 ms, 13/13. It also missed once in this morning's gate on 93a44b2.
- **results-titles 8/9:** the list showed no status line after an add. Rerun 9/9; repeated 6 times on prod's code and 6 on the new code, 12/12. Holding the add request for 6 s gives the same sign on both builds: the list stays empty until the server answers. So it is not new in 0fde44b. That a slow answer caused the failed run itself is likely, not proven: the walk's raw output and the house's rows from that minute are gone.

## Stage 1, read only
- 29d553b..0fde44b: no migration, no edge function, no package or config change. Every app file changed belongs to the wrap-up; featureFlags.js is comments only. The rest is tests, harness, docs and CLAUDE.md.
- close_cycle e58456b6, archive_trip_items 97590587, record_trip 0c876fef (md5, CR stripped): equal on dev and prod, permissions too.
- Production flags: Ask, One add, Events, Where bar and Calm Home entries all present, none edited since this morning's promotion.
- Prod runs dpl_87VtnsgycCqBjRdUcxzv6fis7dZN, main.700f3bd0.js, on 29d553b: the prompt's rollback target is right.

## Next
Stage 2: none. Stage 3: the commit is ready locally (b1f1844, same tree as 0fde44b, one commit on 29d553b), not pushed. Waiting for Dan's yes.
