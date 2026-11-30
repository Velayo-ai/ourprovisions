Reported: 2026-11-30 00:23 ET · dev c6e7f54 · main 42f89b4 · re: Hotfix to prod — the desktop sheet fix only (01839c5), Part 1 (prepare; stopped for Dan's go)

**Ready for "go". Nothing is pushed.** The hotfix commit 138f93c is local only, on branch hotfix/sheet-frame; its parent is 42f89b4. main, dev and prod are untouched.

## The tree: main 42f89b4 + 01839c5 alone

**How it was built:** a cherry-pick in a scratch worktree, giving 138f93c "Desktop: sheets size to the phone frame, not the window…". Nothing else from dev went in: no one-add work, no harness, no migration.

**Two conflicts, both one-add code that main doesn't have:**
- View & organize's opening tag: dev's line carries the one-add "View and filter" label.
- The More asks sheet's body: dev's carries the one-add MoreAsksSheet branch.

In both I kept main's code and applied only the maxHeight change.

**The diff, 42f89b4..138f93c:** 5 files, +32 / −14. The +/− change lines are identical to 01839c5's own (sorted diff, no difference). The whole change:
- **App.js:**
  - every viewport-sized sheet cap becomes `var(--op-frame-h, <its old unit>)`: the meal sheet 88vh, the no-shop checklist 40vh, the new member welcome, the place panel 85vh, the welcome and Edit place 94vh, New item and More asks 88vh, and View & organize;
  - one new desktop-only block. It sets `--op-frame-h: calc(100dvh − 48px)`, caps every `.modal-overlay > .modal` to the frame and scrolls it, and makes `.modal .lib-sheet-btns` sticky.
- **AskScreen.js:** `.ask-editor` height `100dvh` → `var(--op-frame-h, 100dvh)`, plus its comment.
- **SheetPanel.js:** the cap → `calc(var(--op-frame-h, 100dvh) − 24px)`.
- **Tests:** SheetPanel.test.js and askRail.test.js, their expected strings only.

**CSS sizing only.** There is no JS logic change and no change to the flag-off behaviour other than the desktop caps. One thing to note: on main, `.lib-sheet-btns` is used by the flag-off Filter meals sheet (App.js:2204), so on a desktop its Clear / Show footer is now pinned while the sheet scrolls. It is desktop-only, and the same kind of change as the Ask editor's pinned footer.

**No change outside src/:** no tools/, migrations/, supabase/, package.json, the lockfile or public/.

**Prod's database is not touched.** There is no migration and no new or changed DB call, and the harness only ever talks to dev (rest.js refuses anything but dev's ref).

## Build and tests on that exact tree (Ask on, one add off)

- **Jest:** 1371/1371 (87 suites).
- **CI=true build:** compiled successfully as main.10c3ae7e.js.
- **Bundle markers:** op-frame-h ×14, op-one-add:on ×0 (main has no one-add CSS selectors), op-ask:on ×1.

## sheet-frame on a local build of that tree

**Desktop (in the desktop Chrome, media checked first): 42/42.** That covers Edit ask, New ask, View & organize, New meal, the recipe view, Edit meal, Give, the place panel, Edit place, Account and Wrap up, at both 1280×800 and 1280×700.

**Phone: 21/21.** All 20 phone measurement lines are identical to prod's tree (42f89b4, before the fix).

## The full flag-off set on that local build, every walk from a reset

Phone views ran in the usual Chrome and desktop views in the desktop Chrome. Every shop-burst run teed its full log. Nothing was skipped; nothing needed an infra retry.

**Phone views:**

| Walk | Result |
|---|---|
| one-list-walk | 77/80 (see below) |
| picker-frame (phone cases) | 8/8 |
| cold-shop | 4/4 |
| idle-tap | 5/5 |
| wagon | PASS |
| ask-offline | 31/31 |
| shop-burst | PASS |
| Undo-all loop ×10 | PASS, 0 misses |
| offline-walk | 60/60 |
| qty-burst | 20 bursts, all pass |
| qty-race | 0 losses in 80 rounds |
| version-walk | 15/18 (see below) |
| app-wide | 23/24 (see below) |
| empty-state | 7/7 |
| rotation | 105/105 |
| top-band | 7/19 (see below) |
| verify-walk | 47/48 (see below) |
| sheet-frame | 21/21 |
| see-walk | FAIL, no pass/fail line (see below) |

**Desktop views:**

| Walk | Result |
|---|---|
| picker-frame | 4/4 |
| wagon | PASS |
| ask-offline | 31/31 |
| shop-burst | PASS |
| Undo-all loop ×10 | PASS, 0 misses |
| sheet-frame | 42/42 |

**Every non-pass also happens on prod's own tree.** I built 42f89b4 locally (no hotfix, main.41ddc9ef.js) and ran the same walks from resets:

| Walk | Hotfix build | Prod's tree (42f89b4) | Why |
|---|---|---|---|
| one-list-walk | 77/80 | 77/80 | the 3 RUM span checks need a deployed build's RUM token (the walk's known local result) |
| version-walk | 15/18 | 15/18, same three | two V3 build-tag checks read "dev · local" on a local build; "no Ask Test pill" |
| app-wide | 23/24 | 23/24, same check ("pill Ask Five, hand-over false") | Ask run not started |
| see-walk | ERROR `null.click` after filling 22 items | identical error | stale walk |
| verify-walk | 47/48 | 47/48 | the same set-up precondition (scrollY 260) |
| top-band | 7/19 | 8/19, 7/19, 8/19 over three runs | header-pixel hashes after rotation; nondeterministic, the same failing set |

- **Ask-run reach:** see-walk, version-walk and app-wide can't reach an Ask run in the test house's current state. That is the same on prod's tree, so it isn't from the hotfix. Follow-up: these older walks need updating.
- **Not run, by design:**
  - ask-off.js and flagoff-extra.js test an Ask-OFF build, and prod has Ask on;
  - ask-run.js, step.js and ask-desk-repro.js are tools, not walks;
  - the one-add walks don't apply to prod.

**Final reset:** PASS (dev test house).

## Rollback target

The current production deployment: dpl_EsjL79W4avnHfgLDhR1Dg8dKivhs (ourprovisions-6szvoeujo-dan-valeyos-projects.vercel.app), main 42f89b4, main.62a9028f.js. It is READY and aliased to ourprovisions.velayo.ai.

## After "go" (planned)

- Push 138f93c to main only. Read dev's head before and after; it must stay c6e7f54.
- Confirm the production deployment is READY with the new bundle, op-frame-h present and Ask on.
- Run a signed-out smoke test.
- Record in the report and in memory that **main = dev's history minus the one-add work, plus this cherry-pick.**
  - The next tree-identity promotion from dev already contains 01839c5, the same fix.
  - The tree diff dev → main will then show this hunk as already present, so there is nothing to lose.
  - If dev ever reverted it, a tree-identity promotion would drop it from prod, so the range check must look for op-frame-h.

**Heads now (git ls-remote):** dev c6e7f54, exp/one-add c6e7f54, main 42f89b4.

**Stopped for Dan's "go".**
