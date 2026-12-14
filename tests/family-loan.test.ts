// Family-loan pilot (Doruk, 2026-12-14): one family, one hand-over, two meaningful outcomes. The first generation lends
// a sibling money for a shop or refuses; the heir inherits the claim (or the rift) and decides again.
import { describe, expect, it } from 'vitest';
import { ageUp, canPassTorch, canRewind, choose, continueAsChild, newGame, passTorch, torchHeirs } from '../src/engine/game';
import { cashStatements } from '../src/engine/cash-ledger';
import { checkGame } from '../src/platform/save-guard';
import { packNetWorth } from '../src/content/registry';
import { familyLoanAmount, familyLoanClaims, familyLoanOnInherit, FAMILY_LOAN_START_AGE, HEIR_EFFECTS } from '../src/content/base/family-loan';
import type { GameState, Lang, Person } from '../src/engine/types';

const profile = (lang: Lang) => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } });

function start(seed: number, lang: Lang = 'tr'): GameState {
  return newGame(
    { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed, scenario: 'family_loan' },
    profile(lang),
  );
}

/** Answers whatever is open: `prefer` when offered, otherwise the first open choice. */
function answer(s: GameState, prefer?: string): string[] {
  const seen: string[] = [];
  let guard = 0;
  while (s.pending && guard++ < 8) {
    const open = s.pending.choices.filter((c) => !c.disabled);
    const pick = open.find((c) => c.id === prefer) ?? open[0];
    seen.push(`${s.pending.eventId}:${pick.id}`);
    choose(s, pick.id);
  }
  return seen;
}

/** Plays the first life from the start to the hand-over (or a death) and continues as the heir. */
function toHeir(s: GameState): { prevId: string } {
  const prevId = s.player.id;
  let guard = 0;
  while (!canPassTorch(s) && !s.dead && guard++ < 8) {
    ageUp(s);
    answer(s);
  }
  if (!s.dead) expect(passTorch(s, torchHeirs(s)[0].person.id)).toBe(true);
  const heirId = s.dead!.heirId ?? torchHeirs(s)[0]?.person.id;
  continueAsChild(s, heirId!);
  return { prevId };
}

const borrower = (s: GameState): Person => Object.values(s.people).find((q) => q.familyLoan)!;
/** The shop loan's repayments in a year: the familyLoanIn row less what neighbour households paid back that year (households.ts). */
const householdsIn = (s: GameState, year: number) =>
  (s.households?.list ?? []).flatMap((h) => h.log).filter((e) => e.y === year && (e.k === 'paid' || e.k === 'repaid')).reduce((a, e) => a + (e.amt ?? 0), 0);
const loanIn = (s: GameState, year: number) =>
  (cashStatements(s).find((st) => st.year === year)?.rows.filter((r) => r.key === 'familyLoanIn').reduce((a, r) => a + r.amount, 0) ?? 0) - householdsIn(s, year);

function play(seed: number, first: 'lend' | 'refuse', heir?: string, years = 3, lang: Lang = 'tr') {
  const s = start(seed, lang);
  answer(s, first);
  const { prevId } = toHeir(s);
  const summary = s.pending ? { id: s.pending.eventId, body: s.pending.body, choices: s.pending.choices.map((c) => c.id) } : undefined;
  if (heir) answer(s, heir);
  for (let y = 0; y < years && !s.dead; y++) {
    ageUp(s);
    answer(s);
  }
  return { s, summary, prevId };
}

const SEEDS = [11, 12, 21, 34];

