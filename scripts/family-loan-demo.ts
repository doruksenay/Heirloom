// Family-loan pilot: plays the optional start on a fixed seed down one first decision and one heir decision, and
// prints the log, the money and the cash statements. `npx vite-node scripts/family-loan-demo.ts <seed> lend|refuse <heirChoice> [tr|en]`
import { ageUp, canPassTorch, choose, continueAsChild, newGame, passTorch, torchHeirs } from '../src/engine/game';
import { cashStatements } from '../src/engine/cash-ledger';
import type { GameState } from '../src/engine/types';

export function playPilot(seed: number, first: 'lend' | 'refuse', heir: string, lang: 'tr' | 'en' = 'tr', heirYears = 3) {
  const s: GameState = newGame(
    { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed, scenario: 'family_loan' },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  const steps: string[] = [];
  const answer = (prefer?: string) => {
    let g = 0;
    while (s.pending && g++ < 8) {
      const open = s.pending.choices.filter((c) => !c.disabled);
      const pick = open.find((c) => c.id === prefer) ?? open[0];
      steps.push(`${s.pending.eventId}:${pick.id}`);
      choose(s, pick.id);
    }
  };
  answer(first);
  let guard = 0;
  while (!canPassTorch(s) && !s.dead && guard++ < 6) {
    ageUp(s);
    answer();
  }
  if (!s.dead) passTorch(s, torchHeirs(s)[0].person.id);
  const heirId = s.dead!.heirId ?? torchHeirs(s)[0]?.person.id;
  continueAsChild(s, heirId!);
  const summary = s.pending ? { title: s.pending.title, body: s.pending.body, choices: s.pending.choices.map((c) => c.id) } : null;
  answer(heir);
  for (let y = 0; y < heirYears && !s.dead; y++) {
    ageUp(s);
    answer();
  }
  return { s, steps, summary };
}

if (process.argv[2]) {
  const { s, steps, summary } = playPilot(Number(process.argv[2]), process.argv[3] as 'lend', process.argv[4], (process.argv[5] as 'tr') ?? 'tr');
  console.log('steps', steps);
  console.log('summary', JSON.stringify(summary, null, 1));
  for (const l of s.player.log) console.log(l.year, l.age, l.text);
  for (const st of cashStatements(s)) console.log(st.year, st.opening, st.closing, st.rows.map((r) => `${r.key}:${r.amount}`).join(' '));
  const q = Object.values(s.people).find((x) => x.familyLoan);
  console.log('borrower', q?.firstName, JSON.stringify(q?.siblingBusiness), JSON.stringify(q?.familyLoan));
  console.log('rels', s.player.relations.map((r) => `${r.kind}:${s.people[r.personId]?.firstName}:${r.closeness}`).join(' '));
}
