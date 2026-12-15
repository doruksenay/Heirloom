import { describe, expect, it } from 'vitest';
import { continueAsChild, estateSettlement, finishLife, heirCards, heirOwnSavings, newGame, passTorch, setLifestyle, ageUp } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { homeEquity, inheritanceTax, newMortgage } from '../src/engine/economy';
import { packNetWorth } from '../src/content/registry';
import { CLAWBACK_YEARS, type EstateSettlement } from '../src/engine/estate';
import { breakdownRows } from '../src/ui/EstateBreakdown';
import { INVEST } from '../src/engine/family-invest';
import { getCountry } from '../src/engine/world';
import type { GameState, Lang, Person } from '../src/engine/types';

// Econ v2 (2026-12-15, inheritance): one itemised settlement for the heir card and the hand-over; brothers and sisters
// get equal, visible parts; a hand-over cannot wipe debt or duplicate money; the heir's own savings follow their job.

function fresh(seed = 1, country = 'us', lang: Lang = 'en'): GameState {
  return newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
}

interface Setup {
  seed?: number;
  country?: string;
  lang?: Lang;
  age?: number;
  money: number;
  home?: number;
  loan?: number;
  kids?: { age: number; job?: string | null; gender?: 'male' | 'female' }[];
}

function family(o: Setup): { s: GameState; kids: Person[] } {
  const s = fresh(o.seed ?? 1, o.country ?? 'us', o.lang ?? 'en');
  s.player.birthYear = s.year - (o.age ?? 70);
  s.player.stats.health = 85;
  s.player.money = o.money;
  if (o.home) s.player.home = { name: 'House', value: o.home, owned: true, furniture: [], ...(o.loan ? { loan: newMortgage(o.loan, 50, s.player.countryId) } : {}) };
  const c = makeCtx(s);
  const kids = (o.kids ?? [{ age: 42, job: 'teacher' }]).map((k, i) => {
    const q = c.h.newPerson({ age: k.age, gender: k.gender ?? (i % 2 ? 'male' : 'female'), lastName: 'Kaya' });
    if (k.job !== undefined) q.jobId = k.job;
    c.h.addRelation(q, 'child', 80 - i);
    return q;
  });
  return { s, kids };
}

const die = (s: GameState) => {
  s.player.deathCause = 'old age';
  finishLife(s);
};
const worth = (s: GameState) => Math.round(s.player.money + homeEquity(s.player.home) + packNetWorth(s));
const sibSum = (st: EstateSettlement) => st.siblings.reduce((a, x) => a + x.amount, 0);
/** The books close: every unit of the parent's net worth is somewhere (rounding: one unit per share). */
function closes(st: EstateSettlement): void {
  const lhs = st.mode === 'death' ? st.parentNetWorth + st.writtenOff + st.clawback : st.parentNetWorth;
  const rhs = st.tax + st.packTax + sibSum(st) + st.heirPart + (st.mode === 'handover' ? st.kept : 0);
  expect(Math.abs(lhs - rhs)).toBeLessThanOrEqual(st.ways + 1 + (st.loanRounding ?? 0));
}

