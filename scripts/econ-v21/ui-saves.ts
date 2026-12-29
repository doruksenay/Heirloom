/**
 * Economy V2.1 · interface (P2): engine-made saves for the browser checks (scripts in the report's araclar/). Each file is
 * { profile, game } as scripts/econ-v2/shop2-demo.ts writes them, played with the real engine and checked by save-guard.
 *
 * usage: npx vite-node scripts/econ-v21/ui-saves.ts <out-dir> [tr|en]
 *  6-devir-genc-varis  Ayşe (67) can pass the torch; her son Can is 20 and his working life is not settled yet
 *                      (growUpHeirs starts at 22): the sheet must show the job he will have.
 *  7-kredi-yok         A barista of 30 with savings for a down payment but not the income for any mortgage: the listings.
 *  8-asgari-isletme    A bakery owner with no savings whose business pays home less than the household needs, played 6
 *                      years: the "bare minimum" line and how often it comes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ageUp, choose, doActivity, newGame } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { houseState } from '../../src/engine/home';
import { getCountry } from '../../src/engine/world';
import { checkGame } from '../../src/platform/save-guard';
import { sideBiz, type SideExt } from '../../src/content/base/side-business';
import type { GameState, Lang, Profile } from '../../src/engine/types';

const dir = process.argv[2] ?? '/tmp/v21-saves';
const lang = (process.argv[3] ?? 'tr') as Lang;
mkdirSync(dir, { recursive: true });
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', language: lang, adultContent: false, sound: false, analytics: false }, introSeen: true, playtestNoticeSeen: true, tips: ['continue', 'gen2', 'age_up', 'activities', 'heirlooms', 'torch'] };
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
const settle = (s: GameState) => {
  for (let i = 0; i < 30 && s.pending; i++) choose(s, s.pending.choices.find((c) => c.id === 'wait' || c.id === 'stay' || c.id === 'keep' || !c.disabled)!.id);
};
function adult(first: string, gender: 'male' | 'female', age: number, seed: number): GameState {
  const s = newGame({ firstName: first, lastName: 'Demir', gender, countryId: 'tr', city: 'Mersin', seed }, profile);
  s.lang = lang;
  s.pending = null;
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'highschool';
  p.home = { name: 'Daire', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  return s;
}
function save(name: string, s: GameState): void {
  const g = JSON.parse(JSON.stringify(s));
  const r = checkGame(g);
  if (!r.ok) throw new Error(`${name}: save-guard refused the save: ${JSON.stringify(r)}`);
  writeFileSync(`${dir}/${name}-${lang}.json`, JSON.stringify({ profile, game: g }));
  console.log(name, 'pending', s.pending?.eventId ?? '-', 'money ₺', Math.round(s.player.money * 40));
}

// 6 · pass the torch to a 20-year-old whose job is not settled yet
{
  const s = adult('Ayşe', 'female', 67, 601);
  s.player.money = 3 * col(s);
  const c = makeCtx(s);
  for (const [age, gender, name, job] of [[20, 'male', 'Can', undefined], [41, 'female', 'Elif', 'teacher']] as const) {
    const q = c.h.newPerson({ age, gender, lastName: 'Demir' });
    q.firstName = name;
    q.stats = { ...q.stats, smarts: 55 };
    delete q.jobId;
    delete q.education;
    if (job) {
      q.jobId = job;
      q.education = 'university';
    }
    c.h.addRelation(q, 'child', 80);
  }
  save('6-devir-genc-varis', s);
}
// 7 · the listings without a mortgage offer: 7 a jobless 30-year-old with savings for the down payment (no income a bank
// counts), 7b a barista without the fifth of the price down
for (const [name, job, money] of [['7-kredi-yok', null, 1.1], ['7b-kredi-pesinat', 'barista', 0.7]] as const) {
  const s = adult('Mert', 'male', 30, 701);
  if (job) {
    makeCtx(s).h.setJob(job);
    s.player.jobYears = 3;
  } else s.player.jobId = null;
  s.player.money = money * col(s);
  doActivity(s, 'home_search');
  save(name, s);
}
// 8 · a bakery that pays home less than the household needs, six years
{
  const s = adult('Ali', 'male', 40, 801);
  makeCtx(s).h.setJob('baker');
  s.player.jobLevel = 3;
  s.player.jobYears = 8;
  (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
  s.player.money = 50_000;
  doActivity(s, 'career_own_shop');
  choose(s, 'open');
  s.player.money = 0;
  const b = sideBiz(s.player)!;
  Object.assign(b, { rep: 40, market: 0.85, cash: 0, since: s.year } satisfies Partial<SideExt>);
  for (let i = 0; i < 6; i++) {
    s.player.actionsThisYear = {};
    ageUp(s);
    settle(s);
  }
  s.pending = null;
  save('8-asgari-isletme', s);
}
