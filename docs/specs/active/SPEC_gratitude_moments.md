# SPEC — Gratitude moments + the Shopping list card's honest done state

**Status:** Approved in design (design chat 2026-12-14, Dan). Not built.
**Scope:** OurProvisions 1.0. Client only: copy and state. **No DB change.**
**Principles behind it (DECISIONS 2026-12-14):**
- (4) Celebrate the life behind the task, not the task itself.
- (5) Quiet on arrival. Delightful in use. Rewarding on completion.
- (6) Gratitude appears now and again, not every time.
- We say what *we* feel. We never tell people to be grateful.
- No numbers, streaks, scores, confetti, modals or toasts.

---

## Part A — The honest done state (ships on its own, whether or not a moment shows)

**The bug.** Right after a wrap-up, with nothing left, Home's Shopping list card reads "Let's build our list." and is highlighted, as if no one had shopped. An empty list means two things, never started and done, and the card has to tell them apart. That's the same lesson as the event card's state C.

**`HomeListCard` states:**

| State | Condition | Title | Status | Button | Highlight (`hl`) |
|---|---|---|---|---|---|
| Live | open > 0 | {n} thing(s) to get | — | Open list | no |
| In the cart | total > 0, open = 0 | All {n} in the cart | — | Open list | no |
| **Shopped** | total = 0 **and** the household's latest `provision_cycles.closed_at` is ≤ **7 days** ago | **All set.** | **Shopped {when}** | + Add items | **no** |
| Build | total = 0, and never shopped or last shopped > 7 days ago | Let's build our list. | (today's sub) | + Add items | yes |

- `{when}` comes from `lib/events shoppedWhen` (today / yesterday / weekday / "Mon D"), so it reads the same as the event card.
- **7 days:** after a week, the build prompt is the honest one again, and the highlight earns its place.
- Read the latest `closed_at` for the open household. This is the same read the event card's state C does, under the same RLS. Put it in a small pure helper, `listCardState(total, open, shoppedAt, now)`, beside `eventCardState`.
- **Unknown `closed_at` (still loading or failed):** show Build *without* the highlight, until the answer comes or for 4 s. Never flash the highlight and then take it back.
- The first add leaves Shopped, and the card reads "1 thing to get".
- **Event places:** when the open place is an event, `isEvent` keeps today's empty sub for Build. Shopped reads the same.

---

## Part B — Gratitude moments

### B1. The moments

**Slice 1:**

| Kind | Trigger | Always qualifies? |
|---|---|---|
| `first_ever` | The household's first ever closed cycle | yes |
| `after_gap` | A closed cycle whose previous closed cycle was **≥ 10 days** earlier | yes |
| `event_shopped` | A closed cycle on an **event's** household (the event's list shopped) | yes |
| `wrapped` | Any other closed cycle on a regular household | **1 in 4** (rolled) |

**Slice 2:**

| Kind | Trigger | Always qualifies? |
|---|---|---|
| `cooked_it` | Cooked it on an On Deck meal. Its placement on On Deck is still to design. | **1 in 4** (rolled) |

**Later:** Ask picks.

**Precedence within one trigger:** `first_ever` > `after_gap` > `wrapped`. A household's first ever wrap-up is never also `after_gap`.

### B2. The "now and again" rule (deterministic, so every phone agrees)

There's no new table. Every phone works out the same answer from history it can already read: closed cycles, and in slice 2 the Cooked it records.

1. **One moment per household day, at most.** The **first** qualifying trigger of the day takes the day. Nothing replaces a moment once it's up, even a later `event_shopped`.
2. **The roll:** `wrapped` and `cooked_it` qualify when `hash(source_id) mod 4 == 0`, where source_id is the cycle id or the Cooked it id. Use a stable string hash, the same on every platform, and pin it with a test.
3. **The cooldown:** for **3 days** after a day that had a moment, `wrapped` and `cooked_it` can't qualify. `first_ever`, `after_gap` and `event_shopped` skip the cooldown, but never break rule 1.
4. **Replay:** to apply rules 1 and 3, the client replays the last ~14 days of triggers in time order. That's a pure function, `gratitudeFor(triggers, now)` → `{ kind, sourceId, line } | null`, in a new `src/lib/gratitude.js`, unit-tested with fixed histories.
5. **The household day:** device-local midnight, unless households already store a time zone. Claude Code: check, and use it if they do. Two phones a time zone apart can disagree near midnight, and that's accepted.

