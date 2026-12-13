Reported: 2026-12-13 08:36 ET · dev 756d034 · main 8387958 · re: BUILD SPEC_swipe_remove_undo: built, full set green, on dev, preview walk · prompt 89b6597

## Swipe-remove Undo is on dev (756d034). Full set green in one run on the exact commit. The new walk passed on the preview. Stopped for Dan's phone walk. No promotion.

**Commits (pushed 9bae067..756d034):**
- 0aca939: harness. Adds the swipe-undo walk: the spec's seven cases, phone view, a real finger (CDP touch), two sessions (Harness A + A2). It's mapped in walkmap.json: the one-add and events full sets, plus line and file rules for the remove/queue paths and askPicks.js.
- 756d034: app.
  - The swipe now calls the details sheet's remove: `removeListRows` through endedGuard, then an Undo toast for 6 s that calls `undoListRemoval`. Offline, the remove goes on the existing queue.
  - The "Remove from list?" dialog and App's removeFromList wrappers are retired.
  - The toast reads "<item> off the list", plus "· added by <first name>" / "· asked by <name>" when the item was someone else's. The name goes in an `.op-name` span so RUM masks it.
  - Event and merged rows open the details sheet instead of removing.
  - mineRef is set, so this phone never shows its own removal as someone else's.

**Step 0:** answered in relay 65ec702. None stopped the build.

**Tests (full set, both views, one run, on 756d034):**

| build | walks | swipe-undo | Jest |
|---|---|---|---|
| Events | 14/14 PASS | 40/40 | 1625/1625 both modes |
| One add | 43/43 PASS | 36/36 (case 7 is Events-only) | 1625/1625 both modes |
| Flag-off | 30/30 PASS | n/a | 1625/1625 both modes |

- Two SLOW notes, not failures: flag-off ask-offline line 201 took 5.4 s and 5.2 s, against a 0.6 s baseline.
- Control: the new walk fails 18/40 on the old build, 9bae067.

**Preview (dev.ourprovisions.velayo.ai, bundle main.018ac945.js, Events build):** swipe-undo **40/40 ALL PASS** in 2.7 min, on Harness A + A2.
- Final read-back: A, C and D are clean.
- Harness B is signed out at the preview origin. It wasn't used by this walk, but it needs `node signin.js` before the next full set on the preview.

**Walk note:** Chrome's offline emulation held a request made with no signal and sent it after the reconnect, so the stale-removal case landed. The walk now simulates airplane mode instead: `navigator.onLine` overridden, the offline/online events, and supabase.co requests aborted.

**For Dan's phone walk (needs eyes / real iOS):**
- The swipe feel.
- The toast's look, its 6 s and the Undo tap target.
- The attribution line on an item someone else added.
- Airplane mode: swipe, Undo, reconnect.
- An event row's swipe opens the details sheet.

**Open items (no changes now; Dan files all four as NEXT at SESSION END):**
- (a) add_meal_to_list keeps old contributors when it revives a row.
- (b) Move Browse's press-and-hold remove onto the same path (Undo, queue).
- (c) The hook's removeFromList is now dead code.
- (d) Weak signal: an Undo of a remove that was sent but not yet answered loses to the late original. Fix later: a conditional un-delete after reconnect.

The spec stays in handoff/ until SESSION END.
