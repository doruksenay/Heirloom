/**
 * Econ v2 (inheritance): the heir's own savings by job, age and family lifestyle, old formula vs new (TR, in TL).
 * Run: npx vite-node scripts/econ-v2/estate-own-savings.ts
 */
import { newGame, setLifestyle } from '../../src/engine/game';
import { heirOwnSavings, makeCtx } from '../../src/engine/context';
import { allJobs } from '../../src/content/registry';
import { salaryFor } from '../../src/engine/careers';
import { heirRung } from '../../src/engine/npc-plans';
import { getCountry } from '../../src/engine/world';
import type { Lifestyle } from '../../src/engine/economy';

const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 1 }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } });
const tl = (n: number) => `${(n * getCountry('tr').currency.rate / 1e6).toFixed(2)}M`;
const c = makeCtx(s);
const jobs = ['surgeon', 'doctor', 'software_engineer', 'teacher', 'nurse', 'police', 'barista', 'farmer', 'mechanic', 'painter', 'cashier'];
const all = allJobs(s.enabledPacks);
const old = (jobId: string, age: number) => {
  const job = all.find((j) => j.id === jobId)!;
  const q = { birthYear: s.year - age } as never;
  return salaryFor(job, heirRung(q, job, age), getCountry('tr').wageFactor) * 0.08 * Math.min(12, Math.max(1, age - 21));
};
console.log('job | age | old | frugal | normal | lavish  (TL, own savings before gifts)');
for (const id of jobs) {
  if (!all.some((j) => j.id === id)) continue;
  for (const age of [25, 40, 55]) {
    const row: string[] = [];
    for (const style of ['frugal', 'normal', 'lavish'] as Lifestyle[]) {
      setLifestyle(s, style);
      const q = c.h.newPerson({ age, lastName: 'Kaya' });
      q.jobId = id;
      row.push(tl(heirOwnSavings(s, q)));
    }
    console.log(`${id} | ${age} | ${tl(old(id, age))} | ${row.join(' | ')}`);
  }
}
setLifestyle(s, 'normal');
const jobless = c.h.newPerson({ age: 40, lastName: 'Kaya' });
jobless.jobId = null;
console.log(`jobless | 40 | ${tl(getCountry('tr').costOfLiving * 0.25)} | ${tl(heirOwnSavings(s, jobless))}`);
