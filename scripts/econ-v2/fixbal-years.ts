/** Balance fix diagnostics: every booked business year of a route (kind, tier, rep, demand, capacity, result in col). */
import { playDynasty, type Route } from './bot';
import { SHOP_SIM } from '../../src/content/base/side-business';
import { getCountry } from '../../src/engine/world';
import type { Lifestyle } from '../../src/engine/economy';

const route = (process.argv[2] ?? 'smallbiz') as Route;
const n = Number(process.argv[3] ?? 10);
const gens = Number(process.env.GENS ?? 5);
const rows: Record<string, { n: number; loss: number; v: number; d: number; cap: number; rep: number; res: number; sat: number }> = {};
SHOP_SIM.onYear = (c, b, luck) => {
  const col = getCountry(c.p.countryId).costOfLiving;
  const k = b.year!.pnl;
  const key = `${b.kind}/${b.level}${b.job ? '/' + b.job : ''}`;
  const r = (rows[key] ??= { n: 0, loss: 0, v: 0, d: 0, cap: 0, rep: 0, res: 0, sat: 0 });
  r.n++; if (k.result < 0) r.loss++; r.v += k.v; r.d += k.demand / Math.max(0.01, luck || 1); r.cap += k.capacity; r.rep += b.rep; r.res += k.result / col; if (k.demand > k.capacity) r.sat++;
};
for (let i = 0; i < n; i++) for (const style of ['frugal', 'normal', 'lavish'] as Lifestyle[]) playDynasty({ mode: 'controlled', route, style, klass: 'middle', country: 'tr', idx: i, gens });
let N = 0, L = 0;
for (const [k, r] of Object.entries(rows).sort((a, b) => b[1].n - a[1].n)) {
  N += r.n; L += r.loss;
  console.log(`${k.padEnd(24)} yrs ${String(r.n).padStart(5)} loss ${(100 * r.loss / r.n).toFixed(1).padStart(5)}% v ${(r.v / r.n).toFixed(2)} N(ex-luck) ${(r.d / r.n).toFixed(2)} cap ${(r.cap / r.n).toFixed(2)} sat ${(100 * r.sat / r.n).toFixed(0)}% rep ${(r.rep / r.n).toFixed(0)} res ${(r.res / r.n).toFixed(2)} col`);
}
const R = Object.values(rows).reduce((a, r) => a + r.res, 0);
console.log(`total ${N} years, loss ${(100 * L / N).toFixed(1)}%, mean result ${(R / N).toFixed(2)} col`);
