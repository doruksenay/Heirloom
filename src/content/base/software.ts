// Software engineer pilot (Doruk, 2026-12-14; inventory doc https://claude.ai/artifact/8GWwo9pN6EtCTHxBAXQ7xs).
// The job `engineer` already had its ladder, the evidence-based promotions and nine one-off decisions. This file adds
// what the boxer pilot gave fighting: a state that lasts for years (software-state.ts), a loop that comes back with
// money and people at stake, a reason line after every outcome, and a trace the heir inherits.
//
// - Hiring: an engineering application on the job board opens a technical interview (how you prepare decides the
//   odds), then the offer asks: a signing bonus now, or shares in the company that vest over four years.
// - Every second year a big project: cut the scope, crunch, or pay down the tech debt first. Tech debt grows every
//   year; a high debt makes the 3 a.m. crash likely (here and in base.job_engineer_outage).
// - A small software business of your own (free base, one or two people): on evenings beside the job, full time from
//   savings, or full time on a small bank loan. Staff, investors and a listing stay in the Boss pack.
// - The heir gets the shares, the business and its loan, and decides; between 8 and 14 they hear the family's story.
//
// Money goes through c.h.money with the existing statement keys only: work (signing bonus), education (interview
// course), companyCapital (money put into the business), companyDistribution (money taken out), companySale (shares
// or the business sold), loan (the business loan). No new key.
import type { ActivityDef, ChoiceDef, Ctx, EventDef, ForSale, PackPanel } from '../types';
import type { GameState, Player } from '../../engine/types';
import { addVariedPerformance, fmtMoney } from '../../engine/context';
import { recordCareerEvidence } from '../../engine/career-paths';
import { annuity, mortgageRate } from '../../engine/economy';
import { BASE_JOBS, salaryFor } from '../../engine/careers';
import { getCountry } from '../../engine/world';
import { companyOf } from '../shared/boss-state';
import { conditioning } from './fitness-state';
import type { Pair } from './lines';
import { cap, gen, wage } from './util';
import {
  DEBT_HIGH,
  SW_AWAKE_AGE,
  PARTNER_USD,
  startupCosts,
  RESERVE_SHARE,
  maxCustomers,
  FEE_USD,
  SW_JOB,
  SW_LOAN_MARGIN,
  SW_LOAN_TERM,
  VEST_YEARS,
  isEngineer,
  loanPayoff,
  peekSw,
  stakeValue,
  startupPrice,
  startupValue,
  swLegacyOf,
  swNetWorth,
  swOf,
  vested,
  type SwExt,
  type SwLegacy,
  type SwStartup,
} from './software-state';

const T = (c: Ctx, p: Pair) => c.t(p[0], p[1]);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const free = (c: Ctx) => c.p.jailYears === 0 && !c.p.retired;
const wf = (p: Player) => getCountry(p.countryId).wageFactor;
const ENGINEER = BASE_JOBS.find((j) => j.id === SW_JOB)!;
const salaryAt = (c: Ctx, level: number) => salaryFor(ENGINEER, level, wf(c.p));

// ------------------------------------------------------------------ names (made up; no real company is named)

/** Employers of the offer. Index stored in SwStake.firm. */
const EMPLOYERS: Pair[] = [
  ['Northwind Labs', 'Poyraz Yazılım'],
  ['Bluefin Systems', 'Lüfer Sistem'],
  ['Kestrel Cloud', 'Kerkenez Bulut'],
  ['Harbor Data', 'Liman Veri'],
  ['Orchard Apps', 'Bahçe Uygulama'],
  ['Copperline', 'Bakırhat Teknoloji'],
];
/** The big project of the year (base.sw_project), each once per life before any repeats. */
const PROJECTS: Pair[] = [
  ['the hospital appointment system', 'hastane randevu sistemi'],
  ['the ferry ticket app', 'vapur bileti uygulaması'],
  ['a bank’s card payment screen', 'bir bankanın kartla ödeme ekranı'],
  ['the warehouse tracking system', 'depo takip sistemi'],
  ['the school grades portal', 'okul not sistemi'],
  ['a supermarket chain’s online orders', 'bir market zincirinin internet siparişleri'],
  ['the city’s bus timetable app', 'belediyenin otobüs saatleri uygulaması'],
  ['the pharmacy stock system', 'eczane stok sistemi'],
];
/** What the small business sells, and to whom. */
const IDEAS: Pair[] = [
  ['booking software for barbershops', 'berberler için randevu programı'],
  ['stock tracking for corner shops', 'bakkallar için stok takip programı'],
  ['invoicing for craftsmen', 'esnaf için fatura programı'],
  ['a timetable app for driving schools', 'sürücü kursları için ders programı uygulaması'],
  ['order software for small bakeries', 'küçük fırınlar için sipariş programı'],
];
const STARTUP_NAMES = ['Kodlama Atölyesi', 'Pusula Yazılım', 'Ayva Soft', 'Martı Bilişim', 'İncir Labs', 'Defne Dijital'];
const STARTUP_NAMES_EN = ['Codeworks', 'Compass Software', 'Quince Soft', 'Gull Digital', 'Fig Labs', 'Laurel Digital'];
const firm = (c: Ctx, i: number) => T(c, EMPLOYERS[i % EMPLOYERS.length]);
const project = (c: Ctx, i: number) => T(c, PROJECTS[i % PROJECTS.length]);
const idea = (c: Ctx, i: number) => T(c, IDEAS[i % IDEAS.length]);
const bizName = (c: Ctx, i: number) => c.t(STARTUP_NAMES_EN[i % STARTUP_NAMES_EN.length], STARTUP_NAMES[i % STARTUP_NAMES.length]);

// ------------------------------------------------------------------ 1. hiring: the technical interview and the offer

export const INTERVIEW = 'base.sw_interview';
export const OFFER = 'base.sw_offer';
/** The paid interview course, in US dollars before the wage factor. */
export const COURSE_USD = 1500;
/** Signing bonus as a share of the first year's salary; shares are worth GRANT_SHARE of it on the day. */
export const BONUS_SHARE = 0.15;
export const GRANT_SHARE = 0.6;

/** The job board hands an engineering application here instead of rolling the hire at once. */
export const takesInterview = (jobId: string) => jobId === SW_JOB;
export function startInterview(c: Ctx, level: number): string {
  swOf(c.p).apply = level;
  return '';
}

/** A friend close enough to put your name forward. */
const referrer = (c: Ctx) =>
  c.h
    .relatives('friend')
    .filter((r) => r.rel.closeness >= 55 && c.h.ageOf(r.person) >= 22)
    .sort((a, b) => b.rel.closeness - a.rel.closeness)[0];
/** Something you built that you can show: the family's coding lessons, a business of your own, or a shipped project. */
const hasPortfolio = (c: Ctx) => {
  const sw = peekSw(c.p);
  return !!sw && (sw.kidCoder !== undefined || !!sw.startup || !!sw.ended || sw.shipped > 0);
};

/** Pass chance for each way of preparing. No RNG. */
export function interviewOdds(c: Ctx, prep: 'algo' | 'portfolio' | 'referral' | 'course'): number {
  const sm = c.p.stats.smarts;
  if (prep === 'algo') return clamp(0.3 + sm / 200, 0.2, 0.8);
  if (prep === 'portfolio') return clamp((hasPortfolio(c) ? 0.55 : 0.3) + sm / 300, 0.2, 0.85);
  if (prep === 'referral') return clamp(0.6 + sm / 400, 0.3, 0.88);
  return clamp(0.5 + sm / 300, 0.3, 0.85);
}

const FAIL_WHY: Record<string, Pair> = {
  algo: ['The second question was a graph problem you had skipped. You ran out of time halfway through.', 'İkinci soru atladığın bir graf problemiydi. Yarısında süre bitti.'],
  portfolio: ['They liked the project but asked how it would handle ten thousand users. You had not thought about that.', 'Projeyi beğendiler ama on bin kullanıcıyı nasıl kaldıracağını sordular. Bunu hiç düşünmemiştin.'],
  referral: ['The referral got you in the room, but the live coding round was yours alone, and it went badly.', 'Referans seni odaya soktu ama canlı kodlama turunda yalnızdın ve kötü geçti.'],
  course: ['The course taught you the usual questions. They asked an unusual one.', 'Kurs sana alışılmış soruları öğretmişti. Onlar alışılmadık bir şey sordu.'],
};
const PASS_WHY: Record<string, Pair> = {
  algo: ['Two weeks of practice questions paid off: you had seen the pattern before.', 'İki haftalık soru çalışması işe yaradı: kalıbı daha önce görmüştün.'],
  portfolio: ['You showed something you had built yourself. They asked more questions about it than about the puzzle.', 'Kendi yaptığın bir şeyi gösterdin. Bulmacadan çok onu sordular.'],
  referral: ['Your friend’s word carried weight: the panel started from yes.', 'Arkadaşının sözü ağır bastı: mülakat evetten başladı.'],
  course: ['The course’s mock interviews took the panic out of it.', 'Kursun deneme mülakatları paniği aldı götürdü.'],
};

function interviewChoice(prep: 'algo' | 'portfolio' | 'referral' | 'course', label: (c: Ctx) => string, extra: Partial<ChoiceDef> = {}): ChoiceDef {
  return {
    id: prep,
    label,
    ...extra,
    resolve: (c) => {
      const sw = swOf(c.p);
      if (sw.apply === undefined) return c.t('The interview was cancelled.', 'Mülakat iptal oldu.');
      sw.interviews = (sw.interviews ?? 0) + 1;
      if (prep === 'course') {
        c.h.money(-wage(c, COURSE_USD), 'education');
        sw.course = c.s.year;
      }
      if (prep === 'algo') c.h.stat('happiness', -2);
      const ok = c.rng.chance(interviewOdds(c, prep));
      const friend = prep === 'referral' ? referrer(c) : undefined;
      if (friend) c.h.closeness(friend.person.id, ok ? 4 : -6);
      const why = c.t(' Why: ', ' Neden: ') + T(c, (ok ? PASS_WHY : FAIL_WHY)[prep]);
      if (!ok) {
        delete sw.apply;
        c.h.stat('happiness', -3);
        const hurt = friend ? c.t(` ${friend.person.firstName} had vouched for you and went quiet for a while.`, ` Sana kefil olan ${friend.person.firstName} bir süre sesini çıkarmadı.`) : '';
        return c.t('They thanked you for your time and went with someone else.', 'Zaman ayırdığın için teşekkür ettiler, başkasını seçtiler.') + why + hurt;
      }
      return c.t('The panel said yes. HR will call with an offer.', 'Mülakat olumlu geçti. İnsan kaynakları teklifle arayacak.') + why;
    },
    next: (c) => (peekSw(c.p)?.apply !== undefined ? OFFER : undefined),
  };
}

