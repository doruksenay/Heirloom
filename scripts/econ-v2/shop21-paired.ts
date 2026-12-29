/**
 * V2.1 task 4 (shop balance): GPT's independent paired test, engine only. Mersin, a 35-year-old master baker (rung 3),
 * ₺2.000.000 of savings, the same 50 seeds (9000–9049) on every route, ten years, normal conditions. Reuses the
 * routes of scripts/econ-v2/shop2-paired.ts (play10) and adds what V2.1 asks for: n, median, mean, P10, P90, P99,
 * win counts against the salaried foreman on the same seed, and the owner's money split (paid home, business value,
 * personal cash, liquidation value).
 *
 * Run: npx vite-node scripts/econ-v2/shop21-paired.ts [seeds=50] [out-dir] [label] [scenario=normal]
 *      Also runs on older trees (copy this file next to shop2-paired.ts).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { play10, start, settle, type Row } from './shop2-paired';
import { ageUp, choose, doActivity } from '../../src/engine/game';
import { activitiesFor, packNetWorth } from '../../src/content/registry';
import { homeEquity } from '../../src/engine/economy';
import { createRng } from '../../src/engine/rng';
import { makeCtx } from '../../src/engine/context';
import * as SB from '../../src/content/base/side-business';
import type { GameState } from '../../src/engine/types';

/**
 * Routes of this script (V2.1), beside play10's:
 *  iyi      – opens at the fork and runs it well: extra hours every year (sb_push), list price while customers are
 *             turned away raises the price (high) and drops back when the queue is gone, grows a size whenever the game
 *             allows it (savings or the equipment loan), pays out above the reserve.
 *  kotu     – opens at the fork and runs it badly: cuts the staff in year 1 and keeps them cut, low prices, never grows.
 *  yan_buyu – keeps the job and the home bakery on the side, and grows it whenever the game allows (two full-time jobs).
 */
const has = (s: GameState, id: string) => activitiesFor(s.enabledPacks).some((a) => a.id === id);
const nw = (s: GameState) => s.player.money + homeEquity(s.player.home) + packNetWorth(s);
const TLx = (n: number) => Math.round(n * 40);
function manage(s: GameState, bot: ReturnType<typeof createRng>, route: string, id: string) {
  if (s.pending || !has(s, 'sb_manage')) return;
  doActivity(s, 'sb_manage');
  if (s.pending?.choices.some((c) => c.id === id && !c.disabled)) choose(s, id);
  settle(s, bot, 'sahip', 'open');
}
function playManaged(seed: number, route: 'iyi' | 'kotu' | 'yan_buyu' | 'pasif', label: string): Row {
  const s = start(seed);
  const bot = createRng(seed * 7919 + 17);
  const row: Row = { label, route: route as Row['route'], scenario, seed, died: false, worth: 0, money: 0, bizCash: 0, bizEquity: 0, bizDebt: 0, personalDebt: 0, hasBiz: false, closed: null, familyHelp: 0, lossYears: 0, paidHome: 0, income: 0, support: 0, years: [] };
  if (route === 'yan_buyu') doActivity(s, 'sb_start');
  else doActivity(s, 'career_own_shop');
  settle(s, bot, 'sahip', route === 'yan_buyu' ? 'stay' : 'open');
  if (route === 'kotu') {
    manage(s, bot, route, 'lean');
    manage(s, bot, route, 'price_low');
  }
  const t0 = s.year;
  // the kotu2 scenario of shop2-paired.ts: the 2nd and 3rd business years are bad (half the customers)
  const SIM = (SB as unknown as { SHOP_SIM?: { luck?: (y: number) => number | undefined } }).SHOP_SIM;
  if (SIM) SIM.luck = scenario === 'kotu2' ? (y) => (y === t0 + 2 || y === t0 + 3 ? 0.5 : undefined) : undefined;
  const sb0 = SB.sideBiz(s.player);
  const startEquity = sb0 ? SB.ownerEquity(makeCtx(s), sb0) : 0;
  for (let i = 0; i < 10 && !s.dead; i++) {
    const b = SB.sideBiz(s.player);
    if (b && route !== 'kotu' && route !== 'pasif') {
      if (route === 'iyi' && has(s, 'sb_push') && !s.pending) {
        doActivity(s, 'sb_push');
        settle(s, bot, 'sahip', 'open');
      }
      if (route === 'iyi' && b.year) {
        const queue = b.year.pnl.demand > b.year.pnl.capacity;
        if (queue && (b.price ?? 'list') !== 'high') manage(s, bot, route, 'price_high');
        else if (!queue && b.price === 'high' && b.year.pnl.demand < b.year.pnl.capacity * 0.85) manage(s, bot, route, 'price_list');
      }
      const b2 = SB.sideBiz(s.player);
      const growAct = activitiesFor(s.enabledPacks).find((a) => a.id === 'sb_grow');
      if (b2 && b2.level < 3 && b2.last > 0 && !s.pending && growAct && (!growAct.available || growAct.available(makeCtx(s) as never))) {
        const l0 = b2.level;
        doActivity(s, 'sb_grow');
        settle(s, bot, 'sahip', 'open');
        const g = row as unknown as { grows?: number; fails?: number; growY?: number[] };
        if ((SB.sideBiz(s.player)?.level ?? l0) > l0) {
          g.grows = (g.grows ?? 0) + 1;
          (g.growY ??= []).push(i);
        } else g.fails = (g.fails ?? 0) + 1;
      }
    }
    if (s.player.stats.health < 40 && has(s, 'doctor') && !s.pending) {
      doActivity(s, 'doctor');
      settle(s, bot, 'sahip', 'open');
    }
    ageUp(s);
    settle(s, bot, 'sahip', 'open');
    const b3 = SB.sideBiz(s.player);
    if (b3 && b3.last < 0) row.lossYears++;
    row.paidHome += TLx(b3?.paid ?? 0);
  }
  if (SIM) SIM.luck = undefined;
  for (const per of s.player.cashLedger ?? []) {
    if (per.year <= t0) continue;
    const cr = per.credits as Record<string, number | undefined>;
    row.income += TLx((cr.pay ?? 0) + (cr.companyDistribution ?? 0) + (cr.support ?? 0));
  }
  const b = SB.sideBiz(s.player);
  const c = makeCtx(s);
  // what the family would get by closing it now (kit second-hand, till, lease and every debt): the floor of its value
  const liq = b ? TLx(SB.closeOut(c, b).net) : 0;
  const startEq = TLx(startEquity);
  return { ...row, liq, startEq, died: !!s.dead, worth: TLx(nw(s)), money: TLx(s.player.money), bizCash: TLx(b?.cash ?? 0), bizEquity: TLx(b ? SB.ownerEquity(c, b) : 0), bizDebt: TLx(b?.loan?.left ?? 0), personalDebt: TLx(Math.max(0, -s.player.money)), hasBiz: !!b, level: b?.level ?? -1, health: s.player.stats.health, happiness: s.player.stats.happiness } as Row;
}

