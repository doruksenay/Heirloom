import type { Appearance, GameState, Person } from '../types';
import type { CharacterDna, CharacterMark, CharacterPreferences, CharacterV2, CharacterWardrobe, ParentLink } from './schema';
import { CHARACTER_SCHEMA } from './schema';
import { portraitSalt } from '../portraits';
import { presentationOf } from '../looks';
import { ageOf } from '../context';
import { IDENTITY_BY_ID } from '../../content/portraits/identities';
import { conditionDna, inheritDna, hash, roll } from './dna';
import { agingOf } from './aging';
import { bodyOf } from './body';
import { birthParentsOf, lineageOf } from './lineage';

/**
 * Character System V2, game side: building and keeping a person's CharacterV2 record. Reading draws no game random
 * number; keeping writes only `q.character`, once, and never changes a stored record.
 *
 * V1 (portrait, look, skin, presentation) stays the visual master until the switch to V2 is approved: whenever the
 * person has V1 looks on screen, the dna is conditioned (conditionDna) so it expresses exactly that skin and look,
 * and the preferences follow the V1 presentation. The genes conditioning may move are skin, faceShape, frame,
 * hairColor, hairTexture, eyeColor and freckles; every other gene is always exactly inherited. Origin: see keepCharacter.
 *
 * Call keepCharacter AFTER the V1 face, look and presentation are kept (keepPortrait), so the record agrees with them.
 */

/** Wiring switch: the lead turns keepCharacter on inside keepPortrait behind it. */
export const CHARACTER_V2_DATA: { on: boolean } = { on: false };

/** How many generations up characterOf follows known birth parents before treating the rest as founders. */
export const LINEAGE_DEPTH = 6;

/** The seed every visual value of a person is hashed from (fixed into the record when it is first kept). */
export function visualSeed(s: GameState, q: Person): string {
  return portraitSalt(s) + q.id;
}

/** The person behind a parent link; the player's live record wins over a stale copy in s.people. */
function personOf(s: GameState, link: ParentLink): Person | undefined {
  if (link.kind !== 'known') return undefined;
  return link.personId === s.player.id ? s.player : s.people[link.personId];
}

/** The V1 skin and look on screen for q, if any (a portrait without a stored look shows its identity's look). */
function v1Target(q: Person): { skin?: number; look?: Appearance } | undefined {
  const ident = q.portrait ? IDENTITY_BY_ID[q.portrait] : undefined;
  const skin = q.skin ?? ident?.skin;
  const look = q.look ?? ident?.look;
  if (skin === undefined && !look) return undefined;
  return { skin, look };
}

const sameDna = (a: CharacterDna, b: CharacterDna) => JSON.stringify(a) === JSON.stringify(b);

const MOLE_AT = ['cheekL', 'cheekR', 'chinL', 'mouthR', 'browR'] as const;
const STYLES: Record<Person['gender'], string[]> = {
  female: ['hair.long.straight', 'hair.long.wavy', 'hair.bob', 'hair.bun', 'hair.braid', 'hair.shoulder'],
  male: ['hair.short.crop', 'hair.short.side', 'hair.short.buzz', 'hair.medium.swept', 'hair.short.curly'],
};
const CHILD_STYLES: Record<Person['gender'], string[]> = {
  female: ['hair.child.long', 'hair.child.bob', 'hair.child.pigtails'],
  male: ['hair.child.short', 'hair.child.mop'],
};

function preferencesOf(s: GameState, q: Person, seed: string): CharacterPreferences {
  // the V1 presentation the screen shows (stored, or the one it would derive): glasses and beard follow it
  const pres = presentationOf(s, q);
  const pick = (list: string[], what: string) => list[hash(seed + ':' + what) % list.length];
  const out: CharacterPreferences = {
    hairStyle: [
      { value: 'hair.baby', from: 0 },
      { value: pick(CHILD_STYLES[q.gender], 'hairStyle:child'), from: 3 },
      { value: pick(STYLES[q.gender], 'hairStyle:adult'), from: 13 },
    ],
    hairDye: [{ value: 'none', from: 0 }],
    glasses: pres.glasses
      ? [{ value: null, from: 0 }, { value: { shape: pres.glasses.shape, frame: pres.glasses.frame }, from: pres.glasses.from }]
      : [{ value: null, from: 0 }],
    facialHair: q.gender === 'male' && pres.beardFrom !== undefined ? [{ value: 'none', from: 0 }, { value: 'beard', from: pres.beardFrom }] : [{ value: 'none', from: 0 }],
    makeup: [{ value: 'none', from: 0 }],
    headwear: [{ value: 'none', from: 0 }],
  };
  return out;
}

