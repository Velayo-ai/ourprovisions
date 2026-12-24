# CLAUDE.md — OurProvisions

This file gives Claude Code standing context and routines for this repo. It is
read automatically at the start of every Claude Code session.

---

## Project

OurProvisions — a collaborative household grocery & provisioning app. Part of
Velayo Inc. ("Live Better. Live Smarter."). Founder/engineer: Dan Holmes.

**Stack:** React (Create React App), Supabase (Postgres + RLS), Clerk auth,
Vercel hosting, Anthropic Claude API.
**Branches:** `dev` -> preview (dev.ourprovisions.velayo.ai); `main` -> production
(ourprovisions.velayo.ai).
**Key files:** `src/App.js`, `src/hooks/useProvisions.js`, `src/supabaseClient.js`.
**Docs (`docs/`):** Canonicals `SESSION_LOG.md`, `ROADMAP.md`, `ARCHITECTURE.md`
(plus `DEV_SETUP.md`) stay at `docs/` root. Feature specs (`SPEC_*.md`) live in
`docs/specs/{active,built,retired}/` — NOT `docs/` root (lifecycle folders since
2026-07-11, commit `0303397`).

---

## Git discipline

- Commit before switching branches — uncommitted changes have been lost before.
- Workflow: commit -> push dev -> test -> merge to main -> push main.
- **`git push <branch>` ships EVERY local commit on that branch, not just the one
  you mean to send.** So if a commit is meant to stay local for review (e.g. a
  SESSION END docs commit with no handoff merged, Step 5), do NOT push that branch for any *other* work
  until it's handled: either warn me first, or keep the review-only commit off the
  branch you're pushing. "Leave X local" and "push Y from the same branch" cannot
  both hold. (Happened 2026-07-23: the SESSION END docs commit rode a later dev
  push for a bugfix — dev only, main untouched.)
- `CI=true` on Vercel treats ESLint warnings as errors — every declared variable
  must be used. Report unused vars; don't silently delete.
- **The design chat writes only to `origin/handoff`, and only under `handoff/`:**
  `SPEC_*.md` and `PROMPT.md` mid-session (ordinary commits on top) and `design_handoff.md` at its
  SESSION END (one fresh orphan commit, force-pushed, carrying any spec not yet
  filed on dev). It never writes to `dev` or `main`; all code reaches `dev` through
  Claude Code, where the tests run. A download into `handoff/` is the fallback when
  its push fails. (Ruled 2026-11-21 [Velayo OS].)
- **Reports travel by the relay branch, `origin/relay`.** Every report I'd otherwise
  paste into the design chat also goes there as `relay/REPORT.md`, one ordinary commit
  per report (the branch was created as an orphan on first use). The file starts with
  a header line: `Reported: <YYYY-MM-DD HH:MM ET> · dev <sha> · main <sha> · re: <the
  prompt it answers>`, then the report exactly as shown here. Write only
  `relay/REPORT.md` on that branch (the nightly run's script writes `relay/NIGHTLY.md`;
  both go through `tools/harness/relay-put.sh`, which replaces one file and keeps the
  other; `tier.js --post-push` appends its walks to `REPORT.md`). Never merge it or check it out into the working
  tree: build the commit with a temporary worktree or `git commit-tree`. Pushing to
  `relay` needs no approval (it deploys nothing and touches no code); every other push
  rule stands. The report is still shown here as usual; the relay is a copy for the
  design chat. (Ruled 2026-11-21 [Velayo OS].)

---

## Architectural facts to respect (see docs/ARCHITECTURE.md for detail)

- **`catalog_items.is_global`** is the ownership discriminator. `true` = seed item
  (system-owned; members can Hide but never Delete). `false` = custom item
  (household-owned; any member can add/Delete; can also Hide).
