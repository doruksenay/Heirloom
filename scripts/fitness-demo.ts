// Fitness pilot demo: two lives from the same start, one trains regularly, one does not. Prints what each saw.
// npx vite-node scripts/fitness-demo.ts [seed] [tr|en] [us|tr]
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { allJobs, packPanels } from '../src/content/registry';
import { hireChance } from '../src/content/base/job-board';
import { conditioning, peekFitness, physicalEdge } from '../src/content/base/fitness-state';
import type { GameState, Profile } from '../src/engine/types';

const seed = Number(process.argv[2] ?? 7);
const lang = (process.argv[3] ?? 'tr') as 'tr' | 'en';
const country = process.argv[4] ?? 'us';
const profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } } as unknown as Profile;

function start(): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: process.argv[4] ?? 'us', city: (process.argv[4] ?? 'us') === 'tr' ? 'İstanbul' : 'Chicago', seed }, profile);
  s.lang = lang;
  s.player.birthYear = s.year - 19;
  s.player.stats.health = 70;
  s.player.stats.smarts = 60;
  s.player.education = 'highschool';
  s.player.school = null;
  s.player.money = 200_000;
  s.pending = null;
  return s;
}
function settle(s: GameState) {
  for (let i = 0; i < 6 && s.pending; i++) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
}
const age = (s: GameState) => s.year - s.player.birthYear;
const last = (s: GameState) => s.player.log[s.player.log.length - 1]?.text;

function life(name: string, plan: (s: GameState, y: number) => void) {
  const s = start();
  console.log(`\n=== ${name} ===`);
  for (let y = 0; y < 7; y++) {
    const logAt = s.player.log.length;
    plan(s, y);
    const mine = s.player.log.slice(logAt).map((l) => l.text).filter((t) => /Kondisyon|Conditioning|Yorgunluk|Fatigue|üyelik|membership|kas|muscle/.test(t));
    const k = conditioning(s.player, s.year);
    console.log(`yaş ${age(s)}: kondisyon ${Math.round(k.value)}, yorgunluk ${k.fatigue}, ${k.regular ? 'düzenli' : '-'}${k.injured ? ', sakat: ' + k.injured : ''}`);
    for (const t of mine) console.log('   · ' + t);
    ageUp(s);
    settle(s);
    s.player.jailYears = 0;
    s.player.money = Math.max(s.player.money, 200_000);
  }
  const k = conditioning(s.player, s.year);
  const ff = allJobs(s.enabledPacks).find((j) => j.id === 'firefighter')!;
  console.log(`yaş ${age(s)}: kondisyon ${Math.round(k.value)}, hazır olma ${k.readiness}, itfaiye alım şansı %${Math.round(hireChance(makeCtx(s), ff) * 100)} (bunun fiziki test payı ${Math.round(physicalEdge(s.player, s.year) * 100)} puan)`);
  doActivity(s, 'fit_race');
  console.log('   koşu: ' + s.pending?.body);
  choose(s, 'even');
  console.log('   sonuç: ' + last(s));
  const st = cashStatements(s)[0];
  console.log('   bu yılın ekstresi (Etkinlikler): ' + st.rows.filter((r) => r.key === 'activity').map((r) => `${r.label} ${r.amount}`).join(', '));
  const f = peekFitness(s.player);
  console.log(`   spora harcanan ${f?.spent ?? 0}, kazanılan ${f?.won ?? 0}`);
  const card = packPanels(s).find((p) => p.group === 'Mind & Body');
  console.log('   kart: ' + card?.rows.map((r) => `${r.label}: ${r.value}`).join(' | '));
}

life('Düzenli: her yıl 2 salon + 2 ev, 4. yıl yoğun, 5. yıl dinlenme', (s, y) => {
  for (const id of ['gym', 'gym', 'fit_home', 'fit_home']) {
    doActivity(s, id);
    if (s.pending) choose(s, s.pending.choices[s.pending.choices.length - 1].id);
  }
  if (y === 3) {
    doActivity(s, 'fit_hard');
    choose(s, 'push');
  }
  if (y === 4) doActivity(s, 'fit_rest');
});
life('Hareketsiz: hiç spor yok', () => {});
life('Aşırı yüklenen: her yıl ev + 3 kez yoğun denemesi, dinlenme yok', (s) => {
  doActivity(s, 'fit_home');
  doActivity(s, 'fit_home');
  doActivity(s, 'fit_hard');
  if (s.pending) choose(s, 'push');
});
