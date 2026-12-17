import type { Gender } from '../types';
import type { CharacterBody, CharacterDna } from './schema';
import { blendLevel } from './genes';

/**
 * Character System V2 body: adult height and build tendency from dna, and a growth curve so a portrait or a 3D rig
 * can stand a child next to a parent at the right size. Fitness is gameplay (fitness pilot) and is never set here.
 */

/** Adult height range in cm by sex (about the 2nd..98th percentile of adults in the game's countries). */
export const ADULT_HEIGHT: Record<Gender, [number, number]> = { female: [150, 180], male: [162, 194] };

export function bodyOf(dna: CharacterDna, gender: Gender): CharacterBody {
  const [lo, hi] = ADULT_HEIGHT[gender];
  return { adultHeightCm: Math.round(lo + blendLevel('height', dna.height) * (hi - lo)), frame: blendLevel('frame', dna.frame) };
}

/** Share of adult height by age (WHO/CDC-like medians, rounded). Age 0 is a fixed newborn length, see heightAt. */
const GROWTH: Record<Gender, [number, number][]> = {
  female: [[1, 0.455], [2, 0.53], [3, 0.585], [5, 0.665], [8, 0.78], [10, 0.845], [12, 0.93], [14, 0.98], [16, 0.995], [18, 1]],
  male: [[1, 0.43], [2, 0.5], [3, 0.55], [5, 0.62], [8, 0.73], [10, 0.79], [12, 0.85], [14, 0.92], [16, 0.97], [18, 0.99], [20, 1]],
};
const NEWBORN: Record<Gender, number> = { female: 49, male: 50 };

/** Height in cm at an age: about 50 cm at birth, adult by 18 (girls) or 20 (boys), a slight shrink after 70. */
export function heightAt(body: CharacterBody, gender: Gender, age: number): number {
  const adult = body.adultHeightCm;
  const curve = GROWTH[gender];
  if (age <= 0) return NEWBORN[gender];
  if (age >= curve[curve.length - 1][0]) {
    // about 2.5 cm a decade after 70, at most 6 cm
    const shrink = age > 70 ? Math.min(6, (age - 70) * 0.25) : 0;
    return Math.round((adult - shrink) * 10) / 10;
  }
  let [a0, f0] = [0, NEWBORN[gender] / adult];
  for (const [a1, f1] of curve) {
    if (age <= a1) return Math.round(adult * (f0 + ((f1 - f0) * (age - a0)) / (a1 - a0)) * 10) / 10;
    [a0, f0] = [a1, f1];
  }
  return adult;
}
