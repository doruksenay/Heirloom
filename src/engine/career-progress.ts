import { BASE_JOBS, summitOpen, type JobDef } from './careers';
import { careerTitle, hasCareerPath, recordCareerEvidence, routesFor, type CareerRouteId, type PracticeJob, type Route } from './career-paths';
import { addVariedPerformance, makeCtx, minYearsAtLevel, performanceOf, rankPromote, TOP_RUNG_MIN_AGE, yearsAtLevel } from './context';
import { activityUsesLeft } from './game';
import type { CareerActionId, GameState } from './types';

export type { CareerActionId };
export type { CareerRouteId } from './career-paths';
type Pair = [string, string];
interface WorkExample { label: Pair; result: Pair }
const WORK: Record<PracticeJob, Partial<Record<CareerActionId, WorkExample>>> = {
  mechanic: {
    deliver: { label: ['Diagnose and repair a fault', 'Arızayı teşhis et ve onar'], result: ['You traced a fault, repaired it and recorded the test drive.', 'Arızanın kaynağını buldun, onardın ve test sürüşünü kaydettin.'] },
    mentor: { label: ['Teach an apprentice to diagnose faults', 'Çırağa arıza teşhisini öğret'], result: ['An apprentice found the cause of a fault with your guidance.', 'Çırak, senin rehberliğinde bir arızanın kaynağını buldu.'] },
  },
  baker: {
    deliver: { label: ['Bake a batch to the order sheet', 'Siparişteki ölçülerle bir parti ekmek çıkar'], result: ['Your batch passed the weight and bake checks and filled the order.', 'Partinin ağırlığını ve pişmesini kontrol edip siparişi teslim ettin.'] },
    mentor: { label: ['Teach an apprentice to judge fermentation', 'Çırağa mayalanmayı takip etmeyi öğret'], result: ['Your apprentice judged when the dough was ready and baked the batch.', 'Çırak, hamurun hazır olduğunu anlayıp ekmeği fırına verdi.'] },
    leadership: { label: ['Run the morning baking shift', 'Sabah üretim vardiyasını yönet'], result: ['You scheduled the ovens and your shift delivered the morning orders on time.', 'Fırınların sırasını ayarladın. Vardiyan sabah siparişlerini zamanında yetiştirdi.'] },
  },
  hairdresser: {
    deliver: { label: ['Complete a client consultation and cut', 'Müşteriyle kesimi planla ve uygula'], result: ['You agreed on a cut with a client and finished it to their brief.', 'Müşteriyle kesimde anlaştın ve istediği modeli uyguladın.'] },
    mentor: { label: ['Coach an apprentice through a cut', 'Çırağa kesim sırasında rehberlik et'], result: ['An apprentice finished a cut under your supervision and explained the technique.', 'Çırak, gözetiminde kesimi bitirdi ve kullandığı tekniği anlattı.'] },
  },
  engineer: {
    deliver: { label: ['Ship a tested feature', 'Bir özelliği test edip yayına al'], result: ['You shipped the feature and checked its behaviour in production.', 'Özelliği yayına aldın ve canlı sistemde doğru çalıştığını doğruladın.'] },
    mentor: { label: ['Mentor a developer through a code review', 'Kod incelemesinde bir geliştiriciye rehberlik et'], result: ['A developer revised their implementation after your review and shipped it.', 'Bir geliştirici, incelemenin ardından kodunu düzeltti ve yayına aldı.'] },
    design: { label: ['Design and validate a system change', 'Bir sistem değişikliğini tasarla ve doğrula'], result: ['Your design review compared two approaches and the prototype met its target.', 'Tasarım incelemesinde iki çözümü karşılaştırdın. Prototip hedefi karşıladı.'] },
    leadership: { label: ['Coordinate a release across teams', 'Ekipler arası bir sürümü yönet'], result: ['You assigned release responsibilities, resolved a dependency and coordinated the rollout.', 'Sürüm sorumlularını belirledin, ekipler arası bağımlılığı çözdün ve dağıtımı yönettin.'] },
  },
};

export interface CareerProgressView {
  currentTitle: string;
  routes: { id: CareerRouteId; title: string; requirements: { label: string; value: number; needed: number }[]; reason?: string }[];
  actions: { id: CareerActionId; label: string; reason?: string }[];
  note?: string;
}

const proofEntries = (route: Route) => Object.entries(route.evidence) as [CareerActionId, number][];
const useKey = (action: CareerActionId | 'review') => `career_practice_${action}`;
const getDistinction = (job: JobDef, route: Route) => route.distinction ?? (job.id === 'engineer' ? undefined : 'craft');

