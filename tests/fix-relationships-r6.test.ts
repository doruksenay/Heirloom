// Playtest round 6, package 6 (relationships and the heir): #26, #30, #31, #33, #42, #43, #45.
import { describe, expect, it } from 'vitest';
import { ageUp, continueAsChild, finishLife, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import * as interactions from '../src/engine/interactions';
import { homeEquity } from '../src/engine/economy';
import * as relationships from '../src/content/base/relationships';
import type { GameState, Person, Profile, RelationKind } from '../src/engine/types';

const profile = (language: 'en' | 'tr'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const start = (age: number, language: 'en' | 'tr' = 'tr', seed = 7): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile(language));
  s.lang = language;
  for (const q of Object.values(s.people)) q.birthYear -= age;
  s.player.birthYear -= age;
  s.pending = null;
  return s;
};
const add = (s: GameState, kind: RelationKind, firstName: string, age: number, closeness = 80): Person => {
  const c = makeCtx(s);
  const q = c.h.newPerson({ age, gender: 'male' });
  q.firstName = firstName;
  c.h.addRelation(q, kind, closeness);
  return q;
};
const rel = (s: GameState, id: string) => s.player.relations.find((r) => r.personId === id)!;
const lastLog = (s: GameState) => s.player.log[s.player.log.length - 1].text;
/** A married home owner: a mortgage, a young child. */
const household = (money: number, language: 'en' | 'tr' = 'tr') => {
  const s = start(40, language);
  const sp = add(s, 'spouse', 'Kerem', 41);
  const kid = add(s, 'child', 'Nehir', 9);
  s.player.money = money;
  s.player.home = { ...s.player.home, owned: true, value: 60000, furniture: ['sofa_linen', 'tv_flat'], loan: { balance: 20000, payment: 2000, yearsLeft: 10, term: 20, principal: 40000 } };
  return { s, sp, kid };
};

describe('#30 a plan for a baby ends with the couple', () => {
  const trying = (kind: 'partner' | 'spouse') => {
    const s = start(28);
    const q = add(s, kind, 'Kerem', 29);
    makeCtx(s).h.flag('trying');
    return { s, q };
  };

  it('a break-up and a divorce from the album drop it', () => {
    for (const [kind, id] of [['partner', 'breakup'], ['spouse', 'divorce']] as const) {
      const { s, q } = trying(kind);
      expect(interactions.interact(s, q.id, id)).toBeTruthy();
      expect(s.player.flags.trying).toBeUndefined();
    }
  });

  it('no baby with someone new the year after', () => {
    for (let i = 1; i <= 30; i++) {
      const { s, q } = trying('spouse');
      interactions.interact(s, q.id, 'divorce');
      add(s, 'partner', 'Emre', 29);
      s.rng = i * 7919;
      ageUp(s);
      expect(s.pending?.eventId).not.toBe('base.baby_name');
    }
  });

  it('the death of a spouse drops it, and a baby pushed back a year does not come after the couple', () => {
    const { s, q } = trying('spouse');
    q.birthYear = s.year - 118;
    q.stats.health = 0;
    for (let i = 0; i < 12 && q.deathYear === undefined; i++) {
      s.pending = null;
      s.player.flags.trying = s.year;
      ageUp(s);
    }
    expect(q.deathYear).toBeDefined();
    expect(s.player.flags.trying).toBeUndefined();
    s.pending = null;
    add(s, 'partner', 'Emre', 29);
    ((s.player.ext ??= {}).engine ??= {} as never);
    (s.player.ext.engine as { deferred?: string }).deferred = 'base.baby_name';
    ageUp(s);
    expect((s as GameState).pending?.eventId).not.toBe('base.baby_name');
  });
});

