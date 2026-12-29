// Family memory → shop offer bridge (Tur 3, task 04, branch pilot/family-shop-bridge). One family on a fixed seed: the
// founder's answer to a household's request (`first`), the heir's memory meeting answered `meet`, then the written
// terms (base.pt_terms) answered `sign` (join | minor | no). Last arg `off` turns the bridge off.
// Prints the story, the album lines, the shop's books and the ledger rows the shop booked.
// Every later request gets the same answer as the first.
// `npx vite-node scripts/family-shop-bridge-demo.ts <seed> lend|gift|refuse [terms|talk|pass] [join|minor|no] [tr|en] [off]`
import './demo-library';
import '../src/engine/game'; // the game (and the content registry) loads first: content modules import each other
import { cashStatements } from '../src/engine/cash-ledger';
import { albumMemoryLine } from '../src/content/base/family-memory';
import { decisionLine } from '../src/content/base/households';
import { FAMILY_SHOP_BRIDGE } from '../src/engine/family-shop-bridge';
import { MEETING_MIX } from '../src/engine/family-memory';
import { partnershipsOf, playerShare } from '../src/engine/partnership';
import { playMemory } from './family-memory-demo';

export function playBridge(seed: number, first: string, meet: string, sign: string, lang: 'tr' | 'en', on = true, opts: { stopAt?: string; later?: string } = {}) {
  const was = FAMILY_SHOP_BRIDGE.on;
  const mix = { ...MEETING_MIX };
  FAMILY_SHOP_BRIDGE.on = on;
  // the bridge is about the business kind of meeting: this demo makes every meeting that kind (the mix: family-meet-mix.ts)
  Object.assign(MEETING_MIX, { none: 0, business: 100, reminder: 0, social: 0, career: 0, romance: 0, feud: 0 });
  try {
    // the neighbour's own offer (base.pt_offer) and the shop's later questions get the first open choice except "no"
    // every later request of the founder gets the same answer as the first (one way of being a neighbour)
    return playMemory(seed, first, opts.later ?? first, meet, lang, { stopAt: opts.stopAt, picks: { 'base.pt_terms': sign, 'base.pt_offer': 'no', 'base.pt_call': 'pay', 'base.pt_out': 'buyout' } });
  } finally {
    FAMILY_SHOP_BRIDGE.on = was;
    Object.assign(MEETING_MIX, mix);
  }
}

if (process.argv[2] && !process.env.VITEST) {
  const [seed, first, meet, sign, lang, off] = [Number(process.argv[2]), process.argv[3] ?? 'refuse', process.argv[4] ?? 'terms', process.argv[5] ?? 'join', (process.argv[6] ?? 'tr') as 'tr' | 'en', process.argv[7] === 'off'];
  const { s, beats, firstHh } = playBridge(seed, first, meet, sign, lang, !off);
  console.log(`seed ${seed} first=${first} meet=${meet} sign=${sign} bridge=${off ? 'off' : 'on'} · ${s.dynasty.familyName} gen ${s.dynasty.generation} · player ${s.player.firstName}`);
  for (const b of beats) console.log(`\n# ${b.year} ${b.event} → ${b.pick}\n${b.title}\n${b.body}\n→ ${b.result}`);
  const hh = s.households?.list.find((h) => h.id === firstHh);
  if (hh) {
    console.log(`\n== album: ${hh.name}`);
    for (const d of hh.decisions) console.log(`   * ${d.y} ${decisionLine(s, hh, d, lang)}`);
    console.log(`   ~ ${albumMemoryLine(s, hh, lang) ?? '(no memory line)'}`);
  }
  for (const pt of partnershipsOf(s)) {
    console.log(`\n== shop ${pt.id} offer=${pt.offerId ?? '-'} trade=${pt.trade} since ${pt.since} holder ${pt.holderName} partner ${pt.partnerName} put ${pt.playerPut}/${pt.partnerPut} share ${playerShare(pt)}% state ${pt.state}`);
    for (const e of pt.book) console.log(`   ${e.y} open=${e.open ?? '-'} result=${e.result} toPlayer=${e.toPlayer} toPartner=${e.toPartner} till=${e.till}${e.ev ? ' ' + e.ev : ''}`);
  }
  const rows = cashStatements(s).flatMap((st) => st.rows.filter((r) => r.key.startsWith('company')).map((r) => `${st.year} ${r.key} ${r.amount}`));
  console.log(`\nledger (company rows): ${rows.join(' | ') || '-'}`);
}
