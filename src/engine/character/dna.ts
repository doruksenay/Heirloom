import type { Appearance, Gender } from '../types';
import type { Alleles, CharacterDna, ExpressedDna, GeneId } from './schema';
import { GENES, GENE_IDS, blendLevel, dominantOf, roundHalfEven } from './genes';

/**
 * Character System V2 dna: founders, inheritance, expression and the bridge to V1 Appearance. Every value is a hash
 * of a string seed (visualSeed in keep.ts), never the game's RNG, so keeping a character cannot change the story.
 */

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // FNV-1a's low bits are weak on short keys: one extra avalanche round
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}
/** A number in [0, 1) for this seed and purpose. */
export const roll = (seed: string, what: string) => hash(seed + ':' + what) / 4294967296;

function weighted(seed: string, what: string, weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = roll(seed, what) * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** Usual tone range per country: the same table as engine/skin.ts RANGE (kept in step by hand; it is not exported). */
export const SKIN_RANGE: Record<string, [number, number]> = {
  tr: [1, 3], br: [1, 5], us: [0, 5], uk: [0, 3], de: [0, 2], fr: [0, 4], es: [0, 3], it: [0, 3], nl: [0, 3], ca: [0, 5], mx: [1, 4], jp: [0, 2],
};

type Band = 'light' | 'mid' | 'dark';
const bandOf = (tone: number): Band => (tone <= 1 ? 'light' : tone <= 3 ? 'mid' : 'dark');

/**
 * Founder allele pools: weights per option (GENES order), by the founder's own tone band, with country overrides.
 * Expression then follows dominance: e.g. light-band blue allele 0.4 gives about 16% blue eyes plus grey/hazel.
 * Turkey leans brown-eyed and dark-haired with some light carriers; Japan near-uniform black straight hair, brown eyes.
 */
const POOLS: Partial<Record<GeneId, Record<Band, number[]>>> = {
  hairColor: { light: [15, 40, 33, 12], mid: [45, 45, 8, 2], dark: [80, 20, 0, 0] },
  eyeColor: { light: [30, 15, 15, 40], mid: [60, 20, 8, 12], dark: [90, 10, 0, 0] },
  hairTexture: { light: [0, 12, 38, 50], mid: [5, 25, 35, 35], dark: [55, 35, 7, 3] },
  freckles: { light: [8, 92], mid: [3, 97], dark: [1, 99] },
  eyeShape: { light: [2, 40, 25, 20, 13], mid: [3, 45, 20, 20, 12], dark: [2, 40, 30, 15, 13] },
  nose: { light: [10, 20, 35, 20, 15], mid: [20, 30, 25, 10, 15], dark: [45, 15, 20, 15, 5] },
  mouth: { light: [15, 25, 35, 25], mid: [25, 25, 30, 20], dark: [40, 25, 25, 10] },
};
const COUNTRY_POOLS: Record<string, Partial<Record<GeneId, number[]>>> = {
  tr: { hairColor: [35, 50, 12, 3], eyeColor: [60, 20, 8, 12], hairTexture: [2, 20, 40, 38] },
  jp: { hairColor: [95, 5, 0, 0], eyeColor: [100, 0, 0, 0], hairTexture: [0, 0, 10, 90], eyeShape: [45, 35, 5, 10, 5], freckles: [2, 98] },
};
/** Height alleles 0..8: bell-shaped, a little shorter in Japan, taller in the Netherlands. */
const HEIGHT: Record<string, number[]> = {
  default: [1, 2, 3, 4, 5, 4, 3, 2, 1],
  jp: [2, 3, 4, 5, 4, 3, 2, 1, 1],
  nl: [1, 1, 2, 3, 4, 5, 4, 3, 2],
};

function poolFor(gene: GeneId, tone: number, countryId: string): readonly number[] {
  if (gene === 'height') return HEIGHT[countryId] ?? HEIGHT.default;
  const c = COUNTRY_POOLS[countryId]?.[gene];
  if (c) return c;
  const p = POOLS[gene]?.[bandOf(tone)];
  return p ?? GENES[gene].options.map(() => 1);
}

/**
 * The dna of someone whose parents the save does not know (a founder, a partner, a friend, an unknown birth parent):
 * both alleles of every gene drawn from the country's pools. Skin alleles are uniform in the country's tone range,
 * so the expressed tone stays inside it, like V1 baseTone. Gender does not change dna (expression uses it).
 */
export function founderDna(seed: string, _gender: Gender, countryId: string): CharacterDna {
  const [lo, hi] = SKIN_RANGE[countryId] ?? [0, 5];
  const skin: Alleles = [lo + (hash(seed + ':skin:0') % (hi - lo + 1)), lo + (hash(seed + ':skin:1') % (hi - lo + 1))];
  const tone = roundHalfEven((skin[0] + skin[1]) / 2);
  const dna = { skin } as CharacterDna;
  for (const g of GENE_IDS) {
    if (g === 'skin') continue;
    const pool = poolFor(g, tone, countryId);
    dna[g] = [weighted(seed, g + ':0', pool), weighted(seed, g + ':1', pool)];
  }
  return dna;
}

/**
 * A child's dna: for every gene one allele from each birth parent, which one chosen by hash(seed + gene), so
 * brothers and sisters share about half their alleles. An unknown parent gives an allele from a founder drawn for
 * that missing parent (seeded from the child, so it is stable). Allele 0 comes from `mother` (the first birth parent).
 */
export function inheritDna(seed: string, mother: CharacterDna | undefined, father: CharacterDna | undefined, countryId: string): CharacterDna {
  const m = mother ?? founderDna(seed + ':birth0', 'female', countryId);
  const f = father ?? founderDna(seed + ':birth1', 'male', countryId);
  const dna = {} as CharacterDna;
  for (const g of GENE_IDS) {
    const a = m[g][roll(seed, g + ':from0') < 0.5 ? 0 : 1];
    const b = f[g][roll(seed, g + ':from1') < 0.5 ? 0 : 1];
    dna[g] = [a, b];
  }
  return dna;
}

/** The dna as it shows: dominance for named genes, blending for numeric ones. */
export function express(dna: CharacterDna): ExpressedDna {
  return {
    skin: roundHalfEven((dna.skin[0] + dna.skin[1]) / 2),
    faceShape: dominantOf('faceShape', dna.faceShape),
    jaw: dominantOf('jaw', dna.jaw),
    eyeShape: dominantOf('eyeShape', dna.eyeShape),
    eyeColor: dominantOf('eyeColor', dna.eyeColor),
    brow: dominantOf('brow', dna.brow),
    nose: dominantOf('nose', dna.nose),
    mouth: dominantOf('mouth', dna.mouth),
    ears: dominantOf('ears', dna.ears),
    hairColor: dominantOf('hairColor', dna.hairColor),
    hairTexture: dominantOf('hairTexture', dna.hairTexture),
    height: blendLevel('height', dna.height),
    frame: blendLevel('frame', dna.frame),
    freckles: dominantOf<number>('freckles', dna.freckles) === 1,
  };
}

/** V1 build bands over the 0..1 frame (frame alleles 0..4: sum <= 2 slim, >= 6 heavy). */
export function buildOf(frame: number): Appearance['build'] {
  return frame <= 0.25 ? 'slim' : frame >= 0.75 ? 'heavy' : 'average';
}

/** The V1 Appearance the expressed dna stands for (mole is a person's own mark, not dna). */
export function toAppearance(e: ExpressedDna, mole: boolean): Appearance {
  return {
    face: e.faceShape as Appearance['face'],
    build: buildOf(e.frame),
    hairColor: e.hairColor as Appearance['hairColor'],
    hairType: e.hairTexture as Appearance['hairType'],
    eyeColor: e.eyeColor as Appearance['eyeColor'],
    freckles: e.freckles,
    mole,
  };
}

/** Whether a pair of alleles expresses what the target asks for this gene. */
type Want = (pair: Alleles) => boolean;

/** The pair closest to `cur` that satisfies `want`: fewest alleles changed, then the smallest index distance. */
function nearest(gene: GeneId, cur: Alleles, want: Want): Alleles {
  if (want(cur)) return cur;
  const n = GENES[gene].options.length;
  let best: Alleles = cur;
  let bestCost = Infinity;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const p: Alleles = [i, j];
      if (!want(p)) continue;
      const changed = (i !== cur[0] ? 1 : 0) + (j !== cur[1] ? 1 : 0);
      const cost = changed * 100 + Math.abs(i - cur[0]) + Math.abs(j - cur[1]);
      if (cost < bestCost) [best, bestCost] = [p, cost];
    }
  return best;
}

/**
 * The dna changed as little as possible so that it expresses the V1 skin and look already on screen. V1 stays the
 * visual master until the switch to V2 is approved, so a V2 record never disagrees with the face shown. A recessive
 * allele the person carries is kept whenever the target allows it (a brown-eyed person may still carry blue).
 */
export function conditionDna(dna: CharacterDna, target: { skin?: number; look?: Appearance }): CharacterDna {
  const out: CharacterDna = { ...dna };
  const fit = (gene: GeneId, want: Want) => {
    out[gene] = nearest(gene, dna[gene], want);
  };
  if (target.skin !== undefined) {
    const t = Math.max(0, Math.min(5, target.skin));
    fit('skin', (p) => roundHalfEven((p[0] + p[1]) / 2) === t);
  }
  const look = target.look;
  if (look) {
    const dominant = (gene: GeneId, value: string | number) => fit(gene, (p) => dominantOf(gene, p) === value);
    dominant('faceShape', look.face);
    dominant('hairColor', look.hairColor);
    dominant('hairTexture', look.hairType);
    dominant('eyeColor', look.eyeColor);
    dominant('freckles', look.freckles ? 1 : 0);
    fit('frame', (p) => buildOf(blendLevel('frame', p)) === look.build);
  }
  return out;
}