describe('estate settlement: preview equals result, and the books close', () => {
  const cases: [string, Setup, 'death' | 'handover'][] = [
    ['cash only, three children', { money: 300_000, kids: [{ age: 45, job: 'teacher' }, { age: 42, job: 'nurse' }, { age: 38, job: 'barista' }] }, 'death'],
    ['a home worth less than a part', { money: 400_000, home: 100_000, kids: [{ age: 45, job: 'doctor' }, { age: 40, job: 'teacher' }] }, 'death'],
    ['a home worth more than a part, a surgeon heir borrows', { money: 50_000, home: 600_000, loan: 80_000, kids: [{ age: 45, job: 'surgeon' }, { age: 40, job: 'teacher' }] }, 'death'],
    ['a home worth more than a part, a jobless heir must sell', { money: 20_000, home: 500_000, kids: [{ age: 45, job: null }, { age: 40, job: 'teacher' }] }, 'death'],
    ['debt the home covers', { money: -60_000, home: 200_000, kids: [{ age: 45, job: 'teacher' }, { age: 40, job: 'nurse' }] }, 'death'],
    ['debt above everything', { money: -150_000, home: 50_000, kids: [{ age: 45, job: 'teacher' }] }, 'death'],
    ['a hand-over with savings and a home', { age: 67, money: 300_000, home: 300_000, kids: [{ age: 42, job: 'teacher' }, { age: 39, job: 'nurse' }] }, 'handover'],
    ['a hand-over in debt', { age: 67, money: -120_000, home: 50_000, kids: [{ age: 42, job: 'teacher' }, { age: 39, job: 'nurse' }] }, 'handover'],
  ];
  for (const [name, setup, mode] of cases)
    it(name, () => {
      const { s, kids } = family(setup);
      const heir = kids[0];
      let preview: EstateSettlement | undefined;
      if (mode === 'handover') {
        preview = estateSettlement(s, heir.id); // the pass-the-torch sheet, while the player is alive
        expect(passTorch(s, heir.id)).toBe(true);
      } else die(s);
      const card = heirCards(s).find((c) => c.person.id === heir.id)!;
      if (preview) expect(card.settlement).toEqual(preview);
      continueAsChild(s, heir.id);
      const st = s.player.inheritance!;
      expect(st).toEqual({ ...card.settlement, actual: st.actual });
      expect(st.actual).toBe(card.settlement.netWorth);
      expect(worth(s)).toBe(st.netWorth);
      closes(st);
      // the table's summed lines add up to the new net worth
      const rows = breakdownRows(st);
      expect(rows.filter((r) => r.sum && !r.total).reduce((a, r) => a + r.amount, 0)).toBe(st.netWorth);
      // the old life's record carries the same settlement (the sims read it)
      expect(s.dynasty.lives[s.dynasty.lives.length - 1].settlement).toEqual(st);
      // the card's numbers are the settlement's: cash + home + business and things = net worth (no debt counted twice)
      expect(card.money + card.homeValue + card.estate).toBe(st.netWorth);
    });
});

describe('brothers and sisters', () => {
  it('get the same part as the heir, by name, and the log says so', () => {
    const { s, kids } = family({ money: 500_000, home: 200_000, kids: [{ age: 45, job: 'teacher' }, { age: 42, job: 'nurse', gender: 'male' }, { age: 38, job: 'barista' }] });
    die(s);
    continueAsChild(s, kids[0].id);
    const st = s.player.inheritance!;
    expect(st.ways).toBe(3);
    expect(st.siblings.map((x) => x.name)).toEqual([kids[1].firstName, kids[2].firstName]);
    for (const x of st.siblings) expect(x.amount).toBe(st.fairShare);
    expect(st.heirPart).toBe(st.fairShare);
    expect(s.player.log.some((l) => l.text.includes(kids[1].firstName) && l.text.includes(kids[2].firstName) && /same part as you/.test(l.text))).toBe(true);
    // their parts are theirs: recorded on them (their household starts with it)
    expect(s.people[kids[1].id].inherited).toBe(st.fairShare);
  });

  it('a home worth more than the heir\'s part: a well-paid heir keeps it with a loan, and the brother is still paid in full', () => {
    const { s, kids } = family({ money: 50_000, home: 600_000, kids: [{ age: 45, job: 'surgeon' }, { age: 40, job: 'teacher', gender: 'male' }] });
    die(s);
    continueAsChild(s, kids[0].id);
    const st = s.player.inheritance!;
    expect(st.homeTo).toBe('heir');
    expect(st.buyoutLoan + st.buyoutOwn).toBeGreaterThan(0);
    expect(st.siblings[0].amount).toBe(st.fairShare);
    expect(st.siblings[0].owed).toBe(0);
    expect(s.player.home.owned).toBe(true);
    if (st.buyoutLoan) expect(s.player.home.loan!.principal).toBe(st.buyoutLoan);
  });

  it('the player can choose to sell the home instead; a jobless heir has to', () => {
    const a = family({ money: 50_000, home: 600_000, kids: [{ age: 45, job: 'surgeon' }, { age: 40, job: 'teacher' }] });
    die(a.s);
    const keep = estateSettlement(a.s, a.kids[0].id)!;
    const sell = estateSettlement(a.s, a.kids[0].id, 'sell')!;
    expect(keep.canKeep && keep.canSell).toBe(true);
    expect(sell.homeTo).toBe('sold');
    expect(Math.abs(sell.netWorth - keep.netWorth)).toBeLessThanOrEqual(keep.loanRounding ?? 0); // same wealth, different shape
    continueAsChild(a.s, a.kids[0].id, 'sell');
    expect(a.s.player.home.owned).toBe(false);
    expect(a.s.player.log.some((l) => /family home was sold/.test(l.text))).toBe(true);

    const b = family({ money: 20_000, home: 500_000, kids: [{ age: 45, job: null }, { age: 40, job: 'teacher' }] });
    die(b.s);
    const forced = estateSettlement(b.s, b.kids[0].id, 'keep')!;
    expect(forced.canKeep).toBe(false);
    expect(forced.homeTo).toBe('sold');
  });

  it('a child heir keeps the home and owes the rest as family debt', () => {
    const { s, kids } = family({ age: 45, money: 10_000, home: 300_000, kids: [{ age: 12 }, { age: 9 }] });
    die(s);
    continueAsChild(s, kids[0].id);
    const st = s.player.inheritance!;
    expect(st.homeTo).toBe('heir');
    expect(st.familyDebt).toBeGreaterThan(0);
    expect(st.siblings[0].owed).toBe(st.familyDebt);
    expect(s.player.money).toBe(st.cashShare + st.own - st.familyDebt);
  });

  it('an only child takes everything after tax, as before', () => {
    const { s, kids } = family({ money: 100_000, kids: [{ age: 40, job: 'teacher' }] });
    die(s);
    const own = heirOwnSavings(s, kids[0]);
    continueAsChild(s, kids[0].id);
    expect(s.player.money).toBe(100_000 - inheritanceTax(100_000, 1) + own);
  });
});

