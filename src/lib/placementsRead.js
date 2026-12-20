// THE OPEN READ: This Week's placements (prompt ff32fda, 2026-12-20).
//
// The board used to read every placement the household ever had (open, cooked, skipped, on deleted meals), and a
// placement is never removed: a cook or skip closes the row and it stays. PostgREST cuts a reply at 1000 rows
// (lib/readCap), so on dev's Harness A (1127 rows, all closed) a new meal's card went missing about one time in nine.
//
// Now the server returns only what the board draws:
//   - OPEN placements (cooked_at and skipped_at both null), on a LIVE meal (meals!inner, deleted_at null);
//   - plus the last day's COOKED ones (cooked_at >= now − RECENT_COOK_MS, never skipped). They keep the ✓ Cooked
//     afterglow (App's afterglowIds reads placements[id].cookedAt) and are how the poll sees a partner's cook
//     (loadPlacements' cookChanged), as the closed rows did before.
// Skipped rows and older cooks never leave the server. The bound is the board itself plus a day's cooks, so the
// read cannot reach the cap by design; it is still paged in meal_id order (lib/readCap.readAllPages) so a reply of
// exactly 1000 rows is never taken as complete. The filters sit on meal_placements_pkey (household_id, meal_id) and
// read the household's rows through it; a partial index for the open rows is a proposal (report, 2026-12-20), not
// part of this read.
//
// A screen that needs a CLOSED placement older than a day reads its own row (the recipe view's planned_at anchor,
// App.js — one row by key).
import { readAllPages } from "./readCap";

export const PLACEMENT_COLUMNS = "meal_id, sort_order, ready_at, cooked_at, skipped_at, planned_at, meals!inner()";
export const RECENT_COOK_MS = 24 * 60 * 60 * 1000;

export function placementsQuery(db, householdId, nowMs = Date.now()) {
  const since = new Date(nowMs - RECENT_COOK_MS).toISOString();
  return db
    .from("meal_placements")
    .select(PLACEMENT_COLUMNS)
    .eq("household_id", householdId)
    .is("skipped_at", null)
    .or(`cooked_at.is.null,cooked_at.gte.${since}`)
    .is("meals.deleted_at", null)
    .order("meal_id", { ascending: true });
}

// → { data, error, status, truncated } (lib/readCap.readAllPages).
export function readPlacements(db, householdId, nowMs = Date.now()) {
  return readAllPages(() => placementsQuery(db, householdId, nowMs), { read: "meal_placements" });
}
