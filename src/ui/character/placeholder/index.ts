import { PART_MANIFEST_SCHEMA, type CharStage, type PartAsset, type PartManifest, type PartSlot } from '../../../engine/character/schema';
import { GENES } from '../../../engine/character/genes';
import { CHAR_STAGES, type AnchorPoints } from '../manifest';
import type { TintChannel } from '../render';

/**
 * ENGINEERING PLACEHOLDERS for the Character System V2 builder: flat grey outlined geometry that only proves
 * layering, anchoring, tinting and aging. NOT an art direction (GPT owns the art); every part has status
 * 'placeholder', so the resolver never picks one outside the lab / dev (`allowPlaceholder`). Nothing in the game
 * imports this module.
 *
 * Generated, not stored: the manifest is built from GENES, and each file is an SVG made on request
 * (`placeholderSvg`), so there is nothing to keep in sync and nothing heavy in the repo. Files are
 * `ph/<partId>/<stage>.svg`; masks for multi-channel parts are `ph/<partId>/<stage>.<channel>.svg`.
 */

export const PH_SIZE = 512;
export const PH_ANCHORS = ['crown', 'forehead', 'browR', 'browL', 'eyeR', 'eyeL', 'bridge', 'nose', 'mouth', 'mouthR', 'mouthL', 'cheekR', 'cheekL', 'chin', 'chinR', 'chinL', 'earR', 'earL', 'templeR', 'templeL', 'neck', 'shoulderR', 'shoulderL'] as const;
type Anchor = (typeof PH_ANCHORS)[number];
/**
 * Hair style families the placeholders draw by name, with the stages they exist in (a fits.hairStyle value matches
 * the family and every style under it: 'hair.long' fits 'hair.long.wavy'). Other styles ('hair.bob', 'hair.braid')
 * fall back to the generic hair of the texture and gender.
 */
export const PH_HAIR_STYLES: Record<string, CharStage[]> = {
  'hair.baby': ['baby'],
  'hair.child': ['child'],
  'hair.short': ['teen', 'adult', 'middle', 'old'],
  'hair.long': ['teen', 'adult', 'middle', 'old'],
  'hair.bun': ['teen', 'adult', 'middle', 'old'],
};

// ---------------------------------------------------------------- geometry per stage

interface Geo {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  eyeY: number;
  shoulder: number;
}
const HEAD: Record<CharStage, [number, number, number, number]> = {
  // cy, rx, ry, shoulder half-width: babies are mostly head, adults a longer face and wider shoulders
  baby: [282, 112, 108, 120],
  child: [262, 100, 106, 150],
  teen: [250, 92, 112, 180],
  adult: [244, 90, 116, 196],
  middle: [246, 94, 116, 204],
  old: [250, 92, 112, 192],
};
export function geo(stage: CharStage): Geo {
  const [cy, rx, ry, shoulder] = HEAD[stage];
  const eyeY = cy + ry * (stage === 'baby' ? 0.12 : stage === 'child' ? 0.06 : -0.02);
  return { cx: PH_SIZE / 2, cy, rx, ry, eyeY, shoulder };
}
function anchorsAt(stage: CharStage): Record<Anchor, [number, number]> {
  const g = geo(stage);
  const { cx, cy, rx, ry, eyeY } = g;
  const p: Record<Anchor, [number, number]> = {
    crown: [cx, cy - ry],
    forehead: [cx, cy - ry * 0.55],
    browR: [cx - rx * 0.42, eyeY - ry * 0.2],
    browL: [cx + rx * 0.42, eyeY - ry * 0.2],
    eyeR: [cx - rx * 0.42, eyeY],
    eyeL: [cx + rx * 0.42, eyeY],
    bridge: [cx, eyeY],
    nose: [cx, cy + ry * 0.3],
    mouth: [cx, cy + ry * 0.56],
    mouthR: [cx - rx * 0.26, cy + ry * 0.56],
    mouthL: [cx + rx * 0.26, cy + ry * 0.56],
    cheekR: [cx - rx * 0.56, cy + ry * 0.3],
    cheekL: [cx + rx * 0.56, cy + ry * 0.3],
    chin: [cx, cy + ry],
    chinR: [cx - rx * 0.22, cy + ry * 0.86],
    chinL: [cx + rx * 0.22, cy + ry * 0.86],
    earR: [cx - rx, eyeY + ry * 0.15],
    earL: [cx + rx, eyeY + ry * 0.15],
    templeR: [cx - rx * 0.92, eyeY - ry * 0.06],
    templeL: [cx + rx * 0.92, eyeY - ry * 0.06],
    neck: [cx, cy + ry + 24],
    shoulderR: [cx - g.shoulder, 470],
    shoulderL: [cx + g.shoulder, 470],
  };
  return p;
}
const norm = (p: [number, number]): [number, number] => [Math.round((p[0] / PH_SIZE) * 1000) / 1000, Math.round((p[1] / PH_SIZE) * 1000) / 1000];

