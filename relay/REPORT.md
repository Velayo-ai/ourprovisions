Reported: 2026-12-14 16:59 ET · dev 2eef866 · main 6cb3f51 · re: Promote Home polish to prod (dev 2eef866) · prompt c07fc13

**Home polish is on prod.** main 6ba6f55 → 6cb3f51 (fast-forward; tree = dev 2eef866, `git diff 2eef866 6cb3f51` empty). Waiting on Dan's phone check on prod.

**Step 1: what ships**
- App diff 6ba6f55 → 2eef866: src/App.js, src/lib/events.js, src/hooks/useProvisions.js (eventRowsReadFor only, from cae9fa8), and the two test files. +450 / −55. No migrations, nothing under supabase/.
- provision_cycles read on prod: the same 3 policies as dev; `provision_cycles_select` = `is_member_of(household_id)`; `is_member_of` md5 833954d4… identical on prod and dev (the 094 clause lets a member of the host read the event's trips). RLS is on; grants are the same.

**Step 2: the full set on 2eef866, one run**
Run 1 (11:22–12:19 ET) was not green: Events 13/14. wagon desktop stopped with "Waiting for selector `.item-picker.open` failed: 15000ms exceeded", before any check ran. Run alone on the same build, wagon passed on both views twice, so I counted it as the test machine. I did one labelled rerun of the **whole** set (all three builds rebuilt fresh, house lock held):

| Build (fresh, own server) | Walks, both views | Jest |
|---|---|---|
| Events (main.dcf70b66.js) | 14/14 | 1687/1687 events off · 1687/1687 events on |
| One add (main.36dc4e74.js) | 43/43 | 1687/1687 × 2 |
| Flag-off (main.426da9e3.js) | 30/30 | 1687/1687 Ask off · Ask on |

The rerun ran 12:25–13:22 ET; the lock was renewed twice and released. No runs were combined.

**Step 3: main**
- Before the push: main 6ba6f55, dev 2eef866. `origin/main..6cb3f51` = 6cb3f51 only; fast-forward.
- `git push origin 6cb3f51:main` (no force). After: main 6cb3f51, dev 2eef866.

**Step 4: deployed-build checks**
- New Production deployment: **dpl_DXEg3rqsMbzap3QqaDsr6j2aSVWo**, READY (built in about 48 s), aliased to ourprovisions.velayo.ai; bundle **main.a945cf27.js**.
- Bundle counts: "Shopping list" 1, "All set \xb7 shopped" 1, "Through " 2, "Last day today" 1, "Anything you still need?" 1, "Ready to start the list?" 1, --op-ring 23, 6cb3f51 1.
- Flags: op-ask:on, op-one-add:on, op-events:on, op-where-bar:on are all present. The Production env entries are unedited (ASK DUS4ySH8…, ONE_ADD SU0wdhYn…, EVENTS ZfirT3V8…, WHERE_BAR SVg93O8q…; updatedAt = createdAt).
- **Rollback target:** dpl_BqoqWjDQSdMKLWYaJK5KBVguv2Z9 (main 6ba6f55, main.2ce22fc2.js), READY, isRollbackCandidate true. Use Instant Rollback, never a redeploy.
- No prod data writes. Prod was only read: policies, md5 and relacl through the read-only role.

**For Dan's phone check on prod:** the card's three states (live / never started / shopped), the "Through …" and "Last day today" date lines, SHOPPING LIST on the list card, and the turquoise focus rings. Two questions are still open from dev: does "Add to the list" open the add sheet, and should the header take the sand ring (turquoise is 3.07:1 there)?
