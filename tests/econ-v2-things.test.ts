import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame } from '../src/engine/game';
import { checkGame } from '../src/platform/save-guard';
import {
  ASSETS,
  ASSET_KINDS,
  CONVERGE,
  CURVES,
  FRESH,
  GOLD_INDEX,
  MULT_MAX,
  THING_CAP,
  THING_CATEGORY,
  artIndex,
  assetValue,
  assets,
  capThings,
  goldIndex,
  legacyValue,
  thingModel,
  thingTier,
  type Asset,
  type AssetKind,
} from '../src/content/base/leisure';
import { estateOnInherit, thingsWorth } from '../src/content/base/estate';
import { getCountry } from '../src/engine/world';
import type { GameState, Player } from '../src/engine/types';

// Economy V2 "things" (2026-12-15): gold follows one bounded, mean-reverting world gold price; art and luxury converge
// to their piece's tier instead of compounding; standard collections keep the 3× cap; boats lose value as before. An
// old save's thing keeps its number and fades into the model (no one-year cut); inheritance keeps the item and its
// new fields.

function start(country = 'tr', seed = 11): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: country, city: country === 'tr' ? 'İzmir' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } },
  );
  s.pending = null;
  s.player.birthYear = s.year - 40;
  s.player.money = 1_000_000;
  return s;
}
const holder = (list: Asset[]) => ({ ext: { assets: list } }) as unknown as Player;
/** A thing bought this year at its list price and met by the model, as the shop does. */
function bought(kind: AssetKind, country: string, year: number, seed: number): Asset {
  const a: Asset = { kind, price: Math.round(ASSETS[kind].usd * getCountry(country).wageFactor), year, seed };
  capThings(holder([a]), year);
  return a;
}
/** The highest multiple of the price paid a kind can reach in the model (event multipliers aside). */
const CEILING: Record<string, number> = {
  gold: FRESH * Math.exp(2 * GOLD_INDEX.band) + 1e-9, // bought at the floor, valued at the top of the band
  art: 8 * 1.25 * Math.exp(2 * 0.35), // breakout tier, the swing, the art index from floor to top
  luxury: 1.6 * 1.125,
  standard: THING_CAP,
  boat: 1.1,
};

describe('Economy V2 things: category valuation', () => {
  it('every kind has a category; only standard collections carry the 3× cap', () => {
    expect(Object.keys(THING_CATEGORY).sort()).toEqual([...ASSET_KINDS].sort());
    expect(ASSET_KINDS.filter((k) => THING_CATEGORY[k] === 'standard').sort()).toEqual(['coins', 'find', 'records', 'stamps']);
  });

  it('no kind grows without limit over 300 years, in Turkey or the US (relative to the price paid)', () => {
    for (const country of ['tr', 'us']) {
      for (const kind of ASSET_KINDS) {
        let top = 0;
        const at300: number[] = [];
        for (let seed = 1; seed <= 150; seed++) {
          const a = bought(kind, country, 2026, seed);
          for (let t = 0; t <= 300; t += 3) top = Math.max(top, assetValue(a, 2026 + t) / a.price);
          at300.push(assetValue(a, 2326) / a.price);
        }
        expect(top, `${country} ${kind}`).toBeLessThanOrEqual(CEILING[THING_CATEGORY[kind]]);
        // the old formula: gold ×1.04 a year was 100,000× by year 300; here no kind's median passes 3×
        at300.sort((x, y) => x - y);
        expect(at300[75], `${country} ${kind} median`).toBeLessThanOrEqual(THING_CAP);
      }
    }
  });

  it('the same thing is worth the same multiple of its price in every country', () => {
    for (const kind of ASSET_KINDS) {
      const tr = bought(kind, 'tr', 2026, 77);
      const us = bought(kind, 'us', 2026, 77);
      for (const t of [1, 10, 60, 200]) expect(assetValue(tr, 2026 + t) / tr.price).toBeCloseTo(assetValue(us, 2026 + t) / us.price, 2) // whole-money rounding only;
    }
  });

  it('art and luxury: most pieces lose value, a few climb, and the value settles instead of compounding', () => {
    for (const kind of ['painting', 'print', 'watch', 'bag'] as const) {
      const pieces = Array.from({ length: 400 }, (_, i) => bought(kind, 'tr', 2026, i + 1));
      const at = (t: number) => pieces.map((a) => assetValue(a, 2026 + t) / a.price).sort((x, y) => x - y);
      expect(at(60)[200], `${kind} median`).toBeLessThan(1); // most lose value
      expect(at(60)[396], `${kind} top 1%`).toBeGreaterThan(1); // a rare one appreciates
      // the tiers come out at about their shares
      const tiers = CURVES[kind].tiers;
      const low = pieces.filter((a) => thingTier(a) === tiers[0].at).length / pieces.length;
      expect(Math.abs(low - tiers[0].share)).toBeLessThan(0.08);
      // settled: the model level barely moves between year 100 and year 300 (only the swing and the art market)
      const a = pieces.find((p) => thingTier(p) === tiers[tiers.length - 1].at)!;
      const ratio = assetValue(a, 2326) / assetValue(a, 2126);
      expect(ratio).toBeGreaterThan(0.4);
      expect(ratio).toBeLessThan(2.5);
    }
  });

  it('a thing is worth the same the year it is bought as before (85% of the price)', () => {
    for (const kind of ASSET_KINDS) {
      const a = bought(kind, 'tr', 2030, 5);
      expect(assetValue(a, 2030)).toBe(Math.round(a.price * FRESH));
      expect(assetValue(a, 2030)).toBe(legacyValue({ ...a, cat: undefined }, 2030));
    }
  });

  it('event multipliers count at most MULT_MAX in all (an appraisal and a famous artist every generation)', () => {
    const a = bought('painting', 'tr', 2026, 9);
    a.mult = 3 ** 10;
    expect(assetValue(a, 2100)).toBe(Math.round(thingModel(a, 2100) * MULT_MAX));
  });
});

