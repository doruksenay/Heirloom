import { findActivity } from '../content/registry';
import type { Ctx } from '../content/types';
import { gapReason, hireLevel } from '../content/base/job-board';
import { fullTimeStudent, jobGaps, MAX_HIRE_AGE, trRules } from '../content/base/util';
import { BASE_JOBS, majorOf, MAJOR_INFO, PART_TIME_JOBS, setMajor, titleFor } from './careers';
import { ageOf, makeCtx, promoteAnyway } from './context';
import { activityUsesLeft, deadEndKey, doActivity } from './game';
import type { FamilyReferral, GameState, Relation, TradeJobId } from './types';
import { gen, wth } from '../i18n/tr-grammar';
import { stableSeed } from './rng';

export type FamilyReferralAction = 'office' | 'study' | 'join' | 'apprentice' | 'decline';
export interface FamilyReferralView {
  sponsorId: string;
  tradeJobId?: TradeJobId;
  jobTitle?: string;
  stage: Exclude<FamilyReferral['stage'], 'closed'>;
  prompt?: 'offer' | 'qualified';
  actions: { id: FamilyReferralAction; reason?: string }[];
}

const TRADE_RELATIONS = new Set<Relation['kind']>(['mother', 'father', 'sibling', 'partner', 'spouse', 'child']);

/** A relative can introduce a new worker to their workplace without owning the business. */
function sponsorJob(s: GameState, r: Relation): 'lawyer' | TradeJobId | undefined {
  const q = s.people[r.personId];
  if (!q || q.id === s.player.id || q.deathYear !== undefined || ageOf(s, q) < 22 || ageOf(s, q) > 65
      || s.player.flags[`abroad:${q.id}`] !== undefined) return;
  if (q.jobId === 'lawyer' && r.kind === 'sibling') return 'lawyer';
  if (TRADE_RELATIONS.has(r.kind) && (q.jobId === 'mechanic' || q.jobId === 'baker' || q.jobId === 'hairdresser')) return q.jobId;
}

function stageStillFits(c: Ctx, ref: FamilyReferral): boolean {
  const { s, p } = c;
  const relation = p.relations.find((r) => r.personId === ref.sponsorId);
  if (ref.stage === 'closed' || p.retired || p.countryId !== ref.countryId || !relation || sponsorJob(s, relation) !== (ref.tradeJobId ?? 'lawyer')) return false;
  if (ref.stage === 'apprentice') return !!ref.tradeJobId && p.jobId === ref.tradeJobId;
  if (ref.stage === 'office') return p.jobId === 'secretary';
  if (ref.stage === 'lawyer') return p.jobId === 'lawyer';
  if (c.age < 18 || c.age > MAX_HIRE_AGE) return false;
  const studentWork = p.jobId ? PART_TIME_JOBS.has(p.jobId) : !p.jobTitle;
  if (ref.stage === 'studying') return studentWork && (p.school === 'university' || p.education === 'university') && majorOf(p) === 'law';
  // Ordinary university admission may precede the choice of major. Keep the invitation until the declaration.
  if (!ref.tradeJobId && p.school === 'university' && !majorOf(p)) return studentWork;
  return !p.jobId && !p.jobTitle && !fullTimeStudent(c);
}

/** Each relative has their own calendar phase. Closeness breaks ties between suitable offers. */
export function tickFamilyReferral(s: GameState): void {
  if (s.daily || s.dead) return;
  const p = s.player;
  if (p.familyReferral) {
    if (p.familyReferral.stage !== 'closed' && !stageStillFits(makeCtx(s), p.familyReferral)) p.familyReferral.stage = 'closed';
    return;
  }
  if (p.jobId || p.jobTitle || p.retired || p.jailYears || p.school || ageOf(s, p) < 18 || ageOf(s, p) > MAX_HIRE_AGE) return;
  const c = makeCtx(s);
  if (fullTimeStudent(c)) return;
  const sponsors = p.relations.flatMap((r) => {
    const job = sponsorJob(s, r);
    return job ? [{ r, job }] : [];
  });
  const hasLawyer = sponsors.some(({ job }) => job === 'lawyer');
  // Keep the original sibling's calendar in families that already qualify for a law-office invitation.
  const callers = sponsors.filter(({ r, job }) => {
    if (hasLawyer && job !== 'lawyer') return false;
    const q = s.people[r.personId];
    const role = job === 'lawyer' ? 'law-office' : job;
    const key = `${s.portraitSalt ?? s.dynasty.startYear}:${p.id}:${q.id}:${q.birthYear}:${role}`;
    return s.year % 3 === stableSeed(key) % 3;
  });
  callers.sort((a, b) => b.r.closeness - a.r.closeness);
  const caller = callers.find(({ job }) => job === 'lawyer' || !jobReason(c, job)) ?? callers[0];
  if (caller) {
    p.familyReferral = { sponsorId: caller.r.personId, countryId: p.countryId, stage: 'offered' };
    if (caller.job !== 'lawyer') p.familyReferral.tradeJobId = caller.job;
  }
}

function jobReason(c: Ctx, id: 'secretary' | 'lawyer' | TradeJobId): string | undefined {
  if (c.p.jobId) return c.t('Leave your current job first.', 'Önce çalıştığın işten ayrılmalısın.');
  const job = BASE_JOBS.find((j) => j.id === id)!;
  const gap = jobGaps(c, job)[0];
  return gap && gapReason(c, job, gap);
}

