# runwalk <label> <cmd...>: runs a walk, prints its FAIL lines and summary; no summary line → FAIL with the tail
# (a silent walk is a FAIL, never skipped or passed — Dan, 2026-11-29).
# Every walk starts from a clean reset (2026-11-29): OP_RESET=remote (the dev URL, or OP_BASE_URL) or OP_RESET=local
# (the local build at OP_LOCAL_PORT) runs local/reset-state.js first, on a freshly started harness Chrome; a reset
# that doesn't read back clean is the walk's FAIL and the walk doesn't run. OP_RESET unset: no reset (a one-off run).
label="$1"; shift
cd "$(dirname "$0")"
if [ -n "$OP_RESET" ]; then
  timeout 60 node chrome.js stop >/dev/null 2>&1; timeout 60 node chrome.js start >/dev/null 2>&1
  reset() { if [ "$OP_RESET" = local ]; then timeout 180 node -r ./local/use-local.js local/reset-state.js 2>&1; else timeout 180 node local/reset-state.js remote 2>&1; fi; }
  r=$(reset)
  # signed out (the harness's Clerk session ended): sign in once, say so, and reset again
  if echo "$r" | grep -q "SIGNED OUT"; then
    echo "  signed out — signing in again · $label"
    if [ "$OP_RESET" = local ]; then timeout 150 node -r ./local/use-local.js signin.js >/dev/null 2>&1; else timeout 150 node signin.js >/dev/null 2>&1; fi
    r=$(reset)
  fi
  rl=$(echo "$r" | grep "reset:" | tail -1)
  case "$rl" in
    *"reset: PASS"*) echo "  reset ✓ · $label";;
    *) echo "FAIL (reset) · $label — ${rl:-$(echo "$r" | tail -2 | tr '\n' ' ')}" | cut -c1-400; exit 1;;
  esac
fi
out=$("$@" 2>&1)
sum=$(echo "$out" | grep -E "ALL PASS|[0-9]+/[0-9]+ (PASS|FAIL|ALL PASS)|[0-9]+ FAILED|DONE [0-9]+/[0-9]+|^.{9}[0-9]+ FAIL$" | tail -1)
echo "$out" | grep -E "FAIL" | grep -v "ALL PASS" | cut -c1-240
if [ -z "$sum" ]; then echo "FAIL (no pass/fail line) · $label — tail:"; echo "$out" | tail -4 | cut -c1-240; else echo "$label → $sum"; fi
