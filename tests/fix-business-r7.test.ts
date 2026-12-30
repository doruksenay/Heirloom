import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent, packNetWorth } from '../src/content/registry';
import { HEIR, STARTUP, softwareLate, softwareOnInherit, softwareOnYear, softwarePanel, startupPanel } from '../src/content/base/software';
import { peekSw, startupValue, swOf, type SwStartup } from '../src/content/base/software-state';
import { SECTOR_BUST, careerProfileYear } from '../src/content/base/career-profiles';
import { SHOP_SIM, SIDE_KINDS, bizCard, sideOnYear, yearPnlOf, type SideExt } from '../src/content/base/side-business';
import { ownerFork, shopChoice } from '../src/content/base/shop-owner';
import { partnershipCall } from '../src/content/base/partnership';
import { retirementScene } from '../src/content/base/career-helpers';
import { keepWorkingLine, retirementLine } from '../src/engine/common-lines';
import { OWNER_JOBS } from '../src/engine/income-groups';
import { getCountry } from '../src/engine/world';
import { TR, badgeText, setUiLang } from '../src/i18n/ui';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Playtest round 7, package "work" (reports s2-is.md S2-01..S2-11 and s1-ekonomi.md S1-01).

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
function life(age: number, lang: Lang = 'tr', seed = 7): GameState {
  const s = newGame({ firstName: 'Elif', lastName: 'Aydın', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile(lang));
  s.lang = lang;
  s.year = s.player.birthYear + age;
  s.pending = null;
  const p = s.player;
  p.school = null;
  p.education = 'university';
  p.stats = { ...p.stats, smarts: 76, health: 80, happiness: 70 };
  p.money = 50_000;
  return s;
}
const engineer = (lang: Lang = 'tr') => {
  const s = life(30, lang);
  makeCtx(s).h.setJob('engineer');
  s.player.jobLevel = 1;
  s.player.jobYears = 3;
  return s;
};
const startup = (s: GameState, over: Partial<SwStartup> = {}): SwStartup => {
  const st: SwStartup = { uid: 'u1', idea: 0, name: 4, founded: s.year - 4, mode: 'side', customers: 10, cash: 1800, debt: 10, next: s.year, peak: 10, ...over };
  swOf(s.player).startup = st;
  return st;
};
const loan = { principal: 1000, balance: 1000, rate: 0.1, payment: 264, yearsLeft: 5, since: 2030 } as unknown as SwStartup['loan'];
const lastLog = (s: GameState) => s.player.log[s.player.log.length - 1]?.text ?? '';

describe('53: the heir sells the software business', () => {
  for (const withLoan of [false, true])
    it(`cash rises by the price on the button${withLoan ? ', less the loan' : ''}`, () => {
      const s = life(26);
      startup(s, { family: ['Ada'], heirAsked: false, ...(withLoan && { loan }) });
      openEvent(s, findEvent(HEIR)!.def);
      const price = Number(s.pending!.vars!.sale);
      const owed = Number(s.pending!.vars!.owed);
      // round 8 (T1-02): the discount is on the business, the cash in its account changes hands in full
      expect(price).toBe(Math.round((startupValue(peekSw(s.player)!.startup, getCountry('tr').wageFactor) - 1800) * 0.7 + 1800));
      const before = s.player.money;
      choose(s, 'sell_biz');
      expect(s.player.money - before).toBe(price - owed);
      expect(peekSw(s.player)!.startup).toBeUndefined();
    });
  it('closing pays the till once and the loan once; the paper value falls to nothing', () => {
    const s = life(26);
    startup(s, { family: ['Ada'], heirAsked: false, customers: 0, loan });
    openEvent(s, findEvent(HEIR)!.def);
    const owed = Number(s.pending!.vars!.owed);
    const worth = packNetWorth(s);
    const before = s.player.money;
    choose(s, 'close_biz');
    expect(s.player.money - before).toBe(1800 - owed);
    expect(s.player.money - before).toBe(worth - packNetWorth(s));
  });
});

describe('57: a child heir’s software business sleeps', () => {
  it('takes and pays nothing until 18, keeps its value, and the card at 18 shows it', () => {
    const parent = life(45);
    startup(parent, { customers: 0, cash: 1800, last: 900 });
    const s = life(9);
    parent.player.ext!.software = { ...(parent.player.ext!.software as object), startup: { ...peekSw(parent.player)!.startup!, founded: s.year - 4 } };
    const line = softwareOnInherit(parent.player, s.player, s)!;
    expect(line).toContain('18');
    const b = peekSw(s.player)!.startup!;
    const money = s.player.money;
    for (let y = 0; y < 7; y++) {
      s.year++;
      softwareOnYear(makeCtx(s));
    }
    expect(s.player.money).toBe(money);
    expect([b.cash, b.customers, b.last]).toEqual([1800, 0, 0]);
    expect(startupPanel(s)!.rows.some((r) => /askıda/.test(r.value))).toBe(true);
    // awake again at 18, and only then asked about (round 8, T1-01)
    expect(softwareLate(makeCtx(s))).toBeNull();
    s.year += 2;
    expect(softwareLate(makeCtx(s))).toBe(HEIR);
    openEvent(s, findEvent(HEIR)!.def);
    expect(s.pending!.vars!.sale).toBe(1800);
    expect(s.pending!.body).toContain(makeCtx(s).h.fmt(1800));
    expect(s.pending!.choices.find((x) => x.id === 'run')!.disabled).toBeFalsy();
    softwareOnYear(makeCtx(s));
    expect(b.last).toBeLessThan(0);
  });
});

describe('58: laid off in a sector crisis', () => {
  const bust = (line: 0 | 1, since: number) => {
    const s = engineer();
    swOf(s.player).stake = { firm: 2, grant: 4000, mult: 1, since: s.year - since };
    const c = makeCtx(s);
    (c.rng as { next: () => number }).next = () => 1 - SECTOR_BUST / 2;
    (c.rng as { int: (a: number, b: number) => number }).int = (a) => (a === 0 ? line : a);
    careerProfileYear(c);
    return s;
  };
  it('the old firm’s shares stop vesting', () => {
    for (const line of [0, 1] as const) {
      const s = bust(line, 1);
      const text = lastLog(s);
      const st = peekSw(s.player)!.stake;
      if (/satın alındı/.test(text)) {
        expect(st).toBeUndefined();
        expect(text).toContain(makeCtx(s).h.fmt(1300)); // a quarter vested, at the usual buy-out price
      } else {
        expect(st!.left).toBe(s.year);
      }
    }
  });
  it('a bought firm never leaves a share behind, and a first-year share pays nothing', () => {
    const s = bust(1, 0);
    const st = peekSw(s.player)!.stake;
    expect(st === undefined || st.left === s.year).toBe(true);
  });
});

describe('68: every choice badge and lock label is in the Turkish table', () => {
  it('scans the content for requiresLabel and badge constants', () => {
    const files = (readdirSync('src/content', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => `src/content/${f}`);
    const found = new Map<string, string>();
    for (const file of files) {
      const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
      const consts = new Map<string, ts.Expression>();
      const take = (e: ts.Expression): void => {
        if (ts.isStringLiteralLike(e)) found.set(e.text, file);
        else if (ts.isConditionalExpression(e)) [e.whenTrue, e.whenFalse].forEach(take);
        else if (ts.isBinaryExpression(e)) [e.left, e.right].forEach(take);
        else if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) take(e.expression);
        else if (ts.isArrowFunction(e) && !ts.isBlock(e.body)) take(e.body);
        else if (ts.isIdentifier(e) && consts.has(e.text)) take(consts.get(e.text)!);
        // a call (c.t(en, tr)) carries its own Turkish
      };
      const walk = (n: ts.Node, visit: (n: ts.Node) => void): void => {
        visit(n);
        n.forEachChild((x) => walk(x, visit));
      };
      walk(src, (n) => {
        if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) consts.set(n.name.text, n.initializer);
      });
      walk(src, (n) => {
        if (ts.isPropertyAssignment(n) && /^(requiresLabel|badge)$/.test(n.name.getText(src))) take(n.initializer);
      });
    }
    expect(found.size).toBeGreaterThan(15);
    const missing = [...found].filter(([x]) => TR[x.replace(/^Needs (Smarts|Looks|Health) \d+\+$/, 'Needs $1 {n}+')] === undefined);
    expect(missing).toEqual([]);
    setUiLang('tr');
    try {
      expect(badgeText('Too young')).toBe('Yaşın küçük');
    } finally {
      setUiLang('en');
    }
  });
});

