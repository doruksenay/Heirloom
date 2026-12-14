import type { Player } from '../../engine/types';
import { FIGHT_JOB_IDS } from './fight-state';
import { addTraining, conditioning, fitnessOf, peekFitness, type Conditioning, type InjuryKind } from './fitness-state';
import type { Ctx } from '../types';

// Conditioning as the fight career reads it (boxer pilot + fitness pilot, integrated 2026-12-14). No rng, never writes.

// The fitness pilot owns conditioning (p.ext.fitness, src/content/base/fitness-state.ts); the fight career only reads
// it here and writes training through fitness-state's addTraining (fightOnYear, fx_camp, the conditioning camp).
export { conditioning, type Conditioning } from './fitness-state';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * What a fighter brings into the ring. A fighter's daily training is booked once a year by fightOnYear (addTraining),
 * so from their first year on the team they carry a fitness record. A fighter who signs before that first year has
 * passed has no record yet and gets the team's daily training on top of the base value.
 */
export function fightCondition(p: Player, year: number): Conditioning {
  const k = conditioning(p, year);
  const hasFitness = !!peekFitness(p);
  if (hasFitness || !FIGHT_JOB_IDS.has(p.jobId ?? '')) return k;
  const value = clamp(k.value + 15, 0, 100);
  return { ...k, value, regular: true, readiness: clamp((value - 50) / 5, -10, 10) };
}

/**
 * Books fight training as a fitness session: the team's daily work ('gym', no rng) or a hard camp ('camp', one rng
 * roll for an injury). A fighter's first booking starts the fitness record from what fightCondition showed, so the
 * conditioning a new fighter walked in with does not drop when the record appears. Load and injury live only in
 * p.ext.fitness, so a camp's fatigue is counted once, by fitness-state, for the fight and for every other reader.
 */
export function fightTraining(c: Ctx, kind: 'gym' | 'camp'): { gain: number; injured?: InjuryKind } {
  if (!peekFitness(c.p)) {
    const start = fightCondition(c.p, c.s.year).value;
    fitnessOf(c.p, c.s.year).kond = start;
  }
  return addTraining(c, kind);
}

/** Words for a conditioning value, for the fight card. */
export function conditionWord(v: number, tr: boolean): string {
  if (v >= 75) return tr ? 'çok iyi' : 'excellent';
  if (v >= 60) return tr ? 'iyi' : 'good';
  if (v >= 45) return tr ? 'idare eder' : 'fair';
  if (v >= 30) return tr ? 'zayıf' : 'poor';
  return tr ? 'çok zayıf' : 'very poor';
}
