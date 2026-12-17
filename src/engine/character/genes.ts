import type { Alleles, GeneId } from './schema';

/**
 * Character System V2 genes (17 Dec 2026): the option list and inheritance mode of every gene in CharacterDna.
 * An allele is an index into `options`. This is a game rule that reads like genetics, not a genetics model.
 *
 * 'dominant': options are listed MOST dominant first, so the expressed option is `options[min(a, b)]`:
 *   eyeColor     brown > hazel > grey > blue          (two blue alleles for blue eyes)
 *   hairColor    black > brown > blond > red          (red only from two red carriers)
 *   hairTexture  coily > curly > wavy > straight
 *   faceShape    square > round > oval > long
 *   freckles     1 (freckled) > 0
 *   jaw, eyeShape, brow, nose, mouth, ears: list order (no claim to realism; they only pick 2D/3D parts).
 * 'blend': numeric levels averaged (skin rounds half to even, so neither lighter nor darker wins on average;
 *   height, frame and the aging genes become a 0..1 value, see dna.ts express and aging.ts).
 *
 * Option lists are append-only: a stored allele is an index, so reordering or removing an option would change
 * saved faces. faceShape, eyeColor, hairColor and hairTexture use exactly the V1 Appearance values (types.ts).
 */
export interface GeneDef {
  options: readonly string[] | readonly number[];
  mode: 'dominant' | 'blend';
}

const levels = (n: number): readonly number[] => Array.from({ length: n }, (_, i) => i);

export const GENES: Record<GeneId, GeneDef> = {
  /** Skin tone 0..5, same scale as Person.skin and Avatar SKIN. */
  skin: { options: levels(6), mode: 'blend' },
  faceShape: { options: ['square', 'round', 'oval', 'long'], mode: 'dominant' },
  jaw: { options: ['strong', 'soft', 'narrow'], mode: 'dominant' },
  eyeShape: { options: ['monolid', 'almond', 'round', 'hooded', 'downturned'], mode: 'dominant' },
  eyeColor: { options: ['brown', 'hazel', 'grey', 'blue'], mode: 'dominant' },
  brow: { options: ['thick', 'arched', 'straight', 'thin'], mode: 'dominant' },
  nose: { options: ['wide', 'aquiline', 'straight', 'button', 'narrow'], mode: 'dominant' },
  mouth: { options: ['full', 'wide', 'medium', 'thin'], mode: 'dominant' },
  ears: { options: ['protruding', 'free', 'attached'], mode: 'dominant' },
  hairColor: { options: ['black', 'brown', 'blond', 'red'], mode: 'dominant' },
  hairTexture: { options: ['coily', 'curly', 'wavy', 'straight'], mode: 'dominant' },
  /** Height potential 0..8 (short..tall within the sex's range, body.ts). */
  height: { options: levels(9), mode: 'blend' },
  /** Build tendency 0..4 (slim..heavy). */
  frame: { options: levels(5), mode: 'blend' },
  freckles: { options: [1, 0], mode: 'dominant' },
  /** 0 early grey .. 4 late grey. */
  greyOnset: { options: levels(5), mode: 'blend' },
  /** 0 keeps hair .. 4 early, strong hair loss. */
  hairLoss: { options: levels(5), mode: 'blend' },
  /** 0 late, soft lines .. 4 early, deep lines. */
  lines: { options: levels(5), mode: 'blend' },
};

export const GENE_IDS = Object.keys(GENES) as GeneId[];

/** Blend level as 0..1 (both alleles averaged over the option range). */
export function blendLevel(gene: GeneId, a: Alleles): number {
  return (a[0] + a[1]) / (2 * (GENES[gene].options.length - 1));
}

/** Round half to even: a blended skin tone halfway between two tones falls neither way on average. */
export function roundHalfEven(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

/** The expressed option of a dominant gene. */
export function dominantOf<T extends string | number>(gene: GeneId, a: Alleles): T {
  return GENES[gene].options[Math.min(a[0], a[1])] as T;
}
