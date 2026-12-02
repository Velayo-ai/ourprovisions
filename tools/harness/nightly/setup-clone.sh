#!/usr/bin/env bash
# One-time: the nightly run's OWN clone (never a working copy anyone edits), on Dan's desktop only.
#   bash tools/harness/nightly/setup-clone.sh [clone dir]     (default C:\Users\mr_dh\op-nightly)
# Clones origin, marks it (.op-nightly-clone — nightly.sh refuses any other tree), copies the gitignored files the harness
# needs from THIS working copy (they stay on this machine: .env.local, .env.test.local, the Supabase CLI link to dev for the
# house lock), installs dependencies, and signs the four harness houses' Chromes in (the profiles live in the clone).
set -euo pipefail
SRC="$(cd "$(dirname "$0")/../../.." && pwd)"
DST="${1:-/c/Users/mr_dh/op-nightly}"
[ -e "$DST" ] && { echo "$DST exists — remove it first, or pass another dir"; exit 2; }
git clone -q "$(git -C "$SRC" remote get-url origin)" "$DST"
cd "$DST"
git checkout -q --detach origin/dev
echo "the dedicated nightly clone (tools/harness/nightly). Never edit here." > .op-nightly-clone
cp "$SRC/.env.local" "$SRC/.env.test.local" .
mkdir -p supabase/.temp && cp -r "$SRC/supabase/.temp/." supabase/.temp/
# --ignore-scripts: npm runs install scripts through cmd.exe, which Norton blocks (see nightly.sh); none is needed
npm ci --ignore-scripts --no-audit --no-fund >/dev/null
cp "$SRC/tools/harness/package-lock.json" tools/harness/   # the harness's lockfile is gitignored: this machine's
(cd tools/harness && npm ci --ignore-scripts --no-audit --no-fund >/dev/null)
echo "clone ready at $DST (dev $(git rev-parse --short HEAD)); the first run signs each house in (runwalk.sh does it on SIGNED OUT)"
