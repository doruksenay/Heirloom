// Economy V2.1 · interface (P2, Doruk 2026-12-17 §9): the business's numbers apart, realised and estimated apart, the
// estate table's two parts, the pass-the-torch preview, the bank's reasons, the "bare minimum" line, one rounding rule
// and both languages saying the same numbers.
import { afterEach, describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, doActivity, estateSettlement, heirJobDraw, newGame, passTorch, settledHeir } from '../src/engine/game';
import { fmtMoney, makeCtx } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { houseState } from '../src/engine/home';
import { econOf } from '../src/engine/econ-status';
import { bizCard, sideOnYear, SHOP_SIM, type SideExt } from '../src/content/base/side-business';
import { bankRefusal } from '../src/content/base/shop-owner';
import { carLoanRefusal, mortgageRefusal } from '../src/content/base/credit-reasons';
import { carLoanQuote } from '../src/content/base/street-cars';
import { tierPrice } from '../src/content/base/activities-home';
import { homeTier } from '../src/engine/home';
import { torchView } from '../src/ui/HeirCard';
import { breakdownRows } from '../src/ui/EstateBreakdown';
import { businessYear } from '../src/ui/life-money';
import { glueMoney } from '../src/ui/money';
import { TR_V21 } from '../src/i18n/ui-v21';
import { TR, setUiLang } from '../src/i18n/ui';
import type { GameState, Lang } from '../src/engine/types';

const COL = getCountry('tr').costOfLiving;
afterEach(() => setUiLang('en'));

function life(seed = 11, age = 38, lang: Lang = 'tr'): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
  s.lang = lang;
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'primary';
  p.stats = { ...p.stats, health: 95, smarts: 60, happiness: 70 };
  p.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  s.pending = null;
  return s;
}
function shop(s: GameState, extra: Partial<SideExt> = {}): SideExt {
  const b: SideExt = { kind: 'bakery', level: 2, since: s.year - 10, rep: 60, last: 0, kit: 22_500, cash: 10_000, market: 1, ...extra };
  (s.player.ext ??= {}).side = b;
  return b;
}
const settle = (s: GameState) => {
  for (let i = 0; i < 20 && s.pending; i++) {
    const ch = s.pending.choices.filter((x) => !x.disabled);
    choose(s, (ch.find((x) => ['wait', 'stay', 'keep', 'no', 'pass'].includes(x.id)) ?? ch[0]).id);
  }
};
const booked = (s: GameState, luck: number) => {
  SHOP_SIM.luck = () => luck;
  try {
    sideOnYear(makeCtx(s));
  } finally {
    SHOP_SIM.luck = undefined;
  }
};
/** The numbers of a text, separators taken out ("₺1.200.000" and "₺1,200,000" are both 1200000; "%40" and "40%" are 40). */
const numbers = (t: string) => (t.match(/\d[\d.,]*\d|\d/g) ?? []).map((x) => x.replace(/[.,]/g, '')).sort();
/** The same state in both languages: the English and the Turkish text say the same numbers. */
function sameNumbers(make: (lang: Lang) => string | undefined): void {
  const en = make('en');
  const tr = make('tr');
  expect(en, 'English text').toBeTruthy();
  expect(tr, 'Turkish text').toBeTruthy();
  expect(numbers(tr!), `${en}\n${tr}`).toEqual(numbers(en!));
}

