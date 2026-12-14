/**
 * Boxer pilot demo, part two: a boxer wins a title (real engine, camp built for the opponent, following the corner),
 * dies, a child carries on, and the heir is told the family's fight story. Prints what the player reads. Local only.
 * Run: npx vite-node scripts/fight-heir-demo.ts [tr|en] [learn|keep]
 */
import { ageUp, choose, continueAsChild, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { fightOf, peekFight, CHAMP, RANKED } from '../src/content/base/fight-state';
import type { GameState, Lang } from '../src/engine/types';

const lang = (process.argv[2] === 'en' ? 'en' : 'tr') as Lang;
const pick = process.argv[3] === 'keep' ? 'keep' : 'learn';
let s: GameState | undefined;
for (let seed = 1; seed < 80; seed++) {
  const g = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
  g.lang = lang;
  g.year = g.player.birthYear + 30;
  g.player.school = null;
  g.player.stats.health = 85;
  g.player.money = 400_000;
  makeCtx(g).h.setJob('boxer');
  g.player.jobLevel = RANKED;
  Object.assign(fightOf(g.player), { disc: 'boxing', skill: 84, talent: 92, next: g.year, w: 18, l: 2, ko: 11, rank: 2 });
  const from = g.player.log.length;
  openEvent(g, findEvent('base.job_fx_card')!.def);
  const card = `## ${g.pending!.title}\n${g.pending!.body}`;
  choose(g, 'spar');
  let guard = 0;
  while (g.pending?.eventId === 'base.job_fx_round' && guard++ < 6) choose(g, peekFight(g.player)!.bout!.tip);
  if (g.player.jobLevel !== CHAMP) continue;
  console.log(`(seed ${seed})\n${card}\n`);
  for (const e of g.player.log.slice(from)) console.log(`- ${e.text}`);
  s = g;
  break;
}
if (!s) throw new Error('no title win');
const c = makeCtx(s);
const kid = c.h.newPerson({ age: 4, lastName: s.player.lastName });
c.h.addRelation(kid, 'child', 80);
finishLife(s);
continueAsChild(s, kid.id);
console.log(`\n# Varis: ${s.player.firstName}, ${s.year - s.player.birthYear} yaşında`);
for (const e of s.player.log.slice(-3)) console.log(`- ${e.text}`);
for (let y = 0; y < 12; y++) {
  ageUp(s);
  let guard = 0;
  while (s.pending && guard++ < 6) {
    if (s.pending.eventId === 'base.fx_family_story') {
      console.log(`\n## (${s.year - s.player.birthYear} yaş) ${s.pending.title}\n${s.pending.body}`);
      console.log(s.pending.choices.map((x) => `  [${x.id}] ${x.label}`).join('\n'));
      choose(s, pick);
      console.log(`> ${pick}\n- ${s.player.log[s.player.log.length - 1].text}`);
      const h = s.dynasty.heirlooms.find((x) => /kemer|belt/i.test(x.name));
      if (h) console.log(`\nYadigâr: ${h.name}: ${h.story.join(' ')}`);
      process.exit(0);
    }
    choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
  }
}
