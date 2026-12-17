/**
 * Shopkeeping round 2 (§6): the paired economy test, engine only. Mersin, one master baker (35, rung 3, ₺2.000.000 of
 * savings), the same seeds on every route, ten years. Also runs on older trees (f32bb5c, 80c86b5): a route that does not
 * exist there is reported as n/a, never imitated.
 *
 * Run: npx vite-node scripts/econ-v2/shop2-paired.ts [seeds=50] [out-dir] [label=branch]
 *      DYN=<seeds> also plays the small 10-generation dynasty run (DYN_GENS=10).
 *
 * Routes (the bot's own choices; every outcome is the game's):
 *  maas     – stays on the payroll (answers the fork "stay").
 *  sahip    – opens the bakery at the fork (round 1: the career shop activity).
 *  maas_yan – keeps the job and starts a home bakery on the side (sb_start → bakery).
 *  ortak    – the fork's "partner": half the shop with a partner who works there.
 *  borclu   – buys an established bakery at the fork (goodwill + kit, 70% on an 8% loan over 5 years), then grows a size
 *             whenever the game allows it (name ≥ 75), with the equipment loan for what savings miss.
 *  yedek    – opens and keeps the profit in the till for five years (a cash reserve), then pays out above the reserve.
 * Scenarios: normal; kotu2 = the 2nd and 3rd business years are bad (luck 0.5 = half the customers: SHOP_SIM switch).
 * A gap is answered in this order: savings, bank loan, home pledge, family loan, one deferral, partner, close.
 * Dynasty bot: random jobs, a small business now and then (sb_start, random kind), grows when a year paid (20%), takes
 * the fork 50/50, closes at a gap one time in four, answers the 'losing' cards at random.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, playerAge } from '../../src/engine/game';
import { activitiesFor, packNetWorth } from '../../src/content/registry';
import { makeCtx } from '../../src/engine/context';
import { createRng, type Rng } from '../../src/engine/rng';
import { homeEquity } from '../../src/engine/economy';
import type { GameState } from '../../src/engine/types';
import * as SB from '../../src/content/base/side-business';
import * as EST from '../../src/content/base/estate';
import { OWNER_JOBS } from '../../src/engine/income-groups';

type Route = 'maas' | 'sahip' | 'maas_yan' | 'ortak' | 'borclu' | 'yedek';
const ROUTES: Route[] = ['maas', 'sahip', 'maas_yan', 'ortak', 'borclu', 'yedek'];
type Scenario = 'normal' | 'kotu2';
const SIM = (SB as unknown as { SHOP_SIM?: { luck?: (y: number) => number | undefined } }).SHOP_SIM;
const ROUND2 = !!SIM;
const TL = (n: number) => Math.round(n * 40);
const biz = (s: GameState) => (s.player.ext as { side?: Record<string, unknown> } | undefined)?.side as
  | { kind: string; level: number; last: number; cash?: number; loan?: { left: number }; year?: { y: number; pnl: { result: number }; state: string }; paid?: number; share?: number }
  | undefined;
const bizWorth = (s: GameState) => (EST as { businessWorth?: (s: GameState) => number }).businessWorth?.(s) ?? 0;
const careerShop = (s: GameState) => (s.player.ext as { careerShop?: { value: number } } | undefined)?.careerShop;
const netWorth = (s: GameState) => s.player.money + homeEquity(s.player.home) + packNetWorth(s);
const has = (s: GameState, id: string) => activitiesFor(s.enabledPacks).some((a) => a.id === id);
const GAP_ORDER = ['savings', 'loan', 'home', 'family_loan', 'defer', 'partner', 'close', 'wait'];

/** Answers the open cards: the route's own answers, the gap policy, otherwise the bot's coin. */
export function settle(s: GameState, bot: Rng, route: Route | 'dyn', fork: string): string[] {
  const seen: string[] = [];
  for (let n = 0; n < 12 && s.pending && !s.dead; n++) {
    const ev = s.pending.eventId;
    const opts = s.pending.choices.filter((c) => !c.disabled);
    if (!opts.length) break;
    const ids = opts.map((o) => o.id);
    let pick: string | undefined;
    if (ev === 'base.shop_choice') pick = ids.includes(fork) ? fork : 'stay';
    // the dynasty's players differ: one in four closes at the first hole in the till, the rest finance it
    else if (ev === 'base.sb_gap') pick = route === 'dyn' && bot.chance(0.25) && ids.includes('close') ? 'close' : GAP_ORDER.find((g) => ids.includes(g));
    else if (ev === 'base.sb_start') pick = route === 'dyn' ? bot.pick(ids.filter((i) => i !== 'no')) : ids.includes('bakery') ? 'bakery' : undefined;
    else if (ev === 'base.sb_old_shop') pick = route === 'dyn' && bot.chance(0.3) ? 'reopen' : 'pass';
    else if ((ev === 'base.sb_losing' || ev === 'base.sb_close' || ev === 'base.sb_buyout') && route !== 'dyn') pick = ids.includes('keep') ? 'keep' : undefined;
    else if (ev === 'base.job_board') pick = route === 'dyn' ? bot.pick(ids.filter((i) => i !== 'none').length ? ids.filter((i) => i !== 'none') : ids) : undefined;
    if (!pick || !ids.includes(pick)) pick = bot.pick(opts).id;
    seen.push(`${ev}:${pick}`);
    choose(s, pick);
  }
  return seen;
}

