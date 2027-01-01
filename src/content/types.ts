import type { GameState, Lang, Player, Person, Relation, RelationKind, StatKey, Tone } from '../engine/types';
import type { Rng } from '../engine/rng';
import type { JobDef } from '../engine/careers';
import type { RibbonDef } from '../engine/ribbons';
import type { GoalDef } from '../engine/goals';
import type { Need } from '../engine/continuity';

export type Category =
  | 'childhood'
  | 'school'
  | 'love'
  | 'family'
  | 'work'
  | 'health'
  | 'money'
  | 'random'
  | 'crime'
  | 'milestone'
  | 'heirloom'
  | 'fame'
  | 'business'
  | 'pets';

export interface Helpers {
  stat(k: StatKey, delta: number): void;
  money(delta: number, source?: import('../engine/cash-ledger').CashCategory | import('../engine/cash-ledger').CashPortion[]): void;
  log(text: string, tone?: Tone): void;
  flag(name: string): void;
  unflag(name: string): void;
  has(name: string): boolean;
  relatives(kinds: RelationKind | RelationKind[]): { person: Person; rel: Relation }[];
  partner(): { person: Person; rel: Relation } | undefined;
  person(id: string): Person;
  closeness(personId: string, delta: number): void;
  setKind(personId: string, kind: RelationKind): void;
  newPerson(opts: { gender?: 'female' | 'male'; age: number; lastName?: string }): Person;
  addRelation(person: Person, kind: RelationKind, closeness: number): void;
  ageOf(person: Person): number;
  fmt(amount: number): string;
  /** Earned savings and family gifts, estimated the same way as on the heir card. */
  ownSavings(q: Person): number;
  job(): JobDef | undefined;
  jobTitle(): string | undefined;
  setJob(jobId: string | null): void;
  promote(): boolean;
  hasHeirloom(defId: string): boolean;
  addHeirloom(defId: string, name: string, storyLine: string): void;
  achieve(id: string): void;
  kill(cause: string): void;
  he(person: Person): string; // he / she
  his(person: Person): string; // his / her
}

export interface Ctx {
  s: GameState;
  p: Player;
  age: number;
  rng: Rng;
  vars: Record<string, string | number>;
  h: Helpers;
  /** Current story language. */
  lang: Lang;
  /** Pick the text for the current language: c.t('English', 'Türkçe'). */
  t: (en: string, tr: string) => string;
}

export type Txt = string | ((c: Ctx) => string);

export interface ChoiceDef {
  id: string;
  label: Txt;
  badge?: string;
  requires?: (c: Ctx) => boolean;
  /** Shown as badge when `requires` fails, e.g. "Needs Smarts 80+". */
  requiresLabel?: string | ((c: Ctx) => string);
  /**
   * Leaves the choice out entirely (no rng; checked when the event opens). For slot choices with nothing in the slot,
   * such as the third child in a will with two children, which otherwise showed as a disabled "—".
   */
  hidden?: (c: Ctx) => boolean;
  /** Applies effects and returns the life-log line. */
  resolve: (c: Ctx) => string;
  /**
   * Mini-games: the id of an event to open straight after this choice (the next round), or undefined to stop.
   * Runs after `resolve`. A round that returns an empty line from `resolve` writes nothing to the log.
   */
  next?: (c: Ctx) => string | undefined;
  tone?: Tone | ((c: Ctx) => Tone);
}

/**
 * Repeat policy of an event (playtest round 4, dynasty repetition). See engine/event-repeat.ts for what each does.
 * - once_per_dynasty: one family story, told to one generation only.
 * - once_per_generation: once in a life, and later generations get it only after newer material.
 * - once_per_character: a milestone every character has once (no family penalty).
 * - cooldown: a random moment; rarely twice in a life, rare for the next generations.
 * - repeatable: everyday life and rituals; no family penalty.
 * - contextual: follows what happens (a wedding, a new job, a loss, an illness); gets rarer slowly, never blocked.
 */
export type RepeatPolicy = 'once_per_dynasty' | 'once_per_generation' | 'once_per_character' | 'cooldown' | 'repeatable' | 'contextual';

