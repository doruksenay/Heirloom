/**
 * Balance sims (playtest round 2): plays many whole lives with a few bot strategies and prints the numbers the
 * difficulty targets are written in (docs/balance-targets.md). Run: npx vite-node scripts/balance-sim.ts [lives]
 *
 * Strategies
 * - idle: only "Age up"; random choices. The casual player on the bus.
 * - random: three random activities a year, random choices, a random relative interaction (tests/sim.test.ts).
 * - careful: the gym and a doctor every year, meditation when unhappy, a job, plus one random activity.
 * - neglect: never a Mind & Body activity, always the last (usually riskiest) choice, three other random activities.
 * - keeper: a job and a small business that is grown and never sold.
 * - flipper: a job and a small business that is started, run a year and sold, again and again (the old money loop).
 * - career: a job and nothing else on the side (round 3: the yardstick the business strategies are measured against).
 * - bizonly: a small business grown and kept, never a job (round 3: the "business and benefits" path).
 */
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { interact, interactionsFor } from '../src/engine/interactions';
import { getCountry } from '../src/engine/world';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };

type Strategy = 'idle' | 'random' | 'careful' | 'neglect' | 'keeper' | 'flipper' | 'career' | 'bizonly';
const STRATS: Strategy[] = ['idle', 'random', 'careful', 'neglect', 'keeper', 'flipper', 'career', 'bizonly'];

interface Out {
  age: number;
  worthUsd: number;
  frailYears: number;
  zeroHealthYears: number;
  maxLowMoodRun: number;
  recovered: boolean;
  fellFrail: boolean;
  debtAtDeath: boolean;
  jailed: boolean;
  saleUsd: number;
  depression: boolean;
}

function settle(s: GameState, bot: Rng, pickLast: boolean, prefer?: (id: string) => boolean, onChoose?: (ev: string, id: string) => void) {
  let guard = 0;
  while (s.pending && guard++ < 8) {
    const opts = s.pending.choices.filter((c) => !c.disabled);
    if (!opts.length) break;
    const pref = prefer ? opts.find((o) => prefer(o.id)) : undefined;
    const pick = pref ?? (pickLast ? opts[opts.length - 1] : bot.pick(opts));
    onChoose?.(s.pending.eventId, pick.id);
    choose(s, pick.id);
  }
}

