# tools/harness — signed-in headless walks on dev

Drives the real app on `dev.ourprovisions.velayo.ai` as the dev test account, in the local
Chrome, headless, so Claude Code can walk signed-in screens and take screenshots. Dev only.
(Ruled 2026-11-11: a Velayo OS tool; the test account never joins another household and
never touches prod.)

## Credentials

`.env.test.local` in the repo root (git-ignored by `.gitignore`, line 19 — prove it with
`git check-ignore -v .env.test.local` before writing it):

```
OP_TEST_EMAIL=dan+clerk_test@velayo.ai
OP_TEST_PASSWORD=<the password>
```

No `REACT_APP_` prefix on purpose: CRA bundles every `REACT_APP_*` variable into the public JS.
The scripts read the file themselves and type the values into Clerk's fields only; nothing here
prints, logs, screenshots or commits them. Dev Device Trust is on: the first sign-in from a new
browser profile shows "Check your email"; on dev, `+clerk_test` accepts code `424242`.

**Dev Clerk: password at sign-up is OFF since 2026-12-23** (`SPEC_welcome_and_sign_in` section 10). Clerk says
existing passwords keep working, and the pool users already have theirs, but `signin.js` types into
`input[name=password]`. **If walks fail at sign-in, look at this setting first:** the modal may now lead with a
code, or show no password field.

The walks sign in as the pool users, not the TEST account (its house, Cody Test House, is retired and `reset-state.js`
refuses it): the file also needs `OP_USER_<A|B|C|D|A2>_EMAIL` / `_PASSWORD`, ten lines. The whole file lives in
Bitwarden; copy it in from there. Check by name only: `grep -c '^OP_USER_' .env.test.local` is 10.

## macOS (2026-12-05, the MacBook Pro)

The harness was Windows-first; on a Mac:

