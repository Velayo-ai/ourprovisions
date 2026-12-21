Reported: 2026-12-20 20:02 ET · dev d2b5fc7 · main 5271d0d · re: Promote dev to prod — Stage 1, the gate · prompt 200c777

Preconditions: dev is d2b5fc7, which includes the category-sheet round and is pushed. `git log origin/dev..dev` is empty.

No prod writes were made. Stage 2 has not started.

## The gate is NOT green in one run

I used the one labelled rerun. Each run had exactly one FAIL, in a different walk each time, and both happened on the preview.

| Pass | Run 1 | Run 2 (labelled rerun) |
|---|---|---|
| Local events build, both views | 18/18 | 18/18 |
| Local one-add build, both views | 50/50 | 50/50 |
| Local flag-off build (Ask on), both views | 30/30 | 30/30 |
| Preview (dev.ourprovisions.velayo.ai, events build), both views | 17/18 | 17/18 |
| House resets | all PASS | all PASS |

Every walk passed in at least one run, and every local walk passed in both. The run details:
- All three local builds are CI=true builds of d2b5fc7.
- Jest at d2b5fc7 passed 1868/1868 in all four modes; HEAD has not changed since then.
- Dev still serves main.bfc92115.js (dpl_BKAksKRj…).

### Run 1: header-top, desktop, on the preview (22/24)
- **What failed:** two precondition checks: "both pages scroll (precondition: else the step proves nothing)".
  - After the switch from the event to home, home's List read `scroll 0 of 0`, with the root at `0…800` instead of `24…776`. The List had not laid out yet when the walk measured it.
  - The next step then started from that unscrolled page and failed the same precondition.
- **What passed:** every header check passed. The same switch passed on its next try in the same walk.
- **Elsewhere:** phone passed on the preview. Both views passed on the local events build in both runs, and desktop passed on the preview in run 2 (24/24).
- **Cause I named:** remote load timing (the List hadn't finished loading). Nothing in this promotion touches the header or place switching.

### Run 2: household-events-walk, desktop, on the preview (112/113)
- **What failed:** "the walk ran to its end": `net::ERR_SSL_PROTOCOL_ERROR at https://dev.ourprovisions.velayo.ai?hev=…#/home`.
  - The TLS connection dropped on a page load near the end of the walk.
  - That came after every functional check had passed (E19 host detach, 095 guest privacy).
  - The clean-up then ran and passed.
- **Cause:** the test machine's network, a TLS drop the run policy names.

### Watch item: "no row flipped back"
**It passed every time it ran: 119/119 in both views on the local events build in both runs, 119/119 on the preview's phone view in both runs and on its desktop view in run 1, and the check itself (line 37) also passed in run 2's desktop walk, before the TLS drop.**
- No flip-back was seen anywhere in this gate.

## Dev's 100 and 101 read back against their files (read-only, through the CLI's --read-only role)

Database: sysid 7642734024280108049 (dev).

- **Function bodies** (md5 with CR stripped) all equal their files:

| Function | md5 | File version |
|---|---|---|
| is_standard_category | 0ff5a20f… | 101 |
| create_household_category | 5fac1e41… | 100 |
| rename_household_category | 7014d048… | 100 |
| delete_household_category | 0652e978… | 101 |
| catalog_items_register_category | 7e0cf628… | 100 |

- **ACLs:**
  - create, rename and delete: owner plus authenticated=EXECUTE.
  - is_standard_category and the register function: owner only.
  - All five have search_path "". All are definer except is_standard_category.
- **Table:** relacl `{postgres=arwdDxtm, service_role=arwdDxtm, authenticated=r}`, so authenticated has SELECT only and anon has nothing.
  - RLS is on, with one policy, household_categories_select (SELECT, authenticated, `is_member_of(household_id)`).
  - The unique key is (household_id, lower(btrim(name))).
- **Constraints:** name_shape and not_standard, both validated.
- **Trigger:** trg_catalog_items_register_category, AFTER INSERT OR UPDATE OF category, deleted_at.
- **Ledger:** 20261218033903 (100) and 20261218055733 (101).
- **Data:** 14 rows in 7 households. 0 saved names are built-ins, "bakery & bread" included.
- **The prod copies** (100_…_prod.sql, 101_…_prod.sql) carry the same five bodies, md5 for md5. Their preflight accepts only 7606130613603586966.

## Waiting on Dan

The prompt asks for green in one run. Neither run was, though both failures were on the preview's desktop view and had machine-side causes, and the watch item never failed. I have not started Stage 2.
