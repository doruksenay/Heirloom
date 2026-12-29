import type { Ctx } from '../types';
import type { Player } from '../../engine/types';

// Fitness pilot (Doruk, 2026-12-14): conditioning ("kondisyon") as a habit, read by physical chances (a race, the
// gym contest, uniform jobs) and by the fight career. Everything lives in p.ext.fitness as plain numbers, so a save
// round-trips and no save upgrade is needed: a player without the field reads a baseline drawn from health and age.
// The shared contract with the boxing pilot: /mnt/project-files/pilot-ortak/kondisyon.md.
// RNG: only a hard session or a camp rolls (one call, for an injury). Home and gym sessions and the yearly step never
// do, so seeded lives that never train hard keep their old random stream.

export type InjuryKind = 'strain' | 'tear';
export type TrainingKind = 'home' | 'gym' | 'hard' | 'camp';

export interface FitnessExt {
  /** Conditioning, 0..100. */
  kond: number;
  /** Training load not yet recovered from, 0..10. */
  load: number;
  /** A training injury and the year it heals by. */
  injury?: { kind: InjuryKind; until: number };
  /** Year the gym membership was paid. */
  member?: number;
  /** The year `n` counts sessions for. */
  yr: number;
  n: number;
  /** Consecutive years with at least two sessions. */
  streak: number;
  /** Money spent on sport and won from it in this life (money units). */
  spent: number;
  won: number;
}

