import { describe, expect, it } from 'vitest';
import { ageUp, newGame, settleSupport } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { changeCash, cashStatements } from '../src/engine/cash-ledger';
import { getCountry } from '../src/engine/world';
import { bookOwnerProfit, econOf } from '../src/engine/econ-status';
import { BASE_JOBS, salaryFor } from '../src/engine/careers';
import {
  HARDSHIP_BASICS, IN_WORK_FLOOR, MEANS_TAPER, NET_PAY, OWNER_DISCOUNT, benefitShare, homeEquity, mortgageBreakPayment, mortgagePayment, newMortgage,
  payMortgage, realizedHouseholdIncome, safetyNet, supportAt, yearBudget, type Budget,
} from '../src/engine/economy';
import { debtNudge, mortgageBreakDue } from '../src/content/base/debt-cascade';
import { instalmentSplit } from '../src/engine/money-story';
import { CASES, run } from '../scripts/econ-v2/household-scan';
import type { GameState } from '../src/engine/types';

// Economy V2 · household income reconciliation and benefits (Doruk 2026-12-15 12:52 items 1–5, shop brief §1, §3.5–3.6).
// Contract: /mnt/project-files/ekonomi-v2-2026-12-15/hane-geliri/SOZLESME.md. TL = game money × 40 (TR scale).
const TL = 40;
function fresh(country = 'tr', age = 35, seed = 3): GameState {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: country, city: country === 'tr' ? 'Mersin' : getCountry(country).cities[0], seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  s.year = s.player.birthYear + age;
  s.pending = null;
  const p = s.player;
  p.money = 0;
  p.jobId = null;
  p.school = null;
  p.home = { name: 'Kiralık daire', value: 0, owned: false, furniture: [] };
  return s;
}
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
const lifestyleSpendOf = (b: Budget) => b.lines!.lifestyle;
const transfers = (b: Budget) => b.support + (b.net ?? 0);
const supportRows = (s: GameState, year: number) =>
  cashStatements(s).find((x) => x.year === year)!.rows.filter((r) => r.key === 'support').reduce((a, r) => a + r.amount, 0);

