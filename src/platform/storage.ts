import type { GameState, Profile } from '../engine/types';
import { isNative } from './native';
import { checkGame, cleanProfile } from './save-guard';

// Saves live in localStorage; on phones every write is mirrored to Capacitor Preferences.
const GAME_KEY = 'heirloom.save.v1';
const PROFILE_KEY = 'heirloom.profile.v1';
/** Today's Daily Challenge life, kept apart so it never touches the family saga. */
const DAILY_KEY = 'heirloom.daily.v1';
/** Which of the two saves is on screen: 'family' or 'daily'. */
const MODE_KEY = 'heirloom.mode.v1';
/** The last family save that passed the checks (save-guard.ts), refreshed once a game year and on every load. */
const BACKUP_KEY = 'heirloom.save.v1.backup';
/** A family save that failed the checks, kept as it was and never overwritten by the game. */
const BROKEN_KEY = 'heirloom.save.v1.broken';

/** First launch follows the phone's language: Turkish phones start in Turkish. */
function deviceLang(): 'en' | 'tr' {
  try {
    return (navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en';
  } catch {
    return 'en';
  }
}

export const DEFAULT_PROFILE: Profile = {
  entitlements: [],
  settings: { themeId: 'evening', language: deviceLang(), adultContent: false, sound: true },
};

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown, isRaw = false) {
  const raw = value === null ? null : isRaw ? (value as string) : JSON.stringify(value);
  try {
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
  } catch {
    /* storage can be unavailable (private mode); the game still runs in memory */
  }
  if (isNative()) {
    // the OS may clear WebView storage; Preferences survives, so mirror every save there
    void import('@capacitor/preferences').then(({ Preferences }) =>
      raw === null ? Preferences.remove({ key }) : Preferences.set({ key, value: raw }),
    );
  }
}

/** On phones, restore saves from Preferences into localStorage before the game reads them. */
export async function initStorage(): Promise<void> {
  if (!isNative()) return;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    for (const key of [GAME_KEY, PROFILE_KEY, DAILY_KEY, MODE_KEY, BACKUP_KEY, BROKEN_KEY]) {
      const { value } = await Preferences.get({ key });
      if (value !== null) localStorage.setItem(key, value);
    }
  } catch {
    /* fall back to whatever localStorage has */
  }
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** What opening the family save found: the game, or a save that failed its checks and what can bring it back. */
export interface FamilyLoad {
  game: GameState | null;
  /** Set when a family save exists but cannot be opened. The save itself stays in storage, untouched. */
  broken?: { problems: string[]; backup: GameState | null };
}

/** The backup, if there is one and it passes the checks. */
export function loadBackup(): GameState | null {
  const b = read<unknown>(BACKUP_KEY);
  const c = b ? checkGame(b) : null;
  return c?.ok ? c.game : null;
}

/**
 * Opens the family save. A save that is not JSON, comes from a newer version, cannot be migrated or misses a part the
 * game needs is not opened: it is copied aside (BROKEN_KEY) and left where it is, and the caller gets the backup to
 * offer instead. Nothing here ever deletes or overwrites the save.
 */
export function loadFamily(): FamilyLoad {
  const raw = readRaw(GAME_KEY);
  if (!raw) return { game: null };
  let parsed: unknown;
  let problems: string[];
  try {
    parsed = JSON.parse(raw);
    const c = checkGame(parsed);
    if (c.ok) {
      // a whole save is the newest backup. One that needed bookkeeping filled in opens, but a copy of it as it was is
      // kept aside and it never becomes the backup as it stands (round 5, P0)
      if (!c.repaired.length) writeBackup(raw, c.game);
      else if (readRaw(BROKEN_KEY) !== raw) write(BROKEN_KEY, raw, true);
      return { game: c.game };
    }
    problems = c.problems;
  } catch {
    problems = ['not JSON'];
  }
  if (readRaw(BROKEN_KEY) !== raw) write(BROKEN_KEY, raw, true);
  return { game: null, broken: { problems, backup: loadBackup() } };
}

