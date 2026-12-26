// The budget goal as it reads on screen (prompt c75e58a, Dan 2026-12-21): whole dollars when it is a whole dollar
// ($150), cents when it isn't ($0.86, $150.50). It used to be toFixed(0) everywhere, so a goal of $0.86 read "$1 GOAL"
// next to "$0.41 left" and the left figure looked wrong. No "$": callers write their own.
export function goalAmount(goal) {
  const n = Number(goal);
  if (!Number.isFinite(n)) return "";
  const cents = Math.round(n * 100);
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

// The place's goal as the server has it now: { ok, goal }. A read that fails says nothing.
export async function readGoal(db, householdId) {
  try {
    const { data, error } = await db.from("households").select("budget_goal").eq("id", householdId).maybeSingle();
    return error || !data ? { ok: false } : { ok: true, goal: data.budget_goal ?? null };
  } catch (e) { return { ok: false }; }
}
// The open place with the goal just read, or the same object when nothing changed (or another place is open by now).
export function withReadGoal(household, householdId, read) {
  if (!household || household.id !== householdId || !read?.ok) return household;
  const num = (g) => (g === null || g === undefined || g === "" ? null : Number(g));
  return num(household.budget_goal) === num(read.goal) ? household : { ...household, budget_goal: read.goal };
}
