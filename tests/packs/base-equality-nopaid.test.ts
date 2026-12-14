import { describe, expect, it, vi } from 'vitest';

// the public web build: no paid pack exists at all (vite.config.ts packChannel, channel "web")
vi.mock('../../src/content/paid-packs', () => ({ PAID_EARLY: [], PAID_LATE: [] }));

import { PACKS } from '../../src/content/registry';
import { playBaseline, readBaseline } from './_baseline';

describe('pack lab: base equality (no paid pack in the build)', () => {
  it('free families play exactly as with every pack registered', { timeout: 300_000 }, () => {
    expect(PACKS.filter((p) => p.entitlement !== null)).toHaveLength(0);
    expect(playBaseline()).toEqual(readBaseline());
  });
});
