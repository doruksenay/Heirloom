import { describe, expect, it } from 'vitest';
import { choose, continueAsChild, doActivity, finishLife, newGame } from '../src/engine/game';
import { makeCtx, performanceOf } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { HARDSHIP_BASICS, NET_PAY, benefitShare, safetyNet, selfEmployed, yearBudget } from '../src/engine/economy';
import { salaryFor } from '../src/engine/careers';
import { allJobs } from '../src/content/registry';
import { businessWorth } from '../src/content/base/estate';
import {
  LOSING_EVERY,
  SHOP,
  closeOut,
  growCost,
  kitOf,
  luckOf,
  marketStep,
  ownerHours,
  saleValue,
  scaleBack,
  sideBiz,
  sideEvents,
  sideLosingDue,
  sideOnYear,
  yearBooks,
  type SideExt,
} from '../src/content/base/side-business';
import type { GameState, Lang, Person } from '../src/engine/types';

// Economy V2, shopkeeping (2026-12-15): a small business has books (customers, capacity from the owner's hours, stock,
// fixed bills, a manager for an absent owner, loan interest), its losses come out of the family's money, growth can be
// paid with an equipment loan, closing sells the kit second-hand and still pays the lease and the loan, and the
// business goes to the heir with its loan. See scripts/econ-v2/shop-sim.ts for the lives behind the numbers.

function fresh(country = 'tr', seed = 3, lang: Lang = 'tr', age = 35): GameState {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } },
  );
  s.year = s.player.birthYear + age;
  s.pending = null;
  return s;
}
const own = (s: GameState, b: Partial<SideExt> = {}): SideExt =>
  ((s.player.ext ??= {}).side = { kind: 'stall', since: s.year - 6, level: 0, rep: 50, last: 0, ...b } as SideExt) as SideExt;
const colOf = (s: GameState) => getCountry(s.player.countryId).costOfLiving;

