Reported: 2026-12-22 08:23 ET · dev bab382d · main 0597c8a · re: the 12-22 nightly's Events fails (prompt 08f41ad "First:") · prompt 08f41ad

# 12-22 nightly, Events build on dev bab382d: the machine's setup, not the app

**The failing check, in all four runs:** `FAIL the walk ran to its end  CLERK_DEV_SECRET_KEY is not in .env.test.local`
- events-walk, phone and desktop: 30/31.
- household-events-walk, phone and desktop: 18/19.

**What it was:** a setup miss in the nightly clone (`C:\Users\mr_dh\op-nightly`).
- The clone's `.env.test.local` was copied on 12-01. The Clerk test key was added to the main repo's copy on 12-08, for the guest sign-ups in these two walks (5379b3a, b280795).
- So the nightly ran both walks only up to the guest step and stopped there. Every check before it passed.
- Both walks need the key, so both would have failed this way on every nightly since they joined the Events build.
- It is not the app, not the walk and not the date. No app check failed.

**Fixed (machine only):** I added the one missing key line to the clone's `.env.test.local`, from the main repo's copy. No values were printed or copied anywhere else. Nothing in the app or the walks changed.

**Rerun on bab382d's own nightly Events build** (out/nightly/build-events, main.20f4878c.js, served locally), under the house lock: 4 PASS, 0 FAIL, every check run.

| walk | view | result |
|---|---|---|
| events-walk | phone | 52/52 PASS |
| events-walk | desktop | 52/52 PASS |
| household-events-walk | phone | 119/119 PASS (quarantined) |
| household-events-walk | desktop | 119/119 PASS (quarantined) |

**Quarantine:** household-events-walk stays in it.
- Its quarantine was for machine reasons (the TLS drops of 12-21/22).
- Tonight's fail was machine as well, so this is not a real bug that would take it out.
- It now runs whole, so it can earn its 3 clean nightlies and be released.

**Tonight:** the 02:30 nightly runs both walks whole, with the key in place.
