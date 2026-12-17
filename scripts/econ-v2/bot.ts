/**
 * Economy V2 matrix sim (P0, 2026-12-15): one dynasty played through the real engine by a deterministic bot.
 *
 * Same code runs on the "before" tree (main 80c86b5) and on the integrated Economy V2 tree: it only uses public
 * engine entry points (newGame, ageUp, choose, doActivity, passTorch, continueAsChild, setLifestyle, makeCtx) and a
 * few long-lived content helpers (job board, side business). Fields that only exist on the newer tree
 * (p.ext.econ bankruptcy counters) are read defensively and written as null when absent.
 *
 * Seeds: the game seed is a hash of route|style|class|index only (never of the mode or the country), and the bot's own
 * RNG is a hash of that seed and the mode. So "before" and "after", controlled and real, TR/US/DE all start from the
 * same seeds and can be compared row by row.
 */
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, playerAge, setLifestyle, torchHeirs } from '../../src/engine/game';
import { activitiesFor, allJobs, packNetWorth } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';
import { getCountry } from '../../src/engine/world';
import { homeEquity, lifestyleOf, mortgagePayoff, type Lifestyle } from '../../src/engine/economy';
import { makeCtx } from '../../src/engine/context';
import { EDUCATION_RANK, JOB_MAJORS, majorOf, setMajor, type MajorId } from '../../src/engine/careers';
import { applyToJob, jobListing, JOB_BOARD_EVENT } from '../../src/content/base/job-board';
import { jobGaps } from '../../src/content/base/util';
import { saleValue, sideBiz } from '../../src/content/base/side-business';
import { thingsWorth } from '../../src/content/base/estate';
import { applyCareerAction, careerProgressView, requestCareerPromotion } from '../../src/engine/career-progress';
// newer helpers read through the namespace (absent on older trees: undefined, never an import error)
import * as SB from '../../src/content/base/side-business';
import { existsSync } from 'node:fs';
import { CAREER_ACTS, manageAnswer, policyAnswer, policyFromEnv, type Policy } from './policy';

/** Harness version written into every result (V2.1 harness: policies, poor class = money only, job tracking). */
export const HARNESS = 'v21.1';
/** Feature detection by source file (the harness is copied onto older trees, where these systems do not exist). */
export const srcHas = (rel: string) => {
  try {
    return existsSync(new URL(`../../src/${rel}`, import.meta.url));
  } catch {
    return false;
  }
};
/** Engine insolvency / personal bankruptcy record (p.ext.econ): V2 (9111d14) and later. */
export const HAS_ECON = srcHas('engine/econ-status.ts');
/** Business history (s.bizHistory: opened, sold, closed, liquidated, ...): V2 shop (9111d14) and later. */
export const HAS_BIZ_HISTORY = srcHas('content/base/shop-owner.ts');

// ------------------------------------------------------------------ matrix vocabulary

export type Mode = 'controlled' | 'real';
export type Klass = 'poor' | 'middle' | 'rich';
export const ROUTES = [
  'doctor', 'nurse', 'police', 'engineer', 'teacher', 'lawyer', 'barista', 'mechanic', 'farmer', 'artist', 'boxer', 'athlete',
  'smallbiz', 'jobbiz', 'unemployed', 'jobhopper', 'property',
] as const;
export type Route = (typeof ROUTES)[number];
export const STYLES: Lifestyle[] = ['frugal', 'normal', 'lavish'];
export const CLASSES: Klass[] = ['poor', 'middle', 'rich'];
export const MODES: Mode[] = ['controlled', 'real'];

/** Turkish labels for the report. */
export const ROUTE_TR: Record<Route, string> = {
  doctor: 'Doktor', nurse: 'Hemşire', police: 'Polis', engineer: 'Yazılım müh.', teacher: 'Öğretmen', lawyer: 'Avukat',
  barista: 'Barista', mechanic: 'Tamirci', farmer: 'Çiftçi', artist: 'Ressam', boxer: 'Boksör', athlete: 'Futbolcu',
  smallbiz: 'Küçük işletme', jobbiz: 'Maaşlı + ek işletme', unemployed: 'İşsiz', jobhopper: 'Sürekli iş değiştiren', property: 'Gayrimenkul yatırımcısı',
};

/** The job each route aims for (null: no job). jobbiz and property keep a teacher's career beside the business / portfolio. */
export const TARGET: Record<Route, string | null> = {
  doctor: 'doctor', nurse: 'nurse', police: 'police', engineer: 'engineer', teacher: 'teacher', lawyer: 'lawyer', barista: 'barista',
  mechanic: 'mechanic', farmer: 'farmer', artist: 'artist', boxer: 'boxer', athlete: 'athlete',
  smallbiz: null, jobbiz: 'teacher', unemployed: null, jobhopper: null, property: 'teacher',
};
/** Controlled job-hopper rotation (no degree needed, so the rotation is the same in both modes' starting pool). */
export const HOP_JOBS = ['retail', 'chef', 'sales', 'mechanic', 'call_center', 'warehouse', 'electrician', 'barista'];
const SPORT: Route[] = ['boxer', 'athlete'];

