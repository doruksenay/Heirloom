// Launch P0 (gap doc İ7): passing the torch wiped any debt the home and the business could not cover, and the
// Turkish line told the heir that their living mother "died in debt". A hand-over now passes the whole debt.
import { describe, expect, it } from 'vitest';
import { continueAsChild, estateDebt, heirOwnSavings, passTorch, torchDebt, newGame, finishLife } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import type { GameState, Lang, Person } from '../src/engine/types';

function elder(seed: number, money: number, lang: Lang = 'en'): { s: GameState; heir: Person } {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'Zonguldak', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  s.player.birthYear = s.year - 66;
  s.player.money = money;
  s.player.stats.health = 85;
  const c = makeCtx(s);
  const heir = c.h.newPerson({ age: 40, gender: 'female', lastName: 'Yılmaz' });
  c.h.addRelation(heir, 'child', 80);
  return { s, heir };
}

describe('debt at a hand-over', () => {
  it('goes to the heir in full, even with nothing to sell', () => {
    const { s, heir } = elder(3, -40_000);
    expect(torchDebt(s)).toBe(40_000);
    expect(passTorch(s, heir.id)).toBe(true);
    expect(estateDebt(s)).toEqual({ owed: 40_000, carried: 40_000 });
    const own = heirOwnSavings(s, heir); // the heir's own savings come on top; the debt is taken off them
    continueAsChild(s, heir.id);
    expect(s.player.money).toBe(own - 40_000);
    expect(s.player.log.some((l) => /handed the family over with a debt/.test(l.text))).toBe(true);
    expect(s.player.log.some((l) => /died owing/.test(l.text))).toBe(false);
  });

  it('never says a living parent died, in Turkish either', () => {
    const { s, heir } = elder(4, -10_000, 'tr');
    passTorch(s, heir.id);
    continueAsChild(s, heir.id);
    expect(s.player.log.some((l) => /borçla öldü/.test(l.text))).toBe(false);
    expect(s.player.log.some((l) => /borçla devretti/.test(l.text))).toBe(true);
  });

  it('a hand-over without debt costs the heir nothing', () => {
    const { s, heir } = elder(5, 50_000);
    expect(torchDebt(s)).toBe(0);
    passTorch(s, heir.id);
    expect(estateDebt(s)).toEqual({ owed: 0, carried: 0 });
  });

  it('a death still settles the debt against the estate only (unchanged rule)', () => {
    const { s } = elder(6, -50_000);
    s.player.deathCause = 'old age';
    finishLife(s);
    expect(s.dead?.handedOver).toBeFalsy();
    expect(estateDebt(s).carried).toBe(0);
  });
});