describe('#31 a divorce settles the home on what it is worth after the loan', () => {
  it('the share is a quarter of the equity', () => {
    const { s, sp } = household(200000);
    const share = Math.round(homeEquity(s.player.home) * 0.25);
    expect(share).toBeLessThan(60000 * 0.25);
    const line = relationships.divorceTerms(makeCtx(s), sp.id);
    expect(s.player.money).toBe(100000 - share);
    expect(line).toContain(makeCtx(s).h.fmt(share));
    expect(s.player.home.furniture).toContain('sofa_linen');
  });

  it('a sofa named in the text leaves the house; without one nothing is named', () => {
    for (const lang of ['tr', 'en'] as const) {
      const a = household(1000, lang);
      const rng = a.s.rng;
      const line = relationships.divorceTerms(makeCtx(a.s), a.sp.id);
      expect(a.s.rng).toBe(rng);
      expect(line).toContain(lang === 'tr' ? 'keten kanepeyi aldı' : 'took the linen sofa');
      expect(a.s.player.home.furniture).toEqual(['tv_flat']);
      expect(a.s.player.money).toBe(0);

      const b = household(0, lang);
      b.s.player.home.furniture = ['tv_flat'];
      const bare = relationships.divorceTerms(makeCtx(b.s), b.sp.id);
      expect(bare).not.toMatch(/koltu|kanepe|pikap|araba|sofa|record player|car\b/);
      expect(b.s.player.home.furniture).toEqual(['tv_flat']);
    }
  });

  it('the car goes when there is one, and every sofa has a name', async () => {
    const { FURNITURE } = await import('../src/engine/home');
    for (const f of FURNITURE.filter((x) => x.slot === 'sofa')) {
      const { s, sp } = household(0);
      s.player.home.furniture = [f.id];
      s.player.ext = { ...s.player.ext, car: { tier: 1, boughtYear: s.year, price: 9000, value: 8000, condition: 90 } };
      const line = relationships.divorceTerms(makeCtx(s), sp.id);
      expect(line).toMatch(/arabayı ve \S+.* (kanepeyi|sediri) aldı/);
      expect(line).not.toContain('arabayı ve kanepeyi');
      expect(s.player.ext?.car).toBeUndefined();
    }
  });
});

describe('#26 the album divorce follows the same terms, after a question', () => {
  it('same money, home and children as the card', () => {
    for (const money of [200000, 1000, 0, -500]) {
      const card = household(money);
      const album = household(money);
      relationships.divorceTerms(makeCtx(card.s), card.sp.id);
      expect(interactions.interact(album.s, album.sp.id, 'divorce')).toBeTruthy();
      expect(album.s.player.money).toBe(card.s.player.money);
      expect(album.s.player.home).toEqual(card.s.player.home);
      expect(rel(album.s, album.kid.id).closeness).toBe(rel(card.s, card.kid.id).closeness);
      expect(rel(album.s, album.kid.id).closeness).toBeLessThan(80);
    }
  });

  it('the question changes nothing and shows the amounts that then go', () => {
    for (const lang of ['tr', 'en'] as const) for (const money of [200000, 1000]) {
      const { s, sp } = household(money, lang);
      const before = JSON.stringify(s);
      const q = interactions.endingQuestion(s, sp.id, 'divorce')!;
      expect(JSON.stringify(s)).toBe(before);
      const quote = relationships.divorceQuote(s.player);
      interactions.interact(s, sp.id, 'divorce');
      const fmt = makeCtx(s).h.fmt;
      expect(s.player.money).toBe(money - quote.half - quote.buyout);
      for (const text of [q.body, lastLog(s)]) for (const n of [quote.half, quote.share, quote.buyout]) expect(text).toContain(fmt(n));
      expect(q.body).toContain(fmt(s.player.money));
    }
  });

  it('a break-up asks too; other interactions do not', () => {
    const s = start(25);
    const q = add(s, 'partner', 'Kerem', 26);
    expect(interactions.endingQuestion(s, q.id, 'breakup')?.title).toBe("Kerem'le ayrılmak istiyor musun?");
    expect(interactions.endingQuestion(s, q.id, 'hug')).toBeNull();
  });
});

