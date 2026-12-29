/**
 * V2.1 task 8 (lavish living, poverty, family formation): a focused matrix on top of the shared bot (bot.ts playDynasty,
 * unchanged). One JSON line per life with the GenRow money columns plus what this task needs: the lowest cash and net
 * worth, years in each lifestyle, the debt-cascade answers that cut spending, and the family path (first partner,
 * marriage, children born / adopted, break-ups, single by choice, mood and looks while of family age).
 *
 *   SEEDS=10 ROUTES=barista,teacher,unemployed STYLES=lavish CLASSES=poor,middle,rich MODES=controlled,real \
 *     SHARD=0/2 nice -n 10 npx vite-node scripts/econ-v2/life-sim.ts <outDir>
 *
 * Resumable like sim.ts (a shard file is appended after every dynasty). Read with scripts/econ-v2/life-report.py.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLASSES, MODES, playDynasty, ROUTES, STYLES, type GenRow, type Klass, type Mode, type Route } from './bot';
import type { Lifestyle } from '../../src/engine/economy';
import { homeEquity, lifestyleOf } from '../../src/engine/economy';
import { packNetWorth } from '../../src/content/registry';
import type { GameState } from '../../src/engine/types';

const list = <T extends string>(env: string | undefined, all: readonly T[], def?: T[]): T[] =>
  env ? (env.split(',') as T[]).filter((x) => all.includes(x)) : def ?? [...all];

interface LifeX {
  minCash: number; minNW: number; styleYears: Record<string, number>; cutBy?: string;
  firstPartner: number | null; firstMarried: number | null; breakups: number; kidsBorn: number; kidsAdopted: number; kidsAt45: number;
  singleByChoice: boolean; hap2045: number; looks2045: number; negCash2045: number; years2045: number; partnerYears2045: number;
  belt: boolean; plan: boolean; restructured: boolean;
}

const blank = (): LifeX => ({
  minCash: Infinity, minNW: Infinity, styleYears: {}, firstPartner: null, firstMarried: null, breakups: 0, kidsBorn: 0, kidsAdopted: 0, kidsAt45: 0,
  singleByChoice: false, hap2045: 0, looks2045: 0, negCash2045: 0, years2045: 0, partnerYears2045: 0, belt: false, plan: false, restructured: false,
});

function main() {
  const out = process.argv[2] ?? 'life-out';
  mkdirSync(out, { recursive: true });
  const routes = list<Route>(process.env.ROUTES, ROUTES, ['barista', 'teacher', 'doctor', 'unemployed']);
  const styles = list<Lifestyle>(process.env.STYLES, STYLES);
  const classes = list<Klass>(process.env.CLASSES, CLASSES);
  const modes = list<Mode>(process.env.MODES, MODES);
  const countries = (process.env.COUNTRIES ?? 'tr').split(',');
  const seeds = Number(process.env.SEEDS ?? 10);
  const gens = Number(process.env.GENS ?? 10);
  const [si, sn] = (process.env.SHARD ?? '0/1').split('/').map(Number);
  const jobs: { mode: Mode; route: Route; style: Lifestyle; klass: Klass; country: string; idx: number }[] = [];
  for (const country of countries)
    for (let idx = 0; idx < seeds; idx++)
      for (const mode of modes) for (const route of routes) for (const style of styles) for (const klass of classes) jobs.push({ mode, route, style, klass, country, idx });
  const file = join(out, `shard-${si}of${sn}.jsonl`);
  const key = (d: { mode: string; route: string; style: string; klass: string; country: string; idx: number }) => `${d.country}|${d.mode}|${d.route}|${d.style}|${d.klass}|${d.idx}`;
  const done = new Set<string>();
  if (existsSync(file)) for (const l of readFileSync(file, 'utf8').split('\n')) if (l.trim()) try { done.add(key(JSON.parse(l))); } catch { /* cut line */ }
  const t0 = Date.now();
  let n = 0;
  jobs.forEach((j, i) => {
    if (i % sn !== si || done.has(key(j))) return;
    let x = blank();
    const seen = new Set<string>();
    const lives: (Partial<GenRow> & { x: LifeX })[] = [];
    const ageOf = (s: GameState, id: string) => s.year - (s.people[id]?.birthYear ?? s.year);
    const onYear = (s: GameState) => {
      const p = s.player;
      const a = s.year - p.birthYear;
      const nw = p.money + homeEquity(p.home) + packNetWorth(s);
      x.minCash = Math.min(x.minCash, p.money);
      x.minNW = Math.min(x.minNW, nw);
      const st = lifestyleOf(p);
      x.styleYears[st] = (x.styleYears[st] ?? 0) + 1;
      if (st !== j.style && !x.cutBy) x.cutBy = `${st}@${a}`;
      if ('debt_belt' in p.flags) x.belt = true;
      if ('debt_plan' in p.flags) x.plan = true;
      if ('restructured' in p.flags) x.restructured = true;
      const rel = p.relations.filter((r) => r.kind === 'partner' || r.kind === 'spouse');
      if (rel.length && x.firstPartner === null) x.firstPartner = a;
      if (p.relations.some((r) => r.kind === 'spouse') && x.firstMarried === null) x.firstMarried = a;
      for (const r of p.relations) if (r.kind === 'ex' && !seen.has(r.personId)) { seen.add(r.personId); x.breakups++; }
      if (a >= 20 && a <= 45) {
        x.years2045++;
        x.hap2045 += p.stats.happiness;
        x.looks2045 += p.stats.looks;
        if (p.money < 0) x.negCash2045++;
        if (rel.length) x.partnerYears2045++;
      }
      if (a === 45) x.kidsAt45 = p.relations.filter((r) => r.kind === 'child').length;
    };
    const onLifeEnd = (s: GameState, row: GenRow) => {
      const p = s.player;
      const kids = p.relations.filter((r) => r.kind === 'child');
      const adopted = kids.filter((k) => `adopted:${k.personId}` in p.flags).length;
      x.kidsAdopted = adopted;
      x.kidsBorn = kids.length - adopted;
      x.singleByChoice = 'single_by_choice' in p.flags;
      if (x.years2045) { x.hap2045 = Math.round(x.hap2045 / x.years2045); x.looks2045 = Math.round(x.looks2045 / x.years2045); }
      if (s.year - p.birthYear < 45) x.kidsAt45 = kids.length;
      void ageOf;
      const pickKeys: (keyof GenRow)[] = ['gen', 'ageStart', 'ageEnd', 'endCause', 'handedOver', 'startCash', 'endCash', 'startNW', 'endNW', 'inheritance', 'ownSavings', 'income', 'expense', 'pay', 'support', 'interest',
        'homeOwned', 'homeEquity', 'adultYears', 'unemployedYears', 'jobYears', 'negCashYears', 'negNWYears', 'bankruptcies', 'insolvEpisodes', 'insolvRecovered', 'engInsolvYears', 'engInsolvEpisodes',
        'cashDebtEpisodes', 'cashDebtRecovered', 'permanentDebt', 'classStart', 'classEnd', 'finalJob', 'targetReached', 'col', 'rate'];
      const r: Partial<GenRow> & { x: LifeX } = { x: { ...x, minCash: Math.round(x.minCash), minNW: Math.round(x.minNW) } };
      for (const k of pickKeys) (r as Record<string, unknown>)[k] = row[k];
      (r as Record<string, unknown>).lifeCats = row.cats;
      lives.push(r);
      x = blank();
      seen.clear();
    };
    let d;
    try {
      d = playDynasty({ ...j, gens, onYear, onLifeEnd });
    } catch (e) {
      appendFileSync(file, JSON.stringify({ ...j, lineageEnd: `error:${String((e as Error).message).slice(0, 120)}`, lives }) + '\n');
      return;
    }
    appendFileSync(file, JSON.stringify({ ...j, seed: d.seed, gens: d.gens, lineageEnd: d.lineageEnd, lives }) + '\n');
    n++;
    if (n % 20 === 0) console.log(`[${si}/${sn}] ${n} new, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  });
  console.log(`[${si}/${sn}] done: ${n} new dynasties in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${file}`);
}
main();
