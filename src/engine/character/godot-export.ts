/**
 * Character System V2: the one character contract the 2D builder and the Godot rig share (GODOT_EXPORT_SCHEMA).
 *
 * `exportForGodot(s, ids?)` turns saved people into plain JSON a Godot scene reads with godot/character/
 * (character_data.gd parses and version-checks it, character_rig.gd puts it on a Skeleton3D + MeshInstance3D).
 *
 * Rules:
 * - A pure function of saved data: it reads `CharacterAt` (lookAt) for each person at their age now (or at death) and
 *   nothing else. It never draws from the game RNG, never reads the clock, never writes to the state.
 * - Every name a renderer looks up (bones, blend shapes, material roles, slot meshes) is in a table below
 *   (GODOT_BONES, GODOT_BLEND_SHAPES, GODOT_MATERIAL_ROLES, GODOT_SLOTS) and in godot/character/README.md.
 * - Version: `schema` is 'heirloom.chargodot/MAJOR.MINOR'. Readers refuse an unknown MAJOR and accept any MINOR
 *   (a MINOR only adds optional fields). Change a meaning or a name here -> bump MAJOR in schema.ts.
 *
 * Skeleton: proportions are given against one ADULT reference figure, REF_HEIGHT_CM tall, whose segments are the
 * fractions in REF_SEGMENTS (feet on the floor, root at the feet, +Y up, bones with identity rest rotations, like the
 * salon prototype's person.gd). `segments` is the wanted GLOBAL factor per bone (length on Y, girth on X/Z);
 * `bones` is the same as LOCAL pose scales (each divided by its parent's), ready for Skeleton3D.set_bone_pose_scale,
 * because a bone's pose scale is inherited by its children. `rootScale` scales the whole figure from the reference
 * height to `heightCm`; the segment fractions are renormalised per age so the factors never change the height.
 */
import type { GameState, Gender, Person } from '../types';
import {
  GODOT_EXPORT_SCHEMA,
  PART_SLOTS,
  type CharStage,
  type CharacterAt,
  type CharacterMark,
  type CharacterV2,
  type CharacterWardrobe,
  type PartSlot,
} from './schema';
import { lookAt, preferenceAt } from './aging';
import { characterOf } from './keep';

export { GODOT_EXPORT_SCHEMA };

// ---------------------------------------------------------------- palettes (the locked look; no new art direction)

/** Same 6 tones, same order, as Avatar SKIN (src/ui/Avatar.tsx) and Person.skin. */
export const GODOT_SKIN = ['#F3CDB0', '#E2B08C', '#D9A27E', '#B57A55', '#8A5A3C', '#5E3B27'] as const;
/** Natural hair colours by name (gene options and dyes); the first six are Avatar HAIR. Hex given as-is passes. */
export const GODOT_HAIR: Record<string, string> = {
  black: '#1F1F1F',
  'dark-brown': '#2B1B12',
  darkBrown: '#2B1B12',
  darkbrown: '#2B1B12',
  brown: '#3B2418',
  chestnut: '#6B4423',
  'light-brown': '#6B4423',
  lightBrown: '#6B4423',
  lightbrown: '#6B4423',
  auburn: '#7A3A22',
  red: '#A0652E',
  ginger: '#A0652E',
  copper: '#A0652E',
  'dark-blond': '#A88A52',
  darkBlond: '#A88A52',
  blond: '#D8B56A',
  blonde: '#D8B56A',
  fair: '#D8B56A',
  'light-blond': '#E2C98E',
  lightBlond: '#E2C98E',
  platinum: '#E2C98E',
  grey: '#BDB6AE',
  gray: '#BDB6AE',
  white: '#DCD7D0',
};
/** Fully grey hair: the salon prototype's grey (sample Ayşe, 1998). */
export const GODOT_GREY = '#BDB6AE';
export const GODOT_IRIS: Record<string, string> = {
  'dark-brown': '#2A1A12',
  darkBrown: '#2A1A12',
  darkbrown: '#2A1A12',
  brown: '#4A2E1E',
  amber: '#8A5A22',
  hazel: '#6E5A2E',
  green: '#4E6A3E',
  grey: '#6E7A80',
  gray: '#6E7A80',
  blue: '#4A6A8E',
  'light-blue': '#7A98B8',
  lightBlue: '#7A98B8',
  black: '#181210',
};
export const GODOT_GLASSES_FRAME: Record<'black' | 'tortoise' | 'gold' | 'clear', string> = {
  black: '#1C1622',
  tortoise: '#5A3A22',
  gold: '#B8934A',
  clear: '#D8D2C8',
};
/**
 * Outfit colours per wardrobe.palette index (top, bottom, shoes, accent), taken from the salon prototype's sample
 * looks so 3D keeps the locked look. The index wraps.
 */
