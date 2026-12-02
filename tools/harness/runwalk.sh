# runwalk <label> <cmd...>: runs a walk, prints its FAIL lines and summary; no summary line → FAIL with the tail
# (a silent walk is a FAIL, never skipped or passed — Dan, 2026-11-29).
# Every walk starts from a clean reset (2026-11-29): OP_RESET=remote (the dev URL, or OP_BASE_URL) or OP_RESET=local
# (the local build at OP_LOCAL_PORT) runs local/reset-state.js first, on a freshly started harness Chrome; a reset
# that doesn't read back clean is the walk's FAIL and the walk doesn't run. OP_RESET unset: no reset (a one-off run).
#
# ONE INFRA RETRY (SPEC_parallel_testing Phase 1.4, 2026-11-30): an attempt that fails BEFORE the walk's first check
# (no "HH:MM:SS PASS|FAIL" line printed) with an infrastructure error — net::ERR_*, a navigation timeout, a browser /
# session disconnect, no Chrome on the port — runs once more from scratch (a fresh Chrome, the reset, the walk), and the
# result says so: "PASS on retry (infra: …)". A walk that printed any check is never retried; nor is a failed check.
# The walk sees OP_ATTEMPT=1|2. The last line is machine-readable for tier.js:
#   RESULT<TAB>label<TAB>PASS|FAIL<TAB>summary<TAB>retry note<TAB>seconds<TAB>SLOW notes
# Speed is apart from the result (2026-11-30): a wait gets 15 s to work (lib.FUNC_MS); a wait over 2x its baseline
# prints "SLOW …" (lib.js), carried into the summary and the RESULT line as a note — never a FAIL.
label="$1"; shift
cd "$(dirname "$0")"
INFRA_RE='net::ERR_[A-Z_]+|Navigation timeout of [0-9]+ ?ms exceeded|TimeoutError: Navigation|Target closed|Session closed|browser has disconnected|Connection closed|ECONNREFUSED|ECONNRESET|socket hang up|no Chrome on :[0-9]+|Protocol error \([A-Za-z.]+\): Target'
CHECK_RE='^[0-9]{2}:[0-9]{2}:[0-9]{2} +(PASS|FAIL)\b'
t0=$(date +%s)

# One attempt: a fresh Chrome + the reset (when OP_RESET is set) + the walk. Sets: status (PASS|FAIL), sum, out,
# shown (the lines to print), infra (the first infra error seen, if any), checked (1 when a check line was printed).
attempt() {
  status=FAIL; sum=""; out=""; shown=""; infra=""; checked=0; slow=""; timings=""
  local r="" rl=""
  if [ -n "$OP_RESET" ]; then
    timeout 60 node chrome.js stop >/dev/null 2>&1; timeout 60 node chrome.js start >/dev/null 2>&1
    reset() { if [ "$OP_RESET" = local ]; then timeout 180 node -r ./local/use-local.js local/reset-state.js 2>&1; else timeout 180 node local/reset-state.js remote 2>&1; fi; }
    r=$(reset)
    # signed out (the harness's Clerk session ended): sign in once, say so, and reset again
    if echo "$r" | grep -q "SIGNED OUT"; then
      shown+="  signed out — signing in again · $label"$'\n'
      if [ "$OP_RESET" = local ]; then timeout 150 node -r ./local/use-local.js signin.js >/dev/null 2>&1; else timeout 150 node signin.js >/dev/null 2>&1; fi
      r=$(reset)
    fi
    rl=$(echo "$r" | grep "reset:" | tail -1)
    case "$rl" in
      *"reset: PASS"*) shown+="  reset ✓ · $label"$'\n';;
      *) sum="FAIL (reset) — ${rl:-$(echo "$r" | tail -2 | tr '\n' ' ')}"
         infra=$(echo "$r" | grep -oE "$INFRA_RE" | head -1)
         shown+=$(echo "FAIL (reset) · $label — ${rl:-$(echo "$r" | tail -2 | tr '\n' ' ')}" | cut -c1-400)$'\n'
         return;;
    esac
  fi
  out=$(OP_ATTEMPT=${OP_ATTEMPT:-1} "$@" 2>&1)
  echo "$out" | grep -qE "$CHECK_RE" && checked=1
  # speed, apart from the checks (lib.js): SLOW notes and the TIMINGS line pass through; SLOW is never a FAIL
  slow=$(echo "$out" | grep -E "^SLOW " | sed -E 's/^SLOW [^ ]+ //' | paste -sd ';' - | sed 's/;/; /g')
  timings=$(echo "$out" | grep -E "^TIMINGS " | tail -1)
  infra=$(echo "$out" | grep -oE "$INFRA_RE" | head -1)
  sum=$(echo "$out" | grep -E "ALL PASS|[0-9]+/[0-9]+ (PASS|FAIL|ALL PASS)|[0-9]+ FAILED|DONE [0-9]+/[0-9]+|^.{9}[0-9]+ FAIL$|FAIL: [0-9]+ of [0-9]+$" | tail -1)
  shown+=$(echo "$out" | grep -E "FAIL" | grep -v "ALL PASS" | cut -c1-240)
  if [ -z "$sum" ]; then
    shown+=$'\n'"FAIL (no pass/fail line) · $label — tail:"$'\n'$(echo "$out" | tail -4 | cut -c1-240)
    return
  fi
  # PASS: a summary with no FAIL in it, and any "n/m" in it whole (n = m)
  local frac a b
  status=PASS
  echo "$sum" | grep -qE "FAIL" && status=FAIL
  frac=$(echo "$sum" | grep -oE "[0-9]+/[0-9]+" | tail -1)
  if [ -n "$frac" ]; then a=${frac%/*}; b=${frac#*/}; [ "$a" = "$b" ] || status=FAIL; fi
}