let backedUp = '';
/** One backup a game year per life; the family name is in it because every new family's first player has the same id. */
const backupKey = (g: GameState) => `${g.dynasty?.familyName}:${g.dynasty?.startYear}:${g.player.id}:${g.year}`;
function writeBackup(raw: string, g: GameState) {
  backedUp = backupKey(g);
  if (shrinks(g)) return;
  write(BACKUP_KEY, raw, true);
}

/**
 * Round 5 (P0): the last line of defence for the backup. A family only ever gains finished lives and generations, so
 * a save of the same family with fewer of them than the backup has lost something, and it does not replace the backup.
 */
function shrinks(g: GameState): boolean {
  const b = read<GameState>(BACKUP_KEY);
  if (!b?.dynasty || !Array.isArray(b.dynasty.lives)) return false;
  const same = b.dynasty.familyName === g.dynasty.familyName && b.dynasty.startYear === g.dynasty.startYear;
  return same && (g.dynasty.lives.length < b.dynasty.lives.length || g.dynasty.generation < b.dynasty.generation);
}

/** Kept for old callers and tests: the family save if it opens, otherwise null. */
export const loadGame = () => loadFamily().game;

/** Saves the family. Once a game year, a save that passes the checks also becomes the backup. */
export const saveGame = (g: GameState | null) => {
  write(GAME_KEY, g);
  if (g === null) {
    // a family ended on purpose: its backup goes with it, so "restore" never brings back a family the player closed
    backedUp = '';
    write(BACKUP_KEY, null);
    return;
  }
  const key = backupKey(g);
  if (key === backedUp) return;
  // only a save that passes every check as it is, with nothing filled in, may replace the backup
  const c = checkGame(g);
  if (c.ok && !c.repaired.length) writeBackup(JSON.stringify(g), g);
};

/** Puts the backup back as the family save (the broken save stays aside). */
export function restoreBackup(): GameState | null {
  const b = loadBackup();
  if (b) write(GAME_KEY, b);
  return b;
}

/** Gives up on a save that will not open: it is kept aside (BROKEN_KEY) and the family slot is emptied. */
export function setBrokenAside(): void {
  const raw = readRaw(GAME_KEY);
  if (raw && readRaw(BROKEN_KEY) !== raw) write(BROKEN_KEY, raw, true);
  write(GAME_KEY, null);
}

export const loadProfile = (): Profile => cleanProfile(read<unknown>(PROFILE_KEY), DEFAULT_PROFILE);
export const saveProfile = (p: Profile) => write(PROFILE_KEY, p);
export const loadDaily = () => {
  const c = checkGame(read<unknown>(DAILY_KEY), { daily: true });
  return c.ok ? c.game : null;
};
export const saveDaily = (g: GameState | null) => write(DAILY_KEY, g);
export const loadMode = (): 'family' | 'daily' => (read<string>(MODE_KEY) === 'daily' ? 'daily' : 'family');
export const saveMode = (m: 'family' | 'daily') => write(MODE_KEY, m);

/**
 * Replaces both saves and the profile at once and waits until the phone's Preferences have them too, so a reload
 * right after (restoring a family from the cloud) cannot bring the old saves back from Preferences.
 */
export async function replaceAll(family: GameState | null, daily: GameState | null, profile: Profile): Promise<void> {
  const entries: [string, unknown][] = [
    [GAME_KEY, family],
    [DAILY_KEY, daily],
    [PROFILE_KEY, profile],
    [MODE_KEY, 'family'],
  ];
  for (const [key, value] of entries) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* see write() */
    }
  }
  if (!isNative()) return;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    for (const [key, value] of entries) {
      if (value === null) await Preferences.remove({ key });
      else await Preferences.set({ key, value: JSON.stringify(value) });
    }
  } catch {
    /* localStorage has them */
  }
}
