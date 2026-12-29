/**
 * Economy sims (Doruk, 2026-12-11, money P0): whole lives and dynasties across start class, lifestyle and money path,
 * with cash and total net worth measured apart. Each economic PR is measured before/after with this script alone.
 *
 * Run: npx vite-node scripts/econ-sim.ts life [lives per cell=60] [out.json]
 *      npx vite-node scripts/econ-sim.ts dynasty [dynasties per cell=16] [out.json] [generations=10]
 * Env: SHARD=i/n plays every n-th seed only (run 4 shards side by side, then merge with `merge a.json b.json ...`);
 *      PATHS=career,biz,boss,property and STYLES=frugal,normal,lavish and CLASSES=poor,middle,rich narrow the matrix.
 *      npx vite-node scripts/econ-sim.ts merge out.json part1.json part2.json ... prints the tables of the parts.
 *
 * Matrix
 * - class (first generation only, set at 18): poor = a year of living costs in debt, no parents covering an overdraft,
 *   smarts at most 35; middle = as the game starts;
 *   rich = 20 years of living costs in the bank and an owned flat.
 * - lifestyle: frugal / normal / lavish (the Bank sheet's choice), the same for every generation of a dynasty.
 * - path: career = a job and nothing on the side; biz = a job and a small business grown and kept (base game);
 *   boss = founds a tea brand at 22 and runs it well (Boss pack); property = a career plus the Property pack: browses
 *   listings every year and takes every purchase it can afford (cash first, then a loan), keeps what it buys.
 * Everyone sees a doctor when health < 40 and does one random activity a year (random choices). TR and US alternate.
 *
 * Numbers per life, in US-baseline dollars (game money / country wage factor; ×18 ≈ Turkish lira at the TR scale):
 * cash at death, total net worth at death (cash + home equity + pack holdings), died in debt, owned a home at death,
 * held pack property at death, what the heir received (cash + home + holdings right after the hand-over), and spending
 * variety (distinct activities and event answers that cost money in that life).
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, playerAge, setLifestyle, torchHeirs } from '../src/engine/game';
import { activitiesFor, packNetWorth } from '../src/content/registry';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { homeEquity, type Lifestyle } from '../src/engine/economy';
import { companyOf, teamCapacity, INDUSTRIES } from '../src/content/boss/state';
import { wage } from '../src/content/base/util';
import { makeCtx } from '../src/engine/context';

type Path = 'career' | 'biz' | 'boss' | 'property';
type Klass = 'poor' | 'middle' | 'rich';
const ALL_PATHS: Path[] = ['career', 'biz', 'boss', 'property'];
const ALL_STYLES: Lifestyle[] = ['frugal', 'normal', 'lavish'];
const ALL_CLASSES: Klass[] = ['poor', 'middle', 'rich'];
const list = <T extends string>(env: string | undefined, all: T[]) => (env ? (env.split(',') as T[]).filter((x) => all.includes(x)) : all);
const PATHS = list(process.env.PATHS, ALL_PATHS);
const STYLES = list(process.env.STYLES, ALL_STYLES);
const CLASSES = list(process.env.CLASSES, ALL_CLASSES);
const [SHARD_I, SHARD_N] = (process.env.SHARD ?? '0/1').split('/').map(Number);

const profileFor = (path: Path): Profile => ({
  entitlements: path === 'boss' ? ['pack.boss'] : path === 'property' ? ['pack.property'] : [],
  settings: { themeId: 'evening', adultContent: false, sound: true },
});

export interface LifeRow {
  path: Path;
  klass: Klass;
  style: Lifestyle;
  gen: number;
  country: string;
  age: number;
  cash: number;
  worth: number;
  debt: boolean;
  owner: boolean;
  holdings: boolean;
  inherited: number;
  spendKinds: number;
}

/** Property bot: takes every purchase it can afford (cash first, then a bank loan), holds and keeps what it has. */
const BUY = ['buy', 'set', 'bid', 'do', 'hold', 'keep', 'invest', 'loan'];

