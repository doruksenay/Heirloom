/**
 * The family story card (Doruk, 2026-12-14): a 9:16 picture, readable on a phone, of one family-loan story. The first
 * generation's decision and what the heir lived, in two sentences, with the family's own portraits, the family name,
 * the generations and a link to the free web alpha. Same palette and fonts as the life card (shareCard.ts). Like that
 * card, it knows no language: every string comes in translated (familyStoryShare.ts).
 */
import { AMBER, BODY, CORAL, CREAM, DEEP, DISPLAY, MUTED, NIGHT, TEAL, roundRect, stars, wrapText, type Ctx2D } from './shareCard';

export const STORY_W = 1080;
export const STORY_H = 1920;

export interface StoryPortrait {
  name: string;
  /** "1. kuşak", "Teyze". */
  label: string;
  initials: string;
  /** The painted portrait, drawn in the circle; initials when missing. */
  image?: CanvasImageSource | null;
  /** The heir's ring is warm; the others are quiet. */
  accent?: boolean;
}

export interface FamilyStoryCardData {
  eyebrow: string;
  title: string;
  sub: string;
  /** Left: the first generation, middle: the aunt or uncle (smaller), right: the heir. */
  first: StoryPortrait;
  kin: StoryPortrait;
  heir: StoryPortrait;
  /** The two sentences, each with its small heading ("1. KUŞAK · NUR"). */
  blocks: { label: string; text: string }[];
  tag: string;
  facts: string[];
  cta: string;
  link: string;
  footer: string;
  /** For capitals: Turkish needs its own (i → İ). */
  locale: 'en' | 'tr';
}

export type StoryCtx = Ctx2D & Pick<CanvasRenderingContext2D, 'clip' | 'drawImage'>;

function portrait(g: StoryCtx, cx: number, cy: number, r: number, p: StoryPortrait) {
  // ring
  const ring = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ring.addColorStop(0, p.accent ? CORAL : 'rgba(255, 244, 236, 0.75)');
  ring.addColorStop(1, p.accent ? AMBER : 'rgba(255, 244, 236, 0.35)');
  g.fillStyle = ring;
  g.beginPath();
  g.arc(cx, cy, r + 8, 0, Math.PI * 2);
  g.fill();
  // the halo behind the head (the in-game .portrait circle)
  const halo = g.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
  halo.addColorStop(0, '#3A2F7A');
  halo.addColorStop(1, '#221A57');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  if (p.image) {
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();
    g.drawImage(p.image, cx - r, cy - r, r * 2, r * 2);
    g.restore();
  } else {
    g.fillStyle = CREAM;
    g.font = `800 ${Math.round(r * 0.7)}px ${DISPLAY}`;
    g.textAlign = 'center';
    g.fillText(p.initials.slice(0, 2), cx, cy + r * 0.25);
  }
}

function caption(g: StoryCtx, cx: number, y: number, maxW: number, p: StoryPortrait, big: boolean, up: (s: string) => string) {
  const fit = (font: string) => (s: string) => {
    g.font = font;
    return g.measureText(s).width;
  };
  g.textAlign = 'center';
  const nf = `800 ${big ? 46 : 38}px ${DISPLAY}`;
  g.font = nf;
  g.fillStyle = CREAM;
  g.fillText(wrapText(fit(nf), p.name, maxW, 1)[0] ?? '', cx, y);
  const lf = `700 ${big ? 30 : 28}px ${BODY}`;
  g.font = lf;
  g.fillStyle = p.accent ? CORAL : MUTED;
  g.fillText(wrapText(fit(lf), up(p.label), maxW, 1)[0] ?? '', cx, y + (big ? 46 : 40));
}

