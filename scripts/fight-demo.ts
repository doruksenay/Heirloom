/**
 * Boxer pilot demo: plays one main fight through the real engine and prints what the player reads (the card, each
 * round, the result with its "why"), so two plans can be compared from the same start. Local only.
 *
 * Run: npx vite-node scripts/fight-demo.ts <seed> <plan|press|box|guard> [tr|en] [std|spar|cardio] [level 0-4] [style 0-2]
 *   plan  = follow the corner every round; press/box/guard = the same tactic every round.
 *   style = force the opponent profile (0 fast, 1 durable but slow, 2 heavy puncher).
 */
import { choose, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { fightOf, peekFight, RANKED } from '../src/content/base/fight-state';
import { cashStatements } from '../src/engine/cash-ledger';
import type { Lang } from '../src/engine/types';

const [seedArg, mode = 'plan', langArg = 'tr', prep = 'std', levelArg = '1', styleArg] = process.argv.slice(2);
const lang = (langArg === 'en' ? 'en' : 'tr') as Lang;
const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed: Number(seedArg ?? 7) }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
s.lang = lang;
s.year = s.player.birthYear + 26;
s.player.school = null;
s.player.stats.health = 85;
s.player.money = 400_000;
makeCtx(s).h.setJob('boxer');
s.player.jobLevel = Number(levelArg);
Object.assign(fightOf(s.player), { disc: 'boxing', skill: 58, talent: 90, next: s.year, w: 9, l: 1, ko: 5, rank: s.player.jobLevel === RANKED ? 3 : 0 });

openEvent(s, findEvent('base.job_fx_card')!.def);
if (styleArg !== undefined) {
  // re-open with the forced profile so the card text matches it
  const want = Number(styleArg);
  for (let i = 0; i < 40 && peekFight(s.player)!.bout!.opp.style !== want; i++) {
    delete fightOf(s.player).bout;
    s.pending = undefined;
    openEvent(s, findEvent('base.job_fx_card')!.def);
  }
}
const show = () => {
  const p = s.pending!;
  console.log(`\n## ${p.title}\n${p.body}`);
  console.log(p.choices.filter((c) => !c.disabled).map((c) => `  [${c.id}] ${c.label}`).join('\n'));
};
show();
const logFrom = s.player.log.length;
const money0 = s.player.money;
console.log(`\n> ${prep}`);
choose(s, prep === 'std' ? 'fight' : prep);
let guard = 0;
while (s.pending?.eventId === 'base.job_fx_round' && guard++ < 6) {
  show();
  const pick = mode === 'plan' ? peekFight(s.player)!.bout!.tip : mode;
  console.log(`> ${pick}`);
  choose(s, pick);
}
console.log('\n## Log');
for (const e of s.player.log.slice(logFrom)) console.log(`- ${e.text}`);
console.log(`\nMoney change: ${s.player.money - money0}`);
console.log(JSON.stringify(cashStatements(s)[0].rows));