export interface Year {
  y: number;
  money: number;
  worth: number;
  till: number;
  result: number | null;
  paid: number;
  state: string;
  debt: number;
  decisions: string[];
}
export interface Row {
  label: string;
  route: Route;
  scenario: Scenario;
  seed: number;
  na?: boolean;
  died: boolean;
  worth: number;
  money: number;
  bizCash: number;
  bizEquity: number;
  bizDebt: number;
  personalDebt: number;
  hasBiz: boolean;
  closed: string | null;
  familyHelp: number;
  lossYears: number;
  paidHome: number;
  /** Household income over the ten years from the cash ledger: pay + business draws/payouts + side profit + support. */
  income: number;
  support: number;
  years: Year[];
}

export function start(seed: number): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: seed % 2 ? 'male' : 'female', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
  s.player.birthYear = s.year - 35;
  s.player.school = null;
  s.player.education = 'highschool';
  s.player.stats = { ...s.player.stats, health: 85, smarts: 60, happiness: 70 };
  // SHOP_JOB (V2.1): the same test for another trade (mechanic: the garage), at the rung the fork opens from
  const job = process.env.SHOP_JOB ?? 'baker';
  makeCtx(s).h.setJob(job);
  s.player.jobLevel = job === 'baker' ? 3 : (OWNER_JOBS[job]?.from ?? 3);
  s.player.jobYears = 8;
  (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
  s.player.money = 50_000; // ₺2.000.000
  s.pending = null;
  return s;
}

