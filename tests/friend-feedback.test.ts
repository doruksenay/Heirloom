import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame } from '../src/engine/game';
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
      // the second and third summers ask a question now (progress-beats.ts)
      if (s.pending) choose(s, s.pending.choices[0].id);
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

describe('gardening (friend playtest: "same line every third time, progress crawls")', () => {
  it('no line repeats within four practices, the skill shows, and a gardener is offered the plot', async () => {
    const { practise } = await import('../src/content/base/leisure');
    const s = child(25);
    const lines: string[] = [];
    for (let i = 0; i < 6; i++) lines.push(practise(makeCtx(s), 'garden').replace(/ \(.*\/100\)$/, ''));
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) expect(lines[j]).not.toBe(lines[i]);
    expect(practise(makeCtx(s), 'garden')).toMatch(/\d+\/100\)$/);
    const hobby = findEvent('base.lz_hobby')!.def;
    s.enabledPacks = [...s.enabledPacks, 'homestead'];
    const c = makeCtx(s);
    c.vars.h0 = 'garden';
    expect(hobby.choices!.find((x) => x.id === 'h0')!.next!(c)).toBe('hs.plot');
    expect(findEvent('base.garden_table')!.def.when!(makeCtx(s))).toBe(true);
  });
});

describe('round 5 (friend playtest): one child, one friend, calls, KPSS, the founding heirloom', () => {
  it('names a single child or sibling in the singular', () => {
    const s = child(30);
    const c = makeCtx(s);
    for (const r of [...s.player.relations]) if (r.kind === 'sibling' || r.kind === 'child') s.player.relations.splice(s.player.relations.indexOf(r), 1);
    c.h.addRelation(c.h.newPerson({ gender: 'female', age: 3, lastName: 'Yılmaz' }), 'child', 60);
    const kids = findActivity(s.enabledPacks, 'kids')!;
    expect(txt(s, kids.label)).toBe('Spend time with your child');
    c.h.addRelation(c.h.newPerson({ gender: 'male', age: 1, lastName: 'Yılmaz' }), 'child', 60);
    expect(txt(s, kids.label)).toBe('Spend time with your kids');
    c.h.addRelation(c.h.newPerson({ gender: 'male', age: 33, lastName: 'Yılmaz' }), 'sibling', 60);
    expect(txt(s, findActivity(s.enabledPacks, 'siblings')!.label)).toBe('Hang out with your sibling');
  });

  it('calling the same friend again and again gives a different line each time for a long while', async () => {
    const { interact } = await import('../src/engine/interactions');
    const s = child(30);
    const c = makeCtx(s);
    const f = c.h.newPerson({ gender: 'male', age: 30, lastName: 'Kaya' });
    c.h.addRelation(f, 'friend', 70);
    const lines: string[] = [];
    for (let i = 0; i < 6; i++) {
      s.player.actionsThisYear = {};
      lines.push(interact(s, f.id, 'call')!);
    }
    expect(new Set(lines).size).toBe(6);
  });

  it('says that a KPSS score has expired instead of hiding the posts without a reason', async () => {
    const { jobListingFor, kpssNoteFor } = await import('../src/content/base/job-board');
    const s = newGame({ firstName: 'Can', lastName: 'Yılmaz', gender: 'male', countryId: 'tr', city: 'İzmir', seed: 7 }, { ...profile, settings: { ...profile.settings, language: 'tr' } } as Profile);
    s.pending = null;
    s.player.birthYear = s.year - 30;
    s.player.education = 'highschool';
    s.player.school = null;
    s.player.stats.health = 80;
    (s.player.ext ??= {}).culture_tr = { asker: 'done' };
    s.player.ext.careers = { kpss: 73, kpssYear: s.year - 1 };
    const bekci = () => jobListingFor(s).find((r) => r.id === 'bekci')!;
    expect(bekci().qualifies).toBe(true);
    expect(kpssNoteFor(s)).toContain('73');
    s.player.ext.careers = { kpss: 73, kpssYear: s.year - 3 };
    expect(bekci().qualifies).toBe(false);
    expect(bekci().reason).toContain('süresi doldu');
    expect(kpssNoteFor(s)).toContain('süresi doldu');
  });

  it('hands the founding heirloom to the first heir at 18, once', async () => {
    const { ageUp } = await import('../src/engine/game');
    const s = child(17);
    const first = s.dynasty.heirlooms.find((x) => x.holders?.length)!;
    expect(first).toBeTruthy();
    s.pending = null;
    ageUp(s);
    expect(s.player.flags.founding_handed).toBeDefined();
    expect(s.player.log.some((l) => l.text.includes(first.name) && l.text.includes('yours now'))).toBe(true);
  });
});
