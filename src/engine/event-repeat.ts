import type { EventDef, RepeatPolicy } from '../content/types';
import type { GameState, Player } from './types';

/**
 * Event selection across a dynasty (playtest round 4: in the fifth generation more than half of what the family
 * saw had been seen by an earlier generation; Doruk's release decision: unseen events first, a cooldown on recent
 * ones, no repeats within a generation, a family-wide event history in the save, a repeat policy per event).
 *
 * Every event has a repeat policy, set on the event (`EventDef.repeat`) or derived from what it already says
 * (`repeatPolicy`). The policy decides two things:
 * - whether the event can be drawn at all (`repeatBlocked`, called from game.ts `eligible`), and
 * - how much of its weight it keeps (`repeatFactor`, called from game.ts when the year's random event is drawn).
 *
 * | policy              | in one life                              | across the family                                  |
 * |---------------------|------------------------------------------|----------------------------------------------------|
 * | once_per_dynasty    | once                                     | never again once any generation had it             |
 * | once_per_generation | once                                     | like cooldown                                      |
 * | once_per_character  | once                                     | no penalty (a milestone every character has)       |
 * | cooldown            | cooldown + maxPerLife; a 2nd time ×0.2   | ×0.05 for the next 2 generations, then 1/(1+2n)    |
 * | repeatable          | cooldown only                            | no penalty (rituals, a pack's own yearly loop)     |
 * | contextual          | as the event says                        | gentle: 1/(1+0.25n), never below ×0.5               |
 *
 * n is the number of earlier lives of the family that opened the event. An event the family has never seen gets
 * ×1.5 from the second generation on, so new material wins over the familiar when both are on offer. Normal life
 * (a wedding, a new job, a loss in the family) is contextual: it gets rarer slowly and is never blocked.
 *
 * Weights only: the draw makes the same number of RNG calls whatever the history says.
 */

/**
 * Yearly rituals and anniversaries that may come back every few years for a whole life (round 4, review item 10:
 * every other choice event fires at most twice per life). Content can also set `maxPerLife` itself.
 */
export const RECURRING_EVENTS = new Set<string>([
  'base.hl_ritual',
  'base.anniversary',
  'base.ch_birthday',
  'base.coworker_birthday',
  'tr.bayram',
  'tr.bayram_yolu',
  'tr.kurban',
  'tr.iftar',
]);

/** Events that follow what is happening in the life (illness, a death, the family's questions): contextual. */
const CONTEXTUAL_PREFIXES = ['base.grief', 'hl.', 'base.nudge_', 'base.job_board'];

/** Generations right after the one that had a `cooldown` event, in which it comes back with almost no weight. */
export const DYNASTY_REPEAT_LIVES = 2;
export const DYNASTY_REPEAT_FACTOR = 0.05;
/** A second time in the same life (after its cooldown): the generation should see something else first. */
export const SAME_LIFE_FACTOR = 0.2;
/** Never seen by the family (from the second generation on). */
export const NOVELTY_BOOST = 1.5;
/** Contextual events lose weight slowly with every life that had them, down to this. */
export const CONTEXTUAL_FLOOR = 0.5;

/** The repeat policy of an event: its own, or one derived from its other fields. */
export function repeatPolicy(def: EventDef): RepeatPolicy {
  if (def.repeat) return def.repeat;
  if (RECURRING_EVENTS.has(def.id)) return 'repeatable';
  if (CONTEXTUAL_PREFIXES.some((p) => def.id.startsWith(p))) return 'contextual';
  // a `once` event of a family pack is already carried to the heir (engine/dynasty.ts carryFamilyStory), with its
  // own rule for offers the ancestor turned down; here it is a once-a-life story like the others
  if (def.once) return 'once_per_generation';
  if (def.cooldown !== undefined && def.cooldown <= 2) return 'repeatable'; // a pack's own loop (business years, campus terms)
  return 'cooldown';
}

/** How many earlier lives of the family opened this event, the current one not counted (older saves only know the last one). */
export function livesWith(s: GameState, id: string): number {
  const at = s.dynasty.eventMemory?.[id];
  const now = at === s.dynasty.lives.length ? 1 : 0;
  const n = s.dynasty.eventLives?.[id];
  if (n !== undefined) return Math.max(0, n - now);
  return at !== undefined && !now ? 1 : 0;
}

/** Whether the policy rules the event out of the random draw (on top of once / cooldown / maxPerLife). */
export function repeatBlocked(s: GameState, def: EventDef): boolean {
  return repeatPolicy(def) === 'once_per_dynasty' && !s.daily && livesWith(s, def.id) > 0;
}

/** Weight multiplier for the random draw, from the event's policy and the family's history. */
export function repeatFactor(s: GameState, p: Player, def: EventDef): number {
  const policy = repeatPolicy(def);
  if (policy === 'repeatable' || s.daily) return 1;
  const n = livesWith(s, def.id);
  if (policy === 'contextual') return Math.max(CONTEXTUAL_FLOOR, 1 / (1 + 0.25 * n));
  if (policy === 'once_per_character') return 1;
  const thisLife = p.eventCount?.[def.id] ?? (p.eventLastAge[def.id] !== undefined ? 1 : 0);
  if (n === 0) return thisLife ? SAME_LIFE_FACTOR : s.dynasty.lives.length ? NOVELTY_BOOST : 1;
  // after a first time in this life `at` is this life; the count above still says what the family had before
  const at = s.dynasty.eventMemory?.[def.id];
  const ago = at === undefined ? Infinity : s.dynasty.lives.length - at;
  const recent = ago >= 1 && ago <= DYNASTY_REPEAT_LIVES;
  const family = recent ? DYNASTY_REPEAT_FACTOR : Math.max(DYNASTY_REPEAT_FACTOR, 1 / (1 + 2 * n));
  return family * (thisLife ? SAME_LIFE_FACTOR : 1);
}

/**
 * Writes an opened event into the family's history: the life it last fired in (`eventMemory`) and, the first time
 * in a life, one more life that had it (`eventLives`). Not for scheduled beats or a Daily Challenge (a single life).
 */
export function rememberEvent(s: GameState, def: EventDef): void {
  if (def.scheduled || s.daily) return;
  const life = s.dynasty.lives.length;
  const mem = (s.dynasty.eventMemory ??= {});
  if (mem[def.id] === life) return;
  const lives = (s.dynasty.eventLives ??= {});
  // an older save has no counts: the last life it remembers counts as one
  lives[def.id] = (lives[def.id] ?? (mem[def.id] !== undefined ? 1 : 0)) + 1;
  mem[def.id] = life;
}
