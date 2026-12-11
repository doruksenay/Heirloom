import type { GameState } from './types';

/*
 * Doruk (2026-12-11): the same button giving the same number every time is repetition too: a hug was always +2
 * closeness, a lemonade stand always paid the same, studying was always +3 smarts. Effects written as a fixed number
 * now land in a range around it, with the same average:
 * - stat gains: d × [0.6, 1.4] (fractions are kept by stats.ts and add up over later gains)
 * - stat losses and closeness: d ± round(40% of |d|), at least ±1 (so +2 is 1–3, -5 is -7 to -3)
 * - fixed money a player earns (vary money in content): usd × [0.6, 1.4]
 *
 * The roll does NOT use the game's rng: it comes from a side counter (p.ext.vary) mixed with the rng state and the
 * year, so the seeded event stream, and every test and sim built on it, draws exactly the same numbers as before.
 * Deterministic: the same save replays the same rolls.
 */

/** Spread around the written value (±40%). */
export const VARY_SPREAD = 0.4;
/** Above this size a stat or closeness change is a reset or a structural jump, not a nudge: it stays exact. */
export const VARY_MAX = 30;

const mix = (x: number): number => {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
};

/** A uniform number in [0, 1) from the side counter. Advances p.ext.vary; never touches s.rng. */
export function varyUnit(s: GameState): number {
  const e = (s.player.ext ??= {});
  const n = (typeof e.vary === 'number' ? e.vary : 0) + 1;
  e.vary = n;
  return mix(mix((s.rng ^ Math.imul(n, 0x9e3779b1)) >>> 0) ^ Math.imul(s.year | 0, 0x85ebca6b)) / 4294967296;
}

const varies = (d: number) => Number.isFinite(d) && d !== 0 && Math.abs(d) <= VARY_MAX;

/** An integer around `d` with the same mean: d ± round(40% of |d|), at least ±1. */
export function varyInt(s: GameState, d: number): number {
  if (!varies(d)) return d;
  const w = Math.max(1, Math.round(Math.abs(d) * VARY_SPREAD));
  return Math.round(d) - w + Math.floor(varyUnit(s) * (2 * w + 1));
}

/** A stat change around `d`: gains scale by [0.6, 1.4] (fractions carry), losses as varyInt. */
export function varyStat(s: GameState, d: number): number {
  if (!varies(d)) return d;
  if (d < 0) return varyInt(s, d);
  return d * (1 - VARY_SPREAD + 2 * VARY_SPREAD * varyUnit(s));
}

/** A money amount (in US-baseline dollars, before wage()) around `usd`, same mean: usd × [0.6, 1.4]. */
export function varyUsd(s: GameState, usd: number): number {
  if (!Number.isFinite(usd) || usd === 0) return usd;
  return usd * (1 - VARY_SPREAD + 2 * VARY_SPREAD * varyUnit(s));
}
