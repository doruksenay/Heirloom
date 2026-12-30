// Dynasty Challenge (content plan batch 7): ten generations from nothing, every life scored. A family that starts
// poor (no money, no founding heirloom, parents in the lowest-paid jobs) and plays on as usual; each finished life
// adds points, and after the tenth life the challenge closes with a total the profile remembers as a best.
//
// The score of one life is the base legacy formula (game.ts closeLife) with the money in US dollars, so a family in
// Türkiye and one in the US are scored alike, and with a cap on money so one rich life cannot carry the run:
//   years lived × 10 + net worth in thousands of US dollars (0 to 2,000) + children × 80 + grandchildren × 40
//   + life goals reached × 150 + heirlooms × 50, plus 300 for climbing out of poverty (a life that starts under
//   250,000 US dollars and ends over it; an heir who takes over more than that does not get it).
// Playtest round 2 (#12): the score counted hidden achievements instead of the life goals the game shows, and the
// rule was nowhere on screen. Now goals count, the rule is on the New Life card, the Life header shows the running
// estimate, the summary shows the breakdown, and only a finished run of ten lives can set a best.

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
  /** The breakdown, for the summary (older saves have none). */
  parts?: ScoreParts;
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

export interface ScoreParts {
  years: number;
  money: number;
  children: number;
  grandchildren: number;
  goals: number;
  heirlooms: number;
  climb: number;
}

/** The parts of one life's score. Pure. `startWorth`: the net worth the life took over (0 for a founder). */
export function scoreParts(r: Pick<LifeRecord, 'age' | 'netWorth' | 'children' | 'grandchildren'>, wageFactor: number, goals: number, heirlooms: number, startWorth = 0): ScoreParts {
  const usd = Math.max(0, r.netWorth) / Math.max(0.01, wageFactor);
  return {
    years: Math.min(110, r.age) * 10,
    money: Math.round(Math.min(MONEY_CAP, usd / 1000)),
    children: r.children * 80,
    grandchildren: r.grandchildren * 40,
    goals: goals * 150,
    heirlooms: heirlooms * 50,
    climb: usd >= CLIMB_USD && startWorth / Math.max(0.01, wageFactor) < CLIMB_USD ? 300 : 0,
  };
}

export const sumParts = (x: ScoreParts) => x.years + x.money + x.children + x.grandchildren + x.goals + x.heirlooms + x.climb;

/** The score of a finished life. Pure. */
export function scoreLife(r: Pick<LifeRecord, 'age' | 'netWorth' | 'children' | 'grandchildren'>, wageFactor: number, goals: number, heirlooms: number, startWorth = 0): number {
  return Math.round(sumParts(scoreParts(r, wageFactor, goals, heirlooms, startWorth)));
}

/** Net worth the current life started with: what the settlement measured for an heir, 0 for a founder (or an older save). */
export const lifeStartWorth = (s: GameState) => s.player.inheritance?.actual ?? s.player.inheritance?.netWorth ?? 0;

/** Life goals the player has reached (the ones on the Life screen). */
export const goalsReached = (s: GameState) => (s.player.goals ?? []).filter((g) => g.done).length;

/** The founder of a challenge run: the life that really starts from nothing (no adult bail-outs, small bequests). */
export const ragsFounder = (s: GameState) => !!s.challenge && !s.challenge.done && s.dynasty.lives.length === s.challenge.from;

/**
 * Called by closeLife once the record is written: adds the life to the run, and closes the run after the tenth.
 * Does nothing outside a challenge or after it ended. No rng.
 */
export function noteChallengeLife(s: GameState, r: LifeRecord): void {
  const m = s.challenge;
  if (!m || m.done) return;
  const parts = scoreParts(r, getCountry(s.player.countryId).wageFactor, goalsReached(s), s.dynasty.heirlooms.length, lifeStartWorth(s));
  m.lives.push({ gen: m.lives.length + 1, name: r.name, score: Math.round(sumParts(parts)), parts });
  if (m.lives.length >= CHALLENGE_GENERATIONS) m.done = true;
}

/** True when the family line ended before the tenth life (nobody to continue). */
export const challengeCutShort = (s: GameState, heirsLeft: number) => !!s.challenge && !s.challenge.done && !!s.dead && heirsLeft === 0;

/** Records a run on the profile: every run counts, but only a run of all ten lives can set the best. */
export function recordChallenge(profile: Profile, total: number, complete = true): Profile {
  const prev = profile.challenge ?? { best: 0, runs: 0 };
  return { ...profile, challenge: { best: complete ? Math.max(prev.best, total) : prev.best, runs: prev.runs + 1 } };
}