export interface EventDef {
  id: string;
  category: Category;
  minAge?: number;
  maxAge?: number;
  /** Relative chance to be picked among eligible events (default 10). */
  weight?: number | ((c: Ctx) => number);
  once?: boolean;
  cooldown?: number; // years before it can fire again (default 4)
  /**
   * Most times this event may fire at random in one life. Default: 2 for events with choices (1 with `once`),
   * no cap for events without choices, for events with an explicit `cooldown` of 2 or less (pack loops), and for
   * the yearly rituals listed in RECURRING_EVENTS (game.ts). Set it to raise or lower the cap.
   */
  maxPerLife?: number;
  /**
   * How the event may come back within a life and across the generations of a family (engine/event-repeat.ts).
   * Unset: derived from `once`, `cooldown` and the id (rituals repeatable, illness and grief contextual, others cooldown).
   */
  repeat?: RepeatPolicy;
  /** Only fires when explicitly scheduled by the engine (life-stage moments). */
  scheduled?: boolean;
  when?: (c: Ctx) => boolean;
  /** Pick people / numbers and store them in c.vars (must be serializable). */
  setup?: (c: Ctx) => void;
  title?: Txt;
  text: Txt;
  choices?: ChoiceDef[];
  /** For events without choices: apply effects; return value overrides the log text. */
  apply?: (c: Ctx) => string | void;
  tone?: Tone;
  /**
   * Round 7: state the event takes for granted (a trip, living together, owning, a job, a school, a living parent…).
   * The engine checks every need before it opens the event at random or on schedule (engine/continuity.ts).
   */
  needs?: Need[];
  /**
   * Round 7: whether the event may fire while the player is in prison. Unset: never inside. `true`: inside and
   * outside. `'only'`: only inside (prison life).
   */
  inJail?: boolean | 'only';
  /**
   * The mantel clock cannot wind this moment away: a story's pivotal question (the family-loan pilot), or a card about
   * something already on the books when it opens (a death, a wedding, a diagnosis, a loss), which the clock would leave
   * booked. Every scheduled card needs a decision (tests/fix-dynasty-r5.test.ts).
   */
  noRewind?: boolean;
}

export type ActivityGroup = 'Mind & Body' | 'School' | 'Love' | 'Family' | 'Campus' | 'Career' | 'Business' | 'Fame' | 'Money' | 'Street' | 'Pets' | 'After dark';

export interface ActivityDef {
  id: string;
  label: Txt;
  description: Txt;
  group: ActivityGroup;
  minAge: number;
  maxAge?: number;
  perYear?: number; // default 1
  available?: (c: Ctx) => boolean;
  /** Hide the activity (instead of greying it out) while `available` is false, e.g. prison-only activities. */
  hideWhenUnavailable?: boolean;
  /**
   * Why it is greyed out, shown under it (playtest round 2, #9). Every activity that can be locked for anything but
   * money needs one (round 5, #13: tests/fix-activities-r5.test.ts); the helpers are in content/locks.ts. Unset or
   * empty: "Not enough money" when that is the gap.
   */
  lockReason?: (c: Ctx) => string;
  /** Where the activity exists at all (Türkiye's tea house): elsewhere it is left off the list, not greyed out
   * (playtest round 3, Y7: a prisoner in the US saw "Play tavla · Not in prison"). The same for a life it no longer
   * fits (round 5, #13: the Campus tab at 70). Must be true whenever `available` is. */
  onlyWhere?: (c: Ctx) => boolean;
  /**
   * Whether the activity can be done in prison. When set, it decides; when unset, the old
   * group rule applies (only 'Mind & Body' activities run inside).
   */
  jailOk?: boolean;
  /** Returns a log line, or { event } to open an event with choices. */
  run: (c: Ctx) => string | { event: string };
}

export interface PackPanel {
  group: ActivityGroup;
  title: string;
  rows: { label: string; value: string; tone?: 'good' | 'bad' }[];
  note?: string;
}

/** See ContentPack.inheritCash. Game money. */
export interface InheritCash {
  /** Change of the heir's cash (negative when the tax takes more than a sale or a trust brings). */
  cash: number;
  /** Tax on the holdings paid by onInherit. */
  tax: number;
  /** Value of the holdings sold for it, and what selling them cost. */
  sold: number;
  saleCost: number;
}

/** Something a pack holds that can be sold to pay a debt (ContentPack.forSale). Game money. */
export interface ForSale {
  /** What it is, in the object case: "You sold {the land}", "{Arsayı} sattın". */
  what: [string, string];
  /** What reaches the account if it is sold now, after the selling costs and any loan on it (can be negative). */
  value: number;
  /** Sells it and returns the money that reached the account. */
  sell: (c: Ctx) => number;
  /** Goes only after everything else (the heir's trust, what relatives owe): a smaller debt never reaches it. */
  last?: boolean;
  /** Money set aside that is closed and taken back, not sold (the family trust). */
  closes?: boolean;
  /** What the log says when a bankruptcy takes it. */
  note?: [string, string];
}

