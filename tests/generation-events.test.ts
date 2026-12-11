import { describe, expect, it } from 'vitest';
import { choose, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { generationEvents, GX_DECISION_FAMILY, GX_MIN_GEN } from '../src/content/base/gen-exclusive';
import type { EventDef } from '../src/content/types';
import { eligibleJobs } from '../src/content/base/util';
import type { GameState, HeirloomInstance, Lang, LifeRecord, Profile } from '../src/engine/types';

// Generation-exclusive decisions (pilot of 12): each opens only from its generation on and only with the history its
// text quotes; every choice resolves in both languages; the same seed plays the same outcome in both languages.

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });

function game(seed: number, lang: Lang, age = 40): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile(lang));
  s.year += age;
  s.player.money = 5_000_000;
  s.player.stats.smarts = 70;
  s.player.jailYears = 0;
  return s;
}

let n = 0;
function rec(s: GameState, over: Partial<LifeRecord> = {}): LifeRecord {
  n++;
  return {
    personId: `old${n}`,
    name: `Ata${n} Kaya`,
    gender: n % 2 ? 'male' : 'female',
    birthYear: s.year - 110,
    deathYear: s.year - 30,
    age: 80,
    city: 'Ankara',
    career: 'Teacher',
    cause: 'old age',
    generation: 1,
    children: 1,
    grandchildren: 1,
    netWorth: 1000,
    legacy: 100,
    finalWords: '',
    ...over,
  };
}
function kid(s: GameState, age: number): string {
  const c = makeCtx(s);
  const k = c.h.newPerson({ age, lastName: s.player.lastName });
  c.h.addRelation(k, 'child', 70);
  return k.id;
}
function sibling(s: GameState): string {
  const c = makeCtx(s);
  const k = c.h.newPerson({ age: 42, lastName: s.player.lastName });
  c.h.addRelation(k, 'sibling', 60);
  return k.id;
}
const item = (s: GameState, generations: number): HeirloomInstance => ({ uid: `hl${generations}`, defId: 'clock', name: 'The Clock', sinceYear: s.year - 100, generations, story: [], holders: ['Ata'] });

/** A family history that opens each event at its threshold. */
const SETUPS: Record<string, (s: GameState) => void> = {
  'base.gx_trade_call': (s) => {
    s.dynasty.lives = [rec(s)];
    s.player.education = 'university';
    s.player.jobId = null;
  },
  'base.gx_shared_debt': (s) => {
    s.dynasty.lives = [rec(s, { netWorth: -20_000 })];
    sibling(s);
  },
  'base.gx_young_dream': (s) => {
    s.dynasty.lives = [rec(s, { age: 41 })];
    kid(s, 12);
  },
  'base.gx_elder_table': (s) => {
    const mom = s.player.relations.find((r) => r.kind === 'mother' || r.kind === 'father')!;
    s.dynasty.lives = [rec(s, { personId: mom.personId, handedOver: true, diedYear: undefined })];
    kid(s, 10);
  },
  'base.gx_heirloom_crack': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 2)];
    kid(s, 8);
  },
  'base.gx_centenary': (s) => {
    s.dynasty.lives = [rec(s, { birthYear: s.year - 101 }), rec(s)];
    sibling(s);
  },
  'base.gx_family_archive': (s) => {
    s.dynasty.lives = [rec(s, { career: 'Teacher' }), rec(s, { netWorth: -500, career: 'No career' })];
  },
  'base.gx_fame_question': (s) => {
    s.dynasty.lives = [rec(s, { ribbon: 'scholar' }), rec(s, { ribbon: 'ordinary' })];
    kid(s, 10);
  },
  'base.gx_debt_returns': (s) => {
    s.dynasty.lives = [rec(s), rec(s)];
    s.dynasty.echoes = { mr_gx_debt_left: { generation: 2, name: 'Ata' } };
  },
  'base.gx_museum_offer': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 5)];
  },
  'base.gx_historian': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.echoes = { mr_paid_bribe: { generation: 2, name: 'Ata' } };
  },
  'base.gx_tenth_words': (s) => {
    s.dynasty.lives = [rec(s, { career: 'Teacher' }), rec(s, { career: 'Teacher' }), rec(s, { netWorth: -10 })];
    s.dynasty.heirlooms = [item(s, 7)];
  },
};

