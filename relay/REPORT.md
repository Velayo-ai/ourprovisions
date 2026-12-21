Reported: 2026-12-20 23:27 ET · dev b0424fc · main 0597c8a · re: Promote dev to prod — migrations 100 + 101, main by tree identity, deployed-build checks · prompt 32f46e8

# LIVE ON PROD: dev b0424fc (household categories, 100 + 101)

Prod = main **0597c8a** (tree = dev b0424fc), deployment **dpl_HBPf7UbUzXmoNjBkJUWirhvXr5P7**, bundle **main.d46eb103.js**.
**Rollback:** Vercel Instant Rollback to **dpl_B3fPp2VpmvAT5S7ZtpbfMnKhYHTJ** (main 5271d0d). 100 + 101 stay on prod; 5271d0d doesn't read them.
Ran on Dan's pre-approval (this promotion only): preview misses = named timing exceptions; stop only on a real failure.

## Stage 1: the gate (dev b0424fc)
| run | result |
|---|---|
| local events (main.c2b7748c.js), both views | 18/18 |
| local one-add (main.8d6a16a6.js), both views | 50/50 |
| local flag-off (main.f45b6adc.js), both views | 29/30, then **30/30** in the labelled rerun |
| preview (dev.ourprovisions.velayo.ai), events | 17/18 (timing exception) |

Every run ended with all four houses reset (PASS).
- **Local miss:** sheet-frame · phone · flag-off, "no Edit this ask" (View & filter's button not found). It passed 3/3 alone. Then the labelled rerun of the whole flag-off set (both views) passed 30/30. b0424fc touches neither View & filter nor Ask.
- **Preview miss:** household-events-walk · desktop stopped at 1 min with "no invite code for the guest" (no share URL within 10 s). It never reached the watch check. It passed 3/3 alone, each 119/119 with "no row flipped back" included. On the 2nd repeat the reset itself hit a 30 s navigation timeout on the dev URL (an infra retry). That makes the machine → preview network the named cause; it's the third stall in three gate runs (TLS drop, missing invite URL, navigation timeout).
- **Watch item:** "no row flipped back" never failed: phone 119/119 (local and preview), desktop 119/119 local and ×3 on the preview.
- **Jest:** 1872/1872 in each of the 4 modes (same tree).
- **Dev read-back:** all five function md5s match the files, the ACLs match, the table grants are authenticated=SELECT, RLS is on, the constraints are validated, and the ledger has 100 (20261218033903) and 101 (20261218055733).

## Stage 2: prod database (system id 7606130613603586966 checked before each apply)
- **100 applied** (CLI --remote, --yes).
  - Read-back: the five md5s equal the 100 file (create 5fac1e41, rename 7014d048, register 7e0cf628, is_standard f3bb045f, delete b2576e6a).
  - ACLs: create, rename and delete authenticated=EXECUTE; the two helpers none. All search_path "".
  - The table: grants exactly authenticated=SELECT; RLS on; one policy (household_categories_select, r); trigger present.
  - Backfill: **25 names in 5 households** (10, 6, 4, 4, 1), keys_missing 0.
- **101 applied.**
  - Read-back: delete 0652e978 and is_standard 0ff5a20f. With the three from 100, all five now equal dev's and the files.
  - Constraint not_standard validated=true; saved built-ins 0; "Bakery & Bread" reads as built-in, "Breads" doesn't.
- **Proofs: user-free, per Dan (no users created or impersonated on prod)**, one transaction ending in RAISE so nothing is kept. 20/20 after 100 and 20/20 after 101:
  - is_standard_category on 15 names (spacing and case, the 101 label, NULL);
  - no saved name is a built-in or breaks the name shape;
  - backfill: live custom keys with no saved row = 0;
  - constraints validated; trigger present.
  - The same file ran 20/20 on dev first.
- (Dropped before running: an impersonating port of 100_proofs / 101_proofs. Dan ruled it out; deleted unrun.)

## Stage 3: main by tree identity
- `git commit-tree b0424fc^{tree} -p 5271d0d` = **0597c8a**. Its tree 2e3d13cb equals dev's tree, and `git diff 0597c8a b0424fc` is empty.
- The push was a fast-forward 5271d0d..0597c8a, no force. Vercel production: READY.

## Stage 4: deployed-build checks (ourprovisions.velayo.ai)
- **Bundle main.d46eb103.js:**
  - main sha 0597c8a ✓
  - "No staples yet. In Add to our list" (STAPLES_EMPTY_LINE) ✓
  - household_categories ✓
  - read_truncated (readCap) ✓
  - op-cat-scrim and "A shelf of your own" (the Category card) ✓
  - **kbdebug: 0** ✓. A local build with REACT_APP_DEPLOY_ENV=production showed the same before the push.
- **Signed-out load (fresh headless Chrome, no sign-in):** main.d46eb103.js 200; the sign-in screen renders; 0 page errors, 0 failed requests.
- **Smoke walks:** not run on prod. The harness is dev-only by rule (its accounts exist only on dev; README: "never touches prod"). The walks ran on this exact tree in Stage 1. Dan's phone check on prod covers the rest.
- **Prod data, read-only:**
  - 64 households: 5 with saved names (25 in total), 59 with the 8 built-ins only.
  - 0 duplicate names, 0 saved names matching a built-in (label included), 0 orphans.
  - So every household's list = the 8 built-ins + its own saved names.

## Owed
- Dan's phone check on prod (the Category card, New category / Rename, Staples empty line).
- Known, not blocking: New ask's thin band above the keyboard (pre-existing).
- The next migration is 102 (100 + 101 are now on both databases).
