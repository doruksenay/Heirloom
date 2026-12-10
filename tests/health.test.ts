import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { activitiesFor, findEvent, PACKS } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { createRng } from '../src/engine/rng';
import { CONDITIONS } from '../src/content/health/conditions';
import { careUsd, conds, healthOf, healthTiles } from '../src/content/health/state';
import type { Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const health = PACKS.find((p) => p.id === 'health')!;

function play(seed: number, language: Lang, country = seed % 2 ? 'us' : 'tr') {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Bursa' : 'Denver', seed }, profile(language));
  const bot = createRng(seed * 19 + 5);
  const answer = () => {
    let g = 0;
    while (s.pending && g++ < 8) {
      const ok = s.pending.choices.filter((c) => !c.disabled);
      if (!ok.length) throw new Error(`no choice in ${s.pending.eventId}: ${JSON.stringify(s.pending.choices)}`);
      choose(s, bot.pick(ok).id);
    }
  };
  const trail: string[] = [];
  let peak = 0;
  for (let y = 0; y < 110 && !s.dead; y++) {
    const acts = activitiesFor(s.enabledPacks);
    for (let i = 0; i < 3 && !s.dead && !s.pending; i++) {
      // a third of the time the bot looks after itself
      const pick = bot.chance(0.33) && acts.some((a) => a.id === 'hl_treat' && (!a.available || a.available(makeCtx(s)))) ? 'hl_treat' : bot.pick(acts).id;
      doActivity(s, pick);
      answer();
    }
    ageUp(s);
    answer();
    peak = Math.max(peak, conds(s.player).length);
    trail.push(`${s.year}:${s.player.money}:${conds(s.player).map((x) => x.id + x.level).join('+')}`);
  }
  return { s, trail: trail.join(','), seen: Object.keys(s.player.eventLastAge), peak };
}

describe('Body & Mind', () => {
  it('is free and always on', () => {
    expect(health.entitlement).toBeNull();
    const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed: 1 }, profile('en'));
    expect(s.enabledPacks).toContain('health');
  });

  it('has a name, an onset line and a living-with event for every condition, in both languages, each with a free way out', () => {
    expect(CONDITIONS.length).toBeGreaterThanOrEqual(25);
    for (const d of CONDITIONS) {
      for (const pair of [d.name, d.onset, d.live.title, d.live.text]) for (const t of pair) expect(t.length, d.id).toBeGreaterThan(2);
      expect(d.live.options.some((o) => (o.usd ?? 0) >= 0), d.id).toBe(true);
      expect(findEvent(`hl.live_${d.id}`), d.id).toBeDefined();
    }
    expect(new Set(CONDITIONS.map((d) => d.id)).size).toBe(CONDITIONS.length);
  });

  it('charges a co-payment where care is public and the full bill in the US', () => {
    const us = makeCtx(newGame({ firstName: 'A', lastName: 'B', gender: 'female', countryId: 'us', city: 'Denver', seed: 2 }, profile('en')));
    const uk = makeCtx(newGame({ firstName: 'A', lastName: 'B', gender: 'female', countryId: 'uk', city: 'Leeds', seed: 2 }, profile('en')));
    expect(careUsd(us, 1000)).toBe(1000);
    expect(careUsd(uk, 1000)).toBeLessThan(200);
  });

  it('plays whole lives the same in English and Turkish; conditions come, get named and get treated', () => {
    const fired = new Set<string>();
    let withCond = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const en = play(seed, 'en');
      const tr = play(seed, 'tr');
      expect(tr.trail, `seed ${seed}`).toBe(en.trail);
      if (en.peak > 0) withCond++;
      for (const id of en.seen) if (id.startsWith('hl.')) fired.add(id);
    }
    // most long lives meet at least one condition, and the core events are all reached
    expect(withCond).toBeGreaterThanOrEqual(35);
    for (const id of ['hl.diagnosis', 'hl.treat']) expect(fired.has(id), id).toBe(true);
    // acute conditions mostly pass within a year, so their moments are rarer than the chronic ones
    // playtest round 2: health 0 is no longer harmless, so these 50 bot lives are a little shorter and see 9-10 of
    // the condition moments instead of 10-11 (which ones varies with the seed stream)
    // career debt check (2026-12-09): fewer years in debt mean the bots treat more conditions (1,538 treatments against
    // 1,474 in these 50 lives) and live with fewer of them: 7-8 of the moments instead of 9
    expect([...fired].filter((i) => i.startsWith('hl.live_')).length).toBeGreaterThanOrEqual(7);
  }, 240_000);

  it('shows the conditions on the Life screen in the story language', () => {
    const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Bursa', seed: 3 }, profile('tr'));
    healthOf(s.player).conds.push({ id: 'migraine', level: 1, since: s.year }, { id: 'insomnia', level: 2, since: s.year }, { id: 'asthma', level: 1, since: s.year });
    expect(healthTiles(s)).toEqual([{ label: 'Conditions', value: 'Migren (tedavisiz), Uykusuzluk +1' }]);
    conds(s.player)[0].managed = true;
    expect(healthTiles(s)[0].value).toBe('Migren (kontrolde), Uykusuzluk +1');
    s.lang = 'en';
    expect(healthTiles(s)[0].value).toBe('Migraines (managed), Insomnia +1');
  });

  it('names a new condition within a couple of years', () => {
    let named = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile('en'));
      let body = '';
      const settle = () => {
        let g = 0;
        while (s.pending && g++ < 8) {
          if (s.pending.eventId === 'hl.diagnosis' && !body) body = s.pending.body;
          choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
        }
      };
      // a real life up to 30, so the life-stage nudges of the twenties are behind it
      for (let y = 0; y < 30 && !s.dead; y++) (ageUp(s), settle());
      if (s.dead) continue;
      const h = healthOf(s.player);
      h.conds = [{ id: 'back_pain', level: 1, since: s.year }];
      h.pending = 'back_pain';
      body = '';
      for (let y = 0; y < 3 && !s.dead && !body; y++) (ageUp(s), settle());
      if (body) {
        named++;
        expect(body).toMatch(/slipped disc/);
      }
    }
    expect(named).toBeGreaterThanOrEqual(15);
  });
});
