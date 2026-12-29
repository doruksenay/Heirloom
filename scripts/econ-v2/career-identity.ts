/**
 * Economy V2 (P1, careers): the economic identity of each career, measured on the real engine, one life at a time.
 *
 * Run: npx vite-node scripts/econ-v2/career-identity.ts [lives per cell=40] [out.json]
 * Env: JOBS=doctor,nurse,...   MODES=ctl,real   STYLES=normal,lavish   COUNTRIES=tr,us   POLICY=diligent|passive
 *      SHARD=i/n (every n-th seed; merge the JSON files with `merge out.json a.json b.json`)
 *
 * Modes
 * - ctl  (controlled, like the GPT test): the life runs on its own to 24, then gets the job with setJob (and the
 *        education/major the job needs). Lost the job later: it re-applies to the same job on the board, else any job.
 * - real (real entry): the bot aims at the job from childhood: reads at the library if the job needs a degree, picks the
 *        major in the Türkiye tercih (state, else private, else retake), sits the KPSS for state posts, goes to the
 *        police school, the fight gym (boxer), football trials (athlete) or the recruitment office (soldier, officer),
 *        and applies on the job board every year (twice) until hired. Not hired by 35: takes the best job it can get.
 * Policies: diligent = works hard and does the career actions of the practice ladders (engineer, mechanic, baker,
 *        hairdresser) and asks for the promotion when the board allows; passive = one random activity a year, like
 *        scripts/econ-sim.ts (GPT's bot). Both see a doctor when health < 40 and retire at 65.
 *
 * Per life (game money / wage factor = US-baseline dollars; × wageFactor × currency rate = TL on the TR scale):
 * lifetime gross pay, career-event money (statement keys work, creative, company*), pension received, years employed,
 * years in the target job, peak rung and whether the top rung was reached, target-job losses and job changes, the
 * income volatility (coefficient of variation of the yearly work income 25–60, and the worst year-on-year drop),
 * net worth at 65 and at death, age at death, age of the first full-time job.
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { activityUsesLeft as activityUses, ageUp, choose, doActivity, newGame, playerAge, setLifestyle } from '../../src/engine/game';
import { activitiesFor, packNetWorth } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';
import { getCountry } from '../../src/engine/world';
import { homeEquity, type Lifestyle } from '../../src/engine/economy';
import { makeCtx } from '../../src/engine/context';
import { BASE_JOBS, JOB_MAJORS, MAJOR_INFO, majorForJob, PART_TIME_JOBS, type MajorId } from '../../src/engine/careers';
import { applyToJob, JOB_BOARD_EVENT, jobListing } from '../../src/content/base/job-board';
import { applyCareerAction, careerProgressView, requestCareerPromotion } from '../../src/engine/career-progress';
import { peekFight } from '../../src/content/base/fight-state';
import { interviewOdds } from '../../src/content/base/software';

type Mode = 'ctl' | 'real';
type Policy = 'diligent' | 'passive';
const list = <T extends string>(env: string | undefined, all: T[]) => (env ? (env.split(',') as T[]) : all);
export const ALL_JOBS = ['doctor', 'nurse', 'police', 'engineer', 'teacher', 'lawyer', 'barista', 'retail', 'mechanic', 'farmer', 'artist', 'boxer', 'athlete', 'soldier', 'officer', 'chef', 'baker'];
const JOBS = list(process.env.JOBS, ALL_JOBS);
const MODES = list<Mode>(process.env.MODES, ['ctl', 'real']);
const STYLES = list<Lifestyle>(process.env.STYLES, ['normal', 'lavish']);
const COUNTRIES = list(process.env.COUNTRIES, ['tr']);
const POLICY = (process.env.POLICY ?? 'diligent') as Policy;
const [SHARD_I, SHARD_N] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false } };
const FIGHT = new Set(['boxer', 'kickboxer', 'mma_fighter']);
const RANDOM_SKIP = /^(sb_|boss_|sw_found|fx_|quit$|retire$|university$|job_search$|career_(police_school|enlist|trials|kpss)$|prop_)/;
const BIZ_KEYS = ['companySale', 'companyDistribution', 'companyCapital'];

export interface Row {
  job: string; mode: Mode; style: Lifestyle; country: string; seed: number; policy: Policy;
  got: boolean; firstJobAge: number; gross: number; event: number; biz: number; pension: number;
  yearsEmployed: number; yearsInJob: number; peak: number; top: boolean; rungs: number; losses: number; changes: number;
  cv: number; drop: number; worth65: number; worthDeath: number; age: number; debt65: boolean;
}

function play(job: string, mode: Mode, style: Lifestyle, country: string, seed: number): Row {
  const def = BASE_JOBS.find((j) => j.id === job)!;
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 2 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Ankara' : 'Austin', seed }, free);
  const bot: Rng = createRng(seed * 7919 + 17);
  const wf = getCountry(country).wageFactor;
  setLifestyle(s, style);
  const row: Row = { job, mode, style, country, seed, policy: POLICY, got: false, firstJobAge: 0, gross: 0, event: 0, biz: 0, pension: 0, yearsEmployed: 0, yearsInJob: 0, peak: -1, top: false, rungs: def.titles.length, losses: 0, changes: 0, cv: 0, drop: 0, worth65: NaN, worthDeath: 0, age: 0, debt65: false };
  const major: MajorId | undefined = JOB_MAJORS[job]?.[0] ?? (def.education === 'university' ? majorForJob(job) : undefined);
  const needsDegree = def.education === 'university';
  const fighter = FIGHT.has(job);
  let assigned = false;
  const income = new Map<number, number>(); // age -> work income
  const flows = new Map<number, Record<string, number>>(); // year -> ledger rows
  let lastJob: string | null = null;

  const settle = () => {
    let n = 0;
    while (s.pending && n++ < 14 && !s.dead) {
      const opts = s.pending.choices.filter((c) => !c.disabled && !c.hidden);
      const all = s.pending.choices.filter((c) => !c.disabled);
      const pool = opts.length ? opts : all;
      if (!pool.length) break;
      const ev = s.pending.eventId;
      const want = (id: string) => pool.find((o) => o.id === id);
      let pick = bot.pick(pool);
      const st = peekFight(s.player);
      if (ev === 'base.retirement') pick = want('retire') ?? pick;
      else if (ev === 'tr.yks') pick = mode === 'real' && needsDegree ? want('dershane') ?? pick : pick;
      else if (ev === 'tr.tercih' && mode === 'real') {
        if (needsDegree && major) pick = want(major) ?? want(`v_${major}`) ?? pool.find((o) => o.id.endsWith(major)) ?? want('retake') ?? pick;
        else pick = want('work') ?? pick;
      } else if (ev === 'base.choose_major' && major) pick = want(major) ?? pick;
      else if (ev === 'base.sw_interview') {
        const c = makeCtx(s, { ...s.pending.vars });
        const best = pool.map((o) => ({ o, odds: ['algo', 'portfolio', 'referral', 'course'].includes(o.id) ? interviewOdds(c, o.id as 'algo') : 0 })).sort((a, b) => b.odds - a.odds)[0];
        pick = best?.odds ? best.o : pick;
      } else if (ev === 'base.job_recruiter' && mode === 'real') pick = want(job === 'officer' ? 'officer' : 'enlist') ?? pick;
      else if (fighter && mode === 'real') {
        if (ev === 'base.job_fx_round') pick = want(st?.bout?.tip ?? '') ?? pool[0];
        else if (ev === 'base.job_fx_card') pick = want('fight') ?? pick;
        else if (ev === 'base.job_fx_go_am') pick = want('go') ?? pick;
        else if (ev === 'base.job_fx_turn_pro') pick = want('pro') ?? pick;
        else if (ev === 'base.fx_pick' || ev === 'base.fx_spotted') pick = pool.find((o) => o.id === 'boxing' || o.id === 'boxer') ?? pool[0];
        else if (ev === 'base.job_fx_fix') pick = want('refuse') ?? pick;
        else if (ev === 'base.job_fx_doctor') pick = want('rest') ?? pick;
      }
      choose(s, pick.id);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending) return;
    doActivity(s, id);
    settle();
  };
  /** Opens the board and applies for `target`; false when the board did not take the application. */
  const apply = (target: string): boolean => {
    if (s.dead || s.pending) return false;
    doActivity(s, 'job_search');
    if (s.pending?.eventId !== JOB_BOARD_EVENT) {
      settle();
      return false;
    }
    const id = applyToJob(s, target);
    if (!id) {
      // close the board without a pick
      const skip = s.pending.choices.find((c) => !c.disabled && !/^job\d$/.test(c.id));
      if (skip) choose(s, skip.id);
      settle();
      return false;
    }
    choose(s, id);
    settle();
    return true;
  };
  const anyJob = () => {
    if (s.dead || s.pending || s.player.jobId) return;
    const c = makeCtx(s);
    const best = jobListing(c).find((r) => r.qualifies && !r.partTime);
    if (best) apply(best.id);
  };
  const assign = () => {
    const p = s.player;
    p.school = null;
    if (def.education === 'university' || (job === 'officer')) {
      p.education = 'university';
      if (major) p.major = major;
    } else if (def.education === 'highschool' && p.education !== 'university') p.education = 'highschool';
    const c = makeCtx(s);
    c.h.setJob(job);
    assigned = true;
  };

  for (let y = 0; y < 130 && !s.dead; y++) {
    const age = playerAge(s);
    const p = s.player;
    // ---- entry
    if (mode === 'ctl') {
      if (age === 24 && !assigned) assign();
      if (assigned && !p.jobId && !p.retired && age >= 25 && age <= 60) {
        if (!apply(job)) anyJob();
      }
    } else {
      if (needsDegree && age >= 6 && age < 22) {
        run('library');
        run('library');
      }
      if (fighter && !peekFight(p)?.retired) {
        run('fx_gym');
        run('fx_tournament');
        run('fx_camp');
        if (age >= 18) run('fx_hype');
      }
      if (job === 'athlete' && age >= 16 && age <= 22 && p.jobId !== 'athlete' && !p.flags.ex_athlete) {
        if (p.stats.health < 75) run('gym');
        run('career_trials');
      }
      if (job === 'athlete' && p.jobId === 'athlete') run('career_train');
      const want = p.jobId !== job && !p.retired && !p.school && age >= 18;
      if (want && age <= 35 && !(fighter || job === 'athlete')) {
        if (job === 'soldier' || job === 'officer') run('career_enlist');
        else if (job === 'police' && country === 'tr' && p.education === 'highschool' && age <= 25) run('career_police_school');
        else {
          if (country === 'tr' && ['teacher'].includes(job)) run('career_kpss');
          if (!apply(job) && !p.jobId) anyJob();
          else if (p.jobId !== job) apply(job);
        }
      }
      if (!p.jobId && !p.retired && !p.school && age >= 18 && age <= 60 && (age > 35 || ((fighter || job === 'athlete') && (peekFight(p)?.retired !== undefined || p.flags.ex_athlete !== undefined || age > 23)))) anyJob();
    }
    // ---- the work year (the doctor first: the career actions use up the year's activities)
    if (p.stats.health < 40) run('doctor');
    if (p.jobId && !p.retired) {
      if (POLICY === 'diligent') {
        // a ready promotion first (asking needs a free activity), then the proof for the next one, then hard work
        const ask = () => {
          const r = careerProgressView(s)?.routes.find((x) => !x.reason);
          if (r) requestCareerPromotion(s, r.id);
        };
        ask();
        const view = careerProgressView(s);
        if (view) for (const a of view.actions) if (!a.reason && activityUses(s) > 1) applyCareerAction(s, a.id);
        ask();
        // economy v2: a master of a trade opens a shop of their own as soon as the savings allow (career-profiles.ts)
        run('career_own_shop');
        run('work_hard');
      }
    }
    if (POLICY === 'passive') {
      const acts = activitiesFor(s.enabledPacks).filter((a) => !RANDOM_SKIP.test(a.id));
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
    }
    if (s.dead) break;
    const jobBefore = s.player.jobId;
    ageUp(s);
    settle();
    // ---- record the year that just closed
    const pp = s.player;
    const a = playerAge(s);
    const b = (pp.ext?.engine as { budget?: { year: number; gross: number; support: number } } | undefined)?.budget;
    for (const st of pp.cashLedger ?? []) {
      const rec: Record<string, number> = {};
      for (const [k, v] of Object.entries(st.credits)) rec[k] = (rec[k] ?? 0) + (v ?? 0);
      for (const [k, v] of Object.entries(st.debits)) rec[k] = (rec[k] ?? 0) + (v ?? 0);
      flows.set(st.year, rec);
    }
    const gross = b && b.year === s.year ? b.gross : 0;
    row.gross += gross / wf;
    if (b && b.year === s.year && a >= 66) row.pension += b.support / wf;
    if (pp.jobId && !PART_TIME_JOBS.has(pp.jobId)) {
      row.yearsEmployed++;
      if (!row.firstJobAge) row.firstJobAge = a;
    }
    if (pp.jobId === job) {
      row.got = true;
      row.yearsInJob++;
      row.peak = Math.max(row.peak, pp.jobLevel);
    }
    if (jobBefore === job && pp.jobId !== job && !pp.retired && !s.dead) row.losses++;
    if (pp.jobId && pp.jobId !== lastJob && !PART_TIME_JOBS.has(pp.jobId)) {
      if (lastJob) row.changes++;
      lastJob = pp.jobId;
    }
    if (a === 65) {
      row.worth65 = (pp.money + homeEquity(pp.home) + packNetWorth(s)) / wf;
      row.debt65 = pp.money + homeEquity(pp.home) < 0;
    }
    income.set(a, gross / wf);
  }
  // career-event and business money from the statements, and the work income per age
  const birth = s.player.birthYear;
  for (const [year, rec] of flows) {
    const ev = (rec.work ?? 0) + (rec.creative ?? 0);
    const biz = BIZ_KEYS.reduce((x, k) => x + (rec[k] ?? 0), 0);
    row.event += ev / wf;
    row.biz += biz / wf;
    const age = year - birth;
    income.set(age, (income.get(age) ?? 0) + (ev + biz) / wf);
  }
  const ys: number[] = [];
  for (let age = 25; age <= 60; age++) ys.push(income.get(age) ?? 0);
  const work = ys.filter((x) => x > 0);
  const m = work.reduce((x, y) => x + y, 0) / Math.max(1, work.length);
  row.cv = work.length > 2 ? Math.sqrt(work.reduce((x, y) => x + (y - m) ** 2, 0) / work.length) / Math.max(1, m) : 0;
  for (let i = 1; i < ys.length; i++) if (ys[i - 1] > 0) row.drop = Math.max(row.drop, (ys[i - 1] - ys[i]) / ys[i - 1]);
  row.top = row.peak >= def.titles.length - 1;
  row.worthDeath = (s.dead?.netWorth ?? 0) / wf;
  row.age = s.dead?.age ?? playerAge(s);
  for (const k of ['gross', 'event', 'biz', 'pension', 'worth65', 'worthDeath'] as const) row[k] = Number.isFinite(row[k]) ? Math.round(row[k]) : row[k];
  row.cv = Math.round(row.cv * 100) / 100;
  row.drop = Math.round(row.drop * 100) / 100;
  return row;
}

