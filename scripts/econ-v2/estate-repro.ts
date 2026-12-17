/**
 * Econ v2 (inheritance): the findings as repros, in TL at the TR scale. Uses only APIs main has too, so the same file
 * runs on main (before) and on this branch (after):  npx vite-node scripts/econ-v2/estate-repro.ts
 */
import { continueAsChild, finishLife, heirCards, newGame, passTorch } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { homeEquity, newMortgage } from '../../src/engine/economy';
import { packNetWorth } from '../../src/content/registry';
import { INVEST } from '../../src/engine/family-invest';
import type { GameState, Person } from '../../src/engine/types';

const TL = (n: number) => `₺${Math.round(n * 40).toLocaleString('tr-TR')}`;
function fam(money: number, home: number, kids: [number, string | null][], age = 74): { s: GameState; k: Person[] } {
  const s = newGame({ firstName: 'Kemal', lastName: 'Aydın', gender: 'male', countryId: 'tr', city: 'İzmir', seed: 11 }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
  s.pending = null;
  s.player.birthYear = s.year - age;
  s.player.money = money;
  if (home) s.player.home = { name: 'Ev', value: home, owned: true, furniture: [] };
  const c = makeCtx(s);
  const k = kids.map(([a, job], i) => {
    const q = c.h.newPerson({ age: a, gender: i % 2 ? 'male' : 'female', lastName: 'Aydın' });
    q.jobId = job;
    c.h.addRelation(q, 'child', 80 - i);
    return q;
  });
  return { s, k };
}
const die = (s: GameState) => { s.player.deathCause = 'old age'; finishLife(s); };
const nw = (s: GameState) => s.player.money + homeEquity(s.player.home) + packNetWorth(s);

// 1. the heir card counts debt above the home's equity twice (death, a car and things, debt > home equity)
{
  const { s, k } = fam(-60_000, 20_000, [[45, 'teacher']]);
  s.player.ext = { ...(s.player.ext ?? {}), assets: [{ kind: 'watch', price: 40_000, year: s.year - 1, seed: 3 }] };
  die(s);
  const card = heirCards(s)[0];
  continueAsChild(s, k[0].id);
  console.log(`1. card: cash ${TL(card.money)} + home ${TL(card.homeValue)} + business/things ${TL(card.estate)} = ${TL(card.money + card.homeValue + card.estate)}; real start ${TL(nw(s))}`);
}
// 2. a home worth more than the heir's part: the brother and sister get only the savings
{
  const { s, k } = fam(25_000, 240_000, [[46, 'surgeon'], [43, 'teacher'], [38, 'barista']]);
  const before = s.player.money + homeEquity(s.player.home);
  die(s);
  continueAsChild(s, k[0].id);
  const heir = nw(s);
  console.log(`2. parent net worth ${TL(before)}; heir starts with ${TL(heir)} (home ${s.player.home.owned ? 'kept' : 'sold'}); ${s.player.inheritance ? `each sibling ${TL(s.player.inheritance.fairShare)}` : 'siblings: savings only, never shown'}`);
  console.log(`   log: ${s.player.log.filter((l) => /kardeş|bölündü|pay/.test(l.text)).map((l) => l.text).join(' | ')}`);
}
// 3. gift then die: capital to the heir every year, then die in debt; the debt dies, the gifts stay
{
  const { s, k } = fam(60_000, 0, [[40, 'teacher']]);
  const c = makeCtx(s);
  const cap = INVEST.find((d) => d.id === 'capital')!;
  for (let i = 0; i < 6; i++) { cap.run(c, k[0]); s.year++; k[0].birthYear++; s.player.birthYear++; }
  const given = k[0].invest?.capital ?? 0;
  s.player.money = -50_000;
  die(s);
  continueAsChild(s, k[0].id);
  const st = s.player.inheritance;
  console.log(`3. gifts ${TL(given)}, debt at death ${TL(50_000)}: written off ${TL(st ? st.writtenOff : 50_000)}, clawed back ${TL(st?.clawback ?? 0)}; heir starts with ${TL(nw(s))}`);
}
// 4. a hand-over to one of three children: the kept savings are later taxed per child (three allowances)
{
  const { s, k } = fam(600_000, 0, [[45, 'teacher'], [42, 'nurse'], [39, 'nurse']], 67);
  passTorch(s, k[0].id);
  continueAsChild(s, k[0].id);
  const mom = s.people[s.dynasty.lives[0].personId];
  console.log(`4. kept per child ${TL(mom.estate ?? 0)}, ways recorded: ${mom.estateWays ?? 'none (tax per child)'}`);
}
// 5. own savings: what a 46-year-old surgeon and a 25-year-old barista bring
{
  const { s, k } = fam(0, 0, [[46, 'surgeon'], [25, 'barista'], [40, null]]);
  const c = makeCtx(s);
  console.log(`5. own savings: surgeon 46 ${TL(c.h.ownSavings(k[0]))}, barista 25 ${TL(c.h.ownSavings(k[1]))}, jobless 40 ${TL(c.h.ownSavings(k[2]))}`);
}
// 6. a mortgage-free home with a loan: preview vs result when the home must be shared
{
  const { s, k } = fam(5_000, 300_000, [[45, null], [41, 'teacher']]);
  s.player.home.loan = newMortgage(40_000, 60, 'tr');
  die(s);
  const card = heirCards(s)[0];
  continueAsChild(s, k[0].id);
  console.log(`6. jobless heir, ₺12M home, one sister: card ${TL(card.money + card.homeValue + card.estate)}, real ${TL(nw(s))}, home ${s.player.home.owned ? 'kept' : 'sold'}`);
}
