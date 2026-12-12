# SPEC — Harbour pattern: Results, Feeders, Staples, Ask

**Scope:** Velayo OS (The Harbour: the design system every Velayo app starts from)
**Status:** Discovered 2026-11-27 (design chat) while standardising OurProvisions' Plan and List. **Pattern note, not a build.** OurProvisions is the first implementation (`SPEC_results_feeder_standard.md`, on a preview branch); the pattern is confirmed when that experiment is promoted.

## The pattern
1. **Results first.** Every app opens on what you have: a list, a plan, a log. One **+ Add**.
2. **Feeders fill results.** One full-screen picker: search · the rail · sections · one add control · one "it's there" mark · **+ New** to create · Done → "N added".
3. **The rail:** `[ ★ Staples ] [ ✋ Ask… ] | [ categories ]`
   - **Staples:** what this household comes back to. Learned from a **completion signal** (bought, cooked, done) at roughly a monthly rhythm; a person's star always stays, a person's removal is never undone by the machine.
   - **Ask:** hand the choice to someone else, with limits set ("pick 2 of 4"). One pill: the name when there is one ask, "Ask…" with a chooser when there are more.
   - Shortcuts before the divider, filters after it.
4. **One sheet: View & filter.** View → Filter → Manage, footer Clear + "Show N".
5. **Words:** "our", never system words ("catalog"). + Add brings in; + New creates.

## Why it travels
The parts are not grocery-specific. Each app supplies only its nouns and its completion signal:

| App | Results | Feeder | Completion signal → Staples | Ask |
|---|---|---|---|---|
| OurProvisions (List) | Our list | Our provisions | Checked off at the store | Kids pick snacks |
| OurProvisions (Plan) | This week | Our meals | Cooked it | Pick a dinner |
| A fitness app | This week's sessions | Our workouts | Did it | A partner picks today's |
| A cruising planner | This passage | Our anchorages | Stayed here | Crew picks tonight's stop |

One learning engine (signal + rhythm + people win) serves every app.

## Packaging rule that comes with it
Gate the **door**, not the data: one entitlement check per results surface, so any tier split is a configuration change, never a redesign.

## Open
- Name of the shared learning engine in Harbour docs.
- Whether "Staples" stays the word in every app or each app names its own (pattern says: shared concept, the app's own word).