describe('Economy V2 · household income: support, savings and business income in the same year', () => {
  it('shop brief budget test: Mersin, 35, single renter, 0 cash, 0 salary, last year profit ₺400,000: ₺360,000 cost and no extra support', () => {
    const s = fresh();
    (s.player.ext ??= {}).side = { kind: 'stall', since: s.year - 3, level: 0, rep: 50, last: 400_000 / TL };
    const b = yearBudget(s.player, 35, 0, false, 0);
    // old code (80c86b5): cost ₺360,000 and a ₺360,000 top-up on top of this year's profit; now the cost is the same,
    // the extra support is zero (a full-time owner draws no odd-jobs benefit, and the expected income covers the floor)
    expect(Math.round(b.cost * TL)).toBe(360_000);
    expect(b.support).toBe(0);
    expect(safetyNet(s.player, 35, b)).toBe(0);
  });

  it('a real year: ₺400,000 of usable income reaches the household in the year: the cash statement shows no support left for it', () => {
    const s = fresh();
    const y = s.year + 1;
    ageUp(s); // the budget of year y pays a provisional benefit (no income expected: last year had none)
    expect(s.year).toBe(y);
    const provisional = supportRows(s, y);
    expect(provisional).toBeGreaterThan(0);
    s.pending = null;
    changeCash(s, 400_000 / TL, 'companyDistribution'); // a business pays the household during the year
    expect(realizedHouseholdIncome(s.player, y).total).toBe(400_000 / TL);
    expect(settleSupport(s)).toBe(-provisional); // year-end true-up: clawed back
    expect(supportRows(s, y)).toBe(0);
    // next year's estimate is this year's realized income: no provisional support at all
    expect(econOf(s.player).mi).toEqual({ y, v: 400_000 / TL });
  });

  it('the reverse: a household that earned ₺400,000 last year and nothing this year gets the support at the end of the year', () => {
    const s = fresh();
    econOf(s.player).mi = { y: s.year, v: 400_000 / TL };
    const y = s.year + 1;
    ageUp(s);
    expect(supportRows(s, y)).toBe(0); // on the estimate, nothing
    s.pending = null;
    const d = settleSupport(s); // nothing came in: the benefit and the floor arrive with the true-up
    const basic = col(s);
    expect(d).toBeGreaterThan(0);
    expect(supportRows(s, y)).toBe(Math.round(Math.max(benefitShare('tr', 0) * basic, HARDSHIP_BASICS * basic)));
  });

  it('profitable last year, nothing to draw this year: the floor comes at the end of the year, the spending on the expected income does not', () => {
    const s = fresh();
    const p = s.player;
    (p.ext ??= {}).side = { kind: 'stall', since: s.year - 3, level: 0, rep: 50, last: 400_000 / TL };
    const b = yearBudget(p, 35, 0, false, 0, { year: s.year });
    expect(transfers(b)).toBe(0);
    econOf(p).mt = b.means;
    // this year's books: no profit, nothing drawn
    ((p.ext.side as { last: number }).last = 0), bookOwnerProfit(p, s.year, 0);
    const now = supportAt(b.means!, realizedHouseholdIncome(p, s.year).total);
    // the floor: the cut basics (₺240,000), not the ₺360,000 the household spent expecting the profit
    expect(Math.round(now.net * TL)).toBe(Math.round(HARDSHIP_BASICS * col(s) * TL));
    expect(Math.round((b.cost - now.net) * TL)).toBe(120_000); // what the year leaves in the red
  });

  it('every income counted once, in the year it arrives: profit kept in the business counts for the means test, not for cash', () => {
    const s = fresh();
    const p = s.player;
    const y = s.year;
    s.player.cashLedger = [{ year: y, countryId: 'tr', opening: 0, closing: 0, credits: {}, debits: {} }];
    changeCash(s, 1000, 'side');
    changeCash(s, 500, 'companyDistribution');
    changeCash(s, 300, 'rentIn');
    changeCash(s, 200, 'divIn');
    changeCash(s, 4000, 'assetSale'); // capital, not income
    changeCash(s, 700, 'familyLoanIn'); // a loan coming back: capital
    expect(realizedHouseholdIncome(p, y).total).toBe(2000);
    bookOwnerProfit(p, y, 1500); // the same profit that was drawn: not counted twice
    expect(realizedHouseholdIncome(p, y).total).toBe(2000);
    bookOwnerProfit(p, y, 3000); // 4500 of profit, 1500 drawn: the rest stays in the business, still income for the test
    expect(realizedHouseholdIncome(p, y).total).toBe(300 + 200 + 4500);
    expect(p.money).toBe(1000 + 500 + 300 + 200 + 4000 + 700);
  });
});

