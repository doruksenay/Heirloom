import type { Ctx } from '../types';
import { when } from '../locks';
import { companyOf } from '../shared/boss-state';

// The Boss company state lives in the shared layer (content/shared/boss-state.ts) because free code reads it too
// (engine/goals.ts, the Crime pack). Re-exported here so the pack's own files keep their imports.
export * from '../shared/boss-state';

// why a company activity is locked (content/locks.ts), for the Boss pack's two activity lists
export const needCompany = when((c) => !companyOf(c.p), 'Start a company first', 'Önce bir şirket kur');
export const needCash = when((c) => companyOf(c.p)!.cash < 0, 'The company account is in the red', 'Şirketin kasası ekside');
/** Runs a company or can still found one: later the rows about it are about nothing. */
export const canHaveCompany = (c: Ctx) => !!companyOf(c.p) || c.age <= FOUND_MAX_AGE;
export const FOUND_MAX_AGE = 75;
