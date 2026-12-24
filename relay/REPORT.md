Reported: 2026-12-24 13:27 ET · dev 35e0301 · main 29d553b · re: SPEC_one_wrap_up with Amendment 1 (40d2594), built locally, waiting for Dan's yes to the dev push · prompt f9d10cf

# One wrap-up: built and tested locally, not pushed

**Pushed to dev without asking (verdict PUSH):** `35e0301`, harness only. The walks before a dev push now run with calm Home on, as prod has it. Smoke 12 of 12 PASS and Jest green in all modes, calm on included. The nightly's four builds are unchanged and still cover calm off.

**Waiting for Dan:** `7f5eb37` on local dev: the wrap-up, app only. No migration, no database change, nothing to prod. The spec (40d2594) is filed in `docs/specs/active/`.

## The new walk, before and after
`tools/harness/local/one-wrap-up.js`, four sets, 49 checks, the List read on every frame. It was written before the fix; some cases and checks were added or corrected during the build, and the final version was then run on both.

| set | dev without the fix (35e0301) | with the fix (7f5eb37, local) |
|---|---|---|
| taps | 11/14 | 14/14 |
| retries | 4/9 | 9/9 |
| places | 8/11 | 11/11 |
| adds | 4/15 | 15/15 |

Before the fix, one tap closed two trips when the close's answer was lost (both queued cases); in one of them the next trip was recorded and its item cleared. With the fix: one close, one record.

## Everything else
- Jest: 2101/2101 in all five modes (Ask off, Ask on, one add, Events, calm).
- Pre-push smoke on calm, plus events-walk: 13/13 PASS. Verdict ASK (sync queue and sign-out).
- Calm build: trip-records, ask-offline, checkoff-jump, toast-place, swipe-undo, event-delete, meal-auto-add, landscape-tip, week-card, home-card: PASS.
- One-add build: sync-order, undo-loop, sheet-frame, return-add: PASS.
- calm-home: 78/79 in the full run, then 79/79 on its rerun (Harness B). The red was "14 things to get", read as 13. Cause, reproduced on both builds: when the list's answer is slow, Home shows the list saved on the phone until it arrives, then corrects itself. The walk reads once. Not from this change. The walk should wait for the count; not changed here. (A second rerun on Harness A was my setup error: that house has two members and the walk needs one.)
- Rollback: 35e0301's own code reads a Wrap up saved by the new build. It doesn't know the new key for held adds, so an add still waiting at that moment would not be sent.

## Found while building
- A finished item could flash back for up to a second after the tap (3 of 20 runs of one case): a list read already in progress. Fixed; 6 of 6 clean after, and clean in the full runs.
- The List stopped refreshing while a Wrap up was finishing, so an item added then took up to 7.5 s to show on a slow line. Fixed: 2.5 s in the same case.

## Different from the spec, or worth knowing
- On a place switch, everything queued around a waiting Wrap up is kept, not only what came before it: later checks, held adds, queued Asks, event checks. They wait only because of the Wrap up, and go to their own place.
- A quantity change still being sent holds the close, for at most 10 s from the tap.
- Sign-out is tested with a stand-in for Clerk's own sign-out call, so the walk stays signed in. The app's part is real: 1.4 s when the server answers, 3 s when it doesn't.
- "Two people" is played by the server on the same account in the new walk. others.js, with a real second person, passes 20/20.
- `tier.js` gap: a file that makes the verdict ASK is skipped when walks are mapped, so "every mapped walk" was only events-walk. I ran the others by hand. Not fixed.

## Correction to the Part 1 report
`featureFlags.js` is in `walkmap.json` (global code: it runs the smoke set). I had said it wasn't.

## Next
Dan's yes to push 7f5eb37 to dev, then the post-push walks, then Dan's three-step phone walk.