export function play10(seed: number, route: Route, scenario: Scenario, label: string): Row {
  const s = start(seed);
  const bot = createRng(seed * 7919 + 17);
  const base: Row = { label, route, scenario, seed, died: false, worth: 0, money: 0, bizCash: 0, bizEquity: 0, bizDebt: 0, personalDebt: 0, hasBiz: false, closed: null, familyHelp: 0, lossYears: 0, paidHome: 0, income: 0, support: 0, years: [] };
  const fork = route === 'ortak' ? 'partner' : route === 'borclu' ? 'buy' : route === 'maas' || route === 'maas_yan' ? 'stay' : 'open';
  const t0 = s.year;
  // routes that need round 2, or the round-1 career shop
  if (!ROUND2 && (route === 'ortak' || route === 'borclu' || route === 'yedek' || scenario === 'kotu2')) return { ...base, na: true };
  if (route === 'sahip' || route === 'ortak' || route === 'borclu' || route === 'yedek') {
    if (!has(s, 'career_own_shop')) return { ...base, na: true };
    doActivity(s, 'career_own_shop');
    settle(s, bot, route, fork);
    if (!biz(s) && !careerShop(s)) return { ...base, na: true };
    if (route === 'yedek' && has(s, 'sb_manage')) {
      doActivity(s, 'sb_manage');
      if (s.pending?.choices.some((c) => c.id === 'pay_keep')) choose(s, 'pay_keep');
      settle(s, bot, route, fork);
    }
  }
  if (route === 'maas_yan') {
    doActivity(s, 'sb_start');
    settle(s, bot, route, fork);
  }
  if (SIM) SIM.luck = scenario === 'kotu2' ? (y) => (y === t0 + 2 || y === t0 + 3 ? 0.5 : undefined) : undefined;
  const seenHist = new Set((s.bizHistory ?? []).map((h) => JSON.stringify(h)));
  const startBiz = !!biz(s);
  try {
    for (let i = 0; i < 10 && !s.dead; i++) {
      if (route === 'yedek' && i === 5 && biz(s) && has(s, 'sb_manage')) {
        doActivity(s, 'sb_manage');
        if (s.pending?.choices.some((c) => c.id === 'pay_normal')) choose(s, 'pay_normal');
        settle(s, bot, route, fork);
      }
      if (route === 'borclu' && i >= 1) {
        const b = biz(s);
        if (b && b.last > 0 && b.level < 3 && !s.pending && has(s, 'sb_grow')) {
          doActivity(s, 'sb_grow');
          settle(s, bot, route, fork);
        }
      }
      if (s.player.stats.health < 40 && has(s, 'doctor') && !s.pending) {
        doActivity(s, 'doctor');
        settle(s, bot, route, fork);
      }
      ageUp(s);
      const decisions = settle(s, bot, route, fork).filter((d) => /shop_choice|sb_|job_board|hh_ask/.test(d));
      const b = biz(s);
      const result = b ? (b.year?.y === s.year ? b.year.pnl.result : b.last) : null;
      if (b && result !== null && result < 0) base.lossYears++;
      const paid = b && typeof b.paid === 'number' ? b.paid : 0;
      base.paidHome += TL(paid);
      for (const h of s.bizHistory ?? []) {
        const k = JSON.stringify(h);
        if (seenHist.has(k)) continue;
        seenHist.add(k);
        if (h.how === 'familyLoan' || h.how === 'familyGift') base.familyHelp += h.amt ?? 0;
        if (h.how === 'closed' || h.how === 'liquidated' || h.how === 'sold') base.closed = h.how;
      }
      if (startBiz && !b && !base.closed) base.closed = 'other';
      base.years.push({ y: s.year, money: TL(s.player.money), worth: TL(netWorth(s)), till: TL(b?.cash ?? 0), result: result === null ? null : TL(result), paid: TL(paid), state: b?.year?.state ?? (b ? 'ok' : '-'), debt: TL((b?.loan?.left ?? 0) + Math.max(0, -s.player.money)), decisions });
    }
  } finally {
    if (SIM) SIM.luck = undefined;
  }
  for (const per of s.player.cashLedger ?? []) {
    if (per.year <= t0) continue;
    const cr = per.credits as Record<string, number | undefined>;
    const db = per.debits as Record<string, number | undefined>;
    base.income += TL((cr.pay ?? 0) + (cr.companyDistribution ?? 0) + (cr.side ?? 0) + (db.side ?? 0) + (cr.support ?? 0));
    base.support += TL(cr.support ?? 0);
  }
  const b = biz(s);
  return {
    ...base,
    died: !!s.dead,
    worth: TL(netWorth(s)),
    money: TL(s.player.money),
    bizCash: TL(b?.cash ?? 0),
    bizEquity: TL(b ? bizWorth(s) : (careerShop(s)?.value ?? 0)),
    bizDebt: TL(b?.loan?.left ?? 0),
    personalDebt: TL(Math.max(0, -s.player.money)),
    hasBiz: !!b || !!careerShop(s),
  };
}