const interviewEvent: EventDef = {
  id: INTERVIEW,
  category: 'work',
  scheduled: true, // opened by an engineering application on the job board
  minAge: 18,
  title: (c) => c.t('The technical interview', 'Teknik mülakat'),
  text: (c) =>
    c.t(
      'Two rounds: live coding on a shared screen, then an hour on how you would design a real system. You have two weeks. How do you get ready?',
      'İki tur: ortak ekranda canlı kodlama, sonra gerçek bir sistemi nasıl kuracağın üzerine bir saat. İki haftan var. Nasıl hazırlanırsın?',
    ),
  choices: [
    interviewChoice('algo', (c) => c.t('Grind practice questions every evening', 'Her akşam soru çöz')),
    interviewChoice('portfolio', (c) => (hasPortfolio(c) ? c.t('Show them something you built', 'Kendi yaptığın bir şeyi göster') : c.t('Build a small project to show (you have none yet)', 'Gösterecek küçük bir proje yap (henüz yok)'))),
    interviewChoice('referral', (c) => (referrer(c) ? c.t(`Ask ${referrer(c)!.person.firstName} to refer you`, `${referrer(c)!.person.firstName} senin için referans olsun`) : c.t('Ask a friend to refer you', 'Bir arkadaşın referans olsun')), {
      requires: (c) => !!referrer(c),
      requiresLabel: 'No close friend in tech',
    }),
    interviewChoice('course', (c) => c.t(`Pay for an interview course (${c.h.fmt(wage(c, COURSE_USD))})`, `Mülakat kursuna yazıl (${c.h.fmt(wage(c, COURSE_USD))})`), {
      requires: (c) => c.p.money >= wage(c, COURSE_USD),
      requiresLabel: 'Not enough money',
    }),
  ],
};

function hire(c: Ctx): { level: number; salary: number } {
  const sw = swOf(c.p);
  const level = Math.min(sw.apply ?? 0, ENGINEER.titles.length - 1);
  delete sw.apply;
  c.h.setJob(SW_JOB);
  if (level > 0) {
    c.p.jobLevel = level;
    c.p.jobTitle = c.h.jobTitle();
  }
  // a stake from an earlier employer stops vesting the day you change jobs
  if (sw.stake && sw.stake.left === undefined && !sw.stake.inherited) sw.stake.left = c.s.year;
  sw.next = c.s.year + 1;
  c.h.stat('happiness', 6);
  return { level, salary: salaryAt(c, level) };
}

const offerEvent: EventDef = {
  id: OFFER,
  category: 'work',
  scheduled: true, // opened by a passed interview
  minAge: 18,
  setup: (c) => {
    // the employer is picked by the year, not the rng: the same in both languages
    c.vars.firm = (c.s.year + c.p.birthYear) % EMPLOYERS.length;
    const lvl = peekSw(c.p)?.apply ?? 0;
    c.vars.salary = salaryAt(c, lvl);
    c.vars.bonus = Math.round(salaryAt(c, lvl) * BONUS_SHARE);
    c.vars.grant = Math.round(salaryAt(c, lvl) * GRANT_SHARE);
  },
  title: (c) => c.t(`An offer from ${firm(c, Number(c.vars.firm ?? 0))}`, `${firm(c, Number(c.vars.firm ?? 0))} teklif verdi`),
  text: (c) => {
    const f = (k: string) => c.h.fmt(Number(c.vars[k] ?? 0));
    return c.p.countryId === 'tr'
      ? c.t(
          `Salary ${f('salary')} a year. HR asks one more thing: a signing bonus of ${f('bonus')} now, or a partnership share in the company worth ${f('grant')} today, earned over ${VEST_YEARS} years. Shares like this are rare here; the company may grow, be sold, or close.`,
          `Maaş yıllık ${f('salary')}. İnsan kaynakları bir şey daha soruyor: şimdi ${f('bonus')} imza primi mi, yoksa bugün ${f('grant')} değerinde, ${VEST_YEARS} yılda hak edilen bir ortaklık payı mı? Burada böyle paylar az görülür; şirket büyüyebilir, satılabilir ya da kapanabilir.`,
        )
      : c.t(
          `Salary ${f('salary')} a year. HR asks one more thing: a signing bonus of ${f('bonus')} now, or equity worth ${f('grant')} today that vests over ${VEST_YEARS} years. The company may grow, be bought, or fold.`,
          `Maaş yıllık ${f('salary')}. İnsan kaynakları bir şey daha soruyor: şimdi ${f('bonus')} imza primi mi, yoksa bugün ${f('grant')} değerinde, ${VEST_YEARS} yılda hak edilen bir şirket payı mı? Şirket büyüyebilir, satılabilir ya da batabilir.`,
        );
  },
  choices: [
    {
      id: 'bonus',
      label: (c) => c.t(`Take the signing bonus (${c.h.fmt(Number(c.vars.bonus ?? 0))})`, `İmza primini al (${c.h.fmt(Number(c.vars.bonus ?? 0))})`),
      tone: 'good',
      resolve: (c) => {
        if (peekSw(c.p)?.apply === undefined) return '';
        const { salary } = hire(c);
        const bonus = Math.round(salary * BONUS_SHARE);
        c.h.money(bonus, 'work');
        return c.t(`You signed with ${firm(c, Number(c.vars.firm))}. The bonus was in your account on Friday.`, `${firm(c, Number(c.vars.firm))} ile imzaladın. Prim cuma günü hesabındaydı.`);
      },
    },
    {
      id: 'equity',
      label: (c) => c.t(`Take the shares (${c.h.fmt(Number(c.vars.grant ?? 0))} today)`, `Payı al (bugün ${c.h.fmt(Number(c.vars.grant ?? 0))})`),
      tone: 'big',
      resolve: (c) => {
        if (peekSw(c.p)?.apply === undefined) return '';
        const { salary } = hire(c);
        const sw = swOf(c.p);
        sw.stake = { firm: Number(c.vars.firm), grant: Math.round(salary * GRANT_SHARE), mult: 1, since: c.s.year };
        return c.t(
          `You signed with ${firm(c, Number(c.vars.firm))} and took the shares. A quarter of them is yours after each year you stay.`,
          `${firm(c, Number(c.vars.firm))} ile imzaladın ve payı seçtin. Kaldığın her yılın sonunda dörtte biri senin olacak.`,
        );
      },
    },
    {
      id: 'haggle',
      label: (c) => c.t('Ask for a bigger bonus', 'Daha yüksek prim iste'),
      badge: 'Risky',
      resolve: (c) => {
        const sw = swOf(c.p);
        if (sw.apply === undefined) return '';
        if (c.rng.chance(0.25)) {
          delete sw.apply;
          c.h.stat('happiness', -5);
          return c.t('They said they had another candidate ready. The offer was withdrawn the next morning.', 'Hazırda başka bir aday olduğunu söylediler. Teklif ertesi sabah geri çekildi.');
        }
        const { salary } = hire(c);
        const bonus = Math.round(salary * BONUS_SHARE * 1.6);
        c.h.money(bonus, 'work');
        return c.t(`HR came back with ${c.h.fmt(bonus)}. You signed before they could change their minds.`, `İnsan kaynakları ${c.h.fmt(bonus)} ile döndü. Fikirlerini değiştirmeden imzaladın.`);
      },
    },
  ],
};

// ------------------------------------------------------------------ 2. the big project every second year

export const PROJECT = 'base.sw_project';
export const PROJECT_EVERY = 2;
/** Tech debt added every year in the job (new code always takes a few shortcuts). */
export const DEBT_DRIFT = 3;

/** The next project kind: one this life has not had, starting after the last one. No RNG. */
export function nextProject(sw: SwExt): number {
  const start = ((sw.proj ?? -1) + 3) % PROJECTS.length;
  for (let k = 0; k < PROJECTS.length; k++) {
    const i = (start + k) % PROJECTS.length;
    if (!sw.done?.includes(i)) return i;
  }
  return start;
}
/** How hard this project is: its size plus the debt under it, 0..100. No RNG. */
export const projectRisk = (sw: SwExt, kind: number) => clamp(Math.round(25 + (kind % 3) * 8 + sw.debt / 2), 0, 100);

export type Plan = 'cut' | 'crunch' | 'refactor';
/** Chance a plan works. No RNG. */
export function planOdds(c: Ctx, plan: Plan, risk: number): number {
  if (plan === 'cut') return clamp(0.88 - risk / 250, 0.3, 0.9);
  if (plan === 'crunch') return clamp(0.55 + c.p.stats.smarts / 400 - risk / 250 + conditioning(c.p, c.s.year).readiness / 100, 0.15, 0.85);
  return clamp(0.5 + c.p.stats.smarts / 300, 0.3, 0.85);
}

const WHY = {
  scope: ['Cutting the scope left the team a plan it could finish.', 'Kapsamı küçültmek ekibe bitirebileceği bir plan bıraktı.'] as Pair,
  scopeBad: ['Even the smaller plan hit a wall: the part you kept was the hard part.', 'Küçülen plan bile duvara çarptı: tuttuğunuz parça zor olan parçaydı.'] as Pair,
  debtHigh: ['Old shortcuts in the code slowed every change.', 'Koddaki eski kestirmeler her değişikliği yavaşlattı.'] as Pair,
  debtLow: ['The code under it was clean, so changes went in without surprises.', 'Altındaki kod temizdi; değişiklikler sürprizsiz girdi.'] as Pair,
  fit: ['You held up through the long weeks; the exercise paid off.', 'Uzun haftalara dayandın; spor işe yaradı.'] as Pair,
  tired: ['Tired people make mistakes, and by the sixth week of overtime the team did.', 'Yorgun insan hata yapar; fazla mesainin altıncı haftasında ekip de yaptı.'] as Pair,
  smart: ['You saw the tricky part early and solved it first.', 'Zor kısmı erken gördün ve önce onu çözdün.'] as Pair,
  refactorYes: ['Your manager read the numbers and gave you the time.', 'Yöneticin rakamlara baktı ve zamanı verdi.'] as Pair,
  refactorNo: ['Your manager wanted features, not a cleaner codebase, and gave you a week instead of a month.', 'Yöneticin daha temiz kod değil yeni özellik istiyordu; bir ay yerine bir hafta verdi.'] as Pair,
};

