/**
 * Economy V2, debt area: finds sample lives for the report (collapse and recovery) and prints their money lines.
 * Run: npx vite-node scripts/econ-v2/debt-stories.ts [lang=tr] [max seeds=300]
 * Plays lavish low earners, job-hoppers and the long-term unemployed with random answers (as debt-sim.ts) and prints
 * the first life of each kind: (a) a bankruptcy followed by a fresh start, (b) a home sold through the bank's
 * cascade, (c) a long spell out of work ending in a lower re-entry.
 */
import { ageUp, choose, doActivity, newGame, playerAge, setLifestyle } from '../../src/engine/game';
import { activitiesFor } from '../../src/content/registry';
import { createRng } from '../../src/engine/rng';
import { makeCtx } from '../../src/engine/context';
import { moveTo } from '../../src/content/base/activities-home';
import { getCountry } from '../../src/engine/world';
import type { GameState, Profile } from '../../src/engine/types';

const lang = (process.argv[2] ?? 'tr') as 'tr' | 'en';
const MAX = Number(process.argv[3] ?? 300);
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } };
const MONEY = /İflas|varlığın|Banka|borç|banka|iflas|eksi|faiz|kredi|sattın|satıldı|kirala|asgari|destek|maaş|işsiz|ödedin|borç verdi|debt|bank|bankrupt|red|interest|credit|sold|rent|benefit|pay|lent|minimum/i;

type Kind = 'bankrupt' | 'home' | 'reentry';
function play(seed: number, scen: 'lavish' | 'hopper' | 'jobless' | 'owner'): GameState {
  const country = seed % 2 ? 'tr' : 'us';
  const s = newGame({ firstName: seed % 3 ? 'Elif' : 'Emre', lastName: 'Kaya', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Bursa' : 'Austin', seed }, profile);
  const bot = createRng(seed * 104729 + scen.length);
  setLifestyle(s, scen === 'lavish' || scen === 'owner' ? 'lavish' : 'normal');
  let jobYears = 0;
  let outUntil = -1;
  const settle = () => {
    let n = 0;
    while (s.pending && n++ < 8 && !s.dead) {
      const opts = s.pending.choices.filter((c) => !c.disabled);
      const pool = scen === 'jobless' && s.pending.eventId === 'base.job_board' && playerAge(s) < 50 ? opts.filter((o) => !/^job\d$/.test(o.id)) : opts;
      const job = scen !== 'lavish' && s.pending.eventId === 'base.job_board' ? pool.find((o) => /^job\d$/.test(o.id)) : undefined;
      choose(s, (job ?? bot.pick(pool.length ? pool : opts)).id);
    }
  };
  for (let y = 0; y < 110 && !s.dead; y++) {
    const age = playerAge(s);
    const c = makeCtx(s);
    if (scen === 'lavish' && age >= 22 && age < 60 && !s.player.jobId && !s.player.retired && s.player.jailYears === 0) c.h.setJob('barista');
    // the overstretched life: a lavish barista rents a house with a garden at 25
    if (scen === 'lavish' && age === 25 && !s.player.home.owned) moveTo(c, 'house', 'rent');
    if (scen === 'jobless' && age >= 23 && age < 50 && s.player.jobId) c.h.setJob(null);
    // an owner who stops working at 45 (debt-sim owner_overdraft)
    if (scen === 'owner' && age >= 22 && age < 45 && !s.player.jobId && !s.player.retired && s.player.jailYears === 0) c.h.setJob('barista');
    if (scen === 'owner' && age === 24 && !s.player.home.owned) moveTo(c, 'flat', 'rent');
    if (scen === 'owner' && age === 24) {
      s.player.home = { ...s.player.home, owned: true, value: Math.round(120000 * (getCountry(s.player.countryId).costOfLiving / 17000)) };
    }
    if (scen === 'owner' && age >= 45 && s.player.jobId && !s.player.retired) c.h.setJob(null);
    if (scen === 'jobless' && age >= 50 && !s.player.jobId && !s.pending && age < 60) doActivity(s, 'job_search');
    if (scen === 'hopper' && age >= 22 && age < 60) {
      if (s.player.jobId) {
        if (++jobYears >= 5) {
          c.h.setJob(null);
          jobYears = 0;
          outUntil = age + 4;
        }
      } else if (age >= outUntil && !s.pending) doActivity(s, 'job_search');
    }
    settle();
    const acts = activitiesFor(s.enabledPacks).filter((a) => !a.id.startsWith('sb_') && a.id !== 'job_search');
    if (!s.pending && !s.dead) doActivity(s, bot.pick(acts).id);
    settle();
    ageUp(s);
    settle();
  }
  return s;
}

const found = new Set<Kind>();
for (let seed = Number(process.env.FROM ?? 1); seed <= MAX && found.size < 3; seed++) {
  for (const scen of (found.has('bankrupt') && found.has('reentry') ? ['owner'] : ['owner', 'lavish', 'hopper', 'jobless']) as ('lavish' | 'hopper' | 'jobless' | 'owner')[]) {
    const s = play(seed, scen);
    const log = s.player.log;
    const e = (s.player.ext?.econ ?? {}) as { bankrupt?: number; recoverY?: number };
    let kind: Kind | undefined;
    if (!found.has('bankrupt') && e.bankrupt && e.recoverY) kind = 'bankrupt';
    else if (!found.has('home') && log.some((l) => /Evi sat|Sell the home|eski evini|old place/i.test(l.text) && l.title && /Banka evi|bank wants/i.test(l.title))) kind = 'home';
    else if (!found.has('reentry') && log.some((l) => /daha aşağıdan başlattılar|started you lower/.test(l.text))) kind = 'reentry';
    if (!kind) continue;
    found.add(kind);
    const lines = log.filter((l) => l.age >= 18 && (MONEY.test(l.text) || MONEY.test(l.title ?? '')));
    console.log(`\n=== ${kind} · seed ${seed} · ${scen} · ${s.player.countryId} · ${s.player.firstName} ===`);
    for (const l of lines.slice(0, 40)) console.log(`${l.age}: ${l.title ? `[${l.title}] ` : ''}${l.text}`);
  }
}
