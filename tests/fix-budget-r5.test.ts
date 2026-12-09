// Round 5 (screenshot test, P1/P2): the home budget preview left out seniority raises (a 14-year teacher saving money
// was told the move could put her in debt), it asked even when savings covered the gap for decades, the "savings run
// out in X years" line said one year too many, a pensioner was told to find a job, and the part-time note on the job
// board never reached the screen.
import { describe, expect, it } from 'vitest';
import { ageUp, newGame, watchDebt } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { SAFE_SAVINGS_YEARS, homeBudgetPreview, homeMoveRisky } from '../src/content/base/activities-home';
import { houseState } from '../src/engine/home';
import { getCountry } from '../src/engine/world';
import { yearBudget } from '../src/engine/economy';
import { salaryFor } from '../src/engine/careers';
import { allJobs } from '../src/content/registry';
import type { GameState, Profile } from '../src/engine/types';
import { readFileSync } from 'node:fs';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } };
const adult = (age: number, job: string | null, money: number, years = 0): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed: 11 }, profile);
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'university';
  p.jobId = job;
  p.jobLevel = 0;
  p.jobYears = years;
  p.money = money;
  p.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  return s;
};
const col = getCountry('us').costOfLiving;

describe('home budget preview, round 5', () => {
  it('counts seniority raises, as the yearly budget does', () => {
    const s = adult(40, 'teacher', 0, 14);
    const c = makeCtx(s);
    const job = allJobs(s.enabledPacks).find((j) => j.id === 'teacher')!;
    const pay = salaryFor(job, 0, getCountry('us').wageFactor, 14);
    expect(pay).toBeGreaterThan(salaryFor(job, 0, getCountry('us').wageFactor, 0));
    const b = yearBudget(s.player, 41, pay, false, 0);
    expect(homeBudgetPreview(c, 'flat', 'rent').now.income).toBe(Math.round(b.pay + b.support));
  });

  it('does not ask when the savings cover the gap for many years', () => {
    const s = adult(30, 'retail', col);
    const c = makeCtx(s);
    const { after } = homeBudgetPreview(c, 'villa', 'rent');
    expect(after.net).toBeLessThan(0);
    expect(homeMoveRisky(c, 'villa', 'rent')).toBe(true);
    s.player.money = 100 * col; // savings change the budget a little (interest), so check against the new numbers
    const again = homeBudgetPreview(makeCtx(s), 'villa', 'rent').after.net;
    expect(s.player.money).toBeGreaterThan(-again * SAFE_SAVINGS_YEARS);
    expect(homeMoveRisky(makeCtx(s), 'villa', 'rent')).toBe(false);
  });

  it('never leaves the minus sign alone at the end of a line', () => {
    const src = readFileSync('src/content/base/events-pets.ts', 'utf8');
    expect(src).toContain("'−\\u2060'");
  });
});

describe('savings warning and first debt, round 5', () => {
  it('"run out in N years" counts this year\'s rent: savings for about one year say one year', () => {
    const t = adult(71, null, 0);
    t.player.retired = true;
    houseState(t.player).tier = 'villa';
    t.player.money = 10 * col;
    const m0 = t.player.money;
    ageUp(t);
    const loss = m0 - t.player.money; // one year's real shortfall, rent included
    expect(loss).toBeGreaterThan(0);
    const u = adult(71, null, 0);
    u.player.retired = true;
    houseState(u.player).tier = 'villa';
    u.player.money = Math.round(loss * 1.2);
    ageUp(u);
    const line = u.player.log.find((l) => /Your savings shrink/.test(l.text));
    expect(line?.text).toMatch(/about a year/);
  });

  it('a pensioner in debt is not told to find a job', () => {
    const s = adult(73, null, -0.5 * col);
    s.player.retired = true;
    watchDebt(makeCtx(s));
    const last = s.player.log.slice(-1)[0].text;
    expect(last).toContain('in the red');
    expect(last).not.toMatch(/A job/);
  });

  it('the job board shows why it opened for a part-timer', () => {
    const src = readFileSync('src/ui/screens/JobBoard.tsx', 'utf8');
    expect(src).toContain('s.pending.body');
  });
});
