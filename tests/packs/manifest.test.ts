// Pack lab: the manifest (src/content/pack-status.ts), the hand-written list (paid-packs.ts) and the store catalog
// (platform/purchases.ts) must agree.
import { describe, expect, it } from 'vitest';
import '../../src/content/registry'; // load the pack graph in app order first (paid-packs alone hits an import cycle)
import { CHANNEL_SHIPS, PAID_PACKS, paidPacksModule, shippedPacks } from '../../src/content/pack-status';
import { PAID_EARLY, PAID_LATE } from '../../src/content/paid-packs';
import { BUNDLE_ID, PACK_IDS, PRODUCTS } from '../../src/platform/purchases';

describe('pack lab: manifest', () => {
  it('lists the same packs, slots and order as paid-packs.ts', () => {
    expect(PAID_PACKS.filter((p) => p.slot === 'early').map((p) => p.id)).toEqual(PAID_EARLY.map((p) => p.id));
    expect(PAID_PACKS.filter((p) => p.slot === 'late').map((p) => p.id)).toEqual(PAID_LATE.map((p) => p.id));
    for (const p of [...PAID_EARLY, ...PAID_LATE]) expect(PAID_PACKS.find((m) => m.id === p.id)?.entitlement).toBe(p.entitlement);
  });

  it('names the real folder and export of every pack', async () => {
    for (const m of PAID_PACKS) {
      const mod = await import(`../../src/content/${m.folder}/index.ts`);
      expect(mod[m.exportName]?.id, `${m.folder}/index.ts ${m.exportName}`).toBe(m.id);
    }
  });

  it('channels ship nested sets: web none, app live, staging live+beta, lab everything', () => {
    expect(CHANNEL_SHIPS.web).toEqual([]);
    expect(CHANNEL_SHIPS.app).toEqual(['live']);
    const fake = PAID_PACKS.map((p, i) => ({ ...p, status: (['live', 'beta', 'lab'] as const)[i % 3] }));
    expect(shippedPacks('web', fake)).toHaveLength(0);
    expect(shippedPacks('app', fake).every((p) => p.status === 'live')).toBe(true);
    expect(shippedPacks('staging', fake).map((p) => p.status)).not.toContain('lab');
    expect(shippedPacks('lab', fake)).toHaveLength(fake.length);
    // the generated module imports exactly the shipped packs, in manifest order
    const src = paidPacksModule('app', '/x', fake);
    const imported = [...src.matchAll(/import \{ (\w+) \}/g)].map((m) => m[1]);
    expect(imported).toEqual(shippedPacks('app', fake).map((p) => p.exportName));
  });

  it('the store sells exactly the live packs (a pack leaving live must leave bundle.all, its copy and RevenueCat)', () => {
    const live = shippedPacks('app').map((p) => p.entitlement);
    expect(new Set(PACK_IDS)).toEqual(new Set(live));
    expect(new Set(PRODUCTS.find((p) => p.id === BUNDLE_ID)?.grants)).toEqual(new Set(live));
    for (const id of live) expect(PRODUCTS.some((p) => p.id === id && p.kind === 'expansion'), id).toBe(true);
  });
});
