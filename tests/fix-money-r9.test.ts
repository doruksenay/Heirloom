import { afterEach, describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, estateSettlement, finishLife, newGame, openEvent, passTorch, torchDebt } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findActivity, findEvent, packNetWorth } from '../src/content/registry';
import { getCountry } from '../src/engine/world';
import { homeEquity, type MeansTest } from '../src/engine/economy';
import { econOf, reachStage } from '../src/engine/econ-status';
import { houseState } from '../src/engine/home';
import { bankruptcySale, debtNudge, fileBankruptcy } from '../src/content/base/debt-cascade';
import { ownerEquity, sideBiz, type SideExt } from '../src/content/base/side-business';
import { assetValue, assets } from '../src/content/base/leisure';
import { FEE_USD, swOf } from '../src/content/base/software-state';
import { buy, propOf } from '../src/content/property/holdings';
import { bossState, companyOf, type Company } from '../src/content/shared/boss-state';
import { emergencyTerms } from '../src/content/boss';
import { heldPartnership, type Partnership } from '../src/engine/partnership';
import { breakdownRows } from '../src/ui/EstateBreakdown';
import { torchWords } from '../src/ui/screens/Family';
import { setUiLang } from '../src/i18n/ui';
import type { GameState, Lang, Person } from '../src/engine/types';

// Playtest round 9, money: B1, B2, B4, B5 (t2), E1, E2, E7 (t5), A4 (t1), D3 (t4).

const COL = getCountry('tr').costOfLiving;
const WF = getCountry('tr').wageFactor;
const life = (age = 45, lang: Lang = 'tr', seed = 21): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed },
    { entitlements: ['pack.property', 'pack.boss'], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } },
  );
  s.pending = null;
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.jobId = null;
  p.relations = [];
  p.money = 0;
  p.home = { name: 'Daire', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  return s;
};
const def = (id: string) => findEvent(id)!.def;
const label = (s: GameState, id: string) => s.pending!.choices.find((x) => x.id === id)!.label;
const fmt = (s: GameState, n: number) => makeCtx(s).h.fmt(n);
const worth = (s: GameState) => Math.round(s.player.money + homeEquity(s.player.home) + packNetWorth(s));
const kid = (s: GameState, age = 35): Person => {
  const c = makeCtx(s);
  const q = c.h.newPerson({ age, lastName: 'Kaya' });
  q.jobId = 'teacher';
  c.h.addRelation(q, 'child', 80);
  return q;
};
const insolvent = (s: GameState) => {
  reachStage(s.player, 3, s.year - 1);
  econOf(s.player).insolvent = 2;
  return s;
};
const die = (s: GameState) => {
  s.player.deathCause = 'old age';
  finishLife(s);
};

const shop = (s: GameState) => void ((s.player.ext ??= {}).side = { kind: 'bakery', since: s.year - 10, level: 3, rep: 70, last: 20_000, prevLast: 20_000, kit: 30_000, cash: 12_000 } satisfies SideExt);
const startup = (s: GameState) => void (swOf(s.player).startup = { uid: 'u1', idea: 0, name: 4, founded: s.year - 6, mode: 'side', customers: Math.ceil(COL / (FEE_USD * WF)), cash: 4000, debt: 10, next: s.year, peak: 10 });
const shared = (s: GameState) =>
  void (s.partnerships = [{
    id: 'pt1', hhId: 'none', trade: 'cafe', since: s.year - 4, holderId: s.player.id, holderName: 'Ada', partnerId: 'x', partnerName: 'Can', playerPut: 50_000, partnerPut: 50_000, base: 100_000,
    fittings: 2 * COL, till: COL, state: 'open', lastYear: s.year, due: { kind: 'out', y: s.year, why: 'wants' }, book: [],
  } satisfies Partnership]);
const BUSINESSES: [string, (s: GameState) => void, (s: GameState) => unknown][] = [
  ['a small business', shop, (s) => sideBiz(s.player)],
  ['a software business', startup, (s) => swOf(s.player).startup],
  ['a shared shop with a decision waiting', shared, heldPartnership],
];

