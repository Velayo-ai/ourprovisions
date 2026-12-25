#!/usr/bin/env bash
# THE NIGHTLY RUN (SPEC_parallel_testing, Nightly run; 2026-12-01) — interim until Phase 4 CI.
# Dan's Windows desktop ONLY, from Windows Task Scheduler at 2:30 am (register-task.ps1), no Claude session, in its OWN
# clone (setup-clone.sh: C:\Users\mr_dh\op-nightly), never a working copy anyone edits. Each night:
#   1. every exp/* branch's Vercel preview: the full one-add set, both views (tier.js --full --build one-add) — except
#      walkmap policy.fastDev.nightlySkipExp (exp/one-add, abandoned; exp/calm-home, shipped);
#   2. dev's code built locally four times, each served on localhost with its full set and Jest (its two modes): Events
#      (Ask + one add + Events), One add (Ask + one add on), flag-off (one add OFF, Ask on), and calm (Events + calm Home
#      on: prod's own flags since 2026-12-24; its set is phone view only).
#      (2026-12-11: Incubate mode leans on the nightly for dev's full set, which had run flag-off only.)
# A target whose head hasn't changed since its last GREEN nightly is skipped — but each runs at least weekly.
# GATE-ELIGIBLE (SPEC_fast_dev_push, 2026-12-21): when all four dev builds are green on one dev head (tonight, or skipped
# as green on that same head), the report's first lines carry "GATE-ELIGIBLE <full sha>" — the promotion prompt starts from
# it (tools/harness/PROMOTION_TEMPLATE.md). Otherwise the report names the latest gate-eligible head and why tonight's isn't.
# Quarantined walks (walkmap quarantine) still run, marked "(quarantined)", and count in no green; a walk tier.js
# quarantines tonight, or one with 3 clean nightlies in quarantine, is listed for Claude Code to commit.
# Dev DB only, never prod (the harness refuses anything else). Credentials: the clone's gitignored .env.test.local.
# A CHANGE TO THIS SCRIPT RUNS THE SAME NIGHT (2026-12-24): it runs from a copy made before the checkout, so on 12-24 the
# calm build pushed that day was skipped. After the checkout, if the file differs from the running copy, it starts again
# from the new one, once.
# Holds the house lock (runner "nightly") for the whole run, renewing its 90-min lease every 20 min while it runs (a night
# of all four dev sets runs past one lease); a crashed night still frees the houses within 90 min. Reports to relay/NIGHTLY.md (relay-put.sh): heads tested,
# the per-walk tables, SLOW notes, and a "Last run" line — a missing or stale "Last run" means the desktop was off.
#   bash tools/harness/nightly/nightly.sh            what the task runs
#   OP_NIGHTLY_FORCE=1 bash …/nightly.sh             ignore the skip rule (a manual proof run)
set -u
# NO cmd.exe, ANYWHERE in the run (2026-12-02: Norton's IDP.Generic "command line detection" blocked a cmd.exe four
# minutes into the first night — npm ci's install scripts, which npm runs as `cmd.exe /d /s /c …`). So: npm ci
# --ignore-scripts (the only install scripts are banners and telemetry notices), node + a package's own bin instead of
# npx, no `shell: true` in node, no PowerShell. If npm ever does run a script, it runs it in bash, not cmd.
export npm_config_script_shell="C:/Program Files/Git/bin/bash.exe"
CLONE="${OP_NIGHTLY_CLONE:-$(cd "$(dirname "$0")/../../.." && pwd)}"
# The checkout below can rewrite this very file while bash is still reading it: run from a copy.
if [ -z "${OP_NIGHTLY_COPY:-}" ]; then
  t="$(mktemp -t op-nightly.XXXXXX)"; cp "$0" "$t"
  OP_NIGHTLY_COPY=1 OP_NIGHTLY_CLONE="$CLONE" exec bash "$t" "$@"
