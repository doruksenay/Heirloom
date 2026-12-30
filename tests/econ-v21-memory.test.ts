// Economy V2.1 task 5 (Doruk 2026-12-17, §5 P1): family memory and repeated debt events.
// Real UI play (GPT, 9111d14): an "old matter" card at 40 of 45 hand-overs, 34 of them the same ₺240,000 loan. Now:
// a real open loan is always the hand-over question; an optional story comes back by its weight (GEN_WEIGHTS) with
// cooldowns (one a life, family, family + kind, kind); a request is the household's real need, with a smaller loan
// beside it and a plain warning when it is a large share of the player's cash. engine/households.ts,
// engine/family-memory.ts, content/base/households.ts. Frequencies on many dynasties: scripts/econ-v2/memory-freq.ts.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ageUp, canPassTorch, choose, continueAsChild, newGame, openEvent, passTorch, torchHeirs } from '../src/engine/game';
import { cashStatements, changeCash } from '../src/engine/cash-ledger';
import { checkGame } from '../src/platform/save-guard';
import { findEvent } from '../src/content/registry';
import { getCountry } from '../src/engine/world';
import {
  ASK_CASH_SHARE,
  ASK_FLOOR_COL,
  GEN_WEIGHTS,
  MEMORY_RETURN,
  askAmount,
  familyCooled,
  heirDueHousehold,
  householdsOnInherit,
  kindCooled,
  resurfaces,
  returnKindOf,
  returnedThisLife,
  type Household,
} from '../src/engine/households';
import { MEETING_MIX, memoryMeeting } from '../src/engine/family-memory';
import type { GameState, Lang } from '../src/engine/types';

const profile = (lang: Lang) => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } });
const start = (seed: number, lang: Lang = 'tr'): GameState =>
  newGame({ firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed }, profile(lang));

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
  const seen: string[] = [];
  while (!s.dead && s.year - s.player.birthYear < age) {
    ageUp(s);
    seen.push(...answer(s, prefer));
  }
  return seen;
};
const neighbour = (s: GameState) => s.households?.list.find((h) => h.kind === 'neighbour' && !h.far && !h.archived);
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;

function founderAt63(from: number, lang: Lang = 'tr'): GameState {
  for (let seed = from; seed < from + 40; seed++) {
    const s = start(seed, lang);
    toAge(s, 63, { 'base.hh_ask': 'refuse' });
    if (!s.dead && neighbour(s) && s.player.relations.some((r) => r.kind === 'child' && s.people[r.personId]?.deathYear === undefined && s.year - s.people[r.personId].birthYear >= 18)) return s;
  }
  throw new Error('no founder with an heir');
}

/** The neighbour asks now (its hard year) with `debt` in its till; returns the open card. */
function askNow(s: GameState, debt: number, cash = 1e6): Household {
  const hh = neighbour(s)!;
  hh.need = s.year;
  hh.cash = -debt;
  delete hh.askedY;
  delete s.households!.askedY;
  if (s.player.money < cash) changeCash(s, cash - s.player.money, 'inheritance');
  expect(openEvent(s, findEvent('base.hh_ask')!.def)).toBe(true);
  return hh;
}

function handOver(s: GameState) {
  toAge(s, 65);
  expect(canPassTorch(s)).toBe(true);
  passTorch(s, torchHeirs(s)[0].person.id);
  continueAsChild(s, s.dead!.heirId!);
  return s.pending ? { id: s.pending.eventId, choices: s.pending.choices.map((c) => c.id), body: s.pending.body } : null;
}

afterEach(() => {
  MEMORY_RETURN.gate = true;
});

