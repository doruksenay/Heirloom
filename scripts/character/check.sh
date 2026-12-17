#!/usr/bin/env bash
# Character System V2: every character check in one place (no npm script needed). Run from the repo root:
#   bash scripts/character/check.sh                 # type check + all character suites
#   bash scripts/character/check.sh parts <manifest.json> [validate-parts options]   # validate GPT's part files
#
# What runs, and the same commands by hand:
#   npx tsc --noEmit
#   npx vitest run tests/character-v1-guard.test.ts        # V1 pool, old saves, face shown never changes, RNG guard
#   npx vitest run tests/character-v2-regression.test.ts   # asset addition stability, old save -> derived V2, lineage
#   npx vitest run tests/character-asset-validate.test.ts  # the part validator on good and bad fixtures
#   npx vitest run tests/character-*.test.ts               # all of the above plus dna / parts / godot suites
#   npx vitest run tests/portrait-first-year.test.ts tests/portrait-pool-growth.test.ts tests/portraits.test.ts
#   npx vite-node scripts/character/validate-parts.ts <manifest.json> [--lock] [--strict]   # exit 1 on failure
# Fixtures (written once, committed; re-run only to add one):
#   npx vite-node scripts/character/make-fixtures.ts       # old saves without `character` (tests/fixtures/character)
#   python3 -I scripts/character/make-part-fixtures.py     # tiny part manifests (tests/fixtures/character/parts-*)
set -euo pipefail
cd "$(dirname "$0")/../.."

if [[ "${1:-}" == "parts" ]]; then
  shift
  exec npx vite-node scripts/character/validate-parts.ts "$@"
fi

echo "== tsc"
npx tsc --noEmit
echo "== character suites"
# every tests/character-*.test.ts (the other workstreams' dna, parts and godot suites too) plus the V1 portrait suites
npx vitest run \
  tests/character-*.test.ts \
  tests/portrait-first-year.test.ts \
  tests/portrait-pool-growth.test.ts \
  tests/portraits.test.ts
