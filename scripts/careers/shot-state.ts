/**
 * Career art UI shots: builds a real save (engine newGame) with the player in a given job, for scripts/careers/shots.cjs.
 * usage: npx vite-node scripts/careers/shot-state.ts <jobId> [lang] > state.json
 */
import { newGame } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import type { Profile } from '../../src/engine/types';

const [jobId = 'doctor', lang = 'tr', mode = 'life'] = process.argv.slice(2);
// mode 'board': no job yet, so every job (the pilot ones included) is on the board, open or locked
const profile: Profile = {
  entitlements: [],
  settings: { themeId: 'evening', language: lang as 'tr' | 'en', adultContent: false, sound: false, analytics: false },
  introSeen: true,
  playtestNoticeSeen: true,
  tips: [],
};
const s = newGame({ firstName: 'Ayla', lastName: 'Demir', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 7 }, profile);
s.player.birthYear = s.year - 31;
s.player.school = null;
s.player.education = 'university' as never;
s.player.stats.smarts = 80;
s.player.stats.health = 80;
s.pending = null;
const c = makeCtx(s);
if (mode !== 'board') {
  c.h.setJob(jobId);
  c.h.promote();
}
s.player.jobYears = 3;
process.stdout.write(JSON.stringify({ profile, game: s }));
