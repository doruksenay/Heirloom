#!/usr/bin/env node
// Pack lab: `npm run check:pack <pack>` checks one paid pack the way a pack PR needs it, locally (never on Actions).
//   1. type check
//   2. the pack lab tests (tests/packs/): base equality, import boundary, manifest, save compatibility, all packs
//      together, and the single-pack test for this pack only
//   3. the pack's own test files (tests/<name>*.test.ts)
//   4. the lab build (vite build --mode lab) and its module graph check
// `npm run check` stays the gate for every PR; this is the extra round for pack work.
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const TESTS = {
  fame: ['fame'],
  boss: ['boss', 'fix-boss'],
  campus: ['campus'],
  lineage: ['lineage'],
  property: ['property'],
  care: ['care'],
  homestead: ['homestead'],
  abroad: ['abroad', 'fix-abroad'],
  eras: ['eras'],
  crime_world: ['crime', 'fix-crime'],
};
const id = process.argv[2];
if (!id || !TESTS[id]) {
  console.error(`usage: npm run check:pack <${Object.keys(TESTS).join('|')}>`);
  process.exit(1);
}
const own = readdirSync('tests').filter((f) => f.endsWith('.test.ts') && TESTS[id].some((p) => f.startsWith(`${p}.`) || f.startsWith(`${p}-`)));
const run = (cmd, env = {}) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } });
};
run('npx tsc --noEmit');
run('npx vitest run tests/packs', { PACK: id });
if (own.length) run(`npx vitest run ${own.map((f) => `tests/${f}`).join(' ')}`);
run('npx vite build --mode lab --outDir dist-lab');
run('npx vite-node scripts/pack-graph.ts lab --expect');
console.log(`\ncheck:pack ${id}: ok (${own.length} own test file(s): ${own.join(', ') || 'none'})`);