const side = (s: GameState, over: Partial<SideExt> = {}): SideExt => {
  const b: SideExt = { kind: 'bakery', since: s.year - 1, level: 0, rep: 50, last: 0, kit: 500, cash: 375, market: 1, ...over };
  (s.player.ext ??= {}).side = b;
  return b;
};
const forced = (s: GameState, luck: number) => {
  SHOP_SIM.luck = () => luck;
  const c = makeCtx(s);
  (c.rng as { next: () => number }).next = () => 0.5;
  return c;
};
afterEach(() => {
  SHOP_SIM.luck = undefined;
});

describe('69: the business texts match what happened', () => {
  it('S2-02: a capital call read after a hand-over names the loss year’s loss', () => {
    const s = life(30);
    const pt = {
      id: 'pt1', holderId: s.player.id, hhId: 'x', partnerId: 'q', partnerName: 'Sena', trade: 'mechanic', state: 'open', base: 9000, fittings: 5000, till: -3750, playerPut: 1, partnerPut: 1, shares: [], since: s.year - 5, playerShare: 50, share: 50,
      due: { kind: 'call', y: s.year - 1, need: 6750 },
      book: [
        { y: s.year - 1, result: -6750, toPlayer: 0, toPartner: 0, inPlayer: 0, inPartner: 0, till: -3750, share: 50, open: 3000, ev: 'call' },
        { y: s.year, result: 0, toPlayer: 0, toPartner: 0, inPlayer: 0, inPartner: 0, till: -3750, share: 50, open: -3750, ev: 'heir' },
      ],
    };
    (s as unknown as { partnerships: unknown[] }).partnerships = [pt];
    const c = makeCtx(s);
    c.vars.pt = 'pt1';
    const text = (partnershipCall.text as (x: typeof c) => string)(c);
    expect(text).toContain(`${c.h.fmt(6750)} zarar etti`);
    expect(text).not.toMatch(/[−-]\S*₺0/);
  });

  it('S2-06: the same capped profit never reads as great one year and scraping by the next', () => {
    const texts: string[] = [];
    for (const luck of [0.75, 1.0, 1.3, 1.5]) {
      const s = life(40);
      makeCtx(s).h.setJob('teacher');
      const b = side(s);
      const n = s.player.log.length;
      sideOnYear(forced(s, luck));
      expect(b.last).toBe(yearPnlOf(makeCtx(s), { ...b, rep: 50, market: 1 }, 1).result); // the hours cap the sales
      texts.push(...s.player.log.slice(n).map((l) => l.text));
    }
    expect(texts.filter((t) => /iyi bir yıl|banknot|zar zor|durgun/.test(t))).toEqual([]);
  });
  it('S2-06: a full-time owner’s good and slow years still speak', () => {
    const run = (luck: number) => {
      const s = life(40);
      side(s, { level: 2, cash: 9000 });
      sideOnYear(forced(s, luck));
      return s.player.log.map((l) => l.text).join('\n');
    };
    expect(run(1.4)).toMatch(/iyi bir yıl|banknot/);
    expect(run(1.0)).not.toMatch(/iyi bir yıl|banknot|zar zor|durgun/);
  });

  const forkTexts = (jobId: string, lang: Lang) => {
    const s = life(40, lang);
    const c = makeCtx(s);
    c.h.setJob(jobId);
    s.player.jobLevel = OWNER_JOBS[jobId].from;
    s.player.jobYears = 9;
    (s.player.ext as Record<string, unknown>).levelYear = s.year - 5;
    expect(ownerFork(c), jobId).toBeTruthy();
    const text = (shopChoice.text as (x: typeof c) => string)(c);
    const labels = shopChoice.choices!.map((ch) => (typeof ch.label === 'function' ? ch.label(c) : String(ch.label)));
    return { text, labels };
  };
  it('S2-07: doctors, lawyers and pharmacists are not at a shop counter', () => {
    for (const j of ['doctor', 'dentist', 'vet', 'psychologist', 'lawyer', 'pharmacist']) {
      expect(forkTexts(j, 'tr').text, j).not.toMatch(/tezgâh|ükkân|müdavim|müşteri/);
      expect(forkTexts(j, 'en').text, j).not.toMatch(/counter|shop|regulars|customer/);
    }
    expect(forkTexts('baker', 'tr').text).toContain('tezgâhtasın');
  });
  it('S2-07: the button says "Kendi fırınını aç" for every place', () => {
    const opens = Object.keys(OWNER_JOBS).map((j) => forkTexts(j, 'tr').labels[1].split(':')[0]);
    expect(opens).toContain('Kendi fırınını aç');
    expect(opens).toContain('Kendi muayenehaneni aç');
    expect(opens).toContain('Kendi eczaneni aç');
    expect(opens).toContain('Kendi kuaför salonunu aç');
    expect(opens).toContain('Kendi avukatlık büronu aç');
    expect(opens).toContain('Kendi mobilya atölyeni aç');
    expect(opens).toContain('Kendi kasap dükkânını aç');
    for (const o of opens) expect(o).toMatch(/^Kendi .+n[ıiuü] aç$/);
    const joins = Object.keys(OWNER_JOBS).map((j) => forkTexts(j, 'tr').labels[3].split(':')[0]);
    expect(joins).toContain('Bir fırına yarı yarıya ortak ol');
    expect(joins).toContain('Bir muayenehaneye yarı yarıya ortak ol');
    expect(joins).toContain('Bir kasap dükkânına yarı yarıya ortak ol');
  });

  const startupText = (over: Partial<SwStartup>) => {
    const s = engineer();
    startup(s, over);
    openEvent(s, findEvent(STARTUP)!.def);
    return `${s.pending!.title} ${s.pending!.body}`;
  };
  it('S2-08: "nobody knows it yet" is for a new product, "a good year" for a good year', () => {
    const y = engineer().year;
    expect(startupText({ founded: y - 1, customers: 0, peak: 0 })).toContain('henüz kimse bilmiyor');
    const faded = startupText({ founded: y - 20, customers: 0, peak: 14 });
    expect(faded).not.toContain('henüz kimse');
    expect(faded).toContain('14');
    expect(startupText({ founded: y - 5, customers: 10, last: 500 })).toContain('İyi bir yıl');
    expect(startupText({ founded: y - 5, customers: 10, last: -500 })).not.toMatch(/İyi bir yıl|kendini döndürüyor/);
    expect(startupText({ founded: y - 5, customers: 10, last: 500, lostY: y })).not.toContain('İyi bir yıl');
  });

  it('S2-09: an owner who retires is told the shop goes on', () => {
    for (const [jobId, kind] of [['hairdresser', 'salon'], ['doctor', 'practice']] as const) {
      const s = life(65);
      const c = makeCtx(s);
      c.h.setJob(jobId);
      s.player.jobLevel = 3;
      side(s, { kind, level: 2, job: jobId });
      const scene = retirementScene(c);
      expect(scene.text).not.toContain('kimin devralacağını');
      expect(scene.title).not.toContain('Servis');
      expect(scene.text).toMatch(/sende kalır/);
      expect(keepWorkingLine(c)).not.toMatch(/masa|İnsan kaynakları|pasta/);
      s.player.retired = true;
      s.player.jobId = null;
      const line = retirementLine(c, 'Kuaför Salonu Sahibi');
      expect(line).toMatch(/hâlâ senin/);
      expect(line).not.toMatch(/yerine gelen kişi/);
    }
    // an employee with a small side business retires from the job as before
    const s = life(65);
    makeCtx(s).h.setJob('teacher');
    side(s);
    expect(retirementScene(makeCtx(s)).text).not.toMatch(/sende kalır/);
  });
});

