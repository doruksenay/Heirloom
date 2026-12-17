/**
 * Economy V2, debt area (P0: unemployment, debt and economic collapse). Before/after on the same seeds.
 *
 * Run: npx vite-node scripts/econ-v2/debt-sim.ts life [lives per scenario=40] [out.json]
 *      npx vite-node scripts/econ-v2/debt-sim.ts dynasty [families per scenario=6] [out.json] [generations=10]
 * Env: SCEN=unemployed,hopper,... narrows the scenarios. SHARD=i/n plays every n-th seed only.
 *
 * Scenarios (TR and US alternate by seed; random answers to events; one random activity a year, as econ-sim.ts):
 * - unemployed: leaves work at 23 and never looks again (a job that comes from an event is left the next year).
 * - hopper: looks for work on the job board, quits after 5 years in a job, stays out 2–3 years, looks again.
 * - lavish_low: a barista from 22, lavish lifestyle.
 * - frugal_regular: an electrician from 22, frugal lifestyle.
 * - owner_overdraft: a barista from 22 who is given an owned flat at 24, lavish, and stops working at 45.
 *
 * Numbers per life (ages 18+): years with negative cash, years with negative net worth (cash + home equity + pack
 * holdings), insolvent years (debt beyond the home and holdings above max(1 year of living costs, 2 years of income);
 * the same definition before and after), bankruptcies (after only: p.ext.econ.bankrupt), recovery time from negative
 * net worth back to zero, living costs per year relative to the country's cost of living in jobless adult years
 * (the standard of living), owned a home at 65, net worth at death in US dollars.
 */
import { writeFileSync } from 'node:fs';
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, playerAge, setLifestyle, torchHeirs } from '../../src/engine/game';
import { activitiesFor, packNetWorth } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';
import { getCountry } from '../../src/engine/world';
import { homeEquity, type Lifestyle } from '../../src/engine/economy';
import { makeCtx } from '../../src/engine/context';

type Scen = 'unemployed' | 'hopper' | 'lavish_low' | 'frugal_regular' | 'owner_overdraft';
const ALL: Scen[] = ['unemployed', 'hopper', 'lavish_low', 'frugal_regular', 'owner_overdraft'];
const SCENS = process.env.SCEN ? (process.env.SCEN.split(',') as Scen[]) : ALL;
const [SHARD_I, SHARD_N] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };

export interface Row {
  scen: Scen;
  seed: number;
  gen: number;
  country: string;
  age: number;
  negCash: number;
  negWorth: number;
  insolvent: number;
  bankrupt: number;
  recover: number[]; // years from negative net worth back to >= 0, one per episode that ended
  unrecovered: boolean; // died (or ended) with negative net worth
  joblessYears: number;
  joblessCost: number; // mean living costs / cost of living in jobless adult years (18–64)
  workCost: number; // the same in working years
  owner65: boolean;
  worth: number; // US dollars at death
  minWorth: number;
}

const STYLE: Record<Scen, Lifestyle> = { unemployed: 'normal', hopper: 'normal', lavish_low: 'lavish', frugal_regular: 'frugal', owner_overdraft: 'lavish' };

