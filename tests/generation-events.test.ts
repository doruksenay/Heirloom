import { describe, expect, it } from 'vitest';
import { choose, continueAsChild, finishLife, heirs, newGame, openEvent, rewind } from '../src/engine/game';
import { repeatBlocked } from '../src/engine/event-repeat';
import { checkGame } from '../src/platform/save-guard';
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
function partner(s: GameState): string {
  const c = makeCtx(s);
  const k = c.h.newPerson({ age: 41, lastName: 'Demir' });
  c.h.addRelation(k, 'spouse', 70);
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
  // ---- batch 2
  'base.gx_old_street': (s) => {
    s.dynasty.lives = [rec(s, { city: 'Ankara' })];
  },
  'base.gx_kin_lodger': (s) => {
    s.dynasty.lives = [rec(s, { children: 3 })];
    sibling(s);
  },
  'base.gx_foundation_ask': (s) => {
    s.dynasty.lives = [rec(s, { netWorth: 50_000_000, ribbon: 'tycoon' })];
  },
  'base.gx_heir_fairness': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 1)];
    sibling(s);
  },
  'base.gx_scholar_pressure': (s) => {
    s.dynasty.lives = [rec(s, { ribbon: 'scholar' })];
    kid(s, 15);
  },
  'base.gx_parents_marriage': (s) => {
    s.dynasty.lives = [rec(s, { partnerName: 'Leyla', partnerYears: 45, ribbon: 'soulmates' })];
    partner(s);
  },
  'base.gx_lone_wolf': (s) => {
    s.dynasty.lives = [rec(s, { ribbon: 'lone_wolf', children: 0, hadPartner: false })];
  },
  'base.gx_holiday_host': (s) => {
    s.dynasty.lives = [rec(s, { children: 4 })];
    sibling(s);
  },
  'base.gx_heirloom_use': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 1)];
    kid(s, 10);
  },
  'base.gx_parent_pace': (s) => {
    s.dynasty.lives = [rec(s, { ribbon: 'top_ladder' })];
    s.player.education = 'university';
    s.player.jobId = eligibleJobs(makeCtx(s))[0].id;
  },
  'base.gx_local_legend': (s) => {
    s.dynasty.lives = [rec(s, { ribbon: 'star' })];
  },
  'base.gx_cradle_heirloom': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 1)];
    kid(s, 0);
  },
  'base.gx_accident_fear': (s) => {
    s.dynasty.lives = [rec(s, { cause: 'a car accident', age: 45 })];
    kid(s, 17);
  },
  'base.gx_handover_age': (s) => {
    s.player.birthYear -= 20;
    s.dynasty.lives = [rec(s, { handedOver: true, age: 62, diedYear: s.year - 2 })];
    kid(s, 30);
  },
  'base.gx_keeper_room': (s) => {
    s.dynasty.lives = [rec(s, { ribbon: 'keeper' })];
    s.dynasty.heirlooms = [item(s, 1), item(s, 2), item(s, 3)];
  },
  'base.gx_bereaved_elder': (s) => {
    const c = makeCtx(s);
    const gp = c.h.newPerson({ age: 88, lastName: s.player.lastName });
    c.h.addRelation(gp, 'grandparent', 60);
    s.dynasty.lives = [rec(s, { personId: gp.id, generation: 1, handedOver: true, diedYear: undefined, age: 65 }), rec(s, { generation: 2, deathYear: s.year - 1, age: 60 })];
  },
  'base.gx_school_poster': (s) => {
    s.dynasty.lives = [rec(s, { career: 'Teacher' }), rec(s, { career: 'Nurse' })];
    kid(s, 10);
  },
  'base.gx_red_pattern': (s) => {
    s.dynasty.lives = [rec(s, { netWorth: -500 }), rec(s, { netWorth: -900 })];
  },
  'base.gx_heirloom_wedding': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 2)];
    sibling(s);
  },
  'base.gx_roots_invite': (s) => {
    s.dynasty.lives = [rec(s), rec(s)];
    s.dynasty.roots = { countryId: 'uk', city: 'Leeds', generation: 1 };
    kid(s, 12);
  },
  'base.gx_same_offer': (s) => {
    s.dynasty.lives = [rec(s), rec(s)];
    s.dynasty.echoes = { mr_paid_bribe: { generation: 2, name: 'Ata' } };
  },
  'base.gx_genealogy_claim': (s) => {
    s.dynasty.lives = [rec(s), rec(s)];
  },
  'base.gx_fortune_trend': (s) => {
    s.dynasty.lives = [rec(s, { netWorth: 1000 }), rec(s, { netWorth: 5000 })];
  },
  'base.gx_oldest_alive': (s) => {
    s.player.birthYear -= 35;
    s.dynasty.lives = [rec(s, { age: 70 }), rec(s, { age: 72 })];
  },
  'base.gx_skipped_gen': (s) => {
    s.dynasty.lives = [rec(s, { generation: 1 })];
  },
  'base.gx_deed_honoured': (s) => {
    s.dynasty.lives = [rec(s), rec(s)];
    s.dynasty.echoes = { mr_chair: { generation: 2, name: 'Ata' } };
    kid(s, 12);
  },
  'base.gx_trade_line': (s) => {
    s.dynasty.lives = [rec(s, { career: 'Teacher' }), rec(s, { career: 'Teacher' })];
    kid(s, 16);
  },
  'base.gx_town_bench': (s) => {
    s.dynasty.lives = [rec(s, { city: s.player.city }), rec(s, { city: s.player.city })];
  },
  'base.gx_family_years': (s) => {
    s.dynasty.startYear = s.year - 125;
    s.dynasty.lives = [rec(s), rec(s)];
    s.dynasty.heirlooms = [item(s, 4)];
  },
  'base.gx_heirloom_story': (s) => {
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 3)];
  },
  'base.gx_place_identity': (s) => {
    s.dynasty.lives = [rec(s, { city: s.player.city }), rec(s, { city: s.player.city }), rec(s, { city: s.player.city })];
    kid(s, 20);
  },
  'base.gx_next_holder': (s) => {
    s.player.birthYear -= 10;
    s.dynasty.lives = [rec(s)];
    s.dynasty.heirlooms = [item(s, 3)];
    kid(s, 24);
    kid(s, 20);
  },
  'base.gx_reunion': (s) => {
    s.dynasty.lives = [rec(s, { children: 3 }), rec(s, { children: 3 }), rec(s, { children: 3 })];
    sibling(s);
  },
  'base.gx_lost_branch': (s) => {
    s.dynasty.lives = [rec(s, { children: 3, generation: 1 }), rec(s, { generation: 4 })];
  },
  'base.gx_ancestor_gallery': (s) => {
    s.dynasty.lives = [rec(s), rec(s), rec(s), rec(s), rec(s)];
  },
  'base.gx_name_scholarship': (s) => {
    s.dynasty.lives = [rec(s, { ribbon: 'scholar' })];
    kid(s, 20);
  },
  'base.gx_time_capsule': (s) => {
    s.dynasty.lives = [rec(s), rec(s), rec(s)];
    kid(s, 14);
  },
  'base.gx_founder_journey': (s) => {
    s.dynasty.lives = [rec(s, { city: 'Ankara' })];
    kid(s, 20);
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

describe('generation-exclusive decisions (pilot + batch 2)', () => {
  const ids = generationEvents.filter((e) => !e.scheduled).map((e) => e.id);

  it('has 50 decisions in the planned spread (pilot 12 + batch 2 38), each in its own decision family', () => {
    expect(ids.length).toBe(50);
    const gens = ids.map((id) => GX_MIN_GEN[id]);
    // brief 4.2.3: 2+: 20, 3+: 14, 4–5+: 9, 6–9+: 5, 10+: 2
    expect(gens.filter((g) => g === 2).length).toBe(20);
    expect(gens.filter((g) => g === 3).length).toBe(14);
    expect(gens.filter((g) => g >= 4 && g <= 5).length).toBe(9);
    expect(gens.filter((g) => g >= 6 && g <= 9).length).toBe(5);
    expect(gens.filter((g) => g >= 10).length).toBe(2);
    for (const e of generationEvents) expect(GX_DECISION_FAMILY[e.id], e.id).toBeTruthy();
    const fams = generationEvents.map((e) => GX_DECISION_FAMILY[e.id]);
    expect(new Set(fams).size, 'one family per decision').toBe(fams.length);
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
      bare.dynasty.roots = undefined;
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

  it('the museum never gets the heirloom: every answer leaves it with the family', () => {
    const ids: string[] = [];
    for (const ch of ['lend', 'copy', 'story', 'keep']) {
      const s = prepared('base.gx_museum_offer', 'en', 5);
      openEvent(s, def('base.gx_museum_offer'));
      ids.push(...s.pending!.choices.map((c) => c.id));
      const before = s.player.money;
      choose(s, ch);
      expect(s.dynasty.heirlooms.map((x) => x.uid), ch).toEqual(['hl5']);
      if (ch !== 'copy') expect(s.player.money, ch).toBe(before);
    }
    expect(new Set(ids)).toEqual(new Set(['lend', 'copy', 'story', 'keep']));
  });

  it('the early-death decision is the heir\'s own: no dream is put in the ancestor\'s mouth', () => {
    for (const lang of ['en', 'tr'] as Lang[]) {
      const s = prepared('base.gx_young_dream', lang, 2);
      openEvent(s, def('base.gx_young_dream'));
      const p = s.pending!;
      expect(p.body).toMatch(/41/);
      expect(p.title + p.body).not.toMatch(/list|liste|wrote|yazdı|dream|hayal/i);
      expect(p.choices.map((c) => c.id)).toEqual(['now', 'health', 'people', 'tell']);
    }
    // only near the age the ancestor died at
    const far = prepared('base.gx_young_dream', 'en', 2);
    far.dynasty.lives = [rec(far, { age: 25 })];
    expect(def('base.gx_young_dream').when!(makeCtx(far))).toBe(false);
  });
});

// Review of the pilot (Gameplay Depth brief 4.2.2): echoes, repeat limits, saves, rewinds and thin or broken histories.
describe('generation-exclusive decisions: echoes and regressions', () => {
  const ids = generationEvents.filter((e) => !e.scheduled).map((e) => e.id);
  const mr = (s: GameState) => Object.keys(s.player.flags).filter((f) => f.startsWith('mr_'));

  it('an echo names the life that made the choice, and the heir starts without it', () => {
    const s = prepared('base.gx_shared_debt', 'en', 2);
    kid(s, 20);
    openEvent(s, def('base.gx_shared_debt'));
    choose(s, 'no');
    s.player.deathCause = 'old age';
    finishLife(s);
    expect(s.dynasty.echoes?.mr_gx_debt_left).toEqual({ generation: 2, name: 'Deniz' });
    continueAsChild(s, heirs(s)[0].id);
    expect(s.dynasty.generation).toBe(3);
    expect(mr(s)).toEqual([]);
    expect(s.dynasty.echoes?.mr_gx_debt_left?.name).toBe('Deniz');
  });

  it('a later life overwriting the debt echo moves the payoff to that life, two generations on', () => {
    const s = prepared('base.gx_debt_returns', 'en', 4);
    s.dynasty.echoes = { mr_gx_debt_paid: { generation: 2, name: 'Ali' }, mr_gx_debt_left: { generation: 3, name: 'Can' } };
    expect(def('base.gx_debt_returns').when!(makeCtx(s))).toBe(false);
    s.dynasty.generation = 5;
    openEvent(s, def('base.gx_debt_returns'));
    expect(s.pending!.choices.map((c) => c.id)).toEqual(['repay', 'sorry', 'refuse']);
    expect(s.pending!.body).toMatch(/Can/);
    expect(s.pending!.body).not.toMatch(/Ali/);
  });

  it('a debt is offered to the next heir only, never collected again, and never above what was owed', () => {
    const s = prepared('base.gx_shared_debt', 'en', 3);
    s.dynasty.lives = [rec(s, { netWorth: -20_000 }), rec(s, { generation: 2 })];
    expect(def('base.gx_shared_debt').when!(makeCtx(s))).toBe(false);
    s.dynasty.lives = [rec(s, { generation: 2, netWorth: -900 })];
    const before = s.player.money;
    openEvent(s, def('base.gx_shared_debt'));
    choose(s, 'all');
    expect(before - s.player.money).toBeGreaterThan(0);
    expect(before - s.player.money).toBeLessThanOrEqual(900);
    // a parent who handed over and is still alive is not "the one who died in debt"
    const t = prepared('base.gx_shared_debt', 'en', 2);
    t.dynasty.lives = [rec(t, { netWorth: -20_000, handedOver: true, diedYear: undefined })];
    expect(def('base.gx_shared_debt').when!(makeCtx(t))).toBe(false);
  });

  it('a forgiven debt is not a paid one: no favour comes back for it', () => {
    let seen = 0;
    for (let seed = 1; seed <= 40 && seen < 3; seed++) {
      const s = prepared('base.gx_shared_debt', 'en', 2, seed);
      openEvent(s, def('base.gx_shared_debt'));
      choose(s, 'forgive');
      if (!s.player.flags.mr_gx_debt_forgiven) continue;
      seen++;
      expect(mr(s)).toEqual(['mr_gx_debt_forgiven']);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('the once-a-dynasty payoffs do not reopen in a later life', () => {
    for (const id of ['base.gx_debt_returns', 'base.gx_family_archive', 'base.gx_tenth_words']) {
      const s = prepared(id, 'en', GX_MIN_GEN[id]);
      expect(repeatBlocked(s, def(id)), id).toBe(false);
      openEvent(s, def(id));
      s.dynasty.lives.push(rec(s));
      expect(repeatBlocked(s, def(id)), id).toBe(true);
    }
  });

  it('a save made with a decision open plays out the same after loading', () => {
    const a = prepared('base.gx_shared_debt', 'tr', 2, 21);
    openEvent(a, def('base.gx_shared_debt'));
    const saved = checkGame(JSON.parse(JSON.stringify(a)));
    expect(saved.ok).toBe(true);
    const b = (saved as { game: GameState }).game;
    choose(a, 'half');
    choose(b, 'half');
    expect(b.player.money).toBe(a.player.money);
    expect(mr(b)).toEqual(mr(a));
    expect(b.dynasty.legacyScore).toBe(a.dynasty.legacyScore);
    // and the echo survives a save between generations
    a.player.deathCause = 'old age';
    finishLife(a);
    const loaded = checkGame(JSON.parse(JSON.stringify(a)));
    expect(loaded.ok && loaded.game.dynasty.echoes?.mr_gx_debt_paid?.generation).toBe(2);
  });

  it('rewinding a decision with the mantel clock leaves no trace of it', () => {
    const s = prepared('base.gx_shared_debt', 'en', 2);
    s.dynasty.heirlooms = [{ ...item(s, 2), defId: 'clock' }];
    const money = s.player.money;
    openEvent(s, def('base.gx_shared_debt'));
    rewind(s);
    expect(s.pending).toBeFalsy();
    expect(s.player.money).toBe(money);
    expect(mr(s)).toEqual([]);
  });

  it('the first generation never sees one, whatever history a save claims', () => {
    for (const id of ids) expect(def(id).when!(makeCtx(prepared(id, 'en', 1))), id).toBe(false);
  });

  it('thin or damaged history (empty career and city, an heirloom with no holders or story) never breaks a decision', () => {
    for (const id of ids) {
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = prepared(id, lang, GX_MIN_GEN[id]);
        for (const l of s.dynasty.lives) {
          l.career = '';
          l.city = '';
        }
        for (const x of s.dynasty.heirlooms) {
          x.holders = undefined;
          x.story = undefined as unknown as string[];
        }
        const open = def(id).when!(makeCtx(s));
        if (!open) continue;
        expect(openEvent(s, def(id)), `${id} ${lang}`).toBe(true);
        expect(s.pending!.title + s.pending!.body, `${id} ${lang}`).not.toMatch(BROKEN);
        const first = s.pending!.choices.find((c) => !c.disabled)!.id;
        choose(s, first);
        for (const l of s.player.log.slice(-3)) expect(l.text, `${id}/${first} ${lang}`).not.toMatch(BROKEN);
      }
    }
  });

  it('plays in an English-speaking country with only the base pack on', () => {
    for (const id of ids) {
      const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'uk', city: 'Leeds', seed: 5 }, profile('en'));
      s.year += 40;
      s.player.money = 5_000_000;
      s.player.stats.smarts = 70;
      s.enabledPacks = ['base'];
      s.dynasty.generation = GX_MIN_GEN[id];
      SETUPS[id](s);
      if (s.dynasty.roots) s.dynasty.roots = { countryId: 'tr', city: 'İzmir', generation: 1 }; // an English family from Turkey
      expect(def(id).when!(makeCtx(s)), id).toBe(true);
      openEvent(s, def(id));
      expect(s.pending!.title + s.pending!.body, id).not.toMatch(BROKEN);
      for (const ch of s.pending!.choices.filter((c) => !c.disabled).map((c) => c.id)) {
        const t = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'uk', city: 'Leeds', seed: 5 }, profile('en'));
        t.year += 40;
        t.player.money = 5_000_000;
        t.player.stats.smarts = 70;
        t.enabledPacks = ['base'];
        t.dynasty.generation = GX_MIN_GEN[id];
        SETUPS[id](t);
        if (t.dynasty.roots) t.dynasty.roots = { countryId: 'tr', city: 'İzmir', generation: 1 };
        openEvent(t, def(id));
        choose(t, ch);
        for (const l of t.player.log.slice(-3)) expect(l.text, `${id}/${ch}`).not.toMatch(BROKEN);
      }
    }
  });
});
