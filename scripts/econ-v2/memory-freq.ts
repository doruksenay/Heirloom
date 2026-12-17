/**
 * Economy V2.1 task 5 (family memory and repeated debt events): how often an old family story comes back, of what
 * kind, how often it repeats, and what the households ask for. Engine simulation (no UI): newGame → ageUp, every
 * pending event answered by a policy bot, the torch passed at 60–66 to the closest grown child.
 *
 * Runs unchanged on the base tree (9111d14) and on econ-v21/memory: it reads only event ids, choice ids and c.vars
 * (hh, amt, mk) of pending events, and the households book of the save.
 *
 *   N=200 GENS=10 POLICY=generous,random,cautious OUT=/tmp/mem-after.json nice -n 10 npx vite-node scripts/econ-v2/memory-freq.ts
 *
 * Policies (households' questions only; every other event is a seeded random pick):
 *  - generous: lends / takes the money / says yes (the GPT UI bot's habit: "borç ver" whenever it can)
 *  - random:   a uniform pick
 *  - cautious: refuses, keeps distance, steps back
 */
import { ageUp, canPassTorch, choose, continueAsChild, heirs, newGame, passTorch, setLifestyle, torchHeirs } from '../../src/engine/game';
import { makeCtx, ageOf } from '../../src/engine/context';
import { allJobs } from '../../src/content/registry';
import { EDUCATION_RANK } from '../../src/engine/careers';
import { createRng } from '../../src/engine/rng';
import { isKinHousehold } from '../../src/engine/households';
import { memoryRoot } from '../../src/engine/family-memory';
import { getCountry } from '../../src/engine/world';
import type { GameState } from '../../src/engine/types';
import { writeFileSync } from 'node:fs';

const N = Number(process.env.N ?? 200);
const GENS = Number(process.env.GENS ?? 10);
const POLICIES = (process.env.POLICY ?? 'generous,random,cautious').split(',') as Policy[];
const OUT = process.env.OUT;
const FROM = Number(process.env.FROM ?? 0);
/** Same-kind repeats are counted within this many generations. */
const WINDOW = 2;
type Policy = 'generous' | 'random' | 'cautious';

const JOBS = ['teacher', 'nurse', 'barista', 'mechanic', 'doctor', 'police', 'engineer', 'retail', 'chef', 'farmer'];
const PREF: Record<Policy, string[]> = {
  generous: ['lend', 'lend2', 'accept', 'collect', 'terms', 'yes', 'go', 'amends', 'small', 'gift', 'talk', 'support', 'sign'],
  random: [],
  cautious: ['refuse', 'refuse2', 'decline', 'distance', 'pass', 'no', 'firm', 'skip', 'extend'],
};

interface Ev {
  gen: number;
  age: number;
  ev: string;
  kind: string;
  hh?: string;
  amt?: number;
  money: number;
  pick: string;
  optional: boolean;
  atHandover: boolean;
}
interface Gen {
  gen: number;
  eligible: boolean;
  events: Ev[];
}

/** What a household event is (choice ids and c.vars are the same on both trees). */
function classify(ev: string, ids: string[], vars: Record<string, string | number>): { kind: string; optional: boolean } | undefined {
  if (ev === 'base.hh_ask') return { kind: 'ask', optional: false };
  if (ev === 'base.hh_heir') {
    if (ids.includes('collect')) return { kind: 'open_loan', optional: false };
    if (ids.includes('amends')) return { kind: 'refused_remembered', optional: true };
    if (ids.includes('accept')) return { kind: 'favour_returned', optional: true };
    if (ids.includes('lend2')) return { kind: 'loan_request', optional: true };
    return { kind: `heir:${ids.join('/')}`, optional: true };
  }
  if (ev === 'base.hh_memory') return { kind: 'partnership_offer', optional: true };
  if (ev === 'base.hh_meet') return { kind: `meet:${vars.mk ?? '?'}`, optional: true };
  if (ev === 'base.hh_return') return { kind: `return:${vars.rk ?? '?'}`, optional: true };
  if (ev === 'base.pt_terms') return { kind: 'pt_terms', optional: false };
  return undefined;
}