describe('Economy V2 · shopkeeping', () => {
  it('a full-time owner serves more customers than one with a job, and earns more from the same shop', () => {
    const s = fresh();
    const b = own(s, { level: 2, rep: 60 });
    const c = makeCtx(s);
    expect(ownerHours(c, b)).toBe(SHOP.hours.full);
    const full = yearBooks(c, b, 1);
    s.player.jobId = 'retail';
    const c2 = makeCtx(s);
    expect(ownerHours(c2, b)).toBe(SHOP.hours.job);
    const evenings = yearBooks(c2, b, 1);
    expect(full.served).toBeGreaterThan(evenings.served);
    expect(full.sales).toBeGreaterThan(evenings.sales);
    expect(evenings.cover).toBeGreaterThan(0); // a manager stands in for the absent owner
    expect(full.cover).toBe(0);
    expect(full.profit).toBeGreaterThan(evenings.profit + 0.5 * colOf(s));
  });

  it('a successful full-time shop out-earns a median salaried worker; a small evening stall does not', () => {
    const s = fresh();
    const c = makeCtx(s);
    const top = yearBooks(c, own(s, { level: 3, rep: 80 }), 1);
    const job = allJobs(s.enabledPacks).find((j) => j.id === 'retail')!;
    const pay = salaryFor(job, 1, getCountry('tr').wageFactor, 10) * NET_PAY;
    expect(top.profit).toBeGreaterThan(pay);
    s.player.jobId = 'retail';
    const stall = yearBooks(makeCtx(s), own(s, { level: 0, rep: 50 }), 1);
    expect(stall.profit).toBeGreaterThan(0);
    expect(stall.profit).toBeLessThan(pay / 2);
  });

  it('a big shop with a fading name in a slump loses money; round 2: the loss comes out of the till, not the family account', () => {
    const s = fresh();
    s.player.money = 100_000;
    const b = own(s, { level: 3, rep: 30, market: 0.7, cash: 40_000, payout: 'keep' });
    const c = makeCtx(s);
    expect(yearBooks(c, b, 0.6).profit).toBeLessThan(0);
    // a whole slump year through the yearly hook (the draw decides the luck; force a slump with a low draw)
    (c.rng as { next: () => number }).next = () => 0.01;
    const before = s.player.money;
    sideOnYear(c);
    expect(b.last).toBeLessThan(0);
    expect(s.player.money).toBe(before);
    expect(b.cash).toBe(40_000 + b.last);
    expect(b.year?.pnl.result).toBe(b.last);
    expect(s.player.log.some((l) => /zarar/.test(l.text))).toBe(true);
  });

  it('the books add up, and the year luck and the market stay in their ranges', () => {
    const s = fresh('us');
    const b = own(s, { level: 1, rep: 55, loan: { left: 10_000, pay: 2_500 } });
    const k = yearBooks(makeCtx(s), b, 1.1);
    expect(Math.abs(k.sales - k.stock - k.fixed - k.cover - k.interest - (k.tax ?? 0) - k.profit)).toBeLessThanOrEqual(2);
    expect(k.interest).toBe(Math.round(10_000 * SHOP.loanRate));
    for (let u = 0; u < 1; u += 0.01) {
      expect(luckOf(u)).toBeGreaterThanOrEqual(0.35);
      expect(luckOf(u)).toBeLessThanOrEqual(1.5);
      expect(marketStep(1, u)).toBeGreaterThanOrEqual(0.85 - 1e-9);
      expect(marketStep(0.5, 0)).toBeGreaterThanOrEqual(0.5);
    }
    // the same shop is the same size in years of living costs in every country
    const t = fresh('tr');
    const kt = yearBooks(makeCtx(t), own(t, { level: 1, rep: 55, loan: { left: 0, pay: 0 } }), 1.1);
    const ku = yearBooks(makeCtx(s), { ...b, loan: undefined }, 1.1);
    expect(kt.profit / colOf(t)).toBeCloseTo(ku.profit / colOf(s), 2);
  });

  it('running a bigger business beside a full-time job costs job performance; a part-time job does not', () => {
    const s = fresh();
    s.player.jobId = 'retail';
    own(s, { level: 2, rep: 50 });
    const p0 = performanceOf(s.player);
    sideOnYear(makeCtx(s));
    expect(performanceOf(s.player)).toBe(p0 - 4);
    const t = fresh();
    t.player.jobId = 'newspaper';
    own(t, { level: 2, rep: 50 });
    const q0 = performanceOf(t.player);
    sideOnYear(makeCtx(t));
    expect(performanceOf(t.player)).toBe(q0);
  });

  // household income V2 (2026-12-15): the rule is "no odd-jobs benefit for a full-time owner, but the last-resort floor
  // when the savings are gone". The old expectation (70% of the living costs) predates the V2 benefit table (TR: 60%).
  it('a full-time owner is self-employed: no odd-jobs benefits, but the last-resort floor without savings stays (economy.ts hook)', () => {
    const s = fresh();
    s.player.money = 50_000;
    const col = colOf(s);
    const jobless = yearBudget(s.player, 35, 0, false, 0);
    expect(jobless.support).toBeCloseTo(col * benefitShare('tr', 0), 0);
    own(s, { last: 1000 });
    expect(selfEmployed(s.player)).toBe(true);
    expect(yearBudget(s.player, 35, 0, false, 0).support).toBe(0);
    expect(yearBudget(s.player, 35, 0, false, 0).net ?? 0).toBe(0); // savings first
    // no savings, a shop that earned nothing: the floor (the cut basics) is still there
    s.player.money = 0;
    own(s, { last: 0 });
    const broke = yearBudget(s.player, 35, 0, false, 0);
    expect(broke.support).toBe(0);
    expect(safetyNet(s.player, 35, broke)).toBeCloseTo(HARDSHIP_BASICS * col, 0);
    s.player.jobId = 'retail';
    expect(selfEmployed(s.player)).toBe(false);
  });

  it('growing takes an equipment loan when the savings fall short; the loan is paid off over the years', () => {
    const s = fresh('tr', 5);
    const b = own(s, { level: 1, rep: 90, last: 1000 });
    const c = makeCtx(s);
    const cost = growCost(c, b);
    s.player.money = Math.round(cost * 0.5);
    doActivity(s, 'sb_grow');
    const after = sideBiz(s.player)!;
    expect(after.loan?.left).toBe(Math.round(cost * SHOP.loanShare));
    expect(s.player.money).toBeLessThan(cost * 0.5);
    for (let i = 0; i < SHOP.loanYears; i++) {
      s.year++;
      sideOnYear(makeCtx(s));
    }
    expect(sideBiz(s.player)!.loan).toBeUndefined();
  });

  it('closing sells the kit second-hand and still pays the lease and the loan; it can cost money', () => {
    const s = fresh();
    s.player.money = 500_000;
    const col = colOf(s);
    const b = own(s, { level: 3, rep: 40, kit: 5 * col, loan: { left: 2 * col, pay: 0.5 * col } });
    const c = makeCtx(s);
    const x = closeOut(c, b);
    expect(x.resale).toBe(Math.round(5 * col * SHOP.resale));
    expect(x.lease).toBeGreaterThan(0);
    expect(x.net).toBe(x.resale + x.till - x.lease - x.loan - x.bills - x.family - x.partner);
    expect(x.net).toBeLessThan(0);
    doActivity(s, 'sb_close');
    const m = s.player.money;
    choose(s, 'close');
    expect(sideBiz(s.player)).toBeUndefined();
    expect(s.player.money).toBe(m + x.net);
  });

  it('a sale pays off the loan from the price; business worth is net of the loan and can be negative', () => {
    const s = fresh();
    s.player.money = 0;
    const col = colOf(s);
    const b = own(s, { level: 2, rep: 60, last: 0.8 * col, kit: 2 * col, loan: { left: 3 * col, pay: col } });
    const c = makeCtx(s);
    expect(businessWorth(s)).toBe(saleValue(c, b) - 3 * col);
    expect(businessWorth(s)).toBeLessThan(0);
    doActivity(s, 'sb_close');
    const price = Number(s.pending?.vars?.price ?? saleValue(c, b));
    choose(s, 'sell');
    expect(s.player.money).toBe(price - 3 * col);
  });

  it('scaling back one size sells that step kit and pays the bigger lease off', () => {
    const s = fresh();
    s.player.money = 100_000;
    const col = colOf(s);
    const b = own(s, { level: 2, rep: 40, kit: 2 * col });
    const x = scaleBack(makeCtx(s), b);
    expect(x.resale).toBeGreaterThan(0);
    expect(x.lease).toBeGreaterThan(0);
    doActivity(s, 'sb_close');
    choose(s, 'smaller');
    expect(sideBiz(s.player)!.level).toBe(1);
    expect(sideBiz(s.player)!.kit).toBeLessThan(2 * col);
  });

  it('two losing years in a row bring the "losing money" question, at most every few years, with the books in it', () => {
    const s = fresh();
    const b = own(s, { level: 2, last: -5000, prevLast: -3000, cash: 50_000 });
    // round 2: the year's books are done before the scheduled slot: the question reads this year and the one before
    const c0 = makeCtx(s);
    (c0.rng as { next: () => number }).next = () => 0.02;
    sideOnYear(c0);
    b.prevLast = -3000;
    const c = makeCtx(s);
    expect(b.last).toBeLessThan(0);
    expect(sideLosingDue(c)).toBe('base.sb_losing');
    s.player.eventLastAge['base.sb_losing'] = c.age - 1;
    expect(sideLosingDue(makeCtx(s))).toBeNull();
    s.player.eventLastAge['base.sb_losing'] = c.age - LOSING_EVERY;
    expect(sideLosingDue(makeCtx(s))).toBe('base.sb_losing');
    b.prevLast = 100;
    expect(sideLosingDue(makeCtx(s))).toBeNull();
    b.prevLast = -3000;
    const ev = sideEvents.find((e) => e.id === 'base.sb_losing')!;
    expect(ev.scheduled).toBe(true);
    expect(ev.when!(makeCtx(s))).toBe(true);
    const text = (ev.text as (c: unknown) => string)(makeCtx(s));
    expect(text).toMatch(/satış/);
    expect(text).toMatch(/Kasada/);
  });

  it('the business goes to an adult heir with its loan and a little less name; a child heir gets the price net of the loan', () => {
    const make = (heirAge: number) => {
      const s = fresh('us', 8, 'en', 75);
      const col = colOf(s);
      own(s, { kind: 'bakery', level: 2, rep: 60, since: s.year - 12, last: 0.8 * col, kit: 2 * col, loan: { left: 4 * col, pay: col } });
      const c = makeCtx(s);
      const heir: Person = c.h.newPerson({ age: heirAge, gender: 'male', lastName: 'Deniz' });
      c.h.addRelation(heir, 'child', 80);
      s.player.deathCause = 'old age';
      finishLife(s);
      return { s, heir, col };
    };
    const a = make(40);
    continueAsChild(a.s, a.heir.id);
    const got = sideBiz(a.s.player)!;
    expect(got.loan?.left).toBe(4 * a.col);
    // the regulars drift off with the first year's books (play test 2026-12-15 item 4: the estate is valued at the old name)
    expect(got.rep).toBe(60);
    expect(got.rep - (got.newBoss ?? 0)).toBe(52);
    expect(a.s.player.log.some((l) => /equipment loan/.test(l.text))).toBe(true);

    const k = make(9);
    const before = k.s.people[k.heir.id];
    expect(before).toBeTruthy();
    continueAsChild(k.s, k.heir.id);
    expect(sideBiz(k.s.player)).toBeUndefined();
    expect(k.s.player.log.some((l) => /did not cover its equipment loan/.test(l.text))).toBe(true);
  });

  it('an older save (no kit, books or market) plays on: the kit is read from the old prices', () => {
    const s = fresh('us');
    s.player.money = 0;
    const b = own(s, { level: 2, rep: 60, last: 9000 });
    const c = makeCtx(s);
    expect(kitOf(c, b)).toBe(Math.round((600 + 1800 + 3600) * 1)); // stall: start 600, growth 3 × 600 × (l + 1)
    sideOnYear(c);
    expect(b.kit).toBe(600 + 1800 + 3600);
    expect(typeof b.market).toBe('number');
    expect(b.year?.y).toBe(s.year);
    expect(b.cash).toBeGreaterThanOrEqual(0);
  });

  it('the yearly hook takes exactly one random draw (the stream does not shift with the business)', () => {
    const run = (withShop: boolean) => {
      const s = fresh('tr', 11);
      if (withShop) own(s, { level: 1 });
      else own(s, { level: 3, rep: 90 });
      const c = makeCtx(s);
      sideOnYear(c);
      return c.rng.next();
    };
    expect(run(true)).toBe(run(false));
  });
});
