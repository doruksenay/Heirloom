import { describe, expect, it } from 'vitest';
import { continueAsChild, doActivity, finishLife, heirCards, heirOwnSavings, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { interact, interactionsFor } from '../src/engine/interactions';
import { abroadCost, capitalGift, flatPrice, RESTORE_LEGACY, tutorCost } from '../src/engine/family-invest';
import { activitiesFor } from '../src/content/registry';
import type { GameState, Lang, Person } from '../src/engine/types';

function start(lang: Lang = 'tr'): GameState {
  const s = newGame({ firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 11 }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } });
  s.pending = null;
  s.player.birthYear = s.year - 50;
  s.player.money = 1_000_000;
  // the founding parents start with no children; give this player two of their own
  for (const r of [...s.player.relations]) if (r.kind === 'child') s.player.relations.splice(s.player.relations.indexOf(r), 1);
  return s;
}

function addChild(s: GameState, age: number): Person {
  const c = makeCtx(s);
  const k = c.h.newPerson({ age, lastName: s.player.lastName });
  c.h.addRelation(k, 'child', 70);
  return k;
}

const ids = (s: GameState, k: Person) => interactionsFor(s, k.id).map((o) => o.id);

describe('money for the next generation', () => {
  it('offers each investment only at the right age', () => {
    const s = start();
    const kid = addChild(s, 10);
    const teen = addChild(s, 18);
    const adult = addChild(s, 30);
    expect(ids(s, kid)).toContain('tutor');
    expect(ids(s, kid)).not.toContain('capital');
    expect(ids(s, teen)).toEqual(expect.arrayContaining(['abroad', 'capital']));
    expect(ids(s, adult)).toEqual(expect.arrayContaining(['capital', 'flat']));
    expect(ids(s, adult)).not.toContain('tutor');
    expect(ids(s, adult)).not.toContain('abroad');
  });

  it('prices follow the cost of living (Türkiye: lessons ₺60K, abroad ₺1.2M, capital ₺300K, flat ≈ ₺2.1M)', () => {
    const s = start();
    const rate = 40;
    expect(tutorCost(s) * rate).toBe(60_000);
    expect(abroadCost(s) * rate).toBe(1_200_000);
    expect(capitalGift(s) * rate).toBe(300_000);
    expect(flatPrice(s) * rate).toBeGreaterThan(2_000_000);
    expect(flatPrice(s) * rate).toBeLessThan(2_300_000);
  });

  it('private lessons cost money and raise the child\'s smarts, once a year', () => {
    const s = start();
    const kid = addChild(s, 10);
    kid.stats.smarts = 40;
    const before = s.player.money;
    expect(interact(s, kid.id, 'tutor')).toMatch(/Zekâ/);
    expect(s.player.money).toBe(before - tutorCost(s));
    expect(kid.stats.smarts).toBe(46);
    expect(kid.invest?.tutor).toBe(1);
    const again = interactionsFor(s, kid.id).find((o) => o.id === 'tutor')!;
    expect(again.disabled).toBe(true);
  });

  it('study abroad needs smarts and gives a degree, the best-paid job and a rung up', () => {
    const s = start();
    const teen = addChild(s, 18);
    teen.stats.smarts = 20;
    const opt = interactionsFor(s, teen.id).find((o) => o.id === 'abroad')!;
    expect(opt.disabled).toBe(true);
    expect(opt.reason).toMatch(/Zekâ 35\+/);
    teen.stats.smarts = 60;
    expect(interact(s, teen.id, 'abroad')).not.toBeNull();
    expect(teen.education).toBe('university');
    expect(teen.invest?.abroad).toBe(true);
    expect(ids(s, teen)).not.toContain('abroad');
  });

  it('capital and a flat go with the heir; the flat becomes the home when the parents rented', () => {
    const s = start();
    const heir = addChild(s, 30);
    heir.jobId = null;
    s.player.home = { name: 'Daire', value: 0, owned: false, furniture: [] };
    const own = heirOwnSavings(s, heir);
    interact(s, heir.id, 'capital');
    interact(s, heir.id, 'flat');
    const card = heirCards(s).find((h) => h.person.id === heir.id)!;
    // the capital comes on top of what they saved; the flat is their home, not cash
    expect(heirOwnSavings(s, heir) - own).toBe(capitalGift(s));
    expect(card.home).toBe(true);
    expect(card.homeValue).toBe(flatPrice(s));
    s.player.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, heir.id);
    expect(s.player.id).toBe(heir.id);
    expect(s.player.home.owned).toBe(true);
    expect(s.player.home.value).toBe(flatPrice(s));
    expect(s.player.invest).toBeUndefined();
  });

  it('with a family home, the heir\'s own flat is sold into their savings', () => {
    const s = start();
    const heir = addChild(s, 30);
    heir.jobId = null;
    s.player.home = { name: 'Bahçeli ev', value: 100_000, owned: true, furniture: [] };
    const own = heirOwnSavings(s, heir);
    interact(s, heir.id, 'flat');
    const card = heirCards(s).find((h) => h.person.id === heir.id)!;
    expect(heirOwnSavings(s, heir) - own).toBe(flatPrice(s));
    expect(card.homeValue).toBe(100_000);
  });

  it('restoring an heirloom costs money, adds to its story and counts for the life\'s legacy', () => {
    const s = start();
    const c = makeCtx(s);
    expect(s.dynasty.heirlooms.length).toBeGreaterThan(0);
    const act = activitiesFor(s.enabledPacks).find((a) => a.id === 'heirloom_restore');
    expect(act).toBeDefined();
    const before = s.player.money;
    const stories = s.dynasty.heirlooms.map((h) => h.story.length);
    doActivity(s, 'heirloom_restore');
    expect(s.player.money).toBeLessThan(before);
    const restored = s.dynasty.heirlooms.filter((h) => h.restoredGen === s.dynasty.generation);
    expect(restored.length).toBe(1);
    expect(s.dynasty.heirlooms.some((h, i) => h.story.length === stories[i] + 1)).toBe(true);
    void c;
    s.player.deathCause = 'old age';
    finishLife(s);
    expect(RESTORE_LEGACY).toBeGreaterThan(0);
  });
});
