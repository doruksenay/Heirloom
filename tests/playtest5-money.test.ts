// Play test round 5 (2026-12-29), money and the Bank sheet: the parents' home has no rent, the budget counts the car,
// gross − tax = net above a million, a plan's saving is not income, a founder's own loan is not a gift to be paid off,
// a company sale names the till cash it pays out.
import { afterEach, describe, expect, it } from 'vitest';
import { ageUp, choose, lastYearMoney, newGame, openEvent, type YearMoney } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { yearBudget } from '../src/engine/economy';
import { yearSummary } from '../src/engine/money-story';
import { houseState } from '../src/engine/home';
import { getCountry } from '../src/engine/world';
import { findEvent } from '../src/content/registry';
import { newCarLoan, type Car } from '../src/content/base/street-cars';
import { OWN_LOAN } from '../src/content/boss';
import { DIVIDEND_TAX, SALE_KEEP, bossState, type Company } from '../src/content/boss/state';
import { setUiLang } from '../src/i18n/ui';
import { budgetRows } from '../src/ui/life-money';
import type { GameState, Lang } from '../src/engine/types';

const adult = (age: number, o: { tier?: 'parents' | 'flat'; job?: string | null; money?: number; seed?: number; lang?: Lang; packs?: string[] } = {}): GameState => {
  const lang = o.lang ?? 'tr';
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Ankara', seed: o.seed ?? 7 }, { entitlements: o.packs ?? [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
  const p = s.player;
  p.birthYear = s.year - age;
  p.education = 'highschool';
  p.school = null;
  p.jobId = o.job === undefined ? 'teacher' : o.job;
  p.money = o.money ?? 0;
  houseState(p).tier = o.tier ?? 'flat';
  setUiLang(lang);
  return s;
};
const settle = (s: GameState) => {
  for (let i = 0; i < 20 && s.pending; i++) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
};
const RATE = getCountry('tr').currency.rate;
const rowsOf = (s: GameState) => budgetRows(lastYearMoney(s.player)!, s.player, 'tr');
afterEach(() => setUiLang('en'));

describe("item 2: the parents' home has no rent", () => {
  for (const job of ['teacher', null])
    it(`from 26 the housing part is a household contribution, said once in the log (${job ?? 'no job'})`, () => {
      const s = adult(24, { tier: 'parents', job, money: 20_000 });
      const said: number[] = [];
      for (let age = 25; age <= 29; age++) {
        s.player.jobId = job;
        s.player.jailYears = 0;
        houseState(s.player).tier = 'parents';
        const from = s.player.log.length;
        ageUp(s);
        if (s.player.log.slice(from).some((l) => l.text.includes('katkı payı'))) said.push(age);
        const paid = lastYearMoney(s.player)!.lines!.rent;
        const st = cashStatements(s)[0].rows;
        expect(st.filter((r) => r.key === 'rent')).toEqual([]);
        expect(st.find((r) => r.label === 'Eve katkı payı')?.amount ?? 0).toBeCloseTo(-paid, -1);
        const labels = rowsOf(s).rows.flatMap((r) => [r.k, r.sub ?? '']);
        expect(labels.join(' ')).not.toMatch(/kira/i);
        expect(labels.includes('Eve katkı payı')).toBe(paid > 0);
        if (age >= 26) expect(paid).toBeGreaterThan(0);
        settle(s);
      }
      expect(said).toEqual([26]);
    });

  it('the amount is what a renter pays, and a rented flat still says rent', () => {
    const home = adult(26, { tier: 'parents' });
    const flat = adult(26, { tier: 'flat' });
    const [a, b] = [home, flat].map((s) => yearBudget(s.player, 26, 20_000, false, 0));
    expect(a.cost).toBe(b.cost);
    expect(a.lines).toEqual(b.lines);
    ageUp(flat);
    expect(cashStatements(flat)[0].rows.some((r) => r.label === 'Kira')).toBe(true);
    expect(flat.player.log.some((l) => l.text.includes('katkı payı'))).toBe(false);
  });
});

