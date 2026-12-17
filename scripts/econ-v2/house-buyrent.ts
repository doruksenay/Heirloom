/**
 * Economy V2.1 · task 6 (2026-12-17): buy vs rent, controlled engine test.
 *
 * One life per (job, strategy, seed, city, tier, style), played through the real engine from birth. At 24 the job is given
 * (education forced, given back if lost before 60). At 25 everybody gets the same starting capital (START_TL, a family
 * down payment) and moves into a rented home of the tier; then the strategy decides:
 *   rent    never buys
 *   m25     buys with a mortgage at 25 (or the first year after it when the bank lends)
 *   m30/m35 the same from 30 / 35
 *   cash    buys outright the first year the savings cover the price
 * Snapshots at 30, 35, 45, 55 (5/10/20/30 years after 25). Events are answered by a seeded bot, the same seed for every
 * strategy (paths are identical until the strategies part). No random activities, so the comparison is about housing.
 *
 * Runs on any tree that has homePurchaseQuote/moveTo (80c86b5, 9111d14, V2.1): fields that do not exist are read
 * defensively. One JSON line per life to OUT (appended; resumable by key).
 *
 * npx vite-node scripts/econ-v2/house-buyrent.ts OUT.jsonl
 * env: JOBS, STRATS, SEEDS (count), SEED0, CITIES, TIERS, STYLES, START_TL (default 650000), SHARD=i/n
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { ageUp, choose, doActivity, newGame, playerAge, setLifestyle } from '../../src/engine/game';
import { activitiesFor, allJobs } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';
import { getCountry } from '../../src/engine/world';
import { homeEquity, mortgagePayoff, type Lifestyle } from '../../src/engine/economy';
import { makeCtx } from '../../src/engine/context';
import { EDUCATION_RANK, JOB_MAJORS, majorOf, setMajor } from '../../src/engine/careers';
import { homePurchaseQuote, moveTo } from '../../src/content/base/activities-home';
import type { HomeTier } from '../../src/engine/home';

export const JOBS22 = ['barista', 'retail', 'miner', 'electrician', 'chef', 'police', 'nurse', 'teacher', 'designer', 'engineer', 'accountant', 'lawyer', 'doctor', 'journalist', 'artist', 'farmer', 'fisher', 'taxi', 'mechanic', 'firefighter', 'cabin_crew', 'architect'];
export const STRATS = ['rent', 'm25', 'm30', 'm35', 'cash'] as const;
type Strat = (typeof STRATS)[number];
const AGES = [30, 35, 45, 55];

const list = (k: string, d: string[]) => (process.env[k] ? process.env[k]!.split(',') : d);
const JOBS = list('JOBS', JOBS22);
const STR = list('STRATS', [...STRATS]) as Strat[];
const SEEDS = Number(process.env.SEEDS ?? 20);
const SEED0 = Number(process.env.SEED0 ?? 0);
const CITIES = list('CITIES', ['Mersin']);
const TIERS = list('TIERS', ['flat']) as HomeTier[];
const STYLES = list('STYLES', ['normal']) as Lifestyle[];
const START_TL = Number(process.env.START_TL ?? 650000);
const [SH_I, SH_N] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const OUT = process.argv[2];
const YEARSHIFT = process.env.YEARSHIFT === '1';

/** Moves a new game `off` years later: every year-valued field (…year / …Year, and the flags' year stamps). */
function shiftYears(s: GameState, off: number): void {
  if (!off) return;
  const walk = (o: unknown, flags: boolean): void => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (typeof v === 'number' && v > 1900 && v < 2300 && (flags || /year$/i.test(k))) (o as Record<string, number>)[k] = v + off;
      else if (v && typeof v === 'object') walk(v, k === 'flags');
    }
  };
  walk(s, false);
}

function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0x7fffffff;
}

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };

