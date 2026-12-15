/**
 * Economy V2 · household income (2026-12-15): threshold scan of the yearly budget. A pure budget loop with the engine's
 * own functions (yearBudget, safetyNet, payMortgage, the housing step; no events, no RNG) over a range of starting cash,
 * so every discontinuity of a support or spending rule shows as a jump between two neighbouring starting balances.
 *   npx vite-node scripts/econ-v2/household-scan.ts [cases] [fromTL] [toTL] [stepTL] [years]
 * TL = game money × 40 (TR scale). Prints the cliffs (neighbours whose end money or support differ by > 1,000 TL).
 */
import { newGame } from '../../src/engine/game';
import * as E from '../../src/engine/economy';
import { playerHousingYear } from '../../src/engine/housing';
import { econOf } from '../../src/engine/econ-status';
import type { GameState } from '../../src/engine/types';

const TL = 40;
const T = (g: number) => Math.round(g * TL).toLocaleString('tr-TR');
const eco = E as Record<string, unknown>;
export interface Case {
  id: string;
  job?: string;
  salary?: number; // gross game dollars a year
  home?: { value: number; loan: number };
  partner?: boolean;
  kids?: number;
  age?: number;
  lifestyle?: 'frugal' | 'normal' | 'lavish';
  plan?: boolean;
  side?: number;
}
export const CASES: Case[] = [
  { id: 'renter_jobless' },
  { id: 'mortgage_jobless', home: { value: 3_200_000 / TL, loan: 2_400_000 / TL } },
  { id: 'renter_low', salary: (0.9 * 7500) / 0.75 },
  { id: 'mortgage_low', salary: (0.9 * 7500) / 0.75, home: { value: 3_200_000 / TL, loan: 2_400_000 / TL } },
  { id: 'mortgage_mid', salary: (2 * 7500) / 0.75, home: { value: 3_200_000 / TL, loan: 2_400_000 / TL } },
  { id: 'renter_mid', salary: (2 * 7500) / 0.75 },
  { id: 'renter_jobless_family', partner: true, kids: 2 },
  { id: 'owner_jobless', home: { value: 3_200_000 / TL, loan: 0 } },
  { id: 'renter_low_lavish', salary: (0.9 * 7500) / 0.75, lifestyle: 'lavish' },
  { id: 'renter_mid_frugal', salary: (2 * 7500) / 0.75, lifestyle: 'frugal' },
  { id: 'renter_mid_plan', salary: (2 * 7500) / 0.75, plan: true },
  { id: 'renter_jobless_plan', plan: true },
  { id: 'pensioner_renter', age: 66 },
  { id: 'pensioner_owner', age: 66, home: { value: 3_200_000 / TL, loan: 0 } },
  { id: 'selfemployed_side', side: 100_000 / TL },
  { id: 'owner_low', salary: (0.9 * 7500) / 0.75, home: { value: 3_200_000 / TL, loan: 0 } },
];

let base: GameState | undefined;
export function start(cs: Case, cash: number): GameState {
  base ??= newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 3 },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  const s = structuredClone(base);
  const age = cs.age ?? 35;
  s.year = s.player.birthYear + age;
  s.pending = null;
  const p = s.player;
  p.money = cash;
  p.jobId = cs.salary ? 'barista' : null;
  p.retired = false;
  p.school = null;
  p.home = cs.home
    ? { name: 'Daire', value: cs.home.value, owned: true, furniture: [], ...(cs.home.loan && { loan: E.newMortgage(cs.home.loan, age, 'tr') }) }
    : { name: 'Kiralık daire', value: 0, owned: false, furniture: [] };
  (p.ext ??= {}).engine = { ...(p.ext.engine as object), lifestyle: cs.lifestyle ?? 'normal' };
  if (cs.plan) p.flags.debt_plan = true;
  if (cs.side !== undefined) (p.ext as Record<string, unknown>).side = { kind: 'stall', since: s.year - 3, level: 0, rep: 50, last: cs.side };
  return s;
}

export interface Run { end: number; support: number; net: number; spend: number; floorYears: number; minMoney: number }
export function run(cs0: Case, x: number, years = 10): Run {
  const v = process.env.VAR ?? 'cash';
  const cs: Case = v === 'home' ? { ...cs0, home: { value: x, loan: cs0.home?.loan ?? 0 } } : v === 'side' ? { ...cs0, side: x } : cs0;
  const cash = v === 'cash' ? x : Number(process.env.CASH ?? 0) / TL;
  const s = start(cs, cash);
  const p = s.player;
  const r: Run = { end: 0, support: 0, net: 0, spend: 0, floorYears: 0, minMoney: cash };
  for (let y = 0; y < years; y++) {
    const age = s.year - p.birthYear;
    const b = E.yearBudget(p, age, cs.salary ?? 0, !!cs.partner, cs.kids ?? 0);
    const net = E.safetyNet(p, age, b);
    p.money = Math.round(p.money + b.pay + b.support + net - b.cost);
    const trueUp = eco.trueUpSupport as ((p: unknown, y: number) => number) | undefined;
    r.support += b.support;
    r.net += net;
    r.spend += (b.lines?.lifestyle ?? 0) + (b.lines?.wealth ?? 0);
    if (b.hardship) r.floorYears++;
    if (p.home.owned) playerHousingYear(p, s.year, b.lines?.upkeep ?? 0, false);
    if (p.home.loan) E.payMortgage(p);
    if (p.money >= 0) delete p.flags.debt_plan;
    if (cs.plan && p.money < 0) p.flags.debt_plan = true;
    const e = econOf(p);
    e.jobless = cs.salary ? 0 : (e.jobless ?? 0) + 1;
    r.minMoney = Math.min(r.minMoney, p.money);
    void trueUp;
    s.year++;
  }
  r.end = p.money;
  return r;
}

if (!process.env.VITEST && !process.env.SCAN_LIB) {
  const ids = (process.argv[2] || CASES.map((c) => c.id).join(',')).split(',');
  const from = Number(process.argv[3] ?? 0) / TL;
  const to = Number(process.argv[4] ?? 600_000) / TL;
  const step = Number(process.argv[5] ?? 40) / TL;
  const years = Number(process.argv[6] ?? 10);
  for (const id of ids) {
    const cs = CASES.find((c) => c.id === id)!;
    let prev: Run | undefined;
    let cliffs = 0;
    let worst = { at: 0, d: 0 };
    for (let x = from; x <= to; x += step) {
      const r = run(cs, x, years);
      if (prev) {
        const dEnd = r.end - prev.end;
        const dSup = r.support + r.net - (prev.support + prev.net);
        if (Math.abs(dEnd) > 1000 / TL || Math.abs(dSup) > 1000 / TL) {
          cliffs++;
          if (cliffs <= 6) console.log(`${id}: ${T(x - step)} → ${T(x)} TL: end ${T(prev.end)} → ${T(r.end)} (Δ ${T(dEnd)}), support+net Δ ${T(dSup)}, spend Δ ${T(r.spend - prev.spend)}, floor years ${prev.floorYears}→${r.floorYears}`);
          if (dEnd - (step) < worst.d) worst = { at: x, d: dEnd - step };
        }
      }
      prev = r;
    }
    console.log(`${id}: ${cliffs} cliffs between ${T(from)} and ${T(to)} TL; worst loss for +${T(step)} TL: ${T(-worst.d)} at ${T(worst.at)}`);
  }
}
