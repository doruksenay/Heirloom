import { describe, expect, it } from 'vitest';
import { continueAsChild, finishLife, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { COMFORT_COSY, COMFORT_MAX, FURNITURE, comfortOf, furnitureEffect, goodBed, salonReady } from '../src/engine/home';
import { comfortOnYear, homeTiles } from '../src/content/base/activities-home';
import type { GameState } from '../src/engine/types';

function start(): GameState {
  const s = newGame({ firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 5 }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } });
  s.pending = null;
  s.player.birthYear = s.year - 40;
  s.player.jailYears = 0;
  s.player.home.furniture = [];
  s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'flat' } };
  return s;
}

const FINE = ['sofa_velvet', 'kitchen_oak', 'bed_platform', 'bath_hamam', 'desk_inlay', 'lamp_brass', 'art_calligraphy', 'shelf_walnut', 'rug_kilim', 'plant_fig', 'tv_flat'];

describe('home comfort', () => {
  it('scores 0 empty, about a third with the cheapest pieces, 100 with the best', () => {
    expect(comfortOf([])).toBe(0);
    const cheapest = ['sofa', 'kitchen', 'bed', 'bath', 'desk', 'lamp', 'art', 'shelf', 'rug', 'plant', 'tv'].map((slot) => FURNITURE.filter((f) => f.slot === slot).sort((a, b) => a.price - b.price)[0].id);
    expect(comfortOf(cheapest)).toBeGreaterThan(30);
    expect(comfortOf(cheapest)).toBeLessThan(COMFORT_COSY);
    expect(comfortOf(FINE)).toBe(100);
    expect(COMFORT_MAX).toBeGreaterThan(20);
  });

  it('a cosy home lifts the mood every year and says so once', () => {
    const s = start();
    s.player.home.furniture = [...FINE];
    s.player.stats.happiness = 50;
    s.player.stats.health = 50;
    const c = makeCtx(s);
    comfortOnYear(c);
    // gains are damped toward the top (engine/stats.ts), so check direction, not exact points
    expect(s.player.stats.happiness).toBeGreaterThan(50);
    expect(s.player.stats.health).toBeGreaterThanOrEqual(50); // the proper bed, at 40
    const bare = start();
    bare.player.stats.happiness = 50;
    comfortOnYear(makeCtx(bare));
    expect(s.player.stats.happiness).toBeGreaterThan(bare.player.stats.happiness);
    expect(s.player.log.some((l) => /konforlu/.test(l.text))).toBe(true);
    const lines = s.player.log.length;
    comfortOnYear(makeCtx(s));
    expect(s.player.log.length).toBe(lines);
  });

  it('a bare home of your own wears the mood down; the parents\' home does not', () => {
    const s = start();
    s.player.stats.happiness = 50;
    comfortOnYear(makeCtx(s));
    expect(s.player.stats.happiness).toBe(49);
    s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'parents' } };
    comfortOnYear(makeCtx(s));
    expect(s.player.stats.happiness).toBe(49);
  });

  it('a living room ready for guests keeps the partner close', () => {
    const s = start();
    s.player.home.furniture = ['sofa_velvet', 'rug_kilim', 'lamp_brass', 'art_print'];
    expect(salonReady(s.player.home.furniture)).toBe(true);
    const c = makeCtx(s);
    const partner = c.h.newPerson({ gender: 'male', age: 40 });
    c.h.addRelation(partner, 'spouse', 60);
    comfortOnYear(makeCtx(s));
    expect(s.player.relations.find((r) => r.personId === partner.id)!.closeness).toBe(61);
  });

  it('shows the effect on the Decorate list and the comfort tile on the Life screen', () => {
    const bed = FURNITURE.find((f) => f.id === 'bed_platform')!;
    expect(goodBed([bed.id])).toBe(true);
    expect(furnitureEffect(bed, 'tr')).toMatch(/Sağlık/);
    expect(furnitureEffect(FURNITURE.find((f) => f.id === 'plant_cactus')!, 'en')).toBe('Comfort +1');
    const s = start();
    s.player.home.furniture = [...FINE];
    expect(homeTiles(s)).toContainEqual({ label: 'Ev konforu', value: '100/100' });
  });

  it('a renting family\'s furniture goes to the heir', () => {
    const s = start();
    s.player.home = { name: 'Daire', value: 0, owned: false, furniture: ['sofa_velvet', 'garden_mangal'] };
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 15, lastName: s.player.lastName });
    c.h.addRelation(kid, 'child', 70);
    s.player.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, kid.id);
    expect(s.player.id).toBe(kid.id);
    expect(s.player.home.furniture).toEqual(['sofa_velvet']);
  });
});