describe('closed exploits', () => {
  it('a hand-over cannot wipe debt: everything above the assets comes to the heir', () => {
    const { s, kids } = family({ age: 67, money: -120_000, home: 50_000, kids: [{ age: 42, job: 'teacher' }, { age: 39, job: 'nurse' }] });
    passTorch(s, kids[0].id);
    continueAsChild(s, kids[0].id);
    const st = s.player.inheritance!;
    expect(st.writtenOff).toBe(0);
    expect(st.netWorth).toBe(st.own - 70_000);
    expect(st.siblings.every((x) => x.amount === 0)).toBe(true);
  });

  it('a hand-over is settled once: a second call does nothing, and the kept savings are not given twice', () => {
    const { s, kids } = family({ age: 67, money: 200_000, kids: [{ age: 42, job: 'teacher' }, { age: 39, job: 'nurse' }] });
    passTorch(s, kids[0].id);
    continueAsChild(s, kids[0].id);
    const money = s.player.money;
    continueAsChild(s, kids[0].id);
    expect(s.player.money).toBe(money);
    const mom = s.people[s.dynasty.lives[0].personId];
    expect(mom.estate).toBe(50_000); // half of 200k kept, one child's part of it
    expect(mom.estateWays).toBe(2);
    expect(s.player.inheritance!.laterShare).toBe(50_000);
  });

  it('the kept savings are taxed once per estate at the parent\'s death, not once per child', () => {
    const { s, kids } = family({ age: 67, money: 600_000, kids: [{ age: 42, job: 'teacher' }, { age: 39, job: 'nurse' }, { age: 36, job: 'nurse' }] });
    passTorch(s, kids[0].id);
    continueAsChild(s, kids[0].id);
    const mom = s.people[s.dynasty.lives[0].personId];
    for (let y = 0; y < 60 && mom.deathYear === undefined && !s.dead; y++) {
      s.player.stats.health = 100;
      ageUp(s);
      s.pending = null;
    }
    const line = s.player.log.find((l) => l.text.startsWith('You inherited') && l.text.includes(`from ${mom.firstName}`));
    expect(line).toBeTruthy();
    // per child 100k at most; with one allowance per estate the tax is (3 × part − allowance) × 15% / 3
    const part = 100_000 * Math.max(0.3, 1 - 0.05 * (mom.deathYear! - s.dynasty.lives[0].deathYear));
    const expected = Math.round(part - inheritanceTax(part * 3, 1) / 3);
    expect(line!.text).toContain(makeCtx(s).h.fmt(expected));
  });

  it('gift then die: money given to the heir in the last years pays the creditors before any debt dies', () => {
    const { s, kids } = family({ money: 200_000, kids: [{ age: 40, job: 'teacher' }] });
    const c = makeCtx(s);
    const capital = INVEST.find((d) => d.id === 'capital')!;
    capital.run(c, kids[0]);
    expect(kids[0].invest!.gifts![0]).toEqual({ y: s.year, amt: Math.round(getCountry('us').costOfLiving) });
    s.player.money = -80_000;
    die(s);
    const st = estateSettlement(s, kids[0].id)!;
    expect(st.clawback).toBe(kids[0].invest!.gifts![0].amt);
    expect(st.writtenOff).toBe(80_000 - st.clawback);
    continueAsChild(s, kids[0].id);
    expect(s.player.log.some((l) => /creditors took back/.test(l.text))).toBe(true);
    // an old gift (more than CLAWBACK_YEARS ago) is the heir's
    const t = family({ money: 0, kids: [{ age: 40, job: 'teacher' }] });
    t.kids[0].invest = { capital: 17_000, gifts: [{ y: t.s.year - CLAWBACK_YEARS, amt: 17_000 }] };
    t.s.player.money = -80_000;
    die(t.s);
    expect(estateSettlement(t.s, t.kids[0].id)!.clawback).toBe(0);
  });

  it('a former player\'s partner leaves no random windfall on top of the shared family money', () => {
    const { s, kids } = family({ money: 100_000, kids: [{ age: 40, job: 'teacher' }] });
    const c = makeCtx(s);
    const dad = c.h.newPerson({ age: 70, gender: 'male', lastName: 'Kaya' });
    c.h.addRelation(dad, 'spouse', 80);
    kids[0].coParentId = dad.id;
    die(s);
    continueAsChild(s, kids[0].id);
    dad.stats.health = 0;
    let got = false;
    for (let y = 0; y < 40 && dad.deathYear === undefined && !s.dead; y++) {
      ageUp(s);
      s.pending = null;
      if (s.player.log.some((l) => l.text.startsWith('You inherited') && l.text.includes(`from ${dad.firstName}`))) got = true;
    }
    expect(dad.deathYear).toBeDefined();
    expect(got).toBe(false);
  });

  it('a grandparent who handed over earlier still leaves their part when the heir in between has died', () => {
    const { s, kids } = family({ age: 67, money: 200_000, kids: [{ age: 45, job: 'teacher' }] });
    passTorch(s, kids[0].id);
    continueAsChild(s, kids[0].id);
    const gran = s.people[s.dynasty.lives[0].personId];
    expect(gran.estate).toBe(100_000);
    // the heir dies young with a child of their own
    const c = makeCtx(s);
    const g = c.h.newPerson({ age: 20, lastName: 'Kaya' });
    c.h.addRelation(g, 'child', 80);
    die(s);
    continueAsChild(s, g.id);
    expect(s.player.relations.some((r) => r.personId === gran.id && r.kind === 'grandparent')).toBe(true);
  });
});

