/** Balance fix diagnostics: end-of-life business snapshot per life (kind, level, rep, market, last result, owner). */
import { playDynasty, type Route } from './bot';
import { sideBiz, yearPnlOf } from '../../src/content/base/side-business';
import { makeCtx } from '../../src/engine/context';
import type { Lifestyle } from '../../src/engine/economy';

const route = (process.argv[2] ?? 'smallbiz') as Route;
const n = Number(process.argv[3] ?? 10);
const gens = Number(process.env.GENS ?? 5);
const rows: string[] = [];
for (let i = 0; i < n; i++)
  for (const style of ['frugal', 'normal', 'lavish'] as Lifestyle[]) {
    playDynasty({ mode: 'controlled', route, style, klass: 'middle', country: 'tr', idx: i, gens,
      onLifeEnd: (s, row) => {
        const b = sideBiz(s.player);
        if (!b) { rows.push(`${i} ${style} g${row.gen} none job=${row.finalJob} bizY=${row.bizYears} loss=${row.bizLossYears}`); return; }
        const c = makeCtx(s);
        const ord = yearPnlOf(c, b, 1, 1);
        const bad = yearPnlOf(c, b, 0.57, 1);
        rows.push(`${i} ${style} g${row.gen} ${b.kind}/${b.level} job=${b.job ?? '-'} rep=${Math.round(b.rep)} mkt=${b.market} share=${b.share ?? 1} last=${Math.round(b.last / 7500 * 100) / 100}col ordV=${ord.v.toFixed(2)} ord=${(ord.result / 7500).toFixed(2)}col bad=${(bad.result / 7500).toFixed(2)}col bizY=${row.bizYears} loss=${row.bizLossYears} dist=${Math.round((row.cats.companyDistribution ?? 0) / 7500)}col pay=${Math.round((row.cats.pay ?? 0) / 7500)}col`);
      } });
  }
console.log(rows.join('\n'));
