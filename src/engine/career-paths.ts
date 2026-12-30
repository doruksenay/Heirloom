import { titleFor, type JobDef } from './careers';
import type { CareerActionId, CareerDistinction, GameState, Lang } from './types';

export type PracticeJob = 'mechanic' | 'baker' | 'hairdresser' | 'engineer';
export const hasCareerPath = (id: string | null | undefined): id is PracticeJob =>
  id === 'mechanic' || id === 'baker' || id === 'hairdresser' || id === 'engineer';

type Titles = [string, string];
const CRAFT_TITLES: Record<Exclude<PracticeJob, 'engineer'>, Titles[]> = {
  mechanic: [['Qualified Mechanic', 'Kalfa Tamirci'], ['Master Mechanic', 'Usta Tamirci']],
  baker: [['Qualified Baker', 'Kalfa Fırıncı'], ['Master Baker', 'Usta Fırıncı']],
  hairdresser: [['Qualified Hairdresser', 'Kalfa Kuaför'], ['Master Hairdresser', 'Usta Kuaför']],
};
const TECHNICAL: Titles[] = [['Software Architect', 'Yazılım Mimarı'], ['Principal Software Architect', 'Baş Yazılım Mimarı']];
const MANAGEMENT: Titles[] = [['Engineering Team Lead', 'Yazılım Takım Lideri'], ['CTO', 'Teknoloji Direktörü']];
const ALTERNATE_TITLES = [...Object.values(CRAFT_TITLES).flat(), ...TECHNICAL, ...MANAGEMENT];

export function careerTitle(job: JobDef, level: number, lang: Lang = 'en', distinction?: CareerDistinction): string {
  let pair: Titles | undefined;
  if (job.id === 'engineer' && level >= 3 && distinction === 'technical') pair = TECHNICAL[level - 3];
  if (job.id === 'engineer' && level >= 3 && distinction === 'management') pair = MANAGEMENT[level - 3];
  if (distinction === 'craft' && hasCareerPath(job.id) && job.id !== 'engineer') pair = CRAFT_TITLES[job.id][level - 1];
  return pair?.[lang === 'tr' ? 1 : 0] ?? titleFor(job, level, lang);
}

export function translatedCareerTitle(title: string, lang: Lang): string | undefined {
  return ALTERNATE_TITLES.find((pair) => pair.includes(title))?.[lang === 'tr' ? 1 : 0];
}

/** The job an earned title belongs to: such titles stand in no job's own ladder. */
export function earnedTitleJob(title: string): PracticeJob | undefined {
  if ([...TECHNICAL, ...MANAGEMENT].some((pair) => pair.includes(title))) return 'engineer';
  return (Object.keys(CRAFT_TITLES) as Exclude<PracticeJob, 'engineer'>[]).find((id) => CRAFT_TITLES[id].some((pair) => pair.includes(title)));
}

export type CareerRouteId = 'advance' | 'architect' | 'lead' | 'principal' | 'cto';
export interface Route {
  id: CareerRouteId;
  performance: number;
  evidence: Partial<Record<CareerActionId, number>>;
  distinction?: CareerDistinction;
}
const FIRST: Route = { id: 'advance', performance: 50, evidence: { deliver: 2 } };
const SENIOR: Route = { id: 'advance', performance: 55, evidence: { deliver: 3, mentor: 1 } };
const HEAD_BAKER: Route = { id: 'advance', performance: 60, evidence: { deliver: 2, mentor: 2, leadership: 1 }, distinction: 'craft' };
const ARCHITECT: Route = { id: 'architect', performance: 65, evidence: { design: 3, deliver: 2 }, distinction: 'technical' };
const LEAD: Route = { id: 'lead', performance: 65, evidence: { leadership: 3, mentor: 2 }, distinction: 'management' };
const PRINCIPAL: Route = { id: 'principal', performance: 72, evidence: { design: 4, mentor: 2 }, distinction: 'technical' };
const CTO: Route = { id: 'cto', performance: 78, evidence: { leadership: 4, mentor: 3, deliver: 2 }, distinction: 'management' };

export function routesFor(job: PracticeJob, level: number, distinction?: CareerDistinction): Route[] {
  if (level === 0) return [FIRST];
  if (level === 1) return [SENIOR];
  if (job === 'baker' && level === 2) return [HEAD_BAKER];
  if (job !== 'engineer') return [];
  if (level === 2) return [ARCHITECT, LEAD];
  if (level !== 3) return [];
  if (distinction === 'technical') return [PRINCIPAL];
  if (distinction === 'management') return [CTO];
  return [PRINCIPAL, CTO]; // An existing Staff Engineer may take either path.
}

/** Credit a completed piece of work at this job and rank. A favourable event can also prove a skill. */
export function recordCareerEvidence(s: GameState, action: CareerActionId): void {
  const p = s.player;
  if (s.daily || s.dead || p.retired || p.jailYears || !hasCareerPath(p.jobId)) return;
  const routes = routesFor(p.jobId, p.jobLevel, p.careerDistinction);
  const cap = Math.max(0, ...routes.map((r) => r.evidence[action] ?? 0));
  if (!cap) return;
  if (!p.careerPractice || p.careerPractice.jobId !== p.jobId || p.careerPractice.level !== p.jobLevel) {
    p.careerPractice = { jobId: p.jobId, level: p.jobLevel, evidence: {} };
  }
  const evidence = p.careerPractice.evidence;
  evidence[action] = Math.min(cap, (evidence[action] ?? 0) + 1);
}
