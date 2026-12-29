/**
 * V2.1 task 4: why does a well-run shop not get ahead? One route of the paired test (scripts/econ-v2/shop2-paired.ts),
 * year by year: the name, the local market, demand against capacity, the volume sold, the result, what was paid home,
 * the kit, the sale value, the owner's equity and the household's cash. Engine only.
 *
 * Run: SHOP_LIB=1 npx vite-node scripts/econ-v2/shop21-diag.ts [route=sahip] [seeds=5] [years=10] [first=9000]
 *      AVG=1 prints only the per-year medians over the seeds.
 */
import { ageUp, doActivity, choose } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { createRng } from '../../src/engine/rng';
import { activitiesFor } from '../../src/content/registry';
import * as SB from '../../src/content/base/side-business';
import { start, settle } from './shop2-paired';
import type { GameState } from '../../src/engine/types';

const route = (process.argv[2] ?? 'sahip') as 'sahip' | 'borclu' | 'ortak' | 'yedek' | 'maas_yan';
const seeds = Number(process.argv[3] ?? 5);
const years = Number(process.argv[4] ?? 10);
const first = Number(process.argv[5] ?? 9000);
const TL = (n: number) => Math.round(n * 40);
const K = (n: number) => `${Math.round(n * 40 / 1000)}K`;
const has = (s: GameState, id: string) => activitiesFor(s.enabledPacks).some((a) => a.id === id);
const fork = route === 'ortak' ? 'partner' : route === 'borclu' ? 'buy' : route === 'maas_yan' ? 'stay' : 'open';
const cols: Record<string, number[][]> = {};
const put = (k: string, y: number, v: number) => ((cols[k] ??= [])[y] ??= []).push(v);
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

for (let i = 0; i < seeds; i++) {
  const seed = first + i;
  const s = start(seed);
  const bot = createRng(seed * 7919 + 17);
  if (route === 'maas_yan') {
    doActivity(s, 'sb_start');
    settle(s, bot, route, fork);
  } else {
    doActivity(s, 'career_own_shop');
    settle(s, bot, route, fork);
    if (route === 'yedek') {
      doActivity(s, 'sb_manage');
      if (s.pending?.choices.some((c) => c.id === 'pay_keep')) choose(s, 'pay_keep');
      settle(s, bot, route, fork);
    }
  }
  const lines: string[] = [];
  const b0 = SB.sideBiz(s.player)!;
  lines.push(`seed ${seed} start: money ${K(s.player.money)} kit ${K(b0.kit ?? 0)} till ${K(b0.cash ?? 0)} loan ${K(b0.loan?.left ?? 0)} rep ${b0.rep} share ${b0.share ?? 1}`);
  for (let y = 0; y < years && !s.dead; y++) {
    if (route === 'borclu' && y >= 1) {
      const b = SB.sideBiz(s.player);
      if (b && b.last > 0 && b.level < 3 && !s.pending && has(s, 'sb_grow')) {
        doActivity(s, 'sb_grow');
        settle(s, bot, route, fork);
      }
    }
    ageUp(s);
    const dec = settle(s, bot, route, fork).filter((d) => /sb_|shop/.test(d));
    const b = SB.sideBiz(s.player);
    if (!b) {
      lines.push(`  ${y + 1}: no business ${dec.join(' ')}`);
      break;
    }
    const c = makeCtx(s);
    const p = b.year?.pnl;
    const sv = SB.saleValue(c, b);
    const eq = SB.ownerEquity(c, b);
    lines.push(`  ${y + 1}: L${b.level} rep ${b.rep.toFixed(1)} mkt ${(b.market ?? 1).toFixed(3)} dem ${p?.demand.toFixed(2)} cap ${p?.capacity.toFixed(2)} v ${p?.v.toFixed(2)} rev ${K(p?.revenue ?? 0)} res ${K(p?.result ?? 0)} paid ${K(b.paid ?? 0)} till ${K(b.cash ?? 0)} loan ${K(b.loan?.left ?? 0)} kit ${K(SB.kitOf(c, b))} sale ${K(sv)} eq ${K(eq)} hh ${K(s.player.money)} ${dec.join(' ')}`);
    put('rep', y, b.rep);
    put('market', y, b.market ?? 1);
    put('demand', y, p?.demand ?? 0);
    put('v', y, p?.v ?? 0);
    put('result', y, TL(p?.result ?? 0));
    put('paid', y, TL(b.paid ?? 0));
    put('sale', y, TL(sv));
    put('equity', y, TL(eq));
    put('hh', y, TL(s.player.money));
    put('level', y, b.level);
  }
  if (!process.env.AVG) console.log(lines.join('\n'));
}
console.log(`\nmedians per year (${route}, ${seeds} seeds)`);
for (const k of Object.keys(cols)) console.log(k.padEnd(7), cols[k].map((a) => (Math.abs(med(a)) >= 1000 ? `${Math.round(med(a) / 1000)}K` : med(a).toFixed(2))).join(' '));