/** Social class by net worth in years of the country's living costs (scale-free, works in every country). */
export const CLASS_BANDS: [string, number][] = [['borclu', 0], ['yoksul', 2], ['isci', 8], ['orta', 25], ['ust', 80], ['zengin', Infinity]];
export const classOf = (netWorth: number, col: number): string => {
  const y = netWorth / col;
  for (const [name, hi] of CLASS_BANDS) if (y < hi) return name;
  return 'zengin';
};

/** FNV-1a, 31 bits: stable across machines and engine versions. */
export function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0x7fffffff;
}
export const seedFor = (route: Route, style: Lifestyle, klass: Klass, index: number) => hash(`${route}|${style}|${klass}|${index}`);

const CITY: Record<string, string> = { tr: 'Mersin', us: 'Austin', de: 'Leipzig' };

// ------------------------------------------------------------------ rows

export interface GenRow {
  mode: Mode; route: Route; style: Lifestyle; klass: Klass; country: string; seed: number; idx: number; gen: number;
  /** Dynasty's own family generation number (a grandchild heir skips one). */
  famGen: number;
  ageStart: number; ageEnd: number; endCause: string; handedOver: boolean;
  startCash: number; endCash: number; startNW: number; endNW: number;
  /** Ledger totals over the life (cash in / cash out), heir transfers excluded. */
  income: number | null; expense: number | null; pay: number | null; support: number | null; interest: number | null; unlabelled: number | null;
  ledgerYears: number; ledgerMismatch: number;
  inheritance: number; inheritanceCash: number; ownSavings: number;
  homeOwned: boolean; homeValue: number; homeEquity: number; mortgage: number;
  bizValue: number; packNW: number; debt: number;
  /** Owned things (leisure assets: gold, art, collections, boats), part of packNetWorth on the before tree. */
  thingsValue: number;
  /** Ledger totals per category over the life (credits positive, debits negative), heir transfers excluded. */
  cats: Record<string, number>;
  adultYears: number; unemployedYears: number; jobYears: number; negCashYears: number; negNWYears: number;
  bankruptcies: number | null; bankruptcyRecoveryYears: number | null;
  /** Sim-derived: episodes of net worth below minus one year of living costs, how many ended, and years to get back to zero. */
  insolvEpisodes: number; insolvRecovered: number; insolvRecoveryYears: number | null;
  cashDebtEpisodes: number; cashDebtRecovered: number; permanentDebt: boolean; bizYears: number; bizLossYears: number;
  /** Engine insolvency (econ-status isInsolvent, the cascade's own test): years insolvent in this life, and episodes (runs of such years). */
  engInsolvYears?: number; engInsolvEpisodes?: number;
  bizOpened?: number; bizSold?: number; bizClosed?: number; bizLiquidated?: number; bizFamilyLoan?: number; bizGap?: number; bizInherited?: number;
  classStart: string; classEnd: string;
  target: string | null; targetReached: boolean | null; peakRung: number | null; topRung: number | null; reachedTop: boolean | null;
  finalJob: string | null; education: string;
  col: number; rate: number; wageFactor: number;
  /** V2.1 harness: the policy; the job worked longest as an adult (full-time), distinct full-time jobs held, years in
   * the target job; whether the last personal bankruptcy was followed by a fresh start (null: none, or no such field). */
  policy?: Policy; mainJob?: string | null; jobsHeld?: number; targetYears?: number | null; bankruptRecovered?: boolean | null;
}
/** Poor start: 'money' (V2.1 default: a year of living costs in debt, no parents covering it) or 'money+smarts' (the V2
 * harness: also smarts capped at 35 at 18, which shut medicine and law; POOR=smarts brings it back). */
export type PoorRule = 'money' | 'money+smarts';
export const poorRuleFromEnv = (env: Record<string, string | undefined> | undefined): PoorRule => (env?.POOR === 'smarts' || env?.POOR === 'old' ? 'money+smarts' : 'money');
export interface DynastyResult {
  mode: Mode; route: Route; style: Lifestyle; klass: Klass; country: string; seed: number; idx: number;
  /** V2.1 harness: decision policy (absent in older result files = random), poor-class rule, harness version. */
  policy?: Policy; poorRule?: PoorRule; harness?: string;
  gens: number; lineageEnd: string; ms: number; rows: GenRow[];
}

// ------------------------------------------------------------------ bot policy

/** Default answers for life-stage events, first available wins; anything else is a seeded random pick. */
const PREFER: Record<string, string[]> = {
  'base.retirement': ['retire'],
  'tr.askerlik': ['serve'],
  'base.fx_pick': ['boxing'],
  'base.job_fx_turn_pro': ['pro'],
  'base.sw_interview': ['referral', 'course', 'algo'],
  'base.nudge_date': ['yes'],
  'base.nudge_together': ['propose', 'move_in'],
  'base.proposal': ['simple'],
};
const BUY = ['buy', 'set', 'bid', 'do', 'hold', 'keep', 'invest', 'loan'];
/** Activities the random pick never takes: route decisions, moving country, crime, selling the family home. */
const RANDOM_EXCLUDE = /^(job_search|university|quit|retire|work_hard|career_.*|move_abroad|move_home|sb_.*|sw_found|fx_.*|prop_.*|street_.*|st_.*|crime_.*|shoplift|home_sell|lottery)$/;