// ------------------------------------------------------------------ dynasty
export interface Episode {
  seed: number;
  gen: number;
  kind: string;
  start: number;
  end: number | null;
  how: string;
  censored: boolean;
  years: number;
  lossYears: number;
  familyHelp: number;
  reopenSameYear: boolean;
  inherited: boolean;
  worthBefore: number;
  recovery: number | null;
}
export interface GenRow {
  seed: number;
  gen: number;
  age: number;
  worth: number;
  money: number;
  personalDebt: number;
  bizToHeir: number;
  hadBiz: boolean;
}

export function dynasty(seed: number, gens: number, label: string): { eps: Episode[]; gensOut: GenRow[] } {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: seed % 2 ? 'male' : 'female', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
  const bot = createRng(seed * 104729 + 3);
  const eps: Episode[] = [];
  const gensOut: GenRow[] = [];
  const seenHist = new Set<string>();
  let cur: Episode | null = null;
  let lastClose: { y: number; worthBefore: number; ep: Episode } | null = null;
  /** One episode per owner: a business handed to the heir ends the parent's episode ("devir") and starts the heir's. */
  let inheritedNext = false;
  void label;
  for (let g = 1; g <= gens; g++) {
    if (cur) cur.familyHelp += 0; // an inherited business continues as the same episode
    for (let y = 0; y < 130 && !s.dead; y++) {
      const age = playerAge(s);
      const run = (id: string) => {
        if (s.dead || s.pending || !has(s, id)) return;
        doActivity(s, id);
        settle(s, bot, 'dyn', bot.chance(0.5) ? 'open' : 'stay');
      };
      if (age >= 18 && age < 64 && !s.player.jobId && !s.player.retired) run('job_search');
      for (const fam of ['date', 'propose', 'baby']) if (age >= 22 && age <= 42 && bot.chance(0.5)) run(fam);
      if (age >= 25 && age <= 55 && !biz(s) && bot.chance(0.04)) run('sb_start');
      const b0 = biz(s);
      if (b0 && b0.last > 0 && b0.level < 3 && bot.chance(0.2)) run('sb_grow');
      if (s.player.stats.health < 40) run('doctor');
      const worthPre = netWorth(s);
      ageUp(s);
      settle(s, bot, 'dyn', bot.chance(0.5) ? 'open' : 'stay');
      const b = biz(s);
      for (const h of s.bizHistory ?? []) {
        const k = JSON.stringify(h);
        if (seenHist.has(k)) continue;
        seenHist.add(k);
        if (cur && (h.how === 'familyLoan' || h.how === 'familyGift')) cur.familyHelp += h.amt ?? 0;
        if (cur && (h.how === 'closed' || h.how === 'liquidated' || h.how === 'sold')) cur.how = h.how;
      }
      if (!cur && b) {
        const reopen = !!lastClose && lastClose.y === s.year;
        cur = { seed, gen: g, kind: `${b.kind}${b.level}`, start: s.year, end: null, how: 'open', censored: false, years: 0, lossYears: 0, familyHelp: 0, reopenSameYear: reopen, inherited: inheritedNext, worthBefore: TL(worthPre), recovery: null };
        inheritedNext = false;
      }
      if (cur && b) {
        cur.years = s.year - cur.start + 1;
        const r = b.year?.y === s.year ? b.year.pnl.result : b.last;
        if (r < 0) cur.lossYears++;
      }
      if (cur && !b) {
        cur.end = s.year;
        if (cur.how === 'open') cur.how = 'other';
        eps.push(cur);
        lastClose = { y: s.year, worthBefore: cur.worthBefore, ep: cur };
        cur = null;
      }
      if (lastClose && lastClose.ep.recovery === null && (lastClose.ep.how === 'liquidated' || lastClose.ep.how === 'closed') && TL(netWorth(s)) >= lastClose.worthBefore) lastClose.ep.recovery = s.year - lastClose.y;
    }
    if (!s.dead) break;
    const bw = biz(s) ? bizWorth(s) : 0;
    gensOut.push({ seed, gen: g, age: s.dead.age, worth: TL(s.dead.netWorth), money: TL(s.player.money), personalDebt: TL(Math.max(0, -s.player.money)), bizToHeir: TL(bw), hadBiz: eps.some((e) => e.gen === g) || !!cur });
    if (g === gens) break;
    const opts = heirOptions(s).map((o) => o.person);
    if (!opts.length) break;
    continueAsChild(s, bot.pick(opts).id);
    if (cur) {
      cur.end = s.year;
      cur.how = biz(s) ? 'devir' : cur.how === 'open' ? 'death' : cur.how;
      eps.push(cur);
      inheritedNext = !!biz(s);
      cur = null;
    }
    if (s.dead) break;
  }
  if (cur) {
    cur.censored = true;
    eps.push(cur);
  }
  return { eps, gensOut };
}

