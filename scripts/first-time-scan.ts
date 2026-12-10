/**
 * "First time" scan (Doruk, 2026-12-10): plays whole families with every pack on, in English and Turkish, and lists
 * each "first / ilk" claim that one life was shown more than once (FAMILY: a "first in the family" claim that a
 * later generation was shown again). The fast version of this runs in tests/first-time.test.ts.
 *
 * Run: npx vite-node scripts/first-time-scan.ts [dynasties=150] [generations=4]
 */
import { scanFirsts } from '../tests/_first-claims';

const N = Number(process.argv[2] ?? 150);
const GENS = Number(process.argv[3] ?? 4);
const hits = scanFirsts(N, GENS);
console.log(`${N} families × ${GENS} generations per language; "first" claims shown twice in one life: ${hits.length}`);
for (const h of hits) console.log(`${h.lives}\t${h.lang}\t${h.key}\t${h.sources.join(',')}\t${h.sample}`);
