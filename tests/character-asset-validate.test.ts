import { describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fitProblem, imageInfo, maskPath, probePixels, validateParts, type Check, type Report } from '../scripts/character/parts-validate-lib';
import { maskFile } from '../src/ui/character/render';
import { placeholderManifest } from '../src/ui/character/placeholder';
import { validateManifest } from '../src/ui/character/manifest';
import type { PartManifest } from '../src/engine/character/schema';

/**
 * Character System V2, workstream 4: scripts/character/validate-parts.ts, the gate for GPT's 2D part files.
 * Fixtures: scripts/character/make-part-fixtures.py (tests/fixtures/character/parts-*).
 */
const FIX = 'tests/fixtures/character';
const NO_LOCK = join(tmpdir(), 'heirloom-no-lock.json');
const pillow = probePixels([`${FIX}/parts-good/eyes.plain.01-adult.webp`]) !== null;

const rule = (r: Report, start: string): Check => {
  const c = r.checks.find((x) => x.rule.startsWith(start));
  if (!c) throw new Error(`no rule '${start}' in ${r.checks.map((x) => x.rule).join(' | ')}`);
  return c;
};
const problems = (r: Report, start: string) => rule(r, start).problems.join('\n');

/** A copy of parts-good in a temp dir, changed by `edit`, validated with its own lock file. */
function variant(edit: (m: PartManifest, dir: string) => void, opts: Parameters<typeof validateParts>[1] = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'heirloom-parts-'));
  cpSync(`${FIX}/parts-good`, dir, { recursive: true });
  const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as PartManifest;
  edit(m, dir);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
  try {
    return validateParts(join(dir, 'manifest.json'), { lockFile: join(dir, 'catalog.lock.json'), ...opts });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('validate-parts: a good manifest', () => {
  it('passes every rule (the lock only warns that it is not there yet)', () => {
    const r = validateParts(`${FIX}/parts-good/manifest.json`, { lockFile: NO_LOCK, strict: pillow });
    expect(r.checks.filter((c) => c.status === 'FAIL')).toEqual([]);
    expect(r.ok).toBe(true);
    expect(rule(r, 'lock').status).toBe('WARN');
    expect(rule(r, 'files exist').checked).toBe(93);
  });

  it('--lock writes a lock; a later part with catalog+1 passes and is added; nothing is ever dropped', () => {
    const dir = mkdtempSync(join(tmpdir(), 'heirloom-parts-'));
    try {
      cpSync(`${FIX}/parts-good`, dir, { recursive: true });
      const lockFile = join(dir, 'catalog.lock.json');
      const first = validateParts(join(dir, 'manifest.json'), { lockFile, writeLock: true });
      expect(first.lockWritten).toBe(lockFile);
      const lock1 = JSON.parse(readFileSync(lockFile, 'utf8'));
      expect(lock1.catalog).toBe(1);
      expect(Object.keys(lock1.parts)).toHaveLength(12);
      // GPT adds a nose in catalog 2, at the end
      const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as PartManifest;
      m.catalog = 2;
      m.parts.push({ ...m.parts.find((p) => p.id === 'nose.plain.01')!, id: 'nose.button.01', catalog: 2, fits: { nose: ['button'] }, files: Object.fromEntries(['baby', 'child', 'teen', 'adult', 'middle', 'old'].map((s) => [s, `nose.button.01-${s}.svg`])) });
      for (const s of ['baby', 'child', 'teen', 'adult', 'middle', 'old']) cpSync(join(dir, `nose.plain.01-${s}.svg`), join(dir, `nose.button.01-${s}.svg`));
      writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
      const second = validateParts(join(dir, 'manifest.json'), { lockFile, writeLock: true });
      expect(second.checks.filter((c) => c.status === 'FAIL')).toEqual([]);
      expect(rule(second, 'lock').status).toBe('PASS');
      const lock2 = JSON.parse(readFileSync(lockFile, 'utf8'));
      expect(lock2.catalog).toBe(2);
      expect(lock2.parts['nose.button.01']).toEqual({ slot: 'nose', catalog: 2 });
      for (const id of Object.keys(lock1.parts)) expect(lock2.parts[id]).toEqual(lock1.parts[id]);
      // a failing manifest never writes the lock
      m.parts.pop();
      writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
      const third = validateParts(join(dir, 'manifest.json'), { lockFile, writeLock: true });
      expect(third.ok).toBe(false);
      expect(third.lockWritten).toBeUndefined();
      expect(problems(third, 'lock')).toContain('nose.button.01: removed');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the CLI prints the table and exits 0 on pass, 1 on fail', () => {
    const run = (m: string) => spawnSync('npx', ['vite-node', 'scripts/character/validate-parts.ts', m, '--lock-file', NO_LOCK], { encoding: 'utf8' });
    const ok = run(`${FIX}/parts-good/manifest.json`);
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('RESULT: PASS');
    expect(ok.stdout).toMatch(/files exist\s+PASS/);
    const bad = run(`${FIX}/parts-bad-images/manifest.json`);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain('RESULT: FAIL');
  }, 60_000);
});

describe('validate-parts: bad manifests fail on the right rule', () => {
  it('bad images: size, alpha, missing file, missing masks, naming, corners, haze', () => {
    const r = validateParts(`${FIX}/parts-bad-images/manifest.json`, { lockFile: NO_LOCK });
    expect(r.ok).toBe(false);
    expect(problems(r, 'image size')).toContain('eyes.small.01-adult.webp is 32x32, canvas is 64x64');
    expect(problems(r, 'images have alpha')).toContain('eyes.opaque.01');
    expect(problems(r, 'files exist')).toContain('eyes.missing.01-adult.webp not found');
    expect(problems(r, 'tint masks')).toContain('eyes.nomask.01-adult.iris.webp not found');
    expect(problems(r, 'file names')).toContain('eyes_wrongname_adult.webp');
    if (pillow) {
      expect(problems(r, 'transparent outside')).toContain('eyes.corner.01-adult.webp: top corners not transparent');
      expect(problems(r, 'transparent outside')).toMatch(/eyes\.haze\.01-adult\.webp: [\d.]+% near-invisible/);
      expect(problems(r, 'transparent outside')).not.toContain('eyes.small.01');
    } else expect(rule(r, 'transparent outside').status).toBe('SKIP');
  });

  it('bad manifest: duplicate id, slot/id mismatch, id naming, catalog order and top, fits', () => {
    const r = validateParts(`${FIX}/parts-bad-manifest/manifest.json`, { lockFile: NO_LOCK });
    expect(rule(r, 'structure').problems).toContain("part 'nose.plain.01': duplicate id");
    const ids = problems(r, 'ids unique');
    expect(ids).toContain('nose.plain.01: duplicate id');
    expect(ids).toContain("mouth.plain.01: id starts with 'mouth' but slot is 'nose'");
    expect(ids).toContain('brows.plain.1: id must be');
    const cat = problems(r, 'catalog numbers');
    expect(cat).toContain('manifest catalog 3 but the highest part catalog is 2');
    expect(cat).toContain('mouth.plain.01 (catalog 1) comes after nose.plain.01 (catalog 2)');
    const fits = problems(r, 'fits');
    expect(fits).toContain('fits.eyeShape: use the option name, not index 1');
    expect(fits).toContain('fits.lines: aging genes');
    expect(fits).toContain("fits.gender: 'other'");
    expect(fits).toContain('fits.frame: frame is matched as a bucket 0..2');
    expect(rule(r, 'slot coverage').status).toBe('FAIL');
  });

  it('bad lock: an id removed, a catalog rewritten, a new part slipped into a closed catalog', () => {
    const r = validateParts(`${FIX}/parts-bad-lock/manifest.json`, { lockFile: `${FIX}/parts-bad-lock/catalog.lock.json` });
    const lock = problems(r, 'lock');
    expect(rule(r, 'lock').status).toBe('FAIL');
    expect(lock).toContain('ears.plain.01: removed');
    expect(lock).toContain('mouth.plain.01: catalog 1 -> 2');
    expect(lock).toContain('head.plain.01: new part in old catalog 2');
  });

  it('wrong schema id or version', () => {
    expect(rule(variant((m) => void ((m as { schema: string }).schema = 'heirloom.charparts/2.0')), 'schema').status).toBe('FAIL');
    expect(rule(variant((m) => void ((m as { schema: string }).schema = 'other/1.0')), 'schema').status).toBe('FAIL');
  });

  it('a slot left without a part for one gender or stage', () => {
    const r = variant((m) => {
      const nose = m.parts.find((p) => p.slot === 'nose')!;
      nose.fits = { gender: ['female'] };
    });
    expect(problems(r, 'slot coverage')).toContain('nose: nothing for male baby');
    const r2 = variant((m) => {
      const mouth = m.parts.find((p) => p.slot === 'mouth')!;
      mouth.status = 'retired';
    });
    expect(problems(r2, 'slot coverage')).toContain('mouth: nothing for female old');
  });

  it('size budget per file and in total', () => {
    const r = variant(() => {}, { maxFileKb: 0.1, maxTotalKb: 1 });
    expect(rule(r, 'size budget').status).toBe('FAIL');
    expect(problems(r, 'size budget')).toMatch(/-adult\.(webp|svg) is [\d.]+ KB \(budget 0\.1 KB\)/);
    expect(problems(r, 'size budget')).toMatch(/total [\d.]+ KB \(budget 1 KB\)/);
  });

  it('a mask of the wrong size, and an SVG of the wrong size', () => {
    const r = variant((_m, dir) => {
      cpSync(`${FIX}/parts-bad-images/eyes.small.01-adult.webp`, join(dir, 'eyes.plain.01-adult.iris.webp'));
      writeFileSync(join(dir, 'nose.plain.01-teen.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"/>');
    });
    expect(problems(r, 'tint masks')).toContain('eyes.plain.01-adult.iris.webp is 32x32');
    expect(problems(r, 'image size')).toContain('nose.plain.01-teen.svg is 128x128');
  });

  it('placeholder parts warn, and do not count for coverage unless allowed', () => {
    const r = variant((m) => m.parts.forEach((p) => (p.status = 'placeholder')));
    expect(rule(r, 'no placeholder').status).toBe('WARN');
    expect(rule(r, 'slot coverage').status).toBe('FAIL');
    const lab = variant((m) => m.parts.forEach((p) => (p.status = 'placeholder')), { allowPlaceholder: true });
    expect(rule(lab, 'slot coverage').status).toBe('PASS');
  });
});

describe('validate-parts agrees with the other workstreams', () => {
  it('mask naming is the renderer\'s (ui/character/render.ts maskFile)', () => {
    for (const f of ['eyes.almond.01-adult.webp', 'a/b/hairFront.long.02-old.svg']) for (const ch of ['skin', 'iris', 'hair'] as const) expect(maskPath(f, ch)).toBe(maskFile(f, ch));
  });

  it('the lab placeholder manifest passes the structural and fits rules', () => {
    for (const m of [placeholderManifest(), placeholderManifest({ withCatalog2: true })]) {
      expect(validateManifest(m)).toEqual([]);
      const bad = m.parts.flatMap((p) => Object.entries(p.fits).flatMap(([k, vs]) => (vs ?? []).map((v) => fitProblem(k, v)).filter(Boolean).map((x) => `${p.id} ${k}: ${x}`)));
      expect(bad).toEqual([]);
    }
  });

  it('reads the header of every painted V1 portrait (192x192 WebP with alpha)', () => {
    const info = imageInfo('src/ui/portraits/img/adaeze-001-adult.webp');
    expect(info).toMatchObject({ format: 'webp', width: 192, height: 192, alpha: true });
  });
});
