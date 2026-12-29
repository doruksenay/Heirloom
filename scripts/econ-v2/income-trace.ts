/**
 * V2.1 P0 (usable household income): the last 12 cash statements of one life of a dynasty, with the usable income the
 * debt cascade saw, to check that an insolvency or a bankruptcy follows real overspending, not the income's source.
 *   npx vite-node scripts/econ-v2/income-trace.ts <route> <style> <idx> <gen>   (controlled, middle, tr; env GAP/FORK as bot.ts)
 */
import { playDynasty, type Route } from './bot';
import { usableOutside } from '../../src/engine/economy';
import type { Lifestyle } from '../../src/engine/economy';

const [route = 'smallbiz', style = 'normal', idx = '1', gen = '9'] = process.argv.slice(2);
const TL = 40;
const k = (x: number) => `${Math.round((x * TL) / 1000)}K`;
playDynasty({
  route: route as Route, mode: 'controlled', style: style as Lifestyle, klass: 'middle', country: 'tr', idx: Number(idx), gens: Number(gen),
  onYear: (s, g) => {
    if (g !== Number(gen)) return;
    const p = s.player;
    const e = (p.ext?.econ ?? {}) as Record<string, number | undefined>;
    const y = p.cashLedger?.find((x) => x.year === s.year - 1);
    if (!y) return;
    const u = usableOutside(p, y.year, 'year');
    const cr = Object.entries(y.credits).filter(([, v]) => Math.abs(v!) * TL > 20000).map(([a, v]) => `${a}+${k(v!)}`).join(' ');
    const dr = Object.entries(y.debits).filter(([, v]) => Math.abs(v!) * TL > 20000).map(([a, v]) => `${a}${k(v!)}`).join(' ');
    console.log(`${y.year}: ${k(y.opening)} -> ${k(y.closing)} | usable outside ${k(u.outside)} | insolv ${e.insolvent ?? 0} stage ${e.stage ?? 0} bankrupt ${e.bankrupt ?? 0} | ${cr} | ${dr}`);
  },
});