- **Foreign keys referencing `catalog_items` are `NO ACTION` with exactly five
  deliberate exceptions** — `household_staples` (CASCADE, 016), `meal_ingredients`
  (CASCADE, 025), `list_item_events` (SET NULL, 046; *events release, never
  block*), and `ask_shelf_items` + `household_item_photos` (CASCADE, 077;
  preference rows, like staples). Everywhere else Postgres blocks deletion of a referenced row, so
  deletes that touch referenced catalog rows must be multi-step SECURITY DEFINER
  RPCs (or soft-delete via `deleted_at`), never a plain `delete`. Do not
  "normalize" the exceptions back; see ARCHITECTURE's FK section.
- **The shared list is sacred** — no per-user view preference (Hide, filter) ever
  suppresses what's on the shared list. Hide lives in the browse layer only.
- **SHOP list renders from the RPC**, not from `catalogMap` (the `listRows` pattern).
- **Ask is LIVE ON PROD** (since 2026-11-16, main `085c9d2`): `REACT_APP_FEATURE_ASK=on` has ONE
  Vercel entry per environment — Production `DUS4ySH83Bcu1r4L`, Development + Preview
  `g47gI8SKGQMJlQ6c` (`src/lib/featureFlags.js`; only the exact string `"on"` is on). Toggle an
  environment by editing its own entry; never merge them. 077 → 086 are on both databases.
- **Prod rollback is Vercel Instant Rollback to an existing deployment, never a redeploy of an
  old commit** — a redeploy rebuilds with today's env (the flag would come back on).
- **`meal-photo-sweep` runs the item-photos pass on prod** (v2 from `085c9d2`, 2026-11-16) but stays
  a dry run while prod's `SWEEP_LIVE` is unset — turning it live is Dan's call. Run `deno check`
  before any deploy (the missing-RPC skip is not type-checked); in this repo:
  `npx -y deno@2 check --node-modules-dir=none index.ts` from the function's folder.
- **A migration pasted into the SQL editor arrives with CRLF line endings,** so `md5(prosrc)`
  differs from the file. Read back with `md5(replace(prosrc, E'\r', ''))`, or apply through the
  CLI (`supabase db query --linked -f`). (085 on dev, 2026-11-16: `e5fb61d2…` stored, `e1efdee7…` file.)

---

## SESSION START — orient before briefing

When I type "SESSION START" (or "session start"), do this first.

### Step 0 — handoff check
Before the briefing, fetch `origin/handoff` and `origin/dev`, then classify the
**handoff sha** with the same test as SESSION END Step 0. The handoff sha is the
last commit on the branch that touched the handoff file:
`git log -1 --format=%h origin/handoff -- handoff/design_handoff.md`.
Spec-only commits on the branch never count as a handoff.
- **In `origin/dev`'s SESSION_LOG** (`git show origin/dev:docs/SESSION_LOG.md`)
  → consumed; say so in one line.
- **In the local SESSION_LOG only** → merged, not pushed; the briefing's first
  line says so and asks to push.
- **In neither** → the briefing's FIRST line is
  `⚠ Unmerged design handoff <short sha> — <subject>. Merge it first?`
  Stop and wait. On yes: run SESSION END's Step 0 / 0.5 merge steps only
  (route DROPPED_FILES, merge into SESSION_LOG / ROADMAP / ARCHITECTURE, note
  the sha), commit docs, ask to push, then brief from the merged state.
  **This is a merge, not a SESSION END.**

Why: 2026-11-03, handoff `2fa9f00` landed 40 min after Claude Code's SESSION
END and the next SESSION START briefed from stale docs. (Ruled 2026-11-03
[Velayo OS].)

---

## BUILD — implement a spec from the airlock (mid-session)

When I type "BUILD" (optionally naming a spec, e.g. "BUILD swipe parity"):

### Step 1 — Locate the spec
First pull any specs the design chat pushed (see "Specs from `origin/handoff`"
under Step 0.5). Then list `handoff/`. Find the `SPEC_*.md` payload to build:
- If I named one, use it.
- If exactly one `SPEC_*.md` payload is present, use it.
- If several are present and I did not name one, list them and ASK which —
  do not guess.
- If none are present, say so and stop.

### Step 2 — Read it fully before touching code
Read the entire spec. Note its stated scope, its out-of-scope carve-outs, and
any warnings (especially grep-before-edit notes — line numbers in specs drift).