describe('#33 last words name the heir who carries on', () => {
  it('another heir than the likeliest one', () => {
    let seen = 0;
    for (const lang of ['tr', 'en'] as const)
      for (let i = 1; i <= 40; i++) {
        const s = start(70, lang);
        const likely = add(s, 'child', 'Gamze', 30, 95);
        const picked = add(s, 'child', 'Nehir', 28, 40);
        s.dynasty.heirlooms.push({ uid: 'h1', defId: 'teaset', name: 'Tea set', story: [], generations: 1 } as never);
        s.rng = i * 7919;
        finishLife(s);
        if (!s.dead!.finalWords.includes(likely.firstName)) continue;
        seen++;
        const expected = s.dead!.finalWords.replace('Gamze', 'Nehir');
        s.dead = JSON.parse(JSON.stringify(s.dead)); // a reloaded save: the record and the album page are two objects
        continueAsChild(s, picked.id);
        expect(s.dynasty.lives[0].finalWords).toBe(expected);
      }
    expect(seen).toBeGreaterThan(4);
  });

  it('words without a name stay as they are', async () => {
    const { wordsForHeir } = await import('../src/engine/game');
    expect(wordsForHeir('Çiçekleri sulayın.', 'Nehir', 'tr')).toBe('Çiçekleri sulayın.');
    expect(wordsForHeir('Saati kurmayı unutma, Can.', 'Nehir', 'tr')).toBe('Saati kurmayı unutma, Nehir.');
  });
});

describe('#42 the end of a line says where the money went', () => {
  it('to the state, to a living spouse, or nothing to say', async () => {
    const { estateLeftLine } = await import('../src/ui/screens/Summary');
    const { setUiLang } = await import('../src/i18n/ui');
    setUiLang('tr');
    const alone = start(80);
    alone.player.relations = [];
    alone.player.money = 92250;
    finishLife(alone);
    expect(estateLeftLine(alone)).toContain(makeCtx(alone).h.fmt(alone.dead!.netWorth));
    expect(estateLeftLine(alone)).toContain('devlete geçti');

    const widow = start(80);
    widow.player.relations = [];
    add(widow, 'spouse', 'Kerem', 79);
    widow.player.money = 92250;
    finishLife(widow);
    expect(estateLeftLine(widow)).toContain("Kerem'e geçti");
    widow.dead!.netWorth = -10;
    expect(estateLeftLine(widow)).toBe('');
    setUiLang('en');
  });
});

describe('#43 a refused adoption says what it cost', () => {
  it('names the amount taken, and only when something was', async () => {
    const { adoptChild } = await import('../src/content/base/adoption');
    let refused = 0;
    for (const lang of ['tr', 'en'] as const) for (const money of [500000, 0]) for (const record of [0, 2])
      for (let i = 1; i <= 40; i++) {
        const s = start(35, lang);
        s.player.money = money;
        s.player.criminalRecord = record;
        s.rng = i * 7919;
        const line = adoptChild(makeCtx(s), true);
        if (s.player.relations.some((r) => r.kind === 'child')) continue;
        refused++;
        const paid = money - s.player.money;
        if (paid > 0) expect(line).toContain(makeCtx(s).h.fmt(paid));
        else expect(line).not.toMatch(/Başvuru masrafı|application cost/);
      }
    expect(refused).toBeGreaterThan(20);
  });
});

describe('#45 a divorced spouse is a former spouse', () => {
  it('the label tells a marriage from a romance; older saves keep theirs', async () => {
    const { kinLabel } = await import('../src/ui/screens/Family');
    const { setUiLang } = await import('../src/i18n/ui');
    for (const lang of ['tr', 'en'] as const) {
      setUiLang(lang);
      const { s, sp } = household(0, lang);
      interactions.interact(s, sp.id, 'divorce');
      expect(kinLabel(rel(s, sp.id), sp, s.player, lang)).toBe(lang === 'tr' ? 'Eski eş' : 'Ex-husband');
      const love = add(s, 'partner', 'Emre', 40);
      interactions.interact(s, love.id, 'breakup');
      expect(kinLabel(rel(s, love.id), love, s.player, lang)).toBe(lang === 'tr' ? 'Eski sevgili' : 'Ex');
      delete rel(s, sp.id).married;
      expect(kinLabel(rel(s, sp.id), sp, s.player, lang)).toBe(lang === 'tr' ? 'Eski sevgili' : 'Ex');
      expect(interactions.interactionsFor(s, sp.id)).toEqual([]); // so the sheet counts no interactions
    }
    setUiLang('en');
  });
});
