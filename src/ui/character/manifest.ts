import { PART_MANIFEST_SCHEMA, PART_SLOTS, type CharStage, type PartAsset, type PartManifest, type PartSlot } from '../../engine/character/schema';

/**
 * Character System V2, 2D builder: the part manifest (heirloom.charparts/1.0). GPT's assets plug in here; until then
 * the lab uses the engineering placeholders in ./placeholder. Loading validates the whole file and indexes parts by
 * slot; a manifest that fails validation is never used half-way.
 *
 * Extension (not yet in schema.ts, see the workstream report): `anchorPoints` gives each canvas anchor a position per
 * stage, as fractions of the canvas (0..1). Part files are full-canvas layers already in place for their stage, so
 * anchors are only needed for things drawn at a point (marks) and for checks.
 */

export const CHAR_STAGES: readonly CharStage[] = ['baby', 'child', 'teen', 'adult', 'middle', 'old'];
const TINTS = ['skin', 'hair', 'iris', 'fabric', 'frame'] as const;
const STATUS = ['placeholder', 'review', 'approved', 'retired'] as const;
const FIT_KEYS = new Set(['gender', 'hairStyle', 'facialHair', 'headwear', 'skin', 'faceShape', 'jaw', 'eyeShape', 'eyeColor', 'brow', 'nose', 'mouth', 'ears', 'hairColor', 'hairTexture', 'height', 'frame', 'freckles', 'greyOnset', 'hairLoss', 'lines']);

export type AnchorPoints = Partial<Record<CharStage, Record<string, [number, number]>>>;

/** A manifest as loaded: the file plus a per-slot index. */
export interface LoadedManifest extends PartManifest {
  anchorPoints?: AnchorPoints;
  /** Parts by id (ids are never reused). */
  byId: Map<string, PartAsset>;
  /** Parts per slot, in manifest order. */
  bySlot: Record<PartSlot, PartAsset[]>;
}

export class ManifestError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Every problem in a manifest (empty = valid). */
export function validateManifest(raw: unknown): string[] {
  const errs: string[] = [];
  if (!isObj(raw)) return ['manifest is not an object'];
  if (raw.schema !== PART_MANIFEST_SCHEMA) errs.push(`schema must be '${PART_MANIFEST_SCHEMA}', got '${String(raw.schema)}'`);
  if (!isInt(raw.catalog) || raw.catalog < 1) errs.push('catalog must be an integer >= 1');
  const canvas = raw.canvas;
  if (!isObj(canvas) || !isInt(canvas.width) || !isInt(canvas.height) || canvas.width <= 0 || canvas.height <= 0) errs.push('canvas.width/height must be positive integers');
  const anchors = isObj(canvas) && Array.isArray(canvas.anchors) ? (canvas.anchors as unknown[]) : null;
  if (!anchors || anchors.some((a) => typeof a !== 'string')) errs.push('canvas.anchors must be a string[]');
  if (raw.anchorPoints !== undefined) {
    if (!isObj(raw.anchorPoints)) errs.push('anchorPoints must be an object');
    else
      for (const [stage, pts] of Object.entries(raw.anchorPoints)) {
        if (!CHAR_STAGES.includes(stage as CharStage)) errs.push(`anchorPoints: unknown stage '${stage}'`);
        if (!isObj(pts)) continue;
        for (const [name, p] of Object.entries(pts)) {
          if (anchors && !anchors.includes(name)) errs.push(`anchorPoints.${stage}.${name} is not in canvas.anchors`);
          if (!Array.isArray(p) || p.length !== 2 || p.some((n) => typeof n !== 'number' || n < 0 || n > 1)) errs.push(`anchorPoints.${stage}.${name} must be [x, y] in 0..1`);
        }
      }
  }
  if (!Array.isArray(raw.parts)) return [...errs, 'parts must be an array'];
  const seen = new Set<string>();
  raw.parts.forEach((p: unknown, i) => {
    const at = `parts[${i}]`;
    if (!isObj(p)) return void errs.push(`${at} is not an object`);
    const id = typeof p.id === 'string' && p.id ? p.id : null;
    const where = id ? `part '${id}'` : at;
    if (!id) errs.push(`${at}.id must be a non-empty string`);
    else if (seen.has(id)) errs.push(`${where}: duplicate id`);
    else seen.add(id);
    if (!PART_SLOTS.includes(p.slot as PartSlot)) errs.push(`${where}: unknown slot '${String(p.slot)}'`);
    if (!isInt(p.catalog) || p.catalog < 1) errs.push(`${where}: catalog must be an integer >= 1`);
    else if (isInt(raw.catalog) && p.catalog > raw.catalog) errs.push(`${where}: catalog ${p.catalog} is above the manifest catalog ${raw.catalog}`);
    if (!STATUS.includes(p.status as (typeof STATUS)[number])) errs.push(`${where}: unknown status '${String(p.status)}'`);
    if (!Array.isArray(p.stages) || !p.stages.length || p.stages.some((s) => !CHAR_STAGES.includes(s))) errs.push(`${where}: stages must be a non-empty list of ${CHAR_STAGES.join('/')}`);
    if (!isObj(p.fits)) errs.push(`${where}: fits must be an object`);
    else
      for (const [k, v] of Object.entries(p.fits)) {
        if (!FIT_KEYS.has(k)) errs.push(`${where}: unknown fits key '${k}'`);
        if (!Array.isArray(v) || !v.length || v.some((x) => typeof x !== 'string' && typeof x !== 'number')) errs.push(`${where}: fits.${k} must be a non-empty (string|number)[]`);
      }
    if (p.tint !== undefined && (!Array.isArray(p.tint) || p.tint.some((t) => !TINTS.includes(t)))) errs.push(`${where}: tint must be a list of ${TINTS.join('/')}`);
    if (p.files !== undefined) {
      if (!isObj(p.files)) errs.push(`${where}: files must be an object`);
      else {
        for (const [s, f] of Object.entries(p.files)) {
          if (!Array.isArray(p.stages) || !p.stages.includes(s)) errs.push(`${where}: file for stage '${s}' that is not in stages`);
          if (typeof f !== 'string' || !f) errs.push(`${where}: files.${s} must be a path`);
        }
        if (Array.isArray(p.stages)) for (const s of p.stages) if (!(s in p.files)) errs.push(`${where}: no file for stage '${s}'`);
      }
    } else if (!isObj(p.godot)) errs.push(`${where}: needs files (2D) or godot (3D)`);
  });
  return errs;
}

/** Validates and indexes a manifest. Throws ManifestError listing every problem. */
export function loadManifest(raw: unknown): LoadedManifest {
  const errs = validateManifest(raw);
  if (errs.length) throw new ManifestError(`invalid part manifest:\n- ${errs.join('\n- ')}`);
  const m = raw as PartManifest & { anchorPoints?: AnchorPoints };
  const bySlot = Object.fromEntries(PART_SLOTS.map((s) => [s, [] as PartAsset[]])) as Record<PartSlot, PartAsset[]>;
  const byId = new Map<string, PartAsset>();
  for (const p of m.parts) {
    bySlot[p.slot].push(p);
    byId.set(p.id, p);
  }
  return { ...m, byId, bySlot };
}

/** Accepts a raw or already loaded manifest. */
export function asLoaded(m: PartManifest | LoadedManifest): LoadedManifest {
  return 'bySlot' in m && m.bySlot ? (m as LoadedManifest) : loadManifest(m);
}
