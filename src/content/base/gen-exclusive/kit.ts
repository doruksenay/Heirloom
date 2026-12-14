import type { Category, ChoiceDef, Ctx, EventDef } from '../../types';
import type { HeirloomInstance, LifeRecord, Person, RelationKind, StatKey } from '../../../engine/types';
import { inMourning } from '../../../engine/context';
import { firstName, indexOf, pastLives, recAt, refEn, relOf } from '../ancestors';
import { abl, acc, cap, dat, gen, loc, wage, wth } from '../util';
import { HEIRLOOM_WORDS, isType, type HeirloomWords } from '../heirloom-words';

// Generation-exclusive decisions (Doruk, 2026-12-11: "Generational Exclusive Events", pilot of 25). Each one opens only
// from a given generation on and only when the family's real history (c.s.dynasty: lives, heirlooms, echoes, roots,
// eventLives, legacyScore) holds what its text says. Nothing here adds state: the events read what the engine already
// keeps, and write only through fields that already exist (stats, money, relations, legacy score, an heirloom's story
// and restoredGen, `mr_*` flags that closeLife copies into dynasty.echoes for the later generations).
//
// Effects are ranges, rolled when the choice resolves (Doruk: fixed numbers felt like repetition). Randomness: only
// c.rng, the same calls in the same order in both languages.

export { pastLives, recAt, firstName };

/** Earlier lives that have ended (not a hand-over whose person still lives as a relative). */
export const gone = (l: LifeRecord) => !l.handedOver || l.diedYear !== undefined;
export const endOf = (l: LifeRecord) => l.diedYear ?? l.deathYear;
export const surnameOf = (l: LifeRecord) => l.name.split(' ').slice(1).join(' ');

/** Effect ranges: each present key rolls once, in this fixed order. */
export interface Fx {
  hap?: [number, number];
  hea?: [number, number];
  sma?: [number, number];
  loo?: [number, number];
  /** US dollars before the country's wage factor. */
  usd?: [number, number];
  /** Family legacy score. */
  leg?: [number, number];
}

export const roll = (c: Ctx, [lo, hi]: [number, number]) => c.rng.int(lo, hi);
export const legacy = (c: Ctx, n: number) => {
  c.s.dynasty.legacyScore = Math.max(0, c.s.dynasty.legacyScore + n);
};

export function fx(c: Ctx, f: Fx): void {
  const stat: [keyof Fx, StatKey][] = [
    ['hap', 'happiness'],
    ['hea', 'health'],
    ['sma', 'smarts'],
    ['loo', 'looks'],
  ];
  for (const [k, s] of stat) {
    const r = f[k];
    if (r) c.h.stat(s, roll(c, r));
  }
  if (f.usd) c.h.money(wage(c, roll(c, f.usd)));
  if (f.leg) legacy(c, roll(c, f.leg));
}

/** Rolls the effects and returns the line in the story language. */
export function say(c: Ctx, f: Fx, en: string, tr: string): string {
  fx(c, f);
  return c.t(en, tr);
}

/** Closeness with one person, rolled. */
export const near = (c: Ctx, id: string | number | undefined, r: [number, number]) => {
  if (id === undefined) return;
  c.h.closeness(String(id), roll(c, r));
};

/** Closeness with every living relative of the kinds, one roll for all. */
export function nearAll(c: Ctx, kinds: RelationKind[], r: [number, number]): void {
  const d = roll(c, r);
  for (const x of c.h.relatives(kinds)) c.h.closeness(x.person.id, d);
}

/** Changes a relative's stat (a child's smarts after a school project), clamped to 0–100. */
export function bumpPerson(c: Ctx, id: string | number | undefined, k: StatKey, r: [number, number]): void {
  const p = id === undefined ? undefined : c.s.people[String(id)];
  const d = roll(c, r);
  if (!p) return;
  p.stats[k] = Math.max(0, Math.min(100, p.stats[k] + d));
}

/** A money amount stored in vars (rolled in setup, so the price shown and the price paid are the same). */
export const amt = (c: Ctx, key = 'amt') => Number(c.vars[key] ?? 0);
export const fmtAmt = (c: Ctx, key = 'amt') => c.h.fmt(amt(c, key));
/** `requires` + label for an option that costs vars[key] (or a share of it). */
export const costs = (key = 'amt', share = 1): Pick<ChoiceDef, 'requires' | 'requiresLabel'> => ({
  requires: (c) => c.p.money >= Math.round(amt(c, key) * share),
  requiresLabel: 'Not enough money',
});
export const pay = (c: Ctx, key = 'amt', share = 1) => c.h.money(-Math.round(amt(c, key) * share));

// ------------------------------------------------------------------ naming an ancestor

type Form = 'nom' | 'acc' | 'dat' | 'gen' | 'wth' | 'abl' | 'loc';
const FORMS: Record<Form, (s: string) => string> = { nom: (s) => s, acc, dat, gen, wth, abl, loc };

