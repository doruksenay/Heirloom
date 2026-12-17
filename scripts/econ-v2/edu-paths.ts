/**
 * Economy V2.1 (task 7, education and career access): one Türkiye life from birth to 35, played through the real
 * engine under a scripted study policy, to separate the sim bot's strategy from the game's rules.
 *
 * Run: nice -n 10 npx vite-node scripts/econ-v2/edu-paths.ts [lives=200] [out.json]
 * Env: TARGETS=doctor,lawyer,teacher,engineer   POLICIES=diligent,bot,neglect   SHARD=i/n   CAP18=1 (the matrix sim's
 *      'poor' class cap: smarts ≤ 35 at 18, to measure what that knob alone does)
 *
 * Policies (the same seeds for every policy and target, so starting smarts and family are paired):
 * - diligent: what a sensible player who wants the job does: blocks and bedtime stories as a toddler; from 6 the
 *   library twice and "study for school" every year; the LGS year solving test books; the YKS with a dershane; the
 *   tercih takes the target major (state, then private/vakıf, then the English programme), else sits it again
 *   (mezuna kalma) while that is offered, else works; after the degree, applies for the target every year (KPSS first
 *   for state teachers).
 * - bot: scripts/econ-v2/bot.ts real mode, as it plays a child: "study for school" every school year only, one
 *   random activity a year, the LGS answered at random, the YKS with a dershane, the same tercih order, job search.
 * - bot2: bot.ts after V2.1 (task 7): as bot, plus the library twice a year at school, the LGS year with test books and
 *   "Study for the YKS" twice in a retake year (what a sensible player aiming at a degree job does).
 * - neglect: never studies; LGS "panic", YKS "trust your luck"; takes the target major only when the score opens it
 *   (no retake, no vakıf), applies for the target when qualified.
 * Every other event: a seeded random pick (bot RNG separate from the game's).
 */
import { writeFileSync } from 'node:fs';
import { ageUp, choose, doActivity, newGame, playerAge } from '../../src/engine/game';
import { activitiesFor } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';
import { BASE_JOBS, JOB_MAJORS, majorOf, type MajorId } from '../../src/engine/careers';
import { applyToJob, JOB_BOARD_EVENT, jobListing } from '../../src/content/base/job-board';
import { jobGaps } from '../../src/content/base/util';
import { makeCtx } from '../../src/engine/context';
import { peekTr } from '../../src/content/culture-tr/common';

type Policy = 'diligent' | 'bot' | 'bot2' | 'neglect';
const list = <T extends string>(env: string | undefined, all: T[]) => (env ? (env.split(',') as T[]) : all);
const TARGETS = list(process.env.TARGETS, ['doctor', 'lawyer', 'teacher', 'engineer']);
const POLICIES = list<Policy>(process.env.POLICIES, ['diligent', 'bot', 'bot2', 'neglect']);
const [SHARD_I, SHARD_N] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const CAP18 = process.env.CAP18 === '1';
const N = Number(process.argv[2] ?? 200);
const OUT = process.argv[3] ?? 'edu-paths.json';
const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false } };
const RANDOM_EXCLUDE = /^(job_search|university|quit|retire|work_hard|career_.*|move_abroad|move_home|sb_.*|sw_found|fx_.*|prop_.*|street_.*|st_.*|crime_.*|shoplift|home_sell|lottery)$/;

export function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0x7fffffff;
}

export interface EduRow {
  target: string; policy: Policy; idx: number; seed: number;
  smarts0: number; smarts13: number; smarts17: number; smarts18: number; grades17: number | null;
  parentsPay: number; lgs: number | null; lise: string | null; yks: number[]; major: string | null; vakif: boolean;
  majorAge: number | null; gradAge: number | null; targetAge: number | null; job30: string | null; job35: string | null;
  education: string; gaps25: string[]; died: number | null;
}

