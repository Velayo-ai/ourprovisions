#!/usr/bin/env bash
# relay-put.sh <local file> <name in relay/> "<subject>" — one ordinary commit on origin/relay that replaces relay/<name>
# and KEEPS every other file there (REPORT.md from Claude Code, NIGHTLY.md from the nightly run). Built with git plumbing:
# never checks the branch out, never merges it. Retries once on a moved branch. (2026-12-01: the old recipe built a tree
# with only REPORT.md, which would have dropped NIGHTLY.md on every report.)
set -euo pipefail
file="$1"; name="$2"; subject="$3"
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
for attempt in 1 2 3; do
  git fetch -q origin relay
  blob=$(git hash-object -w "$file")
  # the relay/ subtree as it is, with <name> replaced (or added)
  entries=$( (git ls-tree origin/relay:relay 2>/dev/null || true) | awk -F'\t' -v n="$name" '$2 != n')
  sub=$( { [ -n "$entries" ] && printf "%s\n" "$entries"; printf "100644 blob %s\t%s\n" "$blob" "$name"; } | git mktree)
  root=$(printf "040000 tree %s\trelay\n" "$sub" | git mktree)
  c=$(git commit-tree "$root" -p origin/relay -m "$subject")
  if git push -q origin "$c:refs/heads/relay" 2>/dev/null; then echo "relay $(git rev-parse --short "$c")"; exit 0; fi
  echo "relay moved; retrying ($attempt)" >&2
done
echo "relay push failed" >&2; exit 1
