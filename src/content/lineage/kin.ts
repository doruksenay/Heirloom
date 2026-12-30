import type { Ctx } from '../types';
import type { Person } from '../../engine/types';

// The next generation as Lineage cards see it. No rng.

const childrenOf = (c: Ctx, kind: 'child' | 'sibling'): Person[] =>
  c.p.relations.filter((r) => r.kind === kind).flatMap((r) => c.s.people[r.personId]?.childIds ?? []).map((id) => c.s.people[id]).filter((q) => q && q.id !== c.p.id && q.deathYear === undefined);

/** Living grandchildren. */
export const grandkids = (c: Ctx): Person[] => childrenOf(c, 'child');

/** Living children, grandchildren, nieces and nephews aged lo..hi. */
export const youngKin = (c: Ctx, lo = 0, hi = 200): Person[] =>
  [...c.h.relatives('child').map((r) => r.person), ...grandkids(c), ...childrenOf(c, 'sibling')].filter((q) => c.h.ageOf(q) >= lo && c.h.ageOf(q) <= hi);