describe('111 (B2): bankruptcy counts the small businesses', () => {
  for (const [name, give, held] of BUSINESSES) {
    it(`${name} that covers the debt: no bankruptcy, the sell card offers it at the price it pays`, () => {
      const s = insolvent(life());
      give(s);
      const sale = bankruptcySale(makeCtx(s));
      expect(sale).toBeGreaterThan(0);
      s.player.money = -(sale - 1);
      // even a card already open ends without a bankruptcy
      const t = structuredClone(s);
      openEvent(t, def('base.debt_bankrupt'));
      choose(t, 'file');
      expect(t.player.money).toBe(1);
      expect(econOf(t.player).bankrupt ?? 0).toBe(0);
      expect(t.player.flags.credit_blocked).toBeUndefined();
      expect(debtNudge(makeCtx(s), false)).not.toBe('base.debt_bankrupt');
      openEvent(s, def('base.debt_sell'));
      expect(label(s, 'hold0')).toContain(fmt(s, sale));
      choose(s, 'hold0');
      expect(s.player.money).toBe(1);
      expect(held(s)).toBeFalsy();
    });
    it(`${name} that does not cover it: named on the card, sold, only the rest written off`, () => {
      const s = insolvent(life());
      give(s);
      const debt = 60 * COL;
      s.player.money = -debt;
      const sale = bankruptcySale(makeCtx(s));
      expect(debtNudge(makeCtx(s), false)).toBe('base.debt_bankrupt');
      openEvent(s, def('base.debt_bankrupt'));
      expect(s.pending!.body).toContain(fmt(s, sale));
      expect(s.pending!.body).not.toContain('satacak bir şey kalmadı');
      expect(fileBankruptcy(makeCtx(s))).toEqual({ sold: sale, written: debt - sale });
      expect(held(s)).toBeFalsy();
      expect(s.player.money).toBe(0);
      expect(packNetWorth(s)).toBe(0);
    });
  }
  it('sells a going concern at the price of the game’s own sale, the till included', () => {
    const s = life();
    shop(s);
    expect(bankruptcySale(makeCtx(s))).toBe(ownerEquity(makeCtx(s), sideBiz(s.player)!));
  });
  it('a business worth less than its debts is not something to sell', () => {
    const s = life();
    shop(s);
    sideBiz(s.player)!.payables = 100 * COL;
    expect(bankruptcySale(makeCtx(s))).toBe(0);
  });
});

const firm = (s: GameState, over: Partial<Company> = {}): Company =>
  (bossState(s.player).company = {
    name: 'Rize Altını', industry: 'tea', founded: s.year - 10, founderName: 'Ada', revenue: 100_000, cash: 20_000, employees: 2, hype: 10, ownership: 1,
    stage: 'startup', valuation: 80_000, lastProfit: 5000, gen: 1, guarantee: 2 * COL, ...over,
  });

describe('114 (E1): a company in the red with an emergency guarantee', () => {
  for (const mode of ['death', 'handover'] as const)
    // the torch only goes to a grown heir
    for (const heirAge of mode === 'death' ? [35, 10] : [35])
      it(`${mode}, heir of ${heirAge}: the card is what the heir gets, and the books close`, () => {
        const s = life(70);
        const q = kid(s, heirAge);
        kid(s, 30);
        s.player.money = 20 * COL;
        const comp = firm(s, { cash: -8 * COL, valuation: COL });
        comp.guarantee = emergencyTerms(makeCtx(s), comp).guarantee;
        expect(comp.guarantee).toBe(5 * COL);
        if (mode === 'death') die(s);
        const st = estateSettlement(s, q.id)!;
        if (mode === 'handover') expect(passTorch(s, q.id)).toBe(true);
        continueAsChild(s, q.id);
        const got = s.player.inheritance!;
        expect(got.actual).toBe(st.netWorth);
        expect(worth(s)).toBe(st.netWorth);
        expect(companyOf(s.player)!.guarantee).toBe(mode === 'death' ? 2 * COL : 5 * COL);
        expect(got.writtenOff).toBe(mode === 'death' ? 3 * COL : 0);
        const sib = got.siblings.reduce((a, x) => a + x.amount, 0);
        expect(Math.abs(got.parentNetWorth + got.writtenOff - got.tax - got.packTax - sib - got.kept - got.heirPart)).toBeLessThanOrEqual(3);
        // the parent's own account was in credit: nobody "died owing"
        expect(s.player.log.some((l) => /borçla öldü/.test(l.text))).toBe(false);
      });
});

