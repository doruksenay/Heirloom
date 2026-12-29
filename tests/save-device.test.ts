// Launch P0 (gap doc T21): on phones the save lives in localStorage with a Capacitor Preferences mirror. These tests
// cover what an update or the OS can do to the two copies, so no dynasty becomes unreachable.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame, ageUp, choose } from '../src/engine/game';
import type { GameState, Profile } from '../src/engine/types';

const mem = new Map<string, string>();
const prefs = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
});
vi.mock('../src/platform/native', () => ({ isNative: () => true, platform: () => 'ios' }));
const storage = await import('../src/platform/storage');
storage.mirror.load = async () => ({
  get: async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null }),
  set: async ({ key, value }: { key: string; value: string }) => void prefs.set(key, value),
  remove: async ({ key }: { key: string }) => void prefs.delete(key),
});
const KEY = 'heirloom.save.v1';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const game = (seed = 3, name = 'Stone'): GameState =>
  newGame({ firstName: 'Ada', lastName: name, gender: 'female', countryId: 'us', city: 'Denver', seed }, profile);
const playYears = (s: GameState, n: number) => {
  for (let i = 0; i < n && !s.dead; i++) {
    ageUp(s);
    while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
  }
};
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mem.clear();
  prefs.clear();
});

describe('save on a phone (localStorage + Preferences mirror)', () => {
  it('every save is mirrored to Preferences', async () => {
    const g = game();
    storage.saveGame(g);
    await flush();
    expect(prefs.get(KEY)).toBe(mem.get(KEY));
  });

  it('comes back from Preferences when the OS cleared WebView storage (or the WebView origin changed)', async () => {
    const g = game();
    playYears(g, 5);
    storage.saveGame(g);
    await flush();
    mem.clear();
    await storage.initStorage();
    const back = storage.loadFamily();
    expect(back.game?.year).toBe(g.year);
    expect(back.game?.dynasty.familyName).toBe(g.dynasty.familyName);
  });

  it('a mirror that lagged behind never replaces a newer save (app closed mid-write)', async () => {
    const g = game();
    storage.saveGame(g);
    await flush();
    const old = prefs.get(KEY)!;
    playYears(g, 6);
    mem.set(KEY, JSON.stringify(g)); // localStorage got the newer year, the mirror did not
    prefs.set(KEY, old);
    await storage.initStorage();
    expect(storage.loadFamily().game?.year).toBe(g.year);
    expect(prefs.get(KEY)).toBe(mem.get(KEY)); // and the mirror is healed
  });

  it('a mirror that is further along wins over an older localStorage copy of the same family', async () => {
    const g = game();
    const before = JSON.stringify(g);
    playYears(g, 4);
    mem.set(KEY, before);
    prefs.set(KEY, JSON.stringify(g));
    await storage.initStorage();
    expect(storage.loadFamily().game?.year).toBe(g.year);
  });

  it('a damaged localStorage copy is replaced by a good mirror', async () => {
    const g = game();
    mem.set(KEY, '{"dynasty": ');
    prefs.set(KEY, JSON.stringify(g));
    await storage.initStorage();
    expect(storage.loadFamily().game?.year).toBe(g.year);
  });

  it('a missing mirror is written from localStorage at launch', async () => {
    const g = game();
    mem.set(KEY, JSON.stringify(g));
    await storage.initStorage();
    expect(prefs.get(KEY)).toBe(mem.get(KEY));
  });

  it('pickCopy keeps the local copy when the two are different families (the newer family is the one just started)', () => {
    const a = JSON.stringify(game(1, 'Stone'));
    const b = JSON.stringify(game(2, 'Reed'));
    expect(storage.pickCopy(a, b)).toBe(a);
    expect(storage.pickCopy(null, b)).toBe(b);
    expect(storage.pickCopy(a, null)).toBe(a);
  });

  it('every stored key is restored, not only the family save', () => {
    expect([...storage.STORED_KEYS].sort()).toEqual(
      ['heirloom.daily.v1', 'heirloom.mode.v1', 'heirloom.profile.v1', 'heirloom.save.v1', 'heirloom.save.v1.backup', 'heirloom.save.v1.broken', 'heirloom.save.v1.kept'].sort(),
    );
  });
});