interface Life {
  heldTarget: boolean; peak: number; lastHop: number; hopGap: number; hopIx: number; lastJob: string | null;
}

export interface PlayOpts { mode: Mode; route: Route; style: Lifestyle; klass: Klass; country: string; idx: number; gens: number;
  /** Decision policy (default: env POLICY, else random = the V2 bot). Never part of the game seed. */
  policy?: Policy;
  /** Poor-class rule (default: env POOR, else 'money'). */
  poorRule?: PoorRule;
  /** Optional: called right after an heir took over (state of the heir's first year, the previous life's row). */
  onHeir?: (s: GameState, prev: GenRow) => void;
  /** Diagnostics only: called with the state at the end of each life (before the heir takes over). */
  onLifeEnd?: (s: GameState, row: GenRow) => void;
  /** Optional: called after every adult year's accounting (scripts/econ-v2/income-trace.ts). */
  onYear?: (s: GameState, gen: number) => void;
}

export function playDynasty(o: PlayOpts): DynastyResult {
  const t0 = Date.now();
  const seed = seedFor(o.route, o.style, o.klass, o.idx);
  const policy: Policy = o.policy ?? policyFromEnv(ENV);
  const poorRule: PoorRule = o.poorRule ?? poorRuleFromEnv(ENV);
  const profile: Profile = { entitlements: o.route === 'property' ? ['pack.property'] : [], settings: { themeId: 'evening', adultContent: false, sound: true } };
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 2 ? 'female' : 'male', countryId: o.country, city: CITY[o.country] ?? getCountry(o.country).cities[0], seed }, profile);
  const bot: Rng = createRng(hash(`bot|${seed}|${o.mode}`));
  const target = TARGET[o.route];
  const targetJob = target ? allJobs(s.enabledPacks).find((j) => j.id === target) : undefined;
  const targetMajor: MajorId | undefined = target ? JOB_MAJORS[target]?.[0] : undefined;
  const needsUni = !!targetJob && targetJob.education === 'university';
  const rows: GenRow[] = [];
  let lineageEnd = 'complete';
  let inheritance = 0;
  let inheritanceCash = 0;
  let ownSavings = 0;

  const ctx = () => makeCtx(s);
  const age = () => playerAge(s);
  const has = (id: string) => activitiesFor(s.enabledPacks).some((a) => a.id === id);

  for (let g = 1; g <= o.gens; g++) {
    setLifestyle(s, o.style);
    const life: Life = { heldTarget: false, peak: -1, lastHop: -1, hopGap: bot.int(2, 4), hopIx: bot.int(0, HOP_JOBS.length - 1), lastJob: null };
    const col = getCountry(s.player.countryId).costOfLiving;
    const nw = () => s.player.money + homeEquity(s.player.home) + packNetWorth(s);
    let classed = g > 1;
    let startCash = s.player.money;
    let startNW = nw();
    let ageStart = age();
    const jobYears = new Map<string, number>();
    /** The business's reserve (side-business reserveOf; 0 on trees without it). */
    const reserve = (): number => {
      const b = sideBiz(s.player);
      const f = (SB as Record<string, unknown>).reserveOf as ((c: unknown, b: unknown) => number) | undefined;
      return b && f ? f(ctx(), b) : 0;
    };
    const counters = { adult: 0, unemployed: 0, job: 0, negCash: 0, negNW: 0, episodes: 0, recovered: 0, recYears: [] as number[], cashDebtEp: 0, cashDebtBack: 0, bizYears: 0, bizLossYears: 0, engInsolv: 0, engInsolvEp: 0 };
    let cashEp = false;
    let inEpisode = -1;
    const periods = new Set<object>();
    const snapLedger = () => {
      for (const per of s.player.cashLedger ?? []) periods.add(per);
    };

    // ---- choices
    const prefer = (ev: string, ids: string[]): string | undefined => {
      const pick = (...want: string[]) => want.find((w) => ids.includes(w));
      if (PREFER[ev]) {
        const p = pick(...PREFER[ev]);
        if (p) return p;
      }
      if (ev === JOB_BOARD_EVENT) return jobBoardPick(ids);
      if (ev === 'base.job_search') return pick('none');
      if (ev === 'base.after_highschool') return o.mode === 'real' && needsUni ? pick('uni') : pick('work');
      if (ev === 'tr.yks') return o.mode === 'real' && needsUni ? pick('dershane', 'self') : pick('relax', 'self');
      // V2.1 (task 7): a pupil aiming at a degree job spends the LGS year on test books (before: a random answer)
      if (ev === 'tr.lgs' && o.mode === 'real' && needsUni && !EDU_OLD) return pick('grind');
      if (ev === 'tr.tercih') {
        if (!(o.mode === 'real' && needsUni)) return pick('work');
        if (targetMajor) return pick(`m_${targetMajor}`, `v_${targetMajor}`, 'retake', ...ids.filter((x) => x.startsWith('m_')), 'work');
        return pick(...ids.filter((x) => x.startsWith('m_')), 'prep', 'retake', 'work');
      }
      if (ev === 'base.choose_major') return (targetMajor && pick(targetMajor)) || ids[0];
      if (ev === 'base.job_scout') return o.route === 'athlete' ? pick('sign', 'trial') : pick('study') ?? ids[ids.length - 1];
      if (ev === 'base.fx_go_am') return o.route === 'boxer' ? pick('go') : pick('hobby');
      if (o.route === 'property' && ev.startsWith('prop.')) return BUY.find((id) => ids.includes(id));
      // denge-2 measurement knob (FORK=stay|open): the shop/practice fork answered one way instead of a random pick
      // GAP=fund: a hole in the till is financed (savings, bank, family, deferral, partner) instead of a random pick
      if (ev === 'base.sb_gap' && GAP === 'fund') return pick('savings', 'loan', 'family_loan', 'defer', 'home', 'partner', 'family_gift');
      if (ev === 'base.shop_choice' && FORK) return FORK === 'stay' ? pick('stay') : pick('open', 'buy', 'partner');
      // V2.1 task 8 measurement knob (LAVISH_BOT=keep|cut): a lavish household's spending question answered one way
      // (keep: never cuts back, the stubborn spendthrift; cut: back to normal at the first question); default random
      if (LAVISH_BOT && lifestyleOf(s.player) === 'lavish' && (ev === 'base.lavish_cut' || ev === 'base.debt_cut'))
        return LAVISH_BOT === 'keep' ? pick('keep', 'carry') : pick('normal', 'frugal');
      // V2.1 decision policies (policy.ts); random = no opinion
      if (policy === 'manager' && ev === 'base.sb_manage') {
        const b = sideBiz(s.player) as Parameters<typeof manageAnswer>[0];
        const r = reserve();
        // nothing to fix: reinvest while the till is thin, take the surplus home when it is three reserves deep
        return manageAnswer(b, r, ids) ?? ((b?.cash ?? 0) > 3 * r ? pick('pay_max', 'pay_normal') : pick('pay_keep', 'pay_normal'));
      }
      return policyAnswer(policy, ev, ids);
    };
    /** The job board: apply for the target when it qualifies; a jobless real-mode player takes the best opening instead. */
    const jobBoardPick = (ids: string[]): string | undefined => {
      if (!ids.includes('job0')) return 'none';
      if (noJob()) return 'none';
      if (o.mode === 'controlled' && o.route !== 'jobhopper' && !SPORT.includes(o.route)) return 'none';
      const want = wantedJob();
      if (!want) return 'none';
      return applyToJob(s, want) ?? 'none';
    };
    /** What a real-mode player applies for right now (undefined = nothing). */
    const wantedJob = (): string | undefined => {
      const c = ctx();
      const odds = { high: 0.75, medium: 0.45, low: 0.15 } as const;
      // a sensible applicant: pay weighed by the odds the board shows
      const open = jobListing(c).filter((r) => r.qualifies).sort((x, z) => z.salary * odds[z.odds] - x.salary * odds[x.odds]);
      if (o.route === 'jobhopper') return open.find((r) => r.id !== life.lastJob && !r.partTime)?.id;
      if (target && s.player.jobId !== target && open.some((r) => r.id === target)) return target;
      // a target out of reach (wrong degree, sports careers over): a jobless adult takes the best-paid opening
      const jobless = !s.player.jobId || allJobs(s.enabledPacks).find((j) => j.id === s.player.jobId)?.partTime;
      const from = o.route === 'athlete' ? 23 : o.route === 'boxer' ? 26 : needsUni ? 23 : 18;
      if (jobless && age() >= from) return open.find((r) => !r.partTime)?.id;
      return undefined;
    };
    const settle = () => {
      let n = 0;
      while (s.pending && !s.dead && n++ < 40) {
        const opts = s.pending.choices.filter((c) => !c.disabled);
        if (!opts.length) {
          s.pending = null;
          break;
        }
        const ids = opts.map((x) => x.id);
        const want = prefer(s.pending.eventId, ids);
        const pick = want && ids.includes(want) ? want : bot.pick(opts).id;
        if (DEBUG) console.log(`  [${age()}] ${s.pending.eventId} {${ids.join(',')}} -> ${pick}`);
        choose(s, pick);
      }
    };
    const run = (id: string) => {
      if (s.dead || s.pending || !has(id)) return;
      doActivity(s, id);
      settle();
    };
    const randomAct = () => {
      const acts = activitiesFor(s.enabledPacks).filter((a) => !RANDOM_EXCLUDE.test(a.id));
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
    };
    /** The unemployed never work; a small-business owner works only until the business is founded (start-up money). */
    const noJob = () => o.route === 'unemployed' || (o.route === 'smallbiz' && !!sideBiz(s.player));
    const bizless = () => o.route === 'smallbiz' && !sideBiz(s.player) && !s.player.jobId && age() >= 18 && age() < 60 && !s.player.school;
    /** Controlled mode: the target job, given outright (education forced where the job needs it). */
    const assign = (jobId: string) => {
      const p = s.player;
      const job = allJobs(s.enabledPacks).find((j) => j.id === jobId);
      if (!job) return;
      if (EDUCATION_RANK[p.education] < EDUCATION_RANK[job.education]) p.education = job.education;
      if (p.school) p.school = null;
      const m = JOB_MAJORS[jobId]?.[0];
      if (m && majorOf(p) !== m) setMajor(ctx(), m);
      ctx().h.setJob(jobId);
    };

    // ---- route actions for one year
    const routeYear = () => {
      const p = s.player;
      const a = age();
      if (p.jailYears > 0 || p.retired) return;
      const jobNow = p.jobId ? allJobs(s.enabledPacks).find((j) => j.id === p.jobId) : undefined;
      // routes without a job never keep one (they turn down offers, and quit what an event gave them)
      if (noJob() && jobNow && !jobNow.partTime && a >= 18) {
        if (o.mode === 'controlled') ctx().h.setJob(null);
        else run('quit');
      }
      if ((o.route === 'smallbiz' || o.route === 'jobbiz') && a >= 18) {
        run('sb_start');
        run('sb_grow');
        run('sb_push');
      }
      if (o.route === 'property' && a >= 22) run('prop_listings');
      if (o.mode === 'controlled') controlledYear(a);
      else realYear(a);
      careerPath();
      if (s.player.jobId && !s.player.retired) run('work_hard');
      policyYear(a);
    };
    /** Yearly actions of the career-focused and the business-manager policies (nothing for the others). */
    const policyYear = (a: number) => {
      const p = s.player;
      if (policy === 'career') {
        // a pupil studies whatever the route (the degree routes already do this in real mode)
        if (p.school && !(o.mode === 'real' && needsUni)) run('school_study');
        if (p.jobId && !p.retired && a >= 18) for (const id of CAREER_ACTS) run(id);
      }
      if (policy === 'manager' && sideBiz(p) && !p.retired && a >= 18) {
        // the management card only when the numbers call for a change (every answer of it changes something)
        if (manageAnswer(sideBiz(p) as Parameters<typeof manageAnswer>[0], reserve(), ['lean', 'pay_keep', 'pay_normal', 'price_list'])) run('sb_manage');
        if (o.route !== 'smallbiz' && o.route !== 'jobbiz') {
          run('sb_grow');
          run('sb_push');
        }
      }
    };
    /**
     * Jobs with a practice path (mechanic, baker, hairdresser, software engineer) climb by recorded work and a review,
     * not by the yearly roll: do the work the path asks for, then ask for the review when every requirement is met.
     */
    const careerPath = () => {
      if (s.pending || s.dead) return;
      const view = careerProgressView(s);
      if (!view) return;
      const ready = view.routes.find((r) => !r.reason);
      if (ready) requestCareerPromotion(s, ready.id);
      for (const a of view.actions) if (!a.reason) applyCareerAction(s, a.id);
      const again = careerProgressView(s)?.routes.find((r) => !r.reason);
      if (again) requestCareerPromotion(s, again.id);
    };
    const controlledYear = (a: number) => {
      const p = s.player;
      if (o.route === 'jobhopper') {
        if (a < 24 || a >= 60) return;
        if (!p.jobId || a - life.lastHop >= life.hopGap) {
          life.hopIx = (life.hopIx + 1) % HOP_JOBS.length;
          life.lastJob = p.jobId ?? null;
          assign(HOP_JOBS[life.hopIx]);
          life.lastHop = a;
          life.hopGap = bot.int(2, 4);
        }
        return;
      }
      if (bizless()) assign('barista');
      if (!target) return;
      if (SPORT.includes(o.route)) {
        // given the sports career once at 24; after it ends, plays on like a real player (job board)
        if (a >= 24 && a < 34 && !life.heldTarget && p.jobId !== target) assign(target);
        else if (life.heldTarget && !p.jobId) realJobHunt(a);
        if (o.route === 'boxer') boxerYear(a);
        return;
      }
      if (a >= 24 && a < 60 && p.jobId !== target) assign(target);
    };
    const realJobHunt = (a: number) => {
      const p = s.player;
      if (a < 18 || a >= 60 || p.school) return;
      if (wantedJob()) run('job_search');
    };
    const realYear = (a: number) => {
      const p = s.player;
      if (o.route === 'jobhopper') {
        if (a >= 18 && a < 60 && !p.school) {
          if (p.jobId && life.lastHop >= 0 && a - life.lastHop >= life.hopGap) {
            life.lastJob = p.jobId;
            run('quit');
            life.hopGap = bot.int(2, 4);
          }
          if (!s.player.jobId) {
            run('job_search');
            if (s.player.jobId) life.lastHop = a;
          } else if (life.lastHop < 0) life.lastHop = a;
        }
        return;
      }
      if (bizless()) run('job_search');
      if (!target) return;
      // school: a goal-minded student studies when the job needs a degree
      if (p.school && needsUni) run('school_study');
      // V2.1 (task 7, scripts/econ-v2/edu-paths.ts): and reads at the library twice a year, as the UI families do (before:
      // "study for school" only, so the bot reached 17 with ~8 points less smarts than a reading pupil), and in a retake
      // year (mezuna kalma) does the year's YKS practice
      if (needsUni && !EDU_OLD && (p.school === 'primary' || p.school === 'highschool')) {
        run('library');
        run('library');
      }
      if (needsUni && !EDU_OLD && !p.school) {
        run('tr_yks_study');
        run('tr_yks_study');
      }
      if (o.route === 'athlete') {
        if (a >= 12 && a <= 22 && p.jobId !== 'athlete') run(p.stats.health < 75 ? 'fit_hard' : 'gym');
        if (a >= 16 && a <= 22 && p.jobId !== 'athlete') run('career_trials');
      }
      if (o.route === 'boxer') {
        if (a >= 12 && a <= 30 && !p.jobId) {
          run('fx_gym');
          run('fx_tournament');
        }
        boxerYear(a);
      }
      if (p.jobId === target) return;
      if (a < 18 || a >= 60 || p.school) return;
      // fix what blocks the target: Türkiye's police school and KPSS, a degree (back to university up to 30)
      if (targetJob && !targetJob.eventOnly) {
        const gaps = jobGaps(ctx(), targetJob);
        if (gaps.includes('academy')) run('career_police_school');
        if (gaps.includes('kpss')) run('career_kpss');
        if (gaps.includes('health')) run('fit_hard');
        if ((gaps.includes('education') || gaps.includes('major')) && needsUni && a <= 30) run('university');
      }
      realJobHunt(a);
    };
    /** A dynasty player wants heirs: dates when single (20–45), proposes after a year, and tries for up to two children. */
    const familyYear = () => {
      const a = age();
      if (a < 20 || a > 45 || s.player.jailYears > 0) return;
      const c = ctx();
      if (!c.h.partner()) return run('date');
      if (c.h.relatives('partner').length) run('propose');
      if (c.h.relatives('child').length < 2) run('baby');
    };
    const boxerYear = (a: number) => {
      const p = s.player;
      if (p.jobId === 'boxer') {
        if (a >= 36 || p.stats.health < 35) run('fx_retire');
        else run('fx_camp');
      }
    };

    // ---- the life
    for (let y = 0; y < 130 && !s.dead; y++) {
      const a = age();
      if (!classed && a >= 18) {
        classed = true;
        const p = s.player;
        if (o.klass === 'poor') {
          p.money = Math.min(p.money, 0) - col;
          p.flags.own_loan = s.year;
          // V2.1: money only by default (the cap at 35 shut medicine and law for every poor family); POOR=smarts = V2
          if (poorRule === 'money+smarts') p.stats.smarts = Math.min(p.stats.smarts, 35);
        }
        if (o.klass === 'rich') {
          p.money += 20 * col;
          p.home = { ...p.home, name: 'Flat', owned: true, value: Math.round(120000 * (col / 17000)) };
          p.ext = { ...(p.ext ?? {}), house: { tier: 'flat' } };
        }
        startCash = p.money;
        startNW = nw();
        ageStart = a;
      }
      settle();
      if (DEBUG) console.log(`[g${g} ${a}] job=${s.player.jobId}/${s.player.jobLevel} school=${s.player.school} edu=${s.player.education} major=${majorOf(s.player)} smarts=${s.player.stats.smarts} health=${s.player.stats.health} money=${s.player.money}`);
      routeYear();
      familyYear();
      if (s.player.stats.health < 40) run('doctor');
      randomAct();
      if (s.player.jobId === target) {
        life.heldTarget = true;
        life.peak = Math.max(life.peak, s.player.jobLevel);
      }
      if (s.dead) break;
      if (g < o.gens && a >= 65 && !s.pending && torchHeirs(s).length) {
        const pick = [...torchHeirs(s)].sort((x, z) => closeness(s, z.person.id) - closeness(s, x.person.id))[0];
        snapLedger();
        if (passTorch(s, pick.person.id)) break;
      }
      snapLedger();
      ageUp(s);
      settle();
      snapLedger();
      // year-end accounting (adults only)
      const now = age();
      if (now >= 18) {
        const p = s.player;
        counters.adult++;
        const job = p.jobId ? allJobs(s.enabledPacks).find((j) => j.id === p.jobId) : undefined;
        const working = !!job && !job.partTime;
        if (working) {
          counters.job++;
          jobYears.set(p.jobId!, (jobYears.get(p.jobId!) ?? 0) + 1);
        }
        if (!working && !p.school && !p.retired && now < 65 && !sideBiz(p)) counters.unemployed++;
        if (p.money < 0) counters.negCash++;
        const insolvNow = ((p.ext?.econ as { insolvent?: number } | undefined)?.insolvent ?? 0) > 0;
        if (insolvNow) {
          if (((p.ext?.econ as { insolvent?: number }).insolvent ?? 0) === 1) counters.engInsolvEp++;
          counters.engInsolv++;
        }
        // Doruk 12:52: temporary vs permanent debt apart (a cash-debt episode that ends in the same life is temporary)
        if (!cashEp && p.money < 0) { cashEp = true; counters.cashDebtEp++; }
        else if (cashEp && p.money >= 0) { cashEp = false; counters.cashDebtBack++; }
        const sb = sideBiz(p) as { last?: number } | undefined;
        if (sb) { counters.bizYears++; if (typeof sb.last === 'number' && sb.last < 0) counters.bizLossYears++; }
        const w = nw();
        if (w < 0) counters.negNW++;
        if (inEpisode < 0 && w < -col) {
          inEpisode = now;
          counters.episodes++;
        } else if (inEpisode >= 0 && w >= 0) {
          counters.recovered++;
          counters.recYears.push(now - inEpisode);
          inEpisode = -1;
        }
        o.onYear?.(s, g);
        if (p.jobId === target) {
          life.heldTarget = true;
          life.peak = Math.max(life.peak, p.jobLevel);
        }
      }
    }
    if (!s.dead) {
      lineageEnd = 'stuck';
      break;
    }
    snapLedger();
    // ---- the row
    const p = s.player;
    const wf = getCountry(p.countryId).wageFactor;
    const ledger = sumLedger([...periods] as LedgerYear[]);
    const econ = (p.ext?.econ ?? undefined) as Record<string, unknown> | undefined;
    const num = (...keys: string[]) => {
      for (const k of keys) if (typeof econ?.[k] === 'number') return econ[k] as number;
      return null;
    };
    const bankruptN = num('bankruptcies', 'bankruptcyCount', 'bankrupt') ?? (HAS_ECON ? 0 : null);
    const bankruptY = num('bankruptY');
    const recoverY = num('recoverY');
    const mainJob = [...jobYears.entries()].sort((x, z) => z[1] - x[1] || x[0].localeCompare(z[0]))[0]?.[0] ?? null;
    const biz = sideBiz(p);
    const mortgage = p.home.owned ? mortgagePayoff(p.home.loan) : 0;
    const top = targetJob ? targetJob.titles.length - 1 : null;
    rows.push({
      mode: o.mode, route: o.route, style: o.style, klass: o.klass, country: o.country, seed, idx: o.idx, gen: g, famGen: s.dynasty.generation,
      ageStart, ageEnd: s.dead.age, endCause: s.dead.cause, handedOver: !!s.dead.handedOver,
      startCash: Math.round(startCash), endCash: Math.round(p.money), startNW: Math.round(startNW), endNW: Math.round(s.dead.netWorth),
      ...ledger,
      inheritance: Math.round(inheritance), inheritanceCash: Math.round(inheritanceCash), ownSavings: Math.round(ownSavings),
      homeOwned: p.home.owned, homeValue: p.home.owned ? Math.round(p.home.value) : 0, homeEquity: Math.round(homeEquity(p.home)), mortgage: Math.round(mortgage),
      bizValue: biz ? Math.round(saleValue(ctx(), biz)) : 0, packNW: Math.round(packNetWorth(s)), thingsValue: Math.round(thingsWorth(p, s.year)),
      debt: Math.round(Math.max(0, -p.money) + mortgage),
      adultYears: counters.adult, unemployedYears: counters.unemployed, jobYears: counters.job, negCashYears: counters.negCash, negNWYears: counters.negNW,
      bankruptcies: bankruptN, bankruptcyRecoveryYears: num('recoverYears', 'recoveryYears', 'bankruptcyRecoveryYears', 'recovery'),
      insolvEpisodes: counters.episodes, insolvRecovered: counters.recovered, engInsolvYears: HAS_ECON ? counters.engInsolv : undefined, engInsolvEpisodes: HAS_ECON ? counters.engInsolvEp : undefined,
      cashDebtEpisodes: counters.cashDebtEp, cashDebtRecovered: counters.cashDebtBack,
      permanentDebt: p.money < 0 || s.dead.netWorth < 0, bizYears: counters.bizYears, bizLossYears: counters.bizLossYears,
      ...bizEvents(s, p.id),
      insolvRecoveryYears: counters.recYears.length ? counters.recYears.reduce((x, z) => x + z, 0) / counters.recYears.length : null,
      classStart: classOf(startNW, col), classEnd: classOf(s.dead.netWorth, col),
      target, targetReached: target ? life.heldTarget : null, peakRung: target ? life.peak : null, topRung: top,
      reachedTop: target && top !== null ? life.peak >= top : null,
      finalJob: p.jobId ?? (p.retired ? `retired:${p.jobTitle ?? ''}` : null), education: p.education,
      col, rate: getCountry(p.countryId).currency.rate, wageFactor: wf,
      policy, mainJob, jobsHeld: jobYears.size, targetYears: target ? (jobYears.get(target) ?? 0) : null,
      bankruptRecovered: bankruptN ? bankruptY !== null && recoverY !== null && recoverY >= bankruptY : null,
    });
    o.onLifeEnd?.(s, rows[rows.length - 1]);
    if (g === o.gens) break;
    // ---- the heir: the one handed over to; at a death the named heir, else the closest child, else the first option
    const opts = heirOptions(s);
    let heirId: string | undefined;
    if (s.dead.handedOver && s.dead.heirId) heirId = s.dead.heirId;
    else if (opts.length) {
      const named = opts.find((x) => `heir:${x.person.id}` in p.flags);
      const kids = opts.filter((x) => x.kind === 'child').sort((x, z) => closeness(s, z.person.id) - closeness(s, x.person.id));
      heirId = (named ?? kids[0] ?? opts[0]).person.id;
    }
    if (!heirId) {
      lineageEnd = 'no_heir';
      break;
    }
    continueAsChild(s, heirId);
    if (s.dead) {
      lineageEnd = 'heir_refused';
      break;
    }
    const first = s.player.cashLedger?.[0];
    ownSavings = first && first.openingKind === 'heirSavings' ? first.opening : 0;
    inheritanceCash = first ? Object.entries(first.credits).reduce((x, [k, v]) => x + (k === 'inheritance' || k === 'handover' || k === 'family' ? (v ?? 0) : 0), 0) + (first.debits.inheritedDebt ?? 0) : 0;
    inheritance = s.player.money + homeEquity(s.player.home) + packNetWorth(s) - ownSavings;
    o.onHeir?.(s, rows[rows.length - 1]);
  }
  return {
    mode: o.mode, route: o.route, style: o.style, klass: o.klass, country: o.country, seed, idx: o.idx,
    ...(policy !== 'random' && { policy }), ...(o.klass === 'poor' && { poorRule }), harness: HARNESS,
    gens: rows.length, lineageEnd, ms: Date.now() - t0, rows,
  };
}

