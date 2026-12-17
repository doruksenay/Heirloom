/** V2.1 task 8: one dynasty's yearly money, printed (route mode style class idx gens). */
import { playDynasty, type Klass, type Mode, type Route } from './bot';
import type { Lifestyle } from '../../src/engine/economy';
import { homeEquity, lifestyleOf } from '../../src/engine/economy';
const [route = 'doctor', mode = 'controlled', style = 'lavish', klass = 'rich', idx = '0', gens = '1'] = process.argv.slice(2);
playDynasty({
  route: route as Route, mode: mode as Mode, style: style as Lifestyle, klass: klass as Klass, country: 'tr', idx: Number(idx), gens: Number(gens),
  onYear: (s, g) => {
    const p = s.player;
    const b = (p.ext?.engine as { budget?: { pay: number; support: number; cost: number; lifestyle?: number; lines?: Record<string, number> } }).budget;
    const e = p.ext?.econ as { insolvent?: number; stage?: number } | undefined;
    const r = (x: number | undefined) => Math.round(((x ?? 0) * 40) / 1000);
    console.log(`g${g} ${s.year - p.birthYear} job=${p.jobId} ${lifestyleOf(p)} cash ${r(p.money)}k eq ${r(homeEquity(p.home))}k pay ${r(b?.pay)} sup ${r(b?.support)} cost ${r(b?.cost)} life ${r(b?.lifestyle)} wealth ${r(b?.lines?.wealth)} int ${r(b?.lines?.interest)} ins ${e?.insolvent ?? 0} st ${e?.stage ?? 0}`);
  },
});