describe('Economy V2.1: what a household asks for', () => {
  it('no flat ₺240,000: the request follows the household\'s debt, its closeness and the player\'s cash', () => {
    const s = founderAt63(8);
    const hh = neighbour(s)!;
    changeCash(s, 50 * col(s), 'inheritance');
    const at = (debt: number, bond: number) => {
      hh.cash = -debt;
      hh.bond = bond;
      return askAmount(s, hh);
    };
    // the old flat request, for comparison (and for callers without a household)
    expect(askAmount(s)).toBe(Math.round((col(s) * 0.8) / 100) * 100);
    const small = at(0.2 * col(s), 60);
    const big = at(1.0 * col(s), 60);
    expect(big).toBeGreaterThan(small);
    // a closer family asks for more of the same gap
    expect(at(1.0 * col(s), 100)).toBeGreaterThan(at(1.0 * col(s), 10));
    // rounded to 1% of the cost of living, never below the floor
    expect(big % Math.round(col(s) / 100)).toBe(0);
    expect(at(0, 0)).toBeGreaterThanOrEqual(ASK_FLOOR_COL * col(s));
    // a player with little cash is asked for little: at most ASK_CASH_SHARE of it (or the floor)
    const before = at(1.0 * col(s), 60);
    changeCash(s, -s.player.money + 0.4 * col(s), 'other');
    const poor = at(1.0 * col(s), 60);
    expect(poor).toBeLessThan(before);
    expect(poor).toBeLessThanOrEqual(Math.max(ASK_FLOOR_COL * col(s), 0.4 * col(s) * ASK_CASH_SHARE) + col(s) / 100);
    // a family that once had a debt to the player's family written off asks for half
    changeCash(s, 50 * col(s), 'inheritance');
    const plain = at(0.8 * col(s), 60);
    hh.decisions.push({ y: s.year - 30, gen: 1, byId: 'x', byName: 'X', kind: 'forgive' });
    expect(at(0.8 * col(s), 60)).toBeLessThan(plain);
  });

  it('the same rule in every country: the request is the same share of the cost of living (TR and US)', () => {
    const tr = founderAt63(8, 'tr');
    const us = founderAt63(8, 'en');
    for (const s of [tr, us]) {
      changeCash(s, 50 * col(s), 'inheritance');
      const hh = neighbour(s)!;
      hh.cash = -0.8 * col(s);
      hh.bond = 60;
    }
    const share = (s: GameState) => askAmount(s, neighbour(s)!) / col(s);
    expect(share(tr)).toBeGreaterThan(0.2);
    expect(share(tr)).toBeLessThan(2);
    expect(share(us)).toBeGreaterThan(0.2);
    expect(share(us)).toBeLessThan(2);
  });

  it('four answers: the whole loan, a smaller loan, a gift, no; the smaller loan is one claim the ledger books', () => {
    const s = founderAt63(8);
    const hh = askNow(s, 0.8 * col(s));
    expect(s.pending!.choices.map((c) => c.id)).toEqual(['lend', 'small', 'gift', 'refuse']);
    const amt = Number(s.pending!.vars.amt);
    expect(amt).toBe(askAmount(s, hh));
    const money = s.player.money;
    choose(s, 'small');
    const lent = money - s.player.money;
    expect(lent).toBeGreaterThan(0);
    expect(lent).toBeLessThan(amt);
    expect(hh.claim!.principal).toBe(lent);
    expect(hh.decisions[hh.decisions.length - 1]).toMatchObject({ kind: 'lent', amt: lent });
    const out = cashStatements(s).flatMap((st) => st.rows).filter((r) => r.key === 'familyLoanOut').reduce((a, r) => a + r.amount, 0);
    expect(-out).toBe(lent);
  });

  it('a large share of the player\'s cash is said plainly (TR and EN); a small one is not', () => {
    for (const lang of ['tr', 'en'] as Lang[]) {
      const s = founderAt63(8, lang);
      const hh = askNow(s, 0.8 * col(s), 100 * col(s));
      // rich: a small share, no warning
      expect(s.pending!.body).not.toMatch(lang === 'tr' ? /nakdinin %/ : /of your cash/);
      s.pending = null;
      // the same request against a small bank balance
      changeCash(s, -s.player.money + 1.2 * askAmount(s, hh), 'other');
      hh.need = s.year;
      delete hh.askedY;
      delete s.households!.askedY;
      expect(openEvent(s, findEvent('base.hh_ask')!.def)).toBe(true);
      const amt = Number(s.pending!.vars.amt);
      const pct = Math.round((amt / s.player.money) * 100);
      expect(pct).toBeGreaterThanOrEqual(33);
      expect(s.pending!.body).toContain(lang === 'tr' ? `nakdinin %${pct}` : `${pct}% of your cash`);
      // and the household says why it is short, from its own book
      expect(s.pending!.body.length).toBeGreaterThan(80);
    }
  });
});

