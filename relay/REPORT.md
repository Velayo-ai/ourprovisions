Reported: 2026-11-28 23:10 ET · dev 1c9e548 · main e93b265 · re: wording answers + idle → first tap + "show the result, not a message" (3–8) + one check-off toast · prompt: none (asked directly in Claude Code)

# Done on exp/one-add, building on 11bf834: eleven commits, head 300bd04

- **Commits:**
  - nine: one per numbered item, plus the check-off toast;
  - two harness commits.
- **Flags:** everything new is behind the flag. Flag off is unchanged, except the idle fix: that's shared code and applies to both builds (see 2).
- **Checks:**
  - Jest 1462/1462 with the flag off and 1462/1462 with it on.
  - The full harness set passes on the preview (table at the end).
- **Branches:** dev and main are unchanged.

| # | Commit | What |
|---|---|---|
| 1 | 56188ef | Wording; the recipe view's no-ingredients state |
| 2 | 352cddd | Idle → first tap (shared code) + `local/idle-tap.js` |
| 3 | d256a07 | No confirmation toasts that repeat what's on screen |
| 4 | 5c029bc | The arrival glow after Done |
| 5 | 4a83079 | Copied ✓ / Save closes its sheet |
| 6 | 4eb8f3e | Three tones |
| 7 | 572afd3 | Races silent, validation inline |
| 9 | 19470c0 | One check-off toast, never a stack (your later message) |
| 8 | 98a27f9 | Changes by others, in place + `local/others.js` |
| — | f35bd9e | Harness: `local/toasts.js`; meal-auto-add / done-count / one-add updated |
| — | 300bd04 | Harness: `local/wrap-open-trip.js` |

## 1. Wording (your answers)
- **Some items skipped:** "Added N · M we already have", with Review.
- **Nothing added:** "We already have all M", with Review.
- **Nothing skipped:** no toast (it went in 3).
- **The recipe view, a planned meal with no ingredients:** "✓ On This Week · No ingredients yet" + "Add ingredients", which opens the recipe editor. It no longer offers Cooked it as the main action there; the board's ⋯ still has it.
- **Per-phone memory** for reviewed lines and the drag hint is unchanged, as you accepted.

## 2. Idle → first tap: findings, then the fix
**How I reproduced it** (`local/idle-tap.js`):
- Three windows of the app, frozen together the way a locked phone or a background tab is (CDP `Page.setWebLifecycleState: frozen`).
- After resume:
  - **A** and **B** lose every request for 2 s. That's an iPhone radio coming back: the browser says online while fetches fail.
  - **C** keeps its network (the desktop case).
- **First taps:**
  - A: a List feeder +;
  - B: a This Week card's "Add to list";
  - C: a feeder + at +1 s.
- **Logged:** the header's OFF GRID sign (on/off times from resume), what the app said, and whether the write reached the DB.

