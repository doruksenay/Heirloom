#!/usr/bin/env bash
# Economy V2.1 (Doruk §10): one tree's full measurement for the A/B/C comparison.
#
#   scripts/econ-v2/run-abc.sh <tree> <outDir>
#
# Copies the harness (this folder) onto <tree> (a git worktree of the version to measure; older trees too), then runs,
# each stage resumable (a stopped run continues where it stopped with the same command):
#   check     same-seed determinism and the cash-ledger reconciliation (must print "determinism OK", mismatches 0)
#   matrix    TR full: 17 routes x 3 styles x 3 classes x SEEDS(20) seeds x 2 modes x GENS(10) generations, policy random
#   val       US + DE validation: 17 routes x normal x middle x SEEDS x 2 modes
#   policy    the 7 other bot policies (cautious, balanced, risky, financing, waiter, career, manager) on
#             POLICY_ROUTES x 3 styles x middle x POLICY_SEEDS(10) x 2 modes (random comes from the matrix, same seeds)
#   scen      scenarios.ts: capacity, famloans, unemp, bankrupt, handover; saves (make here; load SAVES_FROM if given);
#             shop2-paired.ts (bakery / mechanic / practice / partnership paired test); memory-freq.ts (family memory)
#   extra     EXTRA scripts (other agents' scenario scripts, e.g. the 22-job buy-vs-rent test), see below
#   report    report.ts tables + charts into <outDir>/rapor
#
# Env: STAGES (default "check matrix val policy scen extra report"), SHARDS (parallel processes per stage, default 3),
#      SEEDS (20), GENS (10), POLICY_SEEDS (10), POLICY_ROUTES (doctor,teacher,barista,mechanic,smallbiz,jobbiz,unemployed),
#      POLICY_LIST (cautious,balanced,risky,financing,waiter,career,manager), SCEN_N (20), SHOP_N (20), MEM_N (100),
#      FORCE_SCRIPTS (scenario scripts always copied from HARNESS_SRC so every tree runs the same version; default
#      "shop2-paired.ts memory-freq.ts"; run all three trees with the same HARNESS_SRC), SAVES_FROM (a saves dir written by this script on an older tree: loaded here), HARNESS_SRC (harness to copy;
#      default: the tree this script lives in), NICE (10). ROUTES / STYLES / CLASSES / MODES in the caller env pass
#      through to the matrix stage (small smoke runs); leave them unset for the full run.
#      EXTRA: ';'-separated list of "<script path>|<args>"; the script is copied into <tree>/scripts/econ-v2/ and run as
#      `npx vite-node scripts/econ-v2/<name> <args>`; in <args>, {out} = <outDir>/extra/<name without .ts>. A script that
#      fails on a tree (feature missing) is logged, the run goes on.
#      e.g. EXTRA="/home/claude/wt/v21-house/scripts/econ-v2/house-buyrent.ts|50 {out}"
#
# Then the three-way report (after all three trees ran):
#   npx vite-node scripts/econ-v2/report.ts abc ABC.md A/tr,A/val,A/pol B/tr,B/val,B/pol C/tr,C/val,C/pol A,B,C
#   npx vite-node scripts/econ-v2/report.ts compare AB.md A/tr B/tr A B          (paired before/after, two versions)
#
# Expected runtime on the shared 4-core box with SHARDS=3, nice 10, other agents running (matrix and val: the V2 full
# runs; policy: scaled from them; scen: scaled from the 2026-12-17 smoke runs at load ~24):
#   matrix (6,120 dynasties) ~1 h 40 min, val (2,040) ~17 min, policy (2,940) ~50 min, scen ~30 min (shop2-paired
#   SHOP_N=20 and memory-freq MEM_N=100 are the long ones, side by side), report ~3 min: about 3 h 20 min per tree.
#   The three trees one after another: ~10 h (overnight); side by side with SHARDS=1 each: about the same wall time.
set -euo pipefail

