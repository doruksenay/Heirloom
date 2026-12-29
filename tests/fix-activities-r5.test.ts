import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { activitiesFor, findEvent } from '../src/content/registry';
import { uniYearLabel } from '../src/engine/degree';
import { wage } from '../src/content/base/util';
import { GYM_TEEN } from '../src/content/base/activities';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Playtest round 5, package 4: the activity list.
const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
function at(age: number, lang: Lang = 'tr', entitlements: string[] = []): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 7 }, { ...profile(lang), entitlements });
  s.year = s.player.birthYear + age;
  s.pending = null;
  return s;
}
const act = (s: GameState, id: string) => activitiesFor(s.enabledPacks).find((a) => a.id === id)!;

describe('a trip needs the price of the nearest one (#17)', () => {
  it('is locked with a money reason below it, open from it', () => {
    const s = at(30);
    const near = wage(makeCtx(s), 250);
    s.player.money = near - 1;
    const a = act(s, 'ad_travel');
    expect(a.available?.(makeCtx(s))).toBe(false);
    expect(a.lockReason?.(makeCtx(s))).toBe('Para yetmiyor');
    s.player.money = near;
    expect(a.available?.(makeCtx(s))).toBe(true);
    doActivity(s, 'ad_travel');
    expect(s.pending!.choices.find((x) => x.id === 'near')!.disabled).toBeFalsy();
  });

  it('staying home costs nothing, and no line says it did (#23)', () => {
    for (const lang of ['tr', 'en'] as const) {
      const seen = new Set<string>();
      for (let y = 30; y < 50; y++) {
        const s = at(y, lang);
        s.player.money = 1_000_000;
        doActivity(s, 'ad_travel');
        choose(s, 'home');
        expect(s.player.money).toBe(1_000_000);
        seen.add(s.player.log[s.player.log.length - 1].text);
      }
      expect(seen.size).toBeGreaterThan(5);
      expect([...seen].filter((x) => /harcadın|You spent the trip money/.test(x))).toEqual([]);
    }
  });
});

describe('a teenager at the gym (#18)', () => {
  it('reads lines about the gym, not about other sports', () => {
    expect(GYM_TEEN).toHaveLength(18);
    for (const [en, tr] of GYM_TEEN) {
      expect(en).not.toMatch(/basketball|skateboard|dance|swam|football|cross-country|stadium|schoolyard|streetlights|bedroom|a run\b|morning run|every night|videos/i);
      expect(tr).not.toMatch(/basket|kaykay|dans|yüzme|futbol|kros|stadyum|bahçe|sokak|odanda|koşuya|koşusuna|her gece|videosu/i);
    }
  });
});

describe('orientation week (#19)', () => {
  it('comes in the first class year only, also after a prep year', () => {
    const s = at(19, 'tr', ['pack.campus']);
    const def = findEvent('campus.a_orientation')!.def;
    const open = (schoolYears: number, prepYear?: true) => {
      Object.assign(s.player, { school: 'university', major: 'law', schoolYears, prepYear });
      return { open: def.when!(makeCtx(s)), label: uniYearLabel(s.player, 'tr') };
    };
    expect(open(0)).toEqual({ open: true, label: '1/4' });
    expect(open(1)).toEqual({ open: false, label: '2/4' });
    expect(open(1, true)).toEqual({ open: true, label: '1/4' });
    expect(open(2, true)).toEqual({ open: false, label: '2/4' });
  });
});
