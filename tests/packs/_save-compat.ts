// Pack lab: saves made with every pack (closed alpha players use the staging build, where all packs are owned) must
// keep opening in every channel, including one where some or all paid packs are not shipped. Shared by
// save-compat.test.ts (every pack registered) and save-compat-nopaid.test.ts (no paid pack, the web build).
// The fixtures are real saves: two families in their second generation, written by an all-packs bot on 2026-12-11.
// Never regenerate them to make a test pass: a save that stops opening is a bug for real players.
import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { checkGame } from '../../src/platform/save-guard';
import { playYears } from './_bot';

export const FIXTURES = ['all-packs-gen2-7.json', 'all-packs-gen2-13.json'];

export function openAndPlay(file: string) {
  const raw = JSON.parse(readFileSync(new URL(`./fixtures/${file}`, import.meta.url), 'utf8'));
  const before = structuredClone(raw.player.ext);
  const c = checkGame(raw);
  expect(c.ok, c.ok ? '' : c.problems.join(', ')).toBe(true);
  if (!c.ok) return;
  const s = c.game;
  // nothing the packs wrote is thrown away on load
  expect(Object.keys(s.player.ext ?? {})).toEqual(expect.arrayContaining(Object.keys(before ?? {})));
  expect(s.player.ext?.boss).toEqual(before.boss);
  playYears(s, 99, 10);
  // still a valid save after playing on
  const again = checkGame(JSON.parse(JSON.stringify(s)));
  expect(again.ok).toBe(true);
}