/** "Why: ..." from the plan, the debt, the body and the mind (the boxer's "why you won" for a project). No RNG. */
function projectWhy(c: Ctx, plan: Plan, ok: boolean, debtBefore: number): string {
  const out: Pair[] = [];
  if (plan === 'cut') out.push(ok ? WHY.scope : WHY.scopeBad);
  if (plan === 'refactor') out.push(ok ? WHY.refactorYes : WHY.refactorNo);
  if (plan === 'crunch') {
    const r = conditioning(c.p, c.s.year).readiness;
    if (ok && r >= 2) out.push(WHY.fit);
    else if (!ok && r < 2) out.push(WHY.tired);
    else if (ok && c.p.stats.smarts >= 70) out.push(WHY.smart);
  }
  if (plan !== 'refactor') {
    if (debtBefore >= DEBT_HIGH && !ok) out.push(WHY.debtHigh);
    else if (debtBefore < 35 && ok) out.push(WHY.debtLow);
  }
  return out.length ? c.t(' Why: ', ' Neden: ') + out.map((p) => T(c, p)).join(' ') : '';
}

/** A high debt can bring the system down weeks later. Returns the extra line (empty when it held). */
function crashCheck(c: Ctx, sw: SwExt, kind: number): string {
  if (sw.debt < DEBT_HIGH || !c.rng.chance((sw.debt - 40) / 150)) return '';
  sw.crash = c.s.year;
  addVariedPerformance(c.s, -6);
  c.h.stat('happiness', -4);
  c.h.stat('health', -2);
  return c.t(
    ` Three weeks later ${project(c, kind)} went down at 3 a.m. The shortcuts had caught up with it; you spent the night bringing it back.`,
    ` Üç hafta sonra ${project(c, kind)} gece üçte çöktü. Kestirmeler sonunda yetişmişti; geceyi onu ayağa kaldırarak geçirdin.`,
  );
}

function plan(planId: Plan, label: (c: Ctx) => string, extra: Partial<ChoiceDef> = {}): ChoiceDef {
  return {
    id: planId,
    label,
    ...extra,
    resolve: (c) => {
      const sw = swOf(c.p);
      const kind = Number(c.vars.kind ?? 0);
      const risk = projectRisk(sw, kind);
      const before = sw.debt;
      sw.proj = kind;
      sw.done = [...(sw.done ?? []).filter((k) => k !== kind), kind].slice(-PROJECTS.length + 1);
      const ok = c.rng.chance(planOdds(c, planId, risk));
      let line: string;
      if (planId === 'cut') {
        // a smaller scope leaves room to do it properly
        sw.debt = clamp(sw.debt - 2, 0, 100);
        addVariedPerformance(c.s, ok ? 5 : -4);
        if (ok) recordCareerEvidence(c.s, 'deliver');
        line = ok
          ? c.t(`You shipped a cut-down version of ${project(c, kind)} on the day you promised.`, `${cap(project(c, kind))} küçültülmüş haliyle söz verdiğin gün yayına girdi.`)
          : c.t(`Even the cut-down version of ${project(c, kind)} slipped by two months.`, `Küçültülmüş ${project(c, kind)} bile iki ay gecikti.`);
      } else if (planId === 'crunch') {
        sw.debt = clamp(sw.debt + 12, 0, 100);
        c.h.stat('health', -4);
        c.h.stat('happiness', -3);
        // evenings at the office are evenings away from home
        const partner = c.h.partner();
        if (partner) c.h.closeness(partner.person.id, -6);
        for (const k of c.h.relatives('child').filter((r) => c.h.ageOf(r.person) < 18)) c.h.closeness(k.person.id, -3);
        addVariedPerformance(c.s, ok ? 9 : -6);
        if (ok) recordCareerEvidence(c.s, 'deliver');
        const home = partner ? c.t(` ${partner.person.firstName} ate dinner alone most nights.`, ` ${partner.person.firstName} çoğu akşam yemeği yalnız yedi.`) : '';
        line = (ok
          ? c.t(`Full scope, on time: ${project(c, kind)} went live and the client sent a cake.`, `Tam kapsam, tam vaktinde: ${project(c, kind)} yayına girdi, müşteri pasta yolladı.`)
          : c.t(`Weeks of overtime and ${project(c, kind)} still missed the date.`, `Haftalarca fazla mesaiye rağmen ${project(c, kind)} yine de tarihi kaçırdı.`)) + home;
      } else {
        sw.debt = clamp(sw.debt - (ok ? 30 : 10), 0, 100);
        addVariedPerformance(c.s, ok ? 3 : -5);
        if (ok) recordCareerEvidence(c.s, 'design');
        line = ok
          ? c.t(`You spent a month clearing the old shortcuts, then built ${project(c, kind)} on solid ground.`, `Bir ay eski kestirmeleri temizledin, sonra ${project(c, kind)} sağlam zeminde kuruldu.`)
          : c.t(`You cleaned up what a week allowed. ${cap(project(c, kind))} went out late and your manager noticed.`, `Bir haftanın izin verdiği kadarını temizledin. ${cap(project(c, kind))} geç çıktı, yöneticin de fark etti.`);
      }
      if (ok) {
        sw.shipped++;
        // the system the family will mention: the first one shipped, or a full-scope one shipped through a crunch
        if (!sw.built || planId === 'crunch') sw.built = { kind, year: c.s.year };
      } else sw.failed++;
      sw.next = c.s.year + PROJECT_EVERY;
      return line + projectWhy(c, planId, ok, before) + crashCheck(c, sw, kind);
    },
    tone: planId === 'crunch' ? 'big' : 'good',
  };
}

const projectEvent: EventDef = {
  id: PROJECT,
  category: 'work',
  scheduled: true, // softwareLate, every second year in the job
  repeat: 'repeatable',
  when: (c) => isEngineer(c),
  setup: (c) => {
    const sw = swOf(c.p);
    c.vars.kind = nextProject(sw);
    c.vars.debt = sw.debt;
    c.vars.risk = projectRisk(sw, Number(c.vars.kind));
  },
  title: (c) => c.t(`This year’s project: ${project(c, Number(c.vars.kind ?? 0))}`, `Bu yılın projesi: ${project(c, Number(c.vars.kind ?? 0))}`),
  text: (c) => {
    const d = Number(c.vars.debt ?? 0);
    const debtWord = d >= DEBT_HIGH ? c.t('heavy', 'ağır') : d >= 35 ? c.t('noticeable', 'hissedilir') : c.t('light', 'hafif');
    return c.t(
      `Six months, a big scope and a client who already announced the date. The tech debt under the code is ${debtWord} (${d}/100). Your manager asks for your plan.`,
      `Altı ay, büyük bir kapsam ve tarihi çoktan duyurmuş bir müşteri. Kodun altındaki teknik borç ${debtWord} (${d}/100). Yöneticin planını soruyor.`,
    );
  },
  choices: [
    plan('cut', (c) => c.t('Cut the scope, ship on time', 'Kapsamı küçült, zamanında teslim et')),
    plan('crunch', (c) => c.t('Keep it all: overtime until it ships', 'Hepsini yap: bitene kadar fazla mesai'), { badge: 'Risky' }),
    plan('refactor', (c) => c.t('Ask for time to pay down the tech debt first', 'Önce teknik borcu temizlemek için zaman iste')),
  ],
};


// ------------------------------------------------------------------ 3. a software business of your own

export const FOUND = 'base.sw_found';
export const STARTUP = 'base.sw_startup';
/** A year of servers, a company registration and an accountant, in US dollars before the wage factor. */
export const FOUND_USD = 6000;
/** Yearly chance a bigger rival takes a third of the customers (plus debt/500). */
export const RIVAL_CHANCE = 0.08;

const foundCost = (c: Ctx) => wage(c, FOUND_USD);
const bossCompany = (c: Ctx) => !!companyOf(c.p);
export const startupOf = (p: Player): SwStartup | undefined => peekSw(p)?.startup;
/** Worked in software long enough to try it: two years as an engineer now, or ever reached Software Engineer. */
const knowsTrade = (c: Ctx) => (c.p.jobId === SW_JOB && c.p.jobYears >= 2) || (peekSw(c.p)?.shipped ?? 0) > 0;

export function swLoanFor(principal: number, countryId: string) {
  const rate = mortgageRate(countryId) + SW_LOAN_MARGIN;
  const payment = Math.ceil(annuity(principal, rate, SW_LOAN_TERM));
  return { balance: payment * SW_LOAN_TERM, payment, yearsLeft: SW_LOAN_TERM, term: SW_LOAN_TERM, principal: Math.round(principal), rate };
}

function openStartup(c: Ctx, mode: 'side' | 'full', cash: number): SwStartup {
  const sw = swOf(c.p);
  const n = (c.s.year + c.p.birthYear + (sw.ended ? 1 : 0)) % STARTUP_NAMES.length;
  const st: SwStartup = { uid: `${c.p.id}-${c.s.year}`, idea: Number(c.vars.idea ?? 0), name: n, founded: c.s.year, mode, customers: 0, cash, debt: 10, next: c.s.year + 1, peak: 0 };
  sw.startup = st;
  return st;
}

