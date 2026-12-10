import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { createRng } from '../src/engine/rng';
import { activitiesFor } from '../src/content/registry';
import { basePack } from '../src/content/base';
import { socialEvents, socialState } from '../src/content/base/social-circle';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));

/** A 40-year-old accountant with a friend, an ex and a rival. */
function grownUp(lang: Lang, seed = 5): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'Bursa' : 'Denver', seed }, profile(lang));
  s.year = s.player.birthYear + 40;
  s.player.money = 1_000_000;
  s.player.jobId = 'accountant';
  s.player.jobLevel = 1;
  const c = makeCtx(s);
  c.h.addRelation(c.h.newPerson({ age: 39, gender: 'male' }), 'friend', 40);
  c.h.addRelation(c.h.newPerson({ age: 41, gender: 'female' }), 'ex', 30);
  (s.player.ext ??= {}).social = { rival: { id: c.h.newPerson({ age: 40 }).id, since: s.year - 12 } };
  return s;
}

describe('the social circle (content batch 5)', () => {
  it('adds about thirty-five events to the free game', () => {
    expect(socialEvents.length).toBeGreaterThanOrEqual(34);
    const ids = basePack.events.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of socialEvents) expect(ids).toContain(e.id);
  });

  it('every event can fire for a grown-up with a job, a friend, an ex and a rival, and reads in both languages', () => {
    for (const lang of ['en', 'tr'] as Lang[]) {
      for (const e of socialEvents) {
        const s = grownUp(lang);
        const c = makeCtx(s);
        const w = typeof e.weight === 'function' ? e.weight(c) : 1;
        const blocked = ['sc.rv_new', 'sc.ex_again'].includes(e.id); // need no rival / no partner, tested below
        if (!blocked) expect(w, `${e.id} weight`).toBeGreaterThan(0);
        e.setup?.(c);
        const lines = [txt(c, e.title), txt(c, e.text)];
        for (const ch of e.choices!) {
          lines.push(txt(c, ch.label));
          const c2 = makeCtx(s);
          Object.assign(c2.vars, c.vars);
          lines.push(ch.resolve(c2));
        }
        for (const line of lines) {
          expect(line, `${e.id} ${lang}`).not.toMatch(/undefined|NaN|\{|\}|^\s*$/);
          if (lang === 'tr') expect(line, `${e.id}`).not.toMatch(/'s\b/);
        }
        const poor = grownUp(lang);
        poor.player.money = 0;
        expect(e.choices!.some((ch) => !ch.requires || ch.requires(makeCtx(poor))), `${e.id} free option`).toBe(true);
      }
    }
  });

  it('desk-job moments stay out of other jobs', () => {
    const s = grownUp('en');
    s.player.jobId = 'miner';
    const c = makeCtx(s);
    for (const id of ['sc.cw_credit', 'sc.cw_fridge', 'sc.cw_lunch']) {
      const e = socialEvents.find((x) => x.id === id)!;
      expect((e.weight as (c: Ctx) => number)(c), id).toBe(0);
    }
  });

  it('a rival is made, comes back, and peace ends it', () => {
    const s = grownUp('en');
    s.player.ext!.social = {};
    const c = makeCtx(s);
    const born = socialEvents.find((x) => x.id === 'sc.rv_new')!;
    expect((born.weight as (c: Ctx) => number)(c)).toBeGreaterThan(0);
    born.choices![0].resolve(c);
    const st = socialState(s.player)!;
    expect(st.rival?.id).toBeTruthy();
    const party = socialEvents.find((x) => x.id === 'sc.rv_party')!;
    expect((party.weight as (c: Ctx) => number)(makeCtx(s))).toBeGreaterThan(0);
    s.year += 12;
    const peace = socialEvents.find((x) => x.id === 'sc.rv_peace')!;
    const c2 = makeCtx(s);
    peace.setup!(c2);
    peace.choices!.find((x) => x.id === 'meet')!.resolve(c2);
    expect(st.rival?.peace).toBe(s.year);
    expect((party.weight as (c: Ctx) => number)(makeCtx(s))).toBe(0);
    expect(s.player.relations.some((r) => r.personId === st.rival!.id && r.kind === 'friend')).toBe(true);
  });

  it('social moments turn up in played lives, the same in both languages', () => {
    const sc = new Set(socialEvents.map((e) => e.id));
    const fired = new Set<string>();
    let n = 0;
    for (let i = 0; i < 28; i++) {
      const trails: Record<Lang, string> = { en: '', tr: '' };
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: i % 2 ? 'male' : 'female', countryId: 'uk', city: 'Leeds', seed: 300 + i }, profile(lang));
        const bot = createRng(i * 41 + 9);
        const answer = () => {
          let g = 0;
          while (s.pending && g++ < 6) {
            if (lang === 'en' && sc.has(s.pending.eventId)) (n++, fired.add(s.pending.eventId));
            trails[lang] += s.pending.eventId + ',';
            const opts = s.pending.choices.filter((x) => !x.disabled);
            choose(s, bot.pick(opts.length ? opts : s.pending.choices).id);
          }
        };
        for (let y = 0; y < 100 && !s.dead; y++) {
          const acts = activitiesFor(s.enabledPacks);
          for (let k = 0; k < 2 && !s.dead && !s.pending; k++) {
            doActivity(s, bot.pick(acts).id);
            answer();
          }
          if (s.dead) break;
          ageUp(s);
          answer();
        }
      }
      expect(trails.tr, `life ${i}`).toBe(trails.en);
    }
    expect(n / 28).toBeGreaterThan(1);
    expect(fired.size).toBeGreaterThanOrEqual(15);
  }, 180_000);
});