function play(seed: number, scen: Scen, gens: number): Row[] {
  const country = seed % 2 ? 'tr' : 'us';
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed }, free);
  const bot: Rng = createRng(seed * 7919 + scen.length * 31);
  const rows: Row[] = [];
  for (let g = 1; g <= gens; g++) {
    setLifestyle(s, STYLE[scen]);
    const col = getCountry(s.player.countryId).costOfLiving;
    const wf = getCountry(s.player.countryId).wageFactor;
    const r: Row = { scen, seed, gen: g, country, age: 0, negCash: 0, negWorth: 0, insolvent: 0, bankrupt: 0, recover: [], unrecovered: false, joblessYears: 0, joblessCost: 0, workCost: 0, owner65: false, worth: 0, minWorth: 0 };
    let negSince: number | null = null;
    let jc = 0, jn = 0, wc = 0, wn = 0;
    let jobYears = 0, outUntil = -1;
    const settle = () => {
      let n = 0;
      while (s.pending && n++ < 8 && !s.dead) {
        const opts = s.pending.choices.filter((c) => !c.disabled && !c.hidden);
        if (!opts.length) break;
        const want = s.pending.eventId === 'base.job_board' ? opts.find((o) => /^job\d$/.test(o.id) && (scen === 'hopper' || scen === 'unemployed' ? true : false)) : undefined;
        const me = s.player;
        // the unemployed bot never takes a job from the board
        const pool = scen === 'unemployed' && s.pending.eventId === 'base.job_board' ? opts.filter((o) => !/^job\d$/.test(o.id)) : opts;
        const pick = want && scen === 'hopper' ? want.id : (pool.length ? bot.pick(pool) : bot.pick(opts)).id;
        choose(s, pick);
        if (s.player !== me) break;
      }
    };
    const run = (id: string) => {
      if (s.dead || s.pending) return;
      if (!activitiesFor(s.enabledPacks).some((a) => a.id === id)) return;
      doActivity(s, id);
      settle();
    };
    for (let y = 0; y < 130 && !s.dead; y++) {
      const age = playerAge(s);
      const c = makeCtx(s);
      if (scen === 'unemployed' && age >= 23 && s.player.jobId && !s.player.retired) c.h.setJob(null);
      if ((scen === 'lavish_low' || scen === 'owner_overdraft') && age >= 22 && age < 45 && !s.player.jobId && !s.player.retired && s.player.jailYears === 0) c.h.setJob('barista');
      if (scen === 'frugal_regular' && age >= 22 && !s.player.jobId && !s.player.retired && s.player.jailYears === 0 && age < 65) c.h.setJob('electrician');
      if (scen === 'owner_overdraft' && age === 24 && !s.player.home.owned) {
        s.player.home = { ...s.player.home, name: 'Flat', owned: true, value: Math.round(120000 * (col / 17000)), furniture: s.player.home.furniture };
        s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'flat' } };
      }
      if (scen === 'owner_overdraft' && age >= 45 && s.player.jobId && !s.player.retired) c.h.setJob(null);
      if (scen === 'hopper' && age >= 22 && age < 60 && !s.player.retired) {
        if (s.player.jobId) {
          jobYears++;
          if (jobYears >= 5) {
            c.h.setJob(null);
            jobYears = 0;
            outUntil = age + 2 + (seed % 2);
          }
        } else if (age >= outUntil) run('job_search');
      }
      // dynasty mode: a family line needs an heir; a childless adult of 30 adopts one (same rule before and after)
      if (gens > 1 && age >= 30 && age <= 50 && !c.h.relatives('child').length) c.h.addRelation(c.h.newPerson({ age: 0, lastName: s.player.lastName }), 'child', 80);
      if (s.player.stats.health < 40) run('doctor');
      const acts = activitiesFor(s.enabledPacks).filter((a) => !a.id.startsWith('sb_') && !a.id.startsWith('boss_') && a.id !== 'job_search');
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
      if (s.dead) break;
      if (gens > 1 && g < gens && age >= 65 && torchHeirs(s).length) {
        passTorch(s, bot.pick(torchHeirs(s)).person.id);
        break;
      }
      ageUp(s);
      settle();
      if (s.dead) break;
      const p = s.player;
      const a = playerAge(s);
      if (a < 18) continue;
      const worth = p.money + homeEquity(p.home) + packNetWorth(s);
      r.minWorth = Math.min(r.minWorth, Math.round(worth / wf));
      if (p.money < 0) r.negCash++;
      if (worth < 0) {
        r.negWorth++;
        if (negSince === null) negSince = a;
      } else if (negSince !== null) {
        r.recover.push(a - negSince);
        negSince = null;
      }
      const b = (p.ext?.engine as { budget?: { pay: number; support: number; cost: number; year: number } } | undefined)?.budget;
      const income = b && b.year === s.year ? b.pay + b.support : 0;
      const unsecured = -p.money - homeEquity(p.home) - Math.max(0, packNetWorth(s));
      if (unsecured > Math.max(col, 2 * income)) r.insolvent++;
      if (a < 65 && b && b.year === s.year && p.jailYears === 0 && !p.school) {
        if (!b.pay) {
          jc += b.cost / col;
          jn++;
        } else {
          wc += b.cost / col;
          wn++;
        }
      }
      if (a === 65) r.owner65 = p.home.owned;
    }
    if (!s.dead) break;
    r.age = s.dead.age;
    r.worth = Math.round(s.dead.netWorth / wf);
    r.unrecovered = s.dead.netWorth < 0;
    r.joblessYears = jn;
    r.joblessCost = jn ? jc / jn : 0;
    r.workCost = wn ? wc / wn : 0;
    r.bankrupt = ((s.player.ext?.econ as { bankrupt?: number } | undefined)?.bankrupt ?? 0);
    rows.push(r);
    if (g === gens) break;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
  }
  return rows;
}

