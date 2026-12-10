Prompt: Run policy: Incubate mode until the App Store launch (CLAUDE.md + tier.js)

**Guard:** if your last relay report doesn't carry `prompt 81d72ec`, finish that round first (including its push and report), then do this.

Dan, 2026-12-10: OurProvisions is in **incubation**, not scale. Prod users are Dan's family and a few households. Speed of learning beats catching every bug, as long as no one loses data or trust. **The App Store launch is the first step toward scale**, and it switches the policy back to today's close mode.

## The rule (replace the Run policy's defaults in CLAUDE.md; keep it short, in the existing style)
**Incubate mode (until the App Store launch):**
- **Per prompt (dev):**
  - Jest (both of the build's modes) + the walks walkmap.json maps to the change, on the build that matters (Events while it has a flag, else One add). One view is enough unless the change is layout.
  - Push dev on Dan's yes and report. Then Dan's phone walk covers the look and feel.
  - No preview reruns unless a mapped walk failed there.
- **The full set** (every build, both views, then the preview) runs:
  - **nightly** (a green nightly on the same dev head counts);
  - **before any promotion to main/prod**, on the exact commit, plus the deployed-build checks;
  - on "full test".
  - The Events round's "once per round" sets fold into this.
- **Escalate to the full set per prompt only for:**
  - migrations or anything changing data, RLS or grants;
  - auth;
  - the sync / poll / offline queues (`policy.shared`'s data paths);
  - anything bound for main.
  - **Plain UI or copy changes in shared files don't escalate.**
- **Reruns:** at most one labelled rerun. If it smells like the test machine (network stalls, TLS drops), note it in the report and move on.
- **Feature switches:** only for genuinely risky changes, not by default.

**Always, in either mode (unchanged):**
- migration read-backs and the grants rule;
- never a destructive data change without a backup path;
- ask before every push to main and every prod write;
- prod rollback = Vercel Instant Rollback;
- the relay report.

**Scale mode (from the App Store launch):** today's close-mode rules, as written now. Keep that text in CLAUDE.md under a "Scale mode" heading so switching back is one edit.

## Implement
- **tier.js:** an `--incubate` mode, the default while `walkmap.json` `policy.mode` is "incubate". It plans the per-prompt set above, prints the mode and any escalation reason, and leaves `--full` / close mode unchanged.
- **walkmap.json:** `policy.mode: "incubate"` and `policy.incubateEscalate` (the data/auth/sync paths).
- **Jest only** for this change (harness and docs). One commit. Ask Dan, push dev.
- **Report:**
  - the new CLAUDE.md lines verbatim;
  - a dry run against b532853, showing what incubate would have run vs what close mode ran;
  - your estimate of the per-prompt time.
- Relay report: re: incubate mode · prompt <sha>. Report and stop. No SESSION END.
