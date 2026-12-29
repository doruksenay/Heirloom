import { DEFAULT_MUSIC_VOLUME, DEFAULT_SFX_VOLUME, SFX, SFX_PRIORITY, musicUrl, sfxUrl, trimGain, type MusicId, type SfxId } from './catalog';

/**
 * The one place the game makes sound (Web Audio). Nothing here is created by rendering: screens and app-state call
 * playSfx / playMusic, and this decides. Everything is a no-op without Web Audio (tests, old browsers) or before the
 * player's first tap (autoplay rules): the game plays on silently if audio cannot start or a file fails to load.
 */

export interface AudioPrefs {
  sfx: boolean;
  music: boolean;
  sfxVolume: number;
  musicVolume: number;
}

/** A single sound may not restart within this many ms (age-up spam, double events). */
const COOLDOWN_MS = 90;
/** At most this many effects at once; a quieter newcomer is dropped (brief §5 polyphony). */
const MAX_VOICES = 3;
const MUSIC_FADE_MS = 1500;
/** An effect whose file arrives later than this is dropped: a sound long after the tap reads as a glitch. */
const LATE_MS = 400;

type Ctx = AudioContext;

class AudioManager {
  private ctx: Ctx | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private lastPlayed = new Map<SfxId, number>();
  private voices: { id: SfxId; src: AudioBufferSourceNode }[] = [];
  private prefs: AudioPrefs = { sfx: true, music: true, sfxVolume: DEFAULT_SFX_VOLUME, musicVolume: DEFAULT_MUSIC_VOLUME };
  private wanted: MusicId | null = null;
  private playing: { id: MusicId; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private pauses = new Set<string>();
  private musicToken = 0;

  /** Web Audio exists here. */
  get supported(): boolean {
    return typeof window !== 'undefined' && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  }

  /** Call from a user gesture: creates or resumes the context, then preloads the small effects. */
  unlock(): void {
    if (!this.supported) return;
    if (!this.ctx) {
      try {
        // Safari 16.4+: play as "ambient" sound, which follows the silent switch and mixes with the player's own music
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session) session.type = 'ambient';
      } catch {
        /* older WebViews have no audioSession */
      }
      try {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new C();
      } catch {
        return;
      }
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(this.ctx.destination);
      this.musicBus.connect(this.ctx.destination);
      this.applyVolumes();
      this.preloadSfx();
    }
    if (!this.pauses.size && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    this.syncMusic();
  }

  setPrefs(p: AudioPrefs): void {
    const musicWasOn = this.prefs.music;
    this.prefs = p;
    this.applyVolumes();
    if (!p.sfx) this.stopVoices();
    if (musicWasOn !== p.music) this.syncMusic();
  }

  playSfx(id: SfxId): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.prefs.sfx || this.pauses.size || ctx.state !== 'running') return;
    const now = performance.now();
    if (now - (this.lastPlayed.get(id) ?? -Infinity) < COOLDOWN_MS) return;
    this.lastPlayed.set(id, now);
    void this.load(sfxUrl(id)).then((buf) => {
      if (!buf || !this.sfxBus || !this.prefs.sfx || this.pauses.size || performance.now() - now > LATE_MS) return;
      if (this.voices.length >= MAX_VOICES) {
        const weakest = this.voices.reduce((w, v) => (SFX_PRIORITY[v.id] < SFX_PRIORITY[w.id] ? v : w));
        if (SFX_PRIORITY[weakest.id] >= SFX_PRIORITY[id]) return;
        this.stopVoice(weakest);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const trim = trimGain(id);
      if (trim === 1) src.connect(this.sfxBus);
      else {
        const g = ctx.createGain();
        g.gain.value = trim;
        src.connect(g).connect(this.sfxBus);
      }
      const voice = { id, src };
      this.voices.push(voice);
      src.onended = () => (this.voices = this.voices.filter((v) => v !== voice));
      src.start();
    });
  }

  /** The music that should play; null for silence. The same id again changes nothing (tab changes never restart it). */
  playMusic(id: MusicId | null): void {
    if (this.wanted === id) return;
    this.wanted = id;
    this.syncMusic();
  }

  /** Stops all sound for a reason ('hidden', 'ad'); it comes back once every reason is resumed. */
  pauseAll(reason: string): void {
    this.pauses.add(reason);
    this.stopVoices();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
  }

  resumeAll(reason: string): void {
    if (!this.pauses.delete(reason) || this.pauses.size || !this.ctx) return;
    void this.ctx.resume().catch(() => undefined);
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.prefs.sfxVolume, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.prefs.musicVolume, t, 0.05);
  }

  private syncMusic(): void {
    // every call outdates a load still under way, also the ones that end in silence (round 5: music came on after it was switched off)
    const token = ++this.musicToken;
    const target = this.prefs.music ? this.wanted : null;
    if (this.playing?.id === target) return;
    if (this.playing) this.fadeOut(this.playing);
    this.playing = null;
    const ctx = this.ctx;
    if (!target || !ctx || !this.musicBus) return;
    void this.load(musicUrl(target)).then((buf) => {
      // a later change (another screen, music turned off) wins over a slow load
      if (!buf || token !== this.musicToken || !this.musicBus || this.playing) return;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(trimGain(target), ctx.currentTime + MUSIC_FADE_MS / 1000);
      gain.connect(this.musicBus);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true; // decoded buffer: loops without the gap an <audio> element leaves at the AAC padding
      src.connect(gain);
      src.start();
      this.playing = { id: target, src, gain };
    });
  }

  private fadeOut(m: { src: AudioBufferSourceNode; gain: GainNode }): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    m.gain.gain.cancelScheduledValues(t);
    m.gain.gain.setValueAtTime(m.gain.gain.value, t);
    m.gain.gain.linearRampToValueAtTime(0, t + MUSIC_FADE_MS / 1000);
    try {
      m.src.stop(t + MUSIC_FADE_MS / 1000 + 0.05);
    } catch {
      /* already stopped */
    }
  }

  private stopVoice(v: { id: SfxId; src: AudioBufferSourceNode }): void {
    try {
      v.src.stop();
    } catch {
      /* already ended */
    }
    this.voices = this.voices.filter((x) => x !== v);
  }

  private stopVoices(): void {
    for (const v of [...this.voices]) this.stopVoice(v);
  }

  private preloadSfx(): void {
    for (const id of SFX) void this.load(sfxUrl(id));
  }

  private load(url: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(url);
    if (!p) {
      const ctx = this.ctx;
      p = (async () => {
        if (!ctx) return null;
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(String(res.status));
          const data = await res.arrayBuffer();
          return await new Promise<AudioBuffer>((resolve, reject) => ctx.decodeAudioData(data, resolve, reject));
        } catch {
          this.buffers.delete(url); // offline or a bad file: stay silent, try again next time
          return null;
        }
      })();
      this.buffers.set(url, p);
    }
    return p;
  }
}

export const audio = new AudioManager();
