Prompt: finish SESSION END 2026-12-04 — no DONE row, push dev (8848b10), report on the relay

Dan's answers to your SESSION END questions (design handoff `1a9e149`):

1. **No DONE row.** You were right: DONE means shipped and live, and the Logbook is designed, not built. Keep "design done 2026-12-04" in the NOW block exactly as you wrote it. Change nothing else in the docs.

2. **Push dev.** First the pre-push range check: `git log --oneline origin/dev..dev` must show only `8848b10` (docs: session log + roadmap + architecture — 2026-12-04 …). If it shows anything else, stop and tell Dan, without pushing. If it's only `8848b10`, confirm with Dan as your rules require, then push `dev`. Do not touch `main`; it stays at `5bbb4da`.

3. **Report on the relay.** After the push, read `dev` and `main` back with `git ls-remote origin dev main` and post your SESSION END report to `origin/relay` as `relay/REPORT.md` through `tools/harness/relay-put.sh`. Header: `Reported: <YYYY-MM-DD HH:MM ET> · dev <new sha> · main 5bbb4da · re: SESSION END 2026-12-04 (design handoff 1a9e149 merged) · prompt <this prompt's sha>`. Include the heads before and after, what `8848b10` contains (SESSION_LOG / ROADMAP / ARCHITECTURE / the spec filed in `docs/specs/active/`), that the airlock is clear, and the DONE-row ruling.

Then report and stop. Do not start a build; the next session's plan (`dd8fef3` → dev, then BUILD `SPEC_logbook.md`, Step 0 first) waits for Dan's SESSION START.
