import type { PortraitDress } from '../../engine/looks';
import { dressKey } from '../../engine/looks';
import type { PortraitStage } from '../../content/portraits/identities';
import { portraitUrl } from './index';
import ANCHORS from './anchors.json';
import PAINTED from './painted.json';

/**
 * Portrait engine, drawing side (portrait engine pilot, 9 Dec 2026). Draws a person's layers over a painted identity
 * on a canvas, on the device and offline:
 * - hair and outfit recolour: inside the region masks (masks/<id>-<stage>.webp: R hair, G clothes, B the lighter
 *   clothes layer), the painting's own light and shade is mapped onto a three-stop ramp of the new colour, so the
 *   brushwork stays and only the colour changes;
 * - glasses: drawn from the face anchors (anchors.json), sized and tilted with the eyes, with a soft contact shadow;
 * - facial hair: a painted layer (layers/<id>-<stage>.beard.webp), cut from an AI edit of that same image so it sits
 *   exactly on the face, recoloured with the hair.
 * Masks and anchors come from scripts/portraits/layers.py. The result is cached as an object URL per look. Without
 * a canvas (tests, very old webviews) or while drawing, the plain painting shows.
 */

const MASKS = import.meta.glob('./masks/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const LAYERS = import.meta.glob('./layers/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const maskUrl = (key: string) => MASKS[`./masks/${key}.webp`];
const beardUrl = (key: string) => LAYERS[`./layers/${key}.beard.webp`];

type Pt = [number, number];
const ANCHOR = ANCHORS as unknown as Record<string, Record<string, Pt>>;
/** Images painted with glasses already: no drawn pair over them. */
const PAINTED_GLASSES = new Set<string>(PAINTED.glasses);
/** Images whose hair is under a headscarf or wrap: recolouring the hair region would dye the scarf. */
const COVERED_HAIR = new Set<string>(PAINTED.covered);

/** Shadow, mid and light stops for each hair colour. */
const HAIR: Record<string, [string, string, string]> = {
  black: ['#0d0a0a', '#2a2120', '#5a4a46'],
  brown: ['#2a1a12', '#5e3c26', '#a27650'],
  blond: ['#5e3c1e', '#b48a52', '#f0d9a0'],
  red: ['#4a1a0e', '#9a4424', '#e08a55'],
};

/** Outfit colours, muted to sit in the Heirloom dusk light (engine/looks.ts OUTFIT_COUNT must match). */
export const OUTFITS: [string, string, string][] = [
  ['#0f3a3c', '#2a7f7c', '#8fd6cf'], // teal
  ['#5a3e0c', '#b88a2a', '#f2d27a'], // mustard
  ['#2a1430', '#6e3a7a', '#c79ad0'], // plum
  ['#0c1630', '#26406e', '#7d9ad0'], // navy
  ['#3e140c', '#9a3e24', '#eea07a'], // rust
  ['#24321f', '#5e7a52', '#c3d6b0'], // sage
  ['#4a1a24', '#b0566a', '#f2b8c4'], // rose
  ['#1c1c22', '#45454f', '#a4a4ae'], // charcoal
  ['#3a2a18', '#7a5c3a', '#d2b48c'], // camel
  ['#10283a', '#3a6c8e', '#a8cce4'], // denim
];
const LIGHT_LAYER: [string, string, string] = ['#5c5448', '#b8ad98', '#f4eee2'];

const FRAME_RGB: Record<string, string> = { black: '28,24,26', tortoise: '92,52,30', gold: '150,112,50', clear: '200,190,180' };

const SIZE = 192;

function hexRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

/** Maps luminance 0..1 onto a three-stop ramp. */
function ramp(stops: [string, string, string]): (l: number) => [number, number, number] {
  const [a, b, c] = stops.map(hexRgb);
  return (l) => {
    const lo = l < 0.5;
    const t = lo ? l * 2 : l * 2 - 1;
    const p = lo ? a : b;
    const q = lo ? b : c;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  };
}

/**
 * Recolours `px` (RGBA) where `mask` (0..255, one channel of the mask image) says so. `keep` is how much of the
 * original colour stays, `amount` scales the whole effect. The luminance range is stretched per region so a dark
 * painting and a light one land on the same ramp.
 */
export function recolour(px: Uint8ClampedArray, mask: Uint8ClampedArray, ch: number, stops: [string, string, string], keep: number, amount = 1, minus?: number): void {
  const n = px.length / 4;
  const lum = new Float32Array(n);
  const vals: number[] = [];
  // the region's mean chroma, so each pixel's own tint (the amber rim light, the plum fill) can be put back
  let cb = 0;
  let cr = 0;
  for (let i = 0; i < n; i++) {
    const r = px[i * 4];
    const g = px[i * 4 + 1];
    const b = px[i * 4 + 2];
    const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    lum[i] = l;
    if (mask[i * 4 + ch] > 128 && px[i * 4 + 3] > 0) {
      vals.push(l);
      cb += b - l * 255;
      cr += r - l * 255;
    }
  }
  if (vals.length < 20) return;
  cb /= vals.length;
  cr /= vals.length;
  vals.sort((x, y) => x - y);
  const lo = vals[Math.floor(vals.length * 0.04)];
  const hi = vals[Math.floor(vals.length * 0.97)];
  const span = Math.max(hi - lo, 0.001);
  const map = ramp(stops);
  for (let i = 0; i < n; i++) {
    let m = mask[i * 4 + ch] / 255;
    if (minus !== undefined) m *= 1 - mask[i * 4 + minus] / 255;
    m *= amount;
    if (m <= 0.004) continue;
    const o = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
    const l = Math.min(1, Math.max(0, (lum[i] - lo) / span));
    const c = map(l);
    // light and shade come from the ramp; the painting's local tint shifts ride on top, so it never reads as flat fill
    // clamped: in dark hair the chroma is weak and a big shift would turn it green or purple
    const dCb = Math.max(-14, Math.min(14, (o[2] - lum[i] * 255 - cb) * 0.6));
    const dCr = Math.max(-14, Math.min(14, (o[0] - lum[i] * 255 - cr) * 0.6));
    c[0] += dCr;
    c[2] += dCb;
    c[1] -= 0.509 * dCr + 0.194 * dCb; // keep the luminance where it was
    for (let k = 0; k < 3; k++) {
      const v = c[k] * (1 - keep) + o[k] * keep;
      px[i * 4 + k] = o[k] + (v - o[k]) * m;
    }
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = url;
  });
}

