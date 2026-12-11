// Pack lab: import boundary between the free game and the paid packs.
// - Nothing outside a paid pack's folder imports from it, except src/content/paid-packs.ts (the list of packs).
// - A paid pack imports only its own folder, the free layers (engine, base, shared, ...) and never another paid pack.
// State that free code or two packs need lives in src/content/shared/ (or base/, like fame-state.ts).
// The module graph of each build is checked too (scripts/pack-graph.ts); this test catches it before a build.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAID_PACKS } from '../../src/content/pack-status';

const SRC = 'src';
const files = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const paidFolders = PAID_PACKS.map((p) => p.folder);
const packOf = (file: string) => {
  const m = /^src\/content\/([^/]+)\//.exec(file.replace(/\\/g, '/'));
  return m && paidFolders.includes(m[1]) ? m[1] : null;
};
const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;

describe('pack lab: import boundary', () => {
  it('free code never imports a paid pack, and packs never import each other', () => {
    const problems: string[] = [];
    for (const file of files(SRC)) {
      const rel = relative('.', file).replace(/\\/g, '/');
      if (rel === 'src/content/paid-packs.ts') continue;
      const from = packOf(rel);
      for (const m of readFileSync(file, 'utf8').matchAll(IMPORT)) {
        const spec = m[1] ?? m[2] ?? m[3];
        if (!spec.startsWith('.')) continue;
        const target = normalize(join(dirname(rel), spec)).replace(/\\/g, '/') + '/';
        const to = packOf(target);
        if (to && to !== from) problems.push(`${rel} imports ${spec} (${from ? `pack ${from}` : 'free code'} -> pack ${to})`);
      }
    }
    expect(problems).toEqual([]);
  });
});
