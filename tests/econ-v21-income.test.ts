import { describe, expect, it } from 'vitest';
import { newGame, outsideIncome } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { changeCash } from '../src/engine/cash-ledger';
import { getCountry } from '../src/engine/world';
import { bookOwnerProfit, econOf, isInsolvent, trackEconYear } from '../src/engine/econ-status';
import {
  NET_PAY, canBorrow, creditIncome, debtInterest, realizedHouseholdIncome, unsecuredRate, usableIncome, usableOutside, yearBudget, type Budget,
} from '../src/engine/economy';
import { debtNudge, debtOf, insolventNow, yearIncome } from '../src/content/base/debt-cascade';
import { carLoanQuote } from '../src/content/base/street-cars';
import type { GameState } from '../src/engine/types';

// Economy V2.1 P0 (Doruk 2026-12-17, GPT audit of 9111d14): ONE definition of usable household income (economy.ts
// usableOutside / usableIncome). The income's source alone must never decide insolvency, interest, support or credit.
// TL = game money × 40 (TR scale); 1 TR year of living costs = ₺300,000.
const TL = 40;
const K600 = 600_000 / TL;

function fresh(seed = 3, age = 40): GameState {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: 'tr', city: 'Mersin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  s.year = s.player.birthYear + age;
  s.pending = null;
  const p = s.player;
  p.money = 0;
  p.jobId = null;
  p.school = null;
  p.relations = p.relations.filter((r) => r.kind !== 'partner' && r.kind !== 'spouse' && r.kind !== 'child');
  p.home = { name: 'Kiralık daire', value: 0, owned: false, furniture: [] };
  // this year's (empty) cash statement, as the yearly tick opens it
  p.cashLedger = [{ year: s.year, countryId: 'tr', opening: 0, closing: 0, credits: {}, debits: {} }];
  return s;
}
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
/** The year's budget record, as game.ts writes it after the budget. */
function record(s: GameState, b: Budget, gross: number): void {
  ((s.player.ext ??= {}).engine as Record<string, unknown> | undefined) ?? ((s.player.ext as Record<string, unknown>).engine = {});
  (s.player.ext!.engine as Record<string, unknown>).budget = { year: s.year, gross, pay: b.pay, support: b.support + (b.net ?? 0), cost: b.cost, saved: b.pay + b.support - b.cost, surplus: Math.round(b.surplus ?? 0) };
}
/** Both households of the A/B example: ₺600,000 a year usable, ₺600,000 owed, single renter, Mersin, 40. */
function pair(debt = K600) {
  // A: a salaried doctor, ₺600,000 take-home
  const a = fresh();
  const salary = K600 / NET_PAY;
  econOf(a.player).mi = { y: a.year - 1, v: 0 };
  const ba = yearBudget(a.player, 40, salary, false, 0, { year: a.year });
  // B: the same doctor in her own practice: no salary, the practice paid ₺600,000 home this year (and last year)
  const b = fresh();
  econOf(b.player).mi = { y: b.year - 1, v: K600 };
  changeCash(b, K600, 'companyDistribution');
  b.player.money = 0;
  const bb = yearBudget(b.player, 40, 0, false, 0, { year: b.year });
  a.player.money = -debt;
  b.player.money = -debt;
  // the budgets were taken with no debt; take them again in debt (what the tick does) and record them
  const ba2 = yearBudget(a.player, 40, salary, false, 0, { year: a.year });
  const bb2 = yearBudget(b.player, 40, 0, false, 0, { year: b.year });
  record(a, ba2, salary);
  record(b, bb2, 0);
  return { a, b, ba, bb, ba2, bb2, salary };
}

