Reported: 2026-12-24 21:21 ET · dev 0fde44b · main b1f1844 · re: one wrap-up is live on prod; Stages 3 and 4 · prompt dc30545

**One wrap-up is live on prod, on Dan's yes. Every Stage 4 check passes. Dan's phone check and the read-back after it are still owed.**

- **Gate:** same-day gate on 0fde44b in place of the nightly (Dan's choice), so there is no GATE-ELIGIBLE line for this sha. Four local builds: calm 12/12, events 20/20, one add 49/51 then 2/2 on one labelled rerun, flag-off 30/30. Live dev: calm 12/12, events 11/11 (phone). Jest 2101/2101 in every mode. The two reruns are explained in relay 9678718. household-events-walk passed everywhere it ran, but is quarantined and not part of the green.
- **one-wrap-up:** all four sets PASS, local and live dev (local: taps 14, retries 9, places 11, adds 15).
- **Stage 1:** clean (relay 9678718). **Stage 2:** none.
- **Stage 3:** main 29d553b -> b1f1844, fast-forward, one commit, same tree as dev 0fde44b.
- **Stage 4:** dpl_Gk4NqKtwSFC3yStan9NnktaX1kW2 READY on b1f1844; the domain serves main.94d6a0f1.js, with the new held-adds key in it. op-ask:on, op-one-add:on, op-events:on, op-where-bar:on and op-calm-home:on once each, no :off; no REACT_APP_VERCEL_ text. Signed-out load at 390 and 1280 px: no errors, no failed requests, no sideways scroll. No user was created or signed in on prod.
- **Rollback:** Instant Rollback to dpl_87VtnsgycCqBjRdUcxzv6fis7dZN (29d553b, main.700f3bd0.js). Known cost: the old build doesn't know the held-adds key, so an item added in the seconds after a wrap-up and not yet sent would be lost on that phone.

**Owed:** Dan's phone check on prod (four steps in the prompt), then the select-only read-back: one trip_records row with the right item count and one closed cycle per wrap-up.
