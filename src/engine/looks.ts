import type { Appearance, GameState, Person, Presentation } from './types';
import { IDENTITY_BY_ID } from '../content/portraits/identities';
import { parentsOf, skinTone } from './skin';
import { ageOf } from './context';
import { portraitOf, portraitSalt } from './portraits';

/**
 * Portrait engine, game side (portrait engine pilot, 9 Dec 2026). A painted identity (engine/portraits.ts) is the
 * face; this module decides what goes over it, so 36 painted faces show as many more people:
 * - family resemblance: a child's lasting looks (Appearance) come from the parents' before a face is picked, so the
 *   identity resolver prefers a face that fits, and the hair is drawn in the colour the child inherited;
 * - presentation: outfit colour, glasses (from an age on) and facial hair (men, from an age on), drawn on the device
 *   (ui/portraits/compose.ts) over the identity.
 * Everything comes from hashes of the person's id and the save's portrait salt, never from the game's RNG (no effect on other draws), and is
 * stored on the person when the face is kept. Nothing here reads or writes the looks stat: skin, age and face never
 * follow it.
 */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** A number in [0, 1) for this person and purpose. */
const roll = (id: string, what: string) => hash(id + ':' + what) / 4294967296;
const pick = <T>(id: string, what: string, list: readonly T[]): T => list[hash(id + ':' + what) % list.length];

const FACES: Appearance['face'][] = ['round', 'oval', 'long', 'square'];
const BUILDS: Appearance['build'][] = ['slim', 'average', 'heavy'];
const HAIR_TYPES: Appearance['hairType'][] = ['straight', 'wavy', 'curly', 'coily'];
const EYES: Appearance['eyeColor'][] = ['brown', 'hazel', 'blue', 'grey'];

/** Hair colours that look natural on a skin tone when a colour comes out of nowhere (a new trait, not an inherited one). */
function hairFor(tone: number): Appearance['hairColor'][] {
  if (tone >= 4) return ['black', 'black', 'brown'];
  if (tone >= 2) return ['black', 'brown', 'brown'];
  return ['brown', 'brown', 'blond', 'black', 'red'];
}

/**
 * A child's looks from the parents' (a game rule, not genetics). Each trait comes from one parent, sometimes from
 * neither, so siblings resemble the family without being copies. With one known parent the other half is new.
 */
export function inheritLook(id: string, tone: number, parents: Appearance[]): Appearance {
  const from = <K extends keyof Appearance>(k: K, fresh: Appearance[K], keep: number): Appearance[K] => {
    if (!parents.length || roll(id, k + ':new') >= keep) return fresh;
    // the second parent may be unknown: then that half is the fresh trait
    const side = roll(id, k + ':side') < 0.5 ? 0 : 1;
    return side < parents.length ? parents[side][k] : fresh;
  };
  const eitherFreckled = parents.some((p) => p.freckles);
  return {
    face: from('face', pick(id, 'face', FACES), 0.8),
    build: from('build', pick(id, 'build', BUILDS), 0.7),
    hairColor: from('hairColor', pick(id, 'hair', hairFor(tone)), 0.92),
    hairType: from('hairType', pick(id, 'hairType', tone >= 4 ? ['curly', 'coily'] as const : HAIR_TYPES), 0.9),
    eyeColor: from('eyeColor', pick(id, 'eyes', tone >= 3 ? ['brown', 'brown', 'hazel'] as const : EYES), 0.85),
    freckles: roll(id, 'freckles') < (eitherFreckled ? 0.45 : 0.06),
    mole: roll(id, 'mole') < 0.15, // a mole is a person's own, not the family's
  };
}

/**
 * Gives a person with no face yet the looks of their parents, when the game knows them and their looks; the
 * resolver then picks the identity that fits best. Does nothing for anyone who already has a face or looks.
 */
export function inheritLooks(s: GameState, q: Person): void {
  if (q.look || q.portrait) return;
  const parents = parentsOf(s, q).map((p) => p.look).filter((l): l is Appearance => !!l);
  if (!parents.length) return;
  q.look = inheritLook(portraitSalt(s) + q.id, skinTone(s, q), parents);
}

/** How many outfit colours the renderer knows (ui/portraits/compose.ts OUTFITS). */
export const OUTFIT_COUNT = 10;

const FRAMES: NonNullable<Presentation['glasses']>['frame'][] = ['black', 'black', 'tortoise', 'tortoise', 'gold', 'clear'];