export const GODOT_OUTFITS: readonly { top: string; bottom: string; shoes: string; accent: string }[] = [
  { top: '#A8553A', bottom: '#3B2C26', shoes: '#4A2E24', accent: '#EFE2C8' },
  { top: '#5E7A76', bottom: '#2F2826', shoes: '#3A3436', accent: '#EFE2C8' },
  { top: '#763949', bottom: '#2F2A2E', shoes: '#4A2E24', accent: '#E3D4BA' },
  { top: '#6B5A4A', bottom: '#3A302A', shoes: '#3A2A22', accent: '#E3D4BA' },
  { top: '#E3D4BA', bottom: '#3A3C48', shoes: '#EDE6DA', accent: '#56705C' },
  { top: '#56705C', bottom: '#3A3C48', shoes: '#3A3436', accent: '#E3D4BA' },
];

// ---------------------------------------------------------------- skeleton tables

/** Bone names, same as the salon prototype's person.gd BONES (17 bones). Godot humanoid-profile aliases in `humanoid`. */
export const GODOT_BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r',
  'upper_l', 'fore_l', 'hand_l', 'upper_r', 'fore_r', 'hand_r',
] as const;
export type GodotBone = (typeof GODOT_BONES)[number];
export const GODOT_BONE_PARENT: Record<GodotBone, GodotBone | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  thigh_l: 'hips', shin_l: 'thigh_l', foot_l: 'shin_l', thigh_r: 'hips', shin_r: 'thigh_r', foot_r: 'shin_r',
  upper_l: 'chest', fore_l: 'upper_l', hand_l: 'fore_l', upper_r: 'chest', fore_r: 'upper_r', hand_r: 'fore_r',
};
/** Godot SkeletonProfileHumanoid names for the same bones (character_rig.gd tries both). */
export const GODOT_BONE_HUMANOID: Record<GodotBone, string> = {
  hips: 'Hips', spine: 'Spine', chest: 'Chest', neck: 'Neck', head: 'Head',
  thigh_l: 'LeftUpperLeg', shin_l: 'LeftLowerLeg', foot_l: 'LeftFoot',
  thigh_r: 'RightUpperLeg', shin_r: 'RightLowerLeg', foot_r: 'RightFoot',
  upper_l: 'LeftUpperArm', fore_l: 'LeftLowerArm', hand_l: 'LeftHand',
  upper_r: 'RightUpperArm', fore_r: 'RightLowerArm', hand_r: 'RightHand',
};

/** The adult reference figure (cm) the per-bone factors are measured against. */
export const REF_HEIGHT_CM = 175;
/**
 * Vertical chain of the adult reference, as fractions of standing height (sum 1): ankle height (foot), knee (shin),
 * hip (thigh), pelvis to waist (hips), waist to chest (spine), chest to neck base (chest), neck, head bone to crown (head).
 */
const REF_SEGMENTS = { foot: 0.04, shin: 0.235, thigh: 0.235, hips: 0.05, spine: 0.1, chest: 0.16, neck: 0.04, head: 0.14 };
type ChainSeg = keyof typeof REF_SEGMENTS;
/** Arms as fractions of height (not in the height chain). */
const REF_ARMS = { upper: 0.17, fore: 0.15, hand: 0.1 };

/** Proportion keyframes by age (fractions of height); linear between keys. Babies: big head, short legs. */
const AGE_KEYS: { age: number; head: number; legs: number; neck: number; arms: number; girth: number }[] = [
  { age: 0, head: 0.25, legs: 0.36, neck: 0.03, arms: 0.36, girth: 1.28 },
  { age: 3, head: 0.2, legs: 0.42, neck: 0.035, arms: 0.38, girth: 1.18 },
  { age: 8, head: 0.17, legs: 0.47, neck: 0.04, arms: 0.4, girth: 1.06 },
  { age: 13, head: 0.155, legs: 0.5, neck: 0.04, arms: 0.415, girth: 1.0 },
  { age: 18, head: 0.14, legs: 0.51, neck: 0.04, arms: 0.42, girth: 1.0 },
  { age: 65, head: 0.14, legs: 0.51, neck: 0.04, arms: 0.42, girth: 1.0 },
  { age: 90, head: 0.145, legs: 0.505, neck: 0.035, arms: 0.42, girth: 1.0 },
];