// ---------------------------------------------------------------- report
const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const share = (n: number, d: number) => `${Math.round((100 * n) / Math.max(1, d))}%`;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const k = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}K` : `${Math.round(n)}`);

export function table(rows: Row[], title: string): string {
  const out = [`## ${title}`, '', '| scenario | lives | neg cash (any / mean yrs) | neg worth (any / mean yrs) | insolvent (any / mean yrs) | bankrupt | recovery yrs (median / p90) | ended negative | jobless cost/col | working cost/col | owner at 65 | worth at death median [p10/p90] USD |', '|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const sc of ALL) {
    const r = rows.filter((x) => x.scen === sc);
    if (!r.length) continue;
    const rec = r.flatMap((x) => x.recover);
    const jl = r.filter((x) => x.joblessYears > 0);
    out.push(
      `| ${sc} | ${r.length} | ${share(r.filter((x) => x.negCash > 0).length, r.length)} / ${mean(r.map((x) => x.negCash)).toFixed(1)} | ${share(r.filter((x) => x.negWorth > 0).length, r.length)} / ${mean(r.map((x) => x.negWorth)).toFixed(1)} | ${share(r.filter((x) => x.insolvent > 0).length, r.length)} / ${mean(r.map((x) => x.insolvent)).toFixed(1)} | ${share(r.filter((x) => x.bankrupt > 0).length, r.length)} | ${rec.length ? `${pct(rec, 0.5)} / ${pct(rec, 0.9)}` : '-'} | ${share(r.filter((x) => x.unrecovered).length, r.length)} | ${jl.length ? mean(jl.map((x) => x.joblessCost)).toFixed(2) : '-'} | ${mean(r.filter((x) => x.workCost > 0).map((x) => x.workCost)).toFixed(2)} | ${share(r.filter((x) => x.owner65).length, r.length)} | ${k(pct(r.map((x) => x.worth), 0.5))} [${k(pct(r.map((x) => x.worth), 0.1))} / ${k(pct(r.map((x) => x.worth), 0.9))}] |`,
    );
  }
  return out.join('\n');
}

{
  const mode = process.argv[2] ?? 'life';
  const n = Number(process.argv[3] ?? (mode === 'life' ? 40 : 6));
  const outFile = process.argv[4];
  const gens = mode === 'dynasty' ? Number(process.argv[5] ?? 10) : 1;
  const rows: Row[] = [];
  for (const sc of SCENS)
    for (let seed = 1; seed <= n; seed++) {
      if (seed % SHARD_N !== SHARD_I) continue;
      rows.push(...play(seed + (mode === 'dynasty' ? 5000 : 0), sc, gens));
    }
  if (outFile) writeFileSync(outFile, JSON.stringify(rows));
  if (mode === 'life') console.log(table(rows, `Lives (${n} per scenario)`));
  else {
    console.log(table(rows, `Dynasties, all generations (${n} families per scenario, ${gens} gens)`));
    const last = rows.filter((r) => r.gen === gens);
    const out = ['', `### Generation ${gens}`, '', '| scenario | families reaching | net debt at death | worth median USD |', '|---|---|---|---|'];
    for (const sc of SCENS) {
      const r = last.filter((x) => x.scen === sc);
      out.push(`| ${sc} | ${r.length} | ${r.filter((x) => x.worth < 0).length} | ${k(pct(r.map((x) => x.worth), 0.5))} |`);
    }
    console.log(out.join('\n'));
  }
}
