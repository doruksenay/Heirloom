// Living NPC households demo: a new family on a fixed seed, played with no help to the neighbours, down to the
// heir's decision that comes from the founder's answer. Prints the households, their history, the decisions with
// where they came from, and the life-log lines about them.
// `npx vite-node scripts/households-demo.ts <seed> lend|gift|refuse <heirChoice> [tr|en] [generations] [terms|talk|pass]`
import { ageUp, canPassTorch, choose, continueAsChild, heirs, newGame, passTorch, torchHeirs } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { albumHouseholds, bandWord, decisionLine, entryLine, householdLabel, originLine } from '../src/content/base/households';
import { hhPerson, livingMembers } from '../src/engine/households';
import { albumMemoryLine } from '../src/content/base/family-memory';
import { ageOf } from '../src/engine/context';

export function playHouseholds(seed: number, first: string, heir: string, lang: 'tr' | 'en' = 'tr', gens = 2, opts: { reload?: (s: GameState) => GameState; onGen?: (s: GameState) => void; memory?: string } = {}) {
  let s: GameState = newGame(
    { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  const steps: string[] = [];
  const prompts: { year: number; title: string; body: string; choices: string[] }[] = [];
  const answer = () => {
    let g = 0;
    while (s.pending && g++ < 8) {
      const ev = s.pending.eventId;
      const open = s.pending.choices.filter((c) => !c.disabled);
      const want = ev === 'base.hh_ask' ? first : ev === 'base.hh_heir' ? heir : ev === 'base.hh_memory' ? opts.memory ?? 'talk' : undefined;
      const pick = (want && open.find((c) => c.id === want)) || open[0];
      if (ev.startsWith('base.hh_')) {
        prompts.push({ year: s.year, title: s.pending.title, body: s.pending.body, choices: s.pending.choices.map((c) => c.id) });
        steps.push(`${s.year} ${ev}:${pick.id}`);
      }
      choose(s, pick.id);
    }
  };
  for (let gen = 1; gen <= gens; gen++) {
    let guard = 0;
    while (!s.dead && !(canPassTorch(s) && s.year - s.player.birthYear >= 66) && guard++ < 120) {
      ageUp(s);
      answer();
    }
    if (gen === gens) break;
    if (!s.dead) {
      const h = torchHeirs(s)[0];
      if (!h) break;
      passTorch(s, h.person.id);
    }
    const heirId = s.dead!.heirId ?? heirs(s)[0]?.id;
    if (!heirId) break;
    continueAsChild(s, heirId);
    // the hand-over is where a player most likely closes the app: save and load the family here
    if (opts.reload) s = opts.reload(s);
    answer();
    opts.onGen?.(s);
  }
  return { s, steps, prompts };
}

export function printHouseholds(s: GameState, lang: 'tr' | 'en') {
  for (const hh of albumHouseholds(s)) {
    const living = livingMembers(s, hh).map((q) => `${q.firstName} ${ageOf(s, q)}`).join(', ');
    console.log(`\n== ${hh.name} [${hh.kind}${hh.far ? ', far' : ''}${hh.archived ? ', archived' : ''}] ${householdLabel(s, hh, lang)} · ${bandWord(lang, hh.band)} · bond ${hh.bond}`);
    console.log(`   living: ${living || '-'}`);
    if (hh.claim) console.log(`   claim: ${JSON.stringify(hh.claim)}`);
    for (const d of hh.decisions) {
      console.log(`   * ${d.y} ${decisionLine(s, hh, d, lang)}`);
      const o = originLine(s, hh, d, lang);
      if (o) console.log(`     ↳ ${o}`);
    }
    const mem = albumMemoryLine(s, hh, lang);
    if (mem) console.log(`   ~ ${mem}`);
    for (const e of hh.log) console.log(`   - ${e.y} ${entryLine(s, hh, e, lang)}`);
  }
}

if (process.argv[2]) {
  const lang = (process.argv[5] as 'tr') ?? 'tr';
  const { s, steps, prompts } = playHouseholds(Number(process.argv[2]), process.argv[3] ?? 'lend', process.argv[4] ?? 'extend', lang, Number(process.argv[6] ?? 2), { memory: process.argv[7] });
  console.log('family', s.dynasty.familyName, 'gen', s.dynasty.generation, 'year', s.year, 'player', s.player.firstName, ageOf(s, s.player));
  console.log('steps', steps);
  for (const p of prompts) console.log(`\n# ${p.year} ${p.title}\n${p.body}\n[${p.choices.join(' / ')}]`);
  printHouseholds(s, lang);
  console.log('\n-- life log lines about households:');
  for (const l of s.player.log) if (/haber|News from|Kapı|neighbour|borç verdin|lent/i.test(l.text)) console.log(l.year, l.age, l.text);
  const kid = s.player.relations.filter((r) => r.kind === 'friend').map((r) => `${hhPerson(s, r.personId)?.firstName}:${r.closeness}`);
  console.log('heir friends', kid.join(' '));
}
