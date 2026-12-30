// Families remember each other (task 04-AILELER, branch pilot/family-memory): a household's old story, read from the
// decisions and the claim the save already holds, comes back in a later generation as one meeting (base.hh_memory).
// engine/family-memory.ts, content/base/family-memory.ts.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ageUp, choose, openEvent } from '../src/engine/game';
import { cashStatements } from '../src/engine/cash-ledger';
import { checkGame } from '../src/platform/save-guard';
import { findEvent } from '../src/content/registry';
import { fmtMoney } from '../src/engine/context';
import { DEFAULT_YEARS, FAMILY_SHOP_BRIDGE, MEETING_MIX, familyMemory, memoryForPerson, memoryMeeting } from '../src/engine/family-memory';
import { albumMemoryLine, memorySentence } from '../src/content/base/family-memory';
import { decisionLine } from '../src/content/base/households';
import { MEMORY_RETURN, householdsOnInherit, type Household } from '../src/engine/households';
import type { GameState } from '../src/engine/types';
import { PARTNERSHIPS } from '../src/engine/partnership';
import { playMemory } from '../scripts/family-memory-demo';
import { playHouseholds } from '../scripts/households-demo';

const MEET = 'base.hh_memory';
// Economy V2 integration: on seed 10 the founder has no money to lend in 2072 any more (lend and gift are closed), so
// the stories below use seed 6, the first that reaches the meeting with the same household after refuse, lend and gift
// alike (scan 1–40; playtest round 7 moved the lives again: seed 24, and round 8 again: 16 is now the first even one that passes every story; 1 is odd, so the founder would be a mother). The refusal tests passed on 10 and pass on 6 unchanged.
const STORY = 16;
const MIX = { ...MEETING_MIX };
const BUSINESS_ONLY = { none: 0, business: 100, reminder: 0, social: 0, career: 0, romance: 0, feud: 0 };
const hash = (s: GameState) => createHash('sha256').update(JSON.stringify(s)).digest('hex');
const ledgerSum = (s: GameState, key: string) => cashStatements(s).flatMap((st) => st.rows).filter((r) => r.key === key).reduce((a, r) => a + r.amount, 0);

/** Seed STORY (24, TR): the founder Nur is asked by a neighbour family; the heir meets their child a generation later. */
function atMeeting(first: 'refuse' | 'lend' | 'gift', lang: 'tr' | 'en' = 'tr', seed = STORY) {
  const r = playMemory(seed, first, 'refuse', 'talk', lang, { stopAt: MEET });
  expect(r.s.pending?.eventId).toBe(MEET);
  const hh = r.s.households!.list.find((h) => h.id === r.s.pending!.vars.hh)!;
  expect(hh.id).toBe(r.firstHh);
  return { ...r, hh };
}

/** Opens the meeting again after the test changed the story. */
function reopen(s: GameState): boolean {
  s.pending = null;
  return openEvent(s, findEvent(MEET)!.def);
}

