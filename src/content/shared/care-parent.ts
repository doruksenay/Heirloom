import type { Ctx } from '../types';

// Which parent is being looked after, and where they live now (playtest round 7, #60). The base game's parent_care and
// the Care pack both write it, so neither offers a move to someone who has already moved. State only, no text.
// Kept as year flags: the plain name (goals, ribbons, older saves) and one per person (`care_home:<id>`).

export type CareFlag = 'care_noticed' | 'care_parent' | 'care_moved' | 'care_home';

/** Marks the flag for this parent, and the plain flag. */
export function markCare(c: Ctx, flag: string, personId: string): void {
  c.h.flag(flag);
  c.h.flag(`${flag}:${personId}`);
}

/** Years since the flag was set for this parent, or -1. An older save's plain flag names nobody, so it counts for either. */
export function careSince(c: Ctx, flag: CareFlag, personId: string): number {
  const f = c.p.flags;
  const own = f[`${flag}:${personId}`];
  if (own !== undefined) return c.s.year - own;
  if (f[flag] === undefined || Object.keys(f).some((k) => k.startsWith(`${flag}:`))) return -1;
  return c.s.year - f[flag];
}

export const inCareHome = (c: Ctx, personId: string) => careSince(c, 'care_home', personId) >= 0;
/** Lives with the player (and has not gone on to a care home). */
export const movedIn = (c: Ctx, personId: string) => careSince(c, 'care_moved', personId) >= 0 && !inCareHome(c, personId);
/** No longer in their own home. */
export const placed = (c: Ctx, personId: string) => inCareHome(c, personId) || movedIn(c, personId);
