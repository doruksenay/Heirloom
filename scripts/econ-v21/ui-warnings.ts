/**
 * Economy V2.1 · interface (P2): how often the same economic warning repeats in one life. Engine simulation through the
 * matrix bot (scripts/econ-v2/bot.ts); counts the log lines of each warning per life and the lives where it came 2+ times.
 *
 * usage: npx vite-node scripts/econ-v21/ui-warnings.ts [n per cell=6] [gens=2] [out.json]
 */
import { writeFileSync } from 'node:fs';
import { playDynasty, type Route } from '../econ-v2/bot';
import type { Lifestyle } from '../../src/engine/economy';

const n = Number(process.argv[2] ?? 6);
const gens = Number(process.argv[3] ?? 2);
const out = process.argv[4];
const KINDS: [string, RegExp][] = [
  ['hardship', /household (cuts back|lives on the bare minimum)|bare minimum/],
  ['savingsShrink', /Your savings shrink by about/],
  ['firstDebt', /Your account is in the red for the first time/],
  ['bizCard', /: sales .*costs .*(result|profit|loss)/],
];
const routes: Route[] = ['smallbiz', 'jobbiz', 'unemployed', 'barista', 'jobhopper'];
const styles: Lifestyle[] = ['normal', 'lavish'];
const lives: { route: string; style: string; idx: number; gen: number; counts: Record<string, number>; years: Record<string, number[]> }[] = [];
for (const route of routes)
  for (const style of styles)
    for (let idx = 0; idx < n; idx++) {
      playDynasty({
        mode: 'real', route, style, klass: 'middle', country: 'tr', idx, gens,
        onLifeEnd: (s, row) => {
          const counts: Record<string, number> = {};
          const years: Record<string, number[]> = {};
          for (const e of s.player.log)
            for (const [k, re] of KINDS)
              if (re.test(e.text)) {
                counts[k] = (counts[k] ?? 0) + 1;
                (years[k] ??= []).push(e.age);
              }
          lives.push({ route, style, idx, gen: row.gen, counts, years });
        },
      });
    }
const sum: Record<string, { lives: number; withAny: number; repeated: number; total: number; max: number; medianWhenAny: number }> = {};
for (const [k] of KINDS) {
  const xs = lives.map((l) => l.counts[k] ?? 0);
  const any = xs.filter((x) => x > 0).sort((a, b) => a - b);
  sum[k] = { lives: lives.length, withAny: any.length, repeated: xs.filter((x) => x >= 2).length, total: xs.reduce((a, b) => a + b, 0), max: Math.max(0, ...xs), medianWhenAny: any.length ? any[Math.floor(any.length / 2)] : 0 };
}
console.log(JSON.stringify(sum, null, 1));
const worst = [...lives].sort((a, b) => (b.counts.hardship ?? 0) - (a.counts.hardship ?? 0)).slice(0, 3);
console.log(JSON.stringify(worst.map((l) => ({ route: l.route, style: l.style, idx: l.idx, gen: l.gen, hardship: l.years.hardship })), null, 0));
if (out) writeFileSync(out, JSON.stringify({ n, gens, routes, styles, summary: sum, lives }, null, 1));
