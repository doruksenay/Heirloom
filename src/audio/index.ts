import type { GameState, Settings } from '../engine/types';
import { DEFAULT_MUSIC_VOLUME, DEFAULT_SFX_VOLUME, type MusicId, type SfxId } from './catalog';
import { TICKS, actKind, nextTick, pickCue, snap, type Snap } from './cues';
import { hapticFor } from './haptics';
import { audio } from './manager';

export type { SfxId, MusicId };

let hapticsOn = true;
let lastCueAt = -Infinity;
let tick = 3;

/** Plays one effect (and its haptic on a phone). */
export function playCue(id: SfxId): void {
  lastCueAt = now();
  audio.playSfx(id);
  hapticFor(id, hapticsOn);
}

export function playMusic(id: MusicId | null): void {
  audio.playMusic(id);
}

export const pauseAudio = (reason: string) => audio.pauseAll(reason);
export const resumeAudio = (reason: string) => audio.resumeAll(reason);

/** Settings -> audio. `sound` is the effects switch older profiles already carry; the rest default to on. */
export function applyAudioSettings(st: Settings): void {
  hapticsOn = st.haptics !== false;
  audio.setPrefs({
    sfx: st.sound !== false,
    music: st.music !== false,
    sfxVolume: clamp(st.sfxVolume ?? DEFAULT_SFX_VOLUME),
    musicVolume: clamp(st.musicVolume ?? DEFAULT_MUSIC_VOLUME),
  });
}

/** Before a game action: what to compare against afterwards. */
export const beforeAct = (g: GameState): Snap => snap(g);

/** After a game action: the one cue it earned, if any. */
export function afterAct(before: Snap, g: GameState): void {
  const after = snap(g);
  const kind = actKind(before, after);
  let t = TICKS[tick];
  if (kind === 'age') {
    tick = nextTick(tick);
    t = TICKS[tick];
  }
  const id = pickCue(before, after, g, kind, t);
  if (id) playCue(id);
}

/**
 * Page-wide wiring, once: start audio on the first tap (autoplay rules), stop it while the app is in the background,
 * and give the shared controls their sound without touching each screen: the bottom tabs, switches, and sheets
 * opening or closing (only when no other cue just played, so a choice that closes the event sheet stays one sound).
 */
export function installAudio(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const unlock = () => audio.unlock();
  const onVisibility = () => (document.hidden ? audio.pauseAll('hidden') : audio.resumeAll('hidden'));
  const onClick = (e: Event) => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    if (el.closest('[role="switch"]')) playCue('ui_toggle');
    else if (el.closest('nav.nav button') && !el.closest('[aria-current="page"]')) playCue('ui_tab');
  };
  const quiet = () => now() - lastCueAt > 250;
  let sheets = document.querySelectorAll('.sheet[aria-modal="true"]').length;
  const observer =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          const n = document.querySelectorAll('.sheet[aria-modal="true"]').length;
          if (n !== sheets && quiet()) playCue(n > sheets ? 'ui_panel_open' : 'ui_panel_close');
          sheets = n;
        });
  observer?.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('keydown', unlock, true);
  document.addEventListener('click', unlock, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    observer?.disconnect();
    document.removeEventListener('pointerdown', unlock, true);
    document.removeEventListener('keydown', unlock, true);
    document.removeEventListener('click', unlock, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