function pixels(ctx: CanvasRenderingContext2D, im: HTMLImageElement): Uint8ClampedArray {
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

/** A closed lens outline: an ellipse (round) or a superellipse (rect), tilted with the eyes. */
function lens(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, ang: number, rect: boolean): void {
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    let x = Math.cos(t);
    let y = Math.sin(t);
    if (rect) {
      x = Math.sign(x) * Math.abs(x) ** 0.45;
      y = Math.sign(y) * Math.abs(y) ** 0.45;
    }
    const px = (x * w) / 2;
    const py = (y * h) / 2;
    const X = cx + px * Math.cos(ang) - py * Math.sin(ang);
    const Y = cy + px * Math.sin(ang) + py * Math.cos(ang);
    if (i) ctx.lineTo(X, Y);
    else ctx.moveTo(X, Y);
  }
  ctx.closePath();
}

export function drawGlasses(ctx: CanvasRenderingContext2D, a: Record<string, Pt>, shape: 'round' | 'rect', frame: string, S = SIZE): void {
  const P = (k: string): Pt => [a[k][0] * S, a[k][1] * S];
  const eR = P('eyeR');
  const eL = P('eyeL');
  const ang = Math.atan2(eL[1] - eR[1], eL[0] - eR[0]);
  const dist = Math.hypot(eL[0] - eR[0], eL[1] - eR[1]);
  const width = (o: string, i: string) => Math.hypot(P(o)[0] - P(i)[0], P(o)[1] - P(i)[1]);
  const rect = shape === 'rect';
  // head turn: how far the nose sits from the middle of the eyes (+ = turned toward the image's right)
  const nose = a.nose ? P('nose') : [(eR[0] + eL[0]) / 2, 0];
  const yaw = Math.max(-0.35, Math.min(0.35, (nose[0] - (eR[0] + eL[0]) / 2) / dist));
  // the frame sits in front of the eyes, so on a turned head it slides toward the turn
  const shift = yaw * dist * 0.1;
  const browY = (k: string, c: Pt) => (a[k] ? P(k)[1] : c[1] - dist * 0.4);
  const lenses = (
    [
      [eR, width('eyeRo', 'eyeRi'), 'browR'],
      [eL, width('eyeLo', 'eyeLi'), 'browL'],
    ] as [Pt, number, string][]
  ).map(([c, w, brow]) => {
    const lw = w * 1.45;
    // never higher than just under the brow
    const room = (c[1] - browY(brow, c)) * 1.7;
    const lh = Math.min(lw * (rect ? 0.66 : 0.86), Math.max(room, lw * 0.55));
    return { cx: c[0] + shift * Math.cos(ang), cy: c[1] + lh * 0.1 + shift * Math.sin(ang), lw, lh };
  });
  const sw = Math.max(0.9, dist * 0.034);
  const rgb = FRAME_RGB[frame] ?? FRAME_RGB.black;
  const edge = (l: (typeof lenses)[0], sgn: number): Pt => [l.cx + (sgn * l.lw * Math.cos(ang)) / 2, l.cy + (sgn * l.lw * Math.sin(ang)) / 2 - l.lh * 0.12];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const l of lenses) {
    lens(ctx, l.cx, l.cy, l.lw, l.lh, ang, rect);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
  }
  ctx.shadowColor = 'rgba(30,10,20,0.35)';
  ctx.shadowBlur = sw * 1.6;
  ctx.shadowOffsetY = sw * 0.9;
  ctx.strokeStyle = `rgba(${rgb},0.88)`;
  ctx.lineWidth = sw;
  lenses.forEach((l, i) => {
    // the far rim is thinner: it is seen edge-on
    const far = (i === 0 && yaw < -0.06) || (i === 1 && yaw > 0.06);
    ctx.lineWidth = far ? sw * 0.8 : sw;
    lens(ctx, l.cx, l.cy, l.lw, l.lh, ang, rect);
    ctx.stroke();
  });
  const p1 = edge(lenses[0], 1);
  const p2 = edge(lenses[1], -1);
  ctx.lineWidth = sw * 0.9;
  ctx.beginPath();
  ctx.moveTo(p1[0], p1[1]);
  ctx.quadraticCurveTo((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2 - dist * 0.06, p2[0], p2[1]);
  ctx.stroke();
  // arms toward the ears; on a turned head the far arm is hidden behind it
  ctx.strokeStyle = `rgba(${rgb},0.75)`;
  ctx.lineWidth = sw * 0.85;
  for (const [l, sgn, t] of [
    [lenses[0], -1, P('templeR')],
    [lenses[1], 1, P('templeL')],
  ] as const) {
    if ((sgn < 0 && yaw < -0.06) || (sgn > 0 && yaw > 0.06)) continue;
    const e = edge(l, sgn);
    ctx.beginPath();
    ctx.moveTo(e[0], e[1]);
    ctx.lineTo(e[0] + (t[0] - e[0]) * 0.55, e[1] + (t[1] - e[1]) * 0.55);
    ctx.stroke();
  }
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = sw * 0.7;
  for (const l of lenses) {
    ctx.beginPath();
    ctx.ellipse(l.cx - l.lw * 0.11, l.cy - l.lh * 0.13, l.lw * 0.21, l.lh * 0.23, ang, Math.PI * 1.1, Math.PI * 1.4);
    ctx.stroke();
  }
  ctx.restore();
}

