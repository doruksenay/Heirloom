import type { GameState, Person } from '../types';
import type { CharacterLineage, ParentLink } from './schema';

/**
 * Character System V2 lineage: who a person's dna came from (birth parents) and who raised them (adoptive, step).
 * V1 engine/skin.ts parentsOf answers from the CURRENT player's point of view, so it changes when an heir takes over.
 * These functions answer from the state as it is now too, but keep.ts stores the answer the first time a character
 * is kept and never asks again: a later heir cannot change anyone's dna.
 *
 * Sources, strongest first:
 * - a person whose `childIds` lists q (a grandchild's or niece's parent; set by the game, not by the point of view);
 * - q is the player: the player's mother and father relations that are not step;
 * - q is the player's sibling: the same parents;
 * - q is the player's child: the player and `coParentId` - unless the player's flags say `adopted:<q.id>`, then the
 *   birth parents are unknown and the player (and coParentId) go to raisedBy as 'adoptive'.
 * Anyone else (founders' parents, partners, friends, grandparents) has unknown birth parents.
 */

const UNKNOWN: ParentLink = { kind: 'unknown' };
const known = (p: Person): ParentLink => ({ kind: 'known', personId: p.id });

/** Whether the current player adopted q (adoption.ts: flag `adopted:<id>` on the adopter). */
export function adoptedByPlayer(s: GameState, q: Person): boolean {
  return s.player.flags?.[`adopted:${q.id}`] !== undefined;
}

/** The player's own non-step parents on record, mother first. */
function playerParents(s: GameState): Person[] {
  const p = s.player;
  const of = (kind: 'mother' | 'father') => p.relations.filter((r) => r.kind === kind && !r.step && s.people[r.personId]).map((r) => s.people[r.personId]);
  return [...of('mother'), ...of('father')];
}

/** Two birth parents, mother first when the genders differ; a missing one is unknown. */
function pair(a: Person | undefined, b: Person | undefined): [ParentLink, ParentLink] {
  if (a && b && a.gender === 'male' && b.gender === 'female') [a, b] = [b, a];
  return [a ? known(a) : UNKNOWN, b && b.id !== a?.id ? known(b) : UNKNOWN];
}

export function birthParentsOf(s: GameState, q: Person): [ParentLink, ParentLink] {
  const p = s.player;
  if (q.id !== p.id && adoptedByPlayer(s, q)) return [UNKNOWN, UNKNOWN];
  // the game's own parent-child records do not depend on who is playing
  const recorded = Object.values(s.people).filter((x) => x.id !== q.id && x.childIds?.includes(q.id));
  if (recorded.length) {
    const other = recorded[1] ?? (q.coParentId && q.coParentId !== recorded[0].id ? s.people[q.coParentId] : undefined);
    return pair(recorded[0], other);
  }
  if (q.id === p.id) {
    const ps = playerParents(s);
    return pair(ps[0], ps[1]);
  }
  const r = p.relations.find((x) => x.personId === q.id);
  if (r?.kind === 'sibling') {
    const ps = playerParents(s);
    return pair(ps[0], ps[1]);
  }
  if (r?.kind === 'child') return pair(p, q.coParentId ? s.people[q.coParentId] : undefined);
  return [UNKNOWN, UNKNOWN];
}

export function raisedByOf(s: GameState, q: Person): NonNullable<CharacterLineage['raisedBy']> {
  const p = s.player;
  const out: NonNullable<CharacterLineage['raisedBy']> = [];
  if (q.id !== p.id && adoptedByPlayer(s, q)) {
    out.push({ personId: p.id, role: 'adoptive' });
    if (q.coParentId && s.people[q.coParentId]) out.push({ personId: q.coParentId, role: 'adoptive' });
    return out;
  }
  const r = p.relations.find((x) => x.personId === q.id);
  // the player's step-parents raised the player, and the player's brothers and sisters with them
  if (q.id === p.id || r?.kind === 'sibling')
    for (const x of p.relations) if ((x.kind === 'mother' || x.kind === 'father') && x.step && s.people[x.personId]) out.push({ personId: x.personId, role: 'step' });
  return out;
}

/** The full lineage record (origin from how many birth parents are known). */
export function lineageOf(s: GameState, q: Person): CharacterLineage {
  const birth = birthParentsOf(s, q);
  const n = birth.filter((b) => b.kind === 'known').length;
  const raisedBy = raisedByOf(s, q);
  const out: CharacterLineage = { birth, origin: n === 2 ? 'inherited' : n === 1 ? 'half-known' : 'founder' };
  if (raisedBy.length) out.raisedBy = raisedBy;
  return out;
}