export function careerProgressView(s: GameState): CareerProgressView | undefined {
  const p = s.player;
  const id = p.jobId;
  if (s.dead || s.daily || p.retired || !hasCareerPath(id)) return;
  const job = BASE_JOBS.find((j) => j.id === id)!;
  const c = makeCtx(s);
  const tr = c.lang === 'tr';
  const t = (pair: Pair) => pair[tr ? 1 : 0];
  const options = routesFor(id, p.jobLevel, p.careerDistinction);
  const proof = p.careerPractice?.jobId === id && p.careerPractice.level === p.jobLevel ? p.careerPractice.evidence : {};
  const busy = s.pending ? t(['Finish the current decision first.', 'Önce açık kararı sonuçlandır.'])
    : p.jailYears ? t(['Available after release.', 'Tahliye olduktan sonra.'])
    : activityUsesLeft(s) <= 0 ? t(['No activities left this year.', 'Bu yıl etkinlik hakkın kalmadı.']) : undefined;
  const reviewBusy = s.pending ? t(['Finish the current decision first.', 'Önce açık kararı sonuçlandır.'])
    : p.jailYears ? t(['Available after release.', 'Tahliye olduktan sonra.']) : undefined;
  const routes = options.map((r) => {
    const requirements = [
      { label: t(['Years at this rank', 'Bu kademedeki yıl']), value: yearsAtLevel(s), needed: minYearsAtLevel(p.jobLevel, job.titles.length) },
      { label: t(['Job performance', 'İş performansı']), value: performanceOf(p), needed: r.performance },
      ...proofEntries(r).map(([a, needed]) => ({ label: t(WORK[id][a]!.label), value: proof[a] ?? 0, needed })),
    ];
    if (p.jobLevel + 1 === job.titles.length - 1) {
      requirements.push({ label: t(['Age', 'Yaş']), value: c.age, needed: TOP_RUNG_MIN_AGE });
      // economy v2: the top post opens for some careers only (careers.ts CAREER_PROFILES summit; the ticket is drawn by
      // content/base/career-profiles.ts the year the player reaches the rung below it). Older saves: open until drawn.
      const ticket = (p.ext as { summit?: { job: string; u: number } } | undefined)?.summit;
      const open = !ticket || ticket.job !== id || summitOpen(job, ticket.u, performanceOf(p));
      requirements.push({ label: t(['An opening at the top', 'Üst kademede açık pozisyon']), value: open ? 1 : 0, needed: 1 });
    }
    // econ v2 (interface, careers report §9.6): the request itself costs no activity, so a player who spent the year's
    // activities on the reviewed work can still ask (game.ts FREE_REVIEW_KEY); a pending decision or prison still block
    const reason = reviewBusy ?? (p.actionsThisYear[useKey('review')] ? t(['Already promoted this year.', 'Bu yıl zaten terfi ettin.'])
      : requirements.some((item) => item.value < item.needed) ? t(['Complete the remaining requirements.', 'Kalan koşulları tamamla.']) : undefined);
    return { id: r.id, title: careerTitle(job, p.jobLevel + 1, c.lang, getDistinction(job, r)), requirements, reason };
  });
  const actions = [...new Set(options.flatMap((r) => proofEntries(r).map(([a]) => a)))].map((a) => ({
    id: a, label: t(WORK[id][a]!.label),
    reason: busy ?? (p.actionsThisYear[useKey(a)] ? t(['Already completed this year.', 'Bu yıl tamamladın.']) : undefined),
  }));
  return {
    currentTitle: careerTitle(job, p.jobLevel, c.lang, p.careerDistinction), routes, actions,
    note: routes.length ? undefined : id !== 'engineer' && p.jobLevel < job.titles.length - 1
      ? t(['You have reached the highest employee rank at this workplace. Starting a business is a separate decision.', 'Bu işyerinde ücretli çalışan olarak en üst kademedesin. Kendi işletmeni açmak ayrı bir karar.'])
      : t(['You have reached the last rank on this path.', 'Bu kariyer yolunun son kademesine ulaştın.']),
  };
}

export function applyCareerAction(s: GameState, action: CareerActionId): boolean {
  const option = careerProgressView(s)?.actions.find((a) => a.id === action);
  const p = s.player;
  if (!option || option.reason || !hasCareerPath(p.jobId)) return false;
  recordCareerEvidence(s, action);
  p.actionsThisYear[useKey(action)] = 1;
  addVariedPerformance(s, 6);
  const c = makeCtx(s);
  c.h.log(c.t(...WORK[p.jobId][action]!.result));
  return true;
}

export function requestCareerPromotion(s: GameState, id: CareerRouteId): boolean {
  const allowed = careerProgressView(s)?.routes.find((r) => r.id === id);
  const p = s.player;
  if (!allowed || allowed.reason || !hasCareerPath(p.jobId)) return false;
  const job = BASE_JOBS.find((j) => j.id === p.jobId)!;
  const route = routesFor(p.jobId, p.jobLevel, p.careerDistinction).find((r) => r.id === id)!;
  const c = makeCtx(s);
  if (!rankPromote(c)) return false;
  const distinction = getDistinction(job, route);
  if (distinction) p.careerDistinction = distinction;
  p.jobTitle = c.h.jobTitle();
  p.actionsThisYear[useKey('review')] = 1;
  delete p.careerPractice;
  c.h.log(c.t(`Your work was recognised. Your new position is ${p.jobTitle}.`, `Yaptığın işler değerlendirildi. Yeni görevin ${p.jobTitle}.`), 'good');
  return true;
}
