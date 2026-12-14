Reported: 2026-12-14 18:19 ET · dev 687ec8b · main 6cb3f51 · re: Dan's answers after the Home polish promotion ("Add to the list" opens the add sheet: yes; sand ring on the header: no)

**"Add to the list" opens the add picker on the event's list. It's on dev (687ec8b), not on prod.**

- **What changed:** the countdown card's "Add to the list" (never started while the event runs; shopped) now switches to the event and opens the add picker in the same tap, as the list card's "+ Add items" does.
  - "Open list", "Start the list" and the card's own tap still open the event's list. "Start the list" lands on the empty list, which has its own start prompt.
- **How:** `eventCardCopy` (src/lib/events.js) gains `action: "add" | "open"`, covered in its truth table. EventCountdownCard calls `onAdd` for "add". Home wires `onAdd` to switchHousehold → goToDoor("list") → openPicker("home").
- **Header ring:** turquoise stays (3.07:1). No change.

**Tests on 687ec8b** (Incubate mode; a local Events build, main.143290c8.js; house lock held):

| Check | Result |
|---|---|
| Jest, Events off · Events on | 1688/1688 · 1688/1688 (one new test: the card's two actions) |
| household-events-walk, phone | 119/119 |
| events-walk, phone | 52/52 |

The two new walk steps run from the house's Home, in the event's shopped state:
- PASS: "Add to the list" switches to the event and opens the add picker on its list.
- PASS: Broccoli picked there lands on the event's list (×1), and the house's list is unchanged (database read-back).

The existing step "a tap on the card opens the event's list" still passes.

**Deploy:** dev 2eef866 → 687ec8b (one commit, pushed on Dan's go). dev.ourprovisions.velayo.ai serves main.2967429e.js, which contains 687ec8b, `action:"add"` and op-events:on. main is unchanged at 6cb3f51.

**Owed:** Dan's phone check. The one iOS question is whether the keyboard rises on the first tap, now that the tap switches the household and opens the picker together.

**Process note:** at 18:04–18:06 ET, a stray recursive grep I ran (`grep -rlh … . ../../../AppData` from tools/harness) reached Dan's real Chrome profile, and Norton blocked it. I stopped it; its output was deleted unread. Standing rule from now on: searches stay inside the repo (git grep, or grep -r on a repo path, excluding tools/harness/profile*). tools/harness/profile* is gitignored: all 20 profile folders are ignored, and none is tracked.
