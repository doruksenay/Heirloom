import type { GameState, Profile } from '../engine/types';

/**
 * Web alpha save safety. A browser keeps the family in localStorage, which the player can clear and which Safari
 * deletes after 7 days without a visit (unless the game is added to the Home Screen). The only copy that survives
 * that is a family file, so the game reminds the player to save one:
 *  - 'first': never saved a file, and the family has some history (an heir, or the founder is 12+);
 *  - 'newgen': a new generation since the last file;
 *  - 'week': the last file is 7+ days old and the family has moved on since.
 * "Later" hides the reminder for two days. Only used in the public web build (platform/channel.ts).
 */
export type NudgeReason = 'first' | 'newgen' | 'week';

const DAY = 86_400_000;

export function familyNudge(profile: Profile, family: GameState | null, now = Date.now()): NudgeReason | null {
  if (!family || family.dead || family.daily) return null;
  if (profile.familyNudgeSnoozed && now - Date.parse(profile.familyNudgeSnoozed) < 2 * DAY) return null;
  const gen = family.dynasty.generation;
  const last = profile.familyExport;
  if (!last) {
    const age = family.year - family.player.birthYear;
    return gen >= 2 || age >= 12 ? 'first' : null;
  }
  if (gen > last.gen) return 'newgen';
  if (now - Date.parse(last.at) >= 7 * DAY && family.year > last.year) return 'week';
  return null;
}

/** The profile after a family file was saved. */
export const withExport = (p: Profile, g: GameState, now = new Date()): Profile => ({
  ...p,
  familyExport: { at: now.toISOString(), gen: g.dynasty.generation, year: g.year },
  familyNudgeSnoozed: undefined,
});

/** Asks the browser not to evict our storage under pressure (Chrome, Firefox; Safari decides by itself). */
export async function askPersistentStorage(): Promise<boolean> {
  try {
    const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!s?.persist) return false;
    if (await s.persisted?.()) return true;
    return await s.persist();
  } catch {
    return false;
  }
}
