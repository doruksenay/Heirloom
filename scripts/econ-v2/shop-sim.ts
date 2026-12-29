/**
 * Economy V2 · shopkeeping (sub-agent 5): whole lives with real game rules for four money paths, to see where the
 * gap between "a job", "a job and a small business" and "only a shop" comes from.
 *
 * Run: npx vite-node scripts/econ-v2/shop-sim.ts [lives per cell=40] [out.json] [generations=2]
 * Env: STRATS=job,jobside,shop,shopbad · STYLES=frugal,normal,lavish (default normal) · COUNTRIES=tr,us (default tr)
 *      SHARD=i/n · SEED0 (default 7000) · LOG=seed:strat prints that life's business log lines.
 *
 * Paths (the bot's own choices; every event outcome is the game's):
 * - job: applies on the job board while jobless (any listed job), no business;
 * - jobside: the same, plus starts a small business, grows it once (to the first size) when it pays and is full, puts in
 *   extra hours every year;
 * - shop: never takes a job (declines the board, quits a job an event hands over), starts a business, grows it when
 *   last year paid and the shop could not serve everyone, puts in extra hours every year;
 * - shopbad: like shop, but takes the risky or careless answer in every business event, grows whenever allowed (with
 *   a loan when the savings fall short) and closes the shop in the first losing year it is asked about.
 * When a business loses money the patient paths (jobside, shop) keep it open.
 * Everyone sees a doctor under health 40 and does one random non-career activity a year.
 * Money in TL at the TR scale (game money × currency rate) for TR lives, USD for US lives.
 */
import { writeFileSync } from 'node:fs';
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, playerAge, setLifestyle } from '../../src/engine/game';
import { activitiesFor, packNetWorth } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState } from '../../src/engine/types';
import { getCountry } from '../../src/engine/world';
import { homeEquity, type Lifestyle } from '../../src/engine/economy';
import { businessWorth } from '../../src/content/base/estate';
import { sideBiz } from '../../src/content/base/side-business';

export type Strat = 'job' | 'jobside' | 'shop' | 'shopbad';
const ALL: Strat[] = ['job', 'jobside', 'shop', 'shopbad'];
const list = <T extends string>(env: string | undefined, all: T[], dflt: T[]) => (env ? (env.split(',') as T[]).filter((x) => all.includes(x)) : dflt);
const STRATS = list(process.env.STRATS, ALL, ALL);
const STYLES = list<Lifestyle>(process.env.STYLES, ['frugal', 'normal', 'lavish'], ['normal']);
const COUNTRIES = list(process.env.COUNTRIES, ['tr', 'us'], ['tr']);
const [SHARD_I, SHARD_N] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const SEED0 = Number(process.env.SEED0 ?? 7000);
const LOG = process.env.LOG;

/** Risky or careless answers to the small-business events (shopbad). */
const BAD: Record<string, string> = {
  'base.sb_rush_order': 'yes', 'base.sb_bad_review': 'fight', 'base.sb_competitor': 'prices', 'base.sb_big_client': 'sign',
  'base.sb_supplier': 'pay', 'base.sb_viral': 'all', 'base.sb_family_job': 'hire', 'base.sb_burnout': 'push',
  'base.sb_buyout': 'keep', 'base.sb_theft': 'slow', 'base.sb_newspaper': 'no', 'base.sb_apprentice': 'no',
  'base.sb_inspector': 'show', 'base.sb_close': 'keep', 'base.sb_losing': 'close',
};
const CAREER_ACTS = new Set(['job_search', 'quit', 'retire', 'work_hard', 'university']);

export interface Row {
  strat: Strat;
  style: Lifestyle;
  country: string;
  seed: number;
  gen: number;
  ageAtDeath: number;
  worth65: number | null;
  money65: number;
  biz65: number;
  worthDeath: number;
  cashDeath: number;
  /** Lifetime money by source (TL / USD), from the cash ledger. */
  pay: number;
  support: number;
  /** Of it, before 65 (odd-jobs benefits, in-work top-ups and the safety net; the pension comes after). */
  supportPre65: number;
  side: number;
  bizIn: number;
  bizOut: number;
  invest: number;
  sale: number;
  /** Business years, best level, closures, sales, failures (business shut with less than it took in). */
  bizYears: number;
  jobYears: number;
  maxLevel: number;
  closed: number;
  sold: number;
  lossYears: number;
  /** Sum of yearly losses the household paid (negative profit years). */
  lossPaid: number;
  /** Capital lost: the business's cash result (profit, losses, fit-outs, loan, sale or close-out, or its value at death) when negative at a closing or at death; 0 otherwise. */
  netCapital: number;
  bizWorthDeath: number;
  /** Businesses run this life (each start or inherited one) and how many ended below what was put in. */
  episodes: number;
  failedEpisodes: number;
  inheritedBiz: boolean;
  keptToDeath: boolean;
  log?: string[];
}

