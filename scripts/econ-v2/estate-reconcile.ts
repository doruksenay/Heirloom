/**
 * Econ v2 (inheritance): reconciles every settlement of many played dynasties (branch only).
 *
 *   npx vite-node scripts/econ-v2/estate-reconcile.ts [dynasties=60] [generations=4] [out.json]
 *
 * At each succession the heir card's settlement (preview) is compared with what continueAsChild applied, and the books
 * must close:
 *   death:    parentNetWorth + writtenOff + clawback = tax + packTax + Σ siblings + heirPart
 *   handover: parentNetWorth = tax + packTax + kept + Σ siblings + heirPart
 *   netWorth  = own − clawback + heirPart (+ the heir's own flat when the parents rented) = measured net worth after
 * Also counts how the home went (kept, kept with a buy-out loan, sold, none) and how many siblings got a part.
 */
import { writeFileSync } from 'node:fs';
import { ageUp, choose, continueAsChild, doActivity, heirCards, heirOptions, newGame, passTorch, playerAge, setLifestyle, torchHeirs } from '../../src/engine/game';
import { activitiesFor } from '../../src/content/registry';
import { createRng } from '../../src/engine/rng';
import type { GameState } from '../../src/engine/types';
import type { EstateSettlement } from '../../src/engine/estate';
import { getCountry } from '../../src/engine/world';
import { sideBiz } from '../../src/content/base/side-business';

interface Check { seed: number; gen: number; biz: boolean; mode: string; booksOff: number; previewOff: number; st: EstateSettlement }

/** Home-buying families take a mortgage or a home to buy when the listings offer one (base.home_listings). */
function homePick(s: GameState, ids: string[]): string | undefined {
  const ev = s.pending?.eventId;
  if (ev === 'base.home_listings') {
    if (ids.includes('loan')) return 'loan';
    const buy = ids.find((id) => /^l\d$/.test(id) && s.pending?.vars[`m${id.slice(1)}`] === 'buy');
    return buy ?? (ids.includes('stay') ? 'stay' : undefined);
  }
  if (ev === 'base.home_confirm') return ids.find((id) => id !== 'back');
  return undefined;
}

function play(seed: number, gens: number, out: Check[]): void {
  const country = seed % 2 ? 'tr' : 'us';
  const s: GameState = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } },
  );
  const bot = createRng(seed * 7907 + 3);
  const settle = () => {
    let n = 0;
    while (s.pending && n++ < 8 && !s.dead) {
      const opts = s.pending.choices.filter((c) => !c.disabled);
      if (!opts.length) break;
      choose(s, homePick(s, opts.map((o) => o.id)) ?? bot.pick(opts).id);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending || !activitiesFor(s.enabledPacks).some((a) => a.id === id)) return;
    doActivity(s, id);
    settle();
  };
  for (let g = 1; g <= gens; g++) {
    setLifestyle(s, (['frugal', 'normal', 'lavish'] as const)[bot.int(0, 2)]);
    const handTry = bot.next() < 0.5;
    for (let y = 0; y < 130 && !s.dead; y++) {
      const age = playerAge(s);
      if (!s.player.jobId && age >= 18 && !s.player.retired) run('job_search');
      if (seed % 3 === 0 && age >= 18) { run('sb_start'); run('sb_grow'); }
      if (seed % 3 !== 1 && age >= 28 && age < 60 && !s.player.home.owned && age % 3 === 0) run('home_search');
      if (s.player.stats.health < 40) run('doctor');
      const acts = activitiesFor(s.enabledPacks).filter((a) => !a.id.startsWith('sb_'));
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
      if (s.dead) break;
      if (handTry && g < gens && age >= 65 && torchHeirs(s).length) { passTorch(s, bot.pick(torchHeirs(s)).person.id); break; }
      ageUp(s);
      settle();
    }
    if (!s.dead || g === gens) return;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
    if (!heir) return;
    const preview = heirCards(s).find((c) => c.person.id === heir.id)?.settlement;
    // a small business is valued on who runs it (a job leaves it the evenings): the heir's value can differ a little
    const hadBiz = !!sideBiz(s.player);
    continueAsChild(s, heir.id);
    if (s.dead || !preview) return;
    const st = s.player.inheritance!;
    const sib = st.siblings.reduce((a, x) => a + x.amount, 0);
    const lhs = st.mode === 'death' ? st.parentNetWorth + st.writtenOff + st.clawback : st.parentNetWorth;
    const rhs = st.tax + st.packTax + sib + st.heirPart + (st.mode === 'handover' ? st.kept : 0);
    out.push({ seed, gen: g, biz: hadBiz, mode: st.mode, booksOff: Math.abs(lhs - rhs), previewOff: Math.abs((st.actual ?? 0) - preview.netWorth), st });
  }
}

const N = Number(process.argv[2] ?? 60);
const gens = Number(process.argv[3] ?? 4);
const checks: Check[] = [];
for (let seed = 1; seed <= N; seed++) play(seed, gens, checks);
const tol = (c: Check) => Math.max(5, getCountry('us').costOfLiving * 0.0001 + c.st.ways);
const badBooks = checks.filter((c) => c.booksOff > tol(c));
const badPreview = checks.filter((c) => !c.biz && c.previewOff > tol(c) + 2);
const bizOff = checks.filter((c) => c.biz && c.previewOff > tol(c) + 2);
const count = (f: (c: Check) => boolean) => checks.filter(f).length;
console.log(`settlements ${checks.length} (death ${count((c) => c.mode === 'death')}, hand-over ${count((c) => c.mode === 'handover')})`);
console.log(`books that do not close (> a few units of rounding): ${badBooks.length}; max off ${Math.max(0, ...checks.map((c) => c.booksOff))}`);
console.log(`preview != result (no small business): ${badPreview.length}; max off ${Math.max(0, ...checks.filter((c) => !c.biz).map((c) => c.previewOff))}`);
console.log(`with a small business, revalued for the new owner: ${bizOff.length} of ${count((c) => c.biz)} differ; max off ${Math.max(0, ...checks.filter((c) => c.biz).map((c) => c.previewOff))}`);
console.log(`home: kept ${count((c) => c.st.homeTo === 'heir' && !c.st.buyoutLoan)}, kept with a buy-out loan ${count((c) => c.st.buyoutLoan > 0)}, sold ${count((c) => c.st.homeTo === 'sold')}, none ${count((c) => c.st.homeTo === 'none')}`);
console.log(`brothers and sisters paid: ${count((c) => c.st.siblings.some((x) => x.amount > 0))}; buy-out from own savings ${count((c) => c.st.buyoutOwn > 0)}; family debt ${count((c) => c.st.familyDebt > 0)}`);
console.log(`debt written off at a death: ${count((c) => c.st.writtenOff > 0)}; gifts clawed back ${count((c) => c.st.clawback > 0)}; heir started in net debt ${count((c) => (c.st.actual ?? 0) < 0)}`);
for (const c of [...badBooks, ...badPreview].slice(0, 5)) console.log('MISMATCH', JSON.stringify({ seed: c.seed, gen: c.gen, booksOff: c.booksOff, previewOff: c.previewOff, st: c.st }));
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify(checks.map((c) => ({ seed: c.seed, gen: c.gen, ...c.st, booksOff: c.booksOff, previewOff: c.previewOff }))));
