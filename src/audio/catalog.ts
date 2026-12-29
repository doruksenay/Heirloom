/**
 * The audio the game ships (P0 of the Heirloom audio brief, 2026-12-10). Files live in public/audio/ and are fetched
 * only when first needed, never bundled into the JS. P1/P2 prototypes stay in the archive, not here.
 * Provenance and licence: public/audio/CREDITS.md.
 */

/** Bump when a file under public/audio/ changes, so browsers and the app do not keep an old copy. */
export const AUDIO_VERSION = '0.1-prototype';

export const SFX = [
  'ui_tap',
  'ui_tab',
  'ui_panel_open',
  'ui_panel_close',
  'ui_choice',
  'ui_locked',
  'ui_toggle',
  'age_tick_01',
  'age_tick_02',
  'age_tick_03',
  'age_tick_04',
  'event_card',
  'event_good',
  'event_bad',
  'event_big',
  'life_birth',
  'life_marriage',
  'life_death',
  'life_legacy',
  'life_new_family',
  'money_in',
  'money_out',
  'debt_warning',
  'heirloom_award',
  'ribbon_award',
  'furniture_place',
] as const;
export type SfxId = (typeof SFX)[number];

export const MUSIC = {
  /** Opening, a new family. */
  home: '01_a_place_called_home',
  /** Most of the game. */
  days: '03_ordinary_days',
  /** Death summary and choosing the heir. */
  memorial: '05_until_we_meet_again',
} as const;
export type MusicId = keyof typeof MUSIC;

/**
 * Level trim per file in dB, applied at playback (no re-encode, so nothing is lost). Swapping a file for a better one
 * is: put it in public/audio/ under the same name (or change the name above), set its trim here, bump AUDIO_VERSION.
 * Measured 2026-12-10 (ffmpeg ebur128 / astats on the prototypes):
 * - music: home -26.0, days -25.5, memorial -26.8 LUFS. Everyday music sits 3 dB under the opening theme (-28.5 LUFS),
 *   so the theme opens fuller and the long gameplay loop stays in the background; the memorial level is kept.
 * - age ticks: RMS -28.1 / -24.4 / -25.1 / -26.3 dB (3.7 dB apart); each is trimmed to -25.7 dB so no tick stands out.
 */
export const TRIM_DB: Partial<Record<SfxId | MusicId, number>> = {
  days: -3,
  age_tick_01: 2.4,
  age_tick_02: -1.3,
  age_tick_03: -0.6,
  age_tick_04: 0.6,
};
export const trimGain = (id: SfxId | MusicId) => Math.pow(10, (TRIM_DB[id] ?? 0) / 20);

/** Higher wins when one action has several things to say (brief §5: death/new generation > life event > result > UI). */
export const SFX_PRIORITY: Record<SfxId, number> = {
  life_death: 100,
  life_legacy: 95,
  life_new_family: 95,
  life_birth: 80,
  life_marriage: 80,
  heirloom_award: 70,
  ribbon_award: 65,
  debt_warning: 60,
  event_big: 55,
  furniture_place: 50,
  event_card: 45,
  event_good: 40,
  event_bad: 40,
  money_in: 30,
  money_out: 30,
  age_tick_01: 20,
  age_tick_02: 20,
  age_tick_03: 20,
  age_tick_04: 20,
  ui_choice: 15,
  ui_locked: 12,
  ui_panel_open: 10,
  ui_panel_close: 10,
  ui_tab: 10,
  ui_toggle: 10,
  ui_tap: 5,
};

/** Starting levels (brief §5); players change them in Settings. 0..1. */
export const DEFAULT_MUSIC_VOLUME = 0.3;
export const DEFAULT_SFX_VOLUME = 0.55;

export const sfxUrl = (id: SfxId) => audioUrl(`sfx/${id}.m4a`);
export const musicUrl = (id: MusicId) => audioUrl(`music/${MUSIC[id]}.m4a`);

function audioUrl(path: string): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base}audio/${path}?v=${AUDIO_VERSION}`;
}
