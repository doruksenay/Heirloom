/**
 * Fitness pilot UI shots: a real save (engine newGame + real activities) for scripts/fitness-shots.cjs.
 * usage: npx vite-node scripts/fitness-shot-state.ts <card|hard|race|old> [tr|en] > state.json
 * card: six regular years behind her, this year's activities still open. hard: tired, the hard-session card open.
 * race: the race card open. old: an older save with no fitness record at all.
 */
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import type { GameState, Profile } from '../src/engine/types';
import { peekFitness } from '../src/content/base/fitness-state';

const [mode = 'card', lang = 'tr'] = process.argv.slice(2);
const profile: Profile = {
  entitlements: [],
  settings: { themeId: 'evening', language: lang as 'tr' | 'en', adultContent: false, sound: false, analytics: false },
  introSeen: true,
  playtestNoticeSeen: true,
  tips: [],
};
const s: GameState = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 7 }, profile);
s.lang = lang as 'tr' | 'en';
s.player.birthYear = s.year - 20;
s.player.school = null;
s.player.education = 'highschool';
s.player.stats.health = 72;
s.pending = null;
const settle = () => {
  for (let i = 0; i < 6 && s.pending; i++) choose(s, s.pending.choices[s.pending.choices.length - 1].id);
};
if (mode !== 'old') {
  for (let y = 0; y < 6; y++) {
    s.player.money = Math.max(s.player.money, 60_000);
    for (const id of ['gym', 'gym', 'fit_home', 'fit_home']) {
      doActivity(s, id);
      settle();
    }
    ageUp(s);
    settle();
    s.player.jailYears = 0;
  }
}
s.player.money = Math.max(s.player.money, 60_000);
if (mode === 'hard') {
  doActivity(s, 'fit_home');
  doActivity(s, 'fit_home');
  peekFitness(s.player)!.load = 6;
  doActivity(s, 'fit_hard');
}
if (mode === 'race') doActivity(s, 'fit_race');
process.stdout.write(JSON.stringify({ profile, game: s }));