// ---------------------------------------------------------------- blend shapes

/**
 * Blend-shape names a 3D head/body may carry, all weights 0..1 (0 = the neutral sculpt). A mesh without a shape just
 * ignores it. Expression shapes the prototype animates (smile, down, blink) are NOT written by the export.
 */
export const GODOT_BLEND_SHAPES = [
  // face shape (faceShape gene)
  'face_round', 'face_long', 'face_square', 'face_heart',
  // jaw / chin (jaw gene)
  'jaw_wide', 'jaw_narrow', 'jaw_strong', 'jaw_soft',
  // eyes (eyeShape gene)
  'eye_round', 'eye_almond', 'eye_hooded', 'eye_narrow', 'eye_upturned', 'eye_downturned',
  // brows (brow gene)
  'brow_thick', 'brow_thin', 'brow_arched', 'brow_straight',
  // nose (nose gene)
  'nose_wide', 'nose_narrow', 'nose_long', 'nose_short', 'nose_hooked', 'nose_button',
  // mouth (mouth gene)
  'mouth_full', 'mouth_thin', 'mouth_wide', 'mouth_small',
  // ears (ears gene)
  'ears_big', 'ears_small', 'ears_out',
  // age
  'age_baby', 'age_lines', 'age_sag',
  // body
  'body_heavy', 'body_slim',
  // hair mesh
  'hair_loss',
] as const;
export type GodotBlendShape = (typeof GODOT_BLEND_SHAPES)[number];

/**
 * Gene option -> blend shapes, by word in the option name (genes.ts may name options 'round', 'wide-flat', ...).
 * Each word that matches adds its shapes; an option with no matching word (medium, average, oval, straight-ish)
 * is the neutral sculpt (all 0).
 */
const GENE_WORDS: Record<'faceShape' | 'jaw' | 'eyeShape' | 'brow' | 'nose' | 'mouth' | 'ears', Record<string, Partial<Record<GodotBlendShape, number>>>> = {
  faceShape: {
    round: { face_round: 1 }, long: { face_long: 1 }, oblong: { face_long: 1 }, square: { face_square: 1 }, heart: { face_heart: 1 },
    diamond: { face_heart: 0.5, face_long: 0.4 }, triangle: { face_square: 0.4, jaw_wide: 0.5 }, wide: { face_round: 0.6 }, narrow: { face_long: 0.6 },
  },
  jaw: {
    wide: { jaw_wide: 1 }, broad: { jaw_wide: 1 }, square: { jaw_wide: 0.6, jaw_strong: 0.6 }, narrow: { jaw_narrow: 1 }, pointed: { jaw_narrow: 1 },
    strong: { jaw_strong: 1 }, cleft: { jaw_strong: 0.6 }, soft: { jaw_soft: 1 }, round: { jaw_soft: 1 }, weak: { jaw_soft: 0.8 },
  },
  eyeShape: {
    round: { eye_round: 1 }, almond: { eye_almond: 1 }, hooded: { eye_hooded: 1 }, narrow: { eye_narrow: 1 }, monolid: { eye_narrow: 0.6, eye_hooded: 0.4 },
    upturned: { eye_upturned: 1 }, downturned: { eye_downturned: 1 }, deep: { eye_hooded: 0.6 }, wide: { eye_round: 0.6 }, big: { eye_round: 0.7 },
  },
  brow: {
    thick: { brow_thick: 1 }, bushy: { brow_thick: 1 }, heavy: { brow_thick: 0.8 }, thin: { brow_thin: 1 }, fine: { brow_thin: 0.8 },
    arched: { brow_arched: 1 }, straight: { brow_straight: 1 }, flat: { brow_straight: 1 }, soft: { brow_thin: 0.4 },
  },
  nose: {
    wide: { nose_wide: 1 }, broad: { nose_wide: 1 }, flat: { nose_wide: 0.6, nose_short: 0.4 }, narrow: { nose_narrow: 1 }, straight: { nose_narrow: 0.4 },
    long: { nose_long: 1 }, roman: { nose_hooked: 0.6, nose_long: 0.4 }, aquiline: { nose_hooked: 1 }, hooked: { nose_hooked: 1 },
    short: { nose_short: 1 }, small: { nose_short: 0.6, nose_narrow: 0.4 }, button: { nose_button: 1 }, upturned: { nose_button: 0.8 }, snub: { nose_button: 1 },
    big: { nose_wide: 0.5, nose_long: 0.5 },
  },
  mouth: {
    full: { mouth_full: 1 }, thick: { mouth_full: 1 }, thin: { mouth_thin: 1 }, wide: { mouth_wide: 1 }, small: { mouth_small: 1 }, narrow: { mouth_small: 0.8 },
    bow: { mouth_full: 0.4, mouth_small: 0.4 }, cupid: { mouth_full: 0.4 },
  },
  ears: {
    big: { ears_big: 1 }, large: { ears_big: 1 }, small: { ears_small: 1 }, out: { ears_out: 1 }, protruding: { ears_out: 1 }, prominent: { ears_out: 0.7, ears_big: 0.3 },
  },
};
/** Words that mean "neutral" on purpose (tests check every option either matches a shape word or one of these). */
export const GODOT_NEUTRAL_WORDS = ['medium', 'average', 'oval', 'normal', 'neutral', 'balanced', 'regular', 'mid', 'flat-ish', 'soft-ish', 'close', 'attached', 'lobed', 'free', 'default'];

