// Playtest round 3: the wake-up call treats the chronic condition behind it, does not repeat every four years, and a
// GP co-payment in a public system is not refused for a small debt.
import { describe, expect, it } from 'vitest';
import { choose, newGame, openEvent } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { conds, healthOf, healthSchedule, wakeupGap } from '../src/content/health/state';
import type { Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const adult = (countryId: string, lang: Lang, age = 50) => {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId, city: countryId === 'tr' ? 'Konya' : countryId === 'it' ? 'Roma' : 'Denver', seed: 7 }, profile(lang));
  s.year += age;
  s.player.stats.health = 20;
  healthOf(s.player).conds.push({ id: 'diabetes', level: 2, since: s.year - 10 });
  return s;
};

describe('playtest round 3: the wake-up call', () => {
  for (const pick of ['care', 'habits']) {
    it(`"${pick}" brings an ignored diabetes under control and says so`, () => {
      const s = adult('tr', 'tr');
      openEvent(s, findEvent('hl.wakeup')!.def);
      expect(s.pending!.body).toContain('tip 2 diyabet');
      choose(s, pick);
      expect(conds(s.player).find((x) => x.id === 'diabetes')!.managed).toBe(true);
      expect(s.player.log[s.player.log.length - 1]!.text).toMatch(/[Tt]ip 2 diyabet/);
    });
  }

  it('comes back after 4, then 6, 8 and at most 10 years, and the repeat reads as a repeat', () => {
    const s = adult('us', 'en');
    expect(wakeupGap(s.player)).toBe(4);
    openEvent(s, findEvent('hl.wakeup')!.def);
    expect(s.pending!.title).toBe('Your body is sending you a warning.');
    choose(s, 'ignore');
    expect(wakeupGap(s.player)).toBe(4);
    openEvent(s, findEvent('hl.wakeup')!.def);
    expect(s.pending!.title).toBe('Your body is warning you again.');
    choose(s, 'ignore');
    expect(wakeupGap(s.player)).toBe(6);
    s.player.eventCount!['hl.wakeup'] = 9;
    expect(wakeupGap(s.player)).toBe(10);
    // not due two years after the last one
    s.player.eventLastAge['hl.wakeup'] = makeCtx(s).age - 2;
    expect(healthSchedule(makeCtx(s), null)).toBeNull();
  });

  it('a small debt in Italy does not lock the GP co-payment', () => {
    const s = adult('it', 'en');
    s.player.money = -200;
    openEvent(s, findEvent('hl.treat')!.def);
    expect(s.pending!.choices.find((x) => x.id === 'gp')!.disabled).toBe(false);
    expect(s.pending!.choices.find((x) => x.id === 'specialist')!.disabled).toBe(true);
  });
});
