import { describe, expect, it } from 'vitest';
import '../src/content/registry';
import { ageUp, choose, newGame } from '../src/engine/game';
import { portraitOf } from '../src/engine/portraits';
import { getCountry } from '../src/engine/world';
import type { GameState, Person, Profile } from '../src/engine/types';

/**
 * Character System V2, bug 1 (GPT independent test, 17 Dec 2026): 2,055 of 3,000 Türkiye starts showed one face at
 * age 0 and another at age 1, because newGame kept no faces and the first screen worked them out on the fly.
 * newGame, ageUp, doActivity and interact now keep every face before the next screen draws it.
 */
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } };
const cities = getCountry('tr').cities;
const settle = (s: GameState) => {
  for (let g = 0; s.pending && g < 8; g++) choose(s, (s.pending.choices.find((c) => !c.disabled) ?? s.pending.choices[0]).id);
};
const who = (s: GameState, id: string): Person => (id === s.player.id ? s.player : s.people[id]);

describe('faces stay from the first screen on', () => {
  it('no player or family face changes between age 0 and 1 in 3,000 Türkiye starts', () => {
    let changed = 0;
    for (let i = 0; i < 3000; i++) {
      const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: i % 2 ? 'male' : 'female', countryId: 'tr', city: cities[i % cities.length], seed: 1000 + i }, profile);
      const ids = [s.player.id, ...s.player.relations.map((r) => r.personId)];
      // what Avatar draws on the first screen, before anything else runs
      const shown = ids.map((id) => portraitOf(s, who(s, id)));
      for (const id of ids) expect(who(s, id).portrait, 'kept by newGame').toBeDefined();
      ageUp(s);
      settle(s);
      ids.forEach((id, k) => {
        if (portraitOf(s, who(s, id)) !== shown[k]) changed++;
      });
    }
    expect(changed).toBe(0);
  }, 120_000);

  it('a face seen once on the family screen never changes over a life', () => {
    for (let i = 0; i < 40; i++) {
      const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: i % 2 ? 'male' : 'female', countryId: i % 3 ? 'tr' : 'us', city: i % 3 ? cities[i % cities.length] : 'Denver', seed: 500 + i }, profile);
      const seen = new Map<string, string | undefined>();
      const look = () => {
        for (const id of [s.player.id, ...s.player.relations.map((r) => r.personId)]) {
          const f = portraitOf(s, who(s, id));
          if (!seen.has(id)) seen.set(id, f);
          else expect(f, `seed ${500 + i} ${id} age ${s.year - s.player.birthYear}`).toBe(seen.get(id));
        }
      };
      look();
      for (let y = 0; y < 60 && !s.dead; y++) {
        ageUp(s);
        look();
        settle(s);
        look();
      }
    }
  }, 120_000);
});
