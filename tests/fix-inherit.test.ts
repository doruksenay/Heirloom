import { describe, expect, it } from 'vitest';
import { continueAsChild, estateDebt, finishLife, heirCards, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { packNetWorth } from '../src/content/registry';
import { estateTiles, thingsWorth } from '../src/content/base/estate';
import type { GameState, Lang, Person } from '../src/engine/types';

// Playtest round 2, #10, #11 and #21: the small business and the things bought count towards net worth, show on the
// Life screen and go to the heir; debts are paid from the estate before anything is shared out.

function fresh(seed = 1, lang: Lang = 'en'): GameState {
  return newGame(
    { firstName: 'Ada', lastName: 'Lee', gender: 'female', countryId: 'us', city: 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
}

function withEstate(seed: number, heirAge: number, lang: Lang = 'en') {
  const s = fresh(seed, lang);
  s.player.birthYear = s.year - 75;
  s.player.ext = s.player.ext ?? {};
  s.player.ext.side = { kind: 'bakery', level: 2, rep: 60, since: s.year - 12, last: 9000 };
  s.player.ext.assets = [{ kind: 'watch', price: 3000, year: s.year - 5, seed: 7 }];
  const c = makeCtx(s);
  const heir = c.h.newPerson({ age: heirAge, gender: 'male', lastName: 'Lee' });
  c.h.addRelation(heir, 'child', 80);
  return { s, heir };
}

const die = (s: GameState) => {
  s.player.deathCause = 'old age';
  finishLife(s);
};

describe('estate (playtest round 2)', () => {
  it('counts the business and the things in net worth and shows them on the Life screen', () => {
    for (const lang of ['en', 'tr'] as Lang[]) {
      const { s } = withEstate(3, 45, lang);
      const without = (() => {
        const t = fresh(3, lang);
        return packNetWorth(t);
      })();
      expect(packNetWorth(s) - without).toBeGreaterThan(20_000);
      const tiles = estateTiles(s);
      expect(tiles.map((t) => t.label)).toEqual(['Own business', 'Things']);
      expect(tiles[0].value).toMatch(lang === 'tr' ? /fırın/i : /bakery/i);
    }
  });

  it('hands the business and the things to an adult heir', () => {
    const { s, heir } = withEstate(4, 45);
    die(s);
    continueAsChild(s, heir.id);
    expect((s.player.ext?.side as { kind: string } | undefined)?.kind).toBe('bakery');
    expect(thingsWorth(s.player, s.year)).toBeGreaterThan(0);
    expect(s.player.log.some((l) => /is yours now/.test(l.text))).toBe(true);
  });

  it('sells the business for a child heir and puts the money aside', () => {
    const { s, heir } = withEstate(5, 9);
    die(s);
    const before = heirCards(s).find((h) => h.person.id === heir.id);
    expect(before).toBeTruthy();
    continueAsChild(s, heir.id);
    expect(s.player.ext?.side).toBeUndefined();
    expect(s.player.money).toBeGreaterThan(10_000);
    expect(s.player.log.some((l) => /family business was sold/.test(l.text))).toBe(true);
  });

  it('pays debts from the estate; what it cannot cover dies with the player', () => {
    const { s, heir } = withEstate(6, 45);
    s.player.money = -5_000;
    const covered = estateDebt(s);
    expect(covered).toEqual({ owed: 5_000, carried: 5_000 });
    die(s);
    continueAsChild(s, heir.id);
    expect(s.player.log.some((l) => /died owing/.test(l.text))).toBe(true);

    const t = fresh(7);
    t.player.birthYear = t.year - 75;
    t.player.money = -50_000;
    const c = makeCtx(t);
    const h2: Person = c.h.newPerson({ age: 40, gender: 'female', lastName: 'Lee' });
    c.h.addRelation(h2, 'child', 80);
    expect(estateDebt(t).carried).toBe(0); // nothing to sell: the debt dies with them
    die(t);
    const startCash = heirCards(t).find((h) => h.person.id === h2.id)!;
    continueAsChild(t, h2.id);
    expect(t.player.money).toBeGreaterThanOrEqual(0);
    expect(startCash).toBeTruthy();
  });
});
