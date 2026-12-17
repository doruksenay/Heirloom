/**
 * Character System V2: the versioned data contracts (17 Dec 2026). Everything a later resolver needs to draw a
 * person (2D portrait parts, Godot 3D rig) is kept in the save as DATA, apart from any picture, in five separate
 * fields that never write into one another:
 *
 *   dna          inherited, fixed at birth (alleles). Only inheritance writes it.
 *   lineage      who the dna came from (birth parents) vs. who raised them (social parents): adoption, step, unknown.
 *   aging        per-person aging rates, from dna; the look at an age is a pure function of (dna, aging, age).
 *   preferences  personal choices with the age they start (hair style, dye, glasses, facial hair, makeup).
 *   body         body development: height curve from dna, build/fitness from gameplay (fitness pilot condition).
 *   wardrobe     clothes: style + palette from era, job, wealth; never stored on dna.
 *   parts        the asset part chosen for each slot, PINNED once chosen with the catalog version it came from, so a
 *                new asset never changes an existing face.
 *
 * Determinism: every visual value comes from `visualSeed` (a hash of the save's portraitSalt and the person id),
 * never from the game's RNG. Reading or keeping a character draws no game random number.
 *
 * Compatibility: `Person.portrait`, `Person.look`, `Person.presentation`, `Person.skin` (V1) stay as they are and keep
 * being written. V2 lives in `Person.character` (optional). An old save without it gets one derived FROM its V1
 * fields (skin and look become the dna's expressed values), so nobody changes face on load.
 *
 * GPT's shared asset standard is compared against CHARACTER_SCHEMA, PART_MANIFEST_SCHEMA and GODOT_EXPORT_SCHEMA.
 * Bump the minor number for an added optional field, the major number for anything that changes meaning.
 */
import type { Gender } from '../types';

export const CHARACTER_SCHEMA = 'heirloom.character/1.0' as const;
export const PART_MANIFEST_SCHEMA = 'heirloom.charparts/1.0' as const;
export const GODOT_EXPORT_SCHEMA = 'heirloom.chargodot/1.0' as const;

/** Life stages for 2D art (same cut points as engine/portraits.ts ageStage). */
export type CharStage = 'baby' | 'child' | 'teen' | 'adult' | 'middle' | 'old';

// ---------------------------------------------------------------- dna

/** A gene: two alleles (one from each birth parent). Values are indices into the gene's option list (GENES). */
export type Alleles = [number, number];

/** The inherited genes. Option lists and dominance live in engine/character/genes.ts (GENES). */
export interface CharacterDna {
  /** Skin tone 0..5 (same scale as Person.skin / Avatar SKIN): blended, not dominant. */
  skin: Alleles;
  faceShape: Alleles;
  jaw: Alleles;
  eyeShape: Alleles;
  eyeColor: Alleles;
  brow: Alleles;
  nose: Alleles;
  mouth: Alleles;
  ears: Alleles;
  hairColor: Alleles;
  hairTexture: Alleles;
  /** Height potential, blended. */
  height: Alleles;
  /** Build tendency (slim..heavy), blended. */
  frame: Alleles;
  freckles: Alleles;
  /** Aging genes: when grey and hair loss start, how fast lines come. */
  greyOnset: Alleles;
  hairLoss: Alleles;
  lines: Alleles;
}
export type GeneId = keyof CharacterDna;

/** Marks that are a person's own, not inherited (a mole, a later scar). */
export interface CharacterMark {
  type: 'mole' | 'scar' | 'birthmark' | 'dimple';
  /** Anchor name in the part manifest (e.g. 'cheekL', 'browR', 'mouthR'). */
  at: string;
  /** Age it appears (a scar from an accident at 23). */
  from: number;
}

// ---------------------------------------------------------------- lineage

export type ParentLink =
  | { kind: 'known'; personId: string }
  /** Not in the save (a founder's parents, a partner's parents): dna drawn fresh from visualSeed and country. */
  | { kind: 'unknown' };

export interface CharacterLineage {
  /** Where the dna came from. Adopted children keep their birth parents here (often unknown). */
  birth: [ParentLink, ParentLink];
  /** Who raised them, when not the birth parents: adoptive or step parents. Never changes the dna. */
  raisedBy?: { personId: string; role: 'adoptive' | 'step' | 'guardian' | 'grandparent' }[];
  /** How the dna was made: inherited from two known parents, one, or none (founder / outsider / unknown parents). */
  origin: 'inherited' | 'half-known' | 'founder' | 'derived-v1';
}

// ---------------------------------------------------------------- aging, body, preferences, wardrobe

/** Expressed aging timeline, from dna (ages in years). */
export interface CharacterAging {
  greyFrom: number;
  greyFull: number;
  /** undefined = keeps their hair. */
  hairLossFrom?: number;
  linesFrom: number;
}

export interface CharacterBody {
  /** Adult height in cm (from dna height + sex); growth curve applies before 18. */
  adultHeightCm: number;
  /** Build tendency from dna, 0 slim .. 1 heavy. */
  frame: number;
  /** Gameplay-driven (fitness pilot conditioning, lifestyle), 0..1; absent = frame only. Updated by the game, not dna. */
  fitness?: number;
}

