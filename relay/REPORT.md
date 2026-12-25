Reported: 2026-12-25 11:55 ET · dev f0a38f7 · main a15a8b7 · re: post-push walks for dev f0a38f7

## Post-push walks — dev f0a38f7 · 2026-12-25 11:55 ET · 0 PASS, 0 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (0), against dev, one view (phone)** · build calm · target remote · 4aed311..f0a38f7
Why: the change asked before push: every mapped walk ran before it (nothing left for post-push)
Mapped on other builds (the nightly covers them): --build one-add: new-meal, meal-sections, polish:phone, meal-confirm-timing · --build flag-off: version-walk
Covers 2 commits (4aed311..f0a38f7): f0a38f7, eae4ee6
Changed files (15): src/App.js, src/contexts/ActiveHouseholdContext.js, src/contexts/ConnectivityContext.js, src/contexts/ConnectivityContext.test.js, src/hooks/useProvisions.js, src/hooks/useVersionCheck.js, src/lib/offlineMode.js, src/lib/pollPace.js, src/lib/pollPace.test.js, tools/harness/ask-offline-walk.js, tools/harness/lib.js, tools/harness/local/poll-pace.js, tools/harness/offline-walk.js, tools/harness/one-list-walk.js, tools/harness/walkmap.json
Notes: src/App.js:37 imports only; src/App.js: 4 hunk(s) by line rules; src/contexts/ConnectivityContext.test.js: tests (Jest); src/hooks/useProvisions.js:1 imports only; src/hooks/useProvisions.js: 7 hunk(s) by line rules; src/lib/pollPace.test.js: tests (Jest); tools/harness/ask-offline-walk.js: harness (Jest); tools/harness/lib.js: harness (Jest); tools/harness/local/poll-pace.js: harness (Jest); tools/harness/offline-walk.js: harness (Jest); tools/harness/one-list-walk.js: harness (Jest); tools/harness/walkmap.json: harness (Jest)


In quarantine (walkmap.json): household-events-walk since 2026-12-22
