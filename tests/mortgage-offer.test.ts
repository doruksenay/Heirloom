import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, lastYearMoney, newGame, openEvent } from '../src/engine/game';
import { BUY_COST, BUY_RESERVE, homeBudgetPreview, homePurchaseQuote, listingOptions, marketPrice, moveTo } from '../src/content/base/activities-home';
import { getCountry } from '../src/engine/world';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { mortgagePayoff, newMortgage } from '../src/engine/economy';
import { currentTier, homeTier, houseState, type HomeTier } from '../src/engine/home';
import type { GameState } from '../src/engine/types';
import { checkGame } from '../src/platform/save-guard';

const offer = findEvent('base.mortgage')!.def;
const flat = homeTier('flat')!;
const cities = { tr: 'Zonguldak', us: 'Denver', jp: 'Tokyo' };

function renter(country: keyof typeof cities = 'tr', age = 30, seed = 11): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: country, city: cities[country], seed }, {
    entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: country === 'tr' ? 'tr' : 'en' },
  });
  s.player.birthYear = s.year - age;
  s.player.relations = [];
  s.player.money = 20_000;
  s.player.stats.health = 100;
  s.player.education = 'university';
  s.player.major = 'engineering';
  s.player.home = { name: 'Rental', owned: false, value: 0, furniture: ['sofa_basic'], stored: ['rug_kilim'] };
  makeCtx(s).h.setJob('engineer');
  return s;
}

function reload(s: GameState): GameState {
  const loaded = checkGame(JSON.parse(JSON.stringify(s)));
  if (!loaded.ok) throw new Error(loaded.problems.join(', '));
  expect(loaded.repaired).toEqual([]);
  return loaded.game;
}

function quoteForFlat(s: GameState) {
  const quote = homePurchaseQuote(makeCtx(s), 'flat');
  if (!quote?.loan) throw new Error('Expected a loan for the flat');
  return { ...quote, loan: quote.loan };
}

function openBankOffer(s: GameState): void {
  expect(offer.when?.(makeCtx(s))).toBe(true);
  expect(openEvent(s, offer)).toBe(true);
  expect(s.pending?.choices.find((choice) => choice.id === 'sign')?.disabled).toBe(false);
}

function oldBankOffer(s: GameState): void {
  s.pending = {
    eventId: offer.id,
    category: 'money',
    title: 'Banka sana konut kredisi teklif ediyor.',
    body: '₺2.700.000 değerinde bir daire. Yüzde yirmi peşin, gerisi uzun yıllara yayılıyor.',
    choices: [{ id: 'sign', label: 'Kâğıtları imzala' }, { id: 'rent', label: 'Kirada devam' }],
    vars: { amt: 67_500 },
  };
}

function disclosedTerms(s: GameState): string {
  const labels = s.pending?.choices.map((choice) => choice.label) ?? [];
  return [s.pending?.body, ...labels].join(' ');
}

function advance(s: GameState): void {
  const year = s.year;
  ageUp(s);
  expect(s.year).toBe(year + 1);
  expect(s.dead).toBeNull();
}

function settleEvents(s: GameState): void {
  for (let i = 0; s.pending && i < 8; i++) {
    const options = s.pending.choices.filter((choice) => !choice.disabled);
    const choice = options.find((option) => ['none', 'later', 'stay', 'skip', 'leave'].includes(option.id)) ?? options[0];
    if (!choice) throw new Error(`No enabled choice for ${s.pending.eventId}`);
    choose(s, choice.id);
  }
  expect(s.pending).toBeNull();
}