function playLife(seed: number, strat: Strategy): Out {
  const country = seed % 2 ? 'tr' : 'us';
  const s = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed }, free);
  const bot = createRng(seed * 7919 + strat.length);
  const wf = getCountry(s.player.countryId).wageFactor;
  const out: Out = { age: 0, worthUsd: 0, frailYears: 0, zeroHealthYears: 0, maxLowMoodRun: 0, recovered: false, fellFrail: false, debtAtDeath: false, jailed: false, saleUsd: 0, depression: false };
  let moodRun = 0;
  const pickLast = strat === 'neglect';
  const acts = () => activitiesFor(s.enabledPacks);
  const run = (id: string, prefer?: (id: string) => boolean) => {
    if (s.dead || s.pending) return;
    const before = s.player.money;
    doActivity(s, id);
    settle(s, bot, pickLast, prefer, (ev, ch) => {
      if (ev === 'base.sb_close' && ch === 'sell') out.saleUsd += 0; // counted below from the money change
    });
    if (id === 'sb_close') out.saleUsd += Math.max(0, s.player.money - before) / wf;
  };
  for (let y = 0; y < 130 && !s.dead; y++) {
    const age = s.year - s.player.birthYear;
    const randomActs = (n: number, filter?: (g: string, id: string) => boolean) => {
      for (let i = 0; i < n && !s.dead; i++) {
        const list = acts().filter((a) => !filter || filter(a.group, a.id));
        if (!list.length) return;
        run(bot.pick(list).id);
      }
    };
    if (strat === 'random') {
      randomActs(3);
      const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
      if (rels.length && !s.pending && !s.dead) {
        const r = bot.pick(rels);
        const opts = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
        if (opts.length) interact(s, r.personId, bot.pick(opts).id);
        settle(s, bot, false);
      }
    } else if (strat === 'careful') {
      run('gym');
      run('doctor');
      if (s.player.stats.happiness < 45) run('meditate');
      if (!s.player.jobId && age >= 18) run('job_search');
      randomActs(1);
    } else if (strat === 'neglect') {
      randomActs(3, (g) => g !== 'Mind & Body');
    } else if (strat === 'career') {
      if (!s.player.jobId && age >= 18) run('job_search');
      if (s.player.stats.health < 40) run('doctor');
      randomActs(1, (_g, id) => !id.startsWith('sb_'));
    } else if (strat === 'keeper' || strat === 'flipper' || strat === 'bizonly') {
      if (strat !== 'bizonly' && !s.player.jobId && age >= 18) run('job_search');
      if (age >= 18) {
        run('sb_start', (id) => id === 'tutor' || id === 'stall');
        if (strat === 'keeper' || strat === 'bizonly') {
          run('sb_grow');
          run('sb_push');
        } else run('sb_close', (id) => id === 'sell');
      }
      if (s.player.stats.health < 40) run('doctor');
      randomActs(1, (_g, id) => strat !== 'bizonly' || (id !== 'job_search' && !id.startsWith('job')));
    }
    if (s.dead) break;
    ageUp(s);
    settle(s, bot, pickLast);
    if (s.dead) break;
    const st = s.player.stats;
    if (st.health < 20) {
      out.frailYears++;
      out.fellFrail = true;
    }
    if (out.fellFrail && st.health >= 30) out.recovered = true;
    if (st.health === 0) out.zeroHealthYears++;
    moodRun = st.happiness <= 10 ? moodRun + 1 : 0;
    out.maxLowMoodRun = Math.max(out.maxLowMoodRun, moodRun);
    if (s.player.jailYears > 0) out.jailed = true;
    const h = (s.player.ext as Record<string, any> | undefined)?.health;
    if (h?.conds?.some((x: { id: string }) => x.id === 'depression')) out.depression = true;
  }
  out.age = s.dead?.age ?? 130;
  out.worthUsd = (s.dead?.netWorth ?? s.player.money) / wf;
  out.debtAtDeath = (s.dead?.netWorth ?? 0) < 0;
  return out;
}

const pct = (xs: number[], q: number) => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const share = (xs: boolean[]) => `${Math.round((100 * xs.filter(Boolean).length) / Math.max(1, xs.length))}%`;
const k = (n: number) => (Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}K` : `${Math.round(n)}`);

const N = Number(process.argv[2] ?? 200);
const only = process.argv[3] as Strategy | undefined;
const rows: string[][] = [];
for (const strat of STRATS) {
  if (only && strat !== only) continue;
  const res: Out[] = [];
  for (let i = 0; i < N; i++) res.push(playLife(1000 + i, strat));
  const ages = res.map((r) => r.age);
  const worth = res.map((r) => r.worthUsd);
  const frail = res.filter((r) => r.fellFrail);
  rows.push([
    strat,
    `${pct(ages, 0.5)}`,
    `${pct(ages, 0.1)}–${pct(ages, 0.9)}`,
    share(res.map((r) => r.age < 40)),
    mean(res.map((r) => r.frailYears)).toFixed(1),
    `${Math.max(...res.map((r) => r.zeroHealthYears))}`,
    share(res.map((r) => r.zeroHealthYears >= 10)),
    share(res.map((r) => r.maxLowMoodRun >= 5)),
    frail.length ? share(frail.map((r) => r.recovered)) : '-',
    `$${k(pct(worth, 0.5))}`,
    `$${k(pct(worth, 0.1))}…$${k(pct(worth, 0.9))}`,
    share(res.map((r) => r.debtAtDeath)),
    share(res.map((r) => r.jailed)),
    share(res.map((r) => r.depression)),
    `$${k(mean(res.map((r) => r.saleUsd)))}`,
  ]);
}
const head = ['strategy', 'median age', 'p10–p90', 'die <40', 'yrs health<20', 'max yrs h=0', 'lives ≥10y h=0', 'mood≤10 ≥5y', 'frail→back≥30', 'median worth', 'p10…p90 worth', 'die in debt', 'jailed', 'depression', 'sales/life'];
console.log(`${N} lives per strategy (free packs, TR and US alternating), money in US$`);
console.log(head.join(' | '));
for (const r of rows) console.log(r.join(' | '));
