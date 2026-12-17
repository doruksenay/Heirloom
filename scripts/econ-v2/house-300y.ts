/**
 * Housing V2: the same house for 300 years (Doruk, 2026-12-15, acceptance criterion "aynı evin 300 yıllık simülasyonu").
 * A home bought at list price in 2000 passes from owner to heir every 30 years (10 owners). Owners alternate in income;
 * each scenario fixes how the family keeps the house and what it answers to an urban-renewal offer (Türkiye only: the
 * offer comes, as in the game, at most once per owner, in a year the building qualifies, with a 25% chance a year).
 *
 * The new rule runs on engine/housing.ts itself (stepHome, upkeepBill, renewalBlock, renew, improveHome). The old rule
 * is rebuilt from main (80c86b5): value × 1.01 a year (× 1.015 when cosy), tr.kentsel once per owner ×1.4 (sign) or
 * ×1.6 (holdout won, 50%) for wage(4000) of cost.
 *
 * Run: npx vite-node scripts/econ-v2/house-300y.ts [out-dir]
 * Prints markdown tables (value in the country's currency, condition, building age per decade, per scenario) and
 * writes house-300y.csv and house-300y-summary.json into out-dir when given.
 */
import { writeFileSync } from 'node:fs';
import { createRng } from '../../src/engine/rng';
import { getCountry } from '../../src/engine/world';
import type { Home } from '../../src/engine/types';
import type { HomeTier } from '../../src/engine/home';
import { effectiveAge, ensureBuilding, improveHome, listPrice, marketIndex, renew, renewalBlock, renewalTerms, stepHome, upkeepBill, type HomePlace, type RenewalOutcome } from '../../src/engine/housing';

type Keep = 'full' | 'none' | 'reno';
type Answer = 'sign' | 'holdout' | 'refuse';
interface Scenario {
  id: string;
  country: string;
  city: string;
  tier: HomeTier;
  keep: Keep;
  answer: Answer;
  /** Income of each owner in years of the country's living costs (cycled). */
  incomes: number[];
  cosy: boolean;
}

const START = 2000;
const YEARS = 300;
const TENURE = 30;
const LOW = [0.7, 1.3, 0.7, 2.5];
const MID = [1.3, 1.3, 2.5, 1.3];

const SCENARIOS: Scenario[] = [
  { id: 'TR daire · normal bakım · imzala', country: 'tr', city: 'Mersin', tier: 'flat', keep: 'full', answer: 'sign', incomes: MID, cosy: true },
  { id: 'TR daire · normal bakım · diren', country: 'tr', city: 'Mersin', tier: 'flat', keep: 'full', answer: 'holdout', incomes: MID, cosy: true },
  { id: 'TR daire · normal bakım · reddet', country: 'tr', city: 'Mersin', tier: 'flat', keep: 'full', answer: 'refuse', incomes: MID, cosy: true },
  { id: 'TR daire · bakımsız (borçlu) · imzala', country: 'tr', city: 'İstanbul', tier: 'flat', keep: 'none', answer: 'sign', incomes: LOW, cosy: false },
  { id: 'TR daire · tadilatlı · reddet', country: 'tr', city: 'Mersin', tier: 'flat', keep: 'reno', answer: 'refuse', incomes: MID, cosy: true },
  { id: 'TR bahçeli ev · normal bakım · imzala', country: 'tr', city: 'İzmir', tier: 'house', keep: 'full', answer: 'sign', incomes: LOW, cosy: false },
  { id: 'US house · upkeep + renovations', country: 'us', city: 'Austin', tier: 'house', keep: 'reno', answer: 'refuse', incomes: MID, cosy: true },
  { id: 'US house · normal upkeep', country: 'us', city: 'Austin', tier: 'house', keep: 'full', answer: 'refuse', incomes: MID, cosy: true },
  { id: 'US house · neglected (in debt)', country: 'us', city: 'Austin', tier: 'house', keep: 'none', answer: 'refuse', incomes: LOW, cosy: false },
  { id: 'DE Wohnung · renoviert', country: 'de', city: 'Berlin', tier: 'flat', keep: 'reno', answer: 'refuse', incomes: MID, cosy: true },
  { id: 'JP villa · full upkeep', country: 'jp', city: 'Tokyo', tier: 'villa', keep: 'full', answer: 'refuse', incomes: [3, 3, 1.3, 3], cosy: true },
];

