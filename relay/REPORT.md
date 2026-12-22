Reported: 2026-12-22 00:31 ET · dev bab382d · main 0597c8a · re: Dan, "post-push 2054d16 had 2 FAILs: read both logs, harness or app, rerun just those two" + prompt cd20625 parts 1–2 · prompt cd20625

**Both were the test machine, not the app. Nothing to fix in the app.** Rerun once, labelled, at 00:14–00:24 ET (before the 02:30 nightly):

| walk | post-push 2054d16 | why | rerun |
|---|---|---|---|
| checkoff-jump · desktop | 0/1 FAIL | the first `page.goto` hit `net::ERR_SSL_PROTOCOL_ERROR` 30 s in; no app check ran | **15/15 ALL PASS** |
| household-events-walk · desktop | no RESULT line, 0 min | the job came back with no output at all: no reset line, no walk (its log file was still the 12-20 one). The spawn, not the walk | **112/113**: every app check PASS; the one FAIL is again `net::ERR_SSL_PROTOCOL_ERROR` on the walk's last `page.goto`, after the 095 checks and before clean-up (clean-up PASS) |

- Recorded both as machine fails (`tier.js --record-machine-fail`). household-events-walk now has two in 7 days, so tier.js **quarantined** it: dev **bab382d** (walkmap.json `quarantine`, Jest-only PUSH, 1953/1953 × 4 modes). It still runs post-push and nightly and is reported "(quarantined)"; release after the harness fix below and 3 clean nightlies.
- **Harness finding (why no infra retry):** runwalk.sh retries once only when an attempt fails before any check line. These walks print their catch-all `HH:MM:SS FAIL the walk ran to its end — net::ERR_…` as a check line, so a TLS drop on a page load is never retried. Worth a small fix: treat a FAIL whose only text is an INFRA_RE error as infra. Not done tonight.
- The TLS drops are this machine's (the same `ERR_SSL_PROTOCOL_ERROR` hit the beta-path walk on 12-21; curl to the same host was 200 three times right after).

**Prompt cd20625, taken now (not taken before: the last prompt taken was e22ce5d).**
- Part 1, the rule: CLAUDE.md's Fast-dev block gains "Dev never waits for the nightly …" — dev 16a6bfd (Jest-only PUSH, pushed).
- Part 2, the two budget-walk fixes: already on dev at 2054d16 (Dan's own ask, before this prompt) — "No prices yet" (dfe5276) and Home's old budget strip removed (95cb54b + 2054d16); report afa2fa2. Skipped here as done.
- Part 3, calm Home on exp/calm-home: in progress (branched from 16a6bfd). Step 0 read; no contradiction with the spec. Settled from the code:
  - Q2: no "{member}'s pick" — meal_placements has only `updated_by` (the last writer: reorder, ready, cook), not who put it on deck. Left out, no column.
  - Q5: "Invite your household →" opens today's invite share (handleInviteShare) straight from Home; shown on the empty list while the place has one member.
  - Gratitude Part A (`listCardState`) is not built: calm Home restyles the list states that exist (Live, In the cart, Build). Shopped waits for Part A.
  - Home's figures: the event card's count never followed the pill; the list's total and counts and the budget line did. Calm Home computes them from the All view (lib/homeCalm allViewFigures).
  Next report when the preview is ready.