/** Whether the pool has what a look needs for this image (anything missing is simply left out). */
export function canDress(identity: string, stage: PortraitStage): boolean {
  const key = `${identity}-${stage}`;
  return !!maskUrl(key) && !!ANCHOR[key];
}

export function hasBeardLayer(identity: string, stage: PortraitStage): boolean {
  return !!beardUrl(`${identity}-${stage}`);
}

const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

/** The dressed image's URL if it is ready (sync, for the first render). */
export function dressedUrlNow(identity: string, stage: PortraitStage, d: PortraitDress | undefined): string | undefined {
  if (!d) return portraitUrl(identity, stage);
  return cache.get(dressKey(identity, stage, d));
}

let canvasOk: boolean | null = null;
function canvasWorks(): boolean {
  if (canvasOk !== null) return canvasOk;
  try {
    canvasOk = typeof document !== 'undefined' && !!document.createElement('canvas').getContext('2d') && typeof URL.createObjectURL === 'function';
  } catch {
    canvasOk = false;
  }
  return canvasOk;
}

/** Draws (once) and returns the URL of the dressed image; the plain painting when it cannot draw. */
export function dressedUrl(identity: string, stage: PortraitStage, d: PortraitDress | undefined): Promise<string | undefined> {
  const base = portraitUrl(identity, stage);
  if (!base || !d || !canvasWorks()) return Promise.resolve(base);
  const key = dressKey(identity, stage, d);
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(key);
  if (!p) {
    p = draw(identity, stage, d, base)
      .then((url) => {
        cache.set(key, url);
        return url;
      })
      .catch(() => base)
      .finally(() => pending.delete(key));
    pending.set(key, p);
  }
  return p;
}

