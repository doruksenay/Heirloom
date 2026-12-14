import type { Ctx } from '../types';
import type { GameState, Player } from '../../engine/types';
import type { Pair } from './lines';

// Combat sports (free base pack): one career with three disciplines (boxing, kickboxing, MMA). Everything lives in
// p.ext.fight as plain numbers and ids, so a save round-trips. Fight logic: fight.ts. The leagues and fighters are made
// up: no real organisation, promotion or fighter is named anywhere.

export type Disc = 'boxing' | 'kickboxing' | 'mma';
export const DISCS: Disc[] = ['boxing', 'kickboxing', 'mma'];

/** The job of each discipline (engine/careers.ts BASE_JOBS). */
export const FIGHT_JOB: Record<Disc, string> = { boxing: 'boxer', kickboxing: 'kickboxer', mma: 'mma_fighter' };
export const FIGHT_JOB_IDS = new Set(Object.values(FIGHT_JOB));
export const COACH_JOB = 'fight_coach';

/** Rungs of a fighter's ladder (same for the three jobs). */
export const AM = 0;
export const PRO = 1;
export const RANKED = 2;
export const CHAMP = 3;
export const UNDISPUTED = 4;

/** Ranked contenders are numbered 1..RANK_MAX; the top three can be offered a title fight. */
export const RANK_MAX = 15;
export const TITLE_RANK = 3;

export type BoutKind = 'am' | 'pro' | 'rematch' | 'title' | 'defense' | 'unify';
/**
 * An opponent's profile (boxer pilot 2026-12-14; older saves keep the same numbers): 0 fast and technical, 1 durable
 * but slow, 2 a heavy puncher with a short tank. Each wants a different plan (MATCHUP in fight.ts), and the plan can
 * change by round.
 */
export type Style = 0 | 1 | 2;
export const FAST: Style = 0;
export const TANK: Style = 1;
export const PUNCHER: Style = 2;
export type Tactic = 'press' | 'box' | 'guard' | 'allin';

export interface Opp {
  nick: number;
  sur: number;
  style: Style;
  skill: number;
  w: number;
  l: number;
}

export interface Bout {
  kind: BoutKind;
  opp: Opp;
  /** Purse in US dollars before the country's wage factor. */
  usd: number;
  round: number;
  rounds: number;
  /** Rounds won by you and by them. */
  me: number;
  them: number;
  /** Damage taken by you and dealt to them; a stoppage comes from here. */
  hurt: number;
  dealt: number;
  /** What the corner advises (a tactic), right most of the time. */
  tip: Tactic;
  /** How the last round went, an index into ROUND_NOTE (fight.ts); -1 before the first bell. */
  note: number;
  /** Signed for the fight after calling the opponent out (bigger purse, more fans). */
  callout?: boolean;
  /** How you prepared (boxer pilot): a camp built for this opponent, a conditioning camp, or the usual. Older saves: none. */
  prep?: Prep;
  /** Your gas tank in this fight (starts at your conditioning; tactics spend it). Older saves: none (read as 60). */
  gas?: number;
  /** Why each round went the way it did (indices into REASON in fight.ts), for the explanation after the fight. */
  why?: number[];
  /** The reason behind the last round, shown before the next one. */
  lastWhy?: number;
  /** Was behind on the cards at some point (a win then is a comeback). */
  down?: boolean;
}

export type Prep = 'std' | 'spar' | 'cardio';

/** The night of a career a family keeps telling about (boxer pilot). */
export interface FightNight {
  year: number;
  kind: BoutKind;
  nick: number;
  sur: number;
  style: Style;
  /** koW, decW, draw, decL, koL. */
  out: string;
  /** Came from behind on the cards to win. */
  comeback?: boolean;
  /** How memorable (higher replaces lower). */
  score: number;
}

/** A fighter of an earlier generation, as the heir's family remembers them (p.ext.fightLegacy, set by onInherit). */
export interface FightLegacy {
  name: string;
  disc: Disc;
  peak: number;
  record: string;
  titles: number;
  belt?: string;
  night?: FightNight;
  /** The year the story was handed down. */
  year: number;
}

