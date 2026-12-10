import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { FURNITURE } from '../src/engine/home';
import { salonFrom } from '../src/ui/scene/Salon';
import { resolve } from '../src/ui/scene/Scene';
import { sceneUrl } from '../src/ui/scene/assets';
import MAN from '../src/ui/scene/manifest.json';
import type { RoomSpec } from '../src/ui/scene/types';

const dir = (p: string) => new URL(p, import.meta.url).pathname;
const ROOMS = readdirSync(dir('../src/ui/scene/rooms/')).map((f) => require(dir('../src/ui/scene/rooms/' + f)) as RoomSpec);
const SALON_SLOTS = new Set(['sofa', 'tv', 'art', 'lamp', 'shelf', 'plant', 'rug']);

describe('house scenes (P6)', () => {
  it('every furniture item has its painted inventory picture', () => {
    const missing = FURNITURE.filter((f) => !existsSync(dir(`../src/ui/art/items/${f.id}.webp`))).map((f) => f.id);
    expect(missing).toEqual([]);
  });

  it('every furniture item shows up in some room when owned', () => {
    const unseen = FURNITURE.filter((f) => {
      if (SALON_SLOTS.has(f.slot) || f.id === 'bed_cat') {
        const c = salonFrom({ [f.slot]: f.id }, []);
        return !(c.sofa || c.tv || c.artK || c.rugK || c.lampK || c.lava || c.lantern || c.shelf || c.tulips || c.cactus || c.fig || c.cat);
      }
      return !ROOMS.some((r) => resolve(r, { [f.slot]: f.id }).some((p) => p.slot === f.slot));
    }).map((f) => f.id);
    expect(unseen).toEqual([]);
  });

  it('every picture a room can show exists as a game asset', () => {
    const man = MAN as Record<string, { img: string }>;
    const names = new Set<string>();
    for (const r of ROOMS) {
      names.add(r.shell);
      r.floor.forEach((f) => names.add(f.img));
      for (const p of r.items) {
        const assets = [p.asset, ...Object.values(p.alts ?? {}).map((a) => (typeof a === 'string' ? a : a.asset))];
        for (const a of assets) {
          expect(man[a], a).toBeTruthy();
          names.add(man[a].img);
        }
      }
    }
    const missing = [...names].filter((n) => !sceneUrl(n));
    expect(missing).toEqual([]);
  });

  it('an empty home draws no furniture, only the fixed room props', () => {
    const c = salonFrom({}, []);
    expect([c.sofa, c.tv, c.artK, c.rugK, c.lampK, c.shelf]).toEqual([null, null, null, null, null, undefined]);
    for (const r of ROOMS) expect(resolve(r, {}).every((p) => !p.slot)).toBe(true);
  });

  it('pets and room heirlooms are drawn where they live', () => {
    const c = salonFrom({}, ['clock', 'gramophone', 'baglama', 'trophy', 'teaset'], ['dog', 'hamster', 'dog', 'cat', 'fish', 'bird']);
    expect([c.clock, c.trophy, c.teaset, c.gramophone, c.baglama]).toEqual([true, true, true, true, true]);
    expect(c.pets).toEqual(['dog', 'hamster', 'dog', 'cat', 'fish', 'bird']);
    for (const k of ['pet_dog', 'pet_cat', 'pet_rabbit', 'pet_turtle', 'pet_bird', 'pet_fish', 'pet_hamster', 'h_clock', 'h_trophy', 'h_gramophone', 'h_baglama', 'bed_cat-kenar'])
      expect(sceneUrl(k), k).toBeTruthy();
    for (const k of ['pet_dog', 'pet_cat', 'pet_rabbit', 'pet_turtle', 'pet_fish', 'pet_hamster', 'h_clock', 'h_trophy', 'h_gramophone']) expect(sceneUrl(k + '-golge'), k + ' contact shadow').toBeTruthy();
    expect(ROOMS.every((r) => r.items.every((p) => !p.asset.startsWith('pet_horse')))).toBe(true);
  });

  it('every pet kind has a painted picture for the pet list', () => {
    for (const k of ['dog', 'cat', 'rabbit', 'turtle', 'bird', 'fish', 'hamster']) expect(existsSync(dir(`../src/ui/art/items/pet_${k}.webp`)), k).toBe(true);
  });
});
