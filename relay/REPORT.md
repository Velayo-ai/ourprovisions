Reported: 2026-12-23 12:06 ET · dev f49e3df · main e5a98c8 · re: Dan's four-step list — step 2 (calm Home in an ended event)

## Step 2: Pushed to dev without asking — calm Home in an ended event offers no add action

**The bug:** `.app-root[data-op-event-ended]` (Events E11) hid today's card rows but not calm Home's list section, so an
ended event's Home still offered "Add items →" (All set.) and "+ Add items" (Let's build our list.).
**The fix (6ef80c1):** every calm add control carries `calm-add`, a row of nothing else `calm-add-row`; the ended rule
hides both. "Open list →" stays (it reads, it doesn't add). "+ Add a meal" sits in `.deck-actions`, already on the list
(a calm build in the walk confirms it hidden). A home's row with its invite isn't add-only (invites never show in an event).
f49e3df maps events-walk to the calm build too. Spec: SPEC_home_calm "Fix on dev: an ended event".

**Checks:**
- Jest: new HomeCalm test (the rule, the classes in every state, invite row) — 2049 × 4 modes, and calm off/on.
- events-walk, two new checks in the ended event: Home with items → no add action, calm keeps "Open list →"; the list
  emptied → no add action (calm: Let's build, its + Add items hidden). On a local calm build: **54/54**.
  events-walk:phone joins the calm set. (Not run against the old code; the emptied-list check is the one it would fail.)
- Calm set on the fix (local calm build main.9f017d0e.js): calm-home 76/76, calm-front-door 21/21, home-card 6/6.
- Pre-push (events build, calm off): Jest 4 modes 2049 each; smoke 11 + closest 1 = **12/12 PASS**; VERDICT PUSH.
- Pushed cec6716..f49e3df. Post-push running against dev; its walks append here.
