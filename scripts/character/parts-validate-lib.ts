/**
 * Character System V2, workstream 4: the checks behind scripts/character/validate-parts.ts, for GPT's 2D part files
 * (heirloom.charparts manifest, engine/character/schema.ts PartManifest). Pure Node: image sizes and alpha flags are
 * read from the PNG / WebP / SVG headers here; pixel checks (transparent outside the content) go through
 * probe_images.py with Pillow, and are reported SKIP when python3 + Pillow are not there (FAIL with `strict`).
 * The game RNG is never touched; nothing is written except the lock file, and only with `writeLock`.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PART_MANIFEST_SCHEMA, type CharStage, type PartAsset, type PartManifest, type PartSlot } from '../../src/engine/character/schema';
import { GENES } from '../../src/engine/character/genes';
import { validateManifest } from '../../src/ui/character/manifest';

export const STAGES: readonly CharStage[] = ['baby', 'child', 'teen', 'adult', 'middle', 'old'];
export const GENDERS = ['female', 'male'] as const;
export const LOCK_SCHEMA = 'heirloom.charparts.lock/1';
export const DEFAULT_LOCK = 'src/ui/character/catalog.lock.json';
/** Slots every gender and stage needs at least one shippable part for (the rest are optional layers). */
export const REQUIRED_SLOTS: readonly PartSlot[] = ['body', 'outfit', 'neck', 'head', 'ears', 'eyes', 'brows', 'nose', 'mouth', 'hairFront'];
/** Slots whose art may run off the bottom edge of the canvas (shoulders, long hair). */
const BOTTOM_OK = new Set<PartSlot>(['body', 'outfit', 'neck', 'hairBack', 'hairFront']);
/** Same rule as ui/character/render.ts maskFile: 'eyes.almond.01-adult.webp' + 'iris' -> 'eyes.almond.01-adult.iris.webp'. */
export const maskPath = (file: string, channel: string) => file.replace(/(\.[a-z0-9]+)$/i, `.${channel}$1`);

export interface Lock {
  schema: typeof LOCK_SCHEMA;
  catalog: number;
  parts: Record<string, { slot: string; catalog: number }>;
}

export interface Options {
  /** Lock file (default src/ui/character/catalog.lock.json, relative to the repo). */
  lockFile?: string;
  /** Create / update the lock when every other rule passes. */
  writeLock?: boolean;
  maxFileKb?: number;
  maxTotalKb?: number;
  /** Count placeholder parts for slot coverage (lab manifests). */
  allowPlaceholder?: boolean;
  /** Skip the pixel checks (no python). */
  noPixels?: boolean;
  /** A skipped check is a failure. */
  strict?: boolean;
  requiredSlots?: readonly PartSlot[];
}

export type Status = 'PASS' | 'FAIL' | 'WARN' | 'SKIP';
export interface Check {
  rule: string;
  status: Status;
  checked: number;
  problems: string[];
}
export interface Report {
  manifest: string;
  checks: Check[];
  ok: boolean;
  lockWritten?: string;
}

// ------------------------------------------------------------------------------------------------ image headers

export interface ImageInfo {
  format: 'png' | 'webp' | 'svg' | 'unknown';
  width?: number;
  height?: number;
  alpha?: boolean;
  error?: string;
}