describe('Economy V2 things: the gold price index', () => {
  it('is bounded, starts at 1 in the first game year and is the same on every call', () => {
    expect(goldIndex(2026)).toBe(1);
    const path = Array.from({ length: 2000 }, (_, i) => goldIndex(2026 + i));
    expect(Math.min(...path)).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...path)).toBeLessThanOrEqual(2);
    expect(Array.from({ length: 2000 }, (_, i) => goldIndex(2026 + i))).toEqual(path);
    // and the art index too
    const art = Array.from({ length: 2000 }, (_, i) => artIndex(2026 + i));
    expect(Math.min(...art)).toBeGreaterThan(Math.exp(-0.35) - 1e-9);
    expect(Math.max(...art)).toBeLessThan(Math.exp(0.35) + 1e-9);
  });

  it('reverts to its long-run level: no drift over 2,000 years, and it moves (not a flat line)', () => {
    const logs = Array.from({ length: 2000 }, (_, i) => Math.log(goldIndex(2027 + i)));
    const mean = logs.reduce((t, x) => t + x, 0) / logs.length;
    expect(Math.abs(mean)).toBeLessThan(0.1);
    const firstHalf = logs.slice(0, 1000).reduce((t, x) => t + x, 0) / 1000;
    const secondHalf = logs.slice(1000).reduce((t, x) => t + x, 0) / 1000;
    expect(Math.abs(firstHalf - secondHalf)).toBeLessThan(0.1);
    expect(Math.max(...logs) - Math.min(...logs)).toBeGreaterThan(0.5);
  });

  it('gold is weight × the price: two necklaces bought the same year move together, without the game RNG', () => {
    const s = start();
    const rngBefore = JSON.stringify(s.rng);
    const a = bought('gold', 'tr', 2040, 1);
    const b = bought('gold', 'tr', 2040, 9999);
    for (const y of [2041, 2060, 2200]) {
      expect(assetValue(a, y)).toBe(assetValue(b, y));
      expect(assetValue(a, y) / a.price).toBeCloseTo((FRESH * goldIndex(y)) / goldIndex(2040), 3);
    }
    expect(JSON.stringify(s.rng)).toBe(rngBefore);
  });
});