### Step 3 — Grep before edit
Specs reference line numbers from a possibly-stale tree. ALWAYS grep for the
exact current strings before authoring any `str_replace`. Never trust a spec's
line numbers.

### Step 4 — Implement as ONE scoped commit
Make only the change the spec describes. Separate logical changes = separate
commits — if the spec carves out follow-on work, do NOT bundle it. Respect the
"one tested change before the next" rule.

### Step 5 — Test on the deployed dev preview
Commit + push dev, then verify on dev.ourprovisions.velayo.ai — NOT localhost.
Local edits don't reach the deployed domain. Report what you verified.

**Run policy — Fast-dev mode: fast to dev, careful to prod, in force until the App Store launch**
(`docs/specs/built/SPEC_fast_dev_push.md`, built 2026-12-21; `tools/harness/tier.js`, `walkmap.json`
`policy.mode: "fast-dev"`; replaces Incubate mode, Dan 2026-12-10). Prod users are my family and a few households:
dev is the test kitchen, prod is careful. Each thing is tested where the test is truthful: logic in Jest, the
paths that must never break in the smoke set, look and feel on my phone, data in SQL proofs and read-backs,
"did we break something else?" in the nightly full set.
- **Before a dev push:** `node tools/harness/tier.js --pre-push --base origin/dev --run`. It runs Jest in all four
  modes and calm on, the smoke set (`walkmap.json` `smoke.calm`, ≤ 10 min) and the 1–3 closest mapped walks, on a
  local build of the head that it makes itself, with calm Home on as prod has it (the nightly still covers calm off). It ends with a VERDICT:
  - **PUSH:** all green and no data / auth / sync hunk. **Push to dev without asking.** The report opens with
    "Pushed to dev without asking" and lists what ran.
  - **ASK BEFORE PUSH:** a hunk of kind data, RLS, grants, auth, or the sync / poll / offline queues
    (`policy.incubateEscalate`, read hunk by hunk), or anything bound for main or prod. Ask me, as before.
  - **RED:** push only if each red is a named setup miss or sits in an area the change doesn't touch (say
    which); otherwise fix it.
  - Either chat may recommend the slow path up front with a one-line reason (a new feature, a change across
    areas, fragile code, a risk the walks don't cover). I decide.
- **After the push:** `node tools/harness/tier.js --post-push --base <old dev> --head <pushed sha> --run` runs
  the rest of the mapped walks against dev in the background and appends them to `relay/REPORT.md`. Reds are
  fixed forward on dev; they don't block.
- **Look and feel is my call:** layout, keyboard, AutoFill, gestures, motion and copy need my phone. A harness
  PASS is not evidence for them. Walks with the stand-in keyboard report "simulated".
- **The full set** (every build, both views) runs nightly at 02:30 and on "full test". A green nightly on a dev
  head writes `GATE-ELIGIBLE <sha>` to `relay/NIGHTLY.md`. **A promotion starts from the latest GATE-ELIGIBLE
  sha** (`tools/harness/PROMOTION_TEMPLATE.md`). If dev's head differs, ask me: wait for tonight's nightly, or
  run a same-day gate (the full set on local builds plus one pass of the live dev site in one view).
- **Quarantine:** a walk with two machine-reason failures in 7 days goes into `walkmap.json` `quarantine`
  (tier.js adds it). It's out of smoke and every verdict, still runs nightly, and every report lists it. Fix it,
  then release it after 3 clean nightlies. A walk that catches a real bug is never quarantined.
- **Reruns:** at most one labelled rerun. If it smells like the test machine (network stalls, TLS drops), note it
  in the report, record it (`tier.js --record-machine-fail <walk> --reason …`) and move on.
- **Dev never waits for the nightly.** A PUSH verdict goes to dev when it's ready, day or night. The 02:30 full run
  is the catch-all for whatever is on dev by then; it's never a reason to hold a push, a walk or a new build. Only a
  promotion to prod waits for it (GATE-ELIGIBLE). What asks me first is unchanged: migrations, write RPCs, anything
  bound for main or prod. (Prompt cd20625, 2026-12-21.)
- **Feature switches:** only for genuinely risky changes, not by default.
- Docs-, tests- or harness-only changes: Jest only. Keep `walkmap.json` current: a new walk or a new file area is
  mapped in the same round (an unmapped file runs the smoke set, and tier.js says to map it).
- Every run that resets the harness houses holds the **house lock** first (a lease on dev,
  `tools/harness/houselock.js`); a second runner waits, then refuses, naming the holder. A post-push run holds
  it too, so a pre-push started while one runs waits for it.

**Always, in either mode:** migration read-backs and the grants rule; never a destructive data change without a
backup path; ask before every push to main and every prod write; prod rollback = Vercel Instant Rollback; the
relay report.

**Scale mode — from the App Store launch** (not in force now). To switch: set `walkmap.json` `policy.mode` to
`"scale"` and mark this block in force in place of Fast-dev mode. Quick and close modes, as written 2026-12-09
(SPEC_parallel_testing, revised 2026-12-01; `tools/harness/tier.js`, `walkmap.json` "policy"):
- While building, after each change: Jest + the walks `walkmap.json` maps to it.
- **Close mode (the default):** at the end of every build prompt, before reporting —
  the FULL SET, both views (`node tier.js --branch <b> --base-url <preview> --run`, or
  `--full`). Also always required: on any push to dev (an Events round excepted, below), on any promotion (on the exact
  commit, plus the deployed-build checks), nightly, and on "full test".
- **"Quick" prompts** (design iteration on `exp/*` only: copy, spacing, colour, layout):
  Jest + mapped walks (`tier.js --quick`), then report, with "Quick — full set pending"
  in the report. The close of a quick round runs the full set.
- **"Events round"** (dev work gated by EVENTS_ENABLED or in Events-only files, nothing bound for main;
  `tier.js --events-round`; Dan 2026-12-09): per prompt, Jest (events off and on), the mapped walks and the full
  Events build set, both views; then push dev on my yes, run the event walks on the preview, and report with
  "Events round: flag-off / one-add sets pending". Those two full sets run once per round: before my phone walk of
  the round or at the end of the day (a green nightly on the same dev head counts). A round closes when I walk it or
  type "full test". It escalates to close mode, and the report says why, on `policy.shared` code, an app change
  outside the Events flag (tier.js reads each hunk), a file not in `walkmap.json`, or anything bound for main or prod.
- **Auto-escalation:** a Quick change that touches shared code (sync / polling,
  `useProvisions.js`, connectivity, auth, the DB layer, migrations, `lib/shopCheck.js`,
  `lib/othersChanges.js` — `policy.shared`) or any file not in `walkmap.json` runs close
  mode anyway, and the report says why.
- Docs-, tests- or harness-only changes: Jest only. Keep `walkmap.json` current: a new
  walk or a new file area is mapped in the same round.
- Every run that resets the harness houses holds the **house lock** first (a lease on
  dev, `tools/harness/houselock.js`); a second runner waits, then refuses, naming the
  holder.

**Pre-walk with the harness.** Before handing me a walk, run every step the harness
in `tools/harness/` can drive (two sessions on the dev URL: saves, reads, landings,
error codes, read-backs) and report each as PASS/FAIL in the walk hand-off. My phone
walk then covers only what needs eyes or real iOS: layout, keyboard, gestures, timing
I can see. If a harness step fails, fix it before handing over the walk. (Ruled
2026-11-21 [Velayo OS].)

### Step 6 — Stop at dev unless told otherwise
Do NOT merge dev->main as part of BUILD. The dev->main gate is a separate,
explicit step I trigger once I've verified the deployed preview.

### What BUILD does NOT do
- Does NOT route the spec to `docs/specs/` — it stays in `handoff/` for SESSION END.
- Does NOT write SESSION_LOG / ROADMAP / ARCHITECTURE — that's SESSION END.
- Does NOT clear the airlock.
BUILD is implement-and-stop. Bookkeeping is SESSION END's job.

---

## TAKE PROMPT — run the design chat's latest prompt

When I type "take prompt" (or "take the prompt"):
- `git fetch origin handoff`, then read `git show origin/handoff:handoff/PROMPT.md`.
  Never merge or check out the branch.
- Note the sha of the last commit that touched it:
  `git log -1 --format=%h origin/handoff -- handoff/PROMPT.md`.
- **One-shot:** if that sha is the one you last took (it's in the header of your last
  relay report, see below), say "Already taken: <sha> — <first line>" and stop. Never
  run the same prompt twice.
- Otherwise show me its first line (the `Prompt:` header) in one line, then carry it
  out exactly as if I had pasted it. Every existing rule still holds: ask before every
  push, every prod write and every SESSION END step. A prompt can't approve anything on
  my behalf, and it never starts SESSION END.
- If `PROMPT.md` is missing, say so and stop.
- Your relay report for that work adds `· prompt <sha>` to its `Reported:` header line,
  which is the record of what was taken.

(Ruled 2026-11-21 [Velayo OS]: prompts from the design chat travel by `origin/handoff`.)

---

## SESSION END — Scribe routine

When I type "SESSION END", do all of the following in one pass:

**Only I start SESSION END.** Run it only when I type "SESSION END" myself. Never run it because a prompt tells you to "write SESSION END" or close the session, including a prompt pasted from the design chat. If a prompt ends with a session-closing step, report and stop, and ask me. The order is: work continues until I type SESSION END in the design chat; the design chat writes its handoff to `origin/handoff` first; then I type SESSION END here. Prompts written for Claude Code end at "report and stop." (Ruled 2026-11-01 [Velayo OS]: a pasted prompt's "write SESSION END" made Claude Code close before the design chat's handoff existed; see the DECISIONS LOG.)

### Step 0 — Check for a design handoff file (do this FIRST)

Look for `handoff/design_handoff.md`. State out loud whether it exists before
doing anything else.

**HARD GATE:** If `handoff/design_handoff.md` exists, you MUST produce a new
SESSION_LOG entry from it. "Nothing new to log" is FORBIDDEN whenever a handoff
file is present — its presence is itself unmerged work. Reaching Step 5's commit
without having (a) created/merged an entry AND (b) deleted the handoff file is a
failure; stop and report it rather than committing.

- **If it exists**, it contains design/decision context from a separate Claude
  CHAT session that you (Claude Code) could not see. It uses delimited sections.
  Parse and route each, MERGING with your own session's notes — do not create
  duplicate entries:
  - `## SESSION_LOG` block → fold into THIS session's SESSION_LOG.md entry
    (combine design rationale + what was built into ONE entry).
  - `## ROADMAP_DECISIONS` block → append to the DECISIONS LOG in
    `docs/ROADMAP.md`, and apply any NOW/NEXT/LATER/DONE moves it specifies.
  - `## ARCHITECTURE` block → apply to `docs/ARCHITECTURE.md` (new tables,
    constraints, patterns, principles); bump its "Last updated" date.
  - After merging, **DELETE `handoff/design_handoff.md`** so it can't be
    double-applied. The content now lives in the committed docs.
    **Use a plain `rm handoff/design_handoff.md`, NOT `git rm`.** The airlock's
    `handoff/.gitignore` is `*` + `!.gitignore`, so the handoff is untracked and
    ignored — `git rm` fails with "pathspec did not match any files", and the
    deletion never appears in `git status`. The only tracked files in `handoff/`
    are `.gitignore` and `DESIGN_CHAT_handoff_prompt.md` (force-added).
    (Learned 2026-09-30.)
  - **A handoff merge is not done until its docs commit is on `origin/dev`.** The
    design chat reads SESSION_LOG / ROADMAP from `origin/dev`, so until the push
    lands it reads the handoff as unmerged. After the Step 5 commit, ask me, then
    push dev right away (pre-push range check first: `git log origin/dev..dev`).
    (Ruled 2026-11-03.)
- **If `handoff/design_handoff.md` isn't in the working tree, check `origin/handoff`:**
  `git fetch origin handoff`, then take the handoff sha:
  `git log -1 --format=%h origin/handoff -- handoff/design_handoff.md`.
  **Not** `git rev-parse origin/handoff`: the design chat pushes specs mid-session as
  ordinary commits, and those move the branch tip without carrying a new handoff.
  (Changed 2026-11-21 [Velayo OS].)
  - **If that sha already appears in `docs/SESSION_LOG.md`, the handoff is CONSUMED.** Say so,
    and treat it as "does not exist"; the HARD GATE does not apply. If the sha is in the
    local SESSION_LOG but not in `origin/dev`'s (`git show origin/dev:docs/SESSION_LOG.md`),
    it is merged but unpushed: do NOT merge it again; tell me and ask to push dev.
  - **Only an unseen sha is a new handoff.** Read it with
    `git show origin/handoff:handoff/design_handoff.md`, merge it as above, and note its commit
    sha in the SESSION_LOG entry. That entry is what marks it consumed next time.
  - Never merge or check out the handoff branch.
  - If a fetch fails with `Permission denied` under `.git/objects`, run
    `icacls .git\objects /reset /T /Q` and retry.
  - (Added 2026-11-01; consumed-sha check 2026-11-01; see the DECISIONS LOG.)
- **If it does not exist** (neither in the working tree nor on `origin/handoff`), proceed
  normally — log only what you witnessed.

### Step 0.5 — Route any payload files dropped in `handoff/`

The `handoff/` folder is an AIRLOCK, not a home. It has exactly TWO permanent
baseline files — `.gitignore` and `DESIGN_CHAT_handoff_prompt.md` — which you
NEVER move, modify, or delete. `design_handoff.md` is the reserved merge-and-delete
file handled in Step 0. EVERYTHING ELSE in `handoff/` is **payload**: files the
design chat produced for this build (specs, etc.) that must be filed to their
home and cleared out.

- **Specs from `origin/handoff` (do this first).** `git fetch origin handoff`, then
  `git ls-tree --name-only origin/handoff handoff/`. For each `SPEC_*.md` listed
  there that is NOT already in `docs/specs/**` and NOT already in `handoff/`, copy it
  in: `git show origin/handoff:handoff/<file> > handoff/<file>`. From then on it is
  ordinary payload, exactly like a hand-dropped file. Never merge or check out the
  branch. (Added 2026-11-21 [Velayo OS]: specs travel by the branch, not by download.)
- List the contents of `handoff/`. For every file that is NOT one of the two
  baseline files and NOT `design_handoff.md`, treat it as payload.
- The handoff's `## DROPPED_FILES` manifest (if present) tells you each payload
  file's destination and what it is. Follow it: e.g. move `SPEC_*.md` to
  `docs/specs/active/`.
- If a payload file is present but the manifest does not list it, do NOT guess
  and do NOT delete it — surface it to me and ask where it goes.
- **Payload files are gitignored too, so `git mv` does NOT work on them either**
  — it fails with "fatal: not under version control" (verified 2026-09-30).
  Route a payload file with a plain `mv`, then `git add` the DESTINATION path.
  Anything deleted from the airlock goes with a plain `rm`. `git mv` only
  applies to files already tracked — i.e. spec lifecycle moves *within*
  `docs/specs/` (Step 4), never a move out of `handoff/`.
- Default destination for a new `SPEC_*.md` with no explicit manifest destination
  is `docs/specs/active/` — a fresh spec hasn't shipped yet, so it is always
  `active/` (it graduates to `built/` on ship; see Step 4).
  Moving = `mv handoff/<file> docs/specs/active/<file>` then
  `git add docs/specs/active/<file>`. **NOT `git mv`** — the airlock is
  gitignored, so the payload is untracked and `git mv` fails outright. There is
  no history to preserve: the file's first commit is the one that files it.
- **Only `SPEC_*.md` has a lifecycle.** `PATCH_*.md` and `OBSERVATION_*.md` have no
  `active/`/`built/` equivalent — once merged into the docs and verified, they are simply
  DELETED from the airlock, exactly like the old `CATCHUP_*.md` handoffs. Their content
  lives on in SESSION_LOG / ROADMAP / ARCHITECTURE, not in `docs/specs/`.
- Before moving, ensure the destination folder exists — if the manifest names a
  destination path that isn't present yet, `mkdir -p` it first, then move. A
  move into a missing directory fails; don't let a new bucket (or a typo'd
  path) silently break routing.
