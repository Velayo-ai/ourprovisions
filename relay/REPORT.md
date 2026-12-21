Reported: 2026-12-21 11:59 ET · dev 4799e9e · main 0597c8a · re: BUILD SPEC_fast_dev_push — smoke set confirmed + budget-goal, exp/one-add out of the nightly, extend per-build smoke · prompt 0ef24fa

# SPEC_fast_dev_push: built, on dev

Pushed dev 8f84eb4..4799e9e (Dan's yes; this push changes the push rule itself, so it was asked). Harness, docs and CLAUDE.md only: no app code, no DB, nothing on prod. Six commits: f45b530 (short forms), 58d655d (tier.js + walkmap + Jest), a83e520 (nightly + promotion template), 5cfb391 (CLAUDE.md), f4af600 (sheet walks on events, cold-shop pick), 4799e9e (a message fix).

## What's built
- **CLAUDE.md:** "Run policy — Fast-dev mode" replaces Incubate mode. "Always, in either mode" is unchanged; Scale mode stays parked.
- **walkmap.json:** policy.mode "fast-dev"; policy.fastDev (closest 3, smoke target 10 min, nightlySkipExp); quarantine: []; "simulated": "keyboard" on the five stand-in-keyboard walks (sheet-keyboard, sheet-frame, toast-place, list-scroll, aisle-sheet); incubateEscalate.always (migrations, supabase) split from files.
- **tier.js --pre-push:**
  - Jest in all four modes while it builds the head locally (events build, out/prepush/, reused per sha), then serves it.
  - The smoke set, then the 1–3 closest mapped walks (most changed-line matches, then shortest).
  - It ends with a VERDICT: PUSH (exit 0), ASK BEFORE PUSH (4) or RED (1).
  - --head WORKTREE plans the uncommitted tree.
- **tier.js --post-push:** the rest of the mapped walks against dev, detached (out/tier/postpush-<sha>.log). It waits until dev serves the head, then appends to relay/REPORT.md.
- **Escalation by hunk kind:**
  - always-files (migrations, edge functions) ask on any change;
  - a queue / auth / client file asks on a code change (a comment-only hunk is kind "comment");
  - any other src/ file asks only by its changed lines, as before.
- **Quarantine:**
  - A walk with 2 machine-reason FAILs in 7 days is added automatically (out/tier/machine-fails.json, plus --record-machine-fail for misses tier.js can't see).
  - A quarantined walk is out of smoke, closest and every verdict, still runs post-push and nightly, and reports "(quarantined)".
  - RELEASE CANDIDATE is printed after 3 clean nightlies.
  - Jest (src/harnessPolicy.test.js) goes red if a smoke list holds a quarantined walk.
- **The nightly:** exp/one-add is out (the branch is left alone). "GATE-ELIGIBLE <sha>" is written when Events, One add and flag-off are all green on one dev head; otherwise the report names the latest eligible head. The report lists the quarantine and tonight's quarantine changes.
- **tools/harness/PROMOTION_TEMPLATE.md:** start from the latest GATE-ELIGIBLE sha. If dev's head differs, ask Dan: wait for tonight's nightly, or a same-day gate (the full set on local builds + one live dev pass, one view). Then the freeze, Stages 1–4, and pre-approval only in Dan's own message.

## The smoke set (smoke.events: the build --pre-push runs)
**Which build's smoke changed:** only events, because policy.incubate.build is events, so that is where --pre-push runs. Dan's list replaced its three Events walks (events-walk, household-events-walk, event-delete; phone). Those stay mapped to the Events files, so they run before a push as closest walks whenever Events code changes. one-add (incubate --build one-add) and flag-off (the hotfix-on-main smoke) are unchanged.

Times from the dry run (events build, 4 workers):

| walk | min |
|---|---|
| one-add | 0.9 |
| shop-burst · phone | 0.9 |
| toasts | 1.2 |
| others | 4.1 |
| cold-shop | 0.7 |
| categories-persist (short) | 0.7 |
| meal-auto-add (short) | 0.8 |
| wagon · phone | 1.6 |
| picker-frame · phone | 0.3 |
| picker-frame · desktop | 0.3 |
| budget-goal | 0.5 |

- **≈ 5 min wall time** (summed 12 min), inside the 10-minute target. Nothing busted it; others (4 min, it needs the one house with a pair) sets the pace.
- **cold-shop vs ask-offline:** cold-shop 0.7 min, ask-offline · phone 3.8 min (31/31); both green on the events build. Pick: cold-shop.
- **Short forms:** categories-persist (row 1: create, reopen, reload, saved; no pair) and meal-auto-add ("plan": the This Week card). Their full forms are unchanged and run nightly.
- idle-tap runs only through smokeIf (connectivity code), as before.
- **Also registered on the events build after they passed there:** sheet-keyboard (89/89), sheet-frame (55/55, 64/64), vf-head, meal-head, item-head. They were one-add-only, so the pre-push build would have left them to the nightly; now they can be closest walks for sheet changes.

## Proofs
- **First real smoke run** (5cfb391, --smoke): 11/11 green; Jest 1903/1903 in each of the four modes; every house read back clean; 7.6 min including Jest and the build (built in 2.6 min, alongside Jest).
- **Dry run:** a UI-only no-op (a comment in FieldCard.js), from the change to "VERDICT: PUSH" in **7.9 min** (target ≤ 15). 14/14: the 11 smoke + 3 closest (vf-head, sheet-keyboard, toast-place). Post-push left: categories-persist, sheet-frame · phone, list-scroll · phone. The no-op commit was dropped locally and never pushed; the push itself is seconds.
- **Post-push, detached,** on that diff against dev (--no-relay, so no test entry on the relay): 3/3 PASS in 4.6 min. The relay append runs for real on the first real post-push.
- **Ask path** (fake, uncommitted, planned with --head WORKTREE):
  - a migration file → ASK BEFORE PUSH ("kind data: migrations / edge functions");
  - a write RPC line in useProvisions.js → ASK BEFORE PUSH;
  - a comment-only line in checkQueue.js → PUSH ("kind comment");
  - a copy change in App.js → PUSH.
- **Quarantine,** with simulated history (two --record-machine-fail for toasts): toasts was written into walkmap quarantine, dropped from the pre-push smoke ("Quarantined: toasts (smoke)"), kept in the nightly's full set; Jest red on a smoke list holding it. Restored after (quarantine [], no history).
- **Promotion template:** it cites GATE-ELIGIBLE. The live nightly proof waits for tonight's 02:30 run (the first GATE-ELIGIBLE line and the exp/one-add skip).

## Didn't fit in 10 minutes
Nothing. Notes:
- --post-push holds the house lock while it runs (~5 min), so a --pre-push started meanwhile waits for it.
- Quarantined walks still need their "(quarantined)" mark seen in a real run's table: the code is in, and no walk is quarantined today.

Stopped at dev.
