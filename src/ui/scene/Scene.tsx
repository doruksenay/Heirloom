import type { CameraProfile } from './camera';
import { project, squash } from './camera';
import type { AssetSpec, Owned, Placement, RoomSpec } from './types';
import MAN from './manifest.json';
/** Genel oda renderer'ı: oda dosyası (rooms/*.json) + asset manifest'i -> SVG. Oda başına kod yazılmaz. */
import { sceneUrl } from './assets';
const M = MAN as unknown as Record<string, AssetSpec & { feet?: [number, number][] }>;

type Box = { p: Placement; a: AssetSpec & { feet?: [number, number][] }; L: number; T: number; w: number; h: number; z: number; cx: number };
/** yerleşimi çöz: temas noktası (anchor) zemindeki (x,z)'ye oturur; ölçek o derinlikten gelir */
/** sahip olunan eşyaya göre yerleşimi seç: boş slot -> gizle, alternatif -> kendi asset'i ve konumu.
 *  Sahne varyantı olmayan bir eşya sahiplenilmişse sessizce gizlenir (fallback); envanterde yine görünür. */
export function resolve(room: RoomSpec, owned?: Owned): Placement[] {
  if (!owned) return room.items.filter(p => !p.showIf);
  const out: Placement[] = [];
  for (const p of room.items) {
    if (p.showIf) { const h = owned[p.showIf.slot]; const vis = p.showIf.not ? h !== p.showIf.not : !h; if (!vis) continue; }
    if (!p.slot) { out.push(p); continue; }
    const have = owned[p.slot]; if (!have) continue;
    const alt = p.alts?.[have]; if (!alt) continue;
    out.push(typeof alt === 'string' ? { ...p, asset: alt } : { ...p, asset: alt.asset, x: alt.x ?? p.x, z: alt.z ?? p.z });
  }
  return out;
}
export function layout(room: RoomSpec, owned?: Owned): Box[] {
  const c = room.camera; const out: Record<string, Box> = {};
  for (const p of resolve(room, owned)) {
    const a = M[p.asset]; if (!a) { console.warn('eksik asset', p.asset); continue; }
    if (p.h != null) { // duvar eşyası: arka duvarda, alt kenarı yerden h cm
      const w = a.cmW * c.s0, h = w * a.px[1] / a.px[0]; const x = c.vpX + (p.x ?? 0) * c.s0; const y = c.backY - p.h * c.s0;
      out[p.id] = { p, a, L: x - w / 2, T: y - h, w, h, z: -1, cx: p.x ?? 0 }; continue;
    }
    const z = p.z ?? 0; const pr = project(c, p.x ?? 0, z); const w = a.cmW * pr.s, h = w * a.px[1] / a.px[0];
    let L = pr.x - a.anchor[0] * w; const T = pr.y - a.anchor[1] * h;
    const r = p.beside && out[p.beside.ref]; const e = r && r.a.edges?.[p.beside!.edge];
    if (r && e != null) L = r.L + e * r.w + (p.beside!.gap ?? 0);
    out[p.id] = { p, a, L, T, w, h, z, cx: (L + w / 2 - c.vpX) / pr.s };
  }
  return Object.values(out);
}
const order = (b: Box[]) => [...b].sort((p, q) => p.z - q.z);