describe('119 (E2): the family trust is the heir’s on top', () => {
  for (const mode of ['death', 'handover'] as const)
    for (const withFlat of [false, true])
      it(`${mode}${withFlat ? ' with taxed property' : ''}: brothers and sisters get what they would without it`, () => {
        const run = (trust: number) => {
          const s = life(70, 'en');
          const q = kid(s);
          kid(s, 30);
          s.player.money = 40 * COL;
          if (withFlat) for (const id of ['flat', 'flat2', 'auction'] as const) buy(makeCtx(s), id);
          propOf(s.player).trust = trust;
          const before = worth(s);
          if (mode === 'death') die(s);
          const st = estateSettlement(s, q.id)!;
          if (mode === 'handover') passTorch(s, q.id);
          continueAsChild(s, q.id);
          const got = s.player.inheritance!;
          expect(got.actual).toBe(st.netWorth);
          const sib = got.siblings[0].amount;
          expect(Math.abs(before + got.writtenOff - got.tax - got.packTax - (got.propSaleCost ?? 0) - sib - got.kept - got.heirPart)).toBeLessThanOrEqual(3);
          // selling property for its tax costs the heir, trust or not
          return { s, sib, part: got.heirPart + (got.propSaleCost ?? 0), st: got };
        };
        const none = run(0);
        const { s, sib, part, st } = run(2 * COL);
        expect(sib).toBe(none.sib);
        // (at a hand-over the parent may pay the others for the property from what they keep)
        if (!withFlat) expect(Math.abs(part - sib - 2 * COL)).toBeLessThanOrEqual(2);
        expect(Math.abs(part - none.part - 2 * COL)).toBeLessThanOrEqual(2);
        const log = s.player.log.map((l) => l.text);
        expect(log.some((t) => /The family trust paid you \S+\d/.test(t))).toBe(true);
        expect(log.some((t) => t.includes('same part as you (the family trust aside)'))).toBe(true);
        expect(breakdownRows(st).find((r) => r.key === 'trust')).toMatchObject({ amount: 2 * COL, sum: false });
        expect(breakdownRows(st).filter((r) => r.sum && !r.total).reduce((a, r) => a + r.amount, 0)).toBe(st.netWorth);
      });
});

describe('116, 128 (B1, B4, B5): money cards do what they say', () => {
  it('the fund really rises by half, and a slice is sold at the new value', () => {
    for (const pick of ['stay', 'trim']) {
      const s = life();
      s.player.money = 10 * COL;
      buy(makeCtx(s), 'stocks');
      propOf(s.player).v.stocks = 100_000;
      openEvent(s, def('prop.boom'));
      const before = s.player.money;
      const button = label(s, 'trim');
      choose(s, pick);
      expect(propOf(s.player).v.stocks).toBe(pick === 'stay' ? 150_000 : 127_500);
      expect(s.player.money - before).toBe(pick === 'stay' ? 0 : 22_275);
      expect(button).toContain(fmt(s, 22_275));
    }
  });
  it('gold stays with the player as a thing, and can be sold', () => {
    const s = life();
    s.player.money = COL;
    const before = worth(s);
    openEvent(s, def('prop.gold'));
    choose(s, 'buy');
    const [gold] = assets(s.player);
    expect(gold).toMatchObject({ kind: 'gold', price: COL - s.player.money });
    expect(before - worth(s)).toBe(gold.price - assetValue(gold, s.year)); // only the dealer's margin
    openEvent(s, def('base.lz_sell'));
    expect(label(s, 'a0')).toContain('bir torba küçük altın');
    choose(s, 'a0');
    expect(assets(s.player)).toHaveLength(0);
  });
  it('no gold card without room for it', () => {
    const s = life();
    s.player.ext = { ...s.player.ext, assets: Array.from({ length: 8 }, () => ({ kind: 'watch', price: 1, year: s.year, seed: 1 })) };
    expect(def('prop.gold').when!(makeCtx(s))).toBe(false);
  });
  it('a deposit needs the money it locks away', () => {
    const s = life();
    const sum = Math.round(10_000 * WF);
    for (const money of [-2000, sum - 1]) {
      s.player.money = money;
      expect(def('prop.deposit').when!(makeCtx(s))).toBe(false);
      openEvent(s, def('prop.deposit'));
      expect(s.pending!.choices.find((x) => x.id === 'lock')!.disabled).toBe(true);
    }
    s.player.money = sum;
    expect(def('prop.deposit').when!(makeCtx(s))).toBe(true);
    openEvent(s, def('prop.deposit'));
    expect(label(s, 'lock')).toContain(fmt(s, sum));
    choose(s, 'lock');
    expect(s.player.money).toBe(sum + Math.round(400 * WF));
  });
  it('the pension card does not promise a return', () => {
    const s = life();
    s.player.money = COL;
    openEvent(s, def('prop.pension'));
    expect(label(s, 'add')).toContain(fmt(s, 600 * WF));
    choose(s, 'add');
    expect(s.player.log[s.player.log.length - 1].text).not.toContain('Otuz yıl sonra');
  });
});