interface Point {
  scenario: string;
  year: number;
  owner: number;
  value: number;
  oldValue: number;
  list: number;
  market: number;
  condition: number;
  age: number;
  effAge: number;
  upkeep: number;
  upkeepShare: number;
  event?: string;
}

function simulate(sc: Scenario): { points: Point[]; renewals: { year: number; outcome: string; cost: number; gain: number }[]; old: { renewals: { year: number; cost: number; gain: number }[] } } {
  const country = getCountry(sc.country);
  const rate = country.currency.rate;
  const col = country.costOfLiving;
  const rng = createRng(4242 + sc.id.length);
  const oldRng = createRng(99 + sc.id.length);
  const list0 = listPrice(sc.country, sc.tier);
  const home: Home = { name: 'Home', value: Math.round(list0), owned: true, furniture: [] };
  let old = list0;
  const points: Point[] = [];
  const renewals: { year: number; outcome: string; cost: number; gain: number }[] = [];
  const oldRenewals: { year: number; cost: number; gain: number }[] = [];
  let offeredThisOwner = false;
  let oldOfferedThisOwner = false;
  for (let i = 0; i <= YEARS; i++) {
    const year = START + i;
    const owner = Math.floor(i / TENURE);
    if (i % TENURE === 0) {
      offeredThisOwner = false;
      oldOfferedThisOwner = false;
    }
    const at: HomePlace = { countryId: sc.country, city: sc.city, tier: sc.tier, year };
    const income = sc.incomes[owner % sc.incomes.length] * col;
    let event: string | undefined;
    ensureBuilding(home, at, START);
    // the renewal offer (Türkiye): once per owner, in a year the building qualifies, 25% a year
    if (sc.country === 'tr' && !offeredThisOwner && renewalBlock(home, at, START) === '' && rng.chance(0.25)) {
      offeredThisOwner = true;
      const t = renewalTerms(home, at, START);
      if (sc.answer !== 'refuse') {
        const r = rng.next();
        const outcome: RenewalOutcome = sc.answer === 'sign' ? (r < 0.65 ? 'on_time' : r < 0.9 ? 'late' : 'bust') : r < 0.45 ? 'holdout_win' : r < 0.8 ? 'holdout_late' : 'collapse';
        const res = renew(home, at, outcome, START);
        if (outcome !== 'collapse') renewals.push({ year, outcome, cost: Math.round(res.cost * rate), gain: Math.round(res.gain * rate) });
        event = `dönüşüm:${outcome} (önce ${Math.round((t.now * rate) / 1e3)} bin)`;
      } else event = 'dönüşüm teklifi reddedildi';
    }
    // the old rule's renewal: once per owner, any owned TR home, from 30 years of age of the owner (taken as the first
    // offer year 10 into each tenure), sign ×1.4 or holdout ×1.6 at 50%
    if (sc.country === 'tr' && !oldOfferedThisOwner && i % TENURE === 10) {
      oldOfferedThisOwner = true;
      if (sc.answer !== 'refuse') {
        const before = old;
        const won = sc.answer === 'sign' || oldRng.chance(0.5);
        if (won) old *= sc.answer === 'sign' ? 1.4 : 1.6;
        oldRenewals.push({ year, cost: Math.round(4000 * country.wageFactor * rate), gain: Math.round((old - before) * rate) });
      }
    }
    // a renovation every 15 years for the 'reno' families (the game's "Renovate your home": +20 condition), and a major
    // one every 45
    if (sc.keep === 'reno' && i > 0 && i % 15 === 0) improveHome(home, at, i % 45 === 0 ? { major: true } : { condition: 20 }, START);
    const b = ensureBuilding(home, at, START);
    const bill = upkeepBill(home.value, b, at, income, sc.keep === 'none');
    const paid = bill.paid;
    const effAge = effectiveAge(b, year);
    points.push({
      scenario: sc.id, year, owner: owner + 1,
      value: Math.round(home.value * rate), oldValue: Math.round(old * rate), list: Math.round(list0 * rate),
      market: Math.round(marketIndex(sc.country, sc.city, year) * 1000) / 1000,
      condition: home.condition ?? 0, age: year - (home.builtYear ?? year), effAge: Math.round(effAge),
      upkeep: Math.round(paid * rate), upkeepShare: Math.round((paid / income) * 1000) / 10,
      event,
    });
    stepHome(home, at, paid, sc.cosy, START);
    old *= 1 + 0.01 + (sc.cosy ? 0.005 : 0);
  }
  return { points, renewals, old: { renewals: oldRenewals } };
}

