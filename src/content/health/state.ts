import type { Ctx } from '../types';
import type { GameState, Player } from '../../engine/types';
import { CONDITIONS, ONSET_MORE, condDef, type CondDef } from './conditions';
import { rotate } from '../base/lines';

// The conditions a player has now, kept on the player (a new generation starts healthy). Values are plain numbers and
// ids so a save round-trips. Rolls only through c.rng, and the number of draws never depends on the language.

export interface Cond {
  id: string;
  /** 1 mild, 2 serious, 3 severe. */
  level: number;
  since: number;
  /** Under control (a chronic or mind condition a doctor got a handle on): the yearly toll is halved. */
  managed?: boolean;
}

export interface HealthExt {
  conds: Cond[];
  /** A condition that started last year and is waiting for its diagnosis (opened by the pack's schedule). */
  pending?: string;
  /** Year of the last full check-up: new conditions are rarer for three years after it. */
  checkup?: number;
  /** Year of the last emergency room visit. */
  er?: number;
  /** The current diet, by id (see activities), and the year it started. */
  diet?: string;
  dietSince?: number;
  /** Conditions this life has got over, by id (for the "recovered" moment). */
  over?: string[];
  /** Year the latest one was got over. */
  overYear?: number;
}

const MAX_CONDS = 3;

export const healthOf = (p: Player): HealthExt => {
  const ext = (p.ext ??= {}) as Record<string, unknown>;
  return (ext.health ??= { conds: [] }) as HealthExt;
};
export const peekHealth = (p: Player): HealthExt | undefined => (p.ext as Record<string, unknown> | undefined)?.health as HealthExt | undefined;

export const conds = (p: Player): Cond[] => peekHealth(p)?.conds ?? [];
export const hasCond = (p: Player, id: string) => conds(p).some((x) => x.id === id);
export const hasKind = (p: Player, kind: CondDef['kind']) => conds(p).some((x) => condDef(x.id)?.kind === kind);
export const hasAny = (p: Player) => conds(p).length > 0;

/** The condition that needs care most: the highest level, then the oldest. */
export function worst(p: Player): Cond | undefined {
  return [...conds(p)].sort((a, b) => b.level - a.level || a.since - b.since)[0];
}

/** The serious (level 2 or worse) passing illness or injury a player has now, the worst first. */
export function acuteIllness(p: Player): Cond | undefined {
  return conds(p)
    .filter((x) => x.level >= 2 && condDef(x.id)?.kind === 'acute')
    .sort((a, b) => b.level - a.level)[0];
}

/** Countries where a doctor's visit costs a co-payment rather than the whole bill. */
const PUBLIC_CARE = new Set(['uk', 'de', 'fr', 'es', 'it', 'nl', 'ca', 'jp', 'tr', 'br']);
export const publicCare = (c: Ctx) => PUBLIC_CARE.has(c.p.countryId);
/** What care costs here, in US dollars before the wage factor: a co-payment in public systems, the full price otherwise. */
export const careUsd = (c: Ctx, fullUsd: number) => (publicCare(c) ? Math.max(15, Math.round(fullUsd * 0.12)) : fullUsd);

export const condName = (c: Ctx, id: string) => {
  const d = condDef(id);
  return d ? c.t(d.name[0], d.name[1]) : id;
};

/** The name on its own, as a title: "Broken arm", "Kırık kol". */
export const condTitle = (c: Ctx, id: string) => (c.lang === 'tr' ? cap(condName(c, id)) : capEn(condName(c, id).replace(/^(a|an) /, '')));

/** Moves a condition by `delta` levels; at 0 it is gone (and remembered as got over). Returns true when it cleared. */
export function shiftCond(p: Player, id: string, delta: number, year: number): boolean {
  const h = healthOf(p);
  const x = h.conds.find((k) => k.id === id);
  if (!x) return false;
  x.level = Math.min(3, x.level + delta);
  if (x.level > 0) return false;
  h.conds = h.conds.filter((k) => k.id !== id);
  if (!(h.over ??= []).includes(id)) h.over.push(id);
  h.overYear = year;
  return true;
}

/** Chance of a new condition this year: small for the young and healthy, growing with age and a worn-down body. */
function onsetChance(c: Ctx, h: HealthExt): number {
  const { age, p } = c;
  let base = age < 12 ? 0.05 : age < 40 ? 0.07 : age < 60 ? 0.1 : 0.14;
  if (p.stats.health < 60) base *= 1 + (60 - p.stats.health) / 60;
  if (h.checkup !== undefined && c.s.year - h.checkup <= 3) base *= 0.6;
  if (h.diet && h.diet !== 'crash') base *= 0.85;
  return Math.min(0.3, base);
}

const smoker = (c: Ctx) => c.h.has('bd_smoker');

/**
 * Once a year, after salaries: the conditions take their toll, acute ones may pass and mind ones lift, and sometimes a
 * new one starts. A new one is only logged now; its diagnosis opens next year (schedule()).
 */