**Findings, before the fix (preview 11bf834):**
- **The mechanism:**
  - One failed request turns `offline` on at once.
  - It clears only after 10 s of steady signal (`OFFLINE_HOLD_MS`, there so the icon doesn't flicker).
  - The List feeder's adds checked that held display state before acting (`pickerOffGrid`, which also covers its stepper and create). A tap made with signal during the hold was **refused, not queued**: nothing was sent, and the feeder said "Adding items needs signal for now."
  - The auto-add path (`handlePlanMeal`, now dormant behind `AUTO_ADD_INGREDIENTS = false`) used the same check: plan only, no ingredients.
- **Real 20-minute idle** (frozen 20 min):
  - none of A, B or C showed OFF GRID;
  - all three first taps landed: C at +1.0 s; A and B at +3.0 s.
  - No request happened to fall inside the dead 2 s, so on that run nothing was held.
- **The failing case** (no idle; A's List is open with its feeder closed, so it polls during the dead window; the feeder opens once the radio is back):
  - OFF GRID was on from +2.8 s to +14.8 s in A, and from +0.8 s to +13.8 s in B.
  - **A's feeder + at +5.1 s was refused:** "Adding items needs signal for now.", nothing on the list, while the radio had been back since +2.0 s.
  - The same tap at +16 s landed.
  - **B's "Add to list" at +5.1 s landed during the hold.** That path never checked the sign.
  - **Writes skipped or queued:** the feeder's add was **skipped** (not queued). Nothing else was skipped or queued.
- **Pizza fits this:** it was planned 11 s before Apple Pie, and the hold is 10 s.

**The fix (shared code, both builds):**
- `canReach()` in the connectivity provider, built on `lib/offlineMode.canActNow`, looks again instead of trusting the held sign:
  - the browser says offline → refuse;
  - the last request answered → act;
  - the last request failed → one small probe (no-cors GET to Supabase's `/auth/v1/health`, 3 s at most) decides.
- **Where it's used:**
  - every picker gate (add, undo, create, reveal, stepper);
  - the dormant auto-add branch;
  - the card's "Add to list".
- **"Add to list" also tells "not sent" from "nothing to add".** Before, a transient failure returned 0 and would have toasted "We already have all M". Now it says "Adding items needs signal for now." as a heads-up and adds nothing.
- **After the fix,** the same failing case:
  - **local build:** OFF GRID on from +1.9 s to +13.9 s, and A's feeder + at +5.1 s **landed**; B and C landed too (5/5);
  - **on the preview:** in the table below.

## 3. The toast and message audit
Classes: **C** Confirmation · **H** Heads-up · **P** Problem · **R** Race · **V** Validation.

**Toasts (`showToast`):**

| Message | Where / trigger | Class | Treatment (flag on) |
|---|---|---|---|
| "N meals added to this week" | Meals feeder Done | C (repeats the screen) | **Removed**; the cards glow (4) |
| "N added" | List feeder Done | C (repeats the screen) | **Removed**; the rows glow (4) |
| "Added N" (nothing skipped) | Add to list / bulk card | C (the card's mark shows it) | **Removed** |
| "Added N · M we already have" / "We already have all M" + Review | Add to list / bulk with on-hand items skipped | H (with action) | Kept, sand + Review |
| "Adding items needs signal for now." | Add to list with no signal | H | Sand |
| "Link copied" / "Message copied" | Gift sheet Send it / Copy link (clipboard) | C (repeats) | **"Copied ✓" on the button**, 2 s; the thank-you's send keeps a light ✓ toast (its card is already gone) |
| "Invite copied" | Invite aboard (clipboard) | C (repeats) | **"Copied ✓" on the card** |
| "Link copied" | Share the app (clipboard) | C (repeats) | **"Copied ✓" on the card** |
| "Saved" | Edit place → Save | C (repeats) | **Removed**: the sheet closes |
| "Saved." | Ask edit → Save | C (repeats) | **Removed**: the sheet closes |
| "{Label}'s ready for more." | Ask edit, it grew | H | Sand |
| "{name} removed" | Remove a member | C (the list shows it) | **Removed** |
| "\"X\" created" | New place | C (the header names it) | **Removed** |
| "Stopped giving this meal." | Give sheet | C (the sheet shows it) | **Removed** |
| "Couldn't stop giving. Try again." | Give sheet | P | ⚠ pill |
| "Added to your meals." | A gift received | C (not on screen) | Light ✓ |
| "Added, but the photo couldn't come along." | A gift's photo failed | H | Sand |
| "N added to your list" | Review → Buy it | C (another screen) | Light ✓ |
| "N staples added" | Landscape staples, on rotating back | C (not on screen) | Light ✓ |
| "Place deleted" | Delete place | C (it's gone) | Light ✓ |
| "You left the place" | Leave place | H | Sand |
| "{Label} added N · See" | Ask hand-back | H (with action) | Sand + See |
| "Couldn't save the meal type" | Set meal type | P | ⚠ pill |
| "Couldn't read that photo" / "Couldn't add the photo…" / "Couldn't remove the photo…" / "Couldn't replace the photo…" / "Couldn't add the new photo. The old one was removed." / the RPC's own line | Meal photos | P | ⚠ pill |
| "Added the new photo, but couldn't remove the old one." | Photo replace | P | ⚠ pill |
| "Couldn't save that. Try again." | Rate a cook | P | ⚠ pill |
| "Couldn't copy." / "Couldn't copy the link." | Clipboard refused | P | ⚠ pill |
| "Couldn't prepare an invite link. Try again." | Invite | P | ⚠ pill |
| "Could not remove member" / "Could not leave place" / "Could not delete place" (or the server's message) | Place sheet | P | ⚠ pill |
| "Couldn't save the photo. Please try again." | Place photo | P | ⚠ pill |
| "Place needs a name" | Edit place, empty name | V | **Inline** under the field (7) |
| "{Meal} added to your week ✓" / "{Meal} removed from your week" / addedToast "… · N to get" / "Everything's on hand — no trip needed." / "N meals added · …" | Flag-off paths only | C | Unchanged (flag off) |
| "✓ {item} checked · Undo" / "✓ N checked · Undo all" | A check-off | C (with Undo) | Kept, one toast (9) |
| "Off grid · everything's saved" | First switch to offline | H | Unchanged |
| "A new version is ready · Reload" | App version | H (with action) | Unchanged |

**The hook's errors (`setError` / `failWith`, the ⚠ pill):**
- **R, silent with a quiet re-read of the list:** `"X" is not on the list` (a check-off on a row that just left) and `"X" not in catalog` (a swipe-remove race).
- **V, inline:** "A meal needs a name." (create and update meal). It shows under the name field once the name has been touched and is empty. The hook stays silent with the flag on.
- **P, unchanged** (real failures):
  - loads: list, place, catalog, custom items, meals, catalog refresh;
  - list writes: quantity (×3), item, clear list, remove / hide / delete / restore / reveal / rename item, staple (×2), price, budget;
  - trips: open / create cycle, start session, wrap up (×2);
  - places and invites: create invite, accept-invite and join errors, update name, create / rename place, photo process / upload / remove, save changes;
  - meals: create / update / delete meal, remove from list, adjust, add "X", mark cooked, skip, plan, add to the board, add meal to list;
  - bootstrap / household load.
  - Transient network failures were already silent (the off-grid sign) and stay that way.

## 4. The arrival glow
- **After Done in either feeder:** the rows (List) or meal cards (This Week) added this visit glow soft teal, hold a beat, and fade over ~1.2 s (`.op-arrive`). No toast.
- **Shared:** the same glow marks another member's arrivals (8).

## 5. In-place confirmations
- **Copy:** the gift sheet's Copy link and Send it (when it copies), Invite aboard and Share the app (the clipboard path) read "Copied ✓" for 2 s.
- **Save:** edit place and an Ask's plain save just close the sheet.

## 6. What remains, in three tones
- **Heads-up** (the default): sand, `#F1E7D8`, with an optional action.
- **Confirmation:** light, `#FFFDF8`, with a teal ✓. Used only where the result isn't on screen: added to your meals, Buy it from a review, place deleted, staples from landscape, the thank-you's copy.
- **Problem:** today's dark ⚠ pill with Dismiss and no timer. Every "Couldn't…" / "Could not…" toast moved here (a Jest check pins all of them).
- **Undo:** stays on the check-off toast.

## 7. Races and validation
- **Races:** silent, with a quiet re-read of the list.
- **Validation:** inline — "A meal needs a name." under the meal's name, and "Place needs a name." under the place's name.

## 8. Changes by others (in place, never a toast per change)
- **While the List is open:**
  - a row another member adds arrives with the glow and "Added by {first name}" for 4 s. In Aisles, the row's own "Added by …" line already says it once contributors load, so the tag shows only until then; in A–Z it's the tag;
  - a row someone else removes fades over 3 s as a struck-through ghost reading **"Removed"**;
  - their check-offs show checked, with "✓ {first name}" in the In cart tray, in place of the initials.
- **Opening the List after others changed it:**
  - one dismissible line at the top, "Since you were here: Paige added 1 · removed Bananas";
  - a tap shows the details ("Paige added Eggs" / "Removed Bananas");
  - × dismisses it.
  - It comes from a per-household snapshot of what this phone last showed, worked out against the first read after arriving.
- **"Others":**
  - **an add counts** when its `added_by` isn't me (any of my phones counts as me);
  - **a removal counts** unless this phone made it. Every path that can take a row off (−1 at 1, a swipe, un-plan, a deleted meal) records its ids;
  - **a row that was in the cart and disappeared** was wrapped up, not removed.
- **Do removals record who removed them? No.**
  - `list_items` has `added_by` and `checked_by` but no `deleted_by`, and `list_item_events` logs checks only (`event_type` 'checked' / 'unchecked').
  - So the ghost and the line say "Removed" / "removed X" with no name.
  - **Naming the remover would take a migration:** a `deleted_by uuid references users(id)` on `list_items`, set by the paths that soft-delete a row (remove_list_item, adjust_list_item_quantity at 0, takeMealOffList's zeroing, delete-meal) and returned by get_list_items_for_household's deleted read. The alternative is a 'removed' `event_type` with `user_id` on `list_item_events` (widen its check constraint, insert from the same paths). None of this is on this branch.

## 9. One check-off toast, never a stack (your later message)
- **A single check:** "✓ {item} checked · Undo".
- **Each further check while it's up:** updates the same toast to "✓ N checked · Undo all" and restarts its timer.
  - Undo all reverts only that run (each row through its own undo).
  - Never more than one toast: the fold cap is 1 with the flag on, where it was 3 separate toasts.
- **Tapping a checked row's circle unchecks it:** confirmed, both in the hold and from the In cart tray. A DOM tap passes the accidental check-off rules (a long hold or a drag is still ignored). That is the per-item undo, in place.

## Harness
- **New:**
  - `local/toasts.js`: the glow after Done; no toast after a plain add or Return-add; 3 quick checks → one "✓ 3 checked · Undo all" → Undo all → all unchecked; a single check → one toast with Undo; the tray circle unchecks; "Copied ✓" for ~2 s; a forced failure (the add's write answered 400) → the ⚠ pill with Dismiss.
  - `local/others.js`: two sessions — the harness tab makes the real changes and a second window observes. The test house has one member, so the observer's reads are rewritten for the walk's own items to come from a second member, "Paige Test" (the list's `added_by`, the member list and profiles, the check events' `user_id`); no write is faked. The two windows share one browser profile, so the observer keeps its "last seen" snapshot in its own sessionStorage, as a second phone would. It checks the glow + "Added by Paige", the "Removed" ghost (gone after 3 s), "✓ Paige" in the tray, the since line and its details and ×, and that its own removal leaves no ghost.
  - `local/idle-tap.js`: the idle reproduction above. `OP_IDLE_MIN` (default 20), `OP_OPEN_AFTER=1` (the failing case), `OP_EXPECT=fixed` (checks instead of notes). Also `OP_PORT` / `OP_PROFILE` for a second harness Chrome.
- **Updated:**
  - `meal-auto-add`: no toast after a nothing-skipped Add to list or the bulk card; the glow after Done; the new wording; the heads-up tone.
  - `done-count` and `one-add`: no Done toast.

## Tests
- **Jest:** 1462/1462 with the flag off, and 1462/1462 with it on.
- **Push:** exp/one-add only, 11bf834 → f35bd9e (10 commits), then f35bd9e → 300bd04 (one harness-only commit).
  - **git ls-remote before:** dev 1c9e548, main e93b265.
  - **After:** the same, both unchanged.
- **Preview** `dpl_2sTmvoF4XHtigBLyqZgLiH6kCb3d`: READY, built from f35bd9e, bundle `main.6747379c.js`. The harness set below ran on it.
  - **The 300bd04 push:** `dpl_Fw795PnWEGtcWaz98yLRWn7BVyZB`, READY, `main.8de4ad89.js`. Its source is the same; only the build tag differs.

**Full harness set on the preview:**

| Check | Result |
|---|---|
| view-filter | 10/10 |
| home-card | 16/16 |
| landscape-tip | 13/13 |
| rail-swipe | 10/10 |
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 31/31 |
| feeder-rail | 17/17 |
| done-count | 7/7 |
| week-card | 6/6 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| picker-frame | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |
| **toasts (new)** | **12/12** |
| **others (new)** | **10/10** |
| **idle-tap, failing case, fixed checks** | **5/5** |

- **idle-tap on the preview:**
  - B held OFF GRID from +1.2 s to +14.2 s, and its "Add to list" at +5.1 s landed.
  - A's sign didn't come on in this run, so the held case on the preview was B's.
  - A's held-and-landed case is the local run in 2.
  - All three first taps landed.

- **Test house read back afterwards:** 0 live list rows, 0 live meals, 0 open placements, 0 custom catalog items, 0 open shopping sessions.
  - The toasts walk's check-offs had left one trip open. I ended it the app's way with the new `local/wrap-open-trip.js`: one item on, checked, Wrap up trip. That added one harness-only commit, `300bd04`, pushed after f35bd9e (dev and main still unchanged); the preview rebuild is confirmed below.

## For Dan
- **The idle check was simulated:** the iPhone's radio delay was modelled as a 2 s dead network. Your phone walk is the real test: lock it for ~20 minutes, then the first feeder + should land.
- **Item 8's names come from faked reads:** they're only checked with the observer's reads rewritten, because the test house has one member. A real second member would confirm the names.
- **Naming removers needs the migration above.**
