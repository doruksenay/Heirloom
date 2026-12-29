/**
 * Economy V2.1 (task 7): the matrix bot (scripts/econ-v2/bot.ts) in real mode, first generation only, Türkiye: how
 * often each degree route reaches its target job, and what the life actually worked as. Run on the base tree and on
 * this one, with EDU_BOT=old / new, to split the bot's share of a change from the rules' share.
 *
 * Run: nice -n 10 npx vite-node scripts/econ-v2/edu-matrix.ts [per cell=60] [out.json]
 * Env: ROUTES=doctor,lawyer,teacher,engineer,nurse   CLASSES=poor,middle,rich   EDU_BOT=old   SHARD=i/n
 */
import { writeFileSync } from 'node:fs';
import { playDynasty, type Klass, type Route } from './bot';

const list = <T extends string>(env: string | undefined, all: T[]) => (env ? (env.split(',') as T[]) : all);
const ROUTES_ = list<Route>(process.env.ROUTES, ['doctor', 'lawyer', 'teacher', 'engineer', 'nurse']);
const CLASSES_ = list<Klass>(process.env.CLASSES, ['poor', 'middle', 'rich']);
const [SI, SN] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const N = Number(process.argv[2] ?? 60);
const OUT = process.argv[3] ?? 'edu-matrix.json';

const rows: Record<string, unknown>[] = [];
for (let i = 0; i < N; i++) {
  if (i % SN !== SI) continue;
  for (const route of ROUTES_)
    for (const klass of CLASSES_) {
      const d = playDynasty({ mode: 'real', route, style: 'normal', klass, country: 'tr', idx: i, gens: 1 });
      const r = d.rows[0];
      if (!r) continue;
      rows.push({ route, klass, idx: i, targetReached: r.targetReached, finalJob: r.finalJob, education: r.education, peakRung: r.peakRung, ageEnd: r.ageEnd });
    }
}
writeFileSync(OUT, JSON.stringify(rows));
const by = new Map<string, typeof rows>();
for (const r of rows) by.set(`${r.route}|${r.klass}`, [...(by.get(`${r.route}|${r.klass}`) ?? []), r]);
for (const [k, rs] of by) console.log(`${k.padEnd(16)} n=${rs.length} reached=${((100 * rs.filter((r) => r.targetReached).length) / rs.length).toFixed(1)}% uni=${((100 * rs.filter((r) => r.education === 'university').length) / rs.length).toFixed(1)}%`);