describe('Economy V2 · household income: Doruk 12:52', () => {
  it('İşsizlik yardımı konut kredisi anaparasını finanse etmesin (unemployment support never pays a home loan)', () => {
    for (const money of [-20_000, -3000, 0, 1500, 6000, 20_000]) {
      const s = fresh();
      const p = s.player;
      p.money = money;
      p.home = { name: 'Daire', value: 3_200_000 / TL, owned: true, furniture: [], loan: newMortgage(2_400_000 / TL, 35, 'tr') };
      const withLoan = yearBudget(p, 35, 0, false, 0);
      const instalment = withLoan.lines!.instalment;
      expect(instalment).toBeGreaterThan(0);
      // support + floor never more than the costs other than the instalment
      expect(transfers(withLoan)).toBeLessThanOrEqual(withLoan.cost - instalment + 1e-6);
      // and the same as for the same home with the same equity and no loan
      const equity = homeEquity(p.home);
      p.home = { name: 'Daire', value: equity, owned: true, furniture: [] };
      expect(transfers(withLoan)).toBeCloseTo(transfers(yearBudget(p, 35, 0, false, 0)), 6);
    }
  });

  it('a borrower out of work is offered a payment break: interest only for two years at most, ending with the first wage', () => {
    const s = fresh();
    const p = s.player;
    p.home = { name: 'Daire', value: 3_200_000 / TL, owned: true, furniture: [], loan: newMortgage(2_400_000 / TL, 35, 'tr') };
    p.money = -500;
    const c = makeCtx(s);
    expect(mortgageBreakDue(c)).toBe(true);
    expect(debtNudge(c, true)).toBe('base.mortgage_break');
    const loan = p.home.loan!;
    const full = mortgagePayment(p);
    loan.breakLeft = 2;
    loan.breakUsed = true;
    expect(mortgagePayment(p)).toBe(mortgageBreakPayment(loan));
    expect(mortgagePayment(p)).toBeLessThan(full);
    const before = { ...loan };
    payMortgage(p);
    expect(loan.yearsLeft).toBe(before.yearsLeft); // the principal waits a year
    expect(loan.balance).toBe(before.balance);
    expect(loan.breakLeft).toBe(1);
    expect(mortgageBreakDue(makeCtx(s))).toBe(false); // once a loan
    // Economy V2 integration (interface × household): the Bank sheet's instalment split during the break is all
    // interest and adds up to the instalment actually charged, in a real year (the budget record the UI reads)
    expect(instalmentSplit(loan, mortgagePayment(p))).toEqual({ total: mortgagePayment(p), interest: mortgagePayment(p), principal: 0 });
    const charged = mortgagePayment(p);
    ageUp(s);
    const budget = (p.ext?.engine as { budget?: { year: number; lines?: { instalment: number }; loanSplit?: { interest: number; principal: number } } } | undefined)?.budget;
    expect(budget?.year).toBe(s.year);
    expect(budget?.lines?.instalment).toBe(charged);
    expect(budget?.loanSplit).toEqual({ interest: charged, principal: 0 });
  });

  it('Çalışmaya devam etmek istifa etmekten ekonomik olarak dezavantajlı olmasın (every job, rung, household, home, savings, country)', () => {
    let n = 0;
    for (const country of ['tr', 'us', 'de', 'fr']) {
      const base = fresh(country);
      const cl = col(base);
      for (const job of BASE_JOBS.filter((j, i) => i % 3 === 0 && (!j.countries || j.countries.includes(country)))) {
        for (const level of [0, job.titles.length - 1]) {
          const gross = salaryFor(job, level, getCountry(country).wageFactor, 0);
          for (const [partner, kids] of [[false, 0], [true, 2], [false, 1]] as [boolean, number][])
            for (const home of ['renter', 'owner', 'mortgage'])
              for (const cash of [-3, -0.5, 0, 0.3, 2])
                for (const age of [30, 67])
                  for (const style of ['normal', 'lavish']) {
                    const one = (working: boolean) => {
                      const s = structuredClone(base);
                      const p = s.player;
                      p.money = cash * cl;
                      p.jobId = working ? job.id : null;
                      p.lastSalary = gross;
                      (p.ext ??= {}).engine = { lifestyle: style };
                      if (home !== 'renter') p.home = { name: 'Flat', value: 10 * cl, owned: true, furniture: [], ...(home === 'mortgage' && { loan: newMortgage(7.5 * cl, 40, country) }) };
                      const b = yearBudget(p, age, working ? gross : 0, partner, kids);
                      const net = safetyNet(p, age, b);
                      return { end: b.pay + b.support + net - b.cost, cash: b.pay + b.support + net };
                    };
                    const w = one(true);
                    const q = one(false);
                    n++;
                    expect(w.cash).toBeGreaterThanOrEqual(q.cash - 1e-6);
                    expect(w.end).toBeGreaterThanOrEqual(q.end - 1e-6);
                  }
        }
      }
    }
    expect(n).toBeGreaterThan(10_000);
  });

  it('IN_WORK_FLOOR no longer flattens low wages: a higher wage always leaves more, the lowest still ends at 1.05 × the basics', () => {
    const s = fresh();
    const cl = col(s);
    let last = -Infinity;
    for (let pay = 0.3; pay <= 1.6; pay += 0.05) {
      const b = yearBudget(s.player, 35, (pay * cl) / NET_PAY, false, 0);
      const cash = b.pay + b.support;
      expect(cash).toBeGreaterThan(last + (1 - MEANS_TAPER) * 0.05 * cl - 1e-6);
      last = cash;
    }
    const lowest = yearBudget(s.player, 35, (0.45 * cl) / NET_PAY, false, 0);
    expect((lowest.pay + lowest.support) / cl).toBeCloseTo(IN_WORK_FLOOR, 6);
    // a barista (1.08 × basics) and a pay of 0.9 × basics no longer end the year with the same money
    const a = yearBudget(s.player, 35, (0.9 * cl) / NET_PAY, false, 0);
    const b = yearBudget(s.player, 35, (1.08 * cl) / NET_PAY, false, 0);
    expect(b.pay + b.support - (a.pay + a.support)).toBeCloseTo(0.25 * 0.18 * cl, 6);
  });

  it('317.880 ve 317.920 TL başlangıç bakiyelerinde yardım uçurumu yok (mortgage: home ₺3,200,000, loan ₺2,400,000), ni 89.960 / 90.000 TL (renter)', () => {
    const mort = CASES.find((c) => c.id === 'mortgage_jobless')!;
    const rent = CASES.find((c) => c.id === 'renter_jobless')!;
    for (const [cs, a, b] of [[mort, 317_880, 317_920], [rent, 89_960, 90_000]] as const) {
      const lo = run(cs, a / TL);
      const hi = run(cs, b / TL);
      // ₺40 more at the start: a few hundred lira at most at the end after ten years of rounding and interest (before:
      // ₺317,880 and ₺89,960 apart), and never hundreds of thousands less support
      expect(Math.abs(hi.end - lo.end) * TL).toBeLessThanOrEqual(400);
      expect(Math.abs(hi.support + hi.net - (lo.support + lo.net)) * TL).toBeLessThanOrEqual(400);
    }
  });

  it('both sides of every V2 threshold are continuous (savings 0 and the cushion, debt, the floor, the asset test, the plan, pensions)', () => {
    for (const cs of CASES) {
      // the edges: zero, the savings cushion (1 col), the asset test (1 col of equity), a debt of 1 col, a few in between
      for (const x of [-7500, -3000, -1, 0, 1, 2250, 3000, 7500, 7947, 15_000]) {
        const lo = run(cs, x - 1, 6);
        const hi = run(cs, x + 1, 6);
        // 2 coins apart (₺80): within ₺400 after six years of rounding and interest
        expect(Math.abs(hi.end - lo.end), `${cs.id} at ${x * TL} TL`).toBeLessThanOrEqual(10);
        expect(Math.abs(hi.support + hi.net - (lo.support + lo.net)), `${cs.id} at ${x * TL} TL`).toBeLessThanOrEqual(10);
      }
    }
  });

  it('the asset test is continuous: home equity above one year of living costs reduces the floor coin for coin', () => {
    const s = fresh();
    const p = s.player;
    const cl = col(s);
    econOf(p).jobless = 3; // a long spell: the lower benefit leaves a gap the floor fills
    const floorAt = (equity: number) => {
      p.home = { name: 'Daire', value: equity, owned: true, furniture: [] };
      return safetyNet(p, 45, yearBudget(p, 45, 0, false, 0));
    };
    const full = floorAt(0.5 * cl);
    expect(full).toBeGreaterThan(0);
    expect(floorAt(cl - 1)).toBeCloseTo(full, -1);
    expect(floorAt(cl + 1)).toBeCloseTo(full - 1, -1);
    expect(floorAt(cl + 1000)).toBeCloseTo(full - 1000, -1);
  });

  it('İşletme kârı ile sosyal yardım birlikte istismar edilemesin: kept profit, side profit and a Boss company all count', () => {
    // 1) profit kept inside the business: no draw, but the booked owner profit claws the support back at the year end
    const s = fresh();
    const y = s.year + 1;
    ageUp(s);
    s.pending = null;
    const provisional = supportRows(s, y);
    expect(provisional).toBeGreaterThan(0);
    bookOwnerProfit(s.player, y, 400_000 / TL);
    settleSupport(s);
    expect(supportRows(s, y)).toBe(0);
    // 2) a wage plus a side business: the in-work top-up falls with the side profit (75%), the household keeps 25%
    const w = fresh();
    const cl = col(w);
    const gross = (0.8 * cl) / NET_PAY;
    w.player.jobId = 'barista';
    const none = yearBudget(w.player, 35, gross, false, 0, { income: 0 });
    const side = yearBudget(w.player, 35, gross, false, 0, { income: 0.2 * cl });
    expect(none.support - side.support).toBeCloseTo(MEANS_TAPER * 0.2 * cl, 6);
    // 3) a Boss company's profit counts for the means test though only dividends reach the account
    const b = fresh();
    (b.player.ext ??= {}).boss = { company: { lastProfit: cl, ownership: 1, cash: 0 } };
    expect(yearBudget(b.player, 35, 0, false, 0).support).toBe(0);
  });

  it('business losses, lifestyle and principal are not covered: a loss the household paid is not negative income', () => {
    const s = fresh();
    const y = s.year;
    s.player.cashLedger = [{ year: y, countryId: 'tr', opening: 0, closing: 0, credits: {}, debits: {} }];
    changeCash(s, -5000, 'side');
    bookOwnerProfit(s.player, y, -5000);
    expect(realizedHouseholdIncome(s.player, y).total).toBe(0);
    const b = yearBudget(s.player, 35, 0, false, 0, { income: 0 });
    // support and the floor together stay within the basics: the ₺200,000 loss is the household's
    expect(transfers(b)).toBeLessThanOrEqual(col(s) + 1e-6);
  });

  it('support tapers with income: each coin of income takes 75 kuruş of support, so more income always leaves more', () => {
    const s = fresh();
    const cl = col(s);
    let last = -Infinity;
    for (let i = 0; i <= 2 * cl; i += cl / 20) {
      const b = yearBudget(s.player, 35, 0, false, 0, { income: i });
      const cash = i + transfers(b);
      expect(cash).toBeGreaterThanOrEqual(last + 0.25 * (cl / 20) - 1e-6);
      last = cash;
    }
  });

  it('Ev sahipliği isteğe bağlı harcamaları otomatik %30 düşürmesin: the owner discount is on the basics only', () => {
    const s = fresh();
    const cl = col(s);
    s.player.money = 2 * cl;
    const gross = (3 * cl) / NET_PAY;
    const renter = yearBudget(s.player, 40, gross, false, 0);
    s.player.home = { name: 'Daire', value: 10 * cl, owned: true, furniture: [] };
    const owner = yearBudget(s.player, 40, gross, false, 0);
    const basics = (b: Budget) => b.lines!.living + b.lines!.kids + b.lines!.rent;
    expect(basics(owner)).toBeCloseTo(OWNER_DISCOUNT * basics(renter), 6);
    // the owner spends on lifestyle exactly what a renter with the same income and savings spends (before: 30% less);
    // the rent it no longer pays is saved
    expect(owner.lines!.lifestyle).toBeCloseTo(renter.lines!.lifestyle, 6);
    expect(owner.lines!.lifestyle).toBeGreaterThan(0);
    // with a home loan the instalment is its housing when it is more than the rent saved
    s.player.home.loan = newMortgage(8 * cl, 40, 'tr');
    const mortgaged = yearBudget(s.player, 40, gross, false, 0);
    expect(mortgaged.lines!.lifestyle).toBeCloseTo(lifestyleSpendOf(renter) - 0.85 * (mortgaged.lines!.instalment - (1 - OWNER_DISCOUNT) * cl), 6);
  });

  it('a self-employed owner with no savings: no odd-jobs benefit, but the last-resort floor', () => {
    const s = fresh();
    (s.player.ext ??= {}).side = { kind: 'stall', since: s.year - 3, level: 0, rep: 50, last: 0 };
    const b = yearBudget(s.player, 35, 0, false, 0);
    expect(b.support).toBe(0);
    expect(safetyNet(s.player, 35, b)).toBeCloseTo(HARDSHIP_BASICS * col(s), 6);
  });

  it('an old save without the new fields plays on: no means test record means no true-up', () => {
    const s = fresh();
    if (s.player.ext) delete (s.player.ext as Record<string, unknown>).econ;
    expect(settleSupport(s)).toBe(0);
    ageUp(s);
    expect(econOf(s.player).mt?.y).toBe(s.year);
  });
});
