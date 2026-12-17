Prompt: BUILD SPEC_household_categories (migration 100) on dev: Step 0 first, then build. Report and stop at dev.

Context: Dan's 12-17 phone walk. A new category disappears when View & filter reopens, and Edit item doesn't offer it. The cause is that categories aren't saved. This builds SPEC_manage_categories D9 (decided 11-06) and D5, and retires the 11-10 prune.

Before anything else:
- SESSION END for design handoff 981d748 has not run here yet. Don't run it. That's mine to start. Just note it in your report.
- Start from origin/dev eaa1429 (the sheet-keyboard fix, already pushed). Run `git log origin/dev..dev` first. If anything unpushed is there, list it and ask me before building on it.

1. Pull the spec from origin/handoff: handoff/SPEC_household_categories.md. Read all of it, including Out of scope and the stop conditions.

2. Step 0 (read-only, dev and prod). Answer the spec's seven questions in the report. If #2 finds a seed item in a custom category, or #4/#5 finds a write path the trigger can't cover, STOP and report. Otherwise carry on.

3. Migration 100 on dev:
   - files: 100_household_categories.sql, 100_proofs.sql, 100_rollback.sql;
   - a parse check, then apply with `db query --linked -f`;
   - read back the table grants (exactly authenticated: SELECT), every RPC's ACL, the CR-stripped md5 of each function, and the backfill counts;
   - run the proofs.
   Write the prod copy with the system-id preflight, but do NOT apply it to prod.

4. Client, one scoped commit apart from the migration commit (spec H2 and H6):
   - one category list read from the table on the catalog poll;
   - the prune removed;
   - create, rename and delete through the RPCs;
   - "0 items · + Add item" on empty rows;
   - empty delete with Undo;
   - the Edit item picker complete.
   Grep before every edit. Don't bundle anything from SPEC_manage_categories' list → detail or Ask work.

5. Tests:
   - Jest in all four modes, adding the spec's Jest checks;
   - the new walk categories-persist (two sessions), mapped in walkmap.json;
   - a migration means the FULL SET this round (Incubate escalation), with the house lock held.
   Pre-walk every harness-drivable row of the spec's Done when table, PASS/FAIL.

6. Ask me before pushing dev. Main and prod stay untouched. Report with the relay header (add `· prompt <sha>`), then stop.
