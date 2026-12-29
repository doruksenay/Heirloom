// Playtest round 4 (P0): a save with a missing part opened a blank white screen, and "Start a new family" on the
// summary deleted the whole family with one tap. These tests cover the checks, the backup and the rescue path.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ageUp, choose, continueAsChild, heirOptions, newGame } from '../src/engine/game';
import { createRng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { checkGame, cleanProfile, MIGRATIONS, SAVE_VERSION } from '../src/platform/save-guard';
import { readFileSync } from 'node:fs';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
});
const storage = await import('../src/platform/storage');

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const game = (seed = 4): GameState => newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile);
const KEY = 'heirloom.save.v1';
const BACKUP = 'heirloom.save.v1.backup';
const BROKEN = 'heirloom.save.v1.broken';
const without = (g: GameState, path: string) => {
  const copy = JSON.parse(JSON.stringify(g));
  const keys = path.split('.');
  let o = copy;
  for (const k of keys.slice(0, -1)) o = o[k];
  delete o[keys[keys.length - 1]];
  return copy;
};

describe('save checks', () => {
  it('accepts pre-statement saves and preserves the rescue path for a damaged bank statement', () => {
    const s = game();
    delete s.player.cashLedger;
    expect(checkGame(s).ok).toBe(true);
    const saved = { ...s, player: { ...s.player, cashLedger: [{ countryId: 'us', year: s.year, opening: 0, closing: 10, credits: null, debits: {} }] } };
    expect(checkGame(saved)).toEqual({ ok: false, problems: ['player.cashLedger damaged'] });
    expect(saved.player.cashLedger[0].credits).toBeNull();
  });

  it('opens a whole save as it is', () => {
    const g = game();
    const c = checkGame(JSON.parse(JSON.stringify(g)));
    expect(c.ok).toBe(true);
    if (c.ok) expect(c.repaired).toEqual([]);
  });

  it('refuses the saves that gave a white screen in the playtest, with a reason', () => {
    const g = game();
    for (const bad of [{ version: 1 }, without(g, 'dynasty'), without(g, 'player'), without(g, 'player.stats'), without(g, 'year'), 'text', null, [1, 2]]) {
      const c = checkGame(bad);
      expect(c.ok, JSON.stringify(bad).slice(0, 40)).toBe(false);
      if (!c.ok) expect(c.problems.length).toBeGreaterThan(0);
    }
  });

  it('refuses a save that lost part of the family instead of opening it emptier (round 5, P0)', () => {
    const g = game();
    for (const path of ['people', 'dynasty.heirlooms', 'dynasty.lives', 'dynasty.legacyScore', 'player.log', 'player.relations', 'player.home', 'player.flags', 'player.jobLevel']) {
      const c = checkGame(without(g, path));
      expect(c.ok, path).toBe(false);
      if (!c.ok) expect(c.problems.join(','), path).toContain(path);
    }
    // a person that is there but damaged, or a relation to someone who is gone
    const hurt = JSON.parse(JSON.stringify(g));
    const someone = Object.keys(hurt.people)[0];
    hurt.people[someone] = { name: 'x' };
    expect(checkGame(hurt).ok).toBe(false);
    const dangling = JSON.parse(JSON.stringify(g));
    delete dangling.people[dangling.player.relations[0].personId];
    expect(checkGame(dangling).ok).toBe(false);
  });

  it('fills in only bookkeeping the game rebuilds, and the game plays on', () => {
    const g = game();
    for (const path of ['enabledPacks', 'player.actionsThisYear', 'player.eventLastAge', 'dynasty.startYear']) {
      const c = checkGame(without(g, path));
      expect(c.ok, path).toBe(true);
      if (!c.ok) continue;
      expect(c.repaired.join(','), path).toContain(path);
      expect(() => {
        for (let i = 0; i < 3; i++) ageUp(c.game);
      }, path).not.toThrow();
    }
  });

  it('real saves pass with nothing filled in, life after life (no false alarms)', { timeout: 120_000 }, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = game(seed);
      const bot = createRng(seed);
      for (let gen = 0; gen < 3; gen++) {
        for (let y = 0; y < 110 && !s.dead; y++) {
          ageUp(s);
          let guard = 0;
          while (s.pending && guard++ < 6) choose(s, bot.pick(s.pending.choices.filter((c) => !c.disabled)).id);
          if (y % 9 === 0) {
            const c = checkGame(JSON.parse(JSON.stringify(s)));
            expect(c.ok, `seed ${seed} gen ${gen} year ${y}: ${c.ok ? '' : c.problems.join(',')}`).toBe(true);
            if (c.ok) expect(c.repaired, `seed ${seed} year ${y}`).toEqual([]);
          }
        }
        const heir = s.dead ? heirOptions(s)[0] : undefined;
        if (!heir) break;
        continueAsChild(s, heir.person.id);
        const c = checkGame(JSON.parse(JSON.stringify(s)));
        expect(c.ok && c.repaired.length === 0, `seed ${seed} after handover`).toBe(true);
      }
    }
  });

  it('never changes the save it was given', () => {
    const raw = without(game(), 'player.log');
    const before = JSON.stringify(raw);
    checkGame(raw);
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('refuses a save from a newer version, and migrates an older one step by step on a copy', () => {
    const g = JSON.parse(JSON.stringify(game()));
    expect(checkGame({ ...g, version: SAVE_VERSION + 1 }).ok).toBe(false);
    // a pretend version 0 save without a field that version 1 needs
    const old = { ...g, version: 0 };
    delete old.dynasty.heirlooms;
    expect(checkGame(old).ok).toBe(false); // no migration from 0 yet: refused, not guessed
    MIGRATIONS[0] = (s) => {
      s.dynasty.heirlooms = [];
    };
    try {
      const c = checkGame(old);
      expect(c.ok).toBe(true);
      if (c.ok) expect(c.game.version).toBe(SAVE_VERSION);
      expect(old.version).toBe(0);
      MIGRATIONS[0] = () => {
        throw new Error('boom');
      };
      const failed = checkGame(old);
      expect(failed.ok).toBe(false);
      if (!failed.ok) expect(failed.problems[0]).toContain('migration failed');
    } finally {
      delete MIGRATIONS[0];
    }
  });

  it('cleans a profile whose purchases are not a list ("ids is not iterable")', () => {
    const p = cleanProfile({ entitlements: null, settings: { themeId: 'evening' } }, profile);
    expect(p.entitlements).toEqual([]);
    expect(cleanProfile('nonsense', profile)).toBe(profile);
  });
});