const def = (id: string) => findEvent(id)!.def as EventDef;
function prepared(id: string, lang: Lang, gen: number, seed = 7): GameState {
  const s = game(seed, lang);
  s.dynasty.generation = gen;
  SETUPS[id](s);
  return s;
}
const ENGLISH = /(^|[^\p{L}])(the|you|and|your|with)([^\p{L}]|$)/iu;
const BROKEN = /undefined|NaN|\[object|\{\w+\}/;

describe('generation-exclusive decisions (pilot)', () => {
  const ids = generationEvents.filter((e) => !e.scheduled).map((e) => e.id);

  it('has 12 decisions across every generation threshold, each with a decision family', () => {
    expect(ids.length).toBe(12);
    const gens = ids.map((id) => GX_MIN_GEN[id]);
    expect(gens.filter((g) => g === 2).length).toBeGreaterThanOrEqual(4);
    expect(gens.some((g) => g === 3)).toBe(true);
    expect(gens.some((g) => g >= 4 && g <= 5)).toBe(true);
    expect(gens.some((g) => g >= 6 && g <= 9)).toBe(true);
    expect(gens.some((g) => g >= 10)).toBe(true);
    for (const e of generationEvents) expect(GX_DECISION_FAMILY[e.id], e.id).toBeTruthy();
    for (const id of ids) expect(SETUPS[id], id).toBeTruthy();
  });

  it('never opens before its generation, and opens at it with the history it needs', () => {
    for (const id of ids) {
      const g = GX_MIN_GEN[id];
      expect(def(id).when!(makeCtx(prepared(id, 'en', g - 1))), `${id} at gen ${g - 1}`).toBe(false);
      expect(def(id).when!(makeCtx(prepared(id, 'en', g))), `${id} at gen ${g}`).toBe(true);
      // and not without the history: a family with no earlier lives
      const bare = prepared(id, 'en', g);
      bare.dynasty.lives = [];
      bare.dynasty.heirlooms = [];
      bare.dynasty.echoes = {};
      expect(def(id).when!(makeCtx(bare)), `${id} with no history`).toBe(false);
    }
  });

  it('every choice resolves in both languages, with clean Turkish and the same outcome for the same seed', () => {
    for (const id of ids) {
      const g = GX_MIN_GEN[id];
      const probe = prepared(id, 'en', g);
      expect(openEvent(probe, def(id)), id).toBe(true);
      const choices = probe.pending!.choices.filter((ch) => !ch.disabled).map((ch) => ch.id);
      expect(choices.length, id).toBeGreaterThanOrEqual(2);
      expect(probe.pending!.choices.length, id).toBeLessThanOrEqual(4);
      for (const ch of choices) {
        const out: Record<Lang, GameState> = { en: prepared(id, 'en', g, 11), tr: prepared(id, 'tr', g, 11) };
        for (const lang of ['en', 'tr'] as Lang[]) {
          const s = out[lang];
          expect(openEvent(s, def(id)), `${id} ${lang}`).toBe(true);
          const p = s.pending!;
          expect(p.title + p.body, `${id} ${lang}`).not.toMatch(BROKEN);
          for (const c2 of p.choices) expect(c2.label, `${id}/${c2.id} ${lang}`).not.toMatch(BROKEN);
          const before = s.player.log.length;
          choose(s, ch);
          const lines = s.player.log.slice(before).map((l) => l.text);
          expect(lines.length, `${id}/${ch} ${lang}`).toBeGreaterThan(0);
          for (const t of lines) expect(t, `${id}/${ch} ${lang}`).not.toMatch(BROKEN);
          if (lang === 'tr') for (const t of [p.title, p.body, ...lines]) expect(t.replace(/"[^"]*"/g, ''), `${id}/${ch} tr`).not.toMatch(ENGLISH);
        }
        expect(out.tr.player.money, `${id}/${ch} money`).toBe(out.en.player.money);
        expect(out.tr.player.stats, `${id}/${ch} stats`).toEqual(out.en.player.stats);
        expect(out.tr.dynasty.legacyScore, `${id}/${ch} legacy`).toBe(out.en.dynasty.legacyScore);
      }
    }
  });

  it("takes up the ancestor's trade through the normal hiring rules", () => {
    const s = prepared('base.gx_trade_call', 'en', 2);
    const open = eligibleJobs(makeCtx(s)).find((j) => !!j.titlesTr && j.titlesTr.length === j.titles.length);
    expect(open).toBeTruthy();
    s.dynasty.lives = [rec(s, { career: open!.titles[0] })];
    openEvent(s, def('base.gx_trade_call'));
    expect(s.pending!.choices.map((c) => c.id)).toContain('switch');
    choose(s, 'switch');
    expect(s.player.jobId).toBe(open!.id);
  });

  it('reading the archive opens what was in the box', () => {
    const s = prepared('base.gx_family_archive', 'tr', 3);
    openEvent(s, def('base.gx_family_archive'));
    choose(s, 'read');
    expect(s.pending?.eventId).toBe('base.gx_archive_find');
    choose(s, s.pending!.choices[0].id);
    expect(s.pending).toBeFalsy();
  });

  it('a debt settled in generation 2 comes back as a favour two generations later', () => {
    const s = prepared('base.gx_shared_debt', 'en', 2);
    openEvent(s, def('base.gx_shared_debt'));
    choose(s, 'all');
    s.player.deathCause = 'old age';
    finishLife(s);
    expect(s.dynasty.echoes?.mr_gx_debt_paid?.generation).toBe(2);
    const later = game(3, 'en');
    later.dynasty = s.dynasty;
    later.dynasty.generation = 3;
    expect(def('base.gx_debt_returns').when!(makeCtx(later))).toBe(false);
    later.dynasty.generation = 4;
    expect(openEvent(later, def('base.gx_debt_returns'))).toBe(true);
    const shown = later.pending!.choices.map((c) => c.id);
    expect(shown).toEqual(['accept', 'forward']);
  });

  it('shows the ordinary-family answer when no ancestor stood out', () => {
    const s = prepared('base.gx_fame_question', 'en', 3);
    s.dynasty.lives = [rec(s, { ribbon: 'ordinary' }), rec(s, { ribbon: 'content' })];
    openEvent(s, def('base.gx_fame_question'));
    expect(s.pending!.choices.map((c) => c.id)).toEqual(['truth', 'legend', 'first']);
    expect(s.pending!.body).toMatch(/not one headline/);
  });

  it('selling the oldest heirloom takes it out of the family for good', () => {
    const s = prepared('base.gx_museum_offer', 'en', 5);
    openEvent(s, def('base.gx_museum_offer'));
    choose(s, 'sell');
    expect(s.dynasty.heirlooms.length).toBe(0);
  });
});
