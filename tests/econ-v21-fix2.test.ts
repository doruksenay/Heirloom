/**
 * Economy V2.1 · real-UI play test fixes (oynanis/README.md "Yeni bulunan hatalar", items 2–9; item 1 is the main
 * agent's). Each rule the play test broke:
 *  2. the bankruptcy card gives the reason that really brought it (debt over two years of income, interest over half of
 *     it, or no income), with the numbers;
 *  3. the "A bakery of your own?" fork does not come by itself within FORK_COOLDOWN years of the player's own business
 *     ending, no new shop is offered in the year one closed, and the text remembers the past business;
 *  4. the folded Life-screen row keeps amounts whole at every width (CSS; measured by scripts/econ-v21/tile-widths.cjs);
 *  5. the event sheet glues a minus sign to its amount in titles, texts and choices;
 *  6. Turkish percentages take the possessive by how the number is read ("%49'u", "%50'si");
 *  7. a graduate sitting the YKS again is "preparing", not "unemployed";
 *  8. a negative diploma score "takes points off";
 *  9. office-only lines no longer reach a baker or a miner.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { findEvent } from '../src/content/registry';
import { econOf, reachStage, INSOLVENT_INCOME_YEARS } from '../src/engine/econ-status';
import { bankruptWhy, debtOf, yearIncome } from '../src/content/base/debt-cascade';
import { liquidate, sideBiz } from '../src/content/base/side-business';
import { FORK_COOLDOWN, ownerFork, pastOwn, shopChoice, shopChoiceDue, shopSchedule } from '../src/content/base/shop-owner';
import { lastNumberWord, numPoss, pctPoss, pctPossAcc } from '../src/i18n/tr-grammar';
import { glueMoney } from '../src/ui/money';
import { preparingForExam } from '../src/ui/life-money';
import { TR } from '../src/i18n/ui';
import { yksStakes } from '../src/content/culture-tr/milestones';
import { WEALTH_SPEND, RICH_SPEND } from '../src/engine/economy';
import { houseState } from '../src/engine/home';
import { workKind } from '../src/content/base/util';
import { ONSET_MORE } from '../src/content/health/conditions';
import type { GameState, Lang } from '../src/engine/types';

const COL = getCountry('tr').costOfLiving;
const profile = (language: Lang) => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
function life(seed = 11, age = 38, lang: Lang = 'tr'): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, profile(lang));
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'primary';
  s.player.stats = { ...s.player.stats, health: 95, smarts: 60, happiness: 70 };
  s.player.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(s.player).tier = 'flat';
  s.pending = null;
  return s;
}
function baker(seed = 11, money = 50_000, lang: Lang = 'tr'): GameState {
  const s = life(seed, 38, lang);
  makeCtx(s).h.setJob('baker');
  s.player.jobLevel = 3;
  s.player.jobYears = 8;
  (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
  s.player.money = money;
  return s;
}
const text = (s: GameState, id: string) => {
  const def = findEvent(id)!.def;
  const c = makeCtx(s);
  return typeof def.text === 'function' ? def.text(c) : '';
};

describe('item 2: the bankruptcy card says why, with the rule’s own numbers', () => {
  it('a foreman whose debt is over two years of pay hears that, not "the income does not even cover the interest"', () => {
    const s = life(21, 47);
    makeCtx(s).h.setJob('baker');
    s.player.jobLevel = 2;
    // the play test's year: ₺507,200 net pay booked by the budget (TR money = game money × 40)
    ((s.player.ext ??= {}).engine ??= {} as Record<string, unknown>);
    (s.player.ext.engine as Record<string, unknown>).budget = { year: s.year, pay: 507_200 / 40 };
    const income = yearIncome(makeCtx(s));
    expect(income).toBeGreaterThan(0.1 * COL);
    s.player.money = -Math.round(3.7 * income);
    const d = debtOf(makeCtx(s));
    expect(d.interest).toBeLessThan(0.5 * income); // the play test: ₺39,960 interest against ₺507,200 pay
    const [en, tr] = bankruptWhy(makeCtx(s));
    const times = Math.floor(d.unsecured / income);
    expect(times).toBeGreaterThanOrEqual(INSOLVENT_INCOME_YEARS);
    expect(tr).toContain(`${times} katından fazla`);
    expect(tr).toContain(makeCtx(s).h.fmt(income));
    expect(en).toContain(`more than ${times} times your yearly income`);
    const t = text(s, 'base.debt_bankrupt');
    expect(t).not.toMatch(/faizi bile|cover the interest/);
    expect(t).toContain('katından fazla');
  });
  it('interest above half the income names the interest; no income says so', () => {
    const s = life(22, 50);
    s.player.jobId = null;
    s.player.money = -6 * COL;
    const c = makeCtx(s);
    const income = yearIncome(c);
    const d = debtOf(c);
    const [, tr] = bankruptWhy(c);
    if (income < 0.1 * COL) expect(tr).toContain('gelirin yok');
    else if (d.interest > 0.5 * income) expect(tr).toContain('gelirinin yarısından fazlasını');
    else expect(tr).toContain('katından fazla');
    // the card is still reachable through the cascade and still opens
    const e = econOf(s.player);
    reachStage(s.player, 3, s.year - 2);
    e.insolvent = 2;
    expect(openEvent(s, findEvent('base.debt_bankrupt')!.def)).toBe(true);
    expect(s.pending!.body).toContain(tr);
  });
});

describe('item 3: the shop fork after the player’s own shop ended', () => {
  const liquidated = () => {
    const s = baker(31, 3 * COL);
    doActivity(s, 'career_own_shop');
    expect(s.pending?.eventId).toBe('base.shop_choice');
    choose(s, 'open');
    const b = sideBiz(s.player)!;
    b.overdue = 10 * COL;
    b.cash = 0;
    liquidate(makeCtx(s), b);
    expect(sideBiz(s.player)).toBeUndefined();
    // the fork's own conditions would hold again (a foreman with years at the rung): only the cooldown keeps it away
    s.player.jobLevel = 3;
    (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
    delete (s.player.ext as Record<string, unknown>).shopAsk;
    s.pending = null;
    return s;
  };
  it('does not come by itself in the liquidation year nor within FORK_COOLDOWN years; then it does', () => {
    const s = liquidated();
    expect(ownerFork(makeCtx(s))).toBeDefined();
    expect(shopChoiceDue(makeCtx(s))).toBe(false);
    expect(shopSchedule(makeCtx(s), null)).not.toBe('base.shop_choice');
    s.year += FORK_COOLDOWN - 1;
    expect(shopChoiceDue(makeCtx(s))).toBe(false);
    s.year += 1;
    expect(shopChoiceDue(makeCtx(s))).toBe(true);
  });
  it('opened by hand in the closing year it offers no new shop, and remembers the old one', () => {
    const s = liquidated();
    expect(pastOwn(makeCtx(s))?.how).toBe('liquidated');
    expect(openEvent(s, shopChoice)).toBe(true);
    const ids = s.pending!.choices.map((x) => x.id);
    expect(ids).toEqual(['stay']);
    expect(s.pending!.body).toContain(`${s.year} yılında alacaklılar kapattırdı`);
    expect(s.pending!.body).not.toContain('Yıllardır tezgâhtasın');
    const n = s.player.log.length;
    choose(s, 'stay');
    const after = s.player.log.slice(n).map((x) => x.text).join(' ');
    expect(after).not.toContain('ya açsaydım');
    expect(after).toContain('eski işinin defterleri');
  });
  it('a foreman who never had a shop still gets the first fork and the old "what if" line', () => {
    const s = baker(32);
    expect(pastOwn(makeCtx(s))).toBeUndefined();
    expect(shopChoiceDue(makeCtx(s))).toBe(true);
    expect(openEvent(s, shopChoice)).toBe(true);
    expect(s.pending!.body).toContain('Yıllardır tezgâhtasın');
    const n = s.player.log.length;
    choose(s, 'stay');
    expect(s.player.log.slice(n).map((x) => x.text).join(' ')).toContain('ya açsaydım');
  });
  it('a foreman who owns the shop never gets the fork', () => {
    const s = baker(33, 3 * COL);
    doActivity(s, 'career_own_shop');
    choose(s, 'open');
    expect(ownerFork(makeCtx(s))).toBeUndefined();
    expect(shopChoiceDue(makeCtx(s))).toBe(false);
  });
});

describe('item 4: the folded tiles keep amounts whole at every width', () => {
  const css = readFileSync('src/ui/styles.css', 'utf8');
  it('the no-cut rules are not limited to 380 px any more, the short Details tile goes up to 440 px', () => {
    expect(css).not.toMatch(/@media \(max-width: 380px\)/);
    expect(css).toMatch(/\.life \.ledger\[data-n='3'\] \.ledger-item:not\(\.ledger-more\) \{ flex: 1 1 auto; min-width: min-content; \}/);
    expect(css).toMatch(/\.life \.ledger-item \.v \{ overflow: visible; text-overflow: clip; \}/);
    expect(css).toMatch(/@media \(max-width: 440px\) \{ \.ledger-more \.k \{ display: none; \}/);
  });
});

describe('item 5: the event sheet keeps a sign on its amount', () => {
  it('glueMoney joins "−" and "₺900.240"; the Life sheet uses it for the title, text and choices', () => {
    expect(glueMoney('Daha kötüye gitmeden şimdi kapat (sana −₺900.240)')).toContain('−\u2060₺900.240');
    const life = readFileSync('src/ui/screens/Life.tsx', 'utf8');
    expect(life).toContain('{glueMoney(ch.label)}');
    expect(life).toContain('{glueMoney(pending.title)}');
    expect(life).toContain('{glueMoney(pending.body)}');
    expect(life).not.toMatch(/<span>\{ch\.label\}<\/span>/);
  });
});

describe('item 6: Turkish percentage possessives', () => {
  it('follow how the number is read', () => {
    const want: Record<number, string> = {
      0: "%0'ı", 1: "%1'i", 2: "%2'si", 3: "%3'ü", 4: "%4'ü", 5: "%5'i", 6: "%6'sı", 7: "%7'si", 8: "%8'i", 9: "%9'u", 10: "%10'u",
      20: "%20'si", 25: "%25'i", 30: "%30'u", 33: "%33'ü", 40: "%40'ı", 49: "%49'u", 50: "%50'si", 60: "%60'ı", 67: "%67'si",
      70: "%70'i", 80: "%80'i", 90: "%90'ı", 100: "%100'ü", 110: "%110'u", 1000: "%1000'i",
    };
    for (const [n, w] of Object.entries(want)) expect(pctPoss(Number(n))).toBe(w);
    expect(pctPoss('12,5')).toBe("%12,5'i");
    expect(lastNumberWord('0,25')).toBe('beş');
    expect(pctPossAcc(40)).toBe("%40'ını");
    expect(pctPossAcc(49)).toBe("%49'unu");
    expect(pctPossAcc(50)).toBe("%50'sini");
    expect(pctPossAcc(25)).toBe("%25'ini");
  });
  it('the partner offer and every other "%X\'…" in content uses the helper (no hand-written suffix after a variable)', () => {
    for (const f of ['src/content/base/shop-owner.ts', 'src/content/base/households.ts', 'src/content/boss/index.ts', 'src/content/base/credit-reasons.ts'])
      expect(readFileSync(f, 'utf8')).not.toMatch(/%\$\{[^}]*\}'[a-zçğıöşü]/);
  });
  it('the fixed Turkish line of the savings creep matches the constants it shows', () => {
    const a = Math.round(WEALTH_SPEND * 100);
    const b = Math.round((WEALTH_SPEND + RICH_SPEND) * 100);
    const line = Object.values(TR).find((v) => v.startsWith('Varlık arttıkça hane harcaması'))!;
    expect(line).toContain(`%{a}'${numPoss(a).split("'")[1]}`);
    expect(line).toContain(`%{b}'${numPoss(b).split("'")[1]}`);
  });
});

describe('item 7: a graduate sitting the YKS again', () => {
  it('is preparing for the exam, not unemployed', () => {
    const s = life(41, 18);
    s.player.education = 'highschool';
    s.player.jobId = null;
    (s.player.ext ??= {}).culture_tr = { retake: s.year };
    expect(preparingForExam(s.player)).toBe(true);
    expect(TR['Preparing for the YKS']).toBe("YKS'ye hazırlanıyor");
    // a job, a school, or no retake on file: not this status
    expect(preparingForExam({ ...s.player, jobId: 'retail' })).toBe(false);
    expect(preparingForExam({ ...s.player, ext: {} })).toBe(false);
    expect(preparingForExam({ ...s.player, education: 'university' })).toBe(false);
    expect(readFileSync('src/ui/screens/Life.tsx', 'utf8')).toMatch(/preparingForExam\(p\)[\s\S]{0,200}T\('Preparing for the YKS'\)/);
  });
});

describe('item 8: the diploma score in words', () => {
  const stakes = (grades: number) => {
    const s = life(51, 17);
    s.player.school = 'highschool';
    ((s.player.ext ??= {}).young ??= {} as Record<string, unknown>);
    (s.player.ext.young as { grades?: number }).grades = grades;
    return yksStakes(makeCtx(s));
  };
  it('low grades take points off, high grades add them', () => {
    const [en, tr] = stakes(40);
    expect(tr).toMatch(/Okul notların puanından \d+ puan düşürüyor/);
    expect(tr).not.toMatch(/−\d+ ekliyor/);
    expect(en).toMatch(/take \d+ points off/);
    const [en2, tr2] = stakes(100);
    expect(tr2).toMatch(/Okul notların puanına \d+ puan ekliyor/);
    expect(en2).toMatch(/add \d+ points/);
  });
});

describe('item 9: office lines stay with office work', () => {
  it('the conference abroad needs a desk or health job: a miner and a baker never get it', () => {
    const def = findEvent('base.sv_conference')!.def;
    const s = life(61, 40);
    const seen: Record<string, boolean> = {};
    for (const job of ['miner', 'baker', 'accountant', 'doctor']) {
      s.player.jobId = job;
      s.player.jobLevel = 0;
      const kind = workKind(makeCtx(s));
      seen[job] = def.when!(makeCtx(s));
      expect(seen[job]).toBe(kind === 'office' || kind === 'health');
    }
    expect(seen).toEqual({ miner: false, baker: false, accountant: true, doctor: true });
  });
  it('flu lines read for anyone at any workplace', () => {
    expect(ONSET_MORE.flu.flat().join(' ')).not.toMatch(/office|Ofis/i);
    const flu = findEvent('base.flu_season')!.def;
    const s = baker(62);
    const title = typeof flu.title === 'function' ? flu.title(makeCtx(s)) : '';
    expect(title).not.toMatch(/office|Ofis/i);
    const sick = findEvent('hl.sick_day');
    if (sick) expect(JSON.stringify(sick.def.choices ?? '') + (typeof sick.def.text === 'function' ? sick.def.text(makeCtx(s)) : '')).not.toMatch(/meeting|toplantı/i);
  });
  it('a year of ageing up still runs with the gates in place', () => {
    const s = baker(63);
    ageUp(s);
    expect(s.dead).toBeFalsy();
  });
});