describe('TR/EN: every new or changed string in both languages, with the same numbers', () => {
  it('the interface dictionary: a Turkish text for every key, the same placeholders and figures', () => {
    expect(Object.keys(TR_V21).length).toBeGreaterThan(20);
    for (const [en, tr] of Object.entries(TR_V21)) {
      expect(tr.trim(), en).not.toBe('');
      expect(TR[en], en).toBe(tr);
      const ph = (x: string) => (x.match(/\{\w+\}/g) ?? []).sort();
      expect(ph(tr), en).toEqual(ph(en));
      expect(numbers(tr), en).toEqual(numbers(en));
    }
  });

  it('the year-end card, the bank refusals and the "bare minimum" line say the same numbers in both languages', () => {
    // the year-end card after a bad year
    sameNumbers((lang) => {
      const s = life(71, 38, lang);
      const b = shop(s);
      booked(s, 0.5);
      return bizCard(makeCtx(s), b);
    });
    // the business loan the bank will not give
    sameNumbers((lang) => {
      const s = life(72, 38, lang);
      const b = shop(s, { cash: 0, rep: 20, market: 0.7, payables: 30_000 });
      return bankRefusal(makeCtx(s), b)?.[lang === 'tr' ? 1 : 0];
    });
    // no mortgage: no income / not enough down
    for (const [job, money] of [[null, 1.1], ['barista', 0.7]] as const)
      sameNumbers((lang) => {
        const s = life(73, 30, lang);
        if (job) makeCtx(s).h.setJob(job);
        else s.player.jobId = null;
        s.player.money = money * COL;
        const c = makeCtx(s);
        return mortgageRefusal(c, (t) => tierPrice(c, homeTier(t)!))?.[lang === 'tr' ? 1 : 0];
      });
    // the car loan the income cannot carry
    sameNumbers((lang) => {
      const s = life(74, 30, lang);
      makeCtx(s).h.setJob('barista');
      s.player.money = 2 * COL;
      const c = makeCtx(s);
      const q = carLoanQuote(s.player, 40 * COL, 0.5 * COL, 0);
      return carLoanRefusal(c, q, 0.5 * COL)?.[lang === 'tr' ? 1 : 0];
    });
  });
});

describe('the business: turnover, costs, profit, the till and the money home apart; what happened apart from an estimate', () => {
  it('the year-end card names each number for what it is', () => {
    for (const lang of ['tr', 'en'] as const) {
      const s = life(81, 38, lang);
      const b = shop(s, { cash: 60_000 });
      booked(s, 0.5);
      const card = bizCard(makeCtx(s), b);
      expect(card).toMatch(lang === 'tr' ? /ciro ₺[\d.]+ · gider ₺[\d.]+ · (kâr ₺|zarar −₺)[\d.]+\. Yıl sonu kasa ₺[\d.]+, işletme borcu ₺[\d.]+\. Eve giren: ₺/ : /sales ₺[\d,]+ · costs ₺[\d,]+ · (profit ₺|loss −₺)[\d,]+\. Till at year end ₺[\d,]+, business debts ₺[\d,]+\. Paid home: ₺/);
    }
  });

  it('the Bank sheet rows add up and come from the books; the estimate is a separate list and draws no random number', () => {
    const s = life(82, 38, 'tr');
    setUiLang('tr');
    const b = shop(s, { cash: 40_000, payout: 'max' });
    booked(s, 1.2);
    const k = b.year!;
    const rng = JSON.stringify(s.rng);
    const y = businessYear(s)!;
    expect(JSON.stringify(s.rng)).toBe(rng);
    const row = (key: string) => y.done.find((r) => r.key === key)!;
    expect(row('sales').amount).toBe(Math.round(k.pnl.revenue));
    expect(row('sales').amount + row('costs').amount).toBe(row('result').amount);
    expect(row('result').amount).toBe(Math.round(k.pnl.result));
    expect(row('home').amount).toBe(Math.round(k.cash.wage + k.cash.toOwner));
    expect(row('till').amount).toBe(Math.round(k.cash.closing));
    // the cost parts are the P&L's own lines and add up to the costs
    const p = k.pnl;
    expect(p.materials + p.rent + p.staff + p.cover + p.energy + p.other + p.interest + p.tax).toBeCloseTo(p.revenue - p.result, 0);
    expect(y.estimate.map((r) => r.key)).toEqual(['ordinary', 'bad']);
    expect(y.done.some((r) => r.key === 'ordinary')).toBe(false);
    expect(row('result').label).toBe(k.pnl.result < 0 ? 'Zarar' : 'Kâr');
  });
});

