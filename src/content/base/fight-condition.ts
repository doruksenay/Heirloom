import type { Player } from '../../engine/types';
import { FIGHT_JOB_IDS } from './fight-state';

// Conditioning as the fight career reads it (boxer pilot, 2026-12-14). The fitness pilot owns the data
// (`p.ext.fitness`, src/content/base/fitness-state.ts on its own branch; schema in pilot-ortak/kondisyon.md). Until that
// branch is merged this adapter reads the same field with the same formula, so the fight code only ever calls
// `fightCondition`. When fitness lands, the body of `conditioning` below becomes a re-export of fitness-state's.
// No rng, never writes the save.

export interface Conditioning {
  /** 0..100 conditioning. */
  value: number;
  /** 0..10 accumulated training load. */
  fatigue: number;
  overloaded: boolean;
  injured: false | 'strain' | 'tear';
  /** Trains regularly (two years in a row or more). */
  regular: boolean;
  /** Readiness for a fight day, in skill points (-10..+10). */
  readiness: number;
}

/** The fitness pilot's field, as the shared schema describes it. Only read here. */
interface FitnessExt {
  kond: number;
  load: number;
  injury?: { kind: 'strain' | 'tear'; until: number };
  streak: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const loadCap = (age: number) => (age < 30 ? 5 : age < 50 ? 4 : 3);

/** Same contract as fitness-state.ts `conditioning(p, year)`. */
export function conditioning(p: Player, year: number): Conditioning {
  const age = year - p.birthYear;
  const fx = (p.ext as Record<string, unknown> | undefined)?.fitness as FitnessExt | undefined;
  const base = clamp(Math.round(p.stats.health * 0.55 + (age < 30 ? 10 : 10 - (age - 30) * 0.4)), 5, 75);
  const value = fx ? clamp(Math.round(fx.kond), 0, 100) : base;
  const fatigue = fx ? clamp(fx.load, 0, 10) : 0;
  const overloaded = fatigue > loadCap(age);
  const injured = fx?.injury && fx.injury.until > year ? fx.injury.kind : false;
  const readiness = clamp((value - 50) / 5 - (overloaded ? 3 : 0) - (injured === 'strain' ? 4 : injured === 'tear' ? 8 : 0), -10, 10);
  return { value, fatigue, overloaded, injured, regular: (fx?.streak ?? 0) >= 2, readiness };
}

/**
 * What a fighter brings into the ring. A professional or amateur on the fight team trains every day; until the
 * fitness pilot books that training (fightOnYear -> addTraining), a fighter with no fitness record gets the daily
 * training on top of the base value. Returns conditioning with that applied.
 */
export function fightCondition(p: Player, year: number): Conditioning {
  const k = conditioning(p, year);
  const hasFitness = !!(p.ext as Record<string, unknown> | undefined)?.fitness;
  if (hasFitness || !FIGHT_JOB_IDS.has(p.jobId ?? '')) return k;
  const value = clamp(k.value + 15, 0, 100);
  return { ...k, value, regular: true, readiness: clamp((value - 50) / 5, -10, 10) };
}

/** Words for a conditioning value, for the fight card. */
export function conditionWord(v: number, tr: boolean): string {
  if (v >= 75) return tr ? 'çok iyi' : 'excellent';
  if (v >= 60) return tr ? 'iyi' : 'good';
  if (v >= 45) return tr ? 'idare eder' : 'fair';
  if (v >= 30) return tr ? 'zayıf' : 'poor';
  return tr ? 'çok zayıf' : 'very poor';
}
