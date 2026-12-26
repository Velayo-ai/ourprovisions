# ROADMAP — the NOW block of 2026-12-25
*Moved out of `docs/ROADMAP.md` at the 2026-12-26 SESSION END, as it stood.*

> **2026-12-25 (SESSION END, design handoff `607253d` merged, carrying `debf21b` and `cdc4f8e`): PROD `a15a8b7` ON MICRO; TRIP RECORDS, CALM HOME, ONE WRAP-UP AND HELP LINKS LIVE; TRIP TOTAL NEXT.**
> - **Prod:** main `a15a8b7` (= dev `d66d568`'s tree), `dpl_59D3tzYWMNFVE2qnEMvqg8FRysaS` / `main.7ef627a6.js`, with Ask, One add, Events, the "where am I" bar and calm Home on; migrations through 103 (next 104, account deletion). Dan's phone check passed.
> - **Rollback:** Instant Rollback to `dpl_Gk4NqKtwSFC3yStan9NnktaX1kW2` (`b1f1844`); no database change, safe at any time.
> - **Dev:** the same app as prod. 104 is on dev only. The event pill (`4d0fd0c`) is held on a local branch.
> - **Outage, 2026-12-25, 7:02 to about 10:14 ET:** the database stopped answering; not the release. Fixed by moving prod from Nano to Micro. Likely cause and proof: relay `f1e37cf`.
>
> **NOW 0** (prompt `71b7259`, dev only):
> 1. **After-release work:** the harness reset clears hosted events; `calm-home` waits for Home's sections; `exp/calm-home` out of the nightly; the event pill.
> 2. **Stop the polls while the app is hidden,** with one refresh on return. It touches sync, so it asks before the push.
> 3. **Trip total, Step 0** (`docs/specs/active/SPEC_trip_total.md`): the six answers and the drafted migration. Applying it waits for Dan's go.
>
> **Order from here (Dan, 2026-12-25):** trip total → account deletion → calm Plan → the new sign-in and "Report this".