// ---------------------------------------------------------------- manifest

const opts = (gene: keyof typeof GENES) => GENES[gene].options as readonly (string | number)[];
const ALL = [...CHAR_STAGES];
const FROM_TEEN: CharStage[] = ['teen', 'adult', 'middle', 'old'];

function part(id: string, slot: PartSlot, fits: PartAsset['fits'], tint?: TintChannel[], stages: CharStage[] = ALL, catalog = 1): PartAsset {
  const p: PartAsset = { id, slot, catalog, fits, stages, files: Object.fromEntries(stages.map((s) => [s, `ph/${id}/${s}.svg`])), status: 'placeholder' };
  if (tint) p.tint = tint;
  return p;
}

/** The placeholder manifest. `withCatalog2` adds the lab's "catalog +1" parts (new eyes, hair and nose variants). */
export function placeholderManifest(o: { withCatalog2?: boolean } = {}): PartManifest {
  const parts: PartAsset[] = [part('back.frame.p1', 'back', {})];
  const genders = ['female', 'male'] as const;
  for (const tex of opts('hairTexture'))
    for (const g of genders) {
      parts.push(part(`hairBack.${tex}.${g[0]}.p1`, 'hairBack', { hairTexture: [tex], gender: [g] }, ['hair']));
      parts.push(part(`hairFront.${tex}.${g[0]}.p1`, 'hairFront', { hairTexture: [tex], gender: [g] }, ['hair']));
    }
  for (const [st, stages] of Object.entries(PH_HAIR_STYLES))
    for (const tex of opts('hairTexture')) {
      parts.push(part(`hairBack.${tex}.s-${st.slice(5)}.p1`, 'hairBack', { hairStyle: [st], hairTexture: [tex] }, ['hair'], stages));
      parts.push(part(`hairFront.${tex}.s-${st.slice(5)}.p1`, 'hairFront', { hairStyle: [st], hairTexture: [tex] }, ['hair'], stages));
    }
  for (const b of [0, 1, 2]) for (const g of genders) parts.push(part(`body.b${b}.${g[0]}.p1`, 'body', { frame: [b], gender: [g] }, ['skin']));
  for (const style of ['casual', 'smart', 'work', 'sport', 'traditional', 'baby']) parts.push(part(`outfit.${style}.p1`, 'outfit', {}, ['fabric'], style === 'baby' ? ['baby'] : ALL.filter((s) => s !== 'baby')));
  parts.push(part('neck.plain.p1', 'neck', {}, ['skin']));
  for (const f of opts('faceShape')) for (const j of opts('jaw')) parts.push(part(`head.${f}-${j}.p1`, 'head', { faceShape: [f], jaw: [j] }, ['skin']));
  for (const e of opts('ears')) parts.push(part(`ears.${e}.p1`, 'ears', { ears: [e] }, ['skin']));
  for (const e of opts('eyeShape')) parts.push(part(`eyes.${e}.p1`, 'eyes', { eyeShape: [e] }, ['skin', 'iris']));
  for (const b of opts('brow')) parts.push(part(`brows.${b}.p1`, 'brows', { brow: [b] }, ['hair']));
  for (const n of opts('nose')) parts.push(part(`nose.${n}.p1`, 'nose', { nose: [n] }, ['skin']));
  for (const m of opts('mouth')) parts.push(part(`mouth.${m}.p1`, 'mouth', { mouth: [m] }));
  parts.push(part('marks.freckles.p1', 'marks', { freckles: [1] }));
  parts.push(part('lines.plain.p1', 'lines', {}));
  for (const f of ['stubble', 'moustache', 'beard']) parts.push(part(`facialHair.${f}.p1`, 'facialHair', { facialHair: [f] }, ['hair'], FROM_TEEN));
  for (const s of ['round', 'rect']) parts.push(part(`glasses.${s}.p1`, 'glasses', {}, ['frame']));
  for (const h of ['headscarf', 'cap', 'wrap']) parts.push(part(`headwear.${h}.p1`, 'headwear', { headwear: [h] }, ['fabric']));
  if (o.withCatalog2) {
    parts.push(part('eyes.almond.p2', 'eyes', { eyeShape: ['almond'] }, ['skin', 'iris'], ALL, 2));
    parts.push(part('nose.straight.p2', 'nose', { nose: ['straight'] }, ['skin'], ALL, 2));
    for (const g of genders) parts.push(part(`hairFront.wavy.${g[0]}.p2`, 'hairFront', { hairTexture: ['wavy'], gender: [g] }, ['hair'], ALL, 2));
  }
  const anchorPoints: AnchorPoints = Object.fromEntries(CHAR_STAGES.map((s) => [s, Object.fromEntries(Object.entries(anchorsAt(s)).map(([k, v]) => [k, norm(v)]))]));
  return {
    schema: PART_MANIFEST_SCHEMA,
    catalog: o.withCatalog2 ? 2 : 1,
    canvas: { width: PH_SIZE, height: PH_SIZE, anchors: [...PH_ANCHORS] },
    parts,
    // extension: see manifest.ts
    ...({ anchorPoints } as object),
  } as PartManifest;
}

