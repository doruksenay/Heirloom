import { render } from 'preact';
/* Sahne-first prototip: semantik anchor + küratörlü şablon. Yalnız dev sayfası (build'e girmez). */
const S = '/itemlab/scene/';
const CM = 1.76;            // 1 cm = 1.76 px (1024 genişlik)
const WALL_Y = 482;         // duvara dayalı eşyaların taban çizgisi
type Role = 'seating' | 'media' | 'ceiling' | 'wall_art' | 'lighting' | 'tabletop' | 'floor_decor' | 'rug' | 'surface';
type Item = { file: string; ar: number; wcm: number; role: Role; top?: number; glow?: number };
/** katalog: gerçek genişlik (cm), en-boy, rol; destek yüzeyleri için üst yüzeyin görsel içindeki oranı */
const I: Record<string, Item> = {
  sofa_basic: { file: 'sofa_basic', ar: 893 / 463, wcm: 185, role: 'seating' },
  sofa_sedir: { file: 'sofa_sedir', ar: 898 / 431, wcm: 205, role: 'seating' },
  sofa_linen: { file: 'sofa_linen', ar: 865 / 386, wcm: 210, role: 'seating' },
  sofa_velvet: { file: 'sofa_velvet-on', ar: 894 / 438, wcm: 205, role: 'seating' },
  tv_tube: { file: 'tv_tube', ar: 788 / 844, wcm: 58, role: 'tabletop' },
  tv_flat: { file: 'tv_flat', ar: 687 / 558, wcm: 125, role: 'media' },
  console_wood: { file: 'console_wood', ar: 687 / 202, wcm: 125, role: 'surface', top: 0.08 },
  table_side: { file: 'table_side', ar: 576 / 390, wcm: 58, role: 'surface', top: 0.07 },
  table_coffee: { file: 'table_coffee', ar: 853 / 336, wcm: 105, role: 'surface', top: 0.12 },
  art_print: { file: 'art_print', ar: 517 / 677, wcm: 50, role: 'wall_art' },
  art_calligraphy: { file: 'art_calligraphy', ar: 855 / 551, wcm: 92, role: 'wall_art' },
  art_botanical: { file: 'art_botanical', ar: 581 / 759, wcm: 46, role: 'wall_art' },
  art_sunburst: { file: 'art_sunburst', ar: 873 / 874, wcm: 66, role: 'wall_art' },
  lamp_brass: { file: 'lamp_brass', ar: 272 / 905, wcm: 46, role: 'lighting', glow: 0.12 },
  lamp_mosaic: { file: 'lamp_mosaic', ar: 463 / 952, wcm: 38, role: 'ceiling' },
  plant_tulips: { file: 'plant_tulips', ar: 514 / 847, wcm: 30, role: 'tabletop' },
  rug_kilim: { file: 'rug_kilim', ar: 1007 / 194, wcm: 300, role: 'rug' },
  h_teaset: { file: 'h_teaset', ar: 885 / 731, wcm: 46, role: 'tabletop' },
  h_clock: { file: 'h_clock', ar: 605 / 829, wcm: 28, role: 'tabletop' },
  h_camera: { file: 'h_camera', ar: 806 / 600, wcm: 16, role: 'tabletop' },
  h_radio: { file: 'h_radio', ar: 735 / 690, wcm: 36, role: 'tabletop' },
  h_piano: { file: 'h_piano', ar: 713 / 781, wcm: 135, role: 'surface', top: 0.05 },
};
/** anchor: rol + konum kuralı. x sabit ya da komşuya yapışık (next), y taban çizgisi; tabletop bir destek yüzeyine (on) oturur */
type A = {
  id: string; role: Role; item?: string; x?: number; y?: number; maxW?: number;
  next?: { to: string; side: 'L' | 'R'; gap: number };  // komşu eşyanın kenarına yapış (kanepe değişince grup birlikte kayar)
  above?: string;                                        // duvar eşyası: bu eşyanın üstünde ortalanır
  on?: string; dx?: number;                              // tabletop: destek + yatay ofset (cm)
};
type T = { key: string; title: string; note: string; bg?: string; anchors: A[] };
const depth = (y: number) => 1 + (y - WALL_Y) * 0.0024;   // önde duran eşyalar hafifçe büyür
type P = { a: A; it: Item; x: number; y: number; w: number; h: number; top: number };
function layout(t: T): P[] {
  const out: Record<string, P> = {};
  const get = (id: string) => out[id];
  for (const a of t.anchors) {
    if (!a.item) continue;
    const it = I[a.item];
    let y = a.y ?? WALL_Y;
    if (a.on) { const s = get(a.on); y = s.top; }
    const sc = a.role === 'wall_art' || a.role === 'ceiling' ? 1 : depth(a.on ? get(a.on).y : y);
    const w = Math.min(it.wcm, a.maxW ?? 999) * CM * sc, h = w / it.ar;
    let x = a.x ?? 0;
    if (a.next) { const n = get(a.next.to); x = a.next.side === 'R' ? n.x + n.w / 2 + a.next.gap + w / 2 : n.x - n.w / 2 - a.next.gap - w / 2; }
    if (a.on) x = get(a.on).x + (a.dx ?? 0) * CM;
    if (a.above) { x = get(a.above).x; }
    if (a.role === 'wall_art' && a.above) { const b = get(a.above); y = b.y - b.h - 28 - h / 2; if (a.y) y = a.y; }
    const top = y - h + h * (it.top ?? 0);
    out[a.id] = { a, it, x, y, w, h, top };
  }
  return Object.values(out);
}
const Piece = ({ p }: { p: P }) => {
  const { a, it, x, y, w, h } = p, href = S + it.file + '-master.png';
  if (a.role === 'wall_art') return <g>
    <image href={href} x={x - w / 2 + 4} y={y - h / 2 + 6} width={w} height={h} filter="url(#drop)" opacity={0.55} />
    <image href={href} x={x - w / 2} y={y - h / 2} width={w} height={h} /></g>;
  if (a.role === 'ceiling') return <g>
    <ellipse cx={x} cy={y + h * 0.5} rx={160} ry={140} fill="url(#glow)" style="mix-blend-mode:screen" />
    <path d={`M${x} 0v${y + 2}`} stroke="#8a6a3a" stroke-width="3" />
    <image href={href} x={x - w / 2} y={y} width={w} height={h} /></g>;
  const flat = a.role === 'rug';
  return <g>
    {it.glow && <ellipse cx={x} cy={y - h * 0.86} rx={120} ry={105} fill="url(#lglow)" style="mix-blend-mode:screen" />}
    <ellipse cx={x} cy={y - 2} rx={w * (flat ? 0.47 : 0.48)} ry={Math.max(a.on ? 3 : 6, w * (a.on ? 0.05 : 0.035))} fill="#1a0b1e" opacity={flat ? 0.22 : a.on ? 0.4 : 0.5} filter="url(#soft)" />
    <image href={href} x={x - w / 2} y={y - h} width={w} height={h} /></g>;
};
const Z: Role[] = ['rug'];
const order = (ps: P[]) => {
  // arka plan → duvar → orta plan (y'ye göre) → ön plan; tabletop desteğinin hemen ardından
  const wall = ps.filter(p => p.a.role === 'wall_art'), ceil = ps.filter(p => p.a.role === 'ceiling');
  const rug = ps.filter(p => Z.includes(p.a.role));
  const floor = ps.filter(p => !['wall_art', 'ceiling', 'rug', 'tabletop'].includes(p.a.role) && !p.a.on).sort((a, b) => a.y - b.y);
  const res: P[] = [...wall, ...rug];
  for (const f of floor) { res.push(f); res.push(...ps.filter(p => p.a.on === f.a.id)); }
  return [...res, ...ceil];
};
const Scene = ({ t, w, swap }: { t: T; w: number; swap?: Record<string, string> }) => {
  const tt = swap ? { ...t, anchors: t.anchors.map(a => swap[a.id] ? { ...a, item: swap[a.id] } : a) } : t;
  const ps = order(layout(tt));
  return <svg viewBox="0 0 1024 572" width={w} style="display:block">
    <defs><filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="drop"><feColorMatrix type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.04  0 0 0 0 0.12  0 0 0 1 0" /><feGaussianBlur stdDeviation="4" /></filter>
      <radialGradient id="glow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.42" /><stop offset="0.5" stop-color="#FF6B8B" stop-opacity="0.14" /><stop offset="1" stop-color="#FF6B8B" stop-opacity="0" /></radialGradient>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.45" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient></defs>
    <image href={S + 'salon-bos.webp'} x="0" y="0" width="1024" height="572" style={t.bg ? `filter:${t.bg}` : ''} />
    {ps.map(p => <Piece p={p} />)}
  </svg>;
};
const COFFEE_Y = 548;
const T4: T[] = [
  { key: 'mutevazi', title: '1 · Mütevazı başlangıç evi', bg: 'saturate(.8) brightness(.9)',
    note: 'Az eşya, halı yok, çıplak parke. Tüplü TV eski konsolda kanepeye bakıyor, tek tablo TV\'nin üstünde. Çay takımı (yadigâr) sehpada, tek ışık kaynağı tavan feneri.',
    anchors: [
      { id: 'media_base', role: 'surface', item: 'console_wood', x: 205, maxW: 115 },
      { id: 'media', role: 'tabletop', item: 'tv_tube', on: 'media_base', dx: -4 },
      { id: 'art', role: 'wall_art', item: 'art_print', above: 'media' },
      { id: 'seat', role: 'seating', item: 'sofa_basic', x: 610, y: 486, maxW: 200 },
      { id: 'side', role: 'surface', item: 'table_side', next: { to: 'seat', side: 'R', gap: -8 } },
      { id: 'side_top', role: 'tabletop', item: 'plant_tulips', on: 'side', dx: 0 },
      { id: 'coffee', role: 'surface', item: 'table_coffee', x: 595, y: COFFEE_Y },
      { id: 'coffee_top', role: 'tabletop', item: 'h_teaset', on: 'coffee', dx: -12 },
      { id: 'ceil', role: 'ceiling', item: 'lamp_mosaic', x: 420, y: 6 },
    ] },
  { key: 'anadolu', title: '2 · Geleneksel Anadolu evi',
    note: 'Senin örneğinin düzeni: sedir + kilim bir oturma alanı tanımlıyor, hat levhası TV konsolunun üstünde, laleler yan sehpada, çay takımı orta sehpada, fener oturma alanının üstünde.',
    anchors: [
      { id: 'rug', role: 'rug', item: 'rug_kilim', x: 590, y: 566 },
      { id: 'media_base', role: 'surface', item: 'console_wood', x: 200, maxW: 120 },
      { id: 'media', role: 'tabletop', item: 'tv_tube', on: 'media_base', dx: -6 },
      { id: 'art', role: 'wall_art', item: 'art_calligraphy', above: 'media_base', y: 210 },
      { id: 'seat', role: 'seating', item: 'sofa_sedir', x: 600, y: 486, maxW: 210 },
      { id: 'side', role: 'surface', item: 'table_side', next: { to: 'seat', side: 'L', gap: -6 } },
      { id: 'side_top', role: 'tabletop', item: 'plant_tulips', on: 'side' },
      { id: 'coffee', role: 'surface', item: 'table_coffee', x: 590, y: COFFEE_Y },
      { id: 'coffee_top', role: 'tabletop', item: 'h_teaset', on: 'coffee', dx: -14 },
      { id: 'ceil', role: 'ceiling', item: 'lamp_mosaic', x: 330, y: 6 },
    ] },
  { key: 'modern', title: '3 · Modern aile evi', bg: 'saturate(.92)',
    note: 'Düz ekran kendi sehpasıyla solda, botanik baskı TV\'nin üstünde. Sağda okuma köşesi: yan sehpa + lambader. Tavan feneri yok, ışığı lambader veriyor. Laleler orta sehpada.',
    anchors: [
      { id: 'rug', role: 'rug', item: 'rug_kilim', x: 540, y: 566 },
      { id: 'media', role: 'media', item: 'tv_flat', x: 175, maxW: 125 },
      { id: 'art', role: 'wall_art', item: 'art_botanical', above: 'media' },
      { id: 'seat', role: 'seating', item: 'sofa_linen', x: 545, y: 486, maxW: 210 },
      { id: 'side', role: 'surface', item: 'table_side', next: { to: 'seat', side: 'R', gap: -6 } },
      { id: 'side_top', role: 'tabletop', item: 'h_camera', on: 'side', dx: 2 },
      { id: 'light', role: 'lighting', item: 'lamp_brass', y: 490, next: { to: 'side', side: 'R', gap: -4 } },
      { id: 'coffee', role: 'surface', item: 'table_coffee', x: 540, y: COFFEE_Y },
      { id: 'coffee_top', role: 'tabletop', item: 'plant_tulips', on: 'coffee', dx: 18 },
    ] },
  { key: 'koklu', title: '4 · Varlıklı ve köklü aile evi', bg: 'saturate(1.05) brightness(1.03)',
    note: 'Kadife kanepe ortada; sağ köşede yadigâr piyano ve üstünde masa saati. Lambader piyano ile kanepe arasında, solda güneş ayna konsolun üstünde, laleler konsolda. Dolu ama düzenli bir ev.',
    anchors: [
      { id: 'rug', role: 'rug', item: 'rug_kilim', x: 540, y: 566 },
      { id: 'media_base', role: 'surface', item: 'console_wood', x: 185, maxW: 120 },
      { id: 'base_top', role: 'tabletop', item: 'plant_tulips', on: 'media_base', dx: 30 },
      { id: 'base_top2', role: 'tabletop', item: 'h_radio', on: 'media_base', dx: -22 },
      { id: 'art', role: 'wall_art', item: 'art_sunburst', above: 'media_base', y: 250 },
      { id: 'seat', role: 'seating', item: 'sofa_velvet', x: 545, y: 486, maxW: 210 },
      { id: 'light', role: 'lighting', item: 'lamp_brass', y: 490, next: { to: 'seat', side: 'R', gap: -16 } },
      { id: 'corner', role: 'surface', item: 'h_piano', x: 905, maxW: 125 },
      { id: 'corner_top', role: 'tabletop', item: 'h_clock', on: 'corner', dx: 8 },
      { id: 'coffee', role: 'surface', item: 'table_coffee', x: 540, y: COFFEE_Y },
      { id: 'coffee_top', role: 'tabletop', item: 'h_teaset', on: 'coffee', dx: -12 },
      { id: 'ceil', role: 'ceiling', item: 'lamp_mosaic', x: 330, y: 6 },
    ] },
];
const SOFAS = ['sofa_basic', 'sofa_sedir', 'sofa_linen', 'sofa_velvet'];
render(<div>
  <div class="grid">{T4.map(t => <div><h2>{t.title}</h2><div class="box"><Scene t={t} w={680} /></div><p>{t.note}</p></div>)}</div>
  <h2 style="margin-top:22px">Telefonda gerçek boyut (342 px)</h2>
  <div class="row">{T4.map(t => <div class="box sm"><Scene t={t} w={342} /></div>)}</div>
  <h2 style="margin-top:22px">Değişim testi: Anadolu şablonunda oyuncu kanepeyi değiştirince (yan sehpa ve laleler kanepenin kenarına yapışık kalıyor)</h2>
  <div class="row">{SOFAS.map(s => <div class="box sm"><Scene t={T4[1]} w={342} swap={{ seat: s }} /></div>)}</div>
</div>, document.getElementById('lab')!);
