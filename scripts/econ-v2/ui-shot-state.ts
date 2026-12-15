/**
 * Econ v2 (interface): real saves for the Bank sheet screenshots (scripts/econ-v2/ui-shots.cjs), played with the real
 * engine (newGame, ageUp, the real activities and the debt cascade's askFamily), never written by hand.
 * usage: npx vite-node scripts/econ-v2/ui-shot-state.ts <scenario> <tr|en> > state.json
 * scenarios: mortgage, familyloan, business, heir, debt
 */
import { ageUp, choose, continueAsChild, doActivity, finishLife, newGame } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { newMortgage } from '../../src/engine/economy';
import { askFamily, helperOf } from '../../src/content/base/debt-cascade';
import { houseState } from '../../src/engine/home';
import { getCountry } from '../../src/engine/world';
import type { GameState, Profile } from '../../src/engine/types';

const [scenario, langArg] = process.argv.slice(2);
const lang = (langArg ?? 'tr') as 'tr' | 'en';
const profile: Profile = {
  entitlements: [],
  settings: { themeId: 'evening', language: lang, adultContent: false, sound: false, analytics: false },
  introSeen: true,
  playtestNoticeSeen: true,
  tips: ['continue', 'gen2', 'age_up', 'activities', 'heirlooms', 'torch'],
};
const settle = (s: GameState) => {
  for (let i = 0; i < 30 && s.pending; i++) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
};
const years = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) {
    s.player.actionsThisYear = {};
    ageUp(s);
    settle(s);
  }
};
function adult(first: string, last: string, gender: 'male' | 'female', age: number, job: string | null, seed: number): GameState {
  const s = newGame({ firstName: first, lastName: last, gender, countryId: 'tr', city: 'İzmir', seed }, profile);
  s.lang = lang;
  s.pending = null;
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'university';
  p.jobId = job;
  p.jobLevel = job ? 1 : 0;
  p.jobYears = job ? 6 : 0;
  p.home = { name: 'Daire', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  return s;
}
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;

let s: GameState;
if (scenario === 'mortgage') {
  // a teacher of 36 who bought a flat three years ago with a 20-year loan
  s = adult('Selin', 'Arslan', 'female', 36, 'teacher', 5);
  s.player.money = 1.2 * col(s);
  s.player.home = { name: 'Daire', value: 26 * col(s), owned: true, furniture: [], loan: newMortgage(20 * col(s), 33, 'tr') };
  houseState(s.player).tier = 'flat';
  years(s, 2);
} else if (scenario === 'familyloan') {
  // a barista of 31 in debt; his mother helped once (a gift), then lent him money
  s = adult('Emre', 'Yıldız', 'male', 31, 'barista', 8);
  s.player.money = -1.4 * col(s);
  const c = makeCtx(s);
  const mom = c.h.newPerson({ age: 58, gender: 'female', lastName: 'Yıldız' });
  mom.firstName = 'Ayten';
  c.h.addRelation(mom, 'mother', 90);
  years(s, 1);
  const rel = s.player.relations.find((r) => r.personId === mom.id)!;
  for (let i = 0; i < 2; i++) {
    const text = askFamily(makeCtx(s), helperOf(makeCtx(s), { rel, person: mom }), true);
    makeCtx(s).h.log(text);
  }
} else if (scenario === 'business') {
  // a nurse of 38 with a small business on the side
  s = adult('Deniz', 'Çelik', 'female', 38, 'nurse', 12);
  s.player.money = 2 * col(s);
  doActivity(s, 'sb_start');
  if (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled && c.id !== 'no')!.id);
  settle(s);
  years(s, 3);
} else if (scenario === 'heir') {
  // the estate agent's case: Kemal (74) dies; Elif, a surgeon of 46, takes over (estate-shot-state.ts)
  s = newGame({ firstName: 'Kemal', lastName: 'Aydın', gender: 'male', countryId: 'tr', city: 'İzmir', seed: 11 }, profile);
  s.lang = lang;
  s.pending = null;
  s.player.birthYear = s.year - 74;
  s.player.money = 65_000;
  s.player.home = { name: 'Bahçeli ev', value: 240_000, owned: true, furniture: [], loan: newMortgage(30_000, 60, 'tr') };
  s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'house' } };
  const c = makeCtx(s);
  let heir = '';
  for (const [age, job, gender, name] of [[46, 'surgeon', 'female', 'Elif'], [43, 'teacher', 'male', 'Murat'], [38, 'barista', 'female', 'Zeynep']] as const) {
    const q = c.h.newPerson({ age, gender, lastName: 'Aydın' });
    q.firstName = name;
    q.jobId = job;
    c.h.addRelation(q, 'child', 80);
    if (name === 'Elif') heir = q.id;
  }
  s.player.deathCause = 'old age';
  finishLife(s);
  continueAsChild(s, heir);
  settle(s);
} else if (scenario === 'debt') {
  // a retail worker of 34, renting, lavish, with unsecured debt: interest charged and next year's estimate
  s = adult('Burak', 'Şahin', 'male', 34, 'retail', 21);
  s.player.money = -1.5 * col(s);
  (s.player.ext as { engine?: { lifestyle?: string } }).engine = { ...((s.player.ext as { engine?: object }).engine ?? {}), lifestyle: 'lavish' };
  years(s, 1);
} else throw new Error(`unknown scenario ${scenario}`);
s.pending = null;
process.stdout.write(JSON.stringify({ profile, game: s }));