async function draw(identity: string, stage: PortraitStage, d: PortraitDress, base: string): Promise<string> {
  const key = `${identity}-${stage}`;
  const mUrl = maskUrl(key);
  const bUrl = d.beard ? beardUrl(key) : undefined;
  const [im, mask, beard] = await Promise.all([loadImage(base), mUrl ? loadImage(mUrl) : undefined, bUrl ? loadImage(bUrl) : undefined]);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const m = mask ? pixels(ctx, mask) : undefined;
  if (beard) {
    // the facial hair layer, recoloured with the hair below, sits on the painting before the colours change
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(im, 0, 0, SIZE, SIZE);
    ctx.drawImage(beard, 0, 0, SIZE, SIZE);
  } else {
    pixels(ctx, im);
  }
  const data = ctx.getImageData(0, 0, SIZE, SIZE);
  const px = data.data;
  if (m) {
    if (d.hair && HAIR[d.hair] && !COVERED_HAIR.has(key)) {
      recolour(px, m, 0, HAIR[d.hair], 0.12, d.hairAmount ?? 1);
      if (beard) recolourBeard(px, beard, ctx, HAIR[d.hair], d.hairAmount ?? 1);
    }
    if (d.outfit !== undefined && OUTFITS[d.outfit]) {
      recolour(px, m, 1, OUTFITS[d.outfit], 0.08, 1, 2);
      recolour(px, m, 2, LIGHT_LAYER, 0.2, 1);
    }
  }
  ctx.putImageData(data, 0, 0);
  if (d.glasses && ANCHOR[key] && !PAINTED_GLASSES.has(key)) drawGlasses(ctx, ANCHOR[key], d.glasses.shape, d.glasses.frame);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.9));
  if (!blob) throw new Error('no blob');
  return URL.createObjectURL(blob);
}

/** Recolours the beard layer's area of `px` with the hair ramp, using the layer's own alpha as the mask. */
function recolourBeard(px: Uint8ClampedArray, beard: HTMLImageElement, ctx: CanvasRenderingContext2D, stops: [string, string, string], amount: number): void {
  const keepData = ctx.getImageData(0, 0, SIZE, SIZE);
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.drawImage(beard, 0, 0, SIZE, SIZE);
  const b = ctx.getImageData(0, 0, SIZE, SIZE).data;
  ctx.putImageData(keepData, 0, 0);
  // alpha channel (3) of the beard layer is its mask
  recolour(px, b, 3, stops, 0.15, amount);
}