export function Scene({ room, w = 1024, debug = false, tag = 's', owned }: { room: RoomSpec; w?: number; debug?: boolean; tag?: string; owned?: Owned }) {
  const c = room.camera; const id = tag + w; const boxes = order(layout(room, owned));
  const floor = room.floor.filter(f => !owned || !f.slot || owned[f.slot]);
  const vb = c.viewBox ?? [0, 0, 1024, 572];
  const behind = (b: Box) => b.p.clipY != null;
  const wallItems = boxes.filter(b => b.z < 0 && !behind(b)), floorItems = boxes.filter(b => b.z >= 0 || behind(b));
  const glows = floorItems.filter(b => b.a.glow);
  return <svg viewBox={vb.join(' ')} width={w} style="display:block">
    <defs>
      <filter id="soft" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="tiny" x="-100%" y="-200%" width="300%" height="500%"><feGaussianBlur stdDeviation="2" /></filter>
      <filter id="tiny4" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4" /></filter>
      <filter id="wall" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      <filter id={`grain${id}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" /><feColorMatrix type="saturate" values="0" /></filter>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFC56E" stop-opacity="0.6" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient>
      <radialGradient id="vig" cx="0.48" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#1a0b1e" stop-opacity="0" /><stop offset="1" stop-color="#1a0b1e" stop-opacity="0.45" /></radialGradient>
      <linearGradient id="win" x1="1" y1="0" x2="0" y2="0.4"><stop offset="0" stop-color="#FF9E6E" stop-opacity="0.35" /><stop offset="1" stop-color="#FF9E6E" stop-opacity="0" /></linearGradient>
    </defs>
    <image href={sceneUrl(room.shell)} width="1024" height="572" />
    {/* 1 duvar eşyaları */}
    {wallItems.map(b => <g>
      <rect x={b.L + 4} y={b.T + 6} width={b.w} height={b.h} fill="#1a0b1e" opacity={0.28} filter="url(#tiny4)" />
      <image href={sceneUrl(b.a.img)} x={b.L} y={b.T} width={b.w} height={b.h} /></g>)}
    {/* 2 zemin katmanları (kameraya çarpıtılmış) */}
    {floor.map(f => <image href={sceneUrl(f.img)} width="1024" height="572" opacity={f.opacity ?? 1} />)}
    {/* 3 eşyalar, temas derinliğine göre */}
    {floorItems.map(b => <g>{behind(b) ? <g><clipPath id={`cl${id}${b.p.id}`}><rect width="1024" height={b.p.clipY} /></clipPath>
      <image href={sceneUrl(b.a.img)} x={b.L} y={b.T} width={b.w} height={b.h} clip-path={`url(#cl${id}${b.p.id})`} /></g>
      : <>{shadows(c, b)}<image href={sceneUrl(b.a.img)} x={b.L} y={b.T} width={b.w} height={b.h} /></>}
      {(b.p.ties ?? []).map(([x, y, w]) => <g>
        <ellipse cx={x + 1} cy={y + 2} rx={w / 2 + 1} ry={3.2} fill="none" stroke="#1a0b1e" stroke-opacity="0.35" stroke-width="3" filter="url(#tiny)" />
        <ellipse cx={x} cy={y} rx={w / 2 + 0.5} ry={2.6} fill="none" stroke="#C9A77A" stroke-width="2.6" />
        <ellipse cx={x} cy={y + 4} rx={w / 2 + 0.5} ry={2.6} fill="none" stroke="#B08B5E" stroke-width="2.2" /></g>)}</g>)}
    {/* 4 ışık */}
    {room.window && <polygon points={room.window} fill="url(#win)" style="mix-blend-mode:soft-light" />}
    {glows.map(b => { const g = b.a.glow!; const gx = b.L + g.u * b.w, gy = b.T + g.v * b.h; return <g>
      <ellipse cx={gx} cy={gy} rx={g.r} ry={g.r * 0.92} fill="url(#lglow)" style="mix-blend-mode:screen" />
      <ellipse cx={gx} cy={gy + 40} rx={g.r * 2} ry={g.r * 1.6} fill="url(#lglow)" opacity={0.35} style="mix-blend-mode:soft-light" /></g>; })}
    <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill="url(#vig)" style="mix-blend-mode:multiply" />
    <rect width="1024" height="572" filter={`url(#grain${id})`} opacity={0.06} style="mix-blend-mode:overlay" />
    {debug && <Debug c={c} boxes={boxes} room={room} />}
  </svg>;
}

