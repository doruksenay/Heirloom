import { describe, expect, it } from 'vitest';
import { ageUp, buyFurniture, continueAsChild, finishLife, furniturePrice, newGame, placeFurniture, sellStoredFurniture, storedSalePrice } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { moveTo } from '../src/content/base/activities-home';
import { houseState } from '../src/engine/home';
import { withPreview } from '../src/ui/screens/Home';
import { educationPanel } from '../src/content/base/job-board';
import { checkGoals } from '../src/engine/goals';
import type { GameState, Lang } from '../src/engine/types';

// Friend playtest, 2026-12-11: (1) "I graduated from university, but the Career section does not say so, and the goal
// is still there"; (2) "let me try furniture before buying; trying cost a lot, and what I bought before was gone".

function adult(age = 30, lang: Lang = 'tr', entitlements: string[] = [], countryId = 'us'): GameState {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Lee', gender: 'female', countryId, city: countryId === 'tr' ? 'İstanbul' : 'Austin', seed: 11 },
    { entitlements, settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } } as never,
  );
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'highschool';
  s.pending = null;
  s.player.money = 100_000;
  return s;
}

describe('furniture: what you bought stays yours (friend playtest)', () => {
  it('keeps the replaced piece in storage, puts it back for free, sells it for a third', () => {
    const s = adult();
    expect(buyFurniture(s, 'sofa_basic')).toBe(true);
    const before = s.player.money;
    expect(buyFurniture(s, 'sofa_velvet')).toBe(true);
    // no refund for the old sofa any more: it is kept, not sold
    expect(s.player.money).toBe(before - furniturePrice(s, 'sofa_velvet'));
    expect(s.player.home.furniture).toContain('sofa_velvet');
    expect(s.player.home.furniture).not.toContain('sofa_basic');
    expect(s.player.home.stored).toEqual(['sofa_basic']);

    // putting it back costs nothing and gives no second purchase bonus
    const money = s.player.money;
    const happy = s.player.stats.happiness;
    expect(placeFurniture(s, 'sofa_basic')).toBe(true);
    expect(s.player.money).toBe(money);
    expect(s.player.stats.happiness).toBe(happy);
    expect(s.player.home.furniture).toContain('sofa_basic');
    expect(s.player.home.stored).toEqual(['sofa_velvet']);

    // the buy button on a stored piece only places it
    expect(buyFurniture(s, 'sofa_velvet')).toBe(true);
    expect(s.player.money).toBe(money);
    expect(s.player.home.stored).toEqual(['sofa_basic']);

    const back = storedSalePrice(s, 'sofa_basic');
    expect(back).toBe(Math.round(furniturePrice(s, 'sofa_basic') / 3));
    expect(sellStoredFurniture(s, 'sofa_basic')).toBe(true);
    expect(s.player.money).toBe(money + back);
    expect(s.player.home.stored).toBeUndefined();
    expect(sellStoredFurniture(s, 'sofa_velvet')).toBe(false); // placed pieces are not sold from here
  });

  it('stores garden pieces when moving to a home without a garden, and the heir gets the storage', () => {
    const s = adult(70, 'en');
    const c = makeCtx(s);
    houseState(s.player).tier = 'house';
    s.player.home.owned = false;
    expect(buyFurniture(s, 'garden_mangal')).toBe(true);
    buyFurniture(s, 'sofa_basic');
    buyFurniture(s, 'sofa_linen');
    moveTo(c, 'flat', 'rent');
    expect(s.player.home.furniture).toEqual(['sofa_linen']);
    expect(s.player.home.stored?.sort()).toEqual(['garden_mangal', 'sofa_basic']);

    const heir = c.h.newPerson({ age: 40, gender: 'male', lastName: 'Lee' });
    c.h.addRelation(heir, 'child', 80);
    s.player.deathCause = 'heart';
    finishLife(s);
    continueAsChild(s, heir.id);
    expect(s.player.home.furniture).toContain('sofa_linen');
    expect(s.player.home.stored?.sort()).toEqual(['garden_mangal', 'sofa_basic']);
  });

  it('the free preview shows a piece in its spot without changing the home', () => {
    const items = ['sofa_basic', 'rug_kilim'];
    expect(withPreview(items, 'sofa_velvet').sort()).toEqual(['rug_kilim', 'sofa_velvet']);
    expect(withPreview(items, null)).toBe(items);
    expect(items).toEqual(['sofa_basic', 'rug_kilim']);
  });
});

describe('university degree is shown and its goal closes (friend playtest)', () => {
  it('a graduate sees the diploma and the major at the top of Career; a student sees the class year', () => {
    const s = adult(24);
    s.player.school = 'university';
    s.player.schoolYears = 1;
    s.player.major = 'law';
    let panel = educationPanel(s)!;
    expect(panel.group).toBe('Career');
    expect(panel.title).toBe('Eğitim');
    expect(panel.rows.map((r) => r.value)).toEqual(['Lise diploması', 'Üniversite · 2/4', 'Hukuk']);
    s.player.school = null;
    s.player.education = 'university';
    panel = educationPanel(s)!;
    expect(panel.rows.map((r) => [r.label, r.value])).toEqual([
      ['Diploma', 'Üniversite diploması'],
      ['Bölüm', 'Hukuk'],
    ]);
    s.player.birthYear = s.year - 10;
    expect(educationPanel(s)).toBeNull();
  });

  it('ticks "Graduate from university" the year the degree is done', () => {
    const s = adult(21, 'tr');
    s.player.goals = [{ id: 'graduate', done: false }];
    s.player.school = 'university';
    s.player.schoolYears = 3;
    s.player.degreeYears = 4;
    for (let i = 0; i < 3 && s.player.school; i++) {
      s.pending = null;
      ageUp(s);
      if (s.pending) s.pending = null;
      checkGoals(s);
    }
    expect(s.player.education).toBe('university');
    expect(s.player.goals[0]).toMatchObject({ id: 'graduate', done: true });
  });

  it('swaps "Graduate with honors" for a new goal once the player graduated without honors', () => {
    const s = adult(23, 'tr', ['bundle.all']);
    s.player.education = 'university';
    s.player.ext = { ...(s.player.ext ?? {}), campus: { gradYear: s.year, startYear: s.year - 4, gpa: 2.4, major: 'business' } };
    s.player.goals = [
      { id: 'married', done: false },
      { id: 'campus_honors', done: false },
    ];
    const rng = s.rng;
    checkGoals(s);
    expect(s.player.goals.map((g) => g.id)).not.toContain('campus_honors');
    expect(s.player.goals).toHaveLength(2);
    expect(s.player.goals[0].id).toBe('married');
    expect(s.rng).toBe(rng); // the game's random stream is untouched
    expect(s.player.log[s.player.log.length - 1].text).toMatch(/onur derecesiyle mezun ol artık mümkün değil\. Yeni hedefin: /);
    // with honors it is ticked, not swapped
    const t = adult(23, 'tr', ['bundle.all']);
    t.player.goals = [{ id: 'campus_honors', done: false }];
    t.player.education = 'university';
    t.player.achievements.push('honors');
    t.player.ext = { ...(t.player.ext ?? {}), campus: { gradYear: t.year, startYear: t.year - 4, gpa: 3.7 } };
    checkGoals(t);
    expect(t.player.goals[0]).toMatchObject({ id: 'campus_honors', done: true });
  });
});
