/**
 * V2.1 task 4.3: where does the matrix's "₺180K a year from the garage" come from? Plays the sim's mechanic route
 * (scripts/econ-v2/bot.ts playDynasty, unchanged) and books every business year through the SHOP_SIM.onYear
 * diagnostics hook: the kind and size, the owner's hours, the share, the owner's job, the result and what went home.
 *
 * Run: npx vite-node scripts/econ-v2/shop21-mech-probe.ts [dynasties=10] [mode=controlled] [route=mechanic]
 */
import { playDynasty } from './bot';
import * as SB from '../../src/content/base/side-business';
import { ownsJobBusiness } from '../../src/engine/income-groups';

const N = Number(process.argv[2] ?? 10);
const mode = (process.argv[3] ?? 'controlled') as 'controlled' | 'real';
const route = (process.argv[4] ?? 'mechanic') as 'mechanic';
const TL = (n: number) => Math.round(n * 40);
interface Y { group: string; result: number; paid: number }
const ys: Y[] = [];
(SB.SHOP_SIM as { onYear?: (c: Parameters<NonNullable<typeof SB.SHOP_SIM.onYear>>[0], b: SB.SideExt, luck: number) => void }).onYear = (c, b) => {
  const p = c.p;
  const owner = ownsJobBusiness(p) ? 'kendi mesleğinin dükkânı, tam gün' : p.jobId ? 'başka işte çalışırken (akşam)' : p.retired ? 'emekliyken' : 'işsiz/tam gün';
  const what = b.job ? `${b.kind}${b.level} meslek dükkânı` : `${b.kind}${b.level} küçük iş`;
  const share = (b.share ?? 1) < 1 ? ' ortaklı' : '';
  ys.push({ group: `${what}${share} · ${owner}`, result: TL(b.year!.pnl.result * (b.share ?? 1)), paid: TL(b.paid ?? 0) });
};
for (let i = 0; i < N; i++) playDynasty({ mode, route, style: 'normal', klass: 'middle', country: 'tr', idx: i, gens: 10 });
const groups = new Map<string, Y[]>();
for (const y of ys) groups.set(y.group, [...(groups.get(y.group) ?? []), y]);
const all = ys.reduce((a, y) => a + y.paid, 0);
console.log(`| Kim, hangi işletme | İşletme yılı | Pay | Eve giden / yıl | Sonuç (pay) / yıl | Zararlı yıl |`);
console.log('|---|---:|---:|---:|---:|---:|');
for (const [g, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
  const paid = list.reduce((a, y) => a + y.paid, 0);
  console.log(`| ${g} | ${list.length} | %${((100 * paid) / Math.max(1, all)).toFixed(0)} | ${Math.round(paid / list.length / 1000)}K | ${Math.round(list.reduce((a, y) => a + y.result, 0) / list.length / 1000)}K | %${((100 * list.filter((y) => y.result < 0).length) / list.length).toFixed(0)} |`);
}
console.log(`| hepsi | ${ys.length} | | ${Math.round(all / Math.max(1, ys.length) / 1000)}K | | |`);
