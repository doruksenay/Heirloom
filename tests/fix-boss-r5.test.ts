// Round 5 (screenshot test, P1): closing a company in the red wiped the bank's money for free, the emergency loan hid
// its terms, parents paid off the founding loan, the books were nowhere on screen, a sale left the company's cash to
// the buyer, and the CEO title outlived the company.
import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame, openEvent, parentsCover } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { OWN_LOAN, bookPanel, bossPack, creditLine, emergencyTerms } from '../src/content/boss';
import { CREDIT_LINE_YEARS, SALE_KEEP, DIVIDEND_TAX, bossState, saleShare, valuate, worthOf, type Company } from '../src/content/boss/state';
import { getCountry } from '../src/engine/world';
import type { GameState, Profile } from '../src/engine/types';

const profile = (language: 'en' | 'tr' = 'en'): Profile => ({ entitlements: ['pack.boss'], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const start = (age = 35, language: 'en' | 'tr' = 'en'): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed: 7 }, profile(language));
  s.player.birthYear = s.year - age;
  return s;
};
const give = (s: GameState, extra: Partial<Company> = {}): Company => {
  const comp: Company = { name: 'Leaf Republic', industry: 'tea', founded: s.year - 6, founderName: 'Ada', revenue: 400_000, cash: 50_000, employees: 2, hype: 10, ownership: 1, stage: 'startup', valuation: 500_000, lastProfit: 40_000, gen: 1, ...extra };
  bossState(s.player).company = comp;
  return comp;
};
const line = () => Math.round(CREDIT_LINE_YEARS * getCountry('us').costOfLiving);

describe('Boss pack, round 5', () => {
  it('closing a company in the red calls in the guarantee: no free way out', () => {
    const s = start();
    give(s, { cash: -2_000_000 }); // no guarantee set: an old save gets the standard credit line
    s.player.money = 0;
    openEvent(s, findEvent('boss.crisis')!.def);
    const close = s.pending!.choices.find((c) => c.id === 'close')!;
    expect(close.label).toContain('guaranteed');
    choose(s, 'close');
    expect(s.player.money).toBe(-line());
    expect(bossState(s.player).company).toBeNull();
    expect(s.player.log.slice(-3).some((l) => l.text.includes('wrote off'))).toBe(true);
  });

  it('the emergency loan shows the guarantee, the share the bank takes and that it may say no', () => {
    const s = start();
    const comp = give(s, { cash: -300_000 });
    const t = emergencyTerms(makeCtx(s), comp);
    openEvent(s, findEvent('boss.crisis')!.def);
    const loan = s.pending!.choices.find((c) => c.id === 'loan')!;
    expect(loan.label).toContain(String(Math.round(t.stake * 100)) + '%');
    expect(loan.label).toMatch(/may say no/);
    expect(s.pending!.body).toMatch(/signed for/);
  });

  it('a founding loan is the founder’s own debt: the parents do not pay it off', () => {
    const s = start(18); // at 18 the parents cover any overdraft
    s.player.money = -5_000;
    expect(parentsCover(makeCtx(s))).toBe(true);
    s.player.flags[OWN_LOAN] = s.year;
    expect(parentsCover(makeCtx(s))).toBe(false);
  });

  it('founding with a bank loan marks it, says who repays it, and sets the credit line guarantee', () => {
    const s = start(25);
    s.player.money = 0;
    openEvent(s, findEvent('boss.found')!.def);
    const tea = s.pending!.choices.find((x) => x.id === 'tea')!;
    expect(tea.label).toMatch(/you repay it/);
    choose(s, 'tea');
    expect(s.player.flags[OWN_LOAN]).toBeDefined();
    expect(bossState(s.player).company!.guarantee).toBe(creditLine(makeCtx(s)));
  });

  it('a sale pays out the company’s cash to the owner instead of leaving it to the buyer', () => {
    const price = 1_000_000;
    expect(saleShare(price, 1, 1_200_000)).toBe(Math.round(price * SALE_KEEP + 1_200_000 * (1 - DIVIDEND_TAX)));
    expect(saleShare(price, 0.5, -200_000)).toBe(Math.round((price * SALE_KEEP - 200_000) * 0.5));
    const s = start();
    const comp = give(s, { cash: 300_000 });
    comp.valuation = valuate(comp, s.year);
    expect(worthOf(comp)).toBe(comp.valuation + 300_000);
    expect(bossPack.netWorth!(s)).toBe(worthOf(comp));
  });

  it('the Business tab shows the books: sales, profit, cash, debt, guarantee, stake and health', () => {
    const s = start();
    give(s, { cash: -150_000, lastProfit: -60_000, guarantee: 90_000 });
    const panel = bookPanel(s)!;
    expect(panel.group).toBe('Business');
    const labels = panel.rows.map((r) => r.label);
    for (const l of ['Health', 'Sales a year', 'Last year, net', 'Cash', 'Owed to the bank', 'Your guarantee', 'Your 100%']) expect(labels).toContain(l);
    expect(panel.rows.find((r) => r.label === 'Health')!.tone).toBe('bad');
    expect(panel.note).toMatch(/would want/);
    expect(panel.title).toContain('2 employees'); // the founder is not counted as staff
  });

  it('after a bankruptcy the CEO title goes; an heir does not inherit the parent’s emergency guarantee', () => {
    const s = start();
    give(s, { cash: -300_000, guarantee: 10_000 });
    s.player.jobTitle = 'Founder & CEO of Leaf Republic';
    openEvent(s, findEvent('boss.crisis')!.def);
    choose(s, 'close');
    expect(s.player.jobTitle).toBeUndefined();
    ageUp(s);
    expect(s.player.jobTitle ?? '').not.toContain('CEO');

    const t = start();
    give(t, { guarantee: 5 * getCountry('us').costOfLiving });
    const heir = { ...t.player, ext: {}, flags: {} } as typeof t.player;
    bossPack.onInherit!(t.player, heir, t);
    expect(bossState(heir).company!.guarantee).toBe(line());
  });
});