describe('Economy V2 things: old saves and inheritance', () => {
  /** The before-sim's necklace: 45K TL (1,125 game money at the TR rate 40), bought 252 years ago, ≈ 850M TL now. */
  function oldNecklace(s: GameState): Asset {
    const a: Asset = { kind: 'gold', price: 1_125, year: s.year - 252, seed: 4242 };
    (s.player.ext ??= {}).assets = [a];
    return a;
  }

  it('loading an old save changes nothing; the first new year keeps the old number', () => {
    const s = start();
    const a = oldNecklace(s);
    const before = legacyValue(a, s.year);
    expect(before * getCountry('tr').currency.rate).toBeGreaterThan(500_000_000); // TL
    const g = (checkGame(JSON.parse(JSON.stringify(s))) as { game: GameState }).game;
    const thing = assets(g.player)[0];
    expect(thing.cat).toBeUndefined();
    expect(assetValue(thing, g.year)).toBe(before); // no model until the next year
    capThings(g.player, g.year + 1);
    expect(thing.cat).toBe(1);
    expect(thing.cv).toBeDefined();
    expect(assetValue(thing, g.year + 1)).toBe(legacyValue({ ...thing, cat: undefined, cv: undefined }, g.year + 1));
  });

  it('an 850M TL necklace converges to the gold model without a one-year crash', () => {
    const s = start();
    const a = oldNecklace(s);
    capThings(s.player, s.year);
    const v0 = assetValue(a, s.year);
    expect(v0).toBe(legacyValue({ ...a, cat: undefined, cv: undefined }, s.year));
    let prev = v0;
    for (let t = 1; t <= 60; t++) {
      const v = assetValue(a, s.year + t);
      expect(v / prev, `year ${t}`).toBeGreaterThan(0.78); // at most about a fifth a year (CONVERGE), never a cut
      prev = v;
    }
    const model = (t: number) => thingModel(a, s.year + t);
    // 89% of the gap gone in 10 years, 99% in 20; the necklace keeps tracking gold after that
    expect(assetValue(a, s.year + 10) - model(10)).toBeLessThan((v0 - model(0)) * CONVERGE ** 10 * 1.001 + 1);
    expect(assetValue(a, s.year + 20)).toBeLessThan(v0 * 0.02);
    expect(assetValue(a, s.year + 80) / model(80)).toBeLessThan(1.01);
  });

  it('a real year on an old save: no forced sale, no deduction, the old necklace is still there', () => {
    const s = start('tr', 5);
    const a = oldNecklace(s);
    const v0 = legacyValue(a, s.year);
    const money = s.player.money;
    const g = (checkGame(JSON.parse(JSON.stringify(s))) as { game: GameState }).game;
    ageUp(g);
    while (g.pending) choose(g, g.pending.choices.find((c) => !c.disabled)!.id);
    // only the year's budget (a player with 1M spends more), never a forced sale or a cut of a ~21M thing
    expect(g.player.money).toBeGreaterThan(money - 150_000);
    expect(g.player.money).toBeLessThan(money + 1_000_000);
    const thing = assets(g.player).find((x) => x.seed === 4242);
    expect(thing).toBeDefined();
    expect(thing!.cat).toBe(1);
    // the first year under the model: the old formula's own number for that year (gold drifted 4% on the old one)
    expect(assetValue(thing!, g.year)).toBe(legacyValue({ ...thing!, cat: undefined, cv: undefined }, g.year));
    expect(assetValue(thing!, g.year)).toBeGreaterThan(v0 * 0.9);
  });

  it('the heir gets the thing with its purchase year, its model marks and the same value', () => {
    const s = start();
    const old = oldNecklace(s);
    const painting = bought('painting', 'tr', s.year - 3, 31);
    s.player.ext!.assets = [old, painting];
    capThings(s.player, s.year);
    const prev = s.player;
    const next = JSON.parse(JSON.stringify({ ...prev, id: 'heir', ext: {} })) as Player;
    estateOnInherit(prev, next, s);
    const got = assets(next);
    expect(got.length).toBe(2);
    for (const [i, a] of [old, painting].entries()) {
      expect(got[i].year).toBe(a.year);
      expect(got[i].cat).toBe(1);
      expect(got[i].cv).toEqual(a.cv);
      for (const t of [0, 5, 30]) expect(assetValue(got[i], s.year + t)).toBe(assetValue(a, s.year + t));
    }
    expect(thingsWorth(next, s.year)).toBe(thingsWorth(prev, s.year));
    // and a reload of the heir changes nothing
    const again = JSON.parse(JSON.stringify(got)) as Asset[];
    capThings(holder(again), s.year + 1);
    expect(again).toEqual(JSON.parse(JSON.stringify(got)));
  });

  it('the model meets each thing once: a second meeting later changes nothing', () => {
    const a: Asset = { kind: 'watch', price: 27_000, year: 2030, seed: 12, mult: 3 };
    capThings(holder([a]), 2060);
    const snap = JSON.stringify(a);
    capThings(holder([a]), 2070);
    expect(JSON.stringify(a)).toBe(snap);
  });
});