/** Optional: FORK=stay or FORK=open answers base.shop_choice that way (default: a seeded random pick, as before). */
/** Optional: GAP=fund answers base.sb_gap by financing it (default: a seeded random pick, as before). */
const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const GAP = ENV?.GAP;
/** Optional: LAVISH_BOT=keep|cut answers a lavish household's spending question that way (V2.1 task 8). */
const LAVISH_BOT = ENV?.LAVISH_BOT;
const FORK = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FORK;
/** Optional: EDU_BOT=old plays school years as before V2.1 task 7 (no library, random LGS answer, no retake study), to
 * measure the bot's share of the change apart from the rules' share (scripts/econ-v2/edu-matrix.ts). */
const EDU_OLD = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.EDU_BOT === 'old';
const DEBUG = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SIM_DEBUG;
const closeness = (s: GameState, id: string) => s.player.relations.find((r) => r.personId === id)?.closeness ?? 0;

// ------------------------------------------------------------------ ledger

interface LedgerYear { year: number; opening: number; closing: number; openingKind?: string; credits: Record<string, number | undefined>; debits: Record<string, number | undefined> }
const TRANSFER = new Set(['inheritance', 'handover', 'family', 'inheritedDebt']);
/**
 * Totals over every cash-ledger year of the life (the ledger keeps 12 years, so the sim holds on to each year's
 * object as it goes). In the heir's first year the hand-over transfers are left out (they are counted as inheritance).
 * Reconciliation: opening + credits + debits must equal closing, and each year must open where the last one closed.
 */
