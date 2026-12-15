/**
 * Economy V2 · interface (Doruk, 2026-12-15: "Fırıncı, tamirci ve diğer özel kariyerlerde fazla çalışma açıklamasını
 * gerçek terfi mekanizmasıyla uyumlu hâle getir"). What "Work extra hard" and the night course really do for the job
 * held, so their descriptions promise only that. The mechanisms (verified in code):
 * - ladder: the yearly promotion roll follows job performance (careers.promotionOdds), and hard work may promote
 *   directly (activities.ts work_hard);
 * - practice: mechanic, baker, hairdresser, engineer climb only through Career progress (career-progress.ts): reviewed
 *   work and a job performance threshold; c.h.promote() refuses every ordinary promotion, so hard work only raises
 *   the performance requirement;
 * - rank: police and civil service ranks come from years and rank exams (RANK_RULES, activities-careers rankYear);
 * - fights: boxers and fighters rise only by fights;
 * - exhibitions: a painter rises by exhibitions and a breakthrough;
 * - top: already on the last rung (or the last employee rank of a practice path): nothing left to be promoted to.
 * No RNG, no writes.
 */
import type { Ctx } from '../types';
import { RANK_RULES } from '../../engine/careers';
import { hasCareerPath, routesFor } from '../../engine/career-paths';

export type WorkHardKind = 'none' | 'ladder' | 'practice' | 'rank' | 'fights' | 'exhibitions' | 'top';

const FIGHTERS = new Set(['boxer', 'kickboxer', 'mma_fighter']);

export function workHardKind(c: Ctx): WorkHardKind {
  const j = c.h.job();
  if (!j) return 'none';
  if (c.p.jobLevel >= j.titles.length - 1) return 'top';
  // a practice path with no route left (the highest employee rank; a shop of one's own is a separate decision)
  if (hasCareerPath(j.id) && !c.s.daily) return routesFor(j.id, c.p.jobLevel, c.p.careerDistinction).length ? 'practice' : 'top';
  if (FIGHTERS.has(j.id)) return 'fights';
  if (j.id === 'artist') return 'exhibitions';
  if (RANK_RULES[j.id]) return 'rank';
  return 'ladder';
}

/** The activity list's one-line description of "Work extra hard", by what it does for this job. */
export function workHardDescription(c: Ctx): string {
  switch (workHardKind(c)) {
    case 'practice':
      return c.t('Raises job performance, one of the requirements in Career progress; −Health', 'İş performansını artırır; Kariyer ilerlemesindeki koşullardan biri bu; −Sağlık');
    case 'rank':
      return c.t('Ranks come from years of service and rank exams, not extra hours; −Health', 'Rütbe hizmet yılı ve terfi sınavıyla gelir, fazla mesaiyle değil; −Sağlık');
    case 'fights':
      return c.t('Rank comes from fights, not extra hours; −Health', 'Sıralama maçlarla gelir, fazla mesaiyle değil; −Sağlık');
    case 'exhibitions':
      return c.t('A painter rises by exhibitions, not extra hours; −Health', 'Ressam sergilerle yükselir, fazla mesaiyle değil; −Sağlık');
    case 'top':
      return c.t('You are at the top of this job: no promotion left to earn; −Health', 'Bu işte en üst kademedesin, kazanılacak terfi kalmadı; −Sağlık');
    default:
      return c.t('Better promotion odds, −Health', 'Terfi şansı artar, −Sağlık');
  }
}

/** The night course: a certificate always, and "maybe a promotion" only where a course can promote. */
export function courseDescription(c: Ctx): string {
  return workHardKind(c) === 'ladder'
    ? c.t('A certificate for your job: +Smarts, maybe a promotion', 'İşine yönelik bir sertifika: +Zekâ, belki terfi')
    : c.t('A certificate for your job: +Smarts', 'İşine yönelik bir sertifika: +Zekâ');
}
