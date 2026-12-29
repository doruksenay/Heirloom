/**
 * Software pilot sim (local only, never on CI): founders on the real engine, by how they start the business, with
 * one fixed policy for its yearly questions. Reports how often the business is sold, closed or still running after
 * 15 years, the money it moved (in salaries of the same engineer), and how many heirs would inherit a loan.
 * Run: npx vite-node scripts/software-sim.ts [lives per mode, default 120]
 */
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { peekSw, swOf } from '../src/content/base/software-state';
import { BASE_JOBS, salaryFor } from '../src/engine/careers';
import { getCountry } from '../src/engine/world';
import type { GameState } from '../src/engine/types';

const N = Number(process.argv[2] ?? 120);
const KEYS = ['companyCapital', 'companyDistribution', 'companySale', 'loan'] as const;
const ENGINEER = BASE_JOBS.find((j) => j.id === 'engineer')!;

function founder(seed: number): GameState {
  const s = newGame({ firstName: 'Elif', lastName: 'Aydın', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
  s.year = s.player.birthYear + 28;
  const p = s.player;
  p.school = null;
  p.education = 'university';
  p.major = 'engineering';
  p.stats = { ...p.stats, smarts: 72, health: 80 };
  makeCtx(s).h.setJob('engineer');
  p.jobLevel = 1;
  p.jobYears = 3;
  swOf(p).next = s.year + 1;
  p.money = salaryFor(ENGINEER, 1, getCountry('tr').wageFactor) * 1.5;
  return s;
}

/** Sells the first offer; in a crunch puts savings in once, closes the second time. */
const policy = (moment: string, ids: string[], s: GameState) => {
  const f = s.player.flags;
  let want = moment === 'offer' ? 'sell' : moment === 'customers' ? 'doors' : 'reinvest';
  if (moment === 'crunch') want = f.sim_topped === undefined && ids.includes('topup') ? 'topup' : 'close';
  if (want === 'topup') f.sim_topped = s.year;
  return ids.includes(want) ? want : ids[0];
};

for (const mode of ['side', 'full', 'loan'] as const) {
  const out = { sold: 0, closed: 0, running: 0, never: 0, loanLeft: 0, flows: {} as Record<string, number>, salary: 0 };
  for (let seed = 1; seed <= N; seed++) {
    const s = founder(seed);
    const salary = salaryFor(ENGINEER, 1, getCountry('tr').wageFactor);
    doActivity(s, 'sw_found');
    if (s.pending?.eventId !== 'base.sw_found' || s.pending.choices.find((c) => c.id === mode)?.disabled) {
      out.never++;
      continue;
    }
    choose(s, mode);
    const seen = new Map<string, number>();
    let hadLoan = false;
    for (let y = 0; y < 15 && !s.dead; y++) {
      for (const st of cashStatements(s)) for (const r of st.rows) if ((KEYS as readonly string[]).includes(r.key)) seen.set(`${st.year}|${r.key}|${Math.sign(r.amount)}`, r.amount);
      if (peekSw(s.player)?.loan) hadLoan = true;
      ageUp(s);
      let g = 0;
      while (s.pending && g++ < 6) {
        const ids = s.pending.choices.filter((c) => !c.disabled).map((c) => c.id);
        choose(s, s.pending.eventId === 'base.sw_startup' ? policy(String(s.pending.vars.moment), ids, s) : ids[0]);
      }
    }
    for (const st of cashStatements(s)) for (const r of st.rows) if ((KEYS as readonly string[]).includes(r.key)) seen.set(`${st.year}|${r.key}|${Math.sign(r.amount)}`, r.amount);
    for (const [k, v] of seen) {
      const key = k.split('|')[1];
      out.flows[key] = (out.flows[key] ?? 0) + v / salary;
    }
    const sw = peekSw(s.player);
    if (sw?.startup) out.running++;
    else if (sw?.ended?.end === 'sold') out.sold++;
    else if (sw?.ended?.end === 'closed') out.closed++;
    if (hadLoan || sw?.loan) out.loanLeft++;
  }
  const n = N - out.never;
  const pct = (x: number) => `${Math.round((100 * x) / Math.max(1, n))}%`;
  const flows = Object.entries(out.flows)
    .map(([k, v]) => `${k} ${(v / Math.max(1, n)).toFixed(2)}`)
    .join(', ');
  const net = Object.values(out.flows).reduce((a, b) => a + b, 0) / Math.max(1, n);
  console.log(`${mode.padEnd(5)} n=${n} sold ${pct(out.sold)} closed ${pct(out.closed)} running ${pct(out.running)} closed with a loan to pay ${pct(out.loanLeft)} | per life, in yearly salaries: ${flows} | net ${net.toFixed(2)}`);
}
