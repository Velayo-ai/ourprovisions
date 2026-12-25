Reported: 2026-12-24 23:09 ET · dev 61b2617 · main b1f1844 · re: Dan's message of 2026-12-24 (A14 on its own, plus two small fixes; dev only)

# On dev: help links, the place-name fix, "Bell peppers"

All three are on dev (`main.94f772f0.js`), pushed on Dan's yes. Prod is untouched, and nothing else from the deletion spec is in. The nightly clone is on 61b2617.

## What changed
- **"Bell peppers" (24c8271).** On calm Home's list line, ordinary words go lower case, and the first name keeps its first capital. "BBQ" and "7UP" are left alone wherever they fall. Items someone typed keep their own casing.
- **A renamed place (7ab6718).** The existing 30-second check now updates the header and the Places list together, and opening Places asks for that check at once (at most one every 5 seconds). No new timer, and the open place never changes. A check sent before a rename can't bring the old name back. The Jest test and the walk both cover that.
- **Help links, A14 (61b2617).** Profile has a Help group before Sign out: Help & support, Privacy policy, Terms of service. The signed-out page has "Privacy · Terms · Support" under the buttons. Each opens in a new tab. Offline, a tap says "Needs signal for now".
- **One change that wasn't asked for:** Profile is longer now, so Sign out stays at the sheet's bottom edge when the sheet is taller than the window.

## Checks
- **Before the push, on 61b2617:** Jest 2114/2114 in all five modes. 31 of 31 walks passed with no reruns, including the new `place-rename` (two people, 10/10) and `help-links` (9/9). The verdict was "ask", because the offline wording lives in the offline code.
- **An earlier run, on a head that wasn't pushed, had three failures, all from the help links work:** a focus ring in the wrong colour (Jest), Sign out below the edge on a short desktop window, and the new walk most likely tapping during the splash. All three were fixed, and the whole set ran again.
- **After the push, on the live dev site:** the mapped after-push list was empty, because every mapped walk had already run. Seven were run anyway: place-rename 10/10, help-links 9/9, calm-front-door 25/25, others 20/20, cold-shop 4/4, idle-tap 5/5 and calm-home 79/79.
  - **calm-home passed on its one labelled rerun.** The first try was 75/79: four checks at the XL text size read an empty page. Likely cause: the page was measured before Home had drawn after a reload. Recorded as a machine miss.
  - **idle-tap's first try gave no result.** It was started without its mapped setting, so it sat idle until the time limit. It passed when run as mapped.

## Dan's phone walk (dev, about 3 minutes)
1. **Help links.** Open Profile. Help sits above Sign out. Tap each of the three: the velayo.ai page opens, and you can get back to the app.
2. **Offline.** Turn on airplane mode, open Profile and tap Privacy policy. It says "Needs signal for now" and nothing opens. Turn airplane mode off.
3. **Place name.** With both phones on the same place, rename it on one. Leave the other alone: its header changes within about 30 seconds. Rename it again and open Places on the other phone: the new name shows at once in the list and the header.
4. **Bell peppers.** With one to three things on the list, add Bell Peppers last. Home says "Bell peppers", with a small p.
5. **Signed out.** Sign out: "Privacy · Terms · Support" sits under the buttons. Tap one.

## Known gap
- Someone signed out who opens a shared recipe link sees the recipe card, not the sign-in page, so the "Privacy · Terms · Support" line isn't there. The spec puts it only under the sign-in pair.
