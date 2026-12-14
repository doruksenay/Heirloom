// Families remember each other (task 04-AILELER, branch pilot/family-memory): one family on a fixed seed where ONLY the
// first answer to a household's request changes (lend / gift / refuse); every later request gets `later`, the heir's
// question gets the first open of HEIR_PICKS, the memory meeting gets `meet`. Prints the two-generation story: the
// first request, the heir's question, the meeting (base.hh_memory), the album's memory line and the ledger rows.
// `npx vite-node scripts/family-memory-demo.ts <seed> lend|gift|refuse [later=refuse] [terms|talk|pass] [tr|en]`
import { ageUp, canPassTorch, choose, continueAsChild, heirs, newGame, passTorch, torchHeirs } from '../src/engine/game';
import { cashStatements } from '../src/engine/cash-ledger';
import type { GameState } from '../src/engine/types';
import { albumMemoryLine } from '../src/content/base/family-memory';
import { decisionLine, originLine } from '../src/content/base/households';
import { familyMemory } from '../src/engine/family-memory';

/** The heir's answer, by what is open: ease a loan, keep the distance, let a gift stay a gift, decline a new loan. */
export const HEIR_PICKS = ['extend', 'distance', 'decline', 'refuse2'];

export interface Beat { year: number; event: string; pick: string; title: string; body: string; result: string }

export function playMemory(seed: number, first: string, later = 'refuse', meet = 'talk', lang: 'tr' | 'en' = 'tr', opts: { reload?: (s: GameState) => GameState; stopAt?: string; picks?: Record<string, string> } = {}) {
  let s: GameState = newGame(
    { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  const beats: Beat[] = [];
  let asked = 0;
  let firstHh: string | undefined;
  let stopped = false;
  const answer = () => {
    let g = 0;
    while (s.pending && g++ < 8) {
      const ev = s.pending.eventId;
      if (opts.stopAt === ev) {
        stopped = true;
        return;
      }
      const open = s.pending.choices.filter((c) => !c.disabled);
      let want: string | undefined;
      if (ev === 'base.hh_ask') want = asked++ === 0 ? first : later;
      else if (ev === 'base.hh_heir') want = HEIR_PICKS.find((id) => open.some((c) => c.id === id));
      else if (ev === 'base.hh_memory') want = meet;
      else if (opts.picks?.[ev]) want = opts.picks[ev];
      const pick = (want && open.find((c) => c.id === want)) || open[0];
      const title = s.pending.title;
      const body = s.pending.body;
      const vars = s.pending.vars as Record<string, unknown> | undefined;
      if (ev === 'base.hh_ask' && asked === 1) firstHh = String(vars?.hh ?? '');
      const year = s.year;
      choose(s, pick.id);
      if (ev.startsWith('base.hh_') || ev.startsWith('base.pt_')) beats.push({ year, event: ev, pick: pick.id, title, body, result: s.player.log[s.player.log.length - 1]?.text ?? '' });
    }
  };
  for (let gen = 1; gen <= 2; gen++) {
    let guard = 0;
    while (!s.dead && !(canPassTorch(s) && s.year - s.player.birthYear >= 66) && guard++ < 120) {
      ageUp(s);
      answer();
      if (stopped) return { s, beats, firstHh };
    }
    if (gen === 2) break;
    if (!s.dead) {
      const h = torchHeirs(s)[0];
      if (!h) break;
      passTorch(s, h.person.id);
    }
    const heirId = s.dead!.heirId ?? heirs(s)[0]?.id;
    if (!heirId) break;
    continueAsChild(s, heirId);
    if (opts.reload) s = opts.reload(s);
    answer();
    if (stopped) return { s, beats, firstHh };
  }
  return { s, beats, firstHh };
}

// run as a script, not when another demo imports playMemory (scripts/demo-library.ts)
if (process.argv[2] && !(globalThis as { __demoLibrary?: boolean }).__demoLibrary) {
  const [seed, first, later, meet, lang] = [Number(process.argv[2]), process.argv[3] ?? 'refuse', process.argv[4] ?? 'refuse', process.argv[5] ?? 'talk', (process.argv[6] ?? 'tr') as 'tr' | 'en'];
  const { s, beats, firstHh } = playMemory(seed, first, later, meet, lang);
  console.log(`seed ${seed} first=${first} later=${later} meet=${meet} · ${s.dynasty.familyName} gen ${s.dynasty.generation} · player ${s.player.firstName} · first household ${firstHh}`);
  for (const b of beats) console.log(`\n# ${b.year} ${b.event} → ${b.pick}\n${b.title}\n${b.body}\n→ ${b.result}`);
  const hh = s.households?.list.find((h) => h.id === firstHh);
  if (hh) {
    console.log(`\n== album: ${hh.name} (${hh.kind})`);
    for (const d of hh.decisions) {
      console.log(`   * ${d.y} ${decisionLine(s, hh, d, lang)}`);
      const o = originLine(s, hh, d, lang);
      if (o) console.log(`     ↳ ${o}`);
    }
    console.log(`   ~ ${albumMemoryLine(s, hh, lang) ?? '(no memory line)'}`);
    const m = familyMemory(s, hh);
    console.log(`   memory: outcome=${m.outcome} inherited=${m.inherited} repaired=${m.repaired} bond=${hh.bond}`);
  }
  const rows = cashStatements(s).flatMap((st) => st.rows.filter((r) => r.key === 'familyLoanOut' || r.key === 'familyLoanIn' || r.key === 'family').map((r) => `${st.year} ${r.key} ${r.amount}`));
  console.log(`\nledger (heir's last 12 years, family rows): ${rows.join(' | ') || '-'}`);
}
