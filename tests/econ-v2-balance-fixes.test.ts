import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { BASE_JOBS, salaryFor } from '../src/engine/careers';
import { BIZ_KINDS, LOYALTY_MAX, demandIndex, yearPnl, type Tier } from '../src/engine/business';
import { OWNER_JOBS } from '../src/engine/income-groups';
import {
  COMPETITION,
  LUCK,
  PUSH_REP_TOP,
  SHOP,
  crowding,
  licensedOwner,
  luckOf,
  marketStep,
  ownerHours,
  pushRep,
  sideOnYear,
  type SideExt,
} from '../src/content/base/side-business';
import { forkCost, ownerFork } from '../src/content/base/shop-owner';
import { checkGame } from '../src/platform/save-guard';
import type { GameState } from '../src/engine/types';

// Economy V2 · balance fixes round 2 (denge-2, 2026-12-15). Root causes found with the TR matrix sim
// (scripts/econ-v2/sim.ts, fixbal-stats.py, fixbal-years.ts):
//  1. a doctor's / lawyer's practice kept 86% of every lira of sales against fixed bills of a fifth of an ordinary
//     year: break-even at 30% of the customers, never a loss year, 12–15 col a year after tax against a specialist's
//     salary of ≈8 col; an heir without the licence ran it full time for sixty years;
//  2. small businesses: extra hours (+3 name every year) settled the name at 88–97; with the regulars a settled shop
//     sold 30–40% above the data's ordinary year and a slump only shortened the queue (0.8% loss years).

const TL = 40;
const COL = getCountry('tr').costOfLiving;
const WF = getCountry('tr').wageFactor;

