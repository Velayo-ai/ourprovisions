Reported: 2026-12-16 08:43 ET · dev 0be51dc · main 5271d0d · re: Promote dev ebbebca to prod — full set green in one run, 099 on prod, main by tree identity, deployed-build checks · prompt b404039

**Promotion: dev ebbebca's app tree is on prod. 099 applied first, then main moved by tree identity. Deployed-build checks below. Stopped for Dan's phone check on prod.**

### 1 · Gate: the full set, green in ONE run on ebbebca's app tree (93/93)

- **Run:** fresh local builds at d464358, whose src/, public/ and package files equal ebbebca's (empty `git diff ebbebca d464358 -- src public package*.json`), 4 workers, house lock held.
- **Labelled rerun 1 of the whole set** (allowed once):
  - Run 0 was not green. On events, checkoff-jump phone failed 14/15 ("poll #2: a row to check in the middle of the screen"; nothing tapped). Cause: the walk scrolled after a fixed 1.5 s before the List's rows had loaded on a loaded machine.
  - Run 0, flag-off: cold-shop failed 3/4 (no-hash samples), judged to be the machine.
  - Walk fix d464358 (harness only): wait for the List's rows before each trial's scroll.
  - No runs were combined. Every number below comes from rerun 1.

| build | walks | result | retries | phone view | desktop view | single-view walks | wall |
|---|---|---|---|---|---|---|---|
| events | 16 | **16/16 PASS** | 0 | 8 | 7 | 1 (swipe-undo) | 18.4 min |
| one-add | 47 | **47/47 PASS** | 0 | 11 | 10 | 26 (rail-desktop, feeder-rail in desktop Chrome) | 20.0 min |
| flag-off | 30 | **30/30 PASS** | 0 | 9 | 8 | 13 | 14.3 min |
| **total** | **93** | **93/93** | **0** | 28 | 25 | 40 | |

Per walk (checks passed):
- **events:**
  - events-walk 52/52 phone · 52/52 desktop;
  - household-events-walk 119/119 · 119/119;
  - **event-delete 12/12 · 12/12**;
  - list-scroll phone 18/18;
  - header-top 18/18 · 19/19;
  - checkoff-jump 15/15 · 15/15;
  - wagon ALL PASS · ALL PASS;
  - ask-offline 31/31 · 31/31;
  - swipe-undo 60/60.
- **one-add:**
  - rail-desktop 12/12;
  - rail-swipe 10/10;
  - aisle-sheet 16/16;
  - vf-head 12/12;
  - meal-head 10/10;
  - item-head 10/10;
  - view-filter 18/18;
  - home-card 16/16;
  - landscape-tip 12/12 · 3/3;
  - search-rank 17/17;
  - return-add 20/20;
  - meal-auto-add 36/36;
  - feeder-rail 17/17;
  - done-count 7/7;
  - week-card 6/6;
  - new-meal 14/14;
  - meal-sections 15/15;
  - rail-rule 12/12;
  - results-titles 9/9;
  - one-add 35/35;
  - toasts 14/14;
  - others 20/20;
  - sync-order 9/9;
  - idle-tap 5/5;
  - cold-shop 4/4;
  - meal-confirm-timing 13/13;
  - swipe-undo 44/44;
  - wagon, ask-offline, shop-burst, undo-loop: ALL PASS both views (ask-offline 31/31 · 31/31);
  - picker-frame 8/8 · 4/4;
  - sheet-frame 47/47 · 64/64;
  - list-scroll 10/10;
  - polish 17/17 · 17/17;
  - header-top 11/11 · 12/12;
  - checkoff-jump 15/15 · 15/15.
- **flag-off:**
  - one-list-walk 80/80;
  - offline-walk 60/60;
  - see-walk ALL PASS;
  - qty-burst 20 bursts;
  - qty-race 0 losses in 80 rounds;
  - version-walk 20/20;
  - app-wide 27/27;
  - empty-state 7/7;
  - rotation 105/105;
  - top-band 19/19;
  - verify-walk 48/48;
  - cold-shop 4/4;
  - idle-tap 5/5;
  - list-scroll 10/10;
  - picker-frame 8/8 · 4/4;
  - sheet-frame 47/47 · 64/64;
  - wagon, ask-offline (31/31 · 31/31), shop-burst, undo-loop: ALL PASS both views;
  - header-top 13/13 · 14/14;
  - checkoff-jump 15/15 · 15/15.
- **House resets** after each build: all 12 PASS (Harness A–D ×3: list rows 0, staples 38 kept).

