// Garage pilot demo (2026-12-14): two short real-engine playthroughs, printed as the player would read them.
//   npx vite-node scripts/garage-demo.ts [tr|en]
// A) A teacher buys the family car on a loan, takes a post across town by car, drives to an ageing mother, sells.
// B) No car: the post across town by bus, then a classic coupé for cash, kept up, handed to the heir, restored.
import { ageUp, choose, continueAsChild, doActivity, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { findEvent } from '../src/content/registry';
import { garagePanel, garageSchedule } from '../src/content/base/garage';
import type { GameState, Lang } from '../src/engine/types';

const lang = (process.argv[2] === 'en' ? 'en' : 'tr') as Lang;
const tr = lang === 'tr';

function start(seed: number): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - 32;
  s.player.flags.license = s.year - 12;
  s.player.jobId = 'teacher';
  s.player.jobLevel = 0;
  s.player.money = 3_000;
  s.player.actionsThisYear = {};
  s.player.cashLedger = [];
  return s;
}
let shown = 0;
const say = (s: GameState, head: string) => {
  console.log(`\n## ${head}`);
  for (const l of s.player.log.slice(shown)) console.log(`  [${l.year}, ${l.age}] ${l.text}`);
  shown = s.player.log.length;
};
const card = (s: GameState) => {
  if (s.pending) {
    console.log(`  ┌ ${s.pending.title}\n  │ ${s.pending.body}`);
    for (const c of s.pending.choices) console.log(`  │  ${c.disabled ? '✗' : '•'} ${c.label}${c.badge ? ` [${c.badge}]` : ''}`);
    console.log('  └');
  }
};
const garage = (s: GameState) => {
  const p = garagePanel(s);
  if (!p) return console.log(tr ? '  (garaj kartı yok)' : '  (no garage card)');
  console.log(`  ▣ ${p.title}`);
  for (const r of p.rows) console.log(`    ${r.label}: ${r.value}${r.tone ? ` (${r.tone})` : ''}`);
  if (p.note) console.log(`    ${p.note}`);
};
const statement = (s: GameState) => {
  const st = cashStatements(s)[0];
  const f = (n: number) => makeCtx(s).h.fmt(n);
  console.log(`  ≡ ${tr ? 'Ekstre' : 'Statement'} ${st.year}: ${f(st.opening)} → ${f(st.closing)}`);
  for (const r of st.rows) console.log(`    ${r.amount > 0 ? '+' : ''}${f(r.amount)}  ${r.label}`);
};
/** A real year (ageUp: pay, budget, the car's yearly tick); the year's random questions take their first open answer. */
const year = (s: GameState) => {
  ageUp(s);
  for (let i = 0; s.pending && i < 10; i++) {
    const pick = s.pending.choices.find((x) => !x.disabled && !/sell|scrap|bus/.test(x.id)) ?? s.pending.choices.find((x) => !x.disabled)!;
    choose(s, pick.id);
  }
  s.player.actionsThisYear = {};
};
const open = (s: GameState, id: string) => openEvent(s, findEvent(id)!.def);

// ---------------------------------------------------------------- A
console.log(tr ? '# A) Aile arabası, krediyle' : '# A) The family car, on a loan');
const a = start(21);
const c0 = makeCtx(a);
const mum = c0.h.newPerson({ gender: 'female', age: 68 });
mum.firstName = 'Fatma';
c0.h.addRelation(mum, 'mother', 55);
doActivity(a, 'car_buy');
card(a);
choose(a, 'tier1');
card(a);
choose(a, 'loan');
say(a, tr ? 'Galeri' : 'Showroom');
garage(a);
statement(a);
year(a);
open(a, 'base.garage_far_job');
card(a);
choose(a, 'drive');
say(a, tr ? 'Uzak iş' : 'Across town');
open(a, 'base.garage_family_visit');
card(a);
choose(a, 'drive');
say(a, tr ? 'Anneye ziyaret' : 'Visiting mum');
statement(a);
year(a);
doActivity(a, 'car_sell');
card(a);
choose(a, 'sell');
say(a, tr ? 'Satış' : 'Sale');
statement(a);

// ---------------------------------------------------------------- B
shown = 0;
console.log(tr ? '\n# B) Arabasız başlayan, klasik arabayı varise bırakan' : '\n# B) Starts carless, hands a classic to the heir');
const b = start(33);
b.player.money = 2_000;
open(b, 'base.garage_far_job');
card(b);
choose(b, 'bus');
say(b, tr ? 'Uzak iş, otobüsle' : 'Across town by bus');
const h0 = b.player.stats.happiness;
year(b);
console.log(`  ${tr ? 'Yol bir yılda' : 'A year of buses'}: ${tr ? 'mutluluk' : 'happiness'} ${h0} → ${b.player.stats.happiness}`);
garage(b);
b.player.money = 20_000;
doActivity(b, 'car_buy');
choose(b, 'tier5');
card(b);
choose(b, 'cash');
say(b, tr ? 'Klasik araba' : 'The classic');
garage(b);
for (let i = 0; i < 6; i++) year(b);
const kid = makeCtx(b).h.newPerson({ age: 30, lastName: b.player.lastName });
kid.firstName = 'Deniz';
makeCtx(b).h.addRelation(kid, 'child', 75);
b.player.deathCause = 'old age';
finishLife(b);
continueAsChild(b, kid.id);
shown = Math.max(0, b.player.log.length - 6);
say(b, tr ? 'Varis' : 'The heir');
b.year++;
const next = garageSchedule(makeCtx(b), null);
if (next) open(b, next);
card(b);
choose(b, 'restore');
say(b, tr ? 'Garajdaki klasik' : 'The classic in the garage');
garage(b);
