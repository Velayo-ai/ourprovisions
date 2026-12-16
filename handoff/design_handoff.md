# design_handoff.md — 2026-12-16 (design chat, 2026-12-14 21:50 → 2026-12-16 10:15 ET)

**Carries unmerged handoff f3894d0** (design handoff 2026-12-16 [Cross], the gratitude chat), **which itself carries c5944c5** (2026-12-14). Their SESSION_LOG entries come first, verbatim, then this session's. Their ROADMAP_DECISIONS, ARCHITECTURE and DROPPED_FILES are merged below. Claude Code: mark all three consumed (c5944c5, f3894d0, and this one).

## SESSION_LOG

### 2026-12-14 — Cross — Home polish to prod, three small Home changes on dev, and the gratitude direction
**Goal:** Refine Home's look and language from an outside design review, ship it, and set the direction for "rewarding on completion".
**Completed:**
- Shipped **Home polish** to prod (main `6cb3f51`, `dpl_DXEg3rqs…`; the full set green on the one allowed rerun of the whole set). It covers:
  - lighter deck buttons;
  - one focus ring app-wide;
  - the countdown card's date line and its three states;
  - SHOPPING LIST on the list card;
  - the card order.
- Ruled the **countdown card's three states** after Dan caught a wrapped-up event reading "Ready to start the list?": live / never started / **shopped ("All set · shopped {when}")**. Also its date line, which moves from the start date to "Through {last day}" and then "Last day today".
- Ruled **card order as an experiment, not a decision** (Dan, on Control): the event card goes above the Shopping list card from 2 days out, or when the event's list was never started. A shopped event doesn't move up. The order is frozen while Home is on screen.
- Built and verified on Dan's iPhone, on dev `02c3a88`; **promotion prompt `db8826f` started**:
  - "Add to the list" opens the event's list with the add picker, and the keyboard comes up on the first tap;
  - "{n} more event(s)";
  - the On Deck swap reads "**{next meal} instead**", with a "Swap meals" fallback.
- Adopted six Velayo design principles (ROADMAP_DECISIONS), and opened **gratitude moments** as a 1.0 direction: celebrate the life behind the task, now and again, not every time.
- Decided **meal photos on Home are 2.0**: they need native photo capture, and only the family's own photos are used, never stock.
- Traced a Norton alert: a stray `grep -r` from tools/harness reached Dan's real Chrome profile (blocked; nothing read). Ruled that **searches stay inside the repo**, for CLAUDE.md.

**Unfinished:**
- **The promotion of dev `02c3a88` (prompt `db8826f`) is in progress.**
  - The full set is running in the background; main waits for Dan's go, then the deployed-build checks and Dan's phone check on prod.
  - **Claude Code's SESSION END should wait until that promotion is done.**
  - The design chat's orphan commit re-carries `handoff/PROMPT.md` (the `db8826f` text, unchanged) so the force-push doesn't delete it. **If it was already taken, don't take it again.**
- **A tone bug on Home's Shopping list card:** right after a wrap-up, with nothing left, it reads "**Let's build our list.**" and is highlighted, as if no one had shopped. It needs an honest done state on every wrap-up (e.g. "All set · shopped today"), whether or not gratitude shows.
- **The gratitude design is open:**
  - how rare "now and again" is;
  - which moments qualify, leaning towards meaningful ones (the first trip after a gap, the shop before an event);
  - the Cooked it placement on On Deck;
  - what the button says during a moment;
  - the final lines.
  - Assumed, Dan to confirm: Ask picks come later, after the first three moments; the design chat drafts 4–5 lines per moment and Dan keeps 2–3.
- **The Windows nightly's Events build is still red and undiagnosed** (12-13: 8/13; 12-14: 10/14). The Mac gates on the same code are green.
- **The wagon walk's setup waits** have caused three first-run misses in two days (H1 phone; the add picker on desktop at 15 s).
- Owed: Dan's prod glance at Home polish (`6cb3f51`).
- Carried from 12-13:
  - the reload question (can it drop unsaved adds?);
  - Browse's press-and-hold remove onto the Undo path;
  - the weak-signal Undo;
  - `add_meal_to_list` contributors;
  - the dead `removeFromList`;
  - the npm Supabase CLI on the Mac;
  - Harness B and C sign-in at the preview;
  - `SPEC_events` rev 11.

