// Launch P0 (gap doc T1/T2 + refunds): a keyless phone build unlocked every purchase for free, the test store could
// reach a release build, and "restore" only ever added entitlements, so a refunded pack stayed unlocked.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUNDLE_ID, NoStoreProvider, PACK_IDS, PLUS_ID, STORE_ENTITLEMENTS, TEST_STORE_MARK, pickStore, resultOfError, syncStoreEntitlements } from '../src/platform/purchases';

describe('which store a build gets', () => {
  it('a phone with a key sells for real; nothing else ever does', () => {
    expect(pickStore({ native: true, hasKey: true, testAllowed: false })).toBe('store');
    expect(pickStore({ native: true, hasKey: true, testAllowed: true })).toBe('store');
  });
  it('a keyless production phone build has no store, not a free one', () => {
    expect(pickStore({ native: true, hasKey: false, testAllowed: false })).toBe('off');
    expect(pickStore({ native: false, hasKey: false, testAllowed: false })).toBe('off');
  });
  it('dev and test builds keep the free test store', () => {
    expect(pickStore({ native: false, hasKey: false, testAllowed: true })).toBe('test');
    expect(pickStore({ native: true, hasKey: false, testAllowed: true })).toBe('test');
  });
  it('no store never unlocks, and never takes anything away', async () => {
    expect((await NoStoreProvider.purchase('pack.fame')).result).toBe('unavailable');
    expect(await NoStoreProvider.restore()).toBeNull();
    expect(await NoStoreProvider.current()).toBeNull();
  });
});

describe('owned packs follow the store', () => {
  it('a refunded pack goes away on the next sync', () => {
    expect(syncStoreEntitlements(['pack.fame', 'pack.boss'], ['pack.boss'])).toEqual(['pack.boss']);
  });
  it('a refunded bundle takes its packs with it, but a pack bought on its own stays', () => {
    const owned = [BUNDLE_ID, ...PACK_IDS];
    const after = syncStoreEntitlements(owned, ['pack.campus']);
    expect(after).toEqual(['pack.campus']);
  });
  it('a bundle and a single pack together do not clash', () => {
    const after = syncStoreEntitlements([], [BUNDLE_ID, 'pack.fame']);
    expect(new Set(after)).toEqual(new Set([BUNDLE_ID, ...PACK_IDS]));
  });
  it('restores after a reinstall', () => {
    expect(syncStoreEntitlements([], [PLUS_ID, 'pack.fame'])).toEqual([PLUS_ID, 'pack.fame']);
  });
  it('keeps what the store does not sell, and what a cloud gift code added', () => {
    const after = syncStoreEntitlements(['pack.fame', 'something.else', 'pack.eras'], [], ['pack.eras']);
    expect(after).toEqual(['something.else', 'pack.eras']);
  });
  it('the free Türkiye pack is not a store entitlement', () => {
    expect(STORE_ENTITLEMENTS.has('free.culture_tr')).toBe(false);
    expect(STORE_ENTITLEMENTS.has(PLUS_ID)).toBe(true);
  });
});

describe('purchase errors', () => {
  it('reads cancel, pending and failure', () => {
    expect(resultOfError({ userCancelled: true })).toBe('cancelled');
    expect(resultOfError({ code: '1' })).toBe('cancelled');
    expect(resultOfError({ code: '20' })).toBe('pending');
    expect(resultOfError({ code: 'PAYMENT_PENDING_ERROR' })).toBe('pending');
    expect(resultOfError({ code: '10' })).toBe('failed');
    expect(resultOfError(undefined)).toBe('failed');
  });
});

describe('release guard', () => {
  const guard = (content: string) => {
    const d = mkdtempSync(join(tmpdir(), 'rg-'));
    mkdirSync(join(d, 'assets'));
    writeFileSync(join(d, 'assets', 'index.js'), content);
    try {
      execFileSync('node', ['scripts/release-guard.mjs', d], { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  };
  it('fails a build that carries the test store, passes one that does not', () => {
    expect(guard(`var a="${TEST_STORE_MARK}"`)).toBe(false);
    expect(guard('var a=1')).toBe(true);
  });
});
