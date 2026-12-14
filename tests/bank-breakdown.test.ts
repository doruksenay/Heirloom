import { describe, expect, it } from 'vitest';
import { ageUp, choose, lastYearMoney, newGame } from '../src/engine/game';
import { yearBudget, newMortgage, bookYearLine, type BudgetLines } from '../src/engine/economy';
import { getCountry } from '../src/engine/world';
import { fmtShort, shownMoney } from '../src/ui/money';
import { TR_DAILY as UI_DAILY_TR } from '../src/i18n/ui-daily';
import type { GameState, Player, Profile } from '../src/engine/types';

// Money P0 (Doruk, 2026-12-11): the Bank sheet shows the yearly statement line by line. The lines are bookkeeping only:
// they must add up to the very cost the budget charges, for every kind of household.

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false } };
const adult = (countryId = 'us', age = 40): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId, city: countryId === 'tr' ? 'Mersin' : 'Denver', seed: 11 }, profile);
  s.player.birthYear = s.year - age;
  return s;
};
const sum = (l: BudgetLines) => Object.values(l).reduce((a, b) => a + b, 0);

describe('Bank sheet: yearly statement', () => {
  const cases: [string, (p: Player, col: number) => void, number, boolean, number][] = [
    ['renter, single, savings', (p, col) => (p.money = 2 * col), 60000, false, 0],
    ['renter with partner and two kids', (p) => (p.money = 1000), 60000, true, 2],
    ['owner with a loan', (p, col) => {
      p.money = col;
      p.home = { ...p.home, owned: true, value: 120000, loan: newMortgage(90000, 35, p.countryId) };
    }, 70000, true, 1],
    ['rich owner (wealth creep, both bands)', (p, col) => {
      p.money = 40 * col;
      p.home = { ...p.home, owned: true, value: 300000 };
    }, 150000, true, 0],
    ['in debt on a repayment plan', (p, col) => {
      p.money = -2 * col;
      p.flags.debt_plan = 2026;
    }, 30000, false, 1],
    ['pensioner at 78', (p, col) => {
      p.money = 3 * col;
      p.retired = true;
      p.lastSalary = 50000;
      p.birthYear -= 38;
    }, 0, false, 0],
  ];
  for (const [name, setup, salary, partner, kids] of cases)
    it(`the lines add up to the cost: ${name}`, () => {
      for (const country of ['us', 'tr']) {
        const s = adult(country);
        const col = getCountry(country).costOfLiving;
        setup(s.player, col);
        const age = s.year - s.player.birthYear;
        const b = yearBudget(s.player, age, salary * getCountry(country).wageFactor, partner, kids);
        expect(b.lines, name).toBeDefined();
        expect(sum(b.lines!)).toBeCloseTo(b.cost, 6);
        for (const [k, v] of Object.entries(b.lines!)) if (k !== 'plan') expect(v, `${name}/${k}`).toBeGreaterThanOrEqual(0);
        expect(b.lines!.lifestyle).toBeCloseTo(b.lifestyle ?? 0, 6);
        if (kids) expect(b.lines!.kids).toBeGreaterThan(0);
        if (s.player.home.loan) expect(b.lines!.instalment).toBeGreaterThan(0);
        if (!s.player.home.owned && b.lines!.living > 0) expect(b.lines!.rent).toBeGreaterThan(0);
        if (s.player.money > 15 * col) expect(b.lines!.wealth).toBeGreaterThan(0);
        if (s.player.flags.debt_plan) {
          expect(b.lines!.plan).toBeLessThan(0);
          expect(b.lines!.interest).toBeGreaterThan(0);
        }
      }
    });

  it('the yearly tick records the lines and the yearly extras of the packs', () => {
    const s = adult('tr', 30);
    s.player.money = 500_000;
    s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'villa' } };
    ageUp(s);
    let g = 0;
    while (s.pending && g++ < 10) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
    const b = lastYearMoney(s.player)!;
    expect(b.lines).toBeDefined();
    expect(b.extra?.home).toBeLessThan(0); // a rented villa costs more than the baseline rent
    expect(b.owned).toBe(false);
  });

  it('a yearly extra only lands on this year\'s record', () => {
    const s = adult('us');
    bookYearLine(s.player, s.year, 'side', 500); // no record yet: nothing happens
    expect(lastYearMoney(s.player)).toBeUndefined();
    ageUp(s);
    const b = lastYearMoney(s.player)!;
    const before = b.extra?.side ?? 0;
    bookYearLine(s.player, b.year - 1, 'side', 500);
    expect(b.extra?.side ?? 0).toBe(before);
    bookYearLine(s.player, b.year, 'side', 500);
    expect(b.extra?.side).toBe(before + 500);
  });

  it('every new line is translated', () => {
    for (const key of ['Income', 'Spending', 'Salary (net)', 'Housing', 'Children', 'Spending that grows with savings', 'Debt interest', 'Rent coming in', 'Small business profit', 'Property upkeep and tax'])
      expect(UI_DAILY_TR[key], key).toBeTruthy();
  });

  it('amounts are taken at the precision they are shown with (₺682 bin − ₺171 bin = ₺511 bin)', () => {
    for (const [country, lang] of [['tr', 'tr'], ['us', 'en'], ['de', 'en']] as const)
      for (const v of [123.4, 4_321, 12_345.6, 17_040, 99_999, 250_123, 1_234_567, 47_000_000]) {
        const n = shownMoney(v, country, lang);
        expect(fmtShort(n, country, lang), `${country} ${v}`).toBe(fmtShort(v, country, lang));
      }
    // the example from the review: gross 682 bin, net 511.x bin
    const gross = shownMoney(17_040, 'tr', 'tr');
    const net = shownMoney(17_040 * 0.75, 'tr', 'tr');
    expect(fmtShort(gross, 'tr', 'tr')).toBe('₺682 bin');
    expect(fmtShort(gross - net, 'tr', 'tr')).toBe('₺171 bin'); // was shown as ₺170 bin, which did not add up
    expect(fmtShort(net, 'tr', 'tr')).toBe('₺511 bin');
  });
});