// ---------------------------------------------------------------- report
export const q = (xs0: number[], p: number) => {
  const xs = xs0.filter((x) => Number.isFinite(x));
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(p * a.length))];
};
/** TL on the TR scale: US-baseline dollars × TR wage factor × the lira rate. */
const TL = 0.45 * (getCountry('tr').currency.rate ?? 40);
const m = (usd: number, country: string) => {
  const v = country === 'tr' ? usd * TL : usd;
  return Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1000)}K`;
};
const pc = (n: number, of: number) => `${Math.round((100 * n) / Math.max(1, of))}%`;

export function table(rows: Row[]): string {
  const out: string[] = [];
  const keys = [...new Set(rows.map((r) => `${r.country}|${r.mode}|${r.style}`))];
  for (const key of keys) {
    const [country, mode, style] = key.split('|');
    out.push(`\n## ${country.toUpperCase()} · ${mode} · ${style} (${country === 'tr' ? 'TL' : 'USD'}; P10 / median / P90)`);
    out.push('| job | n | got job | first job age | lifetime gross | event+biz money | pension | worth 65 | worth death | top rung | yrs in job | losses | changes | CV | worst drop |');
    out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    const jobs = [...new Set(rows.map((r) => r.job))];
    for (const job of jobs) {
      const all = rows.filter((r) => r.job === job && `${r.country}|${r.mode}|${r.style}` === key);
      if (!all.length) continue;
      const got = all.filter((r) => r.got);
      const R = got.length ? got : all;
      const tri = (f: (r: Row) => number) => `${m(q(R.map(f), 0.1), country)} / **${m(q(R.map(f), 0.5), country)}** / ${m(q(R.map(f), 0.9), country)}`;
      out.push(
        `| ${job} | ${all.length} | ${pc(got.length, all.length)} | ${q(R.map((r) => r.firstJobAge), 0.5)} | ${tri((r) => r.gross)} | ${m(q(R.map((r) => r.event + r.biz), 0.5), country)} | ${m(q(R.map((r) => r.pension), 0.5), country)} | ${tri((r) => r.worth65)} | ${m(q(R.map((r) => r.worthDeath), 0.5), country)} | ${pc(R.filter((r) => r.top).length, R.length)} | ${q(R.map((r) => r.yearsInJob), 0.5)} | ${(R.reduce((x, r) => x + r.losses, 0) / R.length).toFixed(2)} | ${(R.reduce((x, r) => x + r.changes, 0) / R.length).toFixed(2)} | ${q(R.map((r) => r.cv), 0.5).toFixed(2)} | ${q(R.map((r) => r.drop), 0.5).toFixed(2)} |`,
      );
    }
  }
  return out.join('\n');
}

if (process.argv[2] === 'merge') {
  const rows = process.argv.slice(4).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Row[]);
  writeFileSync(process.argv[3], JSON.stringify(rows));
  console.log(table(rows));
} else if (process.argv[2] !== 'lib') {
  const N = Number(process.argv[2] ?? 40);
  const outFile = process.argv[3];
  const rows: Row[] = [];
  const t0 = Date.now();
  for (const country of COUNTRIES)
    for (const mode of MODES)
      for (const style of STYLES)
        for (const job of JOBS)
          for (let seed = 1; seed <= N; seed++) {
            if (seed % SHARD_N !== SHARD_I) continue;
            rows.push(play(job, mode, style, country, seed * 101 + 7));
          }
  if (outFile) writeFileSync(outFile, JSON.stringify(rows));
  console.log(table(rows));
  console.error(`${rows.length} lives in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
