# SPEC — The Logbook: first run with three short wordless clips

**Status:** design-final, approved by Dan 2026-12-03 (all three clips; the Ask clip approved 12-03 23:36 ET) · **Scope:** OurProvisions · **Author:** design chat, 2026-12-03 (Dan)
**Supersedes:** the new-member welcome modal (`ListWelcome`, `op_list_welcome_seen:*`), and the 2026-11-30 "welcome replaced by a one-time inline line" (rejected 12-03).
**Builds on:** DECISIONS 2026-12-03 (no text nudges; clips built from real components; a clip only for what the screen can't show; the Ask clip runs use → where → build; the Staples talk track; learned staples first) and the 10-17 principle (unlock from household data, never a stored "seen" flag).
**Canvas:** https://claude.ai/artifact/LUqsBrMahd2Y15hAFuif8Q (Family in the loop, Staples, Ask prototypes)

---

## 1. What this is

First run teaches with **three short clips** that play in place at the moment they matter, built from the app's own components:

| Clip | Teaches | Why the screen can't show it | Length |
|---|---|---|---|
| **Family in the loop** | Everyone edits one live list ("Added by"); how to invite someone aboard | It involves other people | ~22 s |
| **Staples** | Turn the phone for staples; tap to add; how staples get built (learned, or swipe) | A hidden gesture | ~30 s |
| **Add to our list** *(Logbook + help only; a trial, Dan 12-03)* | Narrow with an aisle on the rail or a few letters, tap to add; add something new and it's there next time | Nothing hidden, so no tile (the 12-03 rule); kept in the library for anyone who wants it | ~26 s |
| **Ask** | Hand the phone to anyone (a child, a grandparent, a guest, a helper); their picks land on the list; where Ask lives; how to build one | It involves other people, and a hidden door | ~28 s |

No tour, no text nudges, no modal. One touch and the learned store order get **no tile**: the screen shows them. Add to our list exists as a Logbook and help clip only (§5.5), a trial Dan may drop; it becomes a tile only if RUM shows new users stalling before `first_item_added` (DECISIONS 12-03). All done celebrates itself.

## 2. Rulings (Dan, 2026-12-03)

- **R1 — The welcome modal goes.** `ListWelcome` and its storage key are retired. An invitee's welcome is the **Family in the loop** clip, the same clip the founder gets. One clip, two audiences; no "aboard" variant.
- **R2 — The collection is called "Logbook",** a row in the Household sheet.
- **R3 — Household data retires a tile, and an × also closes it on this phone.** Closing removes the tile from view only; the clip stays in the Logbook and behind the help button.
- **R4 — A tile plays once when it first comes into view, then gets out of the way.** Clips play on demand from a **help button in key views** and from the Logbook.

## 3. The three surfaces

### 3.1 The tile (in place, unlocked by data)
- One slot, on the **List**, between the List header and the first row (the same slot in Aisles and A–Z). Width of the list column, aspect about 4:3, the warm dark stage of the prototypes (`#2C1A0E` / `#3A2414`), the clip's captions under the stage.
- **At most one tile on screen.** If two qualify, priority: Family in the loop (invitee) > Family in the loop (founder) > Staples > Ask.
- The tile **plays once** when at least 60% of it is visible (IntersectionObserver), then rests on its last frame with two controls: **▶ replay** and **× close** (44 px each, icon-only with fixed `aria-label`s: "Play again", "Close"). It never loops.
- Never over a sheet, never during an Ask run, never in landscape, never while signed out, never while the list is loading. A tile that qualifies while you're in a store trip (an open session for this person) waits until the trip ends: no teaching while you shop.

### 3.2 The help button (on demand, always available)
- A small **lifebuoy icon** (inline stroke SVG, currentColor; `aria-label="How this works"`) in each key view's header, playing that view's clip in a centred player sheet (transactional overlay: backdrop tap or × closes it):

| View | Where the button sits | Plays |
|---|---|---|
| List | List header, before + Add | Family in the loop |
| Landscape staples | the view's top-right corner, opposite its hint | Staples |
| + Add picker | the picker head, beside Done | Add to our list (and Ask, as a second clip in the player, when the household has an ask or Ask is on) |
| The Ask screen (New / Edit ask) | the screen head | Ask |

- Always visible in those views, whatever the household's data. It is the answer to "I closed it, now I want it back", and to a member who arrives after the tile retired.
- Icon only, no label, no badge, no pulse. It must not read as a nudge.

### 3.3 The Logbook (Household sheet → Logbook)
- A row "Logbook" in the Household sheet opens a short list: the clips (three, plus the Add to our list trial) as poster cards (each clip's final frame, its name in Playfair), tap to play in the same player sheet.
- **Lists every clip available to this household** (Ask only when `REACT_APP_FEATURE_ASK` is on). Data unlocks govern tiles only; the Logbook doesn't lock anything (a departure from the 12-02 "unlocked chapters collect" sketch: with on-demand help, hiding chapters adds state and saves nothing).
- Later, chained in order, the Logbook's clips are the marketing film (export is out of scope here; see §9).

## 4. Unlock and retire rules (household data only)

Every condition is computed from data the client already loads (members, list rows with `added_by`, staples, asks) plus the device. Nothing is stored except R3's per-phone close and the one per-phone action record in 4.3.

### 4.1 Family in the loop, founder
- **Shows when:** the household has exactly 1 member **and** 3 or more live list rows.
- **Retires when:** a 2nd member joins.

### 4.2 Family in the loop, invitee (replaces the modal)
- **Shows when:** the household has 2 or more members **and** this member has added nothing (no list row or contributor row with `added_by` = me) **and** the List isn't empty.
- **Retires when:** this member's first add lands.
- An invitee arriving on an empty List sees the List guide as today, no tile.

### 4.3 Staples
- **Shows when:** a phone (`pointer: coarse` and the short side ≤ 500 px, the landscape query's own device test) **and** the household has 1 or more staples (`household_staples`).
- **Retires when:** this person adds something from the landscape view **on this phone**.
- **Decision:** a landscape add writes through `updateQty` like any other add, so the server can't tell it apart (by design, `SPEC_landscape_staples.md`). Landscape is a phone feature, so its retirement is a phone fact: the landscape view records `op_landscape_used:<clerk id>:<household id>` on its first successful add. It records an action the person took, not that a lesson was "seen", so it stays within the 10-17 principle. No migration.
- **Beat 4 (learned staples) is omitted until learned staples ships** (DECISIONS 2026-12-03). Until then the clip runs 1 → 2 → 3 → 5 → 6 (~25 s), and beat 3's caption "How do we build *your* list of staples?" is answered by the swipe beat alone. When learned staples ships, beat 4 returns before the swipe beat ("Let us learn them for you" → "Or swipe to add or remove one").

### 4.4 Ask
- **Shows when:** `REACT_APP_FEATURE_ASK` is on **and** the household has no live ask **and** the household has finished at least one trip.
- **Retires when:** the household has a live ask.
- **Member count plays no part (Dan, 12-03):** a single parent making an ask for their child is no different from two parents doing it. The people Ask serves have no accounts, so members were never the right signal. One finished trip says the household is settled in, and keeps Ask out of the way of first run (it is also last in the tile priority).

### 4.5 Close (R3)
- × writes `op_clip_closed:<clip id>:<clerk id>:<household id>` in localStorage. A closed clip never shows as a tile again on this phone for this household. A storage error reads as closed (the List welcome's rule: never nag).

## 5. The clips (content)

All three share the prototypes' frame: the warm dark stage, Lato for UI, Playfair Display for captions, one caption at a time under the stage, at most about six words per caption. "Wordless" means no paragraphs and no voice: the captions are the talk track, word for word.

**Content is demo content, never the household's own.** A fixed demo household ("The Harbour House"; members **Sam**, **Alex**, **Mia**; avatars as initials; confirmed by Dan 12-03) and fixed items. No household photos, names or items ever appear in a clip, because clips also become marketing and can be screen-recorded. The canvas prototypes use Dan's family names; the shipped clips use the demo household.

### 5.1 Family in the loop (~22 s; payoff → where → how; grown from the 9 s v1 at Dan's call, 12-03; prototype on the canvas)
1. **Payoff (0–8 s), in the store.** Sam is shopping (the header reads IN THE STORE) and checks off Baby spinach, then Avocados; meanwhile, at home, two empty seats fill (Alex, Mia); their adds arrive with the arrival glow and the List's real provenance line under the item name, "Added by Alex" / "Added by Mia" with the NEW tag (Sam's own rows read "Added by you"); Bananas 6 → 8. Captions: "Everyone on one list." → "Even while you shop."
2. **Where (8–13.5 s).** A tap on the **⚓ household name** in the header (on every tab) opens the **Household sheet**; a tap on the **"Invite aboard"** card ("Add someone to this place's shared list"). Captions: "Tap your household's name." → "Invite aboard."
3. **How (13.5–19 s).** The phone's share sheet with the app's real message, "Come aboard my OurProvisions list — join The Harbour House.", and the link; Message is tapped. Then a fourth seat fills (Jo) and Jo's first add arrives, "Added by Jo" + NEW. Captions: "Send the link." → "They're aboard."
4. **Close (19–22 s).** "One list." / "Everyone in the loop."
- **The share sheet is the phone's own**, so the clip draws a generic one (Message, Mail, Copy, More), never a copy of iOS or Android. On desktop the app copies the message instead; the clip shows the phone.
- **Invitees see the same clip** (R1). The how-to-invite beats still serve them: anyone aboard can invite.
- Path: `['⚓ household name', 'Invite aboard', 'share sheet']` (§5.4). The harness walk stops at the share hand-off (`navigator.share` / the clipboard fallback).

### 5.2 Staples (~30 s; storyboard locked 12-03)
1. "Every household has staples." A shelf fills with six starred items.
2. "Turn your phone for staples." / "Tap to add them to your trip." The phone turns; two tiles are tapped.
3. "How do we build *your* list of staples?" (title card)
4. *(ships with learned staples)* "Let us learn them for you." Three trips; Coffee recurs and gets ★ LEARNED; Candles doesn't.
5. "Or swipe to add or remove one." Swipe → ★ Staple adds the star (grey → blue); on a starred row it removes it (blue → grey).
6. "Less time in the app. / Less time in the store. / More time for you."

### 5.3 Ask (~28 s; use → where → build; prototype on the canvas, checked against the code and APPROVED by Dan 12-03)
1. **Use (0–11 s).** Explorer: four picture tiles in a 2×2. Someone taps two; each hops into the cream wagon. The wagon is swiped away; "Great picks, Mia!" (the hand-back is the grown-up's hold, "Give it back"). Cut to the List: the two items arrive with the real provenance line, "Added by you · Picked by Mia" + NEW. Captions: "Hand your phone to anyone." → "Their picks land on your list."
2. **Where (11–17 s).** The + Add picker. A household with no asks has **no Ask pill** on the rail (`askPill`: 0 → none; 1 → "Ask {name}"; 2+ → "Ask…"), so the first ask starts from the **View and filter** button (the funnel, right of the search field) → the View & filter sheet → **Manage → Asks** ("Pick-lists for family and guests, like a kids' snack shelf.") → **+ New ask**. Caption: "Find New ask in View & filter."
3. **Build (17–25 s).** The New ask screen with its real fields: "Who's picking?" (Mia), "What are they picking? (optional)" (snacks), "How many to pick" (3 → 2), "How it looks" (Shopper, the default → Explorer, "Big pictures, up to 4"), then four items are added ("The ask · 4 items"). Two captions, each timed to its action: "Name it. Big pictures or more choices." → "Add what they can pick." (Dan, 12-03: Explorer is 4 big pictures, Shopper adds more choices, up to 48 with names; not "pick a look", which undersells the choice, and not "skill" or "level", which would rate the person and break A3 / A4; "fill the shelf" was internal language.)
4. **Close (25–28 s).** "Their voice on the list." / "No account needed."

### 5.5 Add to our list (~26 s; trial; Logbook and help only; prototype on the canvas)
1. **Narrow with the rail (0–8.5 s).** "Add to our list" / "What do we need?". The full list scrolls past (many items); a tap on **Produce** collapses it to that aisle's few rows (the point is the drop from many to few); a tap on **Bananas** adds it: ✓ "Added · tap to undo", and the line under the title becomes "✓ 1 item added". Captions: "Tap an aisle to narrow it." → "Tap to add."
2. **Or type (8.5–14 s).** The list is full first (never blank); the field ("Type anything to add") takes "c" → "ch" → "chi" and the rows shrink with each letter (7 → 4 → 3); the rail steps aside while typing; a tap adds Chicken thighs ("2 items added"); the field clears and the full list returns. Caption: "Or type a few letters."
3. **Not there? (14–18.9 s).** From the full list, someone types **lemongrass** one letter at a time (~0.25 s each). The list narrows with every letter and the Add row always shows exactly what's typed: "l" → Leeks, Lemons, Lettuce, Limes + Add "l"; "lem" → Lemons + **+ Add "lem"** with the guessed aisle pill (Produce ▾, from 3 letters); "lemong" onward → nothing matches, only **+ Add "lemong…"**. At "lemongrass", a tap adds it; the field clears, the full list returns, and "✓ 3 items added" pulses (the app's confirmation; no lone "added" row). The beat then cuts straight to the next one, so its end never looks like its start. Caption: "Not there? Add it." (Dan, 12-04: show someone typing it and the list narrowing to nothing.)
4. **Next time (19–23.3 s).** NEXT TRIP, from the full list: "lem" → Lemongrass first (a soft glow), Lemons, then + Add "lem". Caption: "It's there next time."
5. **Close (23.5–26 s).** "Find it fast." / "One tap. On the list."
- **Every typing beat starts from the full list and rail** and narrows letter by letter; the add row always follows the matches. The view is never blank.
- Path: `['+ Add', 'rail aisle', 'row']` and `['+ Add', 'field', '+ Add "{query}"']` (§5.4).

### 5.3a Inclusive by default
- Ask is for anyone who helps without an account: a child, a grandparent, a guest, a sitter or carer. The clips never say "kids" or imply age, ability or reading (Ask's A3 / A4 rule): the Explorer / Shopper choice is described by what the screen shows (big pictures, or more choices), never as a skill level. The demo picker's name is neutral (Mia) and the tap marker is the standard one.
- **Decided (Dan, 12-03):** the app's own Asks line, "Pick-lists for family and guests, like a kids' snack shelf.", stays as it is: it is one example among "family and guests", not a label on the person. The clip shows it unchanged (fidelity).

### 5.4 Fidelity: the clip follows the app, never the storyboard
- **Copy, labels, flow and doors come from the shipping components,** rendered in demo mode. The canvas storyboards set the story and the timing only; where a storyboard and the app disagree, the app wins and the storyboard is corrected. (12-03: the Ask storyboard first showed a dropdown under an "Ask…" pill and invented field labels; checked against the code and redrawn.)
- **Claims stay true (Dan, 12-03):** the app polls (the list every 2 s), so a family member's change shows up **within seconds**, not "instantly", and with no signal it arrives when the connection returns. Clips show the moment and don't caption it as "instant"; any marketing line built from them says "within seconds".
- **Rows look like the List's rows:** the provenance line under the item name ("Added by {first name}", "Added by you", "· Picked by {label}") and the NEW arrival tag, never invented chips (Dan, 12-03).
- **Each clip names the path it teaches** in its registry entry (`path: ['+ Add', 'View and filter', 'Asks', '+ New ask']`), and one harness walk follows every clip's path in the live app on dev. A UI change that moves a door fails that walk, so the clip can't go on teaching a path that no longer exists.
- **If a door moves, the clip changes with it, in the same commit.**

## 6. Build notes (for Claude Code)

- **One player, a timeline per clip.** `components/Clip.js` renders a clip from a registry (`src/lib/clips.js`: `{ id, beats: [{ caption, durationMs, render }], ariaLabel }`); beats render real components in a demo mode (the real list row, the real rail pill, the real wagon SVG, the real tile) with demo props, never household state.
- **CSS:** every class and keyframe is prefixed (`op-clip-*`, `opk-clip-*`; ARCHITECTURE's canvas prefix rule applies in the app too). Animations are CSS; JS only advances beats and handles play / replay.
- **Offline-safe:** no network assets. Fonts are the app's; pictures are bundled SVG. A clip plays off grid.
- **Rules live in one pure function:** `clipForList({ members, me, listRows, staplesCount, asks, device, closed, landscapeUsed, inTrip, askEnabled })` returns the clip id to show as a tile or `null`, with the priority order above. Unit-tested as a truth table (§8).
- **Accessibility:** the stage is `role="img"` with an `aria-label` describing every beat (as the prototypes do); captions are real text; ▶ and × are real buttons. No people's names in attributes (K3); the demo names are fictional but still follow the rule.
- **Reduced motion (`prefers-reduced-motion: reduce`):** no animation. The tile and the player show the clip as **stills, one per beat**, each with its caption, stepped with ‹ › buttons (the tile rests on beat 1 with "1 of N"). The final frame alone would drop most of Staples and Ask.
- **Retire the modal:** remove `ListWelcome`, `listWelcomeOpen`, `src/lib/listWelcome.js` and the `list_welcome_dismissed` span; leave old `op_list_welcome_seen:*` keys unread (no cleanup needed). Remove `.list-welcome-ok` from `CHROME_ALLOW_LIST` and add the new controls (`.op-clip-play`, `.op-clip-close`, `.op-help`, `.op-clip-step`).
- **Flag:** `REACT_APP_FEATURE_LOGBOOK`. Flag off = today's app, modal included.

## 7. Telemetry

Spans with `workflow.name` = the event name, no names, `household_id` as an attribute only:
- `clip_shown` (`clip`, `audience`: founder / invitee / any)
- `clip_played` (`clip`, `from`: tile / replay / help / logbook)
- `clip_completed` (`clip`, `from`)
- `clip_closed` (`clip`, `at_beat`)
- `clip_step` (reduced motion only: `clip`, `beat`)

What we'll read: does an invitee's first add come sooner than under the modal (time from join to `first_item_added`); do Staples tiles lead to a landscape add within 7 days; do Ask tiles lead to a New ask; how often help is used, and from which view (high help use in one view = that screen needs fixing, not more teaching).

## 8. Verification

**Truth table (Jest, `clipForList`):**

| # | Members | Me added | List rows | Staples | Asks | Trips done | Phone | Closed / used | In trip | → Tile |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 | – | 2 | 0 | 0 | 0 | yes | – | no | none |
| 2 | 1 | – | 3 | 0 | 0 | 0 | yes | – | no | Family (founder) |
| 3 | 2 | no | 3 | 0 | 0 | 0 | yes | – | no | Family (invitee) |
| 4 | 2 | no | 0 | 0 | 0 | 0 | yes | – | no | none (List guide) |
| 5 | 2 | yes | 5 | 4 | 0 | 1 | yes | – | no | Staples |
| 6 | 2 | yes | 5 | 4 | 0 | 1 | no (desktop) | – | no | Ask |
| 7 | 2 | yes | 5 | 4 | 1 | 1 | yes | landscape used | no | none |
| 8 | 2 | yes | 5 | 4 | 0 | 1 | yes | Staples closed | no | Ask |
| 9 | 1 | – | 3 | 0 | 0 | 0 | yes | – | yes | none (waits for trip end) |
| 10 | 1 | yes | 5 | 0 | 0 | 1 | yes | Family retired | no | Ask (flag on) / none (flag off) |
| 11 | 2 | yes | 5 | 0 | 0 | 0 | no (desktop) | – | no | none (no trip finished yet) |

**Walks (harness, both views, then Dan on the iPhone):**
1. A new household: no tile until the 3rd item; Family plays once; ▶ replays; × closes and it stays closed after a reload; it plays from List help and from the Logbook.
2. An invite: the joining member sees no modal, sees the Family tile; their first add retires it on their phone and on the founder's nothing changes (the founder's tile already retired when they joined).
3. Staples on the iPhone: the tile appears once staples exist; turning the phone and adding retires it; the landscape help button plays it sideways.
4. Ask: the tile appears with no ask; creating one retires it; help plays in the picker and on the Ask screen.
5. Reduced motion on: stills with ‹ › and captions, no movement anywhere.
6. Off grid: every clip plays.
7. Flag off: today's app, modal included, no help buttons, no Logbook row.
8. **Clip paths (harness, every full set):** for each clip, follow its registry `path` in the live app on dev and fail on any step that isn't found. Ask: + Add → View and filter → Asks → + New ask reaches the New ask screen. Family in the loop: the ⚓ household name → the Household sheet → "Invite aboard" reaches the share hand-off.

## 9. Out of scope
- The marketing export (9:16, real screens, eased motion, branded open and close with ourprovisions.velayo.ai, music; Lee's review). The clips are built so a later capture can record them.
- One touch's clip (only if RUM shows new users stalling before `first_item_added`).
- Learned staples itself (NEXT); Staples beat 4 waits for it.

## 10. Questions (all decided 12-03, except Step 0)
1. **Decided (Dan, 12-03): Ask's condition** is "no ask + one finished trip", not member count (§4.4).
2. **Decided (Dan, 12-03): the demo household** is "The Harbour House" with Sam, Alex and Mia.
3. **Decided (Dan, 12-03): the first-ask door** is the View and filter button beside the search field (Manage → Asks → + New ask), and the clip teaches it. **No dashed "Ask someone…" pill comes back** to the one-add rail: a button that isn't used shouldn't push the filters aside. The rail keeps today's rule (0 asks → no pill; 1 → "Ask {name}"; 2+ → "Ask…").
4. **Step 0 for Claude Code:** confirm `added_by` / `list_item_contributors` give "this member has added nothing" from data already loaded on the List (no new read), that "the household has finished a trip" can be read from data the List already has (or name the one cheap read it needs), and that member count is available without a fetch on first paint (no tile flash: decide only after the household and list are loaded, the Plan welcome's three-state rule).
