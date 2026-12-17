import type { Appearance, GameState, Person, Relation } from './types';
import { IDENTITY_BY_ID, PORTRAIT_IDENTITIES, type PortraitIdentity, type PortraitStage } from '../content/portraits/identities';
import { keepSkin, skinTone } from './skin';
import { ageOf } from './context';
import { inheritLooks, keepPresentation } from './looks';
import { CHARACTER_V2_DATA, keepCharacter } from './character/keep';

/**
 * Portrait identity manager. Every person is drawn as one painted identity for their whole life
 * (content/portraits/identities.ts); only the age stage changes. The choice depends on gender and skin tone
 * (engine/skin.ts) and, among the identities that fit, on the save's state, so it needs no RNG and gives the
 * same face on every screen. Once known it is stored on the person (`portrait`), so a save keeps its faces when
 * the pool grows or a relative becomes the player.
 *
 * Among the identities that fit, the one with the lowest cost wins (ties go to a per-person hash order):
 * - the player's own face costs the most: nobody in the player's circle wears it while any other face fits.
 * - a face already worn by someone in the player's circle (family, partners, friends, exes) costs a lot per wearer,
 *   and twice as much between siblings, or between the player's children, so close people never share a face while
 *   another one fits. Dead relatives keep their face in the album, and the important people (the player, parents,
 *   siblings, partners, children, grandparents) also avoid those faces; a friend or an ex may reuse them.
 * - a face from a neighbouring skin tone (one step lighter or darker) costs less than a repeat in the family, so a
 *   big family borrows from the next tone before two sisters share a face (portrait review, 9 Dec 2026: with three
 *   faces per gender and tone, four daughters had to repeat). The person's stored tone then follows the face.
 * - each living person elsewhere in the save who wears it adds a little, so less used faces come first; the dead
 *   and the people who left the story free their face for reuse.
 * - a face handed out recently (`portraitRecent`, the last RECENT choices) adds a little more.
 * When nothing else fits, the face repeats rather than taking the wrong gender.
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
 * The identities that fit a gender and tone, in this person's order of preference: the exact tone, or with
 * `spread` also the tones up to that many steps away (choosePortrait charges for the distance). Rendezvous hashing:
 * adding an identity to the pool only moves the people who now rank it first, and stored choices never move.
 */
export function candidates(personId: string, gender: Person['gender'], tone: number, pool: PortraitIdentity[] = PORTRAIT_IDENTITIES, salt = '', spread = 0): PortraitIdentity[] {
  const key = salt + personId;
  return pool
    .filter((i) => i.gender === gender && Math.abs(i.skin - tone) <= spread)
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
/** On top of STRICT, between two siblings or two of the player's children. */
const SAME_GEN = 1000;
/** The player's own face, for anyone in the player's circle: the last resort. */
const PLAYER = 5000;
/** Per step of skin tone between the person and a borrowed face: dearer than spreading, cheaper than a repeat. */
const TONE = 300;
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

/** Which generation group a person is in, seen from the player: siblings with the player, children together. */
function genGroup(s: GameState, q: Person): 'sib' | 'child' | undefined {
  if (q.id === s.player.id) return 'sib';
  const kind = s.player.relations.find((x) => x.personId === q.id)?.kind;
  return kind === 'sibling' ? 'sib' : kind === 'child' ? 'child' : undefined;
}

/**
 * What it costs `q` to wear each face already in the player's circle (the player and every relation, other than
 * `q`): PLAYER for the player's own face, STRICT per wearer, SAME_GEN more per sibling or child of the same group.
 */
function takenNearby(s: GameState, q: Person): Map<string, number> {
  const out = new Map<string, number>();
  const strict = isImportant(s, q);
  const group = genGroup(s, q);
  const add = (p: Person | undefined, kind?: Relation['kind']) => {
    if (!p || p.id === q.id || !p.portrait) return;
    // the album: a dead relative keeps their face, and only the important people stay away from it
    if (!alive(p) && !(strict && kind && FAMILY.has(kind))) return;
    const c = p.id === s.player.id ? (alive(p) ? PLAYER : STRICT) : STRICT + (group && genGroup(s, p) === group ? SAME_GEN : 0);
    out.set(p.portrait, (out.get(p.portrait) ?? 0) + c);
  };
  add(s.player);
  for (const r of s.player.relations) add(s.people[r.personId], r.kind);
  // q's own parents, brothers and sisters, also when q is not in the player's records yet: grandchildren and
  // nieces get their faces at a torch pass, and one of them may make the others the next player's siblings
  for (const parent of Object.values(s.people)) {
    if (!parent.childIds?.includes(q.id)) continue;
    if (!out.has(parent.portrait ?? '')) add(parent, 'mother');
    for (const id of parent.childIds) {
      const sib = s.people[id];
      if (!sib || sib.id === q.id || !sib.portrait || !alive(sib)) continue;
      // counted once as a sibling, whatever the player's records call them
      out.set(sib.portrait, Math.max(out.get(sib.portrait) ?? 0, STRICT + SAME_GEN));
    }
  }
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
  const tone = skinTone(s, q);
  const list = candidates(q.id, q.gender, tone, pool, portraitSalt(s), 1);
  if (!list.length) return undefined;
  const taken = takenNearby(s, q);
  const used = usage(s, new Set([q.id, s.player.id, ...s.player.relations.map((r) => r.personId)]));
  const recent = s.portraitRecent ?? [];
  const cost = (id: string) => {
    const at = recent.lastIndexOf(id);
    const look = q.look ? LOOK_KEYS.filter((k) => IDENTITY_BY_ID[id].look[k] !== q.look![k]).length * LOOK : 0;
    return (taken.get(id) ?? 0) + Math.abs(IDENTITY_BY_ID[id].skin - tone) * TONE + look + (used.get(id) ?? 0) * USED + (at < 0 ? 0 : RECENT - (recent.length - 1 - at));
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
  // the tone is fixed together with the face, so a later player's view of the family cannot move it away from the
  // face on screen (screenshot report, 9 Dec 2026: a third of the family wore a face of another tone)
  const fresh = q.portrait === undefined;
  if (fresh) keepSkin(s, q);
  inheritLooks(s, q);
  resolver.keep(s, q);
  if (!q.portrait) return;
  // a face borrowed from the next tone: the person's tone follows what the family sees, and so do their children's
  const ident = IDENTITY_BY_ID[q.portrait];
  if (fresh && ident && q.skin !== ident.skin) q.skin = ident.skin;
  keepPresentation(s, q);
  // Character System V2 data (dna, lineage, aging, body...) stored with the face; off until Doruk approves the switch
  if (CHARACTER_V2_DATA.on) keepCharacter(s, q, { newFace: fresh });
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
  // grandchildren, nieces and nephews: the heir cards and the Family screen show them before they are on record
  // (Character System V2 bug 2: 7 of them changed face at continueAsChild in 12 dynasties, once the heir himself)
  for (const r of s.player.relations) {
    if (r.kind !== 'child' && r.kind !== 'sibling') continue;
    for (const id of s.people[r.personId]?.childIds ?? []) {
      const g = s.people[id];
      if (g && id !== s.player.id) keepPortrait(s, g);
    }
  }
}

/** The stage image a person shows now, or undefined when the pool has none (Avatar falls back to the drawing). */
export function portraitStage(s: GameState, q: Person): { identity: string; stage: PortraitStage } | undefined {
  return resolver.stageOf(s, q);
}
