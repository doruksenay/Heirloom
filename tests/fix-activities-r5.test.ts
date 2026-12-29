import { describe, expect, it } from 'vitest';
import { doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { activitiesFor } from '../src/content/registry';
import { wage } from '../src/content/base/util';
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
});
