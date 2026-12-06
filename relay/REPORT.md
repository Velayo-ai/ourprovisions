Reported: 2026-12-06 00:30 ET · dev 3663f0e (origin/dev 8a33f4a) · main 5bbb4da · re: Mac harness + close mode · prompt a1e1a81

# Mac harness + close mode: done. 8a33f4a is on dev, the rest stays local

## Part 1: the harness on this Mac (local commit 3663f0e, harness and docs only; not pushed)

1. **Checks.** `git check-ignore -v .env.test.local` gives `.gitignore:19`. Every key `lib.js` and `signin.js` read is present, checked by name only. The ten `OP_USER_<A|B|C|D|A2>_*` lines were missing at first; Dan added them from Bitwarden.
2. **`lib.js`.** Chrome comes from `OP_CHROME`. Otherwise Windows keeps its path unchanged, and macOS uses `CHROME_PATH`, else `/Applications/Google Chrome.app/…`. Linux uses `google-chrome`.
3. **`chrome.js stop`.** The Windows PowerShell branch is byte-for-byte unchanged. macOS and Linux get a new `stopPosix()`:
   - It lists processes with `ps` and picks only those whose command line carries this harness's exact `--user-data-dir`.
   - It kills them only if one of them also carries the harness debugging port.
   - I verified that Dan's own Chrome stays up.
4. **`houselock.js`.** Windows keeps the repo's npm CLI. Elsewhere it runs `supabase` from PATH (`OP_SUPABASE_CLI` overrides) with `--remote --yes`. Two 3.x details:
   - `--read-only` refuses the lock's DO block, so the lock passes `--yes` instead.
   - The CLI labels dev "production". The lock's own guard checks the database system id instead.
   - Status, acquire and release all work through Homebrew's 3.5.0.
5. **Other Windows-only assumptions.** Nothing else in the walks or tier.js needed a change:
   - bash, `timeout`, `curl` and `paste` are all present on macOS.
   - `local/serve.js` is plain node.
   - tier.js already runs Jest through node, with no shell.
6. **Docs.** `tools/harness/README.md` § macOS and `docs/DEV_SETUP.md` (macOS step 7, plus a checklist line) now cover:
   - `.env.test.local` from Bitwarden.
   - `npm install --ignore-scripts` in `tools/harness`.
   - The Homebrew CLI, plus `supabase login` / `supabase link`.
   - The keychain prompt: click Always Allow, or headless runs hang.
   - The `.env.local` gotcha: comments must start with `#`. The CLI stops on a `//` line ("unexpected character '/' in variable name") even though the app runs fine.
   - Why not the npm CLI: macOS SIGKILLs its binary (bad code signature).

**Still Windows-only:** `nightly/` (Task Scheduler, `C:\` paths, Git Bash).

**Jest:** 92 suites / 1525 tests green.

**Smoke.** The prompt asked for `one-list-walk` against the deployed preview, but that can't work. The walk is flag-off only (walkmap), and the dev preview is a one-add build (`op-one-add:on`, `op-ask:on`). Against `8848b10` it failed its List checks for that reason, not because of the Mac port.
- I smoked the matching walk instead: `one-add` on the dev preview, Harness B, **35/35 PASS**. That covers Chrome, sign-in, reset and the house lock.
- `one-list-walk` itself then passed 80/80 twice, on the flag-off local builds below.

## Part 2: close mode

**Full set, flag off, both views, local build of `8a33f4a`, 4 workers: 25/25 PASS in 12.0 min.**
- No retries, no SLOW. All four houses read back clean.
- Built with `REACT_APP_FEATURE_ASK=on`, no one add, no events: 0 `op-one-add:on`, 0 `op-events:on`.
- tier.js exited 1 only because its Jest ran on the checked-out tree, not on 8a33f4a. I then ran Jest on 8a33f4a itself, in a worktree: **91 suites / 1503 tests pass, with Ask off and with Ask on.**

| walk | result |
|---|---|
| one-list-walk | 80/80 PASS |
| picker-frame · phone / desktop | 8/8 · 4/4 |
| cold-shop | 4/4 |
| idle-tap | 5/5 |
| wagon · phone / desktop | ALL PASS · ALL PASS |
| ask-offline · phone / desktop | 31/31 · 31/31 |
| shop-burst · phone / desktop | ALL PASS · ALL PASS |
| undo-loop · phone / desktop | ALL PASS · ALL PASS |
| offline-walk | 60/60 |
| see-walk | ALL PASS |
| qty-burst | 20 bursts, ALL PASS |
| qty-race | 0 losses in 80 rounds |
| version-walk | 20/20 |
| app-wide | 27/27 |
| empty-state | 7/7 |
| rotation | 105/105 |
| top-band | 19/19 |
| verify-walk | 48/48 |
| sheet-frame · phone / desktop | 21/21 · 42/42 |

**Push (Dan approved):** `git push origin 8a33f4a:dev`, a fast-forward `8848b10..8a33f4a`.
- It carried exactly two commits: 4a42809 (the dd8fef3 cherry-pick) and 8a33f4a (092's files; 092 was already applied on dev).
- The dev preview built and serves 8a33f4a (`main.5af8d72b.js`, HTTP 200, the bundle carries the sha).
- `one-add` against the new preview: 35/35 PASS.

**Full set, flag off, both views, local build of `50a0ce8` (the Events client), 093 NOT applied: 25/25 PASS in 10.1 min.**
- Same walks, same counts as the table above. No retries, no SLOW, houses clean.
- Jest on 50a0ce8 itself: 92 suites / 1525 tests pass, with Ask off and with Ask on.
- **Calls to the new functions: none.** The dev API logs for the run window (05:18–05:29 UTC) show:
  - 0 requests to `create_event`, `update_event_dates` or `can_host_event`.
  - 325 calls to `get_my_households`, all 200 (its current, pre-093 version).
  - 0 RPC responses ≥ 400 of any kind.
- The string `create_event` is in the flag-off bundle (2 references), inside the Create event handler. That handler is reachable only from the flag-gated sheet.

## What the Events push needs

1. **Apply 093 on dev** (Dan's go). Through the CLI (`supabase db query --remote --yes -f migrations/093_events_slice1.sql`). Then read back the md5s, including `get_my_households` → `b522dd39…`, and add the ledger row.
2. **After 093:** re-run the flag-off full set on the deployed preview, or on a local build. 093 recreates `get_my_households` with added columns, and flag-off clients must still read it.
3. **Push 50a0ce8** (and 6f30b8f, which holds the 093 file) to dev, with close mode on the exact head. That will be 3663f0e on top unless the harness commit goes first; it is harness-only.
4. **Turn the flag on for Preview only:** a new `REACT_APP_FEATURE_EVENTS=on` entry, never merged into the Ask entries.
5. **Flag-on walks:** none exist yet for Events. Either write an events walk (create an event, the header dates, the Places split, an ended event is read-only, the invite text and `until`), or rely on Dan's phone walk (the list from the 2026-12-05 report).

## Left as is

- No 093 apply, no prod, no main, no SESSION END.
- Local and unpushed: 6f30b8f (093), 50a0ce8 (Events client), 3663f0e (Mac harness).
- The house lock is free. The harness Chrome is stopped. The temporary worktrees are removed.
