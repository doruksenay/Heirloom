import type { GameState, Person } from './types';
import { IDENTITY_BY_ID, PORTRAIT_IDENTITIES, type PortraitIdentity, type PortraitStage } from '../content/portraits/identities';
import { skinTone } from './skin';
import { ageOf } from './context';

/**
 * Portrait identity manager. Every person is drawn as one painted identity for their whole life
 * (content/portraits/identities.ts); only the age stage changes. The choice depends on gender and skin tone
 * (engine/skin.ts) and, among the identities that fit, on a hash of the person's id, so it needs no RNG and
 * gives the same face on every screen. Once known it is stored on the person (`portrait`), so a save keeps
 * its faces when the pool grows or a relative becomes the player.
 *
 * Close family should not share a face: identities already stored on the player and the player's relatives are
 * skipped while another one fits. When none does, the face repeats rather than taking the wrong gender or tone.
 */

export type { PortraitStage };

export function ageStage(age: number): PortraitStage {
  if (age < 3) return 'baby';
  if (age < 13) return 'child';
  if (age < 20) return 'teen';
  if (age < 45) return 'adult';
  if (age < 65) return 'middle';
  return 'old';
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The identities that fit a gender and tone, in this person's order of preference. Only an exact tone fits: a face
 * never takes another skin tone to fill a gap (the person keeps the drawn avatar until the pool has one). Rendezvous
 * hashing: adding an identity to the pool only moves the people who now rank it first, and stored choices never move.
 */
export function candidates(personId: string, gender: Person['gender'], tone: number, pool: PortraitIdentity[] = PORTRAIT_IDENTITIES): PortraitIdentity[] {
  return pool
    .filter((i) => i.gender === gender && i.skin === tone)
    .sort((a, b) => hash(personId + ':' + b.id) - hash(personId + ':' + a.id) || (a.id < b.id ? -1 : 1));
}

/** Identities already stored on the player and their relatives, other than `q`. */
function takenNearby(s: GameState, q: Person): Set<string> {
  const out = new Set<string>();
  const add = (p: Person | undefined) => {
    if (p && p.id !== q.id && p.portrait) out.add(p.portrait);
  };
  add(s.player);
  for (const r of s.player.relations) add(s.people[r.personId]);
  return out;
}

export function choosePortrait(s: GameState, q: Person, pool: PortraitIdentity[] = PORTRAIT_IDENTITIES): string | undefined {
  const list = candidates(q.id, q.gender, skinTone(s, q), pool);
  if (!list.length) return undefined;
  const taken = takenNearby(s, q);
  return (list.find((i) => !taken.has(i.id)) ?? list[0]).id;
}

/** The person's portrait identity: the stored one, or the one they would get now. */
export function portraitOf(s: GameState, q: Person): string | undefined {
  if (q.portrait && IDENTITY_BY_ID[q.portrait]) return q.portrait;
  return choosePortrait(s, q);
}

/** Records the identity on the person (save-game continuity). */
export function keepPortrait(s: GameState, q: Person): void {
  if (q.portrait !== undefined) return;
  const id = choosePortrait(s, q);
  if (id) q.portrait = id;
}

/** Fixes the faces of the player and every relative on record; called once a year and when the torch passes. */
export function keepPortraits(s: GameState): void {
  keepPortrait(s, s.player);
  for (const r of s.player.relations) {
    const p = s.people[r.personId];
    if (p) keepPortrait(s, p);
  }
}

/** The stage image a person shows now, or undefined when the pool has none (Avatar falls back to the drawing). */
export function portraitStage(s: GameState, q: Person): { identity: string; stage: PortraitStage } | undefined {
  const identity = portraitOf(s, q);
  if (!identity) return undefined;
  const stage = ageStage(ageOf(s, q));
  return IDENTITY_BY_ID[identity].stages.includes(stage) ? { identity, stage } : undefined;
}
