import { describe, expect, it } from 'vitest';
import { newGame, ageUp, choose } from '../src/engine/game';
import type { GameState, Profile } from '../src/engine/types';
import { familyNudge, withExport } from '../src/platform/web-alpha';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const game = (): GameState => newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed: 7 }, profile);
const play = (s: GameState, n: number) => {
  for (let i = 0; i < n && !s.dead; i++) {
    ageUp(s);
    while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
  }
};
const DAY = 86_400_000;
const t0 = Date.parse('2026-12-20T12:00:00Z');

describe('web alpha: family-file reminder', () => {
  it('waits until the family has some history, then asks once until a file is saved', () => {
    const g = game();
    expect(familyNudge(profile, g, t0)).toBeNull(); // a newborn: nothing to lose yet
    play(g, 12);
    expect(familyNudge(profile, g, t0)).toBe('first');
    const saved = withExport(profile, g, new Date(t0));
    expect(familyNudge(saved, g, t0 + DAY)).toBeNull();
  });

  it('asks again after a week of play, and at once on a new generation', () => {
    const g = game();
    play(g, 14);
    const saved = withExport(profile, g, new Date(t0));
    expect(familyNudge(saved, g, t0 + 8 * DAY)).toBeNull(); // a week passed but nothing new happened
    play(g, 2);
    expect(familyNudge(saved, g, t0 + 3 * DAY)).toBeNull();
    expect(familyNudge(saved, g, t0 + 8 * DAY)).toBe('week');
    g.dynasty.generation += 1;
    expect(familyNudge(saved, g, t0 + DAY)).toBe('newgen');
  });

  it('"Later" hides it for two days; no reminder for a Daily life or a finished family', () => {
    const g = game();
    play(g, 13);
    const later = { ...profile, familyNudgeSnoozed: new Date(t0).toISOString() };
    expect(familyNudge(later, g, t0 + DAY)).toBeNull();
    expect(familyNudge(later, g, t0 + 3 * DAY)).toBe('first');
    expect(familyNudge(profile, { ...g, dead: {} as GameState['dead'] }, t0)).toBeNull();
    expect(familyNudge(profile, null, t0)).toBeNull();
  });
});