if [[ $# -lt 2 ]]; then
  sed -n '2,40p' "$0"
  exit 2
fi
TREE=$(cd "$1" && pwd)
OUT=$(mkdir -p "$2" && cd "$2" && pwd)
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SRC=${HARNESS_SRC:-$(cd "$HERE/../.." && pwd)}
STAGES=${STAGES:-"check matrix val policy scen extra report"}
SHARDS=${SHARDS:-3}
SEEDS=${SEEDS:-20}
GENS=${GENS:-10}
POLICY_SEEDS=${POLICY_SEEDS:-10}
POLICY_ROUTES=${POLICY_ROUTES:-doctor,teacher,barista,mechanic,smallbiz,jobbiz,unemployed}
POLICY_LIST=${POLICY_LIST:-cautious,balanced,risky,financing,waiter,career,manager}
SCEN_N=${SCEN_N:-20}
SHOP_N=${SHOP_N:-20}
MEM_N=${MEM_N:-100}
NICE=${NICE:-10}
VN="nice -n $NICE npx vite-node"
has() { [[ " $STAGES " == *" $1 "* ]]; }
log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$OUT/run.log"; }

# ---- copy the harness (always overwrite the harness files; other econ-v2 scripts only when missing)
HARNESS_FILES="bot.ts sim.ts report.ts policy.ts scenarios.ts charts.py run-abc.sh README.md"
if [[ "$SRC" != "$TREE" ]]; then
  mkdir -p "$TREE/scripts/econ-v2"
  for f in $HARNESS_FILES ${FORCE_SCRIPTS-shop2-paired.ts memory-freq.ts}; do [[ -e "$SRC/scripts/econ-v2/$f" ]] && cp -f "$SRC/scripts/econ-v2/$f" "$TREE/scripts/econ-v2/$f"; done
  for f in "$SRC"/scripts/econ-v2/*; do [[ -e "$TREE/scripts/econ-v2/$(basename "$f")" ]] || cp -r "$f" "$TREE/scripts/econ-v2/"; done
fi
cd "$TREE"
[[ -e node_modules ]] || { echo "no node_modules in $TREE (symlink one)"; exit 1; }
{
  echo "tree: $TREE"
  echo "commit: $(git rev-parse HEAD 2>/dev/null || echo '?')"
  echo "harness: $SRC @ $(git -C "$SRC" rev-parse HEAD 2>/dev/null || echo '?') (uncommitted harness files: $(git -C "$SRC" status --porcelain scripts/econ-v2 2>/dev/null | wc -l)) ($(grep -o "HARNESS = '[^']*'" scripts/econ-v2/bot.ts))"
  echo "started: $(date -u +%FT%TZ)"
  echo "env: SEEDS=$SEEDS GENS=$GENS SHARDS=$SHARDS POLICY_SEEDS=$POLICY_SEEDS POLICY_ROUTES=$POLICY_ROUTES POLICY_LIST=$POLICY_LIST SCEN_N=$SCEN_N POOR=${POOR:-money}"
} >> "$OUT/meta.txt"

shards() { # <label> <env...> -- <outdir>
  local label=$1; shift
  local envs=()
  while [[ $1 != -- ]]; do envs+=("$1"); shift; done
  shift
  local dir=$1
  log "$label: $SHARDS shards -> $dir"
  local pids=()
  for ((i = 0; i < SHARDS; i++)); do
    env "${envs[@]}" SHARD=$i/$SHARDS $VN scripts/econ-v2/sim.ts run "$dir" >> "$OUT/$label.log" 2>&1 &
    pids+=($!)
  done
  local fail=0
  for p in "${pids[@]}"; do wait "$p" || fail=1; done
  log "$label: done (fail=$fail)"
}

if has check; then
  log "check"
  $VN scripts/econ-v2/sim.ts check 2>&1 | tee -a "$OUT/run.log"
fi
if has matrix; then shards matrix SEEDS=$SEEDS GENS=$GENS COUNTRIES=tr POLICIES=random -- "$OUT/tr"; fi
if has val; then shards val SEEDS=$SEEDS GENS=$GENS COUNTRIES=us,de STYLES=normal CLASSES=middle POLICIES=random -- "$OUT/val"; fi
if has policy; then shards policy SEEDS=$POLICY_SEEDS GENS=$GENS COUNTRIES=tr ROUTES=$POLICY_ROUTES CLASSES=middle POLICIES=$POLICY_LIST -- "$OUT/pol"; fi

if has scen; then
  S="$OUT/scen"
  mkdir -p "$S"
  log "scen: scenarios, shop paired, family memory, saves"
  ( $VN scripts/econ-v2/scenarios.ts capacity "$S" && $VN scripts/econ-v2/scenarios.ts famloans "$S" && $VN scripts/econ-v2/scenarios.ts handover "$S" $((SCEN_N / 2)) ) >> "$OUT/scen.log" 2>&1 &
  a=$!
  $VN scripts/econ-v2/scenarios.ts unemp "$S" "$SCEN_N" >> "$OUT/scen.log" 2>&1 &
  b=$!
  $VN scripts/econ-v2/scenarios.ts bankrupt "$S" "$SCEN_N" >> "$OUT/scen.log" 2>&1 &
  c=$!
  wait $a || log "scen: capacity/famloans/handover failed (see scen.log)"
  wait $b || log "scen: unemp failed"
  wait $c || log "scen: bankrupt failed"
  ( $VN scripts/econ-v2/scenarios.ts saves make "$OUT/saves" 6 && if [[ -n "${SAVES_FROM:-}" ]]; then $VN scripts/econ-v2/scenarios.ts saves load "$SAVES_FROM" "$S"; fi ) >> "$OUT/scen.log" 2>&1 || log "scen: saves failed"
  # shop paired test and family memory side by side (the two longest scenario scripts)
  if [[ -f scripts/econ-v2/shop2-paired.ts ]]; then
    ( $VN scripts/econ-v2/shop2-paired.ts "$SHOP_N" "$S/shop" "$(git rev-parse --short HEAD)" >> "$OUT/scen.log" 2>&1 || log "scen: shop2-paired failed on this tree" ) &
  fi
  if [[ -f scripts/econ-v2/memory-freq.ts ]]; then
    ( N=$MEM_N GENS=$GENS POLICY=generous,random,cautious OUT="$S/memory-freq.json" $VN scripts/econ-v2/memory-freq.ts > "$S/memory-freq.txt" 2>> "$OUT/scen.log" || log "scen: memory-freq failed on this tree" ) &
  fi
  wait
  log "scen: done"
fi

if has extra && [[ -n "${EXTRA:-}" ]]; then
  IFS=';' read -ra items <<< "$EXTRA"
  for it in "${items[@]}"; do
    path=${it%%|*}
    args=""
    [[ "$it" == *"|"* ]] && args=${it#*|}
    name=$(basename "$path")
    stem=${name%.ts}
    mkdir -p "$OUT/extra/$stem"
    [[ "$(cd "$(dirname "$path")" && pwd)/$name" == "$TREE/scripts/econ-v2/$name" ]] || cp -f "$path" "$TREE/scripts/econ-v2/$name"
    args=${args//\{out\}/$OUT/extra/$stem}
    log "extra: $name $args"
    # shellcheck disable=SC2086
    $VN "scripts/econ-v2/$name" $args > "$OUT/extra/$stem/stdout.txt" 2>> "$OUT/extra.log" || log "extra: $name failed on this tree (see extra.log)"
  done
fi

if has report; then
  log "report"
  dirs=()
  for d in tr val pol; do [[ -d "$OUT/$d" ]] && dirs+=("$OUT/$d"); done
  $VN scripts/econ-v2/report.ts "$OUT/rapor" "${dirs[@]}" >> "$OUT/run.log" 2>&1
  python3 -I scripts/econ-v2/charts.py "$OUT/rapor/series.json" "$OUT/rapor/grafikler" tr >> "$OUT/run.log" 2>&1 || log "charts failed (matplotlib?)"
  for f in "$OUT"/rapor/series-*.json; do
    [[ -e "$f" ]] || continue
    p=$(basename "$f" .json); p=${p#series-}
    python3 -I scripts/econ-v2/charts.py "$f" "$OUT/rapor/grafikler-$p" tr >> "$OUT/run.log" 2>&1 || true
  done
  log "report: $OUT/rapor/tables.md"
fi
echo "finished: $(date -u +%FT%TZ)" >> "$OUT/meta.txt"