/** Width, height and whether the file can be transparent, from the header only. */
export function imageInfo(path: string): ImageInfo {
  const b = readFileSync(path);
  if (b.length >= 33 && b.readUInt32BE(0) === 0x89504e47) {
    const width = b.readUInt32BE(16);
    const height = b.readUInt32BE(20);
    const colorType = b[25];
    const alpha = colorType === 4 || colorType === 6 || b.includes(Buffer.from('tRNS'));
    return { format: 'png', width, height, alpha };
  }
  if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      const flags = b[20];
      return { format: 'webp', width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), alpha: (flags & 0x10) !== 0 };
    }
    if (chunk === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return { format: 'webp', width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff), alpha: ((bits >>> 28) & 1) === 1 };
    }
    if (chunk === 'VP8 ') return { format: 'webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, alpha: false };
    return { format: 'webp', error: `unknown WebP chunk '${chunk}'` };
  }
  const text = b.toString('utf8', 0, Math.min(b.length, 4096));
  if (/<svg[\s>]/.test(text)) {
    const tag = text.slice(text.indexOf('<svg'));
    const num = (name: string) => {
      const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*["']\\s*([0-9.]+)(px)?\\s*["']`));
      return m ? Number(m[1]) : undefined;
    };
    let width = num('width');
    let height = num('height');
    const vb = tag.match(/viewBox\s*=\s*["']\s*([-0-9.]+)[\s,]+([-0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)\s*["']/);
    if (vb && (width === undefined || height === undefined)) [width, height] = [Number(vb[3]), Number(vb[4])];
    if (vb && width !== undefined && height !== undefined && (Number(vb[3]) !== width || Number(vb[4]) !== height)) return { format: 'svg', width, height, alpha: true, error: `viewBox ${vb[3]}x${vb[4]} differs from ${width}x${height}` };
    return { format: 'svg', width, height, alpha: true };
  }
  return { format: 'unknown', error: 'not PNG, WebP or SVG' };
}

// ------------------------------------------------------------------------------------------------ pixels (Pillow)

export interface Pixels {
  w?: number;
  h?: number;
  alpha?: boolean;
  corners?: [number, number, number, number];
  clear?: number;
  haze?: number;
  error?: string;
}

const PROBE = resolve(dirname(fileURLToPath(import.meta.url)), 'probe_images.py');

/** Pixel facts for raster files, or null when python3 with Pillow cannot run. */
export function probePixels(paths: string[]): Record<string, Pixels> | null {
  if (!paths.length) return {};
  const r = spawnSync('python3', ['-I', PROBE], { input: JSON.stringify(paths), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout) return null;
  try {
    return JSON.parse(r.stdout) as Record<string, Pixels>;
  } catch {
    return null;
  }
}

/** At most this share of near-invisible pixels (alpha 1..12) is allowed: more is cut-out haze. */
export const MAX_HAZE = 0.01;
/** At least this share of the canvas must be fully transparent: a part is a layer, not a picture. */
export const MIN_CLEAR = 0.05;

// ------------------------------------------------------------------------------------------------ fits

const PREF_VALUES: Record<string, readonly string[]> = {
  gender: GENDERS,
  facialHair: ['none', 'stubble', 'moustache', 'beard'],
  headwear: ['none', 'headscarf', 'cap', 'wrap'],
};

/**
 * The values a part may ask for in `fits`, as ui/character/resolve.ts fitValue compares them: option NAMES for the
 * dominant genes ('almond', not 2), tone 0..5 for skin, buckets 0..2 for height and frame, 0/1 for freckles. Aging
 * genes are never parts (fitValue gives undefined, so such a part would never be chosen).
 */
export function fitProblem(key: string, value: unknown): string | undefined {
  if (key in PREF_VALUES) return PREF_VALUES[key].includes(value as string) ? undefined : `'${String(value)}' is not one of ${PREF_VALUES[key].join('/')}`;
  if (key === 'hairStyle') return typeof value === 'string' && /^hair(\.[a-z0-9-]+)+$/.test(value) ? undefined : `'${String(value)}' is not a hair style family like 'hair.short' or 'hair.long.wavy'`;
  if (!(key in GENES)) return `unknown fits key`;
  if (key === 'greyOnset' || key === 'hairLoss' || key === 'lines') return 'aging genes are drawn as grey / hair loss / lines, never matched to a part';
  if (key === 'skin') return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 5 ? undefined : `skin must be 0..5`;
  if (key === 'height' || key === 'frame') return value === 0 || value === 1 || value === 2 ? undefined : `${key} is matched as a bucket 0..2`;
  if (key === 'freckles') return value === 0 || value === 1 ? undefined : 'freckles must be 0 or 1';
  const options = GENES[key as keyof typeof GENES].options as readonly (string | number)[];
  if (typeof value === 'number') return `use the option name, not index ${value} (${options.join('/')})`;
  return options.includes(value as string) ? undefined : `'${String(value)}' is not an option of ${key} (${options.join('/')})`;
}

// ------------------------------------------------------------------------------------------------ the checks

const ID_RE = /^([a-zA-Z]+)\.([a-z][a-z0-9-]*)\.(\d{2,})$/;
const PLACEHOLDER_ID_RE = /^([a-zA-Z]+)\.([a-z][a-z0-9-]*)\.(\d{2,}|p\d+)$/;

export function readLock(path: string): Lock | undefined {
  if (!existsSync(path)) return undefined;
  return JSON.parse(readFileSync(path, 'utf8')) as Lock;
}

export function lockOf(m: PartManifest, prev?: Lock): Lock {
  const parts: Lock['parts'] = { ...(prev?.parts ?? {}) };
  for (const p of m.parts) parts[p.id] ??= { slot: p.slot, catalog: p.catalog };
  return { schema: LOCK_SCHEMA, catalog: Math.max(m.catalog, prev?.catalog ?? 0), parts };
}

export function validateParts(manifestPath: string, o: Options = {}): Report {
  const checks: Check[] = [];
  const add = (rule: string, checked: number, problems: string[], warnOnly = false, skipped = false): void => {
    const status: Status = skipped ? (o.strict ? 'FAIL' : 'SKIP') : problems.length ? (warnOnly ? 'WARN' : 'FAIL') : 'PASS';
    checks.push({ rule, status, checked, problems });
  };
  const done = (lockWritten?: string): Report => ({ manifest: manifestPath, checks, ok: checks.every((c) => c.status !== 'FAIL'), lockWritten });

  // 1. it is JSON, the schema id and version are this game's
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (e) {
    add('manifest is JSON', 1, [String(e)]);
    return done();
  }
  const schema = (raw as { schema?: unknown })?.schema;
  const major = (v: unknown) => (typeof v === 'string' ? v.match(/^heirloom\.charparts\/(\d+)\.\d+$/)?.[1] : undefined);
  add('schema id and version', 1, schema === PART_MANIFEST_SCHEMA ? [] : major(schema) === major(PART_MANIFEST_SCHEMA) ? [] : [`schema '${String(schema)}', expected '${PART_MANIFEST_SCHEMA}' (same major)`]);

  // 2. the shared structural rules (ui/character/manifest.ts validateManifest, the loader the game uses)
  const structural = validateManifest(raw);
  add('structure (ui/character/manifest.ts validateManifest)', 1, structural);
  // go on with the other rules as long as every part can be read; otherwise the structural list says it all
  const m = raw as PartManifest;
  const usable = (p: unknown) => {
    const q = p as Partial<PartAsset> | null;
    return !!q && typeof q.id === 'string' && typeof q.slot === 'string' && typeof q.catalog === 'number' && Array.isArray(q.stages) && !!q.fits && typeof q.fits === 'object' && (q.files === undefined || typeof q.files === 'object');
  };
  if (structural.length && !(Array.isArray(m?.parts) && m.parts.every(usable) && typeof m.catalog === 'number' && !!m.canvas && typeof m.canvas === 'object')) return done();
  const dir = dirname(resolve(manifestPath));
  const parts = m.parts;

  // 3. ids: unique, '<slot>.<name>.<nn>', the slot in the id is the part's slot
  const idProblems: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    if (seen.has(p.id)) idProblems.push(`${p.id}: duplicate id`);
    seen.add(p.id);
    const re = p.status === 'placeholder' ? PLACEHOLDER_ID_RE : ID_RE;
    const mt = p.id.match(re);
    if (!mt) idProblems.push(`${p.id}: id must be '<slot>.<name>.<nn>' (nn two or more digits)`);
    else if (mt[1] !== p.slot) idProblems.push(`${p.id}: id starts with '${mt[1]}' but slot is '${p.slot}'`);
  }
  add('ids unique and named <slot>.<name>.<nn>', parts.length, idProblems);

  // 4. catalog numbers: manifest catalog is the highest, parts listed in catalog order (append-only)
  const catProblems: string[] = [];
  const maxCat = Math.max(0, ...parts.map((p) => p.catalog));
  if (m.catalog !== maxCat) catProblems.push(`manifest catalog ${m.catalog} but the highest part catalog is ${maxCat}`);
  for (let i = 1; i < parts.length; i++)
    if (parts[i].catalog < parts[i - 1].catalog) catProblems.push(`${parts[i].id} (catalog ${parts[i].catalog}) comes after ${parts[i - 1].id} (catalog ${parts[i - 1].catalog}): add new parts at the end`);
  add('catalog numbers monotonic', parts.length, catProblems);

  // 5. the lock: no id removed or reused, no catalog rewritten, new parts only in a new catalog
  const lockFile = resolve(o.lockFile ?? DEFAULT_LOCK);
  const lock = readLock(lockFile);
  const lockProblems: string[] = [];
  if (lock) {
    if (lock.schema !== LOCK_SCHEMA) lockProblems.push(`lock schema '${lock.schema}', expected '${LOCK_SCHEMA}'`);
    const byId = new Map(parts.map((p) => [p.id, p]));
    if (m.catalog < lock.catalog) lockProblems.push(`manifest catalog ${m.catalog} is below the locked catalog ${lock.catalog}`);
    for (const [id, was] of Object.entries(lock.parts)) {
      const now = byId.get(id);
      if (!now) lockProblems.push(`${id}: removed (ids are never removed: set status 'retired')`);
      else {
        if (now.slot !== was.slot) lockProblems.push(`${id}: slot ${was.slot} -> ${now.slot} (an id is never reused for another part)`);
        if (now.catalog !== was.catalog) lockProblems.push(`${id}: catalog ${was.catalog} -> ${now.catalog} (a part keeps the catalog it was added in)`);
      }
    }
    for (const p of parts) if (!(p.id in lock.parts) && p.catalog <= lock.catalog) lockProblems.push(`${p.id}: new part in old catalog ${p.catalog} (new parts need catalog ${lock.catalog + 1} or later, or pinned faces could change)`);
  }
  add(`lock ${basename(lockFile)}: ids never removed or reused`, lock ? Object.keys(lock.parts).length : 0, lock ? lockProblems : [`no lock at ${lockFile} (create it with --lock)`], !lock);

  // 6. every required slot has a shippable part for each gender and stage
  const covProblems: string[] = [];
  const shippable = (p: PartAsset) => p.status !== 'retired' && (p.status !== 'placeholder' || !!o.allowPlaceholder);
  for (const slot of o.requiredSlots ?? REQUIRED_SLOTS)
    for (const g of GENDERS)
      for (const st of STAGES)
        if (!parts.some((p) => p.slot === slot && shippable(p) && p.stages.includes(st) && (!p.fits.gender || p.fits.gender.includes(g))))
          covProblems.push(`${slot}: nothing for ${g} ${st}`);
  add(`slot coverage per gender and stage (${(o.requiredSlots ?? REQUIRED_SLOTS).join(', ')})`, (o.requiredSlots ?? REQUIRED_SLOTS).length * 12, covProblems);

  // 7. fits keys and values the resolver can match
  const fitProblems: string[] = [];
  for (const p of parts) for (const [k, vs] of Object.entries(p.fits)) for (const v of vs ?? []) {
    const bad = fitProblem(k, v);
    if (bad) fitProblems.push(`${p.id}: fits.${k}: ${bad}`);
  }
  add('fits keys are gene ids / preferences, values are options', parts.length, fitProblems);

  // 8. file naming and existence, 9. size and alpha from the header, 10. masks, 11. budget
  const nameProblems: string[] = [];
  const missing: string[] = [];
  const sizeProblems: string[] = [];
  const alphaProblems: string[] = [];
  const maskProblems: string[] = [];
  const budgetProblems: string[] = [];
  const raster: { path: string; label: string; slot: PartSlot }[] = [];
  let files = 0;
  let total = 0;
  const maxFile = (o.maxFileKb ?? 96) * 1024;
  const maxTotal = (o.maxTotalKb ?? 12 * 1024) * 1024;
  const look = (rel: string, label: string, slot: PartSlot): boolean => {
    const path = resolve(dir, rel);
    if (!existsSync(path)) {
      missing.push(`${label}: ${rel} not found`);
      return false;
    }
    files++;
    const bytes = statSync(path).size;
    total += bytes;
    if (bytes > maxFile) budgetProblems.push(`${label}: ${rel} is ${(bytes / 1024).toFixed(1)} KB (budget ${maxFile / 1024} KB)`);
    const info = imageInfo(path);
    if (info.error) sizeProblems.push(`${label}: ${rel}: ${info.error}`);
    else if (info.width !== m.canvas.width || info.height !== m.canvas.height) sizeProblems.push(`${label}: ${rel} is ${info.width}x${info.height}, canvas is ${m.canvas.width}x${m.canvas.height}`);
    if (info.alpha === false) alphaProblems.push(`${label}: ${rel} has no alpha channel`);
    if (info.format === 'png' || info.format === 'webp') raster.push({ path, label: `${label}: ${rel}`, slot });
    return true;
  };
  for (const p of parts) {
    for (const st of p.stages) {
      const rel = p.files?.[st];
      if (!rel) continue; // 3D part (godot), or caught by the structural check
      const name = basename(rel);
      if (p.status !== 'placeholder' && !new RegExp(`^${p.id.replace(/\./g, '\\.')}-${st}\\.(webp|svg)$`).test(name)) nameProblems.push(`${p.id}: ${name} should be '${p.id}-${st}.webp' or '.svg'`);
      look(rel, `${p.id}@${st}`, p.slot);
      const channels = p.tint ?? [];
      // ui/character/render.ts reads a mask only for a part with two or more tint channels; one channel tints the layer
      for (const ch of channels) {
        const mask = maskPath(rel, ch);
        if (existsSync(resolve(dir, mask))) {
          const before = sizeProblems.length;
          look(mask, `${p.id}@${st} mask ${ch}`, p.slot);
          if (sizeProblems.length > before) maskProblems.push(...sizeProblems.splice(before));
        } else if (channels.length > 1) maskProblems.push(`${p.id}@${st}: tint mask ${mask} not found`);
      }
    }
  }
  add("file names '<slot>.<name>.<nn>-<stage>.webp|svg'", files, nameProblems);
  add('files exist', files + missing.length, missing);
  add('image size equals manifest canvas', files, sizeProblems);
  add('images have alpha', files, alphaProblems);
  add('tint masks exist and match the canvas', parts.filter((p) => (p.tint?.length ?? 0) > 1).length, maskProblems);
  if (total > maxTotal) budgetProblems.push(`total ${(total / 1024).toFixed(1)} KB (budget ${maxTotal / 1024} KB)`);
  add(`size budget (${maxFile / 1024} KB a file, ${maxTotal / 1024} KB in all)`, files, budgetProblems);

  // 12. pixels: transparent outside the content (corners clear, enough clear canvas, no near-invisible haze)
  const px = o.noPixels ? null : probePixels(raster.map((r) => r.path));
  const pixProblems: string[] = [];
  if (px)
    for (const r of raster) {
      const f = px[r.path];
      if (!f || f.error) pixProblems.push(`${r.label}: unreadable (${f?.error ?? 'no result'})`);
      else if (!f.alpha) continue; // reported by 'images have alpha'
      else if (r.slot !== 'back') {
        const [tl, tr, bl, br] = f.corners ?? [255, 255, 255, 255];
        if (tl || tr) pixProblems.push(`${r.label}: top corners not transparent (alpha ${tl}, ${tr})`);
        if (!BOTTOM_OK.has(r.slot) && (bl || br)) pixProblems.push(`${r.label}: bottom corners not transparent (alpha ${bl}, ${br})`);
        if ((f.clear ?? 0) < MIN_CLEAR) pixProblems.push(`${r.label}: only ${((f.clear ?? 0) * 100).toFixed(1)}% of the canvas is clear (min ${MIN_CLEAR * 100}%)`);
        if ((f.haze ?? 0) > MAX_HAZE) pixProblems.push(`${r.label}: ${((f.haze ?? 0) * 100).toFixed(1)}% near-invisible pixels (alpha 1..12; max ${MAX_HAZE * 100}%): clean the cut-out`);
      }
    }
  add('transparent outside the content (pixels, Pillow)', raster.length, px ? pixProblems : ['python3 with Pillow not available (or --no-pixels)'], false, !px && raster.length > 0);

  // 13. placeholders are engineering art: allowed in a lab manifest, never in what ships
  const ph = parts.filter((p) => p.status === 'placeholder').map((p) => p.id);
  add('no placeholder parts', parts.length, ph.length ? [`${ph.length} placeholder part(s): ${ph.slice(0, 5).join(', ')}${ph.length > 5 ? ', ...' : ''}`] : [], true);

  // the lock is written last, only when nothing failed
  let written: string | undefined;
  if (o.writeLock && checks.every((c) => c.status !== 'FAIL')) {
    writeFileSync(lockFile, JSON.stringify(lockOf(m, lock), null, 2) + '\n');
    written = lockFile;
  }
  return done(written);
}

/** The pass/fail table. */
export function formatReport(r: Report): string {
  const w = Math.max(...r.checks.map((c) => c.rule.length));
  const lines = [`Part manifest: ${r.manifest}`, `${'rule'.padEnd(w)}  status  checked`, `${'-'.repeat(w)}  ------  -------`];
  for (const c of r.checks) {
    lines.push(`${c.rule.padEnd(w)}  ${c.status.padEnd(6)}  ${String(c.checked).padStart(7)}`);
    for (const p of c.problems.slice(0, 20)) lines.push(`    - ${p}`);
    if (c.problems.length > 20) lines.push(`    ... ${c.problems.length - 20} more`);
  }
  lines.push(r.ok ? 'RESULT: PASS' : 'RESULT: FAIL');
  if (r.lockWritten) lines.push(`lock written: ${r.lockWritten}`);
  return lines.join('\n');
}