export function healthYear(c: Ctx): void {
  const p = c.p;
  const h = healthOf(p);
  // the toll, then the chance to get over it (one draw per acute or mind condition)
  for (const x of [...h.conds]) {
    const d = condDef(x.id);
    if (!d) continue;
    const scale = x.managed ? 0.5 : 1;
    // playtest round 2: a chronic condition under control no longer grinds an already worn body down to 0 for decades
    const spared = x.managed && d.kind === 'chronic' && p.stats.health < 30;
    if (d.drain && !spared) c.h.stat('health', -Math.max(1, Math.round(d.drain * x.level * scale)));
    if (d.mood) c.h.stat('happiness', -Math.max(1, Math.round(d.mood * x.level * scale)));
    if (d.kind === 'chronic') continue;
    const heal = (d.heal ?? 0) * (x.managed ? 1.5 : 1);
    if (heal > 0 && c.rng.chance(Math.min(0.95, heal))) {
      shiftCond(p, x.id, -9, c.s.year);
      c.h.log(c.t(`You got over ${d.name[0]}.`, `${cap(d.name[1])} geride kaldı.`), 'good');
    }
  }
  if (h.pending || h.conds.length >= MAX_CONDS) return;
  // playtest round 2 (P1): a long low mood now has a name and a treatment. Happiness at 10 or under may start a
  // depression (diagnosed next year, treatable like any mind condition), one draw.
  if (c.age >= 14 && p.stats.happiness <= 10 && !h.conds.some((x) => x.id === 'depression') && condDef('depression')) {
    if (c.rng.chance(0.35)) {
      const d = condDef('depression')!;
      h.conds.push({ id: d.id, level: 1, since: c.s.year });
      h.pending = d.id;
      c.h.log(c.t(d.onset[0], d.onset[1]), 'bad');
      return;
    }
  }
  if (!c.rng.chance(onsetChance(c, h))) return;
  const working = !!p.jobId && !p.retired; // burnout starts in the car outside work (playtest round 7, S4-09)
  const open = CONDITIONS.filter((d) => (d.id !== 'burnout' || working) && c.age >= d.ages[0] && c.age <= d.ages[1] && !h.conds.some((x) => x.id === d.id));
  const d = c.rng.weighted(open, (k) => k.w * (smoker(c) && (k.id === 'bronchitis' || k.id === 'asthma' || k.id === 'hypertension' || k.id === 'pneumonia') ? 2 : 1));
  if (!d) return;
  h.conds.push({ id: d.id, level: 1, since: c.s.year });
  h.pending = d.id;
  c.h.log(rotate(c, `hl.onset.${d.id}`, [d.onset, ...(ONSET_MORE[d.id] ?? [])], c.s.year), 'bad');
}

/**
 * The pack's life-stage slot, only when nobody else wants it (this pack is last in PACKS, so Türkiye's exams, the
 * wedding and the rest come first): last year's new condition gets its name. The diagnosis can also win the yearly
 * random draw, so a busy year only delays it.
 */
export function healthSchedule(c: Ctx, current: string | null): string | null {
  if (current) return current;
  const h = peekHealth(c.p);
  if (h?.pending && c.p.jailYears === 0) return 'hl.diagnosis';
  // playtest round 2: a worn-down body gets a wake-up call (events.ts WAKEUP). Round 3: 4 years after the first, then
  // 6, 8 and at most 10 (one life saw the same notice ten times)
  if (c.age >= 16 && c.p.stats.health < 25) {
    const last = c.p.eventLastAge['hl.wakeup'];
    if (last === undefined || c.age - last >= wakeupGap(c.p)) return 'hl.wakeup';
  }
  return current;
}

/** Years before the next wake-up call: 4 after the first, then 2 more each time, at most 10. */
export const wakeupGap = (p: Player) => Math.min(10, 4 + 2 * Math.max(0, (p.eventCount?.['hl.wakeup'] ?? 1) - 1));

/** "Conditions" on the Life screen: up to two names, then "+n"; an addiction has its own tile. */
export function healthTiles(s: GameState): { label: string; value: string }[] {
  const tr = s.lang === 'tr';
  // an addiction (base/adult-health.ts) costs health and money every year: say it is there (playtest round 7, #64)
  const f = s.player.flags;
  const habit = [f.ad_drink !== undefined && (tr ? 'Alkol' : 'Alcohol'), f.ad_pills !== undefined && (tr ? 'Ağrı kesici' : 'Painkillers')].filter(Boolean).join(', ');
  const addiction = habit ? [{ label: tr ? 'Bağımlılık' : 'Addiction', value: habit }] : [];
  const list = conds(s.player);
  if (!list.length) return addiction;
  const names = list.map((x) => {
    const d = condDef(x.id);
    const n = d ? (s.lang === 'tr' ? cap(d.name[1]) : capEn(d.name[0].replace(/^(a|an) /, ''))) : x.id;
    // friend playtest (2026-12-10, "my friend got asthma, can it get better?"): a chronic condition never clears, so the
    // tile says whether it is under control (treatment or a check-up halves its yearly toll) or still untreated
    if (d?.kind !== 'chronic') return n;
    return x.managed ? `${n} (${s.lang === 'tr' ? 'kontrolde' : 'managed'})` : `${n} (${s.lang === 'tr' ? 'tedavisiz' : 'untreated'})`;
  });
  return [{ label: 'Conditions', value: names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ') }, ...addiction];
}

const capEn = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const cap = (s: string) => (s ? (s[0] === 'i' ? 'İ' : s[0].toLocaleUpperCase('tr')) + s.slice(1) : s);
