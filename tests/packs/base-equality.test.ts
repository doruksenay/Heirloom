import { describe, expect, it } from 'vitest';
import { PACKS } from '../../src/content/registry';
import { playBaseline, readBaseline, writeBaseline } from './_baseline';

describe('pack lab: base equality (every paid pack registered, none owned)', () => {
  it('free families play exactly as in base-baseline.json', { timeout: 300_000 }, () => {
    expect(PACKS.filter((p) => p.entitlement !== null)).toHaveLength(10);
    const lives = playBaseline();
    if (process.env.UPDATE_BASELINE) writeBaseline(lives);
    expect(lives).toEqual(readBaseline());
  });
});