/** Blend shapes for one gene option (exported for tests and the README table). */
export function shapesForOption(gene: keyof typeof GENE_WORDS, option: string): Partial<Record<GodotBlendShape, number>> {
  const out: Partial<Record<GodotBlendShape, number>> = {};
  for (const w of words(option)) {
    const hit = GENE_WORDS[gene][w];
    if (!hit) continue;
    for (const [k, v] of Object.entries(hit) as [GodotBlendShape, number][]) out[k] = Math.min(1, (out[k] ?? 0) + v);
  }
  return out;
}
/** True when an option maps to a shape word or says it is neutral (used by tests to catch unmapped gene options). */
export function optionIsMapped(gene: keyof typeof GENE_WORDS, option: string): boolean {
  const ws = words(option);
  return ws.some((w) => GENE_WORDS[gene][w] !== undefined || GODOT_NEUTRAL_WORDS.includes(w)) || GODOT_NEUTRAL_WORDS.includes(option.toLowerCase());
}
export const GODOT_FACE_GENES = Object.keys(GENE_WORDS) as (keyof typeof GENE_WORDS)[];

function words(option: string): string[] {
  return option
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
}

// ---------------------------------------------------------------- slots, materials

/** Material roles a rig recolours (surface name or material resource_name = the role). */
export const GODOT_MATERIAL_ROLES = ['skin', 'lips', 'hair', 'brows', 'facial_hair', 'iris', 'top', 'bottom', 'shoes', 'accent', 'glasses_frame'] as const;
export type GodotMaterialRole = (typeof GODOT_MATERIAL_ROLES)[number];

/**
 * PART_SLOTS (schema.ts) -> how Godot shows the same slot. `mesh` is the node name under the Skeleton3D (several
 * variants of one slot are siblings named `<mesh>_<variant>`, one visible), `shapes` the blend-shape prefix it reads,
 * `material` the recolour role. 2D files and 3D nodes therefore share one vocabulary.
 */
export const GODOT_SLOTS: Record<PartSlot, { mesh: string; shapes?: string; material?: GodotMaterialRole; note: string }> = {
  back: { mesh: '(none)', note: '2D backdrop only; 3D uses the room' },
  hairBack: { mesh: 'hair_back', shapes: 'hair_', material: 'hair', note: 'long hair behind the head; variant = hair style' },
  body: { mesh: 'body', shapes: 'body_', material: 'skin', note: 'skinned body; bone scales give height/proportions' },
  outfit: { mesh: 'outfit', material: 'top', note: 'top/bottom/shoes surfaces; variant = wardrobe.style' },
  neck: { mesh: 'body', material: 'skin', note: 'part of the body mesh (neck bone)' },
  head: { mesh: 'head', shapes: 'face_', material: 'skin', note: 'head base; face_* and age_* shapes' },
  ears: { mesh: 'head', shapes: 'ears_', material: 'skin', note: 'shapes on the head mesh' },
  eyes: { mesh: 'head', shapes: 'eye_', material: 'iris', note: 'eye_* shapes; iris surface recoloured' },
  brows: { mesh: 'head', shapes: 'brow_', material: 'brows', note: 'brow_* shapes; brows surface = hair colour darkened' },
  nose: { mesh: 'head', shapes: 'nose_', material: 'skin', note: 'nose_* shapes' },
  mouth: { mesh: 'head', shapes: 'mouth_', material: 'lips', note: 'mouth_* shapes (+ prototype expression smile)' },
  marks: { mesh: 'head', material: 'skin', note: 'decals at manifest anchors (mark_<type>_<anchor>)' },
  lines: { mesh: 'head', shapes: 'age_', material: 'skin', note: 'age_lines / age_sag shapes (+ normal-map strength)' },
  facialHair: { mesh: 'facial_hair', material: 'facial_hair', note: 'variants stubble / moustache / beard' },
  hairFront: { mesh: 'hair_front', shapes: 'hair_', material: 'hair', note: 'fringe/top; hair_loss shape thins the crown' },
  glasses: { mesh: 'glasses', material: 'glasses_frame', note: 'variants round / rect' },
  headwear: { mesh: 'headwear', material: 'accent', note: 'variants headscarf / cap / wrap' },
};

