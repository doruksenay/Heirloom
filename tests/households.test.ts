// Living NPC households (Doruk, 2026-12-14, roadmap item 1): families around the player live on their own (study,
// work, marry, have children, die), the founder's answer to a neighbour's request is remembered, and the heir decides
// again about it with that family's child. engine/households.ts, content/base/households.ts.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { ageUp, canPassTorch, choose, continueAsChild, newGame, openEvent, passTorch, torchHeirs } from '../src/engine/game';
import { cashStatements, changeCash } from '../src/engine/cash-ledger';
import { checkGame } from '../src/platform/save-guard';
import { findEvent, packInKind } from '../src/content/registry';
import { FAR_EVERY, HOUSEHOLDS, MAX_ACTIVE, MEMORY_RETURN, activeHouseholds, hhPerson, householdClaims, isKinHousehold, type HhEntry, type Household } from '../src/engine/households';
import { decisionLine, entryLine, householdLabel, originLine } from '../src/content/base/households';
import type { GameState, Lang } from '../src/engine/types';
import { FREE, playFamily } from './packs/_bot';
import { SEEDS } from './packs/_baseline';
import { playHouseholds } from '../scripts/households-demo';
import { helperHousehold } from '../src/content/base/shop-owner';

/** tests/packs/base-baseline.json as it was before households (main ba36b20). */
// software pilot (PR 115): the free families' baseline without households, regenerated with the software pilot (its
// 'Start a software business' activity moves the bot's picks); households hidden must still match it byte for byte
// Economy V2 shopkeeping (2026-12-15): 12 of the 16 families changed when the small business got books, losses and
// loans and a full-time owner stopped drawing odd-jobs benefits (the base game itself changed; households stay off here)
// Economy V2 integration (2026-12-15, all areas merged): every family changed again (housing, debt, inheritance,
// careers, household income, shop round 2, things). Regenerated on the merged tree and checked the way the list was
// first made, against the game without households: the same 16 families played with householdsYear() switched off
// altogether (a scratch run with the householdsYear(c) call in game.ts removed: no household is ever created) give
// exactly these hashes
// Balance fixes denge-2 (2026-12-15): 7 of the 16 families changed again (business luck draws, the push name cap, the
// market's competition and the practice's costs); regenerated and checked the same way, against a scratch run with the
// householdsYear(c) call in game.ts removed (no household ever created): identical hashes
// UI fixes + balance fixes merged (2026-12-15): regenerated on the merged tree, checked the same way (scratch run
// without householdsYear(c)): identical hashes
// Economy V2.1 family memory (2026-12-17): unchanged. The work only touches the player-facing parts (requests, hand-over,
// meetings); checked the same way (scratch run without householdsYear(c)): the 16 hashes below, identical
// Economy V2.1 merged (income, loans, memory, education; 2026-12-17): regenerated on the merged tree and checked against
// a scratch run with householdsYear(c) removed: identical hashes
// Economy V2.1 interface (2026-12-17): 7 of 16 regenerated. Story texts changed (the business year-end card, the "bare
// minimum" line now at most every 5 years, whole-unit amounts in texts, the bank's reasons on the listings), so the saved
// logs differ; checked against a scratch run with householdsYear(c) removed: identical hashes
// Economy V2.1 complete (shop, housing, lifestyle, UI merged; 2026-12-17): regenerated on the merged tree, checked
// against a scratch run with householdsYear(c) removed: identical hashes
// Economy V2.1 play-test fixes (fix2, 2026-12-17): 15 of 16 regenerated (the conference abroad only for desk and health
// jobs, the shop fork's cooldown after a closed shop, the bankruptcy/flu/diploma texts); checked against a scratch run
// with householdsYear(c) removed: identical hashes
// V2.1 play-test fixes (opening balance in the budget, fork cooldown, conference gate; 2026-12-17): regenerated,
// checked against a scratch run with householdsYear(c) removed: identical hashes
// Play test round 5, money (2026-12-29): 6 of 16 regenerated. The saves keep new bookkeeping only (the contribution line
// in the log at 26, the ledger key homeShare and the budget's parentsHome mark, the budget's carRun / carLoan lines);
// with those undone the old 16 hashes come back. Checked against a scratch run with householdsYear(c) removed: identical
// Playtest round 5, #17 (2026-12-29): 5 of 16 regenerated ("Take a trip" is locked without the price of the nearest one, so
// a broke bot no longer opens the card and its city draw is gone); checked against a scratch run with householdsYear(c)
// removed: identical hashes
// Play test round 5, single texts (2026-12-29): 2 of 16 regenerated (seeds 1371 and 1482: log text only, with the old
// strings put back they give the old hashes); checked against a scratch run with householdsYear(c) removed: identical hashes
// Play test round 5 merged (2026-12-29): regenerated on the merged tree, checked against a scratch run with
// householdsYear(c) removed: identical hashes
// Play test round 5, dynasty and family (2026-12-29): 15 of 16 regenerated. Text only: the mortgage line at a hand-over,
// the wake-up call's repeat titles, and the family's memory of which variant it read last (dynasty.lineMemory: the
// wake-up call, the parents' cover); with those undone the old 16 hashes come back, and the events are the same.
// Checked against a scratch run with householdsYear(c) removed: identical hashes
const PRE_HOUSEHOLD_HASHES = ['dc2894222c78c0c2', 'a1beb9fa18276bcc', '59c5beeb79cf8326', '4a2431f64a70464d', '82397c519e49c814', '508a9f8aabac03b4', '73dc3a09dabc535d', '31f8f38ec5604ae7', '225726176b7fda03', '7323ff3fdfefb2a5', '271760c7c7920b13', 'ecfe72961637b314', '251de7b6bbf2119e', '2fd62a26ee86f89d', 'd3ec892ba260a419', '2056eaa616abdcd2'];

