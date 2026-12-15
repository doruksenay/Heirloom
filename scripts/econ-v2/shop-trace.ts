import { ageUp, choose, doActivity, newGame, playerAge, setLifestyle } from '../../src/engine/game';
import { sideBiz } from '../../src/content/base/side-business';
import { createRng } from '../../src/engine/rng';
import { businessWorth } from '../../src/content/base/estate';
const seed = Number(process.argv[2] ?? 7000);
const s = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } });
const bot = createRng(seed);
setLifestyle(s, 'normal');
const settle = () => { let n = 0; while (s.pending && n++ < 8 && !s.dead) { const ids = s.pending.choices.filter((c) => !c.disabled).map((c) => c.id); const ev = s.pending.eventId; let pick = ev === 'base.job_board' ? 'none' : ev === 'base.sb_start' ? 'stall' : (ev === 'base.sb_losing' || ev === 'base.sb_close') ? 'keep' : bot.pick(ids); if (!ids.includes(pick)) pick = bot.pick(ids); choose(s, pick); } };
const run = (id: string) => { if (s.dead || s.pending) return; try { doActivity(s, id); } catch {} settle(); };
for (let y = 0; y < 100 && !s.dead; y++) {
  const age = playerAge(s);
  if (age >= 18) { if (s.player.jobId) run('quit'); if (!sideBiz(s.player)) run('sb_start'); const b = sideBiz(s.player); if (b && b.last > 0 && (b.books?.served ?? 1) >= 0.95) run('sb_grow'); run('sb_push'); }
  ageUp(s); settle();
  const b = sideBiz(s.player); const bud = (s.player.ext?.engine as any)?.budget;
  if (age >= 17 && age <= 70) console.log(age, 'money', Math.round(s.player.money * 40 / 1000) + 'K', b ? `L${b.level} rep${b.rep} mkt${b.market} last ${Math.round(b.last * 40 / 1000)}K loan ${Math.round((b.loan?.left ?? 0) * 40 / 1000)}K worth ${Math.round(businessWorth(s) * 40 / 1000)}K` : '-', 'sup', Math.round((bud?.support ?? 0) * 40 / 1000), 'cost', Math.round((bud?.cost ?? 0) * 40 / 1000), 'job', s.player.jobId ?? '');
}