describe('73: small texts', () => {
  it('S2-10: the interest reason names late bills only when there are some', () => {
    const card = (over: Partial<SideExt>) => {
      const s = life(40);
      const b = side(s, { level: 2, cash: 9000, ...over });
      const c = forced(s, 1);
      sideOnYear(c);
      b.year!.reasons = ['interest'];
      return bizCard(c, b);
    };
    const l = { left: 6000, pay: 1500 };
    expect(card({ loan: l })).toMatch(/Neden: kredi faizi\./);
    expect(card({ overdue: 500 })).toMatch(/Neden: geciken borç faizi\./);
    expect(card({ overdue: 500, loan: l })).toMatch(/Neden: kredi ve geciken borç faizi\./);
  });
  it('S2-11: the desk note', () => {
    const s = engineer();
    swOf(s.player);
    expect(softwarePanel(s)!.note).toBe('Fazla mesai işi hızlı teslim eder ama bedelini teknik borçla ve evdeki akşamlarla ödersin.');
  });
});

describe('S1-01: the smallest side business has bad years', () => {
  /** 6 kinds × seeds × 15 years beside a job; the best a year can be is an ordinary year. */
  const sample = (tended: boolean) => {
    const out: Record<string, { bad: number; loss: number; years: number; got: number; best: number }> = {};
    for (const kind of SIDE_KINDS)
      for (let seed = 1; seed <= 40; seed++) {
        const s = life(35, 'tr', seed);
        makeCtx(s).h.setJob('teacher');
        const b = side(s, { kind, cash: 1000, rep: 40, since: s.year });
        const r = (out[kind] ??= { bad: 0, loss: 0, years: 0, got: 0, best: 0 });
        for (let y = 0; y < 15; y++) {
          if (tended) b.pushed = s.year;
          s.year++;
          const c = makeCtx(s);
          const ord = yearPnlOf(c, { ...b }, 1).result;
          sideOnYear(c);
          r.years++;
          r.got += b.last;
          r.best += ord;
          if (b.last < 0) r.loss++;
          if (b.last < 0.6 * ord) r.bad++;
          delete b.payables;
          delete b.overdue;
        }
      }
    return out;
  };
  it('8–15% of the years are bad, a few per cent lose money, and it is still worth opening', () => {
    for (const [k, r] of Object.entries(sample(false))) {
      expect(r.bad / r.years, k).toBeGreaterThanOrEqual(0.08);
      expect(r.bad / r.years, k).toBeLessThanOrEqual(0.15);
      expect(r.loss / r.years, k).toBeGreaterThanOrEqual(0.03);
      expect(r.got / r.best, k).toBeGreaterThanOrEqual(0.7);
      expect(r.got / r.best, k).toBeLessThanOrEqual(0.92);
    }
  });
  it('extra hours (sb_push) halve the risk without removing it', () => {
    const sum = (x: ReturnType<typeof sample>, f: 'bad' | 'loss') => Object.values(x).reduce((a, r) => a + r[f], 0);
    const [plain, tended] = [sample(false), sample(true)];
    expect(sum(tended, 'bad')).toBeLessThan(sum(plain, 'bad') * 0.65);
    expect(sum(tended, 'loss')).toBeLessThan(sum(plain, 'loss') * 0.75);
    expect(sum(tended, 'loss')).toBeGreaterThan(0);
  });
  it('the player is told why, in the log and on the card', () => {
    for (const kind of SIDE_KINDS) {
      const s = life(40);
      makeCtx(s).h.setJob('teacher');
      const b = side(s, { kind });
      const c = forced(s, 0.5);
      sideOnYear(c);
      expect(b.last).toBeLessThan(0);
      expect(b.year!.setback).toBeGreaterThan(0);
      const { revenue, materials, rent, staff, energy, other, cover, operating } = b.year!.pnl;
      expect(revenue - materials - rent - staff - energy - other - cover).toBe(operating);
      const text = s.player.log.map((l) => l.text).join('\n');
      expect(text).toContain(c.h.fmt(b.year!.setback!));
      expect(text).toContain(c.h.fmt(-b.last));
      expect(text).not.toMatch(/Kira ve maaş|undefined|\{/);
    }
  });
  it('bigger sizes, trade shops and practices keep their books', () => {
    const s = life(40);
    const c = makeCtx(s);
    for (const b of [side(s, { level: 1 }), side(s, { level: 2 }), side(s, { kind: 'repair', level: 0, job: 'mechanic' }), side(s, { kind: 'practice', level: 2 })]) {
      const a = yearPnlOf(c, b, 0.5);
      expect(yearPnlOf(c, b, 0.5, undefined, true)).toEqual(a);
    }
  });
  it('real play: a year ahead with extra hours counts for that year’s books', () => {
    const s = life(40);
    makeCtx(s).h.setJob('teacher');
    side(s);
    doActivity(s, 'sb_push');
    SHOP_SIM.luck = () => 0.6;
    ageUp(s);
    expect((s.player.ext!.side as SideExt).year?.setback).toBeUndefined();
  });
});