export function playEdu(target: string, policy: Policy, idx: number): EduRow {
  const seed = hash(`edu|${idx}`);
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'Mersin', seed }, free);
  const bot: Rng = createRng(hash(`edubot|${seed}|${policy}`));
  const job = BASE_JOBS.find((j) => j.id === target)!;
  const major: MajorId | undefined = JOB_MAJORS[target]?.[0];
  const parents = s.player.relations.filter((r) => r.kind === 'mother' || r.kind === 'father').map((r) => s.people[r.personId]);
  const parentsPay = Math.max(...parents.map((q) => BASE_JOBS.find((j) => j.titles.includes(q.jobTitle ?? '') || j.titlesTr?.includes(q.jobTitle ?? ''))?.baseSalary ?? 0));
  const row: EduRow = {
    target, policy, idx, seed, smarts0: s.player.stats.smarts, smarts13: 0, smarts17: 0, smarts18: 0, grades17: null, parentsPay,
    lgs: null, lise: null, yks: [], major: null, vakif: false, majorAge: null, gradAge: null, targetAge: null, job30: null, job35: null, education: 'none', gaps25: [], died: null,
  };
  const age = () => playerAge(s);
  const has = (id: string) => activitiesFor(s.enabledPacks).some((a) => a.id === id);

  const pickFor = (ev: string, ids: string[]): string | undefined => {
    const want = (...w: string[]) => w.find((x) => ids.includes(x));
    if (ev === 'base.retirement') return want('retire');
    if (ev === 'tr.askerlik') return want('serve');
    if (ev === JOB_BOARD_EVENT) return 'none';
    if (ev === 'tr.lgs') return policy === 'diligent' || policy === 'bot2' ? want('grind') : policy === 'neglect' ? want('panic') : undefined;
    if (ev === 'tr.yks') return policy === 'neglect' ? want('relax') : want('dershane', 'self');
    if (ev === 'tr.tercih') {
      if (!major) return want(...ids.filter((x) => x.startsWith('m_')), 'work');
      if (policy === 'neglect') return want(`m_${major}`, 'work');
      return want(`m_${major}`, `v_${major}`, 'prep', 'retake', 'work');
    }
    if (ev === 'base.choose_major') return major && want(major);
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
      const ev = s.pending.eventId;
      let want = pickFor(ev, ids);
      // the English programme is the target only when it is the target major
      if (want === 'prep' && String(s.pending.vars.pm) !== major) want = ids.includes('retake') ? 'retake' : ids.includes('work') ? 'work' : undefined;
      choose(s, want && ids.includes(want) ? want : bot.pick(opts).id);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending || !has(id)) return;
    doActivity(s, id);
    settle();
  };
  const apply = (id: string): boolean => {
    if (s.dead || s.pending) return false;
    doActivity(s, 'job_search');
    const pend = s.pending as GameState['pending'];
    if (pend?.eventId !== JOB_BOARD_EVENT) {
      settle();
      return false;
    }
    const pick = applyToJob(s, id);
    if (!pick) {
      const skip = pend.choices.find((c) => !c.disabled && !/^job\d$/.test(c.id));
      if (skip) choose(s, skip.id);
      settle();
      return false;
    }
    choose(s, pick);
    settle();
    return true;
  };
  const randomAct = () => {
    const acts = activitiesFor(s.enabledPacks).filter((a) => !RANDOM_EXCLUDE.test(a.id));
    if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
  };

  for (let y = 0; y < 40 && !s.dead; y++) {
    const a = age();
    const p = s.player;
    settle();
    if (a === 13) row.smarts13 = p.stats.smarts;
    if (a === 17) {
      row.smarts17 = p.stats.smarts;
      const g = (p.ext?.young as { grades?: number } | undefined)?.grades;
      row.grades17 = typeof g === 'number' ? g : null;
    }
    if (a === 18 && CAP18) p.stats.smarts = Math.min(p.stats.smarts, 35);
    if (a === 18) row.smarts18 = p.stats.smarts;
    if (policy === 'diligent') {
      if (a >= 1 && a <= 5) {
        run('toddler_blocks');
        run('toddler_story');
      }
      if (a >= 6 && a <= 17) {
        run('library');
        run('library');
        run('school_study');
      }
      if (p.school === 'university') {
        run('library');
        run('library');
      }
    } else if (policy === 'bot' || policy === 'bot2') {
      if (p.school) run('school_study');
      if (policy === 'bot2' && (p.school === 'primary' || p.school === 'highschool')) {
        run('library');
        run('library');
      }
    }
    // the year after choosing to sit the YKS again (mezuna kalma)
    if (policy === 'diligent' || policy === 'bot2') {
      run('tr_yks_study');
      run('tr_yks_study');
    }
    // the target, once the schooling is done
    if (p.jobId !== target && a >= 18 && !p.school && a <= 35) {
      const c = makeCtx(s);
      const gaps = jobGaps(c, job);
      if (gaps.includes('kpss')) run('career_kpss');
      // no degree yet: back to university (the TR tercih) while young, like bot.ts realYear
      // (a sensible player waits for the retake's YKS; the old matrix bot opened the tercih again in the same year, which
      // the base game allowed before V2.1)
      const waiting = peekTr(p)?.retake === s.year && policy !== 'bot';
      if ((gaps.includes('education') || gaps.includes('major')) && policy !== 'neglect' && a <= 30 && !p.jobId && !waiting) run('university');
      if (!jobGaps(makeCtx(s), job).length) apply(target);
      else if (!p.jobId && a >= 22) {
        const best = jobListing(makeCtx(s)).find((r) => r.qualifies && !r.partTime);
        if (best) apply(best.id);
      }
    }
    if (policy !== 'diligent' || a >= 18) randomAct();
    if (a === 25) row.gaps25 = jobGaps(makeCtx(s), job);
    if (p.jobId === target && row.targetAge === null) row.targetAge = a;
    if (a === 30) row.job30 = p.jobId;
    if (a === 35) row.job35 = p.jobId;
    const st = peekTr(p);
    if (st?.lgs !== undefined) row.lgs = st.lgs;
    if (st?.lise) row.lise = st.lise;
    if (st?.yks !== undefined && st.tries !== undefined && row.yks.length < st.tries) row.yks.push(st.yks);
    if (p.school === 'university' && row.majorAge === null) {
      row.majorAge = a;
      row.major = majorOf(p);
      row.vakif = !!st?.vakif;
    }
    if (a >= 35) break;
    const wasStudent = p.school === 'university';
    ageUp(s);
    settle();
    if (wasStudent && s.player.education === 'university' && row.gradAge === null) row.gradAge = age();
    if (s.player.jobId === target && row.targetAge === null) row.targetAge = age();
    const st2 = peekTr(s.player);
    if (st2?.yks !== undefined && st2.tries !== undefined && row.yks.length < st2.tries) row.yks.push(st2.yks);
  }
  row.education = s.player.education;
  if (s.dead) row.died = s.dead.age;
  if (row.major === null && majorOf(s.player)) row.major = majorOf(s.player);
  return row;
}

