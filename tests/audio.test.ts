import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ageUp, choose, continueAsChild, doActivity, heirs, newGame } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { MUSIC, SFX, type SfxId } from '../src/audio/catalog';
import { TICKS, actKind, musicFor, nextTick, pickCue, snap } from '../src/audio/cues';
import { applyAudioSettings, afterAct, beforeAct } from '../src/audio';
import { breathe } from './_breathe';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } };

/** Plays one dynasty as the app does: every action through one before/after pair, the cue it earns recorded. */
function dynasty(seed: number, generations: number) {
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İzmir', seed }, profile);
  const bot = createRng(seed * 7 + 3);
  const cues: { kind: string; id: SfxId | null }[] = [];
  let tick = 0;
  const act = (fn: (g: GameState) => void) => {
    const a = snap(s);
    fn(s);
    const b = snap(s);
    const kind = actKind(a, b);
    if (kind === 'age') tick = nextTick(tick);
    cues.push({ kind, id: pickCue(a, b, s, kind, TICKS[tick]) });
  };
  const answer = () => {
    let n = 0;
    while (s.pending && n++ < 8) {
      const id = bot.pick(s.pending.choices.filter((c) => !c.disabled)).id;
      act((g) => choose(g, id));
    }
  };
  let gens = 0;
  for (let y = 0; y < 2000 && gens < generations; y++) {
    if (s.dead) {
      const next = heirs(s)[0];
      if (!next) break;
      act((g) => continueAsChild(g, next.id));
      gens++;
      continue;
    }
    const all = activitiesFor(s.enabledPacks);
    if (bot.next() < 0.5 && !s.pending) {
      const id = bot.pick(all).id;
      act((g) => doActivity(g, id));
      answer();
    }
    act(ageUp);
    answer();
  }
  return { cues, gens, s };
}

describe('audio cues (one action, one sound)', () => {
  it('a death sounds once per life, a new generation once per hand-over, age-ups tick', async () => {
    let deaths = 0;
    let lives = 0;
    const seen = new Set<SfxId>();
    for (let seed = 1; seed <= 12; seed++) {
      await breathe();
      const { cues, gens, s } = dynasty(seed, 3);
      lives += gens + (s.dead ? 1 : 0);
      deaths += cues.filter((c) => c.id === 'life_death').length;
      expect(cues.filter((c) => c.id === 'life_legacy').length, `seed ${seed}`).toBe(gens);
      for (const c of cues) if (c.id) seen.add(c.id);
      // an age-up never plays a choice's result, a choice never plays a tick
      for (const c of cues) {
        if (c.kind === 'age') expect(['event_good', 'event_bad', 'ui_choice', 'ui_tap', 'money_in', 'money_out']).not.toContain(c.id);
        if (c.kind === 'choice') expect(TICKS).not.toContain(c.id);
      }
      const ages = cues.filter((c) => c.kind === 'age');
      expect(ages.length).toBeGreaterThan(20);
      // most years are quiet apart from the tick
      expect(ages.filter((c) => TICKS.includes(c.id!)).length / ages.length).toBeGreaterThan(0.6);
    }
    expect(deaths).toBe(lives);
    for (const id of ['life_death', 'life_legacy', 'event_good', 'event_bad', 'ui_choice'] as SfxId[]) expect(seen, id).toContain(id);
  }, 120_000);

  it('age ticks rotate and never repeat back to back (100 age-ups)', () => {
    let t = 0;
    const used = new Set<number>();
    for (let i = 0; i < 100; i++) {
      const n = nextTick(t);
      expect(n).not.toBe(t);
      used.add(n);
      t = n;
    }
    expect(used.size).toBe(4);
  });

  it('a load, a re-render or a tab change plays nothing: only an action that changed the game does', () => {
    const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed: 5 }, profile);
    const a = snap(s);
    expect(pickCue(a, snap(s), s, actKind(a, snap(s)))).toBe('ui_tap'); // an "other" action with no change: the plain tap
    // the app wiring itself never throws without Web Audio (tests, old browsers)
    expect(() => afterAct(beforeAct(s), s)).not.toThrow();
  });

  it('music follows the screen: opening theme, everyday, memorial', () => {
    const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed: 9 }, profile);
    expect(musicFor(null, false)).toBe('home');
    expect(musicFor(s, true)).toBe('home');
    expect(musicFor(s, false)).toBe('days');
    expect(musicFor({ ...s, dead: {} as GameState['dead'] }, false)).toBe('memorial');
  });

  it('older profiles without the new audio settings load with sound on', () => {
    expect(() => applyAudioSettings({ themeId: 'evening', adultContent: false, sound: true })).not.toThrow();
    expect(() => applyAudioSettings({ themeId: 'evening', adultContent: false, sound: false, music: false, sfxVolume: 7, musicVolume: NaN })).not.toThrow();
  });
});

