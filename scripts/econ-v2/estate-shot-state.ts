/**
 * Econ v2 (inheritance): a real save at the heir pick, for the settlement screenshots (scripts/econ-v2/estate-shots.cjs).
 * A 74-year-old Turkish father dies with savings, the family home (with a loan) and a car; three adult children: a
 * surgeon of 46 (the heir in the shots), a teacher and a barista. Built with the real engine (newGame, finishLife).
 * usage: npx vite-node scripts/econ-v2/estate-shot-state.ts [tr|en] > state.json
 */
import { finishLife, newGame } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { newMortgage } from '../../src/engine/economy';
import type { GameState, Profile } from '../../src/engine/types';

const lang = (process.argv[2] ?? 'tr') as 'tr' | 'en';
const profile: Profile = {
  entitlements: [],
  settings: { themeId: 'evening', language: lang, adultContent: false, sound: false, analytics: false },
  introSeen: true,
  playtestNoticeSeen: true,
  tips: ['continue'],
};
const s: GameState = newGame({ firstName: 'Kemal', lastName: 'Aydın', gender: 'male', countryId: 'tr', city: 'İzmir', seed: 11 }, profile);
s.lang = lang;
s.pending = null;
s.player.birthYear = s.year - 74;
// ₺ = game money × 40 at the TR scale: ₺2.6M cash, a ₺9.6M house with ₺1.2M still owed
s.player.money = 65_000;
s.player.home = { name: 'Bahçeli ev', value: 240_000, owned: true, furniture: [], loan: newMortgage(30_000, 60, 'tr') };
s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'house' } };
const c = makeCtx(s);
const kids: [number, string, 'male' | 'female', string][] = [[46, 'surgeon', 'female', 'Elif'], [43, 'teacher', 'male', 'Murat'], [38, 'barista', 'female', 'Zeynep']];
for (const [age, job, gender, name] of kids) {
  const q = c.h.newPerson({ age, gender, lastName: 'Aydın' });
  q.firstName = name;
  q.jobId = job;
  c.h.addRelation(q, 'child', 80);
}
s.player.deathCause = 'old age';
finishLife(s);
process.stdout.write(JSON.stringify({ profile, game: s }));
