// The budget goal as it reads on screen (prompt c75e58a, Dan 2026-12-21): whole dollars when it is a whole dollar
// ($150), cents when it isn't ($0.86, $150.50). It used to be toFixed(0) everywhere, so a goal of $0.86 read "$1 GOAL"
// next to "$0.41 left" and the left figure looked wrong. No "$": callers write their own.
export function goalAmount(goal) {
  const n = Number(goal);
  if (!Number.isFinite(n)) return "";
  const cents = Math.round(n * 100);
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
