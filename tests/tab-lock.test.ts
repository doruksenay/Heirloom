// Web alpha: two tabs of the game must never overwrite each other's saves (platform/tab-lock.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame, ageUp, choose } from '../src/engine/game';
import type { GameState, Profile } from '../src/engine/types';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
});
const lock = await import('../src/platform/tab-lock');
const storage = await import('../src/platform/storage');

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const game = (): GameState => newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed: 5 }, profile);
const play = (s: GameState, n: number) => {
  for (let i = 0; i < n && !s.dead; i++) {
    ageUp(s);
    while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
  }
};

/** A fake window that delivers storage events the way a browser does to the OTHER tabs. */
function fakeWindow() {
  const handlers: Record<string, ((e: unknown) => void)[]> = {};
  return {
    addEventListener: (t: string, fn: (e: unknown) => void) => void (handlers[t] ??= []).push(fn),
    fire: (t: string, e: unknown) => (handlers[t] ?? []).forEach((fn) => fn(e)),
  };
}

beforeEach(() => {
  mem.clear();
  lock.resetTabLock();
});

describe('two-tab save guard', () => {
  it('without a claim (phones, tests) every write goes through', () => {
    expect(lock.tabIsCurrent()).toBe(true);
    storage.saveGame(game());
    expect(mem.get('heirloom.save.v1')).toBeTruthy();
  });

  it('an older tab stops writing once a newer tab claims, even if it missed the storage event', () => {
    lock.claimTab(null); // tab A
    const a = game();
    play(a, 10);
    storage.saveGame(a);
    // tab B opens: it claims the key (in a real browser B runs its own copy of this module)
    mem.set('heirloom.tab.v1', 'tab-b');
    const fromB = JSON.stringify({ ...a, year: a.year + 30 });
    mem.set('heirloom.save.v1', fromB);
    // A keeps playing and tries to save: refused, B's newer save stays
    play(a, 3);
    storage.saveGame(a);
    expect(mem.get('heirloom.save.v1')).toBe(fromB);
    expect(lock.isTabStale()).toBe(true);
    storage.saveProfile(profile);
    expect(mem.has('heirloom.profile.v1')).toBe(false);
  });

  it('the storage event from the newer tab marks this tab stale at once and tells the UI', () => {
    const w = fakeWindow();
    const me = lock.claimTab(w as unknown as Window);
    const seen: number[] = [];
    lock.onTabStale(() => seen.push(1));
    w.fire('storage', { key: 'heirloom.save.v1', newValue: '{}' });
    expect(lock.isTabStale()).toBe(false);
    w.fire('storage', { key: 'heirloom.tab.v1', newValue: me });
    expect(lock.isTabStale()).toBe(false);
    w.fire('storage', { key: 'heirloom.tab.v1', newValue: 'someone-else' });
    expect(lock.isTabStale()).toBe(true);
    expect(seen).toEqual([1]);
  });

  it('the newest tab keeps saving normally', () => {
    lock.claimTab(null);
    const g = game();
    play(g, 4);
    storage.saveGame(g);
    expect(JSON.parse(mem.get('heirloom.save.v1')!).year).toBe(g.year);
    expect(lock.tabIsCurrent()).toBe(true);
  });
});