const fmt = (n: number) => (Math.abs(n) >= 1e9 ? `${(n / 1e9).toFixed(2)} mr` : Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(2)} mn` : `${Math.round(n / 1e3)} bin`);

const outDir = process.argv[2];
const all: Point[] = [];
const summary: Record<string, unknown>[] = [];
for (const sc of SCENARIOS) {
  const { points, renewals, old } = simulate(sc);
  all.push(...points);
  const vals = points.map((p) => p.value);
  const list = points[0].list;
  const last = points[points.length - 1];
  summary.push({
    scenario: sc.id,
    list,
    newMin: Math.min(...vals), newMax: Math.max(...vals), newFinal: last.value,
    newMaxOverList: Math.round((Math.max(...vals) / list) * 100) / 100,
    oldFinal: last.oldValue, oldFinalOverList: Math.round((last.oldValue / list) * 10) / 10,
    renewals, oldRenewals: old.renewals,
    avgUpkeepShareOfIncome: Math.round((points.reduce((a, p) => a + p.upkeepShare, 0) / points.length) * 10) / 10,
  });
  console.log(`\n#### ${sc.id} (${getCountry(sc.country).currency.code}; liste fiyatı ${fmt(list)})\n`);
  console.log('| yıl | sahip | yeni kural değer | eski kural değer | piyasa | kondisyon | bina yaşı | bakım+vergi ödenen (gelirin %) | olay |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const p of points) {
    if ((p.year - START) % 10 !== 0 && !p.event?.startsWith('dönüşüm:')) continue;
    console.log(`| ${p.year} | ${p.owner} | ${fmt(p.value)} | ${fmt(p.oldValue)} | ${p.market.toFixed(2)} | ${p.condition.toFixed(0)} | ${p.age} | ${fmt(p.upkeep)} (%${p.upkeepShare}) | ${p.event ?? ''} |`);
  }
  console.log(`\nYeni kural: en düşük ${fmt(Math.min(...vals))}, en yüksek ${fmt(Math.max(...vals))} (liste fiyatının ${(Math.max(...vals) / list).toFixed(2)} katı), 300. yıl ${fmt(last.value)}. Eski kural 300. yıl ${fmt(last.oldValue)} (liste fiyatının ${(last.oldValue / list).toFixed(0)} katı).`);
  if (renewals.length) console.log(`Dönüşümler (yeni): ${renewals.map((r) => `${r.year} ${r.outcome}: maliyet ${fmt(r.cost)}, değer farkı ${fmt(r.gain)}`).join('; ')}`);
  if (old.renewals.length) console.log(`Dönüşümler (eski): ${old.renewals.map((r) => `${r.year}: maliyet ${fmt(r.cost)}, değer farkı ${fmt(r.gain)}`).join('; ')}`);
}
if (outDir) {
  const cols = ['scenario', 'year', 'owner', 'value', 'oldValue', 'list', 'market', 'condition', 'age', 'effAge', 'upkeep', 'upkeepShare', 'event'] as const;
  writeFileSync(`${outDir}/house-300y.csv`, [cols.join(','), ...all.map((p) => cols.map((c) => JSON.stringify(p[c] ?? '')).join(','))].join('\n'));
  writeFileSync(`${outDir}/house-300y-summary.json`, JSON.stringify(summary, null, 2));
}