fi
H="$CLONE/tools/harness"
OUT="$H/out/nightly"; mkdir -p "$OUT"
STATE="$OUT/state.json"; [ -f "$STATE" ] || echo '{}' > "$STATE"
# node on Windows can't open a /c/… path: give it the C:/… form (2026-12-02's first night: the skip state never loaded)
nw() { cygpath -m "$1" 2>/dev/null || echo "$1"; }   # any path handed to node
STATE_N="$(nw "$STATE")"
STAMP=$(date -u +%Y%m%d-%H%M)
LOG="$OUT/run-$STAMP.log"
exec 3>&1 4>&2   # the caller's own output, for the one restart below
exec > >(tee -a "$LOG") 2>&1
cd "$CLONE" || exit 1
say() { echo "[$(date -u +%H:%M:%S)Z] $*"; }
WEEK=$((7 * 24 * 3600)); NOW=$(date +%s)
ET=$(node -e "console.log(new Date().toLocaleString('sv-SE',{timeZone:'America/New_York',hour12:false}).slice(0,16))")
say "nightly in $CLONE on $(hostname) ($ET ET)"

# The clone must be the dedicated one: refuse a working copy (the guard file is written by setup-clone.sh).
[ -f "$CLONE/.op-nightly-clone" ] || { say "REFUSED: $CLONE is not the dedicated nightly clone (no .op-nightly-clone)"; exit 2; }
git fetch -q --prune origin || { say "git fetch failed"; exit 1; }
git checkout -q -f --detach origin/dev || exit 1
# This run is a copy of the script as it was BEFORE that checkout: when dev has a newer one, start again from it, once.
SELF="$CLONE/tools/harness/nightly/nightly.sh"
if [ -z "${OP_NIGHTLY_RESTARTED:-}" ] && ! cmp -s "$0" "$SELF"; then
  say "nightly.sh changed on dev: starting again from the new copy"
  t="$(mktemp -t op-nightly.XXXXXX)" && cp "$SELF" "$t" || { say "couldn't copy the new nightly.sh"; exit 1; }
  OP_NIGHTLY_RESTARTED=1 OP_NIGHTLY_COPY=1 OP_NIGHTLY_CLONE="$CLONE" exec bash "$t" "$@" >&3 2>&4
fi
DEV=$(git rev-parse origin/dev); MAIN=$(git rev-parse origin/main)
# dependencies follow the lockfiles
LOCKS=$(cat package-lock.json tools/harness/package-lock.json | git hash-object --stdin)
NOTRUN=""   # why tonight runs nothing (said in the report), or empty
if [ "$(node -e "console.log(require('$STATE_N').locks||'')")" != "$LOCKS" ]; then
  say "lockfiles changed: npm ci"
  if npm ci --ignore-scripts --no-audit --no-fund > "$OUT/$STAMP-npm.log" 2>&1 && (cd tools/harness && npm ci --ignore-scripts --no-audit --no-fund >> "$OUT/$STAMP-npm.log" 2>&1); then
    node -e "const f='$STATE_N',s=require(f);s.locks='$LOCKS';require('fs').writeFileSync(f,JSON.stringify(s,null,1))"
  else NOTRUN="npm ci failed — $(grep -m1 -i 'npm error' "$OUT/$STAMP-npm.log" | cut -c1-160) (log: $OUT/$STAMP-npm.log)"; say "$NOTRUN"; fi
fi
state_get() { node -e "const s=require('$STATE_N');const t=(s.targets||{})['$1']||{};console.log(t.$2==null?'':t.$2)"; }
state_set() { node -e "const f='$STATE_N',s=require(f);s.targets=s.targets||{};s.targets['$1']=Object.assign(s.targets['$1']||{},$2);require('fs').writeFileSync(f,JSON.stringify(s,null,1))"; }
due() {   # due <key> <head>: run unless this head was green and the last run is under a week old
  [ -n "${OP_NIGHTLY_FORCE:-}" ] && return 0
  local green last; green=$(state_get "$1" greenHead); last=$(state_get "$1" lastRun)
  [ "$green" != "$2" ] && return 0
  [ -z "$last" ] || [ $((NOW - last)) -ge $WEEK ] && return 0
  return 1
}