function play(seed: number, path: Path, klass: Klass, style: Lifestyle, gens: number): LifeRow[] {
  const country = seed % 2 ? 'tr' : 'us';
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed }, profileFor(path));
  const bot: Rng = createRng(seed * 7919 + path.length * 31 + style.length);
  const rows: LifeRow[] = [];
  let inherited = 0;
  for (let g = 1; g <= gens; g++) {
    setLifestyle(s, style);
    const spent = new Set<string>();
    const prefer = (ev: string, ids: string[]): string | undefined => {
      if (path === 'boss') {
        if (ev === 'boss.found') return 'tea';
        if (ev === 'boss.investors' && ids.includes('accept')) return 'accept';
        if (ev === 'boss.crisis') return ids.includes('bailout') ? 'bailout' : 'loan';
      }
      if (path === 'property' && ev.startsWith('prop.')) return BUY.find((id) => ids.includes(id));
      return undefined;
    };
    const settle = () => {
      let n = 0;
      while (s.pending && n++ < 8 && !s.dead) {
        const opts = s.pending.choices.filter((c) => !c.disabled);
        if (!opts.length) break;
        const ev = s.pending.eventId;
        const want = prefer(ev, opts.map((o) => o.id));
        const pick = want && opts.some((o) => o.id === want) ? want : bot.pick(opts).id;
        const before = s.player.money;
        const me = s.player;
        choose(s, pick);
        if (s.player === me && s.player.money < before) spent.add(`${ev}/${pick}`);
      }
    };
    const run = (id: string) => {
      if (s.dead || s.pending) return;
      if (!activitiesFor(s.enabledPacks).some((a) => a.id === id)) return;
      const before = s.player.money;
      const me = s.player;
      doActivity(s, id);
      if (s.player === me && s.player.money < before) spent.add(id);
      settle();
    };
    const randomAct = () => {
      const acts = activitiesFor(s.enabledPacks).filter((a) => !a.id.startsWith('sb_') && !a.id.startsWith('boss_'));
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
    };
    let classed = g > 1;
    for (let y = 0; y < 130 && !s.dead; y++) {
      const age = playerAge(s);
      if (!classed && age >= 18) {
        classed = true;
        const col = getCountry(s.player.countryId).costOfLiving;
        if (klass === 'poor') {
          // no family money behind them: a year of living costs owed, nobody to quietly cover an overdraft, and a
          // weaker school record (fewer graduate jobs)
          s.player.money = Math.min(s.player.money, 0) - col;
          s.player.flags.own_loan = s.year;
          s.player.stats.smarts = Math.min(s.player.stats.smarts, 35);
        }
        if (klass === 'rich') {
          s.player.money += 20 * col;
          s.player.home = { ...s.player.home, name: 'Flat', owned: true, value: Math.round(120000 * (col / 17000)) };
          s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'flat' } };
        }
      }
      if (path === 'boss') {
        if (age >= 22 && !companyOf(s.player)) run('boss_found');
        const comp = companyOf(s.player);
        if (comp) {
          run('boss_grind');
          run('boss_grind');
          const cap = teamCapacity(comp.employees) * wage(makeCtx(s), INDUSTRIES[comp.industry].revPerHead);
          if (comp.revenue > cap * 0.9 && comp.cash >= 0) run('boss_hire');
          if (comp.cash > 0) run('boss_dividend');
          run('boss_pitch');
        }
      } else {
        if (!s.player.jobId && age >= 18 && !s.player.retired) run('job_search');
        if (path === 'biz' && age >= 18) {
          run('sb_start');
          run('sb_grow');
          run('sb_push');
        }
        if (path === 'property' && age >= 22) run('prop_listings');
      }
      if (s.player.stats.health < 40) run('doctor');
      randomAct();
      if (s.dead) break;
      if (gens > 1 && g < gens && age >= 65 && torchHeirs(s).length) {
        passTorch(s, bot.pick(torchHeirs(s)).person.id);
        break;
      }
      ageUp(s);
      settle();
    }
    if (!s.dead) break;
    const wf = getCountry(s.player.countryId).wageFactor;
    rows.push({
      path, klass, style, gen: g, country,
      age: s.dead.age,
      cash: Math.round(s.player.money / wf),
      worth: Math.round(s.dead.netWorth / wf),
      debt: s.dead.netWorth < 0,
      owner: s.player.home.owned,
      holdings: Object.keys(s.player.flags).some((f) => /^prop_(flat|shop|land|summer|stocks)$/.test(f) && !(f === 'prop_flat' && s.player.flags.prop_flat_sold !== undefined)),
      inherited: Math.round(inherited / wf),
      spendKinds: spent.size,
    });
    if (g === gens) break;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
    inherited = s.player.money + homeEquity(s.player.home) + packNetWorth(s);
  }
  return rows;
}