describe('family-loan pilot: the start', () => {
  it('starts at 63 with a spouse, an adult heir, a younger sibling, a mortgage and the loan question open', () => {
    for (const lang of ['tr', 'en'] as const) {
      const s = start(5, lang);
      const p = s.player;
      expect(s.year - p.birthYear).toBe(FAMILY_LOAN_START_AGE);
      expect(p.relations.map((r) => r.kind)).toEqual(expect.arrayContaining(['spouse', 'child', 'sibling']));
      expect(p.home.owned && p.home.loan?.yearsLeft).toBe(7);
      expect(s.pending?.eventId).toBe('base.fl_ask');
      expect(s.pending?.choices.map((c) => c.id)).toEqual(['lend', 'refuse']);
      // the mantel clock cannot wind the story's question away
      if (s.dynasty.heirlooms.some((x) => x.defId === 'clock')) expect(canRewind(s)).toBe(false);
      // the question shows the amount, the instalment, the savings and the mortgage
      expect(s.pending?.body).toMatch(lang === 'tr' ? /borç verir misin.*Bankada.*Konut kredin.*kalır/ : /lend me.*In the bank.*Your mortgage.*is left/);
      expect(`${s.pending?.title} ${s.pending?.body}`).not.toMatch(/undefined|NaN/);
      for (const l of p.log) expect(l.text).not.toMatch(/undefined|NaN/);
    }
  });

  it('a normal start stays as it was', () => {
    const s = newGame({ firstName: 'Nur', lastName: 'Aksoy', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 5 }, profile('tr'));
    expect(s.year - s.player.birthYear).toBe(0);
    expect(s.player.ext?.familyLoanPilot).toBeUndefined();
    expect(s.pending).toBeNull();
  });

  it('lending moves the money once and shows on this year’s statement', () => {
    const s = start(5);
    const before = s.player.money;
    answer(s, 'lend');
    const amt = familyLoanAmount('tr');
    expect(s.player.money).toBe(before - amt);
    const st = cashStatements(s)[0];
    expect(st.rows.find((r) => r.key === 'familyLoanOut')?.amount).toBe(-amt);
    expect(borrower(s).siblingBusiness?.remaining).toBe(amt);
    expect(familyLoanClaims(s)).toBe(amt);
  });
});

describe('family-loan pilot: different first decisions, different heirs', () => {
  it('a loan leaves the heir a claim to manage; a refusal leaves a rift to mend', () => {
    for (const seed of SEEDS) {
      const lent = play(seed, 'lend', undefined, 0);
      const refused = play(seed, 'refuse', undefined, 0);
      expect(lent.summary?.id).toBe('base.fl_heir');
      expect(refused.summary?.id).toBe('base.fl_heir');
      expect(lent.summary?.choices).toEqual(['collect', 'extend']);
      expect(refused.summary?.choices).toEqual(['help', 'distance']);
      // one summary says what came to the heir, which decision it came from and what they can do now
      expect(lent.summary?.body).toMatch(/Şimdi elinde.*alacak.*borç vermesinden doğdu.*Karar senin/);
      expect(refused.summary?.body).toMatch(/Şimdi elinde.*borcu vermedi.*Karar senin/);
    }
  });

  it('the borrower is in the heir’s family as an aunt or uncle on the right side', () => {
    const { s, prevId } = play(11, 'lend', 'collect', 0);
    const q = borrower(s);
    const rel = s.player.relations.find((r) => r.personId === q.id);
    expect(rel?.kind).toBe('aunt');
    expect(rel?.side).toBe(s.people[prevId].gender === 'female' ? 'mother' : 'father');
  });
});

describe('family-loan pilot: the heir’s two decisions', () => {
  it('keeping the terms and extending them give different money and different relations', () => {
    for (const seed of SEEDS) {
      const keep = play(seed, 'lend', 'collect', 3);
      const ext = play(seed, 'lend', 'extend', 3);
      const qk = borrower(keep.s);
      const qe = borrower(ext.s);
      const b = qe.siblingBusiness!;
      // extended: half the instalment, every year, from wages, until it is paid
      expect(b.fromWages).toBe(true);
      expect(b.instalment).toBe(Math.ceil(b.principal / 8));
      const y0 = ext.s.dynasty.lives[0].deathYear;
      for (let y = y0 + 1; y <= ext.s.year; y++) {
        const owedBefore = b.remaining + loanIn(ext.s, y) + [...Array(ext.s.year - y)].reduce((a, _, i) => a + loanIn(ext.s, y + 1 + i), 0);
        expect(loanIn(ext.s, y)).toBe(Math.min(b.instalment!, owedBefore));
      }
      // the statements differ, and the relations move in opposite directions
      const sum = (s: GameState) => [...Array(3)].reduce((a, _, i) => a + loanIn(s, y0 + 1 + i), 0);
      expect(sum(keep.s)).not.toBe(sum(ext.s));
      const close = (s: GameState, id: string) => s.player.relations.find((r) => r.personId === id)!.closeness;
      expect(qk.familyLoan?.heirChoice).toBe('collect');
      expect(qe.familyLoan?.heirChoice).toBe('extend');
      expect(close(ext.s, qe.id)).toBeGreaterThan(close(keep.s, qk.id));
    }
    expect(HEIR_EFFECTS.extend.kin).toBeGreaterThan(0);
    expect(HEIR_EFFECTS.collect.kin).toBeLessThan(0);
  });

  it('helping costs money now and warms the relation; keeping away costs nothing and cools it', () => {
    const help = play(11, 'refuse', 'help', 0);
    const away = play(11, 'refuse', 'distance', 0);
    const gift = cashStatements(help.s)[0].rows.filter((r) => r.key === 'family' && r.amount < 0).reduce((a, r) => a + r.amount, 0);
    expect(gift).toBeLessThan(0);
    expect(help.s.player.money - away.s.player.money).toBe(gift);
    const close = (s: GameState) => s.player.relations.find((r) => r.personId === borrower(s).id)!.closeness;
    expect(close(help.s)).toBeGreaterThan(close(away.s));
  });
});