1. **`.env.test.local`** from Bitwarden into the repo root (above); `git check-ignore -v .env.test.local` first.
2. **`cd tools/harness && npm install --ignore-scripts`**: puppeteer-core and Playwright (no browser download). The
   lockfile and `node_modules` are git-ignored. **WebKit, once per machine** (2026-12-09, the Safari pass:
   `local/checkoff-jump.js`): `node node_modules/playwright/cli.js install webkit` (into the user's ms-playwright
   cache, shared by every clone — the nightly's included). Its Chrome views use the installed Chrome (`channel: "chrome"`).
3. **Chrome:** `/Applications/Google Chrome.app` by default; `CHROME_PATH` (or `OP_CHROME`) for another. Linux falls
   back to `google-chrome` on PATH. `node chrome.js stop` kills only processes carrying this harness's exact
   `--user-data-dir` and only when one has its debugging port, so the everyday Chrome is never touched.
4. **The Supabase CLI:** the house lock (`houselock.js`) runs `supabase` from PATH on macOS and Linux
   (`OP_SUPABASE_CLI` overrides). Use Homebrew's (`brew install supabase/tap/supabase`, then `supabase login` and
   `supabase link --project-ref zxwtxjjmssykhqrghouf`, dev). Not the npm package's: on this Mac its 2.x Go binary
   was SIGKILLed for an invalid code signature. Windows keeps the repo's npm CLI. The 3.x CLI needs `--yes` to run SQL
   in a non-interactive shell (and `--read-only` refuses the lock's DO block), so the lock passes `--yes`. It also
   labels every linked project "production", the dev one included; the lock's guard checks the database's system id.
5. **The keychain prompt:** `supabase login` keeps its token in the macOS keychain. The first CLI call from a new
   program (node, the terminal) can raise "supabase wants to use your confidential information…". Click
   **Always Allow**. Unanswered, a headless run waits on it and looks hung. Run `node houselock.js status` once by hand
   after logging in.
6. **`.env.local` comments start with `#`:** the CLI reads the repo root's `.env.local` (the lock runs it from there)
   and stops on any other line: `failed to parse environment file: .env.local (unexpected character '/' in variable
   name)` for a `//` comment. CRA ignores such a line, so the app runs fine and only the CLI fails.
7. Shell tools: `runwalk.sh` and `tier.js` need bash, `timeout`, `curl` and `paste`, all present on macOS
   (`/usr/bin/timeout`).

Still Windows-only: `nightly/` (Task Scheduler, `C:\` paths, Git Bash). The nightly runs on the desktop.

## Run

**Every walk starts from a clean reset** (2026-11-29): run walks through `runwalk.sh` with `OP_RESET=remote` (or
`OP_RESET=local` for a local build) — it restarts the harness Chrome and runs `local/reset-state.js` first (no open
trip, no list rows, no custom or hidden items, no meals or open placements, only the standing asks, every `op_*`
storage key cleared), and a reset that doesn't read back clean is that walk's FAIL. A walk that prints no pass/fail
line is a FAIL too. `OP_RESET_DRY=1 node local/reset-state.js remote` shows what a walk left behind.

```
OP_RESET=remote bash runwalk.sh "dev · one-list-walk" timeout 900 node one-list-walk.js
```

**The run policy today: fast-dev** (`docs/specs/built/SPEC_fast_dev_push.md`, 2026-12-21; `walkmap.json` `policy.mode:
"fast-dev"`; CLAUDE.md says the same). **Before a dev push**, `--pre-push` builds the head locally (`out/prepush/`, the
calm build, prod's own flags since 2026-12-24) while Jest runs in all four modes and calm on, serves it, and runs **the
smoke set** (`smoke.calm`, ≤ 10 min) plus
the **1–3 closest** mapped walks (the most changed-line matches, then the shortest). It ends with a verdict: **PUSH** (to
dev without asking), **ASK BEFORE PUSH** (a hunk of kind data / grants / auth / sync, read hunk by hunk:
`policy.incubateEscalate` — `always` files on any change, `files` on a code change, other `src/` by their changed
lines; every mapped walk on the calm build then runs before the push, the asking files' own included, 2026-12-24), or
**RED**. **After the push**, `--post-push` runs the rest of the mapped walks against dev in the background
(it waits until dev serves the head) and appends them to `relay/REPORT.md`. **Quarantine** (`walkmap.json` `quarantine`):
a walk with 2 machine-reason FAILs in 7 days (`out/tier/machine-fails.json`; `--record-machine-fail` for one tier.js
can't see) is added by tier.js, left out of smoke, closest and every verdict, and still runs post-push and nightly,
marked "(quarantined)". Releasing one by hand: take it out of the list and give its old records `"cleared": "<date, why>"`; they
stay in the history and stop counting, later ones count. Walks with `"simulated"` (the stand-in iOS keyboard) say so in their summary.

```
node tier.js --pre-push --base origin/dev --run                              # before a dev push (exit 0 PUSH · 4 ASK · 1 RED)
node tier.js --pre-push --base origin/dev --head WORKTREE                    # plan the uncommitted tree (no --run)
node tier.js --post-push --base <old dev> --head <pushed sha> --run          # after the push (background; --foreground)
node tier.js --record-machine-fail <walk> --reason "<why>"                   # a machine miss (2 in 7 days → quarantine)
```

**Incubate** (`--incubate`, 2026-12-10 → 12-21) and the modes below stay available.

**The run policy before fast-dev: quick and close modes** (SPEC_parallel_testing, revised 2026-12-01; `walkmap.json` → `policy`; the
CLAUDE.md test step says the same). **Close mode, the default** — the end of every build prompt, any push to dev, any
promotion (on the exact commit), the nightly run, "full test": a change to `src/`, `migrations/`, `supabase/`, `public/`,
the package files or the Vercel config runs **Jest + the full set**: every walk of the build, both views, on 4 workers
(~13 min). Docs, tests or harness only → **Jest only**. A file the policy names nowhere runs the full set (fail safe) and
gets named in the same round. **Quick** (`--quick`; design iteration on `exp/*` only) runs Jest + the walks the diff maps
to and reports "Quick — full set pending"; it escalates to close mode, saying why, for shared code (`policy.shared`:
sync / polling, `useProvisions.js`, connectivity, auth, the DB layer, migrations, shopCheck, othersChanges …), an
unmapped file, or a branch that isn't `exp/*`. `tier.js` reads the diff, says which and why, and `--run` runs it (Jest
with the build's flag off and on; every walk from its own house's reset; desktop views in the desktop Chrome below):

```
node tier.js --branch exp/one-add --base-url <preview> --run --out report.md   # the newest head, from the last one tested
node tier.js --base <before> --head <after> --build flag-off --run           # dev (the dev URL is the default)
node tier.js --full --build one-add --base-url <preview> --run               # a promotion, the nightly run, "the full set"
node tier.js --full --build flag-off --target local --run                    # main / a hotfix / dev flag-off: a local build on :3000
node tier.js --quick --base <before> --head <after> --base-url <preview> --run   # a Quick round (exp/* only; may escalate)
node tier.js --tier --base <before> --head <after> --run                     # MANUAL ONLY: the old smoke + mapped tier
```

**Several pushes close together → one run of the newest head.** `--branch <b>` fetches `origin/<b>`, tests its head
from the last head tested for that branch, build and target (kept in `out/tier/tested.json`), and the report's
"Covers" line lists every sha in that range. `--settle <s>` waits until the branch stops moving for `s` seconds first.
Jest runs on the checked-out tree, and the report says so if that isn't the head tested.

`runwalk.sh` retries ONCE, labelled "PASS on retry (infra: …)", only an attempt that died before its first check with
an infrastructure error (net::ERR_*, a navigation timeout, a browser disconnect); a failed check is never retried
(`local/retry-probe.js` proves both). The manual tier (`--tier`, Phase 1) still maps a diff to smoke + mapped walks
through `walkmap.json`'s `smoke` / `rules` / `lineRules`: for a quick look while working, never as the push check.

**Did it work, apart from was it fast** (2026-11-30). A wait for the app gets 15 s to happen (`lib.FUNC_MS`) before it
fails. How long it took is recorded (`lib.waitSel`, and the walks' own poll helpers, named by selector or call line),
and compared with its **baseline, measured with the walk alone** (`timings-baseline.json`, per `<target> <build>`):

```
node tier.js --baseline --only wagon --repeat 3 --base-url <preview> --run   # one worker, one walk at a time; the median
```

Over 2× the baseline (and at least 500 ms over it) prints `SLOW …`: a note in the summary and the report's speed column,
never a FAIL. A wait with no baseline is listed as "not judged". Observation windows (watching that something does NOT
appear for n s) and fixed pacing sleeps are not waits and keep their length. Re-measure after editing a walk: a poll
wait is named by its line.

**The house lock** (2026-12-01). Before any run resets the harness houses it claims them: one lease row on dev
(`harness.house_lock`, its own schema, made by `houselock.sql`; reached as postgres through the Supabase CLI linked to dev —
no app login, no grants to the API roles) with the machine, runner, start and a 90-minute expiry. A second runner on any
machine waits (tier.js 120 s, a lone runwalk.sh 60 s), then refuses, naming the holder; a crashed run's lease expires.
tier.js holds it for the whole run and hands it to its walks (`OP_HOUSE_LOCK`); `node houselock.js status` says who has it.

**The flag-off local build** (prod's flags, dev's code): `CI=true REACT_APP_FEATURE_ASK=on REACT_APP_GIT_SHA=<sha>
REACT_APP_DEPLOY_ENV=harness-local REACT_APP_RUM_TOKEN=harness-local-not-a-token BUILD_PATH=<dir> npx react-scripts build`,
then `node local/serve.js <dir> 3000`. The tag reads "dev · <sha7>" (version-walk), and the dummy token makes the RUM
agent send its spans so one-list-walk reads them off the wire; the RUM endpoint refuses them (403), nothing is recorded.

**The events build** (2026-12-06; Preview's flags + Events): the same command with `REACT_APP_FEATURE_ASK=on
REACT_APP_FEATURE_ONE_ADD=on REACT_APP_FEATURE_EVENTS=on`, served on :3000, then `node tier.js --full --build events
--target local --run`. It runs `walks/events-walk.js` (phone + desktop) and Jest with Events off | on. The walk is
flag-on only (it refuses a page without `data-op-events="op-events:on"`) and needs 093 on the database. Its guest is
a fresh `+clerk_test` account made per run, in an isolated browser context of the same Chrome. Dev Clerk's bot protection (a CAPTCHA) never
resolves headless, so the guest carries a Clerk **testing token**, minted per run from `CLERK_DEV_SECRET_KEY` in
`.env.test.local` (the dev instance's `sk_test_` key, from Bitwarden; never printed; any other key is refused). Its
client is marked `captchaBypass`, the `@clerk/testing` way. The walk removes the
guest's membership, deletes both events and, where Clerk allows it, the account; the seeded home rows go with the next
reset.

**Nightly** (2026-12-01; `nightly/`). Dan's desktop only, from Windows Task Scheduler at 2:30 am, in its own clone
(`nightly/setup-clone.sh` → `C:\Users\mr_dh\op-nightly`, marked `.op-nightly-clone`; never a working copy), no Claude
session. Each night `nightly/nightly.sh` fetches, holds the house lock as "nightly" (renewing its 90-min lease every 20
min, `houselock.js renew`), and runs (1) every `exp/*` preview's full one-add set (it says when the preview isn't on the
branch head) and (2) dev's code built locally three times on localhost, each with its full set, both views, and Jest:
Events, One add, then flag-off. When all three are green on one dev head the report starts with `GATE-ELIGIBLE <sha>`,
which a promotion starts from (`PROMOTION_TEMPLATE.md`); `exp/one-add` and `exp/calm-home` are out (`policy.fastDev.nightlySkipExp`, 2026-12-21 and 12-25). A dev build is green only when its walks
and its Jest pass. A target whose head was green on its last nightly is skipped, but each runs at least weekly. Dev DB only. It
reports to `relay/NIGHTLY.md` (heads, the per-walk tables, SLOW notes, a "Last run" line — stale means the desktop was
off) through `relay-put.sh`. Register (once): `powershell -NoProfile -File tools\harness\nightly\register-task.ps1`;
the task starts Git Bash directly with nightly.sh's path. **No cmd.exe anywhere in the run:** Norton's IDP.Generic
command-line heuristic blocked one, from npm ci's install scripts, on 2026-12-02. So npm ci runs with `--ignore-scripts`,
packages are started as node + their own bin (never `npx`), and node never spawns with `shell: true`. Keep it that way.
The one PowerShell left is `chrome.js stop` (a visible `powershell -NoProfile -Command` that finds a harness Chrome by its
command line, with no bypass); Norton allowed it throughout the 2026-12-02 run. A manual trigger: `Start-ScheduledTask -TaskName "OurProvisions nightly harness"`; remove: `Unregister-ScheduledTask
-TaskName "OurProvisions nightly harness" -Confirm:$false`.

**Four test houses, four workers** (SPEC_parallel_testing Phase 2, 2026-11-30). `houses.json` lists every house the
harness may touch, by name and id: Cody Test House (the legacy one) and Harness A–D, each owned by its own Clerk dev user
(harness-a…d; Harness A also has harness-a2, a real second member for `others.js`). Logins: `.env.test.local` at the
repo root (gitignored; `OP_USER_<A|B|C|D|A2>_EMAIL / _PASSWORD`) and Bitwarden — never printed, logged or screenshotted
(`signin.js` masks any email in what it logs). `OP_HOUSE` (a name) picks the house; `local/reset-state.js` REFUSES any
house not in `houses.json`, or a name that resolves to another id, before any write (exit 4), pins the app to the house
and reads the header back.

```
node tier.js --full --build one-add --run       # the full set: 4 workers by default, a reset per house at the end
```

**Harness A is the aged house, on purpose** (prompt ff32fda, 2026-12-20). It carries the most history of the four
(at 2026-12-19: 1,276 meals made and deleted, 1,127 placements, all closed, 788 trips), the closest thing we have to a
household after a year or two of use. Its live state resets like the others; its HISTORY is never purged, rebuilt or
swapped out. A walk that passes on B–D and fails on A is a finding about aged households (2026-12-19: the placements
read hit PostgREST's 1000-row cap there and new meals lost their cards one time in nine), so rerun it on A, never
skip A, and report where the time or the rows go.

A walk that needs a second member (`needsPair`: others.js) only goes to Harness A; one that checks the one-member words
(`solo`: offline-walk) never does. A walk that asserts TIMINGS (`unloaded`: meal-confirm-timing) leaves the pool: tier.js
runs it after the pool has drained, alone, with every pool Chrome stopped — 4 workers on one desktop stall a browser
for seconds (2026-12-02: meal-auto-add's ✓ 6 s late while the server answered every request in < 100 ms). It times
in the page (performance.now + a MutationObserver from the tap), so the walk's own polling isn't in the number.

Worker w: house + user from `houses.json`; phone Chrome `:934w` `profile-w<w>`, desktop Chrome `:935w` `profile-desk-w<w>`,
the pair's Chrome `:936w` `profile-pair-w<w>` (others.js, Harness A only). Each profile signs itself in as its user on
first use (runwalk → `signin.js` with `OP_USER`). Making a house from scratch, the app's own way:
`OP_USER=X OP_HOUSE="Harness X" node signin.js` (the first sign-in's welcome names the place), then
`node local/make-house.js remote` (records the id), `local/mint-invite.js` + `local/join-pair.js` (the pair joins through
an invite link), `local/seed-house.js` (the standing asks + staples from `house-seed.json`, dumped from Cody Test House
by `local/dump-seed.js`).

**Desktop views need a desktop Chrome** (2026-11-30): headless Chrome 158 ignores CDP's `hover` / `pointer` media
emulation, so a page in the usual harness Chrome never matches the app's desktop rules (`(hover: hover) and (pointer:
fine)`) whatever viewport it has. Run desktop views in a second harness Chrome started with Blink's own settings —
its own port and profile (it signs in once, through runwalk), the usual Chrome untouched for phone views:

```
export OP_PORT=9336 OP_PROFILE=profile-desk OP_CHROME_FLAGS="--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2"
OP_VIEW=desktop OP_RESET=remote bash runwalk.sh "dev · wagon · desktop" node wagon-walk.js
OP_SHEET_VIEWS=desktop OP_RESET=remote bash runwalk.sh "dev · sheet-frame · desktop" node local/sheet-frame.js remote
OP_FRAME_VIEWS=desktop OP_RESET=remote bash runwalk.sh "dev · picker-frame · desktop" node local/picker-frame.js remote
```

`lib.applyView` (every `OP_VIEW=desktop` walk), `local/sheet-frame.js` and `local/picker-frame.js` check the media
first and FAIL outright in a Chrome that can't act as the view they claim.

```
cd tools/harness
npm install                      # puppeteer-core + Playwright; no browser download
node node_modules/playwright/cli.js install webkit   # once per machine: WebKit for the Safari walks (checkoff-jump)
node chrome.js start             # the local Chrome (OP_CHROME=<path> if it isn't in Program Files), headless, remote debugging on :9333
node signin.js                   # sign in (+ name the first place if the welcome sheet shows)
node ask-run.js                  # Browse → + New shelf (Ask Test) → Hand it over → out/ask-run.png
node step.js <name> <action> …   # ad-hoc: open | click <sel> | clickText <text> | type <sel> <ENV:VAR|text> | press | wait | eval | shot
node qty-race.js [--legacy]       # 085 V3: two writes at once via PostgREST (pick ∥ ±1 …), 20 rounds a case; --legacy = the lost-update control
node qty-burst.js                # 085 V5: 10 bursts of 5 fast + / − taps on one Browse row, throttled; screen never backtracks, server agrees
node version-walk.js [askLabel]  # SPEC_app_version_check pre-walk: stubs asset-manifest.json → notice, ✕, held in a run, offline, a failed fetch, Reload, the dev tag
node offline-walk.js             # SPEC_offline_checkoff slice 1 pre-walk (amendment Verify 1–8, 10): tab A offline / API-blocked reload, tab B as the second phone's token; adds and removes its own six items, puts other rows back
node chrome.js stop              # ALWAYS, when the walk is done
```

Screenshots and text dumps land in `out/` (git-ignored); the browser profile in `profile/`
(git-ignored — it holds the signed-in session, which is why `stop` is not optional).

## What it took to make this work (2026-11-11)

- **The user-agent is a browser-level flag.** Clerk will not load under the "HeadlessChrome"
  user-agent (`window.Clerk` stays undefined and the Sign In button stays disabled). A
  per-session `page.setUserAgent(...)` works only while that CDP session lives; the moment the
  script disconnects, the override is gone, Clerk tears down and the page reloads. `chrome.js`
  passes `--user-agent=<iPhone UA>` on the command line, so every session sees it.
- **One Node process per flow.** Connecting per step (a new CDP session each time) loses the
  modal and emulation state between steps. `signin.js` and `ask-run.js` each run their whole
  flow in one process; `step.js` is for poking at a page, not for driving a flow.
- **Clerk's modal fields are not inside `#clerk-components`.** That div exists and stays empty;
  `input[name=identifier]`, `input[name=password]` and the device-trust `input[name=code]`
  are found document-wide. The modal needs a beat after `Clerk.loaded`: tap Sign In, wait up
  to 5 s for the identifier field, tap again if it isn't there.
- **The app's own selectors used here:** `.home-welcome-btn.ghost` (Sign In), the welcome
  sheet's input (`placeholder="Home, The Smiths, Lake house…"`) and its Continue button,
  `button.cat-pill` containing "New shelf" / "Ask {Label}", `#new-shelf-label`, the
  `[role=radio]` targets, `[data-testid=new-shelf-catalog] button` rows, "Save shelf",
  `.ask-handover`, `.ask-run`.
- **Kill the harness Chrome by its profile path**, never `taskkill chrome.exe` — that would
  take the person's own browser with it. `chrome.js stop` does the right thing.
- Deploys reload the page: the app picks up a new build while it is open, so don't run a walk
  across a push.

## Local-build checks (`local/`) — Landscape = Staples

The scripts above drive the dev deployment. The ones in `local/` drive a **local production
build** (so a branch can be checked before it is pushed), still as the dev test account and
still against the **dev** database — `.env` / `.env.local` point there. Never prod.

```
# from the repo root
CI=true npx react-scripts build

cd tools/harness
node local/serve.js                          # serves ../../build on http://localhost:3000/ (leave running)
node chrome.js start
node -r ./local/use-local.js signin.js       # sign in at the local URL (its own session, separate from dev's)

node local/verify-walk.js                    # the spec's verify list: tap / hold rules, toast, portrait untouched, tablet + desktop negatives
node local/app-wide.js                       # every tab → Staples → back to the same tab and state; Ask-run opt-out; first-run hint; Shop add
node local/rotation.js                       # rapid rotate cycles with mid-rotation sizes: Helm at the bottom, Browse scroll restored
node local/top-band.js                       # header + status-bar area pixel-identical before/after rotation, every tab; measured top inset survives
node local/empty-state.js                    # the no-staples state (answers this page's household_staples reads with [])
node local/ask-off.js                        # Ask behind its flag: on a build WITHOUT REACT_APP_FEATURE_ASK, no Ask UI and ZERO Ask requests; "on" checks the inverse

node local/unlist.js Apples Bananas          # only if a check died midway: take its adds back off the test list

node chrome.js stop                          # ALWAYS
```

Each prints `PASS` / `FAIL` lines and a `DONE n/n passed` total; screenshots land in `out/`.
A different port: `OP_LOCAL_PORT=3100` for every command (and `node local/serve.js "" 3100`).

What they need, and what they leave behind:

- **The test place needs staples** (verify-walk, app-wide and rotation tap tiles) and **an ask
  with live tiles** on the Browse rail (app-wide hands it over to prove the opt-out). Cody Test
  House has both on dev.
- **They write to the test place's list** — adds and removes through the app's own buttons —
  and take their adds back off at the end. A run that dies midway can leave an item on the list.
- **They are Chrome emulation.** They cannot show iOS-only behaviour: the rotation animation,
  the on-screen keyboard, the status-bar tint, the installed app. Those stay phone checks.
- **A flip-and-back inside one frame** reaches the page as a single portrait-sized resize, so
  `rotation.js` holds each sideways step for at least two frames. A real rotation is far slower.
- `serve.js` sends `Cache-Control: no-store`: rebuild, and the next page load has the new build.
