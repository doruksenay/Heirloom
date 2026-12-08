// Dynasty Challenge (content plan batch 7): ten generations from nothing, every life scored. A family that starts
// poor (no money, no founding heirloom, parents in the lowest-paid jobs) and plays on as usual; each finished life
// adds points, and after the tenth life the challenge closes with a total the profile remembers as a best.
//
// The score of one life is the base legacy formula (game.ts closeLife) with the money in US dollars, so a family in
// Türkiye and one in the US are scored alike, and with a cap on money so one rich life cannot carry the run:
//   years lived × 10 + net worth in thousands of US dollars (0 to 2,000) + children × 80 + grandchildren × 40
//   + achievements × 150 + heirlooms × 50, plus 300 for climbing out of poverty (a life that ends worth over
//   250,000 US dollars after starting the run from nothing).

import type { GameState, LifeRecord, Profile } from './types';
import { getCountry } from './world';

export const CHALLENGE_GENERATIONS = 10;
/** Net worth (US dollars) that counts as having climbed out. */
export const CLIMB_USD = 250_000;
const MONEY_CAP = 2_000;

export interface ChallengeLife {
  gen: number;
  name: string;
  score: number;
}
export interface ChallengeMeta {
  kind: 'rags';
  /** Index into dynasty.lives where the run started (0 for a new family). */
  from: number;
  lives: ChallengeLife[];
  done?: boolean;
  /** The finished run was written to the profile (so a reopened summary does not count it twice). */
  recorded?: boolean;
}

export const challengeTotal = (m: ChallengeMeta | undefined) => (m ? m.lives.reduce((a, l) => a + l.score, 0) : 0);
/** Generation within the run, 1..10, of the life being played now. */
export const challengeGen = (s: GameState) => (s.challenge ? s.dynasty.lives.length - s.challenge.from + (s.dead ? 0 : 1) : 0);

/** The score of a finished life. Pure. */
export function scoreLife(r: LifeRecord, wageFactor: number, achievements: number, heirlooms: number): number {
  const usd = Math.max(0, r.netWorth) / Math.max(0.01, wageFactor);
  const money = Math.min(MONEY_CAP, usd / 1000);
  const climb = usd >= CLIMB_USD ? 300 : 0;
  return Math.round(Math.min(110, r.age) * 10 + money + r.children * 80 + r.grandchildren * 40 + achievements * 150 + heirlooms * 50 + climb);
}

/**
 * Called by closeLife once the record is written: adds the life to the run, and closes the run after the tenth.
 * Does nothing outside a challenge or after it ended. No rng.
 */
export function noteChallengeLife(s: GameState, r: LifeRecord): void {
  const m = s.challenge;
  if (!m || m.done) return;
  const score = scoreLife(r, getCountry(s.player.countryId).wageFactor, s.player.achievements.length, s.dynasty.heirlooms.length);
  m.lives.push({ gen: m.lives.length + 1, name: r.name, score });
  if (m.lives.length >= CHALLENGE_GENERATIONS) m.done = true;
}

/** True when the family line ended before the tenth life (nobody to continue). */
export const challengeCutShort = (s: GameState, heirsLeft: number) => !!s.challenge && !s.challenge.done && !!s.dead && heirsLeft === 0;

/** Records a finished run on the profile (best total and how many runs). */
export function recordChallenge(profile: Profile, total: number): Profile {
  const prev = profile.challenge ?? { best: 0, runs: 0 };
  return { ...profile, challenge: { best: Math.max(prev.best, total), runs: prev.runs + 1 } };
}