# THE HOUSE LOCK (2026-12-01): a walk run alone (OP_RESET set, no OP_HOUSE_LOCK from tier.js) claims the harness houses
# first, and frees them at the end; held by another runner → this walk is a FAIL (reset), naming the holder.
own_lock=""
if [ -n "$OP_RESET" ] && [ -z "$OP_HOUSE_LOCK" ]; then
  if own_lock=$(node houselock.js acquire "runwalk" "${OP_LOCK_WAIT:-60}" 2>/tmp/houselock.$$); then
    export OP_HOUSE_LOCK="$own_lock"; trap 'node houselock.js release "$own_lock" >/dev/null 2>&1' EXIT
  else
    held=$(grep -E "HELD|failed" /tmp/houselock.$$ | tail -1); rm -f /tmp/houselock.$$
    echo "FAIL (reset) · $label — house lock: ${held:-could not claim the houses}"
    printf 'RESULT\t%s\t%s\t%s\t%s\t%s\t%s\n' "$label" FAIL "FAIL (reset) — house lock: ${held:-could not claim}" "" "$(( $(date +%s) - t0 ))" ""
    exit 0
  fi
  rm -f /tmp/houselock.$$
fi

OP_ATTEMPT=1 attempt "$@"
retry=""
if [ "$status" = FAIL ] && [ "$checked" = 0 ] && [ -n "$infra" ]; then
  first_infra="$infra"
  echo "$shown" | sed '/^$/d'
  echo "  infra failure before the first check ($first_infra) — one retry, from a fresh Chrome and reset · $label"
  OP_ATTEMPT=2 attempt "$@"
  if [ "$status" = PASS ]; then retry="PASS on retry (infra: $first_infra)"; else retry="FAIL on retry too (infra first: $first_infra)"; fi
fi
echo "$shown" | sed '/^$/d'
note=${retry:+ · $retry}
if [ -n "$sum" ] && [[ "$sum" != FAIL\ \(reset\)* ]]; then echo "$label → $sum$note${slow:+ · SLOW: $slow}"; fi
[ -n "$timings" ] && echo "$timings"
printf 'RESULT\t%s\t%s\t%s\t%s\t%s\t%s\n' "$label" "$status" "$(echo "$sum" | sed -E 's/^[0-9:]+ //' | cut -c1-160)" "$retry" "$(( $(date +%s) - t0 ))" "$slow"