function play(idx: number, policy: Policy): Gen[] {
  const seed = 7_000_003 * (idx + 1 + FROM) + 11;
  const s: GameState = newGame(
    { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'Mersin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } },
  );
  const bot = createRng(seed ^ 0x5bd1e995);
  const out: Gen[] = [];
  let cur: Gen = { gen: 1, eligible: false, events: [] };
  let handover = false;
  const answer = () => {
    let g = 0;
    while (s.pending && !s.dead && g++ < 12) {
      const p = s.pending;
      const open = p.choices.filter((c) => !c.disabled);
      if (!open.length) {
        s.pending = null;
        break;
      }
      const ids = open.map((c) => c.id);
      const cl = classify(p.eventId, p.choices.map((c) => c.id), p.vars);
      let pick = bot.pick(open).id;
      if (cl && policy !== 'random') pick = PREF[policy].find((x) => ids.includes(x)) ?? pick;
      if (cl) {
        cur.events.push({
          gen: s.dynasty.generation,
          age: ageOf(s, s.player),
          ev: p.eventId,
          kind: cl.kind,
          hh: p.vars.hh !== undefined ? String(p.vars.hh) : undefined,
          amt: p.vars.amt !== undefined ? Number(p.vars.amt) : undefined,
          money: s.player.money,
          pick,
          optional: cl.optional,
          atHandover: handover,
        });
      }
      choose(s, pick);
    }
    handover = false;
  };
  const job = JOBS[idx % JOBS.length];
  for (let g = 1; g <= GENS; g++) {
    setLifestyle(s, 'normal');
    let guard = 0;
    const handAt = 60 + (bot.int(0, 6));
    while (!s.dead && guard++ < 130) {
      const a = ageOf(s, s.player);
      if (a >= 22 && a < 60 && !s.player.jobId && !s.player.retired && !s.player.school) {
        const def = allJobs(s.enabledPacks).find((j) => j.id === job);
        if (def) {
          if (EDUCATION_RANK[s.player.education] < EDUCATION_RANK[def.education]) s.player.education = def.education;
          makeCtx(s).h.setJob(job);
        }
      }
      if (g < GENS && a >= handAt && canPassTorch(s)) {
        const h = [...torchHeirs(s)].sort((x, z) => z.person.birthYear - x.person.birthYear).reverse()[0];
        passTorch(s, h.person.id);
        break;
      }
      ageUp(s);
      answer();
    }
    out.push(cur);
    if (g === GENS || !s.dead) break;
    const heirId = s.dead.heirId ?? heirs(s)[0]?.id;
    if (!heirId) break;
    continueAsChild(s, heirId);
    const eligible = (s.households?.list ?? []).some((hh) => !hh.archived && !isKinHousehold(s, hh) && memoryRoot(s, hh) !== undefined);
    cur = { gen: g + 1, eligible, events: [] };
    handover = true;
    answer();
  }
  return out;
}

const q = (xs: number[], p: number) => {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, z) => x - z);
  return a[Math.min(a.length - 1, Math.max(0, Math.floor(p * (a.length - 1) + 0.5)))];
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : NaN);
const TL = 40;