// ---------------------------------------------------------------- the export contract

export type Vec3 = [number, number, number];

export interface GodotCharacterExport {
  schema: typeof GODOT_EXPORT_SCHEMA;
  id: string;
  name: { first: string; last: string; full: string };
  born: number;
  /** Age the look is for: now, or at death. */
  age: number;
  alive: boolean;
  stage: CharStage;
  gender: Gender;
  heightCm: number;
  /** 0 slim .. 1 heavy (CharacterAt.build). */
  build: number;
  colors: {
    /** 0..5 on the Avatar SKIN scale. */
    skinTone: number;
    skin: string;
    lips: string;
    /** Hair as shown now (dye, or natural moved towards grey). */
    hair: string;
    hairNatural: string;
    brows: string;
    facialHair: string;
    iris: string;
  };
  hair: {
    /** Hair style part family (CharacterAt.hairStyle), e.g. 'hair.short.crop'; null = none chosen (baby). */
    style: string | null;
    /** The prototype's coarse style: short | long | bun | curly | bald. */
    styleBasic: 'short' | 'long' | 'bun' | 'curly' | 'bald';
    texture: string;
    colorName: string;
    dyed: boolean;
    /** 0..1 */
    grey: number;
    /** 0..1 */
    loss: number;
  };
  face: {
    faceShape: string; jaw: string; eyeShape: string; eyeColor: string; brow: string; nose: string; mouth: string; ears: string;
    freckles: boolean;
    /** 0..1 */
    lines: number;
  };
  facialHair: 'none' | 'stubble' | 'moustache' | 'beard';
  glasses: { shape: 'round' | 'rect'; frame: 'black' | 'tortoise' | 'gold' | 'clear'; color: string } | null;
  makeup: 'none' | 'light' | 'bold';
  headwear: 'none' | 'headscarf' | 'cap' | 'wrap';
  wardrobe: CharacterWardrobe & { top: string; bottom: string; shoes: string; accent: string };
  marks: (CharacterMark & { node: string })[];
  skeleton: {
    reference: { heightCm: number; figure: 'adult' };
    /** Uniform scale of the root (feet) so the reference figure stands heightCm tall. */
    rootScale: number;
    /**
     * Factor on the hips bone's rest height (the root bone is not moved by any bone scale): put the hips at
     * rest.y * hipsHeight so the scaled legs end on the floor (Skeleton3D.set_bone_pose_position).
     */
    hipsHeight: number;
    /** Wanted global factor per bone [x girth, y length, z depth] against the reference. */
    segments: Record<GodotBone, Vec3>;
    /** Local pose scale per bone (segments / parent segments): Skeleton3D.set_bone_pose_scale. */
    bones: Record<GodotBone, Vec3>;
  };
  /** Every GODOT_BLEND_SHAPES name with its weight 0..1. */
  blendShapes: Record<GodotBlendShape, number>;
  /** Visible variant per slot mesh (GODOT_SLOTS), e.g. { glasses: 'round', facial_hair: 'beard' }; absent = hidden. */
  slots: Partial<Record<PartSlot, { mesh: string; variant: string | null; part: string | null }>>;
  /** Birth parents in the save (null = unknown), and who raised them. */
  family: { birth: [string | null, string | null]; raisedBy: string[] };
}

export interface GodotFamilyExport {
  schema: typeof GODOT_EXPORT_SCHEMA;
  year: number;
  playerId: string;
  people: GodotCharacterExport[];
}

// ---------------------------------------------------------------- building

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

function hexToRgb(h: string): [number, number, number] {
  const x = h.replace('#', '');
  return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)];
}
function rgbToHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}
export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}
const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);

