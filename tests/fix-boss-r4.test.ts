// Playtest round 4 (P1): the Boss pack made a smart founder 20-150 times richer than a career with almost no risk, and
// a bankruptcy left the founder's own money untouched. Doruk's target: about 3x a career for a well-run company, 2x
// for an ordinary one, a rare 10x, and real risk. scripts/boss-sim.ts measures the whole balance; these pin the rules.
import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { activitiesFor, findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { bossPack, guaranteeCall } from '../src/content/boss';
import { INDUSTRIES, RAISE_GAP, bossState, type Company } from '../src/content/boss/state';
import { companyIncome, yearBudget } from '../src/engine/economy';
import { getCountry } from '../src/engine/world';
import type { GameState, Profile } from '../src/engine/types';

const profile: Profile = { entitlements: ['pack.boss'], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } };
const start = (): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed: 7 }, profile);
  s.player.birthYear = s.year - 35;
  return s;
};
const give = (s: GameState, extra: Partial<Company> = {}): Company => {
  const comp: Company = { name: 'Leaf Republic', industry: 'tea', founded: s.year - 6, founderName: 'Ada', revenue: 400_000, cash: 50_000, employees: 2, hype: 10, ownership: 1, stage: 'startup', valuation: 500_000, lastProfit: 40_000, gen: 1, ...extra };
  bossState(s.player).company = comp;
  return comp;
};
const available = (s: GameState, id: string) => {
  const a = activitiesFor(s.enabledPacks).find((x) => x.id === id)!;
  return !a.available || a.available(makeCtx(s));
};

describe('Boss pack, round 4', () => {
  it('dividends come from profit, not from investor money', () => {
    const s = start();
    const comp = give(s, { cash: 1_000_000, lastProfit: -20_000 });
    expect(available(s, 'boss_dividend')).toBe(false);
    comp.lastProfit = 40_000;
    const before = s.player.money;
    doActivity(s, 'boss_dividend');
    expect(comp.cash).toBe(1_000_000 - 20_000);
    expect(s.player.money - before).toBeGreaterThan(0);
  });

  it('investors come at most once every few years', () => {
    const s = start();
    const comp = give(s, { raised: undefined });
    expect(available(s, 'boss_pitch')).toBe(true);
    comp.raised = s.year - 1;
    expect(available(s, 'boss_pitch')).toBe(false);
    comp.raised = s.year - RAISE_GAP;
    expect(available(s, 'boss_pitch')).toBe(true);
  });

  it('a bankruptcy without a personal guarantee leaves your own money alone', () => {
    const s = start();
    give(s, { cash: -300_000, guarantee: 0 }); // round 5: every company has the standard guarantee unless set to 0
    s.player.money = 20_000;
    openEvent(s, findEvent('boss.crisis')!.def);
    choose(s, 'close');
    expect(s.player.money).toBe(20_000);
    expect(bossState(s.player).company).toBeNull();
    expect(s.player.log.slice(-1)[0].text).toContain('debts end with it');
  });

  it('a guaranteed loan is called in when the company fails, up to the debt and never more than was signed', () => {
    const s = start();
    const comp = give(s, { cash: -300_000, guarantee: 50_000 });
    expect(guaranteeCall(comp)).toBe(50_000);
    expect(guaranteeCall({ ...comp, cash: -10_000 })).toBe(10_000);
    s.player.money = 20_000;
    openEvent(s, findEvent('boss.crisis')!.def);
    choose(s, 'close');
    expect(s.player.money).toBe(20_000 - 50_000);
    expect(s.player.log.slice(-3).some((l) => l.text.includes('the credit you had guaranteed'))).toBe(true);
  });

  it('a company deeper in debt than it is worth counts against the owner, but only up to the guarantee', () => {
    const s = start();
    const comp = give(s, { cash: -900_000, valuation: 100_000, guarantee: 0 });
    expect(bossPack.netWorth!(s)).toBe(0);
    comp.guarantee = 60_000;
    expect(bossPack.netWorth!(s)).toBe(-60_000);
  });

  it("a founder's profit counts against unemployment benefits", () => {
    const s = start();
    s.player.jobId = null;
    s.player.home.name = 'Flat';
    const col = getCountry('us').costOfLiving;
    const without = yearBudget(s.player, 35, 0, false, 0).support;
    give(s, { lastProfit: col, ownership: 1 });
    expect(companyIncome(s.player)).toBe(col);
    expect(yearBudget(s.player, 35, 0, false, 0).support).toBeLessThan(without);
    expect(yearBudget(s.player, 35, 0, false, 0).support).toBe(0);
  });

  it('every industry has a market one family can win and a sensible multiple', () => {
    for (const ind of Object.values(INDUSTRIES)) {
      expect(ind.market).toBeLessThanOrEqual(12_000_000);
      expect(ind.multiple).toBeLessThanOrEqual(2.5);
    }
  });
});