const profile = (lang: Lang) => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } });
const start = (seed: number, lang: Lang = 'tr'): GameState =>
  newGame({ firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed }, profile(lang));

/** Answers whatever is open with the first open choice (a household question with `prefer` when given). */
function answer(s: GameState, prefer: Record<string, string> = {}): string[] {
  const seen: string[] = [];
  let guard = 0;
  while (s.pending && guard++ < 8) {
    const open = s.pending.choices.filter((c) => !c.disabled);
    const pick = open.find((c) => c.id === prefer[s.pending!.eventId]) ?? open[0];
    seen.push(`${s.pending.eventId}:${pick.id}`);
    choose(s, pick.id);
  }
  return seen;
}
const toAge = (s: GameState, age: number, prefer: Record<string, string> = {}) => {
  while (!s.dead && s.year - s.player.birthYear < age) {
    ageUp(s);
    answer(s, prefer);
  }
};
const neighbour = (s: GameState) => s.households?.list.find((h) => h.kind === 'neighbour' && !h.far && !h.archived);

/** The neighbour asks now (as if this were their hard year) and the player answers `choice`. */
function askNow(s: GameState, choice: 'lend' | 'gift' | 'refuse'): Household {
  const hh = neighbour(s)!;
  hh.need = s.year;
  delete hh.askedY;
  delete s.households!.askedY;
  if (s.player.money < 1e6) changeCash(s, 1e6, 'inheritance');
  expect(openEvent(s, findEvent('base.hh_ask')!.def)).toBe(true);
  // Economy V2.1: a smaller loan is offered beside the whole request
  expect(s.pending!.choices.map((c) => c.id)).toEqual(['lend', 'small', 'gift', 'refuse']);
  choose(s, choice);
  answer(s);
  return hh;
}

/** Hands the family over at 65 and continues as the first heir. Returns the opening question, if any. */
function handOver(s: GameState) {
  toAge(s, 65);
  expect(canPassTorch(s)).toBe(true);
  const prev = s.player.id;
  passTorch(s, torchHeirs(s)[0].person.id);
  continueAsChild(s, s.dead!.heirId!);
  return { prev, pending: s.pending ? { id: s.pending.eventId, body: s.pending.body, choices: s.pending.choices.map((c) => c.id) } : null };
}

/** A new family whose founder has a grown child to hand over to and a neighbour family by 63. */
function founderAt63(from: number): GameState {
  for (let seed = from; seed < from + 40; seed++) {
    const s = start(seed);
    toAge(s, 63, { 'base.hh_ask': 'refuse' });
    if (!s.dead && neighbour(s) && s.player.relations.some((r) => r.kind === 'child' && s.people[r.personId]?.deathYear === undefined && s.year - s.people[r.personId].birthYear >= 18)) return s;
  }
  throw new Error('no founder with an heir');
}

afterEach(() => {
  HOUSEHOLDS.visible = true;
  MEMORY_RETURN.gate = true;
});