// ---------------------------------------------------------------- SVG

const INK = '#2a2a2a';
const FILL = '#c4c4c4';
const LIGHT = '#e6e6e6';
const st = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${PH_SIZE}" height="${PH_SIZE}" viewBox="0 0 ${PH_SIZE} ${PH_SIZE}">${body}</svg>`;
const f1 = (n: number) => n.toFixed(1);

/** Wavy edge along an arc (hair texture): amplitude and frequency by texture. */
function hairEdge(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, tex: string): string {
  const [amp, freq] = tex === 'coily' ? [9, 26] : tex === 'curly' ? [8, 16] : tex === 'wavy' ? [5, 8] : [0, 1];
  const n = 48;
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const k = 1 + (amp / rx) * Math.abs(Math.sin((a * freq) / 2));
    pts.push(`${f1(cx + Math.cos(a) * rx * k)},${f1(cy + Math.sin(a) * ry * k)}`);
  }
  return pts.join(' ');
}

function headPath(g: Geo, face: string, jaw: string): string {
  const rx = g.rx * (face === 'long' ? 0.93 : face === 'round' ? 1.04 : face === 'square' ? 1.02 : 1);
  const ry = g.ry * (face === 'long' ? 1.06 : face === 'round' ? 0.97 : 1);
  const k = face === 'square' ? 0.95 : face === 'round' ? 0.6 : 0.75;
  const jw = jaw === 'strong' ? 0.62 : jaw === 'soft' ? 0.42 : 0.26;
  const { cx, cy } = g;
  return `M${f1(cx - rx)},${f1(cy)} A${f1(rx)},${f1(ry)} 0 0 1 ${f1(cx + rx)},${f1(cy)} C${f1(cx + rx)},${f1(cy + ry * k)} ${f1(cx + rx * jw)},${f1(cy + ry)} ${f1(cx)},${f1(cy + ry)} C${f1(cx - rx * jw)},${f1(cy + ry)} ${f1(cx - rx)},${f1(cy + ry * k)} ${f1(cx - rx)},${f1(cy)} Z`;
}

