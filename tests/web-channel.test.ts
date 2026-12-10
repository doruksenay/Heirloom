import { describe, expect, it } from 'vitest';
import { PACKS } from '../src/content/registry';
import * as webPaid from '../src/content/paid-packs.web';
import { PAID_EARLY, PAID_LATE } from '../src/content/paid-packs';
import { PACK_IDS } from '../src/platform/purchases';
import { CHANNEL } from '../src/platform/channel';

describe('release channels (public web alpha)', () => {
  it('tests and the apps run the app channel with every pack, in the old order', () => {
    expect(CHANNEL).toBe('app');
    expect(PACKS.map((p) => p.id)).toEqual(['base', 'fame', 'boss', 'campus', 'culture_tr', 'culture_en', 'culture_world', 'lineage', 'property', 'care', 'homestead', 'abroad', 'eras', 'crime_world', 'health']);
  });

  it('paid-packs.ts holds exactly the sold packs; the web stand-in holds none', () => {
    const paid = [...PAID_EARLY, ...PAID_LATE];
    expect(paid.every((p) => p.entitlement !== null)).toBe(true);
    expect(new Set(paid.map((p) => p.entitlement))).toEqual(new Set(PACK_IDS));
    expect(PACKS.filter((p) => p.entitlement !== null)).toHaveLength(paid.length);
    expect(webPaid.PAID_EARLY).toEqual([]);
    expect(webPaid.PAID_LATE).toEqual([]);
  });
});
