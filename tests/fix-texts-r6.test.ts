// Play test round 6, package 9 (2026-12-29): card texts and their conditions. Each block names the finding's number.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { PACKS } from '../src/content/registry';
import type { Ctx, EventDef, Txt } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';
import { choose } from '../src/engine/game';
import { MEETING_MIX, type MeetingKind } from '../src/engine/family-memory';
import { MEMORY_RETURN } from '../src/engine/households';
import { PARTNERSHIPS } from '../src/engine/partnership';
import { albumMemoryLine } from '../src/content/base/family-memory';
import { playMemory } from '../scripts/family-memory-demo';

const PACK_IDS = ['pack.homestead', 'pack.care', 'pack.abroad', 'pack.lineage'];
const profile = (language: Lang, entitlements = PACK_IDS): Profile => ({ entitlements, settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const CITY: Record<string, string> = { tr: 'İzmir', us: 'Denver', fr: 'Lyon', jp: 'Osaka', de: 'Berlin', uk: 'London', ca: 'Toronto' };
const life = (lang: Lang, countryId = 'tr', entitlements = PACK_IDS): GameState =>
  newGame({ firstName: 'Gül', lastName: 'Baba', gender: 'female', city: CITY[countryId], countryId, seed: 11 }, profile(lang, entitlements));
const event = (id: string): EventDef => PACKS.flatMap((p) => p.events).find((e) => e.id === id)!;
const words = (c: Ctx, t: Txt | undefined): string => (typeof t === 'function' ? t(c) : (t ?? ''));
const at = (s: GameState, age: number): Ctx => {
  s.player.birthYear = s.year - age;
  s.player.money = 1_000_000;
  return makeCtx(s);
};
/** Title, text, every label and every result of a card, each result on a copy of the life with `vars` set. */
function card(s: GameState, id: string, age: number, vars: Record<string, string | number> = {}): string {
  const def = event(id);
  const c = at(s, age);
  Object.assign(c.vars, vars);
  const out = [words(c, def.title), words(c, def.text)];
  for (const ch of def.choices ?? []) {
    out.push(words(c, ch.label));
    if (ch.requires && !ch.requires(c)) continue;
    const copy: GameState = JSON.parse(JSON.stringify(s));
    const cc = makeCtx(copy);
    Object.assign(cc.vars, vars);
    out.push(ch.resolve(cc));
  }
  return out.join('\n');
}

describe('#29 the village school card', () => {
  it('the children sing out of tune, nothing else', () => {
    const tr = card(life('tr'), 'hs.school', 40);
    expect(tr).not.toContain('sapık');
    expect(tr).toContain('biraz detone şarkı söyleyen');
  });
});

describe('#40 the ill animal is one the player keeps', () => {
  const night = (lang: Lang, ...flags: string[]) => {
    const s = life(lang);
    for (const f of flags) s.player.flags[f] = s.year - 1;
    return s;
  };
  it('only hens: no cow in the words; with a cow, the cow', () => {
    expect(card(night('tr', 'home_plot', 'home_hens'), 'hs.vet_night', 40)).not.toMatch(/ine[kğ]|böğr/);
    expect(card(night('en', 'home_plot', 'home_hens'), 'hs.vet_night', 40)).not.toMatch(/cow|flank/);
    expect(card(night('tr', 'home_plot', 'home_hens', 'home_cow'), 'hs.vet_night', 40)).toContain('ineğin başını');
  });
  it('the caterpillars go to the neighbour’s hens when there are none at home', () => {
    expect(card(night('tr', 'home_plot'), 'hs.pests', 40)).toContain('komşunun tavuklarına');
    expect(card(night('tr', 'home_plot', 'home_hens'), 'hs.pests', 40)).not.toContain('komşunun');
  });
});

describe('#41 lines that read wrong', () => {
  it('the talk at school and the first winter', () => {
    const tr = card(life('tr'), 'ab.heritage_talk', 40);
    expect(tr).not.toContain('Susan');
    expect(tr).toContain('Bütün sınıf sessizce dinledi');
    expect(card(life('tr'), 'ab.first_winter', 40)).toContain('Her hafta mutlaka dışarı çık');
  });

  /** The heir answers a meeting of this kind about the story the founder left with a refusal. */
  function answered(kind: MeetingKind, choice: string, lang: Lang) {
    const mix = { ...MEETING_MIX };
    Object.assign(MEETING_MIX, { none: 0, business: 0, reminder: 0, social: 0, career: 0, romance: 0, feud: 0, [kind]: 100 });
    PARTNERSHIPS.offers = false;
    MEMORY_RETURN.gate = false;
    try {
      const { s } = playMemory(54, 'refuse', 'refuse', 'talk', lang, { stopAt: 'base.hh_meet' });
      const hh = s.households!.list.find((h) => h.id === s.pending!.vars.hh)!;
      choose(s, choice);
      return { s, line: albumMemoryLine(s, hh, lang)! };
    } finally {
      Object.assign(MEETING_MIX, mix);
      PARTNERSHIPS.offers = true;
      MEMORY_RETURN.gate = true;
    }
  }
  it('a meeting that mended the story is told once in the album', { timeout: 120_000 }, () => {
    for (const lang of ['tr', 'en'] as const)
      for (const [kind, choice] of [['reminder', 'talk'], ['feud', 'amends']] as [MeetingKind, string][]) {
        const { s, line } = answered(kind, choice, lang);
        expect(line.split(String(s.year)), line).toHaveLength(2);
        expect(line).not.toMatch(/onardı|mended by/);
        if (kind === 'reminder') expect(line).toMatch(lang === 'tr' ? /konuşup arayı düzeltti\.$/ : /and put things right\.$/);
      }
  });
});
