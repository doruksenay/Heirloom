import type { Ctx } from '../types';
import { peekCrime } from '../base/street-law';

// The crime state and justice helpers moved to the base game in round 4, so the free street life and this
// pack share one record (p.ext.crime). Re-exported here so the pack's files keep their imports.
export * from '../base/street-law';

/** In the crew from the gang offer now. */
export const inCrew = (c: Ctx): boolean => c.h.has('gang');
/** Works with a crew, or once planned a heist with one; everyone else only has acquaintances from the old days. */
export const hadCrew = (c: Ctx): boolean => inCrew(c) || (peekCrime(c.p)?.lastHeistYear ?? 0) > 0;

const SEAL_CARDS = ['crime.sealed', 'crime.a_expunge', 'crime.b_expunge'];
/** Another card about sealing the record came up in the last eight years: one application at a time (round 8, #79). */
export const sealAsked = (c: Ctx, self: string): boolean =>
  SEAL_CARDS.some((id) => id !== self && c.p.eventLastAge[id] !== undefined && c.age - c.p.eventLastAge[id] < 8);