describe("the heir's own savings follow their working life", () => {
  it('a surgeon of 40 has far more than a barista of 25; a jobless heir brings a small debt; frugal saves more than lavish', () => {
    const s = fresh(2, 'tr');
    const c = makeCtx(s);
    const mk = (age: number, job: string | null) => {
      const q = c.h.newPerson({ age, lastName: 'Kaya' });
      q.jobId = job;
      return q;
    };
    const surgeon = mk(40, 'surgeon');
    const barista = mk(25, 'barista');
    const jobless = mk(40, null);
    expect(heirOwnSavings(s, surgeon)).toBeGreaterThan(20 * heirOwnSavings(s, barista));
    expect(heirOwnSavings(s, jobless)).toBeLessThan(0);
    expect(heirOwnSavings(s, mk(55, 'teacher'))).toBeGreaterThan(heirOwnSavings(s, mk(30, 'teacher')));
    setLifestyle(s, 'frugal');
    const frugal = heirOwnSavings(s, surgeon);
    setLifestyle(s, 'lavish');
    expect(frugal).toBeGreaterThan(2 * heirOwnSavings(s, surgeon));
    // the same answer every time (heir card = settlement)
    expect(heirOwnSavings(s, surgeon)).toBe(heirOwnSavings(s, surgeon));
  });
});

describe('older saves', () => {
  it('load and settle without the new fields; a kept estate without estateWays is taxed as before', () => {
    const { s, kids } = family({ age: 67, money: 200_000, home: 100_000, kids: [{ age: 42, job: 'teacher' }, { age: 39, job: 'nurse' }] });
    passTorch(s, kids[0].id);
    continueAsChild(s, kids[0].id);
    const raw = JSON.parse(JSON.stringify(s)) as GameState;
    delete raw.player.inheritance;
    for (const l of raw.dynasty.lives) delete l.settlement;
    for (const q of Object.values(raw.people)) {
      delete q.estateWays;
      delete q.inherited;
      if (q.invest) delete q.invest.gifts;
    }
    // the game goes on from the old save, and the next settlement works
    raw.player.birthYear = raw.year - 80;
    die(raw);
    const kid = heirCards(raw)[0];
    if (kid) {
      continueAsChild(raw, kid.person.id);
      expect(raw.player.inheritance).toBeDefined();
    }
  });
});