# THE HOUSE LOCK, for the whole night (tier.js inherits it through OP_HOUSE_LOCK)
cd "$H"
TOKEN=""
if [ -z "$NOTRUN" ]; then
  if ! TOKEN=$(node houselock.js acquire nightly 600 2> "$OUT/$STAMP-lock.err"); then
    TOKEN=""; NOTRUN="house lock: $(grep -v -i deprecat "$OUT/$STAMP-lock.err" | grep -v '^\s*$' | tail -1 | cut -c1-200)"; say "$NOTRUN — not running tonight"
  fi
fi
cd "$CLONE"
SECTIONS=()
if [ -n "$TOKEN" ]; then
  export OP_HOUSE_LOCK="$TOKEN"
  # keep the lease ours for the whole night: renew every 20 min (a 90-min lease); a failed renewal is said in the report
  RENEW_LOG="$OUT/$STAMP-renew.log"; : > "$RENEW_LOG"
  # (a 1-min tick that stops when the nightly does, so no 20-min sleep outlives the run and holds the task open)
  NIGHTLY_PID=$$
  ( n=0; while kill -0 "$NIGHTLY_PID" 2>/dev/null; do sleep 60; n=$((n + 1)); [ $((n % 20)) -eq 0 ] || continue
      (cd "$H" && node houselock.js renew "$TOKEN" >> "$RENEW_LOG" 2>&1) || echo "[$(date -u +%H:%M:%S)Z] renew FAILED" >> "$RENEW_LOG"; done ) & RENEWER=$!
  trap 'kill $RENEWER 2>/dev/null; cd "$H" && node houselock.js release "$TOKEN" >/dev/null 2>&1' EXIT

  # 1. exp/* previews
  SKIPEXP=$(node -e "console.log(((require('$(nw "$H")/walkmap.json').policy.fastDev||{}).nightlySkipExp||[]).join(' '))")
  for b in $(git for-each-ref --format='%(refname:strip=3)' 'refs/remotes/origin/exp/'); do
    case " $SKIPEXP " in *" $b "*) SECTIONS+=("## $b preview — not run: out of the nightly (walkmap policy.fastDev.nightlySkipExp; the branch is left alone)"); continue;; esac
    head=$(git rev-parse "origin/$b"); key="exp:$b"; slug=$(echo "$b" | tr '/' '-')
    url="https://ourprovisions-git-${slug}-dan-valeyos-projects.vercel.app/"
    if ! due "$key" "$head"; then SECTIONS+=("## $b preview — skipped: ${head:0:7} was green on $(state_get "$key" greenAt)"); continue; fi
    js=$(curl -s "$url" | grep -o 'static/js/main\.[a-z0-9]*\.js' | head -1)
    onhead="no"; [ -n "$js" ] && curl -s "$url$js" | grep -q "${head:0:7}" && onhead="yes"
    say "exp $b ${head:0:7} → $url ($js, on head: $onhead)"
    rep="$OUT/$STAMP-$slug.md"
    (cd "$H" && node tier.js --full --build one-add --base-url "$url" --runner nightly --no-jest --run --out "$(nw "$rep")" > "$OUT/$STAMP-$slug.log" 2>&1)
    pass=$(grep -c "| PASS |" "$rep" 2>/dev/null); fail=$(grep -c "| FAIL |" "$rep" 2>/dev/null); pass=${pass:-0}; fail=${fail:-0}
    note=""; [ "$onhead" = yes ] || note=" · **the preview is NOT on ${head:0:7}** (Vercel hasn't deployed it): tested what it serves ($js)"
    SECTIONS+=("## $b preview — ${head:0:7} · $pass PASS, $fail FAIL$note"$'\n\n'"$(cat "$rep" 2>/dev/null || echo "(no report — see $OUT/$STAMP-$slug.log)")")
    state_set "$key" "{lastRun:$NOW}"
    [ "$fail" = 0 ] && [ "$pass" -gt 0 ] && [ "$onhead" = yes ] && state_set "$key" "{greenHead:'$head',greenAt:'$ET'}"
  done

  # 2. dev, built locally, once per build: dev_build <build> <label> <flags (VAR=on …)>
  dev_build() {
    local b="$1" label="$2"; shift 2
    local key="dev:$b" dir="$OUT/build-$b" rep="$OUT/$STAMP-dev-$b.md"
    if ! due "$key" "$DEV"; then SECTIONS+=("## dev $b — skipped: ${DEV:0:7} was green on $(state_get "$key" greenAt)"); return; fi
    say "dev ${DEV:0:7}: building $b"
    rm -rf "$dir"
    if env CI=true "$@" REACT_APP_GIT_SHA="$DEV" REACT_APP_DEPLOY_ENV=harness-local REACT_APP_RUM_TOKEN=harness-local-not-a-token \
       BUILD_PATH="$(nw "$dir")" node node_modules/react-scripts/bin/react-scripts.js build > "$OUT/$STAMP-build-$b.log" 2>&1; then
      PORT=3000; curl -s -o /dev/null "http://localhost:$PORT/" && PORT=3005   # a local server already on 3000: use 3005
      # ONE SERVER PER BUILD (2026-12-12): the server writes its own pid (OP_SERVE_PIDFILE) and exits if the port is
      # taken; the build is walked only on a server this run started, and that exact pid is stopped after. Before, $! was
      # the subshell's, the kill left node serving, and the next build's walks ran on the previous build (12-12: one add
      # 20/42 on the Events server).
      local pidf="$OUT/$STAMP-serve-$b.pid"; rm -f "$pidf"
      (cd "$H" && OP_SERVE_PIDFILE="$(nw "$pidf")" node local/serve.js "$(nw "$dir")" "$PORT" > "$OUT/$STAMP-serve-$b.log" 2>&1) &
      for _ in 1 2 3 4 5 6 7 8 9 10; do [ -s "$pidf" ] && break; sleep 1; done
      if [ ! -s "$pidf" ]; then
        SECTIONS+=("## dev ${DEV:0:7}, $label — NOT WALKED: its server didn't start on :$PORT ($(tail -1 "$OUT/$STAMP-serve-$b.log" 2>/dev/null))")
        return
      fi
      local SRVPID; SRVPID=$(cat "$pidf")
      (cd "$H" && OP_LOCAL_PORT=$PORT node tier.js --full --build "$b" --target local --runner nightly --run --out "$(nw "$rep")" > "$OUT/$STAMP-dev-$b.log" 2>&1)
      node -e "try{process.kill($SRVPID)}catch(e){}"
      for _ in 1 2 3 4 5; do curl -s -o /dev/null "http://localhost:$PORT/" || break; sleep 1; done
      curl -s -o /dev/null "http://localhost:$PORT/" && SECTIONS+=("## Server for $b still answering on :$PORT after its stop (pid $SRVPID): the next build may refuse")
      local pass fail; pass=$(grep -c "| PASS |" "$rep" 2>/dev/null); fail=$(grep -c "| FAIL |" "$rep" 2>/dev/null); pass=${pass:-0}; fail=${fail:-0}
      SECTIONS+=("## dev ${DEV:0:7}, built locally, $label — $pass PASS, $fail FAIL"$'\n\n'"$(cat "$rep" 2>/dev/null || echo "(no report — see $OUT/$STAMP-dev-$b.log)")")
      state_set "$key" "{lastRun:$NOW}"
      [ "$fail" = 0 ] && [ "$pass" -gt 0 ] && grep -q "Jest on" "$rep" && ! grep -q "Jest on.*FAIL" "$rep" && state_set "$key" "{greenHead:'$DEV',greenAt:'$ET'}"
    else SECTIONS+=("## dev ${DEV:0:7}, $label — the build FAILED (see $OUT/$STAMP-build-$b.log)"); fi
  }
  # leftover build servers from earlier nights (before the one-server fix) would hold :3000 / :3005: stop them first
  SWEPT=$(cd "$H" && node local/serve-sweep.js 2>&1); say "$SWEPT"
  case "$SWEPT" in *"stopped 0 "*) ;; *) SECTIONS+=("## Before the builds — $SWEPT (from earlier nights)");; esac
  # Events first: it is the build Incubate mode tests per prompt, so it is the one a short night must not miss
  dev_build events "Events (Ask + one add + Events on), both views" REACT_APP_FEATURE_ASK=on REACT_APP_FEATURE_ONE_ADD=on REACT_APP_FEATURE_EVENTS=on
  dev_build one-add "One add (Ask + one add on), both views" REACT_APP_FEATURE_ASK=on REACT_APP_FEATURE_ONE_ADD=on
  dev_build flag-off "one add OFF" REACT_APP_FEATURE_ASK=on
  # calm Home: the events build with calm Home on — the flags dev's preview and prod both run (prod since 2026-12-24)
  dev_build calm "Calm Home (Events + calm Home on)" REACT_APP_FEATURE_ASK=on REACT_APP_FEATURE_ONE_ADD=on REACT_APP_FEATURE_EVENTS=on REACT_APP_FEATURE_CALM_HOME=on
  # GATE-ELIGIBLE: all four dev builds green on this dev head
  if [ "$(state_get dev:events greenHead)" = "$DEV" ] && [ "$(state_get dev:one-add greenHead)" = "$DEV" ] && [ "$(state_get dev:flag-off greenHead)" = "$DEV" ] && [ "$(state_get dev:calm greenHead)" = "$DEV" ]; then
    node -e "const f='$STATE_N',s=require(f);s.gateEligible={sha:'$DEV',at:'$ET'};require('fs').writeFileSync(f,JSON.stringify(s,null,1))"
  fi
  # what tier.js quarantined tonight, and release candidates (Claude Code commits walkmap.json)
  QL=$(cat "$OUT/$STAMP"-dev-*.log 2>/dev/null | grep -E '^(QUARANTINED|RELEASE CANDIDATE):' | sort -u)
  [ -n "$QL" ] && SECTIONS+=("## Quarantine changes tonight — commit them to walkmap.json on dev"$'\n\n'"$QL")
  grep -q FAILED "$RENEW_LOG" && SECTIONS+=("## House lock — a lease renewal FAILED tonight (see $RENEW_LOG): another runner may have taken the houses mid-run")
