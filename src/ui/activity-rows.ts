import type { ActivityDef, Ctx } from '../content/types';
import { allowedInJail } from '../engine/game';

// What the Activities screen shows for one activity: whether the row is there at all, whether it is open, and the reason
// under it when it is not. `c` is built on a throwaway copy of the save, so nothing here can change the life.

export interface ActivityRow {
  a: ActivityDef;
  ok: boolean;
  /** Why it is locked (undefined while open). */
  why?: string;
}

export function activityRow(a: ActivityDef, c: Ctx): ActivityRow | undefined {
  if (c.age < a.minAge || (a.maxAge !== undefined && c.age > a.maxAge)) return undefined;
  const open = !a.available || a.available(c);
  if (!open && a.hideWhenUnavailable) return undefined;
  if (a.onlyWhere && !a.onlyWhere(c)) return undefined;
  const jailed = c.p.jailYears > 0 && !allowedInJail(a);
  if (open && !jailed) return { a, ok: true };
  return { a, ok: false, why: jailed ? c.t('Not in prison', 'Hapisteyken olmaz') : lockedBecause(a, c) };
}

/** playtest round 2 (#9): say why something is greyed out. The activity's own reason first, then the money. */
function lockedBecause(a: ActivityDef, c: Ctx): string {
  return a.lockReason?.(c) || (moneyGap(a, c) ? c.t('Not enough money', 'Para yetmiyor') : c.t('Not right now', 'Şu an olmaz'));
}

/** Whether money is all that keeps an activity locked: `available` is pure, so ask it again with deep pockets. */
function moneyGap(a: ActivityDef, c: Ctx): boolean {
  if (!a.available) return false;
  const was = c.p.money;
  try {
    c.p.money = Number.MAX_SAFE_INTEGER / 4;
    return a.available(c);
  } finally {
    c.p.money = was;
  }
}
