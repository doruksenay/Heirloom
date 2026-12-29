/**
 * Economy V2 matrix sim runner. See scripts/econ-v2/README.md.
 *
 *   npx vite-node scripts/econ-v2/sim.ts run <outDir>     plays the matrix, one JSON line per dynasty, appended to
 *                                                         <outDir>/shard-<i>of<n>.jsonl as it goes (resumable)
 *   npx vite-node scripts/econ-v2/sim.ts check            same-seed determinism (2 dynasties twice) + ledger check
 *   npx vite-node scripts/econ-v2/sim.ts one <route> [mode] [style] [class] [country] [idx]   one dynasty, printed
 *
 * Env knobs (comma lists): SEEDS (count, default 20), ROUTES, STYLES, CLASSES, MODES, COUNTRIES (default tr),
 * GENS (default 10), SHARD=i/n (plays every n-th dynasty of the matrix order), POLICIES (decision policies, default
 * random = the V2 bot; scripts/econ-v2/policy.ts), POOR=smarts (the V2 poor class: smarts capped at 35 at 18).
 * POLICY=<one> is accepted as a one-item POLICIES.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLASSES, MODES, playDynasty, ROUTES, STYLES, type DynastyResult, type Klass, type Mode, type Route } from './bot';
import type { Lifestyle } from '../../src/engine/economy';
import { POLICIES, type Policy } from './policy';

const list = <T extends string>(env: string | undefined, all: readonly T[]): T[] => (env ? (env.split(',') as T[]).filter((x) => all.includes(x)) : [...all]);

export function matrix() {
  const routes = list(process.env.ROUTES, ROUTES);
  const styles = list(process.env.STYLES, STYLES);
  const classes = list(process.env.CLASSES, CLASSES);
  const modes = list(process.env.MODES, MODES);
  const countries = (process.env.COUNTRIES ?? 'tr').split(',');
  const seeds = Number(process.env.SEEDS ?? 20);
  const gens = Number(process.env.GENS ?? 10);
  const policies = list(process.env.POLICIES ?? process.env.POLICY ?? 'random', POLICIES);
  if (!policies.length) throw new Error(`POLICIES: none known (${POLICIES.join(', ')})`);
  const jobs: { mode: Mode; route: Route; style: Lifestyle; klass: Klass; country: string; idx: number; gens: number; policy: Policy }[] = [];
  // seed index outermost (after the country): a run cut short still covers the whole design with fewer seeds
  for (const country of countries)
    for (let idx = 0; idx < seeds; idx++)
      for (const mode of modes)
        for (const route of routes) for (const style of styles) for (const klass of classes) for (const policy of policies) jobs.push({ mode, route, style, klass, country, idx, gens, policy });
  return jobs;
}

/** Dynasty key; the policy is added only when it is not random (so V2 result files keep their keys). */
const key = (d: { mode: string; route: string; style: string; klass: string; country: string; idx: number; policy?: string }) =>
  `${d.country}|${d.mode}|${d.route}|${d.style}|${d.klass}|${d.idx}${d.policy && d.policy !== 'random' ? `|${d.policy}` : ''}`;

const [cmd = 'run', ...args] = process.argv.slice(2);
if (cmd === 'run') {
  const out = args[0] ?? 'econ-v2-out';
  mkdirSync(out, { recursive: true });
  const [si, sn] = (process.env.SHARD ?? '0/1').split('/').map(Number);
  const file = join(out, `shard-${si}of${sn}.jsonl`);
  const done = new Set<string>();
  if (existsSync(file))
    for (const line of readFileSync(file, 'utf8').split('\n'))
      if (line.trim()) {
        try {
          done.add(key(JSON.parse(line) as DynastyResult));
        } catch {
          /* a line cut by a crash: played again */
        }
      }
  const jobs = matrix().filter((_, i) => i % sn === si);
  const t0 = Date.now();
  let n = 0;
  for (const j of jobs) {
    if (done.has(key(j))) continue;
    let d: DynastyResult;
    try {
      d = playDynasty(j);
    } catch (e) {
      d = { ...j, ...(j.policy === 'random' && { policy: undefined }), seed: -1, gens: 0, lineageEnd: `error:${String((e as Error).message).slice(0, 120)}`, ms: 0, rows: [] };
    }
    appendFileSync(file, JSON.stringify(d) + '\n');
    n++;
    if (n % 20 === 0) console.log(`[${si}/${sn}] ${n + done.size}/${jobs.length} dynasties, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  console.log(`[${si}/${sn}] finished ${jobs.length} dynasties (${n} new) in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${file}`);
} else if (cmd === 'check') {
  const picks = [
    { mode: 'real' as Mode, route: 'teacher' as Route, style: 'normal' as Lifestyle, klass: 'middle' as Klass, country: 'tr', idx: 0, gens: Number(process.env.GENS ?? 3) },
    { mode: 'controlled' as Mode, route: 'jobbiz' as Route, style: 'lavish' as Lifestyle, klass: 'poor' as Klass, country: 'tr', idx: 1, gens: Number(process.env.GENS ?? 3) },
  ];
  let ok = true;
  for (const p of picks) {
    const a = playDynasty(p);
    const b = playDynasty(p);
    const strip = (d: DynastyResult) => JSON.stringify({ ...d, ms: 0 });
    const same = strip(a) === strip(b);
    const mism = a.rows.reduce((x, r) => x + r.ledgerMismatch, 0);
    console.log(`${key(p)}: ${a.rows.length} gens, determinism ${same ? 'OK' : 'FAIL'}, ledger mismatches ${mism}, ${a.ms} ms`);
    ok &&= same;
  }
  process.exitCode = ok ? 0 : 1;
} else if (cmd === 'one') {
  const [route = 'teacher', mode = 'real', style = 'normal', klass = 'middle', country = 'tr', idx = '0'] = args;
  const d = playDynasty({ route: route as Route, mode: mode as Mode, style: style as Lifestyle, klass: klass as Klass, country, idx: Number(idx), gens: Number(process.env.GENS ?? 10) });
  console.log(`${d.rows.length} gens, end ${d.lineageEnd}, ${d.ms} ms`);
  for (const r of d.rows)
    console.log(
      `gen ${r.gen} age ${r.ageStart}-${r.ageEnd} ${r.endCause} job=${r.finalJob} main=${r.mainJob} bk=${r.bankruptcies}/${r.bankruptRecovered} reached=${r.targetReached} peak=${r.peakRung}/${r.topRung} cash ${r.startCash}->${r.endCash} NW ${r.startNW}->${r.endNW} inh ${r.inheritance} home ${r.homeValue} inc ${r.income} exp ${r.expense} unemp ${r.unemployedYears} negC ${r.negCashYears} ${r.classStart}->${r.classEnd} mism ${r.ledgerMismatch} other ${r.unlabelled}`,
    );
}