describe('audio files', () => {
  const dir = join(__dirname, '..', 'public', 'audio');
  it('every cue and track has its file, and only the P0 set ships (about 4 MB at most)', () => {
    const want = new Set([...SFX.map((id) => `sfx/${id}.m4a`), ...Object.values(MUSIC).map((f) => `music/${f}.m4a`)]);
    for (const f of want) expect(existsSync(join(dir, f)), f).toBe(true);
    const shipped = ['sfx', 'music'].flatMap((d) => readdirSync(join(dir, d)).map((f) => `${d}/${f}`));
    expect(shipped.filter((f) => !want.has(f))).toEqual([]);
    const bytes = shipped.reduce((n, f) => n + statSync(join(dir, f)).size, 0);
    expect(bytes).toBeLessThan(4 * 1024 * 1024);
    expect(existsSync(join(dir, 'CREDITS.md'))).toBe(true);
  });
});

describe('audio levels', () => {
  it('everyday music sits under the opening theme, and the four age ticks are trimmed to one level', async () => {
    const { TRIM_DB } = await import('../src/audio/catalog');
    // measured RMS of the shipped ticks (dB), see catalog.ts
    const rms = { age_tick_01: -28.1, age_tick_02: -24.4, age_tick_03: -25.1, age_tick_04: -26.3 } as const;
    const after = Object.entries(rms).map(([id, db]) => db + (TRIM_DB[id as keyof typeof TRIM_DB] ?? 0));
    expect(Math.max(...after) - Math.min(...after)).toBeLessThan(0.5);
    expect(-25.5 + (TRIM_DB.days ?? 0)).toBeLessThan(-26 + (TRIM_DB.home ?? 0) - 2);
  });
});

describe('music that is still loading (playtest round 5, #5)', () => {
  /** A fresh manager on a fake Web Audio, with the music file held back until release(). */
  async function slowMusic() {
    let started = 0;
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
    class FakeContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      createGain = () => ({ gain: param(), connect: (to: unknown) => to });
      createBufferSource = () => ({ connect: (to: unknown) => to, start: () => void started++, stop() {} });
      decodeAudioData = (_: ArrayBuffer, ok: (b: unknown) => void) => ok({});
    }
    vi.stubGlobal('window', { AudioContext: FakeContext });
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('music')) await held;
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
    });
    vi.resetModules();
    const { audio } = await import('../src/audio/manager');
    const prefs = { sfx: true, music: true, sfxVolume: 1, musicVolume: 1 };
    audio.setPrefs(prefs);
    audio.unlock();
    audio.playMusic('home');
    const finish = async () => {
      release();
      await new Promise((r) => setTimeout(r, 5));
      return started;
    };
    return { audio, prefs, finish };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('starts once loaded, when nothing changed meanwhile', async () => {
    const { finish } = await slowMusic();
    expect(await finish()).toBe(1);
  });

  it('switched off while loading: it never starts', async () => {
    const { audio, prefs, finish } = await slowMusic();
    audio.setPrefs({ ...prefs, music: false });
    expect(await finish()).toBe(0);
  });

  it('silence wanted while loading: it never starts', async () => {
    const { audio, finish } = await slowMusic();
    audio.playMusic(null);
    expect(await finish()).toBe(0);
  });

  it('switched off and on again while loading: it starts once', async () => {
    const { audio, prefs, finish } = await slowMusic();
    audio.setPrefs({ ...prefs, music: false });
    audio.setPrefs(prefs);
    expect(await finish()).toBe(1);
  });
});