describe('living NPC households', () => {
  it('with the player-facing parts off, the base families play byte for byte as before (s.rng untouched)', { timeout: 300_000 }, () => {
    HOUSEHOLDS.visible = false;
    const lives = SEEDS.map((seed) => {
      const { s, events } = playFamily(FREE, seed, { heirYears: 30 });
      expect(s.households?.list.length ?? 0).toBeGreaterThan(0);
      expect(Object.keys(s.people).some((id) => id.startsWith('n'))).toBe(false);
      delete s.households;
      // the standard-collection cap and the category valuation (content/base/leisure.ts capThings) mark owned things
      // with capSeen/held and cat/cv; these hashes predate them, so their marks are left out (no event, money or rng
      // of these lives depends on them)
      const json = JSON.stringify(s, function (this: Record<string, unknown>, k, v) {
        return (k === 'capSeen' || k === 'held' || k === 'cat' || k === 'cv') && 'seed' in this && 'price' in this ? undefined : v;
      });
      return createHash('sha256').update(json).update(events.join(',')).digest('hex').slice(0, 16);
    });
    expect(lives).toEqual(PRE_HOUSEHOLD_HASHES);
  });

  it('with the player-facing parts off, a shop short of money is not offered a kin household\'s loan (Economy V2 integration)', () => {
    // shop-owner.ts helperHousehold read the households even when they were hidden, so the hidden game could differ
    // from the game without households; it now answers nothing then, as debt-cascade.ts householdOf does
    const s = start(7);
    toAge(s, 30, { 'base.hh_ask': 'refuse' });
    const kin = activeHouseholds(s).find((h) => isKinHousehold(s, h))!;
    expect(kin).toBeDefined();
    kin.cash = 1e9;
    expect(helperHousehold(s, 1000)?.id).toBe(kin.id);
    HOUSEHOLDS.visible = false;
    expect(helperHousehold(s, 1000)).toBeUndefined();
  });

  it('families live on their own: school, work, weddings, babies and deaths, at most five active', () => {
    const kinds = new Set<HhEntry['k']>();
    for (const seed of [3, 7, 11, 21, 42]) {
      const s = start(seed);
      toAge(s, 64, { 'base.hh_ask': 'refuse' });
      expect(activeHouseholds(s).length).toBeLessThanOrEqual(MAX_ACTIVE);
      expect(s.households!.list.some((h) => h.kind === 'neighbour')).toBe(true);
      for (const hh of s.households!.list) for (const e of hh.log) kinds.add(e.k);
      // the circle has the parents' and the neighbours' households; a household's own people are not the game's
      for (const id of Object.keys(s.households!.people)) expect(s.people[id]).toBeUndefined();
    }
    for (const k of ['job', 'marry', 'birth', 'death', 'hard', 'grad'] as const) expect(kinds.has(k)).toBe(true);
  });

  it('a household out of the circle is brought up to date only every few years', () => {
    // fix2 (2026-12-17): seed 5's two far households were both archived by the end after the base trajectory moved
    // (conference/shop-fork gates); seed 6 still ends with two far, active households to check
    const { s } = playHouseholds(6, 'lend', 'extend', 'tr', 3);
    const far = s.households!.list.filter((h) => h.far && !h.archived);
    expect(far.length).toBeGreaterThan(0);
    for (const hh of far) expect(s.year - hh.lastYear).toBeLessThan(FAR_EVERY);
    for (const hh of activeHouseholds(s)) expect(hh.lastYear).toBe(s.year);
  });

  it('a loan to the neighbours passes to the heir, who decides about it with their child; the album shows where it came from', () => {
    const s = founderAt63(7);
    const hh = askNow(s, 'lend');
    const lentAt = hh.decisions.length - 1;
    expect(hh.decisions[lentAt].kind).toBe("lent");
    expect(hh.claim?.state).toBe('open');
    const rows = cashStatements(s).flatMap((st) => st.rows.map((r) => r.key));
    expect(rows).toContain('familyLoanOut');
    expect(rows).not.toContain('other');
    ageUp(s);
    answer(s);
    const { prev, pending } = handOver(s);
    expect(hh.claim!.lenderId).toBe(s.player.id);
    expect(hh.claim!.inheritedFrom).toBe(prev);
    expect(householdClaims(s)).toBe(hh.claim!.remaining);
    expect(packInKind(s)).toBeGreaterThanOrEqual(hh.claim!.remaining);
    expect(pending?.id).toBe('base.hh_heir');
    expect(pending!.choices).toEqual(['collect', 'extend', 'forgive']);
    expect(pending!.body).toMatch(/borç verdi/);
    const inst = hh.claim!.instalment;
    const kidId = String(s.pending!.vars.kid);
    choose(s, 'extend');
    expect(hh.claim!.instalment).toBe(Math.ceil(inst / 2));
    const d = hh.decisions[hh.decisions.length - 1];
    expect(d.kind).toBe('extend');
    expect(d.from).toBe(lentAt);
    expect(hh.heirDue).toBeUndefined();
    // the other family's child is now someone the heir knows, and the families' bond did not reset
    expect(s.player.relations.find((r) => r.personId === kidId)?.kind).toBe('friend');
    expect(s.people[kidId]).toBeDefined();
    expect(hh.bond).toBeGreaterThan(40);
    expect(originLine(s, hh, d, 'tr')).toMatch(/yılındaki karardan doğdu/);
    expect(originLine(s, hh, d, 'en')).toMatch(/^Came from \d{4}:/);
    expect(householdLabel(s, hh, 'tr')).toMatch(/ailenin dostları/);
    // and it is still owed and paid back to the heir over the years, once a year at most
    toAge(s, s.year - s.player.birthYear + 6);
    expect(hh.claim!.paidTotal).toBeGreaterThanOrEqual(0);
    const paidYears = hh.log.filter((e) => e.k === 'paid' || e.k === 'repaid').map((e) => e.y);
    expect(new Set(paidYears).size).toBe(paidYears.length);
  });

  it('a refusal and a gift each lead to their own heir decision', () => {
    // the words and money of each card; how often an optional story comes back at all is tests/econ-v21-memory.test.ts
    MEMORY_RETURN.gate = false;
    const r = founderAt63(11);
    const hr = askNow(r, 'refuse');
    const a = handOver(r);
    expect(a.pending?.id).toBe('base.hh_heir');
    expect(a.pending!.choices).toEqual(['amends', 'distance']);
    choose(r, 'amends');
    expect(hr.decisions[hr.decisions.length - 1].kind).toBe('amends');

    const g = founderAt63(21);
    const hg = askNow(g, 'gift');
    const b = handOver(g);
    expect(b.pending?.id).toBe('base.hh_heir');
    expect(b.pending!.choices).toEqual(['accept', 'decline']);
    const money = g.player.money;
    choose(g, 'accept');
    expect(g.player.money).toBe(money + hg.decisions[hg.decisions.findIndex((d) => d.kind === 'gift')].amt!);
  });

  it('five generations with a save and load at every hand-over play exactly as without', { timeout: 120_000 }, () => {
    const reload = (g: GameState) => {
      const res = checkGame(JSON.parse(JSON.stringify(g)));
      if (!res.ok) throw new Error(res.problems.join(', '));
      expect(res.repaired).not.toContain('households');
      return res.game;
    };
    const a = playHouseholds(13, 'lend', 'extend', 'tr', 5, { reload });
    const b = playHouseholds(13, 'lend', 'extend', 'tr', 5);
    expect(a.s.dynasty.generation).toBe(5);
    // Economy V2.1: a loan paid back in full no longer brings a new request at every hand-over (it was the card at 40 of
    // 45 real hand-overs), so this family's answers are the neighbours' own requests
    expect(a.steps.some((x) => x.includes('base.hh_ask'))).toBe(true);
    // the same family either way; the one known difference is older than households: in memory the player's stats are
    // shared with their own people record after a hand-over (continueAsChild copies the heir shallowly), a reload splits them
    const plain = (g: GameState) => {
      const x = JSON.parse(JSON.stringify(g));
      delete x.people[g.player.id].stats;
      return x;
    };
    expect(plain(a.s)).toEqual(plain(b.s));
    // design doc: about 2 KB a household
    const book = a.s.households!;
    expect(JSON.stringify(book).length / book.list.length).toBeLessThan(2500);
  });

  it('an older save without households loads and builds the circle at the next year', () => {
    const s = start(3);
    toAge(s, 40, { 'base.hh_ask': 'refuse' });
    delete s.households;
    const res = checkGame(JSON.parse(JSON.stringify(s)));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    ageUp(res.game);
    answer(res.game);
    expect(activeHouseholds(res.game).length).toBeGreaterThan(0);
    // a damaged book is dropped, not a damaged family
    const bad = JSON.parse(JSON.stringify(res.game));
    bad.households = { list: 3 };
    const r2 = checkGame(bad);
    expect(r2.ok && r2.repaired).toContain('households');
  });

  it('every history and decision line reads in both languages', () => {
    const { s } = playHouseholds(8, 'refuse', 'amends', 'tr', 3);
    let n = 0;
    for (const hh of s.households!.list) {
      for (const lang of ['tr', 'en'] as const) {
        for (const e of hh.log) expect(entryLine(s, hh, e, lang).length).toBeGreaterThan(5);
        for (const d of hh.decisions) expect(decisionLine(s, hh, d, lang).length).toBeGreaterThan(5);
        expect(householdLabel(s, hh, lang).length).toBeGreaterThan(3);
      }
      n += hh.log.length;
      for (const id of hh.memberIds) expect(hhPerson(s, id)).toBeDefined();
    }
    expect(n).toBeGreaterThan(10);
  });
});