/** "annen Ayşe'ye" / "Ayşe Yılmaz'a": the record in a Turkish case, with the kin word when the player's relations know it. */
export function refT(c: Ctx, rec: LifeRecord, form: Form = 'nom'): string {
  const r = relOf(c, rec);
  return r ? `${r.tr} ${FORMS[form](firstName(rec))}` : FORMS[form](rec.name);
}
export const RefT = (c: Ctx, rec: LifeRecord, form: Form = 'nom') => cap(refT(c, rec, form));
/** "your grandfather Kemal" / "Kemal Yılmaz". */
export const refE = (c: Ctx, rec: LifeRecord) => refEn(c, rec);
export const RefE = (c: Ctx, rec: LifeRecord) => {
  const s = refEn(c, rec);
  return s.startsWith('your ') ? `Your ${s.slice(5)}` : s;
};
export const heE = (rec: LifeRecord | Person) => (rec.gender === 'female' ? 'she' : 'he');
export const hisE = (rec: LifeRecord | Person) => (rec.gender === 'female' ? 'her' : 'his');
export const himE = (rec: LifeRecord | Person) => (rec.gender === 'female' ? 'her' : 'him');

/** A second record kept in vars[key]. */
export const recB = (c: Ctx, key = 'bi') => c.s.dynasty.lives[Number(c.vars[key])];
export const keepRec = (c: Ctx, rec: LifeRecord, key: string) => {
  c.vars[key] = indexOf(c, rec);
};

// ------------------------------------------------------------------ people now

export const alive = (p: Person | undefined) => !!p && p.deathYear === undefined;
export const kidsAged = (c: Ctx, lo: number, hi: number) =>
  c.h.relatives('child').filter((k) => alive(k.person) && c.h.ageOf(k.person) >= lo && c.h.ageOf(k.person) <= hi);
export const siblings = (c: Ctx) => c.h.relatives('sibling').filter((k) => alive(k.person));
export const elders = (c: Ctx) => c.h.relatives(['mother', 'father', 'grandparent']).filter((k) => alive(k.person) && !k.rel.step);
export const person = (c: Ctx, key: string) => c.s.people[String(c.vars[key])];
export const pname = (c: Ctx, key: string) => person(c, key)?.firstName ?? '';

// ------------------------------------------------------------------ heirlooms

export const hw = (item: HeirloomInstance): HeirloomWords => HEIRLOOM_WORDS[isType(item.defId) ? item.defId : 'clock'];
export const itemAt = (c: Ctx, key = 'uid') => c.s.dynasty.heirlooms.find((x) => x.uid === c.vars[key]);
/** The first person who held it, when the save knows (older saves do not). */
export const founderOf = (item: HeirloomInstance) => item.holders?.[0];
/** Adds a line to the heirloom's own story, in the story language of the day (as the engine does). */
export const storyLine = (c: Ctx, item: HeirloomInstance | undefined, en: string, tr: string) => {
  if (item) (item.story ??= []).push(c.t(en, tr)); // an older or damaged save may have no story list yet
};

// ------------------------------------------------------------------ echoes (choices of earlier lives)

/** An earlier generation's flag, kept in dynasty.echoes by closeLife; never this life's own. */
export const echo = (c: Ctx, flag: string) => {
  const e = c.s.dynasty.echoes?.[flag];
  return e && e.generation < c.s.dynasty.generation ? e : undefined;
};

// ------------------------------------------------------------------ the wrapper

export interface GxDef extends Omit<EventDef, 'category' | 'weight' | 'when' | 'setup'> {
  /** The first generation that can see it. */
  minGen: number;
  category?: Category;
  /** Fixed weight (a function, so the engine's floor of 40 does not raise it). Default 250: the yearly pool is large, and these should reach most heirs (bot sim: at 60 only one gen-2 life in six saw one). */
  weight?: number;
  /** Earlier lives the event can be about; one is picked into vars.ai. */
  cands?: (c: Ctx) => LifeRecord[];
  /** Anything else the event takes for granted. */
  gate?: (c: Ctx) => boolean;
  /** Setup after the record is picked: people, prices, variants. */
  prep?: (c: Ctx, rec: LifeRecord | undefined) => void;
}

/** Generation threshold of every event made here (tests and the pilot summary read it). */
export const GX_MIN_GEN: Record<string, number> = {};

export function gx(d: GxDef): EventDef {
  const { minGen, category, weight, cands, gate, prep, ...rest } = d;
  GX_MIN_GEN[d.id] = minGen;
  const w = weight ?? 250;
  return {
    ...rest,
    category: category ?? 'family',
    weight: () => w,
    when: (c) => c.s.dynasty.generation >= minGen && !inMourning(c.s) && (!gate || gate(c)) && (!cands || cands(c).length > 0),
    setup: (c) => {
      let rec: LifeRecord | undefined;
      if (cands) {
        rec = c.rng.pick(cands(c));
        c.vars.ai = indexOf(c, rec);
      }
      prep?.(c, rec);
    },
  };
}

/** A choice. */
export function opt(id: string, label: [string, string] | ((c: Ctx) => string), resolve: (c: Ctx) => string, more: Partial<Omit<ChoiceDef, 'id' | 'label' | 'resolve'>> = {}): ChoiceDef {
  return { id, label: typeof label === 'function' ? label : (c: Ctx) => c.t(label[0], label[1]), resolve, ...more };
}
export const tt = (en: string, tr: string) => (c: Ctx) => c.t(en, tr);
export { cap, wage, gen, dat, acc, loc, abl, wth };