function studyReason(c: Ctx): string | undefined {
  const def = findActivity(c.s.enabledPacks, 'university');
  if (c.p.education !== 'highschool') return c.t('Requires a high school diploma and no prior university degree.', 'Başvurmak için lise mezunu olmalı ve henüz üniversite bitirmemiş olmalısın.');
  if (!def || c.age < def.minAge || (def.maxAge !== undefined && c.age > def.maxAge) || (def.available && !def.available(c)))
    return c.t('University applications are closed to you.', 'Şu anda üniversiteye başvuramıyorsun.');
  if (!trRules(c) && c.p.stats.smarts < MAJOR_INFO.law.minSmarts)
    return c.t(`Law requires Smarts ${MAJOR_INFO.law.minSmarts}+.`, `Hukuk için en az ${MAJOR_INFO.law.minSmarts} zekâ gerekiyor.`);
  if ((c.p.actionsThisYear.university ?? 0) >= (def.perYear ?? 1) || c.p.actionsThisYear[deadEndKey('university')] || activityUsesLeft(c.s) <= 0)
    return c.t('No university application available this year.', 'Bu yıl üniversiteye yeniden başvuramazsın.');
}

export function familyReferralView(s: GameState): FamilyReferralView | undefined {
  const ref = s.player.familyReferral;
  if (s.daily || s.dead || !ref || ref.stage === 'closed') return;
  const c = makeCtx(s);
  if (!stageStillFits(c, ref) || (ref.stage === 'offered' && c.p.school === 'university')) return;
  const view: FamilyReferralView = { sponsorId: ref.sponsorId, stage: ref.stage, actions: [] };
  if (ref.tradeJobId) {
    const job = BASE_JOBS.find((j) => j.id === ref.tradeJobId)!;
    view.tradeJobId = ref.tradeJobId;
    view.jobTitle = ref.stage === 'apprentice' ? c.h.jobTitle() : titleFor(job, hireLevel(job, c.age), s.lang);
  }
  if (ref.stage === 'office' || ref.stage === 'lawyer' || ref.stage === 'apprentice') return view;
  const busy = s.pending ? c.t('Finish the current decision first.', 'Önce açık kararı sonuçlandır.')
    : c.p.jailYears ? c.t('Available after release.', 'Tahliye olduktan sonra.') : undefined;
  if (ref.tradeJobId) {
    view.actions.push({ id: 'apprentice', reason: busy ?? jobReason(c, ref.tradeJobId) });
  } else {
    if (ref.stage === 'offered') view.actions.push({ id: 'office', reason: busy ?? jobReason(c, 'secretary') });
    if (c.p.education === 'university' && majorOf(c.p) === 'law') view.actions.push({ id: 'join', reason: busy ?? jobReason(c, 'lawyer') });
    else if (c.p.school !== 'university') view.actions.push({ id: 'study', reason: busy ?? studyReason(c) });
  }
  if (ref.stage === 'offered' && !ref.offerSeen && view.actions.some((a) => !a.reason)) view.prompt = 'offer';
  if (ref.stage === 'studying' && !ref.qualifiedSeen && view.actions.some((a) => a.id === 'join' && !a.reason)) view.prompt = 'qualified';
  view.actions.push({ id: 'decline', reason: busy });
  return view;
}

/** Acknowledging the popup leaves every choice available on the Life screen. */
export function markFamilyReferralSeen(s: GameState): void {
  const prompt = familyReferralView(s)?.prompt;
  if (prompt === 'offer') s.player.familyReferral!.offerSeen = true;
  if (prompt === 'qualified') s.player.familyReferral!.qualifiedSeen = true;
}

export function actOnFamilyReferral(s: GameState, action: FamilyReferralAction): boolean {
  const view = familyReferralView(s);
  const option = view?.actions.find((a) => a.id === action);
  if (!view || !option || option.reason) return false;
  const ref = s.player.familyReferral!;
  const c = makeCtx(s);
  const name = s.people[view.sponsorId].firstName;
  if (action === 'decline') {
    ref.stage = 'closed';
    c.h.log(c.t(`You turned down ${name}’s offer to work together.`, `${gen(name)} birlikte çalışma teklifini geri çevirdin.`));
  } else if (action === 'apprentice' && ref.tradeJobId) {
    const job = BASE_JOBS.find((j) => j.id === ref.tradeJobId)!;
    c.h.setJob(job.id);
    if (hireLevel(job, c.age) > 0) promoteAnyway(c);
    ref.stage = 'apprentice';
    // Keep the named introduction in the journal, including when the sponsor is a parent.
    c.h.log(c.lang === 'tr'
      ? `${gen(name)} tavsiyesiyle aynı işyerinde ${view.jobTitle!.toLocaleLowerCase('tr')} olarak maaşlı işe başladın.`
      : `${name} recommended you for the job. You joined the team as a paid ${view.jobTitle!.toLowerCase()}.`, 'good');
  } else if (action === 'study') {
    // Pay the normal activity cost and take the standard admission route, including Turkey's score and fee choices.
    doActivity(s, 'university');
    if (s.player.school === 'university') setMajor(c, 'law');
    else if (s.pending?.eventId !== 'tr.tercih') return false;
    c.h.log(c.t(`${name} offered you a place at the practice once you qualify in law.`, `${name}, hukuk diplomanı alınca seni bürosunda işe almayı teklif etti.`));
  } else if (action === 'office' || action === 'join') {
    const office = action === 'office';
    c.h.setJob(office ? 'secretary' : 'lawyer');
    ref.stage = office ? 'office' : 'lawyer';
    c.h.log(office
      ? c.t(`You started paid office work at ${name}’s law practice.`, `${gen(name)} hukuk bürosunda sekreter olarak maaşlı işe başladın.`)
      : c.t(`You joined ${name} at the practice as a lawyer.`, `${wth(name)} aynı büroda avukat olarak çalışmaya başladın.`), 'good');
  }
  return true;
}