const foundEvent: EventDef = {
  id: FOUND,
  category: 'money',
  scheduled: true, // opened by the activity
  minAge: 21,
  setup: (c) => {
    c.vars.idea = (c.s.year + c.p.stats.smarts) % IDEAS.length;
    c.vars.cost = foundCost(c);
    c.vars.loan = foundCost(c) * 3;
    c.vars.pay = swLoanFor(foundCost(c) * 3, c.p.countryId).payment;
  },
  title: (c) => c.t('Your own software business', 'Kendi yazılım işin'),
  text: (c) => {
    const f = (k: string) => c.h.fmt(Number(c.vars[k] ?? 0));
    return c.t(
      `The idea: ${idea(c, Number(c.vars.idea ?? 0))}. A year of servers, the company papers and an accountant cost about ${f('cost')}. Each customer would pay about ${c.h.fmt(wage(c, FEE_USD))} a year. On evenings it is just you; full time, a friend joins half time for ${c.h.fmt(wage(c, PARTNER_USD))} a year, and you live on what the company makes.`,
      `Fikir: ${idea(c, Number(c.vars.idea ?? 0))}. Bir yıllık sunucu, şirket kuruluşu ve muhasebeci yaklaşık ${f('cost')}. Her müşteri yılda yaklaşık ${c.h.fmt(wage(c, FEE_USD))} öder. Akşamları yaparsan sadece sensin; tam zamanlıda bir arkadaşın yarı zamanlı katılır, yılda ${c.h.fmt(wage(c, PARTNER_USD))} alır, sen de şirketin kazandığıyla geçinirsin.`,
    );
  },
  choices: [
    {
      id: 'side',
      label: (c) => c.t(`Build it on evenings, keep your job (${c.h.fmt(Number(c.vars.cost ?? 0))})`, `Akşamları yap, işini bırakma (${c.h.fmt(Number(c.vars.cost ?? 0))})`),
      requires: (c) => !!c.p.jobId && c.p.money >= Number(c.vars.cost ?? 0),
      requiresLabel: 'Needs a job and the money',
      resolve: (c) => {
        if (startupOf(c.p)) return '';
        const cost = Number(c.vars.cost);
        c.h.money(-cost, 'companyCapital');
        const st = openStartup(c, 'side', cost);
        return c.t(`${bizName(c, st.name)} was registered on a Tuesday. You wrote the first lines that night, after work.`, `${bizName(c, st.name)} bir salı günü kuruldu. İlk satırları o gece, işten sonra yazdın.`);
      },
    },
    {
      id: 'full',
      label: (c) => c.t(`Quit and go all in from savings (${c.h.fmt(Number(c.vars.cost ?? 0) * 2)})`, `İşi bırak, birikimle tam gaz (${c.h.fmt(Number(c.vars.cost ?? 0) * 2)})`),
      requires: (c) => c.p.money >= Number(c.vars.cost ?? 0) * 2,
      requiresLabel: 'Not enough money',
      tone: 'big',
      resolve: (c) => {
        if (startupOf(c.p)) return '';
        const cost = Number(c.vars.cost) * 2;
        c.h.money(-cost, 'companyCapital');
        const quit = !!c.p.jobId;
        if (quit) c.h.setJob(null);
        const st = openStartup(c, 'full', cost);
        return c.t(
          `${quit ? 'You handed in your notice. ' : ''}${bizName(c, st.name)} is your job now: two years of savings, one laptop.`,
          `${quit ? 'İstifanı verdin. ' : ''}Artık işin ${bizName(c, st.name)}: iki yıllık birikim, bir dizüstü bilgisayar.`,
        );
      },
    },
    {
      id: 'loan',
      label: (c) => c.t(`Small-business loan, full time (${c.h.fmt(Number(c.vars.loan ?? 0))}, ${c.h.fmt(Number(c.vars.pay ?? 0))} a year)`, `KOBİ kredisiyle tam zamanlı (${c.h.fmt(Number(c.vars.loan ?? 0))}, yılda ${c.h.fmt(Number(c.vars.pay ?? 0))})`),
      badge: 'Risky',
      // the bank wants to see a salary today (the instalment within a third of it)
      requires: (c) => c.p.jobId === SW_JOB && Number(c.vars.pay ?? 0) <= salaryAt(c, c.p.jobLevel) * 0.33,
      requiresLabel: 'The bank will not lend',
      tone: 'big',
      resolve: (c) => {
        if (startupOf(c.p)) return '';
        const principal = Number(c.vars.loan);
        c.h.setJob(null);
        const st = openStartup(c, 'full', principal);
        st.loan = swLoanFor(principal, c.p.countryId);
        return c.t(
          `The bank lent ${bizName(c, st.name)} ${c.h.fmt(principal)}. You handed in your notice. The first instalment is due next year, whatever happens.`,
          `Banka ${bizName(c, st.name)} için ${c.h.fmt(principal)} kredi verdi. İstifanı verdin. İlk taksit seneye, ne olursa olsun.`,
        );
      },
    },
    {
      id: 'later',
      label: (c) => c.t('Not yet', 'Şimdi değil'),
      resolve: (c) => {
        const used = c.p.actionsThisYear.sw_found ?? 0;
        if (used > 0) c.p.actionsThisYear.sw_found = used - 1;
        return '';
      },
    },
  ],
};

/** The decision the business brings this year, from its state. No RNG. */
export type Moment = 'customers' | 'crunch' | 'offer' | 'grow';
export function startupMoment(c: Ctx, st: SwStartup): Moment {
  const year = c.s.year - st.founded;
  if (year <= 2 && st.customers < 8) return 'customers';
  // losing money two years running and not on its way (fewer than a break-even's worth of customers)
  if ((st.lossYears ?? 0) >= 2 && st.customers < 15) return 'crunch';
  if (st.customers >= Math.min(20, maxCustomers(st)) && year >= 3) return 'offer';
  if (st.customers < 8) return 'customers';
  return 'grow';
}
/** The "grow" card of a year that lost money or customers must not call it a good one (S2-08). No RNG. */
const roughYear = (c: Ctx, st: SwStartup) => (st.last ?? 0) < 0 || st.lostY === c.s.year;
/** Why customers are few: a new product, one its customers left, or one that never caught on. No RNG. */
function fewCustomers(c: Ctx, st: SwStartup): string {
  if (st.peak >= 4 && st.customers <= st.peak / 2)
    return st.customers
      ? c.t(` At its best it had ${st.peak}; most of them have left. Where do you spend the year?`, ` En iyi zamanında ${st.peak} müşterin vardı, çoğu gitti. Yılı nereye harcarsın?`)
      : c.t(` At its best it had ${st.peak}; they have all left. Where do you spend the year?`, ` En iyi zamanında ${st.peak} müşterin vardı, hepsi gitti. Yılı nereye harcarsın?`);
  return c.s.year - st.founded <= 2 && st.customers < 3
    ? c.t(' Nobody knows the product yet. Where do you spend the year?', ' Ürünü henüz kimse bilmiyor. Yılı nereye harcarsın?')
    : c.t(' Few people know the product. Where do you spend the year?', ' Ürünü bilen az. Yılı nereye harcarsın?');
}
const revenueOf = (c: Ctx, st: SwStartup) => st.customers * wage(c, FEE_USD);
const costOf = (c: Ctx, st: SwStartup) => startupCosts(st, wf(c.p));
/** What a buyer offers this year (seeded by the uid and year, the same in both languages). */
const offerFor = (c: Ctx, st: SwStartup) => startupPrice(st, wf(c.p), 0.85 + ((c.s.year * 7 + st.founded) % 6) / 10);

function closeStartup(c: Ctx, st: SwStartup, end: 'sold' | 'closed'): void {
  const sw = swOf(c.p);
  if (st.loan && st.loan.balance > 0) sw.loan = st.loan;
  sw.ended = { name: st.name, idea: st.idea, peak: st.peak, end, year: c.s.year };
  delete sw.startup;
}
/**
 * The founder takes back the cash left in the company (closing or selling). V2.1 P0: booked as a company sale (capital
 * coming back once), not as a yearly distribution, so it never counts as usable income (economy.ts usableOutside).
 */
function emptyTill(c: Ctx, st: SwStartup): number {
  const left = Math.max(0, st.cash);
  if (left > 0) c.h.money(left, 'companySale');
  st.cash = 0;
  return left;
}
/** Pays what the loan still needs from the sale or from savings. */
function clearLoan(c: Ctx, st: SwStartup): number {
  const owed = loanPayoff(st.loan);
  if (owed > 0) c.h.money(-owed, 'loan');
  delete st.loan;
  return owed;
}
/** The software business sold to pay the founder's debts (debt-cascade.ts), at the price a buyer offers this year. No RNG. */
export function startupForSale(c: Ctx): ForSale | undefined {
  const st = startupOf(c.p);
  if (!st) return undefined;
  const price = offerFor(c, st);
  const value = price - loanPayoff(st.loan);
  if (value <= 0) return undefined;
  const n = bizName(c, st.name);
  return {
    what: [`${n}, your software business`, `${n} adlı yazılım işini`],
    value,
    sell: (x) => {
      const own = startupOf(x.p)!;
      x.h.money(price, 'companySale');
      clearLoan(x, own);
      own.cash = 0;
      closeStartup(x, own, 'sold');
      return value;
    },
  };
}
const sameBiz = (c: Ctx) => startupOf(c.p)?.uid === String(c.vars.uid ?? '');

