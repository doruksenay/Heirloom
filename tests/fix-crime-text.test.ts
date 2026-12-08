// Playtest round 2 (#14, #18, #24-27): crime records, juvenile cautions, Turkish grammar fixes.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { convict, juvenile } from '../src/content/base/street-law';
import { da } from '../src/i18n/tr-grammar';
import type { Lang, Profile } from '../src/engine/types';

const profile = (language: Lang = 'en'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const adult = (seed = 1) => {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile());
  s.year += 40;
  return s;
};

describe('playtest round 2: crime and text', () => {
  it('a caution as a child leaves no record', () => {
    const s = adult();
    const c = makeCtx(s);
    juvenile(c);
    expect(s.player.criminalRecord).toBe(0);
    expect(s.player.flags.juvenile).toBe(1);
  });

  it('a long record lengthens a serious sentence but not a petty one', () => {
    const a = adult(2);
    a.player.criminalRecord = 9;
    convict(makeCtx(a), 2, 'armed robbery', 'Silahlı soygun');
    expect(a.player.jailYears).toBeGreaterThanOrEqual(5);
    const b = adult(3);
    b.player.criminalRecord = 9;
    convict(makeCtx(b), 1, 'theft', 'Hırsızlık');
    expect(b.player.jailYears).toBeLessThanOrEqual(2);
  });

  it('the de/da particle follows vowel harmony', () => {
    expect(da('Ayşe')).toBe('Ayşe de');
    expect(da('Murat')).toBe('Murat da');
  });
});
