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

## Run

**Every walk starts from a clean reset** (2026-11-29): run walks through `runwalk.sh` with `OP_RESET=remote` (or
`OP_RESET=local` for a local build) — it restarts the harness Chrome and runs `local/reset-state.js` first (no open
trip, no list rows, no custom or hidden items, no meals or open placements, only the standing asks, every `op_*`
storage key cleared), and a reset that doesn't read back clean is that walk's FAIL. A walk that prints no pass/fail
line is a FAIL too. `OP_RESET_DRY=1 node local/reset-state.js remote` shows what a walk left behind.

```
OP_RESET=remote bash runwalk.sh "dev · one-list-walk" timeout 900 node one-list-walk.js
```

**Per push: smoke + mapped; promotions: the full set** (SPEC_parallel_testing Phase 1, 2026-11-30). `tier.js` reads
`walkmap.json` and the push's diff, picks the tier and says why each walk is in it; `--run` runs them (each from its own
reset, desktop views in the desktop Chrome below) and prints the report table (walk · Chrome · result · retry · time):

```
node tier.js --base <before> --head <after>                         # the plan only
node tier.js --base <before> --head <after> --run --out report.md   # run it (dev URL; --base-url <preview> for exp)
node tier.js --full --build one-add --run                           # a promotion / "full set": every walk, both views
node tier.js --full --build flag-off --target local --run           # main / a hotfix, against a local build on :3000
```

A changed file no rule covers, or an App.js / useProvisions.js hunk no line rule matches, means the full set — and
`walkmap.json` gets the new rule in the same round. `runwalk.sh` retries ONCE, labelled "PASS on retry (infra: …)",
only an attempt that died before its first check with an infrastructure error (net::ERR_*, a navigation timeout, a
browser disconnect); a failed check is never retried (`local/retry-probe.js` proves both).

**Four test houses, four workers** (SPEC_parallel_testing Phase 2, 2026-11-30). `houses.json` lists every house the
harness may touch, by name and id: Cody Test House (the legacy one) and Harness A–D, each owned by its own Clerk dev user
(harness-a…d; Harness A also has harness-a2, a real second member for `others.js`). Logins: `.env.test.local` at the
repo root (gitignored; `OP_USER_<A|B|C|D|A2>_EMAIL / _PASSWORD`) and Bitwarden — never printed, logged or screenshotted
(`signin.js` masks any email in what it logs). `OP_HOUSE` (a name) picks the house; `local/reset-state.js` REFUSES any
house not in `houses.json`, or a name that resolves to another id, before any write (exit 4), pins the app to the house
and reads the header back.

```
node tier.js --full --build one-add --workers 4 --final-reset --run       # the full set on 4 workers, ~12 min
```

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
npm install                      # puppeteer-core only; no browser download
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