- After routing, `handoff/` must contain ONLY the two baseline files. That clean
  state is the signal that nothing is pending.

### Step 1 — Update `docs/SESSION_LOG.md`
Prepend a NEW entry at the TOP of the `## LOG` section (most recent first), using
the SESSION LOG ENTRY FORMAT below. Single rolling file; do NOT create dated
per-session files. If a handoff was found in Step 0, this entry combines its
design notes with your implementation notes.

Tag each entry with its [SCOPE]: OurProvisions (app work in this repo) /
Velayo OS (the Harbour / company operating system) / Platform (shared product
infra) / Cross (more than one). This single log is the company journal for now;
the tag makes a future per-repo split a filter, not a migration. When a session
spans app and OS work, use Cross and note both in Completed.

### Step 2 — Update `docs/ROADMAP.md`
Move completed items to DONE (stamp with today's date), add new immediate
priorities to NOW, queue anything new under NEXT / LATER, record any model-level
decisions in the DECISIONS LOG (including any from the handoff), and update the
"Last updated" date.

### Step 3 — Conditionally update `docs/ARCHITECTURE.md`
Update ONLY if this session (or the handoff) changed the architecture: a new or
changed table/column, a new RPC, a schema constraint finding, a new cross-cutting
pattern, or a new design principle. If nothing architectural changed, LEAVE IT
UNTOUCHED. When you do update it, bump its "Last updated" date. If unsure whether
a change is "architectural enough," ASK me rather than guessing.

### Step 4 — Do NOT modify spec CONTENT; DO move specs on lifecycle change
Do not edit the content of a `docs/specs/**/SPEC_*.md` unless I am explicitly
building from a spec this session and ask you to update it. Specs are episodic,
not per-session.

But their FOLDER tracks lifecycle, so relocate on state change — in the SAME
commit as the state change:
- When this session marks a feature **DONE** in ROADMAP, `git mv` its spec
  `docs/specs/active/ → docs/specs/built/`.
- When a spec is **superseded** (design changed), `git mv` it to
  `docs/specs/retired/`.
Moving a spec is a lifecycle bookkeeping move, not a content edit — it does not
violate the "do not modify" rule above.

### Step 5 — Verify, then commit the changed docs

Before committing, verify the handoff was consumed:
- If a handoff existed in Step 0, confirm `handoff/design_handoff.md` no longer
  exists and its entry is now at the top of `docs/SESSION_LOG.md`. If the file is
  still present, you did NOT complete the merge — go back to Step 0; do not commit.
- Confirm the AIRLOCK is clear: `handoff/` now contains ONLY the two baseline
  files (`.gitignore`, `DESIGN_CHAT_handoff_prompt.md`). If any payload file
  remains, Step 0.5 is incomplete — finish routing it (or ask me) before committing.
- Confirm no spec drift: if this session moved any feature to DONE in ROADMAP,
  verify its spec was `git mv`'d from `docs/specs/active/` to `docs/specs/built/`
  (per Step 4). A shipped feature with its spec still in `active/` means the
  lifecycle move was missed — fix before committing.

Then:
`git add docs/ handoff/` (stage doc changes and any payload files moved into
`docs/specs/` — `docs/` covers its subfolders). Note: this stages NOTHING for
the `design_handoff.md` deletion, because that file is gitignored and untracked
— it is removed from disk with `rm` and never appears in the commit. An empty
`handoff/` in `git status` is the expected, correct result, not a missed step.
`git commit -m "docs: session log + roadmap [+ architecture] — <YYYY-MM-DD> <short goal>"`
Do NOT push without asking me. If this SESSION END merged a design handoff, ask
right away: the merge is not done until the commit is on `origin/dev` (Step 0).
With no handoff merged, leave the commit local for my review unless I say push.

### Rules
- Infer today's date from the system date.
- Velayo voice: concise, action-verb led, honest about what's unfinished.
- Match the existing file formats exactly.
- **SESSION_LOG is append-only.** Never edit a past entry after the fact — the log
  records what was believed at the time. Corrections to a prior entry are appended as a
  dated addendum line under that entry's heading (`> **Addendum YYYY-MM-DD:** …`), the
  original text left intact. By contrast, `ROADMAP.md`, `ARCHITECTURE.md`, and the specs
  describe CURRENT state and are corrected in place.
- Never claim work as done if it's half-finished — that goes in Unfinished.
- The "Next session" SESSION START block must include a clear "Done when".
- Scope discipline: do NOT file Velayo OS / Platform work as OurProvisions
  history. If a session is purely OS/Platform (e.g. building the Harbour), tag
  it [Velayo OS] and flag to me that it likely belongs in the velayo-os log,
  not this app's, once that repo's docs exist.

### SESSION LOG ENTRY FORMAT
```
### [YYYY-MM-DD] — [SCOPE] — [GOAL]
**Goal:** [one sentence]
**Completed:**
- [past-tense, action-verb led, max 7 items]
**Unfinished:**
- [honest list, or "None"]
**Next session:**
SESSION START
Goal: [logical next goal]
State: [what's working, what's live, what's broken]
Done when: [clear success condition]
**Files updated:** [list or "None"]
**DB changes:** [list or "None"]
```

### ROADMAP STATUS KEY (do not change)
- NOW — actively building this week
- NEXT — clearly defined, ready to start
- LATER — planned but not yet spec'd
- DONE — shipped and live (always stamp with month/date)

---

## Handoff format reference (what design chats produce)

A design chat session produces `handoff/design_handoff.md` with these delimited
sections (any may be omitted if nothing applies):
- `## SESSION_LOG` — session-log entry focused on decisions/design.
- `## ROADMAP_DECISIONS` — DECISIONS LOG rows + any roadmap moves.
- `## ARCHITECTURE` — structural changes (tables, constraints, patterns, principles).
- `## DROPPED_FILES` — manifest of payload files (specs, etc.) dropped into
  `handoff/` alongside the handoff, with each file's destination.

Both the handoff and its specs arrive on `origin/handoff`. Specs can also arrive
mid-session, ahead of the handoff. A download into `handoff/` is the fallback.
Step 0 consumes `design_handoff.md` (merge + delete). Step 0.5 pulls specs from the
branch, then routes the payload files named in `## DROPPED_FILES` to their homes. `handoff/` is an AIRLOCK: its
only permanent residents are `.gitignore` and `DESIGN_CHAT_handoff_prompt.md`;
everything else passes through and is cleared each SESSION END.

---

## Notes for working in this repo

- Surgical edits beat large multi-file rewrites. Grep for the target
  function/variable, view the exact line range, then make the change.
- For Supabase function changes, verify the save with
  `select pg_get_functiondef(oid) from pg_proc where proname = '<name>'` — the
  SQL Editor has silently kept old versions before.
- After any deploy, hard-refresh (Ctrl+Shift+R) all clients before judging a
  multi-client fix — stale JS produces false negatives.
- When catalog rows are soft-deleted (`deleted_at`), every catalog read path must
  filter `deleted_at IS NULL` (list RPC, browse load, catalogMap build).
- **Every new-table migration revokes from `public`, `anon` AND `authenticated`
  before granting, then reads `information_schema.role_table_grants` back.**
  Supabase's schema default privileges give a new table ALL to `authenticated`,
  and RLS does not cover all of it — `TRUNCATE` bypasses RLS outright, and
  "no UPDATE/DELETE policy" only holds while the role has no privilege that
  sidesteps policy evaluation. Revoking from `public` alone removes none of the
  explicit role grants. The apply script's closing SELECT must show the
  granted set EXACTLY (e.g. `INSERT,SELECT`), never "no anon row" alone.
  (Caught on dev 2026-09-10: 046's first apply left `authenticated` with
  DELETE…TRUNCATE…UPDATE on an append-only table.)