function sumLedger(per: LedgerYear[]) {
  if (!per.length) return { income: null, expense: null, pay: null, support: null, interest: null, unlabelled: null, ledgerYears: 0, ledgerMismatch: 0, cats: {} };
  per.sort((a, b) => a.year - b.year);
  let income = 0, expense = 0, pay = 0, support = 0, interest = 0, unlabelled = 0, mismatch = 0;
  const cats: Record<string, number> = {};
  const add = (k: string, v: number) => (cats[k] = (cats[k] ?? 0) + v);
  per.forEach((y, i) => {
    const heirYear = y.openingKind === 'heirSavings';
    let sum = 0;
    for (const [k, v] of Object.entries(y.credits)) {
      sum += v ?? 0;
      if (heirYear && TRANSFER.has(k)) continue;
      income += v ?? 0;
      add(k, v ?? 0);
      if (k === 'pay') pay += v ?? 0;
      if (k === 'support') support += v ?? 0;
      if (k === 'other') unlabelled += v ?? 0;
    }
    for (const [k, v] of Object.entries(y.debits)) {
      sum += v ?? 0;
      if (heirYear && TRANSFER.has(k)) continue;
      expense += -(v ?? 0);
      add(k, v ?? 0);
      if (k === 'interest') interest += -(v ?? 0);
      if (k === 'other') unlabelled += v ?? 0;
    }
    if (Math.abs(y.opening + sum - y.closing) > 1) mismatch++;
    const prev = per[i - 1];
    if (prev && prev.year === y.year - 1 && Math.abs(prev.closing - y.opening) > 1) mismatch++;
  });
  const r = Math.round;
  return { income: r(income), expense: r(expense), pay: r(pay), support: r(support), interest: r(interest), unlabelled: r(unlabelled), ledgerYears: per.length, ledgerMismatch: mismatch, cats: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, r(v)])) };
}

/** Business history of one life (GameState.bizHistory, Economy V2 shop; absent on older trees -> zeros). */
function bizEvents(s: GameState, id: string): Record<string, number | undefined> {
  if (!HAS_BIZ_HISTORY) return {};
  const list = ((s as unknown as { bizHistory?: { byId: string; how: string }[] }).bizHistory ?? []).filter((e) => e.byId === id);
  const n = (how: string) => list.filter((e) => e.how === how).length;
  return { bizOpened: n('opened'), bizSold: n('sold'), bizClosed: n('closed'), bizLiquidated: n('liquidated'), bizFamilyLoan: n('familyLoan'), bizGap: n('gap'), bizInherited: n('inherited') };
}
