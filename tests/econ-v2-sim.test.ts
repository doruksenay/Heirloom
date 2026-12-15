import { describe, expect, it } from 'vitest';
import { classOf, playDynasty, seedFor, type GenRow } from '../scripts/econ-v2/bot';

// Economy V2 matrix sim (scripts/econ-v2): a tiny smoke run. The full matrix runs from the command line only.
describe('econ-v2 matrix sim', () => {
  const opts = { mode: 'controlled' as const, route: 'teacher' as const, style: 'normal' as const, klass: 'middle' as const, country: 'tr', idx: 0, gens: 2 };

  it('plays a dynasty through the engine and fills every row field', () => {
    const d = playDynasty(opts);
    expect(d.rows.length).toBeGreaterThanOrEqual(1);
    expect(d.rows.length).toBeLessThanOrEqual(2);
    expect(d.lineageEnd).toMatch(/^(complete|no_heir|heir_refused|stuck)$/);
    const r: GenRow = d.rows[0];
    for (const k of ['startCash', 'endCash', 'startNW', 'endNW', 'inheritance', 'homeValue', 'bizValue', 'debt', 'unemployedYears', 'negCashYears', 'negNWYears', 'ageEnd', 'col', 'rate'] as const)
      expect(Number.isFinite(r[k]), k).toBe(true);
    expect(r.gen).toBe(1);
    expect(r.seed).toBe(seedFor('teacher', 'normal', 'middle', 0));
    expect(r.income).not.toBeNull();
    expect(r.ledgerMismatch).toBe(0);
    // controlled mode gives the job at 24
    expect(r.targetReached).toBe(true);
    expect(r.classEnd).toBe(classOf(r.endNW, r.col));
    // on the before tree the bankruptcy counters do not exist: null, never 0
    expect(r.bankruptcies === null || typeof r.bankruptcies === 'number').toBe(true);
  });

  it('is deterministic for the same seed', () => {
    const strip = (x: ReturnType<typeof playDynasty>) => JSON.stringify({ ...x, ms: 0 });
    expect(strip(playDynasty(opts))).toBe(strip(playDynasty(opts)));
  });

  it('seeds depend only on route, style, class and index', () => {
    expect(seedFor('doctor', 'frugal', 'poor', 3)).toBe(seedFor('doctor', 'frugal', 'poor', 3));
    expect(seedFor('doctor', 'frugal', 'poor', 3)).not.toBe(seedFor('doctor', 'frugal', 'poor', 4));
    expect(classOf(-1, 100)).toBe('borclu');
    expect(classOf(1000, 100)).toBe('orta');
  });
});
