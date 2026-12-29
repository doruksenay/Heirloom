import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { basePack } from '../src/content/base';
import { ASSET_KINDS, HOBBY_IDS, assetValue, assets, leisureActivities, leisureEvents, skill, type Asset, type HobbyId } from '../src/content/base/leisure';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const start = (lang: Lang, age = 35, seed = 5, country = 'us'): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: country, city: country === 'tr' ? 'Bursa' : 'Denver', seed }, profile(lang));
  s.year = s.player.birthYear + age;
  s.player.money = 1_000_000;
  return s;
};
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));
const equip = (s: GameState) => {
  const ext = (s.player.ext ??= {});
  ext.hobby = Object.fromEntries(HOBBY_IDS.map((id) => [id, 80]));
  ext.assets = ASSET_KINDS.slice(0, 8).map((k, i) => ({ kind: k, price: 1000 * (i + 1), year: s.year - 5, seed: 7 + i }) satisfies Asset);
};
const pend = (s: GameState) => s.pending as GameState['pending'];

describe('holidays, hobbies and things (content batch 9)', () => {
  it('is in the free game', () => {
    const ids = basePack.events.map((e) => e.id);
    for (const e of leisureEvents) expect(ids).toContain(e.id);
    const acts = basePack.activities!.map((a) => a.id);
    for (const a of leisureActivities) expect(acts).toContain(a.id);
    expect(leisureEvents.length).toBeGreaterThanOrEqual(20);
  });

  it('every event reads in both languages, rolls the same in both, and has a free way out', () => {
    for (const e of leisureEvents) {
      const outs: Record<Lang, string[]> = { en: [], tr: [] };
      const money: Record<Lang, number[]> = { en: [], tr: [] };
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = start(lang);
        equip(s);
        const c = makeCtx(s);
        e.setup?.(c);
        outs[lang].push(txt(c, e.title), txt(c, e.text));
        for (const ch of e.choices!) {
          if (ch.hidden?.(c)) continue;
          outs[lang].push(txt(c, ch.label));
          const s2 = structuredClone(s);
          const c2 = makeCtx(s2);
          Object.assign(c2.vars, c.vars);
          outs[lang].push(ch.resolve(c2));
          money[lang].push(s2.player.money);
        }
        for (const line of outs[lang]) {
          expect(line, `${e.id} ${lang}`).not.toMatch(/undefined|NaN|\{|\}|\[object/);
          expect(line.length, `${e.id} ${lang}`).toBeGreaterThan(1);
        }
        const poor = start(lang);
        equip(poor);
        poor.player.money = 0;
        expect(e.choices!.some((ch) => !ch.requires || ch.requires(makeCtx(poor))), `${e.id} free option`).toBe(true);
      }
      expect(outs.en.length, e.id).toBe(outs.tr.length);
      expect(money.en, e.id).toEqual(money.tr);
    }
  });

  it('a holiday abroad costs money and counts as a trip', () => {
    const s = start('en');
    s.pending = null;
    doActivity(s, 'lz_holiday');
    expect(pend(s)?.eventId).toBe('base.lz_holiday');
    const m = s.player.money;
    choose(s, 'beach');
    expect(s.player.money).toBeLessThan(m);
    expect(s.player.flags.travelled).toBeDefined();
  });

  it('practice raises a hobby skill, and the hobby list remembers it', () => {
    const s = start('tr', 20);
    for (let y = 0; y < 6; y++) {
      s.player.actionsThisYear = {};
      s.pending = null;
      doActivity(s, 'lz_hobby');
      expect(pend(s)?.eventId).toBe('base.lz_hobby');
      choose(s, 'h0');
    }
    const c = makeCtx(s);
    const best = HOBBY_IDS.map((id) => skill(c, id as HobbyId)).sort((a, b) => b - a)[0];
    expect(best).toBeGreaterThanOrEqual(30);
    expect(s.player.log.map((l) => l.text).join(' ')).toMatch(/konusunda/);
  });

  it('things can be bought, change value over the years, and be sold', () => {
    const s = start('en');
    s.pending = null;
    doActivity(s, 'lz_shop');
    expect(pend(s)?.eventId).toBe('base.lz_shop');
    choose(s, 'k0');
    expect(assets(s.player).length).toBe(1);
    const a = assets(s.player)[0];
    const values = [0, 1, 5, 10, 20].map((y) => assetValue(a, a.year + y));
    expect(new Set(values).size).toBeGreaterThan(2);
    s.year += 6;
    s.player.actionsThisYear = {};
    s.pending = null;
    doActivity(s, 'lz_sell');
    const m = s.player.money;
    choose(s, 'a0');
    expect(assets(s.player).length).toBe(0);
    expect(s.player.money).toBeGreaterThan(m);
  });

  it('on the old formula (a thing the category model has not met yet): boats lose value, gold keeps it', () => {
    const boat: Asset = { kind: 'sailboat', price: 15000, year: 2000, seed: 3 };
    const gold: Asset = { kind: 'gold', price: 2500, year: 2000, seed: 3 };
    expect(assetValue(boat, 2020)).toBeLessThan(boat.price * 0.5);
    expect(assetValue(gold, 2020)).toBeGreaterThan(gold.price);
  });
});

describe('hobby events are reachable', () => {
  it('a player who keeps up one hobby meets its events', async () => {
    const { ageUp } = await import('../src/engine/game');
    const fired = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const s = start('en', 18, seed);
      s.player.money = 0;
      for (let y = 0; y < 30 && !s.dead; y++) {
        s.player.actionsThisYear = {};
        if (!s.pending) {
          doActivity(s, 'lz_hobby');
          if (pend(s)?.eventId === 'base.lz_hobby') choose(s, 'h0');
        }
        while (pend(s)) {
          if (pend(s)!.eventId.startsWith('base.lz_')) fired.add(pend(s)!.eventId);
          choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
        }
        ageUp(s);
        while (pend(s)) {
          if (pend(s)!.eventId.startsWith('base.lz_')) fired.add(pend(s)!.eventId);
          choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
        }
      }
    }
    const hobbyEvents = [...fired].filter((id) => !['base.lz_hobby', 'base.lz_holiday', 'base.lz_shop', 'base.lz_sell'].includes(id));
    expect(hobbyEvents.length, hobbyEvents.join(' ')).toBeGreaterThanOrEqual(5);
  }, 60_000);
});
