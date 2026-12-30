import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { challengeLiveScore, continueAsChild, finishLife, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { CLIMB_USD, lifeStartWorth, scoreParts } from '../src/engine/challenge';
import { getCountry } from '../src/engine/world';
import { TR_CHALLENGE } from '../src/i18n/ui-challenge';
import type { GameState, Person } from '../src/engine/types';

// Playtest round 7: the 300 points of the Dynasty Challenge are for a life that starts under the threshold and ends over it.

const climb = CLIMB_USD * getCountry('tr').wageFactor;
const run = (): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 7, challenge: true },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  s.pending = null;
  return s;
};
/** Ends the life with this much cash and hands over to a grown child. */
const next = (s: GameState, cash: number): void => {
  s.player.birthYear = s.year - 70;
  const heir: Person = makeCtx(s).h.newPerson({ age: 40, gender: 'male', lastName: 'Kaya' });
  makeCtx(s).h.addRelation(heir, 'child', 80);
  s.player.money = cash;
  s.pending = null;
  finishLife(s, 'old age');
  continueAsChild(s, heir.id);
  s.pending = null;
};

describe('the 300 points for the wealth threshold', () => {
  it('goes to a founder and to an heir who starts under it, never to an heir who starts over it', () => {
    const s = run();
    expect(lifeStartWorth(s)).toBe(0);
    next(s, climb * 4);
    expect(s.challenge!.lives[0].parts!.climb).toBe(300);

    // born rich: no points, in the running estimate and in the record
    expect(lifeStartWorth(s)).toBeGreaterThan(climb);
    const rich = challengeLiveScore(s);
    const st = s.player.inheritance!;
    s.player.inheritance = { ...st, actual: 0 };
    expect(challengeLiveScore(s) - rich).toBe(300);
    s.player.inheritance = st;
    next(s, climb * 0.1);
    expect(s.challenge!.lives[1].parts!.climb).toBe(0);

    // the next one starts under it and climbs again
    expect(lifeStartWorth(s)).toBeLessThan(climb);
    next(s, climb * 2);
    expect(s.challenge!.lives[2].parts!.climb).toBe(300);
    // the lives already scored keep their points
    expect(s.challenge!.lives.map((l) => l.parts!.climb)).toEqual([300, 0, 300]);
  });

  it('an older save without a settlement on the heir scores as before', () => {
    const s = run();
    next(s, climb * 4);
    delete s.player.inheritance;
    next(s, climb * 4);
    expect(s.challenge!.lives[1].parts!.climb).toBe(300);
  });

  it('measures the start in US dollars, like the end', () => {
    const r = { age: 70, netWorth: 300_000 * 0.35, children: 0, grandchildren: 0 };
    expect(scoreParts(r, 0.35, 0, 0, 249_000 * 0.35).climb).toBe(300);
    expect(scoreParts(r, 0.35, 0, 0, 251_000 * 0.35).climb).toBe(0);
  });

  it('the rule on the New Life card says both ends, in both languages', () => {
    const key = Object.keys(TR_CHALLENGE).find((k) => k.startsWith('Points: 10 a year'))!;
    expect(readFileSync('src/ui/screens/NewLife.tsx', 'utf8')).toContain(key);
    expect(key).toContain('starts under {climb} and ends over it');
    expect(TR_CHALLENGE[key]).toContain('{climb} altında bir servetle başlayan hayat bu eşiğin üstünde biterse 300');
  });
});
