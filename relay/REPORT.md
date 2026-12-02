Reported: 2026-12-02 14:03 ET · dev 2ff51bd · main 5bbb4da · re: PROMPT — Promote one add to prod (design chat, 2026-12-02; Dan's go 12:11, confirmed in Claude Code at the prod gate)

# One add is LIVE ON PROD — main 5bbb4da, dpl_8HL2z56z3Eb5JbxCoLWs9JaPT7ss

**Heads:**

| | Before | After |
|---|---|---|
| main | 138f93c | **5bbb4da** (fast-forward; checked with `git ls-remote`) |
| dev | 2ff51bd | 2ff51bd (unchanged) |
| exp/one-add | 20005be | 20005be (unchanged) |

**Production deployment:**
- **New:** dpl_8HL2z56z3Eb5JbxCoLWs9JaPT7ss, READY at 19:02 UTC, serving `main.c55aabf9.js`.
- **Before:** dpl_64ttPsk3WnUgb81dE1nvbd1aGCmN (138f93c, `main.b175ca8b.js`), which is the rollback target.

## Phase 1 — Prepare (no prod writes) · fully clean

**What ships: dev + dd8fef3.**
- **Why dd8fef3:** it changes only CSS selectors (the same rules, the same elements). It makes the flag marker mean something: a flag-on bundle carries `op-one-add:on` exactly once and a flag-off bundle never. Without it, every bundle spells the marker in its CSS, so no prod check could tell flag on from off.
- **dev + dd8fef3 is exp/one-add's tree,** the tree that passed close mode twice today.
- **Candidate 5bbb4da:**
  - a tree-identity commit on main, as at every promotion: tree = exp/one-add 20005be, parent 138f93c, so main fast-forwards;
  - `git log main..5bbb4da` = that one commit;
  - main 138f93c = dev b442419 + 01839c5, and dev already holds 01839c5, so nothing on main is lost.
- **The tree diff (138f93c → 5bbb4da):** 103 files, all app, harness, migrations or docs:

  | Area | Files |
  |---|---|
  | src (app) | 32 |
  | tools/harness | 66 |
  | migrations (090, 091 and their rollbacks) | 4 |
  | CLAUDE.md | 1 |

- **Commits main gains:** dev's 122 commits since the last promotion (b442419..2ff51bd: 75 app, 46 harness, 1 docs), plus dd8fef3. The full list is at the end.
- **The first candidate, ca7f79d, was replaced:** same tree, same parent, message reworded. Vercel embeds the commit message in the bundle (`REACT_APP_VERCEL_GIT_COMMIT_MESSAGE`), and ca7f79d's message quoted the marker. That made its flag-on bundle count 2 hits, and a flag-off build would have counted 1. Never put a marker string in a commit message.

**Schema compatibility: 090/091 are safe for 138f93c.**

Prod's schema was read read-only before anything ran: project ref **parpauldmbetptkmdwbd**, sysid 7606130613603586966, PG 17.6.

| Before | Prod value |
|---|---|
| list_items | no deleted_by / deleted_via |
| triggers on list_items | picked_by_guard, resurrect, status_changed_at |
| `get_current_user_id()` | present (needed by 090), identical to dev (55b5a732…), executable by `authenticated` (needed by 091's caller-run trigger) |
| `archive_trip_items` | **09e2a183…**, exactly the body 091's preflight requires; secdef; `authenticated=EXECUTE` |
| list_items ACL / RLS / policies | `authenticated=arwd`, RLS on, 4 policies 5eee2395… |
| remove / adjust / get_list bodies | ad4c6c7b… / 51141803… / a504014b… |
| `harness` schema | none |

Why both are safe for 138f93c:
- **They only add things:** nullable columns, a trigger that writes only those columns, and a new function 138f93c never calls.
- **What 138f93c does with `list_items`:**
  - updates of explicit columns: status, deleted_at, price;
  - one upsert, which revives a row; the trigger then clears the new columns;
  - `archive_trip_items`, whose signature, return type and ACL are unchanged; it now also writes `deleted_via = 'wrap_up'`.
- **138f93c's `deleted_by` reads are on the asks table (087),** not `list_items`.
- **Each migration's own fixture,** run on dev as `authenticated`, drives the paths 138f93c uses: add, remove, clear, revive, wrap up.

The price_hint drift is untouched: prod `numeric(10,2)`, dev `numeric`. Neither migration names `price_hint` or `catalog_items`.

**Flag mechanics.**
- `REACT_APP_FEATURE_ONE_ADD` is baked in at build time. Production had no such variable; Preview had one each for dev and exp/one-add.
- **The order:**
  1. migrations, read back, smoke of the live 138f93c;
  2. the Production variable set: the live bundle can't change;
  3. push main;
  4. the new build, with the flag on, takes over all aliases at once when READY.
- **There's never a half state:** the old flag-off bundle runs on the new schema (shown safe above) until the switch.

**Rollback plan** (written, not run):
1. **Flag off, no code revert.** Edit Production `REACT_APP_FEATURE_ONE_ADD` (id **SU0wdhYncsNht1uq**) to `off`, or delete it. Then redeploy main's current deployment from Vercel, so it rebuilds 5bbb4da with the flag off. Close mode proved that build: the flag-off pool passed 25/25 on this exact tree. It is a redeploy of the CURRENT commit, which CLAUDE.md's rule allows.
2. **Code revert.** Vercel Instant Rollback to **dpl_64ttPsk3WnUgb81dE1nvbd1aGCmN** (138f93c, built flag off). Not a redeploy of the old commit.
   - After an Instant Rollback, Vercel stops auto-promoting new main pushes until it's undone in the dashboard.
3. **Migrations stay in place either way.** They only add things and are proven safe for 138f93c and for the flag-off build.
   - `090_rollback.sql` and `091_rollback.sql` exist but aren't needed. If ever run, revert the client first: the flag-on client calls `get_list_removals`.

**Close mode on the exact candidate 5bbb4da:**

| Check | Result |
|---|---|
| Jest, Ask off / one add off | 1503/1503 |
| Jest, Ask off / one add on | 1503/1503 |
| Jest, Ask on / one add off | 1503/1503 |
| Jest, Ask on / one add on | 1503/1503 |
| Full set, both views, on 5bbb4da's preview (branch `exp/promote-one-add`; flag on via a Preview variable scoped to that branch; the bundle carried 5bbb4da with 1 `op-one-add:on`) | **37/37 PASS — no retries of any kind** |
| ↳ meal-confirm-timing, alone, +400 ms | ✓ 506 ms · toast 506 ms · bulk 455 ms; race and failed plan PASS |
| Flag-off pool: 5bbb4da's tree built locally, one add off, Ask on (0 `op-one-add:on`) | **25/25 PASS** |
| Final read-backs | clean, all houses, both runs |

- **How the preview got built:** the project's Ignored Build Step builds only main, dev and exp/*. So the candidate went to `exp/promote-one-add`; that branch is deleted now.
- Phase 1 was fully clean, so Phase 2 (ask) didn't apply.
- **This session's permission check stopped the first prod write.** Dan confirmed directly ("Go — promote now"), and Phase 3 ran.

## Phase 3 — Promote

**Migrations.** Applied through a Supabase CLI folder linked only to prod (`--workdir`). The repo's own link stayed on dev throughout, which the house lock needs. Before each migration, the folder's project ref and the sysid were checked. The prod copies are the files with the fixture block cut and the preflight accepting prod's sysid only; nothing else changed.

| | Applied (UTC) | Closing VERIFY on prod |
|---|---|---|
| 090 | 18:58:41–44 | committed · deleted_by uuid/YES · FK 1 · trigger on · stamp **02f326bd…** · removals **d87039c4…** (= 090's dev bodies) · removals ACL `authenticated=EXECUTE` · both secdef + `search_path ""` · list_items ACL, RLS, 4 policies 5eee2395…, remove / adjust / get_list / archive bodies unchanged · stamped_rows 0 · fixture_rows 0 |
| 091 | 18:58:55–57 | committed · deleted_via text/YES · check 1 · trigger on · stamp **cc6224af…** (runs as caller) · archive **97590587…** · removals **33190616…** (all three = dev's) · archive + removals ACL `authenticated=EXECUTE` · list_items ACL / RLS / policies / the other bodies unchanged · fixture_rows 0 |

**Independent read-back** (the read-only prod connection):
- both columns are present and nullable, with four triggers enabled;
- the three bodies are as above;
- `get_list_removals` is executable by `authenticated`, not `anon`;
- 0 stamped rows; live rows 84 before and after;
- `price_hint` is still numeric(10,2); still no `harness` schema.

**138f93c on the new schema:** a signed-out smoke loaded `main.b175ca8b.js` with HTTP 200 and no console or page errors. RUM showed `production` / `138f93c`.

**Env change:** `REACT_APP_FEATURE_ONE_ADD=on`, Production only, id **SU0wdhYncsNht1uq**, set at 19:00 UTC before the push. The Preview variables are as before:
- dev (SBk4YEdn…);
- exp/one-add (x08tEfcV…);
- **left over:** FJsil1Zod63pd4N5, scoped to the deleted `exp/promote-one-add` branch. It's harmless and can be deleted in the dashboard; the Vercel tools here can't delete variables.

**main:** pushed 5bbb4da at 18:59:51 UTC. `git ls-remote`: main 5bbb4da, dev 2ff51bd (didn't move).

**Deployment:**
- dpl_8HL2z56z3Eb5JbxCoLWs9JaPT7ss, production, READY at 19:02 UTC.
- It holds ourprovisions.velayo.ai, ourprovisions.vercel.app, ourprovisions-dan-valeyos-projects.vercel.app and ourprovisions-git-main-dan-valeyos-projects.vercel.app.
- **The served bundle:** `main.c55aabf9.js`, version tag **5bbb4da** (RUM `version`, from the commit sha).
- **The markers:** `op-one-add:on` 1 (flag on) and `op-ask:on` 1; the prod Supabase host is used.
- **One dev-ref hit,** which is RUM's URL-scrub list naming both hosts; the old prod bundle has the same one.

**Prod checks** (signed out, a fresh Chrome profile, no harness account, no writes):
- HTTP 200; the header reads HOME PLAN LIST (one add's tabs).
- No console errors, no page errors, no failed requests.
- RUM: 20 spans with environment `production` and **version 5bbb4da**.

## Owed: Dan's walk on prod (phone)
Home → + Add items → add 2 items · plan a meal · check off · wrap up (two motions: All done, then "Wrap up trip" with a light "Trip wrapped" toast, and no card).

## Rules kept
- No prod credentials and no harness account on prod; the harness and `harness.house_lock` are dev-only (prod has no `harness` schema).
- The trip question stays dropped.
- The welcome change isn't in this promotion.

## Commits main gained
5bbb4da carries the following:
- `5b97826` One add (Step 0): REACT_APP_FEATURE_ONE_ADD flag + bundle marker; harness OP_BASE_URL
- `d2ef9f4` One add A (R1): HOME · PLAN · LIST; #/browse lands on List; Plan is This Week only; Meals feeder; List status line
- `510071c` One add B (R2): the List picker becomes the feeder — aisle sections or A–Z, grid/list, + New item
- `90afae9` harness: local/one-add.js (the one-add Verify list, A–B so far) + local/rest.js (PostgREST as the test account, unlist with read-back)
- `3806ef4` One add C (R3): the rail on the feeder — ★ Staples · one Ask pill | aisles; the staples hint; swipe to star
- `72d1d58` harness: one-add.js — the rail (R3) and V5 (a chooser row starts the run; Close ends it on List); names read without the ★; rest.js waits for Clerk and reports a name no catalog row has
- `9f71dc1` One add D (R4): one sheet per feeder, "View & filter" — View → Filter → Manage → Clear / Show N
- `a14ff5f` harness: one-add.js — V6, both View & filter sheets (order, footer, Staples narrows Show N, Clear, Show); the Meals sheet skips with a reason on a place with no meals
- `6208a45` One add E (R5): one add control and one ✓ mark — circle +, then the teal ✓ + one line and the stepper
- `0e84a89` harness: walks on a build without Browse — oneadd-nav.js (List's + Add for adds, zeroing and Ask runs); shop-burst, wagon-walk and ask-offline-walk switch on the build's one-add marker; one-add.js R5 (✓ + "On the list", the stepper, − to off)
- `9f3098d` harness: oneadd-nav — Got it on the new member welcome (first walk on a new origin), DOM clicks to open / close the feeder, feederZero counts only rows that were on the list
- `2a78f70` One add: one results title — "This Week" and "Our list" share one style (flag on)
- `60b4c4c` One add: the Meals feeder matches the List feeder's chrome (flag on)
- `7921254` Item search layer: inside the desktop phone frame (List's + Add picker, the Ask's item search)
- `f656b54` One add: the Meals search row matches the List feeder's (flag on)
- `0387bed` One add: the Meals feeder moves onto the List feeder's full-screen layer (flag on)
- `5ca4733` One add: "+ New meal" in the Meals feeder — beside the first section header, and a search's no-match row (flag on)
- `1162ce0` One add: Home's list card near the top (flag on)
- `5c8cf25` One add: creating new things — search create with a guessed aisle, "+ New {aisle} item", the Meals new-meal cards (flag on)
- `62f6c7c` One add: empty List copy — "Plan a meal" reads "Build or choose a meal, and we'll add what it needs." (flag on)
- `f3fc3ef` One add: the rail rule, both feeders — Staples ∩ one category, categories single-select, Ask never selected (flag on)
- `330df03` harness: one-add.js reads the new search placeholders ("Type anything, or scroll and tap" / "Type a meal, or scroll and tap")
- `4bd03e1` One add: the landscape tip — empty List and Home's empty list card, phones with 8+ staples (flag on)
- `878bb82` One add: the Meals feeder in sections — By type (each "+ New {type} meal") or A–Z, from View & filter (flag on)
- `c2b42d6` One add: icons — text-only rail chips; meal types in the aisle icons' family on headers and photo-less cards (flag on)
- `66c5c79` One add: Home's list card, empty — LIST / "Let's build our list." + "+ Add items" (flag on)
- `45d8d29` One add: Home's meal card — "+ Add a meal", "Build or choose a meal, and we'll add what it needs." (flag on)
- `546c5d2` One add: a live count on Done, both feeders — "Done · N" after the first add, plain "Done" at 0 (flag on)
- `4fca49f` One add: This Week cards — "Add to list" before, the teal mark after; no Planned chip, no "Not on the list yet" (flag on)
- `8179e1a` One add: the Meals feeder's Done empties its search, as the List feeder's does (flag on)
- `6526e5b` One add: Home's ON DECK card follows This Week's rule — "Add to list", then the teal mark (flag on)
- `b100cde` One add: Home's highlight — the empty LIST card in the empty List's teal "Add items" treatment (flag on)
- `94ce65f` One add: the untyped meal card is a plain tile — the same band and size, no glyph (flag on)
- `d0b5713` One add: adding a meal adds its ingredients — every plan door goes through the add-ingredients path (flag on)
- `2673856` One add: un-planning from the feeder takes off only what that meal added and is still unchecked (flag on)
- `65eaa1f` One add: the Meals feeder comes back after a meal is deleted from its recipe view (flag on)
- `b9a41c9` One add: feedback — Done stays plain; the subtitle reports progress; the meals toast counts the items (flag on)
- `fdc511f` One add: offline when a meal is planned — plan it only; its card shows "Add to list" (flag on)
- `ecebf87` One add: "Review ingredients" under the This Week card's ⋯ — the on-hand sheet, to add skipped items (flag on)
- `125d68e` One add: "Cooked it" back beside "✓ Everything's in" — on This Week and Home's ON DECK (flag on)
- `d1137ad` One add: an all-on-hand meal planned fresh reads "Everything's in" — place it, then add (flag on)
- `24a6f7f` harness: week-card.js expects the mark at once — adding a meal adds its ingredients
- `15d6be4` One add: both feeders' search matches word starts, ranked — exact, then the name starts with it, then a later word (flag on)
- `b9181bb` One add: search layout in both feeders — matches first, the one-line create row after; the rail away while typing (flag on)
- `0a46ceb` One add: placeholders "Type anything to add" / "Type a meal to add", whole at 320 wide (flag on)
- `30d1be0` harness: return-add and search-rank check the search layout and the placeholder fit
- `dfa0d8e` harness: local/cleanup-flagoff.js — the "Flagoff …" items flagoff-extra leaves, deleted the app's way, read back
- `9d1d2a9` Item search layer: a finger scrolls the feeder rail sideways (both feeders) — the touch guard let only the list move
- `d356962` One add: Home's card headings one step below the greeting, Playfair regular; the empty list card's subtitle (flag on)
- `255c4b2` One add: both View & filter sheets — no list/grid choice; one ORGANIZE label; Meals type chips as aisle chips, no All; no + New meal (flag on)
- `74d3094` One add: plan, then add — planning only puts a meal on This Week (AUTO_ADD_INGREDIENTS = false, the code kept); a bulk card at 2+ waiting; skipped on-hand items never silent (toast + Review, the card's quiet line); No ingredients yet + Add ingredients; ⋯ on the mark's row; the drag hint until the first reorder (flag on)
- `11bf834` harness: meal-auto-add's set-up waits for the person's Carrots to land (one retry) — it raced on the preview
- `56188ef` One add: the add toast reads "Added N · M we already have" / "We already have all M" (Review); the recipe view's no-ingredients state matches the cards — No ingredients yet + Add ingredients (flag on)
- `352cddd` Idle → first tap: a tap never trusts the header's held OFF GRID sign — canReach looks again (the browser's word, the last request's answer, else one small probe) before refusing; Add to list says "needs signal" when its write didn't go (shared code; harness local/idle-tap.js, OP_PORT/OP_PROFILE for a second harness Chrome)
- `d256a07` One add: show the result, not a message — no Done toasts (List / Meals feeder), no "Added N" when nothing was skipped, no member-removed / place-created / stopped-giving confirmations (flag on)
- `5c029bc` One add: the arrival glow — after Done in either feeder, the rows / meal cards added this visit glow soft teal and fade (~1.2 s) on the screen Done lands on; no N-added toast (flag on)
- `4a83079` One add: in-place confirmations — Copy link / Send it (copied) / Invite aboard / Share the app read "Copied ✓" for 2 s; Save closes its sheet with no "Saved" toast (flag on)
- `4eb8f3e` One add: toasts in three tones — Heads-up (sand, optional action; the default), Confirmation (light, ✓; only where the result isn't on screen), Problem (the ⚠ pill with Dismiss, every "Couldn't …" moves there) (flag on)
- `572afd3` One add: races go silent ("not on the list" / "not in catalog" → a quiet re-read); validation goes inline ("A meal needs a name.", "Place needs a name." under their fields) (flag on)
- `19470c0` One add: one check-off toast, never a stack — a single check "✓ {item} checked · Undo"; each further check while it's up folds it into "✓ N checked · Undo all" and restarts its timer; Undo all reverts that run (flag on)
- `98a27f9` One add: changes by others, in place — another member's new rows arrive with the glow and "Added by {name}"; rows someone else removes fade to a struck-through ghost ("Removed": removals don't record who); their check-offs show their name in the In cart tray; opening the List after others changed it, one dismissible "Since you were here: …" line (tap for details) (flag on)
- `f35bd9e` harness: local/toasts.js (the glow after Done, no toast after a plain add, one check-off toast + Undo all, the per-item uncheck, Copied ✓, a forced failure in the Problem tone); meal-auto-add / done-count / one-add for the new toasts (no confirmation toasts; the wording; heads-up tone)
- `300bd04` harness: local/wrap-open-trip.js — ends an open trip a walk's check-offs left (one item, checked, Wrap up trip), reads back
- `b398bb8` One add: both feeder rails on desktop — the Meals rail gets the List rail's scroll track; click-and-drag scrolls a rail (mouse only, 5 px threshold, a plain click still selects, no text selection); a vertical wheel moves it sideways while it can (else the page scrolls); touch unchanged (flag on; harness local/rail-desktop.js)
- `a3a205e` One add: the check-off toast in the Heads-up tone (sand, teal ✓, dark text, the brown action — the dark ⚠ stays for real failures); it reserves room at the List's end while it shows and moves the List so it never sits over the In cart tray's head (flag on; toasts.js checks the colour and the overlap)
- `8f4362f` One add: View & filter — no "+ New item" in the List sheet's Manage (creating lives in the picker); both sheets' footer is one Done with no filter on, Clear + Show N items / meals with one; "Other" is built in — never listed under Your categories, never deletable (flag on)
- `d53ab22` harness: OP_VIEW=desktop for wagon-walk / ask-offline-walk / shop-burst (both views in every full set); ask-desk-repro.js (the Ask run on desktop with a real mouse, pick 2, three heights); local/clear-list.js; runwalk.sh (a walk with no pass/fail line is a FAIL); view-filter.js for Part C (footers, no + New item, Other built in)
- `640b49c` Ask run: the wagon's drag ends on desktop — a mouse isn't captured like a finger, so a quick drag that slipped off the wagon lost its moves and release and the wagon stuck part-way ("dragging"); past TAP_PX it now captures the pointer, a lost capture or a release anywhere ends the drag (on prod since the wagon drag; wagon-walk checks a release off the wagon)
- `5027446` One add: changes by others, simpler — no "Since you were here" line; adds by others since this phone last showed the List arrive in place (the glow, "Added by {name}" and a "New" tag, the first time only; only rows still on it); removals say nothing until deleted_by can name the remover; the live ghost stays (flag on; others.js for the New tag and no summary line)
- `369974e` harness: shop-burst knows the one-add check-off toast (one toast, "✓ N checked · Undo all"); one-add V6 for Part C's footers; others puts the List lens back on Aisles (it's remembered per profile and broke ask-offline's V1); local/reset-state.js, local/delete-asks.js (tidy)
- `693b506` Shop: Undo all never misses a row (from dev 2617c55) — an Undo (a toast's Undo, Undo all) on a row in the 200 ms collapse after its 3 s hold was ignored like a tap, so its toast went and the row stayed checked; lib/shopCheck motionTap decides, Undo takes it back. Prod has the same path. Harness: shop-burst OP_BURST_LOOP=N, Undo all timed into the collapse
- `1fa51fd` harness: local/cold-shop.js (from dev) — where a cold #/shop lands: a new tab straight onto #/shop as it is, with the service worker + Cache Storage cleared, after a bare-origin load, and with the welcome key cleared; sampled at +1/+3/+6 s
- `8593052` harness: every walk starts from a clean reset (from dev) — local/reset-state.js grows from the lens alone to the whole reset (open trips, list rows, custom + hidden items, meals + open placements, only the standing asks, every op_* key incl. the one-add hints and the List snapshot; read back; signed out said outright; OP_RESET_DRY=1) and runwalk.sh OP_RESET=remote|local (a fresh harness Chrome, then the reset; signed out → sign in once; a dirty reset is the walk's FAIL)
- `c8b3c12` harness: local/idle-tap.js knows a build without one add (from dev) — B's first tap is the List picker's + (Carrots) there, no meal set-up or tidy; one walk for both builds
- `9cfced7` harness: reset-state.js leaves on a fresh blank tab with the app's tab closed — navigating it to about:blank left the app's blob workers running, orphaned, and the next walk's puppeteer.connect() hung on them until its timeout (~700 s a walk on the exp preview); then disconnects and lets node exit by itself
- `47d4801` harness: local/rest.js opens the app when the walk's tab isn't on it — walks that read PostgREST before their first page load (search-rank, return-add, meal-auto-add, week-card, new-meal) inherited an app tab from the step before them; from a reset's blank tab they waited for Clerk and died with no pass/fail line
- `b20c7bb` Merge dev (b442419: the four fixes now on prod) into exp/one-add
- `bc4134d` 090 on dev: list_items.deleted_by — who took a row off the list, stamped by a trigger; get_list_removals
- `310b12c` One add: removals by person (090 deleted_by) — a live ghost names the remover, "{name} removed this"; a member's own removals on any device just leave; arriving on the List, one dismissible line for other people's removals since this phone last showed it ("Paige removed Milk", "Paige removed 3 · see"); deleted_by null (older rows) shows nothing (flag on)
- `a75d356` 091 on dev: Wrap up isn't a removal — list_items.deleted_via ('remove' | 'wrap_up'); get_list_removals leaves Wrap up out
- `9e1bde4` harness: others.js — Wrap up isn't a removal (091): another member wraps up dropping an item while the observer watches → no ghost, and the server marks it deleted_via 'wrap_up' with deleted_by still set; a Wrap up while the observer is away → no line on return; get_list_removals has neither (20/20 on the exp preview). lib/othersChanges' header says so.
- `01839c5` Desktop: sheets size to the phone frame, not the window — the Edit Ask sheet's Save was cut off
- `8914849` harness: local/sheet-frame.js — every sheet in the desktop frame (1280×800, 1280×700) and on a phone
- `846d6dc` harness: desktop views need a desktop Chrome — headless Chrome 158 ignores CDP's hover / pointer emulation
- `c6e7f54` harness: lib.applyView — a blank tab takes the desktop Chrome's pointer / hover only once it navigates
- `00b27cb` harness: per-push tiers (SPEC_parallel_testing Phase 1) — smoke + mapped walks, walkmap.json, one labelled infra retry
- `93edfcf` harness: four test houses and a 4-worker pool (SPEC_parallel_testing Phase 2)
- `d0299cd` harness: full set on every code push; "did it work" apart from "was it fast"; landscape-tip's desktop view
- `034489b` harness: landscape-tip's no-staples step starts from a fresh page — a hash-only goto let the running app count the tip
- `4c933cd` harness: sync-order and polish walks (A1, B1-B4); walkmap: quick/close policy, shared code, new mappings
- `1e09298` harness: the stale flag-off walks follow the current UI (A3)
- `5b3bf2a` harness: run policy (quick/close), the house lock, the nightly run (Part C, D)
- `294b143` docs: CLAUDE.md test step — quick and close modes, the house lock; relay/NIGHTLY.md
- `aca3449` sync: a pending local change is never overwritten by an older snapshot or request (A1)
- `0ab5e12` others: another member's add arrives marked again — the adder is the newest contribution (A2)
- `b73390b` feeder: every quick tap on + counts — never dropped while the last one is out (A1, Dan 2026-12-01)
- `4176200` splash: the wordmark fades first and is gone before Home shows; the dissolve ends at 1.4 s (B1)
- `83ecbaf` wrap up: the card shows over the trip as it was; the empty List only after Done; no repeat subtitle (B2)
- `eaa1ca3` aisles: every aisle header has an icon — Other 🛒, a household's own aisle 🏷️ (B3)
- `e9f9c2e` meal cards: one image area (4:3) for every card, photo or not; the line cloche for 'no photo yet' everywhere (B4)
- `8cfdf16` tests: one add's photo-less meal cards show the cloche at 4:3, never the type's emoji (B4)
- `33f8fe0` harness: setup-clone copies the harness's gitignored lockfile before npm ci
- `0d44ff1` harness: done-count waits for the count (not 1.2 s); meal-sections follows B4; a retired house is never reset
- `6057edf` harness: the nightly runs from a copy of itself — its checkout can rewrite nightly.sh mid-run
- `c077484` list: a row added just before Done glows when it arrives, instead of missing the glow
- `46f9926` wrap up: two motions — All done, then Wrap up resets the List in place with a light 'Trip wrapped' toast (Dan)
- `2975f2f` harness: polish follows the two-motion wrap-up; toasts and done-count record the glow over time
- `19d6ffa` harness: polish counts only on-screen dialogs (the closed feeders keep theirs mounted)
- `4fbc3cb` sync: a removal clears the item's pre: placeholder with its rows (qty-burst 4 3 2 1 5 0)
- `2fa3089` harness: houselock clear-mine — free a lease this machine holds after a killed run
- `b850944` sync: the removal holds apply again right before a read sets the rows
- `4de3e6d` harness: shop-burst waits for the server before its reload; toasts waits for the feeder's rows
- `6a92866` harness: app-wide waits for the sideways add to reach the List (not 0.8 s)
- `6561120` harness: nightly hands node C:/ paths (cygpath -m) — the first scheduled night couldn't load its state
- `adf04bc` harness: nightly says why it didn't run — a failed npm ci, or the lock's own error (not 'houses in use')
- `2067d61` harness: houselock asks the CLI for JSON (-o json); a failed claim releases its own row
- `89f1405` harness: houselock reads the CLI's bare JSON array too (Task Scheduler) — the nightly saw its own claim as 'nobody'
- `ca36ad6` harness: Cody Test House retired (flag-off pool clean twice); nightly counts PASS/FAIL right
- `ad53f45` harness: nightly starts no cmd.exe — Norton blocked one (IDP.Generic command line) in npm ci's install scripts
- `beac1e3` One add: a meal is confirmed on the first answer — ✓ 0.5 s, toasts 0.5 s at +400 ms (were 2.3 / 2.1 s)
- `a13f728` harness: meal-confirm-timing — the confirmation ceilings, A1's race, a failed plan; unloaded walks run alone
- `2ff51bd` harness: meal-confirm-timing keeps its log (tee) — its timing lines are the report's numbers
- `dd8fef3` One add: the bundle marker is reliable again — the Home heading CSS keys on [data-op-one-add$=":on"] (exp only until now)
