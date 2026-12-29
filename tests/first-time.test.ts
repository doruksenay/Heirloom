import { describe, expect, it } from 'vitest';
import { firstClaims, scanFirsts } from './_first-claims';
import { firstOr, didBefore } from '../src/content/base/lines';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import type { Profile } from '../src/engine/types';

// Doruk, 2026-12-10: "anything that told you that you did it for the first time must not say so the second time".
// The full scan (more families, more generations) is scripts/first-time-scan.ts.

/**
 * Claims that are not about the player doing something for the first time, by "claim @ source". Each needs a reason.
 */
const NOT_A_CLAIM = new Set([
  // the first day of a holiday ("you fell over forty times on the first day"), not a first holiday
  'first day @ act:lz_holiday',
  'ilk gün @ act:lz_holiday',
  // an amount ("the first R$1,925 is an interest-free overdraft", debt-cascade.ts), not a first time; it surfaced when
  // the denge-2 balance fixes moved the bot families onto a path with two years in the red
  'first r @ base.debt_cut',
  // the same amount in the bank's letter (debt-cascade.ts); it surfaced when the housing V2.1 rules (buying costs,
  // market price) moved a bot family onto a path where the letter arrives twice in one life
  'first r @ base.debt_letter',
  'ilk r @ base.debt_letter',
]);

describe('"first time" texts', () => {
  it('finds claims and skips phrases that are not claims', () => {
    expect(firstClaims('Your first business')).toEqual(['first business']);
    expect(firstClaims('İlk işin')).toEqual(['ilk işin']);
    expect(firstClaims('You went to a first-aid course. At first it was dull.')).toEqual([]);
    expect(firstClaims('İlk beş dakika kulağına baktın.')).toEqual([]);
    expect(firstClaims('Ellerini ilk kez sardın.')).toEqual(['ilk kez']);
  });

  it('firstOr says "first" once a life, then the other line, and marks it done', () => {
    const profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } } as Profile;
    const s = newGame({ firstName: 'Ada', lastName: 'Moore', gender: 'female', countryId: 'us', city: 'Boston', seed: 3 }, profile);
    const c = makeCtx(s);
    expect(didBefore(c, 'k')).toBe(false);
    const rng = s.rng;
    expect(firstOr(c, 'k', ['first', 'ilk'], ['again', 'yine'])).toBe('first');
    expect(firstOr(c, 'k', ['first', 'ilk'], ['again', 'yine'])).toBe('again');
    expect(didBefore(c, 'k')).toBe(true);
    expect(s.rng).toBe(rng); // no RNG call
  });

  it('no life is told the same "first" twice (bot families, every pack, TR + EN)', () => {
    const hits = scanFirsts(14, 3).filter((h) => !NOT_A_CLAIM.has(h.key));
    expect(hits.map((h) => `${h.lang} ${h.key} [${h.sources.join(', ')}] ${h.sample}`)).toEqual([]);
  }, 120_000);
});
