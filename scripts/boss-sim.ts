/**
 * Boss pack balance (playtest round 4): plays lives with the Boss pack and prints net worth at death against a plain
 * career, plus how often companies go bust and how often founders die in debt.
 * Run: npx vite-node scripts/boss-sim.ts [lives per country]
 *
 * Strategies
 * - career: a job, a doctor when health < 40, one random non-business activity a year, random choices (no Boss pack).
 * - smart-tea / smart-app: founds a tea brand / tech startup at 22, works nights twice a year, hires when the team is
 *   at capacity and the company has cash, pays itself a dividend, takes investor money, sees a doctor when needed.
 * - random-boss: founds a random company at 22, then three random activities a year and random choices.
 */
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { companyOf, peekBoss, teamCapacity, INDUSTRIES } from '../src/content/boss/state';
import { wage } from '../src/content/base/util';
import { makeCtx } from '../src/engine/context';

type Strat = 'career' | 'smart-tea' | 'smart-app' | 'random-boss';
const STRATS: Strat[] = ['career', 'smart-tea', 'smart-app', 'random-boss'];
const N = Number(process.argv[2] ?? 60);
const boss: Profile = { entitlements: ['pack.boss'], settings: { themeId: 'evening', adultContent: false, sound: true } };
const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };

interface Out {
  worth: number;
  debt: boolean;
  bust: number;
  founded: boolean;
  exits: number;
  peak: number;
  cash: number;
  equity: number;
  divs: number;
}

function play(seed: number, country: string, strat: Strat): Out {
  const s: GameState = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed },
    strat === 'career' ? free : boss,
  );
  const bot: Rng = createRng(seed * 7919 + strat.length);
  const wf = getCountry(country).wageFactor;
  const want = strat === 'smart-tea' ? 'tea' : strat === 'smart-app' ? 'app' : null;
  const smart = strat.startsWith('smart');
  const prefer = (ev: string, ids: string[]): string | undefined => {
    if (ev === 'boss.found') return want ?? undefined;
    if (smart && ev === 'boss.investors') return ids.includes('accept') ? 'accept' : undefined;
    if (smart && ev === 'boss.crisis') return ids.includes('bailout') ? 'bailout' : 'loan';
    return undefined;
  };
  const settle = () => {
    let g = 0;
    while (s.pending && g++ < 8 && !s.dead) {
      const opts = s.pending.choices.filter((c) => !c.disabled);
      if (!opts.length) break;
      const p = prefer(s.pending.eventId, opts.map((o) => o.id));
      choose(s, p && opts.some((o) => o.id === p) ? p : bot.pick(opts).id);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending) return;
    if (!activitiesFor(s.enabledPacks).some((a) => a.id === id)) return;
    doActivity(s, id);
    settle();
  };
  const acts = () => activitiesFor(s.enabledPacks);
  let divs = 0;
  for (let y = 0; y < 130 && !s.dead; y++) {
    const age = s.year - s.player.birthYear;
    if (strat === 'career') {
      if (!s.player.jobId && age >= 18) run('job_search');
      if (s.player.stats.health < 40) run('doctor');
      const list = acts().filter((a) => !a.id.startsWith('sb_') && !a.id.startsWith('boss_'));
      if (list.length && !s.pending) run(bot.pick(list).id);
    } else {
      if (age >= 22 && !companyOf(s.player)) run('boss_found');
      const comp = companyOf(s.player);
      if (smart) {
        if (comp) {
          run('boss_grind');
          run('boss_grind');
          const c = makeCtx(s);
          const cap = teamCapacity(comp.employees) * wage(c, INDUSTRIES[comp.industry].revPerHead);
          if (comp.revenue > cap * 0.9 && comp.cash >= 0) run('boss_hire');
          if (comp.cash > 0) {
            const m = s.player.money;
            run('boss_dividend');
            divs += s.player.money - m;
          }
          run('boss_pitch');
        }
        if (s.player.stats.health < 40) run('doctor');
        const list = acts().filter((a) => !a.id.startsWith('sb_') && !a.id.startsWith('boss_'));
        if (list.length && !s.pending) run(bot.pick(list).id);
      } else {
        for (let i = 0; i < 3; i++) {
          const list = acts();
          if (list.length && !s.pending && !s.dead) run(bot.pick(list).id);
        }
      }
    }
    if (s.dead) break;
    ageUp(s);
    settle();
    const cc = companyOf(s.player);
    if (process.env.TRACE && seed === Number(process.env.TRACE) && cc && age % 5 === 0)
      console.log(`${strat} ${country} age ${age} rev ${k(cc.revenue / wf)} staff ${cc.employees} profit ${k(cc.lastProfit / wf)} cash ${k(cc.cash / wf)} val ${k(cc.valuation / wf)} own ${cc.ownership.toFixed(2)} money ${k(s.player.money / wf)} stage ${cc.stage}`);
  }
  const b = peekBoss(s.player);
  return {
    worth: (s.dead?.netWorth ?? s.player.money) / wf,
    debt: (s.dead?.netWorth ?? 0) < 0,
    bust: b?.bankruptcies ?? 0,
    founded: !!b,
    exits: b?.exits ?? 0,
    peak: (b?.peakValuation ?? 0) / wf,
    cash: s.player.money / wf,
    equity: ((s.dead?.netWorth ?? s.player.money) - s.player.money) / wf,
    divs: divs / wf,
  };
}

// tuning knobs for trying values without editing the pack: MKT=0.5 OVH=0.05 GR=0.8 MULT=0.8
for (const ind of Object.values(INDUSTRIES)) {
  ind.market *= Number(process.env.MKT ?? 1);
  ind.overhead += Number(process.env.OVH ?? 0);
  ind.growth *= Number(process.env.GR ?? 1);
  ind.multiple *= Number(process.env.MULT ?? 1);
}
const only = process.env.ONLY?.split(',');
const pct = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))];
const k = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}K` : `${Math.round(n)}`);
const share = (xs: boolean[]) => `${Math.round((100 * xs.filter(Boolean).length) / Math.max(1, xs.length))}%`;
console.log(`${N} lives per strategy and country (US, TR), money in US$`);
console.log('strategy | country | median worth | p10 | p90 | × career | went bust | died in debt | sold | med cash | med company+home | med dividends');
const base: Record<string, number> = {};
for (const strat of STRATS)
  for (const country of ['us', 'tr']) {
    if (only && strat !== 'career' && !only.includes(strat)) continue;
    const res: Out[] = [];
    for (let i = 0; i < N; i++) res.push(play(2000 + i, country, strat));
    const w = res.map((r) => r.worth);
    const med = pct(w, 0.5);
    if (strat === 'career') base[country] = med;
    console.log(
      [strat, country, `$${k(med)}`, `$${k(pct(w, 0.1))}`, `$${k(pct(w, 0.9))}`, `${(med / (base[country] || 1)).toFixed(1)}×`, share(res.map((r) => r.bust > 0)), share(res.map((r) => r.debt)), share(res.map((r) => r.exits > 0)), `$${k(pct(res.map((r) => r.cash), 0.5))}`, `$${k(pct(res.map((r) => r.equity), 0.5))}`, `$${k(pct(res.map((r) => r.divs), 0.5))}`].join(' | '),
    );
  }
