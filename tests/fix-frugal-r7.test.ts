import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIFESTYLE_MOOD, ageUp, frugalMood, lastYearMoney, newGame, setLifestyle } from '../src/engine/game';
import type { Lifestyle } from '../src/engine/economy';
import { getCountry } from '../src/engine/world';
import type { GameState } from '../src/engine/types';
import { setUiLang, T } from '../src/i18n/ui';

// Playtest round 7 (S1-02): a frugal life has a price in happiness, and only when there is money to go without.

const col = getCountry('tr').costOfLiving;
const base = (jobId: string | null, money: number): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 11 },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  s.pending = null;
  s.player.birthYear = s.year - 40;
  s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'flat' } };
  s.player.jobId = jobId;
  s.player.jobLevel = jobId ? 2 : 0;
  s.player.money = money;
  s.player.stats.happiness = 55;
  return s;
};
/** One year from the same state on another lifestyle: happiness at the end and the year's lifestyle spending. */
const year = (from: GameState, level: Lifestyle) => {
  const s = structuredClone(from);
  setLifestyle(s, level);
  ageUp(s);
  return { hap: s.player.stats.happiness, spent: lastYearMoney(s.player)?.lifestyle ?? 0 };
};

describe('the price of a frugal life', () => {
  it('is nothing with little to spend, half from a tenth of the living costs, full from a fifth', () => {
    expect(frugalMood(0, col)).toBe(0);
    expect(frugalMood(col * 0.09, col)).toBe(0);
    expect(frugalMood(col * 0.12, col)).toBe(1);
    expect(frugalMood(col * 0.2, col)).toBe(LIFESTYLE_MOOD.frugal);
    expect(frugalMood(col * 5, col)).toBe(LIFESTYLE_MOOD.frugal);
  });

  it('a well-paid worker feels it in the year, somebody without an income does not', () => {
    const paid = base('teacher', 3 * col);
    const f = year(paid, 'frugal');
    expect(f.spent).toBeGreaterThan(col * 0.2);
    expect(year(paid, 'normal').hap - f.hap).toBe(LIFESTYLE_MOOD.frugal);
    const poor = base(null, 100);
    const g = year(poor, 'frugal');
    expect(g.spent).toBeLessThan(col * 0.1);
    expect(year(poor, 'normal').hap).toBe(g.hap);
  });

  it('the Bank says the price before the choice, in both languages', () => {
    const src = readFileSync('src/ui/screens/Life.tsx', 'utf8');
    const hint = /frugal: '(Frugal: [^']+)'/.exec(src)![1];
    expect(hint).toContain(`up to ${LIFESTYLE_MOOD.frugal} happiness a year`);
    setUiLang('tr');
    expect(T(hint)).toContain(`yılda ${LIFESTYLE_MOOD.frugal} puana kadar mutluluk`);
    setUiLang('en');
  });
});
