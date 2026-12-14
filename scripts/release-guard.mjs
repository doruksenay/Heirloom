#!/usr/bin/env node
// Launch P0: a production build must never ship the free test store (src/platform/purchases.ts).
// Usage: node scripts/release-guard.mjs [distDir]   (CI runs it after `vite build`)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist';
const MARK = 'heirloom-test-store-unlocks-everything';
const hits = [];
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|mjs|html)$/.test(name) && readFileSync(p, 'utf8').includes(MARK)) hits.push(p);
  }
};
walk(dir);
if (hits.length) {
  console.error(`release-guard: the free test store is in this build (${hits.join(', ')}).`);
  console.error('Build with `vite build` (mode production) for a release; dev and preview modes keep the test store on purpose.');
  process.exit(1);
}
console.log(`release-guard: ${dir} has no test store.`);
