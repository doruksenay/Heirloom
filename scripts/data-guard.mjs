#!/usr/bin/env node
// Play data guard: only the friends' test build (vite build --mode staging) may collect anonymous play data without
// asking first (src/platform/playtest-data.ts). Store builds and the public web alpha must keep the opt-in question.
// Usage: node scripts/data-guard.mjs [distDir]            fails if the always-collect notice is in the build
//        node scripts/data-guard.mjs [distDir] --expect   fails if it is NOT there (checks a staging build)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist';
const expect = process.argv.includes('--expect');
const MARK = 'heirloom-playtest-always-collects';
const hits = [];
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|mjs|html)$/.test(name) && readFileSync(p, 'utf8').includes(MARK)) hits.push(p);
  }
};
walk(dir);
if (expect && !hits.some((p) => p.endsWith('.js'))) {
  console.error(`data-guard: ${dir} should be the friends' test build, but it has no always-collect notice.`);
  process.exit(1);
}
// the friends' build must also say so on its privacy page (vite.config.ts stagingPrivacyNote)
if (expect && !hits.some((p) => p.endsWith('privacy.html'))) {
  console.error(`data-guard: ${dir}/privacy.html still reads as opt-in only; the friends' test note is missing.`);
  process.exit(1);
}
if (!expect && hits.length) {
  console.error(`data-guard: ${dir} collects play data without asking (${hits.join(', ')}). Only --mode staging may.`);
  process.exit(1);
}
console.log(expect ? `data-guard: ${dir} is the friends' test build (always collects, with a notice in the game and on the privacy page).` : `data-guard: ${dir} keeps the opt-in question.`);
