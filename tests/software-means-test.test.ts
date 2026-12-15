import { describe, expect, it } from 'vitest';
import { ageUp, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { benefitShare, companyIncome, yearBudget } from '../src/engine/economy';
import { getCountry } from '../src/engine/world';
import { swOf, type SwStartup } from '../src/content/base/software-state';
import type { GameState } from '../src/engine/types';

// 2026-12-14 dynasty-economy analysis: the software pilot's small business pays its profit to its owner every year,
// but the means test (economy.ts yearBudget) only knew the Boss pack's company, so a full-time founder without a job
// also drew "odd jobs and benefits" (col × 0.7 a year). The startup's last profit now counts like a Boss company's.

function founder(customers: number): GameState {
  const s = newGame({ firstName: 'Elif', lastName: 'Aydın', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 11 }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
  s.year = s.player.birthYear + 35;
  const p = s.player;
  p.school = null;
  p.education = 'university';
  makeCtx(s).h.setJob(null);
  p.money = 400_000;
  const st: SwStartup = { uid: 'x', idea: 0, name: 0, founded: s.year - 5, mode: 'full', customers, cash: 0, debt: 10, next: s.year + 5, peak: customers };
  swOf(p).startup = st;
  return s;
}
const benefits = (s: GameState) => yearBudget(s.player, s.year - s.player.birthYear, 0, false, 0).support;
const col = getCountry('tr').costOfLiving;

describe('software founder means test', () => {
  it('a profitable full-time business counts as income: no benefits on top of its payouts', () => {
    const s = founder(60);
    ageUp(s); // the business's year books its profit (software.ts) and pays it out
    const last = swOf(s.player).startup!.last!;
    expect(last).toBeGreaterThan(col * 0.7);
    expect(companyIncome(s.player)).toBe(last);
    expect(benefits(s)).toBe(0);
  });

  it('a business losing money leaves the benefits as they were', () => {
    const s = founder(2);
    ageUp(s);
    expect(swOf(s.player).startup!.last!).toBeLessThan(0);
    expect(companyIncome(s.player)).toBe(0);
    // Economy V2 (debt area): the benefit is benefitShare × the basics (TR, first year: 0.6), not a flat col × 0.7;
    // a full-time founder is not counted as jobless, so the first-year rate applies
    expect(benefits(s)).toBeCloseTo(col * benefitShare('tr', 0), 5);
  });

  it('an older save without the field reads as no income until the next year', () => {
    const s = founder(60);
    expect(swOf(s.player).startup!.last).toBeUndefined();
    expect(companyIncome(s.player)).toBe(0);
  });
});
