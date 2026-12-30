import { describe, expect, it } from 'vitest';
import { continueAsChild, finishLife, newGame } from '../src/engine/game';
import { makeCtx, performanceOf } from '../src/engine/context';
import { CLASSIC_AGE, CLASSIC_KEEP, SPORTS_TIER, carAge, carOf, carOnInherit, carSchedule, carsOnYear, scrapAge, type Car } from '../src/content/base/street-cars';
import { streetTiles } from '../src/content/base/street';
import type { GameState } from '../src/engine/types';

function start(): GameState {
  const s = newGame({ firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 9 }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } });
  s.pending = null;
  s.player.birthYear = s.year - 40;
  s.player.jailYears = 0;
  s.player.flags.license = s.year - 10; // round 8: without a licence a car pays off nothing
  return s;
}

function giveCar(s: GameState, tier: number, age: number, extra: Partial<Car> = {}): Car {
  const car: Car = { tier, boughtYear: s.year - age, madeYear: s.year - age, price: 10_000, value: 5_000, condition: 90, ...extra };
  s.player.ext = { ...(s.player.ext ?? {}), car };
  return car;
}

describe('cars age and pay off', () => {
  it('an ordinary car is done between 20 and 30 years old', () => {
    const s = start();
    for (let built = 1950; built < 2030; built++) {
      const a = scrapAge({ tier: 1, boughtYear: built, madeYear: built, price: 1, value: 1, condition: 1 });
      expect(a).toBeGreaterThanOrEqual(20);
      expect(a).toBeLessThanOrEqual(30);
    }
    const car = giveCar(s, 2, 0);
    car.madeYear = s.year - scrapAge(car);
    carsOnYear(makeCtx(s));
    expect(carOf(s.player)!.scrap).toBe(true);
    expect(carOf(s.player)!.value).toBe(300);
    // the scrapyard question, once
    expect(carSchedule(makeCtx(s), null)).toBe('base.car_scrap');
    expect(carSchedule(makeCtx(s), null)).toBeNull();
  });

  it('a sports car becomes a classic at 30: it stops losing value, but never rises by itself', () => {
    const s = start();
    giveCar(s, SPORTS_TIER, CLASSIC_AGE, { value: 1_000 });
    carsOnYear(makeCtx(s));
    const car = carOf(s.player)!;
    expect(car.classic).toBe(true);
    expect(car.scrap).toBeUndefined();
    expect(car.value).toBe(5_000); // lifted to half its first price at the switch
    expect(streetTiles(s).find((t) => t.label === 'Araba')!.value).toMatch(/klasik/);
    // kept up, it holds its value year after year (no automatic +4%/yr: Doruk, 2026-12-14)
    for (let y = 0; y < 20; y++) {
      s.year += 1;
      carOf(s.player)!.condition = 90;
      carsOnYear(makeCtx(s));
      expect(carOf(s.player)!.value).toBe(5_000);
    }
    // neglected, it slides to the classic floor and stays there; never scrap
    carOf(s.player)!.condition = 10;
    for (let y = 0; y < 40; y++) {
      s.year += 1;
      carsOnYear(makeCtx(s));
      expect(carOf(s.player)!.value).toBeLessThanOrEqual(5_000);
    }
    expect(carOf(s.player)!.value).toBe(Math.round(10_000 * CLASSIC_KEEP));
    expect(carOf(s.player)!.scrap).toBeUndefined();
  });

  it('an old save whose sports classic already grew keeps that value and stops growing', () => {
    const s = start();
    giveCar(s, SPORTS_TIER, CLASSIC_AGE + 12, { classic: true, value: 8_100, condition: 80 });
    carsOnYear(makeCtx(s));
    expect(carOf(s.player)!.value).toBe(8_100);
  });

  it('a car in good shape lifts the mood and helps at work; a car in bad shape does not', () => {
    const s = start();
    s.player.jobId = 'teacher';
    s.player.stats.happiness = 50;
    giveCar(s, SPORTS_TIER, 2);
    const perf = performanceOf(s.player);
    carsOnYear(makeCtx(s));
    expect(s.player.stats.happiness).toBeGreaterThan(50);
    expect(performanceOf(s.player)).toBe(perf + 2);
    const t = start();
    t.player.stats.happiness = 50;
    giveCar(t, SPORTS_TIER, 2, { condition: 20 });
    carsOnYear(makeCtx(t));
    expect(t.player.stats.happiness).toBe(50);
  });

  it('the family car goes to the heir; a scrap car stays behind', () => {
    const s = start();
    giveCar(s, SPORTS_TIER, 31, { classic: true });
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 20, lastName: s.player.lastName });
    c.h.addRelation(kid, 'child', 70);
    s.player.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, kid.id);
    expect(s.player.id).toBe(kid.id);
    expect(carOf(s.player)?.classic).toBe(true);
    expect(carAge(carOf(s.player)!, s.year)).toBeGreaterThanOrEqual(31);
    const prev = start();
    giveCar(prev, 1, 25, { scrap: true });
    const next = start();
    next.player.ext = {};
    expect(carOnInherit(prev.player, next.player, prev)).toBeUndefined();
    expect(carOf(next.player)).toBeUndefined();
  });
});
