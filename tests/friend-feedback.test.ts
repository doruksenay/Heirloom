import { describe, expect, it } from 'vitest';
import { doActivity, newGame } from '../src/engine/game';
import { findActivity, findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { LEMONADE_EVENTS, LEMONADE_SUMMERS } from '../src/content/base/lemonade';
import type { GameState, Profile } from '../src/engine/types';

// Friend playtest, 2026-12-10: "I sold lemonade over and over, and every time it said 'your first job'".
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } } as Profile;

function child(age: number): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Yılmaz', gender: 'female', countryId: 'us', city: 'Boston', seed: 4 }, profile);
  s.player.birthYear = s.year - age;
  s.pending = null;
  return s;
}

const txt = (s: GameState, f: unknown) => (typeof f === 'function' ? f(makeCtx(s)) : f);

describe('lemonade stand (friend playtest)', () => {
  it('calls itself the first business only once, and runs for a few summers only', () => {
    const s = child(7);
    const def = findActivity(s.enabledPacks, 'sb_lemonade')!;
    expect(txt(s, def.description)).toBe('Your first business');
    for (let y = 0; y < 7; y++) {
      s.player.actionsThisYear = {};
      doActivity(s, 'sb_lemonade');
      if (y === 0) expect(txt(s, def.description)).toBe('A few coins for the summer');
    }
    expect(s.player.ext?.lemonade).toBe(LEMONADE_SUMMERS);
    expect(def.available!(makeCtx(s))).toBe(false);
    expect(def.hideWhenUnavailable).toBe(true);
  });

  it('keeps the random lemonade events away once the child had a stand', () => {
    const s = child(8);
    const evs = LEMONADE_EVENTS.map((id) => findEvent(id)!.def);
    for (const e of evs) expect(e.when!(makeCtx(s))).toBe(true);
    s.player.eventLastAge['base.ch_lemonade'] = 7;
    expect(evs[1].when!(makeCtx(s))).toBe(false);
    const t = child(8);
    t.player.actionsThisYear = {};
    doActivity(t, 'sb_lemonade');
    for (const e of evs) expect(e.when!(makeCtx(t))).toBe(false);
  });
});

describe('breaking up (friend playtest: "I cannot break up with my girlfriend")', () => {
  it('stays on offer after the year\'s interactions with the partner are used, and does not use one', async () => {
    const { interactionsFor, interact, INTERACTIONS_PER_PERSON, usesWith } = await import('../src/engine/interactions');
    const s = child(24);
    const rel = s.player.relations.find((r) => s.people[r.personId] && s.people[r.personId].deathYear === undefined)!;
    rel.kind = 'partner';
    s.player.actionsThisYear[`rel:${rel.personId}`] = INTERACTIONS_PER_PERSON;
    const opts = interactionsFor(s, rel.personId);
    expect(opts.find((o) => o.id === 'compliment')?.disabled).toBe(true);
    expect(opts.find((o) => o.id === 'breakup')?.disabled).toBe(false);
    expect(interact(s, rel.personId, 'breakup')).toBeTruthy();
    expect(rel.kind).toBe('ex');
    expect(usesWith(s, rel.personId)).toBe(INTERACTIONS_PER_PERSON);
  });
});

describe('lifestyle (friend playtest: "the salary is 612k but my money does not grow")', () => {
  it('normal is the old budget; frugal saves more; lavish spends more; the year is kept for the Bank breakdown', async () => {
    const { yearBudget, LIFESTYLE_SHARE } = await import('../src/engine/economy');
    const { setLifestyle, lastYearMoney, ageUp, choose } = await import('../src/engine/game');
    const s = child(30);
    s.player.money = 1_000_000;
    s.player.school = null;
    const run = () => yearBudget(s.player, 30, 40_000, false, 0);
    const normal = run();
    expect(LIFESTYLE_SHARE).toBe(0.85);
    setLifestyle(s, 'frugal');
    const frugal = run();
    setLifestyle(s, 'lavish');
    const lavish = run();
    expect(frugal.cost).toBeLessThan(normal.cost);
    expect(lavish.cost).toBeGreaterThan(normal.cost);
    s.player.jobId = null;
    s.pending = null;
    ageUp(s);
    for (let i = 0; i < 20 && (s as GameState).pending; i++) choose(s, (s as GameState).pending!.choices.find((x) => !x.disabled)!.id);
    const y = lastYearMoney(s.player)!;
    expect(y.level).toBe('lavish');
    expect(y.saved).toBeCloseTo(y.pay + y.support - y.cost, 5);
  });
});