/** Colour for a hair name (gene option or dye) or a hex; unknown names fall back to dark brown. */
export function hairHex(name: string): string {
  if (isHex(name)) return name.toUpperCase();
  return GODOT_HAIR[name] ?? GODOT_HAIR[name.toLowerCase()] ?? GODOT_HAIR[words(name).join('-')] ?? GODOT_HAIR.brown;
}
export function irisHex(name: string): string {
  if (isHex(name)) return name.toUpperCase();
  return GODOT_IRIS[name] ?? GODOT_IRIS[name.toLowerCase()] ?? GODOT_IRIS[words(name).join('-')] ?? GODOT_IRIS.brown;
}

function lerpKeys(age: number) {
  const a = Math.max(0, age);
  let i = 0;
  while (i < AGE_KEYS.length - 2 && a > AGE_KEYS[i + 1].age) i++;
  const k0 = AGE_KEYS[i];
  const k1 = AGE_KEYS[i + 1];
  const t = clamp01((a - k0.age) / (k1.age - k0.age));
  const l = (x: number, y: number) => x + (y - x) * t;
  return { head: l(k0.head, k1.head), legs: l(k0.legs, k1.legs), neck: l(k0.neck, k1.neck), arms: l(k0.arms, k1.arms), girth: l(k0.girth, k1.girth) };
}

/** The skeleton block: pure function of age, gender and build. */
export function skeletonFor(age: number, gender: Gender, build: number, heightCm: number): GodotCharacterExport['skeleton'] {
  const k = lerpKeys(age);
  const ref = REF_SEGMENTS;
  const refLegs = ref.foot + ref.shin + ref.thigh;
  const refTorso = ref.hips + ref.spine + ref.chest;
  const torso = 1 - k.legs - k.neck - k.head;
  // global length factors (fractions at this age / adult fractions), summing back to height 1 by construction
  const len: Record<ChainSeg, number> = {
    foot: k.legs / refLegs,
    shin: k.legs / refLegs,
    thigh: k.legs / refLegs,
    hips: torso / refTorso,
    spine: torso / refTorso,
    chest: torso / refTorso,
    neck: k.neck / ref.neck,
    head: k.head / ref.head,
  };
  const armLen = k.arms / (REF_ARMS.upper + REF_ARMS.fore + REF_ARMS.hand);
  // girth: build (0 slim .. 1 heavy) around 0.5, child chubbiness, adult sex differences in shoulders and hips
  const b = clamp01(build) - 0.5;
  const adultness = clamp01((age - 10) / 8);
  const male = gender === 'male' ? 1 : gender === 'female' ? -1 : 0;
  const torsoG = k.girth * (1 + b * 0.36);
  const limbG = k.girth * (1 + b * 0.28);
  const shoulders = 1 + 0.05 * male * adultness;
  const hipsW = 1 - 0.05 * male * adultness;
  const headG = len.head; // the head keeps its shape: as wide as it is tall
  const seg: Record<GodotBone, Vec3> = {
    hips: [torsoG * hipsW, len.hips, torsoG],
    spine: [torsoG, len.spine, torsoG],
    chest: [torsoG * shoulders, len.chest, torsoG],
    neck: [Math.sqrt(torsoG) * (1 + 0.04 * male * adultness), len.neck, Math.sqrt(torsoG)],
    head: [headG, len.head, headG],
    thigh_l: [limbG, len.thigh, limbG],
    shin_l: [limbG, len.shin, limbG],
    foot_l: [Math.sqrt(limbG), len.foot, Math.sqrt(limbG) * (0.85 + 0.15 * adultness)],
    thigh_r: [limbG, len.thigh, limbG],
    shin_r: [limbG, len.shin, limbG],
    foot_r: [Math.sqrt(limbG), len.foot, Math.sqrt(limbG) * (0.85 + 0.15 * adultness)],
    upper_l: [limbG, armLen, limbG],
    fore_l: [limbG, armLen, limbG],
    hand_l: [Math.sqrt(limbG), armLen, Math.sqrt(limbG)],
    upper_r: [limbG, armLen, limbG],
    fore_r: [limbG, armLen, limbG],
    hand_r: [Math.sqrt(limbG), armLen, Math.sqrt(limbG)],
  };
  const segments = {} as Record<GodotBone, Vec3>;
  const bones = {} as Record<GodotBone, Vec3>;
  for (const bone of GODOT_BONES) {
    const g = seg[bone];
    const p = GODOT_BONE_PARENT[bone];
    const pg = p ? seg[p] : ([1, 1, 1] as Vec3);
    segments[bone] = [r3(g[0]), r3(g[1]), r3(g[2])];
    bones[bone] = [r3(g[0] / pg[0]), r3(g[1] / pg[1]), r3(g[2] / pg[2])];
  }
  return { reference: { heightCm: REF_HEIGHT_CM, figure: 'adult' }, rootScale: r3(heightCm / REF_HEIGHT_CM), hipsHeight: r3(len.thigh), segments, bones };
}

