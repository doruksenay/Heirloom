// Launch P1 (Doruk 2026-12-10): a purchase recovery code that follows the player across Apple IDs and platforms,
// and the family as a file that can be loaded back on any phone.
import { describe, expect, it } from 'vitest';
import { CODE_LENGTH, appUserIdOf, formatCode, newRecoveryCode, parseCode } from '../src/platform/recovery';
import { FAMILY_FILE_KIND, familyFileName, readFamilyFile, toFamilyFile } from '../src/platform/family-file';
import { SAVE_VERSION } from '../src/platform/save-guard';
import { ageUp, choose, newGame } from '../src/engine/game';
import { newDailyGame } from '../src/engine/daily';
import type { GameState, Profile } from '../src/engine/types';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const game = (seed = 5): GameState => newGame({ firstName: 'Ada', lastName: 'Şahin', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile);

describe('purchase recovery code', () => {
  it('is 16 characters from the Crockford alphabet, different every time', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = newRecoveryCode();
      expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{16}$/);
      seen.add(c);
    }
    expect(seen.size).toBe(200);
    expect(CODE_LENGTH).toBe(16);
  });

  it('reads back whatever way it was typed', () => {
    const c = newRecoveryCode(() => new Uint8Array([...Array(16).keys()]));
    expect(c).toBe('0123456789ABCDEF');
    expect(parseCode(formatCode(c))).toBe(c);
    expect(parseCode(' 0123 4567-89ab cdef ')).toBe(c);
    expect(parseCode('O123-4567-89AB-CDEF')).toBe(c); // O read as 0
    expect(parseCode('0I23-4567-89AB-CDEF')).toBe(c); // I read as 1
    expect(parseCode('0123-4567-89AB-CDE')).toBeNull();
    expect(parseCode('0123-4567-89AB-CDEU')).toBeNull(); // U is not in the alphabet
    expect(formatCode(c)).toBe('0123-4567-89AB-CDEF');
    expect(appUserIdOf(c)).toBe('hl_0123456789ABCDEF');
  });
});

describe('family file', () => {
  it('refuses a file from a newer version and says so; current and older files still load (round 5, #14)', () => {
    const file = JSON.parse(toFamilyFile(game(9)));
    expect(readFamilyFile(JSON.stringify({ ...file, v: 2 }))).toEqual({ ok: false, reason: 'newer' });
    // a newer format may keep the family somewhere else, and a newer save may sit in a current envelope or bare
    expect(readFamilyFile(JSON.stringify({ kind: FAMILY_FILE_KIND, v: 2, families: [] }))).toEqual({ ok: false, reason: 'newer' });
    const newerSave = { ...file.family, version: SAVE_VERSION + 1 };
    expect(readFamilyFile(JSON.stringify({ ...file, family: newerSave }))).toEqual({ ok: false, reason: 'newer' });
    expect(readFamilyFile(JSON.stringify(newerSave))).toEqual({ ok: false, reason: 'newer' });
    expect(readFamilyFile(JSON.stringify(file)).ok).toBe(true);
    const { v: _v, ...noVersion } = file;
    expect(readFamilyFile(JSON.stringify(noVersion)).ok).toBe(true);
  });

  it('round-trips a family that has lived a while', () => {
    const g = game();
    for (let i = 0; i < 12; i++) {
      ageUp(g);
      while (g.pending) choose(g, g.pending.choices.find((c) => !c.disabled)!.id);
    }
    const text = toFamilyFile(g, new Date('2026-12-10T10:00:00Z'));
    expect(JSON.parse(text).kind).toBe(FAMILY_FILE_KIND);
    const r = readFamilyFile(text);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.game.year).toBe(g.year);
      expect(r.game.player.id).toBe(g.player.id);
      expect(r.summary).toMatchObject({ familyName: g.dynasty.familyName, generation: g.dynasty.generation, year: g.year });
    }
  });

  it('accepts a bare save too', () => {
    const g = game(6);
    expect(readFamilyFile(JSON.stringify(g)).ok).toBe(true);
  });

  it('refuses other files and damaged families with a reason, never half-loads', () => {
    expect(readFamilyFile('hello')).toEqual({ ok: false, reason: 'not-json' });
    expect(readFamilyFile('{"a":1}')).toEqual({ ok: false, reason: 'not-a-family-file' });
    const broken = JSON.parse(toFamilyFile(game(7)));
    delete broken.family.dynasty.lives;
    const r = readFamilyFile(JSON.stringify(broken));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('damaged');
  });

  it('a Daily Challenge life is not a family', () => {
    const d = newDailyGame('2026-12-10', profile);
    expect(readFamilyFile(toFamilyFile(d))).toEqual({ ok: false, reason: 'not-a-family-file' });
  });

  it('names the file after the family and the day, safe for any file system', () => {
    const g = game(8);
    g.dynasty.familyName = 'Şahin / Öz';
    expect(familyFileName(g, new Date('2026-12-10T10:00:00Z'))).toBe('heirloom-sahinoz-2026-12-10.json');
  });
});