**Next session:**
SESSION START
Goal: Design **gratitude moments** in chat and settle them into `SPEC_gratitude_moments.md`:
- the honest done state for the Shopping list card after a wrap-up (ships whether or not gratitude shows);
- the "now and again" rule (how rare; per household and per day, so every phone agrees; never two in a day);
- which moments, and in what order (shopping wrapped, Cooked it, event shopped; Ask picks later);
- where each one shows and what its button says;
- the lines (the design chat drafts 4–5 per moment; Dan keeps 2–3).

First: read the relay for the `db8826f` promotion and give the go for main if the set is green.
State:
- Prod is main `6cb3f51` (Home polish; swipe-Undo and 098; Events, Ask, One add and the "where am I" bar on). Rollback is `dpl_BqoqWjDQ…`.
- Dev is `02c3a88` (+ the add picker, "1 more event", "{meal} instead"), all verified on Dan's iPhone, with the promotion in progress.
Done when:
- `SPEC_gratitude_moments.md` is pushed to the handoff branch with the frequency rule, the moments, the placements, the lines Dan picked, and the honest done state;
- the `02c3a88` promotion is live on prod and phone-checked.
After it: debt round 1 (the Windows nightly's red, the reload question, Browse's Undo, the wagon walk's waits).
**Files updated:** handoff/PROMPT.md (dc1e776 Home polish, c07fc13 Home polish promotion, db8826f the three-change promotion). Claude Code: src/App.js, its CSS, src/lib/events.js (+ tests), src/DeckSwitch.test.js, rum rules, tools/harness walks and walkmap.json.
**DB changes:** None.

### 2026-12-16 — Cross — Gratitude moments settled; prod's aisle sheet fixed; one icon per aisle; pinned sheet heads; the direction for faster dev pushes
**Goal:** Settle `SPEC_gratitude_moments.md`, see the `02c3a88` promotion through, and fix what Dan's phone found on prod that night.
**Completed:**
- Settled **`SPEC_gratitude_moments.md`**:
  - **Part A, the honest done state:** after a wrap-up, "All set. / Shopped {when}", no highlight, for 7 days.
  - **Part B, the rule:** deterministic, no DB; one moment per household day; ordinary wrap-ups 1 in 4 with a 3-day cooldown; first ever, first after a 10-day gap, and event shopped always qualify. A moment shows only on a card in its done state, keeps the card's button, and has no modal.
  - **Dan's lines:** 2 per moment.
- Promoted `02c3a88` → main `67d8019` as a **named exception** to "green in one run" (Dan, 23:52). The only check that broke was checkoff-jump, on List scrolling the diff doesn't touch, and it passed on the same bundle in run 1. The follow-up comparison found **0/5 misses on each of `6cb3f51`, `67d8019` and `1c10209`**, so it wasn't the code.
- Found and fixed **prod's aisle sheet that wouldn't scroll** (Dan's iPhone, 00:05). It predated the promotion: ItemSearchView's no-leak guard cancelled every drag on the sheet's list. The fix is a `data-scroller="y"` inner scroller (`bdf46e1`, walk `aisle-sheet`). **Other always stays last** in the chooser (Dan).
- Ruled **one icon per aisle, everywhere:** Other 🛒, a household's own aisles 📦 (🏷️ retired), with `categoryGlyph` the one source (`badb8ef`).
- Fixed View & filter's ✕ and title scrolling out of the sheet with a **pinned sheet head**. The same fix went to New meal, New item and More asks (on dev `b2369da`).
- Wrote **`SPEC_harness_setup_retry.md`**: a miss before a walk's first check gets the existing one retry; setup waits for readiness (60 s ceiling); every setup step is timed; more than 3 retries in a run prints SETUP UNSTABLE. Debt round 1, item 1.
- Agreed the **direction for faster dev pushes** (Dan, 00:28–00:31), tried on prompt `4133c85`:
  - push first, prove after: Jest + smoke + the closest walks, then push dev, and the rest in the background;
  - auto-push to dev when green, with guardrails;
  - either chat may recommend the slow path, with a reason, for new features and big changes;
  - prod rides a green nightly.

**Unfinished:**
- **`SPEC_fast_dev_push.md` is not written yet.** The direction is agreed (ROADMAP_DECISIONS); the spec and the CLAUDE.md run-policy change are owed. The fast order was asked for twice: on the scroll fix, Claude Code still ran the whole mapped set before the push; on `badb8ef`, it followed the fast order.
- **Gratitude isn't built:** Part A (the done state, which also fixes the tone bug) and slice 1. Slice 2 (Cooked it) waits for the On Deck placement design.
- **`SPEC_harness_setup_retry` isn't built.** Note: on 12-16, run 0 of the `ebbebca` gate missed checkoff-jump on a fixed 1.5 s wait (walk fix `d464358`), the same class of miss.
- **The nightly skips whenever the laptop sleeps at 02:30.** The task has Wake to run OFF and Start when available OFF, so 12-15 had no nightly. Turning those on is Dan's call. A rule that leans on "a green nightly" needs it.
- **Prod `5271d0d` (from the other chat's promotion) stopped for Dan's phone check on prod.** Confirm it was done.
- Carried from c5944c5:
  - the Windows nightly's Events build red, undiagnosed;
  - the reload question;
  - Browse's press-and-hold remove onto Undo;
  - the weak-signal Undo;
  - `add_meal_to_list` contributors;
  - the dead `removeFromList`;
  - the npm Supabase CLI on the Mac;
  - Harness B and C sign-in at the preview;
  - `SPEC_events` rev 11.

**Next session:**
SESSION START
Goal: Settle **`SPEC_fast_dev_push.md`** in chat:
- before a dev push: Jest + a fixed smoke set + the closest walks (~10 min);
- auto-push to dev on green or near-green, with guardrails;
- the rest of the mapped walks after the push, against dev;
- the slow path required for migrations, data, RLS, auth and sync, and recommendable for big changes;
- prod on a green nightly or a gate run;
- the nightly's wake settings.

Then debt round 1 builds it alongside `SPEC_harness_setup_retry`.
State:
- Prod is main `5271d0d`: dev `ebbebca`'s tree with 099. That includes the aisle-sheet scroll fix, one aisle icon, the pinned sheet heads and the event-delete fix. It's pending Dan's phone check; rollback per relay `f453fdd`.
- Dev is `5866476` (the empty-aisle emoji at 40%).
- Both gratitude and setup-retry specs are on the handoff branch.

Done when: `SPEC_fast_dev_push.md` is on the handoff branch with Dan's yes. Its CLAUDE.md run-policy text is ready for Claude Code to merge, and the smoke set is named.
After it: build gratitude Part A + slice 1.
**Files updated:** handoff/SPEC_gratitude_moments.md, handoff/SPEC_harness_setup_retry.md, handoff/PROMPT.md (`4fef5fd`/`0a39b6c`/`4133c85` the aisle-sheet fix, `badb8ef` icons + View & filter). Claude Code: ItemSearchView.js (+ test), App.js and its CSS (aisle sheet, `categoryGlyph`/`aisleTitle`, pinned sheet heads), askRail.test.js, tools/harness (walks aisle-sheet, vf-head, meal-head, item-head; walkmap.json).
**DB changes:** None (from this chat).

### 2026-12-16 — Cross — Empty aisles, who created a place, a deleted event under an open sheet (099), and promotion 5271d0d
**Goal:** Close what Dan's phone found on dev on 12-15/16 (empty aisles, who can delete an event, the Edit sheet re-targeting after a delete) and take dev to prod.
**Completed:**
- Ruled the **empty household aisle**: it keeps its icon (every aisle header has one) and is muted, with the real emoji at 40%, not a silhouette (Dan's phone: the silhouette read as a brown hexagon). A label already starting with "New" gets "＋ New item", so an aisle called "New" no longer reads "New New item". `1448f57`, then `5866476` on dev.
- Ruled **attribution on Edit place / Edit event**: "You created this {place|event} · {Mon D}", or "Created by {First} · {Mon D}. Only {First} can delete it." Only the creator can delete, so others need to know who to ask (`d88ab33`).
- Found a **data-trust bug** on Dan's two-account walk: Test Dan deleted the event Test2 while DH had its Edit sheet open, and DH's sheet re-targeted to the fallback place (Save would have renamed Sacandaga_Dev, Delete would have deleted it). Ruled **★ an edit sheet belongs to the id it opened for, never to the active place**: if that id is lost, the sheet closes and the draft is discarded; Save, Delete and the photo upload refuse any other id. The cause of the wrong name in the notice was a race (the lens moved during two awaits); the place is now captured before any await.
- Ruled the **honest notice for a deleted event**: "{Event} was deleted by {First}." ("… was deleted." when unknown or me), with "No longer a member of {place}." kept for lost access. Dan chose the server answer over a client guess: **migration 099 `get_place_loss`**, read-only SECURITY DEFINER, for someone who was aboard. On dev (proofs 13/13) and prod.
- Promoted dev to prod: **main `5271d0d`** (dev `ebbebca`'s tree + the 099 addendum), 099 on prod first (13:00 UTC, md5 `8acf5b78…` = dev), the gate 93/93 green on the one labelled rerun of the whole set (run 0's checkoff-jump miss was a fixed 1.5 s wait, walk fix `d464358`). Rollback `dpl_6vcHSPSw…` (main `67d8019`). Dan walked the event-delete fix on dev; on prod he saw the empty aisles.
- Held the **faded-icon fix** (`5866476`) on dev for the next promotion: cosmetic, and a promotion is an hour of the machine.
- Mapped the **road after this promotion** for Dan: paperwork, then gratitude, debt round 1, recipe quantities, store ordering, the receipt engine, Expo; in parallel the privacy policy and support page, account deletion, billing, the receipt spike; and watching families use it.

**Unfinished:**
- Dan's full prod check of `5271d0d`: he confirmed the empty aisles on prod; the New item / New meal pinned heads and the creator line on prod are not yet confirmed.
- 099 answers anyone ever aboard a place (a guest removed months ago could learn it was deleted, and its creator's first name). Low risk; tighten to a few days after the loss if wanted.
- An old ESLint warning in `src/aisleIcons.test.js` line 52 (a test file; doesn't block Vercel). Debt round 1.
- The faded-icon fix (`5866476`) is on dev only.

**Next session:**
SESSION START
Goal: Settle **`SPEC_fast_dev_push.md`** in chat (as the 12-16 gratitude chat planned): before a dev push, Jest + a fixed smoke set + the closest walks (~10 min); auto-push to dev on green or near-green, with guardrails; the rest of the mapped walks after the push, against dev; the slow path required for migrations, data, RLS, auth and sync, and recommendable for big changes; prod on a green nightly or a gate run; the nightly's wake settings. (Dan may instead pick gratitude Part A + slice 1 first; both are ready.)
State:
- Prod is main `5271d0d`: the aisle-sheet scroll, one aisle icon, the pinned sheet heads, the empty-aisle header and short "＋ New item", the creator line, the event-delete fix, and 099. Rollback `dpl_6vcHSPSw…` (main `67d8019`; a code rollback is safe with 099 present).
- Dev is `5866476` (+ the empty-aisle emoji at 40%).
- `SPEC_gratitude_moments` and `SPEC_harness_setup_retry` are filed by this handoff (docs/specs/active/).
Done when: `SPEC_fast_dev_push.md` is on the handoff branch with Dan's yes, its CLAUDE.md run-policy text is ready, and the smoke set is named.
**Files updated:** handoff/PROMPT.md (`b8818b0` swipe-Undo promotion, `c5944c5` re-carry, `db8826f`, `b404039` the `ebbebca` promotion). Claude Code: src/App.js, src/lib/placeLoss.js (+ test), src/contexts/ActiveHouseholdContext.js, src/hooks/useProvisions.js, src/lib/events.js, src/aisleIcons.test.js, migrations/099_* , tools/harness (event-delete walk, walkmap.json, checkoff-jump wait `d464358`).
**DB changes:** 099 `get_place_loss` on dev (ledger `20261216053620`) and prod (2026-12-16 13:00 UTC, read-back only).

## ROADMAP_DECISIONS

| date | decision + rationale |
|---|---|
| 2026-12-14 | **Deck buttons: visual size apart from the tap size.** `.deck-primary`: visible about 36px, with a 44px `::before` hit area (the `.lib-settype` pattern); border 1px; weight 700 (Lato has no 500); padding 18px. The outlined pill stays. A Velayo standard for every deck card, not a Home one-off. |
| 2026-12-14 | **One focus ring, app-wide:** turquoise (`--op-ring`) on `:focus-visible` only, never on tap or mouse focus. On a dark background, a light sand ring only where turquoise is under 3:1. The header stays turquoise (3.07:1). |
| 2026-12-14 | **The countdown card's language.** The date line is the start date before the event, "Through {last day}" while a multi-day event runs, and "Last day today" on its last day. Three states: **A live**, "{n} things to get" · Open list. **B never started**, "Ready to start the list?" · Start the list (before) / "Anything you still need?" · Add to the list (while it runs). **C shopped** (no live rows and a closed trip), "All set · shopped {when}" · Add to the list. "Add to the list" opens the event's list with the picker in one tap. Rationale: an empty list means two things, never started and done, and the card must not ask you to start a list you've just shopped. |
| 2026-12-14 | **Card order on Home is an experiment, not a decision** (Dan, on Control: the app can't know Christmas dinner for 20 matters more than tomorrow's milk). The event card goes above the Shopping list card from 2 days out, or when the event's list was never started. A shopped event doesn't move up. The order is decided when Home is shown, and frozen while it stays on screen. No prioritisation engine; if it proves wrong, the fix is letting people pin. |
| 2026-12-14 | **Copy:** the list card's eyebrow is "Shopping list"; the event card's overflow is "{n} more event(s)"; the On Deck swap names what it brings in, "**{next meal} instead**" ("Swap meals" when it can't fit), because the button reorders the shared plan (D8). Browsing labels like "Next meal" would hide that. |
| 2026-12-14 | **Design principles adopted:** (1) **Home is a reflection of your life, not an inventory of our features.** (2) **The content of someone's life should have more visual prominence than the controls of our software.** (3) **Visual restraint should never come at the expense of accessibility.** (4) **Celebrate the life behind the task, not the task itself.** (5) **Quiet on arrival. Delightful in use. Rewarding on completion.** (6) **Gratitude appears now and again, not every time:** a moment that shows every time becomes furniture. Never tell people to be grateful ("Listen and share. Never lecture."); no numbers, streaks or scores. |
| 2026-12-14 | **Searches stay inside the repo** (for CLAUDE.md, Git discipline or Notes): use `git grep`, or `grep -r` on an explicit repo path excluding `tools/harness/profile*`. Never search a home folder, AppData or `~` as a whole. Why: 2026-12-14 18:04 ET, `grep -rlh … . ../../../AppData` from tools/harness reached Dan's real Chrome `Login Data`; Norton blocked it, and its output was deleted unread. |
| 2026-12-15 | **Gratitude moments** (`SPEC_gratitude_moments.md`). **The done state:** after a wrap-up, the Shopping list card reads "All set. / Shopped {when}", no highlight, for 7 days, then back to "Let's build our list." highlighted. **The rule is deterministic, no table**, so every phone agrees from history it already has: one moment per household day (the first qualifying trigger takes the day, and nothing replaces it); `wrapped` and `cooked_it` roll 1 in 4 (`hash(source_id)`) with a 3-day cooldown; `first_ever`, `after_gap` (≥ 10 days) and `event_shopped` always qualify. **Where:** in place of its card's title and status, only while that card is in its done state, keeping the card's button, for the rest of the day for everyone in the household; no modal, toast or confetti. **Order:** slice 1 = wrapped, first ever, after a gap, event shopped; slice 2 = Cooked it; Ask picks later. **Lines:** Dan's picks, 2 per moment, the line chosen by hash. Why: rarity keeps it meaningful (principle 6), and a table would buy nothing a pure function of history can't. |
| 2026-12-14 | **Named exception to "green in one run":** `02c3a88` → main `67d8019` after the full set missed one walk in each of two runs. The only failed check (checkoff-jump) covers List scrolling the diff doesn't touch, and it passed on the same bundle in run 1. The rule stands. The comparison after (0/5 misses on each of three builds) supported the call. |
| 2026-12-15 | **One icon per aisle, everywhere:** Other 🛒, a household's own aisles 📦, 🏷️ retired. `categoryGlyph` is the one source, and `aisleTitle` builds from it. **Other is always the chooser's last aisle**, even with no Other aisle and no items. Why: two lookups had drifted, so Other showed two different icons on two screens. |
| 2026-12-15 | **A setup miss is not a test failure** (`SPEC_harness_setup_retry.md`). Any failure before a walk's first check gets the existing single retry, reported, never silent; more than 3 in a run prints SETUP UNSTABLE. A failed check is never retried. Setup waits for readiness (60 s ceiling); check waits stay at 15 s. Why: three first-run misses in two days each cost an hour-long rerun, and none was an app failure. |
| 2026-12-15 | **Direction: fast to dev, careful to prod** (Dan; spec owed, `SPEC_fast_dev_push.md`). Dev is the test kitchen. **Before a dev push:** Jest + a fixed smoke set + the closest walks (~10 min). **After the push:** the rest of the mapped walks in the background, against dev; a red is fixed forward on dev. **Auto-push to dev**, no ask, when Jest is fully green and the walks are green or each red is a setup miss or in an untouched area, named in the report ("Pushed to dev without asking"). **Still ask:** migrations, data, RLS, grants, auth, the sync, poll and offline queues, anything for main or prod. **Either chat may recommend the slow path,** up front with a one-line reason, for a new feature, a change across areas or to fragile code, or a risk the walks don't cover yet; Dan decides. **Prod:** the full set as now, and a green nightly on the exact head counts, so promotions ride the nightly; a gate run only for same-day prod. Why: 30 minutes or more before Dan could see a fix on dev was the slowest step, and dev mistakes are cheap. |
| 2026-12-15 | **An empty household aisle keeps its icon, muted** (the real emoji at 40%, never a silhouette; the name in the secondary colour), and a label already starting with "New" gets "＋ New item". Why: every aisle header has an icon (12-01); muted says "nothing here yet" without hiding the aisle; a silhouette read as a brown hexagon on a real phone. |
| 2026-12-15 | **Who created a place or event is shown on its Edit sheet**: "You created this … · {Mon D}" or "Created by {First} · {Mon D}. Only {First} can delete it." Why: attribution is universal; only the creator can delete, so everyone else must know who to ask. |
| 2026-12-16 | **★ An edit sheet belongs to the id it opened for, never to the active place.** If that id leaves my places (deleted, access lost) while the sheet is open, the sheet closes and the draft is discarded; Save, Delete and the photo upload refuse any other id (belt and braces). Why: a place deleted under DH's open sheet re-targeted it to his fallback place, one tap from renaming or deleting the wrong place. |
| 2026-12-16 | **A deleted place is named honestly**: "{Event} was deleted by {First}." ("… was deleted." when the deleter is unknown or me); "No longer a member of {place}." only for lost access. The server says which (099 `get_place_loss`, read-only, for someone who was aboard), since a deleted row is unreadable to everyone. Dan chose the migration over a client guess. A loss is labelled from the place captured before any await, never from wherever the lens rests afterwards. |
| 2026-12-16 | **Small cosmetic fixes wait for the next promotion** rather than paying a gate run of their own (the faded icon, `5866476`). |

**Roadmap moves:**
- **Move to DONE (prod):**
  - Home polish (main `6cb3f51`, 12-14);
  - the add picker / "1 more event" / "{meal} instead" (main `67d8019`, 12-14);
  - the aisle sheet scroll, one aisle icon, and the pinned sheet heads (in prod `5271d0d`, 12-16, pending Dan's phone check).
- **NEXT, debt round 1, in this order:**
  0. `SPEC_fast_dev_push` (the design session, then CLAUDE.md, walkmap's smoke set, `tier.js --post-push`);
  1. `SPEC_harness_setup_retry`;
  2. the Windows nightly's Events build;
  3. the nightly's wake settings (Dan);
  4. the reload question;
  5. Browse's Undo.
- **NEXT (1.0):**
  - gratitude Part A (the done state, which closes the tone bug) + slice 1;
  - slice 2 after the Cooked it placement design.
- **Add to LATER (2.0):** meal photos on Home (from c5944c5).
- **Keep:** the pre-launch sequence from 12-13. Gratitude is copy and state, and fits 1.0 without moving it.
- **Move to DONE (prod `5271d0d`, 2026-12-16):** the empty-aisle header and short "＋ New item"; the creator line on Edit place / Edit event; the edit sheet bound to its id and the deleted-event notice (099).
- **NEXT (ride the next promotion):** the faded empty-aisle emoji (dev `5866476`).
- **NEXT, debt round 1, add:** the old ESLint warning in aisleIcons.test.js; optionally tighten 099 to answer only within a few days of the loss.

## ARCHITECTURE

- **src/lib/events.js:**
  - `eventCountdown` (the eyebrow: In N days / Tomorrow / Today / Day N of M);
  - `eventCardDateLine` (start date / "Through …" / "Last day today");
  - `eventCardState` (A live / B never started / C shopped) and `eventCardCopy` → `{ status, button, action: "add" | "open" }`;
  - `shoppedWhen` (today / yesterday / a weekday within 6 days / "Mon D");
  - `homeEventCardFirst(ev, state)`, marked an experiment.
  - State C reads the latest `provision_cycles.closed_at` for the event household (the same RLS on dev and prod; no DB change). An unknown state counts as not "never started"; after 4 s without an answer, the card goes below.
- **Home order** is decided when Home is shown (app open, or a switch to the Home tab) and frozen while it's on screen. A poll, a list change or midnight never reorders the cards.
- **"Add to the list"** → `switchHousehold(event)` → `goToDoor("list")` → `openPicker("home")`, in one tap.
- **The On Deck swap label** (DeckSwitch) is measured against the button row, and again on every resize. The title is cut with an ellipsis; "instead" is never cut. "Swap meals" when even 4 letters won't fit. aria-label "Swap {first} and {second} on the plan". Prod click text masks `.deck-switch-title` with a rule after the allow-list, so analytics see "instead", never a meal name.
- **The focus ring:** every `:focus-visible` reads `--op-ring` (turquoise), plus a light sand variant for dark backgrounds under 3:1.
- **Inner scrollers in ItemSearchView:** the no-leak touchmove guard allows a vertical drag that starts in an element marked `data-scroller="y"`, while that element can still move that way. It's blocked at its ends, for a second finger, and outside every scroller. Mark new inner lists; never match on a class name. First user: `.pick-aisle-sheet-list` (with `overscroll-behavior: contain`).
- **The pinned sheet head (a cross-cutting pattern):** a sheet with a ✕ puts its title and ✕ in `.sheet-head`. `.sheet-body` is its one scroller and opens at its top; the ✕ keeps a 44 px tap area. Applies to View & filter, New/Edit meal, New item and More asks / Ask…. Any new scrolling sheet uses it.
- **Aisle icons:** `categoryGlyph(raw)` is the one source (Other → `OTHER_AISLE_ICON` 🛒, unknown or custom → 📦). `aisleTitle` builds from it. `CUSTOM_AISLE_ICON` is removed.
- **Gratitude (planned, not built):** `src/lib/gratitude.js` `gratitudeFor(triggers, now)` → `{ kind, sourceId, line } | null`, pure, replaying ~14 days of closed cycles. `listCardState(total, open, shoppedAt, now)` sits beside `eventCardState`. No DB change.
- **099 `public.get_place_loss(p_household_id uuid) returns table(kind text, deleted boolean, creator_first text, creator_is_me boolean)`.** Stable SECURITY DEFINER, `search_path` pinned, read-only. One row only for someone who was aboard (a `household_members` row for it with any `deleted_at`, or a live member of an event's live host); anyone else gets no row. `creator_first` / `creator_is_me` only for a deleted place (only the creator can delete, 051). Dev and prod, md5 `8acf5b78b8fa943c1a420652b566ce34`, ACL exactly `authenticated=EXECUTE`. Proofs 13/13 (`099_proofs.sql`), rollback `099_rollback.sql`.
- **src/lib/placeLoss.js:** `editTargetLost`, `editTargetIsOpen`, `lossNotice`. The Edit place / Edit event sheet keeps `edTargetId`; `updateHouseholdBanner` and `uploadHouseholdPhoto` take an `expectId` and refuse a different loaded place.
- **ActiveHouseholdContext `checkPresence`:** captures the watched id and its list entry before any await, stands down if the lens moved during the read, resolves that id, and asks `get_place_loss` why. The sticky name is keyed by id. A failed call reads as access lost.
- **Empty aisle header:** `AisleHead` takes the aisle's glyph in `.pick-aisle-glyph` at opacity 0.4 for an aisle with no items; the name in #8A5F3A.
- **Edit sheet creator line:** `creatorLine` (src/lib/events.js) from `households.created_by` / `created_at` (created_at added to the household read) and `firstNameOf` (members incl. an event's host members); `.op-created-by`, the name in `.op-name`.

## DROPPED_FILES

- `handoff/SPEC_gratitude_moments.md` → docs/specs/active/ (from f3894d0)
- `handoff/SPEC_harness_setup_retry.md` → docs/specs/active/ (from f3894d0)

(This session: no new spec. `handoff/PROMPT.md` is not carried: its last prompt, `b404039`, was taken and reported, relay `f453fdd`.)
