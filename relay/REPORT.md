Reported: 2026-12-23 01:56 ET · dev bab382d (local 34607e4, not pushed) · main e5a98c8 · re: part 2, trip records — Step 0, migration 102 for Dan's go · prompt 2a13191

**Part 2, trip records: Step 0 done, the migration written and waiting for Dan's go. Nothing has touched the dev database.**
- **Local dev, not pushed:**
  - 59d78f3: the spec filed at docs/specs/active/SPEC_trip_records.md; migrations/102_trip_records.sql, 102_rollback.sql, 102_proofs.sql.
  - fe29ff7 + 34607e4: the client (§3).
- **origin/dev:** still bab382d.

**Step 0: what the code says, and where it differs from the spec**

1. **The List's price rule.** For a home row: the row's own `price_per_unit`, else the catalog item's `price_hint`, else 0. A row's own 0 beats a hint. Priced means a price above 0; a row's figure is quantity × price.
   - The hook (useProvisions, mergedPrices) lays `price_hint` under `price_per_unit` by name, and App's `realPrice` falls back to 0.
   - `record_trip` uses the same rule, and a proof covers each branch: own price, hint, own 0 over a hint, pending, quantity 0, deleted.
   - **Differs from the spec (a):** there is no "household price". No such table or column exists; the only price columns are `list_items.price_per_unit`, `catalog_items.price_hint` and `category_avg_prices.avg_price`, and the List doesn't use the last one.
   - **Differs from the spec (b):** event rows shown on the host's list (All, or the event's pill) use `price_per_unit` only, with no hint fallback. An event opened as its own place uses the home rule.
   - On dev, no catalog item has a `price_hint` (0 of 38 seed items, 0 custom), so today the two rules agree there. I haven't read prod: its MCP won't connect.
   - **Dan's call:** keep one rule in `record_trip` (as written) and make the List's event-row path fall back to the hint too (one line), or leave the List as it is.
2. **"In the cart"** is the server row's `list_items.status = 'bought'` (with `deleted_at` null and a quantity above 0, as the List draws it), whoever checked it; `checked_by` says who.
   - An online Wrap up runs only when no check is queued; otherwise it queues itself behind the checks.
   - A check sent online but still unanswered at the tap isn't waited for. Today's `archive_trip_items` misses it the same way, so the record counts exactly what the archive takes next.
3. **The shopper's session** is made on the open place. From All or an event's pill that's the home; with an event opened as its own place it's the event. Spec rule 2 (this household, or the home that hosts this event) covers both.

**Also found**
- **An event's goal:** the spec says it is always null. But the List measures an event opened as its own place against the event's own `budget_goal`. Built as the spec says (null); flagging it for the savings design.
- **Store names on dev:** 0 of 3,118 sessions in the last 30 days have a `store_name_raw`, because the harness never names a store. The walks will name one.
- **The replay's session:** a queued Wrap up now keeps the session id at the tap (`makeQueuedWrap` / `readWrap`). A session that has expired by the time the phone reconnects is still named.
- **T6:** `record_trip` runs before `close_cycle`, so section 4's read must only show rows whose cycle has closed. Noted for section 4.

**Migration 102, as written (next free number; 101 is the last on both databases)**
- **`trip_records`:** the spec's columns.
  - `cycle_id` is unique.
  - Foreign keys: `household_id` and `cycle_id` cascade on delete; `session_id` and `wrapped_by` are set to null.
  - Checks: `cart_items` > 0, 0 ≤ `priced_items` ≤ `cart_items`, `cart_total` ≥ 0.
  - Index on `(household_id, wrapped_at desc)`.
- **RLS:** on, one SELECT policy `is_member_of(household_id)`.
- **Table grants:** revoked from public, anon and authenticated, then SELECT to authenticated only.
- **`record_trip(p_cycle_id, p_session_id, p_wrapped_at)` → uuid:** security definer, `search_path ''`, schema-qualified. EXECUTE goes to authenticated only (revoked from public, anon, authenticated and service_role first).
  - An unknown cycle and a non-member both get 42501.
  - A closed cycle returns its record's id or null, and writes nothing.
  - The session is kept only if it is the caller's own, live, and on this place or the event's host.
  - The tap is clamped to no later than now and no earlier than the session's (else the cycle's) start.
  - An empty cart returns null.
  - Otherwise it inserts, or updates on the same cycle.
- **Apply:** the CLI with LF line endings, a preflight on the database identity, then the read-back (grants, RLS, policy, function ACL, body md5) and the ledger row.
- **Proofs** (102_proofs.sql, 32 checks, one rolled-back transaction on its own FX102 home and event), covering the spec's database table:
  - 4 in the cart, 3 priced, a goal → 4 / 3 / 9.47 / 150;
  - called twice → one row, updated;
  - a future tap → now; a tap before the session → its start;
  - someone else's session, or one on another place → written, with session and store null;
  - an event → goal null, the host's session kept;
  - an empty cart → no row;
  - a closed cycle → no write, the existing id;
  - not a member / an unknown cycle → 42501;
  - direct insert, update, delete or truncate → refused;
  - a non-member reads 0 rows; anon can't read the table or run the function;
  - the grants checked exactly.
- **The run order after Dan's go:** parse check (`commit` → `rollback`), the proofs with the body spliced in, apply, read-back, the proofs again, the ledger row.
- **Rollback:** 102_rollback.sql drops the function and the table. Only the records are lost; a client then logs one console.warn per Wrap up and wraps up as today.

**The client (§3, written; it waits for the migration)**
- **New `lib/tripRecord.recordTrip`:** waits at most 3 s, never throws, at most one console.warn.
- **`wrapUpTrip`:** keeps the session id and the tap before clearing the session, then records just before `archive_trip_items`.
- **`replayQueuedWrap`:** records with the queued `tapAt` and the session at the tap, before the archive.
- **`closeEventList`:** reads each event's own cycle first and records it, with the host's session and tap, before its archive. Wrap up from All (`wrapUpEvents`) passes the trip.
- **No visible change.** walkmap maps tripRecord.js under "trips / Wrap up".
- **Jest:** tripRecord.test 14/14 (the three paths record before the archive, a failure or timeout never stops the Wrap up, an offline Wrap up sends the tap and its session). checkQueue unchanged and green. Full suite: 1967/1967 with Events, one add and Ask on, 1967/1967 with Ask only.
- **The push to dev will ask first:** the hook change is a write RPC in useProvisions (policy.incubateEscalate). Order: migration on dev, then this client, then the walks (online, offline then reconnect, from All with an event, expiry → no record), comparing each record with the List's figure just before.

**Waiting on Dan**
1. **Go for 102 on dev:** the proofs first, then the apply.
2. **The event-row price rule:** align the List's event rows with the hint fallback, or not.
