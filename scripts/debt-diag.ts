/**
 * Why do career players die in debt? Plays career lives and books every money change by its source.
 * Run: npx vite-node scripts/debt-diag.ts [lives] [career|prudent]
 * - career: as in balance-sim (a job, a doctor when health < 40, one random non-business activity, random choices).
 * - prudent: the same, but in every event the bot looks ahead and picks at random among the choices that cost nothing
 *   (or, failing that, the cheapest), and its one activity must not cost money either. "Good decisions."
 */
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { homeTier } from '../src/engine/home';
import { homeEquity, mortgagePayment, DEBT_RATE, yearBudget } from '../src/engine/economy';
const TRACE = Number(process.env.TRACE ?? -1);

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const N = Number(process.argv[2] ?? 200);
const mode = (process.argv[3] ?? 'career') as 'career' | 'prudent' | 'careful';

const clone = (s: GameState): GameState => structuredClone(s);
const ageOf = (s: GameState) => s.year - s.player.birthYear;

interface Life {
  debt: boolean;
  worth: number;
  ledger: Map<string, number>;
  yearly: Map<string, number>;
  firstNegAge: number | null;
  negAt65: boolean;
  worthAt65: number;
  ageAtDeath: number;
  country: string;
  kids: number;
  owned: boolean;
  jobless: number;
  colUsd: number;
  workingAtDeath: boolean;
}

function play(seed: number): Life {
  const country = seed % 2 ? 'tr' : 'us';
  const s = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed }, free);
  const bot: Rng = createRng(seed * 7919 + 6);
  const wf = getCountry(s.player.countryId).wageFactor;
  const col = getCountry(s.player.countryId).costOfLiving;
  const L: Life = { debt: false, worth: 0, ledger: new Map(), yearly: new Map(), firstNegAge: null, negAt65: false, worthAt65: 0, ageAtDeath: 0, country, kids: 0, owned: false, jobless: 0, colUsd: col / wf, workingAtDeath: false };
  const book = (m: Map<string, number>, k: string, d: number) => {
    if (d) m.set(k, (m.get(k) ?? 0) + d / wf);
  };
  const pickChoice = (): string => {
    const opts = s.pending!.choices.filter((c) => !c.disabled);
    if (mode === 'career' || opts.length < 2) return bot.pick(opts).id;
    const m0 = s.player.money;
    const scored = opts.map((o) => {
      const t = clone(s);
      choose(t, o.id);
      return { id: o.id, d: t.player.money - m0 };
    });
    const okay = scored.filter((x) => x.d >= 0);
    return okay.length ? bot.pick(okay).id : scored.sort((a, b) => b.d - a.d)[0].id;
  };
  const settle = () => {
    let g = 0;
    while (s.pending && g++ < 8 && !s.dead) {
      const ev = s.pending.eventId;
      if (!s.pending.choices.some((c) => !c.disabled)) break;
      const id = pickChoice();
      const m = s.player.money;
      choose(s, id);
      book(L.ledger, `ev:${ev}:${id}`, s.player.money - m);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending) return;
    const m = s.player.money;
    doActivity(s, id);
    book(L.ledger, `act:${id}`, s.player.money - m);
    settle();
  };
  for (let y = 0; y < 130 && !s.dead; y++) {
    const a = ageOf(s);
    if (mode === 'careful') {
      run('gym');
      run('doctor');
      if (s.player.stats.happiness < 45) run('meditate');
    }
    if (!s.player.jobId && a >= 18) run('job_search');
    if (mode !== 'careful' && s.player.stats.health < 40) run('doctor');
    let list = activitiesFor(s.enabledPacks).filter((x) => mode === 'careful' || !x.id.startsWith('sb_'));
    if (mode === 'prudent') {
      // a prudent player does not rent a bigger home than the wage pays for: no house hunting at all here
      list = list.filter((x) => process.env.HOUSE === '1' || x.id !== 'home_search').filter((x) => {
        const t = clone(s);
        const m = t.player.money;
        doActivity(t, x.id);
        return t.player.money >= m;
      });
    }
    if (list.length && !s.dead && !s.pending) run(bot.pick(list).id);
    if (s.dead) break;
    // the budget's pieces, from the state the yearly tick will see
    const p = s.player;
    if (a + 1 >= 18 && p.jailYears === 0) {
      book(L.yearly, 'mortgage', -mortgagePayment(p));
      const tier = (p.ext?.house as { tier?: string } | undefined)?.tier;
      const def = homeTier(tier);
      if (def && !p.home.owned && tier !== 'parents' && def.rent > 0) {
        book(L.yearly, 'rent extra (nicer rented home)', -col * def.rent);
        book(L.yearly, `rent:${tier}`, -col * def.rent);
      }
      if (p.jobId && a + 1 >= 70) book(L.yearly, 'years working past 70', -wf);
      if (a + 1 >= 70) book(L.yearly, 'care70+', -col * Math.min(0.4, 0.02 * (a + 1 - 69)));
      const unsecured = -p.money - homeEquity(p.home);
      if (p.money < 0 && unsecured > 0) book(L.yearly, 'debt interest', -DEBT_RATE * unsecured);
      if (!p.jobId && a + 1 < 65 && a + 1 >= 23) L.jobless++;
    }
    if (seed === TRACE && a >= 17) {
      const job = s.player.jobId;
      const partner = s.player.relations.some((r) => (r.kind === 'spouse' || r.kind === 'partner') && s.people[r.personId]?.deathYear === undefined);
      const b = yearBudget(s.player, a + 1, s.player.lastSalary && job ? s.player.lastSalary : 0, partner, 0);
      console.log(`age ${a} money ${Math.round(s.player.money / wf)} job ${job ?? '-'} lvl ${s.player.jobLevel} lastSal ${Math.round((s.player.lastSalary ?? 0) / wf)} retired ${!!s.player.retired} partner ${partner} hp ${s.player.stats.health} | pay ${Math.round(b.pay / wf)} sup ${Math.round(b.support / wf)} cost ${Math.round(b.cost / wf)}`);
    }
    const m = s.player.money;
    ageUp(s);
    if (seed === TRACE && a >= 60) console.log(`   year change ${Math.round((s.player.money - m) / wf)} pending ${s.pending?.eventId ?? '-'}`);
    book(L.ledger, 'year', s.player.money - m);
    settle();
    if (s.dead) break;
    if (s.player.money < 0 && L.firstNegAge === null && ageOf(s) >= 18) L.firstNegAge = ageOf(s);
    if (ageOf(s) === 65) {
      L.worthAt65 = (s.player.money + homeEquity(s.player.home)) / wf;
      L.negAt65 = L.worthAt65 < 0;
    }
  }
  L.ageAtDeath = s.dead?.age ?? 130;
  L.worth = (s.dead?.netWorth ?? s.player.money) / wf;
  L.debt = (s.dead?.netWorth ?? 0) < 0;
  L.workingAtDeath = !!s.player.jobId;
  if (seed === TRACE) for (const [k, v] of [...L.ledger, ...L.yearly].sort((x, y) => x[1] - y[1]).slice(0, 12)) console.log(`  drain ${k}: ${Math.round(v)}`);
  L.kids = s.player.relations.filter((r) => r.kind === 'child').length;
  L.owned = s.player.home.owned;
  return L;
}

