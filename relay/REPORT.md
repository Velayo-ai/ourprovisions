Reported: 2026-12-25 09:38 ET · dev d66d568 · main a15a8b7 · re: promote dev d66d568 to prod · prompt ce3500f

# Dev d66d568 is live on prod

Dan approved the push in his own message, on condition that Stage 1 was clean. It was.

## Stage 1: read only
- Diff main b1f1844..d66d568: 20 files, 14 in src and 6 in tools/harness. No migration, Edge Function, package, public or Vercel file.
- The code reads the same REACT_APP_ variables as before. All five feature flags have their Production entry.
- Edit event calls the same function as before (update_event_dates) and now also reads the event's two dates first. No new database object.
- The event pill (4d0fd0c) isn't in it.
- Dev's head was d66d568, and prod was dpl_Gk4NqKtwSFC3yStan9NnktaX1kW2 (b1f1844), as the prompt says.

## Stage 3: main
- main = a15a8b7dbc250bb9283e973b95b3006cd42bb0f9, one commit on b1f1844, fast-forward. Its diff against d66d568 is empty.

## Stage 4: deployed checks
| Check | Result |
|---|---|
| Deployment | dpl_59D3tzYWMNFVE2qnEMvqg8FRysaS, READY, production, a15a8b7 |
| Bundle | main.7ef627a6.js (was main.94d6a0f1.js) |
| Five flag markers | each there once |
| Three velayo.ai links | each there once |
| REACT_APP_VERCEL_ text | none |
| Signed-out load, phone width | "Privacy · Terms · Support" shows, can be tapped, no page errors |
| velayo.ai support, privacy, terms | 200 each |

No one was signed in on prod, and no prod data was read or written.

## Rollback
Vercel Instant Rollback to dpl_Gk4NqKtwSFC3yStan9NnktaX1kW2 (b1f1844), never a redeploy. No database change, so it's safe at any time.

## Dan's phone check on prod (owed)
1. Close and reopen the app. Home and the List look right.
2. Profile: Help has three links, and one opens and comes back.
3. With one to three things on the list, Home's names match the List.

## After Dan's pass, on dev, in this order
Fix 2 (the reset clears hosted events), fix 3 (calm-home waits for Home), exp/calm-home out of the nightly, then the event pill (4d0fd0c). SESSION END waits for Dan.