describe('families remember each other', () => {
  // these fixed stories (seed 10, 7, 21, 43…) were written before the shared shop (#116): with both branches in one
  // tree, the neighbour's shop offer comes first for the same household, and a household with a shop gets no meeting
  // (tests/family-shop-bridge.test.ts covers the two together). Here the memory plays alone, as on its own branch.
  beforeAll(() => {
    PARTNERSHIPS.offers = false;
    // and every meeting is the business kind they were written for (the mix has its own tests)
    Object.assign(MEETING_MIX, BUSINESS_ONLY);
    // and the written terms stay words, as on that branch (the bridge has its own tests)
    FAMILY_SHOP_BRIDGE.on = false;
    // Economy V2.1: these stories check what a return says and moves; whether and how often a story comes back at all
    // (weight roll, cooldowns, one a life) is tests/econ-v21-memory.test.ts
    MEMORY_RETURN.gate = false;
  });
  afterAll(() => {
    MEMORY_RETURN.gate = true;
    PARTNERSHIPS.offers = true;
    Object.assign(MEETING_MIX, MIX);
    FAMILY_SHOP_BRIDGE.on = true;
  });

  it('a refusal comes back to the heir as an old hurt, in the words of the brief (TR)', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    const p = s.pending!;
    const src = hh.decisions[0];
    expect(src.kind).toBe('refused');
    expect(src.gen).toBe(1);
    expect(p.body).toContain(`${src.y} yılında baban Nur`);
    expect(p.body).toMatch(/“(Annem|Babam) bu konuyu hep hatırlardı\. Bu kez şartları baştan yazalım mı\?”/);
    expect(p.choices.map((c) => c.id)).toEqual(['terms', 'talk', 'pass']);
    const m = familyMemory(s, hh);
    expect(m).toMatchObject({ outcome: 'refused', inherited: 'grudge', repaired: false });
    // the person at the door is the child of the one who was turned down: checked through the household's own records
    expect(hh.parentsOf[String(p.vars.kid)]).toContain(src.withId);
  });

  it('the same seed with only the first answer changed: help is remembered as gratitude, and the ledger matches', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('lend');
    const src = hh.decisions[0];
    expect(src.kind).toBe('lent');
    const m = familyMemory(s, hh);
    expect(m.inherited).toBe('grateful');
    expect(['repaid', 'paying']).toContain(m.outcome);
    expect(s.pending!.body).toContain('o yılı hiç unutmadı');
    // the amount on the card and in the album is the decision's own number, the one the founder's ledger booked
    const amt = fmtMoney(src.amt!, s.player.countryId, 'tr');
    expect(s.pending!.body).toContain(amt);
    expect(albumMemoryLine(s, hh, 'tr')).toContain(amt);
    if (m.loan) expect(m.loan.paid + m.loan.remaining).toBe(src.amt);
    const gift = atMeeting('gift');
    expect(familyMemory(gift.s, gift.hh)).toMatchObject({ outcome: 'gift', inherited: 'grateful' });
  });

  it('the amount a family lends is the amount the ledger books, on the card and in the album', { timeout: 60_000 }, () => {
    const r = playMemory(STORY, 'lend', 'refuse', 'talk', 'tr', { stopAt: 'base.hh_ask' });
    const s = r.s;
    const card = s.pending!.body;
    const before = ledgerSum(s, 'familyLoanOut');
    choose(s, 'lend');
    const hh = s.households!.list.find((h) => h.decisions.some((d) => d.kind === 'lent' && d.y === s.year))!;
    const d = hh.decisions[hh.decisions.length - 1];
    expect(ledgerSum(s, 'familyLoanOut') - before).toBe(-d.amt!);
    expect(card).toContain(fmtMoney(d.amt!, s.player.countryId, 'tr'));
    expect(decisionLine(s, hh, d, 'tr')).toContain(fmtMoney(d.amt!, s.player.countryId, 'tr'));
  });

  it('a default: the debt was the parent\'s, the child is not blamed, and nothing is collected', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('lend');
    const src = hh.decisions[0];
    // the loan of the founder is still open and no instalment has come for DEFAULT_YEARS
    hh.claim = { lenderId: s.player.id, y: src.y, principal: src.amt!, remaining: src.amt!, instalment: Math.ceil(src.amt! / 8), paidTotal: 0, state: 'open', inheritedFrom: src.byId };
    hh.decisions.splice(1);
    // the heir has had no dealings of their own with the household's child
    s.player.relations = s.player.relations.filter((r) => !hh.memberIds.includes(r.personId));
    expect(s.year - src.y).toBeGreaterThanOrEqual(DEFAULT_YEARS);
    expect(reopen(s)).toBe(true);
    const kid = String(s.pending!.vars.kid);
    const m = familyMemory(s, hh, kid);
    expect(m).toMatchObject({ outcome: 'default', inherited: 'unpaid' });
    // the family's memory and the player's own trust in this person are two things: the child has no record with the player
    expect(m.personal).toBeUndefined();
    // and when there is a tie of their own, it is that tie, whatever the parents' story says
    s.player.relations.push({ personId: kid, kind: 'friend', closeness: 80, sinceYear: s.year - 4 });
    expect(familyMemory(s, hh, kid)).toMatchObject({ inherited: 'unpaid', personal: { closeness: 80 } });
    s.player.relations.pop();
    expect(s.pending!.body).toMatch(/O borç (annemindi|babamındı)/);
    expect(s.pending!.body).toContain('Ben kendi adımla geldim');
    expect(s.pending!.body).toContain('tek bir taksit bile geri dönmedi');
    const money = s.player.money;
    const claim = JSON.stringify(hh.claim);
    choose(s, 'terms');
    expect(s.player.money).toBe(money);
    expect(JSON.stringify(hh.claim)).toBe(claim);
    expect(hh.decisions[hh.decisions.length - 1]).toMatchObject({ kind: 'terms', from: 0, withId: kid });
    // the result never says a deal was made
    expect(s.player.log[s.player.log.length - 1].text).toContain('henüz hiçbir şey imzalanmadı');
  });

  it('talking the past over mends an old hurt, and the album says who mended it', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    const bond = hh.bond;
    const money = s.player.money;
    const cash = hh.cash;
    choose(s, 'talk');
    expect(s.player.money).toBe(money);
    expect(hh.cash).toBe(cash);
    expect(hh.bond).toBeGreaterThan(bond);
    const m = familyMemory(s, hh);
    expect(m).toMatchObject({ inherited: 'grudge', repaired: true });
    expect(m.last).toMatchObject({ kind: 'talk', y: s.year, byName: s.player.firstName });
    expect(albumMemoryLine(s, hh, 'tr')).toContain(`${s.year} yılında ${s.player.firstName} onardı`);
    // a later heir decision that cools it again wins over the mending (the latest answer counts)
    const before = familyMemory(s, hh).repaired;
    hh.decisions.push({ ...hh.decisions[hh.decisions.length - 1], kind: 'distance', y: s.year + 1 });
    expect(before).toBe(true);
    expect(familyMemory(s, hh).repaired).toBe(false);
  });

  it('a gentle no moves nothing but the bond a little', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    const people = Object.keys(s.people).length + Object.keys(s.households!.people).length;
    const money = s.player.money;
    choose(s, 'pass');
    expect(s.player.money).toBe(money);
    expect(familyMemory(s, hh)).toMatchObject({ repaired: false, meeting: { kind: 'pass' } });
    // nobody new was made for the meeting, and nobody moved
    expect(Object.keys(s.people).length + Object.keys(s.households!.people).length).toBe(people);
  });

  it('the one who was refused may be dead: the child still remembers; no verified child, no meeting', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    const src = hh.decisions[0];
    const parent = s.households!.people[src.withId!] ?? s.people[src.withId!];
    parent.deathYear = s.year - 3;
    expect(reopen(s)).toBe(true);
    expect(s.pending!.body).toMatch(/(Annem|Babam) bu konuyu hep hatırlardı/);
    // without a child of that person in the household's records, nobody comes (no stranger stands in)
    const kids = { ...hh.parentsOf };
    for (const k of Object.keys(hh.parentsOf)) if (hh.parentsOf[k].includes(src.withId!)) delete hh.parentsOf[k];
    s.pending = null;
    expect(memoryMeeting(s)).toBeUndefined();
    hh.parentsOf = kids;
    expect(memoryMeeting(s)?.hh.id).toBe(hh.id);
  });

  it('two families with the same surname are two households: one story does not leak into the other', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    const twin: Household = JSON.parse(JSON.stringify(hh));
    twin.id = 'hh_twin';
    twin.decisions = [];
    twin.memberIds = [];
    twin.parentsOf = {};
    twin.spouses = {};
    delete twin.claim;
    s.households!.list.push(twin);
    expect(twin.name).toBe(hh.name);
    expect(familyMemory(s, twin)).toMatchObject({ outcome: 'unknown', inherited: 'neutral' });
    expect(familyMemory(s, twin).source).toBeUndefined();
    expect(albumMemoryLine(s, twin, 'tr')).toBeUndefined();
    // the read-only context for the shop is found by the person, never by the name
    const kid = String(s.pending!.vars.kid);
    expect(memoryForPerson(s, kid)?.hhId).toBe(hh.id);
    expect(memoryForPerson(s, 'nobody')).toBeUndefined();
  });

  it('an empty or unknown past reads neutral and brings no meeting', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    const saved = hh.decisions;
    hh.decisions = [];
    s.pending = null;
    expect(memoryMeeting(s)).toBeUndefined();
    const m = familyMemory(s, hh);
    expect(m).toMatchObject({ outcome: 'unknown', inherited: 'neutral', repaired: false });
    expect(memorySentence(s, hh, m, 'tr')).toContain('aranızda bilinen eski bir hesap yok');
    expect(memorySentence(s, hh, m, 'en')).toContain('no old account between you');
    // an older or damaged decision (no generation, no year) is not a source either
    hh.decisions = [{ ...saved[0], gen: undefined as unknown as number }];
    expect(familyMemory(s, hh).source).toBeUndefined();
    hh.decisions = [{ ...saved[0], y: Number.NaN }];
    expect(familyMemory(s, hh).source).toBeUndefined();
  });

  it('two generations: only an earlier generation\'s answer is a memory, and it is met once per generation', { timeout: 120_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    // the heir's own decisions are not an inherited memory
    const own = { ...hh.decisions[0], gen: s.dynasty.generation, byId: s.player.id, byName: s.player.firstName };
    const copy: Household = { ...hh, id: 'hh_own', decisions: [own] };
    expect(familyMemory(s, copy).source).toBeUndefined();
    expect(familyMemory(s, copy, undefined, { anyGen: true }).source).toBeDefined();
    // answered once: the story does not come back in this generation, however many years pass
    choose(s, 'talk');
    let met = 0;
    for (let i = 0; i < 12 && !s.dead; i++) {
      ageUp(s);
      while (s.pending) {
        if (s.pending.eventId === MEET && s.pending.vars.hh === hh.id) met++;
        choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
      }
    }
    expect(met).toBe(0);
  });

  it('reading the memory (an album opened again and again) changes nothing in the save', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    choose(s, 'talk');
    const h0 = hash(s);
    for (let i = 0; i < 5; i++) {
      for (const lang of ['tr', 'en'] as const) for (const h of s.households!.list) albumMemoryLine(s, h, lang);
      familyMemory(s, hh);
      memoryMeeting(s);
    }
    expect(hash(s)).toBe(h0);
    // what the shop team gets is frozen: it cannot write back by mistake
    const m = familyMemory(s, hh);
    expect(Object.isFrozen(m)).toBe(true);
    expect(Object.isFrozen(m.source)).toBe(true);
  });

  it('a save made after the meeting loads with the same memory, and the meeting is not asked again', { timeout: 60_000 }, () => {
    const { s, hh } = atMeeting('refuse');
    choose(s, 'terms');
    const res = checkGame(JSON.parse(JSON.stringify(s)));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.repaired).not.toContain('households');
    const g = res.game;
    const h2 = g.households!.list.find((h) => h.id === hh.id)!;
    expect(JSON.stringify(familyMemory(g, h2))).toBe(JSON.stringify(familyMemory(s, hh)));
    expect(memoryMeeting(g)).toBeUndefined();
    // a save from before this branch (no meeting kinds anywhere) loads as it did and reads neutral where nothing is known
    const old = JSON.parse(JSON.stringify(s));
    for (const h of old.households.list) h.decisions = h.decisions.filter((d: { kind: string }) => !['terms', 'talk', 'pass'].includes(d.kind));
    const r2 = checkGame(old);
    expect(r2.ok).toBe(true);
  });

  it('both languages: the meeting and the album read in English too (seed 3, US)', { timeout: 60_000 }, () => {
    const r = playMemory(3, 'refuse', 'refuse', 'talk', 'en', { stopAt: MEET });
    expect(r.s.pending?.eventId).toBe(MEET);
    const body = r.s.pending!.body;
    expect(body).toMatch(/"My (mother|father) always remembered that/);
    expect(body).toContain('Shall we write the terms down from the start this time?');
    const hh = r.s.households!.list.find((h) => h.id === r.s.pending!.vars.hh)!;
    choose(r.s, 'talk');
    expect(albumMemoryLine(r.s, hh, 'en')).toMatch(/What it left: an old hurt, mended by \S+ in \d{4}\./);
    expect(albumMemoryLine(r.s, hh, 'tr')).toContain('Ailede kalan: eski bir kırgınlık');
  });

  it('one meaningful decision on the heir\'s screen, and never about the heir\'s own grandparents (seed 6)', { timeout: 120_000 }, () => {
    // before this branch the heir was asked twice (2088, 2089), once by the grandmother at the door as a stranger.
    // Economy V2 integration: on seed 21 the founder now dies before any request (every answer is the heir's), so the
    // story moved to seed 6: the founder refuses the Hughes in-laws (the heir's grandparents, 2065 and 2075) and the
    // Anderson neighbours; the heir is asked once, about the Andersons (scan 1–50)
    const { s, steps } = playHouseholds(6, 'refuse', 'amends', 'en');
    const heirQs = steps.filter((x) => x.includes('base.hh_heir'));
    expect(heirQs.length).toBe(1);
    const hughes = s.households!.list.find((h) => h.name === 'Hughes')!;
    expect(hughes.decisions.every((d) => d.kind === 'refused')).toBe(true);
    // in-laws of the founder (the heir's grandparents) never become the heir's "friend"
    for (const r of s.player.relations.filter((x) => x.kind === 'friend')) expect(hughes.memberIds).not.toContain(r.personId);
    // with two stories waiting, only one is put to the heir: an open loan before a refusal
    const g = atMeeting('refuse').s;
    const [a, b] = g.households!.list.filter((h) => h.kind === 'neighbour' || h.kind === 'inlaws').slice(0, 2);
    if (a && b) {
      const prev = { ...g.player, relations: [] };
      for (const [h, kind] of [[a, 'refused'], [b, 'lent']] as const) h.decisions.push({ y: g.year, gen: g.dynasty.generation, byId: prev.id, byName: prev.firstName, kind, amt: 100 });
      b.claim = { lenderId: prev.id, y: g.year, principal: 100, remaining: 100, instalment: 13, paidTotal: 0, state: 'open' };
      const next = { ...g.player, id: 'heir_x', relations: [] };
      householdsOnInherit(prev, next, g);
      const due = g.households!.list.filter((h) => h.heirDue !== undefined);
      expect(due.map((h) => h.id)).toEqual([b.id]);
    }
  });
});
