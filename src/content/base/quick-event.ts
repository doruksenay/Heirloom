import type { Category, ChoiceDef, Ctx, EventDef } from '../types';
import type { RelationKind, StatKey, Tone } from '../../engine/types';
import type { Pair } from './lines';
import { inMourning } from '../../engine/context';
import { wage, earnOrPay } from './util';

/**
 * A small data-driven event: a situation and two or three answers whose effects are plain numbers.
 *
 * For the many short life moments that need no rng and no custom state, this is the whole event. Because nothing
 * here draws from the random stream, adding one shifts nobody's seed. An event that needs a roll, a person or a
 * follow-up is written as a full EventDef instead.
 */
/** Words fixed for everyone, or worked out from the life at hand (no cow, nobody left in the family). Must not draw from rng. */
export type QuickWords = Pair | ((c: Ctx) => Pair);

export interface QuickOption {
  id: string;
  label: QuickWords;
  /** Stat changes, applied in order. */
  stats?: Partial<Record<StatKey, number>>;
  /** Money in US dollars before the country's wage factor; negative costs money and disables the option without it. */
  usd?: number;
  /** Points added to (or taken from) the family's legacy score, which every later life of the dynasty keeps. */
  legacy?: number;
  /** Closeness change for everyone of the given kinds, e.g. every child. */
  closeness?: { kinds: RelationKind[]; delta: number };
  /** Flags set when this option is picked (they carry the year, so a later event can ask how long ago). */
  flags?: string[];
  /** Anything the plain numbers cannot say (a pack's own state). Must not draw from rng, so seeds stay put. */
  apply?: (c: Ctx) => void;
  /**
   * A condition worked out at the time (a price at the home scale, a bank's test); the option is shown disabled
   * without it, with `requiresLabel`. Counts as a cost for the rule that one option must always be free.
   */
  requires?: (c: Ctx) => boolean;
  requiresLabel?: string;
  tone?: Tone;
  result: QuickWords;
}

export interface QuickEvent {
  id: string;
  category: Category;
  ages: [number, number];
  once?: boolean;
  cooldown?: number;
  weight?: number;
  /** Stands aside in a year of mourning (parties, trips and other light moments). */
  light?: boolean;
  when?: (c: Ctx) => boolean;
  title: QuickWords;
  text: QuickWords;
  options: QuickOption[];
}

/** Years since a flag was set in this life, or -1 when it never was (the first half of a two-part story). */
export const since = (c: Ctx, flag: string): number => (c.p.flags[flag] === undefined ? -1 : c.s.year - c.p.flags[flag]);

const say = (c: Ctx, w: QuickWords) => c.t(...(typeof w === 'function' ? w(c) : w));

const isCost = (o: QuickOption) => (o.usd ?? 0) < 0 || !!o.requires;

export function quickEvent(q: QuickEvent): EventDef {
  // a player with no money must always have a way forward, or the event would be a dead end
  if (q.options.every(isCost)) throw new Error(`${q.id}: at least one option must be free`);
  const choices: ChoiceDef[] = q.options.map((o) => ({
    id: o.id,
    label: (c) => say(c, o.label),
    requires: isCost(o) ? (c) => c.p.money >= wage(c, -Math.min(0, o.usd ?? 0)) && (o.requires ? o.requires(c) : true) : undefined,
    requiresLabel: isCost(o) ? (o.requiresLabel ?? 'Not enough money') : undefined,
    tone: o.tone,
    resolve: (c) => {
      // read before the effects: the words describe the moment of the choice
      const result = say(c, o.result);
      for (const [stat, delta] of Object.entries(o.stats ?? {}) as [StatKey, number][]) c.h.stat(stat, delta);
      if (o.usd) c.h.money(earnOrPay(c, o.usd));
      if (o.legacy) c.s.dynasty.legacyScore = Math.max(0, c.s.dynasty.legacyScore + o.legacy);
      if (o.closeness) for (const r of c.h.relatives(o.closeness.kinds)) c.h.closeness(r.person.id, o.closeness.delta);
      for (const f of o.flags ?? []) c.h.flag(f);
      o.apply?.(c);
      return result;
    },
  }));
  return {
    id: q.id,
    category: q.category,
    minAge: q.ages[0],
    maxAge: q.ages[1],
    once: q.once,
    cooldown: q.cooldown,
    weight: q.weight,
    when: q.light ? (c) => !inMourning(c.s) && (q.when ? q.when(c) : true) : q.when,
    title: (c) => say(c, q.title),
    text: (c) => say(c, q.text),
    choices,
  };
}

/**
 * Fixes the weight of events written for a smaller pool (round 12: the feat/heirloom-catalog content). A plain number
 * would be raised to the engine's WEIGHT_FLOOR (40), which made two dozen new events outweigh the short-window older
 * ones they sit beside; a function keeps the weight as given. Weight functions are left alone.
 */
export const fixedWeight = (evs: EventDef[], w: number): EventDef[] =>
  evs.map((e) => (typeof e.weight === 'function' ? e : { ...e, weight: () => w }));
