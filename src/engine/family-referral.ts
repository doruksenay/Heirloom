import { findActivity } from '../content/registry';
import type { Ctx } from '../content/types';
import { gapReason } from '../content/base/job-board';
import { fullTimeStudent, jobGaps, MAX_HIRE_AGE, trRules } from '../content/base/util';
import { BASE_JOBS, majorOf, MAJOR_INFO, PART_TIME_JOBS, setMajor } from './careers';
import { ageOf, makeCtx } from './context';
import { activityUsesLeft, deadEndKey, doActivity } from './game';
import type { FamilyReferral, GameState, Person } from './types';
import { gen, wth } from '../i18n/tr-grammar';
import { stableSeed } from './rng';

export type FamilyReferralAction = 'office' | 'study' | 'join' | 'decline';
export interface FamilyReferralView {
  sponsorId: string;
  stage: Exclude<FamilyReferral['stage'], 'closed'>;
  prompt?: 'offer' | 'qualified';
  actions: { id: FamilyReferralAction; reason?: string }[];
}

function localLawyer(s: GameState, id: string): Person | undefined {
  const q = s.people[id];
  if (q && q.id !== s.player.id && q.deathYear === undefined && q.jobId === 'lawyer' && ageOf(s, q) >= 22 && ageOf(s, q) <= 65
      && s.player.flags[`abroad:${id}`] === undefined) return q;
}

function stageStillFits(c: Ctx, ref: FamilyReferral): boolean {
  const { s, p } = c;
  if (ref.stage === 'closed' || p.countryId !== ref.countryId || !localLawyer(s, ref.sponsorId)
      || !p.relations.some((r) => r.kind === 'sibling' && r.personId === ref.sponsorId) || p.retired) return false;
  if (ref.stage === 'office') return p.jobId === 'secretary';
  if (ref.stage === 'lawyer') return p.jobId === 'lawyer';
  if (c.age < 18 || c.age > MAX_HIRE_AGE) return false;
  const studentWork = p.jobId ? PART_TIME_JOBS.has(p.jobId) : !p.jobTitle;
  if (ref.stage === 'studying') return studentWork && (p.school === 'university' || p.education === 'university') && majorOf(p) === 'law';
  // Ordinary university admission may precede the choice of major. Keep the invitation until the declaration.
  if (p.school === 'university' && !majorOf(p)) return studentWork;
  return !p.jobId && !p.jobTitle && !fullTimeStudent(c);
}

/** Each sibling calls in a different calendar phase. If two call that year, the closer sibling offers first. */
export function tickFamilyReferral(s: GameState): void {
  if (s.daily || s.dead) return;
  const p = s.player;
  if (p.familyReferral) {
    if (p.familyReferral.stage !== 'closed' && !stageStillFits(makeCtx(s), p.familyReferral)) p.familyReferral.stage = 'closed';
    return;
  }
  if (p.jobId || p.jobTitle || p.retired || p.jailYears || p.school || ageOf(s, p) < 18 || ageOf(s, p) > MAX_HIRE_AGE) return;
  const sibling = p.relations.filter((r) => {
    if (r.kind !== 'sibling') return false;
    const q = localLawyer(s, r.personId);
    if (!q) return false;
    const key = `${s.portraitSalt ?? s.dynasty.startYear}:${p.id}:${q.id}:${q.birthYear}:law-office`;
    return s.year % 3 === stableSeed(key) % 3;
  }).sort((a, b) => b.closeness - a.closeness)[0];
  if (sibling && !fullTimeStudent(makeCtx(s))) {
    p.familyReferral = { sponsorId: sibling.personId, countryId: p.countryId, stage: 'offered' };
  }
}

function jobReason(c: Ctx, id: 'secretary' | 'lawyer'): string | undefined {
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
  if (ref.stage === 'office' || ref.stage === 'lawyer') return view;
  const busy = s.pending ? c.t('Finish the current decision first.', 'Önce açık kararı sonuçlandır.')
    : c.p.jailYears ? c.t('Available after release.', 'Tahliye olduktan sonra.') : undefined;
  if (ref.stage === 'offered') view.actions.push({ id: 'office', reason: busy ?? jobReason(c, 'secretary') });
  if (c.p.education === 'university' && majorOf(c.p) === 'law') view.actions.push({ id: 'join', reason: busy ?? jobReason(c, 'lawyer') });
  else if (c.p.school !== 'university') view.actions.push({ id: 'study', reason: busy ?? studyReason(c) });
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
  } else if (action === 'study') {
    // Pay the normal activity cost and take the standard admission route, including Turkey's score and fee choices.
    doActivity(s, 'university');
    if (s.player.school === 'university') setMajor(c, 'law');
    else if (s.pending?.eventId !== 'tr.tercih') return false;
    c.h.log(c.t(`${name} offered you a place at the practice once you qualify in law.`, `${name}, hukuk diplomanı alınca seni bürosunda işe almayı teklif etti.`));
  } else {
    const office = action === 'office';
    c.h.setJob(office ? 'secretary' : 'lawyer');
    ref.stage = office ? 'office' : 'lawyer';
    c.h.log(office
      ? c.t(`You started paid office work at ${name}’s law practice.`, `${gen(name)} hukuk bürosunda sekreter olarak maaşlı işe başladın.`)
      : c.t(`You joined ${name} at the practice as a lawyer.`, `${wth(name)} aynı büroda avukat olarak çalışmaya başladın.`), 'good');
  }
  return true;
}
