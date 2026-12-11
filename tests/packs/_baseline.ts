// Pack lab: "with every paid pack switched off, the base game plays exactly the same" (Doruk 2026-12-11, required).
// Free families on fixed seeds are played and the whole save of each is hashed. base-baseline.json holds the hashes.
// - base-equality.test.ts plays them with every paid pack registered (the app, staging and lab builds),
// - base-equality-nopaid.test.ts plays them with no paid pack at all (the public web build).
// Both must match the file. A PR that only touches pack content must leave it unchanged. An approved base change
// regenerates it (UPDATE_BASELINE=1 npx vitest run tests/packs/base-equality.test.ts) and lists the expected
// differences in the PR description.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { FREE, playFamily } from './_bot';

export const BASELINE_FILE = new URL('./base-baseline.json', import.meta.url);
export const SEEDS = Array.from({ length: 16 }, (_, i) => 1001 + i * 37);

export interface BaselineLife {
  seed: number;
  hash: string;
  generation: number;
  year: number;
  events: number;
}

export function playBaseline(): BaselineLife[] {
  return SEEDS.map((seed) => {
    const { s, events } = playFamily(FREE, seed, { heirYears: 30 });
    const hash = createHash('sha256').update(JSON.stringify(s)).update(events.join(',')).digest('hex').slice(0, 16);
    return { seed, hash, generation: s.dynasty.generation, year: s.year, events: events.length };
  });
}

export const readBaseline = (): BaselineLife[] => JSON.parse(readFileSync(BASELINE_FILE, 'utf8')).lives;
export const writeBaseline = (lives: BaselineLife[]) =>
  writeFileSync(BASELINE_FILE, JSON.stringify({ note: 'tests/packs/_baseline.ts: free families on fixed seeds, whole-save hashes', lives }, null, 1) + '\n');
