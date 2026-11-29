# runwalk <label> <cmd...>: runs a walk, prints its FAIL lines and summary; no summary line → FAIL with the tail
label="$1"; shift
out=$("$@" 2>&1)
sum=$(echo "$out" | grep -E "ALL PASS|[0-9]+/[0-9]+ (PASS|FAIL|ALL PASS)|[0-9]+ FAILED|DONE [0-9]+/[0-9]+|^.{9}[0-9]+ FAIL$" | tail -1)
echo "$out" | grep -E "FAIL" | grep -v "ALL PASS" | cut -c1-240
if [ -z "$sum" ]; then echo "FAIL (no pass/fail line) · $label — tail:"; echo "$out" | tail -4 | cut -c1-240; else echo "$label → $sum"; fi