export interface Snap {
  age: number; cash: number; equity: number; value: number; payoff: number; owned: boolean; nw: number;
  /** cumulative since 25 (TL): */
  rent: number; basics: number; interestLoan: number; principal: number; upkeep: number; debtInt: number; lifestyle: number; wealth: number; pay: number; support: number;
  /** home value change while owned (TL, cumulative), purchase cost and sale proceeds */
  bought: number; boughtAge: number | null; cond: number | null; bAge: number | null; negCashYears: number; jobless: number; partner: boolean; kids: number;
}
export interface LifeRow { key: string; job: string; strat: Strat; seed: number; city: string; tier: string; style: string; snaps: Snap[]; ms: number }

export function playLife(job: string, strat: Strat, idx: number, city: string, tier: HomeTier, style: Lifestyle): LifeRow {
  const t0 = Date.now();
  const seed = hash(`house|${job}|${idx}`);
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city, seed }, free);
  // YEARSHIFT=1: each seed is born in another year (0-24 years later), so the strategies meet every phase of the
  // housing market (its national cycle is 16-24 years) instead of the one calendar every new game starts in
  if (YEARSHIFT) shiftYears(s, (idx * 5) % 25);
  const bot: Rng = createRng(hash(`bot|${seed}`));
  const TL = getCountry('tr').currency.rate;
  const ctx = () => makeCtx(s);
  const age = () => playerAge(s);
  const has = (id: string) => activitiesFor(s.enabledPacks).some((a) => a.id === id);
  const settle = () => {
    let n = 0;
    while (s.pending && !s.dead && n++ < 40) {
      const opts = s.pending.choices.filter((c) => !c.disabled);
      if (!opts.length) {
        s.pending = null;
        break;
      }
      const ids = opts.map((x) => x.id);
      // never sell or move the home through an event answer (the strategy decides housing); job board: none
      const safe = opts.filter((x) => !/sell|move|downsize/i.test(x.id));
      const pick = s.pending.eventId === 'base.retirement' && ids.includes('retire') ? 'retire' : bot.pick(safe.length ? safe : opts).id;
      choose(s, pick);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending || !has(id)) return;
    doActivity(s, id);
    settle();
  };
  const assign = () => {
    const p = s.player;
    const j = allJobs(s.enabledPacks).find((x) => x.id === job);
    if (!j) throw new Error(`no job ${job}`);
    if (EDUCATION_RANK[p.education] < EDUCATION_RANK[j.education]) p.education = j.education;
    if (p.school) p.school = null;
    const m = JOB_MAJORS[job]?.[0];
    if (m && majorOf(p) !== m) setMajor(ctx(), m);
    ctx().h.setJob(job);
  };
  const familyYear = () => {
    const a = age();
    if (a < 20 || a > 45 || s.player.jailYears > 0) return;
    const c = ctx();
    if (!c.h.partner()) return run('date');
    if (c.h.relatives('partner').length) run('propose');
    if (c.h.relatives('child').length < 2) run('baby');
  };
  const snaps: Snap[] = [];
  const cum = { rent: 0, basics: 0, interestLoan: 0, principal: 0, upkeep: 0, debtInt: 0, lifestyle: 0, wealth: 0, pay: 0, support: 0, negCash: 0, jobless: 0 };
  let bought = 0;
  let boughtAge: number | null = null;
  const wantBuy = (a: number) => strat !== 'rent' && !s.player.home.owned && (strat === 'cash' ? true : a >= Number(strat.slice(1)));
  const tryBuy = () => {
    const c = ctx();
    const q = homePurchaseQuote(c, tier);
    if (!q) return;
    if (strat === 'cash' && q.loan) return;
    moveTo(c, tier, 'buy');
    bought = q.price * TL;
    boughtAge = age();
  };
  for (let y = 0; y < 120 && !s.dead; y++) {
    const a = age();
    if (a > 55) break;
    setLifestyle(s, style);
    if (a >= 24 && a < 60 && s.player.jobId !== job) assign();
    if (a === 25) {
      s.player.money = Math.round(START_TL / TL);
      const c = ctx();
      if (!s.player.home.owned) moveTo(c, tier, 'rent');
    }
    if (a >= 25 && wantBuy(a) && !s.pending) tryBuy();
    familyYear();
    if (s.player.stats.health < 40) run('doctor');
    if (s.dead) break;
    ageUp(s);
    settle();
    if (s.dead) break;
    const na = age();
    if (na > 25) {
      const b = (s.player.ext?.engine as { budget?: { year: number; pay?: number; support?: number; lines?: Record<string, number>; loanSplit?: { interest: number; principal: number } } } | undefined)?.budget;
      if (b && b.year === s.year) {
        const l = b.lines ?? {};
        cum.rent += (l.rent ?? 0) * TL;
        cum.basics += ((l.rent ?? 0) + (l.living ?? 0) + (l.kids ?? 0)) * TL;
        cum.upkeep += (l.upkeep ?? 0) * TL;
        cum.debtInt += (l.interest ?? 0) * TL;
        cum.lifestyle += (l.lifestyle ?? 0) * TL;
        cum.wealth += (l.wealth ?? 0) * TL;
        cum.pay += (b.pay ?? 0) * TL;
        cum.support += (b.support ?? 0) * TL;
        if (b.loanSplit) {
          cum.interestLoan += b.loanSplit.interest * TL;
          cum.principal += b.loanSplit.principal * TL;
        } else if (l.instalment) cum.interestLoan += l.instalment * TL; // old trees: no split, all counted here
      }
      // rent above the baseline / tier upkeep paid by the housing pack (ledger 'home')
      const per = s.player.cashLedger?.find((x) => x.year === s.year) as { debits?: Record<string, number> } | undefined;
      const homeDebit = -(per?.debits?.home ?? 0) * TL;
      if (s.player.home.owned) cum.upkeep += homeDebit;
      else cum.rent += homeDebit;
      if (s.player.money < 0) cum.negCash++;
      if (!s.player.jobId) cum.jobless++;
    }
    if (AGES.includes(na)) {
      const p = s.player;
      const home = p.home as typeof p.home & { condition?: number; builtYear?: number };
      const c = ctx();
      snaps.push({
        age: na,
        cash: Math.round(p.money * TL),
        equity: Math.round(homeEquity(p.home) * TL),
        value: Math.round((p.home.owned ? p.home.value : 0) * TL),
        payoff: Math.round(mortgagePayoff(p.home.loan) * TL),
        owned: p.home.owned,
        nw: Math.round((p.money + homeEquity(p.home)) * TL),
        rent: Math.round(cum.rent), basics: Math.round(cum.basics), interestLoan: Math.round(cum.interestLoan), principal: Math.round(cum.principal), upkeep: Math.round(cum.upkeep),
        debtInt: Math.round(cum.debtInt), lifestyle: Math.round(cum.lifestyle), wealth: Math.round(cum.wealth), pay: Math.round(cum.pay), support: Math.round(cum.support),
        bought: Math.round(bought), boughtAge, cond: home.condition ?? null, bAge: home.builtYear !== undefined ? s.year - home.builtYear : null,
        negCashYears: cum.negCash, jobless: cum.jobless, partner: !!c.h.partner(), kids: c.h.relatives('child').length,
      });
    }
  }
  return { key: `${job}|${strat}|${idx}|${city}|${tier}|${style}`, job, strat, seed, city, tier, style, snaps, ms: Date.now() - t0 };
}

if (OUT) {
  const done = new Set<string>();
  if (existsSync(OUT)) for (const l of readFileSync(OUT, 'utf8').split('\n')) if (l.trim()) done.add(JSON.parse(l).key);
  let k = 0;
  for (let i = SEED0; i < SEED0 + SEEDS; i++)
    for (const job of JOBS)
      for (const city of CITIES)
        for (const tier of TIERS)
          for (const style of STYLES)
            for (const strat of STR) {
              if (k++ % SH_N !== SH_I) continue;
              const key = `${job}|${strat}|${i}|${city}|${tier}|${style}`;
              if (done.has(key)) continue;
              const row = playLife(job, strat, i, city, tier, style);
              appendFileSync(OUT, JSON.stringify(row) + '\n');
            }
}
