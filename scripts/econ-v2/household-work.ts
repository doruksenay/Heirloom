/**
 * Economy V2 · household income (Doruk 12:52 item 2): "continuing to work must never be economically worse than
 * quitting". For every job × rung × country × household shape × housing × savings × lifestyle, one year of the engine's
 * budget (yearBudget + safetyNet) with the wage and without it (first year of a spell and a long spell). Reports every
 * case where the household ends the year with less money, or less disposable income, by working.
 *   npx vite-node scripts/econ-v2/household-work.ts [out.csv]
 */
import { writeFileSync } from 'node:fs';
import { newGame } from '../../src/engine/game';
import * as E from '../../src/engine/economy';
import { BASE_JOBS, salaryFor } from '../../src/engine/careers';
import { COUNTRIES, getCountry } from '../../src/engine/world';
import { econOf } from '../../src/engine/econ-status';
import type { GameState } from '../../src/engine/types';

const bases = new Map<string, GameState>();
function state(country: string): GameState {
  let s = bases.get(country);
  if (!s) {
    s = newGame(
      { firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: country, city: getCountry(country).cities[0], seed: 3 },
      { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'en' } },
    );
    bases.set(country, s);
  }
  return structuredClone(s);
}
interface Shape { id: string; partner: boolean; kids: number }
const SHAPES: Shape[] = [
  { id: 'single', partner: false, kids: 0 },
  { id: 'couple', partner: true, kids: 0 },
  { id: 'couple2', partner: true, kids: 2 },
  { id: 'single1', partner: false, kids: 1 },
];
const HOUSING = ['renter', 'owner', 'mortgage'] as const;
const CASH = [-3, -0.5, 0, 0.3, 2]; // years of living costs
const STYLES = ['normal', 'lavish', 'frugal'] as const;
const AGES = [30, 67];
const SPELLS = [0, 3];

const rows: string[] = ['country,job,level,shape,housing,cash_col,style,age,spell,plan,work_end,quit_end,work_income,quit_income'];
let n = 0;
let bad = 0;
let badIncome = 0;
let worst = { d: 0, row: '' };
for (const c of COUNTRIES) {
  const col = c.costOfLiving;
  for (const job of BASE_JOBS) {
    if (job.countries && !job.countries.includes(c.id)) continue;
    for (const level of [0, job.titles.length - 1]) {
      const gross = salaryFor(job, level, c.wageFactor, 0);
      for (const shape of SHAPES) for (const housing of HOUSING) for (const cash of CASH) for (const style of STYLES) for (const age of AGES) for (const spell of SPELLS) for (const plan of [false, true]) {
        if (plan && cash >= 0) continue;
        const one = (working: boolean) => {
          const s = state(c.id);
          s.year = s.player.birthYear + age;
          const p = s.player;
          p.money = cash * col;
          p.jobId = working ? job.id : null;
          p.retired = false;
          p.school = null;
          const value = 10 * col;
          p.home = housing === 'renter' ? { name: 'Flat', value: 0, owned: false, furniture: [] } : { name: 'Flat', value, owned: true, furniture: [], ...(housing === 'mortgage' && { loan: E.newMortgage(0.75 * value, Math.min(age, 45), c.id) }) };
          (p.ext ??= {}).engine = { lifestyle: style };
          econOf(p).jobless = working ? 0 : spell;
          if (plan) p.flags.debt_plan = true;
          p.lastSalary = gross;
          const b = E.yearBudget(p, age, working ? gross : 0, shape.partner, shape.kids);
          const net = E.safetyNet(p, age, b);
          return { end: b.pay + b.support + net - b.cost, income: b.pay + b.support + net };
        };
        const w = one(true);
        const q = one(false);
        n++;
        const row = [c.id, job.id, level, shape.id, housing, cash, style, age, spell, plan, Math.round(w.end), Math.round(q.end), Math.round(w.income), Math.round(q.income)].join(',');
        if (w.end < q.end - 1) {
          bad++;
          rows.push(row);
          const d = (q.end - w.end) / col;
          if (d > worst.d) worst = { d, row };
        }
        if (w.income < q.income - 1) badIncome++;
      }
    }
  }
}
console.log(`${n} cases; working ends the year with less money than quitting in ${bad}; with less income in ${badIncome}`);
if (bad) console.log(`worst (in years of living costs ${worst.d.toFixed(3)}): ${worst.row}`);
if (process.argv[2]) writeFileSync(process.argv[2], rows.join('\n') + '\n');