if (!process.env.VITEST && !process.env.EDU_LIB) {
  const rows: EduRow[] = [];
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    if (i % SHARD_N !== SHARD_I) continue;
    for (const target of TARGETS) for (const pol of POLICIES) rows.push(playEdu(target, pol, i));
    if (i % 25 === 0) console.error(`${i}/${N} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  writeFileSync(OUT, JSON.stringify(rows));
  const by = new Map<string, EduRow[]>();
  for (const r of rows) by.set(`${r.target}|${r.policy}`, [...(by.get(`${r.target}|${r.policy}`) ?? []), r]);
  for (const [k, rs] of by) {
    const pct = (f: (r: EduRow) => boolean) => ((100 * rs.filter(f).length) / rs.length).toFixed(1);
    const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : NaN);
    console.log(
      `${k.padEnd(18)} n=${rs.length} sm17=${med(rs.map((r) => r.smarts17))} yks1=${med(rs.filter((r) => r.yks.length).map((r) => r.yks[0]))} best=${med(rs.filter((r) => r.yks.length).map((r) => Math.max(...r.yks)))} major=${pct((r) => r.major === JOB_MAJORS[r.target]?.[0])}% vakif=${pct((r) => r.vakif)}% grad=${pct((r) => r.gradAge !== null)}% target=${pct((r) => r.targetAge !== null)}% at35=${pct((r) => r.job35 === r.target)}%`,
    );
  }
}