export interface ContentPack {
  id: string;
  title: string;
  description: string;
  rating: 'all' | 'mature';
  /** null = free and always on. Otherwise the store product that unlocks it. */
  entitlement: string | null;
  events: EventDef[];
  activities?: ActivityDef[];
  jobs?: JobDef[];
  /** Runs once per year for every enabled pack, after salaries and before random events. */
  onYear?: (c: Ctx) => void;
  /**
   * The pack's own life-stage moment this year (Türkiye: LGS, YKS and the tercih, askerlik, the wedding), opened
   * like the engine's scheduled events, so it is guaranteed rather than left to the random draw. Gets what the
   * engine has scheduled so far (e.g. 'base.after_highschool') and returns the id to open: the same one to keep it,
   * another to replace it. Runs after school and before deferred events, court dates and nudges.
   * No rng calls that depend on the language.
   */
  schedule?: (c: Ctx, current: string | null) => string | null;
  /**
   * A milestone that is guaranteed but can wait a year (Fame: the next tour, an award nomination). Runs after every
   * pack's `schedule`, retirement, the deferred event and court, and only when none of them took this year's slot, so
   * it never pushes another moment aside; it asks again next year. Not called in prison.
   */
  lateSchedule?: (c: Ctx) => string | null;
  /** Extra stat tiles on the Life screen (e.g. fans and fame). */
  lifeTiles?: (s: GameState) => { label: string; value: string }[];
  /** Cards at the top of Activities tabs (the Boss pack's company books, round 5); one or several. No RNG. */
  panel?: (s: GameState) => PackPanel | (PackPanel | null)[] | null;
  /** End-of-life ribbons added by this pack; checked before the base ribbons. */
  ribbons?: RibbonDef[];
  /** Life goals this pack adds to the pool. */
  goals?: GoalDef[];
  /** Extra wealth this pack holds for the player (e.g. company shares); counts toward net worth. */
  netWorth?: (s: GameState) => number;
  /**
   * The part of that wealth that goes to the heir in kind, like the home (the Property pack's flats): it counts towards
   * the heir's part of the estate, so brothers and sisters get the cash beyond it. No RNG.
   */
  inKind?: (s: GameState) => number;
  /**
   * Econ v2 (engine/estate.ts): the inheritance tax this pack's onInherit will take from the holdings it hands over
   * (Property: the tax on the holdings; Boss: the tax on the family stake), so the heir picker can show it. No RNG.
   */
  inheritTax?: (s: GameState) => number;
  /**
   * Econ v2: business and partnership debts that pass to the heir together with the business (already netted in
   * netWorth): shown as a line of the settlement. No RNG.
   */
  inheritDebts?: (s: GameState) => number;
  /**
   * What this pack's onInherit will do to the heir's cash (tax paid from it, a trust paid into it, holdings sold for the
   * tax), given the cash the heir gets from the estate, so the heir picker shows the cash the Bank will. No writes, no RNG.
   */
  inheritCash?: (s: GameState, cash: number) => InheritCash | undefined;
  /**
   * How much more (or less) the holdings count for the heir than in netWorth: a personal guarantee that ends with the
   * parent (Boss). `handover`: the parent is alive. No writes, no RNG.
   */
  inheritShift?: (s: GameState, handover: boolean) => number;
  /** The part of netWorth onInherit pays to the heir on top of their share, not shared out (a family trust). No RNG. */
  inheritExtra?: (s: GameState) => number;
  /**
   * What the player could sell to pay a debt (base debt-cascade.ts: the sell card and bankruptcy), in the order it would
   * go, and the most that selling in that order brings (a loan is counted once). No writes, no RNG.
   */
  forSale?: (c: Ctx) => { list: ForSale[]; total: number };
  /** Called when the next generation takes over; move anything that should be inherited. */
  onInherit?: (prev: Player, next: Player, s: GameState) => string | void;
  /**
   * After a hand-over or a death has been settled and the heir is the player: the id of an event to open at once (a
   * summary of a family matter the heir takes over, content/base/family-loan.ts), or null. The first pack that
   * answers wins. No RNG.
   */
  afterInherit?: (s: GameState) => string | null;
}