// ---------------------------------------------------------------- report
const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const share = (xs: boolean[]) => `${Math.round((100 * xs.filter(Boolean).length) / Math.max(1, xs.length))}%`;
const k = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}K` : `${Math.round(n)}`);
const dist = (xs: number[]) => `${k(pct(xs, 0.5))} [${k(pct(xs, 0.1))} / ${k(pct(xs, 0.9))} / ${k(pct(xs, 0.99))}]`;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

export function report(rows: LifeRow[], by: (r: LifeRow) => string, title: string): string {
  const groups = new Map<string, LifeRow[]>();
  for (const r of rows) groups.set(by(r), [...(groups.get(by(r)) ?? []), r]);
  const out = [`### ${title}`, '', '| grup | n | nakit medyan [P10 / P90 / P99] | net servet medyan [P10 / P90 / P99] | borçlu ölüm | ev sahibi | mülk/yatırım | mirasla gelen (medyan) | harcama çeşidi (ort.) |', '|---|---|---|---|---|---|---|---|---|'];
  for (const [key, rs] of [...groups.entries()].sort()) {
    const inh = rs.filter((r) => r.gen > 1).map((r) => r.inherited);
    out.push(`| ${key} | ${rs.length} | ${dist(rs.map((r) => r.cash))} | ${dist(rs.map((r) => r.worth))} | ${share(rs.map((r) => r.debt))} | ${share(rs.map((r) => r.owner))} | ${share(rs.map((r) => r.holdings))} | ${inh.length ? k(pct(inh, 0.5)) : '-'} | ${mean(rs.map((r) => r.spendKinds)).toFixed(1)} |`);
  }
  return out.join('\n');
}

function tables(rows: LifeRow[], mode: string): string {
  if (mode === 'dynasty') {
    const at = (gs: number[]) => rows.filter((r) => gs.includes(r.gen));
    return [
      report(at([1, 2, 5, 10]), (r) => `${r.path} · nesil ${String(r.gen).padStart(2, '0')}`, 'Yol × nesil (1, 2, 5, 10)'),
      report(at([2, 5, 10]), (r) => `${r.style} · nesil ${String(r.gen).padStart(2, '0')}`, 'Yaşam tarzı × nesil'),
    ].join('\n\n');
  }
  return [
    report(rows, (r) => r.path, 'Yol (tek hayat, tüm sınıf ve tarzlar)'),
    report(rows, (r) => `${r.path} · ${r.klass}`, 'Yol × başlangıç sınıfı'),
    report(rows, (r) => `${r.path} · ${r.style}`, 'Yol × yaşam tarzı'),
  ].join('\n\n');
}

const [mode = 'life', a1, a2, a3] = process.argv.slice(2);
if (mode === 'merge') {
  const rows: LifeRow[] = process.argv.slice(4).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as LifeRow[]);
  if (a1) writeFileSync(a1, JSON.stringify(rows));
  const m = rows.some((r) => r.gen > 1) ? 'dynasty' : 'life';
  console.log(tables(rows, m));
} else {
  const N = Number(a1 ?? (mode === 'dynasty' ? 16 : 60));
  const gens = mode === 'dynasty' ? Number(a3 ?? 10) : 1;
  const rows: LifeRow[] = [];
  let seedIx = 0;
  for (const path of PATHS)
    for (const style of STYLES)
      for (const klass of mode === 'dynasty' ? (['middle'] as Klass[]) : CLASSES)
        for (let i = 0; i < N; i++) {
          const seed = 5000 + i;
          if (seedIx++ % SHARD_N !== SHARD_I) continue;
          rows.push(...play(seed, path, klass, style, gens));
        }
  if (a2) writeFileSync(a2, JSON.stringify(rows));
  console.log(tables(rows, mode));
}
