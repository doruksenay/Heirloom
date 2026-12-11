import type { Ctx } from '../../types';
import type { LifeRecord } from '../../../engine/types';
import { careerOf } from '../ancestors';
import { eligibleJobs } from '../util';
import { pastLives } from './kit';

export const lowerEn = (s: string) => (/[A-Z]{2}/.test(s) ? s : s.toLocaleLowerCase('en'));
export const lowerTr = (s: string) => s.toLocaleLowerCase('tr');

/** A job of the ancestor that the player could take today (hired through the normal rules). */
export const openTrade = (c: Ctx, rec: LifeRecord) => {
  const job = careerOf(c, rec);
  return job ? eligibleJobs(c).find((j) => job.jobIds.includes(j.id)) : undefined;
};

/** The job most earlier lives shared, when at least two did. */
export function familyTrade(c: Ctx): { en: string; tr: string; recs: LifeRecord[] } | undefined {
  const by = new Map<string, { en: string; tr: string; recs: LifeRecord[] }>();
  for (const l of pastLives(c)) {
    const j = careerOf(c, l);
    if (!j) continue;
    const e = by.get(j.en) ?? { en: j.en, tr: j.tr, recs: [] };
    e.recs.push(l);
    by.set(j.en, e);
  }
  return [...by.values()].filter((e) => e.recs.length >= 2).sort((a, b) => b.recs.length - a.recs.length)[0];
}

/** The life just before this one (a parent, or a grandparent when the torch skipped a generation), if it has ended. */
export const lastLife = (c: Ctx): LifeRecord | undefined => {
  const l = c.s.dynasty.lives[c.s.dynasty.lives.length - 1];
  return l && l.personId !== c.p.id && (!l.handedOver || l.diedYear !== undefined) ? l : undefined;
};

/** Earlier heads of the family who handed over and still live as the player's relatives. */
export const livingHeads = (c: Ctx): LifeRecord[] =>
  c.s.dynasty.lives.filter(
    (l) => l.handedOver && l.diedYear === undefined && l.personId !== c.p.id && !!c.s.people[l.personId] && c.s.people[l.personId].deathYear === undefined && c.p.relations.some((r) => r.personId === l.personId),
  );

/** Ribbons of the earlier lives (ribbons.ts ids). */
export const hasRibbon = (l: LifeRecord, ...ids: string[]) => !!l.ribbon && ids.includes(l.ribbon);