Expected rate: for a household that shops twice a week, about one ordinary moment a fortnight, plus every first, return and event.

### B3. Where it shows, who sees it, how long

- **The moment takes the place of its card's title and status.** Line 1 goes in the `.deck-title` style and line 2 in the `.deck-status` style. Same card, same sand, no highlight. Optional: a slow fade-in (≤ 400 ms), with none under `prefers-reduced-motion`.
- **It only shows while that card is in its done state.** A wrap-up that leaves items behind still counts as the day's trigger (it takes the day). But the list card shows "{n} things to get", and no moment appears on it.

| Kind | Card | Replaces | Button (unchanged) |
|---|---|---|---|
| `first_ever`, `after_gap`, `wrapped` | Shopping list card in **Shopped** | "All set." / "Shopped {when}" | **+ Add items** (outlined, no highlight) |
| `event_shopped` | Event countdown card in **state C** | "All set · shopped {when}" | **Add to the list** |
| `cooked_it` (slice 2) | On Deck | its status line | unchanged |

- **Who sees it:** everyone in the household, on Home, for the rest of that household day. It isn't just the person who shopped: the moment belongs to the household.
- **When it ends:** at the end of the day, or at the first add to that list, whichever comes first. Then the card reads its plain done state. There's no dismiss button.
- **Home's order** (the experiment) and its freeze while on screen are unchanged. A moment never moves a card.
- **Analytics:** the lines are fixed copy, but `{event}` and `{meal}` are user content. Mask them the way `.deck-switch-title` is masked. A RUM event `gratitude_shown {kind}` is fine, with no line text.

### B4. The lines (Dan's picks, 2026-12-14)

Which line shows is also deterministic: `hash(source_id + "line") mod (number of lines)`, so every phone shows the same line.

**`wrapped`**
1. We're all stocked up. / Good food. Good days ahead.
2. The kitchen's full again. / Here's to the week ahead.

**`first_ever`**
1. Our first shop together. / Here's to many more.
2. First list, done together. / Grateful for the experience.

**`after_gap`**
1. Good to be back. / Food is love.
2. We did it again. / Grateful we do this together.

**`event_shopped`** (`{event}` = the event's name, display casing; ellipsis on line 1 if long, never on the rest)
1. Ready for {event}. / Now for the experience.
2. {event} is stocked. / The rest is good company.
3. Everything's in for {event}. / See you at the table.

**`cooked_it`** (slice 2; `{meal}` = the meal's title)
1. That's dinner. / Good food, made at home.
2. {meal}, made. / That's what it's for.

---

## Verification

- **Jest, `lib/gratitude`:**
  - first ever;
  - the gap at 9 days 23 hours vs 10 days;
  - event vs regular household;
  - the hash roll pinned for known ids;
  - two triggers in one day (the first wins, including a later `event_shopped`);
  - the cooldown on days 1–3 and its lift on day 4;
  - the cooldown skipped by an always-qualify moment;
  - the line choice pinned.
- **Jest, `listCardState`:**
  - all four states;
  - the 7-day edge;
  - unknown `closed_at` (no highlight).
- **Walk (two sessions, one household):** session A wraps up. Both A and B see the same moment and line on Home. An add on B ends it on both by the next poll. A second wrap-up the same day shows no moment.
- **Walk:** a wrap-up with leftovers shows "{n} things to get" and no moment. The next empty-out that day shows "All set." with no moment.
- **Phone check (Dan):** an event's list shopped shows its line on the countdown card, with Add to the list still one tap to the picker.

## Out of scope
- Cooked it's placement (slice 2 design).
- Ask picks.
- Any stored "shown" record.
- Push notifications.
- Sound.
