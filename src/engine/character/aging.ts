import type { Gender } from '../types';
import type { CharacterAging, CharacterAt, CharacterDna, CharacterV2, Preference } from './schema';
import { CHARACTER_SCHEMA } from './schema';
import { blendLevel } from './genes';
import { express, hash } from './dna';
import { heightAt } from './body';
import { ageStage } from '../portraits';

/**
 * Character System V2 aging: per-person timelines from the aging genes, and `lookAt`, the only producer of
 * CharacterAt. Renderers (2D builder, Godot rig) read CharacterAt and never dna, so the look at an age is a pure
 * function of the stored record and the age.
 */

/** A small per-person shift in years (-2..2), so two people with the same genes do not grey on the same birthday. */
const jitter = (seed: string, what: string) => (hash(seed + ':' + what) % 5) - 2;

export function agingOf(dna: CharacterDna, gender: Gender, seed: string): CharacterAging {
  const g = blendLevel('greyOnset', dna.greyOnset); // 0 early .. 1 late
  const greyFrom = 28 + Math.round(g * 22) + jitter(seed, 'grey');
  const greyFull = greyFrom + 18 + Math.round(g * 8) + jitter(seed, 'greyFull');
  const loss = dna.hairLoss[0] + dna.hairLoss[1]; // 0..8
  const lossJ = jitter(seed, 'hairLoss');
  // men: a sum of 4 or more thins from 44 down to 20; women only thin late, and only with a strong gene
  const hairLossFrom = gender === 'male' ? (loss >= 4 ? 20 + (8 - loss) * 6 + lossJ : undefined) : loss >= 7 ? 52 + (8 - loss) * 6 + lossJ : undefined;
  const l = blendLevel('lines', dna.lines); // 0 late .. 1 early
  const linesFrom = 42 - Math.round(l * 14) + jitter(seed, 'lines');
  return hairLossFrom === undefined ? { greyFrom, greyFull, linesFrom } : { greyFrom, greyFull, hairLossFrom, linesFrom };
}

/** Facial hair needs puberty (game rule: 14 and over). */
export const PUBERTY = 14;
/** How much of the crown a woman's hair loss reaches at most. */
const FEMALE_LOSS = 0.35;
/** Years from the start of hair loss / lines to their full amount. */
const LOSS_YEARS = 25;
const LINES_YEARS = 40;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** The preference in effect at an age: the latest entry with from <= age (ties: the later entry in the list). */
export function preferenceAt<T>(list: Preference<T>[] | undefined, age: number): T | undefined {
  let best: Preference<T> | undefined;
  for (const p of list ?? []) if (p.from <= age && (!best || p.from >= best.from)) best = p;
  return best?.value;
}

/** Everything a renderer needs for this person at this age. */
export function lookAt(c: CharacterV2, age: number): CharacterAt {
  const a = c.aging;
  const expressed = express(c.dna);
  const grey = clamp01((age - a.greyFrom) / Math.max(1, a.greyFull - a.greyFrom));
  const hairLoss = a.hairLossFrom === undefined ? 0 : clamp01((age - a.hairLossFrom) / LOSS_YEARS) * (c.gender === 'male' ? 1 : FEMALE_LOSS);
  const lines = clamp01((age - a.linesFrom) / LINES_YEARS);
  const fitness = c.body.fitness;
  // fitness moves the build at most 0.2 either way from the dna frame
  const build = clamp01(c.body.frame + (fitness === undefined ? 0 : (0.5 - fitness) * 0.4));
  const pr = c.preferences;
  const dye = preferenceAt(pr.hairDye, age);
  const glasses = preferenceAt(pr.glasses, age) ?? undefined;
  const facial = c.gender === 'male' && age >= PUBERTY ? (preferenceAt(pr.facialHair, age) ?? 'none') : 'none';
  const style = age < 3 ? 'baby' : c.wardrobe.style === 'baby' ? 'casual' : c.wardrobe.style;
  const out: CharacterAt = {
    schema: CHARACTER_SCHEMA,
    age,
    stage: ageStage(age),
    gender: c.gender,
    expressed,
    grey,
    hairLoss,
    lines,
    heightCm: heightAt(c.body, c.gender, age),
    build,
    hairColorShown: dye && dye !== 'none' ? dye : expressed.hairColor,
    facialHair: facial,
    makeup: preferenceAt(pr.makeup, age) ?? 'none',
    headwear: preferenceAt(pr.headwear, age) ?? 'none',
    marks: c.marks.filter((m) => m.from <= age),
    wardrobe: { style, palette: c.wardrobe.palette },
  };
  const hairStyle = preferenceAt(pr.hairStyle, age);
  if (hairStyle !== undefined) out.hairStyle = hairStyle;
  if (glasses) out.glasses = { shape: glasses.shape, frame: glasses.frame };
  return out;
}
