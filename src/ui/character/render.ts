import { PART_SLOTS, type CharacterAt, type CharacterV2, type CharStage, type PartManifest, type PartSlot } from '../../engine/character/schema';
import { asLoaded, type LoadedManifest } from './manifest';
import { resolveDetailed, type ResolveOptions } from './resolve';

/**
 * Character System V2, 2D builder: compositing. `renderPlan` is pure (testable in node, no canvas): the ordered
 * list of draws, back to front in PART_SLOTS order, with every tint colour, alpha and erase already decided.
 * `renderCharacter` draws a plan on an OffscreenCanvas or an HTMLCanvasElement.
 *
 * Part files are full-canvas layers (manifest.canvas size) already in place for their stage. Tint channels: a part
 * with one channel is recoloured where it is opaque; a part with several has one mask per channel next to the file
 * (`eyes/x-adult.svg` → `eyes/x-adult.iris.svg`), white where the channel applies. Recolouring multiplies the
 * colour over the part's own greys, so its light and shade stay.
 *
 * TINT colours below are ENGINEERING values for the placeholders: GPT's standard replaces them.
 */

export type TintChannel = 'skin' | 'hair' | 'iris' | 'fabric' | 'frame';

export interface DrawTint {
  channel: TintChannel;
  color: string;
  /** Mask file (manifest-relative); undefined = the part itself. */
  mask?: string;
}

export interface LayerOp {
  kind: 'layer';
  slot: PartSlot;
  part: string;
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
  tints: DrawTint[];
  /** Hair loss: an ellipse cleared from the layer (canvas px). */
  erase?: { cx: number; cy: number; rx: number; ry: number };
}

/** A person's own mark (CharacterMark) drawn at an anchor. */
export interface MarkOp {
  kind: 'mark';
  slot: 'marks';
  type: 'mole' | 'scar' | 'birthmark' | 'dimple';
  x: number;
  y: number;
  r: number;
}

export type DrawOp = LayerOp | MarkOp;

export interface RenderPlan {
  width: number;
  height: number;
  stage: CharStage;
  ops: DrawOp[];
  /** Slots with no part (inactive or nothing fits), for the lab. */
  empty: PartSlot[];
}

// ---------------------------------------------------------------- engineering tint values

export const TINT = {
  skin: ['#f0d2bc', '#dcb393', '#c99a78', '#a8754f', '#7e5236', '#553422'],
  hair: { black: '#222', darkBrown: '#3d2a1e', brown: '#5e4030', lightBrown: '#8a6648', blond: '#c9a868', red: '#9a4a2c', auburn: '#7a3a2a', grey: '#9a9a9a', white: '#e8e8e8' } as Record<string, string>,
  iris: { brown: '#5a3a22', darkBrown: '#3a2416', hazel: '#7a6a3a', green: '#4a7a4a', blue: '#4a6a9a', grey: '#7a8288', amber: '#a07a30' } as Record<string, string>,
  fabric: ['#5a7a8a', '#8a7a4a', '#7a5a8a', '#4a5a7a', '#8a5a4a', '#6a7a5a', '#8a5a6a', '#505058', '#7a6a52', '#4a6a80'],
  frame: { black: '#1c1c1c', tortoise: '#5c3a22', gold: '#a08040', clear: '#c8c0b8' } as Record<string, string>,
};
const GREY_TARGET = '#d8d8d8';
const FALLBACK = '#808080';

