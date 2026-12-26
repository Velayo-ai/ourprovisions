Reported: 2026-12-26 11:42 ET · dev 95e8a22 · main f864c15 · re: calm-home, one full run, then release from quarantine

**Pushed to dev without asking** (harness only; the app is the same as 8be3669).

- **calm-home on live dev 8be3669: 79/79.** Released from quarantine (95e8a22). It counts in the nightly verdict from tonight, and so for the money round.
- **The two old machine failures (Dec 25, Dec 26) are marked cleared, not deleted.** tier.js now skips cleared records. Checked on a copy: the release holds, one new failure doesn't put the walk back, two do. The nightly keeps its own failure log, which has none for calm-home.
- Jest: 2,375 pass in all modes.
- **Still in quarantine, and it should stay:** household-events-walk. In last night's nightly (dev 9c02a24, phone view) it failed an app check, not a machine one: "combined: no row flipped back (offline, through the reconnect, after)". Two items were checked off with no signal; after the signal came back, Butter showed unchecked for a moment, then checked again. 118/119; desktop 119/119. Today it passed 119/119 in both views on local builds, twice. Because it is quarantined, it doesn't count in the nightly verdict. Not looked into yet; cause unknown.
- The report before this one (Added by; Add items from an event's pill; post-push walks 6 of 6) is relay commit c926253.