export interface Conditioning {
  value: number;
  fatigue: number;
  overloaded: boolean;
  injured: false | InjuryKind;
  regular: boolean;
  /** Readiness for a race, a test or a fight, in skill points: -10..+10. */
  readiness: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** What an untrained body of this health and age is good for. No RNG. */
export function baselineKond(p: Player, age: number): number {
  const ageTerm = age < 30 ? 10 : 10 - (age - 30) * 0.4;
  return clamp(Math.round(p.stats.health * 0.55 + ageTerm), 5, 75);
}

/** The highest conditioning a body of this age can hold. */
export const kondCap = (age: number) => (age <= 35 ? 100 : clamp(100 - (age - 35), 40, 100));
/** Load a body carries without breaking down. */
export const loadCap = (age: number) => (age < 30 ? 5 : age < 50 ? 4 : 3);
/** Load shed in a year without rest. */
export const recovery = (age: number) => (age < 30 ? 4 : age < 50 ? 3 : 2);

const ageOf = (p: Player, year: number) => year - p.birthYear;

export const peekFitness = (p: Player): FitnessExt | undefined => (p.ext as Record<string, unknown> | undefined)?.fitness as FitnessExt | undefined;

/** The fitness record, created from the baseline the first time it is written. */
export function fitnessOf(p: Player, year: number): FitnessExt {
  const ext = (p.ext ??= {}) as Record<string, unknown>;
  return (ext.fitness ??= { kond: baselineKond(p, ageOf(p, year)), load: 0, yr: year, n: 0, streak: 0, spent: 0, won: 0 }) as FitnessExt;
}

/** Shared read for physical chances and the fight career. No RNG, no writes. */
export function conditioning(p: Player, year: number): Conditioning {
  const age = ageOf(p, year);
  const f = peekFitness(p);
  const value = f ? f.kond : baselineKond(p, age);
  const fatigue = f?.load ?? 0;
  const overloaded = fatigue > loadCap(age);
  const injured: Conditioning['injured'] = f?.injury && f.injury.until > year ? f.injury.kind : false;
  const regular = (f?.streak ?? 0) >= 2;
  const readiness = clamp((value - 50) / 5 - (overloaded ? 3 : 0) - (injured === 'tear' ? 8 : injured === 'strain' ? 4 : 0), -10, 10);
  return { value, fatigue, overloaded, injured, regular, readiness: Math.round(readiness * 10) / 10 };
}

const BASE_GAIN: Record<TrainingKind, number> = { home: 3, gym: 5, hard: 8, camp: 8 };
const LOAD: Record<TrainingKind, number> = { home: 1, gym: 1, hard: 3, camp: 3 };
/** Home training needs no money but tops out: above this, its gains halve. */
export const HOME_SOFT_CAP = 55;

/** Chance a hard session or camp ends in an injury, before the roll. No RNG. */
export function injuryRisk(p: Player, year: number): number {
  const age = ageOf(p, year);
  const c = conditioning(p, year);
  let x = 0.04 + 0.08 * Math.max(0, c.fatigue + LOAD.hard - loadCap(age));
  if (age >= 40) x += 0.04;
  if (age >= 55) x += 0.06;
  if (c.injured) x += 0.25;
  return clamp(x, 0.02, 0.75);
}

/** Fatigue alone makes a hard session or camp riskier than for a fresh body (its load would pass what the body carries). No RNG. */
export function tiredForHard(p: Player, year: number): boolean {
  return conditioning(p, year).fatigue + LOAD.hard > loadCap(ageOf(p, year));
}

/** The conditioning a session would add now. No RNG. */
export function sessionGain(p: Player, year: number, kind: TrainingKind): number {
  const age = ageOf(p, year);
  const c = conditioning(p, year);
  let g = BASE_GAIN[kind] * (1 - c.value / 115);
  if (kind === 'home' && c.value >= HOME_SOFT_CAP) g *= 0.5;
  if (c.overloaded) g *= 0.5;
  if (c.injured) g *= 0.5;
  if (c.regular) g *= 1.15;
  if (age < 14) g *= 0.6;
  return Math.max(0, Math.min(Math.round(g * 10) / 10, kondCap(age) - c.value));
}

function countSession(f: FitnessExt, year: number): void {
  if (f.yr !== year) {
    f.yr = year;
    f.n = 0;
  }
  f.n++;
}

/**
 * One training session. Home and gym never roll; a hard session or a camp makes one roll for an injury. Returns the
 * conditioning gained and the injury, if any. Stats (health, looks) are the caller's.
 */
export function addTraining(c: Ctx, kind: TrainingKind): { gain: number; injured?: InjuryKind } {
  const year = c.s.year;
  const p = c.p;
  let injured: InjuryKind | undefined;
  if (kind === 'hard' || kind === 'camp') {
    const risk = injuryRisk(p, year);
    if (c.rng.chance(risk)) {
      const wasHurt = conditioning(p, year).injured;
      injured = wasHurt || c.age >= 50 ? 'tear' : 'strain';
    }
  }
  const gain = injured ? 0 : sessionGain(p, year, kind);
  const f = fitnessOf(p, year);
  f.kond = clamp(Math.round((f.kond + gain) * 10) / 10, 0, 100);
  f.load = clamp(f.load + LOAD[kind], 0, 10);
  if (injured) f.injury = { kind: injured, until: year + (injured === 'tear' ? 2 : 1) };
  countSession(f, year);
  return { gain, injured };
}

/** A year's rest: sheds load and lets a strain heal. No RNG. */
export function restFitness(c: Ctx): void {
  const f = fitnessOf(c.p, c.s.year);
  f.load = clamp(f.load - 3, 0, 10);
  if (f.injury?.kind === 'strain') f.injury.until = Math.min(f.injury.until, c.s.year);
  else if (f.injury?.kind === 'tear') f.injury.until = Math.max(c.s.year + 1, f.injury.until - 1);
}

/** The yearly step, after the year has turned. Decay without training, recovery, healing. No RNG. */
export function fitnessYearStep(p: Player, year: number): { lost: number; healed?: InjuryKind } | undefined {
  const f = peekFitness(p);
  if (!f) return undefined;
  const age = ageOf(p, year);
  const last = f.yr === year - 1 ? f.n : 0;
  f.streak = last >= 2 ? f.streak + 1 : 0;
  const decay = last >= 2 ? 0 : last === 1 ? 1 : 3 + (age > 40 ? 2 : 0) + (age > 60 ? 2 : 0);
  const before = f.kond;
  f.kond = clamp(Math.min(f.kond - decay, kondCap(age)), 0, 100);
  f.load = clamp(f.load - recovery(age), 0, 10);
  let healed: InjuryKind | undefined;
  if (f.injury && f.injury.until <= year) {
    healed = f.injury.kind;
    delete f.injury;
  }
  if (f.yr !== year) {
    f.yr = year;
    f.n = 0;
  }
  return { lost: Math.round((before - f.kond) * 10) / 10, healed };
}

/** Membership fee in game dollars (before the country's wage factor). Free under 18 (the school's gym). */
export const MEMBERSHIP_USD = 360;
export const memberUsd = (age: number) => (age < 18 ? 0 : age >= 65 ? MEMBERSHIP_USD / 2 : MEMBERSHIP_USD);
export const isMember = (p: Player, year: number) => peekFitness(p)?.member === year;

/** Spent and won, for the statement-style line on the card. */
export function noteSpent(c: Ctx, amount: number): void {
  if (amount > 0) fitnessOf(c.p, c.s.year).spent += amount;
}
export function noteWon(c: Ctx, amount: number): void {
  if (amount > 0) fitnessOf(c.p, c.s.year).won += amount;
}

/** Physical jobs whose intake has a fitness test (job-board.ts hireChance). */
export const PHYSICAL_JOBS = new Set(['police', 'firefighter', 'soldier', 'lifeguard', 'athlete', 'bekci', 'prison_officer', 'security', 'officer']);
/** Hiring edge for a physical job from readiness (conditioning less fatigue and injury): -0.12..+0.12. No RNG. */
export const physicalEdge = (p: Player, year: number) => clamp(conditioning(p, year).readiness / 80, -0.12, 0.12);
