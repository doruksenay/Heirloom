// Career debt check (2026-12-09): about one in five career lives ended in debt, careful ones too. The causes that hit
// good play: a rented flat cost extra only after an event moved you into it, the low-wage top-up left nothing to save
// and did not cover care from 70, so a modest earner who kept working got poorer every year.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { homeTier } from '../src/engine/home';
import { IN_WORK_FLOOR, yearBudget } from '../src/engine/economy';
import { getCountry } from '../src/engine/world';
import type { Profile } from '../src/engine/types';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const adult = (age: number) => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed: 3 }, profile);
  const p = s.player;
  p.birthYear = s.year - age;
  p.home.name = 'Flat';
  p.money = 0;
  return p;
};

describe('career debt', () => {
  it('a rented flat is the baseline home; only bigger homes cost extra rent, and smaller ones save', () => {
    expect(homeTier('flat')!.rent).toBe(0);
    expect(homeTier('studio')!.rent).toBeLessThan(0);
    expect(homeTier('room')!.rent).toBeLessThan(homeTier('studio')!.rent);
    for (const t of ['farm', 'house', 'villa']) expect(homeTier(t)!.rent).toBeGreaterThan(0);
  });

  it('a full-time low wage leaves a little to save', () => {
    expect(IN_WORK_FLOOR).toBeGreaterThan(1);
    const p = adult(40);
    const col = getCountry(p.countryId).costOfLiving;
    const b = yearBudget(p, 40, col * 0.5, false, 0);
    expect(b.pay + b.support - b.cost).toBeGreaterThan(0);
  });

  it('the top-up of a low wage covers care after 70, so working on is never worse than the basics', () => {
    const p = adult(82);
    const col = getCountry(p.countryId).costOfLiving;
    const b = yearBudget(p, 82, col * 0.6, false, 0);
    expect(b.pay + b.support - b.cost).toBeGreaterThanOrEqual(0);
  });
});