function play(seed: number, strat: Strat, style: Lifestyle, country: string, gens: number): Row[] {
  const s: GameState = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, ...(LOG ? { language: 'tr' as const } : {}) } },
  );
  const bot: Rng = createRng(seed * 7919 + style.length);
  const rows: Row[] = [];
  const toShow = (n: number) => Math.round(country === 'tr' ? n * getCountry('tr').currency.rate : n / getCountry(country).wageFactor);
  for (let g = 1; g <= gens; g++) {
    setLifestyle(s, style);
    const shopOnly = strat === 'shop' || strat === 'shopbad';
    const withBiz = strat !== 'job';
    const inheritedBiz = !!sideBiz(s.player);
    const ledger = new Map<number, { credits: Record<string, number>; debits: Record<string, number> }>();
    const snap = () => {
      for (const per of s.player.cashLedger ?? []) ledger.set(per.year, { credits: { ...per.credits } as Record<string, number>, debits: { ...per.debits } as Record<string, number> });
    };
    let worth65: number | null = null;
    let money65 = 0;
    let biz65 = 0;
    let bizYears = 0, jobYears = 0, maxLevel = 0, closed = 0, sold = 0, lossYears = 0, lossPaid = 0;
    const bizLog: string[] = [];
    /** Business cash so far this life (profit and losses, events, fit-outs, loan principal, sales and close-outs). */
    const BIZ = ['side', 'business', 'investment', 'loan', 'assetSale'];
    const bizCash = () => {
      snap();
      return [...ledger.values()].reduce((a, per) => a + BIZ.reduce((b, k) => b + (per.credits[k] ?? 0) + (per.debits[k] ?? 0), 0), 0);
    };
    const endings: number[] = [];
    /** The business cash at the start of the current business (a restart is a new business). */
    let epStart: number | null = sideBiz(s.player) ? 0 : null;
    const settle = () => {
      let n = 0;
      while (s.pending && n++ < 8 && !s.dead) {
        const opts = s.pending.choices.filter((c) => !c.disabled);
        if (!opts.length) break;
        const ev = s.pending.eventId;
        const ids = opts.map((o) => o.id);
        let pick: string | undefined;
        if (ev === 'base.job_board') pick = shopOnly ? 'none' : bot.pick(ids.filter((i) => i !== 'none').length ? ids.filter((i) => i !== 'none') : ids);
        else if (ev === 'base.sb_start') pick = bot.pick(ids.filter((i) => i !== 'no'));
        else if (strat === 'shopbad' && BAD[ev] && ids.includes(BAD[ev])) pick = BAD[ev];
        else if (withBiz && (ev === 'base.sb_close' || ev === 'base.sb_buyout' || ev === 'base.sb_losing') && ids.includes('keep')) pick = 'keep';
        if (!pick || !ids.includes(pick)) pick = bot.pick(opts).id;
        const had = sideBiz(s.player);
        const me = s.player;
        const pre = had || ev !== 'base.sb_start' ? 0 : bizCash();
        choose(s, pick);
        if (s.player === me && had && !sideBiz(s.player)) {
          if (pick === 'sell') sold++;
          else closed++;
          endings.push(bizCash() - (epStart ?? 0));
          epStart = null;
        }
        if (s.player === me && !had && sideBiz(s.player)) epStart = pre;
      }
    };
    const run = (id: string) => {
      if (s.dead || s.pending) return;
      if (!activitiesFor(s.enabledPacks).some((a) => a.id === id)) return;
      doActivity(s, id);
      settle();
    };
    const randomAct = () => {
      const acts = activitiesFor(s.enabledPacks).filter((a) => !a.id.startsWith('sb_') && !a.id.startsWith('boss_') && !CAREER_ACTS.has(a.id));
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
    };
    const nw = () => s.player.money + homeEquity(s.player.home) + packNetWorth(s);
    for (let y = 0; y < 130 && !s.dead; y++) {
      const age = playerAge(s);
      const seen = new Set(s.player.log);
      if (age === 65 && worth65 === null) {
        worth65 = nw();
        money65 = s.player.money;
        biz65 = businessWorth(s);
      }
      if (age >= 18 && !s.player.retired) {
        if (!shopOnly && !s.player.jobId && age < 65) run('job_search');
        if (shopOnly && s.player.jobId) run('quit');
        if (withBiz && age < 70) {
          if (!sideBiz(s.player)) run('sb_start');
          // grow when the name allows it and last year paid (shopbad: whenever it is allowed)
          const b = sideBiz(s.player);
          if (b && (strat === 'shopbad' || (b.last > 0 && ((b.books as { served?: number } | undefined)?.served ?? 1) >= 0.95 && (strat !== 'jobside' || b.level < 1)))) run('sb_grow');
          run('sb_push');
        }
      }
      if (s.player.stats.health < 40) run('doctor');
      randomAct();
      if (s.dead) break;
      const b0 = sideBiz(s.player);
      ageUp(s);
      const b1 = sideBiz(s.player);
      if (b1) {
        bizYears++;
        maxLevel = Math.max(maxLevel, b1.level);
        if (b1.last < 0) {
          lossYears++;
          lossPaid += -b1.last;
        }
      } else if (b0 && s.player === s.player) closed += 0;
      if (s.player.jobId) jobYears++;
      snap();
      settle();
      snap();
      if (LOG && LOG === `${seed}:${strat}`)
        for (const e of s.player.log.filter((x) => !seen.has(x)))
          if (/işlet|dükkân|tezgâh|kâr|zarar|kira|kredi|demirbaş|büyü|kapat|satış|müşteri|fırın|tamir|el işi|ders|fide|sipariş/i.test(e.text)) bizLog.push(`${e.year} (${e.age}): ${e.title ? `[${e.title}] ` : ''}${e.text}`);
    }
    if (!s.dead) break;
    const sum = (side: 'credits' | 'debits', keys: string[]) => [...ledger.values()].reduce((a, per) => a + keys.reduce((b, k) => b + (per[side][k] ?? 0), 0), 0);
    const pay = sum('credits', ['pay']);
    const support = sum('credits', ['support']);
    const born = s.player.birthYear;
    const supportPre65 = [...ledger.entries()].filter(([y]) => y - born < 65).reduce((a, [, per]) => a + (per.credits.support ?? 0), 0);
    const side = sum('credits', ['side']) + sum('debits', ['side']);
    const bizIn = sum('credits', ['business']);
    const bizOut = sum('debits', ['business']);
    const invest = sum('debits', ['investment']);
    const sale = sum('credits', ['assetSale']);
    const bw = businessWorth(s);
    // a business still open at death counts with what it would fetch (net of its loan)
    if (sideBiz(s.player)) endings.push(bizCash() - (epStart ?? 0) + bw);
    const lostAt = endings.filter((e) => e < 0);
    rows.push({
      strat, style, country, seed, gen: g,
      ageAtDeath: s.dead.age,
      worth65: worth65 === null ? null : toShow(worth65),
      money65: toShow(money65),
      biz65: toShow(biz65),
      worthDeath: toShow(s.dead.netWorth),
      cashDeath: toShow(s.player.money),
      pay: toShow(pay), support: toShow(support), supportPre65: toShow(supportPre65), side: toShow(side), bizIn: toShow(bizIn), bizOut: toShow(bizOut), invest: toShow(invest), sale: toShow(sale),
      bizYears, jobYears, maxLevel, closed, sold, lossYears, lossPaid: toShow(lossPaid),
      netCapital: lostAt.length ? toShow(-Math.min(...lostAt)) : 0,
      episodes: endings.length,
      failedEpisodes: lostAt.length,
      bizWorthDeath: toShow(bw),
      inheritedBiz,
      keptToDeath: !!sideBiz(s.player),
      ...(bizLog.length ? { log: bizLog } : {}),
    });
    if (g === gens) break;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = opts.length ? bot.pick(opts) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
  }
  return rows;
}