function blendShapesFor(at: CharacterAt): Record<GodotBlendShape, number> {
  const out = Object.fromEntries(GODOT_BLEND_SHAPES.map((n) => [n, 0])) as Record<GodotBlendShape, number>;
  const add = (m: Partial<Record<GodotBlendShape, number>>) => {
    for (const [k, v] of Object.entries(m) as [GodotBlendShape, number][]) out[k] = clamp01(out[k] + v);
  };
  const e = at.expressed;
  add(shapesForOption('faceShape', e.faceShape));
  add(shapesForOption('jaw', e.jaw));
  add(shapesForOption('eyeShape', e.eyeShape));
  add(shapesForOption('brow', e.brow));
  add(shapesForOption('nose', e.nose));
  add(shapesForOption('mouth', e.mouth));
  add(shapesForOption('ears', e.ears));
  // a baby's or child's face softens the adult features: inherited shape shows more with age
  const baby = clamp01(1 - at.age / 13);
  if (baby > 0) for (const n of GODOT_BLEND_SHAPES) if (!n.startsWith('age_') && !n.startsWith('body_') && n !== 'hair_loss') out[n] *= 1 - 0.6 * baby;
  out.age_baby = baby;
  out.age_lines = clamp01(at.lines);
  out.age_sag = clamp01((at.age - 55) / 30) * (0.5 + 0.5 * clamp01(at.lines));
  out.body_heavy = clamp01((at.build - 0.5) * 2);
  out.body_slim = clamp01((0.5 - at.build) * 2);
  out.hair_loss = clamp01(at.hairLoss);
  for (const n of GODOT_BLEND_SHAPES) out[n] = r3(out[n]);
  return out;
}

function styleBasic(style: string | undefined, loss: number): GodotCharacterExport['hair']['styleBasic'] {
  if (loss >= 0.9) return 'bald';
  const w = words(style ?? '');
  if (w.includes('bald') || w.includes('shaved')) return 'bald';
  if (w.includes('bun') || w.includes('updo') || w.includes('knot')) return 'bun';
  if (w.includes('curly') || w.includes('curls') || w.includes('afro') || w.includes('coily')) return 'curly';
  if (w.includes('long') || w.includes('braid') || w.includes('ponytail') || w.includes('bob')) return 'long';
  return 'short';
}

export interface GodotPersonMeta {
  id: string;
  firstName: string;
  lastName: string;
  born: number;
  alive: boolean;
}

