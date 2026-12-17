import { PART_SLOTS, type CharacterAt, type CharacterV2, type CharStage, type PartAsset, type PartManifest, type PartSlot, type PinnedPart } from '../../engine/character/schema';
import { asLoaded, CHAR_STAGES, type LoadedManifest } from './manifest';

/**
 * Character System V2, 2D builder: which part fills each slot for a person at an age.
 *
 * - Pure: the choice is a rendezvous hash of (visualSeed, slot, part id), never the game RNG.
 * - Pinned: `pinParts` writes the choice into `c.parts` once; a pinned key is never chosen again, so a later
 *   manifest (new parts, re-ordered parts) cannot change a face that has been seen.
 * - Catalog ceiling: a character's first pin records the manifest catalog of that day; every later choice for that
 *   character only looks at parts with `catalog <= ceiling`. So adding a part changes neither an existing pin nor a
 *   new choice for a character pinned before it (e.g. their first teen hair, chosen years later in game time).
 * - Retired parts are never chosen anew but an existing pin to one still resolves.
 * - Placeholder parts (engineering art) only with `allowPlaceholder` (lab / dev).
 *
 * Pin keys (c.parts): `slot` when the chosen part covers all six stages (one choice for life: eyes, nose), else
 * `slot@stage`. Slots driven by a value that changes during a life (hair style, facial hair, headwear, glasses shape,
 * outfit style, body build) add `#value`, e.g. `hairFront@adult#hair.long` or `body@middle#2`: a new style is a new
 * key, chosen once, and going back to the old style shows the old part again.
 */

export interface ResolveOptions {
  /** Lab / dev builds only: allow status 'placeholder'. */
  allowPlaceholder?: boolean;
  /** Ceiling for a character with no pin yet (default: manifest.catalog). */
  catalog?: number;
}

export interface ResolvedSlot {
  pin: PinnedPart;
  /** The c.parts key this choice is (or would be) pinned under. */
  key: string;
  /** true when it came from c.parts. */
  pinned: boolean;
  /** The asset (undefined if the manifest no longer has the pinned id). */
  part?: PartAsset;
}

/** Fit keys whose value changes during a life: they qualify the pin key. */
const BUILD_NAMES = 3;
export const bucket = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(v * n)));

function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // murmur3 finaliser: FNV alone clusters on ids that differ only in the last character
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The value a character has for a fits key at this age (undefined = has none, so a part that asks for it does not fit). */
export function fitValue(at: CharacterAt, key: string): string | number | undefined {
  const e = at.expressed;
  switch (key) {
    case 'gender':
      return at.gender;
    case 'hairStyle':
      return at.hairStyle;
    case 'facialHair':
      return at.facialHair;
    case 'headwear':
      return at.headwear;
    case 'skin':
      return e.skin;
    // continuous values are matched as buckets 0 (slim/short) .. 2 (heavy/tall); frame follows the build NOW
    case 'frame':
      return bucket(at.build, BUILD_NAMES);
    case 'height':
      return bucket(e.height, 3);
    case 'freckles':
      return e.freckles ? 1 : 0;
    case 'faceShape':
    case 'jaw':
    case 'eyeShape':
    case 'eyeColor':
    case 'brow':
    case 'nose':
    case 'mouth':
    case 'ears':
    case 'hairColor':
    case 'hairTexture':
      return e[key];
    default:
      return undefined; // aging genes are expressed as at.grey / hairLoss / lines, not as parts
  }
}

const same = (a: string | number, b: string | number) => a === b || String(a) === String(b);
/** A hairStyle value in fits names a family: 'hair.long' fits 'hair.long' and 'hair.long.wavy'. */
const inFamily = (style: string | number, family: string | number) => same(style, family) || String(style).startsWith(String(family) + '.');

/**
 * Selection by a value schema.ts has no fits key for yet: glasses by shape, outfit by wardrobe style, matched on
 * the second id segment ('glasses.round.p1', 'outfit.smart.p1'). See the report: a `glasses` / `wardrobe` fits key
 * would replace this.
 */
function selector(slot: PartSlot, at: CharacterAt): string | undefined {
  if (slot === 'glasses') return at.glasses?.shape;
  if (slot === 'outfit') return at.wardrobe.style;
  return undefined;
}

/** The changing value that qualifies a slot's pin key (see header), or undefined. */
function qualifier(slot: PartSlot, at: CharacterAt): string | undefined {
  switch (slot) {
    case 'hairBack':
    case 'hairFront':
      return at.hairStyle;
    case 'facialHair':
      return at.facialHair;
    case 'headwear':
      return at.headwear;
    case 'glasses':
    case 'outfit':
      return selector(slot, at);
    case 'body':
      return String(bucket(at.build, BUILD_NAMES));
    default:
      return undefined;
  }
}

/** Whether a slot is drawn at all for this look. */
export function slotActive(slot: PartSlot, at: CharacterAt): boolean {
  switch (slot) {
    case 'glasses':
      return !!at.glasses;
    case 'facialHair':
      return at.facialHair !== 'none';
    case 'headwear':
      return at.headwear !== 'none';
    case 'lines':
      return at.lines > 0;
    case 'marks':
      // the marks PART is the freckle layer; a person's own marks (CharacterMark) are drawn at anchors by renderPlan
      return at.expressed.freckles;
    default:
      return true;
  }
}

/** Preference keys where a part that names the value beats a generic part. */
const SPECIFIC = ['hairStyle', 'facialHair', 'headwear'] as const;

