// Play test round 5, package 5 (2026-12-29): the first screen and single texts. The story opens at its first line at age 0;
// a priced choice names its price; small Turkish and English text fixes; the web alpha speaks of no purchases; every pack
// card lists what is in the pack, and only things the pack really has.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { PACKS } from '../src/content/registry';
import { PACK_IDS, PRODUCTS } from '../src/platform/purchases';
import { T, setUiLang } from '../src/i18n/ui';
import { familyLoss } from '../src/ui/ConfirmEnd';
import { logScrollTop } from '../src/ui/skins';
import type { Txt } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const life = (lang: Lang, seed = 11): GameState => newGame({ firstName: 'Gül', lastName: 'Baba', gender: 'female', city: 'İstanbul', countryId: 'tr', seed }, profile(lang));
const event = (id: string) => PACKS.flatMap((p) => p.events).find((e) => e.id === id)!;
const src = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

afterEach(() => setUiLang('en'));

describe('#20 the life story of a newborn opens at its first line', () => {
  it('top when the screen opens at age 0, the newest line otherwise', () => {
    expect(logScrollTop(0, true, 900)).toBe(0);
    expect(logScrollTop(0, false, 900)).toBe(900); // a line that arrives while the screen is open stays in view
    expect(logScrollTop(1, true, 900)).toBe(900);
    expect(logScrollTop(34, false, 900)).toBe(900);
  });
});

describe('#22 the taxi home names its price', () => {
  it.each(['tr', 'en'] as const)('%s: the label carries the amount that leaves the bank', (lang) => {
    const s = life(lang);
    s.year = s.player.birthYear + 20;
    s.player.money = 0;
    const c = makeCtx(s);
    const taxi = event('base.ya_night_bus').choices!.find((ch) => ch.id === 'taxi')!;
    const label = (taxi.label as Exclude<Txt, string>)(c);
    taxi.resolve(c);
    expect(s.player.money).toBeLessThan(0);
    expect(label).toBe(`${lang === 'tr' ? 'Taksiye bin' : 'Take a taxi'} (${c.h.fmt(-s.player.money)})`);
  });
});

describe('#23 single texts', () => {
  it('the confirm text counts one heirloom and one generation in the singular', () => {
    const s = life('en');
    s.dynasty.familyName = 'Baba';
    const loss = (heirlooms: number, generation: number, heirs = false) => {
      s.dynasty.heirlooms = Array.from({ length: heirlooms }, () => ({ ...life('en').dynasty.heirlooms[0] }));
      s.dynasty.generation = generation;
      s.dynasty.lives = generation > 1 || heirs ? [{} as never] : [];
      return familyLoss(s, heirs);
    };
    expect(loss(1, 1)).toBe('This deletes the Baba family album and its 1 heirloom. This cannot be undone.');
    expect(loss(2, 1)).toBe('This deletes the Baba family album and its 2 heirlooms. This cannot be undone.');
    expect(loss(1, 2)).toBe('This deletes the Baba family: the album, 1 heirloom and 2 generations. This cannot be undone.');
    expect(loss(3, 1, true)).toBe('This deletes the Baba family: the album, 3 heirlooms and 1 generation. Your heirs above are lost too. This cannot be undone.');
    setUiLang('tr');
    expect(loss(1, 1)).toBe('Baba ailesinin albümü ve 1 yadigârı silinecek. Bu geri alınamaz.');
    expect(loss(1, 2)).toBe('Baba ailesi silinecek: albüm, 1 yadigâr ve 2 kuşak. Bu geri alınamaz.');
    expect(loss(3, 1, true)).toBe('Baba ailesi silinecek: albüm, 3 yadigâr ve 1 kuşak. Yukarıdaki varislerin de gider. Bu geri alınamaz.');
  });

  it('informal "sen", no word-for-word translations, no "kasaba" for a player in a big city', () => {
    const early = src('content/base/events-early-r8.ts');
    expect(early).not.toContain('Aileniz');
    expect(early).not.toContain('sanki kapı zili');
    expect(src('content/eras/events.ts')).not.toMatch(/kasaba/i);
    const scheduled = src('content/base/events-scheduled.ts');
    expect(scheduled).toContain('yanına oturtuldun.`');
    expect(scheduled).not.toContain('} evet dedin.');
  });
});

describe('#24 the web alpha sells nothing, so Settings names no purchases there', () => {
  it('Settings has its own web line, in both languages', () => {
    const web = 'Ends the current family. Your settings and theme stay.';
    expect(src('ui/screens/Settings.tsx')).toContain(`WEB_PUBLIC ? T('${web}')`);
    setUiLang('tr');
    expect(T(web)).toBe('Mevcut aileyi bitirir. Ayarların ve teman kalır.');
  });
});

describe('#25 every pack card lists what is in the pack', () => {
  it.each(PACK_IDS)('%s has matching English and Turkish lists', (id) => {
    const p = PRODUCTS.find((x) => x.id === id)!;
    expect(p.includes?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(p.includesTr).toHaveLength(p.includes!.length);
    for (const line of [...p.includes!, ...p.includesTr!]) expect(line).not.toMatch(/[—–]/);
  });

  // what each new line promises, as events and activities of the pack (one entry per line)
  const PROOF: Record<string, string[][]> = {
    'pack.lineage': [
      ['lin.crest', 'lin.motto', 'lin.seat', 'lin.seat_repair', 'lin_tend'],
      ['lin.succession', 'lin.succession_doubt', 'lin.feud', 'lin.feud_reward'],
      ['lin_chronicle', 'lin.letter_heir'],
    ],
    'pack.property': [
      ['prop.first_flat', 'prop.shop_unit'],
      ['prop.first_shares', 'prop.crash', 'prop.land', 'prop.rezone'],
      ['prop.tenant_good', 'prop.tenant_late', 'prop.rent_raise'],
    ],
    'pack.care': [
      ['care.move_in', 'care.care_home', 'care.sibling_split'],
      ['care.diagnosis', 'care.routine', 'care.support_group'],
      ['care.walk_club', 'care.help_offer', 'care.wishes'],
    ],
    'pack.homestead': [
      ['hs.plot', 'hs.hens', 'hs.cow', 'hs.bees', 'hs.orchard'],
      ['hs.frost', 'hs.drought', 'hs.storm', 'hs.harvest', 'hs.market'],
      ['hs.feast', 'hs.help_hay', 'hs.buyer'],
    ],
    'pack.abroad': [
      ['ab.offer', 'ab.stint_end', 'ab.reverse'],
      ['ab.video_call', 'ab.parcel', 'ab.homecoming_summer'],
      ['ab.language', 'ab.accent', 'ab.stayed_choice'],
    ],
    'pack.eras': [
      ['era.screen_free_sunday', 'era.heat_summer', 'era.river_returns', 'era.deep_sky_night'],
      ['era.driverless_taxi', 'era.four_day_week', 'era.last_petrol_car'],
      ['era.time_capsule', 'era.family_archive', 'era.founder_photo'],
    ],
  };
  it.each(Object.keys(PROOF))('%s: every line has its events or activities', (id) => {
    const pack = PACKS.find((p) => p.entitlement === id)!;
    const ids = new Set([...pack.events.map((e) => e.id), ...(pack.activities ?? []).map((a) => a.id)]);
    expect(PRODUCTS.find((x) => x.id === id)!.includes).toHaveLength(PROOF[id].length);
    for (const x of PROOF[id].flat()) expect(ids, x).toContain(x);
  });
});
