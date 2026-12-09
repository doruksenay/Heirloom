import type { Appearance, GameState, Person, Relation } from './types';
import { IDENTITY_BY_ID, PORTRAIT_IDENTITIES, type PortraitIdentity, type PortraitStage } from '../content/portraits/identities';
import { skinTone } from './skin';
import { ageOf } from './context';
import { inheritLooks, keepPresentation } from './looks';

/**
 * Portrait identity manager. Every person is drawn as one painted identity for their whole life
 * (content/portraits/identities.ts); only the age stage changes. The choice depends on gender and skin tone
 * (engine/skin.ts) and, among the identities that fit, on the save's state, so it needs no RNG and gives the
 * same face on every screen. Once known it is stored on the person (`portrait`), so a save keeps its faces when
 * the pool grows or a relative becomes the player.
 *
 * Among the identities that fit, the one with the lowest cost wins (ties go to a per-person hash order):
 * - a face already worn by the player or anyone in their circle (family, partners, friends, exes) costs the most,
 *   so close people never share a face while another one fits. Dead relatives keep their face in the album, and
 *   the important people (the player, parents, siblings, partners, children, grandparents) also avoid those faces;
 *   a friend or an ex may reuse a dead relative's face.
 * - each living person elsewhere in the save who wears it adds a little, so less used faces come first; the dead
 *   and the people who left the story free their face for reuse.
 * - a face handed out recently (`portraitRecent`, the last RECENT choices) adds a little more.
 * When nothing else fits, the face repeats rather than taking the wrong gender or tone.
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
export function candidates(personId: string, gender: Person['gender'], tone: number, pool: PortraitIdentity[] = PORTRAIT_IDENTITIES, salt = ''): PortraitIdentity[] {
  const key = salt + personId;
  return pool
    .filter((i) => i.gender === gender && i.skin === tone)
    .sort((a, b) => hash(key + ':' + b.id) - hash(key + ':' + a.id) || (a.id < b.id ? -1 : 1));
}

/**
 * A per-save salt for the face order. Person ids run p0, p1, p2... in every game, so without it every new game's
 * first family would get the same faces. Taken once from the RNG state without advancing it (no story changes),
 * then kept in the save; an older save gets one on first use and its stored faces stay as they are.
 */
export function portraitSalt(s: GameState): string {
  if (s.portraitSalt === undefined) s.portraitSalt = (s.rng >>> 0).toString(36) + ':';
  return s.portraitSalt;
}

/** How many recent choices `portraitRecent` remembers. */
export const RECENT = 12;
const STRICT = 1000;
const USED = 10;
/** Per trait where an identity differs from a stored Appearance: looks outrank spreading faces, never close family. */
const LOOK = 25;
const LOOK_KEYS: (keyof Appearance)[] = ['face', 'build', 'hairColor', 'hairType', 'eyeColor', 'freckles', 'mole'];

const IMPORTANT: ReadonlySet<Relation['kind']> = new Set(['mother', 'father', 'sibling', 'partner', 'spouse', 'child', 'grandparent']);
const FAMILY: ReadonlySet<Relation['kind']> = new Set(['mother', 'father', 'sibling', 'child', 'grandparent']);

const alive = (p: Person) => p.deathYear === undefined;

/** Whether `q` is the player or one of the people the player's life is built around (stricter rules). */
function isImportant(s: GameState, q: Person): boolean {
  if (q.id === s.player.id) return true;
  const r = s.player.relations.find((x) => x.personId === q.id);
  return !r || IMPORTANT.has(r.kind); // not on record: a grandchild, niece or nephew, or the next heir
}

/** Faces `q` must not share while another fits: the player and the player's circle, other than `q`. */
function takenNearby(s: GameState, q: Person): Set<string> {
  const out = new Set<string>();
  const strict = isImportant(s, q);
  const add = (p: Person | undefined, kind?: Relation['kind']) => {
    if (!p || p.id === q.id || !p.portrait) return;
    // the album: a dead relative keeps their face, and only the important people stay away from it
    if (!alive(p) && !(strict && kind && FAMILY.has(kind))) return;
    out.add(p.portrait);
  };
  add(s.player);
  for (const r of s.player.relations) add(s.people[r.personId], r.kind);
  return out;
}

/** How many living people outside `skip` wear each identity. */
function usage(s: GameState, skip: Set<string>): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of Object.values(s.people)) {
    if (!p.portrait || skip.has(p.id) || !alive(p)) continue;
    out.set(p.portrait, (out.get(p.portrait) ?? 0) + 1);
  }
  return out;
}