/** temas gölgesi: footprint'in zemin izdüşümü (basık elips) + her ayağın altında küçük leke */
function shadows(c: CameraProfile, b: Box) {
  const fp = b.a.footprint; const o = b.a.shadow?.o ?? 0.5; const els = [];
  if (fp) {
    const zc = b.z - fp[1] / 2; const pr = project(c, b.cx, zc);
    const rx = fp[0] / 2 * pr.s * 1.02, ry = Math.max(4, fp[1] / 2 * pr.s * squash(c, zc));
    els.push(<ellipse cx={pr.x + 3} cy={pr.y} rx={rx} ry={ry} fill="#1a0b1e" opacity={o * 0.8} filter="url(#soft)" />);
  }
  const fk = (b.a.shadow as { feet?: number } | undefined)?.feet ?? 1;
  for (const [u, v] of b.a.feet ?? []) els.push(<ellipse cx={b.L + u * b.w + 1} cy={b.T + v * b.h - 1} rx={Math.max(4, b.w * 0.025) * fk} ry={2.2 * fk} fill="#12060f" opacity={Math.min(0.85, 0.6 * fk)} filter="url(#tiny)" />);
  if (!b.a.feet?.length) els.push(<ellipse cx={b.L + b.w / 2 + 3} cy={b.T + b.h - 4} rx={b.w * 0.49} ry={Math.max(4, b.h * 0.03)} fill="#1a0b1e" opacity={o} filter="url(#soft)" />);
  return els;
}

/** DEV OVERLAY: zemin ızgarası (50 cm), footprint'ler, temas/ayak noktaları, çizim sırası, kadraj */
function Debug({ c, boxes, room }: { c: CameraProfile; boxes: Box[]; room: RoomSpec }) {
  const lines = [];
  for (let x = -300; x <= 300; x += 50) { const a = project(c, x, 0), b = project(c, x, 300); lines.push(<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />); }
  for (let z = 0; z <= 300; z += 50) { const a = project(c, -300, z), b = project(c, 300, z); lines.push(<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />); }
  const vb = c.viewBox ?? [0, 0, 1024, 572];
  return <g style="pointer-events:none" font-family="monospace" font-size="11">
    <g stroke="#00E5D1" stroke-opacity="0.45" stroke-width="0.8">{lines}</g>
    <line x1={0} x2={1024} y1={c.horizon} y2={c.horizon} stroke="#FF6B8B" stroke-dasharray="6 4" />
    <circle cx={c.vpX} cy={c.horizon} r={4} fill="#FF6B8B" />
    {room.floor.map(f => { const [x0, x1, z0, z1] = f.rect; const P = [project(c, x0, z0), project(c, x1, z0), project(c, x1, z1), project(c, x0, z1)]; return <polygon points={P.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#FFB347" stroke-dasharray="4 3" />; })}
    {boxes.map((b, i) => {
      const fp = b.a.footprint; let poly = null;
      if (fp && b.z >= 0) { const x0 = b.cx - fp[0] / 2, x1 = b.cx + fp[0] / 2, z0 = b.z - fp[1], z1 = b.z; const P = [project(c, x0, z0), project(c, x1, z0), project(c, x1, z1), project(c, x0, z1)]; poly = <polygon points={P.map(p => `${p.x},${p.y}`).join(' ')} fill="#7B61FF" fill-opacity="0.18" stroke="#7B61FF" />; }
      const ax = b.L + b.a.anchor[0] * b.w, ay = b.T + b.a.anchor[1] * b.h;
      return <g>{poly}
        <rect x={b.L} y={b.T} width={b.w} height={b.h} fill="none" stroke="#fff" stroke-opacity="0.5" stroke-dasharray="3 3" />
        {(b.a.feet ?? []).map(([u, v]) => <circle cx={b.L + u * b.w} cy={b.T + v * b.h} r={3} fill="#00E5D1" />)}
        <circle cx={ax} cy={ay} r={5} fill="none" stroke="#FF6B8B" stroke-width="2" />
        <text x={b.L + 4} y={b.T + 13} fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke">{i + 1}·{b.p.id}{b.z >= 0 ? ` z${Math.round(b.z)}` : ''}</text></g>;
    })}
    <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill="none" stroke="#FFB347" stroke-width="2" />
  </g>;
}
