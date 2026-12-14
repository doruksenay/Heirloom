/**
 * Software engineer pilot demo (2026-12-14): two lives with the same start and different decisions, on the real
 * engine. Prints what the player reads, the year's statement rows the software decisions wrote, relationships, and
 * what the heir inherits and decides. Local only.
 * Run: npx vite-node scripts/software-demo.ts [tr|en] [a|b|both]
 *
 * A (careful): signing bonus, cuts scope, builds a business on evenings and keeps it; the adult heir runs it on.
 * B (bold): shares, crunches every project, quits on a bank loan; the business closes; a child heir hears the
 *   story and at 16 decides about the loan.
 */
import { ageUp, choose, continueAsChild, doActivity, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { careerProgressView, requestCareerPromotion } from '../src/engine/career-progress';
import { findEvent } from '../src/content/registry';
import { cashStatements } from '../src/engine/cash-ledger';
import { peekSw, swLegacyOf } from '../src/content/base/software-state';
import { JOB_BOARD_EVENT, applyToJob } from '../src/content/base/job-board';
import type { GameState, Lang } from '../src/engine/types';

const lang = (process.argv[2] === 'en' ? 'en' : 'tr') as Lang;
const which = process.argv[3] ?? 'both';
const SW_KEYS = new Set(['work', 'education', 'companyCapital', 'companyDistribution', 'companySale', 'loan']);

type Strategy = {
  prep: string;
  offer: string;
  plan: string;
  found: string;
  /** Answer of the business's yearly question, by moment. */
  biz: (moment: string, ids: string[]) => string;
  heir: string[];
};

function start(seed: number): GameState {
  const s = newGame({ firstName: 'Elif', lastName: 'Aydın', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
  s.lang = lang;
  s.year = s.player.birthYear + 24;
  const p = s.player;
  p.school = null;
  p.education = 'university';
  p.major = 'engineering';
  p.stats = { ...p.stats, smarts: 76, health: 80, happiness: 70 };
  p.money = 300_000;
  const c = makeCtx(s);
  const partner = c.h.newPerson({ age: 25, gender: 'male' });
  c.h.addRelation(partner, 'spouse', 75);
  const friend = c.h.newPerson({ age: 26, gender: 'female' });
  c.h.addRelation(friend, 'friend', 70);
  return s;
}

const show = (s: GameState) => {
  const pd = s.pending!;
  console.log(`\n## (${s.year - s.player.birthYear} yaş, ${s.year}) ${pd.title}\n${pd.body}`);
  console.log(pd.choices.map((x) => `  [${x.id}]${x.disabled ? ' (kapalı)' : ''} ${x.label}`).join('\n'));
};
const pickAndLog = (s: GameState, id: string) => {
  const from = s.player.log.length;
  choose(s, id);
  console.log(`> ${id}`);
  for (const e of s.player.log.slice(from)) console.log(`- ${e.text}`);
};
const enabled = (s: GameState) => s.pending!.choices.filter((x) => !x.disabled).map((x) => x.id);

function settle(s: GameState, st: Strategy, quiet = false): void {
  let guard = 0;
  while (s.pending && guard++ < 8) {
    const id = s.pending.eventId;
    const ids = enabled(s);
    let pick: string | undefined;
    if (id === 'base.sw_interview') pick = st.prep;
    else if (id === 'base.sw_offer') pick = st.offer;
    else if (id === 'base.sw_project') pick = st.plan;
    else if (id === 'base.sw_found') pick = st.found;
    else if (id === 'base.sw_startup') pick = st.biz(String(s.pending.vars.moment), ids);
    else if (id === 'base.sw_heir' || id === 'base.sw_family_story') pick = st.heir.find((x) => ids.includes(x));
    if (id.startsWith('base.sw_')) {
      show(s);
      pickAndLog(s, pick && ids.includes(pick) ? pick : ids[0]);
    } else {
      if (!quiet) console.log(`  · (${id})`);
      choose(s, ids[0]);
    }
  }
}

/** Statement rows the software decisions wrote, collected every year (the statement keeps 12 years). */
const seen = new Map<string, string>();
function noteRows(s: GameState) {
  for (const y of cashStatements(s)) for (const r of y.rows) if (SW_KEYS.has(r.key)) seen.set(`${y.year}-${r.key}-${r.amount < 0 ? 'out' : 'in'}`, `${y.year} ${r.label}: ${r.amount}`);
}
function statementRows() {
  const rows = [...seen.values()].sort();
  seen.clear();
  return rows;
}

function life(label: string, seed: number, st: Strategy, foundAt: number, heirAge: number, years = 22): void {
  console.log(`\n\n==================== ${label} (seed ${seed}) ====================`);
  const s = start(seed);
  openEvent(s, findEvent(JOB_BOARD_EVENT)!.def);
  const ch = applyToJob(s, 'engineer');
  if (!ch) throw new Error('engineer not on the board');
  console.log(`İlan panosu: Mühendis Adayı başvurusu`);
  choose(s, ch);
  settle(s, st);
  for (let y = 0; y < years && !s.dead; y++) {
    noteRows(s);
    // the player asks for the review when the Career panel allows it (the projects' evidence counts)
    for (const r of careerProgressView(s)?.routes ?? []) if (!r.reason && requestCareerPromotion(s, r.id)) break;
    ageUp(s);
    settle(s, st, true);
    if (s.year - s.player.birthYear === foundAt && !peekSw(s.player)?.startup) {
      doActivity(s, 'sw_found');
      settle(s, st);
    }
  }
  const p = s.player;
  const sw = peekSw(p)!;
  const spouse = p.relations.find((r) => r.kind === 'spouse');
  console.log(`\n-- ${label}: ${s.year - p.birthYear} yaş, iş: ${p.jobTitle ?? '-'}, para ${Math.round(p.money)}, teknik borç ${sw.debt}, proje ${sw.shipped}/${sw.failed}, eş yakınlığı ${spouse?.closeness}, sağlık ${p.stats.health}`);
  console.log(`   pay: ${sw.stake ? JSON.stringify(sw.stake) : '-'}; girişim: ${sw.startup ? `${sw.startup.customers} müşteri, kasa ${sw.startup.cash}` : '-'}; biten: ${JSON.stringify(sw.ended ?? null)}; kredi: ${sw.loan ? sw.loan.balance : '-'}`);
  console.log('   ekstre (yazılım kalemleri):\n   ' + (noteRows(s), statementRows()).join('\n   '));
  // the heir
  const c = makeCtx(s);
  const kid = c.h.newPerson({ age: heirAge, lastName: p.lastName });
  c.h.addRelation(kid, 'child', 80);
  finishLife(s);
  continueAsChild(s, kid.id);
  console.log(`\n# Varis: ${s.player.firstName}, ${s.year - s.player.birthYear} yaşında`);
  for (const e of s.player.log.slice(-3)) console.log(`- ${e.text}`);
  console.log(`  miras izi: ${JSON.stringify(swLegacyOf(s.player))}`);
  settle(s, st);
  for (let y = 0; y < 9; y++) {
    ageUp(s);
    settle(s, st, true);
  }
  const h = peekSw(s.player);
  console.log(`\n-- Varis ${s.year - s.player.birthYear} yaş: para ${Math.round(s.player.money)}, yazılım durumu ${JSON.stringify(h ?? null)}`);
}

const careful: Strategy = {
  prep: 'referral',
  offer: 'bonus',
  plan: 'cut',
  found: 'side',
  biz: (m, ids) => (m === 'crunch' ? (ids.includes('topup') ? 'topup' : 'close') : m === 'customers' ? 'doors' : m === 'grow' ? 'polish' : 'keep'),
  heir: ['keep_shares', 'learn', 'run', 'pay_off', 'instalments'],
};
const bold: Strategy = {
  prep: 'algo',
  offer: 'equity',
  plan: 'crunch',
  found: 'loan',
  biz: (m, ids) => (m === 'offer' ? 'counter' : m === 'crunch' ? 'close' : m === 'customers' ? (ids.includes('ads') ? 'ads' : 'doors') : 'reinvest'),
  heir: ['sell_shares', 'learn', 'close_biz', 'instalments', 'pay_off'],
};
if (which !== 'b') life('A: temkinli', Number(process.argv[4] ?? 11), careful, 28, 25);
// B ends the life a year after the business closed, while its loan is still being paid
if (which !== 'a') life('B: cesur', Number(process.argv[5] ?? 18), bold, 28, 9, Number(process.argv[6] ?? 9));
