// Round 5 (screenshot test, P1): in the light Daylight theme the log titles were #F29A1F on white (2.2:1) and good
// results #00A896 (3.0:1). Words now use per-theme text tokens; this keeps every theme's text at WCAG AA (4.5:1).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { THEMES } from '../src/themes/registry';

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
// what styles.css falls back to when a theme does not set a text token
const FALLBACK: Record<string, string[]> = {
  '--text-accent': ['--accent'],
  '--text-accent-2': ['--accent-2', '--accent'],
  '--text-good': ['--good'],
  '--text-bad': ['--bad'],
  '--text': [],
  '--text-soft': [],
  '--muted': [],
};

describe('theme text contrast', () => {
  it('every text colour of every theme reads at 4.5:1 or better on the theme’s backgrounds and cards', () => {
    const fails: string[] = [];
    for (const th of THEMES) {
      const t = th.tokens;
      const backs = ['--bg', '--surface', '--surface-2'].map((k) => t[k]).filter((v) => v?.startsWith('#'));
      for (const [k, fb] of Object.entries(FALLBACK)) {
        const v = [k, ...fb].map((x) => t[x]).find(Boolean);
        if (!v?.startsWith('#')) continue;
        for (const b of backs) if (ratio(v, b) < 4.5) fails.push(`${th.id} ${k} ${v} on ${b}: ${ratio(v, b).toFixed(2)}`);
      }
    }
    expect(fails).toEqual([]);
  });

  it('words use the text tokens, never the bright accent, good or bad colours directly', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css).not.toMatch(/(?<![-\w])color:\s*var\(--(accent|accent-2|good|bad)[,)]/);
  });
});