function summarise(policy: Policy, dyn: Gen[][]) {
  const col = getCountry('tr').costOfLiving;
  let handovers = 0, eligible = 0, withOpt = 0, withOptEligible = 0, cardOpt = 0, cardAny = 0, openCards = 0;
  let famRepeat = 0, famRepeatBase = 0, kindRepeat = 0, kindRepeatBase = 0, optEvents = 0, lifeMulti = 0;
  const kinds: Record<string, number> = {};
  const asks: { amt: number; share: number }[] = [];
  const picks: Record<string, number> = {};
  for (const gens of dyn) {
    const prevFam: (Set<string>)[] = [];
    const prevKinds: (Set<string>)[] = [];
    for (const g of gens) {
      for (const e of g.events) {
        if (e.kind === 'ask' || e.kind === 'loan_request') {
          if (e.amt !== undefined) asks.push({ amt: e.amt, share: e.money > 0 ? e.amt / e.money : Infinity });
        }
        picks[`${e.kind}:${e.pick}`] = (picks[`${e.kind}:${e.pick}`] ?? 0) + 1;
      }
      if (g.gen < 2) {
        prevFam.push(new Set());
        prevKinds.push(new Set());
        continue;
      }
      handovers++;
      if (g.eligible) eligible++;
      const opt = g.events.filter((e) => e.optional);
      const card = g.events.filter((e) => e.atHandover && e.ev === 'base.hh_heir');
      if (card.length) cardAny++;
      if (card.some((e) => !e.optional)) openCards++;
      if (card.some((e) => e.optional)) cardOpt++;
      if (opt.length) {
        withOpt++;
        if (g.eligible) withOptEligible++;
      }
      if (opt.length > 1) lifeMulti++;
      optEvents += opt.length;
      const fams = new Set(opt.map((e) => e.hh ?? '?'));
      const ks = new Set(opt.map((e) => e.kind));
      for (const e of opt) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
      // same family as the previous generation's optional memory
      const lastFam = prevFam[prevFam.length - 1];
      if (opt.length && lastFam && lastFam.size) {
        famRepeatBase++;
        if ([...fams].some((f) => lastFam.has(f))) famRepeat++;
      }
      const recent = new Set(prevKinds.slice(-WINDOW).flatMap((x) => [...x]));
      if (opt.length && recent.size) {
        kindRepeatBase++;
        if ([...ks].some((k) => recent.has(k))) kindRepeat++;
      }
      prevFam.push(fams);
      prevKinds.push(ks);
    }
  }
  const amts = asks.map((a) => a.amt * TL);
  const shares = asks.filter((a) => Number.isFinite(a.share)).map((a) => a.share * 100);
  const distinct = new Set(asks.map((a) => a.amt)).size;
  return {
    policy,
    dynasties: dyn.length,
    handovers,
    eligible,
    optionalAnyShare: withOpt / Math.max(1, handovers),
    optionalEligibleShare: withOptEligible / Math.max(1, eligible),
    handoverCardShare: cardAny / Math.max(1, handovers),
    handoverOptionalCardShare: cardOpt / Math.max(1, handovers),
    handoverOpenLoanShare: openCards / Math.max(1, handovers),
    livesWithTwoOrMoreOptional: lifeMulti / Math.max(1, handovers),
    optionalEvents: optEvents,
    kinds,
    sameFamilyNextGen: { n: famRepeat, of: famRepeatBase, share: famRepeat / Math.max(1, famRepeatBase) },
    sameKindWithin2Gens: { n: kindRepeat, of: kindRepeatBase, share: kindRepeat / Math.max(1, kindRepeatBase) },
    asks: {
      n: asks.length,
      distinctAmounts: distinct,
      tl: { p10: q(amts, 0.1), median: q(amts, 0.5), mean: Math.round(mean(amts)), p90: q(amts, 0.9), p99: q(amts, 0.99) },
      colYears: { p10: q(amts, 0.1) / TL / col, median: q(amts, 0.5) / TL / col, p90: q(amts, 0.9) / TL / col },
      shareOfCashPct: { n: shares.length, noCash: asks.length - shares.length, p10: q(shares, 0.1), median: q(shares, 0.5), p90: q(shares, 0.9), p99: q(shares, 0.99), over50: shares.filter((x) => x >= 50).length, over100: shares.filter((x) => x >= 100).length },
    },
    picks,
  };
}

const t0 = Date.now();
const all: Record<string, unknown>[] = [];
for (const policy of POLICIES) {
  const dyn: Gen[][] = [];
  for (let i = 0; i < N; i++) dyn.push(play(i, policy));
  const sum = summarise(policy, dyn);
  all.push(sum);
  console.log(JSON.stringify(sum, null, 1));
  console.error(`${policy}: ${N} dynasties in ${Math.round((Date.now() - t0) / 1000)} s`);
}
if (OUT) writeFileSync(OUT, JSON.stringify({ n: N, gens: GENS, policies: all }, null, 1));