const startupEvent: EventDef = {
  id: STARTUP,
  category: 'money',
  scheduled: true, // softwareLate, every year for the first three years, then every second year
  repeat: 'repeatable',
  when: (c) => !!startupOf(c.p) && c.p.jailYears === 0,
  setup: (c) => {
    const st = startupOf(c.p);
    if (!st) return;
    c.vars.uid = st.uid;
    c.vars.moment = startupMoment(c, st);
    c.vars.offer = offerFor(c, st);
    c.vars.owed = loanPayoff(st.loan);
    c.vars.cash = st.cash;
    c.vars.ads = wage(c, 2500);
    c.vars.topup = wage(c, 3000);
    st.next = c.s.year + (c.s.year - st.founded < 2 ? 1 : 2);
  },
  title: (c) => {
    const st = startupOf(c.p);
    const n = st ? bizName(c, st.name) : '';
    const m = c.vars.moment as Moment;
    return m === 'customers'
      ? c.t(`${n}: finding customers`, `${n}: müşteri arayışı`)
      : m === 'crunch'
        ? c.t(`${n}: the money is running out`, `${n}: para bitiyor`)
        : m === 'offer'
          ? c.t(`Someone wants to buy ${n}`, `${n} için alıcı çıktı`)
          : st && roughYear(c, st)
            ? c.t(`${n}: after a rough year`, `${n}: zor bir yılın ardından`)
            : c.t(`${n} is paying its way`, `${n} kendini döndürüyor`);
  },
  text: (c) => {
    const st = startupOf(c.p);
    if (!st) return c.t('The company is gone.', 'Şirket artık yok.');
    const f = (n: number) => c.h.fmt(n);
    const base = c.t(
      `${st.customers} paying customers, ${f(st.cash)} in the company account${st.loan ? `, a bank loan with ${f(loanPayoff(st.loan))} left` : ''}.`,
      `${st.customers} ödeme yapan müşteri, şirket hesabında ${f(st.cash)}${st.loan ? `, bankaya ${f(loanPayoff(st.loan))} kalan kredi` : ''}.`,
    );
    const m = c.vars.moment as Moment;
    const ask =
      m === 'customers'
        ? fewCustomers(c, st)
        : m === 'crunch'
          ? c.t(' The servers bill comes next month and the account cannot cover it.', ' Gelecek ay sunucu faturası geliyor ve hesap karşılamıyor.')
          : m === 'offer'
            ? c.t(` A bigger software company offers ${f(Number(c.vars.offer))} for all of it.`, ` Daha büyük bir yazılım şirketi tamamı için ${f(Number(c.vars.offer))} öneriyor.`)
            : roughYear(c, st)
              ? c.t(' A rough year. What do you do now?', ' Zor bir yıl oldu. Şimdi ne yaparsın?')
              : c.t(' A good year. What do you do with the surplus?', ' İyi bir yıl. Artanla ne yaparsın?');
    return base + ask;
  },
  choices: [
    // ---- customers
    {
      id: 'doors',
      label: (c) => c.t('Visit customers door to door', 'Kapı kapı müşteri gez'),
      hidden: (c) => c.vars.moment !== 'customers',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        const n = c.rng.int(st.mode === 'full' ? 0 : 1, st.mode === 'full' ? 8 : 3) + (c.p.stats.looks >= 60 ? 1 : 0);
        st.customers = Math.min(maxCustomers(st), st.customers + n);
        st.peak = Math.max(st.peak, st.customers);
        c.h.stat('happiness', -1);
        c.h.stat('health', 1);
        return c.t(`You walked the town with a tablet. ${n} new customers signed up.${st.mode === 'side' ? ' Weekends only: it showed.' : ''}`, `Elinde tabletle şehri gezdin. ${n} yeni müşteri yazıldı.${st.mode === 'side' ? ' Sadece hafta sonları: belli oldu.' : ''}`);
      },
    },
    {
      id: 'ads',
      label: (c) => c.t(`Pay for ads (${c.h.fmt(Number(c.vars.ads ?? 0))} from the company)`, `Reklam ver (şirketten ${c.h.fmt(Number(c.vars.ads ?? 0))})`),
      hidden: (c) => c.vars.moment !== 'customers',
      requires: (c) => (startupOf(c.p)?.cash ?? 0) >= Number(c.vars.ads ?? 0),
      requiresLabel: 'Not enough in the company',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        st.cash -= Number(c.vars.ads);
        const n = c.rng.int(0, 9);
        st.customers = Math.min(maxCustomers(st), st.customers + n);
        st.peak = Math.max(st.peak, st.customers);
        return n >= 4
          ? c.t(`The ads worked: ${n} customers in two months.`, `Reklam tuttu: iki ayda ${n} müşteri.`)
          : c.t(`The ads brought clicks, and ${n} customer${n === 1 ? '' : 's'}. Why: the people you sell to don’t look at ads; they ask each other.`, `Reklam tıklama getirdi, müşteri ise ${n}. Neden: sattığın insanlar reklama bakmıyor; birbirine soruyor.`);
      },
    },
    {
      id: 'polish',
      label: (c) => c.t('Fix the product before selling more', 'Daha çok satmadan önce ürünü düzelt'),
      hidden: (c) => c.vars.moment !== 'customers' && c.vars.moment !== 'grow',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        st.debt = clamp(st.debt - 25, 0, 100);
        st.customers = Math.min(maxCustomers(st), st.customers + 1);
        st.peak = Math.max(st.peak, st.customers);
        return c.t('You rewrote the parts customers complained about. One of them told a friend.', 'Müşterilerin şikâyet ettiği yerleri yeniden yazdın. Biri bir arkadaşına anlattı.');
      },
    },
    // ---- the money is running out
    {
      id: 'topup',
      label: (c) => c.t(`Put in savings for a sales push (${c.h.fmt(Number(c.vars.topup ?? 0))})`, `Satış atağı için birikim koy (${c.h.fmt(Number(c.vars.topup ?? 0))})`),
      hidden: (c) => c.vars.moment !== 'crunch',
      requires: (c) => c.p.money >= Number(c.vars.topup ?? 0),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        const amt = Number(c.vars.topup);
        c.h.money(-amt, 'companyCapital');
        st.cash += amt;
        st.lossYears = 0;
        const n = c.rng.int(2, st.mode === 'full' ? 7 : 4);
        st.customers = Math.min(maxCustomers(st), st.customers + n);
        st.peak = Math.max(st.peak, st.customers);
        c.h.stat('happiness', -2);
        const partner = c.h.partner();
        if (partner) c.h.closeness(partner.person.id, -4);
        return c.t(
          `You moved ${c.h.fmt(amt)} from your savings into the company and spent it on a sales push: ${n} new customers.${partner ? ` ${partner.person.firstName} asked how long this would go on.` : ''}`,
          `Birikiminden ${c.h.fmt(amt)} şirkete aktarıp satışa harcadın: ${n} yeni müşteri.${partner ? ` ${partner.person.firstName} bunun ne kadar süreceğini sordu.` : ''}`,
        );
      },
    },
    {
      id: 'backtojob',
      label: (c) => c.t('Take a job again, keep it on evenings', 'Yeniden işe gir, akşamları sürdür'),
      hidden: (c) => c.vars.moment !== 'crunch' || startupOf(c.p)?.mode !== 'full',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        st.mode = 'side';
        const lvl = Math.max(0, Math.min(2, c.p.jobLevel || 1));
        c.h.setJob(SW_JOB);
        c.p.jobLevel = lvl;
        c.p.jobTitle = c.h.jobTitle();
        swOf(c.p).next = c.s.year + 1;
        c.h.stat('happiness', -2);
        return c.t(`An old colleague found you a seat. ${bizName(c, st.name)} lives on in the evenings.`, `Eski bir iş arkadaşın sana yer buldu. ${bizName(c, st.name)} akşamları yaşamaya devam ediyor.`);
      },
    },
    {
      id: 'close',
      label: (c) => c.t('Close the company', 'Şirketi kapat'),
      hidden: (c) => c.vars.moment !== 'crunch',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        emptyTill(c, st);
        const owed = loanPayoff(st.loan);
        closeStartup(c, st, 'closed');
        c.h.stat('happiness', -6);
        return c.t(
          `You wrote to every customer and switched the servers off. ${bizName(c, st.name)} lasted ${c.s.year - st.founded} years.${owed ? ` The bank loan did not close with it: ${c.h.fmt(owed)} left to pay.` : ''}`,
          `Her müşteriye tek tek yazdın, sunucuları kapattın. ${bizName(c, st.name)} ${c.s.year - st.founded} yıl dayandı.${owed ? ` Banka kredisi şirketle kapanmadı: ${c.h.fmt(owed)} ödenecek.` : ''}`,
        );
      },
    },
    // ---- an offer
    {
      id: 'sell',
      label: (c) => c.t(`Sell it (${c.h.fmt(Number(c.vars.offer ?? 0))})`, `Sat (${c.h.fmt(Number(c.vars.offer ?? 0))})`),
      hidden: (c) => c.vars.moment !== 'offer',
      tone: 'big',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        const price = Number(c.vars.offer);
        c.h.money(price, 'companySale');
        const owed = clearLoan(c, st);
        st.cash = 0; // the buyer takes the company with its account
        closeStartup(c, st, 'sold');
        c.h.stat('happiness', 8);
        return c.t(
          `You signed ${bizName(c, st.name)} over for ${c.h.fmt(price)}${owed ? `; ${c.h.fmt(owed)} went to the bank first` : ''}. ${st.customers} customers will never know.`,
          `${bizName(c, st.name)} şirketini ${c.h.fmt(price)} karşılığında devrettin${owed ? `; önce bankaya ${c.h.fmt(owed)} gitti` : ''}. ${st.customers} müşteri bunu hiç fark etmeyecek.`,
        );
      },
    },
    {
      id: 'keep',
      label: (c) => c.t('Keep it and take out the reserve too', 'Satma, kenardaki parayı da çek'),
      hidden: (c) => c.vars.moment !== 'offer' && c.vars.moment !== 'grow',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        const take = Math.max(0, Math.round(st.cash - wage(c, 3000)));
        st.cash -= take;
        if (take > 0) c.h.money(take, 'companyDistribution');
        c.h.stat('happiness', 3);
        return take > 0
          ? c.t(`You kept it and took ${c.h.fmt(take)} out of the company.`, `Satmadın; şirketten ${c.h.fmt(take)} çektin.`)
          : c.t('You kept it. There was nothing to take out yet.', 'Satmadın. Henüz çekecek bir şey yoktu.');
      },
    },
    {
      id: 'counter',
      label: (c) => c.t('Ask for a third more', 'Üçte bir fazlasını iste'),
      hidden: (c) => c.vars.moment !== 'offer',
      badge: 'Risky',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        if (!c.rng.chance(0.4)) return c.t('They said it was their best offer and went to buy someone else.', 'Son tekliflerinin bu olduğunu söyleyip başka bir şirketi almaya gittiler.');
        const price = Math.round(Number(c.vars.offer) * 1.33);
        c.h.money(price, 'companySale');
        const owed = clearLoan(c, st);
        st.cash = 0;
        closeStartup(c, st, 'sold');
        c.h.stat('happiness', 10);
        return c.t(`They came back with ${c.h.fmt(price)}. You signed.${owed ? ` The bank took ${c.h.fmt(owed)} of it.` : ''}`, `${c.h.fmt(price)} ile döndüler. İmzaladın.${owed ? ` Bunun ${c.h.fmt(owed)} kısmı bankaya gitti.` : ''}`);
      },
    },
    {
      id: 'reinvest',
      label: (c) => c.t('Put the surplus back into the product', 'Artanı ürüne geri yatır'),
      hidden: (c) => c.vars.moment !== 'grow',
      resolve: (c) => {
        const st = startupOf(c.p);
        if (!st || !sameBiz(c)) return '';
        const n = c.rng.int(2, st.mode === 'full' ? 7 : 4);
        st.customers = Math.min(maxCustomers(st), st.customers + n);
        st.peak = Math.max(st.peak, st.customers);
        st.debt = clamp(st.debt + 6, 0, 100);
        return c.t(`New features, ${n} new customers, and a few more shortcuts in the code.`, `Yeni özellikler, ${n} yeni müşteri ve kodda birkaç kestirme daha.`);
      },
    },
  ],
};

// ------------------------------------------------------------------ the activities

const activities: ActivityDef[] = [
  {
    id: 'sw_found',
    label: (c) => c.t('Start a software business', 'Yazılım işi kur'),
    description: (c) => c.t('Just you and a laptop', 'Sadece sen ve bir bilgisayar'),
    group: 'Business',
    minAge: 21,
    maxAge: 64,
    jailOk: false,
    hideWhenUnavailable: true,
    available: (c) => knowsTrade(c) && !startupOf(c.p) && !bossCompany(c) && free(c),
    run: () => ({ event: FOUND }),
  },
];

// ------------------------------------------------------------------ the year's turn