/** The presentation a person is born with (deterministic; stored once the face is kept). */
export function derivePresentation(s: GameState, q: Person, depth = 0): Presentation {
  // salted per save: person ids repeat from game to game (p0 is every first player)
  const id = portraitSalt(s) + q.id;
  const out: Presentation = { outfit: hash(id + ':outfit') % OUTFIT_COUNT };
  // glasses: about a third of people wear them at some point, more if a parent does; most start in middle age
  const parentGlasses = depth < 3 && parentsOf(s, q).some((p) => p.id !== q.id && (p.presentation ?? derivePresentation(s, p, depth + 1)).glasses);
  if (roll(id, 'glasses') < (parentGlasses ? 0.5 : 0.32)) {
    const r = roll(id, 'glasses:from');
    const from = r < 0.12 ? 6 + Math.floor(r * 60) : r < 0.3 ? 15 + Math.floor((r - 0.12) * 80) : 38 + Math.floor((r - 0.3) * 40);
    out.glasses = { shape: roll(id, 'glasses:shape') < 0.5 ? 'round' : 'rect', frame: pick(id, 'glasses:frame', FRAMES), from };
  }
  if (q.gender === 'male' && roll(id, 'beard') < 0.4) out.beardFrom = 20 + Math.floor(roll(id, 'beard:from') * 25);
  return out;
}

export function presentationOf(s: GameState, q: Person): Presentation {
  return q.presentation ?? derivePresentation(s, q);
}

/**
 * Stores the presentation on the person (save-game continuity); never changes a stored one. When the pool has to
 * give someone the same face as a person already in the player's circle (a gender and tone with few identities),
 * the newcomer is dressed apart from them: another outfit colour family, and the opposite glasses.
 */
export function keepPresentation(s: GameState, q: Person): void {
  if (q.presentation) return;
  const pres = derivePresentation(s, q);
  // the player's circle and q's own brothers and sisters (a grandchild is not in the player's records yet)
  const sibs = Object.values(s.people).filter((p) => p.childIds?.includes(q.id)).flatMap((p) => p.childIds ?? []);
  const circle = [s.player, ...s.player.relations.map((r) => s.people[r.personId]), ...sibs.map((id) => s.people[id])];
  for (const o of circle) {
    if (!o || o.id === q.id || !o.portrait || o.portrait !== q.portrait || o.deathYear !== undefined) continue;
    const theirs = presentationOf(s, o);
    if (Math.abs(pres.outfit - theirs.outfit) % OUTFIT_COUNT < 3 || OUTFIT_COUNT - Math.abs(pres.outfit - theirs.outfit) < 3) pres.outfit = (theirs.outfit + 5) % OUTFIT_COUNT;
    if (!!pres.glasses === !!theirs.glasses) {
      if (pres.glasses) delete pres.glasses;
      else pres.glasses = { shape: theirs.glasses?.shape === 'round' ? 'rect' : 'round', frame: pick(q.id, 'glasses:frame', FRAMES), from: Math.min(ageOf(s, q), 30) };
    }
  }
  q.presentation = pres;
}

/** What the renderer draws over the identity image for this person now. All fields optional: none = the plain image. */
export interface PortraitDress {
  /** Recolour the hair (and a facial-hair layer) from the identity's painted colour to this one. */
  hair?: Appearance['hairColor'];
  /** 0..1: how much of the hair colour to apply (grey hair in middle age keeps some grey; old age keeps all). */
  hairAmount?: number;
  outfit?: number;
  glasses?: { shape: 'round' | 'rect'; frame: 'black' | 'tortoise' | 'gold' | 'clear' };
  beard?: boolean;
}

/** The layers for a person at their current age (or age at death), over identity `identity`. */
export function portraitDress(s: GameState, q: Person, identity: string | undefined): PortraitDress | undefined {
  if (!identity) return undefined;
  const ident = IDENTITY_BY_ID[identity];
  if (!ident) return undefined;
  const age = ageOf(s, q);
  const pres = presentationOf(s, q);
  const d: PortraitDress = {};
  const painted = ident.look?.hairColor;
  const want = q.look?.hairColor;
  if (want && painted && want !== painted && age < 65) {
    d.hair = want;
    d.hairAmount = age >= 45 ? 0.5 : 1;
  }
  // babies are swaddled in whatever the painting has
  if (pres.outfit >= 0 && age >= 3) d.outfit = pres.outfit;
  if (pres.glasses && age >= pres.glasses.from) d.glasses = { shape: pres.glasses.shape, frame: pres.glasses.frame };
  if (pres.beardFrom !== undefined && q.gender === 'male' && age >= pres.beardFrom) d.beard = true;
  return Object.keys(d).length ? d : undefined;
}

/** A short stable key for caching a dressed image. */
export function dressKey(identity: string, stage: string, d: PortraitDress | undefined): string {
  if (!d) return identity + '-' + stage;
  return [identity, stage, d.hair ?? '', d.hairAmount ?? '', d.outfit ?? '', d.glasses ? d.glasses.shape + d.glasses.frame : '', d.beard ? 'b' : ''].join('|');
}

/** Avatar props for a person: their identity and its layers. */
export function portraitProps(s: GameState, q: Person | undefined): { portrait?: string; dress?: PortraitDress } {
  if (!q) return {};
  const portrait = portraitOf(s, q);
  return { portrait, dress: portraitDress(s, q, portrait) };
}
