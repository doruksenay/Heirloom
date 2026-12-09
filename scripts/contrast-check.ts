/**
 * Round 5: text contrast per theme. Prints every text colour token against the theme's surfaces (WCAG ratio) and,
 * for any that falls under 4.5:1, the nearest shade of the same hue that passes. `npx vite-node scripts/contrast-check.ts`
 */
import { THEMES } from '../src/themes/registry';

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = hex(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const toHex = (rgb: number[]) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
/** Mix toward black (light themes) or white (dark themes) until the colour reaches `min` against every background. */
export function fix(color: string, backs: string[], dark: boolean, min = 4.5): string {
  const base = hex(color);
  for (let t = 0; t <= 1.0001; t += 0.01) {
    const mixed = toHex(base.map((v) => (dark ? v + (255 - v) * t : v * (1 - t))));
    if (backs.every((b) => ratio(mixed, b) >= min)) return mixed;
  }
  return dark ? '#FFFFFF' : '#000000';
}

const TEXT_TOKENS = ['--text-accent', '--text-accent-2', '--text-good', '--text-bad', '--muted'];
const FALLBACK: Record<string, string> = { '--text-accent': '--accent', '--text-accent-2': '--accent-2', '--text-good': '--good', '--text-bad': '--bad' };
{
  for (const th of THEMES) {
    const t = th.tokens;
    const backs = ['--bg', '--surface', '--surface-2'].map((k) => t[k]).filter(Boolean);
    for (const k of TEXT_TOKENS) {
      const v = t[k] ?? t[FALLBACK[k]] ?? (k === '--text-accent-2' ? t['--accent'] : undefined);
      if (!v || !v.startsWith('#')) continue;
      const worst = Math.min(...backs.map((b) => ratio(v, b)));
      console.log(`${th.id.padEnd(8)} ${k.padEnd(16)} ${v} ${worst.toFixed(2)}${worst < 4.5 ? `  -> ${fix(v, backs, th.dark)}` : ''}`);
    }
  }
}