describe('pass the torch: the heir who is 20 shows the job they will have', () => {
  it('the preview job, the own savings and the settlement are the ones the hand-over applies; s.rng is not touched', () => {
    let checked = 0;
    for (let seed = 601; seed < 621; seed++) {
      const s = life(seed, 67, 'en');
      s.player.money = 3 * COL;
      const c = makeCtx(s);
      const q = c.h.newPerson({ age: 20, gender: 'male', lastName: 'Kaya' });
      q.stats = { ...q.stats, smarts: 55 };
      delete q.jobId;
      delete q.education;
      c.h.addRelation(q, 'child', 80);
      const rng = JSON.stringify(s.rng);
      const draw = heirJobDraw(s, q)!;
      const view = torchView(s, q, 'child');
      const st = estateSettlement(s, q.id)!;
      expect(JSON.stringify(s.rng)).toBe(rng);
      expect(q.jobId).toBeUndefined(); // nothing written before the hand-over
      // before (V2 · 9111d14) the card said "No job yet" for every unsettled 20-year-old
      if (draw.jobId) expect(view.job).toBe(settledHeir(s, q).jobTitle);
      else expect(view.job).toBeUndefined();
      expect(passTorch(s, q.id)).toBe(true);
      expect(s.people[q.id].jobId).toBe(draw.jobId);
      expect(estateSettlement(s, q.id)!.own).toBe(st.own);
      continueAsChild(s, q.id);
      expect(s.player.jobId ?? null).toBe(draw.jobId);
      if (draw.jobId) {
        expect(s.player.jobTitle).toBe(view.job);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('the estate table: what the heir takes over and what was already theirs', () => {
  it('the inheritance has its own subtotal; subtotal + own savings = the new net worth; the sum rows still add up', () => {
    const s = life(91, 70, 'en');
    s.player.money = 20 * COL;
    const c = makeCtx(s);
    const q = c.h.newPerson({ age: 44, gender: 'female', lastName: 'Kaya' });
    q.jobId = 'teacher';
    q.education = 'university';
    c.h.addRelation(q, 'child', 80);
    const st = estateSettlement(s, q.id)!;
    expect(st.own).toBeGreaterThan(0);
    const rows = breakdownRows(st);
    const keys = rows.map((r) => r.key);
    expect(keys.indexOf('inheritHead')).toBeLessThan(keys.indexOf('cash'));
    expect(keys.indexOf('inherited')).toBeLessThan(keys.indexOf('own'));
    expect(keys.indexOf('own')).toBeLessThan(keys.indexOf('net'));
    const sub = rows.find((r) => r.key === 'inherited')!;
    const own = rows.find((r) => r.key === 'own')!;
    expect(sub.sum).toBe(false);
    expect(sub.amount + own.amount).toBe(st.netWorth);
    expect(rows.filter((r) => r.sum && !r.total).reduce((a, r) => a + r.amount, 0)).toBe(st.netWorth);
  });
});

describe('one rounding rule and amounts that stay whole on a small phone', () => {
  it('story texts name whole game units (in Turkish a multiple of ₺40): "₺145.642" was the odd one out', () => {
    const s = life(5, 30, 'tr');
    const c = makeCtx(s);
    expect(c.h.fmt(3641.05)).toBe(fmtMoney(3641, 'tr', 'tr'));
    expect(c.h.fmt(3641.05)).toBe('₺145.640');
    expect(c.h.fmt(-3641.6)).toBe('−₺145.680');
  });
  it('glueMoney keeps the sign on its amount and "₺540 bin" together; nothing else changes', () => {
    expect(glueMoney('sonuç −₺540.000.')).toBe('sonuç −\u2060₺540.000.');
    expect(glueMoney('Banka −₺1,2 milyon ve ₺540 bin')).toBe('Banka −\u2060₺1,2\u00a0milyon ve ₺540\u00a0bin');
    expect(glueMoney('loss −₺1.62M')).toBe('loss −\u2060₺1.62M');
    expect(glueMoney('bir bin yıl')).toBe('bir bin yıl');
    expect(glueMoney('')).toBe('');
  });
});

describe('the same warning does not come every year', () => {
  it('a jobless household on the floor hears "bare minimum" when it starts, then at most every 5 years (before: every year)', () => {
    const s = life(31, 30, 'en');
    s.player.jobId = null;
    s.player.money = 0;
    for (let i = 0; i < 12; i++) {
      s.player.actionsThisYear = {};
      ageUp(s);
      settle(s);
      // keep the household on the floor: a job found by an event or the board is given up again
      s.player.jobId = null;
    }
    const years = s.player.log.filter((l) => /bare minimum/.test(l.text)).map((l) => l.age);
    expect(years.length).toBeGreaterThan(0);
    expect(years.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < years.length; i++) expect(years[i] - years[i - 1]).toBeGreaterThanOrEqual(1);
    expect(econOf(s.player).hardshipNote).toBeDefined();
  });
  it('the line names what the business paid home that year', () => {
    const s = life(51, 45, 'tr');
    s.player.jobId = null;
    s.player.money = 0;
    shop(s, { cash: 0, last: 0 });
    ageUp(s);
    settle(s);
    const line = s.player.log.find((l) => /asgariye indi/.test(l.text))!.text;
    const paid = s.player.cashLedger!.find((x) => x.year === s.year)!.credits.companyDistribution ?? 0;
    expect(line).toContain(paid > 0 ? `İşletme bu yıl eve ${fmtMoney(Math.round(paid), 'tr', 'tr')} verdi` : 'işletme bu yıl eve bir şey vermedi');
  });
  it('an older save without the new field loads and gets the line once', () => {
    const s = life(31, 30, 'en');
    s.player.jobId = null;
    s.player.money = 0;
    delete econOf(s.player).hardshipNote;
    ageUp(s);
    settle(s);
    expect(s.player.log.filter((l) => /bare minimum/.test(l.text)).length).toBeLessThanOrEqual(1);
  });
});

describe('bank refusals say why', () => {
  it('business loan: an ordinary year that cannot carry the instalment is named, with the numbers', () => {
    const s = life(72, 38, 'en');
    const b = shop(s, { cash: 0, rep: 20, market: 0.7, payables: 30_000 });
    const why = bankRefusal(makeCtx(s), b);
    expect(why?.[0]).toMatch(/^No bank loan: an ordinary year \([+−]₺[\d,]+\) cannot carry a new instalment of ₺[\d,]+ a year\.$/);
  });
  it('home loan: no income, the down payment and the instalment against 40% of the income are told apart', () => {
    const s = life(73, 30, 'en');
    s.player.jobId = null;
    s.player.money = 1.1 * COL;
    let c = makeCtx(s);
    expect(mortgageRefusal(c, (t) => tierPrice(c, homeTier(t)!))?.[0]).toMatch(/no income/);
    makeCtx(s).h.setJob('barista');
    s.player.money = 0.7 * COL;
    c = makeCtx(s);
    expect(mortgageRefusal(c, (t) => tierPrice(c, homeTier(t)!))?.[0]).toMatch(/a fifth of the price down/);
    s.player.money = 50 * COL;
    c = makeCtx(s);
    expect(mortgageRefusal(c, (t) => tierPrice(c, homeTier(t)!))).toBeUndefined();
  });
  it('the listings card carries the reason; the mortgage choice badge no longer says "savings" when income is the reason', () => {
    const s = life(73, 30, 'en');
    s.player.jobId = null;
    s.player.money = 1.1 * COL;
    doActivity(s, 'home_search');
    expect(s.pending?.eventId).toBe('base.home_listings');
    expect(s.pending!.body).toMatch(/No mortgage: a bank counts no income/);
    expect(s.pending!.choices.find((c) => c.id === 'loan')!.badge).toBe('No bank offer');
  });
});