const lives: Life[] = [];
for (let i = 0; i < N; i++) {
  const l = play(1000 + i);
  lives.push(l);
  if (l.debt && !process.env.TRACE) console.log(`debt seed ${1000 + i} ${l.country} age ${l.ageAtDeath} worth $${Math.round(l.worth)} = ${(l.worth / l.colUsd).toFixed(2)} yrs of basics, working at death ${l.workingAtDeath}`);
}
const share = (xs: Life[], f: (l: Life) => boolean) => `${Math.round((100 * xs.filter(f).length) / Math.max(1, xs.length))}%`;
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
console.log(`${mode}: ${N} lives, in debt at death ${share(lives, (l) => l.debt)} (TR ${share(lives.filter((l) => l.country === 'tr'), (l) => l.debt)}, US ${share(lives.filter((l) => l.country === 'us'), (l) => l.debt)})`);
for (const [name, g] of [['debt', lives.filter((l) => l.debt)], ['ok', lives.filter((l) => !l.debt)]] as const) {
  console.log(`\n== ${name} (${g.length}) median age ${med(g.map((l) => l.ageAtDeath))}, owned home ${share(g, (l) => l.owned)}, kids ${avg(g.map((l) => l.kids)).toFixed(1)}, below 0 at 65 ${share(g, (l) => l.negAt65)}, median worth at 65 $${Math.round(med(g.map((l) => l.worthAt65)) ?? 0)}, jobless yrs 23-64 ${avg(g.map((l) => l.jobless)).toFixed(1)}`);
  const firsts = g.map((l) => l.firstNegAge).filter((x): x is number => x !== null);
  console.log(`  first below zero: median age ${firsts.length ? med(firsts) : '-'} (${firsts.length}/${g.length})`);
  const tot = new Map<string, number>();
  for (const l of g)
    for (const [k, v] of l.ledger) {
      const key = k.startsWith('ev:') ? k.split(':').slice(0, 2).join(':') : k;
      tot.set(key, (tot.get(key) ?? 0) + v / g.length);
    }
  for (const l of g) for (const [k, v] of l.yearly) tot.set(`(inside year) ${k}`, (tot.get(`(inside year) ${k}`) ?? 0) + v / g.length);
  const has = (k: string, min: number) => share(g, (l) => -(l.yearly.get(k) ?? 0) >= min);
  console.log(`  lives with: rent extra ${has('rent extra (nicer rented home)', 1)}, interest >$10K ${has('debt interest', 10000)}, care70+ ${has('care70+', 1)}, working past 70 ${has('years working past 70', 1)}, tiny debt (<0.5y basics) ${share(g, (l) => l.worth > -0.5 * l.colUsd)}`);
  const rows = [...tot].sort((a, b) => a[1] - b[1]);
  console.log('  biggest drains per life (US$):');
  for (const [k, v] of rows.slice(0, 16)) console.log(`   ${k}: ${Math.round(v)}`);
  console.log('  biggest gains:');
  for (const [k, v] of rows.slice(-6).reverse()) console.log(`   ${k}: ${Math.round(v)}`);
}