// ------------------------------------------------------------------ report
export const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  return [keys.join(','), ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? '')).join(','))].join('\n') + '\n';
};

export function summary(rows: Row[]) {
  const out: Record<string, unknown>[] = [];
  for (const scenario of ['normal', 'kotu2'] as Scenario[])
    for (const route of ROUTES) {
      const rs = rows.filter((r) => r.route === route && r.scenario === scenario);
      if (!rs.length) continue;
      if (rs.every((r) => r.na)) {
        out.push({ label: rs[0].label, scenario, route, n: 0, note: 'n/a' });
        continue;
      }
      const live = rs.filter((r) => !r.na && !r.died);
      const dead = rs.filter((r) => !r.na && r.died).length;
      const q = (f: (r: Row) => number) => live.map(f);
      out.push({
        label: rs[0].label, scenario, route, n: live.length, erken_biten: dead,
        servet_p10: pct(q((r) => r.worth), 0.1), servet_med: pct(q((r) => r.worth), 0.5), servet_p90: pct(q((r) => r.worth), 0.9),
        nakit_p10: pct(q((r) => r.money), 0.1), nakit_med: pct(q((r) => r.money), 0.5), nakit_p90: pct(q((r) => r.money), 0.9),
        isletme_kasa_med: pct(q((r) => r.bizCash), 0.5), isletme_deger_med: pct(q((r) => r.bizEquity), 0.5), isletme_borc_med: pct(q((r) => r.bizDebt), 0.5),
        eve_giden_med: pct(q((r) => r.paidHome), 0.5),
        gelir_10y_p10: pct(q((r) => r.income), 0.1), gelir_10y_med: pct(q((r) => r.income), 0.5), gelir_10y_p90: pct(q((r) => r.income), 0.9), destek_med: pct(q((r) => r.support), 0.5),
        kisisel_borclu: live.filter((r) => r.personalDebt > 0).length,
        isletme_10y_acik: live.filter((r) => r.hasBiz).length,
        kapanis: live.filter((r) => r.closed === 'closed').length, tasfiye: live.filter((r) => r.closed === 'liquidated').length, satis: live.filter((r) => r.closed === 'sold').length,
        aile_yardimi_alan: live.filter((r) => r.familyHelp > 0).length,
        zarar_yili_ort: +(live.reduce((a, r) => a + r.lossYears, 0) / Math.max(1, live.length)).toFixed(2),
      });
    }
  return out;
}

