import type { PortraitStage } from '../../content/portraits/identities';

/**
 * Painted portraits (content/portraits/identities.ts): transparent head-and-shoulders WebP files bundled with the
 * app, so they work offline. The circle, the halo behind the head and the ring are drawn in CSS from the theme
 * (styles.css .portrait), never baked into the image, so one file serves all five themes.
 */
const FILES = import.meta.glob('./img/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const URLS: Record<string, string> = {};
for (const [path, url] of Object.entries(FILES)) URLS[path.slice('./img/'.length, -'.webp'.length)] = url;

export function portraitUrl(identity: string, stage: PortraitStage): string | undefined {
  return URLS[`${identity}-${stage}`];
}

const KEY = 'heirloom.portraits';
/** On by default. `?portraits=0` (or 1) in the address sets it for A/B tests and is remembered on the device. */
const DEFAULT_ON = true;
let cached: boolean | null = null;

export function portraitsEnabled(): boolean {
  if (cached !== null) return cached;
  let on = DEFAULT_ON;
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('portraits') : null;
    if (q === '0' || q === '1') localStorage.setItem(KEY, q);
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (v === '0' || v === '1') on = v === '1';
  } catch {
    // no storage (tests, private mode): the default
  }
  cached = on;
  return on;
}

/** For the dev portrait lab and tests. */
export function setPortraitsEnabled(on: boolean | null): void {
  cached = on;
}