export function choosePortrait(s: GameState, q: Person, pool: PortraitIdentity[] = PORTRAIT_IDENTITIES): string | undefined {
  const list = candidates(q.id, q.gender, skinTone(s, q), pool, portraitSalt(s));
  if (!list.length) return undefined;
  const taken = takenNearby(s, q);
  const used = usage(s, new Set([q.id, s.player.id, ...s.player.relations.map((r) => r.personId)]));
  const recent = s.portraitRecent ?? [];
  const cost = (id: string) => {
    const at = recent.lastIndexOf(id);
    const look = q.look ? LOOK_KEYS.filter((k) => IDENTITY_BY_ID[id].look[k] !== q.look![k]).length * LOOK : 0;
    return (taken.has(id) ? STRICT : 0) + look + (used.get(id) ?? 0) * USED + (at < 0 ? 0 : RECENT - (recent.length - 1 - at));
  };
  let best = list[0];
  let bestCost = cost(best.id);
  for (const i of list.slice(1)) {
    const c = cost(i.id);
    if (c < bestCost) [best, bestCost] = [i, c];
  }
  return best.id;
}

/**
 * The one door the game and the UI use to turn a person into a picture (portrait review, 9 Dec 2026). 1.0 ships the
 * painted pool; a modular or procedural resolver can replace it later without touching saves, because what a save
 * keeps is the person's identity id and their Appearance, not a file.
 */
export interface PortraitResolver {
  readonly kind: string;
  /** The identity the person shows, stable across screens; undefined = the drawn avatar. */
  identityOf(s: GameState, q: Person): string | undefined;
  /** The stage image for the person's current age, when there is one. */
  stageOf(s: GameState, q: Person): { identity: string; stage: PortraitStage } | undefined;
  /** Fixes the person's face and looks in the save; never moves a stored one. */
  keep(s: GameState, q: Person): void;
}

export const rasterPoolResolver: PortraitResolver = {
  kind: 'raster-pool',
  identityOf(s, q) {
    if (q.portrait && IDENTITY_BY_ID[q.portrait]) return q.portrait;
    return choosePortrait(s, q);
  },
  stageOf(s, q) {
    const identity = this.identityOf(s, q);
    if (!identity) return undefined;
    const stage = ageStage(ageOf(s, q));
    return IDENTITY_BY_ID[identity].stages.includes(stage) ? { identity, stage } : undefined;
  },
  keep(s, q) {
    if (q.portrait === undefined) {
      const id = choosePortrait(s, q);
      if (!id) return;
      q.portrait = id;
      s.portraitRecent = [...(s.portraitRecent ?? []), id].slice(-RECENT);
    }
    // the looks follow the first face and then stay, even if the pool later loses or redraws that face
    const ident = IDENTITY_BY_ID[q.portrait];
    if (!q.look && ident) q.look = { ...ident.look };
  },
};

let resolver: PortraitResolver = rasterPoolResolver;
export const activeResolver = (): PortraitResolver => resolver;
/** Swaps the resolver (tests, or a later drawing method). */
export function useResolver(r: PortraitResolver): void {
  resolver = r;
}

/** The person's portrait identity: the stored one, or the one they would get now. */
export function portraitOf(s: GameState, q: Person): string | undefined {
  return resolver.identityOf(s, q);
}

/**
 * Records the identity and looks on the person (save-game continuity). A newcomer whose parents' looks are known
 * takes after them first (engine/looks.ts), so the resolver picks a face that fits; the presentation layers
 * (outfit, glasses, facial hair) are stored with the face.
 */
export function keepPortrait(s: GameState, q: Person): void {
  inheritLooks(s, q);
  resolver.keep(s, q);
  if (q.portrait) keepPresentation(s, q);
}

/** Fixes the faces of the player and every relative on record; called once a year and when the torch passes. */
export function keepPortraits(s: GameState): void {
  // the older generation first, so the player and their siblings can take after their parents
  const elders = s.player.relations.filter((r) => r.kind === 'grandparent' || r.kind === 'mother' || r.kind === 'father');
  for (const r of elders) {
    const p = s.people[r.personId];
    if (p) keepPortrait(s, p);
  }
  keepPortrait(s, s.player);
  for (const r of s.player.relations) {
    const p = s.people[r.personId];
    if (p) keepPortrait(s, p);
  }
}

/** The stage image a person shows now, or undefined when the pool has none (Avatar falls back to the drawing). */
export function portraitStage(s: GameState, q: Person): { identity: string; stage: PortraitStage } | undefined {
  return resolver.stageOf(s, q);
}
