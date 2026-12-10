# design_handoff.md — design chat, 2026-12-07 → 2026-12-10 (after handoff b3febcf)

## SESSION_LOG
### [2026-12-10] — [Cross] — Two prod promotions (the fix set; then check-off still + land at top + the "where am I" bar); Events E23–E26 designed and built on dev; the Events round run policy
**Goal:** Clear Dan's iPhone findings to prod, finish the Events list design (merged rows, who added it, the countdown card), and make Events-only prompts cheaper to test.
**Completed:**
- Promoted the today's-app fix set to prod (main da5c329, 12-08) and, after Dan's iPhone found the List jumping on a check-off (prod too), promoted a cherry-picked set (main 79a8701, dpl_49ZYMyR8…, main.bc1548b8.js, 12-09): check-off keeps the List still (3bbb712; cause: one add's toast-over-tray nudge fired when the tray was off screen below), land at the top after tab/place switches and app open (cc78f57), and the "where am I" bar (42ac4bb, Events host part removed). Production REACT_APP_FEATURE_WHERE_BAR=on (SVg93O8q2YUOG2pV). Dan walked prod: "works good — slim bar works as planned". No Events code and no migration reached prod.
- Ruled: keep the "where am I" bar (Dan: "i like it"); keep the 5-minute resume rule as a trial (RESUME_TOP_AFTER_MS); event wording (b5f289e) stays on dev and ships with Events.
- Designed E23 (merged rows in All) and E25 (who added it), built on dev (a0c8b45, then fd449d8): exact matching (same catalog item, or same name ignoring case/spaces; Apple ≠ Apples); one item both ways for check/uncheck; a details sheet with + Add's quantity picker per list, 0 removes only on close, Remove, Undo; offline as two queue entries (checks) and a removal queue.
- Revised E25 the same evening on Dan's two-desktop walk: the host's list works as normal; the teal tag says which list; the second line stays "Added by <home adders>"; who added the event's share is in the details. Remove shows on a swipe, not on a tap. Both in prompt 81d72ec (running at handoff time).
- Designed E26: a countdown card on the host's Home for events that place hosts, 14 days out until the end; personal events are made standalone and never show there.
- Accepted Claude Code's seven 81d72ec choices ("Nothing on its list yet", the card at the top of Home, the start day on the card, the event pill with no second line, and so on), except the filled-red Remove: restyled to the standard `modal-remove` (red text, light-red outline, no fill) for consistency with every other remove/delete, which is undoable anyway.
- Ruled the staples hint copy: "★ Swipe an item to star what you always buy. We'll keep them up front." on phones, the real desktop gesture on computers, and "your staples" in the landscape tip (8+ staples gate unchanged). In 81d72ec.
- Set the Events round run policy (07be480 → dev a9b2b96): Events-only dev prompts run Jest + mapped walks + the Events build set; flag-off and one-add sets once per round; escalation to close mode on shared code, non-Events app changes, unmapped files, or anything bound for main/prod. Dan declined the useProvisions narrowing (Claude Code: low payoff).
**Unfinished:**
- Dan's dev walk of 81d72ec (landed as dev 0d40299, relay a4a72cc; all green incl. the both-views preview run owed from c52f7c3). Dan walked it on localhost: "works really well".
- One-add first-run failures on 81d72ec (checkoff-jump undo #3, header-top desktop precondition, sync-order late Undo) passed on rerun with no cause found: watch the nightly; under Incubate mode a repeat gets chased.
- The details sheet's Remove restyled to the app's standard remove (in progress with Claude Code, plain instruction).
- Incubate mode run policy: PROMPT.md (this branch) not yet taken.
- Dan's dev phone walk of Events with a second phone: merged rows, the details sheet, the countdown card, an invite join, a guest's view, Christmas Eve's Always / Automatically / Never.
- Events pricing at launch (free, limited, or wait for billing): open.
- Offline remove on the home list's own remove has never queued (found in c52f7c3); the details sheet has its own queue.
- Harness follow-ups: meal-auto-add's fixed 3.5 s read (poll instead), others openPair URL for local targets, load-sensitive ceilings (meal-confirm-timing).
**Next session:**
SESSION START
Goal: Close the Events round: read 81d72ec's report, Dan walks Events on dev with a second phone, rule on launch pricing, then promote Events to prod (093–097 on prod, the code from dev with the Events flag off, then the Production flag on).
State: Prod main 79a8701 (check-off still, land at top, where-bar on; Events code absent); prod migrations through 092. Dev 0d40299 (81d72ec landed) plus the Remove restyle; Events E1–E26 on dev behind REACT_APP_FEATURE_EVENTS (Preview + Development only), 093–097 dev-only.
Done when: Events is live on prod behind its Production flag, walked by Dan on his iPhone, with the rollback (flag off) proven and 093–097 read back on prod.
**Files updated:** handoff/SPEC_events.md (rev 10: E23 rules, E25 revised, E26), handoff/PROMPT.md (f4aa7ff, 712506b, c52f7c3, 07be480, 56af0b1 → 81d72ec)
**DB changes:** None (this chat). Prod: none. Dev: none new (097 from 12-07 still dev-only).

## ROADMAP_DECISIONS
| 2026-12-09 | **A check-off keeps the List still, for all users.** The only movement allowed is the rows below closing the gap the checked row leaves; the held row always gets its full hold under Undo. Found on Dan's iPhone on dev and prod; fixed by cherry-pick to prod the same day. |
| 2026-12-09 | **Keep the "where am I" bar** (Dan: "i like it"). It shows only once the header has scrolled away, names the place (and "· at <host>" on a household event, Events only), and a tap returns to the top. One Vercel entry per environment: Production SVg93O8q2YUOG2pV, Dev + Preview lqGfxm8CwfFoxtyT. |
| 2026-12-09 | **The 5-minute resume rule is a trial.** A quick glance away keeps your place; 5 minutes or more lands at the top. Dan will report if the old friction returns. |
| 2026-12-09 | **E23 matching is exact only:** same catalog item, or names equal ignoring case and spaces (an event's copy of a host custom item must still merge). Apple and Apples never merge; near-duplicates are a separate idea (a warning on add). |
| 2026-12-09 | **A merged row is one item both ways:** one tap checks every list's row, and an uncheck unchecks them all; never half-checked. The data stays separate rows on separate household_ids (a view, never a merge). |
| 2026-12-09 | **The item details use + Add's quantity picker, one per list.** 0 marks a list's row for removal and deletes only when the sheet closes; Remove takes it off every list; Undo un-deletes the same rows ("Added by" kept). Remove appears on a swipe, not on a tap. Supersedes "the steppers stop at 1". |
| 2026-12-09 | **E25 revised: on the host's list, the tag says which list, and "Added by" stays the house's.** A lone event row shows the tag only; who added the event's share is one tap away in the details. Supersedes the first version's "Madbury + Christmas Eve" second line. |
| 2026-12-09 | **E26: a countdown card on the host's Home** for events that place hosts, from 14 days out until the end; nearest first, "+N more". A personal event is made standalone and never shows on a house's Home. |
| 2026-12-09 | **Staples hint copy names the gesture:** "★ Swipe an item to star what you always buy" on phones, the real desktop gesture on computers; the landscape tip says "your staples". The sideways view keeps its 8+ staples gate, so the two hints stay two steps. |
| 2026-12-09 | **Events round run policy (Velayo OS).** Events-only dev prompts test in ~30–35 min instead of ~75–90; the flag-off and one-add sets run once per round; anything shared or bound for prod still gets the full set. Keep all-users changes in their own small prompt so they don't pull Events work into close mode. |
| 2026-12-10 | **Incubate mode until the App Store launch** (Dan: "my head is still comfortable with incubate mode… risk tolerance is higher to allow for faster iterations"; "the App Store launch is our first step toward scale"). Per prompt: Jest + mapped walks + Dan's phone walk; the full set nightly and before every promotion; escalate per prompt only for data, RLS/grants, auth, sync/offline queues, or main. Always kept: migration read-backs, grants, no destructive change without a backup path, ask before main/prod, Instant Rollback, the relay. Close mode becomes "Scale mode", switched on at the App Store launch. |
| 2026-12-10 | **One add is permanent; retire its switch** (Dan: "lets definitely do that"). The flag-off build looked like a defect, not a rollback: its + Add and separate Browse tab aren't what people last used, and the path drifts untested for looks. Prod rollback for One add is Vercel Instant Rollback only. Queued after Events reaches prod, as its own round (SPEC_retire_one_add_flag.md). Saves the flag-off set (~15 min) every round. |
| 2026-12-10 | **Remove and Delete share one look:** red text with a light-red outline (`modal-remove`), or a red text link; never a filled red button. The E23 details' Remove follows it. |
| 2026-12-09 | **Prod's migration state is 092, not 091.** The c18d683 report was wrong; the next Events promotion applies 093–097 only. |

Roadmap moves:
- Move to DONE (prod, 2026-12-09): check-off keeps the List still; land at the top; the "where am I" bar. (The 12-08 fix set, main da5c329, to DONE (prod, 2026-12-08) if not already.)
- Move to DONE (dev, 2026-12-09): Events E23 merged rows + E25 who added it + the item details (a0c8b45, fd449d8); E25 revised + E26 + header + staples hint when 81d72ec lands.
- Move to DONE (Velayo OS, 2026-12-09): the Events round run policy (a9b2b96).
- NOW 0: read 81d72ec; Dan's Events walk on dev; rule on Events launch pricing; promote Events to prod.
- Add to NEXT (after Events on prod): retire the One add switch (`SPEC_retire_one_add_flag.md`).
- Add to NEXT: offline remove on the home list's own remove; the About sheet behind "A Velayo app"; near-duplicate warning on add (Apple / Apples).
- Add to NEXT (harness): find the desktop harness machine's network stalls (21 s browser-wide freeze 12-10 04:52; earlier TLS drops to Vercel).
- Add to LATER: keep checked rows in place until you scroll (Dan, 12-09, optional); a range calendar for event dates (unchanged); Bring back + carry-in (slice 3); "Keep OurProvisions for your own home" (slice 4).

## ARCHITECTURE
- **Merged rows are a client view (E23).** `lib/mergedRows.mergeGroups` groups All's rows by catalog_item_id or normalized name; the merged id (`m:<part ids>`) is synthetic and never reaches the server. Every write goes to each part's own household_id through its own path (home: check / adjustQty / soft delete; event: event check / `adjustEventQty` → `adjust_list_item_quantity`).
- **Offline queues per list:** a merged check is two entries (`op_check_queue:<house>`, `op_event_checks:<event>`); the details' removals use `op_list_removals:<user>:<host>`, one entry per row, dropped if the row changed after it was queued (`updated_at > at`), cleared on sign-out.
- **`components/QtyPicker`** is the one quantity control, shared by + Add and the item details.
- **`lib/keepPlace`** keeps the scroll position when content is inserted above the viewport in browsers without scroll anchoring (Safari).
- **Run policy:** `tier.js --events-round` with `policy.eventsRound` in walkmap.json (Events-only files plus a hunk-level gate); CLAUDE.md Run policy carries the rule.

## DROPPED_FILES
- `SPEC_retire_one_add_flag.md` → `docs/specs/active/` (new, 2026-12-10; decided, not built).
- `SPEC_events.md` (rev 10) → `docs/specs/active/SPEC_events.md`, **replacing** the rev 8 copy filed from b3febcf. Adds E24 (rev 9), E23's matching / uncheck / quantity / details rules, E25 (revised) and E26. A lifecycle-neutral content refresh from the design chat; it stays in `active/` until Events ships to prod.