describe('item 3: the budget counts the car', () => {
  it('in a year with nothing but the yearly bills, "left for savings" is the change in cash', () => {
    const yearly = ['pay', 'support', 'living', 'kids', 'rent', 'lifestyle', 'wealth', 'interest', 'home', 'vehicle', 'loan'];
    let quiet = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const s = adult(34, { money: 8_000, seed });
      const car: Car = { tier: 1, boughtYear: s.year, madeYear: s.year, price: 9_000, value: 9_000, condition: 100, loan: newCarLoan(7_000, 'tr') };
      s.player.ext = { ...s.player.ext, car } as typeof s.player.ext;
      ageUp(s);
      const st = cashStatements(s)[0];
      if (st.rows.some((r) => !yearly.includes(r.key))) continue;
      quiet++;
      const { rows, total } = rowsOf(s);
      expect(rows.filter((r) => r.k === 'Araç giderleri')).toHaveLength(1);
      expect(rows.filter((r) => r.k === 'Araba kredisi taksiti')).toHaveLength(1);
      expect(Math.abs(total - (st.closing - st.opening)) * RATE).toBeLessThanOrEqual(rows.length * 500);
    }
    expect(quiet).toBeGreaterThan(2);
  });
});

describe('item 6: gross − tax = net above a million', () => {
  const year = (gross: number): YearMoney => ({ year: 2040, age: 40, gross, pay: gross * 0.75, support: 0, cost: 0, saved: 0, lines: { living: 0, kids: 0, rent: 0, instalment: 0, upkeep: 0, care: 0, lifestyle: 0, wealth: 0, interest: 0, plan: 0 } });
  /** "−₺1.079 bin" → 1079 (thousands). */
  const bin = (v: string) => {
    expect(v).toMatch(/^[−+]?₺[\d.]+ bin$/);
    return Number(v.replace(/[^\d]/g, ''));
  };

  it('₺1.079.200 gross reads ₺1.079 bin − ₺270 bin = ₺809 bin', () => {
    const s = adult(40);
    const { rows, total, amount } = budgetRows(year(1_079_200 / RATE), s.player, 'tr');
    expect(rows.filter((r) => !r.head).map((r) => r.v)).toEqual(['₺1.079 bin', '−₺270 bin', '₺809 bin']);
    expect(amount(total)).toBe('₺809 bin');
  });

  it('from 1 to 10 million the shown tax is right to a thousand and the rows add up', () => {
    const s = adult(40);
    for (let lira = 1_000_000; lira <= 10_000_000; lira += 123_457) {
      const [gross, tax, net] = budgetRows(year(lira / RATE), s.player, 'tr').rows.filter((r) => !r.head).map((r) => bin(r.v));
      expect(gross - tax).toBe(net);
      expect(Math.abs(tax * 1000 - lira * 0.25)).toBeLessThanOrEqual(1000);
    }
  });

  it('English too: $1,079K − $270K = $809K', () => {
    const s = adult(40, { lang: 'en' });
    s.player.countryId = 'us';
    const { rows } = budgetRows(year(1_079_200), s.player, 'en');
    expect(rows.filter((r) => !r.head).map((r) => r.v)).toEqual(['$1,079K', '−$270K', '$809K']);
  });
});