function marksOf(q: Person, seed: string): CharacterMark[] {
  // V1 look.mole is on screen when there is a look; otherwise the person's own hash (V1 inheritLook rate)
  const mole = q.look ? q.look.mole : roll(seed, 'mole') < 0.15;
  return mole ? [{ type: 'mole', at: MOLE_AT[hash(seed + ':mole:at') % MOLE_AT.length], from: 0 }] : [];
}

function wardrobeOf(s: GameState, q: Person, seed: string): CharacterWardrobe {
  const outfit = presentationOf(s, q).outfit;
  return { style: ageOf(s, q) < 3 ? 'baby' : 'casual', palette: outfit >= 0 ? outfit : hash(seed + ':outfit') % 10 };
}

function build(s: GameState, q: Person, depth: number, seen: Set<string>, newFace = false): CharacterV2 {
  if (q.character) return q.character;
  const seed = visualSeed(s, q);
  const lineage = lineageOf(s, q);
  seen.add(q.id);
  const parentDna = lineage.birth.map((link) => {
    const p = personOf(s, link);
    if (!p || depth >= LINEAGE_DEPTH || seen.has(p.id)) return undefined;
    return build(s, p, depth + 1, seen).dna;
  });
  seen.delete(q.id);
  const inherited = inheritDna(seed, parentDna[0], parentDna[1], s.player.countryId);
  const target = v1Target(q);
  const dna = target ? conditionDna(inherited, target) : inherited;
  // an old save's face came first and the dna was fitted to it; a face chosen in the same keep is a new person
  if (!newFace && !sameDna(dna, inherited)) lineage.origin = 'derived-v1';
  return {
    schema: CHARACTER_SCHEMA,
    visualSeed: seed,
    gender: q.gender,
    dna,
    lineage,
    aging: agingOf(dna, q.gender, seed),
    body: bodyOf(dna, q.gender),
    marks: marksOf(q, seed),
    preferences: preferencesOf(s, q, seed),
    wardrobe: wardrobeOf(s, q, seed),
    parts: {},
  };
}

/** The person's character: the stored record, or the one they would get now. Stores nothing. */
export function characterOf(s: GameState, q: Person): CharacterV2 {
  return build(s, q, 0, new Set());
}

/** Whether a parent's record may be stored now: only once their V1 face is fixed, or V1 could later disagree. */
const v1Fixed = (p: Person) => p.look !== undefined || p.portrait !== undefined;

function keep(s: GameState, q: Person, depth: number, seen: Set<string>, newFace = false): CharacterV2 {
  if (q.character) return q.character;
  seen.add(q.id);
  // known birth parents first, so the child inherits from the dna they keep
  for (const link of birthParentsOf(s, q)) {
    const p = personOf(s, link);
    if (p && !p.character && depth < LINEAGE_DEPTH && !seen.has(p.id) && v1Fixed(p)) keep(s, p, depth + 1, seen);
  }
  seen.delete(q.id);
  q.character = build(s, q, 0, new Set(), newFace);
  return q.character;
}

/**
 * Stores the person's character once (save-game continuity) and returns it; never changes a stored record. The
 * lineage is fixed here, from the current point of view, so a later heir handover cannot change anyone's dna.
 * `newFace`: the V1 face was chosen in this same keepPortrait call (a new person), so the origin keeps saying how
 * the dna was inherited even though conditioning fitted it to that face. Without it, a person whose V1 face predates
 * the record and needed fitting is 'derived-v1' (the old-save path). Parents kept on the way are always the latter.
 */
export function keepCharacter(s: GameState, q: Person, opts: { newFace?: boolean } = {}): CharacterV2 {
  return keep(s, q, 0, new Set(), !!opts.newFace);
}