/** Draws the whole card on a STORY_W × STORY_H canvas. */
export function drawFamilyStoryCard(g: StoryCtx, d: FamilyStoryCardData): void {
  const W = STORY_W;
  const H = STORY_H;
  const PAD = 84;
  const fit = (font: string) => (s: string) => {
    g.font = font;
    return g.measureText(s).width;
  };
  const up = (s: string) => s.toLocaleUpperCase(d.locale === 'tr' ? 'tr-TR' : 'en-US');

  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, NIGHT);
  bg.addColorStop(1, DEEP);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.82, 160, 10, W * 0.82, 160, 760);
  glow.addColorStop(0, 'rgba(255, 107, 139, 0.32)');
  glow.addColorStop(1, 'rgba(255, 107, 139, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  stars(g, W, Math.round(H * 0.6));
  g.textBaseline = 'alphabetic';

  // eyebrow, family name, generations
  g.textAlign = 'left';
  g.font = `700 32px ${BODY}`;
  g.fillStyle = CORAL;
  g.fillText(wrapText(fit(`700 32px ${BODY}`), up(d.eyebrow), W - PAD * 2, 1)[0] ?? '', PAD, 140);
  const tf = `800 92px ${DISPLAY}`;
  const titleLines = wrapText(fit(tf), d.title, W - PAD * 2, 2);
  g.font = tf;
  g.fillStyle = CREAM;
  titleLines.forEach((l, i) => g.fillText(l, PAD, 242 + i * 96));
  let y = 242 + (titleLines.length - 1) * 96 + 62;
  g.font = `500 36px ${BODY}`;
  g.fillStyle = MUTED;
  g.fillText(wrapText(fit(`500 36px ${BODY}`), d.sub, W - PAD * 2, 1)[0] ?? '', PAD, y);

  // the three portraits: first generation, the aunt or uncle between them, the heir
  const R = 140;
  const r = 92;
  const cy = y + 70 + R;
  const lx = PAD + R + 4;
  const rx = W - PAD - R - 4;
  // the thread of the story, behind the portraits
  g.strokeStyle = 'rgba(255, 244, 236, 0.28)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(lx, cy);
  g.lineTo(rx, cy);
  g.stroke();
  portrait(g, lx, cy, R, d.first);
  portrait(g, rx, cy, R, d.heir);
  portrait(g, W / 2, cy + 20, r, d.kin);
  caption(g, lx, cy + R + 66, R * 2 + 30, d.first, true, up);
  caption(g, rx, cy + R + 66, R * 2 + 30, d.heir, true, up);
  caption(g, W / 2, cy + 20 + r + 58, r * 2 + 40, d.kin, false, up);
  y = cy + R + 66 + 46 + 64;

  // the two sentences; the size steps down until both fit above the footer
  const bottom = H - 330;
  const tagH = 66;
  const factH = d.facts.length * 48;
  let size = 46;
  let lines: string[][] = [];
  const boxH = (n: number, s: number) => 64 + n * Math.round(s * 1.3) + 34;
  for (; size >= 34; size -= 2) {
    const bf = `600 ${size}px ${BODY}`;
    lines = d.blocks.map((b) => wrapText(fit(bf), b.text, W - PAD * 2 - 80, 6));
    const total = lines.reduce((a, l) => a + boxH(l.length, size) + 26, 0) + tagH + 30 + factH;
    if (y + total <= bottom) break;
  }
  const lh = Math.round(size * 1.3);
  d.blocks.forEach((b, i) => {
    const h = boxH(lines[i].length, size);
    g.fillStyle = 'rgba(255, 255, 255, 0.06)';
    roundRect(g, PAD, y, W - PAD * 2, h, 30);
    g.fill();
    g.fillStyle = i === 0 ? 'rgba(255, 244, 236, 0.55)' : TEAL;
    g.fillRect(PAD, y + 24, 6, h - 48);
    g.textAlign = 'left';
    g.font = `800 26px ${BODY}`;
    g.fillStyle = i === 0 ? MUTED : TEAL;
    g.fillText(wrapText(fit(`800 26px ${BODY}`), up(b.label), W - PAD * 2 - 80, 1)[0] ?? '', PAD + 40, y + 52);
    g.font = `600 ${size}px ${BODY}`;
    g.fillStyle = CREAM;
    lines[i].forEach((l, k) => g.fillText(l, PAD + 40, y + 64 + lh * (k + 1) - Math.round(size * 0.25)));
    y += h + 26;
  });

  // the ending, as a tag, and the facts behind it
  const tagFont = `800 32px ${BODY}`;
  const tag = wrapText(fit(tagFont), d.tag, W - PAD * 2 - 80, 1)[0] ?? '';
  const tw = fit(tagFont)(tag) + 68;
  g.fillStyle = 'rgba(255, 179, 71, 0.18)';
  roundRect(g, PAD, y, tw, tagH, tagH / 2);
  g.fill();
  g.font = tagFont;
  g.fillStyle = AMBER;
  g.textAlign = 'left';
  g.fillText(tag, PAD + 34, y + 44);
  y += tagH + 52;
  g.font = `500 34px ${BODY}`;
  g.fillStyle = CREAM;
  for (const f of d.facts) {
    if (y > bottom + 20) break;
    g.fillText(wrapText(fit(`500 34px ${BODY}`), f, W - PAD * 2, 1)[0] ?? '', PAD, y);
    y += 48;
  }

  // the way in: the free web alpha
  const by = H - 290;
  g.fillStyle = 'rgba(0, 229, 209, 0.10)';
  roundRect(g, PAD, by, W - PAD * 2, 150, 30);
  g.fill();
  g.textAlign = 'center';
  g.font = `700 34px ${BODY}`;
  g.fillStyle = CREAM;
  g.fillText(wrapText(fit(`700 34px ${BODY}`), d.cta, W - PAD * 2 - 60, 1)[0] ?? '', W / 2, by + 58);
  g.font = `800 44px ${DISPLAY}`;
  g.fillStyle = TEAL;
  g.fillText(wrapText(fit(`800 44px ${DISPLAY}`), d.link, W - PAD * 2 - 60, 1)[0] ?? '', W / 2, by + 116);

  g.font = `800 44px ${DISPLAY}`;
  g.fillStyle = CREAM;
  g.textAlign = 'right';
  g.fillText('Heirloom', W - PAD, H - 70);
  g.font = `500 28px ${BODY}`;
  g.fillStyle = MUTED;
  g.textAlign = 'left';
  g.fillText(d.footer, PAD, H - 70);
}

/** Renders the card to a PNG. Null where there is no canvas. */
export async function renderFamilyStoryCard(d: FamilyStoryCardData): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    await Promise.all([document.fonts?.load(`800 92px ${DISPLAY}`), document.fonts?.load(`600 46px ${BODY}`), document.fonts?.load(`500 34px ${BODY}`)]);
  } catch {
    /* fallback fonts */
  }
  const canvas = document.createElement('canvas');
  canvas.width = STORY_W;
  canvas.height = STORY_H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  drawFamilyStoryCard(g, d);
  return new Promise((res) => canvas.toBlob((b) => res(b), 'image/png'));
}