describe('item 7: a repayment plan saves money, it does not bring any in', () => {
  it('"came in" is the real income, and the saving lowers what went out', () => {
    const s = adult(40, { money: -20_000 });
    s.player.flags.debt_plan = s.year;
    ageUp(s);
    const st = cashStatements(s)[0];
    const plan = st.rows.find((r) => r.key === 'plan')!;
    expect(plan.amount).toBeGreaterThan(0);
    const y = yearSummary(st.rows);
    expect(y.totalIn).toBe(st.rows.filter((r) => r.amount > 0 && r.key !== 'plan').reduce((a, r) => a + r.amount, 0));
    expect(y.totalIn - y.totalOut).toBe(st.closing - st.opening);
    expect(y.reasons.map((r) => r.key)).not.toContain('plan');
    const { rows } = rowsOf(s);
    const i = rows.findIndex((r) => r.k === 'Ödeme planı tasarrufu');
    expect(i).toBeGreaterThan(rows.findIndex((r) => r.k === 'Gider'));
    expect(rows[i].tone).toBeUndefined();
    expect(rows[i].sub).toMatch(/hesabına giren para değil/);
  });
});

describe('item 8: the family does not pay off a founding loan by itself', () => {
  const helped = (own: boolean) => {
    let n = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'İzmir', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
      const year = () => {
        ageUp(s);
        for (let i = 0; i < 12 && s.pending; i++) choose(s, s.pending.choices.filter((c) => !c.disabled).pop()!.id);
      };
      for (let y = 0; y < 23 && !s.dead; y++) year();
      s.player.money = -4_000;
      if (own) s.player.flags[OWN_LOAN] = s.year;
      for (let y = 0; y < 3 && !s.dead; y++) year();
      n += s.player.eventCount?.['base.family_bailout'] ?? 0;
    }
    return n;
  };
  it('base.family_bailout opens for an ordinary debt, never for the founder’s own loan', () => {
    expect(helped(false)).toBeGreaterThan(0);
    expect(helped(true)).toBe(0);
  });

  it('one pushed to next year does not open either once the debt is a founding loan', () => {
    const def = findEvent('base.family_bailout')!.def;
    const s = adult(24, { money: -4_000 });
    for (const r of s.player.relations) r.closeness = 90;
    expect(def.when!(makeCtx(s))).toBe(true);
    s.player.flags[OWN_LOAN] = s.year;
    expect(def.when!(makeCtx(s))).toBe(false);
  });
});

describe('item 15: a company sale names the till cash it pays out', () => {
  const offer = (id: string, cash: number, lang: Lang) => {
    const s = adult(45, { packs: ['pack.boss'], lang });
    const comp: Company = { name: 'Leaf Republic', industry: 'tea', founded: s.year - 6, founderName: 'Ada', revenue: 40_000, cash, employees: 2, hype: 10, ownership: 0.5, stage: 'startup', valuation: 50_000, lastProfit: 4_000, gen: 2 };
    bossState(s.player).company = comp;
    openEvent(s, findEvent(id)!.def);
    return s;
  };
  const till = (cash: number) => `₺${Math.round(Math.round(cash * (1 - DIVIDEND_TAX) * 0.5) * RATE).toLocaleString('tr-TR')}`;

  for (const id of ['boss.sell', 'boss.family_offer'])
    it(`${id}: the offer says how much of the payout is the till`, () => {
      expect(offer(id, 20_000, 'tr').pending!.body).toContain(`Bunun içinde şirket kasasından gelen ${till(20_000)} de var.`);
      expect(offer(id, 20_000, 'en').pending!.body).toMatch(/That includes \S+ from the company’s cash\./);
      expect(offer(id, 0, 'tr').pending!.body).not.toContain('kasasından');
      expect(offer(id, -5_000, 'tr').pending!.body).not.toContain('kasasından');
    });

  it('boss.acquisition: the result says it, and the money paid is unchanged', () => {
    const s = offer('boss.acquisition', 20_000, 'tr');
    const price = Number(s.pending!.vars!.price);
    const before = s.player.money;
    choose(s, 'sell');
    expect(s.player.money - before).toBe(Math.round((price * SALE_KEEP + 20_000 * (1 - DIVIDEND_TAX)) * 0.5));
    expect(s.player.log.some((l) => l.text.includes(`şirket kasasından gelen ${till(20_000)} de var.`))).toBe(true);
  });
});