describe('V2.1 P0 · A/B: ₺600,000 as a salary or as the practice\'s payout, ₺600,000 owed', () => {
  it('same usable income, same insolvency verdict (before: B counted as income 0 and was insolvent)', () => {
    const { a, b } = pair();
    expect(Math.round(yearIncome(makeCtx(a)) * TL)).toBe(600_000);
    expect(Math.round(yearIncome(makeCtx(b)) * TL)).toBe(600_000);
    expect(insolventNow(makeCtx(a))).toBe(false);
    expect(insolventNow(makeCtx(b))).toBe(false);
    // the old count (wage + support) for B was 0, and with it the verdict was insolvent: the bug this fixes
    const d = debtOf(makeCtx(b));
    expect(isInsolvent(d.unsecured, d.interest, 0, col(b))).toBe(true);
  });

  it('same verdict when it really is too much: ₺1,500,000 owed is insolvent for both', () => {
    const { a, b } = pair(1_500_000 / TL);
    expect(insolventNow(makeCtx(a))).toBe(true);
    expect(insolventNow(makeCtx(b))).toBe(true);
  });

  it('same interest collected (debtInterest on the same surplus) and the same support (none)', () => {
    const { a, b, ba2 } = pair();
    // the practice's payout is booked before the budget (shop-owner.ts shopSchedule): when the budget runs, B's account
    // already holds it; both years opened ₺600,000 in debt (economy.ts preBudgetIncome reads the opening balance back)
    b.player.money = -K600 + K600;
    const bb2 = yearBudget(b.player, 40, 0, false, 0, { year: b.year });
    b.player.money = -K600;
    expect(Math.round(ba2.lines!.interest)).toBe(Math.round(bb2.lines!.interest));
    expect(ba2.lines!.interest).toBeGreaterThan(0);
    expect(Math.round(ba2.surplus!)).toBe(Math.round(bb2.surplus!));
    expect(ba2.support + (ba2.net ?? 0)).toBe(0);
    expect(bb2.support + (bb2.net ?? 0)).toBe(0);
    // the debt's terms the texts quote are the same too
    expect(Math.round(debtOf(makeCtx(a)).interest)).toBe(Math.round(debtOf(makeCtx(b)).interest));
  });

  it('same means-test income for next year\'s support (year-end, this year\'s books)', () => {
    const { a, b } = pair();
    expect(realizedHouseholdIncome(b.player, b.year).total).toBe(K600);
    // A's wage is in the means test through `pay`, not through the realized outside income
    expect(realizedHouseholdIncome(a.player, a.year).total).toBe(0);
  });

  it('no bankruptcy path for either over three years (insolvency counter stays 0, no bankrupt step)', () => {
    for (const k of ['a', 'b'] as const) {
      const s = pair()[k];
      const e = econOf(s.player);
      e.stage = 3;
      for (let i = 0; i < 3; i++) {
        trackEconYear(s.player, { year: s.year, age: 40, working: k === 'a', jobless: false, money: s.player.money, worth: s.player.money, insolvent: insolventNow(makeCtx(s)), col: col(s) });
        expect(e.insolvent ?? 0).toBe(0);
        expect(debtNudge(makeCtx(s), true)).not.toBe('base.debt_bankrupt');
      }
    }
  });

  it('same credit: a home loan and a car loan for ₺600,000 a year of usable income, salary or payout', () => {
    const { a, b, salary } = pair(0);
    const loan = 2_000_000 / TL;
    expect(canBorrow(40, salary, loan, 'tr')).toBe(true);
    expect(canBorrow(40, 0, loan, 'tr', creditIncome(b.player, b.year))).toBe(true);
    expect(canBorrow(40, 0, loan, 'tr', 0)).toBe(false); // the old test for B
    const price = 400_000 / TL;
    a.player.money = b.player.money = price;
    expect(carLoanQuote(a.player, price, salary).ok).toBe(true);
    expect(carLoanQuote(b.player, price, 0, creditIncome(b.player, b.year)).ok).toBe(true);
    expect(carLoanQuote(b.player, price, 0).ok).toBe(false);
  });
});

describe('V2.1 P0 · what counts as usable income', () => {
  it('company dividends, rent (less the let property\'s upkeep), fund dividends, freelance work all count', () => {
    const s = fresh();
    changeCash(s, 1000, 'companyDistribution');
    changeCash(s, 800, 'rentIn');
    changeCash(s, -200, 'propCost');
    changeCash(s, 300, 'divIn');
    changeCash(s, 400, 'work');
    changeCash(s, 100, 'creative');
    const u = usableOutside(s.player, s.year);
    expect(u).toEqual({ business: 1000, rent: 600, dividends: 300, work: 500, outside: 2400 });
    // the let property's loan instalment is a debt payment (like a home loan's), not a cut in income; the savings
    // warning sees it as a cash outflow
    changeCash(s, -250, 'propLoan');
    expect(usableOutside(s.player, s.year).outside).toBe(2400);
    expect(outsideIncome(s.player, s.year)).toBe(2150);
  });

  it('a pension counts (the budget\'s support), and a pensioner\'s rent on top', () => {
    const s = fresh(5, 70);
    s.player.retired = true;
    s.player.lastSalary = 30_000;
    const b = yearBudget(s.player, 70, 0, false, 0, { year: s.year });
    record(s, b, 0);
    changeCash(s, 500, 'rentIn');
    const u = usableIncome(s.player, s.year);
    expect(u.support).toBeGreaterThan(0.9 * col(s) * 0.5);
    expect(u.total).toBe(u.support + 500);
  });

  it('side business: the old round-1 side profit (side) and a shop\'s payout (companyDistribution) count once each; a side loss reduces it', () => {
    const s = fresh();
    changeCash(s, 700, 'side');
    changeCash(s, -200, 'side');
    expect(usableOutside(s.player, s.year).business).toBe(500);
    // a shop's payout: booked as companyDistribution, and side.paid is the same money: counted once
    const t = fresh();
    (t.player.ext ??= {}).side = { kind: 'stall', since: t.year - 3, level: 0, rep: 50, last: 900, paid: 900, paidY: t.year };
    changeCash(t, 900, 'companyDistribution');
    expect(usableOutside(t.player, t.year).business).toBe(900);
    // the owner's profit share of the same year is not added on top (means test: the larger of the two)
    bookOwnerProfit(t.player, t.year, 900);
    expect(realizedHouseholdIncome(t.player, t.year).total).toBe(900);
  });

  it('turnover is not income: a shop with big sales that paid nothing home brings no usable income', () => {
    const s = fresh();
    (s.player.ext ??= {}).side = { kind: 'stall', since: s.year - 3, level: 0, rep: 50, last: -100, paid: 0, paidY: s.year, year: { y: s.year, pnl: { revenue: 50_000, result: -100 } } };
    expect(usableOutside(s.player, s.year).business).toBe(0);
    expect(usableIncome(s.player, s.year).total).toBe(0);
  });

  it('profit kept in the business is not usable income (payment capacity), but still counts for the means test', () => {
    const s = fresh();
    changeCash(s, 1000, 'companyDistribution');
    bookOwnerProfit(s.player, s.year, 5000); // 5000 profit, 1000 paid home, 4000 kept in the till
    expect(usableOutside(s.player, s.year).business).toBe(1000);
    expect(realizedHouseholdIncome(s.player, s.year).total).toBe(5000);
  });

  it('loans in, inheritance, gifts, asset and company sales, family loans coming back, debt relief: never income', () => {
    const s = fresh();
    for (const k of ['loan', 'familyHelpLoan', 'inheritance', 'handover', 'family', 'assetSale', 'companySale', 'familyLoanIn', 'debtRelief', 'other'] as const) changeCash(s, 1000, k);
    changeCash(s, -500, 'companyDistribution'); // savings put into a company (a bail-out): capital, not negative income
    expect(usableOutside(s.player, s.year).outside).toBe(0);
    expect(realizedHouseholdIncome(s.player, s.year).total).toBe(0);
    expect(s.player.money).toBe(10 * 1000 - 500);
  });
});

