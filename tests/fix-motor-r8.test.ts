import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, heirJobTitle, newGame, passTorch, torchHeirs, type YearMoney } from '../src/engine/game';
import { DAILY_CATEGORIES, dailyPlan } from '../src/engine/daily';
import { makeCtx } from '../src/engine/context';
import { liveStory, syncStory } from '../src/engine/home-story';
import { findEvent } from '../src/content/registry';
import { homeStoryView } from '../src/content/base/home-living';
import { lendForShop } from '../src/content/base/sibling-business';
import { setUiLang, T, TR } from '../src/i18n/ui';
import { budgetRows } from '../src/ui/life-money';
import type { GameState, Lang, Person, Profile } from '../src/engine/types';

// Playtest round 8, engine part (reports t5-web and t1-regresyon).

const profileOf = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const step = (s: GameState) => {
  if (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
  else ageUp(s);
};
const untilAge = (s: GameState, age: number, each?: () => void) => {
  while (!s.dead && (s.pending || s.year - s.player.birthYear < age)) {
    each?.();
    step(s);
  }
  each?.();
};
const familyStory = (seed: number, lang: Lang = 'en', countryId = 'us', city = 'Boston') =>
  newGame({ firstName: 'Ann', lastName: 'Stone', gender: 'female', countryId, city, seed, scenario: 'family_loan' }, profileOf(lang));

describe('81 (T5-01): a parent who handed over keeps the job they had', () => {
  type How = 'retired' | 'working' | 'jobless';
  const handOver = (seed: number, lang: Lang, how: How, spoil?: (q: Person) => void) => {
    const s = familyStory(seed, lang);
    let jobId: string | undefined;
    untilAge(s, 66, () => (jobId = s.player.jobId ?? jobId));
    if (s.dead || !torchHeirs(s).length) return undefined;
    const p = s.player;
    if (how === 'retired' && p.jobId) {
      p.retired = true;
      p.jobId = null;
    }
    if (how === 'jobless') {
      p.jobId = null;
      p.jobTitle = undefined;
      p.retired = false;
      p.ext = { ...p.ext, engine: {}, people: {} };
    }
    const heir = torchHeirs(s)[0].person.id;
    if (!passTorch(s, heir)) return undefined;
    const career = s.dead!.career;
    continueAsChild(s, heir);
    const q = s.people[p.id];
    spoil?.(q);
    for (let i = 0; i < 8 && !s.dead; i++) step(s);
    return { s, q, career, jobId };
  };

  for (const lang of ['en', 'tr'] as const)
    for (const how of ['retired', 'working'] as const)
      it(`${lang}, ${how}: household title, person sheet and job match the album`, () => {
        let seen = 0;
        for (let seed = 1; seed <= 10; seed++) {
          const r = handOver(seed, lang, how);
          if (!r || !r.jobId) continue;
          seen++;
          expect(r.q.jobTitle).toBe(r.career);
          expect(heirJobTitle(r.s, r.q)).toBe(r.career);
          expect(r.q.jobId).toBe(r.jobId);
        }
        expect(seen).toBeGreaterThan(2);
      });

  it('an older save without the job id, or with another job already drawn, finds the real one again', () => {
    for (const lang of ['en', 'tr'] as const) {
      const old = handOver(1, lang, 'retired', (q) => delete q.jobId)!;
      expect([old.q.jobId, old.q.jobTitle]).toEqual([old.jobId, old.career]);
      const drawn = handOver(1, lang, 'retired', (q) => Object.assign(q, { jobId: 'architect', jobTitle: 'Retired Principal Architect' }))!;
      expect([drawn.q.jobId, drawn.q.jobTitle]).toEqual([drawn.jobId, drawn.career]);
    }
  });

  it('someone who never had a job is not given one', () => {
    const r = handOver(1, 'en', 'jobless')!;
    expect(r.q.jobTitle).toBeUndefined();
    expect(r.q.jobId).toBeNull();
  });
});

const textOf = (s: GameState, id: string, vars: Record<string, string | number> = {}) => {
  const e = findEvent(id)!.def;
  const c = makeCtx(s, vars);
  return typeof e.text === 'function' ? e.text(c) : c.t(...(e.text as unknown as [string, string]));
};

describe('100 (T5-03): the year a home was bought', () => {
  it('the family story: the flat was bought when its mortgage began, and is a flat, not a house', () => {
    for (const [lang, country, city] of [['en', 'us', 'Boston'], ['en', 'uk', 'Leeds'], ['tr', 'tr', 'İzmir']] as const) {
      const s = familyStory(1, lang, country, city);
      const start = s.year;
      const story = liveStory(s.player)!;
      expect(story.since).toBe(start - 13); // 63 today, a mortgage from 50
      untilAge(s, 66);
      const heir = torchHeirs(s)[0].person.id;
      passTorch(s, heir);
      continueAsChild(s, heir);
      const line = s.player.log.find((l) => l.text.includes(String(start - 13)))!.text;
      if (lang === 'tr') expect(line).toMatch(/yılında aldığından beri ev ailede/);
      else expect(line).toContain(country === 'uk' ? 'The flat has been in the family since Ann' : 'The apartment has been in the family since Ann');
      expect(homeStoryView(s.player, lang).lines[0]).toContain(String(start - 13));
    }
  });

  it('a home that was already theirs with no year on record names none', () => {
    const s = familyStory(1);
    s.player.ext!.house = { tier: 'flat' };
    syncStory(s.player, s.year);
    for (const lang of ['en', 'tr'] as const) expect(homeStoryView(s.player, lang).lines[0]).not.toMatch(/\d{4}/);
    untilAge(s, 66);
    const heir = torchHeirs(s)[0].person.id;
    passTorch(s, heir);
    continueAsChild(s, heir);
    for (const lang of ['en', 'tr'] as const) expect(homeStoryView(s.player, lang).lines[0]).not.toMatch(/\d{4}/);
    expect(s.player.log.some((l) => l.text === "The apartment stays in the family after Ann. Now it is yours.")).toBe(true);
  });
});

describe('101 (T5-04): how many generations kept an heirloom', () => {
  const withItem = (lang: Lang, generations: number) => {
    const s = familyStory(1, lang);
    s.dynasty.heirlooms = [{ uid: 'x1', defId: 'typewriter', name: 'The typewriter', sinceYear: s.year - 100, generations, story: [], holders: ['Ata'] }];
    return s;
  };
  it('the museum and the crack say the same number as the Home screen', () => {
    for (const [lang, word] of [['en', 'generations'], ['tr', 'kuşaktır']] as const) {
      const s = withItem(lang, 5);
      expect(textOf(s, 'base.gx_museum_offer', { uid: 'x1' })).toContain(`5 ${word}`);
      const kid = s.player.relations.find((r) => r.kind === 'child')!.personId;
      expect(textOf(s, 'base.gx_heirloom_crack', { uid: 'x1', kid })).toContain(`5 ${word}`);
    }
  });
  it('five keepers are four changes of hands; the first keeper has none', () => {
    const near = (lang: Lang, g: number) => textOf(withItem(lang, g), 'base.hl_near_loss', { uid: 'x1', v: 0, hid: 'x1' });
    expect(near('en', 5)).toContain('changed hands 4 times');
    expect(near('en', 3)).toContain('changed hands twice');
    expect(near('en', 2)).toContain('changed hands once');
    expect(near('en', 1)).not.toContain('changed hands');
    expect(near('tr', 5)).toContain('4 kez el değiştirdi');
    expect(near('tr', 1)).not.toContain('el değiştirdi');
  });
});

describe('110 (T5-09, T5-10, T5-11): small texts', () => {
  it('the box holds the papers of n lifetimes', () => {
    const s = familyStory(1);
    untilAge(s, 66);
    const heir = torchHeirs(s)[0].person.id;
    passTorch(s, heir);
    continueAsChild(s, heir);
    s.dynasty.lives = [1, 2].map((i) => ({ ...s.dynasty.lives[0], personId: `old${i}`, handedOver: undefined }));
    expect(textOf(s, 'base.gx_family_archive')).toContain('a box: the papers of 2 lifetimes.');
  });
  it('the first log names the Album, a tab that exists', () => {
    expect(familyStory(1).player.log.map((l) => l.text).join(' ')).toMatch(/in the Album/);
    const tr = familyStory(1, 'tr').player.log.map((l) => l.text).join(' ');
    expect(tr).toMatch(/Albüm sekmesinden bayrağı/);
    expect(tr).not.toMatch(/Aile ekran/);
  });
  it('a closed shop is not said to pay when it can', () => {
    for (const lang of ['en', 'tr'] as const) {
      const at = (state: 'failed' | 'trading') => {
        const s = familyStory(1, lang);
        const sib = s.people[s.player.relations.find((r) => r.kind === 'sibling')!.personId];
        const c = makeCtx(s);
        lendForShop(c, sib, 7500);
        sib.familyLoan = { decision: 'lent', year: s.year, byId: s.player.id, byName: s.player.firstName, amount: 7500 };
        s.pending = null;
        s.player.birthYear -= 3;
        const heir = torchHeirs(s)[0].person.id;
        passTorch(s, heir);
        sib.siblingBusiness!.state = state;
        continueAsChild(s, heir);
        return textOf(s, 'base.fl_heir', { pid: sib.id });
      };
      const open = lang === 'en' ? /when the shop can pay/ : /dükkân kazandıkça/;
      expect(at('trading')).toMatch(open);
      expect(at('failed')).not.toMatch(open);
      expect(at('failed')).toMatch(lang === 'en' ? /the shop is closed, so only what/ : /dükkân kapandığı için yalnız/);
    }
  });
});

describe('82 (T5-02): the daily challenge in a build without the featured pack', () => {
  const days = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
  const packOf = (id: string) => DAILY_CATEGORIES.find((c) => c.id === id)!.pack;

  it('never features a pack that is not there, and every category can be won', () => {
    for (const d of days) {
      const web = dailyPlan(d, 'global', () => false);
      expect(web.featuredPack).toBeUndefined();
      expect(new Set(web.categories).size).toBe(3);
      expect(web.categories.some(packOf)).toBe(false);
    }
  });

  it('is the same person as in the app, and an ordinary day is the same day', () => {
    for (const d of days) {
      const { categories: a, featuredPack, ...app } = dailyPlan(d, 'global');
      const { categories: w, featuredPack: none, ...web } = dailyPlan(d, 'global', () => false);
      expect(none).toBeUndefined();
      expect(web).toEqual(app);
      expect(w.slice(featuredPack ? 1 : 0)).toEqual(a.slice(featuredPack ? 1 : 0));
    }
  });

  it('builds with the packs keep their plan', () => {
    // pinned before the fix
    expect(dailyPlan('2026-12-30', 'global')).toEqual({
      date: '2026-12-30', seed: 1084199501, countryId: 'de', city: 'Kiel', gender: 'female', firstName: 'Mila', lastName: 'Weber',
      featuredPack: 'boss', categories: ['company', 'wealth', 'loved'],
    });
  });
});

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('106 (T1-08): what Frugal costs', () => {
  it('both languages say 10 to 20 points, as measured', () => {
    const [en] = /Frugal: you spend[^']*/.exec(read('src/ui/screens/Life.tsx'))!;
    expect(en).toContain('some 10 to 20 points less happy');
    expect(TR[en]).toContain('10–20 puan daha mutsuz');
  });
});

describe('109 (T1-06, T1-07, T5-13, T5-14): screens', () => {
  const lines = { living: 0, kids: 0, rent: 0, instalment: 0, upkeep: 0, care: 0, lifestyle: 0, wealth: 0, interest: 0, plan: 0 };
  const year = (over: Partial<typeof lines>, support = 0): YearMoney => ({ year: 2049, age: 23, gross: 0, pay: 0, support, cost: 0, saved: 0, lines: { ...lines, ...over } });
  const heads = (y: YearMoney) => {
    const { rows } = budgetRows(y, familyStory(1).player, 'en');
    return { heads: rows.filter((r) => r.head).map((r) => r.k), rows: rows.length };
  };
  it('a budget heading only stands over lines', () => {
    expect(heads(year({}))).toEqual({ heads: [], rows: 0 });
    expect(heads(year({ living: 5000 }))).toEqual({ heads: ['Spending'], rows: 2 });
    expect(heads(year({}, 5000)).heads).toEqual(['Income']);
    expect(heads(year({ living: 5000 }, 5000)).heads).toEqual(['Income', 'Spending']);
    expect(TR['No income and no spending that year.']).toBeTruthy();
  });
  it('very large text: amounts stay on one line and the heirloom power gets its own row', () => {
    const css = read('src/ui/styles.css');
    expect(css).toMatch(/\[data-text='xlarge'\] \.ledger-item \.v \{ white-space: nowrap; \}/);
    expect(css).not.toMatch(/\[data-text='xlarge'\] \.ledger-item \.v \{ white-space: normal/);
    expect(css).toMatch(/\[data-text='xlarge'\] \.heirloom-power \{[^}]*flex: 1 0 100%/);
    expect(read('src/ui/screens/Home.tsx')).toContain('class="chip accent heirloom-power"');
  });
  it('the last life of a run shows its own points', () => {
    expect(read('src/ui/screens/Summary.tsx')).toMatch(/runLife && runOver\) rows\.push\(\[T\('This life'\)/);
    setUiLang('tr');
    expect(T('+{score} points · generation {g}/{max}', { score: '957', g: 10, max: 10 })).toBe('+957 puan · kuşak 10/10');
    setUiLang('en');
  });
});

describe('110 (T5-12): loading a file in the browser', () => {
  it('the web build speaks of the browser, the app of the phone', () => {
    const src = read('src/ui/screens/Backup.tsx');
    expect(src).toMatch(/WEB_PUBLIC \? T\('It takes the place of the family in this browser\.'\) : T\('It takes the place of the family on this phone\.'\)/);
    expect(src.match(/on this phone/g)).toHaveLength(1);
    expect(TR['It takes the place of the family in this browser.']).toBe('Bu tarayıcıdaki ailenin yerini alır.');
  });
});