describe('home mortgage settlement', () => {
  it('keeps the bank letter targeted while a buyer can qualify directly through a listing', () => {
    const s = renter('us');
    // V2.1 task 6: the savings pay the buying costs and the down payment, and a reserve stays in the bank if the bank lends it
    s.player.money = 29_000;
    const q = quoteForFlat(s);
    expect(q.down + (q.fee ?? 0) + (q.reserve ?? 0)).toBe(29_000);
    expect(offer.when?.(makeCtx(s))).toBe(false);
    s.player.money = 30_000;
    expect(offer.when?.(makeCtx(s))).toBe(true);
  });

  it('turns the Turkish ₺800,000 savings example into a down payment and a real loan', () => {
    const s = renter();
    const oldHome = structuredClone(s.player.home);
    const before = structuredClone(s);
    const quote = quoteForFlat(s);
    expect(s).toEqual(before);

    // V2.1 task 6: the city's market price (list ₺2.12M × the Zonguldak index this year), 3% buying costs, half a year of
    // living costs kept in the bank, the rest of the ₺800,000 as the down payment
    const col = getCountry('tr').costOfLiving;
    const price = marketPrice(makeCtx(s), flat);
    const fee = Math.round(price * BUY_COST);
    const reserve = Math.round(BUY_RESERVE * col);
    expect(quote).toMatchObject({
      price, fee, reserve, down: 20_000 - fee - reserve,
      loan: { principal: price - (20_000 - fee - reserve), rate: 0.1, term: 20, yearsLeft: 20 },
    });
    openBankOffer(s);
    expect(s.player.money).toBe(20_000);
    expect(s.player.home).toEqual(oldHome);
    const { h } = makeCtx(s);
    for (const amount of [quote.price, quote.down, quote.loan.payment, fee, reserve]) expect(disclosedTerms(s)).toContain(h.fmt(amount));
    expect(disclosedTerms(s)).toMatch(/20\s*yıl/);

    const declined = reload(s);
    choose(declined, 'rent');
    expect(declined.player.money).toBe(20_000);
    expect(declined.player.home).toEqual(oldHome);

    const reopened = reload(s);
    choose(reopened, 'sign');
    expect(reopened.player.money).toBe(reserve);
    expect(reopened.player.home).toMatchObject({
      owned: true, value: quote.price, loan: quote.loan, furniture: oldHome.furniture, stored: oldHome.stored,
    });
    expect(currentTier(reopened.player)).toBe('flat');
    expect(reopened.player.achievements).toContain('homeowner');
    expect(Math.abs(mortgagePayoff(reopened.player.home.loan) - quote.loan.principal)).toBeLessThan(10);

    const completed = reload(reopened);
    const once = structuredClone(completed);
    choose(completed, 'sign');
    expect(completed).toEqual(once);
  });

  it('uses the same visible quote and settlement when buying the flat through the listings', () => {
    let listing: GameState | undefined;
    for (let seed = 1; seed <= 12; seed++) {
      const s = renter('tr', 30, seed);
      doActivity(s, 'home_search');
      if (s.pending?.eventId === 'base.home_listings' && s.pending.vars.loan === 'flat') {
        listing = s;
        break;
      }
    }
    if (!listing) throw new Error('No flat was drawn from otherwise affordable listings');
    const quote = quoteForFlat(listing);
    const { h } = makeCtx(listing);
    expect(listing.player.money).toBe(20_000);
    expect(listing.player.home.loan).toBeUndefined();
    expect(listing.pending?.choices.find((choice) => choice.id === 'loan')?.disabled).toBe(false);
    for (const amount of [quote.price, quote.down, quote.loan.payment]) expect(disclosedTerms(listing)).toContain(h.fmt(amount));

    const bank = renter();
    openBankOffer(bank);
    choose(bank, 'sign');
    choose(listing, 'loan');
    expect(listing.pending).toBeNull();
    expect(listing.player.money).toBe(bank.player.money);
    expect(listing.player.home).toEqual(bank.player.home);
  });

  it('uses country rates and the shorter repayment term for an older borrower', () => {
    function samePrincipal(country: keyof typeof cities, age = 30) {
      const s = renter(country, age);
      const price = marketPrice(makeCtx(s), flat);
      s.player.money = price - 12_000 + Math.round(price * BUY_COST) + Math.round(BUY_RESERVE * getCountry(country).costOfLiving);
      return quoteForFlat(s).loan;
    }

    const japan = samePrincipal('jp');
    const america = samePrincipal('us');
    const turkey = samePrincipal('tr');
    expect([japan.rate, america.rate, turkey.rate]).toEqual([0.015, 0.055, 0.10]);
    for (const loan of [japan, america, turkey]) expect(loan).toMatchObject({ principal: 12_000, term: 20 });
    expect(japan.payment).toBeLessThan(america.payment);
    expect(america.payment).toBeLessThan(turkey.payment);
    const older = samePrincipal('tr', 55);
    expect(older.term).toBe(15);
    expect(older.payment).toBeGreaterThan(turkey.payment);
  });

  it.each([
    { reason: 'insufficient income', change: (s: GameState) => makeCtx(s).h.setJob('newspaper') },
    { reason: 'insufficient deposit', change: (s: GameState) => { s.player.money = 10_000; } },
  ])('rejects both the bank offer and the corresponding listing for $reason', ({ change }) => {
    const s = renter();
    change(s);
    const c = makeCtx(s);
    expect(offer.when?.(c)).toBe(false);
    expect(homePurchaseQuote(c, 'flat')).toBeUndefined();
    expect(listingOptions(c)).not.toContainEqual({ tier: 'flat', mode: 'buy', loan: true });

    oldBankOffer(s);
    const reopened = reload(s);
    const before = structuredClone(reopened.player);
    choose(reopened, 'sign');
    expect(reopened.pending).toBeNull();
    expect(reopened.player.money).toBe(before.money);
    expect(reopened.player.home).toEqual(before.home);
  });

  it.each([
    { reason: 'below the offer age', change: (s: GameState) => { s.player.birthYear = s.year - 27; } },
    { reason: 'above the offer age', change: (s: GameState) => { s.player.birthYear = s.year - 56; } },
    { reason: 'already an owner', change: (s: GameState) => {
      s.player.home = { ...s.player.home, owned: true, value: 40_000, loan: newMortgage(22_000, 30, 'tr') };
    } },
  ])('cannot debit an old open bank offer when $reason', ({ change }) => {
    const s = renter();
    oldBankOffer(s);
    change(s);
    const reopened = reload(s);
    expect(offer.when?.(makeCtx(reopened))).toBe(false);
    const before = structuredClone(reopened.player);
    choose(reopened, 'sign');
    expect(reopened.pending).toBeNull();
    expect(reopened.player.money).toBe(before.money);
    expect(reopened.player.home).toEqual(before.home);
  });

  it('asks for a fresh sign-off on a legacy quote and updates it again if the cash changes', () => {
    const started = renter();
    oldBankOffer(started);
    const s = reload(started);
    const oldHome = structuredClone(s.player.home);

    choose(s, 'sign');
    expect(s.player.money).toBe(20_000);
    expect(s.player.home).toEqual(oldHome);
    expect(s.pending?.eventId).toBe(offer.id);
    expect(disclosedTerms(s)).toContain(makeCtx(s).h.fmt(quoteForFlat(s).loan.payment));

    s.player.money = 18_000;
    choose(s, 'sign');
    expect(s.player.money).toBe(18_000);
    expect(s.player.home).toEqual(oldHome);
    const quote = quoteForFlat(s);
    expect(s.pending?.eventId).toBe(offer.id);
    expect(disclosedTerms(s)).toContain(makeCtx(s).h.fmt(quote.loan.payment));

    const finalOffer = reload(s);
    choose(finalOffer, 'sign');
    expect(finalOffer.pending).toBeNull();
    expect(finalOffer.player.home.loan).toEqual(quote.loan);
    expect(finalOffer.player.money).toBe(quote.reserve ?? 0);
  });

  it('refreshes a saved listing that never showed the loan terms before transferring money', () => {
    const s = renter();
    s.pending = {
      eventId: 'base.home_listings', category: 'money', title: 'Emlak ilanları', body: 'Üç ilan bulduk.',
      choices: [{ id: 'loan', label: 'Krediyle daire al' }, { id: 'stay', label: 'Olduğun yerde kal' }],
      vars: { loan: 'flat' },
    };
    const reopened = reload(s);
    choose(reopened, 'loan');
    expect(reopened.player.money).toBe(s.player.money);
    expect(reopened.player.home).toEqual(s.player.home);
    expect(reopened.pending?.eventId).toBe('base.home_listings');
    const tier = reopened.pending?.vars.loan as HomeTier;
    const quote = homePurchaseQuote(makeCtx(reopened), tier);
    expect(quote?.loan).toBeDefined();
    expect(disclosedTerms(reopened)).toContain(makeCtx(reopened).h.fmt(quote!.loan!.payment));
  });

  it('reconfirms a saved risky purchase with the instalment and yearly shortfall visible', () => {
    const s = renter();
    s.player.money = 24_000;
    makeCtx(s).h.setJob('retail');
    const quote = quoteForFlat(s);
    const yearly = homeBudgetPreview(makeCtx(s), 'flat', 'buy');
    expect(yearly.now.net).toBeGreaterThan(0);
    expect(yearly.after.net).toBeLessThan(0);
    (s.player.ext ??= {}).homeOffer = { tier: 'flat', mode: 'buy' };
    s.pending = {
      eventId: 'base.home_confirm', category: 'money', title: 'Bütçen yeter mi?', body: 'Yine de satın almak istiyor musun?',
      choices: [{ id: 'anyway', label: 'Yine de satın al' }, { id: 'back', label: 'Vazgeç' }], vars: {},
    };

    const reopened = reload(s);
    choose(reopened, 'anyway');
    expect(reopened.player.money).toBe(24_000);
    expect(reopened.player.home).toEqual(s.player.home);
    expect(reopened.pending?.eventId).toBe('base.home_confirm');
    const { h } = makeCtx(reopened);
    expect(disclosedTerms(reopened)).toContain(h.fmt(quote.loan.payment));
    expect(disclosedTerms(reopened)).toContain(h.fmt(-yearly.after.net));

    choose(reopened, 'anyway');
    expect(reopened.pending).toBeNull();
    expect(reopened.player.home.loan).toEqual(quote.loan);
    expect(reopened.player.money).toBe(quote.reserve ?? 0);
  });

  it('keeps the old home and its loan when financing a replacement is denied', () => {
    const s = renter();
    s.player.money = 12_000;
    s.player.home = { ...s.player.home, owned: true, value: 35_000, loan: newMortgage(28_000, 30, 'tr') };
    houseState(s.player).tier = 'studio';
    expect(quoteForFlat(s).loan).toBeDefined();
    makeCtx(s).h.setJob('newspaper');
    const c = makeCtx(s);
    const before = structuredClone(s.player);
    expect(homePurchaseQuote(c, 'flat')).toBeUndefined();
    moveTo(c, 'flat', 'buy');
    expect(s.player.money).toBe(before.money);
    expect(s.player.home).toEqual(before.home);
  });

  it('applies the previous home’s net proceeds at purchase and clears the current loan when sold', () => {
    const s = renter();
    s.player.money = 12_000;
    s.player.home = { ...s.player.home, owned: true, value: 35_000, loan: newMortgage(28_000, 30, 'tr') };
    houseState(s.player).tier = 'studio';
    const net = Math.round(s.player.home.value * 0.95) - mortgagePayoff(s.player.home.loan);
    const quote = quoteForFlat(s);
    expect(quote.down + (quote.fee ?? 0) + (quote.reserve ?? 0)).toBe(s.player.money + net);

    moveTo(makeCtx(s), 'flat', 'buy');
    expect(s.player.money).toBe(quote.reserve ?? 0);
    expect(s.player.home).toMatchObject({ owned: true, value: quote.price, loan: quote.loan });

    const saleProceeds = Math.round(s.player.home.value * 0.95) - mortgagePayoff(s.player.home.loan);
    const kept = s.player.money;
    doActivity(s, 'home_sell');
    expect(s.pending?.eventId).toBe('base.home_sell');
    expect(s.pending?.body).toContain(makeCtx(s).h.fmt(saleProceeds));
    choose(s, 'flat');
    expect(s.player.money).toBe(kept + saleProceeds);
    expect(s.player.home.owned).toBe(false);
    expect(s.player.home.loan).toBeUndefined();
  });

  it('charges one instalment through the annual budget and clears the final payment once', () => {
    const s = renter();
    openBankOffer(s);
    choose(s, 'sign');
    const loan = s.player.home.loan!;
    const { payment, balance, term } = loan;
    const before = s.player.money;
    advance(s);
    const budget = lastYearMoney(s.player)!;
    expect(budget.lines?.instalment).toBe(payment);
    expect(s.player.money - before).toBe(Math.round(budget.saved));
    expect(s.player.home.loan).toMatchObject({ balance: balance - payment, yearsLeft: term - 1 });
    settleEvents(s);

    loan.balance = payment;
    loan.yearsLeft = 1;
    const finishing = reload(s);
    advance(finishing);
    expect(lastYearMoney(finishing.player)?.lines?.instalment).toBe(payment);
    expect(finishing.player.home.owned).toBe(true);
    expect(finishing.player.home.loan).toBeUndefined();
    settleEvents(finishing);
    advance(finishing);
    expect(lastYearMoney(finishing.player)?.lines?.instalment).toBe(0);
    expect(finishing.player.home.loan).toBeUndefined();
  });
});
