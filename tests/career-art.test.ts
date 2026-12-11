import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { allJobs, PACKS } from '../src/content/registry';
import { careerPicture, JOB_FAMILY, JOB_PICTURE_ALIAS, JOB_SUBFAMILY } from '../src/ui/art/careerArt';

/**
 * Career Visual Expansion (2026-12-10): one central job -> picture map with a fallback chain.
 * These checks keep the map complete and every shipped picture inside the technical standard
 * (scripts/careers/README.md): 192x192 WebP with alpha, at most 16 KB, named after a real job id or family.
 */
const ALL_JOBS = allJobs(PACKS.map((p) => p.id)).map((j) => j.id);
const FAMILIES = [...new Set(Object.values(JOB_FAMILY))];
const SUBFAMILIES = [...new Set(Object.values(JOB_SUBFAMILY))];
const ART = join(__dirname, '../src/ui/art');
const files = (dir: string) => readdirSync(join(ART, dir)).filter((f) => f.endsWith('.webp'));
// every job must have at least a family picture once the families are shipped (no briefcase in the live game)
const familiesShipped = () => files('career-families').length > 0;

/** Width and height from a WebP header (VP8X, VP8L or VP8), and whether it carries alpha. */
function webpInfo(buf: Buffer): { w: number; h: number; alpha: boolean } {
  expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
  expect(buf.toString('ascii', 8, 12)).toBe('WEBP');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3), alpha: (buf[20] & 0x10) !== 0 };
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff), alpha: ((b >> 28) & 1) === 1 };
  }
  return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff, alpha: false };
}

describe('career art map', () => {
  it('puts every job of every pack in exactly one family', () => {
    expect(ALL_JOBS.length).toBeGreaterThanOrEqual(119);
    const missing = ALL_JOBS.filter((id) => !JOB_FAMILY[id]);
    expect(missing).toEqual([]);
  });

  it('names no job that does not exist (ids are never renamed for art)', () => {
    expect(Object.keys(JOB_FAMILY).filter((id) => !ALL_JOBS.includes(id))).toEqual([]);
  });

  it('has 12 to 15 families, none empty', () => {
    expect(FAMILIES.length).toBeGreaterThanOrEqual(12);
    expect(FAMILIES.length).toBeLessThanOrEqual(15);
  });

  it('gives sub-families only to real jobs, with names that are not families', () => {
    expect(Object.keys(JOB_SUBFAMILY).filter((id) => !ALL_JOBS.includes(id))).toEqual([]);
    expect(SUBFAMILIES.filter((f) => (FAMILIES as string[]).includes(f))).toEqual([]);
  });

  it('aliases only real jobs without own art, to a shipped job picture or family picture', () => {
    for (const [id, to] of Object.entries(JOB_PICTURE_ALIAS)) {
      expect(ALL_JOBS, id).toContain(id);
      expect(files('careers'), `${id} has its own art, the alias would never apply`).not.toContain(`${id}.webp`);
      const target = files('careers').includes(`${to}.webp`) || files('career-families').includes(`${to}.webp`);
      expect(target || !familiesShipped(), `${id} -> ${to} has no picture`).toBe(true);
    }
  });

  it('falls back own -> alias -> sub-family -> family -> generic -> SVG and never throws on unknown or empty ids', () => {
    expect(careerPicture(null)).toBeUndefined();
    expect(careerPicture(undefined)).toBeUndefined();
    expect(() => careerPicture('no_such_job')).not.toThrow();
    for (const id of ALL_JOBS) {
      const pic = careerPicture(id);
      const own = files('careers').includes(`${id}.webp`);
      const to = JOB_PICTURE_ALIAS[id];
      const alias = !!to && (files('careers').includes(`${to}.webp`) || files('career-families').includes(`${to}.webp`));
      const sub = !!JOB_SUBFAMILY[id] && files('career-families').includes(`${JOB_SUBFAMILY[id]}.webp`);
      const fam = files('career-families').includes(`${JOB_FAMILY[id]}.webp`);
      const gen = files('career-families').includes('generic.webp');
      expect(pic?.source).toBe(own ? 'own' : alias ? 'alias' : sub ? 'subfamily' : fam ? 'family' : gen ? 'generic' : undefined);
    }
  });
});

describe('career art coverage', () => {
  it('leaves no job on the SVG briefcase once family pictures ship', () => {
    if (!familiesShipped()) return;
    expect(ALL_JOBS.filter((id) => careerPicture(id) === undefined)).toEqual([]);
  });
});

describe('career art files', () => {
  const all = [...files('careers').map((f) => ['careers', f]), ...files('career-families').map((f) => ['career-families', f])];

  it('are named after a real job id, family or generic', () => {
    for (const [dir, f] of all) {
      const name = f.slice(0, -5);
      if (dir === 'careers') expect(ALL_JOBS, f).toContain(name);
      else expect([...FAMILIES, ...SUBFAMILIES, 'generic'], f).toContain(name);
    }
  });

  it('are 192x192 WebP with transparency and at most 16 KB', () => {
    for (const [dir, f] of all) {
      const p = join(ART, dir, f);
      const info = webpInfo(readFileSync(p));
      expect({ f, w: info.w, h: info.h, alpha: info.alpha }).toEqual({ f, w: 192, h: 192, alpha: true });
      expect(statSync(p).size, f).toBeLessThanOrEqual(16 * 1024);
    }
  });
});