function eyeShapes(stage: CharStage, shape: string, layer: 'part' | 'iris' | 'skin', v2: boolean): string {
  const g = geo(stage);
  const w = g.rx * 0.3;
  const h = w * (shape === 'monolid' ? 0.38 : shape === 'round' ? 0.72 : shape === 'hooded' ? 0.45 : 0.55);
  const tilt = shape === 'downturned' ? 8 : shape === 'almond' ? -5 : 0;
  let out = '';
  for (const side of [-1, 1]) {
    const x = g.cx + side * g.rx * 0.42;
    const y = g.eyeY;
    const rot = `rotate(${side * tilt} ${f1(x)} ${f1(y)})`;
    const lid = `<path d="M${f1(x - w)},${f1(y - h * 0.2)} Q${f1(x)},${f1(y - h * (shape === 'hooded' ? 1.9 : 1.6))} ${f1(x + w)},${f1(y - h * 0.2)} Q${f1(x)},${f1(y - h * 1.1)} ${f1(x - w)},${f1(y - h * 0.2)} Z" transform="${rot}"`;
    const ir = h * 0.8;
    if (layer === 'skin') out += `${lid} fill="#fff"/>`;
    else if (layer === 'iris') out += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(ir)}" fill="#fff"/>`;
    else {
      out += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w)}" ry="${f1(h)}" fill="#f4f4f4" ${st} transform="${rot}"/>`;
      out += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(ir)}" fill="${FILL}" stroke="${INK}" stroke-width="2"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(ir * 0.4)}" fill="${INK}"/>`;
      out += `${lid} fill="${LIGHT}" stroke="${INK}" stroke-width="2"/>`;
      if (v2) out += `<path d="M${f1(x - w * 1.1)},${f1(y - h * 1.4)} l${f1(w * 0.3)},${f1(h * 0.6)}" stroke="${INK}" stroke-width="3"/>`;
    }
  }
  return out;
}

/** The SVG text of a placeholder file or mask. */
export function placeholderSvg(file: string): string {
  const m = /^ph\/([^/]+)\/(baby|child|teen|adult|middle|old)(?:\.(skin|hair|iris|fabric|frame))?\.svg$/.exec(file);
  if (!m) throw new Error(`not a placeholder file: ${file}`);
  const [, id, stage, mask] = m as unknown as [string, string, CharStage, TintChannel | undefined];
  const g = geo(stage);
  const A = anchorsAt(stage);
  const [slot, v, sub, cat] = id.split('.');
  const v2 = cat === 'p2';
  const { cx, cy, rx, ry, eyeY } = g;
  const dash = `stroke-dasharray="10 6"`;
  switch (slot) {
    case 'back':
      return svg(
        `<defs><pattern id="h" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="24" height="24" fill="#d8d8d8"/><line x1="0" y1="0" x2="0" y2="24" stroke="#bdbdbd" stroke-width="8"/></pattern></defs>` +
          `<rect x="4" y="4" width="${PH_SIZE - 8}" height="${PH_SIZE - 8}" fill="url(#h)" stroke="${INK}" stroke-width="4" ${dash}/>` +
          `<text x="16" y="34" font-family="monospace" font-size="20" font-weight="bold" fill="${INK}">PLACEHOLDER</text>` +
          `<text x="16" y="${PH_SIZE - 16}" font-family="monospace" font-size="14" fill="${INK}">engineering art · ${stage}</text>`,
      );
    case 'hairBack': {
      const fam = sub.startsWith('s-') ? sub.slice(2) : sub === 'f' ? 'long' : 'short';
      const top = hairEdge(cx, cy, rx * 1.12, ry * 1.1, Math.PI, Math.PI * 2, v);
      const down = fam === 'long' ? cy + ry * 1.5 : fam === 'child' ? cy + ry * 0.7 : fam === 'baby' ? cy - ry * 0.2 : cy + ry * 0.2;
      const bun = fam === 'bun' ? `<circle cx="${f1(cx)}" cy="${f1(cy - ry * 1.15)}" r="${f1(rx * 0.36)}" fill="${FILL}" ${st}/>` : '';
      return svg(`${bun}<polygon points="${f1(cx - rx * 1.12)},${f1(down)} ${top} ${f1(cx + rx * 1.12)},${f1(down)}" fill="${FILL}" ${st} ${dash}/>`);
    }
    case 'hairFront': {
      const fam = sub.startsWith('s-') ? sub.slice(2) : sub === 'f' ? 'long' : 'short';
      const baby = fam === 'baby' || stage === 'baby';
      const top = hairEdge(cx, cy, rx * 1.06, ry * 1.06, Math.PI * 1.02, Math.PI * 1.98, v);
      const fringeY = cy - ry * (baby ? 0.75 : fam === 'short' || fam === 'bun' ? 0.62 : 0.4);
      const side = fam === 'long' || fam === 'child' ? cy + ry * 0.3 : eyeY - ry * 0.1;
      const body = `<polygon points="${f1(cx - rx * 1.04)},${f1(side)} ${top} ${f1(cx + rx * 1.04)},${f1(side)} ${f1(cx + rx * 0.8)},${f1(fringeY)} ${f1(cx)},${f1(fringeY + 12)} ${f1(cx - rx * 0.8)},${f1(fringeY)}" fill="${FILL}" ${st}/>`;
      const mark = v2 ? `<circle cx="${f1(cx)}" cy="${f1(cy - ry * 0.85)}" r="10" fill="${LIGHT}" ${st}/>` : '';
      return svg(baby ? `<g opacity="0.85">${body}</g>${mark}` : body + mark);
    }
    case 'body': {
      const b = Number(v.slice(1));
      const w = g.shoulder * (0.88 + b * 0.1);
      return svg(`<path d="M${f1(cx - w)},${PH_SIZE} C${f1(cx - w)},${f1(A.neck[1] + 60)} ${f1(cx - w * 0.5)},${f1(A.neck[1] + 20)} ${f1(cx)},${f1(A.neck[1] + 18)} C${f1(cx + w * 0.5)},${f1(A.neck[1] + 20)} ${f1(cx + w)},${f1(A.neck[1] + 60)} ${f1(cx + w)},${PH_SIZE} Z" fill="${FILL}" ${st}/>`);
    }
    case 'outfit': {
      const w = g.shoulder * 0.98;
      const y0 = A.neck[1] + 34;
      const notch = v === 'smart' ? `<path d="M${f1(cx - 30)},${f1(y0)} L${f1(cx)},${f1(y0 + 60)} L${f1(cx + 30)},${f1(y0)}" fill="${LIGHT}" ${st}/>` : v === 'work' ? `<rect x="${f1(cx - 40)}" y="${f1(y0 + 40)}" width="80" height="40" fill="none" ${st}/>` : v === 'sport' ? `<line x1="${f1(cx - w * 0.7)}" y1="${f1(y0 + 50)}" x2="${f1(cx + w * 0.7)}" y2="${f1(y0 + 50)}" ${st} stroke-width="8"/>` : v === 'traditional' ? `<path d="M${f1(cx - w * 0.6)},${f1(y0 + 20)} L${f1(cx)},${PH_SIZE} L${f1(cx + w * 0.6)},${f1(y0 + 20)}" fill="none" ${st}/>` : '';
      return svg(`<path d="M${f1(cx - w)},${PH_SIZE} C${f1(cx - w)},${f1(y0 + 50)} ${f1(cx - w * 0.6)},${f1(y0)} ${f1(cx - 26)},${f1(y0 - 6)} L${f1(cx)},${f1(y0 + 20)} L${f1(cx + 26)},${f1(y0 - 6)} C${f1(cx + w * 0.6)},${f1(y0)} ${f1(cx + w)},${f1(y0 + 50)} ${f1(cx + w)},${PH_SIZE} Z" fill="${FILL}" ${st}/>${notch}<text x="${f1(cx + w * 0.35)}" y="${PH_SIZE - 14}" font-family="monospace" font-size="14" fill="${INK}">${v}</text>`);
    }
    case 'neck':
      return svg(`<rect x="${f1(cx - rx * 0.36)}" y="${f1(cy + ry * 0.5)}" width="${f1(rx * 0.72)}" height="${f1(A.neck[1] - cy - ry * 0.5 + 40)}" fill="${FILL}" ${st}/>`);
    case 'head': {
      const [face, jaw] = v.split('-');
      return svg(`<path d="${headPath(g, face, jaw)}" fill="${FILL}" ${st}/>`);
    }
    case 'ears': {
      const s = v === 'protruding' ? 1.3 : v === 'free' ? 1 : 0.85;
      const er = ry * 0.16 * s;
      const out = v === 'protruding' ? 8 : 0;
      return svg([-1, 1].map((d) => `<ellipse cx="${f1(cx + d * (rx + out))}" cy="${f1(A.earR[1])}" rx="${f1(er * 0.6)}" ry="${f1(er)}" fill="${FILL}" ${st}/>`).join(''));
    }
    case 'eyes':
      return svg(eyeShapes(stage, v, mask === 'iris' ? 'iris' : mask === 'skin' ? 'skin' : 'part', v2));
    case 'brows': {
      const t = v === 'thick' ? 10 : v === 'thin' ? 3 : 6;
      const arch = v === 'arched' ? 14 : v === 'straight' ? 0 : 5;
      const w = rx * 0.32;
      return svg(([A.browR, A.browL] as [number, number][]).map(([x, y]) => `<path d="M${f1(x - w)},${f1(y + 4)} Q${f1(x)},${f1(y - arch)} ${f1(x + w)},${f1(y + 4)}" fill="none" stroke="${FILL}" stroke-width="${t + 3}" stroke-linecap="round"/><path d="M${f1(x - w)},${f1(y + 4)} Q${f1(x)},${f1(y - arch)} ${f1(x + w)},${f1(y + 4)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`).join(''));
    }
    case 'nose': {
      const [x, y] = A.nose;
      const w = rx * (v === 'wide' ? 0.24 : v === 'narrow' ? 0.12 : v === 'button' ? 0.14 : 0.17);
      const top = eyeY + (v === 'button' ? ry * 0.15 : 6);
      const hook = v === 'aquiline' ? `Q${f1(x + w * 1.2)},${f1((top + y) / 2)} ` : '';
      const star = v2 ? `<rect x="${f1(x - 6)}" y="${f1(y + 6)}" width="12" height="12" fill="${LIGHT}" ${st}/>` : '';
      return svg(`<path d="M${f1(x)},${f1(top)} ${hook}L${f1(x + w)},${f1(y)} L${f1(x - w)},${f1(y)} Z" fill="${FILL}" ${st}/>${star}`);
    }
    case 'mouth': {
      const [x, y] = A.mouth;
      const w = rx * (v === 'wide' ? 0.36 : v === 'full' ? 0.28 : v === 'thin' ? 0.24 : 0.26);
      const h = v === 'full' ? 12 : v === 'thin' ? 4 : 8;
      return svg(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w)}" ry="${f1(h)}" fill="#9a9a9a" ${st}/><line x1="${f1(x - w)}" y1="${f1(y)}" x2="${f1(x + w)}" y2="${f1(y)}" stroke="${INK}" stroke-width="2"/>`);
    }
    case 'marks': {
      let dots = '';
      for (const [x, y] of [A.cheekR, A.cheekL]) for (let i = 0; i < 7; i++) dots += `<circle cx="${f1(x + Math.cos(i * 2.4) * 16 * (i % 3 + 1) * 0.5)}" cy="${f1(y + Math.sin(i * 2.4) * 10 * (i % 2 + 1) * 0.5)}" r="2.5" fill="#6a6a6a"/>`;
      return svg(dots);
    }
    case 'lines': {
      const ln = (d: string) => `<path d="${d}" fill="none" stroke="#3a3a3a" stroke-width="2.5" stroke-linecap="round"/>`;
      const fh = A.forehead;
      return svg(
        ln(`M${f1(fh[0] - rx * 0.4)},${f1(fh[1])} Q${f1(fh[0])},${f1(fh[1] - 6)} ${f1(fh[0] + rx * 0.4)},${f1(fh[1])}`) +
          ln(`M${f1(fh[0] - rx * 0.3)},${f1(fh[1] + 14)} Q${f1(fh[0])},${f1(fh[1] + 8)} ${f1(fh[0] + rx * 0.3)},${f1(fh[1] + 14)}`) +
          [-1, 1].map((d) => ln(`M${f1(cx + d * rx * 0.2)},${f1(A.nose[1] - 4)} Q${f1(cx + d * rx * 0.34)},${f1(A.mouth[1] - 10)} ${f1(cx + d * rx * 0.3)},${f1(A.mouth[1] + 12)}`) + ln(`M${f1(cx + d * rx * 0.62)},${f1(eyeY)} l${f1(d * 14)},-6 M${f1(cx + d * rx * 0.62)},${f1(eyeY + 6)} l${f1(d * 14)},4`)).join(''),
      );
    }
    case 'facialHair': {
      const mo = `<path d="M${f1(cx - rx * 0.3)},${f1(A.mouth[1] - 6)} Q${f1(cx)},${f1(A.nose[1] + 4)} ${f1(cx + rx * 0.3)},${f1(A.mouth[1] - 6)} Q${f1(cx)},${f1(A.mouth[1] - 14)} ${f1(cx - rx * 0.3)},${f1(A.mouth[1] - 6)} Z" fill="${FILL}" ${st}/>`;
      if (v === 'moustache') return svg(mo);
      const jaw = `M${f1(cx - rx * 0.95)},${f1(eyeY + ry * 0.2)} C${f1(cx - rx * 0.9)},${f1(cy + ry * 1.05)} ${f1(cx + rx * 0.9)},${f1(cy + ry * 1.05)} ${f1(cx + rx * 0.95)},${f1(eyeY + ry * 0.2)} L${f1(cx + rx * 0.7)},${f1(eyeY + ry * 0.3)} C${f1(cx + rx * 0.6)},${f1(cy + ry * 0.75)} ${f1(cx - rx * 0.6)},${f1(cy + ry * 0.75)} ${f1(cx - rx * 0.7)},${f1(eyeY + ry * 0.3)} Z`;
      if (v === 'stubble') return svg(`<path d="${jaw}" fill="${FILL}" opacity="0.45" stroke="${INK}" stroke-width="1.5" ${dash}/>`);
      return svg(`<path d="${jaw}" fill="${FILL}" ${st}/>${mo}`);
    }
    case 'glasses': {
      const w = rx * 0.3;
      const lens = ([x, y]: [number, number]) => (v === 'round' ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(w)}"` : `<rect x="${f1(x - w * 1.1)}" y="${f1(y - w * 0.7)}" width="${f1(w * 2.2)}" height="${f1(w * 1.4)}" rx="4"`) + ` fill="#ffffff22" stroke="${FILL}" stroke-width="7"/>`;
      return svg(lens(A.eyeR) + lens(A.eyeL) + `<line x1="${f1(A.eyeR[0] + w)}" y1="${f1(eyeY)}" x2="${f1(A.eyeL[0] - w)}" y2="${f1(eyeY)}" stroke="${FILL}" stroke-width="6"/>` + `<line x1="${f1(A.eyeR[0] - w)}" y1="${f1(eyeY)}" x2="${f1(A.templeR[0])}" y2="${f1(eyeY - 4)}" stroke="${FILL}" stroke-width="5"/><line x1="${f1(A.eyeL[0] + w)}" y1="${f1(eyeY)}" x2="${f1(A.templeL[0])}" y2="${f1(eyeY - 4)}" stroke="${FILL}" stroke-width="5"/>`);
    }
    case 'headwear': {
      if (v === 'cap') return svg(`<path d="M${f1(cx - rx * 1.05)},${f1(cy - ry * 0.35)} A${f1(rx * 1.05)},${f1(ry * 0.75)} 0 0 1 ${f1(cx + rx * 1.05)},${f1(cy - ry * 0.35)} Z" fill="${FILL}" ${st}/><path d="M${f1(cx - rx * 1.05)},${f1(cy - ry * 0.35)} L${f1(cx - rx * 1.6)},${f1(cy - ry * 0.25)} L${f1(cx - rx * 0.6)},${f1(cy - ry * 0.3)} Z" fill="${LIGHT}" ${st}/>`);
      if (v === 'wrap') return svg(`<path d="M${f1(cx - rx * 1.08)},${f1(cy - ry * 0.3)} C${f1(cx - rx * 1.2)},${f1(cy - ry * 1.9)} ${f1(cx + rx * 1.2)},${f1(cy - ry * 1.9)} ${f1(cx + rx * 1.08)},${f1(cy - ry * 0.3)} Z" fill="${FILL}" ${st}/>`);
      return svg(`<path d="M${f1(cx - rx * 1.15)},${f1(cy + ry * 1.25)} C${f1(cx - rx * 1.25)},${f1(cy - ry * 1.4)} ${f1(cx + rx * 1.25)},${f1(cy - ry * 1.4)} ${f1(cx + rx * 1.15)},${f1(cy + ry * 1.25)} L${f1(cx + rx * 0.8)},${f1(cy + ry * 1.05)} C${f1(cx + rx * 0.95)},${f1(cy - ry * 0.75)} ${f1(cx - rx * 0.95)},${f1(cy - ry * 0.75)} ${f1(cx - rx * 0.8)},${f1(cy + ry * 1.05)} Z" fill="${FILL}" ${st}/>`);
    }
  }
  throw new Error(`no placeholder drawing for ${id}`);
}

/** A data: URL for a placeholder file (RenderOptions.urlOf). */
export const placeholderUrl = (file: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(placeholderSvg(file));
