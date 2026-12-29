// Play test round 5, package 5 (2026-12-29): the first screen and single texts. The story opens at its first line at age 0;
// a priced choice names its price; small Turkish and English text fixes; the web alpha speaks of no purchases; every pack
// card lists what is in the pack, and only things the pack really has.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { PACKS } from '../src/content/registry';
import { logScrollTop } from '../src/ui/skins';
import type { Txt } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const life = (lang: Lang, seed = 11): GameState => newGame({ firstName: 'Gül', lastName: 'Baba', gender: 'female', city: 'İstanbul', countryId: 'tr', seed }, profile(lang));
const event = (id: string) => PACKS.flatMap((p) => p.events).find((e) => e.id === id)!;

describe('#20 the life story of a newborn opens at its first line', () => {
  it('top when the screen opens at age 0, the newest line otherwise', () => {
    expect(logScrollTop(0, true, 900)).toBe(0);
    expect(logScrollTop(0, false, 900)).toBe(900); // a line that arrives while the screen is open stays in view
    expect(logScrollTop(1, true, 900)).toBe(900);
    expect(logScrollTop(34, false, 900)).toBe(900);
  });
});

describe('#22 the taxi home names its price', () => {
  it.each(['tr', 'en'] as const)('%s: the label carries the amount that leaves the bank', (lang) => {
    const s = life(lang);
    s.year = s.player.birthYear + 20;
    s.player.money = 0;
    const c = makeCtx(s);
    const taxi = event('base.ya_night_bus').choices!.find((ch) => ch.id === 'taxi')!;
    const label = (taxi.label as Exclude<Txt, string>)(c);
    taxi.resolve(c);
    expect(s.player.money).toBeLessThan(0);
    expect(label).toBe(`${lang === 'tr' ? 'Taksiye bin' : 'Take a taxi'} (${c.h.fmt(-s.player.money)})`);
  });
});
