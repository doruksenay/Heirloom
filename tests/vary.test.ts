import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { varyInt, varyStat, varyUsd } from '../src/engine/vary';
import { earn, earnOrPay, wage } from '../src/content/base/util';
import type { Profile } from '../src/engine/types';

// Doruk (2026-12-11): the same button must not give the same number every time; the average stays the same.
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: true, sound: true, language: 'en' } };
const game = () => newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'X', seed: 4242 }, profile);

describe('ranged effects (engine/vary.ts)', () => {
  it('never draws from the game rng, so the seeded stream is unchanged', () => {
    const s = game();
    const before = s.rng;
    for (let i = 0; i < 200; i++) {
      varyInt(s, 3);
      varyStat(s, 2);
      varyUsd(s, 100);
    }
    expect(s.rng).toBe(before);
  });

  it('keeps the average and spreads into a range', () => {
    const s = game();
    for (const d of [1, 2, 3, 5, 8, -1, -3, -6]) {
      const xs = Array.from({ length: 6000 }, () => varyInt(s, d));
      const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
      expect(Math.abs(mean - d)).toBeLessThan(0.08);
      expect(new Set(xs).size).toBeGreaterThanOrEqual(3);
      const w = Math.max(1, Math.round(Math.abs(d) * 0.4));
      expect(Math.min(...xs)).toBe(d - w);
      expect(Math.max(...xs)).toBe(d + w);
    }
    const gains = Array.from({ length: 6000 }, () => varyStat(s, 3));
    expect(Math.abs(gains.reduce((a, b) => a + b, 0) / gains.length - 3)).toBeLessThan(0.05);
    expect(Math.min(...gains)).toBeGreaterThan(0); // a gain stays a gain
    const usd = Array.from({ length: 6000 }, () => varyUsd(s, 100));
    expect(Math.abs(usd.reduce((a, b) => a + b, 0) / usd.length - 100)).toBeLessThan(1.5);
  });

  it('leaves zero, resets and large structural changes exact', () => {
    const s = game();
    expect(varyInt(s, 0)).toBe(0);
    expect(varyInt(s, -100)).toBe(-100);
    expect(varyStat(s, 40)).toBe(40);
  });

  it('a hug is not always the same closeness, and a gig does not always pay the same', () => {
    const s = game();
    const c = makeCtx(s);
    const friend = c.h.newPerson({ age: 20 });
    c.h.addRelation(friend, 'friend', 50);
    const rel = s.player.relations.find((r) => r.personId === friend.id)!;
    const steps = new Set<number>();
    for (let i = 0; i < 30; i++) {
      rel.closeness = 50;
      c.h.closeness(friend.id, 2);
      steps.add(rel.closeness - 50);
    }
    expect([...steps].sort()).toEqual([1, 2, 3]);
    const pays = new Set(Array.from({ length: 30 }, () => earn(c, 50)));
    expect(pays.size).toBeGreaterThan(5);
  });

  it('spreads three-dollar chores across whole coins and keeps the local expected payout', () => {
    const s = game();
    const c = makeCtx(s);
    const rng = s.rng;
    const usd = Array.from({ length: 6000 }, () => earn(c, 3));
    expect([...new Set(usd)].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(usd.reduce((a, b) => a + b) / usd.length).toBeCloseTo(3, 1);
    s.player.countryId = 'tr';
    const tr = Array.from({ length: 6000 }, () => earn(c, 3));
    expect([...new Set(tr)].sort()).toEqual([1, 2]);
    expect(tr.reduce((a, b) => a + b) / tr.length).toBeCloseTo(1.35, 1);
    expect(earn(c, 1)).toBe(1);
    expect(s.rng).toBe(rng);
  });

  it('keeps prices exact and uses the existing spread above pocket money', () => {
    const s = game();
    const copy = structuredClone(s);
    const c = makeCtx(s);
    expect(earnOrPay(c, -3)).toBe(-3);
    for (const amount of [6, 8, 12, 50, 1000]) expect(earn(c, amount)).toBe(wage(c, varyUsd(copy, amount)));
  });

  it('replays the same numbers from the same save', () => {
    const a = game();
    const b = JSON.parse(JSON.stringify(a));
    expect(Array.from({ length: 20 }, () => varyInt(a, 4))).toEqual(Array.from({ length: 20 }, () => varyInt(b, 4)));
  });
});