describe('family-loan pilot: consistency at the hand-over', () => {
  it('the claim, the mortgage and the cash pass once and are never paid twice', () => {
    const s = start(12);
    answer(s, 'lend');
    let guard = 0;
    while (!canPassTorch(s) && !s.dead && guard++ < 8) {
      ageUp(s);
      answer(s);
    }
    const q = borrower(s);
    const owed = q.siblingBusiness!.remaining;
    const loan = { ...s.player.home.loan! };
    const prev = s.player;
    passTorch(s, torchHeirs(s)[0].person.id);
    const worth = s.dead!.netWorth;
    expect(worth).toBeGreaterThanOrEqual(owed); // the claim counts as wealth (in kind)
    continueAsChild(s, s.dead!.heirId!);
    const b = q.siblingBusiness!;
    expect(b.lenderId).toBe(s.player.id);
    expect(b.remaining).toBe(owed);
    expect(b.inheritedFrom).toBe(prev.id);
    expect(s.player.home.loan).toMatchObject({ balance: loan.balance, payment: loan.payment, yearsLeft: loan.yearsLeft });
    expect(familyLoanClaims(s)).toBe(owed);
    expect(packNetWorth(s)).toBeGreaterThanOrEqual(owed);
    // a second settlement finds nothing to move and adds no second aunt or uncle
    const rels = s.player.relations.length;
    familyLoanOnInherit(prev, s.player, s);
    expect(s.player.relations.length).toBe(rels);
    // the year of the hand-over was already collected by the parent: no second payment in it
    answer(s, 'collect');
    expect(loanIn(s, s.year)).toBe(0);
    // over the next years, every unit the heir received came off the claim
    let got = 0;
    for (let y = 0; y < 4; y++) {
      ageUp(s);
      answer(s);
      got += loanIn(s, s.year);
    }
    expect(owed - b.remaining).toBe(got);
  });
});

describe('family-loan pilot: saves and repeatability', () => {
  const roundTrip = (s: GameState): GameState => {
    const c = checkGame(JSON.parse(JSON.stringify(s)));
    expect(c.ok).toBe(true);
    return (c as { game: GameState }).game;
  };

  it('a save before and after each decision reopens as the same game and plays on the same', () => {
    const s = start(21);
    const a = roundTrip(s);
    expect(JSON.stringify(a)).toBe(JSON.stringify(s));
    answer(s, 'lend');
    answer(a, 'lend');
    expect(JSON.stringify(a)).toBe(JSON.stringify(s));
    toHeir(s);
    const b = roundTrip(s);
    expect(b.pending?.eventId).toBe('base.fl_heir');
    answer(s, 'extend');
    answer(b, 'extend');
    const c = roundTrip(s);
    for (let y = 0; y < 3; y++) {
      for (const g of [s, b, c]) {
        ageUp(g);
        answer(g);
      }
    }
    // Pre-existing engine quirk, not the pilot's: continueAsChild copies the heir with a shallow spread, so in memory the
    // player's stats object is the same as the heir's old record in `people` and both move; after a reload they are two
    // objects. That stale record is the only difference; everything the game reads matches.
    const comparable = (g: GameState) => JSON.stringify({ ...g, people: { ...g.people, [g.player.id]: undefined } });
    expect(comparable(b)).toBe(comparable(s));
    expect(comparable(c)).toBe(comparable(s));
  });

  it('the same seed and the same answers give the same family, in both languages', () => {
    for (const lang of ['tr', 'en'] as const) {
      const one = play(34, 'lend', 'collect', 4, lang).s;
      const two = play(34, 'lend', 'collect', 4, lang).s;
      expect(JSON.stringify(two)).toBe(JSON.stringify(one));
    }
  });

  it('a save from before the pilot (no pilot fields) opens and plays', () => {
    const s = newGame({ firstName: 'Nur', lastName: 'Aksoy', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 9 }, profile('tr'));
    const g = roundTrip(s);
    for (let y = 0; y < 5; y++) {
      ageUp(g);
      answer(g);
    }
    expect(g.player.ext?.familyLoanPilot).toBeUndefined();
  });
});
