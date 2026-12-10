// Launch P0: an open question whose event an update removed (or renamed) locked the save: ageUp and every activity
// wait for s.pending, and choose() ignored the unknown event, so the family could never play on.
import { describe, expect, it } from 'vitest';
import { ageUp, choose, healPending, newGame, openEvent, refreshPacks } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Profile } from '../src/engine/types';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const game = (seed = 7): GameState => newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile);
const reload = (g: GameState): GameState => {
  const c = checkGame(JSON.parse(JSON.stringify(g)));
  if (!c.ok) throw new Error(c.problems.join(', '));
  refreshPacks(c.game, profile);
  return c.game;
};
const withQuestion = () => {
  const s = game();
  expect(openEvent(s, findEvent('hl.diagnosis')!.def)).toBe(true);
  return s;
};

describe('a pending event the game no longer knows', () => {
  it('is dropped when the save opens, and the year plays on', () => {
    const s = withQuestion();
    s.pending!.eventId = 'pack.removed.some_event';
    const back = reload(s);
    expect(back.pending).toBeNull();
    const year = back.year;
    ageUp(back);
    expect(back.year).toBe(year + 1);
  });

  it('is dropped by choose() too, if it got past the load', () => {
    const s = withQuestion();
    const first = s.pending!.choices[0].id;
    s.pending!.eventId = 'gone.event';
    choose(s, first);
    expect(s.pending).toBeNull();
  });

  it('loses only the choices an update removed, and keeps the question', () => {
    const s = withQuestion();
    const real = s.pending!.choices.length;
    s.pending!.choices.push({ id: 'removed_choice', label: 'Old choice', disabled: false });
    const back = reload(s);
    expect(back.pending?.eventId).toBe('hl.diagnosis');
    expect(back.pending?.choices.length).toBe(real);
    expect(back.pending?.choices.some((c) => c.id === 'removed_choice')).toBe(false);
  });

  it('is dropped when no choice can be taken any more', () => {
    const s = withQuestion();
    s.pending!.choices = s.pending!.choices.map((c) => ({ ...c, id: `old_${c.id}` }));
    expect(healPending(s)).toBe(true);
    expect(s.pending).toBeNull();
  });

  it('leaves a healthy question alone', () => {
    const s = withQuestion();
    const before = JSON.stringify(s.pending);
    expect(healPending(s)).toBe(false);
    expect(JSON.stringify(s.pending)).toBe(before);
    const back = reload(s);
    expect(JSON.stringify(back.pending)).toBe(before);
  });

  it('a damaged pending object is cleared by the save check', () => {
    const s = withQuestion();
    const raw = JSON.parse(JSON.stringify(s));
    raw.pending = { eventId: 'hl.diagnosis' }; // choices lost
    const c = checkGame(raw);
    expect(c.ok).toBe(true);
    if (c.ok) {
      expect(c.game.pending).toBeNull();
      expect(c.repaired).toContain('pending');
    }
  });
});