export function dynSummary(eps: Episode[], gensOut: GenRow[]) {
  const n = eps.length;
  const own = eps.filter((e) => !e.inherited);
  const cens = (e: Episode) => e.censored || e.how === 'devir' || e.how === 'death';
  const surv = (k: number) => {
    // opened by the owner; an owner's death or a hand-over before year k is not a failure: left out of the denominator
    const obs = own.filter((e) => !cens(e) || e.years >= k);
    return { k, payda: obs.length, yasayan: obs.filter((e) => e.years >= k).length };
  };
  const closures: Record<string, number> = {};
  for (const e of eps.filter((x) => !x.censored && x.how !== 'devir' && x.how !== 'death')) closures[e.how] = (closures[e.how] ?? 0) + 1;
  const bizYears = eps.reduce((a, e) => a + e.years, 0);
  const lossYears = eps.reduce((a, e) => a + e.lossYears, 0);
  const failed = eps.filter((e) => e.how === 'liquidated' || e.how === 'closed');
  return {
    isletme: n,
    kendi_actigi: own.length,
    devralinan: n - own.length,
    devam_eden_sansurlu: eps.filter((e) => e.censored).length,
    sahibi_olen_ya_da_devreden: eps.filter((e) => e.how === 'devir' || e.how === 'death').length,
    tur_dagilimi: eps.reduce((a, e) => ({ ...a, [e.kind]: (a[e.kind] ?? 0) + 1 }), {} as Record<string, number>),
    isletme_yili: bizYears,
    zararli_isletme_yili: lossYears,
    zarar_orani: +(lossYears / Math.max(1, bizYears)).toFixed(3),
    hayatta_kalma: [1, 3, 5, 10].map(surv),
    kapanis_nedenleri: closures,
    aile_yardimi_alan_isletme: eps.filter((e) => e.familyHelp > 0).length,
    aile_yardimi_toplam: eps.reduce((a, e) => a + e.familyHelp, 0),
    ayni_yil_yeniden_acilis: eps.filter((e) => e.reopenSameYear).length,
    toparlanma_yil_med: pct(failed.filter((e) => e.recovery !== null).map((e) => e.recovery!), 0.5),
    toparlanamayan: failed.filter((e) => e.recovery === null).length,
    kapanan_basarisiz: failed.length,
    nesil: gensOut.length,
    olumde_borclu_nesil: gensOut.filter((g) => g.personalDebt > 0).length,
    mirasciya_isletme_degeri_med: pct(gensOut.filter((g) => g.bizToHeir !== 0).map((g) => g.bizToHeir), 0.5),
    mirasciya_isletme_gecen_nesil: gensOut.filter((g) => g.bizToHeir !== 0).length,
    olumde_servet_med_isletmeli: pct(gensOut.filter((g) => g.hadBiz).map((g) => g.worth), 0.5),
    olumde_servet_med_isletmesiz: pct(gensOut.filter((g) => !g.hadBiz).map((g) => g.worth), 0.5),
  };
}

if (!process.env.VITEST && !process.env.SHOP_LIB) {
  const N = Number(process.argv[2] ?? 50);
  const dir = process.argv[3];
  const label = process.argv[4] ?? 'branch';
  const rows: Row[] = [];
  for (const scenario of ['normal', 'kotu2'] as Scenario[])
    for (const route of ROUTES)
      for (let i = 0; i < N; i++) rows.push(play10(9000 + i, route, scenario, label));
  const sum = summary(rows);
  console.table(sum.map((r) => ({ sc: r.scenario, route: r.route, n: r.n, ölen: r.erken_biten, servet: `${r.servet_p10}/${r.servet_med}/${r.servet_p90}`, nakit: r.nakit_med, kasa: r.isletme_kasa_med, gelir: `${r.gelir_10y_p10}/${r.gelir_10y_med}/${r.gelir_10y_p90}`, tasfiye: r.tasfiye, kapanış: r.kapanis, aile: r.aile_yardimi_alan, borçlu: r.kisisel_borclu })));
  let dyn: unknown;
  if (process.env.DYN) {
    const eps: Episode[] = [];
    const gensOut: GenRow[] = [];
    for (let i = 0; i < Number(process.env.DYN); i++) {
      const r = dynasty(500 + i, Number(process.env.DYN_GENS ?? 10), label);
      eps.push(...r.eps);
      gensOut.push(...r.gensOut);
    }
    dyn = dynSummary(eps, gensOut);
    console.log(JSON.stringify(dyn, null, 1));
    if (dir) {
      writeFileSync(`${dir}/hanedan-isletmeler-${label}.csv`, csv(eps as unknown as Record<string, unknown>[]));
      writeFileSync(`${dir}/hanedan-nesiller-${label}.csv`, csv(gensOut as unknown as Record<string, unknown>[]));
    }
  }
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/esli-ozet-${label}.csv`, csv(sum));
    writeFileSync(`${dir}/esli-satirlar-${label}.json`, JSON.stringify(rows));
    if (dyn) writeFileSync(`${dir}/hanedan-ozet-${label}.json`, JSON.stringify(dyn, null, 1));
  }
}