// ---------------------------------------------------------------- report
export const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const M = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(2)} Mn` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)} B` : `${Math.round(n)}`);
const dist = (xs: number[]) => (xs.length ? `${M(pct(xs, 0.5))} [${M(pct(xs, 0.1))} / ${M(pct(xs, 0.9))}]` : '-');
const med = (xs: number[]) => M(pct(xs, 0.5));
const share = (n: number, d: number) => `${Math.round((100 * n) / Math.max(1, d))}%`;

export function tables(rows: Row[]): string {
  const out: string[] = [];
  const keys = [...new Set(rows.map((r) => `${r.country} · ${r.style}`))].sort();
  for (const key of keys) {
    out.push(`### ${key}`, '', '| yol | nesil | n | servet 65 medyan [P10 / P90] | ölümde servet | maaş (ömür) | destek | işletme kârı | yatırım | olay ± | satış | işletme yılı | işte yıl | en büyük seviye | zarar yılı | kapanış/satış | sermaye kaybeden | kaybın medyanı | işletme değeri (ölüm) | 65te borçlu | 5+ zarar yılı | hiç kurmadı | maaşlı medyanı geçen |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const gen of [1, 2, 3]) {
      const jobRows = rows.filter((r) => `${r.country} · ${r.style}` === key && r.gen === gen && r.strat === 'job');
      const jobMed = pct(jobRows.map((r) => r.worth65 ?? r.worthDeath), 0.5);
      for (const st of ALL) {
        const rs = rows.filter((r) => `${r.country} · ${r.style}` === key && r.gen === gen && r.strat === st);
        if (!rs.length) continue;
        const w65 = rs.filter((r) => r.worth65 !== null).map((r) => r.worth65!);
        const biz = rs.filter((r) => r.bizYears > 0);
        const failed = biz.filter((r) => r.netCapital > 0);
        const eps = biz.reduce((a, r) => a + r.episodes, 0);
        const epsFailed = biz.reduce((a, r) => a + r.failedEpisodes, 0);
        const beat = rs.filter((r) => (r.worth65 ?? r.worthDeath) > jobMed).length;
        out.push(
          `| ${st} | ${gen} | ${rs.length} | ${dist(w65)} | ${med(rs.map((r) => r.worthDeath))} | ${med(rs.map((r) => r.pay))} | ${med(rs.map((r) => r.support))} | ${med(rs.map((r) => r.side))} | ${med(rs.map((r) => r.invest))} | ${med(rs.map((r) => r.bizIn + r.bizOut))} | ${med(rs.map((r) => r.sale))} | ${med(rs.map((r) => r.bizYears))} | ${med(rs.map((r) => r.jobYears))} | ${(biz.reduce((a, r) => a + r.maxLevel, 0) / Math.max(1, biz.length)).toFixed(1)} | ${med(biz.map((r) => r.lossYears))} | ${biz.reduce((a, r) => a + r.closed, 0)}/${biz.reduce((a, r) => a + r.sold, 0)} | ${share(failed.length, biz.length)} (${epsFailed}/${eps} iş) | ${med(failed.map((r) => r.netCapital))} | ${med(rs.map((r) => r.bizWorthDeath))} | ${share(w65.filter((w) => w < 0).length, w65.length)} | ${share(biz.filter((r) => r.lossYears >= 5).length, biz.length)} | ${st === 'job' ? '-' : share(rs.length - biz.length, rs.length)} | ${st === 'job' ? '-' : share(beat, rs.length)} |`,
        );
      }
    }
    out.push('');
  }
  return out.join('\n');
}

if (!process.env.VITEST) {
  const [a1, a2, a3] = process.argv.slice(2);
  const N = Number(a1 ?? 40);
  const gens = Number(a3 ?? 2);
  const rows: Row[] = [];
  let ix = 0;
  for (const country of COUNTRIES)
    for (const style of STYLES)
      for (const strat of STRATS)
        for (let i = 0; i < N; i++) {
          const seed = SEED0 + i;
          if (ix++ % SHARD_N !== SHARD_I) continue;
          rows.push(...play(seed, strat, style, country, gens));
        }
  if (a2) writeFileSync(a2, JSON.stringify(rows));
  if (LOG) for (const r of rows) if (r.log) console.log(`--- ${r.seed} ${r.strat} gen ${r.gen}\n${r.log.join('\n')}`);
  console.log(tables(rows));
}