### 2 · 099 get_place_loss on PROD (Dan's go)

- **Preflight** (read-only, before the go):
  - which_db 7606130613603586966;
  - households has created_by, deleted_at, host_household_id and kind;
  - household_members has deleted_at, household_id and user_id;
  - users has deleted_at and full_name;
  - get_current_user_id ×1, delete_household ×1, get_place_loss ×0.
- **Target confirmed again before applying:** `npx -y supabase@3.6.0 db query --remote=parpauldmbetptkmdwbd --yes` printed "Target: project parpauldmbetptkmdwbd (not the linked project)", with which_db 7606130613603586966, current_user postgres and get_place_loss 0. The repo stays linked to dev.
- **Applied 2026-12-16 13:00 UTC** (08:00 ET) with `-f 099_prod.sql`.
  - 099_prod.sql is 099_place_loss.sql with the preflight narrowed to prod's id only; that's the only diff.
  - LF line endings, no CR. The ledger insert is left commented.
- **Read-back** (the script's closing SELECT, then an independent query):

| check | expected | prod |
|---|---|---|
| which_db | 7606130613603586966 | 7606130613603586966 ✓ |
| body md5 (CR-stripped) | 8acf5b78b8fa943c1a420652b566ce34 | 8acf5b78b8fa943c1a420652b566ce34 ✓ (= dev, = file) |
| ACL | authenticated=EXECUTE only | authenticated=EXECUTE ✓ (aclexplode also lists postgres=EXECUTE, the owner's own) |
| security definer | true | true ✓ |
| search_path | public | search_path=public ✓ |
| overloads | 1 | 1 · (p_household_id uuid) ✓ |

- **Addendum:** recorded in 099's header as dev commit 0be51dc (comment only). placeLoss Jest 17/17.

### 3 · Main by tree identity (Dan's go)

- **Rollback target recorded before the push:** dpl_6vcHSPSwE7NyPKA5c2rtJB3dAzBb (main 67d8019), READY, rollback candidate.
- **New commit:** `git commit-tree 0be51dc^{tree} -p 67d8019` → **5271d0d**.
  - `git diff 0be51dc 5271d0d` is empty (0 bytes).
  - 5271d0d's src/, public/ and package files equal ebbebca's.
  - Fast-forward from origin/main: verified.
- **src/ diff from 67d8019:** 14 files, +635 −70.
  - App code: App.js, ItemSearchView, MoreAsksSheet, ActiveHouseholdContext, useProvisions, events.js, listPicker.js and placeLoss.js.
  - The rest are tests.
  - Outside src/: migrations 099 ×3 and harness files.
- **Pushes**, range-checked first, fast-forward, no force:

| | before | after |
|---|---|---|
| origin/dev | ebbebca | **0be51dc** (+ d464358 walk fix, 0be51dc 099 addendum) |
| origin/main | 67d8019 | **5271d0d** |

- `git diff origin/dev origin/main` after the pushes is empty.

### 4 · Deployed-build checks
| check | result |
|---|---|
| new Production deployment | **dpl_B3fPp2VpmvAT5S7ZtpbfMnKhYHTJ**, READY, main 5271d0d (queued behind dev 0be51dc's preview build, then built) |
| bundle served at ourprovisions.velayo.ai | **main.f1b2d24a.js** (was main.d5f079e0.js) |
| "was deleted by" | 2 ✓ |
| "You created this" | 1 ✓ |
| "Only " … " can delete it." | ✓ in one expression: `". Only ",<span op-name>{first}," can delete it."` |
| op-pinned-head | 8 ✓ |
| "＋ New item" | 4 ✓ (ships as `\uff0b New item`) |
| also present | get_place_loss 1, "[banner] refused" 1, "[photo upload] refused" 1, op-created-by 1, is-empty 2, "No longer a member of" 2 |
| dev Supabase ref in the bundle | 1 hit: rum.js's URL-scrub host set (dev + prod hosts), already on prod in 67d8019. Not a data connection |
| flags | unchanged; no Production entry edited since creation: Ask DUS4ySH8…, One add SU0wdhYn…, Events ZfirT3V8…, WHERE_BAR SVg93O8q… |
| rollback target | **dpl_6vcHSPSwE7NyPKA5c2rtJB3dAzBb** (main 67d8019), READY, rollback candidate. Vercel Instant Rollback only, never a redeploy. 099 can stay if rolled back: the old client never calls it |
| prod data writes | none (099 is a function only) |

**Not done (by design):** no prod data writes, no flag edits. Dan's phone check on prod is next.