/**
 * Laid off in a sector crisis (career-profiles.ts sectorYear; S2-04): the player's next firm is another one, so the old
 * firm's shares stop vesting. When the old firm was bought, the vested part is paid at once at the usual buy-out price
 * (as in softwareOnYear) and the rest lapses. Returns the sentence for the log, with a leading space. No RNG.
 */
export function stakeOnLayoff(c: Ctx, bought: boolean): string {
  const sw = peekSw(c.p);
  const st = sw?.stake;
  if (!sw || !st || st.inherited || st.left !== undefined || c.p.jobId !== SW_JOB) return '';
  st.left = c.s.year;
  const value = stakeValue(st, c.s.year);
  const name = firm(c, st.firm);
  if (bought || value <= 0) delete sw.stake;
  if (value <= 0 && st.sold) return c.t(` The part of your ${name} shares that had not vested lapsed.`, ` ${name} payının henüz hak etmediğin kısmı yandı.`);
  if (value <= 0) return c.t(` Your shares in ${name} had not vested yet; they lapsed.`, ` ${name} payından henüz hak ettiğin bir şey yoktu; pay yandı.`);
  if (!bought) return c.t(` You keep the vested part of your ${name} shares (${c.h.fmt(value)}).`, ` ${name} payının hak ettiğin kısmı (${c.h.fmt(value)}) sende kaldı.`);
  const payout = Math.round(value * BUYOUT_PREMIUM);
  c.h.money(payout, 'companySale');
  return c.t(` Your vested shares in ${name} paid ${c.h.fmt(payout)}.`, ` ${name} payının hak ettiğin kısmı sana ${c.h.fmt(payout)} getirdi.`);
}
/** What a buyer pays over the shares' value when the employer is bought. */
const BUYOUT_PREMIUM = 1.3;

/** Every year, after salaries: tech debt, the shares, the business's books and the loan. Few rng calls, only here. */
export function softwareOnYear(c: Ctx): void {
  // an engineer hired another way (a headhunter, a bridge, an older save) starts a record the first year in the job
  const sw = peekSw(c.p) ?? (isEngineer(c) ? swOf(c.p) : undefined);
  if (!sw) return;
  const year = c.s.year;
  if (isEngineer(c)) {
    sw.debt = clamp(sw.debt + DEBT_DRIFT, 0, 100);
    if (sw.next === undefined) sw.next = year + 1;
  }
  // the shares: they stop vesting when you leave; the company grows, folds or is bought
  const st = sw.stake;
  if (st) {
    if (!st.inherited && st.left === undefined && c.p.jobId !== SW_JOB) st.left = year;
    if (stakeValue(st, year) <= 0 && st.left !== undefined && !st.inherited) delete sw.stake;
    else if (year > st.since) {
      const roll = c.rng.int(0, 99);
      if (roll < 5) {
        c.h.log(c.t(`${firm(c, st.firm)} ran out of money and closed. Your shares are worth nothing now.`, `${firm(c, st.firm)} parası bitince kapandı. Payların artık hiçbir şey etmiyor.`), 'bad');
        c.h.stat('happiness', -3);
        delete sw.stake;
      } else if (roll < 12 && year - st.since >= 2) {
        const payout = Math.round(stakeValue(st, year) * BUYOUT_PREMIUM);
        if (payout > 0) c.h.money(payout, 'companySale');
        c.h.log(c.t(`${firm(c, st.firm)} was bought by a bigger company. Your shares paid ${c.h.fmt(payout)}.`, `${firm(c, st.firm)} daha büyük bir şirkete satıldı. Payın sana ${c.h.fmt(payout)} getirdi.`), 'good');
        c.h.stat('happiness', 6);
        delete sw.stake;
      } else st.mult = Math.round(st.mult * (0.85 + roll / 220) * 100) / 100;
    }
  }
  // the business: revenue and costs into its own account; the founder covers a deficit only when they decide
  const b = sw.startup;
  if (b && c.age < SW_AWAKE_AGE) {
    b.last = 0; // on hold for a child heir: nothing earned, nothing owed
  } else if (b && year > b.founded && c.p.jailYears === 0) {
    b.last = revenueOf(c, b) - costOf(c, b);
    b.cash += b.last;
    // the bills are paid: a deficit comes out of the founder's pocket
    if (b.cash < 0) {
      const gap = -b.cash;
      c.h.money(-gap, 'companyCapital');
      b.cash = 0;
      b.lossYears = (b.lossYears ?? 0) + 1;
      c.h.log(c.t(`${bizName(c, b.name)} lost money this year. You covered ${c.h.fmt(gap)} of its bills yourself.`, `${bizName(c, b.name)} bu yıl zarar etti. Faturalarından ${c.h.fmt(gap)} tutarını cebinden ödedin.`));
    } else b.lossYears = 0;
    // word of mouth: customers find a working product on their own (more with the founder on it full time); shortcuts
    // in the product slow it down
    const grow = c.rng.int(0, b.mode === 'full' ? 7 : 2) - (b.debt >= 40 ? 1 : 0) - Math.floor(b.customers / 25);
    b.customers = clamp(b.customers + grow, 0, maxCustomers(b));
    // a bigger rival gives a similar product away (one roll a year; likelier when the product is full of shortcuts)
    if (b.customers >= 4 && c.rng.chance(RIVAL_CHANCE + b.debt / 500)) {
      const lost = Math.ceil(b.customers * 0.35);
      b.customers -= lost;
      b.lostY = year;
      c.h.log(c.t(`A big company started giving away a product like ${bizName(c, b.name)}. ${lost} of your customers left.`, `Büyük bir şirket ${bizName(c, b.name)} benzeri bir ürünü bedava vermeye başladı. ${lost} müşterin ayrıldı.`), 'bad');
    }
    b.peak = Math.max(b.peak, b.customers);
    // the founder lives on the profit: what is above a year's reserve is paid out
    const reserve = Math.round(costOf(c, b) * RESERVE_SHARE);
    if (b.cash > reserve) {
      const pay = b.cash - reserve;
      b.cash = reserve;
      c.h.money(pay, 'companyDistribution');
    }
    // a part-time founder pays with evenings and weekends
    if (b.mode === 'side' && c.p.jobId) {
      c.h.stat('health', -1);
      const partner = c.h.partner();
      if (partner) c.h.closeness(partner.person.id, -1);
    }
    // shortcuts lose customers
    if (b.debt >= DEBT_HIGH && b.customers > 0) b.customers = Math.max(0, b.customers - 1);
    b.debt = clamp(b.debt + 3, 0, 100);
  }
  // business loans: paid every year from the founder's account, like the car loan
  for (const loan of [b?.loan, sw.loan]) {
    if (!loan || c.age < 18) continue;
    const due = Math.min(loan.payment, loan.balance);
    if (due > 0) c.h.money(-due, 'loan');
    loan.balance = Math.max(0, loan.balance - due);
    loan.yearsLeft = Math.max(0, loan.yearsLeft - 1);
  }
  if (b?.loan && (b.loan.balance <= 0 || b.loan.yearsLeft <= 0)) delete b.loan;
  if (sw.loan && (sw.loan.balance <= 0 || sw.loan.yearsLeft <= 0)) {
    delete sw.loan;
    c.h.log(c.t('You paid the last instalment of the business loan.', 'İşletme kredisinin son taksitini ödedin.'), 'good');
  }
}

/** A moment that can wait a year (base lateSchedule): the heir's answer, the business, then the big project. No RNG. */
export function softwareLate(c: Ctx): string | null {
  if (c.s.daily || c.s.dead || c.p.jailYears > 0) return null;
  const sw = peekSw(c.p);
  if (!sw) return null;
  if (heirDue(c.p, c.age)) return HEIR;
  const b = sw.startup;
  const projectDue = isEngineer(c) && c.p.jobYears >= 1 && (sw.next ?? Infinity) <= c.s.year;
  // a business in trouble asks at once; otherwise on its own rhythm
  const bizDue = !!b && c.age >= 18 && (b.next <= c.s.year || startupMoment(c, b) === 'crunch');
  // both due: the one that has waited longer goes first; the other waits a year
  if (projectDue && (!bizDue || (sw.next ?? 0) <= b!.next)) return PROJECT;
  return bizDue ? STARTUP : null;
}

/** The family's software story, once, between 8 and 14 (base schedule). No RNG. */
export function softwareSchedule(c: Ctx, current: string | null): string | null {
  if (current || c.p.jailYears > 0) return current;
  if (c.age >= 8 && c.age <= 14 && !c.h.has('sw_story') && storyTeller(c.p)) return STORY;
  return current;
}

// ------------------------------------------------------------------ 4. the heir

export const HEIR = 'base.sw_heir';
export const STORY = 'base.sw_family_story';

/** The heir's question is due: shares and an old loan from HEIR_AGE, the business once it is awake (SW_AWAKE_AGE). */
const bizAsk = (sw: SwExt, age: number) => age >= SW_AWAKE_AGE && !!sw.startup?.family?.length && !sw.startup.heirAsked;
const heirDue = (p: Player, age: number) => {
  const sw = peekSw(p);
  return !!sw && age >= HEIR_AGE && ((!!sw.stake?.inherited && !sw.stake.heirAsked) || bizAsk(sw, age) || (!!sw.loan && sw.loan.balance > 0 && sw.heirLoanAsked === false));
};

/** Base afterInherit: the heir's question opens straight after the hand-over. No RNG. */
export const softwareAfterInherit = (s: GameState): string | null => (heirDue(s.player, s.year - s.player.birthYear) ? HEIR : null);
/** The question about shares or a loan waits until this age; the one about the business until SW_AWAKE_AGE (softwareLate). */
export const HEIR_AGE = 16;

function storyTeller(p: Player): SwLegacy | undefined {
  const all = swLegacyOf(p);
  return [...all].reverse().find((x) => x.built !== undefined || x.startup);
}

/**
 * Hands the software life to the heir (base onInherit): the shares, the business with its loan, a closed business's
 * loan, and the story. Kept on the heir's own ext, so it saves with them. No RNG.
 */
