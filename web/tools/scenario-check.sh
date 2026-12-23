#!/usr/bin/env bash
# scenario-check.sh - Runs every scenario that has an expect: line (or only the named ones) and prints one ok/FAIL line each; exit 1 if any failed.
# Usage (from web/): [SC_JOBS=N] tools/scenario-check.sh [NAME...]     (N scenarios at once, default 5, ~1.8 GB each; needs `npx tsc -p .` after editing src/; game/ edits need `node tools/translate-tg.mjs` first)
cd "$(dirname "$0")/.."
if [ $# -gt 0 ]; then names=("$@"); else names=($(grep -lE '^expect(-not)?:' scenarios/*.txt | xargs -n1 basename | sed 's/\.txt$//')); fi
# the saved station of each map these scenarios use, made once here when it is out of date (else every scenario starts the station itself, ~35 s each)
maps=($(for n in "${names[@]}"; do sed -n 's/^map:[[:space:]]*//p' "scenarios/$n.txt" | head -1; done | sort -u))
node tools/snapshot-cache.mjs "${maps[@]}" || echo "(no saved station: the scenarios start the station themselves)"
# each scenario is ~5 s of loading and ~1.5 s of play, so several run side by side; 10 min (a hung one) is the cut-off
run() {
  local n="$1"
  timeout 600 node build/dist/src/tools/boot.js --scenario "$n" --log "build/sc-$n.log" --data-out "build/sc-$n-data" \
    --client-out "build/sc-$n-data/client.json" > "build/sc-$n.out" 2>&1
  echo $? > "build/sc-$n.code"
}
jobs_max=${SC_JOBS:-5}
for n in "${names[@]}"; do
  rm -f "build/sc-$n.code"
  while [ "$(jobs -rp | wc -l)" -ge "$jobs_max" ]; do wait -n; done
  run "$n" &
done
wait
bad=0
for n in "${names[@]}"; do
  code=$(cat "build/sc-$n.code" 2>/dev/null || echo 99)
  fails=$(grep -c 'expect.* FAIL' "build/sc-$n.log" 2>/dev/null)
  if [ $code -eq 0 ] && [ "${fails:-0}" -eq 0 ] && grep -q 'expect.* ok' "build/sc-$n.log"; then echo "ok   $n"
  else echo "FAIL $n (exit $code; build/sc-$n.log)"; grep 'expect.* FAIL' "build/sc-$n.log" | head -5; bad=1; fi
done
exit $bad