function hexRgb(h: string): [number, number, number] {
  const s = h.length === 4 ? h.slice(1).split('').map((c) => c + c).join('') : h.slice(1);
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
export function mix(a: string, b: string, t: number): string {
  const p = hexRgb(a);
  const q = hexRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

/** The colour of a tint channel for this look. */
export function tintColor(channel: TintChannel, at: CharacterAt): string {
  switch (channel) {
    case 'skin':
      return TINT.skin[Math.max(0, Math.min(TINT.skin.length - 1, Math.round(at.expressed.skin)))];
    case 'hair':
      // dyed or natural colour, then greyed by age (dye hides grey: aging.ts decides grey for dyed hair)
      return mix(TINT.hair[at.hairColorShown] ?? TINT.hair[at.expressed.hairColor] ?? FALLBACK, GREY_TARGET, at.grey);
    case 'iris':
      return TINT.iris[at.expressed.eyeColor] ?? FALLBACK;
    case 'fabric':
      return TINT.fabric[((at.wardrobe.palette % TINT.fabric.length) + TINT.fabric.length) % TINT.fabric.length];
    case 'frame':
      return TINT.frame[at.glasses?.frame ?? 'black'] ?? FALLBACK;
  }
}

export const maskFile = (file: string, channel: TintChannel) => file.replace(/(\.[a-z0-9]+)$/i, `.${channel}$1`);

// ---------------------------------------------------------------- plan

export interface PlanOptions extends ResolveOptions {}

/** Ordered draw list for one person at one age. Pure: reads c.parts, pins nothing (call pinParts for that). */
export function renderPlan(c: CharacterV2, at: CharacterAt, manifest: PartManifest | LoadedManifest, opts: PlanOptions = {}): RenderPlan {
  const m = asLoaded(manifest);
  const W = m.canvas.width;
  const H = m.canvas.height;
  const pts = m.anchorPoints?.[at.stage] ?? {};
  const pt = (name: string): [number, number] | undefined => (pts[name] ? [pts[name][0] * W, pts[name][1] * H] : undefined);
  const resolved = resolveDetailed(c, at, m, opts);
  // hair under a headscarf or wrap is not drawn; under a cap only the back shows
  const covered = (s: PartSlot) => (s === 'hairFront' && at.headwear !== 'none') || (s === 'hairBack' && (at.headwear === 'headscarf' || at.headwear === 'wrap'));
  const ops: DrawOp[] = [];
  const empty: PartSlot[] = [];
  for (const slot of PART_SLOTS) {
    const r = resolved[slot];
    const file = r?.part?.files?.[at.stage];
    if (r && r.part && file && !covered(slot)) {
      const channels = (r.part.tint ?? []) as TintChannel[];
      const op: LayerOp = {
        kind: 'layer',
        slot,
        part: r.part.id,
        file,
        x: 0,
        y: 0,
        w: W,
        h: H,
        alpha: slot === 'lines' ? Math.max(0, Math.min(1, at.lines)) : 1,
        tints: channels.map((ch) => ({ channel: ch, color: tintColor(ch, at), mask: channels.length > 1 ? maskFile(file, ch) : undefined })),
      };
      if ((slot === 'hairFront' || slot === 'hairBack') && at.hairLoss > 0) {
        const crown = pt('crown');
        const tl = pt('templeL');
        const tr = pt('templeR');
        if (crown && tl && tr) {
          const half = Math.abs(tl[0] - tr[0]) / 2;
          const rx = half * 1.15 * at.hairLoss;
          op.erase = { cx: crown[0], cy: crown[1] + rx * 0.35, rx, ry: rx * 0.85 };
        }
      }
      ops.push(op);
    } else empty.push(slot);
    if (slot === 'marks') {
      for (const mk of at.marks) {
        const p = mk.from <= at.age ? pt(mk.at) : undefined;
        if (p) ops.push({ kind: 'mark', slot: 'marks', type: mk.type, x: p[0], y: p[1], r: W * (mk.type === 'birthmark' ? 0.02 : 0.008) });
      }
    }
  }
  return { width: W, height: H, stage: at.stage, ops, empty };
}

// ---------------------------------------------------------------- canvas

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const ctx2d = (c: AnyCanvas) => c.getContext('2d') as Ctx;

const images = new Map<string, Promise<CanvasImageSource>>();
/** Loads (and caches) an image by URL: an <img> where there is a document (SVG works), else fetch + createImageBitmap. */
export function loadImage(url: string): Promise<CanvasImageSource> {
  let p = images.get(url);
  if (!p) {
    p =
      typeof Image !== 'undefined'
        ? new Promise((ok, fail) => {
            const img = new Image();
            img.onload = () => ok(img);
            img.onerror = () => fail(new Error(`image failed: ${url.slice(0, 80)}`));
            img.src = url;
          })
        : fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b));
    images.set(url, p);
  }
  return p;
}

export interface RenderOptions {
  /** Manifest-relative file → URL. */
  urlOf: (file: string) => string;
  load?: (url: string) => Promise<CanvasImageSource>;
  /** Fill behind everything (default transparent). */
  background?: string;
}

const MARK_COLOR: Record<MarkOp['type'], string> = { mole: '#3a2a22', scar: '#b08080', birthmark: '#9a5a4a', dimple: '#00000040' };

/** Draws a plan onto `target` (resized to the plan's canvas). */
export async function renderCharacter(target: AnyCanvas, plan: RenderPlan, o: RenderOptions): Promise<void> {
  const load = o.load ?? loadImage;
  const { width: W, height: H } = plan;
  // load everything first, so the canvas changes in one go
  const files = new Set<string>();
  for (const op of plan.ops) if (op.kind === 'layer') [op.file, ...op.tints.flatMap((t) => (t.mask ? [t.mask] : []))].forEach((f) => files.add(f));
  const img = new Map<string, CanvasImageSource>();
  await Promise.all([...files].map(async (f) => img.set(f, await load(o.urlOf(f)))));

  target.width = W;
  target.height = H;
  const out = ctx2d(target);
  out.clearRect(0, 0, W, H);
  if (o.background) {
    out.fillStyle = o.background;
    out.fillRect(0, 0, W, H);
  }
  const layer = makeCanvas(W, H);
  const lc = ctx2d(layer);
  const tint = makeCanvas(W, H);
  const tc = ctx2d(tint);
  for (const op of plan.ops) {
    if (op.kind === 'mark') {
      out.globalAlpha = 1;
      out.globalCompositeOperation = 'source-over';
      out.fillStyle = MARK_COLOR[op.type];
      out.beginPath();
      if (op.type === 'scar') out.ellipse(op.x, op.y, op.r * 2.5, op.r * 0.5, -0.5, 0, Math.PI * 2);
      else out.arc(op.x, op.y, op.r, 0, Math.PI * 2);
      out.fill();
      continue;
    }
    const src = img.get(op.file)!;
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, W, H);
    lc.drawImage(src, op.x, op.y, op.w, op.h);
    for (const t of op.tints) {
      // colour where the channel applies, multiplied over the part's greys, then cut back to the part's alpha
      tc.globalCompositeOperation = 'source-over';
      tc.clearRect(0, 0, W, H);
      tc.fillStyle = t.color;
      tc.fillRect(0, 0, W, H);
      tc.globalCompositeOperation = 'destination-in';
      tc.drawImage(t.mask ? img.get(t.mask)! : src, op.x, op.y, op.w, op.h);
      lc.globalCompositeOperation = 'multiply';
      lc.drawImage(tint, 0, 0);
      lc.globalCompositeOperation = 'destination-in';
      lc.drawImage(src, op.x, op.y, op.w, op.h);
    }
    if (op.erase) {
      lc.globalCompositeOperation = 'destination-out';
      lc.beginPath();
      lc.ellipse(op.erase.cx, op.erase.cy, op.erase.rx, op.erase.ry, 0, 0, Math.PI * 2);
      lc.fill();
    }
    out.globalCompositeOperation = 'source-over';
    out.globalAlpha = op.alpha;
    out.drawImage(layer, 0, 0);
  }
  out.globalAlpha = 1;
}
