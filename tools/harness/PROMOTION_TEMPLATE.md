# Promotion prompt — template (SPEC_fast_dev_push, 2026-12-21)

For the design chat, writing a promotion prompt for Claude Code; and for Claude Code, taking one. Copy the block below into `handoff/PROMPT.md` and fill in the `<…>` parts. Prod is careful: every stage still asks Dan unless his own message pre-approves Stages 2–3 for this one promotion.

## Where the sha comes from

- **Start from the latest `GATE-ELIGIBLE <sha>` line in `relay/NIGHTLY.md`** (`git show origin/relay:relay/NIGHTLY.md`). The nightly writes that line only when all four builds are green on that dev head: Events, One add and flag-off (both views), calm (phone view), and Jest. Quarantined walks don't count.
- **If dev's head is not that sha**, Claude Code asks Dan before anything else:
  - **(a) wait for tonight's nightly** (02:30), then promote its GATE-ELIGIBLE sha; or
  - **(b) run a same-day gate** on the head: the full set on local builds (`tier.js --full --build <b> --target local --run` for calm, events, one-add and flag-off), plus **one** pass of the live dev site in **one** view. A green same-day gate counts as GATE-ELIGIBLE for this promotion only.
- **Freeze:** once a promotion is called, the cited sha is what ships. Work pushed to dev after it waits for the next promotion. If dev moves, the promotion still ships the cited sha (by tree identity), or waits for the next nightly. It never re-gates.

## The prompt

```
# PROMPT — Promotion of dev <sha> to prod

Written <date ET> by the design chat. Prod main <current main sha> (rollback target: <its deployment id>).

## Gate
- GATE-ELIGIBLE <full sha> from relay/NIGHTLY.md (<night ET>). Dev head now: <sha>.
  If dev's head differs from the GATE-ELIGIBLE sha, ask Dan: wait for tonight's nightly, or run a same-day gate.
- What ships (dev <sha> vs main): <one line per change>. Dan's phone walk of the visible changes: <done / owed>.
- Quarantine at the gate (from NIGHTLY.md): <none / list> — these were not part of the green.

## Stage 1 — Read only
- The diff main..<sha>: the files, the migrations not yet on prod (<numbers>), anything that is not app code.
- A migration that is harmless to the current prod app may go ahead of the app, on Dan's yes; say why it's harmless
  (e.g. "<main sha> doesn't read these tables").

## Stage 2 — Migrations on prod (ask Dan, unless he pre-approved)
- Each migration through the CLI, then the read-backs: every function's CR-stripped md5 = dev's and the file's, grants
  exact, ACLs, RLS on.
- User-free checks in a rolled-back savepoint (the RAISE inside it), plus the backfill counts. Never create or
  impersonate users on prod.

## Stage 3 — main by tree identity (ask Dan, unless he pre-approved)
- main = a commit of <sha>^{tree} on <current main>, pushed fast-forward. diff origin/main..<new> before the push.

## Stage 4 — Deployed checks
- The production deployment READY on the new main; the bundle carries the markers (today: `op-ask:on`, `op-one-add:on`, `op-events:on`, `op-where-bar:on`, `op-calm-home:on`, once each; plus <new ones>) and no `REACT_APP_VERCEL_` text (a flag the code reads but Vercel doesn't set makes the build paste every public setting into the bundle); a signed-out headless load;
  the prod data checks (<list>). Rollback = Vercel Instant Rollback to <deployment id>, never a redeploy.

## Report and stop
- Relay report: GATE-ELIGIBLE sha, stages done, deployment, bundle, rollback target.
```

## Pre-approval

Dan may pre-approve Stages 2–3 for one promotion, in his own message ("if green, go through"). A prompt can't. A real failure always stops it: any local failure, a migration proof, a read-back mismatch, or a named watch item.