const N = Number(process.argv[2] ?? 50);
const dir = process.argv[3];
const label = process.argv[4] ?? 'branch';
const scenario = (process.argv[5] ?? 'normal') as 'normal' | 'kotu2';
const ROUTES = (process.env.ROUTES ?? 'maas,maas_yan,borclu,sahip,yedek,ortak').split(',') as Row['route'][];
const NAMES: Record<string, string> = { pasif: 'kendi fırını (yönetimsiz, kendi döngüsü)', iyi: 'iyi yönetilen fırın', kotu: 'kötü yönetilen fırın', yan_buyu: 'maaş + büyüyen yan işletme', maas: 'maaşlı ustabaşı', maas_yan: 'maaş + yan işletme', borclu: 'borçla satın alma', sahip: 'kendi fırını', yedek: 'kârı kasada tut', ortak: 'ortak fırın' };

const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
const M = (n: number) => (n / 1e6).toFixed(2);

const rows: Row[] = [];
for (const route of ROUTES) for (let i = 0; i < N; i++) rows.push(['iyi', 'kotu', 'yan_buyu', 'pasif'].includes(route) ? playManaged(9000 + i, route as 'iyi', label) : play10(9000 + i, route, scenario, label));
const base = new Map(rows.filter((r) => r.route === 'maas').map((r) => [r.seed, r]));
const out: Record<string, unknown>[] = [];
for (const route of ROUTES) {
  const rs = rows.filter((r) => r.route === route && !r.na);
  const live = rs.filter((r) => !r.died);
  const w = live.map((r) => r.worth);
  const paired = live.filter((r) => base.get(r.seed) && !base.get(r.seed)!.died);
  const wins = paired.filter((r) => r.worth > base.get(r.seed)!.worth).length;
  out.push({
    label, scenario, route, ad: NAMES[route], n: live.length, died: rs.length - live.length,
    med: pct(w, 0.5), mean: mean(w), p10: pct(w, 0.1), p90: pct(w, 0.9), p99: pct(w, 0.99),
    wins_vs_maas: route === 'maas' ? '-' : `${wins}/${paired.length}`,
    paidHome_med: pct(live.map((r) => r.paidHome), 0.5), paidHome_mean: mean(live.map((r) => r.paidHome)),
    bizEquity_med: pct(live.map((r) => r.bizEquity), 0.5), money_med: pct(live.map((r) => r.money), 0.5),
    bizCash_med: pct(live.map((r) => r.bizCash), 0.5), income_med: pct(live.map((r) => r.income), 0.5),
    lossYears: +(live.reduce((a, r) => a + r.lossYears, 0) / Math.max(1, live.length)).toFixed(2),
    personalNeg: live.filter((r) => r.personalDebt > 0).length,
    closed: live.filter((r) => r.closed && r.closed !== 'other').length,
    liq_med: pct(live.map((r) => (r as { liq?: number }).liq ?? 0), 0.5),
    startEq_med: pct(live.map((r) => (r as { startEq?: number }).startEq ?? 0), 0.5),
    level3: live.filter((r) => (r as { level?: number }).level === 3).length,
    grows: live.reduce((a, r) => a + ((r as { grows?: number }).grows ?? 0), 0),
    growFails: live.reduce((a, r) => a + ((r as { fails?: number }).fails ?? 0), 0),
    health_med: pct(live.map((r) => (r as { health?: number }).health ?? 0), 0.5),
  });
}
console.table(out.map((r) => ({ route: r.route, n: r.n, med: M(r.med as number), mean: M(r.mean as number), p10: M(r.p10 as number), p90: M(r.p90 as number), p99: M(r.p99 as number), wins: r.wins_vs_maas, paid: M(r.paidHome_med as number), biz: M(r.bizEquity_med as number), cash: M(r.money_med as number), till: M(r.bizCash_med as number), loss: r.lossYears, neg: r.personalNeg, closed: r.closed, L3: r.level3, gr: `${r.grows}/${r.growFails}`, liq: M(r.liq_med as number), eq0: M(r.startEq_med as number) })));
if (dir) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/gpt-testi-${label}-${scenario}.json`, JSON.stringify({ summary: out, rows: rows.map(({ years, ...r }) => ({ ...r, years: years.map((y) => ({ y: y.y, worth: y.worth, money: y.money, till: y.till, result: y.result, paid: y.paid, state: y.state })) })) }));
}
