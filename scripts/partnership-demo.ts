// A shop shared with an old family friend's child (engine/partnership.ts): a new family on a fixed seed, the founder
// lives with the neighbours, the heir gets the offer and answers the shop's decisions as told. Prints the shop's own
// books (both sides' capital, share, payouts), the decisions with where they came from, the life-log lines and the
// cash-statement rows the shop wrote.
// `npx vite-node scripts/partnership-demo.ts <seed> [join|minor|no] [pay|cover|sell|close] [buyout|close] [tr|en] [heirYears]`
import { ageUp, canPassTorch, choose, continueAsChild, heirs, newGame, passTorch, torchHeirs } from '../src/engine/game';
import { cashStatements } from '../src/engine/cash-ledger';
import { checkGame } from '../src/platform/save-guard';
import type { GameState } from '../src/engine/types';
import { bookValue, partnershipHousehold, playerShare, type Partnership } from '../src/engine/partnership';
import { decisionLine, originLine } from '../src/content/base/households';
import { shopName } from '../src/content/base/partnership';

export interface ShopChoices {
  offer?: 'join' | 'minor' | 'no';
  call?: 'pay' | 'cover' | 'sell' | 'close';
  out?: 'buyout' | 'close';
  /** The founder's answer to the neighbours' request for help. */
  ask?: 'lend' | 'gift' | 'refuse';
}

/** Save and load through JSON and the save guard, as the app does at every year's end. */
export const reload = (s: GameState): GameState => {
  const raw = JSON.parse(JSON.stringify(s));
  const res = checkGame(raw);
  if (!res.ok) throw new Error('save did not load: ' + JSON.stringify(res));
  return res.game;
};

export function playShop(seed: number, ch: ShopChoices = {}, lang: 'tr' | 'en' = 'tr', heirYears = 30, opts: { reloadEachYear?: boolean } = {}) {
  let s: GameState = newGame(
    { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  const prompts: { year: number; id: string; title: string; body: string; choices: string[]; picked: string }[] = [];
  const answer = () => {
    let g = 0;
    while (s.pending && g++ < 8) {
      const ev = s.pending.eventId;
      const open = s.pending.choices.filter((c) => !c.disabled);
      const want = ev === 'base.pt_offer' ? ch.offer ?? 'join' : ev === 'base.pt_call' ? ch.call ?? 'pay' : ev === 'base.pt_out' ? ch.out ?? 'buyout' : ev === 'base.hh_ask' ? ch.ask ?? 'lend' : undefined;
      const pick = (want && open.find((c) => c.id === want)) || (ev === 'base.pt_call' && open.find((c) => c.id === 'cover')) || open[open.length - 1];
      if (ev.startsWith('base.pt_') || ev.startsWith('base.hh_')) prompts.push({ year: s.year, id: ev, title: s.pending.title, body: s.pending.body, choices: s.pending.choices.map((c) => `${c.id}${c.disabled ? '(x)' : ''}: ${c.label}`), picked: pick.id });
      choose(s, pick.id);
    }
  };
  const year = () => {
    ageUp(s);
    answer();
    if (opts.reloadEachYear) s = reload(s);
  };
  let guard = 0;
  while (!s.dead && !(canPassTorch(s) && s.year - s.player.birthYear >= 65) && guard++ < 120) year();
  if (!s.dead) {
    const h = torchHeirs(s)[0];
    if (h) passTorch(s, h.person.id);
  }
  const heirId = s.dead?.heirId ?? heirs(s)[0]?.id;
  if (heirId) {
    continueAsChild(s, heirId);
    answer();
    for (let i = 0; i < heirYears && !s.dead; i++) year();
  }
  return { s, prompts };
}

export function shopSummary(s: GameState, pt: Partnership, lang: 'tr' | 'en') {
  const hh = partnershipHousehold(s, pt);
  const out: string[] = [];
  out.push(`== ${pt.id} ${shopName(s, pt, lang)} · ${hh?.name} family · since ${pt.since} · state ${pt.state}${pt.closedHow ? ` (${pt.closedHow} ${pt.closedY})` : ''}`);
  const own = playerShare(pt);
  const owner = pt.state === 'open' ? `owned now player ${own}% / partner ${100 - own}%` : `owned now: none on the player's side (${pt.closedHow})`;
  out.push(`   holder ${pt.holderName}${pt.inheritedFrom ? ' (inherited)' : ''} · partner ${pt.partnerName} · capital history player ${pt.playerPut} / partner ${pt.partnerPut} · ${owner} · till ${pt.till} · fittings ${pt.fittings} · book ${bookValue(pt)}`);
  if (pt.buyout) out.push(`   buyout ${JSON.stringify(pt.buyout)}`);
  for (const e of pt.book) {
    const extra = [e.invest ? `invest ${e.invest}` : '', e.disposal ? `disposal ${e.disposal}` : '', e.writeOff ? `writeOff ${e.writeOff}` : '', ...(e.deals ?? []).map((d) => `deal ${d.payer === 'partner' ? 'partner→player' : 'player→partner'} ${d.amt}`)].filter(Boolean);
    out.push(`   ${e.y} open ${e.open ?? '?'} · result ${e.result} · toPlayer ${e.toPlayer} · toPartner ${e.toPartner} · inPlayer ${e.inPlayer} · inPartner ${e.inPartner}${extra.length ? ` · ${extra.join(' · ')}` : ''} · till ${e.till} · share ${e.share}%${e.ev ? ` · ${e.ev}` : ''}`);
  }
  if (hh) for (const d of hh.decisions) {
    out.push(`   * ${d.y} ${decisionLine(s, hh, d, lang)}`);
    const o = originLine(s, hh, d, lang);
    if (o) out.push(`     ↳ ${o}`);
  }
  return out;
}

if (process.argv[2]) {
  const lang = (process.argv[6] as 'tr') ?? 'tr';
  const { s, prompts } = playShop(Number(process.argv[2]), { offer: process.argv[3] as never, call: process.argv[4] as never, out: process.argv[5] as never }, lang, Number(process.argv[7] ?? 30), { reloadEachYear: true });
  console.log('family', s.dynasty.familyName, 'gen', s.dynasty.generation, 'year', s.year, 'player', s.player.firstName, s.year - s.player.birthYear, 'money', s.player.money);
  for (const p of prompts.filter((p) => p.id.startsWith('base.pt_'))) console.log(`\n# ${p.year} ${p.id} — ${p.title}\n${p.body}\n  [${p.choices.join(' | ')}] -> ${p.picked}`);
  console.log('');
  for (const pt of s.partnerships ?? []) console.log(shopSummary(s, pt, lang).join('\n'));
  console.log('\n-- life log lines about the shop:');
  for (const l of s.player.log) if (/dükkân|tamirhane|fırın|kafe|shop|bakery|café|pay bedel|share/i.test(l.text)) console.log(l.year, l.age, l.text);
  console.log('\n-- cash statement rows of the shop:');
  for (const st of cashStatements(s)) for (const r of st.rows) if (r.key.startsWith('company')) console.log(st.year, r.label, r.amount);
}