export function softwareOnInherit(prev: Player, next: Player, s: GameState): string | undefined {
  const sw = peekSw(prev);
  const old = swLegacyOf(prev);
  const tr = s.lang === 'tr';
  const fmt = (n: number) => fmtMoney(n, next.countryId, s.lang ?? 'en');
  const out: string[] = [];
  let entry: SwLegacy | undefined;
  if (sw && (sw.built || sw.startup || sw.ended || sw.crash)) {
    const b = sw.startup;
    const e = sw.ended;
    entry = {
      name: prev.firstName,
      year: s.year,
      ...(sw.built && { built: sw.built.kind, builtYear: sw.built.year }),
      ...(b ? { startup: { name: b.name, idea: b.idea, peak: b.peak, end: 'running' as const } } : e ? { startup: { name: e.name, idea: e.idea, peak: e.peak, end: e.end } } : {}),
      ...(sw.crash !== undefined && { crash: sw.crash }),
    };
  }
  const list = entry ? [...old, entry].slice(-4) : old;
  if (list.length) next.ext = { ...(next.ext ?? {}), swLegacy: list };
  if (!sw) return undefined;
  const heir = swOf(next);
  const fam = (xs?: string[]) => [...(xs ?? []), prev.firstName];
  if (sw.stake && stakeValue(sw.stake, s.year) > 0 && !heir.stake) {
    const v = stakeValue(sw.stake, s.year);
    // only the vested part passes on; it stops growing a holder's way
    heir.stake = { firm: sw.stake.firm, grant: Math.round(sw.stake.grant * vested(sw.stake, s.year)), mult: sw.stake.mult, since: sw.stake.since, inherited: true, family: fam(sw.stake.family) };
    out.push(tr ? `${gen(prev.firstName)} şirket payı (bugün ${fmt(v)}) sana geçti.` : `${prev.firstName}'s shares (${fmt(v)} today) came to you.`);
  }
  if (sw.startup && !heir.startup) {
    const b = sw.startup;
    heir.startup = { ...b, loan: b.loan ? { ...b.loan } : undefined, mode: 'side', family: fam(b.family), heirAsked: false };
    if (!b.loan) delete heir.startup.loan;
    const asleep = s.year - next.birthYear < SW_AWAKE_AGE;
    if (asleep) Object.assign(heir.startup, { last: 0, lossYears: 0 });
    const names = tr ? STARTUP_NAMES : STARTUP_NAMES_EN;
    out.push(
      tr
        ? `${gen(prev.firstName)} kurduğu ${names[b.name % names.length]} artık senin${b.loan ? `; kredisi de: ${fmt(loanPayoff(b.loan))}` : ''}.${asleep ? ` İş sen ${SW_AWAKE_AGE} yaşına gelene kadar askıda: ne gelir var ne gider.` : ''}`
        : `${names[b.name % names.length]}, the business ${prev.firstName} started, is yours now${b.loan ? `, with its loan: ${fmt(loanPayoff(b.loan))}` : ''}.${asleep ? ` It is on hold until you are ${SW_AWAKE_AGE}: no income, no bills.` : ''}`,
    );
  }
  if (sw.loan && sw.loan.balance > 0) {
    heir.loan = heir.loan ? { ...heir.loan, balance: heir.loan.balance + sw.loan.balance, payment: heir.loan.payment + sw.loan.payment, yearsLeft: Math.max(heir.loan.yearsLeft, sw.loan.yearsLeft) } : { ...sw.loan };
    heir.heirLoanAsked = false;
    out.push(tr ? `${gen(prev.firstName)} kapanan işinin kredisi sende: ${fmt(loanPayoff(sw.loan))}.` : `The loan of ${prev.firstName}'s closed business is yours: ${fmt(loanPayoff(sw.loan))}.`);
  }
  delete sw.stake;
  delete sw.startup;
  delete sw.loan;
  return out.length ? out.join(' ') : undefined;
}

const heirFrom = (c: Ctx) => {
  const sw = peekSw(c.p);
  const last = <T,>(xs: T[] | undefined): T | undefined => (xs && xs.length ? xs[xs.length - 1] : undefined);
  return last(sw?.startup?.family) ?? last(sw?.stake?.family) ?? last(swLegacyOf(c.p))?.name ?? c.t('your parent', 'annen ya da baban');
};

const heirEvent: EventDef = {
  id: HEIR,
  category: 'money',
  scheduled: true, // afterInherit, or softwareLate when another matter took the hand-over
  noRewind: true,
  when: (c) => heirDue(c.p, c.age),
  setup: (c) => {
    const sw = swOf(c.p);
    const b = bizAsk(sw, c.age) ? sw.startup : undefined;
    const st = sw.stake && !sw.stake.heirAsked ? sw.stake : undefined;
    c.vars.kind = b ? 'startup' : st ? 'stake' : 'loan';
    c.vars.uid = b?.uid ?? '';
    c.vars.value = b ? startupValue(b, wf(c.p)) : stakeValue(st, c.s.year);
    c.vars.sale = b ? startupPrice(b, wf(c.p), 0.7) : Math.round(stakeValue(st, c.s.year) * 0.85);
    c.vars.owed = loanPayoff(b ? b.loan : sw.loan);
  },
  title: (c) => c.t(`What ${heirFrom(c)} left you`, `${heirFrom(c)} sana ne bıraktı`),
  text: (c) => {
    const sw = swOf(c.p);
    const f = (k: string) => c.h.fmt(Number(c.vars[k] ?? 0));
    const k = c.vars.kind;
    if (k === 'startup' && sw.startup) {
      const b = sw.startup;
      return c.t(
        `${bizName(c, b.name)}: ${idea(c, b.idea)}, ${b.customers} paying customers, ${c.h.fmt(b.cash)} in its account${b.loan ? `, and a bank loan with ${f('owed')} left (${c.h.fmt(b.loan.payment)} a year)` : ''}. A buyer would pay about ${f('sale')} now.`,
        `${bizName(c, b.name)}: ${idea(c, b.idea)}, ${b.customers} ödeme yapan müşteri, hesabında ${c.h.fmt(b.cash)}${b.loan ? `, bir de bankaya ${f('owed')} kalan kredi (yılda ${c.h.fmt(b.loan.payment)})` : ''}. Bir alıcı şimdi yaklaşık ${f('sale')} öder.`,
      );
    }
    if (k === 'stake' && sw.stake)
      return c.t(
        `Shares in ${firm(c, sw.stake.firm)}, worth about ${f('value')} today. A buyer from the company’s own staff would pay ${f('sale')} now. Kept, they may grow, be bought out, or end at zero.`,
        `${firm(c, sw.stake.firm)} şirketinde bugün yaklaşık ${f('value')} eden bir pay. Şirket çalışanlarından bir alıcı şimdi ${f('sale')} öder. Tutarsan büyüyebilir, satın alınabilir ya da sıfıra inebilir.`,
      );
    return c.t(
      `A closed business, and the bank loan it left: ${f('owed')} still to pay, ${c.h.fmt(sw.loan?.payment ?? 0)} a year.`,
      `Kapanmış bir iş ve geride bıraktığı banka kredisi: ${f('owed')} kaldı, yılda ${c.h.fmt(sw.loan?.payment ?? 0)}.`,
    );
  },
  choices: [
    {
      id: 'run',
      label: (c) => c.t('Run it yourself', 'İşi sen sürdür'),
      hidden: (c) => c.vars.kind !== 'startup',
      requires: (c) => c.age >= 18,
      requiresLabel: 'Too young',
      tone: 'big',
      resolve: (c) => {
        const b = swOf(c.p).startup;
        if (!b || b.uid !== String(c.vars.uid)) return '';
        b.heirAsked = true;
        b.next = c.s.year + 1;
        b.mode = c.p.jobId ? 'side' : 'full';
        c.h.stat('happiness', 3);
        return c.t(`You kept ${bizName(c, b.name)} going. Some customers still ask after its founder.`, `${bizName(c, b.name)} işini sürdürdün. Bazı müşteriler hâlâ kurucusunu soruyor.`);
      },
    },
    {
      id: 'sell_biz',
      label: (c) => c.t(`Sell it (${c.h.fmt(Number(c.vars.sale ?? 0))})`, `Sat (${c.h.fmt(Number(c.vars.sale ?? 0))})`),
      hidden: (c) => c.vars.kind !== 'startup',
      resolve: (c) => {
        const sw = swOf(c.p);
        const b = sw.startup;
        if (!b || b.uid !== String(c.vars.uid)) return '';
        const price = Number(c.vars.sale);
        c.h.money(price, 'companySale'); // the price includes the company's account (startupValue): not paid out again
        const owed = clearLoan(c, b);
        sw.ended = { name: b.name, idea: b.idea, peak: b.peak, end: 'sold', year: c.s.year };
        delete sw.startup;
        return c.t(`You sold ${bizName(c, b.name)} for ${c.h.fmt(price)}${owed ? ` and paid the bank ${c.h.fmt(owed)}` : ''}.`, `${bizName(c, b.name)} işini ${c.h.fmt(price)} karşılığında sattın${owed ? `, bankaya ${c.h.fmt(owed)} ödedin` : ''}.`);
      },
    },
    {
      id: 'close_biz',
      label: (c) => c.t('Close it and pay what it owes', 'Kapat, borcunu öde'),
      hidden: (c) => c.vars.kind !== 'startup',
      resolve: (c) => {
        const sw = swOf(c.p);
        const b = sw.startup;
        if (!b || b.uid !== String(c.vars.uid)) return '';
        emptyTill(c, b);
        const owed = clearLoan(c, b);
        sw.ended = { name: b.name, idea: b.idea, peak: b.peak, end: 'closed', year: c.s.year };
        delete sw.startup;
        c.h.stat('happiness', -3);
        return c.t(`You closed ${bizName(c, b.name)}.${owed ? ` Clearing its loan cost you ${c.h.fmt(owed)}.` : ''}`, `${bizName(c, b.name)} işini kapattın.${owed ? ` Kredisini kapatmak sana ${c.h.fmt(owed)}e mal oldu.` : ''}`);
      },
    },
    {
      id: 'keep_shares',
      label: (c) => c.t('Keep the shares', 'Payı tut'),
      hidden: (c) => c.vars.kind !== 'stake',
      resolve: (c) => {
        const st = swOf(c.p).stake;
        if (!st) return '';
        st.heirAsked = true;
        return c.t(`You kept the shares in ${firm(c, st.firm)}. You read its news now.`, `${firm(c, st.firm)} payını tuttun. Artık şirketin haberlerini okuyorsun.`);
      },
    },
    {
      id: 'sell_shares',
      label: (c) => c.t(`Sell them (${c.h.fmt(Number(c.vars.sale ?? 0))})`, `Sat (${c.h.fmt(Number(c.vars.sale ?? 0))})`),
      hidden: (c) => c.vars.kind !== 'stake',
      resolve: (c) => {
        const sw = swOf(c.p);
        if (!sw.stake) return '';
        const price = Number(c.vars.sale);
        c.h.money(price, 'companySale');
        const name = firm(c, sw.stake.firm);
        delete sw.stake;
        return c.t(`You sold the ${name} shares for ${c.h.fmt(price)}.`, `${name} payını ${c.h.fmt(price)} karşılığında sattın.`);
      },
    },
    {
      id: 'pay_off',
      label: (c) => c.t(`Pay it all now (${c.h.fmt(Number(c.vars.owed ?? 0))})`, `Hepsini şimdi öde (${c.h.fmt(Number(c.vars.owed ?? 0))})`),
      hidden: (c) => c.vars.kind !== 'loan',
      requires: (c) => c.p.money >= Number(c.vars.owed ?? 0),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const sw = swOf(c.p);
        if (!sw.loan) return '';
        const owed = loanPayoff(sw.loan);
        c.h.money(-owed, 'loan');
        delete sw.loan;
        delete sw.heirLoanAsked;
        return c.t(`You paid the bank ${c.h.fmt(owed)} and closed ${heirFrom(c)}'s last debt.`, `Bankaya ${c.h.fmt(owed)} ödedin; ${gen(heirFrom(c))} son borcu kapandı.`);
      },
    },
    {
      id: 'instalments',
      label: (c) => c.t('Keep paying the instalments', 'Taksitleri ödemeye devam et'),
      hidden: (c) => c.vars.kind !== 'loan',
      resolve: (c) => {
        const sw = swOf(c.p);
        sw.heirLoanAsked = true;
        return c.t(`You took over the instalments: ${c.h.fmt(sw.loan?.payment ?? 0)} a year.`, `Taksitleri devraldın: yılda ${c.h.fmt(sw.loan?.payment ?? 0)}.`);
      },
    },
  ],
};