else
  SECTIONS+=("## Not run — $NOTRUN")
fi

# THE REPORT → relay/NIGHTLY.md
R="$OUT/NIGHTLY-$STAMP.md"
{
  echo "# Nightly harness run"
  echo
  echo "**Last run: $ET ET** · $(hostname) · dev ${DEV:0:7} · main ${MAIN:0:7} (main is never tested here: dev DB only)"
  echo
  GE=$(node -e "const g=(require('$STATE_N').gateEligible)||{};console.log((g.sha||'')+' '+(g.at||''))")
  GSHA=${GE%% *}; GAT=${GE#* }
  if [ -n "$GSHA" ] && [ "$GSHA" = "$DEV" ]; then
    echo "GATE-ELIGIBLE $DEV"
    echo
    echo "(all four builds — Events, One add and flag-off in both views, calm in phone view — and Jest, green on dev ${DEV:0:7}; first green $GAT ET)"
  else
    echo "Not gate-eligible: dev ${DEV:0:7} is not green on all four builds tonight. Latest gate-eligible: ${GSHA:-none yet}${GSHA:+ ($GAT ET)}."
  fi
  echo
  Q=$(node -e "console.log((require('$(nw "$H")/walkmap.json').quarantine||[]).map(q=>q.walk+' since '+q.since).join(', '))")
  echo "Quarantine: ${Q:-none}"
  echo
  for s in "${SECTIONS[@]}"; do printf "%s\n\n" "$s"; done
  echo "_Skip rule: a head green on its last nightly is skipped, but every target runs at least weekly. Logs: $OUT on $(hostname)._"
} > "$R"
bash "$H/relay-put.sh" "$R" NIGHTLY.md "relay: nightly $ET ET — dev ${DEV:0:7}" && say "reported to relay/NIGHTLY.md" || say "relay push FAILED (report at $R)"
