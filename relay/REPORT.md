Reported: 2026-12-02 16:43 ET · dev 863ec95 · main 5bbb4da · re: Dan — merge the 2026-11-29 + 2026-12-02 design handoffs (local handoff/ drop) INTO the 2026-12-02 entry (80159ee); results feeder spec → built, the other two → active; Dan's prod walk done

# Design handoffs 2026-11-29 + 2026-12-02 merged (MacBook Pro) · docs only · main untouched

**Heads** (`git ls-remote`):

| | before | after |
|---|---|---|
| dev | 80159ee | **863ec95** |
| main | 5bbb4da | 5bbb4da (unmoved) |

**Commits on dev:**
- **f8a871c** docs: the handoffs merged into the 2026-12-02 entry and sections; three specs filed.
- **863ec95** CLAUDE.md: handoffs arrive as a local drop in `handoff/` while the design chat's pushes are refused (Dan's ask).
- No code, migrations or harness changed. dev = 80159ee (the Windows desktop's implementation-only SESSION END, pushed first on Dan's call) + these two.

## Merged — no duplicate entry
- **SESSION_LOG:** the existing [2026-12-02] entry now carries both design chats.
  - "Design handoff pending" became "merged".
  - Completed gains: one add's design (11-27 → 29: three tabs, the feeder standard, plan then add, show the result), the 12-02 round (promote early, the sync rule, two-motion wrap-up, the trip question dropped, confirm on the first answer, the run policy), Dan's prod walk, travel prep, and the Velayo OS record below.
  - Unfinished, Next session and Files are rewritten to match.
- **ROADMAP:**
  - **27 DECISIONS rows:** 14 from 12-02 (the antivirus row folded into the existing "no cmd.exe" row), 12 carried from 11-29, and 1 Velayo OS row (handoffs travel as a local drop).
  - **NOW 0:** read one add's first signals on prod, then the first-run design in demo order with the welcome change, then dd8fef3 → dev in the next build session.
  - **NEXT:** CI + network conditions, RUM audience tagging, Events, plus small items (FJsil1Zod63pd4N5 + the Cody polling session, price_hint, feeder small items).
  - **LATER:** a new "One add follow-ons" section (receipt entry, inferred test trips, name-based aisle icons, store inventory / learned stores, VPN-off baseline, Provisions 2.0, starred meals / Ask on meals / reviewed-line memory).
  - **DONE:** one add, the four fixes and the desktop hotfix now record the walks and checks as done.
  - The handoff's moves were already applied by 80159ee (one add and the four fixes in DONE).
- **ARCHITECTURE:**
  - "One add": confirm on the first answer, `seedRowKey`, 090 + 091 additive-only on prod, the rollback path.
  - Carried from 11-29: the Results / Feeder pattern, notice tones, `canReach`, the wagon's pointer capture, built-in "Other", `exp/*` previews with branch-scoped flags.
  - Harness: `houses.json` retired, and how the nightly launches.
  - Repo workflow: the local-drop path.

## Dan's prod walk
- **Done.** Dan walked prod at 14:10 ET on 2026-12-02: "perfect".
- **The earlier owed checks are closed too:**
  - the four fixes, walked on prod with the idle test passing (11-29 handoff);
  - the desktop-sheets hotfix, confirmed on desktop (relay 66d0970).

## Specs and the airlock
- `SPEC_results_feeder_standard.md` → `docs/specs/built/`.
- `SPEC_harbour_feeder_pattern.md` and `SPEC_parallel_testing.md` → `docs/specs/active/`.
- None of the three had an older copy in `docs/specs/`.
- `handoff/design_handoff.md` was deleted, along with a Finder `.DS_Store`. `handoff/` now holds only `.gitignore` and `DESIGN_CHAT_handoff_prompt.md`.
- The `handoff/` folder itself wasn't committed.

## Velayo OS record
- **Design-chat pushes to `origin/handoff` are refused** at the chat session's permission level. The GitHub App checked out fine on 2026-12-02 (ourprovisions selected, code read/write).
- Until that changes, handoffs travel as a local drop in `handoff/`. This is recorded in SESSION_LOG, a ROADMAP decision, ARCHITECTURE's repo workflow and CLAUDE.md.
- The Claude app's pending permission request (repo creation + Dependabot alerts) was left unaccepted on purpose.

## Left for later
- **dd8fef3 → dev:** next build session (it's code).
- **The Windows desktop:** it has a local `handoff/PROMPT.md` (12-01, taken) that per its report wasn't cleared. Remove it there with a plain `rm` when convenient.

Stopped.
