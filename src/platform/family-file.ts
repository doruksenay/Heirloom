import type { GameState } from '../engine/types';
import { SAVE_VERSION, checkGame } from './save-guard';

/**
 * Family save as a file (launch P1, Doruk 2026-12-10): the player can keep a copy of the family outside the app
 * (Files, Drive, mail) and load it back on any phone or after a reinstall. Plain JSON with a small envelope, so a
 * file from another app or a damaged file is refused with a reason, never half-loaded.
 */
export const FAMILY_FILE_KIND = 'heirloom-family';
/** The file format this version writes. Files up to it load; a higher one comes from a newer game and is refused. */
export const FAMILY_FILE_VERSION = 1;

export interface FamilyFile {
  kind: typeof FAMILY_FILE_KIND;
  v: typeof FAMILY_FILE_VERSION;
  exportedAt: string;
  family: GameState;
}

export function familyFileName(g: GameState, now = new Date()): string {
  const name = (g.dynasty.familyName || 'family').replace(/ı/g, 'i').normalize('NFKD').replace(/[^\w-]+/g, '').toLowerCase() || 'family';
  return `heirloom-${name}-${now.toISOString().slice(0, 10)}.json`;
}

export function toFamilyFile(g: GameState, now = new Date()): string {
  const file: FamilyFile = { kind: FAMILY_FILE_KIND, v: FAMILY_FILE_VERSION, exportedAt: now.toISOString(), family: g };
  return JSON.stringify(file);
}

export type ReadFamilyFile =
  | { ok: true; game: GameState; summary: { familyName: string; generation: number; player: string; year: number } }
  | { ok: false; reason: 'not-json' | 'not-a-family-file' | 'newer' | 'damaged'; problems?: string[] };

/** Reads a family file. A bare save (the raw JSON the game stores) is accepted too. Runs the same checks as a load. */
export function readFamilyFile(text: string): ReadFamilyFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  const env = raw as Partial<FamilyFile> | null;
  const isFile = !!env && typeof env === 'object' && env.kind === FAMILY_FILE_KIND;
  if (isFile && Number(env.v) > FAMILY_FILE_VERSION) return { ok: false, reason: 'newer' };
  const save = isFile ? env.family : raw;
  if (!save || typeof save !== 'object' || !('dynasty' in save) || !('player' in save)) return { ok: false, reason: 'not-a-family-file' };
  if (Number((save as Partial<GameState>).version) > SAVE_VERSION) return { ok: false, reason: 'newer' };
  const c = checkGame(save);
  if (!c.ok) return { ok: false, reason: 'damaged', problems: c.problems };
  if (c.game.daily) return { ok: false, reason: 'not-a-family-file' }; // a Daily Challenge life is not a family
  const g = c.game;
  return { ok: true, game: g, summary: { familyName: g.dynasty.familyName, generation: g.dynasty.generation, player: `${g.player.firstName} ${g.player.lastName}`, year: g.year } };
}