describe('Economy V2.1: what comes back at the hand-over', () => {
  it('a real open loan is always the hand-over question, whatever the dice and whoever decided last', () => {
    const s = founderAt63(8);
    const hh = askNow(s, 0.8 * col(s));
    choose(s, 'lend');
    answer(s);
    // a later, unrelated note in the book by someone else must not hide the debt
    hh.decisions.push({ y: s.year, gen: s.dynasty.generation, byId: 'someone', byName: 'Ali', kind: 'meet', opt: 'social:go', from: hh.decisions.length - 1 });
    const p = handOver(s);
    expect(hh.claim!.state).toBe('open');
    expect(p?.id).toBe('base.hh_heir');
    expect(p!.choices).toEqual(['collect', 'extend', 'forgive']);
    // the card tells the loan that is open, not the note
    expect(hh.decisions[hh.heirDue ?? -1]?.kind ?? 'lent').toBe('lent');
  });

  it('a loan paid back in full is a finished story: no new ₺240,000 request at the hand-over', () => {
    const s = founderAt63(8);
    const hh = askNow(s, 0.8 * col(s));
    choose(s, 'lend');
    answer(s);
    // paid back in full
    hh.claim!.paidTotal = hh.claim!.principal;
    hh.claim!.remaining = 0;
    hh.claim!.state = 'closed';
    const p = handOver(s);
    expect(p?.id === 'base.hh_heir' && p.choices.includes('lend2')).toBe(false);
    expect(hh.heirDue).toBeUndefined();
    // an older save (or a loan paid off before the child could come) still waiting with that loan: nothing is asked
    hh.heirDue = hh.decisions.findIndex((d) => d.kind === 'lent');
    expect(heirDueHousehold(s)).toBeUndefined();
    MEMORY_RETURN.gate = false;
    expect(heirDueHousehold(s)?.id).toBe(hh.id);
  });

  it('an answer to a card closes the story: the next heir is not asked about the same household again', () => {
    const s = founderAt63(11);
    askNow(s, 0.8 * col(s));
    choose(s, 'refuse');
    answer(s);
    MEMORY_RETURN.gate = false;
    const a = handOver(s);
    expect(a?.id).toBe('base.hh_heir');
    const hhId = String(s.pending!.vars.hh);
    choose(s, 'amends');
    answer(s);
    MEMORY_RETURN.gate = true;
    // the heir answered; at the next hand-over that answer is not a new matter (before: it was, every generation)
    const prev = s.player;
    const next = { ...prev, id: 'heir-x' };
    householdsOnInherit(prev, next, s);
    expect(s.households!.list.find((h) => h.id === hhId)!.heirDue).toBeUndefined();
  });

  it('an unfinished story of the old player comes back by its weight: the same save, the same answer; off with weight 0', () => {
    const s = founderAt63(11);
    askNow(s, 0.8 * col(s));
    choose(s, 'refuse');
    answer(s);
    const prev = s.player;
    const next = { ...prev, id: 'heir-y' };
    const copy = JSON.parse(JSON.stringify(s)) as GameState;
    householdsOnInherit(prev, next, s);
    householdsOnInherit(copy.player, { ...copy.player, id: 'heir-y' }, copy);
    const due = (g: GameState) => g.households!.list.map((h) => h.heirDue ?? null);
    expect(due(s)).toEqual(due(copy));
    // the roll itself: weight 1 always, 0 never, in between stable
    expect(resurfaces(s, 'hh1', 2050, 2, 'handover', 1)).toBe(true);
    expect(resurfaces(s, 'hh1', 2050, 2, 'handover', 0)).toBe(false);
    expect(resurfaces(s, 'hh1', 2050, 2, 'handover', GEN_WEIGHTS[1])).toBe(resurfaces(s, 'hh1', 2050, 2, 'handover', GEN_WEIGHTS[1]));
    // across many stories the parents' weight (60%) is about the share that comes back
    let hits = 0;
    for (let i = 0; i < 2000; i++) if (resurfaces(s, `hh${i}`, 2000 + (i % 50), 2, 'handover', GEN_WEIGHTS[1])) hits++;
    expect(hits / 2000).toBeGreaterThan(0.55);
    expect(hits / 2000).toBeLessThan(0.65);
  });
});

