Reported: 2026-12-16 00:16 ET · dev d88ab33 · main 67d8019 · re: empty-aisle + "New New item" fixes; Test2 creator; Edit event/place creator line

**Pushed dev b2369da → d88ab33** (Jest only, as asked; no walks). Bundle main.e8b221bc.js on the dev alias; markers present (pick-aisle is-empty, the muted rule, op-created-by, "You created this ", " can delete it.", created_at in the household read).

- **1448f57 — Add to our list.** An empty household aisle now takes aisleTitle (📦 for a household's own). An aisle with no items gets a muted header: icon and name in #8A5F3A, with the emoji drawn as a silhouette in that colour because an emoji can't be recoloured. Its + New item link stays. A label starting with "New" (any case) gets "＋ New item", so an aisle called "New" no longer reads "New New item"; a "Newcastle" aisle would also get the short form.
- **d88ab33 — Edit event / Edit place.** A line under "Anyone aboard can change…": "You created this {event|place} · {Mon D}", or "Created by {First} · {Mon D}. Only {First} can delete it." with the name in .op-name. It reads created_by / created_at (created_at added to the household read) and uses firstNameOf (householdMembers, which includes the host's members on an event). If the name isn't found, no line shows.
- Jest 1728/1728 in all three builds (plain, ONE_ADD, EVENTS+ONE_ADD+ASK); ESLint clean.

**Test2 (Dec 19–21, Madbury_Dev) on DEV (zxwtxjjmssykhqrghouf, read-only):** created by "Test Dan User" (5dcf6d82…), Dan's own test login, not a harness account; created 2026-12-11 00:37 ET. A second "Test2" (from Dec 13, Madbury_Dev) was created by Dan Holmes.

Owed: Dan's phone check (the muted 📦 silhouette, the creator line). The full set runs at the next promotion. Nothing to main.