describe('backup and rescue', () => {
  beforeEach(() => mem.clear());

  it('keeps a backup of the last good save, once a game year', () => {
    const g = game();
    storage.saveGame(g);
    expect(JSON.parse(mem.get(BACKUP)!).year).toBe(g.year);
    ageUp(g);
    storage.saveGame(g);
    expect(JSON.parse(mem.get(BACKUP)!).year).toBe(g.year);
  });

  it('a broken save is not opened, is kept aside untouched, and the backup is offered instead', () => {
    const g = game();
    storage.saveGame(g);
    const broken = '{"version":1}';
    mem.set(KEY, broken);
    const load = storage.loadFamily();
    expect(load.game).toBeNull();
    expect(load.broken?.problems.length).toBeGreaterThan(0);
    expect(load.broken?.backup?.player.id).toBe(g.player.id);
    expect(mem.get(KEY)).toBe(broken); // never overwritten by opening it
    expect(mem.get(BROKEN)).toBe(broken);
    const restored = storage.restoreBackup();
    expect(restored?.player.id).toBe(g.player.id);
    expect(storage.loadFamily().game?.player.id).toBe(g.player.id);
    expect(mem.get(BROKEN)).toBe(broken);
  });

  it('a save that is not even JSON is rescued the same way', () => {
    mem.set(KEY, '{"version":1, "player": {');
    const load = storage.loadFamily();
    expect(load.game).toBeNull();
    expect(load.broken?.backup).toBeNull();
    storage.setBrokenAside();
    expect(mem.get(KEY)).toBeUndefined();
    expect(mem.get(BROKEN)).toBe('{"version":1, "player": {');
  });

  it('the playtest case: people and heirlooms gone from the save. Rescue screen, and the backup is never overwritten', () => {
    const g = game(11);
    storage.saveGame(null); // the module remembers the last backup; start this test from a clean slate
    storage.saveGame(g);
    const good = mem.get(BACKUP)!;
    expect(JSON.parse(good).dynasty.heirlooms.length).toBe(g.dynasty.heirlooms.length);
    const bad = JSON.parse(JSON.stringify(g));
    bad.people = {};
    bad.player.relations = [];
    delete bad.dynasty.heirlooms;
    mem.set(KEY, JSON.stringify(bad));
    const load = storage.loadFamily();
    expect(load.game).toBeNull();
    expect(load.broken?.problems.join(',')).toContain('dynasty.heirlooms');
    expect(load.broken?.backup?.player.id).toBe(g.player.id);
    expect(mem.get(BACKUP)).toBe(good);
    expect(mem.get(BROKEN)).toBe(JSON.stringify(bad));
  });

  it('a save that needed bookkeeping filled in opens, keeps a copy as it was, and does not replace the backup until it is whole', () => {
    const g = game();
    storage.saveGame(g);
    const good = mem.get(BACKUP)!;
    const raw = JSON.stringify(without(g, 'player.actionsThisYear'));
    mem.set(KEY, raw);
    const load = storage.loadFamily();
    expect(load.game).not.toBeNull();
    expect(mem.get(BACKUP)).toBe(good);
    expect(mem.get(BROKEN)).toBe(raw);
    ageUp(load.game!);
    storage.saveGame(load.game!);
    expect(JSON.parse(mem.get(BACKUP)!).year).toBe(load.game!.year); // whole again after a year: now it is the backup
  });

  it('a save of the same family with fewer generations than the backup never replaces it', () => {
    const g = game();
    g.dynasty.generation = 3;
    g.dynasty.lives = [{ ...(g.dynasty.lives[0] ?? {}) } as any, {} as any];
    storage.saveGame(g);
    const good = mem.get(BACKUP)!;
    const fewer = JSON.parse(JSON.stringify(g)) as GameState;
    fewer.dynasty.generation = 1;
    fewer.dynasty.lives = [];
    ageUp(fewer);
    storage.saveGame(fewer);
    expect(mem.get(BACKUP)).toBe(good);
  });

  it('ending a family on purpose also drops its backup', () => {
    storage.saveGame(game());
    storage.saveGame(null);
    expect(mem.get(BACKUP)).toBeUndefined();
    expect(storage.loadBackup()).toBeNull();
  });
});

describe('the summary asks before deleting the family', () => {
  it('"Start a new family" opens a confirm instead of ending the family at once', () => {
    const src = readFileSync('src/ui/screens/Summary.tsx', 'utf8');
    expect(src).not.toMatch(/onClick=\{app\.endGame\}/);
    expect(src).toContain('setConfirmNew(true)');
    expect(src).toContain("T('Yes, delete this family')");
  });

  it('every way to end a family asks the same question, with Cancel as the main button (round 5)', () => {
    for (const f of ['src/ui/screens/Summary.tsx', 'src/ui/screens/Settings.tsx', 'src/ui/screens/Rescue.tsx', 'src/ui/App.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).toContain('<ConfirmEnd');
      expect(src, f).not.toMatch(/style=\{\{ color: 'var\(--bad\)' \}\}/);
    }
    const c = readFileSync('src/ui/ConfirmEnd.tsx', 'utf8');
    expect(c.indexOf('btn primary')).toBeLessThan(c.indexOf('btn small danger'));
    expect(c).toContain('ref={cancel}');
  });
});