describe('Economy V2.1: cooldowns', () => {
  it('every answer has a kind of return; settling an open loan is not an optional return', () => {
    const d = (kind: string, opt?: string) => ({ y: 1, gen: 2, byId: 'p', byName: 'P', kind, ...(opt && { opt }) }) as never;
    expect(returnKindOf(d('accept'))).toBe('favour');
    expect(returnKindOf(d('decline'))).toBe('favour');
    expect(returnKindOf(d('amends'))).toBe('refused');
    expect(returnKindOf(d('lend2'))).toBe('loan');
    expect(returnKindOf(d('terms'))).toBe('business');
    expect(returnKindOf(d('meet', 'feud:firm'))).toBe('feud');
    expect(returnKindOf(d('collect'))).toBeUndefined();
    expect(returnKindOf(d('lent'))).toBeUndefined();
  });

  it('one optional story a life, the same family once a generation, the same family and kind once in three, a kind once in two', () => {
    const s = founderAt63(8);
    const hh = neighbour(s)!;
    const g = s.dynasty.generation;
    expect(returnedThisLife(s)).toBe(false);
    hh.decisions.push({ y: s.year, gen: g, byId: s.player.id, byName: s.player.firstName, kind: 'meet', opt: 'social:go', from: 0 });
    expect(returnedThisLife(s)).toBe(true);
    expect(memoryMeeting(s)).toBeUndefined();
    expect(familyCooled(s, hh.id, g)).toBe(true);
    expect(familyCooled(s, hh.id, g + 1)).toBe(false);
    expect(familyCooled(s, hh.id, g + 1, 'social')).toBe(true);
    expect(familyCooled(s, hh.id, g + 2, 'social')).toBe(true);
    expect(familyCooled(s, hh.id, g + 3, 'social')).toBe(false);
    expect(kindCooled(s, 'social', g + 1)).toBe(true);
    expect(kindCooled(s, 'social', g + 2)).toBe(false);
    expect(kindCooled(s, 'feud', g + 1)).toBe(false);
  });

  it('the meeting mix only says which kind: there is no "none" share any more (the weight says whether)', () => {
    expect(MEETING_MIX.none).toBe(0);
    expect(Object.values(MEETING_MIX).reduce((a, x) => a + x, 0)).toBe(50);
  });
});

describe('Economy V2.1: on play and with old saves', () => {
  // playtest round 8: new seeds; on the old eight most founders now die before 62 (over 600 lives as many reach it as before)
  it('eight dynasties, up to five generations: optional stories at well under every hand-over, never the same loan request again', { timeout: 300_000 }, () => {
    let handovers = 0;
    let optional = 0;
    const lend2: string[] = [];
    for (const seed of [8, 28, 48, 68, 88, 108, 128, 148]) {
      const s = start(seed);
      for (let gen = 1; gen <= 5; gen++) {
        let seen: string[] = [];
        while (!s.dead && !(canPassTorch(s) && s.year - s.player.birthYear >= 62)) {
          ageUp(s);
          seen.push(...answer(s, { 'base.hh_ask': 'lend', 'base.hh_heir': 'lend2' }));
          if (s.year - s.player.birthYear > 110) break;
        }
        if (gen > 1) {
          handovers++;
          if (seen.some((x) => /hh_(memory|meet)|hh_heir:(amends|distance|accept|decline|lend2|refuse2)/.test(x))) optional++;
          lend2.push(...seen.filter((x) => x.endsWith(':lend2')));
        }
        if (gen === 5 || s.dead) break;
        passTorch(s, torchHeirs(s)[0].person.id);
        continueAsChild(s, s.dead!.heirId!);
        seen = answer(s, { 'base.hh_heir': 'lend2' });
        lend2.push(...seen.filter((x) => x.endsWith(':lend2')));
        if (seen.some((x) => /hh_heir:(amends|distance|accept|decline|lend2|refuse2)/.test(x))) optional++;
      }
    }
    expect(handovers).toBeGreaterThanOrEqual(12);
    // before: 76–83% of hand-overs (memory-freq.ts, 200 dynasties); the same request was 67% of hand-overs
    expect(optional / handovers).toBeLessThan(0.6);
    expect(lend2).toEqual([]);
  });

  it('a real save from the V2 UI play (generation 5, an open loan from the old card) loads, plays on and hands the debt to the next heir', { timeout: 120_000 }, () => {
    const raw = JSON.parse(readFileSync(new URL('./fixtures/econ-v2-ui-save-g5.json', import.meta.url), 'utf8'));
    const res = checkGame(raw);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const s = res.game;
    const hh = s.households!.list.find((h) => h.id === 'hh13')!;
    expect(hh.claim!.state).toBe('open');
    // a few years: the loan is repaid once a year at most, nothing in the book is lost
    const n = hh.decisions.length;
    toAge(s, s.year - s.player.birthYear + 5);
    expect(hh.decisions.length).toBeGreaterThanOrEqual(n);
    expect(hh.claim!.paidTotal + hh.claim!.remaining).toBe(hh.claim!.principal);
    if (hh.claim!.state === 'open') {
      const prev = s.player;
      const next = { ...prev, id: 'heir-z' };
      householdsOnInherit(prev, next, s);
      expect(hh.heirDue).toBeDefined();
      expect(hh.claim!.lenderId).toBe('heir-z');
    }
  });
});
