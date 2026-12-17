import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame } from '../src/engine/game';
import { checkGame } from '../src/platform/save-guard';
import { ASSETS, THING_CAP, assetValue, assets, capThings, isStandardCollection, type Asset, type AssetKind } from '../src/content/base/leisure';
import { getCountry } from '../src/engine/world';
import type { GameState } from '../src/engine/types';

// Standard collections (records, stamps, coins, market finds) stop growing at 3× the price paid (Tur 3 economy,
// Doruk 2026-12-15). Gold, art, watches, bags and boats have their own category model (tests/econ-v2-things.test.ts).

function start(seed = 11): GameState {
  const s = newGame({ firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } });
  s.pending = null;
  s.player.birthYear = s.year - 40;
  s.player.money = 1_000_000;
  return s;
}
/** A thing bought `yearsAgo` at its list price (as the shop does). */
function give(s: GameState, kind: AssetKind, yearsAgo = 0, seed = 77): Asset {
  const a: Asset = { kind, price: Math.round(ASSETS[kind].usd * getCountry(s.player.countryId).wageFactor), year: s.year - yearsAgo, seed };
  ((s.player.ext ??= {}).assets ??= [] as Asset[]);
  (s.player.ext.assets as Asset[]).push(a);
  return a;
}
/** The old, unbounded formula, for comparison. */
const uncapped = (a: Asset, year: number) => assetValue({ ...a, capSeen: undefined, held: undefined }, year);

describe('standard collection cap', () => {
  it('covers records, stamps, coins and market finds only', () => {
    expect((Object.keys(ASSETS) as AssetKind[]).filter(isStandardCollection).sort()).toEqual(['coins', 'find', 'records', 'stamps']);
  });

  it('stops a standard collection at 3× its price, a fixed number from the list price', () => {
    const s = start();
    for (const kind of ['records', 'coins', 'stamps', 'find'] as const) {
      const a = give(s, kind, 0, 5);
      capThings(s.player, s.year);
      expect(a.capSeen).toBe(1);
      expect(a.held).toBeUndefined();
      for (const y of [100, 200, 300]) expect(assetValue(a, s.year + y)).toBeLessThanOrEqual(THING_CAP * a.price);
      expect(assetValue(a, s.year + 300)).toBe(assetValue(a, s.year + 200));
      // in the first years, under the cap, nothing changes
      expect(assetValue(a, s.year + 1)).toBe(uncapped(a, s.year + 1));
    }
  });

  it('does not put the 3× cap on gold, art, watches, bags and boats (their own category model values them)', () => {
    const s = start();
    for (const kind of ['gold', 'painting', 'print', 'watch', 'bag', 'sailboat', 'motorboat'] as const) {
      const a = give(s, kind, 0, 9);
      capThings(s.player, s.year);
      expect(a.capSeen).toBeUndefined();
      expect(a.held).toBeUndefined();
      expect(a.cat).toBe(1); // Economy V2 things: tests/econ-v2-things.test.ts
    }
  });

  it('lets an event multiplier (a lucky market find, an appraisal) come on top', () => {
    const s = start();
    const a = give(s, 'records', 0, 21);
    capThings(s.player, s.year);
    a.mult = 3;
    expect(assetValue(a, s.year + 200)).toBe(Math.round(THING_CAP * a.price * 3));
  });

  it('a thing bought in the shop is met by the cap the same year', () => {
    const s = start();
    capThings(s.player, s.year);
    s.player.ext = { ...(s.player.ext ?? {}), assets: [] };
    // what the shop does (content/base/leisure.ts SHOP)
    const a = give(s, 'coins');
    capThings(s.player, s.year);
    expect(a.capSeen).toBe(1);
  });

  it('an old save: a box already above the cap is not cut, not sold, only stops growing', () => {
    const s = start();
    const a = give(s, 'records', 280, 6105); // held for 280 years: billions on the old formula
    const money = s.player.money;
    const loaded = checkGame(JSON.parse(JSON.stringify(s)));
    expect(loaded.ok).toBe(true);
    const g = (loaded as { game: GameState }).game;
    const thing = assets(g.player)[0];
    expect(assetValue(thing, g.year)).toBe(uncapped(a, s.year)); // loading changes nothing
    ageUp(g);
    while (g.pending) choose(g, g.pending.choices.find((c) => !c.disabled)!.id);
    expect(assets(g.player).length).toBe(1);
    expect(g.player.money).toBeGreaterThan(money - 500_000); // no forced sale or deduction (only the year's budget)
    const held = assetValue(thing, g.year);
    // no cut: the first capped year shows the old formula's own number for that year
    expect(held).toBe(uncapped(a, g.year));
    expect(held).toBeGreaterThan(THING_CAP * thing.price);
    expect(thing.held).toBeGreaterThan(THING_CAP * thing.price);
    for (const y of [10, 50, 100]) expect(assetValue(thing, g.year + y)).toBeLessThanOrEqual(held);
  });

  it('meets each thing once: a reload the same year and the next year give the same values', () => {
    const s = start();
    give(s, 'stamps', 120, 33);
    give(s, 'coins', 2, 44);
    ageUp(s);
    while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
    const before = JSON.stringify(assets(s.player));
    const g = (checkGame(JSON.parse(JSON.stringify(s))) as { game: GameState }).game;
    capThings(g.player, g.year);
    capThings(g.player, g.year + 1);
    expect(JSON.stringify(assets(g.player))).toBe(before);
  });
});
