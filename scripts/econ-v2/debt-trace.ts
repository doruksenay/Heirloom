// quick trace: young adult money years (Begüm case)
import { ageUp, choose, newGame, playerAge } from '../../src/engine/game';
import { currentTier } from '../../src/engine/home';
const free = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } } as any;
const seeds = (process.argv[2] ?? '1-20').split('-').map(Number);
for (let seed = seeds[0]; seed <= seeds[1]; seed++) {
  const s = newGame({ firstName: 'Begüm', lastName: 'Koç', gender: 'female', countryId: 'tr', city: 'Ankara', seed }, free);
  const out: string[] = [];
  for (let y = 0; y < 30 && !s.dead; y++) {
    const a = playerAge(s);
    if (a >= 17 && a <= 26) {
      const b = (s.player.ext as any)?.engine?.budget;
      out.push(`${a}:${Math.round(s.player.money * 40 / 1000)}K ${currentTier(s.player)}${s.player.home.owned ? '/own' : ''} ${s.player.school ?? '-'} ${s.player.jobId ?? '-'} cost${b ? Math.round(b.cost * 40 / 1000) : ''}`);
    }
    ageUp(s);
    let n = 0;
    while (s.pending && n++ < 8) {
      const ch = s.pending.choices.filter((c) => !c.disabled);
      const pick = ch.find((c) => c.id === 'uni') ?? ch[0];
      out.push(`  [${s.pending.eventId}->${pick.id}]`);
      choose(s, pick.id);
    }
  }
  console.log(`seed ${seed}\n ` + out.filter((l) => !l.startsWith('  [') || /uni|yurt|debt|home|move|bail/.test(l)).join('\n '));
}