export type HairStyle = string; // a part id family, e.g. 'hair.short.crop'
export interface Preference<T> {
  value: T;
  /** Age from which it applies; a later entry with a higher age replaces it. */
  from: number;
}
export interface CharacterPreferences {
  hairStyle?: Preference<HairStyle>[];
  hairDye?: Preference<'none' | 'black' | 'brown' | 'blond' | 'red' | 'auburn'>[];
  glasses?: Preference<{ shape: 'round' | 'rect'; frame: 'black' | 'tortoise' | 'gold' | 'clear' } | null>[];
  facialHair?: Preference<'none' | 'stubble' | 'moustache' | 'beard'>[];
  makeup?: Preference<'none' | 'light' | 'bold'>[];
  headwear?: Preference<'none' | 'headscarf' | 'cap' | 'wrap'>[];
}

export interface CharacterWardrobe {
  /** Outfit family, chosen from era/job/wealth by the game; the palette index is the person's own. */
  style: 'casual' | 'smart' | 'work' | 'sport' | 'traditional' | 'baby';
  palette: number;
}

// ---------------------------------------------------------------- pinned parts

/** One slot's chosen part: the part id and the catalog version it was chosen from. */
export interface PinnedPart {
  part: string;
  catalog: number;
}
/** Slots the 2D builder draws, back to front. Godot maps the same slots to meshes / blend shapes. */
export const PART_SLOTS = ['back', 'hairBack', 'body', 'outfit', 'neck', 'head', 'ears', 'eyes', 'brows', 'nose', 'mouth', 'marks', 'lines', 'facialHair', 'hairFront', 'glasses', 'headwear'] as const;
export type PartSlot = (typeof PART_SLOTS)[number];

// ---------------------------------------------------------------- the record

export interface CharacterV2 {
  schema: typeof CHARACTER_SCHEMA;
  /** The seed every visual choice is hashed from: portraitSalt + person id at creation, then fixed. */
  visualSeed: string;
  gender: Gender;
  dna: CharacterDna;
  lineage: CharacterLineage;
  aging: CharacterAging;
  body: CharacterBody;
  marks: CharacterMark[];
  preferences: CharacterPreferences;
  wardrobe: CharacterWardrobe;
  /** Filled lazily by the resolver per slot+stage key ('eyes', 'hairBack@teen'); never re-chosen once set. */
  parts: Partial<Record<string, PinnedPart>>;
}

// ---------------------------------------------------------------- part manifest (GPT's assets plug in here)

export interface PartAsset {
  /** Stable id, never reused: 'eyes.almond.01'. */
  id: string;
  slot: PartSlot;
  /** Catalog version the part was added in. A character pinned at catalog N never sees parts with catalog > N. */
  catalog: number;
  /** Which dna/preference values it can express: e.g. { eyeShape: [2], gender: ['female','male'] }. */
  fits: Partial<Record<GeneId | 'gender' | 'hairStyle' | 'facialHair' | 'headwear', (number | string)[]>>;
  stages: CharStage[];
  /** Per stage file (2D) relative to the manifest; 3D parts use `godot` instead. */
  files?: Partial<Record<CharStage, string>>;
  /** Recolourable channels (mask file per stage), e.g. hair, skin, iris, fabric. */
  tint?: ('skin' | 'hair' | 'iris' | 'fabric' | 'frame')[];
  /** 'placeholder' parts are temporary engineering art: never shown outside the lab or dev builds. */
  status: 'placeholder' | 'review' | 'approved' | 'retired';
  godot?: { mesh?: string; blendShape?: string };
}

export interface PartManifest {
  schema: typeof PART_MANIFEST_SCHEMA;
  /** Highest catalog number in this manifest. */
  catalog: number;
  canvas: { width: number; height: number; anchors: string[] };
  parts: PartAsset[];
}

// ---------------------------------------------------------------- derived views (pure functions of the record)

/** The dna as it shows (dominance / blending applied). Option names come from GENES (engine/character/genes.ts). */
export interface ExpressedDna {
  skin: number; // 0..5
  faceShape: string;
  jaw: string;
  eyeShape: string;
  eyeColor: string;
  brow: string;
  nose: string;
  mouth: string;
  ears: string;
  hairColor: string;
  hairTexture: string;
  /** 0..1 within the sex's range. */
  height: number;
  /** 0 slim .. 1 heavy. */
  frame: number;
  freckles: boolean;
}

/**
 * Everything a renderer (2D builder or Godot rig) needs for one person at one age. `lookAt(character, age)` in
 * engine/character/aging.ts is the only producer; renderers never read dna directly.
 */
export interface CharacterAt {
  schema: typeof CHARACTER_SCHEMA;
  age: number;
  stage: CharStage;
  gender: Gender;
  expressed: ExpressedDna;
  /** 0 natural colour .. 1 fully grey/white. */
  grey: number;
  /** 0 full hair .. 1 bald crown. */
  hairLoss: number;
  /** 0 smooth .. 1 deep lines. */
  lines: number;
  heightCm: number;
  /** Build now: dna frame moved by fitness. 0 slim .. 1 heavy. */
  build: number;
  /** Preferences in effect at this age (latest entry with from <= age). */
  hairStyle?: string;
  hairColorShown: string;
  glasses?: { shape: 'round' | 'rect'; frame: 'black' | 'tortoise' | 'gold' | 'clear' };
  facialHair: 'none' | 'stubble' | 'moustache' | 'beard';
  makeup: 'none' | 'light' | 'bold';
  headwear: 'none' | 'headscarf' | 'cap' | 'wrap';
  marks: CharacterMark[];
  wardrobe: CharacterWardrobe;
}
