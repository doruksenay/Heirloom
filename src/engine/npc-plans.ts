import { allJobs } from '../content/registry';
import { BASE_JOBS, CAREER_TOP_MIN_LEVELS, EDUCATION_RANK, RANK_RULES, titleFor, type JobDef } from './careers';
import { ageOf, clamp, INTERACTIONS_PER_PERSON, makeCtx, TOP_RUNG_MIN_AGE, usesWith } from './context';
import { rungBonus } from './family-invest';
import { stableSeed } from './rng';
import { varyInt } from './vary';
import type { GameState, NpcPlan, Person } from './types';

const MAX_ACTIVE = 4;
const MIN_PLAYER_AGE = 12;
const ENTRY_JOBS = BASE_JOBS.filter((j) => ['baker', 'carpenter', 'mechanic', 'electrician', 'barista'].includes(j.id));

/** Their timetable stays the same through a language change or a change of player. */
function courseSeed(person: Person): number {
  return stableSeed(`${person.id}:${person.birthYear}`);
}

/** The usual career progression for relatives, before family investments or vocational training. */
export const heirLevel = (titles: number, age: number) => Math.min(titles - 1, Math.floor(Math.max(0, age - 22) / 8));

/** Shared by family job titles, the estate estimate, and the new player's first day. */
export function heirRung(q: Person, job: JobDef, age: number): number {
  const plan = q.npcPlan;
  if (plan?.completedYear !== undefined && plan.jobId === job.id && plan.level !== undefined) {
    const years = Math.max(0, q.birthYear + age - plan.completedYear);
    // A mid-life new hire starts on the entry rung. An experienced worker keeps the promotion they earned.
    const top = job.titles.length - 1;
    const ceiling = age < TOP_RUNG_MIN_AGE && job.titles.length >= CAREER_TOP_MIN_LEVELS ? top - 1 : top;
    return Math.min(ceiling, plan.level + Math.floor(years / 8));
  }
  return rungBonus(q, job.titles.length, heirLevel(job.titles.length, age));
}

function finishCourse(s: GameState, q: Person, plan: NpcPlan): void {
  const gain = varyInt(s, 3, `course:${q.id}:${q.birthYear}:${plan.startedYear}`);
  q.stats.smarts = clamp(q.stats.smarts + gain);
  plan.completedYear = s.year;
  plan.outcome = 'qualification';

  let job = q.jobId ? allJobs(s.enabledPacks).find((j) => j.id === q.jobId) : undefined;
  let level = 0;
  if (job) {
    level = heirRung(q, job, ageOf(s, q)) + 1;
    if (job.ranked || RANK_RULES[job.id] || level >= job.titles.length) return;
    if (level === job.titles.length - 1 && job.titles.length >= CAREER_TOP_MIN_LEVELS && ageOf(s, q) < TOP_RUNG_MIN_AGE) return;
    plan.outcome = 'promoted';
  } else {
    // A custom title (e.g. a business owner) or a disabled pack's job still belongs to its holder.
    if (q.jobId || q.jobTitle) return;
    const eligible = ENTRY_JOBS.filter((j) => j.minSmarts <= q.stats.smarts && EDUCATION_RANK[j.education] <= EDUCATION_RANK[q.education ?? 'none']);
    if (!eligible.length) return;
    job = eligible[courseSeed(q) % eligible.length];
    plan.outcome = 'hired';
  }
  plan.jobId = q.jobId = job.id;
  plan.level = level;
  q.jobTitle = titleFor(job, level, s.lang);
}

function advance(s: GameState, q: Person, plan: NpcPlan): void {
  // Derive the steps from calendar years, including a single practice session. Reloads cannot award a year twice.
  plan.progress = Math.min(plan.required, Math.max(plan.progress, s.year - plan.startedYear + (plan.helped ? 1 : 0)));
  if (plan.progress === plan.required && plan.completedYear === undefined) finishCourse(s, q, plan);
}

/** Only direct relations take up this course. A finished course stays on its owner as a single record. */
export function tickNpcPlans(s: GameState): void {
  if (s.daily || s.dead || s.pending) return;
  const oldEnough = ageOf(s, s.player) >= MIN_PLAYER_AGE;
  const candidates = s.player.relations.filter((r) => {
    const q = s.people[r.personId];
    if (!q || q.id === s.player.id || q.deathYear !== undefined || r.kind === 'ex') return false;
    if (q.npcPlan) return q.npcPlan.completedYear === undefined || q.npcPlan.completedYear === s.year;
    const age = ageOf(s, q);
    return oldEnough && age >= 22 && age <= 55 && s.year % 3 === courseSeed(q) % 3;
  });
  candidates.sort((a, b) => Number(!!s.people[b.personId].npcPlan) - Number(!!s.people[a.personId].npcPlan) || b.closeness - a.closeness);
  for (const r of candidates.slice(0, MAX_ACTIVE)) {
    const q = s.people[r.personId];
    if (q.npcPlan) {
      if (q.npcPlan.completedYear === undefined) advance(s, q, q.npcPlan);
    } else {
      const required = q.stats.smarts >= 70 ? 2 : q.stats.smarts < 40 ? 4 : 3;
      q.npcPlan = { startedYear: s.year, progress: 0, required };
    }
  }
}

export function canHelpNpcPlan(s: GameState, personId: string): boolean {
  const q = s.people[personId];
  if (!q?.npcPlan || q.id === s.player.id || q.deathYear !== undefined || ageOf(s, q) < 18) return false;
  return !s.daily && !s.dead && !s.pending && s.player.jailYears === 0 && ageOf(s, s.player) >= MIN_PLAYER_AGE
    && q.npcPlan.completedYear === undefined && !q.npcPlan.helped && s.player.flags[`abroad:${personId}`] === undefined
    && usesWith(s, personId) < INTERACTIONS_PER_PERSON && s.player.relations.some((r) => r.personId === personId && r.kind !== 'ex');
}

export function helpNpcPlan(s: GameState, personId: string): boolean {
  if (!canHelpNpcPlan(s, personId)) return false;
  const q = s.people[personId];
  const plan = q.npcPlan!;
  plan.helped = true;
  plan.progress = Math.min(plan.required, plan.progress + 1);
  s.player.actionsThisYear[`rel:${personId}`] = usesWith(s, personId) + 1;
  advance(s, q, plan);
  const c = makeCtx(s);
  c.h.log(c.t(`You helped ${q.firstName} practise for the vocational course.`, `${q.firstName} ile meslek kursunun uygulama sınavına çalıştın.`));
  return true;
}