/** One person, from their CharacterV2 and their CharacterAt (pure: no state, no RNG). */
export function godotCharacter(meta: GodotPersonMeta, c: CharacterV2, at: CharacterAt): GodotCharacterExport {
  const e = at.expressed;
  const skinTone = Math.max(0, Math.min(GODOT_SKIN.length - 1, Math.round(e.skin)));
  const skin = GODOT_SKIN[skinTone];
  const natural = hairHex(e.hairColor);
  const dye = preferenceAt(c.preferences.hairDye, at.age);
  const dyed = dye !== undefined && dye !== 'none';
  const shownBase = hairHex(at.hairColorShown);
  // a dye hides the grey; natural hair moves towards the prototype's grey
  const grey = clamp01(at.grey);
  const hair = dyed ? shownBase : mixHex(natural, GODOT_GREY, grey);
  const outfit = GODOT_OUTFITS[((at.wardrobe.palette % GODOT_OUTFITS.length) + GODOT_OUTFITS.length) % GODOT_OUTFITS.length];
  const heightCm = Math.round(at.heightCm * 10) / 10;
  const stageKey = (slot: string) => c.parts[`${slot}@${at.stage}`]?.part ?? c.parts[slot]?.part ?? null;
  const slots: GodotCharacterExport['slots'] = {};
  const show = (slot: PartSlot, variant: string | null) => {
    slots[slot] = { mesh: GODOT_SLOTS[slot].mesh, variant, part: stageKey(slot) };
  };
  for (const slot of PART_SLOTS) {
    if (slot === 'back') continue;
    if (slot === 'glasses') { if (at.glasses) show(slot, at.glasses.shape); continue; }
    if (slot === 'facialHair') { if (at.facialHair !== 'none') show(slot, at.facialHair); continue; }
    if (slot === 'headwear') { if (at.headwear !== 'none') show(slot, at.headwear); continue; }
    if (slot === 'marks') { if (at.marks.length) show(slot, null); continue; }
    if (slot === 'hairBack' || slot === 'hairFront') {
      const sb = styleBasic(at.hairStyle, at.hairLoss);
      if (sb !== 'bald' && !(slot === 'hairBack' && sb === 'short')) show(slot, sb);
      continue;
    }
    if (slot === 'outfit') { show(slot, at.wardrobe.style); continue; }
    show(slot, null);
  }
  const birth = c.lineage.birth.map((l) => (l.kind === 'known' ? l.personId : null)) as [string | null, string | null];
  return {
    schema: GODOT_EXPORT_SCHEMA,
    id: meta.id,
    name: { first: meta.firstName, last: meta.lastName, full: `${meta.firstName} ${meta.lastName}`.trim() },
    born: meta.born,
    age: at.age,
    alive: meta.alive,
    stage: at.stage,
    gender: at.gender,
    heightCm,
    build: r3(at.build),
    colors: {
      skinTone,
      skin,
      lips: mixHex(mixHex(skin, '#000000', 0.35), '#914A42', 0.5),
      hair,
      hairNatural: natural,
      brows: mixHex(hair, '#000000', 0.25),
      facialHair: mixHex(hair, '#000000', 0.1),
      iris: irisHex(e.eyeColor),
    },
    hair: {
      style: at.hairStyle ?? null,
      styleBasic: styleBasic(at.hairStyle, at.hairLoss),
      texture: e.hairTexture,
      colorName: at.hairColorShown,
      dyed,
      grey: r3(grey),
      loss: r3(clamp01(at.hairLoss)),
    },
    face: {
      faceShape: e.faceShape, jaw: e.jaw, eyeShape: e.eyeShape, eyeColor: e.eyeColor, brow: e.brow, nose: e.nose, mouth: e.mouth, ears: e.ears,
      freckles: e.freckles,
      lines: r3(clamp01(at.lines)),
    },
    facialHair: at.facialHair,
    glasses: at.glasses ? { ...at.glasses, color: GODOT_GLASSES_FRAME[at.glasses.frame] } : null,
    makeup: at.makeup,
    headwear: at.headwear,
    wardrobe: { style: at.wardrobe.style, palette: at.wardrobe.palette, ...outfit },
    marks: at.marks.map((m) => ({ ...m, node: `mark_${m.type}_${m.at}` })),
    skeleton: skeletonFor(at.age, at.gender, at.build, heightCm),
    blendShapes: blendShapesFor(at),
    slots,
    family: { birth, raisedBy: (c.lineage.raisedBy ?? []).map((r) => r.personId) },
  };
}

/** Age a person's look is shown at: now, or the age they died. */
function ageOf(s: GameState, p: Person): number {
  return Math.max(0, (p.deathYear ?? s.year) - p.birthYear);
}

/** Default people: the player, then everyone the player is related to who is in the save (relations order). */
function defaultIds(s: GameState): string[] {
  const ids = [s.player.id];
  for (const r of s.player.relations) if (s.people[r.personId] && !ids.includes(r.personId)) ids.push(r.personId);
  return ids;
}

/**
 * The family export. Pure: reads characters with `characterOf` (derives, never stores) and `lookAt`; the state is not
 * changed and no game random number is drawn. Unknown ids are skipped.
 */
export function exportForGodot(s: GameState, ids?: string[]): GodotFamilyExport {
  const people: GodotCharacterExport[] = [];
  for (const id of ids ?? defaultIds(s)) {
    const p = id === s.player.id ? s.player : s.people[id];
    if (!p) continue;
    const c = characterOf(s, p);
    const at = lookAt(c, ageOf(s, p));
    people.push(godotCharacter({ id: p.id, firstName: p.firstName, lastName: p.lastName, born: p.birthYear, alive: p.deathYear === undefined }, c, at));
  }
  return { schema: GODOT_EXPORT_SCHEMA, year: s.year, playerId: s.player.id, people };
}

/** Parses 'heirloom.chargodot/MAJOR.MINOR'; null when it is not this family of schemas. */
export function godotSchemaVersion(schema: unknown): { major: number; minor: number } | null {
  if (typeof schema !== 'string') return null;
  const m = /^heirloom\.chargodot\/(\d+)\.(\d+)$/.exec(schema);
  return m ? { major: Number(m[1]), minor: Number(m[2]) } : null;
}