export function fits(part: PartAsset, at: CharacterAt): boolean {
  for (const [k, list] of Object.entries(part.fits)) {
    const v = fitValue(at, k);
    if (v === undefined || !list?.some((x) => (k === 'hairStyle' ? inFamily(v, x) : same(v, x)))) return false;
  }
  const sel = selector(part.slot, at);
  if (sel !== undefined && part.id.split('.')[1] !== sel) return false;
  return true;
}

/** The highest catalog this character may choose from. */
export function ceilingOf(c: CharacterV2, m: PartManifest, opts: ResolveOptions = {}): number {
  let min = Infinity;
  for (const p of Object.values(c.parts)) if (p && p.catalog < min) min = p.catalog;
  return Number.isFinite(min) ? min : (opts.catalog ?? m.catalog);
}

/** Parts that may be chosen anew for this slot and look (fit, stage, ceiling, status). */
export function candidates(slot: PartSlot, at: CharacterAt, m: LoadedManifest, ceiling: number, opts: ResolveOptions = {}): PartAsset[] {
  let list = m.bySlot[slot].filter(
    (p) =>
      p.catalog <= ceiling &&
      p.status !== 'retired' &&
      (p.status !== 'placeholder' || !!opts.allowPlaceholder) &&
      p.stages.includes(at.stage) &&
      (!p.files || !!p.files[at.stage]) &&
      fits(p, at),
  );
  for (const k of SPECIFIC) {
    if (fitValue(at, k) === undefined) continue;
    const named = list.filter((p) => p.fits[k]);
    if (named.length) list = named;
  }
  return list;
}

/** Rendezvous (highest random weight) choice: adding or removing other parts never moves a choice between two that stay. */
export function rendezvous(seed: string, slot: PartSlot, list: PartAsset[]): PartAsset | undefined {
  let best: PartAsset | undefined;
  let bestScore = -1;
  for (const p of list) {
    const s = hash32(`${seed}|${slot}|${p.id}`);
    if (s > bestScore || (s === bestScore && best && p.id < best.id)) {
      best = p;
      bestScore = s;
    }
  }
  return best;
}

const keyOf = (slot: PartSlot, stage: CharStage | null, q: string | undefined) => `${slot}${stage ? '@' + stage : ''}${q !== undefined ? '#' + q : ''}`;

/** One slot, with where it came from. */
export function resolveSlot(c: CharacterV2, at: CharacterAt, manifest: PartManifest | LoadedManifest, slot: PartSlot, opts: ResolveOptions = {}): ResolvedSlot | undefined {
  if (!slotActive(slot, at)) return undefined;
  const m = asLoaded(manifest);
  const q = qualifier(slot, at);
  const visible = (p?: PartAsset) => !p || p.status !== 'placeholder' || !!opts.allowPlaceholder;
  // 1. a pin for this stage, 2. a lifelong pin whose part has this stage
  const stageKey = keyOf(slot, at.stage, q);
  const pinS = c.parts[stageKey];
  if (pinS) {
    const part = m.byId.get(pinS.part);
    return visible(part) ? { pin: pinS, key: stageKey, pinned: true, part } : undefined;
  }
  const lifeKey = keyOf(slot, null, q);
  const pinL = c.parts[lifeKey];
  if (pinL) {
    const part = m.byId.get(pinL.part);
    if (!part || part.stages.includes(at.stage)) return visible(part) ? { pin: pinL, key: lifeKey, pinned: true, part } : undefined;
  }
  // 3. a new choice under the character's ceiling
  const ceiling = ceilingOf(c, m, opts);
  const part = rendezvous(c.visualSeed, slot, candidates(slot, at, m, ceiling, opts));
  if (!part) return undefined;
  const lifelong = CHAR_STAGES.every((s) => part.stages.includes(s));
  return { pin: { part: part.id, catalog: ceiling }, key: lifelong ? lifeKey : stageKey, pinned: false, part };
}

/** Every slot, with where each came from. Pure. */
export function resolveDetailed(c: CharacterV2, at: CharacterAt, manifest: PartManifest | LoadedManifest, opts: ResolveOptions = {}): Record<PartSlot, ResolvedSlot | undefined> {
  const m = asLoaded(manifest);
  return Object.fromEntries(PART_SLOTS.map((s) => [s, resolveSlot(c, at, m, s, opts)])) as Record<PartSlot, ResolvedSlot | undefined>;
}

/** The part for each slot (undefined: nothing drawn there). Pure: reads c.parts, writes nothing. */
export function resolveParts(c: CharacterV2, at: CharacterAt, manifest: PartManifest | LoadedManifest, opts: ResolveOptions = {}): Record<PartSlot, PinnedPart | undefined> {
  const d = resolveDetailed(c, at, manifest, opts);
  return Object.fromEntries(PART_SLOTS.map((s) => [s, d[s]?.pin])) as Record<PartSlot, PinnedPart | undefined>;
}

/**
 * Pins every slot resolved for this look that is not pinned yet, writing `c.parts` in place (the caller keeps the
 * character). Existing keys are never overwritten. Returns the keys written. Call it whenever a look is shown (or
 * kept), so the face someone saw stays theirs.
 */
export function pinParts(c: CharacterV2, at: CharacterAt, manifest: PartManifest | LoadedManifest, opts: ResolveOptions = {}): string[] {
  const d = resolveDetailed(c, at, manifest, opts);
  // the ceiling is read before writing: every pin written now records the same catalog
  const written: string[] = [];
  for (const s of PART_SLOTS) {
    const r = d[s];
    if (!r || r.pinned || c.parts[r.key]) continue;
    c.parts[r.key] = { ...r.pin };
    written.push(r.key);
  }
  return written;
}