describe('V2.1 P0 · timing (documented in economy.ts usableOutside)', () => {
  it('a shop or practice closes its books before the budget: this year\'s payout counts, a lean year\'s 0 too', () => {
    const s = fresh();
    s.player.cashLedger!.unshift({ year: s.year - 1, countryId: 'tr', opening: 0, closing: 0, credits: { companyDistribution: 900 }, debits: {} });
    expect(usableOutside(s.player, s.year).business).toBe(0);
  });
  it('a Boss company pays after the budget: until it does, last year\'s dividends stand for this year\'s', () => {
    const s = fresh();
    (s.player.ext ??= {}).boss = { company: { name: 'X', cash: 0, ownership: 1, lastProfit: 0 } };
    s.player.cashLedger!.unshift({ year: s.year - 1, countryId: 'tr', opening: 0, closing: 0, credits: { companyDistribution: 900, rentIn: 300 }, debits: {} });
    expect(usableOutside(s.player, s.year)).toMatchObject({ business: 900, rent: 300 });
    changeCash(s, 400, 'companyDistribution');
    expect(usableOutside(s.player, s.year).business).toBe(400);
    // the year-end true-up reads only this year's books
    expect(usableOutside(s.player, s.year, 'year')).toMatchObject({ business: 400, rent: 0 });
  });
  it('no statement at all (a save from before the cash ledger): the shop\'s last payout', () => {
    const s = fresh();
    delete s.player.cashLedger;
    (s.player.ext ??= {}).side = { kind: 'stall', since: s.year - 3, level: 0, rep: 50, last: 900, paid: 700 };
    expect(usableOutside(s.player, s.year).business).toBe(700);
  });
});

describe('V2.1 P0 · interest collection follows all usable income', () => {
  it('a renter with rent income and dividends pays the same interest as a salaried renter with the same income', () => {
    const a = fresh();
    const b = fresh();
    const inc = 450_000 / TL;
    changeCash(b, inc / 2, 'rentIn');
    changeCash(b, inc / 2, 'divIn');
    econOf(b.player).mi = { y: b.year - 1, v: inc };
    a.player.money = b.player.money = -900_000 / TL;
    const ba = yearBudget(a.player, 40, inc / NET_PAY, false, 0, { year: a.year });
    const bb = yearBudget(b.player, 40, 0, false, 0, { year: b.year });
    expect(Math.round(bb.lines!.interest)).toBe(Math.round(ba.lines!.interest));
    // and both below the full unsecured rate only by the collection cap, never by the source
    const full = debtInterest(a.player, true).unsecured * unsecuredRate('tr');
    expect(ba.lines!.interest).toBeLessThanOrEqual(full + 1);
  });
});

describe('V2.1 P0 · work income is signed', () => {
  it('a dry commission year lowers the usable income below the wage, never below zero in total', () => {
    const s = fresh();
    s.player.money = 0;
    const b = yearBudget(s.player, 40, 20_000, false, 0, { year: s.year });
    record(s, b, 20_000);
    changeCash(s, -3000, 'work');
    const u = usableIncome(s.player, s.year);
    expect(u.work).toBe(-3000);
    expect(u.total).toBe(Math.max(0, u.pay + u.support - 3000));
    expect(creditIncome(s.player, s.year)).toBe(0);
  });
});