describe('130a, 136 (E7): the listing', () => {
  for (const lang of ['tr', 'en'] as const)
    it(`says its terms first and names the panel's value (${lang})`, () => {
      const s = life(45, lang);
      firm(s, { stage: 'scaleup', valuation: 30_000_000, revenue: 20_000_000, cash: 3_000_000, ownership: 0.6 });
      const a = findActivity(s.enabledPacks, 'boss_ipo')!;
      const c = makeCtx(s);
      const terms = (a.description as (x: typeof c) => string)(c);
      for (const x of ['15', '60', '51']) expect(terms).toContain(x);
      expect(terms).toMatch(lang === 'tr' ? /satamaz.*bozduramazsın/ : /cannot sell the company or cash in your shares/);
      openEvent(s, def('boss.x_ipo_bankers'));
      expect(s.pending!.body).toContain(terms);
      s.pending = null;
      const line = a.run(c) as string;
      const panel = packNetWorth(s);
      expect(line).toContain(c.h.fmt(panel));
    });
});

describe('135 (A4): the hand-over preview counts the year-end true-up of the support', () => {
  for (const debt of [false, true])
    it(debt ? 'in debt' : 'with savings', () => {
      const s = life(68);
      const q = kid(s);
      kid(s, 30);
      s.player.retired = true;
      s.player.money = debt ? -COL : 5 * COL;
      ageUp(s);
      s.pending = null;
      s.player.money = debt ? -COL : 5 * COL;
      // support paid on an estimate that was too low an income: the rest of the year it is clawed back
      econOf(s.player).mt = { y: s.year, g: COL, t: 0.75, est: 0, paid: COL + 742 } satisfies MeansTest;
      const st = estateSettlement(s, q.id)!;
      const owed = torchDebt(s);
      expect(econOf(s.player).mt).toBeDefined(); // the preview writes nothing
      expect(st.cash).toBe((debt ? -COL : 5 * COL) - 742);
      expect(passTorch(s, q.id)).toBe(true);
      continueAsChild(s, q.id);
      expect(s.player.inheritance!.actual).toBe(st.netWorth);
      expect(s.player.inheritance!.debt).toBe(owed);
    });
});

describe('118 (D3): the hand-over sentence with several heirs', () => {
  afterEach(() => setUiLang('en'));
  for (const lang of ['tr', 'en'] as const)
    for (const owned of [true, false])
      it(`${lang}, ${owned ? 'a home' : 'renting'}`, () => {
        setUiLang(lang);
        const s = life(68, lang);
        const q = kid(s);
        s.player.money = 100 * COL;
        if (owned) s.player.home = { name: 'Ev', value: COL, owned: true, furniture: [] };
        const half = lang === 'tr' ? new RegExp(`yarısı ${q.firstName}`) : /and half your savings; the rest/;
        expect(torchWords(s, q)).toMatch(half);
        kid(s, 30);
        const text = torchWords(s, q);
        expect(text).not.toMatch(half);
        expect(text).toMatch(lang === 'tr' ? /yarısı 2 mirasçı arasında/ : /shared between 2 heirs/);
        expect(text).not.toContain('{');
        expect(/\bEv\b|home/.test(text)).toBe(owned);
      });
});
