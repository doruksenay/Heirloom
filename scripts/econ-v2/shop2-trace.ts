/**
 * Shopkeeping round 2: one life from a head baker's fork, year by year (the cards). Run:
 * npx vite-node scripts/econ-v2/shop2-trace.ts [seed=7] [mode=open|buy|partner|stay] [years=12]
 */
import { ageUp, choose, doActivity, newGame } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { sideBiz } from '../../src/content/base/side-business';
import type { GameState } from '../../src/engine/types';

const seed = Number(process.argv[2] ?? 7);
const mode = process.argv[3] ?? 'open';
const years = Number(process.argv[4] ?? 12);
const s: GameState = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
s.player.birthYear = s.year - 38;
s.player.school = null;
s.player.education = 'primary';
s.player.stats = { ...s.player.stats, health: 90, smarts: 60, happiness: 70 };
makeCtx(s).h.setJob('baker');
s.player.jobLevel = 3;
s.player.jobYears = 8;
(s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
s.player.money = 50000; // ₺2.000.000
s.pending = null;
const TL = (n: number) => `₺${Math.round(n * 40).toLocaleString('tr-TR')}`;
const settle = () => {
  for (let i = 0; i < 20 && s.pending; i++) {
    const id = s.pending.eventId;
    const ch = s.pending.choices.filter((c) => !c.disabled);
    const pick = id === 'base.shop_choice' ? ch.find((c) => c.id === mode) ?? ch.find((c) => c.id === 'stay')! : id === 'base.sb_gap' ? ch.find((c) => c.id === 'savings') ?? ch.find((c) => c.id === 'loan') ?? ch.find((c) => c.id === 'wait')! : ch[0];
    choose(s, pick.id);
  }
};
doActivity(s, 'career_own_shop');
settle();
console.log('after fork:', s.player.jobTitle, 'money', TL(s.player.money), JSON.stringify(sideBiz(s.player)));
for (let y = 0; y < years; y++) {
  const before = s.log?.length ?? 0;
  ageUp(s);
  settle();
  const b = sideBiz(s.player);
  const lines = s.player.log.filter((l) => l.year === s.year && /Kasa|kasa|Fırın|fırın|açık|alacak/.test(l.text)).map((l) => l.text);
  console.log(s.year, s.player.jobTitle, 'money', TL(s.player.money), b ? `till ${TL(b.cash ?? 0)} rep ${b.rep} last ${TL(b.last)}` : 'no biz', '\n   ', lines.join('\n    '));
  void before;
}