/** "In 2061 your grandmother built the ferry ticket app; it still sells tickets." */
function storyLine(c: Ctx, L: SwLegacy): string {
  const parts: string[] = [];
  if (L.built !== undefined)
    parts.push(c.t(`In ${L.builtYear}, ${L.name} built ${project(c, L.built)}. People still use it without knowing who wrote it.`, `${L.builtYear} yılında ${L.name} şu işi yaptı: ${project(c, L.built)}. İnsanlar onu kimin yazdığını bilmeden hâlâ kullanıyor.`));
  if (L.startup) {
    const s = L.startup;
    const end =
      s.end === 'sold'
        ? c.t('until a bigger company bought it', 'ta ki daha büyük bir şirket onu satın alana kadar')
        : s.end === 'closed'
          ? c.t('until the money ran out', 'ta ki para bitene kadar')
          : c.t('and it is still running', 've hâlâ çalışıyor');
      parts.push(c.t(`${L.name} also started ${bizName(c, s.name)}, ${idea(c, s.idea)}, and had ${s.peak} customers at its best, ${end}.`, `${L.name} ayrıca ${bizName(c, s.name)} işini kurdu (${idea(c, s.idea)}); en iyi zamanında ${s.peak} müşterisi vardı, ${end}.`));
  }
  if (L.crash !== undefined) parts.push(c.t(`The family still jokes about the night in ${L.crash} when the phone rang at 3 a.m.`, `Ailede ${L.crash} yılında gece üçte çalan telefon hâlâ anlatılır.`));
  return parts.join(' ');
}

const familyStory: EventDef = {
  id: STORY,
  category: 'family',
  scheduled: true,
  repeat: 'once_per_character',
  when: (c) => c.p.jailYears === 0 && !c.h.has('sw_story') && storyTeller(c.p) !== undefined,
  setup: (c) => c.h.flag('sw_story'),
  title: (c) => c.t(`What ${storyTeller(c.p)!.name} built`, `${storyTeller(c.p)!.name} neler yaptı`),
  text: (c) => storyLine(c, storyTeller(c.p)!),
  choices: [
    {
      id: 'learn',
      label: (c) => c.t('"Teach me to code."', '"Bana kod yazmayı öğretin."'),
      resolve: (c) => {
        swOf(c.p).kidCoder = c.s.year;
        c.h.stat('smarts', 3);
        c.h.stat('happiness', 2);
        return c.t(`You found ${storyTeller(c.p)!.name}'s old laptop and made it print your name. Then a game.`, `${gen(storyTeller(c.p)!.name)} eski bilgisayarını buldun, ekrana adını yazdırdın. Sonra bir oyun.`);
      },
    },
    {
      id: 'keep',
      label: (c) => c.t('Keep it as a story', 'Bir hikâye olarak kalsın'),
      resolve: (c) => {
        c.h.stat('happiness', 3);
        return c.t('You told it at school as if you had been there.', 'Okulda oradaymış gibi anlattın.');
      },
    },
  ],
};

// ------------------------------------------------------------------ the panels

export function softwarePanel(s: GameState): PackPanel | null {
  const p = s.player;
  const sw = peekSw(p);
  if (!sw || p.jobId !== SW_JOB || p.retired) return null;
  const tr = s.lang === 'tr';
  const fmt = (n: number) => fmtMoney(n, p.countryId, s.lang ?? 'en');
  const rows: PackPanel['rows'] = [];
  rows.push({ label: tr ? 'Teknik borç' : 'Tech debt', value: `${sw.debt}/100`, tone: sw.debt >= DEBT_HIGH ? 'bad' : sw.debt < 35 ? 'good' : undefined });
  rows.push({ label: tr ? 'Projeler' : 'Projects', value: tr ? `${sw.shipped} teslim, ${sw.failed} gecikme` : `${sw.shipped} shipped, ${sw.failed} late` });
  if (sw.next !== undefined) rows.push({ label: tr ? 'Sıradaki büyük proje' : 'Next big project', value: sw.next <= s.year + 1 ? (tr ? 'Gelecek yıl' : 'Next year') : tr ? `${sw.next - s.year} yıl sonra` : `In ${sw.next - s.year} years` });
  if (sw.stake) rows.push({ label: tr ? 'Şirket payı' : 'Shares', value: `${fmt(stakeValue(sw.stake, s.year))} (${Math.round(vested(sw.stake, s.year) * 100)}%)` });
  const L = storyTeller(p);
  if (L) rows.push({ label: tr ? 'Aile mirası' : 'Family legacy', value: L.built !== undefined ? `${L.name}: ${PROJECTS[L.built][tr ? 1 : 0]}` : `${L.name}: ${(tr ? STARTUP_NAMES : STARTUP_NAMES_EN)[L.startup!.name % STARTUP_NAMES.length]}` });
  const note =
    sw.debt >= DEBT_HIGH
      ? tr
        ? 'Borç yüksek: bir sonraki projede önce temizlik iste, yoksa gece üçte telefon çalar.'
        : 'Debt is high: ask for clean-up time on the next project, or expect a 3 a.m. call.'
      : tr
        ? 'Fazla mesai işi hızlı teslim eder ama bedelini teknik borçla ve evdeki akşamlarla ödersin.'
        : 'Crunch ships fast, but you pay in debt and in evenings at home.';
  return { group: 'Career', title: tr ? 'Yazılım masası' : 'Software desk', rows, note };
}

export function startupPanel(s: GameState): PackPanel | null {
  const p = s.player;
  const b = peekSw(p)?.startup;
  const loan = peekSw(p)?.loan;
  if (!b && !loan) return null;
  const tr = s.lang === 'tr';
  const fmt = (n: number) => fmtMoney(n, p.countryId, s.lang ?? 'en');
  const rows: PackPanel['rows'] = [];
  if (b) {
    const factor = wf(p);
    const rev = b.customers * Math.round(FEE_USD * factor);
    const cost = startupCosts(b, factor);
    rows.push({ label: tr ? 'Şirket' : 'Company', value: (tr ? STARTUP_NAMES : STARTUP_NAMES_EN)[b.name % STARTUP_NAMES.length] });
    const asleep = s.year - p.birthYear < SW_AWAKE_AGE;
    if (asleep) rows.push({ label: tr ? 'Durum' : 'Status', value: tr ? `${SW_AWAKE_AGE} yaşına kadar askıda` : `On hold until ${SW_AWAKE_AGE}` });
    else rows.push({ label: tr ? 'Çalışma' : 'Hours', value: b.mode === 'full' ? (tr ? 'Tam zamanlı' : 'Full time') : tr ? 'Akşamları' : 'Evenings' });
    rows.push({ label: tr ? 'Müşteri' : 'Customers', value: String(b.customers) });
    if (!asleep) rows.push({ label: tr ? 'Yıllık gelir / gider' : 'Revenue / costs a year', value: `${fmt(rev)} / ${fmt(cost)}`, tone: rev >= cost ? 'good' : 'bad' });
    rows.push({ label: tr ? 'Şirket hesabı' : 'Company account', value: fmt(b.cash), tone: b.cash < 0 ? 'bad' : undefined });
    if (b.loan) rows.push({ label: tr ? 'Banka kredisi' : 'Bank loan', value: `${fmt(loanPayoff(b.loan))} (${tr ? 'yılda' : 'a year'} ${fmt(b.loan.payment)})`, tone: 'bad' });
    rows.push({ label: tr ? 'Tahmini değer' : 'Rough value', value: fmt(startupValue(b, factor)) });
  }
  if (loan) rows.push({ label: tr ? 'Kapanan işin kredisi' : 'Closed business loan', value: `${fmt(loanPayoff(loan))} (${tr ? 'yılda' : 'a year'} ${fmt(loan.payment)})`, tone: 'bad' });
  const teaser = !s.enabledPacks.includes('boss');
  const note = teaser
    ? tr
      ? 'Çalışan almak, yatırımcı ve halka arz Patron paketinde.'
      : 'Hiring staff, investors and going public are in the Boss pack.'
    : tr
      ? 'Bu küçük iş Patron şirketinden ayrı tutulur.'
      : 'This small business is kept apart from a Boss company.';
  return { group: 'Business', title: tr ? 'Yazılım işin' : 'Your software business', rows, note };
}

export const swNetWorthOf = (s: GameState) => swNetWorth(s, wf(s.player));
/** What goes to the heir in kind (the shares and the business, less their loans). */
export const swInKind = (s: GameState) => Math.max(0, swNetWorthOf(s));
/** Econ v2 (engine/estate.ts): the business loans that pass to the heir with the shares and the business. */
export const swDebts = (s: GameState) => {
  const sw = peekSw(s.player);
  return sw ? Math.round(loanPayoff(sw.startup?.loan) + loanPayoff(sw.loan)) : 0;
};

export const softwareEvents: EventDef[] = [interviewEvent, offerEvent, projectEvent, foundEvent, startupEvent, heirEvent, familyStory];
export const softwareActivities: ActivityDef[] = activities;