function life(age = 40, seed = 5): GameState {
  const s = newGame({ firstName: 'Ece', lastName: 'Kara', gender: 'female', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
  s.year = s.player.birthYear + age;
  s.player.school = null;
  s.pending = null;
  return s;
}
const practice = BIZ_KINDS.practice;
const job = (id: string) => BASE_JOBS.find((j) => j.id === id)!;
/** Result after tax at a volume (full-time owner, no interest), in years of cost of living. */
const resultAt = (t: Tier, v: number, scale = 1) => yearPnl({ tier: t, col: COL, scale, demand: v, capacity: 9, hours: 1 }).result / COL;
/** The volume at which the operating result crosses zero. */
function breakEven(t: Tier): number {
  let lo = 0;
  let hi = 3;
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (yearPnl({ tier: t, col: COL, demand: m, capacity: 9, hours: 1, taxRate: 0 }).operating < 0) lo = m;
    else hi = m;
  }
  return lo;
}
/** A settled shop's volume in an ordinary year: its name and regulars, and the market its competitors left it. */
const settledVolume = (rep: number, years = 10) => {
  const market = 1 - COMPETITION * crowding(rep, years);
  return demandIndex(practice, { rep, market, luck: 1, years });
};

describe('denge-2 §1 · the practice is a business with real risk, not a raise', () => {
  it('every size of practice has its fixed bills: break-even at half the customers or more (before: 0.30–0.42)', () => {
    for (const t of practice.tiers) expect(breakEven(t)).toBeGreaterThanOrEqual(0.5);
    // the sizes a doctor opens or grows into lose money in a slump (half to two thirds of the customers)
    for (const t of practice.tiers.slice(1)) {
      expect(breakEven(t)).toBeGreaterThan(0.62);
      expect(resultAt(t, 0.55)).toBeLessThan(0);
    }
  });

  it('a doctor’s settled practice pays moderately more than a specialist’s salary, never 2×', () => {
    const t = practice.tiers[OWNER_JOBS.doctor.tier];
    const v = settledVolume(64);
    expect(v).toBeGreaterThan(1);
    expect(v).toBeLessThan(1.25);
    const owner = resultAt(t, v);
    const specialist = salaryFor(job('doctor'), 2, WF, 10) / COL;
    expect(owner / specialist).toBeGreaterThan(1.05);
    expect(owner / specialist).toBeLessThan(1.5);
    // a slump year loses money (TR: hundreds of thousands of lira), a good year pays well above the salary
    expect(resultAt(t, v * 0.55) * COL * TL).toBeLessThan(-300_000);
    expect(resultAt(t, Math.min(t.capacity, v * 1.3))).toBeGreaterThan(1.5 * specialist);
  });

  it('a lawyer’s office (scale 0.85) against a partner’s salary: the same band', () => {
    const t = practice.tiers[OWNER_JOBS.lawyer.tier];
    const owner = resultAt(t, settledVolume(62), OWNER_JOBS.lawyer.scale);
    const partner = salaryFor(job('lawyer'), 2, WF, 10) / COL;
    expect(owner / partner).toBeGreaterThan(1.05);
    expect(owner / partner).toBeLessThan(1.5);
  });

  it('opening one takes capital: the fork shows the price, the till and a bad year that loses money', () => {
    const s = life(36);
    makeCtx(s).h.setJob('doctor');
    s.player.jobLevel = 2;
    s.player.jobYears = 6;
    (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
    s.player.money = 10 * COL;
    const c = makeCtx(s);
    const f = ownerFork(c)!;
    expect(f.own.kind).toBe('practice');
    const k = forkCost(c, f.own, 'doctor', 'open');
    // fit-out 6 col + till 2.5 col (TR ₺2.55M); the bank lends up to 70% of the fit-out, never the till
    expect(k.total).toBe(Math.round(6 * COL) + Math.round(2.5 * COL));
    expect(k.bad).toBeLessThan(0);
    expect(k.ordinary).toBeGreaterThan(0);
    s.player.money = 0;
    expect(forkCost(makeCtx(s), f.own, 'doctor', 'open').ok).toBe(false);
  });

  it('only the licence holder sees the patients: an heir who is not a doctor counts at most a manager’s hours', () => {
    const s = life(30);
    const b = ((s.player.ext ??= {}).side = { kind: 'practice', level: 2, since: s.year - 10, rep: 60, last: 0, job: 'doctor', cash: 0 } satisfies SideExt) as SideExt;
    // jobless heir: without the rule a full-time owner
    expect(licensedOwner(s.player, b)).toBe(false);
    expect(ownerHours(makeCtx(s), b)).toBe(SHOP.hours.job);
    // the heir becomes a doctor: their own practice, full time
    makeCtx(s).h.setJob('doctor');
    expect(licensedOwner(s.player, b)).toBe(true);
    expect(ownerHours(makeCtx(s), b)).toBe(SHOP.hours.full);
    // a retired doctor still practises part time
    s.player.retired = true;
    s.player.jobId = null;
    expect(licensedOwner(s.player, b)).toBe(true);
    expect(ownerHours(makeCtx(s), b)).toBe(SHOP.hours.retired);
    // a business that needs no licence is unchanged: a jobless owner of a bakery is full time
    const t = life(30, 6);
    const bakery = ((t.player.ext ??= {}).side = { kind: 'bakery', level: 2, since: t.year - 3, rep: 50, last: 0, job: 'baker' } satisfies SideExt) as SideExt;
    expect(licensedOwner(t.player, bakery)).toBe(true);
    expect(ownerHours(makeCtx(t), bakery)).toBe(SHOP.hours.full);
  });

  it('an unlicensed owner’s practice earns far less than the doctor’s own', () => {
    const s = life(30);
    const b = ((s.player.ext ??= {}).side = { kind: 'practice', level: 2, since: s.year - 10, rep: 60, last: 0, job: 'doctor', cash: 0 } satisfies SideExt) as SideExt;
    const t = practice.tiers[2];
    const hours = ownerHours(makeCtx(s), b);
    const v = settledVolume(60);
    const heir = yearPnl({ tier: t, col: COL, demand: v, capacity: Math.min(v, t.capacity * (t.staffShare + (1 - t.staffShare) * hours)), hours }).result;
    const doctor = yearPnl({ tier: t, col: COL, demand: v, capacity: t.capacity, hours: 1 }).result;
    expect(heir).toBeLessThan(doctor * 0.5);
  });
});

describe('denge-2 §2 · small businesses: a settled shop sees the table’s ordinary and bad years', () => {
  it('extra hours win name only while the name is small: +3 up to 50, nothing from PUSH_REP_TOP', () => {
    expect(pushRep(30)).toBe(3);
    expect(pushRep(50)).toBe(3);
    expect(pushRep(62.5)).toBe(1.5);
    expect(pushRep(PUSH_REP_TOP)).toBe(0);
    expect(pushRep(95)).toBe(0);
    // a full-time owner who pushes every year: the yearly drift (side-business.ts sideOnYear) settles below 75, not at 88+
    let rep = 50;
    for (let y = 0; y < 80; y++) rep = rep + (SHOP.repHome - rep) * SHOP.repPull + SHOP.presence + pushRep(rep);
    expect(rep).toBeGreaterThan(62);
    expect(rep).toBeLessThan(PUSH_REP_TOP);
  });

  it('competition answers success: the market drifts toward 1 − COMPETITION × the excess, slowly', () => {
    // a new shop at an ordinary name has no crowding: the bakery table's demand is the year's luck, to the lira
    expect(crowding(50, 0)).toBe(0);
    expect(marketStep(1, 0.5, crowding(50, 0))).toBe(1);
    expect(demandIndex(BIZ_KINDS.bakery, { rep: 50, market: 1, luck: 0.5 })).toBe(0.5);
    const excess = crowding(70, 10);
    expect(excess).toBeCloseTo(1.2 * (1 + LOYALTY_MAX) - 1, 6);
    // with the draw in the middle (no noise) the market walks to its target
    let m = 1;
    const path: number[] = [];
    for (let y = 0; y < 60; y++) path.push((m = marketStep(m, 0.5, excess)));
    expect(path[0]).toBeGreaterThan(0.95); // slow: a new name is rewarded for years
    expect(path[59]).toBeCloseTo(1 - COMPETITION * excess, 2);
    // the name still pays: a settled famous shop sells more than a settled ordinary one
    expect(settledVolume(70)).toBeGreaterThan(settledVolume(50));
  });

  it('the year’s luck: slumps about one year in eight at half to two thirds of the customers, mean near 1', () => {
    const xs = Array.from({ length: 10_000 }, (_, i) => luckOf((i + 0.5) / 10_000));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...xs)).toBeLessThanOrEqual(LUCK.hi + 0.2 + 1e-9);
    expect(xs.filter((x) => x <= 0.65).length / xs.length).toBeCloseTo(LUCK.slump, 2);
    const mean = xs.reduce((a, x) => a + x, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.98);
    expect(mean).toBeLessThan(1.01);
  });

  it('a settled bakery run full time over 150 years of real draws: some loss years, mostly profit, no forced closing', () => {
    const s = life(30, 21);
    const b = ((s.player.ext ??= {}).side = { kind: 'bakery', level: 2, since: s.year - 10, rep: 70, last: 0, cash: 1_000 * COL, market: 1, payout: 'keep' } satisfies SideExt) as SideExt;
    let loss = 0;
    let sum = 0;
    const years = 150;
    for (let y = 0; y < years; y++) {
      s.year++;
      s.player.birthYear++; // stays 30: the owner's hours do not change with age
      b.rep = 70;
      sideOnYear(makeCtx(s));
      const r = b.year!.pnl.result;
      if (r < 0) loss++;
      sum += r;
      expect(b.year!.state).toBe('ok'); // a deep till: losses eat the reserve, nothing is closed
    }
    expect(loss / years).toBeGreaterThan(0.05);
    expect(loss / years).toBeLessThan(0.3);
    expect(sum / years).toBeGreaterThan(0);
    // the market settled under 1 (competitors), not at the floor
    expect(b.market!).toBeGreaterThan(0.6);
    expect(b.market!).toBeLessThan(1.05);
  });

  it('the same seed books the same years (deterministic), and an old save with a famous shop loads and books', () => {
    const run = () => {
      const s = life(30, 33);
      (s.player.ext ??= {}).side = { kind: 'stall', level: 3, since: s.year - 20, rep: 95, last: 0 } as SideExt; // round-1 save: no till, no market
      const r = checkGame(JSON.parse(JSON.stringify(s)));
      if (!r.ok) throw new Error(r.problems.join(', '));
      const g = r.game;
      const out: number[] = [];
      for (let y = 0; y < 8; y++) {
        g.year++;
        g.player.birthYear++;
        sideOnYear(makeCtx(g));
        out.push((g.player.ext!.side as SideExt).year!.pnl.result, (g.player.ext!.side as SideExt).market!);
      }
      return out;
    };
    expect(run()).toEqual(run());
  });
});