export interface FightExt {
  disc?: Disc;
  /** Craft, 0..100. Gym sessions, camps and fights raise it; age and idleness wear it down. */
  skill: number;
  /** Natural ceiling of skill, drawn once when they first train (fight.ts talentOf). */
  talent?: number;
  /** Amateur record. */
  amW: number;
  amL: number;
  /** Professional record; ko = wins inside the distance, koL = losses inside the distance. */
  w: number;
  l: number;
  d: number;
  ko: number;
  koL: number;
  /** World ranking while a ranked contender (1..RANK_MAX), 0 otherwise. */
  rank: number;
  /** Title defences of the current reign, and title wins in the whole career. */
  defenses: number;
  titles: number;
  fans: number;
  /** Damage that adds up over a career (knockouts, wars). Doctors worry from 6; the commission stops you at 12. */
  head: number;
  /** Year of the next main fight. */
  next?: number;
  bout?: Bout;
  rival?: { nick: number; sur: number; beat: number };
  /** Edge for the next fight from a camp, a weight cut or an injury (rounds' win chance, in skill points). */
  edge?: number;
  /** Year a camp was done (one per year counts). */
  camp?: number;
  /** Year of the last gym session (for a hobbyist's rust). */
  gym?: number;
  /** Year the promoter last asked an amateur to turn pro. */
  proAsk?: number;
  /** An invitation to compete is waiting (year). */
  invite?: number;
  /** Year the fighter retired; the follow-up (coaching or a gym) waits in `after`. */
  retired?: number;
  /** Why the career ended: age, health, head, choice, top (as champion) or ban. */
  why?: string;
  after?: number;
  /** Highest rung reached. */
  peak: number;
  /** Purses taken home, in money units (after the team's cut). */
  earned: number;
  /** Nickname picked by the fans (index into NICKNAMES in fight.ts). */
  nick?: number;
  /** Fights turned down in a row (a champion who keeps saying no is stripped). */
  declined?: number;
  /** National amateur team (boxing and kickboxing). */
  national?: boolean;
  /** The most memorable fight of the career (boxer pilot). */
  night?: FightNight;
}

export function fightOf(p: Player): FightExt {
  const ext = (p.ext ??= {}) as Record<string, unknown>;
  return (ext.fight ??= { skill: 0, amW: 0, amL: 0, w: 0, l: 0, d: 0, ko: 0, koL: 0, rank: 0, defenses: 0, titles: 0, fans: 0, head: 0, peak: 0, earned: 0 }) as FightExt;
}
export const peekFight = (p: Player): FightExt | undefined => (p.ext as Record<string, unknown> | undefined)?.fight as FightExt | undefined;

/** The discipline of a fighter's job, or undefined for anyone else. */
export function discOfJob(jobId: string | null | undefined): Disc | undefined {
  return DISCS.find((d) => FIGHT_JOB[d] === jobId);
}

/** Holds a fighter's job now (not retired, not inside). */
export const isFighter = (c: Ctx) => FIGHT_JOB_IDS.has(c.p.jobId ?? '') && !c.p.retired && c.p.jailYears === 0;
export const isFightCoach = (c: Ctx) => c.p.jobId === COACH_JOB && !c.p.retired && c.p.jailYears === 0;

export const DISC_NAME: Record<Disc, Pair> = { boxing: ['boxing', 'boks'], kickboxing: ['kickboxing', 'kick boks'], mma: ['MMA', 'MMA'] };
/** The ring or the cage. */
export const ARENA: Record<Disc, Pair> = { boxing: ['the ring', 'ring'], kickboxing: ['the ring', 'ring'], mma: ['the cage', 'kafes'] };

/** Made-up sanctioning bodies, one per discipline. */
export const LEAGUE: Record<Disc, Pair> = {
  boxing: ['Meridian Boxing Council', 'Meridyen Boks Konseyi'],
  kickboxing: ['Storm Kickboxing Series', 'Fırtına Kick Boks Serisi'],
  mma: ['Iron Cage League', 'Demir Kafes Ligi'],
};

/** "8-2" with draws when there are any. */
export const recordOf = (f: FightExt) => `${f.w}-${f.l}${f.d ? `-${f.d}` : ''}`;

/** Life-screen line for the record: "12-2 (9 KO)" / "12-2 (9 nakavt)". */
export function recordLine(f: FightExt, tr: boolean): string {
  const ko = f.ko ? (tr ? ` (${f.ko} nakavt)` : ` (${f.ko} KO)`) : '';
  return `${recordOf(f)}${ko}`;
}

/** Someone has stepped into a ring for real (amateur or pro). */
export const hasFought = (f: FightExt | undefined) => !!f && f.amW + f.amL + f.w + f.l + f.d > 0;

export const fightState = (s: GameState) => peekFight(s.player);

/** The family's fighters of earlier generations, oldest first. Older saves: none. */
export const fightLegacyOf = (p: Player): FightLegacy[] => ((p.ext as Record<string, unknown> | undefined)?.fightLegacy as FightLegacy[] | undefined) ?? [];
